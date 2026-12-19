/* pose3d.js - pure maths: a pose from figures.js -> a list of 3D shapes. No three.js here (tested in node).
   Scene units = figures.js units, y points UP (0 = floor), x = forward, z = depth (left/right of the body).
   Shapes: {k:'cap', a, b, r, zs, m} {k:'ball', p, r, s:[sx,sy,sz], m} {k:'box', c, size, rot} {k:'cyl', a, b, r, m}
   Colour keys m: body, far, bad, badFar, main, help, weight, prop, bag. box/cyl rot = turn about z (radians). */
(function (root) {
  const FLOOR = 95.5, HIPZ = 4.5, SHZ = 8.5, L = { ua: 14, fa: 14 };
  const F = () => root.SL_FIG || (typeof require === 'function' ? require('./figures.js') : null);
  const V = (p, z) => [p[0], FLOOR - p[1], z || 0];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mix2 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const norm2 = (D, P) => { const dx = P[0] - D[0], dy = P[1] - D[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };

  const cap = (a, b, r, m, zs) => ({ k: 'cap', a, b, r, zs: zs || 1, m });
  const ball = (p, r, m, sx, sy, sz) => ({ k: 'ball', p, r, s: [sx || 1, sy || 1, sz || 1], m });

  // joints in svg-like units (y down) from figures.js
  function J2(P) { return F().joints(P); }

  function muscle(out, key, J, m) {
    const M = F().MUSCLES[key];
    if (!M) return;
    if (M.seg === 'hip') {
      const n = norm2(J.hip, J.sh), p = [J.hip[0] - n[0] * 4, J.hip[1] - n[1] * 4];
      out.push(ball(V(p), 6.2, m, 1, 1.05, 1.5)); return;
    }
    if (M.seg === 'delt') {
      const n = norm2(J.hip, J.sh), p = [J.sh[0] + n[0] * 1.2, J.sh[1] + n[1] * 1.2];
      [1, -1].forEach(s => out.push(ball(V(p, s * SHZ), 4.6, m))); return;
    }
    const rad = { thigh: 4.6, shin: 3.6, torso: 6.3, uarm: 3.0 }[M.seg];
    if (!rad) return;
    const off = rad * 0.5 * M.side, rr = rad * 0.66;
    const sides = M.seg === 'torso' ? [1] : [1, -1];
    sides.forEach(s => {   // the far copy (s=-1) follows the second leg/arm when the pose has one
      const k2 = s < 0 && J.knee2, e2 = s < 0 && J.el2;
      const ends = { thigh: [k2 ? J.knee2 : J.knee, J.hip], shin: [k2 ? J.ankle2 : J.ankle, k2 ? J.knee2 : J.knee], torso: [J.hip, J.sh], uarm: [e2 ? J.el2 : J.el, J.sh] }[M.seg];
      const n = norm2(ends[0], ends[1]);
      const p = mix2(ends[0], ends[1], M.a), q = mix2(ends[0], ends[1], M.b);
      const pp = [p[0] + n[0] * off, p[1] + n[1] * off], qq = [q[0] + n[0] * off, q[1] + n[1] * off];
      if (M.seg === 'torso') out.push(cap(V(pp), V(qq), rr * 0.8, m, 1.3));
      else out.push(cap(V(pp, (M.seg === 'uarm' ? SHZ : HIPZ) * s), V(qq, (M.seg === 'uarm' ? SHZ : HIPZ) * s), rr, m, 1));
    });
  }

  function weight(out, kind, wrists, front) {
    // wrists: list of [x,y,z] hand positions (scene units)
    if (kind === 'bar') {
      const w = wrists[0];
      out.push({ k: 'cyl', a: [w[0], w[1], -(SHZ + 14)], b: [w[0], w[1], SHZ + 14], r: 0.9, m: 'weight' });
      [1, -1].forEach(s => out.push({ k: 'cyl', a: [w[0], w[1], s * (SHZ + 11) - 1.3], b: [w[0], w[1], s * (SHZ + 11) + 1.3], r: 5.5, m: 'weight' }));
    } else if (kind === 'db') {
      wrists.forEach(w => out.push(front
        ? { k: 'cyl', a: [w[0] - 4, w[1], w[2]], b: [w[0] + 4, w[1], w[2]], r: 3.2, m: 'weight' }
        : { k: 'cyl', a: [w[0], w[1], w[2] - 4], b: [w[0], w[1], w[2] + 4], r: 3.2, m: 'weight' }));
    } else if (kind === 'bag') {
      out.push(ball(wrists[0].slice(0, 2).concat(0), 5, 'bag', 1, 1.2, 1.6));
    }
  }

  function props(out, spec, J) {
    (spec.props || []).forEach(pr => {
      if (pr[0] === 'bench') {
        const x1 = pr[1], x2 = pr[2], y = FLOOR - pr[3], h = y - 4;
        out.push({ k: 'box', c: [(x1 + x2) / 2, y - 2, 0], size: [x2 - x1, 4, 2 * SHZ + 8], rot: 0, m: 'prop' });
        [x1 + 3, x2 - 3].forEach(x => out.push({ k: 'box', c: [x, h / 2, 0], size: [3, h, 2 * SHZ], rot: 0, m: 'prop' }));
      }
      if (pr[0] === 'table') {
        const x1 = pr[1], x2 = pr[2], y = FLOOR - pr[3], h = y - 4;
        out.push({ k: 'box', c: [(x1 + x2) / 2, y - 2, 0], size: [x2 - x1, 4, 2 * SHZ + 8], rot: 0, m: 'prop' });
        [1, -1].forEach(s => out.push({ k: 'box', c: [x2 - 3, h / 2, s * SHZ], size: [3, h, 3], rot: 0, m: 'prop' }));
      }
      if (pr[0] === 'cable') {
        const w = V(J.wr);
        out.push({ k: 'cyl', a: w, b: [w[0], FLOOR - 3, 0], r: 0.6, m: 'prop', f: 'a' });
      }
      if (pr[0] === 'plate') {
        const dx = J.ankle[0] - J.knee[0], dy = J.ankle[1] - J.knee[1], l = Math.hypot(dx, dy) || 1;
        const d = [dx / l, dy / l];   // svg units; the plate lies along the normal (-d1,-d0 in scene units)
        out.push({ k: 'box', c: V(J.ankle), size: [22, 3, 2 * HIPZ + 10], rot: Math.atan2(-d[0], -d[1]), m: 'prop', f: 1 });
      }
      if (pr[0] === 'backpad') {
        const n = norm2(J.hip, J.sh), c = mix2(J.hip, J.sh, 0.5);
        const cc = [c[0] - n[0] * 7, c[1] - n[1] * 7];
        const len = Math.hypot(J.sh[0] - J.hip[0], J.sh[1] - J.hip[1]);
        out.push({ k: 'box', c: V(cc), size: [len, 4, 2 * SHZ], rot: Math.atan2(-(J.sh[1] - J.hip[1]), J.sh[0] - J.hip[0]), m: 'prop', f: 1 });
      }
    });
  }

  function sideParts(spec, P, bad) {
    const out = [], J = J2(P);
    const body = bad ? 'bad' : 'body', far = bad ? 'badFar' : 'far';
    const seg = (a, b, r, zs, m) => out.push(cap(a, b, r * 0.9, m || body, zs));
    const joint = (p, r, m) => out.push(ball(p, r, m || body));
    const hip3 = V(J.hip), mid3 = V(J.mid), sh3 = V(J.sh);
    seg(hip3, mid3, 6.2, 1.45); seg(mid3, sh3, 6.4, 1.6);
    out.push(ball(hip3, 6.2, body, 1, 1, 1.45)); out.push(ball(sh3, 6.2, body, 1, 0.9, 1.6));
    seg(sh3, V(J.head), 2.4, 1);
    out.push(ball(V(J.head), 6.2, body, 1, 1.08, 0.95));
    [1, -1].forEach(s => {
      const legFar = s < 0 && !!J.knee2, armFar = s < 0 && !!J.el2;
      const knee = legFar ? J.knee2 : J.knee, ankle = legFar ? J.ankle2 : J.ankle;
      const el = armFar ? J.el2 : J.el, wr = armFar ? J.wr2 : J.wr;
      const lm = legFar ? far : body, am = armFar ? far : body;
      const hp = V(J.hip, s * HIPZ), kn = V(knee, s * HIPZ), an = V(ankle, s * HIPZ);
      seg(hp, kn, 4.6, 1, lm); seg(kn, an, 3.6, 1, lm); joint(kn, 4.1, lm); joint(hp, 4.5, lm); joint(an, 3.3, lm);
      if (P.foot !== false) seg(V([ankle[0] - 2, ankle[1] + 2], s * HIPZ), V([ankle[0] + 9, FLOOR - 1.6], s * HIPZ), 2.7, 1, lm);
      const shd = V(J.sh, s * SHZ), e3 = V(el, s * SHZ), w3 = V(wr, s * SHZ);
      seg(shd, e3, 3.0, 1, am); seg(e3, w3, 2.5, 1, am); joint(shd, 3.8, am); joint(e3, 2.9, am); joint(w3, 2.6, am);
    });
    if (!bad) {
      (spec.help || []).forEach(k => muscle(out, k, J, 'help'));
      (spec.main || []).forEach(k => muscle(out, k, J, 'main'));
    }
    props(out, spec, J);
    if (spec.wt) {
      if (spec.wt === 'db') weight(out, 'db', [V(J.wr, SHZ), V(J.wr, -SHZ)], false);
      else weight(out, spec.wt, [V(J.wr, 0)], false);
    }
    return out;
  }

  // front view (delts_lat): standing, arms swing sideways in y-z. Same axes as the side view (faces +x).
  function frontJ(P) {
    const st = J2({ a: [45, 92], s: 0, t: 0, r: 0, u: 180, f: 180 });
    const shr = P.shrug || 0, a = (P.arm || 0) * Math.PI / 180;
    const sh = [st.sh[0], st.sh[1] - shr], head = [st.head[0], st.head[1] - shr * 0.6];
    const arms = [1, -1].map(s => {
      const shd = [sh[0], FLOOR - sh[1], s * SHZ];
      const el = [shd[0], shd[1] - Math.cos(a) * L.ua, shd[2] + s * Math.sin(a) * L.ua];
      const wr = [el[0], el[1] - Math.cos(a) * L.fa, el[2] + s * Math.sin(a) * L.fa];
      return { shd, el, wr };
    });
    return { st, sh, head, arms };
  }
  function frontParts(spec, P, bad) {
    const out = [], g = frontJ(P), st = g.st, body = bad ? 'bad' : 'body';
    const seg = (a, b, r, zs) => out.push(cap(a, b, r * 0.9, body, zs));
    const hip3 = V(st.hip), mid3 = V(st.mid), sh3 = V(g.sh);
    seg(hip3, mid3, 6.2, 1.45); seg(mid3, sh3, 6.4, 1.6);
    out.push(ball(hip3, 6.2, body, 1, 1, 1.45)); out.push(ball(sh3, 6.2, body, 1, 0.9, 1.6));
    seg(sh3, V(g.head), 2.4, 1);
    out.push(ball(V(g.head), 6.2, body, 1, 1.08, 0.95));
    [1, -1].forEach(s => {
      const hp = V(st.hip, s * HIPZ), kn = V(st.knee, s * HIPZ), an = V(st.ankle, s * HIPZ);
      seg(hp, kn, 4.6); seg(kn, an, 3.6); out.push(ball(kn, 4.1, body)); out.push(ball(hp, 4.5, body)); out.push(ball(an, 3.3, body));
      seg(V([st.ankle[0] - 2, st.ankle[1] + 2], s * HIPZ), V([st.ankle[0] + 9, FLOOR - 1.6], s * HIPZ), 2.7);
    });
    g.arms.forEach(a => {
      seg(a.shd, a.el, 3.0); seg(a.el, a.wr, 2.5);
      out.push(ball(a.shd, 3.8, body)); out.push(ball(a.el, 2.9, body)); out.push(ball(a.wr, 2.6, body));
    });
    if (!bad) {
      const paint = (keys, m) => keys.forEach(k => {
        const M = F().MUSCLES[k]; if (!M) return;
        if (M.seg === 'delt') g.arms.forEach(a => out.push(ball(a.shd, 4.9, m)));
        if (M.seg === 'trap') g.arms.forEach(a => out.push(cap([sh3[0], sh3[1], 0], [a.shd[0], a.shd[1] + 0.5, a.shd[2]], 3.2, m)));
      });
      paint(spec.help || [], 'help'); paint(spec.main || [], 'main');
    }
    if (spec.wt) weight(out, spec.wt, g.arms.map(a => a.wr), true);
    return out;
  }

  // nothing may sink below the floor: lift the figure (not the props) when a pose dips more than 1.5 units
  function raw(spec, key, bad) { return spec.front ? frontParts(spec, spec[key], bad) : sideParts(spec, spec[key], bad); }
  function liftOf(out) {
    let low = 1e9;
    out.forEach(s => { if (s.m !== 'prop') low = Math.min(low, extent(s).lo[1]); });
    return low < -1.5 ? -low : 0;
  }
  // props fixed to the figure (cable, plate, back pad: f set) are lifted with it; floor props (bench, table) stay
  function parts(spec, key, bad) {
    const out = raw(spec, key, bad), up = liftOf(out), mv = p => [p[0], p[1] + up, p[2]];
    if (up) out.forEach(s => {
      if (s.m === 'prop' && !s.f) return;
      if (s.a) { s.a = mv(s.a); if (s.f !== 'a') s.b = mv(s.b); } else if (s.p) s.p = mv(s.p); else if (s.c) s.c = mv(s.c);
    });
    return out;
  }

  // joints3: named 3D points (scene units) of the near side, for tests and framing
  function joints3(spec, key) {
    const up = liftOf(raw(spec, key, false)), j = joints3raw(spec, key);
    Object.keys(j).forEach(n => { j[n] = [j[n][0], j[n][1] + up, j[n][2]]; });
    return j;
  }
  function joints3raw(spec, key) {
    if (spec.front) {
      const g = frontJ(spec[key]), st = g.st;
      return { ankle: V(st.ankle), knee: V(st.knee), hip: V(st.hip), sh: V(g.sh), head: V(g.head), wr: g.arms[0].wr, wr2: g.arms[1].wr, el: g.arms[0].el, el2: g.arms[1].el };
    }
    const J = J2(spec[key]), o = {};
    Object.keys(J).forEach(n => { o[n] = V(J[n]); });
    return o;
  }

  function extent(sh) {
    const e = (c, r) => ({ lo: c.map((v, i) => v - r[i]), hi: c.map((v, i) => v + r[i]) });
    if (sh.k === 'cap') {
      const r = [sh.r, sh.r, sh.r * sh.zs], a = e(sh.a, r), b = e(sh.b, r);
      return { lo: a.lo.map((v, i) => Math.min(v, b.lo[i])), hi: a.hi.map((v, i) => Math.max(v, b.hi[i])) };
    }
    if (sh.k === 'cyl') {
      const r = [sh.r, sh.r, sh.r], a = e(sh.a, r), b = e(sh.b, r);
      return { lo: a.lo.map((v, i) => Math.min(v, b.lo[i])), hi: a.hi.map((v, i) => Math.max(v, b.hi[i])) };
    }
    if (sh.k === 'ball') return e(sh.p, [sh.r * sh.s[0], sh.r * sh.s[1], sh.r * sh.s[2]]);
    // box: rotate its half-size about z
    const c = Math.abs(Math.cos(sh.rot || 0)), s = Math.abs(Math.sin(sh.rot || 0)), h = sh.size.map(v => v / 2);
    return e(sh.c, [h[0] * c + h[1] * s, h[0] * s + h[1] * c, h[2]]);
  }

  // framing box of every pose of the exercise (steps stay comparable)
  function bounds(spec) {
    let y0 = 0, y1 = -1e9, x0 = 1e9, x1 = -1e9;
    const pts = [];
    ['a', 'b', 'x'].forEach(k => parts(spec, k, k === 'x').forEach(sh => {
      const ex = extent(sh); pts.push(ex);
      x0 = Math.min(x0, ex.lo[0]); x1 = Math.max(x1, ex.hi[0]);
      y0 = Math.min(y0, ex.lo[1]); y1 = Math.max(y1, ex.hi[1]);
    }));
    const cx = (x0 + x1) / 2;
    let rad = 0;
    pts.forEach(ex => {
      const fx = Math.max(Math.abs(ex.lo[0] - cx), Math.abs(ex.hi[0] - cx));
      const fz = Math.max(Math.abs(ex.lo[2]), Math.abs(ex.hi[2]));
      rad = Math.max(rad, Math.hypot(fx, fz));
    });
    rad += 4;
    const lo = Math.min(y0, 0), hi = y1, span = (hi - lo) * 1.12;
    return { cx, rad, y0: lo, y1: hi, w: 2 * rad, h: span, cy: (lo + hi) / 2 };
  }

  const api = { parts, bounds, joints3, extent, FLOOR, HIPZ, SHZ };
  root.SL_POSE = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
