// Polish shared by every page: loading feedback, entrance motion and small interactions.
// Everything here is an extra: with JavaScript off (or this file failing) every page still works as before.
// Motion is skipped for people who ask their device to reduce motion.
(function () {
    'use strict';

    var root = document.documentElement;
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduceMotion) { root.classList.add('ig-motion'); }

    function ready(fn) {
        if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', fn); } else { fn(); }
    }
    function isPlainClick(e) {
        return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
    }
    // Links that download a file instead of opening a page: the page stays put, so no loading bar for them.
    var DOWNLOAD_RE = /\/(export|download|uploads)\b|\.(csv|pdf|zip|xlsx)(\?|$)/i;

    // -----------------------------------------------------------------------
    // Loading: a slim bar across the top while the next page loads
    // -----------------------------------------------------------------------
    var bar = document.createElement('div');
    bar.className = 'ig-progress';
    bar.setAttribute('aria-hidden', 'true');
    var barTimer = null;
    var barSafety = null;

    // The same spinning orange ring as "Signing in" / "Signing off", shown when a page takes a moment to load.
    // It waits a little first, so quick pages don't flash it.
    var RING_DELAY_MS = 400;
    var ringTimer = null;
    var loader = null;

    function buildLoader() {
        var logo = document.querySelector('link[rel="icon"][type="image/png"]');
        loader = document.createElement('div');
        loader.className = 'ig-loader';
        loader.setAttribute('role', 'status');
        loader.setAttribute('aria-live', 'polite');
        loader.innerHTML =
            '<div class="ig-loader-card">' +
                '<div class="ig-signoff-ring" aria-hidden="true">' +
                    '<svg viewBox="0 0 120 120"><circle class="ig-signoff-track" cx="60" cy="60" r="52"/>' +
                    '<circle class="ig-signoff-arc" cx="60" cy="60" r="52"/></svg>' +
                    (logo ? '<img class="ig-loader-logo" alt="" src="' + logo.href + '">' : '') +
                '</div>' +
                '<p class="ig-loader-text"><span data-loader-text>Loading</span>' +
                '<span class="ig-signoff-dots"><span>.</span><span>.</span><span>.</span></span></p>' +
            '</div>';
        document.body.appendChild(loader);
    }
    function showLoader(text) {
        clearTimeout(ringTimer);
        ringTimer = setTimeout(function () {
            if (document.querySelector('dialog[open]')) { return; }  // a sign-in/out ring or other dialog is showing
            if (!loader) { buildLoader(); }
            loader.querySelector('[data-loader-text]').textContent = text || 'Loading';
            loader.classList.remove('is-signing-off');
            void loader.offsetWidth;  // restart the fill animation
            loader.classList.add('is-visible', 'is-signing-off');
        }, RING_DELAY_MS);
    }
    function hideLoader() {
        clearTimeout(ringTimer);
        if (loader) { loader.classList.remove('is-visible', 'is-signing-off'); }
    }

    function startProgress(text) {
        if (!document.body) { return; }
        if (!bar.isConnected) { document.body.appendChild(bar); }
        showLoader(text);
        clearInterval(barTimer);
        clearTimeout(barSafety);
        var width = 8;
        bar.classList.remove('is-done');
        bar.classList.add('is-active');
        bar.style.width = width + '%';
        // Creep towards 90% while the server works; the new page replaces this one when it arrives.
        barTimer = setInterval(function () {
            width += (90 - width) * 0.08;
            bar.style.width = width + '%';
        }, 200);
        // If the page never changes (a download, or the request was blocked), finish after a while.
        barSafety = setTimeout(finishProgress, 12000);
    }
    function finishProgress() {
        hideLoader();
        clearInterval(barTimer);
        clearTimeout(barSafety);
        if (!bar.classList.contains('is-active')) { return; }
        bar.style.width = '100%';
        bar.classList.add('is-done');
        setTimeout(function () { bar.classList.remove('is-active', 'is-done'); bar.style.width = '0'; }, 400);
    }

    document.addEventListener('click', function (e) {
        if (e.defaultPrevented || !isPlainClick(e)) { return; }
        var link = e.target.closest('a[href]');
        if (!link || link.target === '_blank' || link.hasAttribute('download') || link.dataset.noProgress !== undefined) { return; }
        var href = link.getAttribute('href');
        if (!href || href.charAt(0) === '#' || /^(mailto:|tel:|javascript:)/i.test(href)) { return; }
        if (link.origin !== window.location.origin || DOWNLOAD_RE.test(link.pathname)) { return; }
        if (link.pathname === window.location.pathname && link.search === window.location.search && link.hash) { return; }
        startProgress();
    });

    // -----------------------------------------------------------------------
    // Loading: submit buttons show they're working and can't be pressed twice
    // -----------------------------------------------------------------------
    var BUSY_LABEL_UPLOAD = 'Uploading…';
    var BUSY_LABEL = 'Working…';

    function setBusy(button, form) {
        button.classList.add('is-busy');
        button.setAttribute('aria-busy', 'true');
        if (button.tagName === 'BUTTON' && !button.querySelector('.ig-spinner')) {
            var hasFile = Array.prototype.some.call(form.querySelectorAll('input[type="file"]'), function (input) {
                return input.files && input.files.length;
            });
            if (hasFile) {
                // Uploads can take a while: say so on the button itself.
                button.dataset.originalLabel = button.innerHTML;
                button.textContent = BUSY_LABEL_UPLOAD;
            }
            var spinner = document.createElement('span');
            spinner.className = 'ig-spinner';
            spinner.setAttribute('aria-hidden', 'true');
            button.insertBefore(spinner, button.firstChild);
            button.setAttribute('aria-label', hasFile ? BUSY_LABEL_UPLOAD : BUSY_LABEL);
        }
        // Disable after the browser has read the form, so the button's own name/value still gets sent.
        setTimeout(function () { button.disabled = true; }, 0);
    }
    function clearBusy(button) {
        button.classList.remove('is-busy');
        button.removeAttribute('aria-busy');
        button.removeAttribute('aria-label');
        button.disabled = false;
        if (button.dataset.originalLabel) {
            button.innerHTML = button.dataset.originalLabel;
            delete button.dataset.originalLabel;
        }
        var spinner = button.querySelector('.ig-spinner');
        if (spinner) { spinner.remove(); }
    }

    document.addEventListener('submit', function (e) {
        // Runs after the form's own handlers, so a cancelled confirmation never shows a spinner.
        if (e.defaultPrevented) { return; }
        var form = e.target;
        if (form.target === '_blank' || form.dataset.noProgress !== undefined) { return; }
        var button = e.submitter || form.querySelector('[type="submit"]');
        var downloads = DOWNLOAD_RE.test(form.getAttribute('action') || '');
        if (!downloads) {
            var uploading = Array.prototype.some.call(form.querySelectorAll('input[type="file"]'), function (input) {
                return input.files && input.files.length;
            });
            var posting = (form.getAttribute('method') || 'get').toLowerCase() === 'post';
            startProgress(uploading ? 'Uploading' : (posting ? 'Saving' : 'Loading'));
        }
        if (button && !button.disabled) {
            setBusy(button, form);
            // A download leaves the page where it is: give the button back.
            if (downloads) { setTimeout(function () { clearBusy(button); }, 4000); }
        }
    });

    // Coming back with the browser's Back button can show the page exactly as it was left: reset it.
    window.addEventListener('pageshow', function (e) {
        if (!e.persisted) { return; }
        finishProgress();
        document.querySelectorAll('.is-busy').forEach(clearBusy);
    });

    // -----------------------------------------------------------------------
    // Motion: cards and figures ease in as they come into view
    // -----------------------------------------------------------------------
    var REVEAL_SELECTOR = [
        '.ig-stat', '.ig-card', '.ig-detail-side > *', '.ig-grid > *',
        '.adm-login-main', '.ig-auth-card',
    ].join(',');

    function countUp(el) {
        var text = el.textContent.trim();
        if (!/^\d[\d,\s]*$/.test(text) || el.dataset.counted) { return; }
        var target = parseInt(text.replace(/[,\s]/g, ''), 10);
        if (!target || target < 4) { return; }
        el.dataset.counted = '1';
        var separator = text.indexOf(',') !== -1 ? ',' : (/\s/.test(text) ? ' ' : '');
        var format = function (n) { return separator ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, separator) : String(n); };
        var duration = Math.min(1200, 500 + target * 4);
        var start = null;
        el.style.minWidth = el.offsetWidth + 'px';  // keep the layout still while the digits change
        function step(now) {
            if (start === null) { start = now; }
            var t = Math.min(1, (now - start) / duration);
            var eased = 1 - Math.pow(1 - t, 3);
            el.textContent = format(Math.round(target * eased));
            if (t < 1) { requestAnimationFrame(step); } else { el.textContent = text; el.style.minWidth = ''; }
        }
        el.textContent = format(0);
        requestAnimationFrame(step);
    }

    function setUpReveal() {
        if (reduceMotion || !('IntersectionObserver' in window)) { return; }
        // Document order puts outer elements first, so a card inside a revealing grid cell is skipped
        // (it moves with its parent). Dialogs and hidden panels are left alone.
        var items = [];
        document.querySelectorAll(REVEAL_SELECTOR).forEach(function (el) {
            if (el.closest('dialog, [hidden], .ig-reveal')) { return; }
            el.classList.add('ig-reveal');
            items.push(el);
        });
        if (!items.length) { return; }
        var shownThisFrame = 0;
        var observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) { return; }
                var el = entry.target;
                observer.unobserve(el);
                el.style.transitionDelay = Math.min(shownThisFrame++, 6) * 60 + 'ms';
                el.classList.add('is-in');
                el.querySelectorAll('.ig-stat-value').forEach(countUp);
                // Once in place, drop the motion classes: a leftover transform would upset sticky/fixed children.
                setTimeout(function () {
                    el.classList.remove('ig-reveal', 'is-in');
                    el.style.transitionDelay = '';
                }, 900);
            });
            requestAnimationFrame(function () { shownThisFrame = 0; });
        }, { rootMargin: '0px 0px -40px 0px', threshold: 0.05 });
        items.forEach(function (el) { observer.observe(el); });
        // Never leave anything invisible: show everything before printing, and anything on screen that the
        // observer somehow missed.
        function showAll(onlyOnScreen) {
            document.querySelectorAll('.ig-reveal:not(.is-in)').forEach(function (el) {
                if (onlyOnScreen && el.getBoundingClientRect().top > window.innerHeight) { return; }
                observer.unobserve(el);
                el.classList.remove('ig-reveal');
            });
        }
        window.addEventListener('beforeprint', function () { showAll(false); });
        setTimeout(function () { showAll(true); }, 2500);
    }

    // -----------------------------------------------------------------------
    // Interaction
    // -----------------------------------------------------------------------

    // A soft ripple where a button is pressed.
    document.addEventListener('pointerdown', function (e) {
        if (reduceMotion || e.button !== 0) { return; }
        var button = e.target.closest('.ig-btn, .ig-nav-link');
        if (!button || button.disabled) { return; }
        var rect = button.getBoundingClientRect();
        var size = Math.max(rect.width, rect.height) * 2;
        var ripple = document.createElement('span');
        ripple.className = 'ig-ripple';
        ripple.style.width = ripple.style.height = size + 'px';
        ripple.style.left = (e.clientX - rect.left - size / 2) + 'px';
        ripple.style.top = (e.clientY - rect.top - size / 2) + 'px';
        button.classList.add('has-ripple');
        button.appendChild(ripple);
        ripple.addEventListener('animationend', function () {
            ripple.remove();
            if (!button.querySelector('.ig-ripple')) { button.classList.remove('has-ripple'); }
        });
    });

    // Flash messages get a close button; success notes tidy themselves away (errors stay until read).
    function dismissFlash(flash) {
        if (flash.classList.contains('is-leaving')) { return; }
        flash.style.height = flash.offsetHeight + 'px';
        flash.classList.add('is-leaving');
        requestAnimationFrame(function () { flash.style.height = '0'; });
        setTimeout(function () { flash.remove(); }, reduceMotion ? 0 : 350);
    }
    function setUpFlashes() {
        document.querySelectorAll('.ig-flash:not(.ig-flash--inline), .adm-login-flash').forEach(function (flash) {
            if (flash.querySelector('.ig-flash-close')) { return; }
            var close = document.createElement('button');
            close.type = 'button';
            close.className = 'ig-flash-close';
            close.setAttribute('aria-label', 'Dismiss message');
            close.innerHTML = '&times;';
            close.addEventListener('click', function () { dismissFlash(flash); });
            flash.classList.add('has-close');
            flash.appendChild(close);

            if (/(--success|flash-success)\b/.test(flash.className)) {
                var timer = null;
                var arm = function () { timer = setTimeout(function () { dismissFlash(flash); }, 7000); };
                flash.addEventListener('mouseenter', function () { clearTimeout(timer); });
                flash.addEventListener('mouseleave', arm);
                flash.addEventListener('focusin', function () { clearTimeout(timer); });
                arm();
            }
        });
    }

    // Long text boxes grow with what's typed, and show how much room is left.
    function fitTextarea(area) {
        area.style.height = 'auto';
        area.style.height = Math.max(area.scrollHeight + 2, parseFloat(area.dataset.minHeight) || 0) + 'px';
    }
    function setUpTextareas() {
        document.querySelectorAll('.ig-main textarea, .ig-dialog textarea').forEach(function (area) {
            if (area.dataset.enhanced) { return; }
            area.dataset.enhanced = '1';
            area.dataset.minHeight = area.offsetHeight;
            area.classList.add('ig-autogrow');
            var max = parseInt(area.getAttribute('maxlength'), 10);
            var counter = null;
            if (max) {
                counter = document.createElement('span');
                counter.className = 'ig-char-count';
                counter.setAttribute('aria-live', 'polite');
                area.insertAdjacentElement('afterend', counter);
            }
            var update = function () {
                fitTextarea(area);
                if (!counter) { return; }
                var left = max - area.value.length;
                counter.textContent = area.value.length.toLocaleString() + ' / ' + max.toLocaleString();
                counter.classList.toggle('is-near', left <= max * 0.1);
            };
            area.addEventListener('input', update);
            update();
        });
    }

    // Table rows with one main link open it when clicked anywhere (other controls in the row still work).
    function setUpClickableRows() {
        document.querySelectorAll('table.ig-table tbody tr').forEach(function (row) {
            var links = row.querySelectorAll('a.ig-row-link');
            if (links.length !== 1) { return; }
            row.classList.add('is-clickable');
            row.addEventListener('click', function (e) {
                if (e.target.closest('a, button, input, select, textarea, label, summary, details, form')) { return; }
                if (window.getSelection && String(window.getSelection())) { return; }  // they're selecting text
                if (e.metaKey || e.ctrlKey) { window.open(links[0].href, '_blank'); return; }
                links[0].click();
            });
        });
    }

    // Press "/" to jump to the page's search box.
    document.addEventListener('keydown', function (e) {
        if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) { return; }
        var active = document.activeElement;
        if (active && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName))) { return; }
        var search = document.querySelector('.ig-main input[type="search"]');
        if (!search) { return; }
        e.preventDefault();
        search.focus();
        search.select();
    });
    function hintSearchShortcut() {
        var search = document.querySelector('.ig-main input[type="search"]');
        if (search && !search.title) { search.title = 'Tip: press / to jump here'; }
    }

    // A "back to top" button on long pages.
    function setUpBackToTop() {
        if (!document.querySelector('.ig-main')) { return; }
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'ig-to-top';
        button.setAttribute('aria-label', 'Back to top');
        button.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" '
            + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
        button.addEventListener('click', function () {
            window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
        });
        document.body.appendChild(button);
        var ticking = false;
        window.addEventListener('scroll', function () {
            if (ticking) { return; }
            ticking = true;
            requestAnimationFrame(function () {
                button.classList.toggle('is-visible', window.scrollY > window.innerHeight * 0.8);
                ticking = false;
            });
        }, { passive: true });
    }

    ready(function () {
        setUpReveal();
        setUpFlashes();
        setUpTextareas();
        setUpClickableRows();
        hintSearchShortcut();
        setUpBackToTop();
        root.classList.add('ig-ready');
    });
})();
