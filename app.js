(function () {
  const E = SL_ENGINE, EX = E.EX;
  const KEY = 'steadylift.v1';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const MAXW = 450, MAXR = 100;   // kg and reps: far above any real set, stops typos like 99999
  const setOk = (e, s) => s.r >= 1 && (EX[e.exId].bw || s.w > 0);

  function fresh() { return { v: 1, profile: null, program: null, progress: {}, history: [], bodyLog: [], current: null }; }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.v === 1 ? s : fresh(); } catch (e) { return fresh(); }
  }
  let S = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage full or blocked */ } }

  const hash = (typeof location !== 'undefined' && location.hash || '').slice(1);
  let tab = ['progress', 'plan', 'settings'].includes(hash) ? hash : 'today';
  const lang = (typeof navigator !== 'undefined' && navigator.language) || '';
  const ui = {
    ob: { goal: 'general', days: 3, equip: 'gym', level: 'beginner', unit: /^en-US/i.test(lang) ? 'lb' : 'kg' },
    step: 0, started: false, tune: false,
    short: false, open: {}, text: {}, why: {}, detail: {}, summary: null, sel: null, pending: null, edit: null, swapKey: null, pickOpen: false, top: false, coach: null
  };

  // ---------- units ----------
  const unit = () => (S.profile && S.profile.unit) || 'kg';
  const dispNum = kg => String(Math.round((unit() === 'lb' ? kg * E.KG_LB : kg) * 2) / 2);
  const fmtW = kg => dispNum(kg) + ' ' + unit();
  const parseW = str => {
    const v = parseFloat(String(str).replace(',', '.'));
    if (!isFinite(v) || v < 0) return 0;
    return unit() === 'lb' ? v / E.KG_LB : v;
  };
  const ctx = extra => Object.assign({
    progress: S.progress, gap: E.gapDays(S.history, Date.now()), body: S.profile.body, guess: !!S.profile.bodyGuess, level: S.profile.level, unit: unit(), fmt: fmtW
  }, extra || {});
  const dateStr = ts => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const wr = (e, s) => (EX[e.exId].bw ? `${s.r} reps` : `${fmtW(s.w)} &times; ${s.r}`);

  // ---------- audio (rest timer end) ----------
  let actx = null;
  function beep() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(actx.destination);
      o.start(); o.stop(actx.currentTime + 0.25);
      if (navigator.vibrate) navigator.vibrate(200);
    } catch (e) { /* audio blocked: silent is fine */ }
  }

  // ---------- shared pieces ----------
  const TAGLAB = { new: 'New', up: 'Going up', rep: '+1 rep', hold: 'Same', deload: 'Lighter', back: 'Welcome back', harder: 'Level up' };

  function chips(k, opts, cur) {
    return `<div class="chips">${opts.map(([v, label]) => `<button class="chip ${String(cur) === String(v) ? 'on' : ''}" data-act="ob" data-k="${k}" data-v="${v}">${label}</button>`).join('')}</div>`;
  }

  function profileForm(o) {
    return `
      <label class="f">Goal</label>${chips('goal', [['strength', 'Get stronger'], ['muscle', 'Build muscle'], ['general', 'Stay fit']], o.goal)}
      <label class="f">Days per week you can usually train</label>${chips('days', [[2, '2'], [3, '3'], [4, '4'], [5, '5']], o.days)}
      <label class="f">What do you have?</label>${chips('equip', [['gym', 'Gym'], ['db', 'Dumbbells'], ['bw', 'Just my body']], o.equip)}
      <label class="f">Lifting experience</label>${chips('level', [['beginner', 'New to it'], ['some', 'Some'], ['exp', 'Experienced']], o.level)}
      <label class="f">Units</label>${chips('unit', [['kg', 'kg'], ['lb', 'lb']], o.unit)}
      <label class="f" for="ob-body">Body weight (${o.unit}), used for your first starting weights</label>
      <input id="ob-body" type="number" inputmode="decimal" min="30" max="300" value="${o.body || ''}" placeholder="${o.unit === 'lb' ? '154' : '70'}">`;
  }

  function textBlock(exId) {
    const e = EX[exId];
    return `<div class="steps"><h4>How to</h4><ol>${e.howto.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
      <h4>Think about</h4><ul>${e.cues.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
      <h4>Common mistakes</h4><ul>${e.mistakes.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
      ${e.harder ? `<h4>Making it harder</h4><p>${esc(e.harder)}</p>` : ''}</div>`;
  }
  function howPanel(exId) {
    return `<div class="how">${window.SL_FIG3D ? SL_FIG3D.html(exId, esc) : SL_FIG.block(exId, esc)}
      <button class="ghost" data-act="textoggle" data-ex="${exId}">${ui.text[exId] ? 'Hide steps and tips' : 'Steps and tips'}</button>
      ${ui.text[exId] ? textBlock(exId) : ''}</div>`;
  }
  const isOpen = (id, tag) => (ui.open[id] !== undefined ? !!ui.open[id] : tag === 'new');

  function briefLine(e) {
    return `<div class="brief ${e.tag}"><span class="tagc ${e.tag}">${TAGLAB[e.tag] || ''}</span><b>${esc(e.brief || '')}</b>
      <button class="ghost" data-act="why" data-ex="${e.exId}">${ui.why[e.exId] ? 'Hide' : 'Why?'}</button></div>
      ${ui.why[e.exId] ? `<p class="why ${e.tag === 'back' || e.tag === 'deload' ? 'warm' : ''}">${esc(e.reason)}</p>` : ''}`;
  }

  function schemeText(e) {
    const sc = e.scheme;
    return `${e.sets.length} sets &times; ${sc.lo}&ndash;${EX[e.exId].bw ? sc.cap : sc.hi} reps`;
  }

  function swapList(sessIdx, slotIdx, ei) {
    const sess = S.program.sessions[sessIdx], slot = sess.slots[slotIdx];
    const opts = E.swapOptions(slot, S.program.equip, sess.slots.map(x => x.exId));
    const eq = { gym: 'Gym', db: 'Dumbbells', bw: 'No equipment' };
    return `<div class="swaplist"><div class="small mut" style="padding:4px 8px">Pick a replacement: same kind of movement, different tool.</div>${opts.map(id => {
      const f = SL_FIG.FIG[id], m = f ? f.main.map(k => SL_FIG.MUSCLES[k].name.split(' (')[0]).join(', ') : '';
      return `<button class="opt ${id === slot.exId ? 'on' : ''}" data-act="swappick" data-si="${sessIdx}" data-slot="${slotIdx}" data-e="${ei}" data-id="${id}"><b>${esc(EX[id].name)}</b><span>${eq[EX[id].equip]} &middot; works ${esc(m)}${id === slot.exId ? ' &middot; current' : ''}</span></button>`;
    }).join('')}</div>`;
  }
  const canSwap = (sessIdx, slot, e) => E.swapOptions({ pattern: slot.pattern, type: e.type || slot.type, exId: slot.exId }, S.program.equip, []).length > 1;

  function gapNote() {
    if (!S.history.length) return `<div class="banner">Your plan follows <b>sessions, not calendar days</b>. Train when you can; nothing to make up if you can't.</div>`;
    const gap = E.gapDays(S.history, Date.now());
    if (gap >= 14) return `<div class="banner warm"><b>Welcome back.</b> It's been ${gap} days. Today's weights are lighter on purpose, so you ease in. You're not behind, you're resuming.</div>`;
    if (gap === 0) return `<div class="banner">You already trained today. Another workout is fine, and so is resting.</div>`;
    return `<div class="banner">Last workout: ${gap} day${gap > 1 ? 's' : ''} ago. <b>Nothing to make up.</b> Just do the next one.</div>`;
  }

  function safetyNote(sess) {
    if (S.profile.safe || S.history.length) return '';
    const bar = sess.exercises.some(e => e.exId === 'squat_bb' || e.exId === 'hpush_bench');
    return `<div class="banner warm"><b>Safety.</b> ${bar ? 'Set the rack safety arms (or ask a spotter) for squats and bench press. ' : ''}Muscle burn is normal; stop if you feel sharp or joint pain.
      <div class="bannerbtn"><button class="chip" data-act="safeok">Got it</button></div></div>`;
  }

  // ---------- setup (three questions, then a preview) ----------
  const STEPS = [
    { k: 'goal', q: 'What is your main goal?', opts: [
      ['strength', 'Get stronger', 'Heavier weights, fewer reps.'],
      ['muscle', 'Build muscle', 'Medium weights, more reps.'],
      ['general', 'Stay fit and healthy', 'A balanced mix. Not sure? Pick this.', true]] },
    { k: 'equip', q: 'What can you train with?', opts: [
      ['gym', 'A gym', 'Barbells, machines and dumbbells.'],
      ['db', 'Dumbbells at home', 'A pair of dumbbells and a chair or bench.'],
      ['bw', 'Just my body', 'No equipment. A sturdy table and a backpack help.']] },
    { k: 'days', q: 'How many days a week can you usually train?', note: 'Not a schedule. Skip a day and your plan simply waits for you.', opts: [
      [2, '2 days', 'Short on time. Full-body workouts.'],
      [3, '3 days', 'Full-body workouts with rest days between. Works for most people.', true],
      [4, '4 days', 'Upper body and lower body on alternate days.'],
      [5, '5 days', 'For regular lifters. Push, pull, legs, upper, lower.']] }
  ];
  const LABEL = {
    goal: { strength: 'Get stronger', muscle: 'Build muscle', general: 'Stay fit and healthy' },
    equip: { gym: 'A gym', db: 'Dumbbells at home', bw: 'Just my body' },
    level: { beginner: 'New or returning', some: 'Some experience', exp: 'Experienced' }
  };

  function onboarding() {
    const st = ui.step;
    if (st === 0 && !ui.started) {
      const ic = n => `<svg><use href="#i-${n}"/></svg>`;
      return `<div class="hero"><div class="kicker">Free workout coach</div><h1>Know what to lift today, <em>and why.</em></h1>
        <p class="mut">No account. Nothing to sign up for.</p></div>
        <div class="points">
          <div>${ic('why')}<p style="margin:0"><b>Every number comes with a reason.</b>"You hit 10 reps on every set, add 2.5 kg."</p></div>
          <div>${ic('eye')}<p style="margin:0"><b>See the right way and the wrong way.</b>Plus which muscles work.</p></div>
          <div>${ic('pause')}<p style="margin:0"><b>Skip a day, nothing breaks.</b>No streaks. No "you're behind".</p></div>
          <div>${ic('lock')}<p style="margin:0"><b>Private and free.</b>Your data stays on this device.</p></div>
        </div>
        <button class="pri" data-act="obstart">Set up my plan (3 questions)</button>
        <button class="ghost" data-act="skipsetup" style="width:100%;margin-top:6px">Skip setup, use a starter plan</button>`;
    }
    const bar = `<div class="stepbar">${[0, 1, 2, 3].map(i => `<i class="${i <= st ? 'on' : ''}"></i>`).join('')}</div>
      <div class="row spread"><button class="ghost" data-act="obback">&larr; Back</button><span class="small mut">${st < 3 ? `Question ${st + 1} of 3` : 'Your plan'}</span></div>`;
    if (st < STEPS.length) {
      const S0 = STEPS[st], cur = ui.ob[S0.k];
      return `${bar}<h1>${S0.q}</h1>${S0.note ? `<p class="mut">${S0.note}</p>` : ''}
        ${S0.opts.map(([v, t, d, rec]) => `<button class="opt ${String(cur) === String(v) ? 'on' : ''}" data-act="obpick" data-k="${S0.k}" data-v="${v}"><b>${t}</b><span>${d}</span>${rec ? '<em>Recommended</em>' : ''}</button>`).join('')}`;
    }
    const prof = createProfile(ui.ob), prog = E.buildProgram(prof);
    return `${bar}<h1>Your plan is ready</h1>
      <dl class="sum"><dt>Goal</dt><dd>${LABEL.goal[prof.goal]}</dd><dt>Training with</dt><dd>${LABEL.equip[prof.equip]}</dd>
      <dt>Days a week</dt><dd>${prof.days}</dd></dl>
      ${prog.sessions.map(s => `<div class="card"><b>${esc(s.name)}</b><div class="small mut">${s.slots.map(x => esc(EX[x.exId].name)).join(' &middot; ')}</div></div>`).join('')}
      <div class="card"><h2>Starting weights (optional)</h2>
        <p class="small mut">Add your body weight and we pick fair starting weights. Leave it empty and we start light.</p>
        <label class="f" for="ob-body">Body weight (${ui.ob.unit})</label>
        <input id="ob-body" type="number" inputmode="decimal" min="30" max="300" value="${ui.ob.body || ''}" placeholder="${ui.ob.unit === 'lb' ? '154' : '70'}">
        <label class="f">Units</label>${chips('unit', [['kg', 'kg'], ['lb', 'lb']], ui.ob.unit)}
        <label class="f">Experience</label>${chips('level', [['beginner', 'New to it'], ['some', 'Some'], ['exp', 'Experienced']], ui.ob.level)}</div>
      <button class="pri" data-act="create">Start my plan</button>`;
  }

  // ---------- coach talk: speech + captions ----------
  const coachMode = () => (S.profile && S.profile.coach) || 'ask';
  const speakOn = () => !S.profile || S.profile.speak !== false;
  const hasTTS = () => typeof window !== 'undefined' && !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function';
  let speakToken = 0, voiceTimer = null;
  function stopSpeech() {
    speakToken++; clearTimeout(voiceTimer);
    try { if (hasTTS()) window.speechSynthesis.cancel(); } catch (e) { /* silent */ }
  }
  function markNow(i) {
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    document.querySelectorAll('.bubble').forEach((b, k) => b.classList.toggle('now', k === i));
  }
  // Pick the most natural-sounding voice on the device for the user's language.
  // Neural/"Natural" voices (Edge, Windows 11), Google and Apple enhanced voices beat the old desktop ones.
  function bestVoice(voices, lang) {
    const base = String(lang).toLowerCase().split('-')[0];
    let best = null, top = -1e9;
    (voices || []).forEach(v => {
      const vl = String(v.lang || '').toLowerCase().replace('_', '-'), n = String(v.name || '');
      if (vl.split('-')[0] !== base) return;
      let sc = 0;
      if (vl === String(lang).toLowerCase()) sc += 2;
      if (/natural|neural|online|premium|enhanced|wavenet/i.test(n)) sc += 10;
      if (/google/i.test(n)) sc += 6;
      if (/siri|samantha|ava|allison|serena|daniel|karen|moira/i.test(n)) sc += 5;
      if (/david|zira|mark|hazel|george|espeak|robot/i.test(n) && !/natural|online/i.test(n)) sc -= 5;
      if (v.localService === false) sc += 1;
      if (sc > top) { top = sc; best = v; }
    });
    return best;
  }
  function speakLines(lines) {
    stopSpeech();
    const tok = speakToken;
    if (!speakOn() || (ui.coach && ui.coach.mute) || !hasTTS()) return;
    const go = () => {
      if (tok !== speakToken) return;
      const lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
      const voice = bestVoice(window.speechSynthesis.getVoices(), lang);
      lines.forEach((l, i) => {
        if (l.quiet) return; // caption only
        const u = new window.SpeechSynthesisUtterance(l.s || l.t);
        if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = lang;
        u.rate = 1.05; u.pitch = 1;
        u.onstart = () => { if (tok === speakToken) markNow(i); };
        window.speechSynthesis.speak(u);
      });
    };
    try {
      const syn = window.speechSynthesis;
      if (syn.getVoices().length) { go(); return; }
      // voices can load late; wait up to 2 seconds, then stay silent with captions
      let done = false;
      const fin = () => { if (done) return; done = true; clearTimeout(voiceTimer); if (syn.removeEventListener) syn.removeEventListener('voiceschanged', onv); if (syn.getVoices().length) go(); };
      const onv = () => { if (syn.getVoices().length) fin(); };
      if (syn.addEventListener) syn.addEventListener('voiceschanged', onv);
      voiceTimer = setTimeout(fin, 2000);
    } catch (e) { /* silent */ }
  }
  function coachOpen(step) {
    ui.coach = { step, mute: ui.coach ? ui.coach.mute : false, pick: null, slot: null, changed: false, say: true, lines: [] };
    ui.top = true;
  }
  function coachClose() { stopSpeech(); ui.coach = null; ui.top = true; }
  function coachGo(step) { ui.coach.step = step; ui.coach.pick = null; ui.coach.slot = null; ui.coach.changed = false; ui.coach.say = true; ui.top = true; }
  function coachChanged() { Object.assign(ui.coach, { step: 'change', pick: null, slot: null, changed: true, say: true }); }

  function coachView() {
    const c = ui.coach, idx = S.program.nextIdx % S.program.sessions.length;
    const sess = E.buildSession(S.program, idx, ctx({ short: ui.short }));
    const mins = E.estMinutes(sess);
    const b = (act, label, cls, extra) => `<button class="${cls || 'big'}" data-act="${act}" ${extra || ''}>${label}</button>`;
    let lines, btns = '', panel = '';
    if (c.step === 'ask') {
      lines = [{ t: 'Do you want to talk through today\u2019s workout, or do you already know it?', s: 'Talk it through, or start right away?' }];
      btns = b('coachtalk', 'Talk me through it', 'pri') + b('coachknow', 'I know it, start', 'big') + b('coachnever', 'Skip this every time', 'ghost');
    } else if (c.step === 'plan') {
      lines = E.coachPlanLines(sess, mins);
      btns = b('coachgo', 'Continue', 'pri', 'data-to="change"');
    } else if (c.step === 'change') {
      lines = c.changed ? [{ t: 'Done. ' + sess.name + ', ' + sess.exercises.length + ' exercises, about ' + mins + ' minutes.', s: 'Done. About ' + mins + ' minutes.' }, { t: 'Anything else to change?', s: 'Anything else?' }] : [{ t: 'Do you want to change anything?', s: 'Any changes?' }];
      btns = b('coachgo', 'No, let\u2019s go', 'pri', 'data-to="weights"')
        + `<div class="coachopts">${b('coachswapask', 'Swap an exercise', 'chip')}${b('coachwork', 'Different workout', 'chip')}${b('coachshort', ui.short ? 'Short version: on' : 'Short version', 'chip' + (ui.short ? ' on' : ''))}</div>`;
      if (c.pick === 'swap') {
        panel = `<div class="card"><div class="small mut">Which exercise?</div>${sess.exercises.map(e => {
          const slot = S.program.sessions[idx].slots[e.slot];
          return canSwap(idx, slot, e) ? `<button class="opt ${c.slot === e.slot ? 'on' : ''}" data-act="coachswap" data-slot="${e.slot}"><b>${esc(EX[e.exId].name)}</b></button>` : '';
        }).join('')}${c.slot != null ? swapList(idx, c.slot, -1) : ''}</div>`;
      } else if (c.pick === 'work') {
        panel = `<div class="picker">${S.program.sessions.map((s, i) => `<button class="opt ${i === idx ? 'on' : ''}" data-act="coachpick" data-i="${i}"><b>${esc(s.name)}${i === idx ? ' (selected)' : ''}</b><span>${s.slots.map(x => esc(EX[x.exId].name)).join(', ')}</span></button>`).join('')}</div>`;
      }
    } else if (c.step === 'weights') {
      lines = E.coachWeightLines(sess, S.history, ctx({ gap: S.history.length ? E.gapDays(S.history, Date.now()) : 0 }));
      btns = b('coachgo', 'Continue', 'pri', 'data-to="ready"') + b('coachgo', '&larr; Back', 'ghost', 'data-to="change"');
    } else {
      lines = [{ t: 'Ready? Start whenever you are.', s: 'Ready when you are.' }];
      btns = b('coachstart', 'Start workout', 'pri') + b('coachgo', '&larr; Back', 'ghost', 'data-to="weights"');
    }
    c.lines = lines;
    return `<div class="coach">
      <div class="row spread"><span class="coachlabel">Coach</span>
        <div class="row"><button class="chip" data-act="coachreplay">Replay</button><button class="chip ${c.mute ? 'on' : ''}" data-act="coachmute" aria-pressed="${c.mute}">${c.mute ? 'Unmute' : 'Mute'}</button></div></div>
      <div class="bubbles" aria-live="polite">${lines.map((l, i) => `<div class="bubble ${i === 0 ? 'now' : ''} ${l.quiet ? 'quiet' : ''}"><span>${esc(l.t)}</span>${l.r ? `<small class="rsn">${esc(l.r)}</small>` : ''}</div>`).join('')}</div>
      ${panel}
      <div class="coachbtns">${btns}</div>
      <button class="ghost coachskip" data-act="coachskip">Skip</button></div>`;
  }

  // ---------- Workout tab: summary first ----------
  function viewToday() {
    if (!S.profile) return onboarding();
    if (ui.summary) return summaryView();
    if (S.current) return sessionView();
    if (ui.coach) return coachView();
    const idx = S.program.nextIdx % S.program.sessions.length;
    const sess = E.buildSession(S.program, idx, ctx({ short: ui.short }));
    const mins = E.estMinutes(sess);
    return `
      <div class="row spread"><p class="small mut" style="margin:0">Workout ${idx + 1} of ${S.program.sessions.length} in your plan</p>
        <button class="chip" data-act="pickopen" aria-expanded="${ui.pickOpen}">${ui.pickOpen ? 'Close' : 'Change workout'}</button></div>
      ${ui.pickOpen ? `<div class="picker">${S.program.sessions.map((s, i) => `<button class="opt ${i === idx ? 'on' : ''}" data-act="pick" data-i="${i}"><b>${esc(s.name)}${i === idx ? ' (selected)' : ''}</b><span>${s.slots.map(x => esc(EX[x.exId].name)).join(', ')}</span></button>`).join('')}</div>` : ''}
      <h1 style="margin-top:2px">${esc(sess.name)}</h1>
      <p class="mut">About ${mins} minutes &middot; ${sess.exercises.length} exercises</p>
      ${gapNote()}
      ${(firstNew = (sess.exercises.find(x => x.tag === 'new') || {}).exId, '')}${safetyNote(sess)}${sess.exercises.map(e => previewRow(e, idx)).join('')}
      <div class="row" style="margin-top:12px">
        <button class="chip ${ui.short ? 'on' : ''}" data-act="short">${ui.short ? 'Short version: on' : 'Short on time?'}</button>
        <button class="chip" data-act="coachopen">Hear the plan</button>
      </div>
      <div class="cta"><button class="pri" data-act="start">Start workout &middot; about ${mins} min</button></div>`;
  }

  let firstNew = null;
  function previewRow(e, idx) {
    const ex = EX[e.exId], open = ui.detail[e.exId] !== undefined ? ui.detail[e.exId] : e.exId === firstNew, slot = S.program.sessions[idx].slots[e.slot];
    const key = idx + ':' + e.slot, s0 = e.sets[0];
    return `<div class="card exrow">
      <div class="row spread" style="align-items:flex-start"><div><div class="ex-name">${esc(ex.name)}</div>
        <div class="scheme">${schemeText(e)} &middot; ${ex.bw ? 'body weight' : fmtW(s0.tw)}</div></div>
        <span class="tagc ${e.tag}">${TAGLAB[e.tag]}</span></div>
      <div class="row spread"><span class="brief-t">${esc(e.brief)}</span>
        <button class="chip" data-act="detail" data-ex="${e.exId}"><svg><use href="#i-eye"/></svg>${open ? 'Less' : 'How to'}</button></div>
      ${open ? `<p class="why ${e.tag === 'back' || e.tag === 'deload' ? 'warm' : ''}">${esc(e.reason)}</p>
        ${canSwap(idx, slot, e) ? `<button class="chip" data-act="swapopen" data-key="${key}">${ui.swapKey === key ? 'Close' : 'Swap this exercise'}</button>` : ''}
        ${ui.swapKey === key ? swapList(idx, e.slot, -1) : ''}
        ${howPanel(e.exId)}` : ''}
    </div>`;
  }

  // ---------- live workout: one exercise at a time ----------
  function stepper(label, f, ei, si, value, suffix) {
    return `<div class="fld"><label>${label}</label><div class="stp big"><button data-act="adj" data-e="${ei}" data-s="${si}" data-f="${f}" data-d="-1" aria-label="Decrease ${label.toLowerCase()}">&minus;</button>
      <div class="val"><input class="num" inputmode="${f === 'w' ? 'decimal' : 'numeric'}" data-act="inp" data-e="${ei}" data-s="${si}" data-f="${f}" value="${value}" aria-label="${label}"><small>${suffix}</small></div>
      <button data-act="adj" data-e="${ei}" data-s="${si}" data-f="${f}" data-d="1" aria-label="Increase ${label.toLowerCase()}">+</button></div></div>`;
  }

  function lastLine(e) {
    const pv = S.progress[e.exId];
    if (!pv || !pv.last || !pv.last.length) return '';
    const txt = EX[e.exId].bw ? pv.last.map(s => s.r).join(', ') + ' reps' : fmtW(pv.w) + ' &times; ' + pv.last.map(s => s.r).join(', ');
    return `<div class="lastset">Last time: ${txt}</div>`;
  }

  function sessionView() {
    const c = S.current, n = c.exercises.length;
    const pos = c.pos = clamp(c.pos || 0, 0, n - 1);
    const e = c.exercises[pos], ex = EX[e.exId], ei = pos;
    const doneSets = c.exercises.reduce((m, x) => m + x.sets.filter(s => s.done).length, 0);
    const act = e.sets.findIndex(s => !s.done), allDone = act === -1;
    const anyDone = e.sets.some(s => s.done);
    const slot = S.program.sessions[c.idx].slots[e.slot], key = c.idx + ':' + e.slot;
    const pills = c.exercises.map((x, i) => {
      const d = x.sets.filter(s => s.done).length;
      return `<button class="pn ${i === pos ? 'cur' : ''} ${d === x.sets.length ? 'ok' : d ? 'part' : ''}" data-act="goex" data-i="${i}" aria-label="Exercise ${i + 1}, ${esc(EX[x.exId].name)}">${d === x.sets.length ? '&#10003;' : i + 1}</button>`;
    }).join('');
    const rows = e.sets.map((s, si) => {
      if (s.done) return `<button class="srow done" data-act="done" data-e="${ei}" data-s="${si}" aria-label="Undo set ${si + 1}">&#10003; Set ${si + 1}: ${wr(e, s)} <span class="small">(tap to undo)</span></button>`;
      if (si === act) {
        return `<div class="active"><div class="small mut">Set ${si + 1} of ${e.sets.length}</div>
          ${ex.bw ? '' : stepper('Weight', 'w', ei, si, dispNum(s.w), unit())}
          ${stepper('Reps', 'r', ei, si, s.r, 'reps')}</div>`;
      }
      return `<div class="srow wait">Set ${si + 1}: ${wr(e, s)}</div>`;
    }).join('');
    const last = pos === n - 1;
    // a new exercise shows its pictures first (before any set is logged); the set controls follow
    const picsFirst = ui.picsFirst = e.tag === 'new' && !anyDone && isOpen(e.exId, e.tag);
    return `<div class="row spread"><span class="small mut">${esc(c.name)} &middot; exercise ${pos + 1} of ${n}</span><div class="pills">${pills}</div></div>
      ${restHTML()}
      <h1 style="margin-top:6px">${esc(ex.name)}</h1>
      <div class="scheme">${schemeText(e)}</div>
      ${lastLine(e)}
      ${briefLine(e)}
      ${picsFirst ? howPanel(e.exId) : ''}
      <div class="sets">${rows}</div>
      ${allDone ? `<button class="ghost" data-act="addset" data-e="${ei}">+ Add another set</button>` : ''}
      <div class="row" style="margin-top:10px">
        <button class="chip" data-act="how" data-ex="${e.exId}" data-tag="${e.tag}">${isOpen(e.exId, e.tag) ? 'Hide pictures' : 'How to do it'}</button>
        ${!anyDone && canSwap(c.idx, slot, e) ? `<button class="chip" data-act="swapopen" data-key="${key}">${ui.swapKey === key ? 'Close' : 'Swap exercise'}</button>` : ''}
      </div>
      ${ui.swapKey === key ? swapList(c.idx, e.slot, ei) : ''}
      ${!picsFirst && isOpen(e.exId, e.tag) ? howPanel(e.exId) : ''}
      <div class="row spread navrow">
        ${pos > 0 ? `<button class="ghost" data-act="prev">&larr; Previous</button>` : '<span></span>'}
        ${!allDone && !last ? `<button class="ghost" data-act="next">Skip this exercise &rarr;</button>` : ''}
      </div>
      ${(!last || !allDone) && doneSets ? `<button class="chip" data-act="finish">Finish workout now (${doneSets} set${doneSets === 1 ? '' : 's'} logged)</button>` : ''}
      <div class="row" style="margin-top:36px"><button class="ghost danger" data-act="discard">${ui.pending === 'discard' ? 'Tap again to discard this workout' : 'Discard workout'}</button></div>`;
  }

  function summaryView() {
    const s = ui.summary;
    return `<div class="big-check"><svg><use href="#i-check"/></svg></div><h1>Workout saved.</h1><p class="mut">${esc(s.name)}</p>
      <div class="stats"><div><span class="num">${s.sets}</span><span>Sets</span></div><div><span class="num">${s.mins}</span><span>Minutes</span></div><div><span class="num">${s.prs.length}</span><span>Personal bests</span></div></div>
      ${s.prs.length ? `<div class="banner"><b>New personal best:</b> ${s.prs.map(esc).join(', ')}</div>` : ''}
      ${s.skipped.length ? `<p class="skipnote">Skipped: ${s.skipped.map(esc).join(', ')}. Nothing breaks; they come up next time.</p>` : ''}
      <h3>Next time</h3>
      ${s.next.map(n => `<div class="card"><div class="ex-name">${esc(n.name)}</div><div class="brief ${n.tag}"><span class="tagc ${n.tag}">${TAGLAB[n.tag]}</span><b>${esc(n.brief)}</b></div></div>`).join('')}
      <button class="pri" data-act="closesum">Done</button>`;
  }

  // ---------- exercises tab ----------
  function viewPlan() {
    if (!S.profile) return onboarding();
    const p = S.program;
    return `<h1>My exercises</h1><p class="mut">Your workouts, in the order you'll do them. Swap any exercise you dislike or can't do, and tap Pictures to see the right way, the wrong way and the muscles worked.</p>
      ${p.sessions.map((s, si) => `<div class="card"><h2>${esc(s.name)} ${si === p.nextIdx % p.sessions.length ? '<span class="pill">next</span>' : ''}</h2>
        ${s.slots.map((sl, k) => {
          const ex = EX[sl.exId], sc = E.scheme(p.goal, sl.type, ex);
          const alts = E.swapOptions(sl, p.equip, s.slots.map(x => x.exId)), key = si + ':' + k;
          return `<div class="prow"><div class="row spread"><div><b>${esc(ex.name)}</b><div class="scheme">${sc.sets} &times; ${sc.lo}&ndash;${ex.bw ? sc.cap : sc.hi} reps</div></div>
            <div class="row">${alts.length > 1 ? `<button class="chip" data-act="swapopen" data-key="${key}">${ui.swapKey === key ? 'Close' : 'Swap'}</button>` : ''}
            <button class="chip" data-act="how" data-ex="${sl.exId}" data-tag="">${isOpen(sl.exId, '') ? 'Hide' : 'Pictures'}</button></div></div>
            ${ui.swapKey === key ? swapList(si, k, -1) : ''}
            ${isOpen(sl.exId, '') ? howPanel(sl.exId) : ''}</div>`;
        }).join('')}</div>`).join('')}`;
  }

  // ---------- progress ----------
  function lineChart(points, fmtY) {
    if (points.length < 2) return `<svg class="ghostchart" viewBox="0 0 320 90" aria-hidden="true"><path d="M20 70 C80 66 120 52 170 44 S260 24 300 18" fill="none" stroke="#2b313b" stroke-width="3" stroke-dasharray="6 7" stroke-linecap="round"/><circle cx="20" cy="70" r="5" fill="#ff7a3d"/></svg><p class="mut small">${points.length ? 'First point saved. ' : ''}Your line appears after your second workout with this lift.</p>`;
    const W = 320, H = 150, L = 40, R = 10, T = 12, B = 24;
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pad = (y1 - y0) * 0.15 || 1, lo = y0 - pad, hi = y1 + pad;
    const X = x => L + (x1 === x0 ? 0.5 : (x - x0) / (x1 - x0)) * (W - L - R);
    const Y = y => T + (1 - (y - lo) / (hi - lo)) * (H - T - B);
    const pts = points.map(p => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart">
      <line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="#2b313b"/><line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" stroke="#2b313b"/>
      <text x="${L - 4}" y="${Y(y1) + 4}" font-size="11" text-anchor="end" fill="#a4adb9">${fmtY(y1)}</text>
      <text x="${L - 4}" y="${Y(y0) + 4}" font-size="11" text-anchor="end" fill="#a4adb9">${fmtY(y0)}</text>
      <text x="${L}" y="${H - 6}" font-size="11" fill="#a4adb9">${dateStr(x0)}</text>
      <text x="${W - R}" y="${H - 6}" font-size="11" text-anchor="end" fill="#a4adb9">${dateStr(x1)}</text>
      <polyline points="${pts}" fill="none" stroke="#ff7a3d" stroke-width="2.5" stroke-linejoin="round"/>
      ${points.map(p => `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="3.5" fill="#ff7a3d"/>`).join('')}</svg>`;
  }

  function verdict(now, total) {
    const ids = [...new Set(S.history.flatMap(h => h.exercises.map(e => e.exId)))];
    let best = null;
    ids.forEach(id => {
      if (EX[id].bw) return;
      const ser = E.series(S.history, id).filter(s => now - s.ts <= 56 * E.DAY);
      if (ser.length < 2) return;
      const gain = ser[ser.length - 1].v - ser[0].v, pct = gain / ser[0].v;
      if (gain > 0 && (!best || pct > best.pct)) best = { id, gain, pct, since: ser[0].ts };
    });
    const line1 = best
      ? `Your ${esc(EX[best.id].name.toLowerCase())} is up about <span class="num">${dispNum(best.gain)} ${unit()}</span> since ${dateStr(best.since)}.`
      : S.history.length < 2 ? 'Finish a few workouts and your progress shows up here.' : 'Keep going. Strength builds slowly, and a flat week is normal.';
    return `<p class="verdict${best ? '' : ' quiet'}">${line1}</p><p class="mut">${total} workout${total === 1 ? '' : 's'} in the last 4 weeks.</p>`;
  }

  function viewProgress() {
    if (!S.profile) return onboarding();
    const now = Date.now(), wk = E.weekCounts(S.history, now, 4), mx = Math.max(1, ...wk, S.program.days);
    const total = wk.reduce((a, b) => a + b, 0);
    const ids = [...new Set(S.history.flatMap(h => h.exercises.map(e => e.exId)))];
    if (!ids.includes(ui.sel)) ui.sel = ids[0] || null;
    let trend = '<p class="mut">Finish your first workout and your progress appears here.</p>';
    if (ui.sel) {
      const ex = EX[ui.sel], ser = E.series(S.history, ui.sel);
      const fy = ex.bw ? v => Math.round(v) : v => dispNum(v);
      trend = `<label class="small mut" for="selex">Exercise</label><br><select id="selex" data-act="sel">${ids.map(id => `<option value="${id}" ${id === ui.sel ? 'selected' : ''}>${esc(EX[id].name)}</option>`).join('')}</select>
        <p class="small mut">${ex.bw ? 'Most reps you did in one set.' : `Your strongest set each day, shown as a rough estimate of the heaviest weight you could lift once (${unit()}).`}</p>
        ${lineChart(ser.map(s => ({ x: s.ts, y: s.v })), fy)}
        <table>${ser.slice(-5).reverse().map(s => `<tr><td>${dateStr(s.ts)}</td><td>${s.sets.map(t => ex.bw ? t.r + ' reps' : dispNum(t.w) + '&times;' + t.r).join(', ')}</td></tr>`).join('')}</table>`;
    }
    const top = E.topLifts(S.history).filter(t => !EX[t.id].bw).slice(0, 5);
    const bl = S.bodyLog;
    return `<h1>Progress</h1>
      <div class="card"><h2>How you're doing</h2>${verdict(now, total)}</div>
      <div class="card"><h2>Workouts per week</h2><p class="mut small">Your plan aims for ${S.program.days} a week, but missing a week resets nothing.</p>
        <div class="bars${total ? '' : ' empty'}">${wk.map(n => `<div class="${n ? '' : 'z'}" style="height:${Math.max(8, n / mx * 100)}%">${n}</div>`).join('')}</div>
        <div class="row spread small mut"><span>3 weeks ago</span><span>this week</span></div></div>
      <div class="card"><h2>Strength over time</h2>${trend}</div>
      ${top.length ? `<div class="card"><h2>Your strongest lifts</h2><p class="small mut">Rough estimate of the most you could lift once.</p><table>${top.map(t => `<tr><td>${esc(EX[t.id].name)}</td><td>about ${dispNum(t.v)} ${unit()}</td></tr>`).join('')}</table></div>` : ''}
      <div class="card"><h2>Body weight</h2>
        <div class="row"><input id="bw-in" type="number" inputmode="decimal" placeholder="${unit()}" style="width:110px" aria-label="Body weight"><button data-act="logbw">Log</button>
        ${bl.length ? `<span class="mut small">Latest: ${dispNum(bl[bl.length - 1].kg)} ${unit()}</span>` : ''}</div>
        ${lineChart(bl.map(b => ({ x: b.ts, y: b.kg * (unit() === 'lb' ? E.KG_LB : 1) })), v => Math.round(v * 10) / 10)}</div>
      <h3>Recent workouts</h3>
      ${S.history.length ? S.history.slice(-8).reverse().map(h => `<div class="card"><div class="row spread"><b>${esc(h.name)}</b><span class="mut small">${dateStr(h.ts)} &middot; ${h.mins} min</span></div>
        <div class="small mut">${h.exercises.map(e => esc(EX[e.exId].name)).join(', ')}</div></div>`).join('') : '<p class="mut">Nothing yet. Your first workout is one tap away.</p>'}`;
  }

  // ---------- settings ----------
  function viewSettings() {
    if (!S.profile) return onboarding();
    const o = ui.edit || (ui.edit = Object.assign({}, S.profile, { days: S.program.days, goal: S.program.goal, equip: S.program.equip, body: S.profile.bodyGuess ? '' : dispNum(S.profile.body) }));
    return `<h1>Settings</h1>
      <div class="card"><h2>Your plan</h2>${profileForm(o)}
        <button class="pri" data-act="rebuild">Update plan</button>
        <p class="small mut">Your history and progress are kept. Weights for exercises you keep carry over; swaps you made are reset.</p></div>
      <div class="card"><h2>Coach talk</h2>
        <p class="small mut">Before a workout, Steady can talk you through the plan and last time's weights. Your browser's voice reads the lines. Some voices (Edge "Natural", Google) work online, so those lines are sent to Microsoft or Google. Turn Speak aloud off to keep everything on this device; captions still show.</p>
        <label class="f">When I tap Start</label>
        <div class="chips">${[['ask', 'Always ask'], ['talk', 'Always talk'], ['never', 'Never talk']].map(([v, l]) => `<button class="chip ${coachMode() === v ? 'on' : ''}" data-act="setcoach" data-k="coach" data-v="${v}" aria-pressed="${coachMode() === v}">${l}</button>`).join('')}</div>
        <label class="f">Speak aloud</label>
        <div class="chips">${[['1', 'On'], ['0', 'Off']].map(([v, l]) => `<button class="chip ${(speakOn() ? '1' : '0') === v ? 'on' : ''}" data-act="setcoach" data-k="speak" data-v="${v}" aria-pressed="${(speakOn() ? '1' : '0') === v}">${l}</button>`).join('')}</div></div>
      <div class="card"><h2>Your data</h2>
        <p class="small mut">Everything is stored only in this browser. No account, no tracking, nothing is sent anywhere. Clearing browser data erases it, so export a backup now and then.</p>
        <div class="row"><button data-act="export">Export backup</button><label class="filebtn">Import backup<input type="file" accept="application/json" data-act="import" aria-label="Import backup file"></label></div>
        <div class="row" style="margin-top:12px"><button class="danger" data-act="reset">${ui.pending === 'reset' ? 'Tap again to erase everything' : 'Erase all data'}</button></div></div>`;
  }

  // ---------- render ----------
  const TABS = [['today', 'Workout', 'lift'], ['progress', 'Progress', 'chart'], ['plan', 'Exercises', 'list'], ['settings', 'Settings', 'gear']];
  const ICO = n => (typeof document !== 'undefined' ? `<svg><use href="#i-${n}"/></svg>` : '');
  function render() {
    const views = { today: viewToday, progress: viewProgress, plan: viewPlan, settings: viewSettings };
    $('app').innerHTML = views[tab]();
    $('nav').hidden = !S.profile;
    $('nav').innerHTML = TABS.map(([k, l, ic]) => `<button class="${tab === k ? 'on' : ''}" data-act="tab" data-t="${k}" ${tab === k ? 'aria-current="page"' : ''}>${ICO(ic)}${l}</button>`).join('');
    const hd = document.querySelector && document.querySelector('.top'); if (hd) hd.hidden = !!(S.current && tab === 'today');
    renderRest();
    if (ui.coach && ui.coach.say) { ui.coach.say = false; speakLines(ui.coach.lines); }
    if (ui.top) { ui.top = false; if (typeof window.scrollTo === 'function') window.scrollTo(0, 0); }
    keepSetVisible();
    if (window.SL_FIG3D && document.querySelector) SL_FIG3D.mount($('app'));
  }
  // the fixed log bar (with the rest timer) must never cover the set being edited
  function keepSetVisible() {
    if (typeof document === 'undefined' || !document.querySelector || typeof window.scrollBy !== 'function') return;
    const bar = $('restbar'), act = document.querySelector('.active');
    if (ui.picsFirst || !bar || bar.hidden || !act || !act.getBoundingClientRect) return;
    const over = act.getBoundingClientRect().bottom - (bar.getBoundingClientRect().top - 8);
    if (over > 0) window.scrollBy(0, over);
  }

  function logbarHTML() {
    const c = S.current;
    if (!c || tab !== 'today' || ui.summary) return '';
    const n = c.exercises.length, pos = clamp(c.pos || 0, 0, n - 1), e = c.exercises[pos];
    const act = e.sets.findIndex(x => !x.done);
    let btn;
    if (act > -1) btn = setOk(e, e.sets[act]) ? `<button class="pri" data-act="done" data-e="${pos}" data-s="${act}">Log set ${act + 1}: ${wr(e, e.sets[act])}</button>` : `<button class="pri" disabled>${EX[e.exId].bw ? 'Enter your reps to log' : 'Enter weight and reps to log'}</button>`;
    else if (pos === n - 1) btn = `<button class="pri" data-act="finish">Finish workout</button>`;
    else btn = `<button class="pri" data-act="next">Next: ${esc(EX[c.exercises[pos + 1].exId].name)} &rarr;</button>`;
    return btn;
  }
  function restHTML() {
    const c = S.current;
    return c && c.rest ? `<div class="rest stick" id="restbox"><div class="grow"><div class="l">Rest</div><div class="t num" id="restTime"></div></div><button data-act="restadd">+30s</button><button data-act="restskip">Skip</button></div>` : '';
  }
  function renderRest() {
    const bar = $('restbar'), html = logbarHTML();
    bar.hidden = !html; bar.innerHTML = html;
    tick();
  }
  function tick() {
    const r = S.current && S.current.rest, box = $('restbox');
    if (!r || !box) return;
    const left = Math.ceil((r.end - Date.now()) / 1000), t = $('restTime');
    if (!t) return;
    if (left > 0) { t.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); box.classList.remove('over'); }
    else {
      t.textContent = 'Go!'; box.classList.add('over');
      if (!r.beeped) { r.beeped = true; save(); beep(); }
    }
  }
  setInterval(tick, 500);

  // ---------- actions ----------
  const num = (el, k) => Number(el.dataset[k]);
  function curSet(el) { return S.current.exercises[num(el, 'e')].sets[num(el, 's')]; }

  function createProfile(o) {
    const raw = parseFloat(o.body);
    const bodyKg = isFinite(raw) && raw > 20 ? (o.unit === 'lb' ? raw / E.KG_LB : raw) : 70;
    return { goal: o.goal, days: Number(o.days), equip: o.equip, level: o.level, unit: o.unit, body: bodyKg, bodyGuess: !(isFinite(raw) && raw > 20) };
  }

  function startSession(idx) {
    S.current = E.buildSession(S.program, idx, ctx({ short: ui.short }));
    S.current.pos = 0; ui.swapKey = null; ui.top = true;
    save();
  }

  function finishSession() {
    const c = S.current, now = Date.now();
    const exs = c.exercises.map(e => ({ exId: e.exId, sets: e.sets.filter(s => s.done && s.r > 0).map(s => ({ w: s.w, r: s.r })) })).filter(e => e.sets.length);
    if (!exs.length) return;
    const prs = [];
    exs.forEach(e => {
      const ex = EX[e.exId], before = E.bestBefore(S.history, e.exId), now_ = E.sessionValue(ex, e.sets);
      if (before > 0 && now_ > before + 0.01) prs.push(ex.name);
    });
    const mins = Math.max(1, Math.round((now - c.startedAt) / 60000));
    S.history.push({ ts: now, name: c.name, idx: c.idx, mins, exercises: exs });
    E.finish(S.progress, c, now);
    S.program.nextIdx = (c.idx + 1) % S.program.sessions.length;
    S.current = null;
    const next = c.exercises.filter(e => e.sets.some(s => s.done)).map(e => {
      const ex = EX[e.exId], t = E.nextTarget(ex, e.scheme, S.progress[e.exId], ctx({ gap: 0 }));
      return { name: ex.name, tag: t.tag, brief: t.brief };
    });
    const skipped = c.exercises.filter(e => !e.sets.some(x => x.done)).map(e => EX[e.exId].name);
    ui.summary = { skipped, name: c.name, sets: exs.reduce((n, e) => n + e.sets.length, 0), mins, prs, next };
    ui.top = true;
    save();
  }

  function swapSlot(sessionIdx, slotIdx, id) {
    S.program.sessions[sessionIdx].slots[slotIdx].exId = id;
    save();
  }

  function onClick(ev) {
    const el = ev.target.closest('[data-act]');
    if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
    const a = el.dataset.act;
    if (a !== 'discard' && a !== 'reset') ui.pending = null;
    switch (a) {
      case 'tab': if (ui.coach) coachClose(); tab = el.dataset.t; ui.swapKey = null; if (tab === 'settings') ui.edit = null; ui.top = true; break;
      case 'ob': {
        const o = S.profile && tab === 'settings' ? ui.edit : ui.ob;
        const b = $('ob-body'); if (b) o.body = b.value;
        if (el.dataset.k === 'unit' && el.dataset.v !== o.unit) {   // convert the typed body weight to the new unit
          const n = parseFloat(String(o.body).replace(',', '.'));
          if (isFinite(n) && n > 0) o.body = String(Math.round((el.dataset.v === 'lb' ? n * E.KG_LB : n / E.KG_LB) * 10) / 10);
        }
        o[el.dataset.k] = el.dataset.k === 'days' ? Number(el.dataset.v) : el.dataset.v;
        if (el.dataset.k === 'unit' && S.profile && tab === 'settings') { S.profile.unit = el.dataset.v; save(); }   // weights switch at once
        break;
      }
      case 'skipsetup': S.profile = createProfile(ui.ob); S.program = E.buildProgram(S.profile); ui.started = false; ui.top = true; save(); break;
      case 'obstart': ui.started = true; ui.step = 0; ui.top = true; break;
      case 'obback': if (ui.step > 0) ui.step--; else ui.started = false; ui.top = true; break;
      case 'obpick': ui.ob[el.dataset.k] = el.dataset.k === 'days' ? Number(el.dataset.v) : el.dataset.v; ui.step++; ui.top = true; break;
      case 'tune': { const b = $('ob-body'); if (b) ui.ob.body = b.value; ui.tune = !ui.tune; break; }
      case 'create': { const b = $('ob-body'); if (b) ui.ob.body = b.value; S.profile = createProfile(ui.ob); S.program = E.buildProgram(S.profile); ui.step = 0; ui.started = false; ui.tune = false; ui.top = true; save(); break; }
      case 'rebuild': {
        const p = createProfile(Object.assign({}, ui.edit, { body: $('ob-body').value }));
        if (S.profile.coach) p.coach = S.profile.coach; if (S.profile.speak === false) p.speak = false; if (S.profile.safe) p.safe = true;
        S.profile = p; S.program = E.buildProgram(p); ui.edit = null; save(); tab = 'today'; break;
      }
      case 'safeok': S.profile.safe = true; save(); break;
      case 'short': ui.short = !ui.short; break;
      case 'pick': S.program.nextIdx = num(el, 'i'); ui.pickOpen = false; ui.top = true; save(); break;
      case 'pickopen': ui.pickOpen = !ui.pickOpen; break;
      case 'start': {
        const m = coachMode();
        if (m === 'never') { startSession(S.program.nextIdx % S.program.sessions.length); ui.top = true; } else coachOpen(m === 'talk' ? 'plan' : 'ask');
        break;
      }
      case 'coachopen': coachOpen('plan'); break;
      case 'coachtalk': coachGo('plan'); break;
      case 'coachknow': case 'coachstart': coachClose(); startSession(S.program.nextIdx % S.program.sessions.length); break;
      case 'coachgo': coachGo(el.dataset.to); break;
      case 'coachskip': coachClose(); break;
      case 'coachnever': S.profile.coach = 'never'; save(); coachClose(); startSession(S.program.nextIdx % S.program.sessions.length); break;
      case 'coachreplay': ui.coach.mute = false; ui.coach.say = true; break;
      case 'coachmute': ui.coach.mute = !ui.coach.mute; if (ui.coach.mute) stopSpeech(); else ui.coach.say = true; break;
      case 'coachswapask': ui.coach.pick = ui.coach.pick === 'swap' ? null : 'swap'; ui.coach.slot = null; stopSpeech(); break;
      case 'coachwork': ui.coach.pick = ui.coach.pick === 'work' ? null : 'work'; stopSpeech(); break;
      case 'coachswap': ui.coach.slot = ui.coach.slot === num(el, 'slot') ? null : num(el, 'slot'); break;
      case 'coachpick': S.program.nextIdx = num(el, 'i'); save(); coachChanged(); break;
      case 'coachshort': ui.short = !ui.short; coachChanged(); break;
      case 'setcoach': S.profile[el.dataset.k] = el.dataset.k === 'speak' ? el.dataset.v === '1' : el.dataset.v; save(); break;
      case 'how': ui.open[el.dataset.ex] = !isOpen(el.dataset.ex, el.dataset.tag); break;
      case 'textoggle': ui.text[el.dataset.ex] = !ui.text[el.dataset.ex]; break;
      case 'why': ui.why[el.dataset.ex] = !ui.why[el.dataset.ex]; break;
      case 'detail': ui.detail[el.dataset.ex] = ui.detail[el.dataset.ex] === undefined ? el.dataset.ex !== firstNew : !ui.detail[el.dataset.ex]; break;
      case 'swapopen': ui.swapKey = ui.swapKey === el.dataset.key ? null : el.dataset.key; break;
      case 'swappick': {
        const si = num(el, 'si'), slotI = num(el, 'slot'), ei = num(el, 'e');
        swapSlot(si, slotI, el.dataset.id); ui.swapKey = null;
        if (ui.coach) coachChanged();
        if (S.current && ei >= 0 && S.current.idx === si) {
          const rep = E.buildSession(S.program, si, ctx({ short: S.current.short })).exercises.find(x => x.slot === slotI);
          if (rep) { S.current.exercises[ei] = rep; save(); }
        }
        break;
      }
      case 'adj': {
        const s = curSet(el), e = S.current.exercises[num(el, 'e')], d = num(el, 'd');
        if (el.dataset.f === 'w') s.w = clamp(E.roundTo(s.w + d * E.stepKg(EX[e.exId], unit()), 0.01), 0, MAXW);
        else s.r = clamp(s.r + d, 0, MAXR);
        save(); break;
      }
      case 'done': {
        const ei = num(el, 'e'), si = num(el, 's'), e = S.current.exercises[ei], s = e.sets[si];
        if (!s.done && !setOk(e, s)) break;   // needs reps (and a weight for loaded lifts)
        s.done = !s.done;
        if (s.done) {
          e.sets.forEach((t, i) => { if (i > si && !t.done) t.w = s.w; }); // later sets start from the weight you actually used
          const secs = e.type === 'c' ? (S.program.goal === 'strength' ? 150 : 120) : 75;
          S.current.rest = { end: Date.now() + secs * 1000, total: secs, beeped: false };
        }
        save(); break;
      }
      case 'addset': { const e = S.current.exercises[num(el, 'e')], l = e.sets[e.sets.length - 1]; e.sets.push({ tw: l.tw, tr: l.tr, w: l.w, r: l.r, done: false }); save(); break; }
      case 'next': S.current.pos = Math.min(S.current.exercises.length - 1, (S.current.pos || 0) + 1); ui.swapKey = null; ui.top = true; save(); break;
      case 'prev': S.current.pos = Math.max(0, (S.current.pos || 0) - 1); ui.swapKey = null; ui.top = true; save(); break;
      case 'goex': S.current.pos = num(el, 'i'); ui.swapKey = null; ui.top = true; save(); break;
      case 'restadd': if (S.current.rest) { S.current.rest.end += 30000; S.current.rest.beeped = false; save(); } break;
      case 'restskip': S.current.rest = null; save(); break;
      case 'finish': finishSession(); ui.top = true; break;
      case 'closesum': ui.summary = null; ui.top = true; break;
      case 'discard': if (ui.pending === 'discard') { S.current = null; ui.pending = null; save(); } else ui.pending = 'discard'; break;
      case 'logbw': { const v = parseW($('bw-in').value); if (v > 20) { S.bodyLog.push({ ts: Date.now(), kg: v }); S.profile.body = v; S.profile.bodyGuess = false; save(); } break; }
      case 'export': {
        const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
        const a2 = document.createElement('a'); a2.href = URL.createObjectURL(blob);
        a2.download = 'steady-backup-' + new Date().toISOString().slice(0, 10) + '.json'; a2.click(); setTimeout(() => URL.revokeObjectURL(a2.href), 1000);
        return;
      }
      case 'reset': if (ui.pending === 'reset') { S = fresh(); save(); ui.coach = null; ui.pending = null; ui.edit = null; tab = 'today'; } else ui.pending = 'reset'; break;
    }
    render();
  }

  function onInput(ev) {
    const el = ev.target;
    if (el.dataset.act !== 'inp' || !S.current) return;
    const s = curSet(el);
    if (el.dataset.f === 'w') s.w = Math.min(MAXW, parseW(el.value)); else s.r = clamp(parseInt(el.value, 10) || 0, 0, MAXR);
    save();
  }
  // A backup file can come from anywhere: the app never writes text with < > " or `, and
  // every exercise id must be a real one. Anything else is rejected so it can't turn into markup.
  function safeBackup(d) {
    const bad = s => /[<>"`]/.test(s);
    const walk = (v, key, depth) => {
      if (depth > 12) return false;
      if (typeof v === 'string') return !bad(v) && (key !== 'exId' || !!EX[v]);
      if (typeof v === 'number') return Number.isFinite(v);
      if (v === null || typeof v === 'boolean') return true;
      if (typeof v !== 'object') return false;
      return Object.keys(v).every(k => !bad(k) && walk(v[k], k, depth + 1));
    };
    return walk(d, '', 0) && Object.keys(d.progress || {}).every(id => !!EX[id]);
  }
  function onChange(ev) {
    const el = ev.target;
    if (el.dataset.act === 'inp') { render(); return; } // refresh the "Log set" button text after typing
    if (el.dataset.act === 'sel') { ui.sel = el.value; render(); }
    if (el.dataset.act === 'import' && el.files[0]) {
      const rd = new FileReader();
      rd.onload = () => {
        try {
          const d = JSON.parse(rd.result);
          if (!d || d.v !== 1 || !Array.isArray(d.history) || !d.program || !safeBackup(d)) throw new Error('bad');
          S = d; save(); tab = 'today'; render();
        } catch (e) { alert('That file is not a Steady backup.'); }
      };
      rd.readAsText(el.files[0]);
    }
  }

  if (typeof window.addEventListener === 'function') { window.addEventListener('pagehide', stopSpeech); window.addEventListener('beforeunload', stopSpeech); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopSpeech(); });
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  render();
})();
