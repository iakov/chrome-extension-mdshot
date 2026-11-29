// SPDX-License-Identifier: MIT
/* exported cleanupDOM, serializeCanvases, inlineImagesBase64 */

/**
 * Clean a cloned document for markdown conversion:
 *  - remove scripts, styles, meta, noscript, hidden iframes
 *  - optionally strip hidden elements
 *  - resolve lazy-loaded images
 *  - absolutise every href / src / srcset / poster
 */
function cleanupDOM(doc, opts) {
  opts = opts || {};

  /* strip junk */
  var junk =
    'script, style, link[rel=stylesheet], meta, noscript, iframe[src^="data:"], [aria-hidden="true"]';
  /* Each member removes a different unwanted category:
       script/style/link/meta/noscript — no place in markdown
       iframe[src^="data:"] — data-URI iframes are invisible tracking/ads
       [aria-hidden="true"] — explicitly hidden from accessibility, unlikely meaningful */
  each(doc.querySelectorAll(junk), function (el) {
    el.remove();
  });

  /* optionally strip hidden elements */
  if (opts.includeHidden === false) {
    each(
      doc.querySelectorAll('[hidden], [style*="display: none"], [style*="display:none"]'),
      /* Both "display:none" and "display: none" are valid CSS; attr-substring
         selectors need exact match variants. */
      function (el) {
        el.remove();
      },
    );
  }

  /* resolve lazy images */
  var lazyAttrs = ['data-src', 'data-original', 'data-lazy-src', 'data-actualsrc'];
  each(doc.querySelectorAll('img'), function (img) {
    for (var a = 0; a < lazyAttrs.length; a++) {
      var v = img.getAttribute(lazyAttrs[a]);
      if (v) {
        img.setAttribute('src', v);
        break;
      }
    }
    var ss = img.getAttribute('data-srcset');
    /* data-srcset maps to srcset attribute, not src — handled separately
       because srcset values are comma-separated URL+descriptor pairs, not
       single URLs. */
    if (ss) {
      img.setAttribute('srcset', ss);
    }
  });

  /* absolutise URLs */
  absolutizeURLs(doc, opts.pageUrl || '');
}

/**
 * Replace every <canvas> with an <img> containing its pixel content
 * as a data URL.  Tainted canvases (cross-origin draws) produce a
 * blank image — we leave those as an <img> with alt text noting it.
 */
function serializeCanvases(doc) {
  each(doc.querySelectorAll('canvas'), function (cv) {
    try {
      var dataUrl = cv.toDataURL('image/png');
      var img = doc.createElement('img');
      img.setAttribute('src', dataUrl);
      img.setAttribute('alt', cv.getAttribute('aria-label') || 'Canvas content');
      /* carry over dimensions */
      if (cv.width) {
        img.setAttribute('width', cv.width);
      }
      if (cv.height) {
        img.setAttribute('height', cv.height);
      }
      cv.parentNode.replaceChild(img, cv);
    } catch (_) {
      /* tainted or detached — skip silently */
    }
  });
}

/**
 * Fetch same-origin images and inline them as base64 data URIs.
 * Cross-origin images that lack CORS headers are left as external URLs.
 *
 * Returns a Promise that resolves when all inlining attempts finish.
 */
function inlineImagesBase64(doc) {
  var imgs = doc.querySelectorAll('img[src]');
  var tasks = [];
  each(imgs, function (img) {
    var src = img.getAttribute('src');
    if (!src || src.indexOf('data:') === 0) {
      return;
    }
    tasks.push(tryInlineImage(img, src));
  });
  return Promise.all(tasks);
}

function tryInlineImage(img, src) {
  return new Promise(function (resolve) {
    try {
      fetch(src, { mode: 'cors', credentials: 'omit' })
        /* credentials: 'omit' prevents leaking private/authenticated images
           (e.g., photos behind login) into the exported markdown.  Only
           public CORS-allowing images are inlined. */
        .then(function (resp) {
          if (!resp.ok) {
            /* Non-OK response (404, 500, etc.) — image stays as external URL.
               Better a broken link than no markdown at all. */
            resolve();
            return;
          }
          return resp.blob();
        })
        .then(function (blob) {
          if (!blob) {
            resolve();
            return;
          }
          var reader = new FileReader();
          reader.onloadend = function () {
            img.setAttribute('src', reader.result);
            resolve();
          };
          reader.onerror = function () {
            resolve();
          };
          reader.readAsDataURL(blob);
        })
        .catch(function () {
          resolve();
        });
    } catch (_) {
      resolve();
    }
  });
}

/* ───── helpers ───── */

function each(nodes, fn) {
  for (var i = 0; i < nodes.length; i++) {
    fn(nodes[i]);
  }
}

function absolutizeURLs(doc, baseUrl) {
  if (!baseUrl) {
    return;
  }
  var base;
  try {
    base = new URL(baseUrl);
  } catch (_) {
    return;
  }

  var sel =
    'a[href], img[src], source[src], video[src], audio[src], [srcset], [poster], link[href]';
  each(doc.querySelectorAll(sel), function (el) {
    copyAbs(el, 'href', base);
    copyAbs(el, 'src', base);
    copyAbs(el, 'poster', base);
  });
}

function copyAbs(el, attr, base) {
  var v = el.getAttribute(attr);
  /* Excluded protocols:
     data: — already absolute, resolving would corrupt
     javascript: — security hazard (clickable javascript: links in markdown)
     # — anchor-only; resolving against base URL would break them
     mailto:/tel: — protocol URIs that must stay as-is */
  if (!v || /^(data:|javascript:|#|mailto:|tel:)/.test(v)) {
    return;
  }
  try {
    el.setAttribute(attr, new URL(v, base).href);
  } catch (_) {
    /* skip invalid */
  }
}
