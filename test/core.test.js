'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const CORE = require('../core.js');

const INIT_HTML = [
  '<script>window.WIZ_global_data = {"SNlM0e":"AT-abc123","Qzxixc":"DSh-xyz789"};</script>',
  '<script>key:\'ds:0\', data:["ADG-tlvalue123456"]</script>'
].join('\n');

test('decodeJsEscapes handles \\u003d / \\u0026 / entities', () => {
  assert.equal(CORE.decodeJsEscapes('a\\u003d1\\u0026b\\u003d2'), 'a=1&b=2');
  // &quot; -> " ; &amp;quot; -> &quot; then &quot; -> " (single left-to-right pass)
  assert.equal(CORE.decodeJsEscapes('&quot;x&quot;'), '"x"');
  assert.equal(CORE.decodeJsEscapes('&#39;a&#39; &apos;b&apos;'), "'a' 'b'");
  assert.equal(CORE.decodeJsEscapes('&lt;b&gt;'), '<b>');
  assert.equal(CORE.decodeJsEscapes(null), '');
});

test('parseInitPage reads ds:0 TL and the auth pair', () => {
  const p = CORE.parseInitPage(INIT_HTML);
  assert.equal(p.ok, true);
  assert.equal(p.at, 'AT-abc123');
  assert.equal(p.dsh, 'DSh-xyz789');
  assert.equal(p.tl, 'ADG-tlvalue123456');
  assert.equal(p.tlSource, 'ds:0');
});

test('parseInitPage falls back to ADG- token', () => {
  const p = CORE.parseInitPage('{"SNlM0e":"A","Qzxixc":"D"} var tl="ADG-zzz999888";');
  assert.equal(p.ok, true);
  assert.equal(p.tl, 'ADG-zzz999888');
  assert.equal(p.tlSource, 'ADG');
});

test('parseInitPage reports every missing field', () => {
  const p = CORE.parseInitPage('<html>nothing here</html>');
  assert.equal(p.ok, false);
  assert.deepEqual(p.missing, ['SNlM0e', 'Qzxixc', 'TL']);
});

test('extractDevicePhoneVerificationUrl decodes and trims entity tail', () => {
  const html = '<a href="https:\\/\\/accounts.google.com\\/devicephoneverification\\/begin?r=1\\u0026k=2&quot;>go</a>';
  assert.equal(
    CORE.extractDevicePhoneVerificationUrl(html),
    'https://accounts.google.com/devicephoneverification/begin?r=1&k=2'
  );
  assert.equal(CORE.extractDevicePhoneVerificationUrl('<p>no link</p>'), null);
});

test('extractUuid finds first v4-shaped uuid', () => {
  const html = '{"requestId":"3f2504e0-4f89-11d3-9a0c-0305e82c3301"}';
  assert.equal(CORE.extractUuid(html), '3f2504e0-4f89-11d3-9a0c-0305e82c3301');
  assert.equal(CORE.extractUuid('none'), null);
});

test('hasFallbackState only accepts [3,null,4]', () => {
  assert.equal(CORE.hasFallbackState('[["wrb.fr","YDtwf","[3,null,4]",null]]'), true);
  assert.equal(CORE.hasFallbackState('["wrb.fr","YDtwf","[3, null, 4]"]'), true);
  assert.equal(CORE.hasFallbackState('[["wrb.fr","YDtwf","[2,null,1]",null]]'), false);
  assert.equal(CORE.hasFallbackState('[["wrb.fr","YDtwf","[3,null,40]",null]]'), false);
  assert.equal(CORE.hasFallbackState(''), false);
});

test('extractRpcPayload decodes the wrb.fr envelope', () => {
  const raw = ')]}\'\n\n[["wrb.fr","YDtwf","[3,null,4]",null,null,null,"generic"]]';
  assert.equal(CORE.extractRpcPayload(raw), '[3,null,4]');
});

test('buildRpcUrl encodes source path and tl', () => {
  const url = CORE.buildRpcUrl({ rpcid: 'MypxBd', sourcePath: '/devicephoneverification/initiate', tl: 'ADG a/b' });
  assert.match(url, /rpcids=MypxBd/);
  assert.match(url, /source-path=%2Fdevicephoneverification%2Finitiate/);
  assert.match(url, /tl=ADG%20a%2Fb/);
  assert.throws(() => CORE.buildRpcUrl({}), /rpcid required/);
});

test('buildRpcBody produces the triple-nested f.req', () => {
  const body = new URLSearchParams(CORE.buildRpcBody({ rpcid: 'YDtwf', payload: [1, 2], at: 'AT-x' }));
  const fReq = JSON.parse(body.get('f.req'));
  assert.deepEqual(fReq, [[['YDtwf', '[1,2]', null, 'generic']]]);
  assert.equal(body.get('at'), 'AT-x');
});

test('buildSelectionUrl rewrites a native uplevelingstep continue', () => {
  const href = 'https://accounts.google.com/v3/signin/challenge/iap/qrcode?continue='
    + encodeURIComponent('https://accounts.google.com/uplevelingstep/selection?TL=abc&authuser=2&idv_xdevice=0');
  const out = new URL(CORE.buildSelectionUrl(href));
  assert.equal(out.origin + out.pathname, 'https://accounts.google.com/uplevelingstep/selection');
  assert.equal(out.searchParams.get('idv_xdevice'), '1');
  assert.equal(out.searchParams.get('authuser'), '2');
  assert.equal(out.searchParams.get('TL'), 'abc');
});

test('buildSelectionUrl drops nested/foreign continue to avoid QR bounce', () => {
  const href = 'https://accounts.google.com/v3/signin/challenge/iap/qrcode?continue='
    + encodeURIComponent('https://oauth.example.com/cb?x=1') + '&idv_xdevice=0&foo=bar';
  const out = new URL(CORE.buildSelectionUrl(href));
  assert.equal(out.pathname, '/v3/signin/challenge/iap');
  assert.equal(out.searchParams.get('continue'), null);
  assert.equal(out.searchParams.get('idv_xdevice'), '1');
  assert.equal(out.searchParams.get('foo'), 'bar');
});

test('withRetry retries then succeeds, and gives up after N attempts', async () => {
  let n = 0;
  const value = await CORE.withRetry(async () => {
    n += 1;
    if (n < 3) throw new Error('flaky');
    return 'ok';
  }, { attempts: 3, sleep: async () => {} });
  assert.equal(value, 'ok');
  assert.equal(n, 3);

  let m = 0;
  await assert.rejects(
    CORE.withRetry(async () => { m += 1; throw new Error('always'); },
      { attempts: 4, sleep: async () => {} }),
    /always/
  );
  assert.equal(m, 4);
});
