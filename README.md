# Chrome MD Saver

**Save any page as Markdown — with all your form selections, combobox choices, and input values preserved.**

Some web-based AI agents can't parse Chrome's "Save as HTML" output. They eat Markdown. This extension bridges the gap: click once, get a `.md` file that an LLM can read instantly — combobox options, selected values, text fields, checkboxes, everything you filled in, exactly as the page renders.

## Features

- **Full-page capture** — every element, as rendered. Not just the initial HTML.
- **Interactive state preserved** — `<select>` options, `<input>` values, `<textarea>` content, `<details>` open/close, checkbox/radio state, contenteditable fields — all snapshot into the Markdown.
- **Two extraction modes** — Full Page (raw DOM) or Readable (Mozilla Readability for articles/docs). Toggle in options.
- **Three save methods** — Save Dialog (default), Auto-download, or Copy to Clipboard. Configure in options.
- **Shadow DOM flatting** — components that live in shadow roots get serialized too.
- **Lazy images resolved** — `data-src`, `data-srcset`, `data-original`, etc. → real `src` URLs.
- **Embedded raw HTML** — form elements (selects, inputs, textareas, checkboxes) that have no Markdown equivalent stay as HTML islands in the `.md`. Agents parse them fine.
- **Canvas rendered** — canvas elements are converted to inline PNG images.
- **SVG inlined** — SVG elements become fenced SVG code blocks.
- **Video → link** — video elements become `[title](src)` links with poster image.
- **6 permissions with justification** — `activeTab` (inject on click), `scripting` (execute capture), `downloads` (save files), `storage` (options persistence), `contextMenus` (right-click), `clipboardWrite` (copy to clipboard).
- **Configurable** — mode, save action, context menu, image handling, filename patterns — all in a clean options page.

## Installation

### From Chrome Web Store

_Link TBD — once published_

### Sideload (development)

1. Go to `chrome://extensions`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked**
4. Select the `chrome-md-saver` directory
5. Click the extension icon on any page to save

## Usage

| Action                         | Result                                                      |
| ------------------------------ | ----------------------------------------------------------- |
| Click toolbar icon             | Saves current page as `.md` (uses your default save method) |
| Right-click → Save as Markdown | Same, via context menu                                      |
| Options page                   | Configure mode, save method, image handling, and more       |

Set a custom keyboard shortcut at `chrome://extensions/shortcuts`.

### What gets preserved

| Page element                     | In the .md file                              |
| -------------------------------- | -------------------------------------------- |
| `<select>` drop-downs            | All options as raw HTML, selected one marked |
| `<input>` text, search, etc.     | Current text preserved                       |
| Checkboxes / radio buttons       | Checked/unchecked state preserved            |
| `<textarea>`                     | Content preserved                            |
| `<details>` collapsible sections | Open/closed state preserved                  |
| Contenteditable rich text        | Content preserved                            |
| `<canvas>`                       | Rendered as PNG image (best-effort)          |
| SVG                              | Inlined as SVG code block                    |
| `<video>`                        | Converted to link with poster                |
| Lazy / data-src images           | Resolved to real image URLs                  |
| Shadow DOM components            | Flattened into the document                  |
| Iframes                          | Converted to `[title](url)` link             |

## Configuration

Open extension options via right-click → Options, or `chrome://extensions` → Details → Extension options.

| Setting                 | Default     | Description                                               |
| ----------------------- | ----------- | --------------------------------------------------------- |
| Mode                    | `full-page` | `full-page` (raw DOM) or `readable` (article extraction)  |
| Default save action     | `dialog`    | `dialog` (Save As), `download` (auto), `clipboard` (copy) |
| Context menu            | `enabled`   | Show/hide the right-click menu entry                      |
| Embed images            | `link`      | `link` (reference), `base64` (inline), `skip` (omit)      |
| Include hidden elements | `yes`       | Elements with `display:none` or `hidden`                  |
| Filename pattern        | `{title}`   | Template — use `{title}`, `{url}`, `{date}`, `{time}`     |

Keyboard shortcut is managed by Chrome at `chrome://extensions/shortcuts`.

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 Iakov Kirilenko ([@iakov](https://github.com/iakov)).

---

## Development

### Prerequisites

- Node.js 22+
- Chrome 116+ (`minimum_chrome_version` in manifest)
- uv (Python package manager, for pre-commit)

### Setup

```bash
uv venv && source .venv/bin/activate
uv pip install pre-commit
pre-commit install
npm install
```

### Commands

| Command                | What it does                                  |
| ---------------------- | --------------------------------------------- |
| `npm run lint`         | ESLint on src/                                |
| `npm run lint:fix`     | ESLint auto-fix                               |
| `npm run format`       | Prettier write                                |
| `npm run format:check` | Prettier check                                |
| `npm run precommit`    | Lint + format check (same as pre-commit hook) |
| `npm run build`        | Build extension zip to dist/                  |

Vendored libraries in `src/lib/` are excluded from linting to preserve original formatting.

### Project structure

```
chrome-md-saver/
├── LICENSE                 # MIT
├── manifest.json           # MV3 extension manifest
├── src/
│   ├── common/
│   │   └── config.js       # Single source of truth — version, defaults, choices
│   ├── background.js       # Service worker — orchestration
│   ├── content/
│   │   ├── main.js         # Content script entry — pipeline orchestration
│   │   ├── snapshot.js     # Interactive state capture (select, input, textarea, details)
│   │   ├── shadow.js       # Shadow DOM flattening
│   │   ├── cleanup.js      # Junk removal, URL absolutization, canvas serialization, base64 inlining
│   │   └── markdown.js     # Turndown config + custom rules (keep form HTML, iframe→link, SVG→fence)
│   ├── lib/                # Vendored: turndown, turndown-plugin-gfm, readability
│   └── options/            # Options page (HTML + JS)
├── html/
│   └── offscreen.html      # Unused backup — File System Access bridge
├── icons/                  # 16/48/128 PNG icons
├── scripts/
│   └── build.js            # Auto-discovers files, zips to dist/
└── .github/workflows/      # CI + dependabot
```

### Non-obvious design decisions

These are not visible in the source code but critical to understand before making changes.

**Pipeline ordering is deliberate.** `snapshotFormState` and `flattenShadowDOM` run on the LIVE document because `document.cloneNode(true)` does NOT copy shadow roots — they must be extracted before cloning. Data-* attributes survive cloneNode, which is why we stamp state on the live DOM then clone.

**Form state snapshot happens before Readability.** In "readable" mode, Readability strips `<form>`, `<select>`, `<input>`, etc. entirely. We snapshot these elements from the clone, then append them as an open `<details>Form state snapshot</details>` block after the extracted article. This preserves the data without trying to re-insert it into the article flow.

**`importScripts` not ES modules (intentional).** The service worker uses `importScripts('common/config.js')` instead of `import` / `type: module`. This avoids compatibility issues with module service workers in some Chrome versions. `package.json` still declares `"type": "module"` because `scripts/build.js` uses ES imports — but all extension source files are classic scripts (`sourceType: 'script'` in ESLint).

**Data URI vs Blob URL for downloads.** `chrome.downloads.download` accepts data URIs for content under ~1.5 MB. Above that threshold, `URL.createObjectURL(new Blob(...))` is used. Data URIs are more reliable from service worker contexts but have a URL length limit. The threshold is in `background.js`'s `downloadFile()`.

**`offscreen.html` is dead code.** It exists as a backup for the `showSaveFilePicker` File System Access path, but the current implementation uses `chrome.downloads.download({ saveAs: true })` which shows the native save dialog. Delete when the download path is confirmed stable.

**Canvas serialization is best-effort.** `canvas.toDataURL()` throws for tainted canvases (cross-origin content drawn without CORS). Those are silently skipped — `<canvas>` elements are not in Turndown's `keep()` list, so they vanish from the markdown output entirely.

**Base64 image inlining is CORS-gated.** `inlineImagesBase64()` fetches images with `{ mode: 'cors', credentials: 'omit' }`. Images without CORS headers are left as external URLs. This is intentional — inlining a non-CORS image via `<canvas>` would taint it.

**Vendored libs are UMD globals, not npm modules.** `src/lib/turndown.js`, `turndown-plugin-gfm.js`, and `readability.js` are UMD scripts that register as globals (`TurndownService`, `turndownPluginGfm`, `Readability`). Readability's `module.exports` is a no-op (`typeof module === "undefined"` in content scripts). The npm `dependencies` in `package.json` are for reference only — the actual injected code is the vendored copies. `readability-readerable.js` in `src/lib/` is unreferenced dead code.

**File injection order matters.** `background.js` lists executeScript files in a specific sequence: config.js → vendored libs → content modules → main.js. Changing this order causes runtime errors.

**`autoOpen` option is declared in config but not implemented.** The `autoOpen` key exists in `APP_CONFIG.defaultOptions` but is never read by any code. Intended future feature. Remove from user-facing docs until implemented.

**ESLint ignores `src/lib/`.** Vendored libraries are excluded to preserve their original formatting. Only extension source files are linted.

### Debugging

Errors logged with `[MD Saver]` prefix in the service worker DevTools (`chrome://extensions` → extension card → **service worker** link). Console output survives only while DevTools is open.

| Signal             | Meaning                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------- |
| Green ✓ badge (3s) | Success                                                                                 |
| Red ✗ badge (3s)   | Error — check SW console                                                                |
| Nothing happens    | Restricted page (`chrome://`, `about:`, `devtools:`) where content scripts can't inject |

After code changes: reload the extension at `chrome://extensions` (↻ icon on the card).
