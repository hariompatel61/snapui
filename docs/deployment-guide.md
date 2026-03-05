# SnapUI Deployment Guide

## 1. Local Testing (Chrome Extension)
1. Open Chrome and navigate to `chrome://extensions/`
2. Turn on **Developer mode** in the top right corner.
3. Click **Load unpacked**.
4. Select the `snapui/extension` directory from your local machine.
5. The SnapUI extension is now installed. You can pin it to your toolbar.

## 2. Backend Setup
The backend runs on Node.js and manages Supabase Auth, Razorpay Billing, AI API Calls, and Cloudflare/Imgur Storage.

1. Open a terminal and navigate to the backend folder:
   ```bash
   cd backend
   npm install
   ```
2. Make a copy of the environment template:
   ```bash
   cp .env.example .env
   ```
   **Important:** Fill in `.env` with your real keys (OpenAI APIs, Imgur API, Supabase, Razorpay).
3. Start the backend:
   ```bash
   npm run dev
   ```
   The backend will run on `http://localhost:3001`

   *Note: In `extension/popup.js`, make sure the `BACKEND_URL` points to this local address during testing (`http://localhost:3001`), and switch to your production URL on deployment.*

## 3. Storage Setup (Imgur)
We use the Imgur free API for screenshot hosting. 
1. Go to `https://api.imgur.com/oauth2/addclient`
2. Register an application to get a `Client ID`.
3. In `extension/popup.js`, replace `YOUR_IMGUR_CLIENT_ID` with your new Imgur Client ID.

## 4. Next.js Dashboard
1. Navigate to the dashboard directory:
   ```bash
   cd dashboard
   npm install
   ```
2. Ensure you have the `.env` variables for your dashboard if needed.
3. Start the development server:
   ```bash
   npm run dev
   ```

## 5. Chrome Web Store Publishing
When you are ready to launch to 100k users:
1. Zip the `extension` folder.
2. Go to the [Chrome Developer Dashboard](https://chrome.google.com/webstore/devconsole/).
3. Create a new item and upload the `.zip` file.
4. Fill in the "Store Listing" details using the generated assets in `docs/store-description.md`.
5. Add your Privacy Policy URL (can be a Notion page, or part of your Next.js dashboard).
6. Submit for review (takes 1–3 days).
