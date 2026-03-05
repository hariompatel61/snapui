// SnapUI Content Script
// Injected into every page - handles element inspection, XPath extraction, context menu coordination

(function () {
    'use strict';

    // Prevent double inject
    if (window.__snapuiInjected) return;
    window.__snapuiInjected = true;

    // Load xpath.js utilities if not already loaded
    let xpathUtils = window.SnapUIXPath;

    // ─── Inline XPath utilities (in case xpath.js not yet loaded) ──────────────
    if (!xpathUtils) {
        function getAbsoluteXPath(element) {
            if (!element || element.nodeType !== Node.ELEMENT_NODE) return '';
            if (element.tagName.toLowerCase() === 'html') return '/html';
            const parts = [];
            let current = element;
            while (current && current.nodeType === Node.ELEMENT_NODE) {
                const tag = current.tagName.toLowerCase();
                let index = 1; let sibling = current.previousSibling;
                while (sibling) {
                    if (sibling.nodeType === Node.ELEMENT_NODE && sibling.tagName.toLowerCase() === tag) index++;
                    sibling = sibling.previousSibling;
                }
                let total = 0; let sib = current.parentNode?.firstChild;
                while (sib) {
                    if (sib.nodeType === Node.ELEMENT_NODE && sib.tagName.toLowerCase() === tag) total++;
                    sib = sib.nextSibling;
                }
                parts.unshift(total > 1 ? `${tag}[${index}]` : tag);
                current = current.parentNode;
            }
            return '/' + parts.join('/');
        }

        function getRelativeXPath(element) {
            if (!element) return '';
            if (element.id) return `//*[@id="${element.id}"]`;
            const testId = element.getAttribute('data-testid');
            if (testId) return `//*[@data-testid="${testId}"]`;
            const name = element.getAttribute('name');
            if (name) return `//${element.tagName.toLowerCase()}[@name="${name}"]`;
            const ariaLabel = element.getAttribute('aria-label');
            if (ariaLabel) return `//${element.tagName.toLowerCase()}[@aria-label="${ariaLabel}"]`;
            const text = element.textContent?.trim().substring(0, 40);
            if (text) return `//${element.tagName.toLowerCase()}[contains(text(),"${text.replace(/"/g, '\\"')}")]`;
            return getAbsoluteXPath(element);
        }

        function getCSSSelector(element) {
            if (!element) return '';
            if (element.id) return `#${CSS.escape(element.id)}`;
            const testId = element.getAttribute('data-testid');
            if (testId) return `[data-testid="${testId}"]`;
            const parts = []; let current = element;
            while (current && current.nodeType === Node.ELEMENT_NODE && current.tagName !== 'HTML') {
                let selector = current.tagName.toLowerCase();
                if (current.id) { parts.unshift(`#${CSS.escape(current.id)}`); break; }
                const classes = Array.from(current.classList).slice(0, 2).map(c => `.${CSS.escape(c)}`).join('');
                if (classes) selector += classes;
                parts.unshift(selector);
                current = current.parentElement;
            }
            return parts.join(' > ');
        }

        xpathUtils = { getAbsoluteXPath, getRelativeXPath, getCSSSelector };
    }

    // ─── Inspection Overlay ─────────────────────────────────────────────────────
    let overlay = null;
    let isInspecting = false;
    let lastTarget = null;

    function createOverlay() {
        if (overlay) return;
        overlay = document.createElement('div');
        overlay.id = '__snapui_overlay';
        overlay.style.cssText = `
      position: fixed !important;
      pointer-events: none !important;
      z-index: 2147483647 !important;
      border: 2px solid #6c63ff !important;
      background: rgba(108, 99, 255, 0.1) !important;
      border-radius: 3px !important;
      transition: all 0.08s ease !important;
      box-shadow: 0 0 0 1px rgba(108,99,255,0.5) !important;
    `;

        const label = document.createElement('div');
        label.id = '__snapui_label';
        label.style.cssText = `
      position: absolute !important;
      top: -26px !important;
      left: 0 !important;
      background: #6c63ff !important;
      color: #fff !important;
      font-size: 11px !important;
      font-family: monospace !important;
      padding: 2px 8px !important;
      border-radius: 4px !important;
      white-space: nowrap !important;
      pointer-events: none !important;
      z-index: 2147483648 !important;
    `;
        overlay.appendChild(label);
        document.documentElement.appendChild(overlay);
    }

    function removeOverlay() {
        if (overlay) { overlay.remove(); overlay = null; }
    }

    function highlightElement(el) {
        if (!el || !overlay) return;
        const rect = el.getBoundingClientRect();
        overlay.style.left = rect.left + 'px';
        overlay.style.top = rect.top + 'px';
        overlay.style.width = rect.width + 'px';
        overlay.style.height = rect.height + 'px';
        overlay.style.display = 'block';

        const label = overlay.querySelector('#__snapui_label');
        const tag = el.tagName.toLowerCase();
        const id = el.id ? `#${el.id}` : '';
        const cls = el.classList.length ? '.' + el.classList[0] : '';
        if (label) label.textContent = `${tag}${id}${cls}`;
    }

    function startInspection() {
        isInspecting = true;
        createOverlay();
        document.documentElement.style.cursor = 'crosshair';
        document.addEventListener('mouseover', onMouseOver, true);
        document.addEventListener('mouseout', onMouseOut, true);
        document.addEventListener('click', onElementClick, true);
        document.addEventListener('keydown', onKeyDown, true);
    }

    function stopInspection() {
        isInspecting = false;
        removeOverlay();
        document.documentElement.style.cursor = '';
        document.removeEventListener('mouseover', onMouseOver, true);
        document.removeEventListener('mouseout', onMouseOut, true);
        document.removeEventListener('click', onElementClick, true);
        document.removeEventListener('keydown', onKeyDown, true);
    }

    function onMouseOver(e) {
        lastTarget = e.target;
        highlightElement(e.target);
    }

    function onMouseOut() {
        if (overlay) overlay.style.display = 'none';
    }

    function onKeyDown(e) {
        if (e.key === 'Escape') stopInspection();
    }

    function onElementClick(e) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        const el = e.target;
        captureElementData(el);
        stopInspection();
    }

    function captureElementData(el) {
        const data = {
            absolute: xpathUtils.getAbsoluteXPath(el),
            relative: xpathUtils.getRelativeXPath(el),
            css: xpathUtils.getCSSSelector(el),
            tag: el.tagName?.toLowerCase() || '',
            id: el.id || '',
            classes: Array.from(el.classList).join(' ') || ''
        };

        chrome.storage.local.set({ lastXpath: data });
        chrome.runtime.sendMessage({ action: 'xpathData', data });
    }

    // ─── Message Listener ───────────────────────────────────────────────────────
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
        switch (msg.action) {

            case 'startInspect':
                startInspection();
                sendResponse({ ok: true });
                break;

            case 'stopInspect':
                stopInspection();
                sendResponse({ ok: true });
                break;

            case 'copyXpathFromContext': {
                // The context menu was clicked — we need to know which element was right-clicked
                // We use lastTarget tracked by mouseover
                if (!lastTarget) { sendResponse({ ok: false }); break; }
                const data = {
                    absolute: xpathUtils.getAbsoluteXPath(lastTarget),
                    relative: xpathUtils.getRelativeXPath(lastTarget),
                    css: xpathUtils.getCSSSelector(lastTarget),
                    tag: lastTarget.tagName?.toLowerCase() || '',
                    id: lastTarget.id || '',
                    classes: Array.from(lastTarget.classList).join(' ') || ''
                };

                chrome.storage.local.set({ lastXpath: data });

                // Copy the requested type to clipboard
                let textToCopy = '';
                if (msg.type === 'xpath-absolute') textToCopy = data.absolute;
                else if (msg.type === 'xpath-relative') textToCopy = data.relative;
                else if (msg.type === 'css-selector') textToCopy = data.css;

                if (textToCopy) {
                    navigator.clipboard.writeText(textToCopy).catch(() => {
                        // Fallback: create temp input
                        const inp = document.createElement('textarea');
                        inp.value = textToCopy;
                        document.body.appendChild(inp);
                        inp.select();
                        document.execCommand('copy');
                        inp.remove();
                    });
                    showCopyToast(`Copied: ${textToCopy.substring(0, 50)}…`);
                }

                sendResponse({ ok: true });
                break;
            }

            case 'getPageContext': {
                sendResponse({
                    url: window.location.href,
                    title: document.title,
                    metaDescription: document.querySelector('meta[name="description"]')?.content || '',
                    h1: document.querySelector('h1')?.textContent?.trim() || ''
                });
                break;
            }
        }
        return true;
    });

    // ─── Context tracking for right-click ──────────────────────────────────────
    document.addEventListener('mouseover', e => { lastTarget = e.target; }, true);
    document.addEventListener('contextmenu', e => { lastTarget = e.target; }, true);

    // ─── Copy Toast ─────────────────────────────────────────────────────────────
    function showCopyToast(message) {
        let toast = document.getElementById('__snapui_toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = '__snapui_toast';
            toast.style.cssText = `
        position: fixed !important;
        bottom: 20px !important;
        right: 20px !important;
        background: #1e2330 !important;
        border: 1px solid rgba(108,99,255,0.4) !important;
        color: #e8eaf0 !important;
        font-family: Inter, -apple-system, sans-serif !important;
        font-size: 12px !important;
        padding: 10px 16px !important;
        border-radius: 8px !important;
        z-index: 2147483647 !important;
        max-width: 320px !important;
        box-shadow: 0 8px 24px rgba(0,0,0,0.4) !important;
        transition: opacity 0.3s !important;
        display: flex !important;
        align-items: center !important;
        gap: 8px !important;
      `;
            document.documentElement.appendChild(toast);
        }
        toast.innerHTML = `<span>📋</span><span>${message}</span>`;
        toast.style.opacity = '1';
        clearTimeout(toast._timeout);
        toast._timeout = setTimeout(() => { toast.style.opacity = '0'; }, 2500);
    }

})();
