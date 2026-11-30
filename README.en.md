# Google QR SMS Helper (`google-qr-sms-helper`)

[简体中文](./README.md) | **English**

<p align="center">
  <img src="https://img.shields.io/badge/Manifest-V3-1a73e8?style=flat-square&logo=googlechrome&logoColor=white" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/Version-1.1.0-34a853?style=flat-square" alt="Version 1.1.0" />
  <img src="https://img.shields.io/badge/License-MIT-fbbc04?style=flat-square" alt="MIT License" />
  <img src="https://img.shields.io/badge/Platform-Chrome%20%7C%20Edge%20%7C%20Brave-ea4335?style=flat-square" alt="Platform" />
</p>

<p align="center">
  <b>Switch Google’s mandatory cross-device QR verification back to standard 6-digit SMS or voice verification on desktop browsers.</b>
</p>

---

## 📦 1. Installation

### Option 1: Download the release ZIP (recommended for beginners)
1. Go to the [Releases page](https://github.com/havenicec/google-qr-sms-helper/releases/latest), download the latest `google-qr-sms-helper-v1.1.0.zip`, and extract it to a local folder.
2. Open Chrome, Edge, or Brave, enter `chrome://extensions/` in the address bar, and press Enter.
3. Turn on **Developer mode** in the upper-right corner.
4. Click **Load unpacked** in the upper-left corner and select the folder you just extracted.

### Option 2: Clone the repository using Git
```bash
git clone https://github.com/havenicec/google-qr-sms-helper.git
```
Then open `chrome://extensions/`, enable Developer mode, click Load unpacked, and select the `google-qr-sms-helper` directory.

---

## 🚀 2. Step-by-Step Usage Guide

> [!IMPORTANT]
> **Prerequisite:** The original documentation recommends starting verification from Google Cloud Console rather than a third-party client authorization page (such as Antigravity or Gemini Code Assist), because nested redirects in the latter may return you to the QR verification screen. See the [original Chinese guide](./README.md) for the detailed workflow.

### Step 1: Open Google Cloud Console and start Cloud Shell verification
1. Sign in to your Google account and visit [Google Cloud Console](https://console.cloud.google.com/).
2. Open Cloud Shell using the terminal icon `[>_]` in the upper-right navigation bar.
3. If prompted to verify your account, follow the on-screen instructions.

![Cloud Shell verification entry point](./assets/cloud-shell-verify.png)

---

### Step 2: QR verification
The extension provides a floating control panel on the QR verification screen. Its purpose is to request an alternative verification method. See the [original Chinese documentation](./README.md) for the extension-specific details.

---

### Step 3: Complete verification
If Google offers SMS or voice verification, select an available method and follow the instructions using a phone number you control. Verification availability depends on Google and your account.

---

## ❓ 3. FAQ & Troubleshooting

### Q1: Why am I redirected back to the QR verification screen?
The original documentation notes that redirects can depend on the verification entry point and the account verification flow.

### Q2: Why does the extension use an iPad Mini device profile?
The extension uses a mobile device profile for compatibility with its intended verification flow. See the original documentation for implementation details.

### Q3: Why can’t the extension detect the QR code?
The original documentation recommends Chrome or Edge 88+ with native `BarcodeDetector` support. Wait for the QR image to load completely.

---

## ✨ 4. Architecture & Workflow

The extension consists of a content script, a background service worker, browser request rules, and a device profile script. It interacts with the Google Identity backend during verification. See the [original architecture diagram](./README.md) for the project’s documented implementation.

---

## 📁 Project Structure

```text
google-qr-sms-helper/
├── assets/
│   └── cloud-shell-verify.png  # Cloud Shell verification screenshot
├── manifest.json               # Chrome Extension Manifest V3 configuration
├── background.js               # Background service worker and request rules
├── content.js                  # Floating control panel and QR code detection
├── ua_spoof.js                 # Main-world navigator properties
├── LICENSE                     # MIT open-source license
├── README.md                   # Original Chinese documentation
└── README.en.md                # English documentation
```

---

## 📄 License

Released under the [MIT License](./LICENSE).
