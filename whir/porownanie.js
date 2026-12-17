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

  function enhance(figure) {
    var frame = figure.querySelector('.shot-frame');
    var before = figure.querySelector('.shot-przed');
    if (!frame || !before) return;

    var label = figure.getAttribute('data-porownanie');
    var range = el('input', 'shot-range');
    var seam = el('span', 'shot-seam');
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var touched = false, drag = null, frameId = 0;

    range.type = 'range';
    range.min = '0';
    range.max = '100';
    range.step = '1';
    range.setAttribute('aria-label', 'Porównaj poprzednią i nową stronę: ' + label);
    seam.setAttribute('aria-hidden', 'true');
    seam.innerHTML = '<span class="shot-grip"><svg viewBox="0 0 24 24" focusable="false"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5"/></svg></span>';

    function set(value) {
      value = Math.max(0, Math.min(100, value));
      range.value = String(Math.round(value));
      range.setAttribute('aria-valuetext', 'Poprzednia strona: ' + range.value + '%, nowa strona: ' + (100 - range.value) + '%');
      frame.style.setProperty('--seam', value + '%');
      frame.classList.toggle('is-old', value > 80);
      frame.classList.toggle('is-new', value < 20);
    }
    function take() {
      touched = true;
      window.cancelAnimationFrame(frameId);
    }
    function follow(event) {
      var box = frame.getBoundingClientRect();
      set((event.clientX - box.left) / box.width * 100);
    }
    function release(event) {
      if (!drag) return;
      if (event.type === 'pointerup' && !drag.moved) follow(event);
      drag = null;
    }

    range.addEventListener('input', function () { take(); set(Number(range.value)); });
    frame.addEventListener('pointerdown', function (event) {
      if (event.button) return;
      take();
      drag = { moved: false, touch: event.pointerType === 'touch', x: event.clientX, y: event.clientY };
      frame.setPointerCapture(event.pointerId);
      // A finger may be starting a page scroll, so only a mouse or pen moves the seam straight away.
      if (event.pointerType !== 'touch') { event.preventDefault(); range.focus({ preventScroll: true }); follow(event); }
    });
    frame.addEventListener('pointermove', function (event) {
      if (!drag) return;
      if (!drag.moved && drag.touch) {
        var dx = Math.abs(event.clientX - drag.x), dy = Math.abs(event.clientY - drag.y);
        if (dx < 6 || dx < dy) return;
      }
      drag.moved = true;
      follow(event);
    });
    frame.addEventListener('pointerup', release);
    frame.addEventListener('pointercancel', release);

    frame.appendChild(el('span', 'shot-side shot-side-old', 'Przed'));
    frame.appendChild(el('span', 'shot-side shot-side-new', 'Po'));
    frame.appendChild(range);
    frame.appendChild(seam);
    figure.classList.add('is-live');

    if (still || !window.IntersectionObserver) { set(50); return; }
    set(100);
    var observer = new IntersectionObserver(function (entries) {
      if (!entries[entries.length - 1].isIntersecting) return;
      observer.disconnect();
      var begin = 0;
      function glide(now) {
        if (touched || !frame.isConnected) return;
        if (!begin) begin = now;
        var t = Math.max(0, Math.min(1, (now - begin - 500) / 1100));
        set(100 - 50 * t * t * (3 - 2 * t));
        if (t < 1) frameId = window.requestAnimationFrame(glide);
      }
      frameId = window.requestAnimationFrame(glide);
    }, { threshold: 0.7 });
    observer.observe(frame);
  }

  [].forEach.call(document.querySelectorAll('[data-porownanie]'), enhance);
})();
