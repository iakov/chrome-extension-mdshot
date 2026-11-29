// SPDX-License-Identifier: MIT
/* global snapshotFormState, flattenShadowDOM, cleanupDOM, convertToMarkdown,
   serializeCanvases, inlineImagesBase64 */

/**
 * Content script entry point.
 * - Injected by the service worker on demand.
 * - Guards against duplicate injection via __mdSaverInjected flag.
 * - Listens for "save-page" message, runs the full capture pipeline,
 *   sends "page-content" result back to the service worker.
 */
(function () {
  if (window.__mdSaverInjected) {
    return;
  }
  window.__mdSaverInjected = true;

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (msg.type === 'ping') {
      sendResponse({ pong: true });
      return;
    }
    if (msg.type === 'save-page') {
      /* fire-and-forget — run() sends result via chrome.runtime.sendMessage */
      run(msg.options || {});
      sendResponse({ received: true });
      return;
    }
  });

  async function run(options) {
    try {
      /* 1. snapshot interactive state on the LIVE document */
      snapshotFormState(document);

      /* 2. flatten shadow DOM into the LIVE document (before clone) */
      flattenShadowDOM(document);

      /* 3. deep-clone the document */
      var docClone;
      try {
        docClone = document.cloneNode(true);
      } catch (_) {
        /* cloneNode throws for cross-origin iframe content, some custom elements
           with broken cloneNode, or circular refs.  Fallback re-parses outerHTML
           which loses shadow/flattening state, but still produces output. */
        var outer = document.documentElement.outerHTML;
        var d = document.implementation.createHTMLDocument('');
        d.documentElement.innerHTML = outer;
        docClone = d;
      }

      /* 4. extract mode */
      var mode = options.mode || 'full-page';
      var html;

      if (mode === 'readable') {
        html = extractReadable(docClone);
        if (!html) {
          /* Readability returned null (not an article).  Fall back to full-page
             silently — better than showing an error badge. */
          html = '<!DOCTYPE html>\n' + docClone.documentElement.outerHTML;
        }
      } else {
        html = '<!DOCTYPE html>\n' + docClone.documentElement.outerHTML;
      }

      /* 5. re-parse into a clean document */
      var cleanDoc = parseHTML(html);
      cleanupDOM(cleanDoc, {
        includeHidden: options.includeHidden !== false,
        pageUrl: document.URL,
      });

      /* 6. serialize canvases to <img> data URIs */
      serializeCanvases(cleanDoc);

      /* 7. optionally inline images as base64 */
      if (options.embedImages === 'base64') {
        await inlineImagesBase64(cleanDoc);
      }

      html = '<!DOCTYPE html>\n' + cleanDoc.documentElement.innerHTML;

      /* 8. convert to markdown */
      var md = convertToMarkdown(html);

      /* 9. wrap with front-matter style header */
      var title = document.title || 'untitled';
      var url = document.URL;
      var full = '# ' + title + '\n\n' + url + '\n\n---\n\n' + md;

      /* 10. send back */
      chrome.runtime.sendMessage({
        type: 'page-content',
        markdown: full,
        title: title,
        url: url,
        stats: { chars: full.length },
      });
    } catch (err) {
      chrome.runtime.sendMessage({
        type: 'page-content',
        error: err.message,
      });
    }
  }

  function extractReadable(docClone) {
    try {
      /* Snapshot any form elements from the clone before Readability strips them */
      var formHtml = '';
      var forms = docClone.querySelectorAll('select, input, textarea');
      if (forms.length > 0) {
        var containers = {};
        for (var fi = 0; fi < forms.length; fi++) {
          /* Heuristic: find the closest form container.  These selectors cover
             common patterns (<form>, class*="form", id*="form") but are not
             exhaustive.  Over-matching slurps unrelated content; under-matching
             loses state. */
          var parent = forms[fi].closest(
            'form, div[class*="form"], section[id*="form"], div[id*="form"]',
          );
          if (parent) {
            var key = parent.tagName + '#' + (parent.id || '') + '.' + (parent.className || '');
            containers[key] = parent;
          }
        }
        var keys = Object.keys(containers);
        if (keys.length > 0) {
          formHtml += '\n<details open="true">\n<summary>Form state snapshot</summary>\n';
          for (var ki = 0; ki < keys.length; ki++) {
            formHtml += containers[keys[ki]].outerHTML + '\n';
          }
          formHtml += '</details>\n';
        }
      }

      var readDoc = document.implementation.createHTMLDocument('');
      readDoc.documentElement.innerHTML = docClone.documentElement.innerHTML;
      /* Insert <base> with real URL so Readability resolves relative image/link
         URLs correctly.  Without it Readability uses the about:blank baseURI of
         the freshly-created document. */
      var base = readDoc.createElement('base');
      base.href = document.URL;
      readDoc.head.appendChild(base);

      var article = new Readability(readDoc).parse();
      if (!article || !article.content) {
        return null;
      }

      var content = article.content;
      /* Append form snapshot if we have one */
      if (formHtml) {
        content = content + '\n' + formHtml;
      }

      return (
        '<!DOCTYPE html>\n<html><head><base href="' +
        escapeAttr(document.URL) +
        '"><title>' +
        escapeHtml(article.title || '') +
        '</title></head><body>' +
        content +
        '</body></html>'
      );
    } catch (_) {
      return null;
    }
  }

  function parseHTML(str) {
    /* createHTMLDocument is used instead of DOMParser because DOMParser is
       unavailable in some content-script contexts (sandboxed frames).
       innerHTML assignment skips HTML restructuring (<html>/<head>/<body>) but
       that's fine — we only need element-level queries. */
    var d = document.implementation.createHTMLDocument('');
    d.documentElement.innerHTML = str;
    return d;
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function escapeAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }
})();
