/* background.js — v1.2.0
 * DNR header spoofing (iPad Mini everywhere, iPhone on /devicephoneverification/*)
 * + hardened [3,null,4] RPC injection with retry and real state verification.
 */
if (typeof importScripts === 'function') {
  try { importScripts('core.js'); } catch (e) { /* node / test harness */ }
}
const CORE = (typeof GQSH !== 'undefined' && GQSH) ? GQSH : require('./core.js');

const IPAD_MINI_UA = CORE.IPAD_MINI_UA;
const IPHONE_UA = CORE.IPHONE_UA;

/* Every client hint Google could use to detect a desktop browser. */
const CLIENT_HINT_HEADERS = [
  'Sec-CH-UA',
  'Sec-CH-UA-Mobile',
  'Sec-CH-UA-Platform',
  'Sec-CH-UA-Platform-Version',
  'Sec-CH-UA-Model',
  'Sec-CH-UA-Full-Version-List',
  'Sec-CH-UA-Arch',
  'Sec-CH-UA-Bitness',
  'Sec-CH-UA-WoW64'
];

function headerRules(ua) {
  return [
    { header: 'User-Agent', operation: 'set', value: ua }
  ].concat(CLIENT_HINT_HEADERS.map(function (h) {
    return { header: h, operation: 'remove' };
  }));
}

function setupRules() {
  if (typeof chrome === 'undefined' || !chrome.declarativeNetRequest) return;
  chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [1, 2],
    addRules: [
      {
        // Rule 1: whole accounts.google.com surface, including /uplevelingstep/*
        // and the /_/IdvUplevelingUi/data/batchexecute code-submit endpoint.
        id: 1,
        priority: 1,
        action: { type: 'modifyHeaders', requestHeaders: headerRules(IPAD_MINI_UA) },
        condition: {
          urlFilter: '||accounts.google.com/*',
          resourceTypes: ['main_frame', 'sub_frame', 'xmlhttprequest', 'other']
        }
      },
      {
        // Rule 2: higher priority — the QR-scan simulation must look like an iPhone.
        id: 2,
        priority: 10,
        action: { type: 'modifyHeaders', requestHeaders: headerRules(IPHONE_UA) },
        condition: {
          urlFilter: '||accounts.google.com/devicephoneverification/*',
          resourceTypes: ['main_frame', 'sub_frame', 'xmlhttprequest', 'other']
        }
      }
    ]
  }).catch(function (err) {
    console.error('[gqsh] updateDynamicRules failed:', err);
  });
}

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onInstalled) {
  chrome.runtime.onInstalled.addListener(setupRules);
  chrome.runtime.onStartup.addListener(setupRules);
  setupRules();
}

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || msg.action !== 'downgradeQr') return false;
    handleDowngrade(msg.qrUrl).then(sendResponse).catch(function (err) {
      sendResponse({ ok: false, attempts: 0, error: String(err && err.message ? err.message : err) });
    });
    return true; // keep the message channel open for the async reply
  });
}

/** Raised when Google answers, but not with the [3,null,4] fallback state. */
class NonFallbackError extends Error {
  constructor(message, rid, response) {
    super(message);
    this.name = 'NonFallbackError';
    this.rid = rid;
    this.response = response;
  }
}

function snippet(text, n) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  return s.length > (n || 160) ? s.slice(0, n || 160) + '…' : s;
}

/**
 * Full downgrade chain. `deps` is injectable so node --test can run it offline:
 *   deps.fetch, deps.sleep, deps.attempts, deps.baseDelay, deps.onRpc
 */
async function handleDowngrade(qrUrl, deps) {
  const d = deps || {};
  const fetchFn = d.fetch || (typeof fetch === 'function' ? fetch : null);
  if (!fetchFn) throw new Error('fetch unavailable in this context');

  // --- preflight: reject junk before touching the network -------------------
  let parsed;
  try {
    parsed = new URL(String(qrUrl));
  } catch (e) {
    throw new Error('invalid QR payload: ' + qrUrl);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('invalid QR payload: unsupported protocol ' + parsed.protocol);
  }

  const log = [];
  let rid = null;

  async function get(url, opts) {
    const r = await fetchFn(url, Object.assign({ credentials: 'include' }, opts || {}));
    if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + url.split('?')[0]);
    return r.text();
  }

  try {
    // --- 1. expand g.co short link -----------------------------------------
    let targetUrl = parsed.href;
    if (targetUrl.includes('g.co/verify/')) {
      const shortHtml = await get(targetUrl);
      const expanded = CORE.extractDevicePhoneVerificationUrl(shortHtml);
      if (expanded) {
        targetUrl = expanded;
        log.push('shortlink expanded -> ' + expanded.split('?')[0]);
      } else {
        log.push('shortlink not expandable, using as-is');
      }
    }

    // --- 2. retry loop around parse + RPC ----------------------------------
    const out = await CORE.withRetry(async function (attempt) {
      if (attempt > 1) log.push('attempt ' + attempt);

      const html = await get(targetUrl);
      const init = CORE.parseInitPage(html);
      if (!init.ok) {
        // Fatal: the page shape changed. Retrying the same HTML cannot help,
        // but a fresh navigation might, so we let withRetry decide via shouldRetry.
        const err = new Error('init parse failed: missing ' + init.missing.join(', ') +
          (init.tlSource ? ' (tl source: ' + init.tlSource + ')' : ''));
        err.fatal = true;
        throw err;
      }
      log.push('tokens ok (at=' + snippet(init.at, 8) + ', source=' + init.tlSource + ')');

      const tl = init.tl;
      const dsh = init.dsh;
      const at = init.at;

      async function callRpc(rpcid, payload, sourcePath) {
        const url = CORE.buildRpcUrl({ rpcid: rpcid, sourcePath: sourcePath, tl: tl });
        const body = CORE.buildRpcBody({ rpcid: rpcid, payload: payload, at: at });
        const r = await fetchFn(url, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body: body
        });
        if (!r.ok) throw new Error('HTTP ' + r.status + ' on rpc ' + rpcid);
        const text = await r.text();
        if (typeof d.onRpc === 'function') d.onRpc(rpcid, text);
        return text;
      }

      await callRpc('MypxBd',
        [tl, dsh, false, null, null, false, null, null, 'browser'],
        '/devicephoneverification/initiate');

      const consentHtml = await get(CORE.buildConsentUrl({ dsh: dsh, tl: tl }));
      rid = CORE.extractUuid(consentHtml);
      if (!rid) throw new Error('consent uuid missing — cannot bind the request id');

      const ydResp = await callRpc('YDtwf',
        [null, rid, dsh, 7, null, tl, false],
        '/devicephoneverification/modacintro');

      if (!CORE.hasFallbackState(ydResp)) {
        throw new NonFallbackError(
          'server did not lock fallback state [3,null,4]; got: ' + snippet(ydResp, 120),
          rid, ydResp);
      }
      return { rid: rid, ydResp: ydResp };
    }, {
      attempts: d.attempts || 3,
      baseDelay: d.baseDelay == null ? 350 : d.baseDelay,
      sleep: d.sleep,
      shouldRetry: function (err) { return !err.fatal; }
    });

    log.push('locked [3,null,4]');
    return {
      ok: true,
      locked: true,
      rid: out.rid,
      raw: out.ydResp,
      ydResp: out.ydResp,
      attempts: log.filter(function (l) {
        return /^attempt \d+$/.test(l);
      }).length + 1,
      log: log
    };
  } catch (err) {
    if (err instanceof NonFallbackError) {
      log.push('fallback state never locked');
      return {
        ok: false,
        locked: false,
        rid: err.rid || rid,
        attempts: d.attempts || 3,
        error: err.message,
        raw: snippet(err.response, 200),
        response: snippet(err.response, 200),
        log: log
      };
    }
    throw err;
  }
}

if (typeof module === 'object' && module.exports) {
  module.exports = {
    handleDowngrade: handleDowngrade,
    headerRules: headerRules,
    setupRules: setupRules,
    IPAD_MINI_UA: IPAD_MINI_UA,
    IPHONE_UA: IPHONE_UA,
    CLIENT_HINT_HEADERS: CLIENT_HINT_HEADERS
  };
}
