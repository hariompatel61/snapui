# SnapUI Privacy Policy

**Effective Date:** _________

This Privacy Policy explains how SnapUI ("we", "us", "our") collects, uses, and protects your information when you use the SnapUI Chrome Extension and associated services.

## 1. Information We Collect

### A. Data Processed Locally
SnapUI is designed to process most of its functionality locally within your browser.
* **Screenshots and Screen Recordings:** Images and videos captured using SnapUI are temporarily processed locally on your device.
* **XPaths and CSS Selectors:** The extension reads the Document Object Model (DOM) of the webpage you are currently viewing strictly to generate XPaths and selectors for elements you select. This data is not sent to our servers unless explicitly included in an AI bug report.
* **Browser Storage:** We use Chrome's local storage (`chrome.storage.local`) to save your preferences, selected AI provider, and recent XPaths/screenshots.

### B. Data Sent Externally
Certain features optionally require communicating with external services:
* **Cloud Storage (Imgur):** If you choose to upload a screenshot for sharing, the image data is uploaded to Imgur's API. Imgur has its own privacy practices governing hosted content. By using this feature, you agree to Imgur's Terms of Service and Privacy Policy.
* **AI Bug Reporting:** If you generate an AI bug report, the webpage URL, title, selected element XPath, the screenshot you've attached, and any notes you provide are sent securely to our backend server. This data is then sent to third-party AI providers (e.g., OpenAI or Anthropic) solely to generate the report.
* **Authentication and Billing:** To use premium features, we collect your email address, name, and subscription status via Supabase. Payment processing is handled by Razorpay.

## 2. How We Use the Information
We use the information we collect to:
* Provide, maintain, and improve the SnapUI extension features.
* Generate AI-powered bug reports upon your explicit request.
* Manage a history of your shared screenshots and bug reports if you create an account.
* Process premium subscription payments.
* Provide user support.

## 3. Data Retention and Security
We retain your account information and metadata for as long as your account is active. If a bug report is processed by AI, we do not permanently store the full DOM or unrelated page state. We rely on industry-standard security measures (including HTTPS/SSL and encrypted database connections) to protect your information.

## 4. Manifest V3 Permissions Justification
* **`tabs` and `activeTab`**: Required to capture screenshots, record the screen, and inject the XPath element inspector into the current webpage.
* **`storage`**: Required to store extension states and preferences locally.
* **`scripting`**: Required to interact with webpage elements to extract precise XPaths and selectors.
* **`contextMenus`**: Required to provide quick actions ("Copy XPath", "Report Bug") directly from the right-click menu.
* **`downloads`**: Required to save screenshots and webm recordings to your local filesystem.

## 5. Third-Party Services
We may share data strictly necessary to fulfill the requested feature with the following third parties:
* **OpenAI / Anthropic** (AI Bug Reports)
* **Imgur** (Screenshot hosting)
* **Supabase** (Database and Authentication)
* **Razorpay** (Payment Processing)
* **Vercel** (Backend and API Hosting)

We do **not** sell, rent, or trade your personal information or browsing history to third parties for marketing purposes.

## 6. Your Rights
Under applicable laws (such as GDPR or CCPA), you may have the right to request access to, correction of, or deletion of your personal data. You can exercise these rights by contacting us.

## 7. Contact Us
If you have any questions or concerns about this Privacy Policy, please contact us at:
[Your Email / Support Link]
