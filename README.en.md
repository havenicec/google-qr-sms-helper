# Google QR SMS Helper (`google-qr-sms-helper`)

[简体中文](./README.md) | **English**

<p align="center">
  <img src="https://img.shields.io/badge/Manifest-V3-1a73e8?style=flat-square&logo=googlechrome&logoColor=white" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/Version-1.1.0-34a853?style=flat-square" alt="Version 1.1.0" />
  <img src="https://img.shields.io/badge/License-MIT-fbbc04?style=flat-square" alt="MIT License" />
  <img src="https://img.shields.io/badge/Platform-Chrome%20%7C%20Edge%20%7C%20Brave-ea4335?style=flat-square" alt="Platform" />
</p>

<p align="center">
  <b>Downgrade Google’s mandatory cross-device QR code verification on desktop (MO-SMS / GMS Constellation) back to the traditional process of entering a phone number to receive a 6-digit SMS verification code in one click.</b><br/>
  Switch Google's mandatory cross-device QR verification back to standard 6-digit SMS / Voice verification on desktop browsers.
</p>

---

## 📦 1. Installation

### Method 1: Download the release archive directly (recommended for beginners)
1. Go to this repository’s **[Releases page](https://github.com/havenicec/google-qr-sms-helper/releases/latest)**, download the latest `google-qr-sms-helper-v1.1.0.zip`, and extract it to a local folder.
2. Open Chrome / Edge / Brave, enter `chrome://extensions/` in the address bar, and press Enter.
3. Turn on the **Developer mode** switch in the upper-right corner of the page.
4. Click **Load unpacked** in the upper-left corner and select the folder you just extracted to complete the installation.

### Method 2: Install by cloning with Git
```bash
git clone https://github.com/havenicec/google-qr-sms-helper.git
```
Then enable Developer mode at `chrome://extensions/`, click Load unpacked, and select the `google-qr-sms-helper` directory.

---

## 🚀 2. Step-by-Step Illustrated Usage Guide

> [!IMPORTANT]
> **Essential prerequisite (must read)**: **Do not** downgrade directly from a QR code page opened by a third-party client (such as the Antigravity / Gemini Code Assist authorization page), because its `continue` parameter contains multiple nested redirects, and Google will intercept the request and redirect you back to the QR code.  
> **You must first open Google Cloud Console and bring up the native `Verify` window through Cloud Shell**! Once you complete SMS verification there, your Google account permissions will be unlocked globally, and you can then return to tools such as Antigravity and sign in smoothly.

### Step 1: Open Google Cloud Console and trigger Cloud Shell verification
1. Sign in to the Google account you need to verify in your browser and visit **[https://console.cloud.google.com/](https://console.cloud.google.com/)**.
2. As shown below, click the **Activate Cloud Shell terminal icon `[>_]`** in the navigation bar at the upper-right corner of the page (or directly click the **`1. Automatically click the Cloud Shell terminal icon`** button in the extension’s floating window at the lower-right corner of the page).
3. In the `Verify your account` window that appears at the bottom, click the blue **`Verify`** button:

![Cloud Shell Verify entry point illustration](./assets/cloud-shell-verify.png)

---

### Step 2: Click “Downgrade to SMS selection in one click” on the QR code page
1. After clicking `Verify`, Google’s QR code verification page (`/v3/signin/challenge/iap/qrcode`) will appear.
2. Wait for the QR code image to load, then click the **“⚡ Downgrade to SMS selection in one click”** button on the extension’s floating panel at the lower-right corner of the page:
   - The extension automatically invokes the browser’s native `BarcodeDetector` to recognize the QR code on the page;
   - It automatically sends the `MypxBd` and `YDtwf ([null, uuid, dsh, 7, null, tl, false])` data packets to Google in the background and obtains `[3, null, 4]` (the SMS verification fallback state for non-Android devices);
   - It automatically disguises the current tab’s request headers and environment as an **`iPad Mini`** (without having to manually press F12 and switch devices) and redirects to `uplevelingstep/selection?...&idv_xdevice=1`.

---

### Step 3: Select “Text message (SMS)” and enter a phone number to receive the code
1. The page will automatically redirect to the **verification method selection page (`/uplevelingstep/selection`)** with radio buttons:
   - Select **Text message (SMS)** (or voice call), then click Next.
2. Enter your phone number for receiving verification codes in the phone number field (numbers from verification-code receiving platforms or physical SIM cards from any country/region are supported), then click to send the verification code.
3. Once you receive the 6-digit numeric verification code in the form `G-xxxxxx`, enter it and click **Next** to complete account verification!
4. After successful verification, return to Cloud Shell or Antigravity / Gemini CLI and refresh to use them normally.

---

## ❓ 3. FAQ & Troubleshooting

### Q1: Why am I redirected back to the QR code after clicking downgrade when I entered the QR code page from another link?
- **Reason**: Only the QR code page opened by clicking **Cloud Shell `[>_]` -> `Verify`** in the upper-right corner of `https://console.cloud.google.com/` has a clean `continue` parameter of `https://accounts.google.com/uplevelingstep/selection?TL=...&authuser=0&flowName=GlifWebSignIn&sarp=1&scc=1`. Make sure to enter through Cloud Shell as described in Step 1.

### Q2: Why does the extension disguise itself as an `iPad Mini` by default rather than an `iPad Pro` or desktop browser?
- **Reason**: Google’s `uplevelingstep/selection` endpoint checks the `User-Agent`:
  - Desktop browsers (Windows / macOS) and the `iPad Pro 13` in Chrome’s F12 developer tools both send the desktop-class UA `Macintosh; Intel Mac OS X`. When Google detects a desktop environment, it ignores `idv_xdevice=1` and forcibly redirects back to the QR code.
  - The `iPad Mini`, however, sends the purely mobile request header `iPad; CPU OS 16_6 like Mac OS X ... Mobile/15E148`. The `iPad Mini` request headers must also remain completely consistent throughout the process at the `/_/IdvUplevelingUi/data/batchexecute` endpoint used to submit the 6-digit verification code (in v1.1.0, this is already automatically overridden across all paths using `declarativeNetRequest`, so there is no need to open F12 manually).

### Q3: What should I do if clicking “One-click downgrade” displays “Unable to detect a QR code on the current page”?
- Make sure you are using **Chrome / Edge 88+** (with native `BarcodeDetector` API support), and wait for the black QR code pattern on the page to be fully displayed before clicking the button.

---

## ✨ 4. Architecture & Workflow

```mermaid
sequenceDiagram
    participant U as Desktop Browser (User)
    participant E as Extension (Content + DNR)
    participant B as Background Service Worker
    participant G as Google Identity Backend

    U->>G: 1. Trigger Verify from Cloud Console (Cloud Shell)
    G-->>U: Render /v3/signin/challenge/iap/qrcode
    U->>E: 2. Click "⚡ Downgrade to SMS selection in one click"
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

## 📁 Project Structure

```text
google-qr-sms-helper/
├── assets/
│   └── cloud-shell-verify.png  # Cloud Shell Verify entry point illustration
├── manifest.json               # Chrome Extension Manifest V3 configuration file
├── background.js               # DNR iPad Mini request header spoofing across all paths + [3,null,4] RPC injection
├── content.js                  # Floating control panel + BarcodeDetector QR code recognition + URL cleanup and redirection
├── ua_spoof.js                 # Main-world navigator property alignment
├── LICENSE                     # MIT open-source license
└── README.md                   # Project description and illustrated guide
```

---

## 📄 License

Released under the [MIT License](./LICENSE).
