# SnapUI Chrome Web Store Publishing Guide

Follow this step-by-step procedure to publish the SnapUI extension to the Chrome Web Store.

## Step 1: Prepare the Extension Pack
1. Open your terminal and navigate to the root directory where the extension lives.
2. We need to create a `.zip` file of the **`extension/`** folder only. Do not zip the backend, dashboard, or docs.
3. Ensure no unnecessary files (like `.DS_Store` on Mac or development logs) are in the extension folder.

   **Windows Command (PowerShell):**
   ```powershell
   Compress-Archive -Path "D:\New folder\snapui\extension\*" -DestinationPath "D:\New folder\snapui\snapui-build.zip"
   ```

## Step 2: Pay the Developer Fee (If First Time)
1. Go to the [Chrome Developer Dashboard](https://chrome.google.com/webstore/devconsole/).
2. Sign in with your Google Account.
3. If this is your first time publishing, you must pay a one-time $5 developer registration fee.

## Step 3: Create a New Item
1. In the Developer Dashboard, click the blue **"+ New Item"** button in the top right.
2. Select or drag-and-drop the `snapui-build.zip` file you just created.
3. Click **Upload**.

## Step 4: Fill Out the Store Listing
Once uploaded, you will be on the Store Listing page. Open `docs/store-description.md` from this project and copy-paste the content:

1. **Title:** Paste the exact title (`SnapUI – Screenshot, XPath & AI Bug Reporter`).
2. **Summary:** Paste the Short Description.
3. **Detailed Description:** Paste the full description with emojis and bullet points.
4. **Category:** Select `Developer Tools`.
5. **Language:** English.

## Step 5: Upload Graphic Assets
Chrome requires specific image dimensions. 

1. **Store Icon (128x128):** You can use `extension/icons/icon128.png`.
2. **Screenshots:** Take 1280x800px screenshots of SnapUI in action:
   - Showing the popup overlay taking a screenshot.
   - Showing the Fabric.js Annotation canvas.
   - Showing the right-click Context Menu copying an XPath.
   - Showing the AI Bug Report panel.
3. **Promo Tile (440x280):** Create a clean graphic with the SnapUI logo and name.

*(Tip: You can use Figma or Canva to easily meet these exact dimensions).*

## Step 6: Privacy Practices (CRITICAL)
Google strictly reviews extension privacy. You must fill this out carefully to match the `manifest.json`.

1. Go to the **Privacy Practices** tab on the left menu.
2. **Single Purpose:** "SnapUI is a developer and QA productivity tool that allows users to capture screenshots, record their screen, pick CSS/XPath selectors, and generate AI bug reports."
3. **Permissions Justification:** You must justify every permission in Manifest V3:
   - `activeTab` & `tabs`: Required to capture the visible tab for screenshots and recording, and to execute the element inspector script.
   - `storage`: Required to save user settings (selected AI provider, last captured XPath).
   - `scripting`: Required to inject the XPath picker script onto pages.
   - `contextMenus`: Required to show "Copy XPath" and "Capture Screenshot" on right-click.
   - `downloads`: Required to save screenshots and recordings to the user's local disk.
4. **Data Usage:**
   - Check *Personal communications* (if applying to user notes).
   - Check *Website content* (because we read the DOM to get XPaths and capture screens).
   - **Important:** Check the box asserting you are NOT selling data to third parties.

## Step 7: Submit for Review
1. Save your draft.
2. Click **"Submit for Review"** in the top right.
3. The review process usually takes **1 to 3 days**, though it can take longer for Manifest V3 extensions that require extensive permissions (like `activeTab` and `scripting`).

## Post-Approval Checklist
- Once approved, the extension will be live at a public Chrome Web Store URL.
- Take that URL and add it to your Next.js Dashboard landing page so users can download it.
- Update your `viewer/index.html` file to point the "Install" buttons to your real live Chrome Web Store link.
