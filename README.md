# Google QR SMS Helper (`google-qr-sms-helper`)

<p align="center">
  <img src="https://img.shields.io/badge/Manifest-V3-1a73e8?style=flat-square&logo=googlechrome&logoColor=white" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/Version-1.2.0-34a853?style=flat-square" alt="Version 1.2.0" />
  <img src="https://img.shields.io/badge/License-MIT-fbbc04?style=flat-square" alt="MIT License" />
  <img src="https://img.shields.io/badge/Platform-Chrome%20%7C%20Edge%20%7C%20Brave-ea4335?style=flat-square" alt="Platform" />
</p>

<p align="center">
  <b>将 Google 桌面端强制跨设备扫码验证（MO-SMS / GMS Constellation）一键降级回传统的「输入手机号接收 6 位短信验证码」流程。</b><br/>
  Switch Google's mandatory cross-device QR verification back to standard 6-digit SMS / Voice verification on desktop browsers.
</p>

---

## 📦 一、安装教程 (Installation)

### 方式 1：直接下载 Release 压缩包（推荐新手）
1. 前往本仓库的 **[Releases 页面](https://github.com/havenicec/google-qr-sms-helper/releases/latest)**，下载最新的 `google-qr-sms-helper-v1.2.0.zip` 并解压到本地文件夹。
2. 打开 Chrome / Edge / Brave 浏览器，在地址栏输入 `chrome://extensions/` 并回车。
3. 打开页面右上角的 **「开发者模式 (Developer mode)」** 开关。
4. 点击左上角的 **「加载已解压的扩展程序 (Load unpacked)」**，选中刚才解压出来的文件夹即可完成安装。

### 方式 2：通过 Git 克隆安装
```bash
git clone https://github.com/havenicec/google-qr-sms-helper.git
```
然后在 `chrome://extensions/` 中开启「开发者模式」，点击「加载已解压的扩展程序」并选择 `google-qr-sms-helper` 目录。

---

## 🚀 二、保姆级图文使用教程 (Step-by-Step Usage Guide)

> [!IMPORTANT]
> **核心前提（必看）**：**不要**直接从第三方客户端（如 Antigravity / Gemini Code Assist 授权页）弹出的二维码页面降级（因为其 `continue` 参数包含多层嵌套重定向，会被 Google 重新拦截回二维码）。  
> **必须先打开 Google Cloud Console 通过 Cloud Shell 唤出原生的 `Verify` 窗口**！在这里过完一次短信验证后，你的 Google 账号权限将全局解锁，再回 Antigravity 等工具登录即可直接丝滑通过。

### 第 1 步：打开 Google Cloud Console 并唤起 Cloud Shell 验证
1. 在浏览器中登录你需要验证的 Google 账号，访问 **[https://console.cloud.google.com/](https://console.cloud.google.com/)**。
2. 如下图所示，点击页面右上角导航栏的 **「激活 Cloud Shell」终端图标 `[>_]`**（或者直接点击页面右下角插件悬浮窗里的 **`1. 自动点击 Cloud Shell 终端图标`** 按钮）。
3. 在底部弹出的 `Verify your account` 窗口中，点击蓝色的 **`Verify`** 按钮：

![Cloud Shell Verify 入口示意](./assets/cloud-shell-verify.png)

---

### 第 2 步：在二维码页面点击「一键降级到短信选择框」
1. 点击 `Verify` 后，会弹出 Google 的二维码验证页面（`/v3/signin/challenge/iap/qrcode`）。
2. 等待二维码图片加载出来后，点击页面右下角插件悬浮面板上的 **「⚡ 一键降级到短信选择框」** 按钮：
   - 插件会自动优先从页面文本/HTML 提取验证链接（若未提取到，则在支持原生 `BarcodeDetector` 的平台自动识别二维码图片），并通过同源 `/shorturl`（或后台兜底）展开 `g.co/verify/*` 短链；
   - 默认不开启 UA 伪装（0 条规则，不干扰正常 Google 登录与 Cloud Shell）；点击降级时才临时开启移动端请求头伪装并清理全部 11 个 `Sec-CH-UA-*` Client Hints 头（失败时自动回滚关闭）；
   - 自动在页内同源向 Google 发送 `MypxBd` 与 `YDtwf ([null, uuid, dsh, 7, null, tl, false])` 数据包，拿到 `[3, null, 4]`（非 Android 设备回退短信验证状态）；
   - 将当前降级链路的请求头与 `navigator` 环境伪装为 **`iPad Mini`**（无需手动按 F12 切换设备），并重定向到 `uplevelingstep/selection?...&idv_xdevice=1`。

---

### 第 3 步：选择「短信 (Text message)」并输入手机号接码
1. 页面会自动跳转进带有单选框的 **验证方式选择页 (`/uplevelingstep/selection`)**：
   - 勾选 **Text message (SMS) / 短信**（或语音通话），点击下一步。
2. 在手机号输入框中填入你的接码手机号（支持任意国家/地区的接码平台号码或实体卡号），点击发送验证码。
3. 收到 `G-xxxxxx` 的 6 位数字验证码后填入并点击 **Next**，即可完成账号验证！
4. 验证通过后，回到 Cloud Shell 或 Antigravity / Gemini CLI 刷新即可正常使用（如需继续普通登录，可在面板点击 **「恢复桌面环境」** 清除伪装状态）。

---

## ❓ 三、常见问题与避坑指南 (FAQ & Troubleshooting)

### Q1: 为什么我从别的链接点进二维码页，点降级后又跳回了二维码？
- **原因**：只有从 `https://console.cloud.google.com/` 点击右上角 **Cloud Shell `[>_]` -> `Verify`** 唤出的二维码页，其 `continue` 参数才是纯净的 `https://accounts.google.com/uplevelingstep/selection?TL=...&authuser=0&flowName=GlifWebSignIn&sarp=1&scc=1`。请务必按「第 1 步」从 Cloud Shell 入口进入。

### Q2: 为什么插件默认伪装成 `iPad Mini` 而不是 `iPad Pro` 或桌面浏览器？为什么还要清理全部 11 个 `Sec-CH-UA-*` 头？
- **原因**：Google 的 `uplevelingstep/selection` 接口会校验 `User-Agent` 与 Client Hints 请求头：
  - 桌面端（Windows / macOS）以及 Chrome F12 中的 `iPad Pro 13` 发送的都是 `Macintosh; Intel Mac OS X` 桌面级 UA，Google 检测到桌面环境会无视 `idv_xdevice=1` 强行跳回二维码。
  - 而 `iPad Mini` 发送的是纯移动端 `iPad; CPU OS 16_6 like Mac OS X ... Mobile/15E148` 请求头，且在提交 6 位验证码的 `/_/IdvUplevelingUi/data/batchexecute` 接口上必须保持前后一致的 `iPad Mini` 请求头。
  - 在新版 Chrome / Edge / 反指纹浏览器中，Google 通过 `Accept-CH` 还会额外请求 `Sec-CH-UA-Form-Factors`（会暴露 `"Desktop"`）、`Sec-CH-UA-WoW64` 与 `Sec-CH-UA-Full-Version`。插件已通过 `declarativeNetRequest` 统一移除全部 **11 个 `Sec-CH-UA-*` 头**，且默认 0 规则按需启用，避免普通桌面会话被污染。

### Q3: 点击「一键降级」提示“未能在当前页面识别到二维码”怎么办？
- 请等待页面上的黑色二维码图案完全显示后再点击按钮。
- **Windows / Linux 版 Chromium 并未实现原生 `BarcodeDetector`**（目前只有 ChromeOS / Android / macOS 支持），所以在这两个平台上插件会优先靠「从页面文本与 HTML 里正则提取二维码链接」工作。若仍提示识别失败，请按 F5 刷新页面，确认二维码已经渲染完成再点。

### Q4: 点击后只提示 `A listener indicated an asynchronous response by returning true, but the message channel closed before a response was received` 怎么办？
- **原因**：v1.1.0 把「读验证页取参数」和三次 `batchexecute` RPC 全部放在 service worker 里跑。MV3 的 Service Worker 随时可能被浏览器回收/重启，消息通道一关，面板就只能拿到这条什么信息都没有的空错误。
- **v1.2.0 起**：降级流程改为**在二维码页面内直接执行**（同源 `fetch`，自动带 cookie），不再依赖消息通道；`g.co/verify/*` 短链也优先在页内通过同源 `/shorturl` 展开（后台跨域 `fetch` 作为兜底）。失败时面板会直接显示卡在哪一步（`读取验证页` / `解析 SNlM0e / Qzxixc / TL` / `RPC MypxBd` / `取 consent 里的 UUID` / `RPC YDtwf`），并带上页面长度和缺失的参数名，方便判断是「页面没加载完」还是「Google 改了字段名」。

### Q5: 点击 Cloud Shell 的 `Verify` 按钮时短暂出现 `about:blank`，或刷新 Cloud Shell 卡住转圈怎么办？
- **原因**：
  1. Cloud Shell 的 `Verify` 按钮会通过 `window.open(..., "_blank")` 先开一个 `about:blank` 占位，随后经 `/v3/signin/continue` → `/uplevelingstep/selection` → `/signin/continue` 多跳客户端重定向进入二维码页，代理延迟下前面 5–10 秒可能处于空白加载中；
  2. 如果旧版插件曾长期对 `accounts.google.com/*` 开启全局伪装，或 `shell.cloud.google.com` 自身的 Service Worker（`sw.js`）在重载时卡住，也会导致 `about:blank` / 白屏转圈。
- **解决办法**：先点击面板上的 **「恢复桌面环境」**（当前版本默认已改为按需开启，不干扰正常会话），然后**关闭卡住的标签页**，在新标签页直接访问 `https://shell.cloud.google.com/` 并等待几秒跳转即可。


---

## ✨ 四、技术原理与工作流 (Architecture & Workflow)

```mermaid
sequenceDiagram
    participant U as Desktop Browser (User)
    participant E as Extension (Content + DNR)
    participant B as Background Service Worker
    participant G as Google Identity Backend

    U->>G: 1. Trigger Verify from Cloud Console (Cloud Shell)
    G-->>U: Render /v3/signin/challenge/iap/qrcode
    U->>E: 2. Click "⚡ 一键降级到短信选择框"
    E->>E: Decode QR Canvas/Image via native BarcodeDetector
    E->>B: Send QR URL (devicephoneverification/begin)
    B->>G: POST MypxBd (SelectNextVerificationMethod -> consent)
    B->>G: GET /devicephoneverification/consent (extract request UUID)
    B->>G: POST YDtwf [null, uuid, dsh, 7, null, tl, false]
    G-->>B: Return ["wrb.fr", "YDtwf", "[3, null, 4]"] (Non-Android Fallback)
    B-->>E: Fallback state locked
    E->>G: Redirect to uplevelingstep/selection?...&idv_xdevice=1 (with iPad Mini UA)
    G-->>U: Render SMS / Voice Radio Selection & 6-Digit Code Input
```

---

## 📁 目录结构 (Project Structure)

```text
google-qr-sms-helper/
├── assets/
│   └── cloud-shell-verify.png  # Cloud Shell Verify 入口示意图
├── tests/
│   ├── compat.test.cjs         # 核心兼容性与降级流程单元测试
│   └── local-fixes.test.cjs    # 短链展开、Client Hints 清理与按需伪装单元测试
├── manifest.json               # Chrome Extension Manifest V3 配置文件
├── qr-core.js                  # 降级核心逻辑（content script 与 service worker 共用）
├── background.js               # 按需 DNR iPad Mini/iPhone UA 伪装（清理全部 11 个 Client Hints）+ 兜底执行
├── content.js                  # 悬浮控制面板 + 恢复桌面环境按钮 + 页内短链展开与降级
├── ua_spoof.js                 # 仅在降级链路内对齐 Main-world navigator 属性
├── LICENSE                     # MIT 开源协议
└── README.md                   # 项目说明与图文教程
```

---

## 📄 License

Released under the [MIT License](./LICENSE).
