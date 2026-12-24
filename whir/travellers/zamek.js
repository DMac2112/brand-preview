/* Zamek — a zipper slider riding the route.
   The route itself becomes the zipper: AHEAD of the slider it is a closed chain (two rows of tiny teeth,
   offset half a pitch so they interlock); BEHIND it the two rows are opened apart, each on its own tape edge.
   The slider is drawn like the page's step-art: ink outline, mist body, light bridge, an ink pull tab with
   an eye and a slot. The slider is locked to the route tangent; the tab hangs by gravity (screen-down),
   trails with scroll speed, and is grabbed toward the pointer when it comes within ~250 px.
   Teeth are static geometry built once per relayout, split into chunks of at most 160 px that also end once the
   tangent has turned ~45 degrees (planChunks), so a half-plane through the slider never reaches another arm of the
   same chunk, even on a serpentine or a small loop. Chunks fully
   behind / ahead are toggled with display; only the chunk under the slider is cut by two half-plane clips whose
   transforms are moved with SVGTransform objects (no strings per frame). Idle = early return. */
(function (window, document) {
  'use strict';
  var CHUNK = 160;        // max route length per teeth chunk
  var MAX_TURN = 45 * Math.PI / 180;   // max cumulative absolute tangent turn per chunk

  // Pure: chunk boundaries (route lengths) from unit tangent samples TX/TY (n samples, spacing st).
  // A chunk ends at maxLen or when its cumulative |turn| passes maxTurn, whichever comes first.
  function planChunks(TX, TY, n, st, maxLen, maxTurn) {
    var b = [0], turn = 0, start = 0, total = (n - 1) * st;
    for (var i = 1; i < n; i++) {
      var d = Math.atan2(TX[i - 1] * TY[i] - TY[i - 1] * TX[i], TX[i - 1] * TX[i] + TY[i - 1] * TY[i]);
      d = d < 0 ? -d : d;
      var u = i * st;
      if (u - start >= maxLen || turn + d > maxTurn) {
        // cut before the step that would break the budget (at least one step per chunk)
        var cu = turn + d > maxTurn && i > 1 && (i - 1) * st > start + 1e-6 ? (i - 1) * st : u;
        if (cu < total - 1e-6) { b.push(cu); start = cu; turn = 0; if (cu === u) continue; }
      }
      turn += d;
    }
    b.push(total);
    return b;
  }
  // Flatten each segment once. Walk its cumulative length table in order, never
  // restarting at the first bend for each 2px sample. Unknown syntax uses SVG.
  function sampleRoute(d, X, Y) {
    if (!d || !/^\s*M/.test(d)) return false;
    var token = /\s*[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
    var x = 0, y = 0, mx, my, cmd, length = 0, segments = [];
    function number() {
      var m = token.exec(d);
      if (!m || !Number.isFinite(+m[0])) throw new Error('Invalid coordinate');
      return +m[0];
    }
    function segment(endX, endY, steps, point) {
      var table = [[length, x, y]];
      for (var k = 1; k <= steps; k++) {
        var p = k === steps ? [endX, endY] : point(k / steps);
        length += Math.hypot(p[0] - x, p[1] - y);
        x = p[0]; y = p[1];
        table.push([length, x, y]);
      }
      if (length > table[0][0]) segments.push(table);
    }
    // SVG endpoint-to-centre conversion in the ellipse's unit circle.
    function arc(rx, ry, angle, large, sweep, ex, ey) {
      if (rx < 0 || ry < 0 || (large !== 0 && large !== 1) || (sweep !== 0 && sweep !== 1))
        throw new Error('Invalid arc');
      if (!rx || !ry || (x === ex && y === ey)) return segment(ex, ey, 1);
      var phi = angle * Math.PI / 180, c = Math.cos(phi), s = Math.sin(phi);
      var dx = (x - ex) / 2, dy = (y - ey) / 2;
      var u = (c * dx + s * dy) / rx, v = (c * dy - s * dx) / ry;
      var scale = Math.max(1, Math.hypot(u, v));
      rx *= scale; ry *= scale; u /= scale; v /= scale;
      var h = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, 1 / (u*u + v*v) - 1));
      var cx = h * v, cy = -h * u, start = Math.atan2(v - cy, u - cx);
      var turn = Math.atan2(-v - cy, -u - cx) - start;
      if (sweep && turn < 0) turn += 2 * Math.PI;
      if (!sweep && turn > 0) turn -= 2 * Math.PI;
      var midX = (x + ex) / 2, midY = (y + ey) / 2;
      segment(ex, ey, 256, function (t) {
        var a = start + t * turn, px = rx * (cx + Math.cos(a)), py = ry * (cy + Math.sin(a));
        return [midX + c * px - s * py, midY + s * px + c * py];
      });
    }
    try {
      // Only commas between numbers are separators. Sticky matching rejects gaps.
      d = d.trim().replace(/(\d)\s*,\s*(?=[+\d.-])/g, '$1 ').replace(/\s+/g, ' ');
      while (token.lastIndex < d.length) {
        if (d[token.lastIndex] === ' ') token.lastIndex++;
        if (/[MLHVQACZ]/.test(d[token.lastIndex])) cmd = d[token.lastIndex++];
        if (cmd === 'M') { mx = x = number(); my = y = number(); cmd = 'L'; }
        else if (cmd === 'Z') { segment(mx, my, 1); cmd = null; }
        else if (cmd === 'L') segment(number(), number(), 1);
        else if (cmd === 'H') segment(number(), y, 1);
        else if (cmd === 'V') segment(x, number(), 1);
        else if (cmd === 'A') arc(number(), number(), number(), number(), number(), number(), number());
        else if (cmd === 'Q' || cmd === 'C') {
          var ax = x, ay = y, bx = number(), by = number(), cx = number(), cy = number();
          var cubic = cmd === 'C', ex = cubic ? number() : cx, ey = cubic ? number() : cy;
          segment(ex, ey, 128, function (t) {
            var r = 1 - t;
            if (!cubic) return [r*r*ax + 2*r*t*bx + t*t*ex, r*r*ay + 2*r*t*by + t*t*ey];
            return [r*r*r*ax + 3*r*r*t*bx + 3*r*t*t*cx + t*t*t*ex,
                    r*r*r*ay + 3*r*r*t*by + 3*r*t*t*cy + t*t*t*ey];
          });
        } else return false;
      }
    } catch (e) { return false; }
    if (!segments.length || !Number.isFinite(length)) return false;
    var i = 0;
    for (var j = 0; j < segments.length; j++) {
      var table = segments[j];
      for (var k = 1; k < table.length; k++) {
        var a = table[k - 1], b = table[k];
        if (a[0] === b[0]) continue;
        while (i < X.length) {
          var distance = length * (i / (X.length - 1));
          if (distance > b[0]) break;
          var f = (distance - a[0]) / (b[0] - a[0]);
          X[i] = a[1] + f * (b[1] - a[1]); Y[i] = a[2] + f * (b[2] - a[2]);
          i++;
        }
      }
    }
    return i === X.length;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { sampleRoute: sampleRoute, planChunks: planChunks, CHUNK: CHUNK, MAX_TURN: MAX_TURN };
  if (!window.Travellers) return;
  var NS = 'http://www.w3.org/2000/svg';
  var DEG = 180 / Math.PI;

  // Slider in its own units, forward (towards the closed chain) = +y. Mouth at +15, shoulders at -15.
  var BODY = 'M0 -13.4L7.4 -15Q10.4 -15.6 10.5 -12C10.5 -4.5 6.3 3.5 5.5 12.4Q5.27 15 2.9 15L-2.9 15' +
    'Q-5.27 15 -5.5 12.4C-6.3 3.5 -10.5 -4.5 -10.5 -12Q-10.4 -15.6 -7.4 -15Z';
  var RAILS = 'M7.4 -11.4C7.4 -4.8 4.5 2.6 3.8 11.6M-7.4 -11.4C-7.4 -4.8 -4.5 2.6 -3.8 11.6';
  var BRIDGE = 'M-2.5 -9A2.5 2.5 0 0 1 2.5 -9L2.5 -0.6A2.5 2.5 0 0 1 -2.5 -0.6Z';
  // Pull tab, pivot at 0,0, hanging along +y. Outline + eye + slot, filled even-odd so the holes are real holes.
  var TAB = 'M-3.3 0A3.3 3.3 0 0 1 3.3 0L3.3 5.2C3.3 7 4.6 7.6 4.6 9.6L4.6 21.2A4.6 4.6 0 0 1 -4.6 21.2' +
    'L-4.6 9.6C-4.6 7.6 -3.3 7 -3.3 5.2Z' +
    'M-1.25 0A1.25 1.25 0 1 0 1.25 0A1.25 1.25 0 1 0 -1.25 0Z' +
    'M-1.6 11.6A1.6 1.6 0 0 1 1.6 11.6L1.6 19.4A1.6 1.6 0 0 1 -1.6 19.4Z';
  var PIVOT_Y = -3;       // where the tab hangs from (on the bridge)
  var SPLIT_Y = -6;       // where closed turns into open, hidden under the wide rear of the body

  var SSTEP = 2;          // route sampling step (px)
  var R_OUT = 250, R_IN = 50;
  var KV = 0.8;           // how far scroll speed swings the tab
  var W_PSI = 7, W_LS = 9;
  var AHEAD = 1, BEHIND = 2, NEAR = 3;

  var CSS =
    '.zp{overflow:visible}' +
    '.zp .zp-body{fill:var(--mist);stroke:var(--ink);stroke-width:1.5;stroke-linejoin:round}' +
    '.zp .zp-rail{fill:none;stroke:var(--steel);stroke-width:.9;stroke-linecap:round}' +
    '.zp .zp-bridge{fill:var(--bg);stroke:var(--ink);stroke-width:1.2;stroke-linejoin:round}' +
    '.zp .zp-tab{fill:var(--ink);fill-rule:evenodd;stroke:var(--bg);stroke-width:1.6;stroke-linejoin:round;paint-order:stroke}' +
    '.zp.zp-sm .zp-body{stroke-width:1.15}.zp.zp-sm .zp-bridge{stroke-width:.9}.zp.zp-sm .zp-rail{display:none}' +
    '.zp.zp-sm .zp-tab{stroke-width:1.2}';

  function make(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  // exact critically damped spring step: stable for any dt, no overshoot from rest
  function step(sp, target, w, dt) {
    var x0 = sp.x - target, k = sp.v + w * x0, e = Math.exp(-w * dt);
    sp.x = target + (x0 + k * dt) * e;
    sp.v = (sp.v - w * k * dt) * e;
  }
  function smooth(a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  function wrap(d) { d = d % 360; if (d > 180) d -= 360; else if (d < -180) d += 360; return d; }
  function r1(v) { return Math.round(v * 10) / 10; }
  function r2(v) { return Math.round(v * 100) / 100; }

  function config(small) {
    return small ? {
      K: 0.62,
      P: 2.6, tw: 1, tl: 1.8, co: 0.7, oo: 3.6, kw: 0.7
    } : {
      K: 1.15,
      P: 3.2, tw: 1.2, tl: 2.6, co: 1.0, oo: 6.5, kw: 0.8
    };
  }

  window.Travellers.register('zamek', function (host, env) {
    var reduce = !!env.reduce, small = !!env.mobile, C = config(small), hostSize = small ? 48 : 176;

    // ---------- slider (in the host) ----------
    var svg = make('svg', { 'class': 'zp', 'aria-hidden': 'true', focusable: 'false' });
    svg.style.overflow = 'visible';
    make('style', null, svg).textContent = CSS;
    function tf(node) { var t = svg.createSVGTransform(); node.transform.baseVal.appendItem(t); return t; }
    var body = make('g', null, svg), bodyR = tf(body), bodyS = tf(body);
    var NSS = { 'vector-effect': 'non-scaling-stroke' };
    function vs(attrs) { for (var k in NSS) attrs[k] = NSS[k]; return attrs; }
    make('path', vs({ 'class': 'zp-body', d: BODY }), body);
    make('path', vs({ 'class': 'zp-rail', d: RAILS }), body);
    make('path', vs({ 'class': 'zp-bridge', d: BRIDGE }), body);
    var tab = make('g', null, svg), tabT = tf(tab), tabR = tf(tab), tabS = tf(tab);
    make('path', vs({ 'class': 'zp-tab', d: TAB }), tab);
    host.appendChild(svg);

    // ---------- route samples + teeth (in the layer) ----------
    var N = 0, SX = null, SY = null, TX = null, TY = null, total = 0;
    var Q = { x: 0, y: 0, tx: 0, ty: 1 }, Q2 = { x: 0, y: 0, tx: 0, ty: 1 };
    var lroot = null, chunks = [], bounds = [0, 1], clipAT = null, clipAR = null, clipBT = null, clipBR = null;
    var routeHidden = false;

    function buildSamples(d) {
      if (!(total > 1)) { N = 0; return false; }
      var shared = env.samples && env.samples();
      var n, st, path = env.routePath;
      if (shared && shared.n >= 2 && shared.x && shared.y) {
        n = shared.n; st = shared.step;
        SX = shared.x; SY = shared.y;
      } else {
        n = Math.ceil(total / SSTEP) + 1; st = total / (n - 1);
        SX = new Float64Array(n); SY = new Float64Array(n);
        if (!sampleRoute(d, SX, SY)) {
          for (var i = 0; i < n; i++) { var p = path.getPointAtLength(i * st); SX[i] = p.x; SY[i] = p.y; }
        }
      }
      TX = new Float64Array(n); TY = new Float64Array(n);
      var ltx = 0, lty = 1;
      for (var j = 0; j < n; j++) {
        var a = j > 0 ? j - 1 : 0, b = j < n - 1 ? j + 1 : n - 1;
        var dx = SX[b] - SX[a], dy = SY[b] - SY[a], l = Math.sqrt(dx * dx + dy * dy);
        if (l > 1e-6) { ltx = dx / l; lty = dy / l; }
        TX[j] = ltx; TY[j] = lty;
      }
      N = n; sstep = st;
      return true;
    }
    var sstep = SSTEP;
    function sampleAt(u, out) {
      if (N < 2) { out.x = 0; out.y = 0; out.tx = 0; out.ty = 1; return; }
      var f = u / sstep;
      if (!(f > 0)) f = 0; else if (f > N - 1) f = N - 1;
      var i = f | 0; if (i > N - 2) i = N - 2;
      var r = f - i;
      out.x = SX[i] + (SX[i + 1] - SX[i]) * r;
      out.y = SY[i] + (SY[i + 1] - SY[i]) * r;
      var tx = TX[i] + (TX[i + 1] - TX[i]) * r, ty = TY[i] + (TY[i + 1] - TY[i]) * r, l = Math.sqrt(tx * tx + ty * ty);
      if (l > 1e-6) { out.tx = tx / l; out.ty = ty / l; } else { out.tx = TX[i]; out.ty = TY[i]; }
    }

    function buildTeeth() {
      var layer = env.layer;
      if (lroot && lroot.parentNode) lroot.parentNode.removeChild(lroot);
      chunks = [];
      if (N < 2) return;
      lroot = make('g', { 'class': 'zp-layer' });
      var defs = make('defs', null, lroot);
      var ca = make('clipPath', { id: 'zpAhead', clipPathUnits: 'userSpaceOnUse' }, defs);
      make('rect', { x: 0, y: -2400, width: 2400, height: 4800 }, ca);
      var cb = make('clipPath', { id: 'zpBehind', clipPathUnits: 'userSpaceOnUse' }, defs);
      make('rect', { x: -2400, y: -2400, width: 2400, height: 4800 }, cb);
      function ctf(node) { var t = env.routeSvg.createSVGTransform(); node.transform.baseVal.appendItem(t); return t; }
      clipAT = ctf(ca); clipAR = ctf(ca); clipBT = ctf(cb); clipBR = ctf(cb);

      var T = total, P = C.P, half = C.tl / 2, k, side, u;
      if (small) bounds = planChunks(TX, TY, N, sstep, CHUNK, MAX_TURN);
      else {
        // Preserve the desktop tape's exact 160px seams and 4px cord samples.
        bounds = [0];
        for (u = CHUNK; u < T; u += CHUNK) bounds.push(u);
        bounds.push(T);
      }
      var nCh = bounds.length - 1, ci;
      var cl = [], op = [], cd = [];
      for (k = 0; k < nCh; k++) { cl.push([]); op.push([]); cd.push([]); }
      for (side = -1; side <= 1; side += 2) {
        ci = 0;
        for (u = P * (side < 0 ? 0.25 : 0.75); u < T; u += P) {
          sampleAt(u, Q);
          while (ci < nCh - 1 && u >= bounds[ci + 1]) ci++;
          var nx = -Q.ty, ny = Q.tx, kk = ci;
          var vx = r2(nx * C.tl), vy = r2(ny * C.tl), o = side * C.co - half;
          cl[kk].push('M' + r1(Q.x + nx * o) + ' ' + r1(Q.y + ny * o) + 'l' + vx + ' ' + vy);
          o = side * C.oo - half;
          op[kk].push('M' + r1(Q.x + nx * o) + ' ' + r1(Q.y + ny * o) + 'l' + vx + ' ' + vy);
        }
        // tape edge: a thin cord through the outer ends of the opened teeth
        var ko = side * (C.oo + half);
        for (k = 0; k < nCh; k++) {
          var a = bounds[k], b = bounds[k + 1], parts = cd[k], first = true;
          for (u = a; ; u += 4) {
            if (u > b) u = b;
            sampleAt(u, Q);
            parts.push((first ? 'M' : 'L') + r1(Q.x - Q.ty * ko) + ' ' + r1(Q.y + Q.tx * ko));
            first = false;
            if (u >= b) break;
          }
        }
      }
      var gC = make('g', { 'class': 'zp-closed' }, lroot), gO = make('g', { 'class': 'zp-open' }, lroot);
      var sTooth = 'stroke-width:' + C.tw + 'px;stroke-linecap:round;fill:none';
      var sCord = 'stroke-width:' + C.kw + 'px;stroke-linecap:round;stroke-linejoin:round;fill:none';
      for (k = 0; k < nCh; k++) {
        var pc = make('path', { 'class': 'zp-c', d: cl[k].join('') || 'M0 0', style: sTooth }, gC);
        var go = make('g', null, gO);
        make('path', { 'class': 'zp-k', d: cd[k].join(''), style: sCord }, go);
        make('path', { 'class': 'zp-o', d: op[k].join('') || 'M0 0', style: sTooth }, go);
        pc.setAttribute('display', 'none'); go.setAttribute('display', 'none');
        chunks.push({ c: pc, o: go, st: 0, a: bounds[k], b: bounds[k + 1] });
      }
      layer.appendChild(lroot);
      if (!routeHidden) { env.routePath.style.opacity = '0'; routeHidden = true; }
    }
    function applyChunk(ch, st) {
      ch.st = st;
      if (st === AHEAD) {
        ch.c.removeAttribute('display'); ch.c.removeAttribute('clip-path'); ch.o.setAttribute('display', 'none');
      } else if (st === BEHIND) {
        ch.o.removeAttribute('display'); ch.o.removeAttribute('clip-path'); ch.c.setAttribute('display', 'none');
      } else {
        ch.c.removeAttribute('display'); ch.c.setAttribute('clip-path', 'url(#zpAhead)');
        ch.o.removeAttribute('display'); ch.o.setAttribute('clip-path', 'url(#zpBehind)');
      }
    }
    function updateChunks(split) {
      for (var k = 0; k < chunks.length; k++) {
        var ck = chunks[k], st = ck.b <= split ? BEHIND : ck.a >= split ? AHEAD : NEAR;
        if (st !== chunks[k].st) applyChunk(chunks[k], st);
      }
    }

    // ---------- pose ----------
    var fx = 0, fy = 1, pvx = 0, pvy = PIVOT_Y * C.K;
    var wA = NaN, wSx = NaN, wSy = NaN, wSt = NaN, wPx = NaN, wPy = NaN, wPsi = NaN, wLs = NaN;
    var psi = { x: 0, v: 0 }, ls = { x: 1, v: 0 };

    function poseAt(len, stat) {
      sampleAt(len, Q);
      fx = Q.tx; fy = Q.ty;
      var a = Math.atan2(fy, fx) * DEG - 90;
      if (!(Math.abs(a - wA) <= 0.15)) { bodyR.setRotate(a, 0, 0); wA = a; }
      var ar = a / DEG, p = PIVOT_Y * C.K;
      pvx = -p * Math.sin(ar); pvy = p * Math.cos(ar);
      if (N > 1 && chunks.length) {
        var sl = len + SPLIT_Y * C.K;
        sampleAt(sl, Q2);
        var th = Math.atan2(Q2.ty, Q2.tx) * DEG;
        if (!(Math.abs(Q2.x - wSx) <= 0.1 && Math.abs(Q2.y - wSy) <= 0.1 && Math.abs(th - wSt) <= 0.15)) {
          clipAT.setTranslate(Q2.x, Q2.y); clipAR.setRotate(th, 0, 0);
          clipBT.setTranslate(Q2.x, Q2.y); clipBR.setRotate(th, 0, 0);
          wSx = Q2.x; wSy = Q2.y; wSt = th;
        }
        updateChunks(sl);
      }
      if (stat) { psi.x = 0; psi.v = 0; ls.x = 1; ls.v = 0; renderTab(0); }
    }
    function renderTab(eps) {
      if (!(Math.abs(pvx - wPx) <= eps && Math.abs(pvy - wPy) <= eps)) { tabT.setTranslate(pvx, pvy); wPx = pvx; wPy = pvy; }
      if (!(Math.abs(psi.x - wPsi) <= eps)) { tabR.setRotate(psi.x, 0, 0); wPsi = psi.x; }
      if (!(Math.abs(ls.x - wLs) <= eps * 0.02)) { tabS.setScale(C.K, C.K * ls.x); wLs = ls.x; }
    }
    function applyScale() {
      bodyS.setScale(C.K, C.K);
      if (small) svg.classList.add('zp-sm'); else svg.classList.remove('zp-sm');
      wA = wPx = wPy = wPsi = wLs = NaN;
    }

    // ---------- reduced motion: static pose that follows the host on scroll ----------
    var rafId = 0, onScroll = null, TRE = /translate3d\(\s*(-?[\d.]+(?:e-?\d+)?)px,\s*(-?[\d.]+(?:e-?\d+)?)px/;
    function syncFromHost() {
      rafId = 0;
      try {
        var m = TRE.exec(host.style.transform || '');
        if (!m || N < 2) return;
        var cx = +m[1] + hostSize / 2, cy = +m[2] + hostSize / 2;
        if (!geomDirty && Number.isFinite(lastLen) && Math.abs(cx - Q.x) < 0.5 && Math.abs(cy - Q.y) < 0.5) return;
        var best = 0, bd = Infinity;
        for (var i = 0; i < N; i++) { var dx = SX[i] - cx, dy = SY[i] - cy, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } }
        lastLen = best * sstep; geomDirty = false;
        poseAt(lastLen, true);
      } catch (e) {}
    }
    if (reduce) {
      onScroll = function () { if (!rafId) rafId = window.requestAnimationFrame(syncFromHost); };
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    // ---------- relayout ----------
    var relayoutTimer = 0, geomDirty = true, sleeping = false, lastLen = NaN, lastPx = null, lastPy = null;
    var builtD = null, builtSmall, api;
    function rebuild() {
      relayoutTimer = 0;
      try {
        var d = env.routePath.getAttribute('d'), nextTotal = env.total() || 0;
        if (N >= 2 && d && d === builtD && nextTotal === total && small === builtSmall &&
            lroot && lroot.parentNode === env.layer) return;
        builtD = null;
        total = nextTotal;
        buildSamples(d); buildTeeth();
        builtD = d; builtSmall = small;
      } catch (e) {
        try { if (lroot && lroot.parentNode) lroot.parentNode.removeChild(lroot); } catch (e2) {}
        chunks = []; env.routePath.style.opacity = ''; routeHidden = false;
      }
      wSx = wSy = wSt = NaN; geomDirty = true; sleeping = false;
      if (api) api.awake = !reduce;
      if (reduce) syncFromHost();
      // The page's loop may already be asleep, and new teeth stay hidden until a frame places them.
      if (env.wake) env.wake();
    }

    applyScale();
    renderTab(0);

    api = {
      awake: !reduce,
      pointerRadius: R_OUT + 16,
      resize: function (cssSize) {
        try {
          var size = cssSize || (small ? 48 : 176), half = size / 2, nextSmall = size < 100;
          hostSize = size;
          svg.setAttribute('viewBox', (-half) + ' ' + (-half) + ' ' + size + ' ' + size);
          if (nextSmall !== small) { small = nextSmall; C = config(small); N = 0; }
          applyScale(); geomDirty = true; sleeping = false; api.awake = !reduce;
        } catch (e) {}
      },
      relayout: function () {
        if (relayoutTimer) clearTimeout(relayoutTimer);
        if (N < 2) rebuild(); else relayoutTimer = setTimeout(rebuild, 120);
      },
      frame: function (t, s) {
        try {
          var len = s.len || 0;
          if (reduce) {
            if (geomDirty || !(Math.abs(len - lastLen) <= 0.02)) { poseAt(len, true); lastLen = len; geomDirty = false; }
            api.awake = false;
            return;
          }
          var px = small || s.px == null ? null : s.px, py = small || s.py == null ? null : s.py;
          var vel = s.vel || 0, av = vel < 0 ? -vel : vel;
          var moved = geomDirty || !(Math.abs(len - lastLen) <= 0.02);
          if (sleeping && !moved && px === lastPx && py === lastPy && av < 0.002) { api.awake = false; return; }
          lastPx = px; lastPy = py;
          if (moved) { poseAt(len, false); lastLen = len; geomDirty = false; }

          var dt = Math.min(s.dt || 16.7, 100) / 1000;
          // gravity pulls the tab screen-down; air drag pushes it against the direction of travel
          var gx = -KV * vel * fx, gy = 1 - KV * vel * fy;
          var tgt = Math.atan2(-gx, gy) * DEG, lsT = 1 - 0.16 * (av > 1 ? 1 : av);
          if (px !== null && py !== null) {
            var d = Math.sqrt(px * px + py * py);
            if (d < R_OUT) {
              var g = smooth(R_OUT, R_IN, d), ex = px - pvx, ey = py - pvy;
              if (ex * ex + ey * ey > 9) tgt += g * wrap(Math.atan2(-ex, ey) * DEG - tgt);
              lsT = lsT * (1 - g) + g * (1 + 0.14 * smooth(170, 40, d));
            }
          }
          tgt = psi.x + wrap(tgt - psi.x);
          step(psi, tgt, W_PSI, dt); step(ls, lsT, W_LS, dt);

          if (av < 0.002 && Math.abs(psi.x - tgt) < 0.04 && Math.abs(psi.v) < 0.05 && Math.abs(ls.x - lsT) < 0.0006 && Math.abs(ls.v) < 0.001) {
            psi.x = tgt; psi.v = 0; ls.x = lsT; ls.v = 0;
            renderTab(0.001); sleeping = true; api.awake = false;
          } else { sleeping = false; api.awake = true; renderTab(0.2); }
        } catch (e) {}
      },
      destroy: function () {
        if (relayoutTimer) clearTimeout(relayoutTimer);
        if (rafId) window.cancelAnimationFrame(rafId);
        if (onScroll) window.removeEventListener('scroll', onScroll);
        relayoutTimer = rafId = 0; onScroll = null; chunks = [];
      }
    };
    return api;
  });
})(typeof window !== 'undefined' ? window : {}, typeof document !== 'undefined' ? document : {});
