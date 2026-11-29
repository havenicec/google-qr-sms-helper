'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const bg = require('../background.js');

const INIT_HTML = '<script>{"SNlM0e":"AT-abc","Qzxixc":"DSH-xyz"}</script>'
  + '<script>key:\'ds:0\', data:["ADG-tl123456"]</script>';
const CONSENT_HTML = '{"requestId":"3f2504e0-4f89-11d3-9a0c-0305e82c3301"}';
const OK_REPLY = ')]}\'\n\n[["wrb.fr","YDtwf","[3,null,4]",null,null,null,"generic"]]';
const BAD_REPLY = ')]}\'\n\n[["wrb.fr","YDtwf","[2,null,1]",null,null,null,"generic"]]';

function res(body, ok = true, status = 200) {
  return { ok, status, text: async () => body };
}

function router(overrides = {}) {
  const calls = [];
  const fetchMock = async (url, opts) => {
    calls.push({ url, opts });
    for (const [needle, reply] of Object.entries(overrides)) {
      if (url.includes(needle)) return reply(url, opts, calls);
    }
    if (url.includes('/consent')) return res(CONSENT_HTML);
    if (url.includes('rpcids=MypxBd')) return res('ok');
    if (url.includes('rpcids=YDtwf')) return res(OK_REPLY);
    return res(INIT_HTML);
  };
  return { fetchMock, calls };
}

test('happy path: full chain locks [3,null,4] in one attempt', async () => {
  const { fetchMock, calls } = router();
  const out = await bg.handleDowngrade(
    'https://accounts.google.com/devicephoneverification/begin?x=1',
    { fetch: fetchMock, sleep: async () => {} }
  );
  assert.equal(out.ok, true);
  assert.equal(out.attempts, 1);
  assert.equal(out.rid, '3f2504e0-4f89-11d3-9a0c-0305e82c3301');
  assert.match(calls[0].url, /devicephoneverification\/begin\?x=1/);
  assert.ok(calls.some((c) => /source-path=%2Fdevicephoneverification%2Finitiate/.test(c.url)));
  assert.ok(calls.some((c) => /rpcids=YDtwf/.test(c.url)));
  assert.ok(calls.some((c) => c.opts.method === 'POST' && /f.req=/.test(c.opts.body)));
});

test('g.co short link is expanded before parsing', async () => {
  const shortHtml = '<a href="https:\\/\\/accounts.google.com\\/devicephoneverification\\/begin?r=9\\u0026k=8">x</a>';
  const { fetchMock, calls } = router({
    'g.co/verify/': () => res(shortHtml)
  });
  const out = await bg.handleDowngrade('https://g.co/verify/AbCdEf', { fetch: fetchMock, sleep: async () => {} });
  assert.equal(out.ok, true);
  assert.ok(out.log.some((l) => l.startsWith('shortlink expanded ->')));
  assert.ok(calls.some((c) => c.url === 'https://accounts.google.com/devicephoneverification/begin?r=9&k=8'));
});

test('non-fallback reply is retried and reported honestly when it never locks', async () => {
  const { fetchMock } = router({ 'rpcids=YDtwf': () => res(BAD_REPLY) });
  const out = await bg.handleDowngrade(
    'https://accounts.google.com/devicephoneverification/begin?x=1',
    { fetch: fetchMock, sleep: async () => {} }
  );
  assert.equal(out.ok, false);
  assert.equal(out.attempts, 3);
  assert.match(out.error, /\[3,null,4\]/);
  assert.equal(out.rid, '3f2504e0-4f89-11d3-9a0c-0305e82c3301');
});

test('transient bad reply then locked reply -> ok on attempt 2', async () => {
  let n = 0;
  const { fetchMock } = router({
    'rpcids=YDtwf': () => { n += 1; return res(n === 1 ? BAD_REPLY : OK_REPLY); }
  });
  const out = await bg.handleDowngrade(
    'https://accounts.google.com/devicephoneverification/begin?x=1',
    { fetch: fetchMock, sleep: async () => {} }
  );
  assert.equal(out.ok, true);
  assert.equal(out.attempts, 2);
});

test('missing at/dsh/tl surfaces a parse error, not a silent success', async () => {
  const { fetchMock } = router({ 'begin?x=1': () => res('<html>no tokens</html>') });
  await assert.rejects(
    bg.handleDowngrade('https://accounts.google.com/devicephoneverification/begin?x=1',
      { fetch: fetchMock, sleep: async () => {} }),
    /init parse failed/
  );
});

test('HTTP error on init page is retried and rethrown', async () => {
  let n = 0;
  const { fetchMock } = router({
    'begin?x=1': () => { n += 1; return res('nope', false, 500); }
  });
  await assert.rejects(
    bg.handleDowngrade('https://accounts.google.com/devicephoneverification/begin?x=1',
      { fetch: fetchMock, sleep: async () => {} }),
    /HTTP 500/
  );
  assert.equal(n, 3);
});

test('invalid QR payload is rejected before any network call', async () => {
  let called = 0;
  await assert.rejects(bg.handleDowngrade('not-a-url', { fetch: async () => { called += 1; } }),
    /invalid QR payload/);
  assert.equal(called, 0);
});

test('DNR rules: iPad Mini globally, iPhone on devicephoneverification and g.co', () => {
  const r1 = bg.headerRules(bg.IPAD_MINI_UA).find((h) => h.header === 'User-Agent');
  assert.equal(r1.operation, 'set');
  assert.match(r1.value, /iPad; CPU OS 16_6/);
  assert.ok(bg.headerRules(bg.IPHONE_UA).some((h) => h.header === 'Sec-CH-UA' && h.operation === 'remove'));
  assert.match(bg.IPHONE_UA, /iPhone/);
});
