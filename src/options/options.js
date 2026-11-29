// SPDX-License-Identifier: MIT
/**
 * Options page: read / write chrome.storage.sync.
 * Requires APP_CONFIG from ../common/config.js (loaded via <script> in options.html).
 */

/* global APP_CONFIG */

(function () {
  var defaults = APP_CONFIG.defaultOptions;

  function init() {
    chrome.storage.sync.get(defaults, function (stored) {
      setVal('mode', stored.mode);
      setVal('saveAction', stored.saveAction);
      setVal('contextMenu', stored.contextMenu);
      setVal('embedImages', stored.embedImages);
      setVal('includeHidden', stored.includeHidden);
      setVal('filenamePattern', stored.filenamePattern);
    });

    var els = document.querySelectorAll('select, input[type="checkbox"], input[type="text"]');
    /* Both events: 'change' for select/checkbox (fires on blur/toggle),
     'input' for text field (real-time).  Trade-off: 'input' triggers
     storage write per keystroke, acceptable for the low-traffic options page. */
    for (var i = 0; i < els.length; i++) {
      els[i].addEventListener('change', save);
      els[i].addEventListener('input', save);
    }
  }

  function save() {
    var data = {
      mode: getVal('mode'),
      saveAction: getVal('saveAction'),
      contextMenu: getVal('contextMenu'),
      embedImages: getVal('embedImages'),
      includeHidden: getVal('includeHidden'),
      filenamePattern: getVal('filenamePattern'),
    };
    chrome.storage.sync.set(data, function () {
      showStatus();
    });
  }

  function setVal(id, val) {
    var el = document.getElementById(id);
    if (!el) {
      return;
    }
    if (el.type === 'checkbox') {
      el.checked = val === true || val === 'true';
    } else {
      el.value = val;
    }
  }

  function getVal(id) {
    var el = document.getElementById(id);
    if (!el) {
      return null;
    }
    if (el.type === 'checkbox') {
      return el.checked;
    }
    return el.value;
  }

  var statusTimer = null;
  function showStatus() {
    var s = document.getElementById('status');
    if (!s) {
      return;
    }
    s.classList.add('visible');
    clearTimeout(statusTimer);
    statusTimer = setTimeout(function () {
      s.classList.remove('visible');
    }, 2000);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
