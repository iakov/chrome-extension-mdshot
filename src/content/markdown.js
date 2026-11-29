// SPDX-License-Identifier: MIT
/* exported convertToMarkdown */

/**
 * Configure Turndown with custom rules and return the markdown string.
 * Globals expected: TurndownService, turndownPluginGfm (from vendored libs)
 */
function convertToMarkdown(html) {
  var td = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
    bulletListMarker: '-',
    linkStyle: 'inlined',
    blankReplacement: function (content, node) {
      /* Preserve empty block boundaries so adjacent sections don't collapse.
         Default turndown returns '' for all blanks, merging adjacent div wrappers. */
      return node.isBlock ? '\n\n' : '';
    },
  });

  /* GFM tables, strikethrough, task lists */
  td.use(turndownPluginGfm.gfm);

  /* Kept as raw HTML — no markdown equivalent */
  td.keep([
    'select',
    'option',
    'optgroup',
    'input',
    'textarea',
    'button',
    'datalist',
    'output',
    'progress',
    'meter',
    'details',
    'summary',
  ]);
  /* Structural HTML with no markdown equivalent */
  td.keep(['figure', 'figcaption', 'picture', 'source', 'template']);

  /* <iframe> → link */
  td.addRule('iframe', {
    filter: 'iframe',
    replacement: function (content, node) {
      var src = node.getAttribute('src') || '';
      var title = node.getAttribute('title') || src;
      if (!src) {
        return '';
      }
      return '\n[' + title + '](' + src + ')\n';
    },
  });

  /* <img> → markdown image, skip tracking pixels */
  td.addRule('images', {
    filter: 'img',
    replacement: function (content, node) {
      var src = node.getAttribute('src') || '';
      if (!src) {
        return '';
      }
      /* skip tiny / tracking pixels — 1px heuristic catches all common tracking
     pixels while preserving tiny icons (≥2px).  Legitimate 1×1 images are
     nearly always data URIs. */
      var w = parseInt(node.getAttribute('width'), 10);
      var h = parseInt(node.getAttribute('height'), 10);
      if ((w && w <= 1) || (h && h <= 1)) {
        return '';
      }
      var alt = node.getAttribute('alt') || '';
      return '![' + alt + '](' + src + ')';
    },
  });

  /* <svg> → fenced SVG block */
  td.addRule('svg', {
    filter: 'svg',
    replacement: function (content, node) {
      /* xmlSerializer produces valid SVG XML. outerHTML would HTML-serialize
     the SVG, breaking namespaces and self-closing elements. */
      try {
        return '\n```svg\n' + new XMLSerializer().serializeToString(node) + '\n```\n';
      } catch (_) {
        return '';
      }
    },
  });

  /* <video> → link + metadata */
  td.addRule('video', {
    filter: 'video',
    replacement: function (content, node) {
      var src = node.getAttribute('src') || '';
      var poster = node.getAttribute('poster') || '';
      var txt = node.getAttribute('title') || 'Video';
      var out = '\n[' + txt + '](' + (src || poster) + ')';
      if (poster && src) {
        /* Poster image inlined on same line keeps the video+poster visually
           grouped.  Two separate lines would add noise. */
        out += ' | Poster: ![](' + poster + ')';
      }
      return out + '\n';
    },
  });

  return td.turndown(html);
}
