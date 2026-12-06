/* R3PLY - site behaviour. No dependencies. */
(function () {
  'use strict';

  var doc = document.documentElement;
  var reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  window.R3PLY_READY = true;

  /* Opened straight from disk (file://): folder links need an explicit index.html. */
  if (location.protocol === 'file:') {
    $$('a[href$="/"]').forEach(function (a) {
      var href = a.getAttribute('href');
      if (!/^(https?:|#|mailto:)/.test(href)) a.setAttribute('href', href + 'index.html');
    });
  }

  /* ---------- Nav: scrolled state, mobile sheet, active link ---------- */
  var nav = $('#nav');
  var burger = $('#burger');
  var sheet = $('#nav-sheet');

  function onScroll() {
    if (nav) nav.classList.toggle('is-scrolled', window.scrollY > 24);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  function setSheet(open) {
    if (!burger || !sheet) return;
    sheet.hidden = !open;
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    nav.classList.toggle('is-open', open);
  }
  if (burger && sheet) {
    burger.addEventListener('click', function () { setSheet(sheet.hidden); });
    sheet.addEventListener('click', function (e) { if (e.target.closest('a')) setSheet(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !sheet.hidden) { setSheet(false); burger.focus(); }
    });
    matchMedia('(min-width: 961px)').addEventListener('change', function (e) { if (e.matches) setSheet(false); });
  }

  var navLinks = $$('.nav-links a[href^="#"]');
  if (navLinks.length && 'IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        navLinks.forEach(function (link) {
          link.classList.toggle('is-active', link.getAttribute('href') === '#' + entry.target.id);
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    navLinks.forEach(function (link) {
      var target = document.getElementById(link.getAttribute('href').slice(1));
      if (target) spy.observe(target);
    });
  }

  /* ---------- Scroll reveal ---------- */
  var reveals = $$('.reveal');
  if (reduceMotion.matches || !('IntersectionObserver' in window)) {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  } else {
    var revealObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        revealObs.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
    reveals.forEach(function (el) { revealObs.observe(el); });
  }

  /* ---------- Hero: cursor spotlight on the dot grid ---------- */
  var hero = $('.hero');
  var heroBg = $('.hero-bg');
  if (hero && heroBg) {
    hero.addEventListener('pointermove', function (e) {
      if (!finePointer.matches || reduceMotion.matches || e.pointerType === 'touch') return;
      var rect = hero.getBoundingClientRect();
      heroBg.style.setProperty('--mx', (e.clientX - rect.left) + 'px');
      heroBg.style.setProperty('--my', (e.clientY - rect.top) + 'px');
      heroBg.style.setProperty('--spot', '1');
    }, { passive: true });
    hero.addEventListener('pointerleave', function () { heroBg.style.setProperty('--spot', '0'); });
  }

  /* ---------- Hero: print the statement receipt ---------- */
  var printer = $('#printer');
  if (printer) {
    var paper = $('.receipt-wrap', printer);
    var finishPrint = function () {
      printer.classList.remove('is-printing');
      printer.classList.add('is-done');
    };
    if (reduceMotion.matches || !paper) {
      finishPrint();
    } else {
      paper.addEventListener('animationend', finishPrint, { once: true });
      setTimeout(function () { printer.classList.add('is-printing'); }, 350);
      setTimeout(finishPrint, 3600); /* safety net if the animation never fires */
    }
  }

  /* ---------- Proof explorer: one case at a time, with tracking-window views ---------- */
  var tabs = $$('.case-tab');
  var cases = $$('.case');
  var tablist = $('#case-tabs');

  function setView(caseEl, view, animate) {
    $$('[data-view]', caseEl).forEach(function (el) { el.hidden = el.dataset.view !== view; });
    $$('[data-view-btn]', caseEl).forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.viewBtn === view ? 'true' : 'false');
    });
    if (animate && !reduceMotion.matches) {
      caseEl.classList.remove('is-fresh');
      void caseEl.offsetWidth; /* restart the swap animation */
      caseEl.classList.add('is-fresh');
    }
  }

  /* Screenshots for hidden windows are lazy. Fetch them once a case is opened so switching is instant. */
  function warm(caseEl) {
    $$('img[loading="lazy"]', caseEl).forEach(function (img) { img.loading = 'eager'; });
  }

  function selectCase(id, opts) {
    opts = opts || {};
    var target = document.getElementById(id);
    if (!target || cases.indexOf(target) === -1) return false;
    warm(target);
    cases.forEach(function (el) { el.classList.toggle('is-active', el === target); });
    tabs.forEach(function (tab) {
      var on = tab.getAttribute('aria-controls') === id;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
      if (on && opts.focus) tab.focus({ preventScroll: true });
    });
    if (!reduceMotion.matches) {
      target.classList.remove('is-fresh');
      void target.offsetWidth;
      target.classList.add('is-fresh');
    }
    if (opts.hash !== false && history.replaceState) history.replaceState(null, '', '#' + id);
    if (opts.scroll === 'tabs' && tablist) {
      tablist.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
    } else if (opts.scroll === 'panel') {
      /* On small screens the tab grid can push the case below the fold. */
      var top = target.getBoundingClientRect().top;
      if (top > window.innerHeight * 0.55 || top < 0) {
        target.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
      }
    }
    return true;
  }

  if (tabs.length && cases.length) {
    tabs.forEach(function (tab, i) {
      tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
      tab.addEventListener('click', function (e) {
        e.preventDefault();
        selectCase(tab.getAttribute('aria-controls'), { scroll: 'panel' });
      });
      tab.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = tabs[(i + 1) % tabs.length];
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === 'Home') next = tabs[0];
        else if (e.key === 'End') next = tabs[tabs.length - 1];
        else if (e.key === ' ') { e.preventDefault(); tab.click(); return; }
        if (!next) return;
        e.preventDefault();
        selectCase(next.getAttribute('aria-controls'), { focus: true });
      });
    });

    cases.forEach(function (caseEl) {
      $$('[data-view-btn]', caseEl).forEach(function (btn) {
        btn.addEventListener('click', function () { setView(caseEl, btn.dataset.viewBtn, true); });
      });
    });

    if (tablist && 'IntersectionObserver' in window) {
      var warmObs = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) return;
        var active = $('.case.is-active');
        if (active) warm(active);
        warmObs.disconnect();
      }, { rootMargin: '300px 0px' });
      warmObs.observe(tablist);
    }

    /* Any other link to a case (hero statement lines, shared URLs) opens it in the explorer. */
    document.addEventListener('click', function (e) {
      var link = e.target.closest('a[href^="#case-"]');
      if (!link || link.classList.contains('case-tab')) return;
      if (selectCase(link.getAttribute('href').slice(1), { scroll: 'tabs' })) e.preventDefault();
    });
    var openFromHash = function () {
      if (/^#case-/.test(location.hash)) selectCase(location.hash.slice(1), { scroll: 'tabs', hash: false });
    };
    window.addEventListener('hashchange', openFromHash);
    if (/^#case-/.test(location.hash)) {
      selectCase(location.hash.slice(1), { hash: false });
      window.addEventListener('load', function () { setTimeout(openFromHash, 60); });
    }
  }

  /* ---------- Screenshot viewer ---------- */
  var lb = $('#lightbox');
  if (lb && typeof lb.showModal === 'function') {
    var lbImg = $('#lb-img');
    var lbTitle = $('#lb-title');
    var lbSub = $('#lb-sub');
    var lbStats = $('#lb-stats');
    var lbCount = $('#lb-count');
    var lbOpen = $('#lb-open');
    var lbPrev = $('[data-lb-prev]', lb);
    var lbNext = $('[data-lb-next]', lb);
    var group = [];
    var index = 0;
    var opener = null;

    var show = function (i) {
      index = (i + group.length) % group.length;
      var shot = group[index];
      var img = $('img', shot);
      var caseEl = shot.closest('.case');
      lbImg.src = img.getAttribute('src');
      lbImg.alt = img.alt;
      lbTitle.textContent = caseEl ? caseEl.dataset.case : '';
      lbSub.textContent = shot.dataset.range || '';
      lbStats.textContent = shot.dataset.stats || '';
      lbOpen.href = img.getAttribute('src');
      var many = group.length > 1;
      lbCount.textContent = many ? (index + 1) + ' / ' + group.length : '';
      lbPrev.hidden = lbNext.hidden = !many;
    };

    document.addEventListener('click', function (e) {
      var shot = e.target.closest('[data-shot]');
      if (!shot) return;
      var caseEl = shot.closest('.case');
      group = caseEl ? $$('[data-shot]', caseEl) : [shot];
      opener = shot;
      show(group.indexOf(shot));
      lb.showModal();
    });
    lbPrev.addEventListener('click', function () { show(index - 1); });
    lbNext.addEventListener('click', function () { show(index + 1); });
    $$('[data-lb-close]', lb).forEach(function (btn) {
      btn.addEventListener('click', function () { lb.close(); });
    });
    /* Click on the empty stage (not the image or a control) closes it. */
    lb.addEventListener('click', function (e) {
      if (e.target === lb || e.target.hasAttribute('data-lb-stage')) lb.close();
    });
    lb.addEventListener('keydown', function (e) {
      if (group.length < 2) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(index - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); show(index + 1); }
    });
    lb.addEventListener('close', function () {
      if (opener && opener.offsetParent !== null) opener.focus({ preventScroll: true });
      opener = null;
    });
  }

  /* ---------- Booking calendar: load on demand ---------- */
  var shell = $('[data-calendly]');
  if (shell) {
    var calObserver = null;
    var loadCalendar = function () {
      if (shell.dataset.loaded) return;
      shell.dataset.loaded = '1';
      var status = $('[data-calendly-status]', shell);
      if (status) status.textContent = 'Loading available times…';
      shell.setAttribute('aria-busy', 'true');
      var frame = document.createElement('iframe');
      frame.className = 'cal-widget';
      frame.title = 'Book a R3PLY 30-minute X audit';
      frame.src = 'https://calendly.com/shynxbt/shynxbt-reply-guy';
      frame.addEventListener('load', function () {
        shell.setAttribute('aria-busy', 'false');
        if (status) status.hidden = true;
      }, { once: true });
      shell.appendChild(frame);
      if (calObserver) calObserver.disconnect();
    };
    $$('[data-book-call]').forEach(function (link) { link.addEventListener('click', loadCalendar); });
    if ('IntersectionObserver' in window) {
      calObserver = new IntersectionObserver(function (entries) {
        if (entries.some(function (entry) { return entry.isIntersecting; })) loadCalendar();
      }, { rootMargin: '500px 0px' });
      calObserver.observe(shell);
    } else {
      loadCalendar();
    }
  }

  /* ---------- Free strategy forms ---------- */
  var endpointMeta = $('meta[name="r3ply:strategy-endpoint"]');
  var endpoint = (window.R3PLY_ENDPOINT || (endpointMeta && endpointMeta.content) || '').trim();

  /* Accepts "name", "@name", "x.com/name" or a full profile or post URL. Mirrors setup/strategy-form.gs. */
  function parseHandle(value) {
    var v = String(value || '').trim().replace(/^https?:\/\//i, '').replace(/^(www\.|mobile\.)/i, '');
    v = v.replace(/^(x|twitter)\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
    return /^[A-Za-z0-9_]{1,15}$/.test(v) ? v : '';
  }

  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '').slice(0, 20);
    return (Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
  }

  /* Where the visitor came from: UTM tags and the referring site, for the Sheet. */
  var cameFrom = (function () {
    var parts = [];
    try {
      new URLSearchParams(location.search).forEach(function (v, k) {
        if (/^utm_|^ref$/.test(k)) parts.push(k + '=' + v);
      });
      if (document.referrer) {
        var host = new URL(document.referrer).hostname;
        if (host && host !== location.hostname) parts.push('referrer=' + host);
      }
    } catch (e) { /* ignore */ }
    return parts.join('; ').slice(0, 300);
  })();

  function send(data) {
    if (!endpoint) return Promise.resolve('dm');
    var body = new URLSearchParams();
    Object.keys(data).forEach(function (k) { if (data[k]) body.append(k, data[k]); });
    /* Apps Script does not answer CORS, so the reply is opaque: a resolved fetch means it was delivered. */
    return fetch(endpoint, { method: 'POST', mode: 'no-cors', body: body, keepalive: true }).then(function () { return 'ok'; });
  }

  function fieldsOf(form) {
    var get = function (name) {
      var el = form.querySelector('[name="' + name + '"]:checked') || form.querySelector('input[name="' + name + '"]:not([type="radio"])');
      return el ? el.value.trim() : '';
    };
    return { investing: get('investing'), budget: get('budget'), contact: get('contact'), website: get('website') };
  }

  function setBusy(form, busy) {
    var btn = form.querySelector('[type="submit"]');
    if (!btn) return;
    if (busy) { btn.dataset.label = btn.innerHTML; btn.textContent = 'Sending…'; btn.setAttribute('aria-busy', 'true'); }
    else if (btn.dataset.label) { btn.innerHTML = btn.dataset.label; btn.removeAttribute('aria-busy'); }
  }

  function showError(form, msg) {
    var err = form.querySelector('[data-err]');
    if (err) err.textContent = msg;
    var input = form.querySelector('input[name="handle"]');
    if (input) {
      input.closest('.field, .capture-form').classList.toggle('is-invalid', !!msg);
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (msg) input.focus();
    }
  }

  var SEND_FAIL = 'That didn’t go through. Check your connection and try again, or DM your handle to @shynxbt on X.';
  var BAD_HANDLE = 'That doesn’t look like an X handle. Use letters, numbers and _ only, up to 15 characters.';
  var request = null; /* { id, handle } once a handle has been sent */

  function showDone(wrap, handle, mode) {
    var done = $('[data-done]', wrap);
    if (!done) return;
    $$('form', wrap).forEach(function (f) { f.hidden = true; });
    $$('[data-handle-out]', done).forEach(function (el) { el.textContent = '@' + handle; });
    $('[data-done-ok]', done).hidden = mode === 'dm';
    $('[data-done-dm]', done).hidden = mode !== 'dm';
    done.hidden = false;
  }

  /* Both forms share one request: once a handle is in, the other form shows the same confirmation. */
  function settleOtherForms(except, handle, mode) {
    $$('[data-sform-wrap]').forEach(function (wrap) { if (wrap !== except) showDone(wrap, handle, mode); });
  }

  $$('[data-sform]').forEach(function (form) {
    var wrap = form.closest('[data-sform-wrap]');
    var kind = form.dataset.sform;

    /* Clicking a selected chip again clears it: every optional question can be left blank. */
    $$('.chip input', form).forEach(function (radio) {
      var wasChecked = false;
      radio.addEventListener('pointerdown', function () { wasChecked = radio.checked; });
      radio.addEventListener('click', function () { if (wasChecked) radio.checked = false; wasChecked = false; });
    });

    var handleInput = $('input[name="handle"]', form);
    if (handleInput) handleInput.addEventListener('input', function () { if (form.querySelector('[data-err]').textContent) showError(form, ''); });

    var skip = $('[data-skip]', form);
    if (skip) skip.addEventListener('click', function () { showDone(wrap, request.handle, 'ok'); focusDone(wrap); });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (form.dataset.sending) return;
      var extra = fieldsOf(form);
      var data;

      if (kind === 'hero-more') {
        if (!extra.investing && !extra.budget && !extra.contact) { showDone(wrap, request.handle, 'ok'); focusDone(wrap); return; }
        data = { handle: request.handle, id: request.id, form: 'hero', investing: extra.investing, budget: extra.budget, contact: extra.contact, website: extra.website };
      } else {
        var handle = parseHandle(handleInput.value);
        if (!handle) { showError(form, handleInput.value.trim() ? BAD_HANDLE : 'Add your X handle so we know which account to look at.'); return; }
        showError(form, '');
        request = { id: newId(), handle: handle };
        data = { handle: handle, id: request.id, form: kind, came_from: cameFrom, website: extra.website };
        if (kind === 'strategy') { data.investing = extra.investing; data.budget = extra.budget; data.contact = extra.contact; }
      }

      form.dataset.sending = '1';
      setBusy(form, true);
      send(data).then(function (mode) {
        if (kind === 'hero' && mode === 'ok') {
          form.hidden = true;
          var more = $('[data-step2]', wrap);
          $$('[data-handle-out]', more).forEach(function (el) { el.textContent = '@' + request.handle; });
          more.hidden = false;
          $('.capture-ok', more).focus({ preventScroll: true });
        } else {
          showDone(wrap, request.handle, mode);
          focusDone(wrap);
        }
        if (kind !== 'hero-more') settleOtherForms(wrap, request.handle, mode);
      }).catch(function () {
        showError(form, SEND_FAIL);
      }).then(function () {
        delete form.dataset.sending;
        setBusy(form, false);
      });
    });
  });

  function focusDone(wrap) {
    var done = $('[data-done]', wrap);
    if (done) done.focus({ preventScroll: true });
  }

  /* Prefill from a link like r3ply.xyz/?handle=yourproject (handy in cold DMs). */
  try {
    var preset = parseHandle(new URLSearchParams(location.search).get('handle'));
    if (preset) $$('input[name="handle"]').forEach(function (input) { input.value = preset; });
  } catch (e) { /* ignore */ }

  /* "Get my free strategy" buttons go straight to the form and put the cursor in the handle field. */
  var formCard = $('#get-strategy');
  document.addEventListener('click', function (e) {
    var link = e.target.closest('[data-to-form]');
    if (!link || !formCard) return;
    e.preventDefault();
    formCard.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
    var input = $('input[name="handle"]', formCard);
    if (input && !input.closest('form').hidden) setTimeout(function () { input.focus({ preventScroll: true }); }, reduceMotion.matches ? 0 : 450);
    if (history.replaceState) history.replaceState(null, '', '#strategy');
  });

  /* ---------- Sticky CTA bar (small screens) ---------- */
  var sticky = $('#sticky');
  var footer = $('.footer');
  if (sticky) {
    var formsInView = 0;
    var syncSticky = function () {
      var footerTop = footer ? footer.getBoundingClientRect().top : Infinity;
      var visible = window.scrollY > 640 && formsInView === 0 && footerTop > window.innerHeight * 0.9;
      sticky.classList.toggle('is-visible', visible);
    };
    if ('IntersectionObserver' in window) {
      var seen = new Map();
      var formObs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) { seen.set(entry.target, entry.isIntersecting); });
        formsInView = 0;
        seen.forEach(function (v) { if (v) formsInView++; });
        syncSticky();
      }, { rootMargin: '-10% 0px -10% 0px' });
      $$('[data-sform-wrap], #calendly').forEach(function (el) { formObs.observe(el); });
    }
    window.addEventListener('scroll', syncSticky, { passive: true });
    syncSticky();
  }
})();
