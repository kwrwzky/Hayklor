// Runs the REAL app (www/index.html + app.css + app.js) in jsdom with a fake clock and persistent-storage emulation.
// usage: node suite.js [path-to-www-folder]
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const WWW = process.argv[2] || path.join(__dirname, '..', 'www');
const HOUR = 3600e3, MIN = 60e3, DAY = 24 * HOUR;

let appJs = fs.readFileSync(path.join(WWW, 'app.js'), 'utf8');
const localeJs=fs.readFileSync(path.join(WWW,'locales/ar.js'),'utf8');
const languageJs=fs.readFileSync(path.join(WWW,'language.js'),'utf8').replace('document.head.appendChild(script);',()=>localeJs+'\nscript.onload();');
const css = fs.readFileSync(path.join(WWW, 'app.css'), 'utf8');
const marker = "init().catch(function(e){ console.error('init failed', e); });\n})();";
if (!appJs.includes(marker)) throw new Error('hook marker not found');
appJs = appJs.replace(marker, `init().catch(function(e){ console.error('init failed', e); });
  window.__T = {
    archiveTask,unarchive,settlement,showTask,historyRows,historyOf,completedReports,showReport,flushSave,ROLLBACK,timeText,
    get state(){ return state; }, set state(v){ state = v; },
    checkCycleAdvance, checkDailyAdvance, closeDailyWindows, applyCycleDecayAndClose, beginCycle, catchUpNow,
    logFixed, undoFixed, logGroup, undoGroup, logDailyEntry, undoDailyEntry, logFree, undoFree,
    addFront, renameFront, setFrontTick, deleteFront, setFrontCluster, addCategory, deleteCategory, addFixed, removeFixed,
    addGroup, deleteGroup, addGroupMember, removeGroupMember, setMemberCompanion, moveMember, SKIP_TURN,
    stumble, resumeNow, paused, undoReturn, nextOccurrence, currentRatio, incompleteObligations, dailyTotals, addDaily, removeDailyEntry, setDailySegments,
    guardAvailable, guardEffective, cycleRemainingMs, dailyRemainingMs, serializeState, parseBackupText, importBackupText,
    reconcileSchema, makeFreshState, renderAll, renderRoadmap, startTour, endTour, showTourStep, setView,
    get currentView(){ return currentView; }, get tourActive(){ return tourActive; }, get tourIndex(){ return tourIndex; },
    TOUR_STEPS, THEMES, forceNextCycle, restartNow, applyCustomStartTime, syncReminders,
    pct, assignmentFor, STORAGE_KEY, RECOVERY_KEY, openNoteEditor, esc, exportBackup, importBackupPicker
  };
})();`);
let html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8')
  .replace('<link rel="stylesheet" href="app.css">', () => '<style>' + css + '</style>')
  .replace('<script src="language.js"></script>',()=>'<script>'+languageJs+'</script>')
  .replace('<script src="app.js"></script>', () => '<script>' + appJs + '</script>');

// ---------- tiny test framework ----------
const results = []; let current = '';
function ok(cond, msg) { results.push({ group: current, pass: !!cond, msg }); if (!cond) console.log('   ✗ FAIL:', msg); }
function eq(a, b, msg) { const p = JSON.stringify(a) === JSON.stringify(b); ok(p, p ? msg : `${msg}  (got ${JSON.stringify(a)}, expected ${JSON.stringify(b)})`); }
function near(a, b, msg, eps = 1e-6) { ok(Math.abs(a - b) < eps, `${msg}  (got ${a}, expected ${b})`); }
async function group(name, fn) { current = name; const before = results.length; try { await fn(); } catch (e) { ok(false, 'EXCEPTION: ' + (e && e.stack || e)); } const r = results.slice(before); console.log(`${r.every(x => x.pass) ? '✔' : '✘'} ${name}  (${r.filter(x => x.pass).length}/${r.length})`); }

// ---------- boot helper with fake clock + storage (+ optional fake Android bridge) ----------
async function boot(opts = {}) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(String(e.message || e)));
  vc.on('error', (...a) => { if (!opts.allowConsoleErrors) errors.push('console.error: ' + a.map(String).join(' ').slice(0, 160)); });
  let clock = null;
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://localhost/', virtualConsole: vc,
    beforeParse(w) {
      w.localStorage.setItem('hayklor.language.v1','ar');
      if (opts.ua) Object.defineProperty(w.navigator, 'userAgent', { value: opts.ua, configurable: true });
      if (opts.ls) Object.keys(opts.ls).forEach(k => w.localStorage.setItem(k, opts.ls[k]));
      if (opts.tour !== true) w.localStorage.setItem('life-os-onboarding-done-v1', '1');
      if (opts.native) w.HayclorNative = opts.native;
      const RealDate = w.Date; let offset = opts.offset || 0;
      class FakeDate extends RealDate {
        constructor(...a) { if (a.length === 0) super(RealDate.now() + offset); else super(...a); }
        static now() { return RealDate.now() + offset; }
      }
      w.Date = FakeDate;
      clock = { advance: ms => { offset += ms; }, set: ms => { offset = ms; }, get offset() { return offset; } };
      w.__clock = clock;
      w.alert = () => {}; w.scrollTo = () => {}; w.Element.prototype.scrollIntoView = function () {};
      w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {} }));
    }
  });
  await new Promise(r => setTimeout(r, 90));
  const w = dom.window;
  return { dom, w, T: w.__T, errors, clock, doc: w.document, ls: w.localStorage, now: () => w.Date.now() };
}
function fakeNative() {
  const calls = [];
  const rec = (name) => (...a) => { calls.push([name, ...a]); };
  return { calls, perm: 'prompt',
    haptic: rec('haptic'), setBars: rec('setBars'), saveFile: rec('saveFile'), openFile: rec('openFile'), share: rec('share'),
    schedule: rec('schedule'), cancel: rec('cancel'), requestNotifPermission: rec('requestNotifPermission'),
    notifPermission() { return this.perm; }, version() { return 'test'; } };
}
const snapshotLS = (b) => { const o = {}; for (let i = 0; i < b.ls.length; i++) { const k = b.ls.key(i); o[k] = b.ls.getItem(k); } return o; };
const clickModal = (b, label) => { const btn = [...b.doc.querySelectorAll('.modal-btn')].find(x => x.textContent.trim() === label); if (!btn) return false; btn.click(); return true; };
const flush = () => new Promise(r => setTimeout(r, 15));
const stats = (T, ids) => ids.reduce((o, k) => (o[k] = +T.state.stats[k].toFixed(6), o), {});
const ALL = ['task1','task2','task3','task4','task5','task6','task7','task8','task9','task10','task11','task12','task13'];
const fill = (T, v = 100) => ALL.forEach(k => T.state.stats[k] = v);

(async () => {
  await group('00 boot: no runtime errors, model constants', async () => {
    const b = await boot();
    eq(b.errors, [], 'no jsdom/console errors on boot');
    eq(b.T.THEMES.map(t => t.id), ['neon-deco','gilded','phosphor','synthwave','glacier','crimson','amber','acid','cobalt','royal','ink','rose','emerald','bordeaux','sapphire'], 'fifteen curated themes');
    ok(/\.dial-stage\{[^}]*overflow:clip[^}]*contain:paint/.test(css), 'dial clips its spinning layers (they can never widen the page)');
    ok(/html\{[^}]*overflow-x:clip/.test(css) && /body\{[^}]*overflow-x:clip/.test(css), 'page locked to screen width without breaking the sticky top bar');
    ok(/--dial-size:\s*\d+px/.test(b.doc.documentElement.getAttribute('style') || ''), 'screen-fit algorithm sized the dial');
    ok(/user-scalable=no/.test(html), 'no zoom: the app never behaves like a web page');
    eq([b.doc.getElementById('brand-name').textContent, b.doc.getElementById('about-name').textContent, b.doc.title], ['Hayklor', 'Hayklor', 'Hayklor'], 'app name is Hayklor everywhere');
    ok(/^V2\.3\.0 · /.test(b.doc.getElementById('about-ver').textContent), 'version V2.3.0');
    ok(b.doc.querySelector('.signature').textContent === 'Kwrwzky' && /Kwrwzky/.test(b.doc.querySelector('.copyright').textContent), 'owner signature + copyright');
    ok(b.doc.querySelector('#about-panel img.crest[src="brand/hayklor-icon-512.png"]') && b.doc.querySelector('img.brand-mark[src="brand/hayklor-icon-128.png"]') && b.doc.querySelector('#boot img.b-icon, #boot-name'), 'Hayklor icon in about, top bar and boot');
    ok(!/NYXORA|Nyxora|brand-tag/.test(html), 'no preview name / tag left');
    eq(b.doc.querySelectorAll('#tabbar .tab-btn').length, 3, 'three tabs (settings tab removed)');
    ok(!b.doc.getElementById('settings-view'), 'no settings section left');
    eq(Object.keys(b.T.state.fronts).length, 13, '13 seed fronts');
    eq(b.T.state.version, 2, 'state version stays 2');
    eq(b.T.STORAGE_KEY, 'life-os-state-v1', 'storage key unchanged (old backups / data stay compatible)');
    eq(Object.keys(b.T.state.currentAssignment.groups).sort(), ['alt','muscle','rot'], 'three seed groups');
    ok(b.T.state.dailyWindowStartISO === b.T.state.cycleStartISO, 'fresh install: daily window starts with the cycle');
    ok(!/\bconfirm\(|\balert\(|\bprompt\(/.test(appJs.replace(/\/\/.*$/gm, '')), 'no window.confirm/alert/prompt in the code');
    eq(b.T.state.displaySettings, { theme:'neon-deco', zoom:1, weight:500, glow:'neon' }, 'new display settings shape');
    ok(b.doc.getElementById('reminder-settings').hidden, 'reminders panel hidden outside the Android app');
    ok(b.doc.querySelectorAll('#dial line').length > 100 && b.doc.querySelector('#dial .d-arc'), 'dial built (rays, ticks, arc)');
    b.dom.window.close();
  });

  await group('01 ITEM 3 — daily windows reset on the cycle clock (48:00 and 24:00 of the countdown)', async () => {
    const b = await boot(); const T = b.T, s = T.state;
    s.stats.task11 = 10; s.stats.task12 = 10; s.stats.task13 = 10;
    T.logDailyEntry('task11', 0); T.logDailyEntry('task13', 0); T.logDailyEntry('task13', 1);
    near(s.stats.task11, 11, 'task11 grew on log'); near(s.stats.task13, 12, 'task13 grew twice');
    b.clock.advance(23 * HOUR + 59 * MIN); T.catchUpNow();
    eq(s.dailyFlags.task13, [true, true, false, false, false], '23:59 in: marks untouched');
    near(s.stats.task12, 10, 'no deduction before the 24h mark');
    b.clock.advance(2 * MIN); T.catchUpNow();
    eq(s.dailyFlags.task13, [false, false, false, false, false], 'after 24:00: every mark cleared');
    near(s.stats.task11, 11, 'task11 (done) keeps its credit, no deduction');
    near(s.stats.task12, 9, 'task12 (not done) lost one tick');
    near(s.stats.task13, 9, 'task13: 3 of 5 segments missed -> 12-3');
    const win = Date.parse(s.dailyWindowStartISO), cs = Date.parse(s.cycleStartISO);
    eq((win - cs) / HOUR, 24, 'new window begins exactly 24h after cycle start (countdown 24:00:00)');
    ok(b.doc.getElementById('daily-countdown').textContent.startsWith('23:5'), 'daily countdown shows ~23:5x');
    T.logDailyEntry('task12', 0); near(s.stats.task12, 10, 'can log again in the new window (+1)');
    b.clock.advance(23 * HOUR); T.catchUpNow();               // total ~ 48h-ish: cross cycle boundary
    b.clock.advance(1 * HOUR); T.catchUpNow();
    eq(s.cycleNumber, 2, 'cycle rolled over at 48h');
    eq((Date.parse(s.dailyWindowStartISO) - Date.parse(s.cycleStartISO)) / HOUR, 0, 'daily window and cycle turn over together at 48:00');
    near(s.stats.task12, 10 - 0, 'task12 was logged in window 2 -> no deduction when it closed');
    eq(b.errors, [], 'no errors'); b.dom.window.close();
  });

  await group('02 ITEM 3 — retroactive deduction when the app stays closed (24h, 48h, many cycles)', async () => {
    // reference: always-open app ticking every 30 min; candidate: closed, one catch-up at the end
    for (const delta of [25 * HOUR, 49 * HOUR, 50 * HOUR + 30 * MIN, 5 * 48 * HOUR + 7 * HOUR, 20 * DAY]) {
      const A = await boot(), B = await boot({ ls: null });
      A.T.state.cycleStartISO = new Date(A.now()).toISOString(); A.T.state.dailyWindowStartISO = A.T.state.cycleStartISO;
      fill(A.T, 700); A.T.state.stats.task11 = 40; A.T.state.stats.task12 = 40; A.T.state.stats.task13 = 40;
      A.T.logFixed('task1'); A.T.logDailyEntry('task13', 0); A.T.logDailyEntry('task11', 0);
      const raw = JSON.stringify(A.T.state);                      // identical starting point for both pages
      B.T.state = B.T.reconcileSchema(JSON.parse(raw));
      B.clock.set(A.clock.offset);
      const steps = Math.ceil(delta / (30 * MIN));
      for (let i = 0; i < steps; i++) { A.clock.advance(Math.min(30 * MIN, delta - i * 30 * MIN)); A.T.catchUpNow(); }
      B.clock.advance(delta); B.T.catchUpNow();
      const strip = s => ({ n: s.cycleNumber, st: s.stats, h: s.cycleHistory, cs: s.cycleStartISO, ws: s.dailyWindowStartISO, df: s.dailyFlags });
      const a = strip(A.T.state), bb = strip(B.T.state);
      // start timestamps differ by the boot offset between the two pages (a few ms) -> compare relative
      const rel = (x) => Math.round((Date.parse(x.ws) - Date.parse(x.cs)) / MIN);
      eq(a.n, bb.n, `Δ=${(delta / HOUR).toFixed(1)}h: same cycle number`);
      eq(a.h, bb.h, `Δ=${(delta / HOUR).toFixed(1)}h: same history`);
      eq(Object.keys(a.st).map(k => [k, +a.st[k].toFixed(6)]), Object.keys(bb.st).map(k => [k, +bb.st[k].toFixed(6)]), `Δ=${(delta / HOUR).toFixed(1)}h: identical stats whether the app stayed open or was closed`);
      eq(a.df, bb.df, `Δ=${(delta / HOUR).toFixed(1)}h: identical daily marks`);
      eq(rel(a), rel(bb), `Δ=${(delta / HOUR).toFixed(1)}h: window/cycle alignment identical`);
      A.dom.window.close(); B.dom.window.close();
    }
  });

  await group('03 ITEM 3 — exact retroactive numbers', async () => {
    const b = await boot(); const T = b.T, s = T.state;
    ['task11','task12','task13'].forEach(k => s.stats[k] = 100);
    T.logDailyEntry('task13', 0);
    b.clock.advance(3 * DAY + 1 * HOUR);   // 3 full windows + 1h
    T.catchUpNow();
    // 3 windows closed: window#1 real marks (task13: 4 missed) + 2 untouched windows (5 each); task11/12: 3 each
    near(s.stats.task11, 97, 'single-segment daily front: -1 per missed window (3)');
    near(s.stats.task13, 101 - 4 - 10, 'multi-segment front: 4 + 5 + 5 missed segments after +1 credit');
    eq(s.cycleNumber, 2, '72h later: cycle #2 started once');
    eq(s.cycleHistory.length, 1, 'one cycle closed');
    b.dom.window.close();
  });

  // =====================================================================================================
  await group('04 ITEM 1 — only fronts that are in the cycle can decay (deterministic)', async () => {
    const b = await boot(); const T = b.T, s = T.state;
    fill(T, 500);
    const before = { ...s.stats };
    b.clock.advance(48 * HOUR + MIN); T.catchUpNow();
    const changed = ALL.filter(k => Math.abs(s.stats[k] - before[k]) > 1e-9 && !['task11','task12','task13'].includes(k));
    eq(changed.sort(), ['task1','task10','task2','task4','task7'], 'cycle #1 close: only fixed + active members + companion lost a tick');
    ['task3','task5','task6','task8','task9'].forEach(k => near(s.stats[k], 500, `inactive ${k} untouched`));
    // five cycles with nothing logged
    b.clock.advance(4 * 48 * HOUR); T.catchUpNow();
    eq(s.cycleNumber, 6, 'six cycles reached');
    const d = k => +(500 - s.stats[k]).toFixed(6);
    eq([d('task1'), d('task2'), d('task3')], [5, 3, 2], 'five closes: fixed -5, alt group alternates (task2 turns 1,3,5 / task3 turns 2,4)');
    eq([d('task4'), d('task5'), d('task6')], [2, 2, 1], 'rot group: each member lost exactly its own turns (4: cycles 1,4 · 5: 2,5 · 6: 3)');
    eq([d('task7'), d('task8'), d('task9'), d('task10')], [2, 2, 1, 5], 'muscle group members only for their own turns; companion every cycle');
    b.dom.window.close();
  });

  await group('05 ITEM 1 — randomised schedule edits never make an out-of-cycle front decay', async () => {
    const b = await boot(); const T = b.T; let seed = 12345;
    const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    let violations = 0, closes = 0;
    for (let step = 0; step < 400; step++) {
      const s = T.state; const ids = Object.keys(s.fronts); const op = rnd(14);
      const pick = () => ids[rnd(ids.length)];
      if (op === 0) T.addFixed(pick());
      else if (op === 1 && s.schedule.fixed.length) T.removeFixed(s.schedule.fixed[rnd(s.schedule.fixed.length)]);
      else if (op === 2) T.addGroup('g' + step);
      else if (op === 3 && s.schedule.groups.length) T.deleteGroup(s.schedule.groups[rnd(s.schedule.groups.length)].id);
      else if (op === 4 && s.schedule.groups.length) T.addGroupMember(s.schedule.groups[rnd(s.schedule.groups.length)].id, pick());
      else if (op === 5 && s.schedule.groups.length) { const g = s.schedule.groups[rnd(s.schedule.groups.length)]; if (g.members.length) T.removeGroupMember(g.id, g.members[0]); }
      else if (op === 6 && s.schedule.groups.length) {const g=s.schedule.groups[rnd(s.schedule.groups.length)]; T.setMemberCompanion(g.id,g.members[0],rnd(3) ? pick() : null);}
      else if (op === 7 && ids.length > 4) T.deleteFront(pick());
      else if (op === 8) T.addFront('n' + step, 'social', 0.1);
      else if (op === 9) { const a = s.currentAssignment.fixed; if (a.length) T.logFixed(a[rnd(a.length)]); }
      else if (op === 10) { const g = Object.keys(s.currentAssignment.groups); if (g.length) T.logGroup(g[rnd(g.length)]); }
      else if (op === 11) { const g = Object.keys(s.currentAssignment.groups); if (g.length) T.undoGroup(g[rnd(g.length)]); }
      else if (op === 12 || op === 13) {
        // close the cycle and verify, independently, who may lose a tick
        Object.keys(s.stats).forEach(k => s.stats[k] = Math.min(s.stats[k] + 50, 100 / s.fronts[k].tickRate));
        const a = JSON.parse(JSON.stringify(s.currentAssignment)), f = JSON.parse(JSON.stringify(s.cycleFlags));
        const pre = JSON.parse(JSON.stringify(s.stats)); const live = new Set(Object.keys(s.fronts));
        const mayDecay = new Set();
        a.fixed.forEach(id => { if (!f.fixed[id]) mayDecay.add(id); });
        Object.keys(a.groups).forEach(gid => { if (!f.groups[gid]) { mayDecay.add(a.groups[gid]); if (a.companions[gid]) mayDecay.add(a.companions[gid]); } });
        T.applyCycleDecayAndClose(); T.beginCycle(s.cycleNumber + 1, T.state.cycleStartISO ? Date.parse(T.state.cycleStartISO) + 48 * HOUR : Date.now());
        closes++;
        live.forEach(id => { if (Math.abs(s.stats[id] - pre[id]) > 1e-9 && !mayDecay.has(id)) { violations++; console.log('   violation', id); } });
      }
    }
    ok(closes > 40, `exercised ${closes} cycle closes`); eq(violations, 0, 'zero decays outside the cycle snapshot over 400 random operations');
    b.dom.window.close();
  });

  await group('06 ITEM 1 — companion / group edits mid-cycle cannot touch other fronts', async () => {
    const b = await boot(); const T = b.T, s = T.state; fill(T, 500);
    T.setMemberCompanion('muscle', 'task8', 'task3');                 // task3 is inactive: mid-cycle edit -> next cycle only
    T.setMemberCompanion('alt', 'task3', 'task6');
    b.clock.advance(48 * HOUR + MIN); T.catchUpNow();
    near(s.stats.task3, 500, 'new companion of muscle (task3) untouched at close of cycle #1');
    near(s.stats.task6, 500, 'new companion of alt (task6) untouched at close of cycle #1');
    near(s.stats.task10, 499, 'old companion (snapshot) still decays for the cycle it belonged to');
    T.logGroup('muscle');                                   // cycle #2 snapshot has the NEW companion task3
    near(s.stats.task3, 501, 'cycle #2: new companion grows with the group');
    T.setMemberCompanion('muscle', 'task8', 'task9');                 // change again mid-cycle
    T.undoGroup('muscle');
    near(s.stats.task3, 500, 'undo reverses the companion that was actually credited (task3), not the live setting');
    near(s.stats.task9, 500, 'edited companion (task9) not touched by the undo');
    b.dom.window.close();
  });

  await group('07 ITEM 1 — deleting what the running cycle uses (front / group / companion)', async () => {
    const b = await boot(); const T = b.T, s = T.state; fill(T, 500);
    T.deleteGroup('rot');                                   // group deleted mid-cycle: current cycle keeps its snapshot
    ok(s.currentAssignment.groups.rot === 'task4', 'running cycle still owes the deleted group (future-only rule)');
    T.logGroup('rot'); near(s.stats.task4, 501, 'it can still be logged');
    T.undoGroup('rot'); near(s.stats.task4, 500, '…and undone');
    T.deleteFront('task1');                                 // deleting a fixed front removes the obligation at once
    eq(s.currentAssignment.fixed, [], 'deleted fixed front leaves the running assignment');
    T.deleteFront('task7');                                 // active member of muscle
    ok(!('muscle' in s.currentAssignment.groups), 'deleted active member removes that group slot for this cycle');
    T.logGroup('alt');
    ['task2'].forEach(k => ok(s.cycleFlags.groups.alt === true, 'alt logged'));
    T.applyCycleDecayAndClose();
    eq(s.cycleHistory[s.cycleHistory.length - 1].ratio, 0.5, 'ratio = 1 of 2 remaining obligations (rot group slot + alt)'); // rot unlogged(undone), alt logged
    near(s.stats.task4, 499, 'rot active member decayed (still owed)');
    near(s.stats.task10, 500, 'companion of a deleted slot does not decay');
    // a free target that is deleted
    const s2 = T.state; T.logFree('task9'); T.deleteFront('task9');
    ok(s2.cycleFlags.free === false && s2.freeTarget === null, 'deleted free target frees the free slot');
    b.dom.window.close();
  });

  // =====================================================================================================
  await group('08 ITEM 4 — early-start guard: availability, lock, effect', async () => {
    const b = await boot(); const T = b.T, s = T.state; fill(T, 500);
    const guard = b.doc.getElementById('early-start-guard-btn');
    ok(guard && !guard.disabled && guard.classList.contains('on'), 'guard shown ON by default and enabled at the start of a cycle');
    eq(s.prefs.earlyStartGuard, true, 'default preference is on');
    // toggle off / on
    guard.click(); eq(s.prefs.earlyStartGuard, false, 'tap turns it off'); ok(!guard.classList.contains('on'), 'visual state off');
    guard.click(); eq(s.prefs.earlyStartGuard, true, 'tap turns it on again');
    // effect with guard ON, >6h left
    const nextN = s.cycleNumber + 1; T.forceNextCycle(); await flush();
    ok(clickModal(b, 'بدء الدورة القادمة'), 'confirm dialog appears and can be accepted');
    await flush();
    eq(s.cycleNumber, nextN, 'cycle advanced'); ['task1','task2','task4','task7','task10'].forEach(k => near(s.stats[k], 500, `guard ON: ${k} not deducted`));
    eq(s.cycleHistory.length, 1, 'cycle still recorded in history');
    ok(Math.abs(Date.parse(s.cycleStartISO) - b.now()) < 2000, 'new cycle starts now');
    ok(Math.abs(Date.parse(s.dailyWindowStartISO) - b.now()) < 2000, 'daily window re-anchored to the new cycle');
    // guard OFF -> normal penalty
    guard.click(); eq(s.prefs.earlyStartGuard, false, 'guard off');
    fill(T, 500); T.forceNextCycle(); await flush(); clickModal(b, 'بدء الدورة القادمة'); await flush();
    near(s.stats.task1, 499, 'guard OFF: unlogged fixed front deducted as a normal rollover');
    // lock inside the last 6 hours while something is unfinished
    s.prefs.earlyStartGuard = true;
    b.clock.advance(43 * HOUR); T.catchUpNow();             // 5h left
    ok(T.cycleRemainingMs() < 6 * HOUR, 'less than 6h left');
    eq(T.guardAvailable(), false, 'not available with <6h left and obligations open');
    ok(guard.disabled, 'button is locked (disabled)'); eq(b.doc.getElementById('toast').className.includes('warn') && b.doc.getElementById('toast').textContent.includes('6'), false, 'no message explains the lock');
    eq(T.guardEffective(), false, 'effective guard is off');
    const n6 = s.cycleNumber; fill(T, 500);
    T.forceNextCycle(); await flush(); clickModal(b, 'بدء الدورة القادمة'); await flush();
    eq(s.cycleNumber, n6 + 1, 'early start still works'); near(s.stats.task1, 499, '…but with the normal deduction (guard locked)');
    // all obligations done -> nothing to protect -> unlocked
    b.clock.advance(43 * HOUR); T.catchUpNow();
    Object.keys(s.currentAssignment.groups).forEach(g => T.logGroup(g)); s.currentAssignment.fixed.forEach(f => T.logFixed(f));
    eq(T.guardAvailable(), true, '<6h left but everything is done -> available again');
    // exactly 6:00:00 counts as "reached" -> locked ; just above -> open
    b.clock.advance(-43 * HOUR); T.catchUpNow();
    b.dom.window.close();
  });

  await group('09 ITEM 4 — boundary exactness and stale-dialog protection', async () => {
    const b = await boot(); const T = b.T, s = T.state;
    s.cycleStartISO = new Date(b.now() - (42 * HOUR) + 5000).toISOString(); s.dailyWindowStartISO = s.cycleStartISO; // ~6h00m05s left
    ok(T.guardAvailable(), 'just over 6h left -> available');
    s.cycleStartISO = new Date(b.now() - 42 * HOUR).toISOString(); s.dailyWindowStartISO = new Date(b.now() - 18 * HOUR).toISOString();
    eq(T.cycleRemainingMs() <= 6 * HOUR, true, 'exactly 6:00:00 left');
    eq(T.guardAvailable(), false, 'exactly 6:00:00 counts as reached -> locked');
    // dialog opened while available, becomes unavailable before confirming
    s.cycleStartISO = new Date(b.now() - (42 * HOUR) + 3000).toISOString(); s.dailyWindowStartISO = s.cycleStartISO;
    fillAll(T);
    T.forceNextCycle(); await flush();
    b.clock.advance(10 * 1000);                               // window passes the 6h mark while dialog is open
    const n = s.cycleNumber; clickModal(b, 'بدء الدورة القادمة'); await flush();
    eq(s.cycleNumber, n, 'stale "no deduction" promise is NOT executed');
    ok(b.doc.getElementById('toast').textContent.length > 0, 'user is told to retry (no reason given)');
    b.dom.window.close();
    function fillAll(T) { ALL.forEach(k => T.state.stats[k] = 100); }
  });

  // =====================================================================================================
  await group('10 ITEM 2 — daily orbs: one interaction language', async () => {
    const b = await boot(); const T = b.T, d = b.doc;
    const rows = [...d.querySelectorAll('#daily-grid .drow')], orbs = [...d.querySelectorAll('#daily-grid .orb')];
    eq([rows.length, orbs.length], [3, 7], 'three daily rows, seven orbs (1 + 1 + 5)');
    ok(orbs.every(x => x.querySelector('.mark') && !x.classList.contains('done') && x.getAttribute('aria-pressed') === 'false'), 'untouched orbs: hidden mark, not pressed');
    const cs = (el) => b.w.getComputedStyle(el);
    if (cs(orbs[0].querySelector('.mark')).opacity !== '') ok(cs(orbs[0].querySelector('.mark')).opacity === '0', 'untouched check mark invisible');
    orbs[0].click(); orbs[0].click();
    eq(T.state.dailyFlags.task11[0],0.5,'pair leaves a half mark');
    const half=d.querySelector('#daily-grid .orb'); half.click(); half.click();
    const o0 = d.querySelectorAll('#daily-grid .orb')[0];
    ok(o0.classList.contains('done') && o0.classList.contains('just') && o0.getAttribute('aria-pressed') === 'true', 'tap: done + ignition (pop + ripple) + aria-pressed');
    eq(d.querySelectorAll('#daily-grid .dcount b')[0].textContent, '1', 'counter shows 1/1');
    b.clock.advance(1000);
    for(let i=0;i<4;i++) d.querySelectorAll('#daily-grid .orb')[4].click();
    const g = d.querySelectorAll('#daily-grid .orb');
    ok(g[4].classList.contains('done') && g[4].classList.contains('just'), 'segment orb ignites');
    ok(!g[0].classList.contains('just'), 'previous ignition not replayed');
    T.renderAll(); ok(!d.querySelector('.orb.just'), 'ignition is one-shot');
    b.clock.advance(1000); d.querySelector('#daily-grid .orb-back').click();
    eq(T.state.dailyFlags.task11[0],0.5,'first undo restores a half');
    d.querySelector('#daily-grid .orb-back').click();
    ok(!d.querySelectorAll('#daily-grid .orb')[0].classList.contains('done'), 'second undo removes the first half');
    eq(b.errors, [], 'no errors'); b.dom.window.close();
  });

  await group('11 double-tap / rapid taps + snackbar undo', async () => {
    const b = await boot(); const T = b.T, s = T.state, d = b.doc; fill(T, 100);
    const log=()=>d.querySelector('#active-grid .log-btn').click();
    log(); eq(s.cycleFlags.fixed.task1,false,'one tap ignored');
    log(); eq(s.cycleFlags.fixed.task1,0.5,'pair logs a half');
    ok(/سُجِّل/.test(d.querySelector('#toast .sb-msg').textContent) && !d.querySelector('#toast .sb-action').hidden, 'snackbar includes undo');
    log(); log(); eq(s.cycleFlags.fixed.task1,true,'two pairs complete');
    d.querySelector('#toast .sb-action').click();
    eq(s.cycleFlags.fixed.task1,0.5,'snackbar undoes only the second pair');
    d.querySelector('#toast .sb-action').click(); eq(s.cycleFlags.fixed.task1,0.5,'stale undo harmless');
    d.querySelector('#active-grid .undo-link').click(); eq(s.cycleFlags.fixed.task1,false,'second undo clears');
    near(s.stats.task1,100,'ticks back to start');
    const before = s.totalLogged;
    const orb = () => d.querySelectorAll('#daily-grid .orb')[2];
    orb().click(); for (let i = 0; i < 4; i++) orb().click();
    eq(s.totalLogged, before + 1, 'five rapid taps on one orb = one completion');
    T.logFixed('task1'); T.logFixed('task1'); eq(s.totalLogged, before + 2, 'logging the same obligation twice counts once');
    eq(b.errors, [], 'no errors'); b.dom.window.close();
  });

  await group('12 undo is exact (ceiling, partial ceiling, companion)', async () => {
    const b = await boot(); const T = b.T, s = T.state;
    const max = 100 / s.fronts.task1.tickRate; s.stats.task1 = max;
    T.logFixed('task1'); T.undoFixed('task1'); near(s.stats.task1, max, 'at 100%: log + undo changes nothing');
    s.fronts.task4.tickRate = 0.12; const m4 = 100 / 0.12; s.stats.task4 = 833;   // non-integer ceiling 833.333…
    T.logGroup('rot'); near(s.stats.task4, m4, 'partial gain clamps at the ceiling'); T.undoGroup('rot'); near(s.stats.task4, 833, 'undo returns exactly what was gained');
    s.stats.task7 = 10; s.stats.task10 = 100 / 0.05; T.logGroup('muscle'); near(s.stats.task7, 11, 'member +1'); near(s.stats.task10, 100 / 0.05, 'companion at ceiling gains nothing');
    T.undoGroup('muscle'); near(s.stats.task7, 10, 'member back'); near(s.stats.task10, 100 / 0.05, 'companion not drained by the undo');
    // daily at ceiling
    s.stats.task11 = 100 / 0.03; T.logDailyEntry('task11', 0); T.undoDailyEntry('task11', 0); near(s.stats.task11, 100 / 0.03, 'daily at ceiling: log+undo neutral');
    // free
    s.stats.task5 = 100 / 0.12; T.logFree('task5'); T.undoFree(); near(s.stats.task5, 100 / 0.12, 'free at ceiling: neutral');
    // counters never negative
    s.totalLogged = 0; T.undoFixed('task1'); ok(s.totalLogged >= 0, 'counter never negative');
    b.dom.window.close();
  });

  // =====================================================================================================
  await group('13 management: rename / delete / category / tickRate', async () => {
    const b = await boot(); const T = b.T, s = T.state, d = b.doc;
    T.renameFront('task1', '   <b>اسم</b>   طويل جدًا ' + 'x'.repeat(100));
    ok(s.fronts.task1.name.length <= 60 && !/\s\s/.test(s.fronts.task1.name), 'rename trims, collapses spaces and caps length');
    T.renameFront('task1', '   '); ok(s.fronts.task1.name.length > 0, 'empty rename keeps the old name');
    ok(!d.querySelector('#active-grid b') && !d.querySelector('#clusters b') && !d.querySelector('#mgmt-fronts-list b') && !d.querySelector('#roadmap b'), 'markup in a name is shown as text everywhere');
    T.renameFront('task1', '<img src=x onerror=alert(1)>');
    ok(!d.querySelector('img:not(.brand-mark):not(.crest):not(.b-icon)'), 'no <img> injected anywhere (active, clusters, mgmt, roadmap, notes) — only the app icon images exist');
    T.deleteCategory('social'); T.addFront('جديدة', 'social', 0.1);
    const ids = Object.keys(s.fronts), last = s.fronts[ids[ids.length - 1]];
    eq(last.cluster, 'uncategorized', 'new front falls back to "uncategorized" when its category was deleted');
    ok(d.getElementById('clusters').textContent.includes('جديدة'), 'and is visible in the stats panel at once');
    // tickRate
    const before = s.stats.task1; ok(!T.setFrontTick('task1', 'abc') && !T.setFrontTick('task1', -1) && !T.setFrontTick('task1', 0), 'invalid tick rates are refused');
    near(s.stats.task1, before, 'refused tick rate does not change progress');
    s.stats.task2 = 100 / 0.08;   // 100%
    T.setFrontTick('task2', 1);   // ceiling shrinks to 100 ticks
    near(s.stats.task2, 100, 'ticks above the new ceiling are cut back');
    near(T.pct('task2'), 100, 'still 100%');
    T.setFrontTick('task2', 9999); near(s.fronts.task2.tickRate, 5, 'rate capped at 5');
    T.setFrontTick('task2', 0.0001); near(s.fronts.task2.tickRate, 0.01, 'rate floor 0.01');
    // UI input: invalid value is reverted, not silently replaced
    const row = [...d.querySelectorAll('#mgmt-fronts-list .mgmt-row')][2]; const tick = row.querySelector('input[type=number]');
    const keep = tick.value; tick.value = ''; tick.dispatchEvent(new b.w.Event('change'));
    eq(d.querySelectorAll('#mgmt-fronts-list .mgmt-row')[2].querySelector('input[type=number]').value === keep || tick.value === keep, true, 'cleared rate box reverts to the previous value');
    // delete front through the in-app dialog
    const delBtn = d.querySelectorAll('#mgmt-fronts-list .mgmt-x')[5];
    delBtn.click(); ok(d.querySelector('.modal-box'), 'delete asks in-app (no window.confirm)');
    clickModal(b, 'إلغاء'); await flush(); eq(Object.keys(s.fronts).length, ids.length, 'cancel keeps the front');
    d.querySelectorAll('#mgmt-fronts-list .mgmt-x')[5].click(); clickModal(b, 'حذف'); await flush();
    eq(Object.keys(s.fronts).length, ids.length - 1, 'confirm deletes it');
    eq(b.errors, [], 'no errors'); b.dom.window.close();
  });

  await group('14 roadmap: the running cycle card follows currentAssignment', async () => {
    const b = await boot(); const T = b.T, s = T.state, d = b.doc;
    const card0 = () => [...d.querySelectorAll('#roadmap .road-card')][0].textContent;
    s.schedule.groups[0].members.reverse(); T.renderRoadmap();
    ok(card0().includes('المهمة 2') && !card0().includes('المهمة 3'), 'card #0 shows what the running cycle is on (task2)');
    ok([...d.querySelectorAll('#roadmap .road-card')][1].textContent.includes('المهمة 2'), 'card #1 projected from the edited schedule');
    ok([...d.querySelectorAll('#active-grid .fcard-name')].map(e => e.textContent).join('|').includes('المهمة 2'), 'active cards agree with card #0');
    b.dom.window.close();
  });

  await group('15 backup: export -> import round trip, cancel, old/hostile files', async () => {
    const b = await boot(); const T = b.T, s = T.state;
    T.logFixed('task1'); T.addFront('X', 'cog', 0.2); s.notes.task1 = 'hello https://example.com';
    const json = T.serializeState(); const orig = JSON.parse(json);
    T.logGroup('alt'); T.deleteFront('task9');                  // diverge
    T.importBackupText(json); await flush();
    ok(d(b, '.modal-box'), 'restore asks first'); clickModal(b, 'استبدال'); await flush();
    const r = T.state;
    eq(r.stats, orig.stats, 'stats restored'); eq(r.schedule, orig.schedule, 'schedule restored'); eq(r.notes, orig.notes, 'notes restored');
    eq(r.cycleFlags.fixed, orig.cycleFlags.fixed, 'flags restored'); eq(Object.keys(r.fronts).length, Object.keys(orig.fronts).length, 'fronts restored');
    eq(r.currentAssignment, orig.currentAssignment, 'assignment incl. snapshots restored');
    // cancel keeps the live state (old code replaced it in memory before asking)
    const keep = JSON.stringify(T.state); T.importBackupText(json); await flush(); clickModal(b, 'إلغاء'); await flush();
    eq(JSON.stringify(T.state), keep, 'cancelling an import leaves the live state untouched');
    // v1 backup
    const v1 = JSON.stringify({ version: 1, cycleNumber: 9, cycleStartISO: new Date(b.now() - 5 * HOUR).toISOString(), totalLogged: 33, cycleHistory: [{ n: 8, ratio: 0.5 }], lastBackupISO: null });
    T.importBackupText(v1); await flush(); eq(T.state.cycleNumber, orig.cycleNumber, 'v1 not applied before confirmation'); clickModal(b, 'استبدال'); await flush();
    eq([T.state.cycleNumber, T.state.totalLogged, T.state.cycleHistory.length], [9, 33, 1], 'v1 backup migrated');
    ok(T.state.currentAssignment.companions && T.state.dailyWindowStartISO, 'migrated state has the new fields');
    // an old REV-3.0 export (no companions/labels/dailyWindowStartISO/prefs, has dailyDate)
    const old = { version: 2, cycleNumber: 7, cycleStartISO: new Date(b.now() - 30 * HOUR).toISOString(), dailyDate: '2026-09-01',
      fronts: JSON.parse(JSON.stringify(orig.fronts)), categories: orig.categories, schedule: orig.schedule,
      currentAssignment: { fixed: ['task1'], groups: { alt: 'task3', rot: 'task4', muscle: 'task8' } },
      cycleFlags: { fixed: { task1: true }, groups: {}, free: false }, freeTarget: null,
      dailyFlags: { task11: [true], task12: [false], task13: [true, true, false, false, false] },
      stats: orig.stats, totalLogged: 50, cycleHistory: [], lastBackupISO: null,
      displaySettings: { zoom: 1, weight: 500, clarity: 'normal', bgTheme: 'default', accent: 'phosphor' }, notes: {} };
    T.importBackupText(JSON.stringify(old)); await flush(); clickModal(b, 'استبدال'); await flush();
    const o = T.state;
    eq(o.currentAssignment.companions.muscle, 'task10', 'old save: companion snapshot taken from the live group once');
    eq(Object.keys(o).includes('dailyDate'), false, 'legacy dailyDate dropped');
    const woff = (Date.parse(o.dailyWindowStartISO) - Date.parse(o.cycleStartISO)) / HOUR; eq(woff, 24, 'old save at 30h of its cycle -> daily window begins at the 24h mark');
    eq(o.dailyFlags.task13, [true, true, false, false, false], 'old save: existing daily marks kept (no free reset, no double credit)');
    eq(o.prefs.earlyStartGuard, true, 'old save: preference defaults to on');
    // garbage
    const keep2 = JSON.stringify(T.state);
    for (const bad of ['', 'not json', '[]', '"x"', '{"version":3}', '{"version":2,"fronts":5}x', 'null']) { T.importBackupText(bad); await flush(); }
    ok(!b.doc.querySelector('.modal-box'), 'invalid files never reach the confirmation dialog');
    eq(JSON.stringify(T.state), keep2, 'invalid files never change state');
    // hostile but well-formed
    const host = { version: 2, fronts: { a: { name: '<img src=x onerror=alert(1)>', cluster: 5, tickRate: 'x' }, b: 7 }, categories: [{ id: 'c', name: '<b>c</b>', color: 'red;background:url(x)' }, null],
      schedule: { fixed: ['a', 'zzz', 'a'], groups: [{ id: 'g', label: '<i>L</i>', members: ['a', 'a', 'q'], companion: 'a' }, 5], daily: [{ frontId: 'a', segments: 999 }, { frontId: 'nope' }] },
      stats: { a: 'abc', ghost: 5 }, cycleNumber: -4, cycleStartISO: 'garbage', cycleHistory: [{ n: 1, ratio: 9 }, 'x'], notes: { a: 5, zzz: 'orphan' }, displaySettings: { zoom: 99, weight: 'x', clarity: 'bad', bgTheme: 'nope', accent: 5 } };
    T.importBackupText(JSON.stringify(host)); await flush(); clickModal(b, 'استبدال'); await flush();
    eq(JSON.stringify(T.state),keep2,'structurally invalid import rejected');
    ok(!b.doc.querySelector('.modal-box'),'invalid data never prompts for replacement');
    // Exercise legacy storage repair separately. This permissive path is not used for imports.
    const h = T.state = T.reconcileSchema(host);T.renderAll(true);
    eq([Object.keys(h.fronts), h.schedule.fixed, h.schedule.groups[0].members, h.schedule.groups[0].companion, h.schedule.daily.length, h.schedule.daily[0].segments], [['a'], ['a'], ['a'], null, 1, 10], 'hostile file normalised');
    ok(h.cycleNumber === 1 && isFinite(Date.parse(h.cycleStartISO)) && h.cycleHistory[0].ratio === 1 && !('zzz' in h.notes) && !('a' in h.notes), 'numbers/dates/history/notes repaired');
    eq([h.displaySettings.zoom, h.displaySettings.weight, h.displaySettings.theme, h.displaySettings.glow, 'clarity' in h.displaySettings], [1.5, 500, 'neon-deco', 'neon', false], 'display settings clamped to valid values (retired fields dropped)');
    ok(!b.doc.querySelector('img:not(.brand-mark):not(.crest):not(.b-icon)') && ![...b.doc.querySelectorAll('b,i')].some(e => e.textContent === 'c' || e.textContent === 'L'), 'nothing from the hostile file became markup');
    ok(b.doc.body.textContent.includes('<i>L</i>') || b.doc.body.innerHTML.includes('&lt;i&gt;L&lt;/i&gt;'), 'hostile markup is shown as plain text');
    ok(h.categories.every(c => /^(var\(--[a-z0-9-]+\)|#[0-9a-f]{3,8})$/i.test(c.color)), 'category colours restricted to theme tokens / hex');
    eq(b.errors, [], 'no errors'); b.dom.window.close();
    function d(b, sel) { return b.doc.querySelector(sel); }
  });

  await group('16 import that cannot be rendered is rolled back', async () => {
    const b = await boot(); const T = b.T; const keep = JSON.stringify(T.state);
    const real = b.w.document.getElementById.bind(b.w.document);
    // force a failure inside a render function only while the imported state is being proven
    const json = T.serializeState();
    T.importBackupText(json); await flush();
    const origQS = b.w.document.getElementById; let armed = true;
    b.w.document.getElementById = function (id) { if (armed && id === 'daily-grid') { armed = false; throw new Error('boom'); } return real(id); };
    clickModal(b, 'استبدال'); await flush();
    b.w.document.getElementById = real;
    eq(JSON.stringify(T.state), keep, 'live state restored after a failed render of the imported one');
    ok(/تعذّر/.test(b.doc.getElementById('toast').textContent), 'user told the file could not be used');
    b.dom.window.close();
  });

  await group('17 incomplete / old / corrupt localStorage', async () => {
    const KEY = 'life-os-state-v1', REC = 'life-os-state-v1-recovery';
    let b = await boot({ ls: { [KEY]: JSON.stringify({ version: 2 }) } });
    eq(b.errors, [], 'minimal {"version":2} boots without errors'); ok(Object.keys(b.T.state.fronts).length === 13 && b.T.state.currentAssignment.fixed.length === 1, 'defaults filled in'); b.dom.window.close();
    // the exact shape that made the old code wipe the user's data (v2 without currentAssignment)
    const fresh = JSON.parse(await (async () => { const x = await boot(); const j = x.T.serializeState(); x.dom.window.close(); return j; })());
    delete fresh.currentAssignment; delete fresh.stats; fresh.cycleNumber = 12; fresh.totalLogged = 77; fresh.notes = { task3: 'keep me' };
    b = await boot({ ls: { [KEY]: JSON.stringify(fresh) } });
    eq([b.T.state.cycleNumber, b.T.state.totalLogged, b.T.state.notes.task3], [12, 77, 'keep me'], 'user data survives a save that lacks currentAssignment/stats (old code threw and reset everything)');
    eq(b.ls.getItem(REC), null, 'nothing needed recovery'); b.dom.window.close();
    // corrupt JSON / unknown version: fresh start BUT the raw text is kept and the user is told
    for (const bad of ['{"version":2,"cyc', JSON.stringify({ version: 3, x: 1 })]) {
      b = await boot({ ls: { [KEY]: bad }, allowConsoleErrors: true });
      eq(b.ls.getItem(REC), bad, 'unreadable save preserved under the recovery key before being replaced');
      eq(b.T.state.cycleNumber, 1, 'fresh state in use'); b.clock.advance(1000);
      b.dom.window.close();
    }
    // missing key entirely
    b = await boot(); eq(b.T.state.cycleNumber, 1, 'no data -> fresh'); eq(b.ls.getItem(REC), null, 'no recovery entry for a first run'); b.dom.window.close();
    // reload round trip keeps everything
    b = await boot(); b.T.logFixed('task1'); b.T.logDailyEntry('task13', 2); b.T.renameFront('task5', 'مُعاد'); b.T.state.notes.task2 = 'ن';
    b.dom.window.eval('1'); await new Promise(r => setTimeout(r, 200)); // debounced save
    const saved = snapshotLS(b); const before = b.T.serializeState();
    const b2 = await boot({ ls: saved }); eq(b2.T.state.stats, JSON.parse(before).stats, 'reload: stats identical'); eq(b2.T.state.cycleFlags.fixed, JSON.parse(before).cycleFlags.fixed, 'reload: flags identical'); eq(b2.T.state.dailyFlags.task13, [false, false, true, false, false], 'reload: daily marks identical');
    eq(b2.T.state.fronts.task5.name, 'مُعاد', 'reload: rename kept'); eq(b2.errors, [], 'no errors');
    b.dom.window.close(); b2.dom.window.close();
  });

  await group('18 reload at every point of the cycle', async () => {
    const points = [0, 1 * MIN, 1 * HOUR, 11 * HOUR, 23 * HOUR + 59 * MIN, 24 * HOUR, 24 * HOUR + MIN, 36 * HOUR, 47 * HOUR + 59 * MIN, 48 * HOUR, 48 * HOUR + MIN, 71 * HOUR, 96 * HOUR + 30 * MIN];
    for (const p of points) {
      const a = await boot(); fill(a.T, 300); a.T.logFixed('task1'); a.T.logDailyEntry('task13', 0);
      a.clock.advance(p); a.T.catchUpNow();
      await new Promise(r => setTimeout(r, 200));
      const saved = snapshotLS(a); const off = a.clock.offset;
      const re = await boot({ ls: saved, offset: off });                 // reload "now"
      const ser = s => JSON.stringify({ n: s.cycleNumber, st: s.stats, f: s.cycleFlags, d: s.dailyFlags, h: s.cycleHistory, a: s.currentAssignment, c: s.freeTarget });
      eq(ser(re.T.state), ser(a.T.state), `reload at +${(p / HOUR).toFixed(2)}h reproduces the exact state`);
      eq(re.errors, [], `+${(p / HOUR).toFixed(2)}h: no errors`);
      a.dom.window.close(); re.dom.window.close();
    }
  });

  await group('19 clock moved backwards / timezone independence', async () => {
    const b = await boot(); const T = b.T, s = T.state; fill(T, 1000);
    b.clock.advance(5 * HOUR); T.catchUpNow();
    b.clock.advance(-3 * DAY); T.catchUpNow();                  // device clock set back three days
    ok(Date.parse(s.cycleStartISO) <= b.now() + 1000, 'cycle start re-anchored to now (no frozen cycle in the future)');
    ok(Date.parse(s.dailyWindowStartISO) <= b.now() + 1000, 'daily window re-anchored');
    near(s.stats.task1, 1000, 'nothing deducted by the repair'); near(s.stats.task13, 1000, 'daily fronts untouched by the repair');
    ok(/ساعة الجهاز/.test(b.doc.getElementById('toast').textContent), 'user informed');
    let iters = 0; const t0 = Date.now(); for (let i = 0; i < 50; i++) { T.catchUpNow(); iters++; } ok(Date.now() - t0 < 1500, 'repeated checks stay instant (old code looped 400x per call and drained progress)');
    near(s.stats.task13, 1000, 'repeated checks change nothing');
    // tiny negative drift (<5 min) ignored
    b.clock.advance(-2 * MIN); T.catchUpNow(); near(s.stats.task1, 1000, 'tiny clock drift ignored');
    b.dom.window.close();
    // no timezone/date-string logic in the time model
    const src = appJs;
    ok(!/getTimezoneOffset|toLocaleDateString\('[^']*',\s*\{\s*timeZone/.test(src) && !/dailyDate\s*!==|T00:00:00/.test(src), 'time model uses absolute timestamps only (immune to timezone / DST changes)');
  });

  // =====================================================================================================
  await group('20 ITEM 6 — tour: starts on the cycle tab, locks navigation, drives the other tabs, ends on cycle', async () => {
    const b = await boot({ tour: false }); const T = b.T, d = b.doc;
    const visible = (el) => { for (let e = el; e && e.nodeType === 1; e = e.parentElement) { if (e.hidden || (e.style && e.style.display === 'none')) return false; const p = e.parentElement; if (p && p.tagName === 'DETAILS' && !p.open && e.tagName !== 'SUMMARY') return false; } return true; };
    b.w.Element.prototype.getBoundingClientRect = function () { return visible(this) ? { top: 100, left: 20, right: 320, bottom: 160, width: 300, height: 60, x: 20, y: 100 } : { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }; };
    d.getElementById('view-btn-notes').click(); eq(T.currentView, 'notes', 'normal navigation works outside the tour');
    d.getElementById('help-btn').click();
    eq([T.tourActive, T.currentView], [true, 'cycle'], 'pressing ? starts the tour from the cycle tab');
    ok(d.getElementById('tabbar').classList.contains('tour-locked'), 'tab bar locked');
    ['view-btn-notes', 'view-btn-log'].forEach(id => d.getElementById(id).click());
    eq(T.currentView, 'cycle', 'tapping tabs during the tour does nothing');
    const total = T.TOUR_STEPS.length; ok(total === 37, `tour has ${total} steps`);
    const seen = { cycle: 0, perf: 0, notes: 0 }; const missing = []; const unlit = [];
    for (let i = 0; i < total; i++) {
      T.showTourStep(i); const st = T.TOUR_STEPS[i], want = st.view || 'cycle';
      eq(T.currentView, want, `step ${i + 1} "${st.title}" on the "${want}" tab`); seen[want]++;
      if (st.sel) { const el = d.querySelector(st.sel); if (!el) missing.push(st.sel); else if (!visible(el)) unlit.push(i + 1 + ':' + st.sel); }
      if (st.sel && !st.live) ok(d.getElementById('tour-shield').style.display === 'block', `step ${i + 1}: look-only`);
      if (st.live) ok(d.getElementById('tour-shield').style.display === 'none', `step ${i + 1}: live control usable`);
    }
    eq(missing, [], 'every step selector exists'); eq(unlit, [], 'every step target is on screen in its own tab');
    ok(seen.cycle >= 14 && seen.perf >= 12 && seen.notes >= 4, `steps per tab: ${JSON.stringify(seen)}`);
    ok(!T.TOUR_STEPS.some(s => s.sel === '#reminder-settings'), 'reminder step omitted outside the Android app');
    const gi = T.TOUR_STEPS.findIndex(s => s.sel === '#early-start-guard-btn'); ok(gi > 0 && !/6|ست/.test(T.TOUR_STEPS[gi].text), 'guard explained without revealing the threshold');
    T.showTourStep(T.TOUR_STEPS.findIndex(s => s.editor)); ok(d.getElementById('notes-editor-panel').style.display === 'block', 'editor shown for the editor step');
    T.showTourStep(T.TOUR_STEPS.findIndex(s => s.sel === '#about-panel'));
    const before = JSON.stringify(T.state); d.getElementById('reset-btn').click(); ok(!d.querySelector('.modal-box'), 'reset inert during the tour');
    d.getElementById('force-next-cycle-btn').click(); d.getElementById('restart-now-btn').click(); d.getElementById('export-btn').click();
    eq(JSON.stringify(T.state), before, 'state-changing controls inert during the tour');
    T.showTourStep(T.TOUR_STEPS.findIndex(s => s.sel === '#theme-grid')); d.querySelectorAll('#theme-grid .theme-card')[2].click();
    eq(T.state.displaySettings.theme, 'phosphor', 'live step: theme can be tried');
    d.getElementById('tour-skip').click();
    eq([T.tourActive, T.currentView], [false, 'cycle'], 'tour ended on the cycle tab');
    ok(!d.getElementById('tabbar').classList.contains('tour-locked'), 'tab bar unlocked');
    d.getElementById('view-btn-log').click(); eq(T.currentView, 'perf', 'navigation works again');
    d.getElementById('view-btn-notes').click(); d.getElementById('tour-start-btn').click(); eq(T.currentView, 'cycle', 'starting from the notes-tab button also begins on cycle'); T.endTour();
    eq(b.errors, [], 'no errors'); b.dom.window.close();
  });

  await group('21 tour: first-visit auto-start and finishing normally', async () => {
    const b = await boot({ tour: true }); await new Promise(r => setTimeout(r, 2000));
    eq(b.T.tourActive, true, 'first visit starts the tour by itself'); eq(b.T.currentView, 'cycle', 'on the cycle tab');
    for (let i = 0; i < b.T.TOUR_STEPS.length; i++) b.doc.getElementById('tour-next').click();
    eq(b.T.tourActive, false, 'clicking next through the last step ends the tour');
    ok(b.ls.getItem('life-os-onboarding-done-v1') === '1', 'onboarding flag stored (tour will not return uninvited)');
    b.dom.window.close();
  });

  // =====================================================================================================
  await group('22 in-app dialog replaces confirm()', async () => {
    const b = await boot(); const T = b.T, d = b.doc;
    d.getElementById('reset-btn').click(); ok(d.querySelector('.modal-box'), 'reset opens the dialog');
    d.dispatchEvent(new b.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await flush(); ok(!d.querySelector('.modal-box'), 'Escape cancels');
    T.logFixed('task1'); const n = T.state.totalLogged;
    d.getElementById('reset-btn').click(); clickModal(b, 'إلغاء'); await flush(); eq(T.state.totalLogged, n, 'cancel keeps data');
    d.getElementById('reset-btn').click(); d.querySelector('.modal-backdrop').dispatchEvent(new b.w.MouseEvent('mousedown', { bubbles: true })); await flush();
    eq(T.state.totalLogged, n, 'tapping outside cancels (safe default)');
    T.state.displaySettings.theme = 'glacier'; T.state.prefs.earlyStartGuard = false;
    d.getElementById('reset-btn').click(); clickModal(b, 'مسح كل شيء'); await flush();
    eq(T.state.totalLogged, 0, 'confirm resets'); eq([T.state.displaySettings.theme, T.state.prefs.earlyStartGuard], ['glacier', false], 'display settings and guard preference survive a reset');
    ok(Object.keys(T.state.fronts).length === 13, 'seed restored');
    // two dialogs never stack
    d.getElementById('reset-btn').click(); d.getElementById('reset-btn').click(); eq(d.querySelectorAll('.modal-box').length, 1, 'only one dialog at a time');
    b.dom.window.close();
  });

  await group('23 backup: text fallback + webview behaviour', async () => {
    let b = await boot({ ua: 'Mozilla/5.0 (Linux; Android 13; Pixel 6 Build/TQ3A; wv) AppleWebKit/537.36 Version/4.0 Chrome/120 Mobile Safari/537.36' });
    const T = b.T, d = b.doc; ok(!T.state.lastBackupISO, 'never backed up yet');
    // download route cannot confirm success inside a WebView -> must NOT mark as backed up
    b.w.URL.createObjectURL = () => 'blob:x'; b.w.URL.revokeObjectURL = () => {};
    d.getElementById('export-btn').click(); await flush();
    eq(T.state.lastBackupISO, null, 'WebView: unconfirmed download is not recorded as a backup');
    ok(/نسخ كنص/.test(d.getElementById('toast').textContent), 'WebView: user pointed to the copy-as-text route');
    // clipboard route works and is recorded
    let copied = null; Object.defineProperty(b.w.navigator, 'clipboard', { value: { writeText: (t) => { copied = t; return Promise.resolve(); } }, configurable: true });
    d.getElementById('copy-backup-btn').click(); await flush(); await flush();
    ok(copied && JSON.parse(copied).version === 2, 'copy-as-text puts a complete JSON backup on the clipboard'); eq(T.state.lastBackupISO,null,'clipboard is not a durable file');
    // paste-to-restore
    T.logFixed('task1'); d.getElementById('paste-backup-btn').click(); const ta = d.querySelector('.modal-text'); ok(ta, 'paste dialog opens');
    clickModal(b, 'استعادة'); ok(d.querySelector('.modal-box'), 'empty paste is refused and the dialog stays open');
    ta.value = 'ليس json'; clickModal(b, 'استعادة'); ok(d.querySelector('.modal-box') && d.querySelector('.modal-text').value === 'ليس json', 'invalid paste keeps the dialog (and the text) so it can be corrected');
    ta.value = copied; clickModal(b, 'استعادة'); await flush(); clickModal(b, 'استبدال'); await flush();
    eq(T.state.cycleFlags.fixed.task1, false, 'pasted backup restored (flag from the backup, not the later tap)');
    // clipboard unavailable -> manual-copy dialog
    Object.defineProperty(b.w.navigator, 'clipboard', { value: undefined, configurable: true }); b.w.document.execCommand = () => false;
    d.getElementById('copy-backup-btn').click(); await flush(); await flush(); ok(d.querySelector('.modal-text') && d.querySelector('.modal-text').readOnly, 'fallback dialog shows the text for manual copy');
    b.dom.window.close();
    // ordinary download is not a confirmed backup
    b = await boot(); b.w.URL.createObjectURL = () => 'blob:x'; b.w.URL.revokeObjectURL = () => {};
    b.doc.getElementById('export-btn').click(); await flush(); eq(b.T.state.lastBackupISO,null, 'ordinary download does not confirm the write'); b.dom.window.close();
  });

  await group('24 cross-tab: newer data written elsewhere is adopted, a stale tab does not overwrite it', async () => {
    const b = await boot(); const T = b.T; T.logFixed('task1'); await new Promise(r => setTimeout(r, 250));
    const other = JSON.parse(T.serializeState()); other.totalLogged = 999; other.stats.task2 = 321;
    b.ls.setItem(T.STORAGE_KEY, JSON.stringify(other));
    b.w.dispatchEvent(new b.w.StorageEvent('storage', { key: T.STORAGE_KEY, newValue: JSON.stringify(other), storageArea: b.ls }));
    eq([T.state.totalLogged, T.state.stats.task2], [999, 321], 'storage event adopted');
    T.catchUpNow(); await new Promise(r => setTimeout(r, 250));
    eq(JSON.parse(b.ls.getItem(T.STORAGE_KEY)).totalLogged, 999, 'nothing overwrote the newer data');
    b.dom.window.close();
  });

  await group('25 dial: live arcs, no per-second rebuilds', async () => {
    const b = await boot(); const d = b.doc;
    const dot = d.querySelector('#dial .d-now'), arc = d.querySelector('#dial .d-arc');
    const a0 = arc.getAttribute('d');
    b.clock.advance(6 * HOUR); for (let i = 0; i < 3; i++) b.T.catchUpNow();
    ok(d.querySelector('#dial .d-now') === dot, 'the "now" marker is the same node (its pulse is never restarted)');
    ok(arc.getAttribute('d') !== a0, 'elapsed arc grows with time');
    eq(d.querySelectorAll('#dial .d-tick.past').length, 6, '6 hour ticks lit after 6h');
    b.T.logFixed('task1'); eq(d.querySelectorAll('#dial .d-seg.done').length, 1, 'obligation ring lights one segment');
    eq(d.querySelectorAll('#dial .d-bead').length, 4, 'a bead of light sits in each of the 4 gaps');
    eq(d.querySelectorAll('#dial .d-bead.lit').length, 0, 'beads stay soft until both neighbours are done');
    b.T.logGroup('alt'); eq(d.querySelectorAll('#dial .d-bead.lit').length, 1, 'bead between two done segments lights up');
    ok(d.querySelector('#dial .d-seg.flash'), 'the just-completed segment flashes');
    b.T.logGroup('rot'); b.T.logGroup('muscle');
    eq(d.querySelectorAll('#dial .d-bead.lit').length, 4, 'all done: every bead lit');
    ok(d.getElementById('dial-stage').classList.contains('complete'), 'all done: ring breathes as complete');
    b.T.undoGroup('muscle'); ok(!d.getElementById('dial-stage').classList.contains('complete'), 'undo removes the complete state');
    ['alt','rot'].forEach(g => b.T.undoGroup(g));
    eq(d.querySelectorAll('#dial .d-seg').length, 4, 'one segment per obligation');
    const t0 = d.getElementById('cycle-countdown').textContent; b.clock.advance(5000); b.T.catchUpNow(); ok(d.getElementById('cycle-countdown').textContent !== t0, 'countdown ticks');
    eq(d.getElementById('leg-oblig').textContent, '1/4', 'legend: obligations'); eq(d.getElementById('leg-ratio').textContent, '25%', 'legend: ratio');
    b.dom.window.close();
  });

  await group('26 time controls re-anchor the daily grid without any deduction', async () => {
    const b = await boot(); const T = b.T, s = T.state; fill(T, 300);
    T.logDailyEntry('task11', 0);
    b.clock.advance(30 * HOUR); T.catchUpNow();                // inside window #2 of the cycle
    const st = JSON.stringify(s.stats);
    T.restartNow();
    eq(JSON.stringify(s.stats), st, 'restart-now: no deduction'); eq(s.dailyFlags.task11, [false], 'window #2 marks were already clear');
    ok(Math.abs(Date.parse(s.dailyWindowStartISO) - b.now()) < 2000, 'daily window re-anchored to the new cycle start');
    T.logDailyEntry('task12', 0);
    T.applyCustomStartTime('00:00');                             // earlier today
    eq(s.dailyFlags.task12, [true], 'custom start keeps current marks'); eq(JSON.stringify(s.stats).length > 0, true, 'no crash');
    T.applyCustomStartTime('xx:yy'); T.applyCustomStartTime('25:00'); T.applyCustomStartTime('');
    ok(isFinite(Date.parse(s.cycleStartISO)), 'invalid times are ignored');
    const c0 = s.cycleStartISO; T.applyCustomStartTime('23:59'); ok(s.cycleStartISO === c0 || new Date(s.cycleStartISO) <= new Date(b.now()), 'a time that has not come today is refused');
    b.dom.window.close();
  });

  await group('27 schedule edits during an active cycle (future-only) incl. daily edits (immediate)', async () => {
    const b = await boot(); const T = b.T, s = T.state, d = b.doc; fill(T, 200);
    const a0 = JSON.stringify(s.currentAssignment);
    T.addFixed('task5'); T.removeFixed('task1'); T.addGroupMember('alt', 'task6'); T.removeGroupMember('rot', 'task4'); T.addGroup('جديدة');
    eq(JSON.stringify(s.currentAssignment), a0, 'running assignment unchanged by schedule edits');
    eq([...d.querySelectorAll('#active-grid .fcard-name')].map(e => e.firstChild.textContent).slice(0, 2), ['المهمة 1', 'المهمة 2'], 'active grid unchanged');
    T.logFixed('task1'); T.logGroup('rot'); near(s.stats.task1, 201, 'removed-from-schedule front can still be logged this cycle'); near(s.stats.task4, 201, 'removed member too');
    b.clock.advance(48 * HOUR + MIN); T.catchUpNow();
    ok(s.currentAssignment.fixed.includes('task5') && !s.currentAssignment.fixed.includes('task1'), 'cycle #2 uses the edited schedule');
    // daily edits apply at once and preserve marks
    T.logDailyEntry('task13', 1); T.setDailySegments('task13', 8); eq(s.dailyFlags.task13.length, 8, 'segments grew'); ok(s.dailyFlags.task13[1], 'existing mark kept');
    T.setDailySegments('task13', 2); eq(s.dailyFlags.task13, [false, true], 'segments shrank, kept the first ones');
    T.addDaily('task5', 3); T.removeDailyEntry('task11'); ok(s.dailyFlags.task5 && !s.dailyFlags.task11, 'add/remove daily applied at once');
    T.setDailySegments('task13', 'abc'); eq(s.dailyFlags.task13.length, 2, 'invalid segments ignored');
    // member/companion exclusivity
    T.setMemberCompanion('rot', 'task6','task5'); ok(s.schedule.groups.find(g => g.id === 'rot').companions.task6 !== 'task5', 'a member cannot be its own group companion');
    eq(b.errors, [], 'no errors'); b.dom.window.close();
  });

  await group('28 every panel survives an empty / extreme schedule', async () => {
    const b = await boot(); const T = b.T, s = T.state;
    Object.keys(s.fronts).forEach(id => T.deleteFront(id));
    eq(b.errors, [], 'deleting every front: no errors'); ok(b.doc.getElementById('active-grid').children.length === 1 && b.doc.querySelector('#active-grid .log-btn').disabled, 'only the free card remains (disabled: nothing to pick)');
    b.doc.getElementById('view-btn-notes').click(); b.doc.getElementById('view-btn-log').click(); b.doc.getElementById('view-btn-cycles').click();
    T.addFront('وحيدة', 'cog', 0.1); T.addFixed(Object.keys(s.fronts)[0]); T.addGroup('فارغة');
    for (let i = 0; i < 15; i++) T.addGroup('g' + i);
    ok(s.schedule.fixed.length + s.schedule.groups.length <= 10, 'slot ceiling (10) holds');
    b.clock.advance(100 * HOUR); T.catchUpNow(); eq(b.errors, [], 'rollover with an empty group etc: no errors');
    b.dom.window.close();
  });

  await group('29 focus loss / page return', async () => {
    const b = await boot(); const T = b.T, s = T.state; fill(T, 400);
    Object.defineProperty(b.doc, 'visibilityState', { value: 'hidden', configurable: true });
    b.doc.dispatchEvent(new b.w.Event('visibilitychange'));
    b.clock.advance(49 * HOUR);
    Object.defineProperty(b.doc, 'visibilityState', { value: 'visible', configurable: true });
    b.doc.dispatchEvent(new b.w.Event('visibilitychange'));
    eq(s.cycleNumber, 2, 'coming back to the foreground after 49h closes the cycle at once');
    b.clock.advance(48 * HOUR); b.w.dispatchEvent(new b.w.Event('focus')); eq(s.cycleNumber, 3, 'focus event also catches up');
    b.clock.advance(48 * HOUR); b.w.dispatchEvent(new b.w.Event('pageshow')); eq(s.cycleNumber, 4, 'pageshow (bfcache / WebView resume) also catches up');
    b.dom.window.close();
  });

  await group('30 history: bounded, rendered, log view', async () => {
    const b = await boot(); const T = b.T, s = T.state;
    for (let i = 0; i < 60; i++) { T.applyCycleDecayAndClose(); T.beginCycle(s.cycleNumber + 1, b.now()); }
    eq(s.cycleHistory.length, 45, 'history capped at the latest 45 cycles');
    b.doc.getElementById('view-btn-log').click(); T.renderAll();
    eq(b.doc.querySelectorAll('#log-list .log-row').length, 6, 'log shows last 5 + the live cycle');
    b.doc.getElementById('tf-btn-45').click(); eq(b.doc.querySelectorAll('#log-list .log-row').length, 46, 'last 45 + live');
    b.dom.window.close();
  });

  await group('31 Android bridge contract: backup (save / open / share)', async () => {
    const N = fakeNative(); const b = await boot({ native: N }); const T = b.T, d = b.doc;
    ok(!d.getElementById('share-backup-btn').hidden, 'share button visible in the app');
    d.getElementById('export-btn').click(); await flush();
    const save = N.calls.find(c => c[0] === 'saveFile'); ok(save && /^hayklor-backup-\d{4}-\d\d-\d\d\.json$/.test(save[1]) && JSON.parse(save[2]).version === 2, 'save → native "save as" with filename + full JSON');
    eq(T.state.lastBackupISO, null, 'not stamped until Android confirms the write');
    b.w.__nativeSaved(true); ok(T.state.lastBackupISO, 'confirmed write stamps the backup');
    b.w.__nativeSaved(false); ok(/لم يتم/.test(d.querySelector('#toast .sb-msg').textContent), 'failed write reported');
    const json = T.serializeState(); T.logFixed('task1');
    d.getElementById('import-btn').click(); await flush(); ok(N.calls.some(c => c[0] === 'openFile'), 'restore → native file picker');
    b.w.__nativeFileOpened(json); await flush(); clickModal(b, 'استبدال'); await flush();
    eq(T.state.cycleFlags.fixed.task1, false, 'file content from Android restored');
    b.w.__nativeFileOpened('garbage'); await flush(); ok(!d.querySelector('.modal-box'), 'invalid file never reaches the dialog');
    d.getElementById('share-backup-btn').click(); const sh = N.calls.find(c => c[0] === 'share'); ok(sh && JSON.parse(sh[1]).version === 2, 'share hands the full JSON to Android');
    eq(b.errors, [], 'no errors'); b.dom.window.close();
  });

  await group('32 Android bridge contract: back button, resume, haptics, system bars', async () => {
    const N = fakeNative(); const b = await boot({ native: N }); const T = b.T, d = b.doc;
    eq(b.w.__nativeBack(), false, 'on the cycle tab with nothing open: back leaves the app');
    d.getElementById('view-btn-log').click(); eq(b.w.__nativeBack(), true, 'other tab: back returns to cycle'); eq(T.currentView, 'cycle', '…cycle tab shown');
    d.getElementById('view-btn-notes').click(); T.openNoteEditor('task1'); eq(b.w.__nativeBack(), true, 'note editor: back closes it');
    ok(d.getElementById('notes-list-panel').style.display === 'block', '…list shown');
    d.getElementById('reset-btn').click(); eq(b.w.__nativeBack(), true, 'dialog open: back cancels it'); ok(!d.querySelector('.modal-box'), '…dialog closed');
    T.startTour(); eq(b.w.__nativeBack(), true, 'tour: back ends it'); eq(T.tourActive, false, '…tour off');
    const n0 = T.state.cycleNumber; b.clock.advance(49 * HOUR); b.w.__nativeResume(); eq(T.state.cycleNumber, n0 + 1, 'resume from background catches up the cycle');
    N.calls.length = 0; T.logFixed('task1'); ok(N.calls.some(c => c[0] === 'haptic' && c[1] === 'confirm'), 'completion → confirm haptic');
    N.calls.length = 0; d.querySelectorAll('#theme-grid .theme-card')[1].click(); ok(N.calls.some(c => c[0] === 'setBars' && /^#[0-9a-f]{6}$/i.test(c[1])), 'theme change recolours Android status/navigation bars');
    N.calls.length = 0;
    const mo = []; const obs = new b.w.MutationObserver(m => mo.push(...m)); obs.observe(d.documentElement, { attributes: true });
    T.logGroup('alt'); T.undoGroup('alt'); T.logDailyEntry('task11', 0); T.undoDailyEntry('task11', 0); T.renderAll(); await flush();
    obs.disconnect();
    eq(N.calls.filter(c => c[0] === 'setBars').length, 0, 'FLICKER FIX: log / undo / re-render never touch the Android bars or WebView');
    eq(mo.length, 0, 'FLICKER FIX: log / undo never rewrite the page root (no full-page restyle)');
    eq(b.errors, [], 'no errors'); b.dom.window.close();
  });

  await group('33 Android bridge contract: reminders', async () => {
    const N = fakeNative(); const b = await boot({ native: N }); const T = b.T, d = b.doc;
    ok(!d.getElementById('reminder-settings').hidden, 'reminders panel visible in the app');
    eq(T.TOUR_STEPS.length,37,'37 Android steps'); ok(T.TOUR_STEPS.some(s => s.sel === '#reminder-settings'), 'tour explains reminders in the app');
    N.calls.length = 0;
    d.getElementById('rem-cycle').click();
    ok(N.calls.some(c => c[0] === 'requestNotifPermission'), 'first switch-on asks Android for notification permission');
    const sc = N.calls.filter(c => c[0] === 'schedule' && c[1] === 4801).pop();
    ok(sc, 'cycle reminder scheduled');
    const end = Date.parse(T.state.cycleStartISO) + 48 * HOUR;
    eq(Number(sc[2]), end - 6 * HOUR, 'fires 6h before the end of the cycle'); eq(typeof sc[1], 'number', 'id passed as a number'); eq(typeof sc[2], 'string', 'time passed as a string (no precision loss)');
    ok(/4/.test(sc[4]), 'message counts the open obligations');
    N.calls.length = 0; ['task1'].forEach(f => T.logFixed(f)); Object.keys(T.state.currentAssignment.groups).forEach(g => T.logGroup(g));
    ok(N.calls.some(c => c[0] === 'cancel' && c[1] === 4801), 'everything done → cycle reminder cancelled');
    N.calls.length = 0; T.renderAll(); ok(!N.calls.some(c => c[0] === 'schedule' || c[0] === 'cancel'), 'unchanged plan → no repeated bridge calls');
    b.w.__nativeNotifPermission(false);
    eq(T.state.prefs.reminders, { cycle:false, daily:false, newCycle:false }, 'permission denied → reminders switched off');
    d.getElementById('rem-daily').click(); const ds = N.calls.filter(c => c[0] === 'schedule' && c[1] === 4802).pop();
    ok(ds && Number(ds[2]) === Date.parse(T.state.dailyWindowStartISO) + 23 * HOUR, 'daily reminder 1h before the window turns over');
    const json = T.serializeState(); ok(JSON.parse(json).prefs.reminders.daily === true, 'reminder preference persisted');
    eq(b.errors, [], 'no errors'); b.dom.window.close();
  });

  await group('34 themes / display settings persist and survive reloads', async () => {
    const b = await boot(); const T = b.T, d = b.doc;
    d.querySelectorAll('#theme-grid .theme-card')[3].click(); eq(d.documentElement.getAttribute('data-theme'), 'synthwave', 'theme applied');
    d.querySelector('#disp-glow button[data-v="off"]').click(); eq(d.documentElement.getAttribute('data-glow'), 'off', 'glow off applied');
    d.querySelector('#disp-weight button[data-v="700"]').click(); eq(d.documentElement.style.getPropertyValue('--user-weight'), '700', 'weight applied');
    await new Promise(r => setTimeout(r, 250));
    const b2 = await boot({ ls: snapshotLS(b) });
    eq([b2.T.state.displaySettings.theme, b2.T.state.displaySettings.glow, b2.T.state.displaySettings.weight], ['synthwave', 'off', 700], 'settings survive a reload');
    eq(b2.doc.documentElement.getAttribute('data-theme'), 'synthwave', 'and are applied at boot');
    const old = JSON.parse(b.T.serializeState()); old.displaySettings = { zoom: 1.1, weight: 600, clarity: 'sharp', bgTheme: 'navy', accent: 'cyan' };
    const n = b.T.reconcileSchema(old); eq(n.displaySettings, { zoom: 1.1, weight: 600, theme: 'neon-deco', glow: 'neon' }, 'REV 3.0 display settings migrate (zoom/weight kept, retired fields dropped)');
    b.dom.window.close(); b2.dom.window.close();
  });

  await group('35 interactive completion + daily progress line + undo protection', async () => {
    const b = await boot(); const T = b.T, s = T.state, d = b.doc; fill(T, 100);
    const btn = d.querySelector('#active-grid .log-btn');
    btn.dispatchEvent(new b.w.PointerEvent('pointerdown', { bubbles: true, clientX: 40, clientY: 30 }));
    b.clock.advance(901);
    btn.dispatchEvent(new b.w.PointerEvent('pointerup', { bubbles:true,clientX:40,clientY:30 }));
    const card = d.querySelector('#active-grid .fcard');
    ok(card.classList.contains('celebrate') && card.querySelector('.shock') && card.querySelector('.flashfill'), 'shockwave + flash play on the completed card');
    ok(/--px:\s*-?\d+px/.test(card.getAttribute('style') || ''), 'the shockwave starts from the touch point');
    ok(card.querySelector('.done-badge.pop .chk'), 'the check draws itself inside its ring');
    ok(card.querySelector('.gauge.moved .gain') && /^\+\d+\.\d\d%$/.test(card.querySelector('.gain').textContent), 'the gain floats up from the gauge');
    ok(d.getElementById('leg-oblig').classList.contains('bump'), 'the legend number pulses');
    T.renderAll(); ok(!d.querySelector('.fcard.celebrate, .shock, .gain'), 'all of it is one-shot');
    b.clock.advance(1000); d.querySelector('#active-grid .undo-link').click();
    ok(d.querySelector('#active-grid .fcard.rewind'), 'undo plays a short rewind instead of a full re-paint');
    // snackbar undo keeps swallowing taps while it fades
    b.clock.advance(1000); for(let i=0;i<2;i++) d.querySelector('#active-grid .log-btn').click(); d.querySelector('#toast .sb-action').click();
    ok(/closing/.test(d.getElementById('toast').className), 'snackbar stays tap-blocking while fading (no tap-through onto a card)');
    eq(b.w.getComputedStyle(d.getElementById('toast')).pointerEvents, 'auto', '…its pointer-events stay on');
    // daily progress line = completion of this window
    const fillW = () => d.getElementById('daily-progress-fill').style.getPropertyValue('--w');
    eq(fillW(), '0.00%', 'daily line empty at start'); eq(d.getElementById('daily-progress-text').textContent, 'أنجزت 0 من 7', 'caption counts the window');
    T.logDailyEntry('task11', 0); eq(fillW(), (100/7).toFixed(2)+'%', 'one tap → 1/7 of the line');
    ok(d.getElementById('daily-progress').classList.contains('grow'), 'the line pulses when it grows');
    ok(d.querySelector('#daily-grid .orb.just .gain'), 'the gain floats up from the orb');
    T.logDailyEntry('task12', 0); [0,1,2,3,4].forEach(i => T.logDailyEntry('task13', i));
    eq(fillW(), '100.00%', 'everything done → full line'); ok(d.getElementById('daily-progress').classList.contains('full'), '…turns gold');
    ok(/اكتملت/.test(d.getElementById('daily-progress-text').textContent), '…and says so');
    b.clock.advance(25 * HOUR); T.catchUpNow(); eq(fillW(), '0.00%', 'new window → empty again');
    ok(/^↻ \d\d:\d\d:\d\d$/.test(d.getElementById('daily-progress-time').textContent), 'time to the next reset shown beside it');
    eq(b.errors, [], 'no errors'); b.dom.window.close();
  });

  await group('36 layout: sections moved out of the removed settings tab', async () => {
    const b = await boot(); const d = b.doc;
    const tabOf = (id) => { const el = d.getElementById(id); const t = el && el.closest('.tab'); return t ? t.id : null; };
    eq(['clock-settings','reminder-settings','active-grid','daily-grid','display-settings'].map(tabOf), Array(5).fill('cycles-view'), 'cycle tab: clock, reminders, tasks, dailies, appearance');
    const order = ['dial-stage','clock-settings','active-grid','daily-grid','display-settings'].map(id => [...d.querySelectorAll('#cycles-view *')].indexOf(d.getElementById(id)));
    ok(order.every((v, i) => i === 0 || v > order[i-1]), 'order: dial → clock → tasks → dailies → appearance');
    eq(['clusters','mgmt-settings','roadmap','backup-panel'].map(tabOf), Array(4).fill('log-view'), 'performance tab: measurement, schedule, roadmap, backup');
    const o2 = ['clusters','mgmt-settings','roadmap','backup-panel'].map(id => [...d.querySelectorAll('#log-view *')].indexOf(d.getElementById(id)));
    ok(o2.every((v, i) => i === 0 || v > o2[i-1]), 'order: measurement → schedule → roadmap → backup');
    eq(['notes-list-panel','tour-start-btn','reset-btn'].map(tabOf), Array(3).fill('notes-view'), 'notes tab: notes, then tour + reset at the bottom');
    b.dom.window.close();
  });

  await group('37 rotation: insertion, per-member migration, projected rests',async()=>{
    const b=await boot(),T=b.T,d=b.doc, old=T.makeFreshState(),skip=T.SKIP_TURN;
    old.schedule.groups[2].companion='task10'; delete old.schedule.groups[2].companions;
    T.state=T.parseBackupText(JSON.stringify(old)); const s=T.state,g=s.schedule.groups[2];
    T.renderAll(true); fill(T,11);
    eq(g.companions,{task7:'task10',task8:'task10',task9:'task10'},'legacy shared companion migrated once');
    T.setMemberCompanion('muscle','task8','task3');
    T.setMemberCompanion('muscle','task9','');
    T.moveMember('muscle',2,0);
    eq(g.members,['task9','task7','task8'],'third inserted at first, other two shift');
    eq(s.currentAssignment.groups.muscle,'task7','current active member is pinned');
    eq(s.currentAssignment.companions.muscle,'task10','running companion is pinned');
    eq([1,2,3].map(n=>T.assignmentFor(s.schedule,n).companions.muscle),[null,'task10','task3'],'companions travel with the member');
    T.addGroupMember('muscle',skip);T.moveMember('muscle',3,1);
    eq(d.querySelector('.add-member-sel').lastElementChild.textContent,'تخطي تدويرة','last option');
    ok(!(skip in s.fronts) && !(skip in s.stats) && !d.querySelector('.rest-slot select'),'skip has no front/stats/companion');
    b.clock.advance(48*HOUR+MIN); T.catchUpNow();
    eq(s.currentAssignment.skipped,['muscle'],'rest cycle records skipped group');
    eq(d.querySelectorAll('#active-grid .fcard').length,4,'no rest card rendered');
    eq(T.incompleteObligations(),3,'three obligations left');
    const snap=stats(T,['task7','task8','task9','task10']);
    T.logGroup('muscle'); T.logFixed('task1',0.5); T.logGroup('alt');
    near(T.currentRatio(),0.5,'1.5 of 3');
    b.clock.advance(48*HOUR);T.catchUpNow();
    eq(s.cycleHistory.at(-1),{n:2,ratio:0.5,skipped:1},'skip absent from denominator, retained in history');
    eq(stats(T,['task7','task8','task9','task10']),snap,'no gains/decay for rest');
    eq(s.currentAssignment.groups.muscle,'task7','group returns');
    T.deleteFront('task3'); ok(!g.companions.task8,'delete removes stale companion');
    eq(b.errors,[],'no render errors'); b.w.close();
  });

  await group('38 half credits, ceilings, carryover, undo stacks and identity',async()=>{
    const b=await boot(),T=b.T,d=b.doc;
    let s=T.state;fill(T,8);
    s.stats.task10=100/s.fronts.task10.tickRate-0.2;const start=s.stats.task10;
    T.logGroup('muscle',0.5); near(s.stats.task10,start+0.2,'companion clipped gain');
    T.logGroup('muscle',0.5);T.logDailyEntry('task13',3,0.5);T.logFree('task3',0.5);
    T.logFree('task4',0.5);eq(s.freeTarget,'task3','half locks free target');
    eq(s.totalLogged,2,'all types counted');
    T.state=T.parseBackupText(T.serializeState()); s=T.state; T.renderAll(true);
    T.undoGroup('muscle');
    eq(s.cycleFlags.groups.muscle,0.5,'second step undone after restore');
    near(s.stats.task10,start+0.2,'zero-gain step costs nothing');
    near(s.stats.task7,8.5,'member left at half');
    eq(T.incompleteObligations(),3.5,'remaining obligation weight');
    eq(T.dailyTotals().done,0.5,'daily remains half after restore');
    eq(d.getElementById('leg-oblig').textContent,'0.5/4','legend fraction');
    eq(d.getElementById('leg-ratio').textContent,'12.5%','exact half-of-one ratio');
    T.undoGroup('muscle');near(s.stats.task10,start,'undo first gain exact');
    T.undoFree();eq([s.freeTarget,s.totalLogged],[null,0.5],'unlocks free target');
    T.logFixed('task1');T.undoFixed('task1');eq(s.cycleFlags.fixed.task1,false,'direct full undo is one action');
    T.logFixed('task1',0.5); T.logGroup('alt',0.5);
    b.clock.advance(25*HOUR);T.catchUpNow();
    near(s.stats.task13,4.5,'half stays and four untouched segments decay');
    b.clock.advance(24*HOUR);T.catchUpNow();
    near(s.stats.task1,8.5,'half was not erased at close');
    near(s.stats.task2,8.5,'group half was not erased at close');
    eq(s.cycleHistory[0].ratio,0.25,'two halves count as one');
    eq(s.totalLogged,1.5,'real half total at close');
    eq(b.errors,[],'no errors');b.w.close();
  });

  function later(b,delta){const d=new b.w.Date(b.now()+delta); return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);}
  await group('39 stumble: frozen clock, reschedule, import, offline resume',async()=>{
    const N=fakeNative();N.perm='granted';const b=await boot({native:N}),T=b.T;
    fill(T,30);T.state.prefs.reminders={cycle:true,daily:true,newCycle:true};T.logFixed('task1',0.5);
    eq(T.stumble('day',later(b,HOUR)),false,'no 24h rewind during first day');
    b.clock.advance(37*HOUR);T.catchUpNow();
    T.logDailyEntry('task11',0,0.5);
    const before=JSON.stringify(T.state.stats);
    ok(T.stumble('day',later(b,-HOUR)),'accept genuinely past time');
    eq([T.cycleRemainingMs(),T.dailyRemainingMs()],[DAY,DAY],'11 hours reset to 24');
    ok(Date.parse(T.state.pause.untilISO)-b.now()>22*HOUR,'past time waits for tomorrow');
    b.clock.advance(6*HOUR);T.catchUpNow();
    eq([T.cycleRemainingMs(),T.dailyRemainingMs()],[DAY,DAY],'both clocks frozen across original deadline');
    eq(JSON.stringify(T.state.stats),before,'no charge while paused');
    ok(T.stumble('change',later(b,3*HOUR)),'reschedule while frozen');
    const until=Date.parse(T.state.pause.untilISO);
    eq(N.calls.filter(x=>x[0]==='schedule' && x[1]===4803).at(-1)[2],String(until+DAY),'reminder calculated from resume anchor');
    const saved=T.serializeState(),b2=await boot({ls:{[T.STORAGE_KEY]:saved},offset:b.clock.offset}),R=b2.T;
    eq([R.paused(),R.cycleRemainingMs(),R.dailyRemainingMs()],[true,DAY,DAY],'reload preserves pause and both anchors');
    eq(R.state.dailyFlags.task11[0],0.5,'reload preserves partial daily');
    b2.clock.advance(until-b2.now()+HOUR);R.catchUpNow();
    ok(!R.paused() && !R.state.pause,'resumed');
    near(R.cycleRemainingMs(),23*HOUR,'1 hour counted after real resume',3000);
    eq(JSON.stringify(R.state.stats),before,'no charges on resume');
    b2.clock.advance(DAY);R.catchUpNow();
    eq([R.state.cycleNumber,R.state.cycleHistory.length],[2,1],'exactly one cycle closed after resume');
    const b3=await boot({ls:{[T.STORAGE_KEY]:saved},offset:b2.clock.offset});
    eq(b3.T.state.stats,R.state.stats,'closed app and active app agree after resume');
    eq(b3.T.state.cycleHistory,R.state.cycleHistory,'no extra cycle while paused');
    T.stumble('cycle',later(b,4*HOUR));eq(T.cycleRemainingMs(),48*HOUR,'48h choice');
    T.resumeNow();ok(!T.paused() && T.cycleRemainingMs()>47*HOUR,'manual resume');
    eq(b.errors.concat(b2.errors,b3.errors),[],'no errors');b.w.close();b2.w.close();b3.w.close();
  });

  await group('40 previous cycle: checkpoint, undo, re-close, after offline rollover',async()=>{
    const b=await boot(),T=b.T;fill(T,50);T.logGroup('muscle',0.5);
    b.clock.advance(30*HOUR);T.catchUpNow();T.logDailyEntry('task12',0);
    const old=T.serializeState();
    b.clock.advance(20*HOUR);T.catchUpNow();T.logFixed('task1');T.state.notes.task1='keep me';
    const current=T.serializeState();
    ok(T.stumble('previous',later(b,2*HOUR)),'return from new cycle');
    let s=T.state;
    eq([s.cycleNumber,s.cycleHistory.length,s.totalLogged,T.cycleRemainingMs()],[1,0,1.5,DAY],'old history unposted');
    eq(s.stats,JSON.parse(old).stats,'old close penalties removed once');
    eq(s.notes.task1,'keep me','live notes still present');
    eq(s.dailyFlags.task12[0],true,'day-2 daily credit retained');
    ok(!T.stumble('previous',later(b,HOUR)),'no second rewind');
    T.state=T.parseBackupText(T.serializeState());T.undoReturn();
    eq(T.state.stats,JSON.parse(current).stats,'cancel rewind exactly restores newer progress');
    eq(T.state.cycleHistory,JSON.parse(current).cycleHistory,'newer log restored');
    T.stumble('previous',later(b,HOUR));T.resumeNow();b.clock.advance(25*HOUR);T.catchUpNow();
    eq(T.state.cycleHistory.length,1,'reclose posts one row only');
    near(T.state.stats.task1,49,'fixed charge once');
    near(T.state.stats.task11,48,'daily charge exactly twice in two days');
    near(T.state.stats.task12,50,'one earlier daily miss, one later credit');
    const c=await boot();fill(c.T,50);c.clock.advance(49*HOUR);c.T.catchUpNow();
    ok(c.T.stumble('previous',later(c,HOUR)),'rewind after full offline interval');
    near(c.T.state.stats.task11,49,'day 1 closed before the last checkpoint');
    eq(c.T.state.cycleHistory,[],'correct offline rewind');
    eq(b.errors.concat(c.errors),[],'no errors');b.w.close();c.w.close();
  });

  await group('41 neutral cycles, malformed extras and old end stops',async()=>{
    const b=await boot(),T=b.T,s=T.state;
    s.schedule.fixed=[];s.schedule.groups=[{id:'only',label:'test',members:[T.SKIP_TURN]}];
    T.beginCycle(2,b.now());T.renderAll(true);
    eq(b.doc.querySelector('#leg-ratio').textContent,'—','rest is neutral');
    b.clock.advance(49*HOUR);T.catchUpNow();
    ok(s.cycleHistory[0].rest,'neutral cycle stored');
    eq(b.doc.querySelector('#kpi-avg').textContent,'—','no fabricated average');
    const bad=T.makeFreshState();bad.pause={hours:48,untilISO:'not a date'};bad.previousCycle={};bad.returnPoint={};
    bad.cycleFlags.fixed.task1=true;bad.cycleFlags.rec={'f:task1':{a:0.1}};bad.dailyRec.task11={0:0};bad.dailyFlags.task11[0]=true;
    bad.stats.task1=90;bad.stats.task11=120;
    T.state=T.parseBackupText(JSON.stringify(bad));
    ok(!T.paused()&&!T.state.previousCycle&&!T.state.returnPoint,'bad clock metadata discarded');
    T.undoFixed('task1');T.undoDailyEntry('task11',0);
    near(T.state.stats.task1,89.9,'legacy clipped gain preserved');
    near(T.state.stats.task11,120,'legacy daily zero gain preserved');
    eq(b.errors,[],'no errors');b.w.close();
  });

  await group('42 exact input thresholds and progress display',async()=>{
    const b=await boot(),T=b.T,d=b.doc,first=()=>d.querySelector('#active-grid .fcard:first-child .log-btn');
    let now=b.now(); b.w.Date.now=()=>now;
    first().click(); now+=751;first().click();eq(T.state.totalLogged,0,'751ms starts a new pair');
    now+=750;first().click();eq(T.state.totalLogged,0.5,'750ms is inclusive');
    eq(d.querySelector('.g-txt').textContent,'0.025%','half rate shown at full precision');
    const meter=Array.from(d.querySelectorAll('.meter-top')).find(x=>x.querySelector('.meter-name').textContent===T.state.fronts.task1.name);
    eq(meter.querySelector('.meter-pct').textContent,'0.025%','measurement agrees with gauge');
    const press=type=>first().dispatchEvent(new b.w.PointerEvent('pointer'+type,{pointerId:3,pointerType:'touch',isPrimary:true,bubbles:true}));
    press('down');now+=899;press('up');eq(T.state.totalLogged,0.5,'899ms is not a full hold');
    press('down');now+=900;press('up');eq(T.state.totalLogged,1,'900ms finishes the remaining half');
    T.undoFixed('task1');eq(T.state.totalLogged,0.5,'undo full from a half restores half');
    T.undoFixed('task1');press('down');now+=900;press('up');
    T.undoFixed('task1');eq(T.state.totalLogged,0,'full from zero undoes in one action');
    eq(b.errors,[],'no errors'); b.w.close();
  });

  await group('43 safe restore, storage failures, rollback, checksums and share cancellation', async()=>{
    const N=fakeNative(), b=await boot({native:N}), t=b.T, d=b.doc;
    const s=t.state;s.notes.task1='Keep this';t.renameFront('task1','Book');t.flushSave();
    const original=t.serializeState(),malformed=JSON.parse(original);
    malformed.fronts.task1.name='Tampered';
    for(const file of ['{"version":2}','{"version":1}',JSON.stringify(malformed),original.slice(0,-7)]){
      t.importBackupText(file);await flush();ok(!d.querySelector('.modal-box'),'invalid backup blocked before confirmation');
    }
    d.getElementById('share-backup-btn').click();await flush();eq(t.state.lastBackupISO,null,'cancelled share does not stamp a save');
    t.logFixed('task1');t.renameFront('task1','Newer');t.flushSave();
    t.importBackupText(original);await flush();
    eq(d.querySelectorAll('.modal-box .insight-kpi').length,6,'file preview reports six measures before replacement');
    clickModal(b,'استبدال');await flush();
    eq(t.state.fronts.task1.name,'Book','first import took effect');
    ok(!d.querySelector('#undo-restore').hidden,'there is a rollback slot');
    d.querySelector('#undo-restore').click();await flush();clickModal(b,'استبدال');await flush();
    eq([t.state.fronts.task1.name,t.state.notes.task1,t.state.totalLogged],['Newer','Keep this',1],'undo restores exact previous data');
    const prior=b.ls.getItem(t.STORAGE_KEY),copy=b.ls.getItem(t.ROLLBACK);
    const proto=b.w.Storage.prototype,write=proto.setItem;
    proto.setItem=function(k,v){if(k===t.STORAGE_KEY)throw new b.w.DOMException('Quota','QuotaExceededError');return write.call(this,k,v);};
    t.importBackupText(original);await flush();clickModal(b,'استبدال');await flush();proto.setItem=write;
    eq(t.state.fronts.task1.name,'Newer','quota failure preserved live data');
    eq(b.ls.getItem(t.STORAGE_KEY),prior,'failed commit preserved disk root');
    eq(b.ls.getItem(t.ROLLBACK),copy,'failed commit preserved undo slot');
    const root=JSON.parse(prior);ok(root.parts&&!root.prefs&&!root.displaySettings&&!root.ledger,'core separate from prefs and journal');
    ok(!!b.ls.getItem('hayklor.23.prefs'+root.parts.prefs),'prefs on disk');
    b.dom.window.close();
  });
  await group('44 archive and unarchive without penalties, duplicate IDs or note loss',async()=>{
    const b=await boot(), t=b.T,s=t.state;
    s.notes.task1='درس 18';t.renameFront('task1','Study');t.logFixed('task1',.5);
    t.archiveTask('task1');
    ok(!s.fronts.task1&&!s.schedule.fixed.includes('task1')&&!s.currentAssignment.fixed.includes('task1'),'removed from assignment and schedule');
    eq([s.archived.task1.stat,s.archived.task1.note],[.5,'درس 18'],'archived progress and notes');
    t.archiveTask('task13');t.archiveTask('task10');t.archiveTask('task7');
    ok(!s.schedule.daily.some(e=>e.frontId==='task13')&&!s.currentAssignment.groups.muscle&&!s.schedule.groups[2].companions.task8,'daily, rotation, companion detached');
    b.clock.advance(48*6*HOUR);t.catchUpNow();t.flushSave();
    eq(s.archived.task1.stat,.5,'six cycles without deductions');
    const snap=t.parseBackupText(t.serializeState());
    eq(snap.archived.task1.task.name,'Study','archive in export');
    const b2=await boot({ls:snapshotLS(b),offset:b.clock.offset}),t2=b2.T;
    t2.unarchive('task1');t2.unarchive('task1');
    eq([t2.state.stats.task1,t2.state.notes.task1,t2.state.fronts.task1.name],[.5,'درس 18','Study'],'restored after restart');
    ok(!t2.state.schedule.fixed.includes('task1')&&!t2.state.archived.task1,'no surprise reschedule or duplicate');
    t2.showTask('task1');ok(!!b2.doc.querySelector('.insight-chart svg'),'task chart survives archive');
    eq(b.errors.concat(b2.errors),[],'no errors');b.dom.window.close();b2.dom.window.close();
  });
  await group('45 preview equals exact deltas, incl. floors, mixed repeats, companion, undo and guard',async()=>{
    const b=await boot(),t=b.T,s=t.state;
    fill(t,5);s.stats.task13=.75;s.stats.task2=0;
    t.logFixed('task1',.5);t.logDailyEntry('task13',0,.5);t.logDailyEntry('task13',1,1);
    t.logGroup('alt',1);t.undoGroup('alt');
    const entries=t.settlement(true,1,false);
    near(entries.find(x=>x.id==='task13').ticks,.75+1.5,'multiple losses clamped at zero');
    near(entries.find(x=>x.id==='task1').loss,0,'half preserved');
    near(entries.find(x=>x.id==='task10').ticks,1,'companion loses exactly one');
    ok(t.settlement(true,1,true).every(x=>x.loss===0&&x.ticks===0),'all protected');
    const before={...s.stats};
    s.prefs.earlyStartGuard=false;t.forceNextCycle();await flush();
    eq(b.doc.querySelectorAll('.insight-line').length,entries.length,'all affected tasks rendered');
    b.doc.querySelector('.modal-btn.danger').click();await flush();
    for(const item of entries)near(before[item.id]-s.stats[item.id],item.ticks,'loss matched for '+item.id);
    const h=t.historyRows();eq(h.length,1,'single closed cycle');
    eq([h[0].full,h[0].half],[1,2],'undo removed full and linked counts');
    eq(h[0].rows.task13.slice(4,6),[5,1.5],'daily denominator and credit');near(h[0].rows.task13[2],2.25,'actual deductions');
    t.logGroup('muscle',.5);t.logGroup('muscle',.5);t.undoGroup('muscle');
    eq(s.book.rows.task10.slice(0,2),[0,1],'companion mirrors effective step');eq(s.book.half,1,'companion not double-counted globally');
    b.dom.window.close();
  });
  await group('46 long-term report windows, compaction, rewind, lazy load and migration',async()=>{
    const b=await boot(),t=b.T,s=t.state;
    const advance=n=>{b.clock.advance(48*n*HOUR);t.catchUpNow();};
    t.logFixed('task1',.5);advance(29);
    eq(t.completedReports().length,0,'wait until the 30th closure');advance(1);
    eq(t.completedReports().map(r=>[r.n,r.end]),[[1,30]],'exact first boundary');
    ok(t.stumble('previous',t.timeText(new b.w.Date(b.now()+HOUR))),'rewind at report boundary');
    eq(t.completedReports().length,0,'rewound cycle excluded from totals');
    t.undoReturn();eq(t.completedReports().length,1,'report restored on cancel');
    t.logFixed('task1');advance(30);
    let blocks=t.completedReports();
    eq(blocks.map(r=>[r.n,r.end]),[[1,30],[31,60]],'non-overlapping comparison blocks');
    near(blocks[0].rows.task1[5],.5,'half credit reported in first period');near(blocks[1].rows.task1[5],1,'full in second');
    t.showReport(blocks,1);ok(b.doc.querySelector('.insight-line small'),'task comparison');b.doc.querySelector('.modal-btn').click();
    advance(120);t.flushSave();
    eq(t.completedReports().length,6,'180 cycles across offline windows');
    ok(t.historyOf(s).cycles.length<=120&&t.historyOf(s).blocks.length===2,'older dates compact into 30-cycle rows');
    near(t.completedReports()[0].rows.task1[5],.5,'compaction retains credits');
    eq(t.completedReports()[5].rows.task13[4],300,'ten daily slots per cycle');
    var ls=snapshotLS(b),r=JSON.parse(ls[t.STORAGE_KEY]);ok(!!ls['hayklor.23.log'+r.parts.log],'dedicated journal key');
    const b2=await boot({ls,offset:b.clock.offset});
    ok(!b2.T.state._ledger,'no journal parsed on cold start');b2.T.showTask('task1');
    ok(!!b2.T.state._ledger,'journal fetched on first request');
    eq(b2.T.completedReports().length,6,'reload lost no reports');
    const imported=t.parseBackupText(t.serializeState());eq(t.historyOf(imported).blocks.length,2,'compressed history survives export');
    eq(b.errors.concat(b2.errors),[],'no errors');
    b.dom.window.close();b2.dom.window.close();
  });
  await group('47 recurring successors follow the shifted clock and cancel independently',async()=>{
    const N=fakeNative(),b=await boot({native:N}), t=b.T,s=t.state;
    s.prefs.reminders={cycle:true,daily:true,newCycle:true};t.syncReminders();
    const calls=id=>N.calls.filter(v=>v[0]==='schedule'&&v[1]===id).at(-1);
    for(let [id,h]of [[4901,90],[4902,47],[4903,96]])eq(+calls(id)[2],Date.parse(s.cycleStartISO)+h*HOUR,'successor at '+h+' hours');
    for(let d of s.schedule.daily)for(let i=0;i<d.segments;i++)t.logDailyEntry(d.frontId,i);
    ok(N.calls.filter(v=>v[1]===4802).at(-1)[0]==='cancel','current daily cancelled');
    ok(N.calls.filter(v=>v[1]===4902).at(-1)[0]==='schedule','tomorrow still scheduled');
    s.prefs.reminders.daily=false;t.syncReminders();
    ok(N.calls.filter(v=>v[1]===4902).at(-1)[0]==='cancel','future daily cancelled with switch');
    eq(b.errors,[],'no reminder errors');b.dom.window.close();
  });

  // ---------------- summary ----------------
  const pass = results.filter(r => r.pass).length, fail = results.length - pass;
  console.log(`\nTOTAL: ${pass} passed, ${fail} failed, ${results.length} checks`);
  fs.writeFileSync(path.join(__dirname, 'last-results.json'), JSON.stringify(results, null, 1));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('SUITE ERROR', e); process.exit(2); });
