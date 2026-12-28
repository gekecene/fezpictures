// One miniature film set on a turntable. The scroll pulls the camera out of it, turns it round and lifts us above it.
const root = document.documentElement, $ = s => document.querySelector(s);
const canvas = $('canvas'), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Frame numbers of the shot: 0 inside the tunnel, FRONT and BACK of the set, TOP from above.
const FRONT = 120, BACK = 240, TOP = 360;
const DISC = .628;                                               // width of the turntable, as a part of the full 16:9 frame
// The lit rim every five frames from 315 on: centre x and y, half width, half height.
const RIM = [[.5036, .5647, .2462, .1907], [.5045, .5517, .2400, .2009], [.5028, .5444, .2363, .2102], [.4968, .5365, .2402, .2137], [.4964, .5265, .2374, .2172], [.4960, .5170, .2345, .2203], [.4959, .5092, .2319, .2223], [.4957, .5033, .2299, .2234], [.4956, .4995, .2285, .2238], [.4954, .4980, .2280, .2241]];
const rim = f => { const p = clamp((f - 315) / 5, 0, RIM.length - 1), i = Math.min(RIM.length - 2, p | 0); return RIM[i].map((v, k) => mix(v, RIM[i + 1][k], p - i)); };
const [RX, RY, RR, RV] = RIM[RIM.length - 1];
const LAMPS = [[.619, .5], [.672, .5]];                          // the train in the first frame

function start() {
  const ctx = canvas.getContext('2d', { alpha: false });
  const tall = innerWidth < innerHeight * .9, set = tall ? { name: 'dar', crop: .7 } : { name: 'genis', crop: 1 };

  // Pictures arrive in packs: every eighth frame first, the rest fills in while the visitor reads.
  const files = new Map(), ready = new Map(), busy = new Set(); let list = [];
  const load = async n => {
    const buf = await (await fetch(`${set.name}-${n}.bin`)).arrayBuffer(), d = new DataView(buf), count = d.getUint32(0, true);
    for (let i = 0, at = 4 + count * 8; i < count; i++) {
      const size = d.getUint32(8 + i * 8, true); files.set(d.getUint32(4 + i * 8, true), new Blob([new Uint8Array(buf, at, size)], { type: 'image/webp' })); at += size;
    }
    list = [...files.keys()].sort((a, b) => a - b);
  };
  const around = f => { let a = 0, b = list.length - 1; while (b - a > 1) { const m = (a + b) >> 1; list[m] <= f ? a = m : b = m; } return [a, b]; };
  const KEEP = tall ? 30 : 26;
  const decode = (f, way) => {                                    // keep the frames near the current one ready, more of them ahead
    if (!list.length) return; const [a] = around(f), wanted = [];
    for (let k = 0; k < KEEP; k++) { const i = a + (k % 3 === 2 ? -((k + 1) / 3) : k - Math.floor((k + 1) / 3)) * way; if (list[i] !== undefined) wanted.push(list[i]); }
    for (const i of wanted) { if (busy.size >= 4) break; if (ready.has(i) || busy.has(i)) continue;
      busy.add(i); createImageBitmap(files.get(i)).then(b => ready.set(i, b)).catch(() => {}).finally(() => busy.delete(i)); }
    if (ready.size > KEEP * 1.6) for (const [i, b] of ready) if (!wanted.includes(i)) { b.close(); ready.delete(i); if (ready.size <= KEEP) break; }
  };
  const nearest = f => { let l = -1, r = -1; for (const i of ready.keys()) { if (i <= f && (l < 0 || i > l)) l = i; if (i >= f && (r < 0 || i < r)) r = i; } return [l < 0 ? r : l, r < 0 ? l : r]; };

  // Scroll stops, read from the page itself.
  let w, h, dpr, stops;
  const measure = () => {
    w = canvas.clientWidth; h = canvas.clientHeight; dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const top = s => $(s).getBoundingClientRect().top + scrollY, end = s => top(s) + $(s).offsetHeight - innerHeight;
    stops = [[0, 0], [top('.world'), 108], [end('.world'), 146], [top('.behind'), 230], [end('.behind'), 252], [root.scrollHeight - innerHeight - 4, TOP]];
    const d = ringSize(); root.style.setProperty('--d', d + 'px'); root.style.setProperty('--ring', h * (w < h ? .34 : .37) + d / 2 + 'px');
  };
  const ringSize = () => Math.min(h * .5, w * .62);
  addEventListener('resize', measure); measure(); document.fonts.ready.then(measure);

  // Drag turns the set by hand; the mouse alone nudges it.
  let hand = 0, speed = 0, held = null, mx = 0, my = 0, px = 0, py = 0;
  canvas.addEventListener('pointerdown', e => { held = e.clientX; speed = 0; canvas.setPointerCapture(e.pointerId); canvas.classList.add('held'); });
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') { mx = e.clientX / w * 2 - 1; my = e.clientY / h * 2 - 1; }
    if (held === null) return; const d = (held - e.clientX) / Math.max(420, w * .6) * 130; held = e.clientX; hand += d; speed = mix(speed, d * 60, .4);
  });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { held = null; canvas.classList.remove('held'); });

  const dust = Array.from({ length: tall ? 26 : 46 }, () => [Math.random(), Math.random(), .4 + Math.random() * 1.5, Math.random() * 6.3]);
  const glow = (x, y, r, color, a) => { if (a <= 0) return; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${color},${a})`); g.addColorStop(.35, `rgba(${color},${a * .28})`); g.addColorStop(1, `rgba(${color},0)`); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
  const rolls = [...document.querySelectorAll('.copy > *')].map(el => ({ el, box: el.parentElement, i: [...el.parentElement.children].indexOf(el) }));
  const mark = $('header .mark'), name = $('.end .name'), foot = $('.end .foot');
  let f = 0, before = 0, shown = false, last = 0, way = 1;

  const frame = now => {
    requestAnimationFrame(frame); if (document.hidden) return;
    const t = now / 1000, gap = t - before, dt = Math.min(.05, gap); before = t;
    let i = 0; while (i < stops.length - 2 && scrollY > stops[i + 1][0]) i++;
    const [ya, fa] = stops[i], [yb, fb] = stops[i + 1], goal = mix(fa, fb, clamp((scrollY - ya) / Math.max(1, yb - ya)));
    f = gap > .4 ? goal : f + (goal - f) * (1 - Math.exp(-dt * 8)); if (Math.abs(goal - f) < .02) f = goal;
    px += (mx - px) * Math.min(1, dt * 4); py += (my - py) * Math.min(1, dt * 4);

    // The hand only turns the set while it stands level on the table.
    const free = step(96, 118, f) * (1 - step(250, 266, f));
    if (held === null) { hand += speed * dt; speed *= Math.exp(-dt * 3); hand *= Math.exp(-dt * .9); }
    if (free > 0) hand = clamp(hand, FRONT - f, BACK - f); else hand = 0;
    const shot = clamp(f + (hand - px * 9 * (held === null ? 1 : 0)) * free, free === 1 ? FRONT : 0, free === 1 ? BACK : TOP);
    if (Math.abs(shot - last) > .01) way = shot > last ? 1 : -1; last = shot; decode(shot, way);

    // Where the frame sits: filling the screen, then beside the words, then as the ring of the logo.
    const port = w < h * .9, full = Math.max(w / set.crop, h * 16 / 9) * 1.035, disc = port ? w * .98 : Math.min(w * .58, h * 1.12), fit = disc / DISC;
    const out = step(62, 124, f), over = step(262, 352, f), side = step(152, 226, f), lap = port ? 0 : .165 * w;
    const size = mix(mix(full, fit, out), ringSize() / (RR * 2), over), drift = 1 - step(300, 350, f);
    const tallen = mix(1, RR / RV, over), high = size * 9 / 16 * tallen;      // the last frame's ring is a hair flat: round it
    const cx = mix(mix(port ? (.5 - .47) * full : 0, mix(lap, -lap, side), out), (.5 - RX) * size, over) + w / 2 - px * mix(.014 * w, .006 * w, out) * drift;
    const cy = mix(mix(h * .5, h * (port ? .36 : .5), out), h * (port ? .34 : .37) + (.5 - RY) * size * 9 / 16 * tallen, over) - py * mix(.012 * h, .006 * h, out) * drift;
    const x0 = cx - size / 2, y0 = cy - high / 2, dx = size * (1 - set.crop) / 2;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = '#070707'; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    const [l, r] = nearest(shot), quiet = mix(1, .5, step(348, 360, f));
    if (l >= 0) {
      const k = l === r ? 0 : step(.2, .8, (shot - l) / (r - l)), blend = r - l <= 4;
      const put = (n, a) => { if (a > .004) { ctx.globalAlpha = a * quiet; ctx.drawImage(ready.get(n), x0 + dx, y0, size * set.crop, high); } };
      if (blend) { put(l, 1 - k); put(r, k); } else put(k < .5 ? l : r, 1);
      if (!shown) { shown = true; canvas.classList.add('ready'); }
    }
    ctx.globalAlpha = 1;

    // The tunnel lives while we stand in it: the train breathes in the haze, the lamp trembles, dust floats.
    const inside = 1 - step(0, 16, f);
    if (inside > 0) {
      const breath = .5 + .5 * Math.sin(t * .8), tremble = Math.max(0, Math.sin(t * 13) * Math.sin(t * 7.3) * Math.sin(t * 1.1));
      for (const [lx, ly] of LAMPS) glow(x0 + lx * size, y0 + ly * size * 9 / 16, size * mix(.05, .1, breath), '226,234,255', inside * mix(.16, .42, breath));
      glow(x0 + .47 * size, y0 + .02 * size * 9 / 16, size * .3, '255,170,80', inside * tremble * .22);
    }
    const air = mix(.5, .16, out) * (1 - over); ctx.fillStyle = '#ffe2b8';
    if (air > .01) for (const [ax, ay, s, p] of dust) {
      const x = ((ax + t * .006 * s + Math.sin(t * .3 + p) * .01 - px * .006 * s) % 1 + 1) % 1, y = ((ay - t * .004 * s - f * .0012 * s) % 1 + 1) % 1;
      ctx.globalAlpha = air * (.35 + .65 * Math.abs(Math.sin(t * .5 + p))); ctx.beginPath(); ctx.arc(x * w, y * h, s * .8, 0, 7); ctx.fill();
    }

    // From above the lit rim is the ring of the logo, and the planet rolls to its place on it.
    const orbit = step(318, 340, f);
    if (orbit > 0) {
      const [ex, ey, rx, ry] = rim(f), R = rx * size, V = ry * size * tallen, X = x0 + ex * size, Y = y0 + ey * high, line = step(346, 359, f);
      const angle = mix(Math.PI * 1.15, -Math.PI / 4, step(318, 358, f)) + px * .14 * line;
      ctx.globalCompositeOperation = 'source-over';
      const clean = ctx.createRadialGradient(X, Y, R * 1.1, X, Y, R * 1.45); clean.addColorStop(0, 'rgba(7,7,7,0)'); clean.addColorStop(1, `rgba(7,7,7,${orbit})`);
      ctx.fillStyle = clean; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = ctx.fillStyle = '#F3EDE2';
      if (line > 0) { ctx.globalAlpha = line; ctx.lineWidth = R * .028; ctx.beginPath(); ctx.ellipse(X, Y, R, V, 0, 0, 7); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(X + Math.cos(angle) * R, Y + Math.sin(angle) * V, R * .137 * orbit, 0, 7); ctx.fill();
    }

    for (const r of rolls) {
      const y = r.box.getBoundingClientRect().top / innerHeight, d = clamp(Math.abs(y) * 1.7 - r.i * .08, 0, 1) * Math.sign(y);
      r.el.style.transform = d ? `translateY(${(d * 34).toFixed(1)}px)` : 'none'; r.el.style.opacity = (1 - Math.abs(d)).toFixed(3);
    }
    for (const [el, o] of [[name, step(338, 354, f)], [foot, step(348, 360, f)]]) { el.style.opacity = o; el.style.visibility = o ? 'visible' : 'hidden'; }
    mark.style.opacity = 1 - step(320, 345, f);
  };

  load(0).then(async () => { requestAnimationFrame(frame); for (let n = 1; n < 5; n++) await load(n).catch(() => {}); }).catch(() => root.classList.remove('live'));
}
if (root.classList.contains('live')) start();
