// SnapUI XPath Utilities
// Used by both content.js and popup.js

/**
 * Get absolute XPath for an element
 * e.g. /html/body/div[2]/main/button[1]
 */
function getAbsoluteXPath(element) {
    if (!element || element.nodeType !== Node.ELEMENT_NODE) return '';
    if (element.tagName.toLowerCase() === 'html') return '/html';

    const parts = [];
    let current = element;

    while (current && current.nodeType === Node.ELEMENT_NODE) {
        const tag = current.tagName.toLowerCase();
        let index = 1;
        let sibling = current.previousSibling;

        while (sibling) {
            if (sibling.nodeType === Node.ELEMENT_NODE && sibling.tagName.toLowerCase() === tag) {
                index++;
            }
            sibling = sibling.previousSibling;
        }

        // Count total siblings to decide if index is needed
        let total = 0;
        let sib = current.parentNode?.firstChild;
        while (sib) {
            if (sib.nodeType === Node.ELEMENT_NODE && sib.tagName.toLowerCase() === tag) total++;
            sib = sib.nextSibling;
        }

        parts.unshift(total > 1 ? `${tag}[${index}]` : tag);
        current = current.parentNode;
    }

    return '/' + parts.join('/');
}

/**
 * Get relative/smart XPath for an element
 * Prefers id, data-testid, name, aria-label attributes
 * e.g. //button[@id='submit-btn']
 */
function getRelativeXPath(element) {
    if (!element) return '';

    // Check for unique id
    if (element.id) {
        return `//*[@id="${element.id}"]`;
    }

    // Check for data-testid (common in React/Vue)
    const testId = element.getAttribute('data-testid');
    if (testId) return `//*[@data-testid="${testId}"]`;

    // Check for name attribute (inputs, forms)
    const name = element.getAttribute('name');
    if (name) return `//${element.tagName.toLowerCase()}[@name="${name}"]`;

    // Check for aria-label
    const ariaLabel = element.getAttribute('aria-label');
    if (ariaLabel) return `//${element.tagName.toLowerCase()}[@aria-label="${ariaLabel}"]`;

    // Check for role
    const role = element.getAttribute('role');
    if (role) return `//${element.tagName.toLowerCase()}[@role="${role}"]`;

    // Fallback: use text content (first 50 chars)
    const text = element.textContent?.trim().substring(0, 50);
    if (text && text.length < 50) {
        return `//${element.tagName.toLowerCase()}[contains(text(),"${text.replace(/"/g, '\\"')}")]`;
    }

    // Last resort: build partial path from parent with id
    let current = element;
    const parts = [];
    while (current && current.nodeType === Node.ELEMENT_NODE) {
        const tag = current.tagName.toLowerCase();
        if (current.id) {
            parts.unshift(`//*[@id="${current.id}"]`);
            break;
        }
        parts.unshift(tag);
        current = current.parentElement;
    }

    return '//' + parts.join('/');
}

/**
 * Get CSS Selector for an element
 * Prefers #id, [data-testid], then builds nth-child path
 */
function getCSSSelector(element) {
    if (!element) return '';
    if (element.id) return `#${CSS.escape(element.id)}`;

    const testId = element.getAttribute('data-testid');
    if (testId) return `[data-testid="${testId}"]`;

    const parts = [];
    let current = element;

    while (current && current.nodeType === Node.ELEMENT_NODE && current.tagName !== 'HTML') {
        let selector = current.tagName.toLowerCase();

        if (current.id) {
            selector = `#${CSS.escape(current.id)}`;
            parts.unshift(selector);
            break;
        }

        const classes = Array.from(current.classList)
            .filter(c => !c.match(/^(js-|is-|has-)/)) // skip state classes
            .slice(0, 2)
            .map(c => `.${CSS.escape(c)}`)
            .join('');

        if (classes) {
            selector += classes;
        } else {
            // Use nth-child as fallback
            const parent = current.parentElement;
            if (parent) {
                const siblings = Array.from(parent.children).filter(s => s.tagName === current.tagName);
                if (siblings.length > 1) {
                    const idx = siblings.indexOf(current) + 1;
                    selector += `:nth-of-type(${idx})`;
                }
            }
        }

        parts.unshift(selector);
        current = current.parentElement;
    }

    return parts.join(' > ');
}

// Export for use in content.js (as regular functions, not modules)
if (typeof window !== 'undefined') {
    window.SnapUIXPath = { getAbsoluteXPath, getRelativeXPath, getCSSSelector };
}
