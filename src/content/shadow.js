// SPDX-License-Identifier: MIT
/* exported flattenShadowDOM */

/**
 * Walk the DOM, find all elements with open shadow roots, and
 * clone their shadow content into the light DOM so it survives
 * serialization (cloneNode / outerHTML).
 */
function flattenShadowDOM(root) {
  /* TreeWalker avoids materializing a static NodeList (memory).
     :defined pseudoclass is not equivalent — it matches constructed state,
     not shadow root presence. */
  var hosts = [];
  var walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null, false);
  while (walker.nextNode()) {
    var el = walker.currentNode;
    if (el.shadowRoot) {
      hosts.push(el);
    }
  }
  for (var i = 0; i < hosts.length; i++) {
    var host = hosts[i];
    try {
      var shadowClone = host.shadowRoot.cloneNode(true);
      var wrapper = document.createElement('template');
      /* Declarative shadow DOM format (<template shadowroot="open">) preserves
         the shadow boundary for future parsers.  Direct append would lose the
         boundary info, making shadow content indistinguishable from light DOM. */
      wrapper.setAttribute('shadowroot', 'open');
      while (shadowClone.firstChild) {
        wrapper.appendChild(shadowClone.firstChild);
      }
      host.appendChild(wrapper);
    } catch (_) {
      /* skip inaccessible roots */
    }
  }
}
