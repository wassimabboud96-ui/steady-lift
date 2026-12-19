(function (root) {
  // Hand-drawn stick-figure illustrations built from joint angles (no images, no downloads).
  // Angle convention: 0 = up, 90 = right, 180 = down, -90 = left. Figures face right.
  const L = { sh: 20, th: 21, to: 26, ua: 14, fa: 14 };
  const dir = a => { const r = a * Math.PI / 180; return [Math.sin(r), -Math.cos(r)]; };
  const add = (p, d, l) => [p[0] + d[0] * l, p[1] + d[1] * l];
  const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const f1 = n => n.toFixed(1);

  const GOOD = '#2f4a3c', BAD = '#b3261e', FAR = '#b9c3bc';
  const MAIN = 'rgba(224,122,31,.78)', HELP = 'rgba(242,193,78,.8)';

  // ankle-rooted pose at floor: s = ankle->knee, t = knee->hip
  const A = (x, s, t, r, u, f, o) => Object.assign({ a: [x, 92], s, t, r, u, f }, o);
  const AA = (x, y, s, t, r, u, f, o) => Object.assign({ a: [x, y], s, t, r, u, f }, o);
  // hip-rooted pose: t = hip->knee, s = knee->ankle
  const H = (x, y, t, s, r, u, f, o) => Object.assign({ h: [x, y], t, s, r, u, f }, o);

  const MUSCLES = {
    quads: { name: 'Quads (front of thigh)', seg: 'thigh', side: 1, a: .05, b: .95 },
    hams: { name: 'Hamstrings (back of thigh)', seg: 'thigh', side: -1, a: .05, b: .95 },
    glutes: { name: 'Glutes', seg: 'hip' },
    calves: { name: 'Calves', seg: 'shin', side: -1, a: .2, b: .9 },
    chest: { name: 'Chest', seg: 'torso', side: 1, a: .55, b: .98 },
    back: { name: 'Upper back and lats', seg: 'torso', side: -1, a: .4, b: 1 },
    abs: { name: 'Abs and core', seg: 'torso', side: 1, a: .02, b: .55 },
    lowback: { name: 'Lower back', seg: 'torso', side: -1, a: 0, b: .5 },
    biceps: { name: 'Biceps', seg: 'uarm', side: 1, a: .05, b: .95 },
    triceps: { name: 'Triceps', seg: 'uarm', side: -1, a: .05, b: .95 },
    shoulders: { name: 'Shoulders', seg: 'delt' },
    traps: { name: 'Neck and traps', seg: 'trap' }
  };
  const WIDTH = { thigh: 15, shin: 12, torso: 17, uarm: 11 };

  function joints(P) {
    let ankle, knee, hip;
    if (P.a) {
      ankle = [P.a[0], P.a[1] - (P.lift || 0)];
      knee = add(ankle, dir(P.s), L.sh); hip = add(knee, dir(P.t), L.th);
    } else {
      hip = P.h; knee = add(hip, dir(P.t), L.th); ankle = add(knee, dir(P.s), L.sh);
    }
    const rd = P.rd || 0;
    const mid = add(hip, dir(P.r), L.to / 2), sh = add(mid, dir(P.r + rd), L.to / 2);
    const el = add(sh, dir(P.u), L.ua), wr = add(el, dir(P.f), L.fa);
    const hd = P.hd !== undefined ? P.hd : P.r * 0.6 + rd * 0.3;
    const head = add(sh, dir(hd), 11);
    const J = { ankle, knee, hip, mid, sh, el, wr, head };
    if (P.l2) { J.knee2 = add(hip, dir(P.l2[0]), L.th); J.ankle2 = add(J.knee2, dir(P.l2[1]), L.sh); }
    if (P.a2) { J.el2 = add(sh, dir(P.a2[0]), L.ua); J.wr2 = add(J.el2, dir(P.a2[1]), L.fa); }
    return J;
  }

  const line = (p, q, w, c, extra) => `<line x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"${extra || ''}/>`;
  const circ = (p, r, fill, extra) => `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${r}" fill="${fill}"${extra || ''}/>`;

  function norm(D, P) {
    const dx = P[0] - D[0], dy = P[1] - D[1], l = Math.hypot(dx, dy) || 1;
    return { d: [dx / l, dy / l], n: [-dy / l, dx / l] };
  }

  function muscleSvg(key, J, color, front) {
    const M = MUSCLES[key];
    if (!M) return '';
    if (front) {
      if (M.seg === 'delt') return circ(J.shL, 8, color) + circ(J.shR, 8, color);
      if (M.seg === 'trap') return line(J.neck, J.shL, 9, color) + line(J.neck, J.shR, 9, color);
      return '';
    }
    if (M.seg === 'hip') { const o = norm(J.hip, J.sh); return circ([J.hip[0] - o.n[0] * 4, J.hip[1] - o.n[1] * 4], 8.5, color); }
    if (M.seg === 'delt') { const o = norm(J.hip, J.sh); return circ([J.sh[0] + o.n[0], J.sh[1] + o.n[1]], 7.5, color); }
    const ends = { thigh: [J.knee, J.hip], shin: [J.ankle, J.knee], torso: [J.hip, J.sh], uarm: [J.el, J.sh] }[M.seg];
    if (!ends) return '';
    const o = norm(ends[0], ends[1]);
    const off = [o.n[0] * M.side * 2.5, o.n[1] * M.side * 2.5];
    const p = mix(ends[0], ends[1], M.a), q = mix(ends[0], ends[1], M.b);
    return line([p[0] + off[0], p[1] + off[1]], [q[0] + off[0], q[1] + off[1]], WIDTH[M.seg], color);
  }

  function props(spec, J, P) {
    let s = '';
    (spec.props || []).forEach(pr => {
      if (pr[0] === 'bench') s += line([pr[1], pr[3]], [pr[2], pr[3]], 5, '#c9c0a8');
      if (pr[0] === 'table') s += line([pr[1], pr[3]], [pr[2], pr[3]], 4, '#a99f86') + line([pr[2] - 3, pr[3]], [pr[2] - 3, 95], 3, '#a99f86');
      if (pr[0] === 'cable') s += line(J.wr, [J.wr[0], 3], 1.2, '#8a9690');
      if (pr[0] === 'plate') { const d = norm(J.knee, J.ankle).d; const nn = [-d[1], d[0]]; s += line(add(J.ankle, nn, -11), add(J.ankle, nn, 11), 4, '#a99f86'); }
      if (pr[0] === 'backpad') { const o = norm(J.hip, J.sh); s += line([J.hip[0] - o.n[0] * 7, J.hip[1] - o.n[1] * 7], [J.sh[0] - o.n[0] * 7, J.sh[1] - o.n[1] * 7], 4, '#c9c0a8'); }
    });
    return s;
  }

  function weight(kind, p) {
    if (kind === 'bar') return circ(p, 5.5, '#6b746f', ' stroke="#2b3430" stroke-width="1.5"');
    if (kind === 'db') return `<rect x="${f1(p[0] - 5)}" y="${f1(p[1] - 3.2)}" width="10" height="6.4" rx="2" fill="#6b746f" stroke="#2b3430" stroke-width="1.2"/>`;
    if (kind === 'bag') return `<rect x="${f1(p[0] - 4.5)}" y="${f1(p[1] - 3)}" width="9" height="12" rx="3" fill="#8a7a5c" stroke="#4b4230" stroke-width="1.2"/>`;
    return '';
  }

  function side(P, spec, mus, bad) {
    const J = joints(P), col = bad ? BAD : GOOD;
    let s = '<line x1="2" y1="95.5" x2="108" y2="95.5" stroke="#cfc8b6" stroke-width="2"/>';
    s += props(spec, J, P);
    if (P.l2) s += line(J.hip, J.knee2, 8, FAR) + line(J.knee2, J.ankle2, 6.5, FAR);
    if (P.a2) s += line(J.sh, J.el2, 5, FAR) + line(J.el2, J.wr2, 4, FAR);
    if (mus) {
      (mus.help || []).forEach(k => { s += muscleSvg(k, J, HELP); });
      (mus.main || []).forEach(k => { s += muscleSvg(k, J, MAIN); });
    }
    s += line(J.ankle, J.knee, 6.5, col) + line(J.knee, J.hip, 8.5, col);
    s += line(J.hip, J.mid, 11, col) + line(J.mid, J.sh, 11, col);
    s += line(J.sh, J.el, 5.5, col) + line(J.el, J.wr, 4.5, col);
    if (P.foot !== false) s += line([J.ankle[0] - 3, J.ankle[1] + 3], [J.ankle[0] + 10, 95], 4, col);
    s += circ(J.head, 6.2, '#fff', ` stroke="${col}" stroke-width="2.5"`);
    if (spec.wt) s += weight(spec.wt, J.wr);
    return s;
  }

  function front(P, spec, mus, bad) {
    const col = bad ? BAD : GOOD, shr = P.shrug || 0, a = P.arm;
    const neck = [55, 29 - shr], shL = [44, 31 - shr], shR = [66, 31 - shr];
    const J = { neck, shL, shR };
    let s = '<line x1="2" y1="95.5" x2="108" y2="95.5" stroke="#cfc8b6" stroke-width="2"/>';
    if (mus) {
      (mus.help || []).forEach(k => { s += muscleSvg(k, J, HELP, true); });
      (mus.main || []).forEach(k => { s += muscleSvg(k, J, MAIN, true); });
    }
    s += line([50, 58], [47, 92], 7, col) + line([60, 58], [63, 92], 7, col);
    s += line([55, 36 - shr], [55, 60], 16, col) + line(shL, shR, 7, col);
    const arm = (sp, sg) => {
      const d = [sg * Math.sin(a * Math.PI / 180), Math.cos(a * Math.PI / 180)];
      const el = add(sp, d, 14), wr = add(el, d, 14);
      return line(sp, el, 5.5, col) + line(el, wr, 4.5, col) + (spec.wt ? weight(spec.wt, wr) : '');
    };
    s += arm(shL, -1) + arm(shR, 1);
    s += circ([55, 17 - shr * 0.6], 7, '#fff', ` stroke="${col}" stroke-width="2.5"`);
    return s;
  }

  const FIG = {};
  const def = (id, spec) => { FIG[id] = spec; };
  const dup = (from, to, over) => { FIG[to] = Object.assign({}, FIG[from], over); };

  // ---- squat family
  def('squat_bb', { wt: 'bar', main: ['quads', 'glutes'], help: ['hams', 'lowback', 'abs'],
    a: A(45, 0, 0, 0, 200, 30), b: A(45, 35, -85, 40, 235, 65), x: A(45, 30, -60, 70, 235, 65, { rd: 25 }),
    cap: ['Stand tall, bar on upper back', 'Hips back and down, chest up', 'Back rounds, hips shoot up'] });
  def('squat_goblet', { wt: 'db', main: ['quads', 'glutes'], help: ['abs', 'hams'],
    a: A(45, 0, 0, 0, 150, -27), b: A(45, 35, -85, 25, 150, -27), x: A(45, 35, -75, 65, 150, -27, { rd: 15 }),
    cap: ['Hold the weight at your chest', 'Sit between your knees, chest up', 'Folds forward, weight drifts away'] });
  def('squat_press', { props: [['plate'], ['backpad']], main: ['quads', 'glutes'], help: ['hams', 'calves'],
    a: H(32, 80, 20, 85, -50, 110, 70, { hd: -40 }), b: H(32, 80, 55, 50, -50, 110, 70, { hd: -40 }), x: H(36, 70, 10, 80, -28, 110, 70, { hd: -40 }),
    cap: ['Knees bent about 90 degrees', 'Press until legs are almost straight', 'Hips curl up off the seat'] });
  def('squat_bw', { main: ['quads', 'glutes'], help: ['abs', 'hams'],
    a: A(45, 0, 0, 0, 90, 90), b: A(45, 35, -85, 40, 90, 90), x: A(45, 40, -70, 75, 90, 90, { lift: 6 }),
    cap: ['Stand tall, arms forward', 'Sit back and down, chest up', 'Heels lift, leaning too far forward'] });

  // ---- hinge family
  def('hinge_rdl', { wt: 'bar', main: ['hams', 'glutes'], help: ['lowback'],
    a: A(52, 0, 0, 0, 178, 178), b: A(52, 12, -40, 62, 180, 180), x: A(52, 12, -40, 55, 180, 180, { rd: 35 }),
    cap: ['Stand tall, bar at your thighs', 'Hips back, back flat, bar close', 'Back rounds'] });
  dup('hinge_rdl', 'hinge_db_rdl', { wt: 'db' });
  def('hinge_bridge', { yaw: -0.3, main: ['glutes'], help: ['hams', 'abs'],
    a: AA(74, 91, -35, -130, -90, 95, 95, { hd: -90 }), b: AA(74, 91, -15, -80, -105, 120, 100, { hd: -95 }), x: AA(74, 91, -15, -55, -98, 120, 100, { hd: -95 }),
    cap: ['Lie down, knees bent', 'Squeeze glutes: shoulders to knees in one line', 'Hips too high, lower back arches'] });

  // ---- pushes
  const BENCH = [['bench', 6, 72, 74]];
  def('hpush_bench', { wt: 'bar', props: BENCH, main: ['chest'], help: ['triceps', 'shoulders'],
    a: H(45, 69, 100, 175, -90, 0, 0, { hd: -90 }), b: H(45, 69, 100, 175, -90, 121, -12, { hd: -90 }), x: H(45, 69, 100, 175, -90, -97, 51, { hd: -90 }),
    cap: ['Bar over your chest, arms straight', 'Lower to mid-chest, elbows tucked', 'Bar lands near your neck'] });
  dup('hpush_bench', 'hpush_db', { wt: 'db', cap: ['Dumbbells over your chest, arms straight', 'Lower to mid-chest, elbows tucked', 'Dumbbells land near your neck'] });
  def('hpush_pushup', { yaw: -0.3, main: ['chest'], help: ['triceps', 'shoulders', 'abs'],
    a: AA(14, 90, 70, 70, 70, 180, 180, { foot: false, hd: 65 }), b: AA(14, 90, 85, 85, 85, -100, 140, { foot: false, hd: 80 }), x: AA(14, 90, 82, 82, 48, 180, 180, { foot: false, hd: 55 }),
    cap: ['Straight line from head to heels', 'Chest near the floor, elbows tucked', 'Hips sag'] });
  def('vpush_ohp', { yaw: -0.3, wt: 'bar', main: ['shoulders'], help: ['triceps', 'abs'],
    a: A(45, 0, 0, 0, 160, -10), b: A(45, 0, 0, 2, 3, 3), x: A(45, 0, 0, -25, 12, 12),
    cap: ['Bar at your collarbones', 'Press straight up, head through', 'Back arches, bar goes forward'] });
  dup('vpush_ohp', 'vpush_db', { wt: 'db', cap: ['Dumbbells at your shoulders', 'Press straight up, head through', 'Back arches, dumbbells go forward'] });
  def('vpush_pike', { yaw: -0.3, main: ['shoulders'], help: ['triceps', 'chest'],
    a: AA(22, 91, 20, 20, 120, 175, 178), b: AA(22, 91, 20, 20, 145, -110, 150), x: AA(22, 90, 70, 70, 70, 180, 180, { foot: false, hd: 65 }),
    cap: ['Hips high, an upside-down V', 'Lower your head between your hands', 'Hips drop: now it is a plain push-up'] });

  // ---- pulls
  def('hpull_row', { wt: 'bar', main: ['back'], help: ['biceps', 'lowback'],
    a: A(40, 10, -40, 55, 180, 180), b: A(40, 10, -40, 55, -110, 170), x: A(40, 10, -25, 15, -110, 170),
    cap: ['Hinge forward, arms hang', 'Pull to your belly, elbows back', 'Torso swings upright to cheat'] });
  dup('hpull_row', 'hpull_db', { wt: 'db' });
  dup('hpull_row', 'hpull_pack', { wt: 'bag' });
  def('hpull_inv', { props: [['table', 52, 98, 50]], main: ['back'], help: ['biceps', 'abs'],
    a: AA(12, 90, 80, 80, 80, 0, 0, { foot: false, hd: 75 }), b: AA(12, 90, 62, 62, 62, -150, 20, { foot: false, hd: 55 }), x: AA(12, 90, 78, 100, 70, 0, 0, { foot: false, hd: 70 }),
    cap: ['Body straight, arms long', 'Pull your chest to the edge', 'Hips sag'] });
  def('vpull_pulldown', { wt: 'bar', props: [['bench', 20, 48, 76], ['cable']], main: ['back'], help: ['biceps'],
    a: H(35, 70, 90, 180, -10, 10, 5), b: H(35, 70, 90, 180, -12, -160, 61), x: H(35, 70, 90, 180, -40, -160, 61),
    cap: ['Arms long, chest up', 'Bar to upper chest, elbows down', 'Leaning way back and swinging'] });

  // ---- single leg
  const LUNGE_L2 = [190, -100];
  def('lunge_db', { wt: 'db', main: ['quads', 'glutes'], help: ['hams'],
    a: A(45, 0, 0, 0, 180, 180), b: A(52, 10, -85, 0, 180, 180, { l2: LUNGE_L2 }), x: A(52, 10, -85, 50, 180, 180, { rd: 15, l2: LUNGE_L2 }),
    cap: ['Stand tall', 'Step back, lower straight down', 'Folds forward over the front leg'] });
  def('lunge_split', { main: ['quads', 'glutes'], help: ['hams'],
    a: A(45, 0, 0, 0, 180, 180), b: A(52, 10, -85, 0, 180, 180, { l2: LUNGE_L2 }), x: A(52, 10, -85, 50, 180, 180, { rd: 15, l2: LUNGE_L2 }),
    cap: ['Stand tall, one foot forward', 'Lower straight down', 'Folds forward over the front leg'] });

  // ---- arms and shoulders
  def('delts_lat', { front: true, wt: 'db', main: ['shoulders'], help: ['traps'],
    a: { arm: 6 }, b: { arm: 88 }, x: { arm: 100, shrug: 6 },
    cap: ['Arms by your sides', 'Raise out to the sides to shoulder height', 'Shoulders shrug up toward your ears'] });
  def('delts_y', { main: ['shoulders'], help: ['back'],
    a: AA(0, 90, 88, 88, 88, 90, 90, { foot: false, hd: 80 }), b: AA(0, 90, 88, 88, 88, 65, 55, { foot: false, hd: 80 }), x: AA(0, 90, 88, 88, 68, 62, 52, { foot: false, hd: 60 }),
    cap: ['Lie face down, arms long', 'Lift arms by squeezing your upper back', 'Chest and neck lift off the floor'] });
  def('biceps_curl', { yaw: -0.3, wt: 'db', main: ['biceps'], help: [],
    a: A(45, 0, 0, 0, 180, 180), b: A(45, 0, 0, 0, 180, 15), x: A(45, 0, 0, -12, 140, 15),
    cap: ['Arms hang, elbows at your sides', 'Curl up, elbows stay put', 'Elbow swings and body leans back'] });
  dup('biceps_curl', 'biceps_pack', { wt: 'bag' });
  def('triceps_ext', { yaw: -0.3, wt: 'db', main: ['triceps'], help: ['shoulders'],
    a: A(45, 0, 0, 0, 0, -160), b: A(45, 0, 0, 0, 0, 0), x: A(45, 0, 0, -22, 30, -145),
    cap: ['Weight behind your head, elbows up', 'Straighten your arms overhead', 'Elbows flare, back arches'] });
  dup('hpush_pushup', 'triceps_diamond', {});

  // ---- core and calves
  def('core_deadbug', { yaw: -0.3, main: ['abs'], help: [],
    a: H(60, 84, 0, 90, -90, 0, 0, { hd: -90, foot: false }),
    b: H(60, 84, 80, 85, -90, -100, -100, { hd: -90, foot: false, l2: [0, 90], a2: [0, 0] }),
    x: H(60, 74, 80, 85, -102, -100, -100, { hd: -95, foot: false, l2: [0, 90], a2: [0, 0] }),
    cap: ['Knees and hips at 90 degrees, arms up', 'Lower opposite arm and leg, back flat', 'Lower back lifts off the floor'] });
  def('core_birddog', { yaw: -0.3, main: ['abs'], help: ['glutes', 'lowback'],
    a: H(48, 68, 180, -90, 90, 180, 180, { hd: 70 }),
    b: H(48, 68, -88, -90, 90, 85, 85, { hd: 70, foot: false, l2: [180, -90], a2: [180, 180] }),
    x: H(48, 70, -45, -55, 105, 70, 70, { hd: 60, foot: false, l2: [180, -90], a2: [180, 180] }),
    cap: ['On hands and knees, back flat', 'Reach opposite arm and leg, level', 'Leg swings too high, back sags'] });
  def('calf', { main: ['calves'], help: [],
    a: A(45, 0, 0, 0, 180, 180), b: A(45, 0, 0, 0, 180, 180, { lift: 6 }), x: A(45, 0, 0, 0, 180, 180, { lift: 3 }),
    cap: ['Heels low, full stretch', 'Rise high on your toes, pause', 'Half range, no pause'] });

  function frame(spec, key, bad) {
    const P = spec[key];
    const body = spec.front ? front(P, spec, bad ? null : spec, bad) : side(P, spec, bad ? null : spec, bad);
    const badge = bad ? `<g><circle cx="98" cy="12" r="9" fill="${BAD}"/><path d="M93.5 7.5l9 9M102.5 7.5l-9 9" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></g>` : '';
    return `<svg viewBox="0 -9 110 109" role="img" aria-label="${bad ? 'Wrong form' : 'Correct form'}">${body}${badge}</svg>`;
  }

  function block(exId, esc) {
    const spec = FIG[exId];
    if (!spec) return '';
    const names = ks => ks.map(k => MUSCLES[k].name).join(', ');
    const e = esc || (s => s);
    return `<div class="figs">
      <figure>${frame(spec, 'a')}<figcaption><b>1</b> ${e(spec.cap[0])}</figcaption></figure>
      <figure>${frame(spec, 'b')}<figcaption><b>2</b> ${e(spec.cap[1])}</figcaption></figure>
      <figure class="bad">${frame(spec, 'x', true)}<figcaption><b>Not this:</b> ${e(spec.cap[2])}</figcaption></figure></div>
      <div class="mus"><span class="dot m"></span><b>Main muscles:</b> ${e(names(spec.main))}
      ${spec.help && spec.help.length ? `<br><span class="dot h"></span><b>Also helps:</b> ${e(names(spec.help))}` : ''}</div>`;
  }

  root.SL_FIG = { block, FIG, MUSCLES, frame, joints };
  if (typeof module !== 'undefined') module.exports = root.SL_FIG;
})(typeof window !== 'undefined' ? window : globalThis);
