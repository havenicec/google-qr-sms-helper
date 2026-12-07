const IPAD_MINI_UA = "Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1";
const IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

function setupRules() {
  chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [1, 2],
    addRules: [
      {
        // 规则 1：覆盖 accounts.google.com 全路径（包括 /uplevelingstep/*、/v3/signin/* 以及提交 6 位验证码的 /_/IdvUplevelingUi/data/batchexecute 接口）
        id: 1,
        priority: 1,
        action: {
          type: "modifyHeaders",
          requestHeaders: [
            { header: "User-Agent", operation: "set", value: IPAD_MINI_UA },
            { header: "Sec-CH-UA", operation: "remove" },
            { header: "Sec-CH-UA-Mobile", operation: "remove" },
            { header: "Sec-CH-UA-Platform", operation: "remove" },
            { header: "Sec-CH-UA-Platform-Version", operation: "remove" },
            { header: "Sec-CH-UA-Model", operation: "remove" },
            { header: "Sec-CH-UA-Full-Version-List", operation: "remove" },
            { header: "Sec-CH-UA-Arch", operation: "remove" },
            { header: "Sec-CH-UA-Bitness", operation: "remove" }
          ]
        },
        condition: {
          urlFilter: "||accounts.google.com/*",
          excludedRequestDomains: [],
          resourceTypes: ["main_frame", "sub_frame", "xmlhttprequest", "other"]
        }
      },
      {
        // 规则 2：更高优先级，仅对后台模拟手机扫二维码的 /devicephoneverification/* 使用 iPhone UA
        id: 2,
        priority: 10,
        action: {
          type: "modifyHeaders",
          requestHeaders: [
            { header: "User-Agent", operation: "set", value: IPHONE_UA },
            { header: "Sec-CH-UA", operation: "remove" },
            { header: "Sec-CH-UA-Mobile", operation: "remove" },
            { header: "Sec-CH-UA-Platform", operation: "remove" },
            { header: "Sec-CH-UA-Platform-Version", operation: "remove" },
            { header: "Sec-CH-UA-Model", operation: "remove" },
            { header: "Sec-CH-UA-Full-Version-List", operation: "remove" }
          ]
        },
        condition: {
          urlFilter: "||accounts.google.com/devicephoneverification/*",
          resourceTypes: ["main_frame", "sub_frame", "xmlhttprequest", "other"]
        }
      }
    ]
  }).catch(e => console.warn("[DNR] 规则安装失败:", e));
}

chrome.runtime.onInstalled.addListener(setupRules);
chrome.runtime.onStartup.addListener(setupRules);
setupRules();

// ---------------------------------------------------------------------------
// 带跳数标注的 fetch：任何网络层失败都能指明是哪一跳、什么错误
// 原版直接把 TypeError: Failed to fetch 抛给用户，无法定位问题
// ---------------------------------------------------------------------------
class HopError extends Error {
  constructor(hop, cause, url) {
    let host = url;
    try { host = new URL(url).host; } catch (_) {}
    super(`[${hop}] 请求失败 ${cause.name || "Error"}: ${cause.message || cause} (${host})`);
    this.name = "HopError";
    this.hop = hop;
  }
}

async function hopFetch(hop, url, opts) {
  const init = Object.assign({ credentials: "include", cache: "no-store" }, opts || {});
  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      return await fetch(url, init);
    } catch (e) {
      lastErr = e;
      // 网络层瞬时错误重试一次，避免代理抖动直接判死
      if (attempt === 1) await new Promise(r => setTimeout(r, 700));
    }
  }
  throw new HopError(hop, lastErr, url);
}

// ---------------------------------------------------------------------------
// TL 提取：多级回退，兼容 Google 页面改版
// 页面 URL 上的 TL 参数是最可靠的来源（原版完全没有读取它）
// ---------------------------------------------------------------------------
function extractTL(html, tlFromPage) {
  if (tlFromPage) return { tl: tlFromPage, from: "页面URL的TL参数" };

  // 新版：AF_dataServiceRequests = {'ds:0': {id:'O6uebe', request:["AKgnsbvK..."]}}
  let m = html.match(/AF_dataServiceRequests\s*=\s*\{\s*['"]ds:0['"]\s*:\s*\{[^}]*request\s*:\s*\[\s*"([^"]+)"/);
  if (m) return { tl: m[1], from: "AF_dataServiceRequests.ds:0.request" };

  // 旧版：key:'ds:0' ... data:["..."]
  m = html.match(/key:\s*['"]ds:0['"][^}]*data:\s*\["([^"]+)"\]/);
  if (m) return { tl: m[1], from: "ds:0.data(旧版)" };

  m = html.match(/ADG-[A-Za-z0-9_-]+/);
  if (m) return { tl: m[0], from: "ADG- 前缀" };

  m = html.match(/"TL"\s*:\s*"([^"]+)"/);
  if (m) return { tl: m[1], from: "WIZ_global_data.TL" };

  return { tl: "", from: "未找到" };
}

// 页面声明的 ds:0 RPC ID（Google 会更换，不能硬编码）
function extractRpcId(html) {
  const m = html.match(/AF_dataServiceRequests\s*=\s*\{\s*['"]ds:0['"]\s*:\s*\{[^}]*id\s*:\s*['"]([^'"]+)['"]/);
  return m ? m[1] : "";
}

// 关键：区分两种 token（实测得出）
//   plt = devicephoneverification/begin URL 里的 162 字符长 token，O6uebe 首参必须是它
//   TL  = 页面 URL 上的 64 字符 token，只用于 batchexecute 的 query 参数
// 混用会导致 O6uebe 返回错误码 3（参数格式正确但值无效）
function extractPlt(url) {
  const m = (url || "").match(/[?&]plt=([^&]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

function isPltLike(s) {
  // plt 明显比 TL 长（162 vs 64）
  return typeof s === "string" && s.length >= 120;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "downgradeQr") {
    handleDowngrade(msg.qrUrl, msg.tlFromPage)
      .then(sendResponse)
      .catch(err => sendResponse({
        ok: false,
        error: String(err.message || err),
        hop: err.hop || null,
        detail: err.detail || null
      }));
    return true;
  }
});

async function handleDowngrade(qrUrl, tlFromPage) {
  let targetUrl = qrUrl;

  // 第 1 跳：短链 -> 找到 devicephoneverification/begin
  if (targetUrl.includes("g.co/verify/")) {
    const shortResp = await hopFetch("短链 g.co/verify", targetUrl);
    const shortHtml = await shortResp.text();
    const m = shortHtml.match(/devicephoneverification\/begin\?[^"'\s<>]+/);
    if (m) {
      targetUrl = "https://accounts.google.com/" + m[0]
        .replace(/\\u003d/g, "=")
        .replace(/\\u0026/g, "&")
        .replace(/&quot;.*$/, "");
    } else {
      // 短链已被扫过 / 已过期：给出明确结论，而不是继续瞎猜
      throw new Error("短链未返回 devicephoneverification/begin —— 二维码已过期或已被使用，请刷新验证页重新生成二维码");
    }
  }

  // plt 从 begin URL 提取：O6uebe 首参必须是它，用 TL 会得到错误码 3
  let plt = extractPlt(targetUrl);
  if (!plt) {
    // begin URL 里没有 plt（少见），尝试从 initiate 页面内嵌链接里找
    const pre = await hopFetch("begin/initiate", targetUrl);
    const preHtml = await pre.text();
    const emb = preHtml.match(/plt(?:\\x3d|=)([A-Za-z0-9_-]{120,})/);
    if (emb) plt = emb[1];
  }

  // 第 2 跳：begin -> initiate，取 SNlM0e / Qzxixc / TL
  const initResp = await hopFetch("begin/initiate", targetUrl);
  const html = await initResp.text();

  const atMatch = html.match(/"SNlM0e":"([^"]+)"/);
  const dshMatch = html.match(/"Qzxixc":"([^"]+)"/);
  if (!atMatch || !dshMatch) {
    throw new Error(`initiate 页面未返回 SNlM0e/Qzxixc（实际 HTTP ${initResp.status}，${html.length} 字节）—— 会话可能已失效，请重新登录后再试`);
  }
  const at = atMatch[1];
  const dsh = dshMatch[1];

  const { tl, from } = extractTL(html, tlFromPage);
  if (!tl) {
    throw new Error("未能提取 TL：请在二维码页重新点击一次（v1.2.0 会从页面 URL 读取 TL）");
  }
  console.log(`[TL] 来源: ${from}`);

  // 页面声明的 ds:0 RPC（如 O6uebe）首参要 plt，不是 tl。
  // 若 TL 本身就是 plt 形态（长度>=120），说明它可直接充当 plt。
  const pltForRpc = plt || (isPltLike(tl) ? tl : "");
  console.log(`[plt] ${pltForRpc ? `len=${pltForRpc.length} 来源=${plt ? "begin URL" : "TL(plt形态)"}` : "未找到 —— O6uebe 将返回错误码 3"}`);

  // f.sid / bl 是 batchexecute 的实际必需参数，原版完全没有传
  const fsid = (html.match(/"FdrFJe":"([^"]+)"/) || [])[1] || "";
  const bl = (html.match(/"cfb2h":"([^"]+)"/) || [])[1] || "";
  const pageRpcId = extractRpcId(html);
  console.log(`[RPC] 页面声明的 ds:0 ID: ${pageRpcId || "(未声明)"}`);

  async function callRpc(rpcid, payload, sourcePath) {
    const q = new URLSearchParams({
      rpcids: rpcid,
      "source-path": sourcePath,
      hl: "en",
      "f.sid": fsid,
      bl: bl,
      rt: "c"
    });
    if (tl) q.set("tl", tl);
    const url = `https://accounts.google.com/devicephoneverification/_/DevicePhoneVerificationUi/data/batchexecute?${q.toString()}`;
    const body = new URLSearchParams({
      "f.req": JSON.stringify([[[rpcid, JSON.stringify(payload), null, "generic"]]]),
      "at": at
    });
    const r = await hopFetch(`batchexecute:${rpcid}`, url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: body.toString()
    });
    const text = await r.text();
    // 解析服务端错误码： [["wrb.fr","RPC",null,null,null,[3],"generic"]]
    const errStatus = (text.match(/\[(\d+)\],"generic"/) || [])[1];
    return { text, errStatus: errStatus ? Number(errStatus) : null };
  }

  // 服务端错误码语义（实测得出）
  const ERR_MEANING = {
    3: "参数格式正确但值无效（PLT/dsh 不匹配或已过期）",
    9: "PLT 有效但与当前会话上下文不配对（需用同一次二维码流程的 PLT）",
    13: "payload 为空或首参为 null（缺少必需的 PLT）"
  };

  // 第 3 跳：init RPC。页面声明的 ID 优先，失败也继续（consent 有时不依赖它）
  const initRpcIds = pageRpcId ? [pageRpcId, "MypxBd"] : ["MypxBd"];
  let initOk = false;
  const initErrors = [];
  for (const rid of initRpcIds) {
    try {
      // 实测：不同 RPC 的 payload 形状不同
      //   O6uebe  首参必须是 plt（162 字符），用 tl（64 字符）会得错误码 3
      //   MypxBd  9 元组，首参用 tl
      let payloads;
      if (rid === "MypxBd") {
        payloads = [[tl, dsh, false, null, null, false, null, null, "browser"]];
      } else {
        const p0 = pltForRpc || tl;
        payloads = [
          [p0],
          [p0, dsh],
          [p0, dsh, false, null, null, false, null, null, "browser"]
        ];
        // 去重（pltForRpc 缺失时 p0 === tl，前两个形状仍有区别）
        payloads = payloads.filter((p, i, a) => i === 0 || JSON.stringify(p) !== JSON.stringify(a[i - 1]));
      }
      let best = null;
      for (const p of payloads) {
        const res = await callRpc(rid, p, "%2Fdevicephoneverification%2Finitiate");
        if (res.errStatus === null) { best = res; break; }
        if (!best || res.errStatus < best.errStatus) best = res;
      }
      if (best.errStatus === null) {
        initOk = true;
        console.log(`[RPC] init ${rid} 成功`);
        break;
      }
      const meaning = ERR_MEANING[best.errStatus] || "未知错误";
      const extra = rid !== "MypxBd" && !pltForRpc ? "；未取得 plt（需从 begin URL 提取）" : "";
      initErrors.push(`${rid}=${best.errStatus}(${meaning}${extra})`);
      console.warn(`[RPC] init ${rid} 返回错误码 ${best.errStatus}: ${meaning}${extra}`);
    } catch (e) {
      initErrors.push(`${rid}=EXC(${e.message})`);
      console.warn(`[RPC] init ${rid} 异常: ${e.message}`);
    }
  }

  // 第 4 跳：consent 取 UUID。三种参数组合，任一命中即可
  // plt 优先用真正的 plt（begin URL 里的），缺失时退回 tl
  const pltConsent = pltForRpc || tl;
  const consentVariants = [
    `flow=browser&plt&dsh=${encodeURIComponent(dsh)}&hl=en&tl=${encodeURIComponent(tl)}`,
    `flow=browser&plt=${encodeURIComponent(pltConsent)}&dsh=${encodeURIComponent(dsh)}&hl=en&tl=${encodeURIComponent(tl)}`,
    `flow=browser&dsh=${encodeURIComponent(dsh)}&hl=en&tl=${encodeURIComponent(tl)}`
  ];

  let rid = null;
  let lastConsent = null;
  for (let i = 0; i < consentVariants.length && !rid; i++) {
    const consentUrl = `https://accounts.google.com/devicephoneverification/consent?${consentVariants[i]}`;
    const consentResp = await hopFetch(`consent#${i + 1}`, consentUrl);
    const consentHtml = await consentResp.text();
    const uuidMatch = consentHtml.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
    // 真实格式为 data:[3],errorHasStatus（逗号后无空格），空格必须用 \s* 兼容
    const ds0 = (consentHtml.match(/AF_initDataCallback\(\{\s*key:\s*'ds:0',\s*data:\s*\[([^\]]*)\]/) || [])[1];
    const hasErr = /errorHasStatus:\s*true/.test(consentHtml);
    lastConsent = { variant: i + 1, status: consentResp.status, bytes: consentHtml.length, ds0: ds0 === undefined ? "?" : ds0, hasErr };
    console.log(`[consent#${i + 1}] HTTP ${consentResp.status}, ${consentHtml.length} 字节, ds:0=[${lastConsent.ds0}], errorHasStatus=${hasErr}`);
    if (uuidMatch) {
      rid = uuidMatch[0];
      break;
    }
  }

  if (!rid) {
    const hint = initOk
      ? "init RPC 已成功但 consent 仍拒绝，Google 可能调整了 consent 的准入条件"
      : `init RPC 全部失败：${initErrors.join("；")}。页面声明的 ID: ${pageRpcId || "无"}`;
    const err = new Error(
      `consent 未返回 UUID。第${lastConsent.variant}种参数: HTTP ${lastConsent.status}, ` +
      `${lastConsent.bytes} 字节, ds:0=[${lastConsent.ds0}], errorHasStatus=${lastConsent.hasErr}。${hint}`
    );
    err.detail = { initOk, initErrors, pageRpcId, consent: lastConsent, tlFrom: from };
    throw err;
  }

  // 第 5 跳：注入 [3,null,4]
  const modRpcIds = pageRpcId ? ["YDtwf", pageRpcId] : ["YDtwf"];
  let ydResp = "";
  let modErr = null;
  for (const rid2 of modRpcIds) {
    const res = await callRpc(rid2, [null, rid, dsh, 7, null, tl, false], "%2Fdevicephoneverification%2Fmodacintro");
    ydResp = res.text;
    modErr = res.errStatus;
    if (ydResp.includes("[3,null,4]")) break;
    console.warn(`[RPC] mod ${rid2} 未返回 [3,null,4]（错误码 ${modErr}）`);
  }

  return { ok: true, rid, ydResp, tlFrom: from, initOk, modErr };
}
