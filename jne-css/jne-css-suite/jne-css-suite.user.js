// ==UserScript==
// @name         JNE CSS Suite
// @namespace    https://github.com/berliandro/tempermonkey
// @version      2.0.0
// @description  JNE CSS helpers in one script: auto-submit the login OTP, keep receiver/dropshipper/city autocomplete smooth by prefetching CSRF tokens, and remove common AJAX freezes.
// @author       berliandro
// @license      MIT
// @match        https://css.jne.co.id/*
// @run-at       document-start
// @grant        none
// @noframes
// @homepageURL  https://github.com/berliandro/tempermonkey
// @supportURL   https://github.com/berliandro/tempermonkey/issues
// @downloadURL  https://raw.githubusercontent.com/berliandro/tempermonkey/main/jne-css/jne-css-suite/jne-css-suite.user.js
// @updateURL    https://raw.githubusercontent.com/berliandro/tempermonkey/main/jne-css/jne-css-suite/jne-css-suite.user.js
// ==/UserScript==

(() => {
  'use strict';

  // OTP Auto Submit -- only active on /login/otp.
  function initOtp() {

  'use strict';

  /*
   * How it works
   * ------------
   * The OTP screen can be one <input maxlength="6"> or six <input maxlength="1">
   * boxes, so the fields are discovered from the page instead of hard-coded.
   *
   * - Every input/paste/keyup in the OTP fields schedules a check. Once the
   *   combined value is exactly six digits, the nearby submit button is clicked
   *   (falling back to form.requestSubmit). The check runs twice, shortly apart,
   *   so the page's own per-box JS can move focus / fill its hidden field first.
   * - Enter in any OTP field submits immediately, even with fewer than six
   *   digits. It is intercepted only when something can actually be submitted.
   * - If the page submitted itself (e.g., its own auto-submit fired), the delayed
   *   auto-submit for the same code is skipped to avoid a double submission.
   *
   * To see the decisions in the console, run
   * localStorage.setItem('jne-otp-debug', '1') and reload.
   */

  const CODE_LENGTH = 6;
  const AUTO_DELAY_MS = 250;      // wait for the page's own OTP JS once typing stops
  const AUTO_RECHECK_MS = 650;    // second chance after delayed fills / button enable
  const AUTO_COOLDOWN_MS = 2000;  // never auto-send the same code twice in this window
  const ENTER_COOLDOWN_MS = 400;  // swallow key repeat / accidental double Enter
  const WATCH_START_MS = 800;     // let the page finish its own setup first
  const WATCH_INTERVAL_MS = 500;  // catch pre-filled / event-less values

  const HINT_RE = /(otp|one.?time|verif|kode|code|token|pin)/i;
  const NEGATIVE_BUTTON_RE = /(resend|kirim\s*(ulang|kembali)|kembali|batal|cancel|back|logout|keluar|daftar|register|tutup|close)/i;
  const POSITIVE_BUTTON_RE = /(verif|konfirm|confirm|kirim|submit|lanjut|selanjut|masuk|login|otp)/i;

  const TYPABLE_TYPES = new Set(['text', 'tel', 'number', 'password']);

  function hasCompetingOtpScript() {
    return typeof window.__jneOtpDebug === 'function' && window.__jneOtpDebug.__jneSuite !== true;
  }

  let autoTimers = [];
  let autoToken = 0;

  let lastSubmitCode = '';
  let lastSubmitAt = 0;
  let lastAutoCode = '';
  let lastAutoAt = 0;
  let autoSubmittedCode = ''; // stops the watcher from re-sending an unchanged code

  // Set when a submit event fires from the page itself, not from this script.
  let pageSubmitCode = '';
  let pageSubmitAt = 0;
  let ourSubmit = false;

  const debugEnabled = () => {
    try {
      return localStorage.getItem('jne-otp-debug') === '1' || localStorage.getItem('jne-css-debug') === '1';
    } catch {
      return false;
    }
  };

  const log = (...args) => {
    if (debugEnabled()) console.info('[JNE OTP]', ...args);
  };

  const warn = (...args) => {
    if (debugEnabled()) console.warn('[JNE OTP]', ...args);
  };

  function isVisible(el) {
    if (!el.isConnected || el.getClientRects().length === 0) return false;
    const style = getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }

  function collectInputs() {
    return [...document.querySelectorAll('input')].filter((el) => {
      if (!TYPABLE_TYPES.has(el.type)) return false;
      if (el.disabled || el.readOnly) return false;
      return isVisible(el);
    });
  }

  function hasOtpHint(el) {
    const labels = [...(el.labels || [])].map((label) => label.textContent).join(' ');
    const hint = [
      el.name,
      el.id,
      el.className,
      el.getAttribute('placeholder'),
      el.getAttribute('aria-label'),
      el.getAttribute('autocomplete'),
      labels,
    ].join(' ');
    return HINT_RE.test(hint);
  }

  function isDigitBox(el) {
    return el.maxLength === 1 ||
      el.inputMode === 'numeric' ||
      el.type === 'tel' ||
      el.type === 'number' ||
      el.pattern === '[0-9]*';
  }

  function findOtpFields() {
    const inputs = collectInputs();
    if (inputs.length === 0) return [];

    // Most common layout: six separate one-character boxes.
    const boxes = inputs.filter((el) => el.maxLength === 1);
    if (boxes.length >= 4 && boxes.length <= 8) return boxes;

    // Explicitly marked one-time-code field.
    const oneTimeCode = inputs.find((el) => el.autocomplete === 'one-time-code');
    if (oneTimeCode) return [oneTimeCode];

    // Anything whose id/name/placeholder/label says OTP / code / token.
    const hinted = inputs.filter(hasOtpHint);
    if (hinted.length === 1) return hinted;
    if (hinted.length > 1) {
      // Several fields that all look like parts of the code: treat them as boxes.
      if (hinted.length >= 4 && hinted.length <= 8) return hinted;

      const digitBoxes = hinted.filter(isDigitBox);
      if (digitBoxes.length >= 4 && digitBoxes.length <= 8) return digitBoxes;

      const roomy = hinted.find((el) => el.maxLength === -1 || el.maxLength >= CODE_LENGTH);
      return [roomy || hinted[hinted.length - 1]];
    }

    // A page that only has the OTP field.
    if (inputs.length === 1) return inputs;

    // Last resort: they are the only fields in the only form on the page.
    const forms = [...new Set(inputs.map((el) => el.form).filter(Boolean))];
    if (forms.length === 1) {
      const inForm = inputs.filter((el) => el.form === forms[0]);
      if (inForm.length >= 4 && inForm.length <= 8) return inForm;
      if (inForm.length <= 8 && inForm.every(isDigitBox)) return inForm;
    }

    return [];
  }

  function readCode(fields) {
    let raw = '';
    for (const field of fields) raw += field.value;
    return raw.replace(/[\s\u200b-]/g, ''); // ignore spaces, zero-width chars and dashes
  }

  function formOf(fields) {
    const owning = fields.find((el) => el.form);
    if (owning) return owning.form;
    const inside = fields.find((el) => el.closest('form'));
    return inside ? inside.closest('form') : null;
  }

  function buttonText(el) {
    return (el.innerText || el.value || el.getAttribute('aria-label') || '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function scoreButton(el, form) {
    if (!isVisible(el)) return -1;

    const text = buttonText(el);
    if (NEGATIVE_BUTTON_RE.test(text)) return -1;

    let score = 0;
    if (el.tagName === 'INPUT' && el.type === 'submit') score += 120;
    else if (el.tagName === 'BUTTON' && el.type === 'submit') score += 120;
    else if (el.tagName === 'BUTTON' && !el.hasAttribute('type')) score += 90; // defaults to submit
    else if (el.tagName === 'BUTTON' && el.type === 'button') score += 20;
    else if (el.tagName === 'A') score += 30;

    if (form && el.form === form) score += 30;
    if (POSITIVE_BUTTON_RE.test(text)) score += 50;
    if (!text) score -= 20;

    return score;
  }

  function findSubmitButton(fields, form) {
    const candidates = [];
    const seen = new Set();
    const add = (root) => {
      if (!root) return;
      for (const el of root.querySelectorAll('button, input[type="submit"], input[type="button"], a[role="button"], a.btn')) {
        if (seen.has(el)) continue;
        seen.add(el);
        candidates.push(el);
      }
    };

    // Prefer the OTP form, then its surrounding card/panel, then the whole page.
    add(form);
    const anchor = fields[0];
    if (anchor) {
      add(anchor.closest('.container-login, .card, .modal-content, .modal, .container, [class*="otp" i]') || anchor.parentElement);
    }
    add(document);

    let best = null;
    let bestScore = 0;
    let bestEnabled = null;
    let bestEnabledScore = 0;

    for (const el of candidates) {
      const score = scoreButton(el, form);
      if (score > bestScore) {
        best = el;
        bestScore = score;
      }
      if (!el.disabled && score > bestEnabledScore) {
        bestEnabled = el;
        bestEnabledScore = score;
      }
    }

    // Below 80 means it only looks like a generic/gimmick button and is not worth clicking.
    if (bestEnabledScore >= 80) return bestEnabled;
    if (bestScore >= 80) return best;
    return null;
  }

  function submitOtp(fields, source, late = false) {
    if (hasCompetingOtpScript()) {
      log('another OTP helper is active; standing down');
      return false;
    }

    const code = readCode(fields);
    if (!code) {
      log('nothing to submit');
      return false;
    }

    const now = Date.now();
    const noteSubmitted = () => {
      if (source === 'auto') autoSubmittedCode = code;
    };

    if (source === 'auto') {
      if (code === autoSubmittedCode) {
        log('auto: this code was already submitted');
        return false;
      }
      if (code === lastAutoCode && now - lastAutoAt < AUTO_COOLDOWN_MS) {
        log('auto: same code already attempted');
        return false;
      }
      if (code === pageSubmitCode && now - pageSubmitAt < AUTO_COOLDOWN_MS) {
        log('auto: page already submitted this code');
        return false;
      }
    }

    const cooldown = source === 'auto' ? AUTO_COOLDOWN_MS : ENTER_COOLDOWN_MS;
    if (code === lastSubmitCode && now - lastSubmitAt < cooldown) {
      log('cooldown, skipping', source);
      return false;
    }

    const form = formOf(fields);
    const button = findSubmitButton(fields, form);

    // The page may enable its button a moment after the sixth digit. On the
    // first auto pass leave it alone and let the scheduled later pass retry.
    if (source === 'auto' && !late && button && button.disabled) {
      log('submit button still disabled, retrying');
      return false;
    }

    lastSubmitCode = code;
    lastSubmitAt = now;
    if (source === 'auto') {
      lastAutoCode = code;
      lastAutoAt = now;
    }

    ourSubmit = true;
    try {
      if (button && !button.disabled) {
        button.click();
        log('clicked submit button', JSON.stringify(buttonText(button)));
        noteSubmitted();
        return true;
      }

      if (form) {
        if (typeof form.requestSubmit === 'function') {
          form.requestSubmit();
          log('form.requestSubmit()');
          noteSubmitted();
          return true;
        }

        form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }));
        log('dispatched submit event');
        noteSubmitted();
        return true;
      }

      if (button) {
        // No form at all, just a JS button. click() still runs its handler.
        button.click();
        log('clicked button without form');
        noteSubmitted();
        return true;
      }
    } catch (err) {
      warn('submit attempt failed', err);
    } finally {
      ourSubmit = false;
    }

    // Native fallback for a plain server-side form that ignored our synthetic submit.
    if (form) {
      try {
        form.submit();
        log('native form.submit()');
        noteSubmitted();
        return true;
      } catch (err) {
        warn('native submit failed', err);
      }
    }

    return false;
  }

  function autoAttempt(late) {
    if (hasCompetingOtpScript()) return;

    const fields = findOtpFields();
    if (fields.length === 0) return;

    const code = readCode(fields);
    if (code.length < CODE_LENGTH && autoSubmittedCode) {
      autoSubmittedCode = '';
      log('auto: re-armed after the code was cleared');
    }

    if (!new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code)) {
      log('auto: waiting, current code length is', code.length);
      return;
    }

    log('auto: code complete');
    submitOtp(fields, 'auto', late);
  }

  function queueAutoCheck() {
    const token = ++autoToken;
    for (const timer of autoTimers) clearTimeout(timer);
    autoTimers = [];

    autoTimers.push(setTimeout(() => {
      if (token === autoToken) autoAttempt(false);
    }, AUTO_DELAY_MS));

    autoTimers.push(setTimeout(() => {
      if (token === autoToken) autoAttempt(true);
    }, AUTO_RECHECK_MS));
  }

  function eventIsInOtpFields(event, fields) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return false;
    if (fields.includes(target)) return true;

    // A hidden aggregate field or a submit handler may use another input in the same form.
    const form = formOf(fields);
    return Boolean(form && target.form === form);
  }

  function onCodeChanged(event) {
    if (event.isComposing) return;

    const fields = findOtpFields();
    if (fields.length === 0) return;

    const code = readCode(fields);
    if (code.length < CODE_LENGTH && autoSubmittedCode) {
      autoSubmittedCode = '';
      log('auto: re-armed after the code was cleared');
    }

    if (!eventIsInOtpFields(event, fields)) return;

    queueAutoCheck();
  }

  document.addEventListener('input', onCodeChanged, true);
  document.addEventListener('keyup', onCodeChanged, true);
  document.addEventListener('change', onCodeChanged, true);
  document.addEventListener('paste', onCodeChanged, true);

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing) return;
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    if (hasCompetingOtpScript()) return;

    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !TYPABLE_TYPES.has(target.type)) return;

    let fields = findOtpFields();

    // Fallback for an unusual layout: use the same form's inputs as the OTP set.
    if (fields.length === 0) {
      const form = target.form || target.closest('form');
      if (!form) return;
      fields = collectInputs().filter((el) => el.form === form);
      if (fields.length === 0) fields = [target];
    }

    if (!fields.includes(target) && !(formOf(fields) && target.form === formOf(fields))) return;

    const code = readCode(fields);
    if (!code) return;

    // Only swallow Enter if we have something to trigger.
    const form = formOf(fields);
    const button = findSubmitButton(fields, form);
    if (!form && !button) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    submitOtp(fields, 'enter');
  }, true);

  // Watch for the page submitting on its own (many OTP layouts do it on the 6th digit).
  document.addEventListener('submit', () => {
    if (ourSubmit) return;

    const fields = findOtpFields();
    pageSubmitCode = readCode(fields);
    pageSubmitAt = Date.now();
    if (pageSubmitCode) autoSubmittedCode = pageSubmitCode;
    log('page submitted itself');
  }, true);

  // AJAX-only OTP screens often submit from a click handler and never fire a
  // submit event. If a verify-like button is clicked while six digits are in
  // place, remember it so the delayed auto-submit does not click it again.
  document.addEventListener('click', (event) => {
    if (ourSubmit) return;

    const target = event.target;
    if (!(target instanceof Element)) return;

    const button = target.closest('button, input[type="submit"], input[type="button"], a.btn, a[role="button"]');
    if (!button) return;

    const fields = findOtpFields();
    if (fields.length === 0) return;

    const code = readCode(fields);
    if (!new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code)) return;

    if (scoreButton(button, formOf(fields)) < 80) return;

    pageSubmitCode = code;
    pageSubmitAt = Date.now();
    autoSubmittedCode = code;
    log('page submitted itself via a button click');
  }, true);

  // Pre-filled values, SMS autofill and custom keypads may never fire an input
  // event. Watch for a complete code so those still submit, but remember the
  // code so this interval cannot submit the same value over and over.
  function watchForCompleteCode() {
    if (hasCompetingOtpScript()) return;

    const fields = findOtpFields();
    if (fields.length === 0) return;

    const code = readCode(fields);
    if (code.length < CODE_LENGTH) {
      if (autoSubmittedCode) {
        autoSubmittedCode = '';
        log('auto: re-armed after the code was cleared');
      }
      return;
    }

    if (code === autoSubmittedCode) return;
    if (!new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code)) return;

    log('auto: complete code found by the watcher');
    submitOtp(fields, 'auto', false);
  }

  setTimeout(() => {
    watchForCompleteCode();
    setInterval(watchForCompleteCode, WATCH_INTERVAL_MS);
  }, WATCH_START_MS);

  // Diagnostic helper (safe: no code value is exposed). On the OTP page, open
  // the browser console and run __jneOtpDebug() to see what the script detects.
  window.__jneOtpDebug = () => {
    const fields = findOtpFields();
    const form = formOf(fields);
    const button = findSubmitButton(fields, form);
    const scriptVersion = (typeof GM_info !== 'undefined' && GM_info.script && GM_info.script.version) || '2.0.0';

    return {
      version: scriptVersion,
      url: location.href,
      codeLength: readCode(fields).length,
      fields: fields.map((el) => ({
        type: el.type,
        name: el.name,
        id: el.id,
        maxlength: el.maxLength,
        valueLength: el.value.length,
        disabled: el.disabled,
        readonly: el.readOnly,
      })),
      form: form ? { action: form.action, method: form.method } : null,
      button: button ? { text: buttonText(button), type: button.type, disabled: button.disabled } : null,
      autoSubmitted: Boolean(autoSubmittedCode),
    };
  };
  window.__jneOtpDebug.__jneSuite = true;

  log('ready on', location.href);
  }

function initPerformance() {
  'use strict';

  /*
   * JNE CSS makes every AJAX request call get_csrf_token(), which opens a
   * *synchronous* XHR to /get/get_csrf_token. That stalls the main thread for
   * 300-1000ms and is what freezes typing in the receiver/dropshipper search.
   *
   * The token is one-use: a successful POST rotates it. So instead of trying
   * to cache it forever, this module prefetches a fresh token in the
   * background and injects it only into read-only requests. Mutating requests
   * keep the site's original token path.
   */

  const TOKEN_URL = '/get/get_csrf_token';
  const DEBUG_KEY = 'jne-css-debug';

  const READ_PATHS = [
    '/pesanan/getReceiverSuggestions',
    '/pesanan/getDropshipperSuggestions',
    '/pesanan/get_rating_by_phone',
    '/pesanan/getOrigin/',
    '/pesanan/getPickupCity/',
    '/pesanan/getDestTarif/',
    '/pesanan/getTarifApi',
    '/pesanan/getLayanan',
    '/pesanan/getVehicle',
    '/pesanan/get_allowed_origin',
    '/pesanan/ListDataReceiver',
    '/pesanan/ListDataTransTemp',
    '/pesanan/ListDataTransPendingBatch',
    '/pesanan/listDataDrop',
  ];

  const debugEnabled = (() => {
    try {
      return localStorage.getItem(DEBUG_KEY) === '1' || localStorage.getItem('jne-fast-debug') === '1';
    } catch {
      return false;
    }
  })();

  const log = (...args) => {
    if (debugEnabled) console.info('[JNE Suite]', ...args);
  };

  const state = {
    epoch: 0,
    token: '',
    tokenValid: false,
    tokenFetch: null,
    tokenFetches: 0,
    otherPosts: 0,
    inFlight: null,
    seq: 0,
    injections: 0,
    fallbacks: 0,
    recent: [],
  };

  let started = false;

  function remember(entry) {
    state.recent.push(entry);
    if (state.recent.length > 30) state.recent.shift();
  }

  function bumpEpoch() {
    state.epoch++;
    if (state.tokenValid) {
      state.tokenValid = false;
      state.token = '';
      log('token invalidated');
    }
  }

  function fetchToken() {
    if (state.tokenValid) return Promise.resolve(state.token);
    if (state.tokenFetch) return state.tokenFetch;
    if (state.inFlight || state.otherPosts > 0) return null;

    const epochAtStart = state.epoch;
    let promise = null;

    promise = fetch(TOKEN_URL, { cache: 'no-store', credentials: 'same-origin' })
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then((text) => {
        if (!text) throw new Error('empty token');
        if (state.epoch !== epochAtStart) {
          log('discarding token fetched across a rotation');
          return null;
        }
        state.token = text;
        state.tokenValid = true;
        state.tokenFetches++;
        log('token ready');
        return text;
      })
      .catch((err) => {
        log('token fetch failed', String(err));
        return null;
      })
      .finally(() => {
        if (state.tokenFetch === promise) state.tokenFetch = null;
      });

    state.tokenFetch = promise;
    return promise;
  }

  function prefetchToken() {
    if (state.tokenValid || state.tokenFetch) return;
    if (state.inFlight || state.otherPosts > 0) return;
    fetchToken();
  }

  function isPost(settings) {
    return String(settings.type || settings.method || 'GET').toUpperCase() === 'POST';
  }

  function isReadOnly(url) {
    return READ_PATHS.some((prefix) => String(url || '').includes(prefix));
  }

  function withToken(data, token) {
    if (typeof FormData !== 'undefined' && data instanceof FormData) {
      data.set('CSRF_TOKEN', token);
      return data;
    }
    if (typeof URLSearchParams !== 'undefined' && data instanceof URLSearchParams) {
      data.set('CSRF_TOKEN', token);
      return data;
    }
    if (typeof data === 'string') {
      if (!/CSRF_TOKEN=/.test(data)) return null;
      return data.replace(/CSRF_TOKEN=([^&]*)/, 'CSRF_TOKEN=' + encodeURIComponent(token));
    }
    if (data && typeof data === 'object' && Object.prototype.toString.call(data) === '[object Object]') {
      return Object.assign({}, data, { CSRF_TOKEN: token });
    }
    return null;
  }

  function prepareRequest(settings, token) {
    const data = settings.data;
    const next = withToken(data, token);
    if (next == null) return false;
    settings.data = next;
    return true;
  }

  function trackCompletion(settings, kind, id) {
    const originalComplete = settings.complete;
    let done = false;

    const finish = () => {
      if (done) return;
      done = true;
      if (kind === 'optimized') {
        if (state.inFlight === id) state.inFlight = null;
      } else {
        state.otherPosts = Math.max(0, state.otherPosts - 1);
      }
      prefetchToken();
    };

    settings.complete = function() {
      finish();
      if (originalComplete) return originalComplete.apply(this, arguments);
    };

    setTimeout(finish, 15000);
  }

  function wrapAjax(jQuery) {
    if (!jQuery || !jQuery.ajax || jQuery.ajax.__jneSuiteWrapped) return;
    const originalAjax = jQuery.ajax;

    const wrappedAjax = function(urlOrSettings, maybeSettings) {
      let settings;
      let urlString = null;

      if (typeof urlOrSettings === 'string') {
        settings = maybeSettings && typeof maybeSettings === 'object' ? maybeSettings : {};
        urlString = urlOrSettings;
      } else {
        settings = urlOrSettings;
      }

      if (!settings || typeof settings !== 'object' || !isPost(settings)) {
        return originalAjax.apply(this, arguments);
      }

      const url = String(urlString || settings.url || '');
      const id = ++state.seq;
      let optimized = false;

      if (isReadOnly(url) && state.tokenValid && state.token) {
        if (prepareRequest(settings, state.token)) {
          optimized = true;
          state.injections++;
          bumpEpoch();
          state.inFlight = id;
          remember({ url, optimized: true });
        }
      }

      if (!optimized) {
        state.fallbacks++;
        state.otherPosts++;
        bumpEpoch();
        remember({ url, optimized: false });
      }

      trackCompletion(settings, optimized ? 'optimized' : 'other', id);

      if (typeof urlOrSettings === 'string') {
        return originalAjax.call(this, urlOrSettings, settings);
      }
      return originalAjax.call(this, settings);
    };

    wrappedAjax.__jneSuiteWrapped = true;
    jQuery.ajax = wrappedAjax;
  }

  function start() {
    if (started || !window.jQuery || !window.jQuery.ajax) return;
    started = true;
    const jQuery = window.jQuery;
    wrapAjax(jQuery);
    log('performance ready');

    document.addEventListener('focusin', prefetchToken, true);
    document.addEventListener('input', prefetchToken, true);
    document.addEventListener('pointerdown', prefetchToken, true);

    setTimeout(prefetchToken, 0);
  }

  window.__jneCssPerf = () => ({
    version: (typeof GM_info !== 'undefined' && GM_info.script && GM_info.script.version) || '2.0.0',
    tokenReady: state.tokenValid,
    tokenLength: state.token.length,
    fetching: Boolean(state.tokenFetch),
    otherPosts: state.otherPosts,
    inFlight: Boolean(state.inFlight),
    tokenFetches: state.tokenFetches,
    injections: state.injections,
    fallbacks: state.fallbacks,
    recent: state.recent.slice(-10),
  });

  if (window.jQuery && window.jQuery.ajax) {
    start();
  } else {
    let attempts = 0;
    const timer = setInterval(() => {
      if (window.jQuery && window.jQuery.ajax) {
        clearInterval(timer);
        start();
      } else if (++attempts > 750) {
        clearInterval(timer);
        log('jQuery not found; performance module idle');
      }
    }, 20);
  }
}

  // Route the modules: OTP on the OTP step, performance on the signed-in app.
  const pathname = location.pathname;
  if (/^\/login\/otp/.test(pathname)) {
    initOtp();
  } else if (pathname !== '/' && !/^\/(login|admin)(\/|$)/.test(pathname)) {
    initPerformance();
  }
})();
