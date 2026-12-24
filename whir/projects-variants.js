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

  /* Before/after: old site on the left of the seam, new one on the right.
     A native range input carries keyboard and screen readers; the pointer works on the whole picture.
     It opens on the old site, then moves once to the middle when the card comes into view. */
  function compare(media, after, project, base, onCleanup) {
    var wrap = element('div', 'pv-compare');
    var before = element('img', 'pv-image pv-before');
    var range = element('input', 'pv-range');
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var touched = false, drag = null, frame = 0, timer = 0, dragRaf = 0, pending = 50;
    var lastVal = -1, lastRound = -1, wasOld = null, wasNew = null, observer = null;

    before.width = after.width;
    before.height = after.height;
    before.sizes = after.sizes;
    before.srcset = project.before.srcset;
    before.src = base + project.before.image;
    before.alt = 'Poprzednia strona: ' + project.label;
    before.loading = 'lazy';
    before.decoding = 'async';
    range.type = 'range';
    range.min = '0';
    range.max = '100';
    range.step = '1';
    range.setAttribute('aria-label', 'Porównaj poprzednią i nową stronę: ' + project.label);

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
        wrap.style.setProperty('--seam', (Math.round(value * 100) / 100) + '%');
        var isOld = value > 80, isNew = value < 20;
        if (isOld !== wasOld) { wasOld = isOld; wrap.classList.toggle('is-old', isOld); }
        if (isNew !== wasNew) { wasNew = isNew; wrap.classList.toggle('is-new', isNew); }
      }
      if (!quiet && lastVal >= 0) syncRange(Math.round(lastVal));
    }
    function take() {
      touched = true;
      if (timer) { window.clearTimeout(timer); timer = 0; }
      if (frame) { window.cancelAnimationFrame(frame); frame = 0; }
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
        if (event.type !== 'lostpointercapture' && wrap.hasPointerCapture && wrap.hasPointerCapture(d.id)) {
          wrap.releasePointerCapture(d.id);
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
    wrap.addEventListener('pointerdown', function (event) {
      if (event.button || !event.isPrimary) return;
      var box = wrap.getBoundingClientRect();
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
      try { wrap.setPointerCapture(event.pointerId); } catch (e) {}
      // A finger may be starting a page scroll, so only a mouse or pen moves the seam (and stops its opening) straight away.
      if (!drag.touch) { take(); event.preventDefault(); range.focus({ preventScroll: true }); queue(valueAt(drag, event.clientX)); }
    });
    wrap.addEventListener('pointermove', function (event) {
      if (!drag || event.pointerId !== drag.id || drag.canceled) return;
      if (!drag.moved && drag.touch) {
        var dx = Math.abs(event.clientX - drag.x), dy = Math.abs(event.clientY - drag.y);
        // A tap may wobble; past that it is a scroll (the browser itself also takes over at about 10 to 15 px).
        if (dy > 12 && dy > dx) {
          drag.canceled = true;
          try { if (wrap.hasPointerCapture && wrap.hasPointerCapture(drag.id)) wrap.releasePointerCapture(drag.id); } catch (e) {}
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
    wrap.addEventListener('pointerup', release);
    wrap.addEventListener('pointercancel', release);
    wrap.addEventListener('lostpointercapture', release);

    media.classList.add('pv-media-compare');
    wrap.appendChild(after);
    wrap.appendChild(before);
    wrap.appendChild(element('span', 'pv-side pv-side-old', 'Przed'));
    wrap.appendChild(element('span', 'pv-side pv-side-new', 'Po'));
    wrap.appendChild(range);
    var seam = element('span', 'pv-seam');
    seam.setAttribute('aria-hidden', 'true');
    seam.innerHTML = '<span class="pv-grip"><svg viewBox="0 0 24 24" focusable="false"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5"/></svg></span>';
    wrap.appendChild(seam);
    media.appendChild(wrap);

    if (onCleanup) {
      onCleanup.push(function () {
        touched = true;
        if (observer) { observer.disconnect(); observer = null; }
        if (timer) { window.clearTimeout(timer); timer = 0; }
        if (frame) { window.cancelAnimationFrame(frame); frame = 0; }
        if (dragRaf) { window.cancelAnimationFrame(dragRaf); dragRaf = 0; }
      });
    }

    if (still || !window.IntersectionObserver) { set(50, false); return; }
    set(100, false);
    observer = new IntersectionObserver(function (entries) {
      if (!entries[entries.length - 1].isIntersecting) return;
      observer.disconnect(); observer = null;
      Promise.all([ready(after), ready(before)]).then(function () {
        if (touched || !wrap.isConnected) return;
        timer = window.setTimeout(function () {
          timer = 0;
          if (touched || !wrap.isConnected) return;
          var begin = 0;
          function glide(now) {
            frame = 0;
            if (touched || !wrap.isConnected) return;
            if (!begin) begin = now;
            var t = Math.max(0, Math.min(1, (now - begin) / 1100));
            set(100 - 50 * t * t * (3 - 2 * t), t < 1);
            if (t < 1) frame = window.requestAnimationFrame(glide);
          }
          frame = window.requestAnimationFrame(glide);
        }, 500);
      });
    }, { threshold: 0.7 });
    observer.observe(wrap);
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
        img.srcset = project.srcset;
        img.sizes = '(max-width: 760px) calc(100vw - 140px), (max-width: 1100px) 38vw, (max-width: 1560px) 25vw, 384px';
      }
      img.src = base + project.image;
      img.alt = (project.before ? 'Nowa strona: ' : 'Zrzut ekranu strony: ') + project.label;
      img.loading = 'lazy';
      img.decoding = 'async';
      media.appendChild(img);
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
