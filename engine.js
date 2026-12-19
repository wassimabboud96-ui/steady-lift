(function (root) {
  const D = root.SL_DATA;
  const KG_LB = 2.20462;
  const DAY = 86400000;
  const EX = {};
  D.EXERCISES.forEach(e => { EX[e.id] = e; });

  const ALLOWED = { gym: ['gym', 'db', 'bw'], db: ['db', 'bw'], bw: ['bw'] };
  const FALLBACK = { vpull: 'hpull', biceps: 'hpull', triceps: 'hpush', delts: 'vpush' };
  const ACC_PATTERNS = ['delts', 'biceps', 'triceps', 'core', 'calf', 'lunge'];
  const LEVEL = { beginner: 1, some: 1.4, exp: 1.8 };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const roundTo = (x, step) => Math.round(x / step) * step;
  const toLb = kg => kg * KG_LB;

  // Smallest weight jump in kg, plate-friendly in each unit.
  function stepKg(ex, unit) {
    if (unit === 'lb') {
      const lb = ex.step <= 1 ? 2.5 : ex.step <= 2.5 ? 5 : ex.step <= 3 ? 5 : 10;
      return lb / KG_LB;
    }
    return ex.step;
  }

  function role(ex) { return ex.role || (ACC_PATTERNS.includes(ex.pattern) ? 'a' : 'c'); }

  function candidates(pattern, equip, type) {
    const allowed = ALLOWED[equip];
    return D.EXERCISES
      .filter(e => e.pattern === pattern && allowed.includes(e.equip))
      .map(e => ({ e, k: allowed.indexOf(e.equip) * 10 + (type && role(e) !== type ? 1 : 0) }))
      .sort((a, b) => a.k - b.k)
      .map(o => o.e);
  }

  // Pick an exercise for a movement slot; avoid repeating one inside a session where possible.
  function resolve(pattern, equip, used, type) {
    let p = pattern;
    let lastList = [];
    while (p) {
      const list = candidates(p, equip, type);
      if (list.length) lastList = lastList.length ? lastList : list;
      const free = list.find(e => !used.includes(e.id));
      if (free) return free.id;
      p = FALLBACK[p];
    }
    return lastList.length ? lastList[0].id : null;
  }

  function buildProgram(p) {
    const tpl = D.TEMPLATES[p.days];
    const sessions = tpl.map(t => {
      const used = [];
      const slots = t.slots.map(([pattern, type]) => {
        const exId = resolve(pattern, p.equip, used, type);
        used.push(exId);
        return { exId, type, pattern };
      });
      return { name: t.name, slots };
    });
    return { days: p.days, goal: p.goal, equip: p.equip, sessions, nextIdx: 0 };
  }

  // Alternatives for a slot: same movement pattern first, then the fallback pattern.
  function swapOptions(slot, equip, sessionExIds) {
    const own = candidates(slot.pattern, equip, slot.type).map(e => e.id);
    return own.filter(id => id === slot.exId || !sessionExIds.includes(id));
  }

  function scheme(goal, type, ex) {
    if (ex.bw) return { sets: 3, lo: 8, hi: 15, cap: 20 };
    const t = {
      strength: { c: [4, 4, 6], a: [3, 8, 12] },
      muscle: { c: [3, 6, 10], a: [3, 10, 15] },
      general: { c: [3, 8, 12], a: [2, 10, 15] }
    }[goal][type === 'c' ? 'c' : 'a'];
    return { sets: t[0], lo: t[1], hi: t[2] };
  }

  function startWeight(ex, ctx) {
    if (ex.bw) return 0;
    const step = stepKg(ex, ctx.unit);
    // no body weight entered: the 70 kg stand-in is only a guess, so start lighter (about an empty bar)
    return Math.max(step, roundTo(ex.start * ctx.body * (LEVEL[ctx.level] || 1) * (ctx.guess ? 0.5 : 1), step));
  }

  // The heart of the product: one deterministic target per exercise, with a plain reason.
  function nextTargetCore(ex, sc, st, ctx) {
    const step = stepKg(ex, ctx.unit);
    const n = sc.sets, fmt = ctx.fmt;
    const mk = (w, reps) => Array.from({ length: n }, (_, i) => ({ w, r: reps[Math.min(i, reps.length - 1)] }));
    if (!st) {
      const w = startWeight(ex, ctx);
      return {
        tag: 'new', sets: mk(w, [sc.lo]),
        reason: ex.bw
          ? `First time: do ${sc.lo} or more clean reps per set and stop about 2 reps before you'd fail. Next session adds a rep.`
          : `First time: ${fmt(w)} is ${ctx.guess ? 'a careful, light starting guess (no body weight entered)' : 'a starting guess from your body weight'}. Pick a weight where the last rep of each set is hard but your form holds. Change it if it's off; the next session adapts.`
      };
    }
    const last = st.last || [];
    const lastReps = last.length ? last.map(s => s.r) : [sc.lo];
    const gap = ctx.gap || 0;

    if (gap >= 14) {
      const f = gap >= 28 ? 0.8 : 0.9, pct = Math.round((1 - f) * 100);
      if (ex.bw) {
        const r = Math.max(sc.lo, Math.min(...lastReps) - 2);
        return { tag: 'back', sets: mk(0, [r]), reason: `Welcome back after ${gap} days: a little easier to ease in. You're not behind, you're resuming.` };
      }
      const w = Math.max(step, roundTo(st.w * f, step));
      return { tag: 'back', sets: mk(w, [sc.lo]), reason: `Welcome back after ${gap} days: ${pct}% lighter than last time (${fmt(st.w)}) to ease in. You're not behind, you're resuming.` };
    }

    if (ex.bw) {
      if (lastReps.every(r => r >= sc.cap)) {
        return { tag: 'harder', sets: mk(0, [sc.cap]), reason: `You reached ${sc.cap} reps on every set. Time to make it harder: ${ex.harder}` };
      }
      const reps = Array.from({ length: n }, (_, i) => clamp((lastReps[i] ?? lastReps[lastReps.length - 1]) + 1, sc.lo, sc.cap));
      return { tag: 'rep', sets: mk(0, reps), reason: `One more rep per set than last time (${lastReps.join('/')}). At ${sc.cap} on every set, make it harder.` };
    }

    if ((st.fails || 0) >= 2) {
      const w = Math.max(step, roundTo(st.w * 0.9, step));
      return { tag: 'deload', sets: mk(w, [sc.lo]), reason: `Two tough sessions in a row at ${fmt(st.w)}. Drop to ${fmt(w)} (10% lighter) and build back up. That's normal, not failure.` };
    }
    const allHit = last.length >= Math.min(n, 2) && last.every(s => s.r >= sc.hi);
    if (allHit) {
      const w = st.w + step;
      return { tag: 'up', sets: mk(w, [sc.lo]), reason: `You hit ${sc.hi} reps on every set at ${fmt(st.w)}. Add ${fmt(step)} and start again at ${sc.lo} reps.` };
    }
    const missed = last.some(s => s.r < sc.lo);
    const reps = Array.from({ length: n }, (_, i) => clamp((lastReps[i] ?? lastReps[lastReps.length - 1]) + 1, sc.lo, sc.hi));
    if (missed) {
      return {
        tag: 'hold', sets: reps.map(r => ({ w: st.w, r })),
        reason: `Last time ${lastReps.join('/')} at ${fmt(st.w)}. Same weight again, aim for at least ${sc.lo} on every set.${(st.fails || 0) >= 1 ? ' If it happens again, I\'ll lower the weight 10% so you keep progressing.' : ''}`
      };
    }
    return { tag: 'rep', sets: reps.map(r => ({ w: st.w, r })), reason: `Same weight (${fmt(st.w)}), one more rep per set where you can. Hit ${sc.hi} on every set and the weight goes up.` };
  }

  // One short line for compact screens; the long reason stays available behind a "Why?" tap.
  function briefFor(t, ex, sc, st, ctx) {
    const fmt = ctx.fmt, w = t.sets[0].w;
    switch (t.tag) {
      case 'new': return ex.bw ? `Start with ${sc.lo}+ clean reps` : `Starting guess: ${fmt(w)}`;
      case 'back': return 'Lighter today: welcome back';
      case 'harder': return 'Level up: make it harder';
      case 'deload': return `Lighter today: ${fmt(w)}`;
      case 'up': return `Up ${fmt(w - st.w)}: you hit ${sc.hi} reps on every set`;
      case 'hold': return `Same weight: aim for ${sc.lo}+ reps on every set`;
      default: return ex.bw ? 'Add one rep per set' : 'Same weight: add a rep where you can';
    }
  }
  function nextTarget(ex, sc, st, ctx) {
    const t = nextTargetCore(ex, sc, st, ctx);
    t.brief = briefFor(t, ex, sc, st, ctx);
    return t;
  }

  function buildSession(prog, idx, ctx) {
    const s = prog.sessions[idx];
    let slots = s.slots.map((sl, i) => Object.assign({ i }, sl));
    if (ctx.short) {
      const comp = slots.filter(x => x.type === 'c');
      const keep = slots.filter(x => x.type !== 'c').slice(0, comp.length >= 4 ? 1 : Math.max(1, 4 - comp.length));
      slots = slots.filter(x => comp.includes(x) || keep.includes(x));
    }
    const exercises = slots.map(sl => {
      const ex = EX[sl.exId];
      let sc = scheme(prog.goal, sl.type, ex);
      if (ctx.short) sc = Object.assign({}, sc, { sets: sl.type === 'c' ? Math.min(sc.sets, 3) : 2 });
      const t = nextTarget(ex, sc, ctx.progress[ex.id], ctx);
      return {
        exId: ex.id, slot: sl.i, type: sl.type, scheme: sc, reason: t.reason, brief: t.brief, tag: t.tag,
        sets: t.sets.map(x => ({ tw: x.w, tr: x.r, w: x.w, r: x.r, done: false }))
      };
    });
    return { idx, name: s.name + (ctx.short ? ' (short)' : ''), short: !!ctx.short, exercises, startedAt: Date.now(), rest: null };
  }

  function estMinutes(sess) {
    return Math.round(5 + sess.exercises.reduce((m, e) => m + e.sets.length * (e.type === 'c' ? 3 : 2), 0));
  }

  // ---------- coach talk (pure text builders; ctx.fmt formats kg for display) ----------
  function lastEntry(history, idx) {
    for (let i = history.length - 1; i >= 0; i--) if (history[i].idx === idx) return history[i];
    return null;
  }
  function coachPlanLines(sess, mins) {
    const names = sess.exercises.map(e => EX[e.exId].name);
    // t = caption, s = shorter spoken version (quiet lines are caption only)
    return [{ t: 'Today is ' + sess.name + ', ' + names.length + ' exercise' + (names.length === 1 ? '' : 's') + ', about ' + mins + ' minutes.', s: sess.name + '. About ' + mins + ' minutes.' },
      { t: names.join(', ') + '.', quiet: true }];
  }
  function coachWeightLines(sess, history, ctx) {
    const entry = lastEntry(history, sess.idx), lines = [];
    const target = e => { const s = e.sets[0]; return EX[e.exId].bw ? s.tr + ' reps' : ctx.fmt(s.w) + ' for ' + s.tr + ' reps'; };
    if (history.length && ctx.gap >= 14) lines.push({ t: 'Welcome back. It has been ' + ctx.gap + ' days, so today\'s weights are lighter on purpose. You ease in.', s: 'Welcome back. Weights are lighter today.' });
    if (!entry) lines.push({ t: 'This is your first time, so these weights are starting guesses. Your first workout adjusts them.', s: 'First time, so these are starting guesses.' });
    sess.exercises.forEach(e => {
      const ex = EX[e.exId], prev = entry && entry.exercises.find(x => x.exId === e.exId);
      let t;
      if (!entry) t = ex.name + ': ' + target(e) + '.';
      else if (!prev || !prev.sets.length) t = ex.name + ': no weight logged last time, today ' + target(e) + '.';
      else {
        const top = prev.sets.slice().sort((a, b) => (ex.bw ? 0 : b.w - a.w) || b.r - a.r)[0];
        t = ex.name + ': last time ' + (ex.bw ? top.r + ' reps' : ctx.fmt(top.w) + ' for ' + top.r + ' reps') + ', today ' + target(e) + '.';
      }
      lines.push({ t, s: ex.name + ', ' + target(e) + '.', r: e.reason });
    });
    return lines;
  }

  // Update per-exercise state from a finished session (only sets the user ticked).
  function finish(progress, sess, now) {
    sess.exercises.forEach(e => {
      const done = e.sets.filter(s => s.done && s.r > 0);
      if (!done.length) return;
      const ex = EX[e.exId], prev = progress[e.exId];
      const w = done[done.length - 1].w;
      const same = done.filter(s => Math.abs(s.w - w) < 0.01);
      const missed = !ex.bw && same.some(s => s.r < e.scheme.lo);
      let fails = missed ? ((prev && prev.fails) || 0) + 1 : 0;
      if (prev && w < prev.w - 0.01) fails = 0; // a deload just happened
      progress[e.exId] = { w, last: same.map(s => ({ w: s.w, r: s.r })), fails, ts: now };
    });
    return progress;
  }

  const est1rm = (w, r) => (w > 0 && r > 0 ? (r === 1 ? w : w * (1 + r / 30)) : 0);
  const setValue = (ex, s) => (ex.bw ? s.r : est1rm(s.w, s.r));
  function sessionValue(ex, sets) { return sets.reduce((m, s) => Math.max(m, setValue(ex, s)), 0); }

  function gapDays(history, now) {
    if (!history.length) return 0;
    return Math.max(0, Math.floor((now - history[history.length - 1].ts) / DAY));
  }
  function bestBefore(history, exId) {
    const ex = EX[exId];
    let best = 0;
    history.forEach(h => h.exercises.forEach(e => { if (e.exId === exId) best = Math.max(best, sessionValue(ex, e.sets)); }));
    return best;
  }
  function series(history, exId) {
    const ex = EX[exId], out = [];
    history.forEach(h => h.exercises.forEach(e => { if (e.exId === exId) out.push({ ts: h.ts, v: sessionValue(ex, e.sets), sets: e.sets }); }));
    return out;
  }
  function weekCounts(history, now, weeks) {
    const out = Array(weeks).fill(0);
    history.forEach(h => {
      const k = Math.floor((now - h.ts) / (7 * DAY));
      if (k >= 0 && k < weeks) out[weeks - 1 - k]++;
    });
    return out;
  }
  function topLifts(history) {
    const ids = [...new Set(history.flatMap(h => h.exercises.map(e => e.exId)))];
    return ids.map(id => ({ id, v: bestBefore(history, id) })).sort((a, b) => b.v - a.v);
  }

  root.SL_ENGINE = {
    EX, buildProgram, buildSession, swapOptions, nextTarget, scheme, finish, estMinutes, stepKg,
    est1rm, sessionValue, lastEntry, coachPlanLines, coachWeightLines, gapDays, bestBefore, series, weekCounts, topLifts, candidates, KG_LB, DAY, roundTo, toLb
  };
  if (typeof module !== 'undefined') module.exports = root.SL_ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
