// SPDX-License-Identifier: MIT
/* exported APP_CONFIG */

/* APP_CONFIG — single source of truth for extension metadata and default options.
 *
 * Every other file reads from here.  The only exception is manifest.json,
 * which Chrome requires to carry its own "version" field — the build script
 * validates they match.
 *
 * This file is loaded as a standalone script in three contexts:
 *   - service worker  via importScripts('common/config.js')
 *   - options page   via <script src="../common/config.js">
 *   - content script via executeScript files: ['src/common/config.js', ...]
 */
var APP_CONFIG = {
  /* extension metadata — must match manifest.json */
  name: 'Chrome MD Saver',
  version: '26.11.30',
  id: 'chrome-md-saver',

  /* default user-facing options, written to chrome.storage.sync on first install */
  defaultOptions: {
    mode: 'full-page',
    saveAction: 'dialog',
    contextMenu: true,
    embedImages: 'link',
    includeHidden: true,
    filenamePattern: '{title}',
  },

  /* allowed values for each option (for validation / options UI) */
  optionChoices: {
    mode: ['full-page', 'readable'],
    saveAction: ['dialog', 'download', 'clipboard'],
    contextMenu: [true, false],
    embedImages: ['link', 'base64', 'skip'],
    includeHidden: [true, false],
    filenamePattern: [] /* free-form text */,
  },
};
