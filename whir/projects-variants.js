(function () {
  'use strict';

  var cleanups = new WeakMap();
  var variants = [
    { id: 'grid', label: 'Siatka' },
    { id: 'bento', label: 'Bento' },
    { id: 'strip', label: 'Pas' }
  ];

  function element(tag, className, content) {
    var node = document.createElement(tag);
    node.className = className;
    if (content != null) node.textContent = content;
    return node;
  }

  function appendLink(parent, project) {
    if (!project.url) return;
    var row = element('div', 'pv-links');
    var link = element('a', 'pv-link', project.linkLabel || 'Zobacz stronę');
    link.href = project.url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.setAttribute('aria-label', link.textContent + ': ' + project.label + ' (otwiera się w nowej karcie)');
    row.appendChild(link);
    if (project.page) {
      link.classList.add('pv-out');
      var about = element('a', 'pv-link pv-about', 'O projekcie');
      about.href = project.page;
      about.setAttribute('aria-label', 'O projekcie: ' + project.label);
      row.appendChild(about);
    }
    parent.appendChild(row);
  }

  function appendCopy(parent, project, includeTitle, includeDescription) {
    if (includeTitle) parent.appendChild(element('h3', 'pv-title', project.label));
    if (project.status) parent.appendChild(element('p', 'pv-status', project.status));
    if (includeDescription && project.description) {
      parent.appendChild(element('p', 'pv-description', project.description));
    }
    appendLink(parent, project);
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
      var limit = .7 * Math.min(1, innerHeight / box.offsetHeight);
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

  /* A phone gets the phone version of each site: a whole desktop page is unreadable at that size. */
  function framed(img, phone) {
    if (!phone) return img;
    var picture = element('picture', 'pv-picture');
    var source = document.createElement('source');
    source.media = '(max-width: 520px)';
    source.sizes = 'calc(100vw - 140px)';
    source.srcset = phone;
    picture.append(source, img);
    return picture;
  }

  function compare(media, after, project, base, onCleanup) {
    var box = element('div', 'pv-compare');
    var before = element('img', 'pv-image pv-before');
    before.width = after.width;
    before.height = after.height;
    before.loading = 'lazy';
    before.decoding = 'async';
    var old = framed(before, project.before.phone);
    if (project.before.srcset) {
      before.sizes = after.sizes;
      before.srcset = project.before.srcset;
    }
    before.src = base + project.before.image;
    before.alt = 'Poprzednia strona: ' + project.label;
    media.classList.add('pv-media-compare');
    box.append(after.closest('picture') || after, old);
    media.appendChild(box);
    onCleanup.push(slider(box, before, after, project.label, 'pv-'));
  }

  function card(project, id, base, index, onCleanup) {
    var article = element('article', 'pv-card' + (project.image ? '' : ' pv-card-text'));
    article.dataset.projectIndex = String(index + 1);
    var media = element('div', 'pv-media' + (project.image ? '' : ' pv-metal'));
    article.appendChild(media);

    if (project.image) {
      var img = element('img', 'pv-image');
      if (project.width && project.height) {
        img.width = project.width;
        img.height = project.height;
      }
      if (project.srcset) {
        img.sizes = '(max-width: 760px) calc(100vw - 140px), (max-width: 1100px) 38vw, (max-width: 1560px) 25vw, 384px';
      }
      img.loading = 'lazy';
      img.decoding = 'async';
      var shown = framed(img, project.phone);
      if (project.srcset) img.srcset = project.srcset;
      img.src = base + project.image;
      img.alt = (project.before ? 'Nowa strona: ' : 'Zrzut ekranu strony: ') + project.label;
      media.appendChild(shown);
      if (project.before) compare(media, img, project, base, onCleanup);
    } else if (id === 'strip') {
      var label = element('span', 'pv-metal-title', project.label);
      label.setAttribute('aria-hidden', 'true');
      media.appendChild(label);
    } else {
      media.appendChild(element('h3', 'pv-metal-title', project.label));
      var metalCopy = element('div', 'pv-metal-copy');
      if (project.description) {
        metalCopy.appendChild(element('p', 'pv-description', project.description));
      }
      if (id === 'bento') appendCopy(metalCopy, project, false, false);
      media.appendChild(metalCopy);
    }

    if (project.image || id !== 'bento') {
      var caption = element('div', 'pv-caption');
      appendCopy(caption, project, Boolean(project.image) || id === 'strip',
        Boolean(project.image) || id === 'strip');
      article.appendChild(caption);
    }
    return article;
  }

  function attachStrip(mount, row, onCleanup) {
    var track = element('div', 'pv-progress');
    track.setAttribute('aria-hidden', 'true');
    var fill = element('span', 'pv-progress-fill');
    track.appendChild(fill);
    mount.appendChild(track);
    var distance = 0, lastProgress = -1;

    function syncProgress() {
      var progress = distance > 0 ? Math.max(0, Math.min(1, row.scrollLeft / distance)) : 1;
      if (Math.abs(progress - lastProgress) < 0.0005) return;
      lastProgress = progress;
      fill.style.transform = 'scaleX(' + progress.toFixed(4) + ')';
    }
    function measureRow() {
      distance = row.scrollWidth - row.clientWidth;
      row.classList.toggle('can-scroll', distance > 1);
      row.toggleAttribute('data-lenis-prevent-horizontal', distance > 1);
      syncProgress();
    }

    function onKeydown(event) {
      if (event.target !== row || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        row.scrollTo({ left: event.key === 'Home' ? 0 : row.scrollWidth, behavior: 'auto' });
        return;
      }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      var first = row.firstElementChild;
      var gap = parseFloat(window.getComputedStyle(row).columnGap) || 0;
      var step = first ? first.getBoundingClientRect().width + gap : row.clientWidth;
      row.scrollBy({
        left: event.key === 'ArrowRight' ? step : -step,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
      });
    }

    row.addEventListener('scroll', syncProgress, { passive: true });
    row.addEventListener('keydown', onKeydown);
    window.addEventListener('resize', measureRow, { passive: true });
    var observer = null;
    if (window.ResizeObserver) {
      observer = new ResizeObserver(measureRow);
      observer.observe(row);
      Array.prototype.forEach.call(row.children, function (child) { observer.observe(child); });
    }
    measureRow();
    onCleanup.push(function () {
      row.removeEventListener('scroll', syncProgress);
      row.removeEventListener('keydown', onKeydown);
      window.removeEventListener('resize', measureRow);
      if (observer) observer.disconnect();
    });
  }

  window.ProjectVariants = {
    list: variants,
    render: function (id, mount, projects, base) {
      if (!mount) return;
      var cleanup = cleanups.get(mount);
      if (cleanup) cleanup();
      cleanups.delete(mount);
      if (!variants.some(function (variant) { return variant.id === id; })) id = 'grid';
      mount.replaceChildren();
      mount.className = 'pv pv-' + id;
      var container = mount, fns = [];
      if (id === 'strip') {
        container = element('div', 'pv-row');
        container.tabIndex = 0;
        container.setAttribute('role', 'region');
        container.setAttribute('aria-label', 'Przewijana lista realizacji');
        mount.appendChild(container);
      }
      (projects || []).forEach(function (project, index) {
        container.appendChild(card(project, id, base || '', index, fns));
      });
      if (id === 'strip') attachStrip(mount, container, fns);
      if (fns.length) cleanups.set(mount, function () { fns.forEach(function (fn) { fn(); }); });
    }
  };
}());
