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
   - 插件会自动调用浏览器原生 `BarcodeDetector` 识别页面上的二维码；
   - 自动在后台向 Google 发送 `MypxBd` 与 `YDtwf ([null, uuid, dsh, 7, null, tl, false])` 数据包，拿到 `[3, null, 4]`（非 Android 设备回退短信验证状态）；
   - 自动将当前标签页的请求头与环境伪装为 **`iPad Mini`**（无需手动按 F12 切换设备），并重定向到 `uplevelingstep/selection?...&idv_xdevice=1`。

> [!TIP]
> **v1.2.0 提速建议**：二维码页的 `dsh` / `TL` 是短时令牌，**页面加载完成后 3 秒内点击**成功率最高。拖太久令牌会过期，表现为 RPC 返回错误码 `3`。

---

### 第 3 步：选择「短信 (Text message)」并输入手机号接码
1. 页面会自动跳转进带有单选框的 **验证方式选择页 (`/uplevelingstep/selection`)**：
   - 勾选 **Text message (SMS) / 短信**（或语音通话），点击下一步。
2. 在手机号输入框中填入你的接码手机号（支持任意国家/地区的接码平台号码或实体卡号），点击发送验证码。
3. 收到 `G-xxxxxx` 的 6 位数字验证码后填入并点击 **Next**，即可完成账号验证！
4. 验证通过后，回到 Cloud Shell 或 Antigravity / Gemini CLI 刷新即可正常使用。

---

## ❓ 三、常见问题与避坑指南 (FAQ & Troubleshooting)

### Q1: 为什么我从别的链接点进二维码页，点降级后又跳回了二维码？
- **原因**：只有从 `https://console.cloud.google.com/` 点击右上角 **Cloud Shell `[>_]` -> `Verify`** 唤出的二维码页，其 `continue` 参数才是纯净的 `https://accounts.google.com/uplevelingstep/selection?TL=...&authuser=0&flowName=GlifWebSignIn&sarp=1&scc=1`。请务必按「第 1 步」从 Cloud Shell 入口进入。

### Q2: 为什么插件默认伪装成 `iPad Mini` 而不是 `iPad Pro` 或桌面浏览器？
- **原因**：Google 的 `uplevelingstep/selection` 接口会校验 `User-Agent`：
  - 桌面端（Windows / macOS）以及 Chrome F12 中的 `iPad Pro 13` 发送的都是 `Macintosh; Intel Mac OS X` 桌面级 UA，Google 检测到桌面环境会无视 `idv_xdevice=1` 强行跳回二维码。
  - 而 `iPad Mini` 发送的是纯移动端 `iPad; CPU OS 16_6 like Mac OS X ... Mobile/15E148` 请求头，且在提交 6 位验证码的 `/_/IdvUplevelingUi/data/batchexecute` 接口上必须保持前后完全一致的 `iPad Mini` 请求头（已在 v1.1.0 中通过 `declarativeNetRequest` 全路径自动覆盖，无需手动开 F12）。

### Q3: 点击「一键降级」提示“未能在当前页面识别到二维码”怎么办？
- 请确认使用的是 **Chrome / Edge 88+** 浏览器（支持原生 `BarcodeDetector` 接口），并等待页面上的黑色二维码图案完全显示后再点击按钮。

### Q4: 提示 `TypeError: Failed to fetch` 是什么原因？（v1.2.0 已修复）
- **原因**：v1.1.0 的 `host_permissions` 只声明了 `g.co`、`accounts.google.com`、`console.cloud.google.com`。一旦短链重定向到未声明的域（如 `www.google.com`、`support.google.com`），MV3 会直接拦截并抛出 `Failed to fetch`，而原版会把这个底层错误原样显示出来。
- **修复**：v1.2.0 补齐了重定向链上的所有域，并且给每一次请求都加了「跳数标注」与一次自动重试。现在报错会明确写出断在哪一跳，例如：
  ```
  [consent#1] 请求失败 TypeError: Failed to fetch (accounts.google.com)
  ```

### Q5: 提示 `consent 未返回 UUID（实际 200）` 怎么办？（v1.2.0 已优化诊断）
- **先看错误详情里的 `ds:0` 值**。consent 页面返回 200 但内容是错误页，形如：
  ```js
  AF_initDataCallback({key: 'ds:0', data:[3], errorHasStatus: true,});
  ```
  `data:[3]` + `errorHasStatus:true` 表示服务端直接拒绝，页面里自然不会有 UUID。
- **错误码 `3` 的含义**：`MypxBd` / `YDtwf` 这类 RPC 调用被服务端拒绝。常见原因按可能性排序：
  1. **`dsh` / `TL` 令牌已过期** → 刷新二维码页，**3 秒内**重点按钮。
  2. **二维码短链已被使用**（扫过一次或刷新过页面后旧码即作废）→ 重新生成二维码。
  3. **Google 更换了 RPC 接口** → v1.2.0 会从页面动态读取 `AF_dataServiceRequests` 里声明的 RPC ID，并自动补上 `f.sid` / `bl` 参数；如果页面声明的 ID 也返回 `3`，说明是服务端准入策略变化，需要等插件跟进。
- **兜底方案**：错误面板上会出现 **「手动拼接并跳转（跳过 RPC）」** 按钮。它不依赖任何 RPC，直接按 `continue` → 清洗 → 追加 `&idv_xdevice=1` 跳到选择页。若服务端此前已注入过降级状态，这一步会直接进短信框；否则会被弹回二维码页。

### Q6: 手动拼接的 URL 规则是什么？
以二维码页地址栏为例：

```
https://accounts.google.com/v3/signin/challenge/iap/qrcode?TL=<外层TL>&authuser&cid=1
  &continue=https%3A%2F%2Faccounts.google.com%2Fuplevelingstep%2Fselection%3FTL%3D<内层TL>%26authuser%26continue%3D...&flowName=GlifWebSignIn
```

拼接分 4 步：
1. **取 `continue` 的值**（用内层 `selection` 那个 TL，不是外层的）；
2. **URL 解码**，把 `%3A` `%2F` `%26` 还原成 `:` `/` `&`；
3. **`&authuser`（空值）→ `&authuser=0`**；
4. **末尾追加 `&idv_xdevice=1`** ← 这一步才是触发短信选择的关键。

> 注意：只拼 `selection?TL=xxx` 而不带完整 `continue` 链，会直接返回 **400 请求无效**。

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
├── manifest.json               # Chrome Extension Manifest V3 配置文件
├── background.js               # DNR 全路径 iPad Mini 请求头伪装 + [3,null,4] RPC 注入
├── content.js                  # 悬浮控制面板 + BarcodeDetector 二维码识别 + URL 清洗跳转
├── ua_spoof.js                 # Main-world navigator 属性对齐
├── LICENSE                     # MIT 开源协议
└── README.md                   # 项目说明与图文教程
```

---

## 🧭 五、更新日志 (Changelog)

### v1.2.0
**修复**
- **`TypeError: Failed to fetch`**：补齐 `host_permissions`（新增 `www.google.com` / `google.com` / `support.google.com` / `myaccount.google.com`）。v1.1.0 在短链重定向到未声明域时会被 MV3 直接拦截。
- **TL 提取失败**：新增从**页面 URL 的 `TL=` 参数**读取（最可靠来源），并保留 `AF_dataServiceRequests` / 旧版 `ds:0` / `ADG-` / `WIZ_global_data.TL` 共 5 级回退。
- **RPC ID 硬编码**：改为从页面 `AF_dataServiceRequests.ds:0.id` **动态读取**，Google 换 ID 时无需改代码。
- **batchexecute 缺少必需参数**：补上 `f.sid`（`FdrFJe`）与 `bl`（`cfb2h`）。

**增强**
- 每次网络请求带**跳数标注**（`短链 g.co/verify` / `begin/initiate` / `consent#1` / `batchexecute:XXX`），失败时直接指出断点。
- 网络层失败**自动重试 1 次**（间隔 700ms），应对代理抖动。
- **解析服务端错误码**（`[3]` 等），不再把 RPC 失败误报成「TL 已失效」。
- `consent` 尝试 **3 种参数组合**，并记录每种的 `ds:0` 与 `errorHasStatus`。
- 短链失效时给出明确结论（「二维码已过期或已被使用」），而非继续盲跑。
- 面板新增 **「复制错误详情」** 与 **「手动拼接并跳转（跳过 RPC）」** 按钮。

**已知限制**
- 若 Google 侧调整了 `devicephoneverification` 的准入策略，导致 `MypxBd` / `YDtwf` / 页面声明的 RPC **全部返回错误码 `3`**，则自动降级无法完成。此时可尝试「手动拼接并跳转」，或在**二维码页加载后 3 秒内**重试（令牌未过期时成功率最高）。

### v1.1.0
- 首个公开版本：DNR 全路径 iPad Mini 伪装 + `MypxBd` / `YDtwf` 注入 `[3,null,4]`。

---

## 📄 License

Released under the [MIT License](./LICENSE).
