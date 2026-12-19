/* fig3d.js - 3D mannequin pictures for Steady. Shapes come from pose3d.js (pure); this file turns them into
   three.js objects, shares ONE WebGL renderer between all pictures (each picture is a plain 2D canvas that gets a
   copy of the rendered frame), and handles drag-to-turn, reset, lazy loading and the SVG fallback.
   API: SL_FIG3D.html(exId, esc) -> markup (flat SVG inside; same size as 3D)
        SL_FIG3D.mount(rootEl)   -> swaps new pictures under rootEl to 3D when possible (call after innerHTML)
        SL_FIG3D.mode() -> 'gl' | 'loading' | 'svg'      SL_FIG3D.reset(exId) */
(function (root) {
  const S = 0.01, YAW0 = -0.8, PITCH0 = 0.12, MAXPX = 1024, MAXEX = 4;
  const doc = typeof document !== 'undefined' ? document : null;
  const COL = { body: 0xd8d5ce, far: 0xb9b6b0, bad: 0xd98a86, badFar: 0xb87470, main: 0xe8833a, help: 0xf2c14e, weight: 0x4a525c, prop: 0x6b7480, bag: 0x8a7a5c };
  const ROUGH = { main: 0.6, help: 0.6, weight: 0.5, prop: 0.8 };
  const KEYS = [['a', false], ['b', false], ['x', true]];

  let R = null, glDead = false, losses = 0, loadState = 'idle', lastRoot = null, hintGone = false, escFn = s => String(s);
  let scene = null, cam = null, io = null, ro = null, raf = 0;
  const view = {};                       // exId -> {yaw, ty, pitch, tp}: survives render() rebuilds
  const panels = new Set(), picOf = new Map(), dirty = new Set(), anim = new Set();
  const cache = new Map();               // exId -> {B, pivots:{a,b,x}} (LRU, last MAXEX exercises)
  const geo = {}, mats = {};

  const nogl = () => !!(root.location && /[?&]nogl=1/.test(root.location.search || ''));
  const reduce = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const SP = () => root.SL_POSE, FG = () => root.SL_FIG;

  // ---------- markup (flat SVG inside; mount() swaps it for canvases)
  function inner(exId, esc) {
    const spec = FG().FIG[exId], names = ks => ks.map(k => FG().MUSCLES[k].name).join(', ');
    const items = [['a', false, '<b>1</b>', spec.cap[0]], ['b', false, '<b>2</b>', spec.cap[1]], ['x', true, '<b class="nt">Not this:</b>', spec.cap[2]]];
    return `<div class="figs3">${items.map(it => `<figure class="${it[1] ? 'bad' : 'ok'}">
      <div class="stage flat" data-k="${it[0]}">${FG().frame(spec, it[0], it[1])}${it[1] ? '<span class="xbadge" aria-hidden="true">&#10005;</span>' : ''}</div>
      <figcaption>${it[2]} ${esc(it[3])}</figcaption></figure>`).join('')}</div>
      <div class="bar3" hidden><div class="hint3${hintGone ? ' gone' : ''}" aria-hidden="true"><span>&harr;</span> Drag to turn</div><button type="button" class="reset3">Reset view</button></div>
      <div class="mus"><span class="dot m"></span><b>Main muscles:</b> ${esc(names(spec.main))}${spec.help && spec.help.length ? `<br><span class="dot h"></span><b>Also helps:</b> ${esc(names(spec.help))}` : ''}</div>`;
  }
  function html(exId, esc) {
    if (!FG().FIG[exId]) return '';
    escFn = esc || escFn;
    return `<div class="fig3" data-ex="${exId}">${inner(exId, escFn)}</div>`;
  }

  // ---------- mode, loading, renderer
  function mode() {
    if (nogl() || glDead || losses >= 2 || loadState === 'failed') return 'svg';
    if (loadState === 'loading') return 'loading';
    return root.THREE && getRenderer() ? 'gl' : 'svg';
  }
  function load() {
    if (loadState !== 'idle') return;
    if (root.THREE) { loadState = 'done'; return; }
    if (nogl() || !doc || !doc.head || typeof doc.createElement !== 'function') { loadState = 'failed'; return; }
    loadState = 'loading';
    const s = doc.createElement('script');
    s.src = 'lib/three.min.js?v=149';
    s.onload = () => { loadState = root.THREE ? 'done' : 'failed'; if (lastRoot) mount(lastRoot); };
    s.onerror = () => { loadState = 'failed'; };
    doc.head.appendChild(s);
  }
  function getRenderer() {
    if (R) return R;
    if (glDead || losses >= 2 || !root.THREE) return null;
    try {
      R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
      if (!R.getContext()) throw new Error('no context');
      R.setPixelRatio(1); R.setClearColor(0x000000, 0); R.setScissorTest(true);
      R.domElement.addEventListener('webglcontextlost', onLost);
      if (!scene) initScene();
    } catch (err) { try { R && R.dispose(); } catch (e) {} R = null; glDead = true; }
    return R;
  }
  function initScene() {
    scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x4a4650, 0.75));
    const key = new THREE.DirectionalLight(0xfff4e6, 0.95); key.position.set(2.2, 3.6, 3.2); scene.add(key);
    const fill = new THREE.DirectionalLight(0xbfd0ff, 0.35); fill.position.set(-3, 1.5, 1.5); scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 0.3); rim.position.set(-1, 2.5, -3.5); scene.add(rim);
  }
  function onLost(e) {
    e.preventDefault(); losses++;
    try { R.dispose(); } catch (err) {}
    R = null;
    panels.forEach(p => { if (p.el.isConnected) { p.el.innerHTML = inner(p.exId, escFn); p.el.classList.remove('live'); } release(p); });
    panels.clear(); dirty.clear(); anim.clear();
    if (losses < 2 && root.setTimeout) root.setTimeout(() => { if (lastRoot) mount(lastRoot); }, 500);   // come back to 3D on our own
  }

  // ---------- shared geometry / materials
  const G = (key, make) => geo[key] || (geo[key] = make());
  const M = k => mats[k] || (mats[k] = new THREE.MeshStandardMaterial({ color: COL[k], roughness: ROUGH[k] || 0.72, metalness: 0.02 }));
  const B_ = (k, c) => mats[k] || (mats[k] = new THREE.MeshBasicMaterial(c));
  const v3 = p => new THREE.Vector3(p[0] * S, p[1] * S, p[2] * S);

  function oriented(a, b) {
    const d = b.clone().sub(a), len = d.length(), g = new THREE.Group();
    g.position.copy(a).add(b).multiplyScalar(0.5);
    if (len > 1e-6) g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return { g, len };
  }
  function meshFor(sh) {
    if (sh.k === 'cap') {
      const o = oriented(v3(sh.a), v3(sh.b)), fl = o.len / S;
      const geom = G('cap' + sh.r.toFixed(1) + '_' + fl.toFixed(1), () => new THREE.CapsuleGeometry(sh.r * S, Math.max(o.len - 2 * sh.r * S, 0.0005), 5, 18));
      const mesh = new THREE.Mesh(geom, M(sh.m)); mesh.scale.z = sh.zs; o.g.add(mesh); return o.g;
    }
    if (sh.k === 'ball') {
      const mesh = new THREE.Mesh(G('sph', () => new THREE.SphereGeometry(1, 22, 16)), M(sh.m));
      mesh.position.copy(v3(sh.p)); mesh.scale.set(sh.r * S * sh.s[0], sh.r * S * sh.s[1], sh.r * S * sh.s[2]); return mesh;
    }
    if (sh.k === 'box') {
      const mesh = new THREE.Mesh(G('box', () => new THREE.BoxGeometry(1, 1, 1)), M(sh.m));
      mesh.position.copy(v3(sh.c)); mesh.scale.set(sh.size[0] * S, sh.size[1] * S, sh.size[2] * S); mesh.rotation.z = sh.rot || 0; return mesh;
    }
    const o = oriented(v3(sh.a), v3(sh.b));      // cylinder
    const mesh = new THREE.Mesh(G('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 20)), M(sh.m));
    mesh.scale.set(sh.r * S, o.len, sh.r * S); o.g.add(mesh); return o.g;
  }
  let blobTex = null;
  function blob() {
    if (!blobTex) {
      const c = doc.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 4, 64, 64, 62);
      gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 128, 128); blobTex = new THREE.CanvasTexture(c);
    }
    return blobTex;
  }
  function buildPivot(spec, k, bad, B) {
    const pivot = new THREE.Group(), g = new THREE.Group();
    g.position.x = -B.cx * S; pivot.add(g);
    SP().parts(spec, k, bad).forEach(sh => g.add(meshFor(sh)));
    const rr = Math.max(B.w * S, 0.62) * 0.62;
    const flat = (geom, mat, y, sx, sy) => { const m = new THREE.Mesh(geom, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.scale.set(sx, sy, 1); pivot.add(m); return m; };
    flat(G('disc', () => new THREE.CircleGeometry(1, 56)), B_('disc', { color: 0x2f3641 }), -0.004, rr, rr);
    flat(G('ring', () => new THREE.RingGeometry(0.985, 1, 72)), B_(bad ? 'ringBad' : 'ringOk', { color: bad ? 0xff7b7b : 0x5fd3a0 }), -0.002, rr, rr);
    flat(G('blobp', () => new THREE.PlaneGeometry(1, 1)), B_('blob', { map: blob(), transparent: true, depthWrite: false }), 0, rr * 1.5, rr);
    return pivot;
  }
  function entry(exId) {
    let e = cache.get(exId);
    if (e) { cache.delete(exId); cache.set(exId, e); return e; }
    const spec = FG().FIG[exId];
    e = { spec, B: SP().bounds(spec), pivots: {} };
    cache.set(exId, e);
    while (cache.size > MAXEX) cache.delete(cache.keys().next().value);
    return e;
  }
  const pivotOf = (e, k, bad) => e.pivots[k] || (e.pivots[k] = buildPivot(e.spec, k, bad, e.B));

  // ---------- drawing
  function frameCamera(B, aspect, pitch) {
    const vf = cam.fov * Math.PI / 180, rad = B.rad * S, h = B.h * S, cy = B.cy * S;
    const need = Math.max(h / 2 * 1.06, Math.hypot(rad, 0.12) * 1.05 / Math.min(1, aspect));
    const dist = need / Math.tan(vf / 2) * 0.98 + rad * 0.3;
    cam.aspect = aspect; cam.updateProjectionMatrix();
    cam.position.set(0, cy + Math.sin(pitch) * dist, Math.cos(pitch) * dist);
    cam.lookAt(0, cy * 0.9, 0);
  }
  function draw(pic) {
    const r = R; if (!r) return;
    const st = pic.stage, cw = st.clientWidth, ch = st.clientHeight; if (!cw || !ch) return;
    const dpr = Math.min(root.devicePixelRatio || 1, 2), k = Math.min(1, MAXPX / (Math.max(cw, ch) * dpr));
    const w = Math.max(1, Math.round(cw * dpr * k)), h = Math.max(1, Math.round(ch * dpr * k));
    if (pic.canvas.width !== w || pic.canvas.height !== h) { pic.canvas.width = w; pic.canvas.height = h; }
    const el = r.domElement;
    if (el.width < w || el.height < h) r.setSize(Math.max(el.width, w), Math.max(el.height, h), false);
    const vs = view[pic.panel.exId], pivot = pivotOf(pic.panel.e, pic.k, pic.bad);
    pivot.rotation.y = vs.yaw; scene.add(pivot);
    frameCamera(pic.panel.e.B, cw / ch, vs.pitch);
    r.setViewport(0, 0, w, h); r.setScissor(0, 0, w, h);
    r.render(scene, cam);
    scene.remove(pivot);
    pic.ctx.clearRect(0, 0, w, h); pic.ctx.drawImage(el, 0, el.height - h, w, h, 0, 0, w, h);
  }
  function tick() {
    raf = 0;
    const quick = reduce();
    anim.forEach(id => {
      const vs = view[id], kk = quick ? 1 : 0.2;
      vs.yaw += (vs.ty - vs.yaw) * kk; vs.pitch += (vs.tp - vs.pitch) * kk;
      if (Math.abs(vs.ty - vs.yaw) <= 0.0008 && Math.abs(vs.tp - vs.pitch) <= 0.0008) { vs.yaw = vs.ty; vs.pitch = vs.tp; anim.delete(id); }
      panels.forEach(p => { if (p.exId === id) p.pics.forEach(pc => dirty.add(pc)); });
    });
    let n = 0;
    for (const pic of dirty) {
      if (n >= 3) break;
      dirty.delete(pic);
      if (!pic.stage.isConnected || !R) continue;
      if (!pic.vis) { pic.stale = true; continue; }
      draw(pic); n++;
    }
    if (dirty.size || anim.size) kick();
  }
  function kick() { if (!raf && root.requestAnimationFrame) raf = root.requestAnimationFrame(tick); }
  function turn(exId, dy, dp) {
    const vs = view[exId]; vs.ty += dy; vs.tp = Math.max(-0.05, Math.min(0.4, vs.tp + dp));
    if (!hintGone) { hintGone = true; if (doc && doc.querySelectorAll) doc.querySelectorAll('.hint3').forEach(h => h.classList.add('gone')); }
    anim.add(exId); kick();
  }
  function reset(exId) {
    const vs = view[exId]; if (!vs) return;
    vs.ty = vs.y0; vs.tp = PITCH0; anim.add(exId); kick();
  }

  // ---------- panels
  function release(p) { p.pics.forEach(pc => { picOf.delete(pc.stage); if (io) io.unobserve(pc.stage); if (ro) ro.unobserve(pc.stage); dirty.delete(pc); }); }
  function observers() {
    if (!io && 'IntersectionObserver' in root) io = new IntersectionObserver(es => es.forEach(e => {
      const pc = picOf.get(e.target); if (!pc) return;
      pc.vis = e.isIntersecting; if (pc.vis && pc.stale) { pc.stale = false; dirty.add(pc); kick(); }
    }));
    if (!ro && 'ResizeObserver' in root) ro = new ResizeObserver(es => es.forEach(e => { const pc = picOf.get(e.target); if (pc) { dirty.add(pc); } kick(); }));
  }
  function build(el) {
    const exId = el.dataset.ex, e = entry(exId), spec = e.spec, caps = spec.cap;
    if (!view[exId]) { const y0 = spec.yaw !== undefined ? spec.yaw : YAW0; view[exId] = { yaw: y0, ty: y0, y0, pitch: PITCH0, tp: PITCH0 }; }
    const p = { el, exId, e, pics: [] };
    el.classList.add('live');
    const stages = el.querySelectorAll('.stage');
    KEYS.forEach(([k, bad], i) => {
      const stage = stages[i], svg = stage.querySelector('svg'), c = doc.createElement('canvas');
      const label = (bad ? 'Not this' : 'Step ' + (k === 'a' ? 1 : 2) + ', correct form') + ': ' + caps[i] + '. 3D figure, drag or use arrow keys to turn.';
      c.addEventListener('focus', () => { p.focusI = i; });
      c.addEventListener('blur', () => { Promise.resolve().then(() => { if (c.isConnected) p.focusI = null; }); });   // removed by render(): keep, real blur: clear
      c.tabIndex = 0; c.setAttribute('role', 'img'); c.setAttribute('aria-label', label);
      if (svg) stage.replaceChild(c, svg); else stage.appendChild(c);
      stage.classList.remove('flat');
      const pic = { panel: p, k, bad, stage, canvas: c, ctx: c.getContext('2d'), vis: !io };
      p.pics.push(pic); picOf.set(stage, pic);
      let down = null;
      c.addEventListener('pointerdown', ev => { down = { x: ev.clientX, y: ev.clientY }; try { c.setPointerCapture(ev.pointerId); } catch (err) {} c.classList.add('drag'); });
      c.addEventListener('pointermove', ev => {
        if (!down) return;
        turn(exId, (ev.clientX - down.x) * 0.012, ev.pointerType === 'mouse' ? (ev.clientY - down.y) * 0.004 : 0);
        down = { x: ev.clientX, y: ev.clientY };
      });
      const up = () => { down = null; c.classList.remove('drag'); };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      c.addEventListener('keydown', ev => {
        const m = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.06], ArrowDown: [0, 0.06] }[ev.key];
        if (m) { ev.preventDefault(); turn(exId, m[0], m[1]); }
      });
      if (io) io.observe(stage); else dirty.add(pic);
      if (ro) ro.observe(stage);
    });
    const bar = el.querySelector('.bar3'), rb = el.querySelector('.reset3');
    if (bar) bar.hidden = false;
    if (rb) rb.addEventListener('click', () => reset(exId));
    panels.add(p);
    p.pics.forEach(pc => dirty.add(pc));
  }
  function adopt(el) {
    let old = null;
    panels.forEach(p => { if (!old && p.exId === el.dataset.ex && !p.el.isConnected) old = p; });
    if (!old) return false;
    const stages = el.querySelectorAll('.stage');
    el.classList.add('live');
    old.pics.forEach((pc, i) => {
      const stage = stages[i], svg = stage.querySelector('svg');
      picOf.delete(pc.stage); if (io) io.unobserve(pc.stage); if (ro) ro.unobserve(pc.stage);
      if (svg) stage.replaceChild(pc.canvas, svg); else stage.appendChild(pc.canvas);
      stage.classList.remove('flat');
      pc.stage = stage; picOf.set(stage, pc);
      if (io) io.observe(stage); else dirty.add(pc);
      if (ro) ro.observe(stage);
    });
    const bar = el.querySelector('.bar3'), rb = el.querySelector('.reset3'), exId = old.exId;
    if (bar) bar.hidden = false;
    if (rb) rb.addEventListener('click', () => reset(exId));
    old.el = el;
    if (old.focusI != null && old.pics[old.focusI]) old.pics[old.focusI].canvas.focus({ preventScroll: true });
    kick();
    return true;
  }
  function mount(rootEl) {
    if (!rootEl || !rootEl.querySelectorAll) return;
    lastRoot = rootEl;
    let fresh = Array.prototype.filter.call(rootEl.querySelectorAll('.fig3'), el => !el.classList.contains('live'));
    // render() rebuilds the markup: keep each live panel (canvases, listeners, focus) and move it into the new element
    if (mode() === 'gl') fresh = fresh.filter(el => !adopt(el));
    panels.forEach(p => { if (!p.el.isConnected) { release(p); panels.delete(p); } });
    if (!fresh.length) return;
    load();
    if (mode() !== 'gl') return;
    observers();
    fresh.forEach(build);
    kick();
  }

  root.SL_FIG3D = { html, mount, mode, reset };
})(typeof window !== 'undefined' ? window : globalThis);
