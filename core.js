/* core.js — pure, side-effect-free helpers for google-qr-sms-helper v1.2.0
 * Loaded three ways so every branch is testable in Node:
 *   1. service worker  -> importScripts('core.js')
 *   2. content script  -> manifest content_scripts js: ["core.js", ...]
 *   3. node --test     -> require('./core.js')
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GQSH = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const IPAD_MINI_UA = 'Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1';
  const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

  // Google returns the non-Android fallback state as the literal JSON "[3,null,4]"
  const RPC_FALLBACK_STATE = /\[\s*3\s*,\s*null\s*,\s*4\s*\]/;
  const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

  function firstMatch(text, patterns) {
    for (const re of patterns) {
      const m = text.match(re);
      if (m && m[1]) return m[1];
    }
    return null;
  }

  /** Decode the escaped fragments Google embeds inside inline <script> blobs. */
  function decodeJsEscapes(input) {
    if (typeof input !== 'string' || input === '') return '';
    return input
      .replace(/\\u003d/gi, '=')
      .replace(/\\u0026/gi, '&')
      .replace(/\\u002f/gi, '/')
      .replace(/\\\//g, '/')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#0*39;|&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
  }

  /** Pull the real devicephoneverification/begin URL out of a g.co/verify short-link page. */
  function extractDevicePhoneVerificationUrl(html) {
    const text = decodeJsEscapes(String(html || ''));
    const m = text.match(/devicephoneverification\/begin\?[^"'\s<>\\]+/);
    if (!m) return null;
    const clean = m[0].split('"')[0];
    if (!clean.includes('?')) return null;
    return 'https://accounts.google.com/' + clean;
  }

  /** Extract the batchexecute auth triplet (at / dsh / tl) from the QR init page. */
  function parseInitPage(html) {
    const text = decodeJsEscapes(String(html || ''));
    const at = firstMatch(text, [
      /"SNlM0e"\s*:\s*"([^"]+)"/,
      /SNlM0e['"]\s*:\s*['"]([^'"]+)['"]/
    ]);
    const dsh = firstMatch(text, [
      /"Qzxixc"\s*:\s*"([^"]+)"/,
      /Qzxixc['"]\s*:\s*['"]([^'"]+)['"]/
    ]);

    let tl = null;
    let tlSource = null;
    const ds0 = text.match(/key:\s*['"]ds:0['"][^}]*?data:\s*\[\s*"([^"]+)"/);
    if (ds0) { tl = ds0[1]; tlSource = 'ds:0'; }
    if (!tl) {
      const adg = text.match(/ADG-[A-Za-z0-9_-]{6,}/);
      if (adg) { tl = adg[0]; tlSource = 'ADG'; }
    }
    if (!tl) {
      const named = firstMatch(text, [/"TL"\s*:\s*"([^"]+)"/, /[?&]tl=([A-Za-z0-9_-]+)/]);
      if (named) { tl = named; tlSource = 'named'; }
    }

    const missing = [];
    if (!at) missing.push('SNlM0e');
    if (!dsh) missing.push('Qzxixc');
    if (!tl) missing.push('TL');
    return { ok: missing.length === 0, at, dsh, tl, tlSource, missing };
  }

  function extractUuid(html) {
    const m = String(html || '').match(UUID_RE);
    return m ? m[0] : null;
  }

  function hasFallbackState(text) {
    if (typeof text !== 'string' || text === '') return false;
    if (RPC_FALLBACK_STATE.test(text)) return true;
    const inner = extractRpcPayload(text);
    return typeof inner === 'string' && inner !== '' && RPC_FALLBACK_STATE.test(inner);
  }

  /** Decode the wrb.fr envelope and return the JSON payload string. */
  function extractRpcPayload(text) {
    const s = String(text || '');
    const m = s.match(/"wrb\.fr"\s*,\s*"[A-Za-z0-9_]+"\s*,\s*("(?:[^"\\]|\\.)*")/);
    if (m) {
      try { return JSON.parse(m[1]); } catch (e) { /* fall through to slice */ }
    }
    const idx = s.search(RPC_FALLBACK_STATE);
    if (idx !== -1) return s.slice(Math.max(0, idx - 40), idx + 40);
    return null;
  }

  function buildRpcUrl(opts) {
    const o = opts || {};
    if (!o.rpcid) throw new Error('buildRpcUrl: rpcid required');
    const sourcePath = encodeURIComponent(o.sourcePath || '/devicephoneverification/initiate');
    const tl = encodeURIComponent(o.tl || '');
    return 'https://accounts.google.com/devicephoneverification/_/DevicePhoneVerificationUi/data/batchexecute'
      + '?rpcids=' + encodeURIComponent(o.rpcid)
      + '&source-path=' + sourcePath
      + '&hl=en&tl=' + tl + '&rt=c';
  }

  function buildRpcBody(opts) {
    const o = opts || {};
    const fReq = JSON.stringify([[[o.rpcid, JSON.stringify(o.payload), null, 'generic']]]);
    return new URLSearchParams({ 'f.req': fReq, at: o.at || '' }).toString();
  }

  function buildConsentUrl(opts) {
    const o = opts || {};
    return 'https://accounts.google.com/devicephoneverification/consent?flow=browser&plt'
      + '&dsh=' + encodeURIComponent(o.dsh || '')
      + '&hl=en&tl=' + encodeURIComponent(o.tl || '');
  }

  /**
   * Rewrite the QR challenge URL into the SMS selection URL with idv_xdevice=1.
   * Nested/foreign `continue` values are dropped on purpose: Google bounces those
   * straight back to the QR page (see README Q1).
   */
  function buildSelectionUrl(href) {
    let page;
    try { page = new URL(String(href)); } catch (e) { throw new Error('invalid page url: ' + href); }

    const cont = page.searchParams.get('continue') || '';
    let target;
    if (cont.startsWith('https://accounts.google.com/uplevelingstep/')) {
      target = new URL(cont);
      target.searchParams.delete('idv_xdevice');
      if (!target.searchParams.has('authuser')) target.searchParams.set('authuser', '0');
    } else {
      target = new URL(page.href.replace('/challenge/iap/qrcode', '/challenge/iap'));
      target.searchParams.delete('continue');
      target.searchParams.delete('idv_xdevice');
    }
    target.searchParams.set('idv_xdevice', '1');
    return target.toString();
  }

  /** Exponential backoff with jitter; sleep injectable so tests stay instant. */
  async function withRetry(fn, opts) {
    const o = opts || {};
    const attempts = Math.max(1, o.attempts || 3);
    const baseDelay = o.baseDelay == null ? 350 : o.baseDelay;
    const sleep = o.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
    const random = o.random || Math.random;
    const shouldRetry = o.shouldRetry || (() => true);

    let lastErr;
    for (let i = 1; i <= attempts; i++) {
      try {
        return await fn(i);
      } catch (err) {
        lastErr = err;
        if (i === attempts || !shouldRetry(err, i)) break;
        const delay = baseDelay * Math.pow(2, i - 1) * (1 + random() * 0.4);
        await sleep(delay);
      }
    }
    throw lastErr;
  }

  return {
    IPAD_MINI_UA,
    IPHONE_UA,
    RPC_FALLBACK_STATE,
    decodeJsEscapes,
    extractDevicePhoneVerificationUrl,
    parseInitPage,
    extractUuid,
    hasFallbackState,
    extractRpcPayload,
    buildRpcUrl,
    buildRpcBody,
    buildConsentUrl,
    buildSelectionUrl,
    withRetry
  };
});
