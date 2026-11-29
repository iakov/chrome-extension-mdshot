// SPDX-License-Identifier: MIT
/* exported snapshotFormState */

/**
 * Snapshot interactive element state on the live DOM by stamping
 * data-* attributes.  These survive cloneNode(true) so the markdown
 * converter sees the current user-facing state, not the initial HTML.
 */
function snapshotFormState(doc) {
  /* --- <select> + <option> --- */
  var selects = doc.querySelectorAll('select');
  for (var si = 0; si < selects.length; si++) {
    var sel = selects[si];
    sel.dataset.selectedIndex = String(sel.selectedIndex);
    var opts = sel.querySelectorAll('option');
    for (var oi = 0; oi < opts.length; oi++) {
      var opt = opts[oi];
      if (opt.selected) {
        opt.dataset.selected = 'true';
      }
    }
  }

  /* --- <input> --- */
  var inputs = doc.querySelectorAll('input');
  for (var ii = 0; ii < inputs.length; ii++) {
    var inp = inputs[ii];
    var t = (inp.type || 'text').toLowerCase();
    if (t === 'checkbox' || t === 'radio') {
      inp.dataset.checked = inp.checked ? 'true' : 'false';
    } else if (
      t !== 'submit' &&
      t !== 'button' &&
      t !== 'reset' &&
      t !== 'file' &&
      t !== 'image' &&
      t !== 'hidden'
    ) {
      inp.dataset.value = inp.value;
    }
  }

  /* --- <textarea> --- */
  var tas = doc.querySelectorAll('textarea');
  for (var ti = 0; ti < tas.length; ti++) {
    tas[ti].dataset.value = tas[ti].value;
  }

  /* --- <details> --- */
  var details = doc.querySelectorAll('details');
  for (var di = 0; di < details.length; di++) {
    details[di].dataset.open = details[di].open ? 'true' : 'false';
  }

  /* --- [contenteditable] --- */
  var editables = doc.querySelectorAll('[contenteditable="true"], [contenteditable=""]');
  for (var ei = 0; ei < editables.length; ei++) {
    editables[ei].dataset.html = editables[ei].innerHTML;
  }
}
