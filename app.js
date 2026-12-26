/* SplitKit - client-side text splitter. No network calls. */
(function () {
  'use strict';

  var STORE_KEY = 'splitkit.session.v1';
  var PROSE_CHARS_PER_TOKEN = 5.5;
  var CODE_CHARS_PER_TOKEN = 2.01;

  var $ = function (id) { return document.getElementById(id); };

  var sourceText = $('sourceText');
  var statChars = $('statChars');
  var statWords = $('statWords');
  var statTokens = $('statTokens');
  var modeTabs = document.querySelectorAll('.mode-tab');
  var amountLabel = $('amountLabel');
  var amountInput = $('amount');
  var stepButtons = document.querySelectorAll('.step-btn');
  var presetChips = document.querySelectorAll('.chip');
  var savedNote = $('savedNote');
  var resetSavedBtn = $('resetSavedBtn');
  var splitBtn = $('splitBtn');
  var clearBtn = $('clearBtn');
  var messageEl = $('message');
  var resultsEl = $('results');
  var pieceSummary = $('pieceSummary');

  var DEFAULTS = { mode: 'chars', amount: 4000 };
  var state = { mode: DEFAULTS.mode, amount: DEFAULTS.amount };

  /* ---------- settings persistence (browser only) ---------- */

  function normalizeMode(mode) {
    return mode === 'pieces' ? 'pieces' : 'chars';
  }

  function normalizeAmount(n) {
    n = Math.floor(Number(n));
    return isFinite(n) && n >= 1 ? n : null;
  }

  function loadSettings() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (!data) return;
      var mode = normalizeMode(data.mode);
      var amount = normalizeAmount(data.amount);
      if (amount === null) return;
      state.mode = mode;
      state.amount = amount;
    } catch (e) { /* storage blocked or bad data */ }
  }

  function storeSettings() {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify({ mode: state.mode, amount: state.amount }));
      savedNote.textContent = 'Saved in this browser: ' + setPhrase(state.mode, state.amount) + '.';
    } catch (e) {
      savedNote.textContent = 'Saving is off in this browser. Settings last for this page view.';
    }
  }

  function clearStoredSettings() {
    try { window.localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
    savedNote.textContent = 'Saved settings cleared. Back to defaults.';
  }

  function setPhrase(mode, amount) {
    var n = amount.toLocaleString('en-US');
    return mode === 'pieces' ? (n + (amount === 1 ? ' piece' : ' pieces')) : (n + ' characters per piece');
  }

  /* ---------- text stats ---------- */

  function countWords(text) {
    var m = text.trim().match(/\S+/g);
    return m ? m.length : 0;
  }

  function tokenRange(chars) {
    if (chars === 0) return '0';
    var low = Math.max(1, Math.round(chars / PROSE_CHARS_PER_TOKEN));
    var high = Math.max(low, Math.round(chars / CODE_CHARS_PER_TOKEN));
    return '~' + low.toLocaleString('en-US') + ' to ' + high.toLocaleString('en-US');
  }

  function refreshStats() {
    var text = sourceText.value;
    statChars.textContent = text.length.toLocaleString('en-US');
    statWords.textContent = countWords(text).toLocaleString('en-US');
    statTokens.textContent = tokenRange(text.length);
  }

  /* ---------- split engine ---------- */

  function chunkBySize(text, size) {
    var out = [];
    for (var i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
    return out;
  }

  function chunkByCount(text, count) {
    if (!text.length) return [];
    if (count > text.length) count = text.length;
    var base = Math.floor(text.length / count);
    var extra = text.length % count;
    var out = [];
    var at = 0;
    for (var i = 0; i < count; i++) {
      var size = base + (i < extra ? 1 : 0);
      out.push(text.slice(at, at + size));
      at += size;
    }
    return out;
  }

  /* ---------- UI state ---------- */

  function renderMode() {
    for (var i = 0; i < modeTabs.length; i++) {
      var tab = modeTabs[i];
      var on = tab.dataset.mode === state.mode;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    amountLabel.textContent = state.mode === 'pieces' ? 'Number of pieces' : 'Characters per piece';
    amountInput.value = state.amount;
    renderChips();
  }

  function renderChips() {
    for (var i = 0; i < presetChips.length; i++) {
      var chip = presetChips[i];
      var on = chip.dataset.mode === state.mode && Number(chip.dataset.value) === state.amount;
      chip.classList.toggle('is-active', on);
    }
    refreshSummary();
  }

  function refreshSummary() {
    if (!resultsEl.children.length) {
      pieceSummary.textContent = 'Nothing split yet.';
      return;
    }
    var count = resultsEl.children.length;
    pieceSummary.textContent = count + (count === 1 ? ' piece' : ' pieces') + ' ready.';
  }

  function showMessage(msg) {
    messageEl.textContent = msg || '';
  }

  /* ---------- clipboard ---------- */

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return legacyCopy(text); }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  /* ---------- results ---------- */

  function buildPiece(piece, index, total) {
    var box = document.createElement('article');
    box.className = 'piece';

    var top = document.createElement('div');
    top.className = 'piece-top';

    var meta = document.createElement('div');
    meta.className = 'piece-meta';

    var title = document.createElement('strong');
    title.textContent = 'Piece ' + (index + 1) + ' of ' + total;
    meta.appendChild(title);

    var size = document.createElement('span');
    size.textContent = piece.length.toLocaleString('en-US') + ' characters';
    meta.appendChild(size);
    top.appendChild(meta);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy-btn';
    btn.textContent = 'Copy';
    btn.addEventListener('click', function () {
      copyText(piece).then(function (ok) {
        if (!ok) {
          btn.textContent = 'Copy failed';
          return;
        }
        btn.textContent = 'Copied';
        btn.classList.add('done');
        setTimeout(function () {
          btn.textContent = 'Copy';
          btn.classList.remove('done');
        }, 2200);
      });
    });
    top.appendChild(btn);
    box.appendChild(top);

    var pre = document.createElement('pre');
    pre.className = 'piece-text';
    pre.textContent = piece;
    box.appendChild(pre);

    return box;
  }

  function renderResults(pieces) {
    var frag = document.createDocumentFragment();
    for (var i = 0; i < pieces.length; i++) {
      frag.appendChild(buildPiece(pieces[i], i, pieces.length));
    }
    resultsEl.innerHTML = '';
    resultsEl.appendChild(frag);
    refreshSummary();
  }

  /* ---------- actions ---------- */

  function runSplit() {
    showMessage('');
    var text = sourceText.value;
    if (!text.length) {
      showMessage('Add some text first.');
      resultsEl.innerHTML = '';
      refreshSummary();
      return;
    }

    var value = normalizeAmount(amountInput.value);
    if (value === null) {
      showMessage('Enter a whole number of 1 or more.');
      return;
    }
    state.amount = value;
    amountInput.value = state.amount;
    storeSettings();
    renderChips();

    var pieces;
    if (state.mode === 'chars') {
      pieces = chunkBySize(text, state.amount);
    } else {
      if (state.amount > text.length) {
        showMessage('The text has ' + text.length.toLocaleString('en-US') + ' characters. Choose ' + text.length.toLocaleString('en-US') + ' pieces or fewer.');
        return;
      }
      pieces = chunkByCount(text, state.amount);
    }
    renderResults(pieces);
  }

  function applyChip(chip) {
    state.mode = normalizeMode(chip.dataset.mode);
    var value = normalizeAmount(chip.dataset.value);
    if (value === null) return;
    state.amount = value;
    renderMode();
    storeSettings();
    if (sourceText.value.length) runSplit();
  }

  function nudgeAmount(delta) {
    var current = normalizeAmount(amountInput.value) || 1;
    state.amount = Math.max(1, current + delta);
    amountInput.value = state.amount;
    storeSettings();
    renderChips();
  }

  /* ---------- events ---------- */

  sourceText.addEventListener('input', refreshStats);
  sourceText.addEventListener('paste', function () {
    setTimeout(refreshStats, 0);
  });

  for (var m = 0; m < modeTabs.length; m++) {
    modeTabs[m].addEventListener('click', function () {
      state.mode = normalizeMode(this.dataset.mode);
      renderMode();
      storeSettings();
    });
  }

  amountInput.addEventListener('input', function () {
    var n = normalizeAmount(amountInput.value);
    if (n !== null) {
      state.amount = n;
      storeSettings();
      renderChips();
    }
  });

  amountInput.addEventListener('change', function () {
    var n = normalizeAmount(amountInput.value);
    if (n === null) {
      amountInput.value = state.amount;
    } else {
      state.amount = n;
      amountInput.value = n;
      storeSettings();
      renderChips();
    }
  });

  amountInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      runSplit();
    }
  });

  for (var s = 0; s < stepButtons.length; s++) {
    stepButtons[s].addEventListener('click', function () {
      nudgeAmount(Number(this.dataset.step));
    });
  }

  for (var c = 0; c < presetChips.length; c++) {
    presetChips[c].addEventListener('click', function () {
      applyChip(this);
    });
  }

  splitBtn.addEventListener('click', runSplit);

  clearBtn.addEventListener('click', function () {
    sourceText.value = '';
    refreshStats();
    resultsEl.innerHTML = '';
    showMessage('');
    refreshSummary();
    sourceText.focus();
  });

  resetSavedBtn.addEventListener('click', function () {
    state.mode = DEFAULTS.mode;
    state.amount = DEFAULTS.amount;
    clearStoredSettings();
    renderMode();
  });

  /* ---------- start ---------- */

  loadSettings();
  renderMode();
  if (localStorageHasSettings()) {
    savedNote.textContent = 'Saved in this browser: ' + setPhrase(state.mode, state.amount) + '.';
  }
  refreshStats();

  function localStorageHasSettings() {
    try { return !!window.localStorage.getItem(STORE_KEY); } catch (e) { return false; }
  }
})();
