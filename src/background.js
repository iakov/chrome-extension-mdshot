// SPDX-License-Identifier: MIT
/* Service worker — orchestrates page-saving lifecycle.
 *
 * Triggered by:
 *   - toolbar icon click  (action.onClicked)
 *   - context menu click  (contextMenus.onClicked)
 *
 * Injects content script on demand (ping-before-inject),
 * receives "page-content" message, then dispatches to
 * the configured save method (dialog / download / clipboard).
 */

/* global APP_CONFIG */

/* Load single source of truth for all defaults */
importScripts('common/config.js');

var DEFAULT_OPTIONS = APP_CONFIG.defaultOptions;

/* ──────────────────────────── bootstrap ──────────────────────────── */
chrome.runtime.onInstalled.addListener(function () {
  /* get(null) returns ALL keys so we can detect first-run (empty object).
     get(DEFAULT_OPTIONS) would always return defaults, masking the distinction. */
  chrome.storage.sync.get(null, function (stored) {
    if (Object.keys(stored).length === 0) {
      chrome.storage.sync.set(DEFAULT_OPTIONS);
    }
  });
  buildContextMenu();
});

/* ─────────────────────── toolbar icon click ──────────────────────── */
chrome.action.onClicked.addListener(function (tab) {
  savePage(tab)['catch'](function (err) {
    console.error('[MD Saver] savePage error:', err);
    showBadge(tab && tab.id, false);
  });
});

/* ──────────────────────── context menu click ─────────────────────── */
chrome.contextMenus.onClicked.addListener(function (info, tab) {
  if (info.menuItemId === 'save-as-markdown' && tab) {
    savePage(tab)['catch'](function (err) {
      console.error('[MD Saver] savePage error:', err);
      showBadge(tab && tab.id, false);
    });
  }
});

/* ──────── context menu visibility when options change ────────────── */
chrome.storage.onChanged.addListener(function (changes) {
  if (changes.contextMenu) {
    buildContextMenu();
  }
});

function buildContextMenu() {
  chrome.contextMenus.removeAll(function () {
    chrome.storage.sync.get('contextMenu', function (stored) {
      if (stored.contextMenu !== false) {
        chrome.contextMenus.create({
          id: 'save-as-markdown',
          title: 'Save page as Markdown',
          contexts: ['page'],
        });
      }
    });
  });
}

/* ──────────────────────── core save flow ─────────────────────────── */
async function savePage(tab) {
  if (!tab || !tab.id) {
    return;
  }

  /* Check for restricted pages where injection is impossible */
  if (/^(chrome|about|edge|devtools):/i.test(tab.url || '')) {
    console.error('[MD Saver] Cannot save restricted page:', tab.url);
    showBadge(tab.id, false);
    return;
  }

  var options = await getOptions();

  /* ping-before-inject */
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'ping' });
    chrome.tabs.sendMessage(tab.id, { type: 'save-page', options: options });
    return;
  } catch (_) {
    /* not injected → inject */
  }

  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: [
      'src/common/config.js',
      'src/lib/turndown.js',
      'src/lib/turndown-plugin-gfm.js',
      'src/lib/readability.js',
      'src/content/shadow.js',
      'src/content/snapshot.js',
      'src/content/cleanup.js',
      'src/content/markdown.js',
      'src/content/main.js',
    ],
  });

  chrome.tabs.sendMessage(tab.id, { type: 'save-page', options: options }, function () {
    var err = chrome.runtime.lastError;
    if (err) {
      console.error('[MD Saver] Message failed after injection:', err);
      showBadge(tab.id, false);
    }
  });
}

/* ──────────── receive page content from content script ───────────── */
chrome.runtime.onMessage.addListener(function (msg, sender) {
  if (msg.type !== 'page-content') {
    return;
  }

  var tabId = sender.tab ? sender.tab.id : null;

  if (msg.error) {
    console.error('[MD Saver] Capture failed:', msg.error);
    showBadge(tabId, false);
    return;
  }

  showBadge(tabId, true);
  setTimeout(function () {
    clearBadge(tabId);
  }, 3000);
  dispatchSave(msg);
});

/* ────────────────────── save method dispatch ─────────────────────── */
async function dispatchSave(msg) {
  var options = await getOptions();
  var filename = buildFilename(options.filenamePattern || '{title}', msg);

  switch (options.saveAction) {
    case 'download':
      downloadFile(msg.markdown, filename, false);
      break;
    case 'clipboard':
      saveClipboard(msg.markdown);
      break;
    case 'dialog':
    default:
      downloadFile(msg.markdown, filename, true);
      break;
  }
}

/* ──── downloadFile — shared by dialog and auto-download ──────────── */
function downloadFile(content, filename, saveAs) {
  var url;
  if (content.length > 1500000) {
    var blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    url = URL.createObjectURL(blob);
  } else {
    url = 'data:text/markdown;charset=utf-8,' + encodeURIComponent(content);
  }
  chrome.downloads.download({
    url: url,
    filename: filename,
    saveAs: saveAs,
  });
}

/* ──── method 3: clipboard via injected script ────────────────────── */
function saveClipboard(content) {
  /* clipboard API is restricted to document contexts — service workers can't use it.
     We inject a tiny function into the page's content-script world instead. */
  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    if (!tabs[0]) {
      return;
    }
    chrome.scripting.executeScript({
      target: { tabId: tabs[0].id },
      func: function (text) {
        /* navigator.clipboard requires user focus; the execCommand fallback is
           for contexts where writeText fails silently (no selection, no focus).
           execCommand('copy') is deprecated in Chrome 120+ but remains the
           only reliable fallback. */
        navigator.clipboard.writeText(text)['catch'](function () {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.left = '-9999px';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        });
      },
      args: [content],
    });
  });
}

/* ─────────────────────── helpers ─────────────────────────────────── */

function getOptions() {
  return new Promise(function (resolve) {
    chrome.storage.sync.get(DEFAULT_OPTIONS, function (stored) {
      resolve(stored);
    });
  });
}

function buildFilename(pattern, msg) {
  var now = new Date();
  var dateStr = now.toISOString().slice(0, 10);
  var timeStr = now.toISOString().slice(11, 19).replace(/:/g, '-');
  var safeTitle = (msg.title || 'page')
    .replace(/[<>:"/\\|?*]/g, '_') /* Strip Windows-forbidden chars — cross-platform safety */
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

  return (
    pattern
      .replace('{title}', safeTitle)
      .replace('{url}', msg.url || '')
      .replace('{date}', dateStr)
      .replace('{time}', timeStr)
      .replace(/[<>:"/\\|?*]/g, '_') + '.md'
  );
}

function showBadge(tabId, ok) {
  if (!tabId) {
    return;
  }
  chrome.action.setBadgeText({ text: ok ? '\u2713' : '\u2717', tabId: tabId });
  chrome.action.setBadgeBackgroundColor({ color: ok ? '#0a0' : '#c00', tabId: tabId });
}

function clearBadge(tabId) {
  if (tabId) {
    chrome.action.setBadgeText({ text: '', tabId: tabId });
  }
}
