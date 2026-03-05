// SnapUI Background Service Worker (Manifest V3)
// Handles context menus, tab capture coordination, message routing

// ─── Context Menu Setup ───────────────────────────────────────────────────────
chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.removeAll(() => {
        chrome.contextMenus.create({
            id: 'snapui-root',
            title: 'SnapUI',
            contexts: ['all']
        });

        chrome.contextMenus.create({
            id: 'copy-xpath-absolute',
            parentId: 'snapui-root',
            title: '📋 Copy Absolute XPath',
            contexts: ['all']
        });

        chrome.contextMenus.create({
            id: 'copy-xpath-relative',
            parentId: 'snapui-root',
            title: '📋 Copy Relative XPath',
            contexts: ['all']
        });

        chrome.contextMenus.create({
            id: 'copy-css-selector',
            parentId: 'snapui-root',
            title: '🎯 Copy CSS Selector',
            contexts: ['all']
        });

        chrome.contextMenus.create({
            id: 'separator-1',
            parentId: 'snapui-root',
            type: 'separator',
            contexts: ['all']
        });

        chrome.contextMenus.create({
            id: 'capture-screenshot',
            parentId: 'snapui-root',
            title: '📸 Capture Screenshot',
            contexts: ['all']
        });

        chrome.contextMenus.create({
            id: 'report-bug-ai',
            parentId: 'snapui-root',
            title: '🤖 Report Bug with AI',
            contexts: ['all']
        });
    });
});

// ─── Context Menu Click Handler ───────────────────────────────────────────────
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (!tab?.id) return;

    switch (info.menuItemId) {
        case 'copy-xpath-absolute':
        case 'copy-xpath-relative':
        case 'copy-css-selector': {
            // Ask content script for XPath of the right-clicked element
            try {
                const type = info.menuItemId.replace('copy-', '');
                await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    files: ['content.js']
                });
                chrome.tabs.sendMessage(tab.id, {
                    action: 'copyXpathFromContext',
                    type
                });
            } catch (e) {
                console.error('SnapUI: XPath error', e);
            }
            break;
        }

        case 'capture-screenshot': {
            try {
                const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
                    format: 'jpeg',
                    quality: 75
                });
                // Store screenshot and open popup
                await chrome.storage.local.set({
                    lastScreenshot: dataUrl,
                    lastScreenshotTs: Date.now()
                });
                chrome.action.openPopup();
            } catch (e) {
                console.error('SnapUI: Screenshot error', e);
            }
            break;
        }

        case 'report-bug-ai': {
            try {
                const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
                    format: 'jpeg',
                    quality: 75
                });
                await chrome.storage.local.set({
                    lastScreenshot: dataUrl,
                    lastScreenshotTs: Date.now(),
                    openTab: 'bug'
                });
                chrome.action.openPopup();
            } catch (e) {
                console.error('SnapUI: Bug report error', e);
            }
            break;
        }
    }
});

// ─── Message Router ───────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    switch (msg.action) {

        // Content script repots element XPath data
        case 'xpathData': {
            chrome.storage.local.set({ lastXpath: msg.data });
            sendResponse({ ok: true });
            break;
        }

        // Copy text to clipboard via offscreen or background hack
        case 'copyToClipboard': {
            copyToClipboard(msg.text).then(() => sendResponse({ ok: true }));
            return true;
        }

        // Show badge notification
        case 'setBadge': {
            chrome.action.setBadgeText({ text: msg.text });
            chrome.action.setBadgeBackgroundColor({ color: msg.color || '#6c63ff' });
            setTimeout(() => chrome.action.setBadgeText({ text: '' }), 3000);
            sendResponse({ ok: true });
            break;
        }
    }
});

// ─── Clipboard Helper ─────────────────────────────────────────────────────────
async function copyToClipboard(text) {
    try {
        // MV3: use the offscreen document approach for clipboard
        await chrome.offscreen?.createDocument?.({
            url: chrome.runtime.getURL('offscreen.html'),
            reasons: ['CLIPBOARD'],
            justification: 'Copy XPath to clipboard'
        }).catch(() => { });

        chrome.runtime.sendMessage({ action: '__copyText', text }).catch(() => { });
    } catch {
        // Fallback: write to storage so popup can copy it on next open
        chrome.storage.local.set({ pendingClipboard: text });
    }
}

// ─── Keep-alive ping (MV3 service worker may be killed) ──────────────────────
chrome.alarms.create('keepAlive', { periodInMinutes: 0.4 });
chrome.alarms.onAlarm.addListener(alarm => {
    if (alarm.name === 'keepAlive') {
        // No-op; just keeps the service worker alive
    }
});
