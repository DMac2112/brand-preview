/* Before/after slider for the case studies. Enhances a plain pair of <img> already in the HTML:
   figure[data-porownanie] > .shot-frame > img.shot-po + img.shot-przed.
   Without JavaScript only the "po" picture shows. Same behaviour as the slider on the home page:
   a native range input carries keyboard and screen readers, the pointer works on the whole picture;
   it opens on the old site, then moves once to the middle. Nothing is loaded from the network. */
(function () {
  'use strict';

  function el(tag, className, text) {
    var node = document.createElement(tag);
    node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function ready(img) {
    if (!img) return Promise.resolve();
    img.loading = 'eager';
    var loaded = img.complete ? Promise.resolve() : new Promise(function (resolve) {
      img.addEventListener('load', resolve, { once: true });
      img.addEventListener('error', resolve, { once: true });
    });
    return loaded.then(function () {
      return img.decode ? img.decode().catch(function () {}) : undefined;
    });
  }

  function enhance(figure) {
    var frame = figure.querySelector('.shot-frame');
    var after = figure.querySelector('.shot-po');
    var before = figure.querySelector('.shot-przed');
    if (!frame || !before) return;

    var label = figure.getAttribute('data-porownanie');
    var range = el('input', 'shot-range');
    var seam = el('span', 'shot-seam');
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var touched = false, drag = null, frameId = 0, timerId = 0, dragRaf = 0, pending = 50;
    var lastVal = -1, lastRound = -1, wasOld = null, wasNew = null;

    range.type = 'range';
    range.min = '0';
    range.max = '100';
    range.step = '1';
    range.setAttribute('aria-label', 'Porównaj poprzednią i nową stronę: ' + label);
    seam.setAttribute('aria-hidden', 'true');
    seam.innerHTML = '<span class="shot-grip"><svg viewBox="0 0 24 24" focusable="false"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5"/></svg></span>';

    function syncRange(round) {
      if (round === lastRound) return;
      lastRound = round;
      range.value = String(round);
      range.setAttribute('aria-valuetext', 'Poprzednia strona: ' + round + '%, nowa strona: ' + (100 - round) + '%');
    }
    function set(value, quiet) {
      value = Math.max(0, Math.min(100, value));
      var changed = Math.abs(value - lastVal) >= 0.01;
      if (changed) {
        lastVal = value;
        frame.style.setProperty('--seam', (Math.round(value * 100) / 100) + '%');
        var isOld = value > 80, isNew = value < 20;
        if (isOld !== wasOld) { wasOld = isOld; frame.classList.toggle('is-old', isOld); }
        if (isNew !== wasNew) { wasNew = isNew; frame.classList.toggle('is-new', isNew); }
      }
      if (!quiet && lastVal >= 0) syncRange(Math.round(lastVal));
    }
    function take() {
      touched = true;
      if (timerId) { window.clearTimeout(timerId); timerId = 0; }
      if (frameId) { window.cancelAnimationFrame(frameId); frameId = 0; }
      if (lastVal >= 0) syncRange(Math.round(lastVal));
    }
    function valueAt(box, clientX) {
      return box.width > 0 ? (clientX - box.left) / box.width * 100 : (lastVal >= 0 ? lastVal : 50);
    }
    function flushDrag() {
      dragRaf = 0;
      set(pending, false);
    }
    function queue(value) {
      pending = value;
      if (!dragRaf) dragRaf = window.requestAnimationFrame(flushDrag);
    }
    function release(event) {
      if (!drag || event.pointerId !== drag.id) return;
      var d = drag;
      drag = null;
      try {
        if (event.type !== 'lostpointercapture' && frame.hasPointerCapture && frame.hasPointerCapture(d.id)) {
          frame.releasePointerCapture(d.id);
        }
      } catch (e) {}
      if (dragRaf) { window.cancelAnimationFrame(dragRaf); dragRaf = 0; }
      if (event.type === 'pointerup' && !d.canceled) { take(); set(valueAt(d, event.clientX), false); }
      // The browser took the finger over for a scroll or a pinch zoom: put the seam back.
      else if (event.type === 'pointercancel' && d.touch && d.moved && d.from >= 0) set(d.from, false);
      else if (lastVal >= 0) syncRange(Math.round(lastVal));
    }

    range.addEventListener('input', function () { take(); set(Number(range.value), false); });
    range.addEventListener('focus', function () { if (lastVal >= 0) syncRange(Math.round(lastVal)); });
    frame.addEventListener('pointerdown', function (event) {
      if (event.button || !event.isPrimary) return;
      var box = frame.getBoundingClientRect();
      drag = {
        id: event.pointerId,
        left: box.left,
        width: box.width,
        moved: false,
        canceled: false,
        from: lastVal,
        touch: event.pointerType === 'touch',
        x: event.clientX,
        y: event.clientY
      };
      try { frame.setPointerCapture(event.pointerId); } catch (e) {}
      // A finger may be starting a page scroll, so only a mouse or pen moves the seam (and stops its opening) straight away.
      if (!drag.touch) { take(); event.preventDefault(); range.focus({ preventScroll: true }); queue(valueAt(drag, event.clientX)); }
    });
    frame.addEventListener('pointermove', function (event) {
      if (!drag || event.pointerId !== drag.id || drag.canceled) return;
      if (!drag.moved && drag.touch) {
        var dx = Math.abs(event.clientX - drag.x), dy = Math.abs(event.clientY - drag.y);
        // A tap may wobble; past that it is a scroll (the browser itself also takes over at about 10 to 15 px).
        if (dy > 12 && dy > dx) {
          drag.canceled = true;
          try { if (frame.hasPointerCapture && frame.hasPointerCapture(drag.id)) frame.releasePointerCapture(drag.id); } catch (e) {}
          return;
        }
        if (dx < 6 || dx < dy) return;
        // Never opened yet: a drag that gets interrupted ends where the opening would have.
        drag.from = touched ? lastVal : 50;
        take();
      }
      drag.moved = true;
      queue(valueAt(drag, event.clientX));
    });
    frame.addEventListener('pointerup', release);
    frame.addEventListener('pointercancel', release);
    frame.addEventListener('lostpointercapture', release);

    frame.appendChild(el('span', 'shot-side shot-side-old', 'Przed'));
    frame.appendChild(el('span', 'shot-side shot-side-new', 'Po'));
    frame.appendChild(range);
    frame.appendChild(seam);
    figure.classList.add('is-live');

    if (still || !window.IntersectionObserver) { set(50, false); return; }
    set(100, false);
    var observer = new IntersectionObserver(function (entries) {
      if (!entries[entries.length - 1].isIntersecting) return;
      observer.disconnect();
      Promise.all([ready(after), ready(before)]).then(function () {
        if (touched || !frame.isConnected) return;
        timerId = window.setTimeout(function () {
          timerId = 0;
          if (touched || !frame.isConnected) return;
          var begin = 0;
          function glide(now) {
            frameId = 0;
            if (touched || !frame.isConnected) return;
            if (!begin) begin = now;
            var t = Math.max(0, Math.min(1, (now - begin) / 1100));
            set(100 - 50 * t * t * (3 - 2 * t), t < 1);
            if (t < 1) frameId = window.requestAnimationFrame(glide);
          }
          frameId = window.requestAnimationFrame(glide);
        }, 500);
      });
      // 70% of the picture, or of the window when the window is shorter than the picture.
    }, { threshold: 0.7 * Math.min(1, window.innerHeight / Math.max(1, frame.offsetHeight)) });
    observer.observe(frame);
  }

  [].forEach.call(document.querySelectorAll('[data-porownanie]'), enhance);
})();
