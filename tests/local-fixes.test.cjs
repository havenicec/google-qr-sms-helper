// 本文件是本地补充测试（上游 tests/compat.test.cjs 之外）：
// 1) qr-core 解析 &quot; 尾巴的修复
// 2) g.co 短链「页内同源优先、后台兜底」的落地行为
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

const repo = path.resolve(__dirname, "..");
const source = (name) => fs.readFileSync(path.join(repo, name), "utf8");
const verificationUrl = "https://accounts.google.com/devicephoneverification/begin?flow=browser&dsh=S1:2&plt=AKgn&hl=en";
const shortUrl = "https://g.co/verify/fGyLhUAq";

function coreContext(fetch) {
  const context = vm.createContext({ URL, URLSearchParams, fetch, AbortController, setTimeout, clearTimeout });
  vm.runInContext(source("qr-core.js"), context);
  return context;
}

async function clickPanel({ text = "", html = "", fetch } = {}) {
  const created = [];
  const messages = [];
  const urls = [];
  const context = coreContext(fetch);
  context.document = {
    body: { innerText: text, appendChild() {} },
    documentElement: { innerHTML: html },
    querySelectorAll: () => [],
    createElement(tag) {
      const element = {
        tagName: tag.toUpperCase(), style: {}, textContent: "", disabled: false,
        appendChild() {}, getContext: () => ({ fillRect() {}, drawImage() {} }),
      };
      created.push(element);
      return element;
    },
  };
  context.window = context;
  context.location = {
    hostname: "accounts.google.com",
    pathname: "/v3/signin/challenge/iap/qrcode",
    search: "?continue=https%3A%2F%2Faccounts.google.com%2Fuplevelingstep%2Ffoo%26idv_xdevice%3D0",
    href: "https://accounts.google.com/v3/signin/challenge/iap/qrcode?continue=x",
    replace() {},
  };
  context.setTimeout = (callback) => { callback(); return 1; };
  context.chrome = {
    runtime: {
      sendMessage: async (message) => {
        if (message.action === "getState") return { ok: true, spoofEnabled: false };
        if (message.action === "setSpoof") return { ok: true, spoofEnabled: Boolean(message.enabled) };
        messages.push(message);
        if (message.action === "resolveQrUrl") return { ok: true, url: verificationUrl };
        return { ok: true, ydResp: "[3,null,4]" };
      },
    },
  };
  context.QRCore.downgrade = async (url) => { urls.push(url); return { ok: true, ydResp: "[3,null,4]" }; };
  vm.runInContext(source("content.js"), context);
  await created.find((element) => element.tagName === "BUTTON").onclick();
  return { urls, messages, status: created[2].textContent };
}

test("a &quot; tail left by Google's JS blob is trimmed from the verification link", () => {
  const context = coreContext();
  const html = 'data:["https://accounts.google.com/devicephoneverification/begin?flow=browser\\u0026dsh=S131:1795\\u0026plt=AKgn\\u0026hl=en&quot;,true]';
  assert.equal(context.QRCore.findQrUrl(html), verificationUrl.replace("S1:2", "S131:1795"));
});

test("g.co/verify/<code> maps to the same-origin shorturl endpoint", () => {
  const { QRCore } = coreContext();
  assert.equal(QRCore.shortUrlToAccounts(shortUrl), "https://accounts.google.com/shorturl?ns=1&sc=fGyLhUAq");
  assert.equal(
    QRCore.shortUrlToAccounts("https://g.co/verify/abc_D-1?x=1"),
    "https://accounts.google.com/shorturl?ns=1&sc=abc_D-1&x=1",
  );
  assert.equal(QRCore.shortUrlToAccounts(verificationUrl), null);
});

test("short link is expanded in-page without touching the service worker", async () => {
  const fetched = [];
  const result = await clickPanel({
    text: shortUrl,
    fetch: async (url) => {
      fetched.push(String(url));
      return { ok: true, status: 200, url: verificationUrl, text: async () => "" };
    },
  });
  assert.deepEqual(fetched, ["https://accounts.google.com/shorturl?ns=1&sc=fGyLhUAq"]);
  assert.deepEqual(result.urls, [verificationUrl]);
  assert.deepEqual(result.messages, []);
});

test("in-page expansion falls back to parsing the shorturl page body", async () => {
  const result = await clickPanel({
    text: shortUrl,
    fetch: async () => ({ ok: true, status: 200, url: "https://accounts.google.com/shorturl?ns=1&sc=fGyLhUAq", text: async () => `<a href="${verificationUrl.replace(/&/g, "&amp;")}">x</a>` }),
  });
  assert.deepEqual(result.urls, [verificationUrl]);
  assert.deepEqual(result.messages, []);
});

test("when in-page expansion fails the worker still gets the short link", async () => {
  const result = await clickPanel({
    text: shortUrl,
    fetch: async () => { throw new Error("Failed to fetch"); },
  });
  assert.deepEqual(result.messages.map((m) => m.action), ["resolveQrUrl"]);
  assert.deepEqual(result.urls, [verificationUrl]);
});

test("both failures are reported in one message", async () => {
  const created = [];
  const context = coreContext(async () => { throw new Error("Failed to fetch"); });
  context.document = {
    body: { innerText: shortUrl, appendChild() {} },
    documentElement: { innerHTML: "" },
    querySelectorAll: () => [],
    createElement(tag) {
      const element = { tagName: tag.toUpperCase(), style: {}, textContent: "", disabled: false, appendChild() {} };
      created.push(element);
      return element;
    },
  };
  context.window = context;
  context.location = { hostname: "accounts.google.com", pathname: "/challenge/iap/qrcode", search: "", href: "https://accounts.google.com/challenge/iap/qrcode", replace() {} };
  // 这里用真实定时器：否则 fetchText 的 20 秒超时会立刻触发，错误信息变成「请求超时」
  context.setTimeout = setTimeout;
  context.chrome = {
    runtime: {
      sendMessage: async (message) => {
        if (message.action === "getState") return { ok: true, spoofEnabled: false };
        if (message.action === "setSpoof") return { ok: true, spoofEnabled: Boolean(message.enabled) };
        return { ok: false, error: "blocked by CORS policy" };
      },
    },
  };
  vm.runInContext(source("content.js"), context);
  await created.find((element) => element.tagName === "BUTTON").onclick();
  const status = created[2].textContent;
  assert.match(status, /页内 .*Failed to fetch/);
  assert.match(status, /后台 blocked by CORS policy/);
});

function createBackgroundHarness(initialStored = undefined, fetchImpl = async () => ({ ok: true, status: 200, url: verificationUrl, text: async () => "[3,null,4]" })) {
  const storage = {};
  if (initialStored !== undefined) storage.spoofEnabled = initialStored;
  let activeRules = [];
  let listener;
  const context = coreContext(fetchImpl);
  context.importScripts = () => {};
  context.console = console;
  context.chrome = {
    storage: {
      local: {
        get: async (key) => ({ [key]: storage[key] }),
        set: async (obj) => { Object.assign(storage, obj); },
      },
    },
    declarativeNetRequest: {
      updateDynamicRules: async ({ removeRuleIds = [], addRules = [] }) => {
        activeRules = activeRules.filter((r) => !removeRuleIds.includes(r.id)).concat(addRules);
      },
    },
    runtime: {
      onInstalled: { addListener() {} },
      onStartup: { addListener() {} },
      onMessage: { addListener(fn) { listener = fn; } },
    },
  };
  vm.runInContext(source("background.js"), context);
  return {
    storage,
    getActiveRules: () => activeRules,
    sendMessage: (msg) => new Promise((resolve) => listener(msg, {}, resolve)),
  };
}

test("default startup registers 0 DNR rules", async () => {
  const bg = createBackgroundHarness();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(bg.getActiveRules().length, 0);
  const state = await bg.sendMessage({ action: "getState" });
  assert.equal(state.ok, true);
  assert.equal(state.spoofEnabled, false);
});

test("setSpoof(true) registers both rules and removes all 11 Sec-CH-UA-* headers", async () => {
  const bg = createBackgroundHarness();
  const res = await bg.sendMessage({ action: "setSpoof", enabled: true });
  assert.equal(res.ok, true);
  assert.equal(res.spoofEnabled, true);
  const rules = bg.getActiveRules();
  assert.equal(rules.length, 2);
  const expectedRemoved = [
    "Sec-CH-UA",
    "Sec-CH-UA-Mobile",
    "Sec-CH-UA-Platform",
    "Sec-CH-UA-Platform-Version",
    "Sec-CH-UA-Model",
    "Sec-CH-UA-Full-Version",
    "Sec-CH-UA-Full-Version-List",
    "Sec-CH-UA-Arch",
    "Sec-CH-UA-Bitness",
    "Sec-CH-UA-WoW64",
    "Sec-CH-UA-Form-Factors",
  ];
  for (const rule of rules) {
    const removed = rule.action.requestHeaders.filter((h) => h.operation === "remove").map((h) => h.header);
    for (const h of expectedRemoved) {
      assert.ok(removed.includes(h), `rule ${rule.id} missing removal for ${h}`);
    }
  }
});

test("setSpoof(false) removes rules [1, 2]", async () => {
  const bg = createBackgroundHarness(true);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(bg.getActiveRules().length, 2);
  const res = await bg.sendMessage({ action: "setSpoof", enabled: false });
  assert.equal(res.ok, true);
  assert.equal(res.spoofEnabled, false);
  assert.equal(bg.getActiveRules().length, 0);
});

test("failed downgrade rolls back spoof to false", async () => {
  const bg = createBackgroundHarness(false, async () => ({ ok: false, status: 500, url: verificationUrl, text: async () => "err" }));
  const res = await bg.sendMessage({ action: "downgradeQr", qrUrl: verificationUrl });
  assert.equal(res.ok, false);
  assert.equal(bg.getActiveRules().length, 0);
  const state = await bg.sendMessage({ action: "getState" });
  assert.equal(state.spoofEnabled, false);
});
