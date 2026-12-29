/* Without JS the project page shows the current site. */
(function () {
  'use strict';

  function element(tag, className, content) {
    var node = document.createElement(tag);
    node.className = className;
    if (content != null) node.textContent = content;
    return node;
  }

  // Keep this function identical in projects-variants.js and porownanie.js.
  function slider(box, before, after, label, prefix) {
    var range = element('input', prefix + 'range');
    var seam = element('span', prefix + 'seam');
    function side(name, text) {
      return element('span', prefix + 'side ' + prefix + 'side-' + name, text);
    }
    var old = side('old', 'Przed'), fresh = side('new', 'Po');
    range.type = 'range';
    range.autocomplete = 'off';
    range.setAttribute('aria-label', 'Porównaj poprzednią i nową stronę: ' + label);
    seam.setAttribute('aria-hidden', 'true');
    seam.innerHTML = '<span class="' + prefix + 'grip"><svg viewBox="0 0 24 24" focusable="false"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5"/></svg></span>';
    old.setAttribute('aria-hidden', 'true');
    fresh.setAttribute('aria-hidden', 'true');
    box.append(old, fresh, range, seam);

    var life = new AbortController(), opts = { signal: life.signal };
    var reduce = matchMedia('(prefers-reduced-motion: reduce)');
    var value = 100, left = 20, right = 80, drag, observer;
    var visible = false, done = false, elapsed = 0, last = 0, raf = 0;
    function set(n) {
      value = Math.min(100, Math.max(0, n));
      box.style.setProperty('--seam', value.toFixed(2) + '%');
      box.classList.toggle('is-old', value > right);
      box.classList.toggle('is-new', value < left);
      var v = Math.round(value);
      range.value = v;
      range.setAttribute('aria-valuetext', 'Poprzednia strona: ' + v + '%, nowa strona: ' + (100 - v) + '%');
    }
    function pause() {
      cancelAnimationFrame(raf);
      raf = last = 0;
    }
    function take() {
      done = true;
      pause();
      if (observer) observer.disconnect();
    }
    function tick(now) {
      elapsed += last ? now - last : 0;
      last = now;
      var t = Math.min(1, Math.max(0, (elapsed - 500) / 1100));
      if (t) set(100 - 50 * t * t * (3 - 2 * t));
      if (t === 1) take();
      else raf = requestAnimationFrame(tick);
    }
    function play() {
      pause();
      if (done || range.disabled || drag) return;
      if (reduce.matches || !window.IntersectionObserver) { take(); set(50); }
      else if (visible && !document.hidden) raf = requestAnimationFrame(tick);
    }
    function measure() {
      var w = box.clientWidth;
      if (!w) return;
      // Only label a side while its text fits between the edge and the handle.
      var gap = old.offsetLeft + (old.offsetTop < box.clientHeight / 2 + 22 ? 24 : 1);
      left = (old.offsetWidth + gap) * 100 / w;
      right = 100 - (fresh.offsetWidth + gap) * 100 / w;
      set(value);
      if (done || !window.IntersectionObserver) return;
      if (observer) observer.disconnect();
      visible = false;
      pause();
      // On a laptop the page opens with about 40% of the picture on screen: enough to start.
      var limit = .35 * Math.min(1, innerHeight / box.offsetHeight);
      observer = new IntersectionObserver(function (entries) {
        visible = entries[entries.length - 1].intersectionRatio >= limit;
        play();
      }, { threshold: limit });
      observer.observe(box);
    }
    /* Turning a phone swaps both pictures for another size, and the browser empties the old ones
       while the new ones load. From then on only a failed picture is missing, not a loading one. */
    var paired = false, kept = 50;
    function has(img) { return img.complete ? img.naturalWidth > 0 : paired; }
    function loaded() {
      var a = has(after), b = has(before), was = range.disabled;
      if (a && b) paired = true;
      range.hidden = range.disabled = seam.hidden = !(a && b);
      // hidden from screen readers only once it has failed, not while it is still to come
      before.setAttribute('aria-hidden', String(before.complete && !b));
      after.setAttribute('aria-hidden', String(after.complete && !a));
      box.classList.toggle('is-single', range.disabled);
      old.style.visibility = fresh.style.visibility = a || b ? '' : 'hidden'; // no picture, nothing to label
      if (range.disabled) {
        cancel();
        if (!was && done) kept = value;
        set(b || (!a && !before.complete) ? 100 : 0);
      } else if (!done) set(100);
      else if (was) set(kept); // both pictures are back: so is the visitor's comparison
      play();
    }

    function cancel() {
      if (!drag) return;
      var d = drag;
      drag = null;
      d.listeners.abort();
      cancelAnimationFrame(d.paint);
      if (box.hasPointerCapture && box.hasPointerCapture(d.id)) box.releasePointerCapture(d.id);
      if (d.moved) set(d.from);
      else if (!done) play();
    }
    function move(e) {
      if (!drag || drag.id !== e.pointerId) return;
      var d = drag, up = e.type === 'pointerup';
      if (!up && !d.touch && !(e.buttons & 1)) return cancel();
      var dx = Math.abs(e.clientX - d.x), dy = Math.abs(e.clientY - d.y);
      if (!d.touch && d.handle && !d.moved && dx < 2) {
        if (up) cancel();
        return;
      }
      if (d.touch && !d.moved) {
        if (Math.max(dx, dy) < 7) {
          if (!up) return;
          if (d.handle) return cancel();
        } else if (d.swipe || dy >= dx) return cancel();
      }
      if (!d.moved) {
        d.from = done ? value : 50;
        d.moved = true;
        take();
      }
      d.xNow = e.clientX;
      function paint() {
        d.paint = 0;
        var rect = box.getBoundingClientRect();
        // The line keeps its distance from the finger at first and slides under it within 120 pixels,
        // or sooner when the edge is closer: no jump off-centre, and both ends stay in reach.
        var gone = d.xNow - d.x, room = Math.max(1, Math.min(120, gone < 0 ? d.x - rect.left : rect.right - d.x));
        var x = d.xNow - d.off * Math.max(0, 1 - Math.abs(gone) / room);
        if (rect.width) set(100 * (x - rect.left) / rect.width);
      }
      if (up) {
        cancelAnimationFrame(d.paint);
        paint();
        d.moved = false;
        cancel();
      } else if (!d.paint) d.paint = requestAnimationFrame(paint);
    }
    box.addEventListener('pointerdown', function (e) {
      if (range.disabled || e.button || !e.isPrimary || e.ctrlKey || drag) return;
      var touch = e.pointerType === 'touch', handle = seam.contains(e.target),
        rect = box.getBoundingClientRect();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, touch: touch, handle: handle,
        off: handle ? e.clientX - rect.left - rect.width * value / 100 : 0,
        swipe: !handle && box.closest('.pv-row.can-scroll'), listeners: new AbortController() };
      pause();
      var active = { signal: drag.listeners.signal, capture: true };
      // Window listeners also cover engines where explicit capture fails.
      window.addEventListener('pointermove', move, active);
      window.addEventListener('pointerup', move, active);
      window.addEventListener('pointercancel', cancel, active);
      window.addEventListener('pointerdown', cancel, active);
      window.addEventListener('blur', cancel, { signal: active.signal });
      box.addEventListener('lostpointercapture', cancel, active);
      if (!touch || !drag.swipe) {
        try { box.setPointerCapture(e.pointerId); } catch (_) {}
      }
      if (!touch) {
        e.preventDefault();
        range.focus({ preventScroll: true });
        move(e);
      }
    }, opts);
    range.addEventListener('input', function () { var v = +range.value; cancel(); take(); set(v); }, opts);
    // Reached with Tab before its first show: start in the middle, with both pictures in sight. During the show it stops where it is.
    range.addEventListener('focus', function () { if (done) return; take(); if (!drag && value === 100) set(50); }, opts);
    // One press of an arrow key moves the line far enough to see; with Shift it moves by one per cent.
    range.addEventListener('keydown', function (e) {
      var way = /^Arrow(Right|Up)$/.test(e.key) ? 1 : /^Arrow(Left|Down)$/.test(e.key) ? -1 : 0;
      if (!way || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      cancel();
      take();
      set(Math.round(value) + way * (e.shiftKey ? 1 : 5));
    }, opts);

    function hide() { cancel(); pause(); }
    window.addEventListener('pagehide', hide, opts);
    window.addEventListener('pageshow', function () { set(value); play(); }, opts);
    document.addEventListener('visibilitychange', function () { document.hidden ? hide() : play(); }, opts);
    window.addEventListener('resize', function () { cancel(); measure(); }, opts);
    if (reduce.addEventListener) reduce.addEventListener('change', play, opts);
    var size = window.ResizeObserver && new ResizeObserver(measure);
    if (size) [box, old, fresh].forEach(function (el) { size.observe(el); });
    [before, after].forEach(function (img) {
      img.addEventListener('load', loaded, opts);
      img.addEventListener('error', loaded, opts);
    });
    loaded();
    if (!size) requestAnimationFrame(measure);
    return function () { hide(); take(); life.abort(); if (size) size.disconnect(); };
  }

  document.querySelectorAll('[data-porownanie]').forEach(function (figure) {
    var box = figure.querySelector('.shot-frame');
    var after = figure.querySelector('.shot-po');
    var before = figure.querySelector('.shot-przed');
    if (!box || !before || !after) return;
    figure.classList.add('is-live');
    slider(box, before, after, figure.dataset.porownanie, 'shot-');
  });
})();
