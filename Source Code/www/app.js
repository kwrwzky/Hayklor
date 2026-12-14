/* =====================================================================
   HAYCLOR OS — 48-hour cycle system · Neo-Deco Neon edition
   One IIFE, no dependencies. Sections:
     ENGINE   config · state · normaliser · persistence · time model · actions · management
     SHARED   formatting · management panels · roadmap · notes
     UI       boot · tabs · dial · cards · daily · performance · themes · snackbar · reminders · native hooks
     DIALOGS  in-app confirm · backup/restore · cycle clock · reset
     TOUR     guided tour
     INIT
   ===================================================================== */
(function(){
var switchLanguage;
window.HayklorI18n.start(function(initialLanguage,initialPack,first){
  if(!first){switchLanguage(initialLanguage,initialPack);return;}
(function(){
  var lang=initialLanguage, L=initialPack;
  initialPack=null;
  // Presentation only. CSS lengths, form values and saved numbers stay machine-readable.
  function displayNumber(value){
    var s=String(value);
    return /^(fr|es|de)$/.test(lang)?s.replace('.',','):s;
  }
  function tr(template){
    var args=arguments;
    return template.replace(/\{(\d+)\}/g,function(_,n){var v=args[1+Number(n)];return typeof v==='number'?displayNumber(v):v;});
  }
  var dates,stamps,shortDates;
  function updateFormats(){
    var locale={ar:'en-GB',en:'en-GB',fr:'fr-FR',es:'es-ES',de:'de-DE',zh:'zh-CN',ko:'ko-KR'}[lang];
    dates=new Intl.DateTimeFormat(locale);
    stamps=new Intl.DateTimeFormat(locale,{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
    shortDates=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short'});
  }
  function shortDate(d){return lang==='ar'?d.getDate()+'/'+(d.getMonth()+1):shortDates.format(d);}
  function cycleName(n){return tr(L.cyclePrefix,n);}
  updateFormats();
  // Track just the built-in labels. A rename unlinks its ID, even if the
  // new name happens to match the default in a different language.
  // The Arabic constants below identify unmodified pre-2.2 saves only.
  function seedLabels(legacy){
    var names={},cats=['phys','cog','daily','social','uncategorized'],groups=['alt','rot','muscle'];
    var catNames=legacy?['بدني','معرفي','يومي وروحي','تواصل وذات','غير مصنف']:
      [L.physical,L.learning,L.spiritual,L.social,L.uncategorized];
    var groupNames=legacy?['مجموعة تبادل (كل دورتين)','مجموعة تدوير (كل ٣ دورات)','مجموعة مع جبهة مرافقة']:
      [L.alternating,L.rotating,L.withLink];
    for(var i=1;i<=13;i++) names['task'+i]=legacy?'المهمة '+i:tr(L.taskN,i);
    cats.forEach(function(k,j){names[k]=catNames[j];});
    groups.forEach(function(k,j){names[k]=groupNames[j];});
    return names;
  }
  function localizeSeeds(s){
    var was=s.seedLabels && typeof s.seedLabels==='object'?s.seedLabels:seedLabels(true);
    var next=seedLabels(false),active={};
    function sync(item,key,field){
      if(!item||!Object.prototype.hasOwnProperty.call(next,key)||typeof was[key]!=='string')return;
      if(item[field]===was[key]){
        item[field]=next[key];
        active[key]=next[key];
      }
    }
    Object.keys(s.fronts).forEach(function(id){if(/^task\d+$/.test(id)) sync(s.fronts[id],id,'name');});
    Object.keys(s.archived||{}).forEach(function(id){if(/^task\d+$/.test(id)) sync(s.archived[id].task,id,'name');});
    s.categories.forEach(function(c){if(/^(phys|cog|daily|social|uncategorized)$/.test(c.id))sync(c,c.id,'name');});
    s.schedule.groups.forEach(function(g){if(/^(alt|rot|muscle)$/.test(g.id))sync(g,g.id,'label');});
    [s,s.previousCycle,s.returnPoint].forEach(function(frame){
      var labels=frame&&frame.currentAssignment&&frame.currentAssignment.labels;
      if(labels) ['alt','rot','muscle'].forEach(function(k){if(typeof was[k]==='string'&&labels[k]===was[k])labels[k]=next[k];});
    });
    s.seedLabels=active;
  }
  function userNamed(id){
    if(state.seedLabels)delete state.seedLabels[id];
  }
  switchLanguage=function(code,strings){
    var box=document.getElementById('language-settings');
    var focus=box.querySelector('[aria-pressed="true"]');
    lang=code; L=strings; updateFormats();
    if(!state) return;
    var anchor=box.getBoundingClientRect().top;
    localizeSeeds(state);
    resetUiMemory(); hideToast(false); renderAll(); flushSave();
    if(tourActive) showTourStep(tourIndex);
    else if(box.open && focus){
      // Keep the option in view while fonts and reading direction change.
      var shift=box.getBoundingClientRect().top-anchor;
      if(shift) window.scrollBy(0,shift);
      var r=focus.getBoundingClientRect();
      if(r.bottom>window.innerHeight-80||r.top<65) focus.scrollIntoView({block:'center'});
    }
  };

  /* ============ CONFIG ============ */
  var CYCLE_HOURS = 48;
  var CYCLE_MS = CYCLE_HOURS * 3600 * 1000;
  var DAY_MS = 24 * 3600 * 1000;               // daily windows: two per cycle, at 48:00 and 24:00 of the countdown
  var GUARD_MIN_REMAINING_MS = 6 * 3600 * 1000; // early-start guard is only usable while MORE than this is left
  var STORAGE_KEY = 'life-os-state-v1';
  var RECOVERY_KEY = 'life-os-state-v1-recovery';

  // Categories are now user-editable state (see defaultCategories/state.categories),
  // not a fixed constant. This is only the starting set for a brand-new install.
  function defaultCategories(){
    return [
      { id:'phys',   name:L.physical,        color:'var(--amber)',    protected:false },
      { id:'cog',    name:L.learning,       color:'var(--cyan)',     protected:false },
      { id:'daily',  name:L.spiritual,  color:'var(--violet)',   protected:false },
      { id:'social', name:L.social,  color:'var(--phosphor)', protected:false },
      { id:'uncategorized', name:L.uncategorized, color:'var(--muted-2)', protected:true }
    ];
  }
  var CATEGORY_COLOR_CYCLE = ['var(--amber)','var(--cyan)','var(--violet)','var(--phosphor)'];
  function colorForNewCategory(index){ return CATEGORY_COLOR_CYCLE[index % CATEGORY_COLOR_CYCLE.length]; }
  // Always shows "uncategorized" last, regardless of where it sits in the array.
  function orderedCategories(){
    var normal = state.categories.filter(function(c){ return !c.protected; });
    var protectedOnes = state.categories.filter(function(c){ return c.protected; });
    return normal.concat(protectedOnes);
  }
  function findCategory(id){ return state.categories.find(function(c){ return c.id===id; }); }

  // Curated themes (Neo-Deco Neon). Each id is a complete palette in app.css ([data-theme="..."]).
  var THEMES = [
    { id:'neon-deco', get name(){return L.neonDeco},    bg:'#08080f', neon:'#00e5ff', a2:'#ff2bd6', gold:'#e9c46a' },
    { id:'gilded',    get name(){return L.gilded}, bg:'#080a16', neon:'#f0c75e', a2:'#3fd6c6', gold:'#f6dfa0' },
    { id:'phosphor',  get name(){return L.phosphor},     bg:'#060b09', neon:'#5dffb1', a2:'#ffb547', gold:'#e9c46a' },
    { id:'synthwave', get name(){return L.synthwave},     bg:'#0c0614', neon:'#ff4fd8', a2:'#00e5ff', gold:'#ffd166' },
    { id:'glacier',   get name(){return L.glacier},        bg:'#070a10', neon:'#8fd8ff', a2:'#c3b2ff', gold:'#e3e8f2' },
    { id:'crimson',   get name(){return L.crimson},        bg:'#0c0607', neon:'#ff4775', a2:'#ffb547', gold:'#f3c969' },
    { id:'amber',     get name(){return L.amber},      bg:'#0c0805', neon:'#ffb000', a2:'#ff5a36', gold:'#ffe29a' },
    { id:'acid',      get name(){return L.acid},         bg:'#070905', neon:'#c8ff00', a2:'#8f5cff', gold:'#f4ff9e' },
    { id:'cobalt',    get name(){return L.cobalt},       bg:'#05070f', neon:'#5b86ff', a2:'#ff6f61', gold:'#e9c46a' },
    { id:'royal',     get name(){return L.royal},         bg:'#0a0714', neon:'#b18cff', a2:'#ffcf5c', gold:'#f5d98b' },
    { id:'ink',       get name(){return L.ink},     bg:'#070707', neon:'#f2f4f8', a2:'#ff3b47', gold:'#c7ccd6' },
    { id:'rose',      get name(){return L.rose},          bg:'#0e080c', neon:'#ff9ec8', a2:'#8ff5c6', gold:'#ffd9b3' },
    { id:'emerald',   get name(){return L.emerald},   bg:'#04130d', neon:'#e9c27a', a2:'#2fd895', gold:'#f6e2b4' },
    { id:'bordeaux',  get name(){return L.bordeaux}, bg:'#13050b', neon:'#f4b69e', a2:'#ff3d7f', gold:'#fadfbf' },
    { id:'sapphire',  get name(){return L.sapphire},   bg:'#040a1e', neon:'#dfe8ff', a2:'#3d7bff', gold:'#c9a96e' }
  ];

  // Seed data used for a brand-new tool AND to reconstruct an old (v1) save.
  // Everything here becomes fully editable state afterward — this is just the start point.
  var SEED_FRONTS = {
    task1:  { get name(){return tr(L.taskN,1)},  cluster:'cog',    tickRate:0.05 },
    task2:  { get name(){return tr(L.taskN,2)},  cluster:'cog',    tickRate:0.08 },
    task3:  { get name(){return tr(L.taskN,3)},  cluster:'cog',    tickRate:0.08 },
    task4:  { get name(){return tr(L.taskN,4)},  cluster:'social', tickRate:0.12 },
    task5:  { get name(){return tr(L.taskN,5)},  cluster:'social', tickRate:0.12 },
    task6:  { get name(){return tr(L.taskN,6)},  cluster:'social', tickRate:0.12 },
    task7:  { get name(){return tr(L.taskN,7)},  cluster:'phys',   tickRate:0.12 },
    task8:  { get name(){return tr(L.taskN,8)},  cluster:'phys',   tickRate:0.12 },
    task9:  { get name(){return tr(L.taskN,9)},  cluster:'phys',   tickRate:0.12 },
    task10: { get name(){return tr(L.taskN,10)}, cluster:'phys',   tickRate:0.05 },
    task11: { get name(){return tr(L.taskN,11)}, cluster:'daily',  tickRate:0.03 },
    task12: { get name(){return tr(L.taskN,12)}, cluster:'daily',  tickRate:0.03 },
    task13: { get name(){return tr(L.taskN,13)}, cluster:'daily',  tickRate:0.01 }
  };
  // Only the schedule understands a rest slot. It can occur more than once and never has stats.
  var SKIP_TURN = '@skip';
  function memberCompanion(g, id){
    if(!g || !id || id===SKIP_TURN) return null;
    return (g.companions && Object.prototype.hasOwnProperty.call(g.companions,id))
      ? g.companions[id] || null : g.companion || null;
  }
  function normaliseGroup(g, hasFront){
    var seen = Object.create(null), map = Object.create(null);
    g.members = (Array.isArray(g.members) ? g.members : []).filter(function(id){
      if(id===SKIP_TURN) return true;
      if(!hasFront(id) || seen[id]) return false;
      seen[id] = true;
      return true;
    });
    g.members.forEach(function(id){
      if(id===SKIP_TURN) return;
      var cid = memberCompanion(g,id);
      if(hasFront(cid) && !seen[cid]) map[id] = cid;
    });
    g.companions = map;
    g.companion = null; // the old shared value was copied only to the members already present
  }
  function mark(v){ return v===0.5 ? 0.5 : (v===true || v===1); }
  function amount(v){ return Number(mark(v)); }
  function copyData(v){ return JSON.parse(JSON.stringify(v)); }

  function seedSchedule(){
    return {
      fixed: ['task1'],
      groups: [
        { id:'alt',    label:L.alternating,     members:['task2','task3'], companions:{}, companion:null },
        { id:'rot',    label:L.rotating,    members:['task4','task5','task6'], companions:{}, companion:null },
        { id:'muscle', label:L.withLink,        members:['task7','task8','task9'], companions:{ task7:'task10', task8:'task10', task9:'task10' }, companion:null }
      ],
      daily: [
        { frontId:'task11', segments:1 },
        { frontId:'task12', segments:1 },
        { frontId:'task13', segments:5, segmentLabels:['1','2','3','4','5'] }
      ]
    };
  }

  /* ============ STATE ============ */
  var state = null;

  function localDateStr(d){
    var y=d.getFullYear(), m=('0'+(d.getMonth()+1)).slice(-2), dd=('0'+d.getDate()).slice(-2);
    return y+'-'+m+'-'+dd;
  }

  function cloneFronts(){
    var f = {};
    Object.keys(SEED_FRONTS).forEach(function(k){
      f[k] = { name:SEED_FRONTS[k].name, cluster:SEED_FRONTS[k].cluster, tickRate:SEED_FRONTS[k].tickRate };
    });
    return f;
  }

  // HTML-escape for anything user-controlled that is placed into innerHTML
  function esc(s){
    return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }
  // only theme tokens or hex colours may reach a style attribute
  function safeColor(c){
    return (typeof c === 'string' && /^(var\(--[a-z0-9-]+\)|#[0-9a-fA-F]{3,8})$/.test(c)) ? c : 'var(--muted-2)';
  }

  // Everything the CURRENT cycle needs is captured here when the cycle begins (active member, companion and
  // label of every group). Later schedule edits therefore cannot change what this cycle owes or decays.
  function assignmentFor(schedule, n){
    var fixed = schedule.fixed.slice();
    var groups = {}, companions = {}, labels = {}, skipped = [];
    schedule.groups.forEach(function(g){
      if(g.members.length>0){
        var mid = g.members[(n-1) % g.members.length];
        if(mid === SKIP_TURN){ skipped.push(g.id); return; }
        groups[g.id] = mid;
        companions[g.id] = memberCompanion(g, mid);
        labels[g.id] = g.label;
      }
    });
    return { fixed:fixed, groups:groups, companions:companions, labels:labels, skipped:skipped };
  }
  function resolveAssignment(n){ return assignmentFor(state.schedule, n); }

  function buildCycleFlags(assign){
    assign = assign || state.currentAssignment;
    var flags = { fixed:{}, groups:{}, free:false, rec:{} };
    assign.fixed.forEach(function(id){ flags.fixed[id]=false; });
    Object.keys(assign.groups).forEach(function(gid){ flags.groups[gid]=false; });
    return flags;
  }

  // Keeps the marks of the current daily window but resizes them to the LIVE schedule.daily
  // (a daily front was added / removed / given a different number of segments).
  function reconcileDailyFlags(s){
    s = s || state;
    var fresh = {}, rec = {};
    s.schedule.daily.forEach(function(entry){
      var old = (s.dailyFlags && Array.isArray(s.dailyFlags[entry.frontId])) ? s.dailyFlags[entry.frontId] : [];
      var arr = [];
      for(var i=0;i<entry.segments;i++) arr.push(mark(old[i]));
      fresh[entry.frontId] = arr;
      var oldRec = s.dailyRec && s.dailyRec[entry.frontId];
      if(oldRec && typeof oldRec === 'object'){
        var r = {};
        arr.forEach(function(done,i){
          if(done) r[i] = cleanSteps(oldRec[i], done);
        });
        if(Object.keys(r).length) rec[entry.frontId] = r;
      }
    });
    s.dailyFlags = fresh;
    s.dailyRec = rec;
  }
  // A new daily window begins: every mark is cleared.
  function resetDailyFlags(s){
    s = s || state;
    var fresh = {};
    s.schedule.daily.forEach(function(entry){ fresh[entry.frontId] = new Array(entry.segments).fill(false); });
    s.dailyFlags = fresh;
    s.dailyRec = {};
  }

  function defaultDisplaySettings(){
    return { theme:'neon-deco', zoom:1, weight:500, glow:'neon' };
  }

  function defaultPrefs(){ return { earlyStartGuard:true, reminders:{ cycle:false, daily:false, newCycle:false } }; }

  // Pure builder: returns a brand-new state object and touches no globals.
  function makeFreshState(){
    var now = Date.now();
    var fronts = cloneFronts();
    var schedule = seedSchedule();
    var stats = {};
    Object.keys(fronts).forEach(function(k){ stats[k]=0; });
    var s = {
      version:2,
      cycleNumber:1,
      cycleStartISO: new Date(now).toISOString(),
      dailyWindowStartISO: new Date(now).toISOString(),
      fronts: fronts,
      categories: defaultCategories(),
      schedule: schedule,
      currentAssignment: assignmentFor(schedule, 1),
      cycleFlags: null,
      freeTarget: null,
      dailyFlags: {},
      dailyRec: {},
      stats: stats,
      totalLogged: 0,
      cycleHistory: [],
      lastBackupISO: null,
      displaySettings: defaultDisplaySettings(),
      prefs: defaultPrefs(),
      notes: {}
    };
    s.seedLabels=seedLabels(false);
    s.cycleFlags = buildCycleFlags(s.currentAssignment);
    resetDailyFlags(s);
    return dataModel(s,true);
  }
  function freshState(){ state = makeFreshState(); return state; }

  // v1 -> v2. Pure: returns the migrated object, never assigns the global state
  // (callers must run it through reconcileSchema before use).
  function migrateV1(old){
    var fronts = cloneFronts();
    var schedule = seedSchedule();
    var n = Math.max(1, Math.floor(Number(old.cycleNumber)) || 1);
    var assign = assignmentFor(schedule, n);
    var cycleFlags = buildCycleFlags(assign);
    cycleFlags.free = !!(old.cycleFlags && old.cycleFlags.free);
    var stats = {};
    Object.keys(fronts).forEach(function(k){ stats[k] = 0; });
    return {
      version:2,
      cycleNumber:n,
      cycleStartISO: old.cycleStartISO,
      fronts: fronts,
      categories: defaultCategories(),
      schedule: schedule,
      currentAssignment: assign,
      cycleFlags: cycleFlags,
      freeTarget: old.freeTarget || null,
      dailyFlags: {},
      stats: stats,
      totalLogged: old.totalLogged || 0,
      cycleHistory: old.cycleHistory || [],
      lastBackupISO: old.lastBackupISO || null,
      displaySettings: defaultDisplaySettings(),
      notes: {}
    };
  }

  // Defensive normaliser for ANY state that did not come from this very session:
  // localStorage written by an older build, an imported backup, a hand-edited file.
  // It repairs what it can and never reads the global `state`. Throws only if `s` is not an object.
  function reconcileSchema(s, frameOnly){
    if(!s || typeof s !== 'object' || Array.isArray(s)) throw new Error('state is not an object');
    var now = Date.now();
    var isObj = function(x){ return !!x && typeof x === 'object' && !Array.isArray(x); };
    var num = function(x, d){ x = Number(x); return isFinite(x) ? x : d; };
    var str = function(x, d){ return (typeof x === 'string' && x.trim()) ? x : d; };
    s.version = 2;
    delete s.dailyDate; // legacy calendar-day field: daily windows now hang off the cycle clock

    // --- fronts / categories
    if(!isObj(s.fronts)) s.fronts = cloneFronts();
    Object.keys(s.fronts).forEach(function(fid){
      var f = s.fronts[fid];
      if(!isObj(f) || !fid || fid in Object.prototype || fid===SKIP_TURN){ delete s.fronts[fid]; return; }
      f.name = str(f.name, L.task);
      if(typeof f.cluster !== 'string') f.cluster = 'uncategorized';
      f.tickRate = Math.min(5, Math.max(0.01, num(f.tickRate, 0.1)));
    });
    var hasFront = function(id){ return typeof id === 'string' && Object.prototype.hasOwnProperty.call(s.fronts, id); };
    var uniq = function(arr){
      var seen = {};
      return (Array.isArray(arr) ? arr : []).filter(function(id){ if(!hasFront(id) || seen[id]) return false; seen[id] = true; return true; });
    };

    if(!Array.isArray(s.categories)) s.categories = defaultCategories();
    var seenCat = {};
    s.categories = s.categories.filter(function(c){
      if(!isObj(c) || typeof c.id !== 'string' || !c.id || seenCat[c.id]) return false;
      seenCat[c.id] = true;
      c.name = str(c.name, L.category);
      c.color = safeColor(c.color);
      c.protected = (c.id === 'uncategorized') || !!c.protected;
      return true;
    });
    if(!seenCat.uncategorized) s.categories.push({ id:'uncategorized', name:L.uncategorized, color:'var(--muted-2)', protected:true });
    Object.keys(s.fronts).forEach(function(fid){
      if(!s.categories.some(function(c){ return c.id === s.fronts[fid].cluster; })) s.fronts[fid].cluster = 'uncategorized';
    });

    // --- progress (stored as tick counts, never above the 100% ceiling)
    if(!isObj(s.stats)) s.stats = {};
    Object.keys(s.stats).forEach(function(fid){ if(!hasFront(fid)) delete s.stats[fid]; });
    Object.keys(s.fronts).forEach(function(fid){
      s.stats[fid] = Math.max(0, Math.min(100 / s.fronts[fid].tickRate, num(s.stats[fid], 0)));
    });

    // --- schedule
    if(!isObj(s.schedule)) s.schedule = seedSchedule();
    var sch = s.schedule;
    sch.fixed = uniq(sch.fixed);
    var seenG = {};
    sch.groups = (Array.isArray(sch.groups) ? sch.groups : []).filter(function(g){
      if(!isObj(g)) return false;
      if(typeof g.id !== 'string' || !g.id || seenG[g.id]) g.id = genId('g');
      seenG[g.id] = true;
      g.label = str(g.label, L.group);
      normaliseGroup(g,hasFront);
      return true;
    });
    var seenD = {};
    sch.daily = (Array.isArray(sch.daily) ? sch.daily : []).filter(function(e){
      if(!isObj(e) || !hasFront(e.frontId) || seenD[e.frontId]) return false;
      seenD[e.frontId] = true;
      e.segments = Math.min(10, Math.max(1, Math.floor(num(e.segments, 1))));
      if(Array.isArray(e.segmentLabels)) e.segmentLabels = e.segmentLabels.slice(0, 10).map(function(x){ return String(x); });
      else delete e.segmentLabels;
      return true;
    });

    // --- cycle clock
    s.cycleNumber = Math.max(1, Math.floor(num(s.cycleNumber, 1)));
    var cs = Date.parse(s.cycleStartISO);
    if(!isFinite(cs)) cs = now;
    s.cycleStartISO = new Date(cs).toISOString();

    // --- the assignment the current cycle is running on (rebuilt from the schedule only if missing/damaged)
    var a = s.currentAssignment;
    if(!isObj(a) || !Array.isArray(a.fixed) || !isObj(a.groups)) a = assignmentFor(sch, s.cycleNumber);
    a.fixed = uniq(a.fixed);
    Object.keys(a.groups).forEach(function(gid){ if(!hasFront(a.groups[gid]) || gid in Object.prototype) delete a.groups[gid]; });
    var liveGroup = function(gid){ return sch.groups.filter(function(g){ return g.id === gid; })[0]; };
    if(!isObj(a.companions)){
      a.companions = {}; // saves from before the snapshot existed: take the live companion once
      Object.keys(a.groups).forEach(function(gid){ var g = liveGroup(gid); a.companions[gid] = memberCompanion(g,a.groups[gid]); });
    }
    Object.keys(a.companions).forEach(function(gid){ if(!a.groups[gid] || !hasFront(a.companions[gid]) || a.groups[gid]===a.companions[gid]) a.companions[gid] = null; });
    if(!isObj(a.labels)){
      a.labels = {};
      Object.keys(a.groups).forEach(function(gid){ var g = liveGroup(gid); a.labels[gid] = g ? g.label : L.rotation; });
    }
    a.skipped = (Array.isArray(a.skipped) ? a.skipped : []).filter(function(id){
      return typeof id==='string' && !a.groups[id];
    });
    s.currentAssignment = a;

    var f = isObj(s.cycleFlags) ? s.cycleFlags : {};
    var fFixed = isObj(f.fixed) ? f.fixed : {}, fGroups = isObj(f.groups) ? f.groups : {};
    s.cycleFlags = { fixed:{}, groups:{}, free: mark(f.free), rec: {} };
    a.fixed.forEach(function(id){ s.cycleFlags.fixed[id] = mark(fFixed[id]); restoreRec('f:'+id, s.cycleFlags.fixed[id]); });
    Object.keys(a.groups).forEach(function(gid){ s.cycleFlags.groups[gid] = mark(fGroups[gid]); restoreRec('g:'+gid, s.cycleFlags.groups[gid]); });
    s.freeTarget = hasFront(s.freeTarget) ? s.freeTarget : null;
    if(!s.freeTarget) s.cycleFlags.free = false;
    if(s.cycleFlags.free === false) s.freeTarget = null;
    restoreRec('x',s.cycleFlags.free);
    function restoreRec(k,v){
      if(v) s.cycleFlags.rec[k] = cleanSteps(isObj(f.rec) ? f.rec[k] : null,v);
    }

    // --- daily window: marks + the moment the window began
    if(!isObj(s.dailyFlags)) s.dailyFlags = {};
    reconcileDailyFlags(s);
    var ws = Date.parse(s.dailyWindowStartISO);
    if(!isFinite(ws)) ws = cs + DAY_MS * Math.floor((now - cs) / DAY_MS); // older save: start in the window that contains "now" on the cycle's 24h grid
    s.dailyWindowStartISO = new Date(ws).toISOString();

    // --- counters, history, backup stamp
    s.totalLogged = Math.max(0, Math.floor(2*num(s.totalLogged, 0))/2);
    s.cycleHistory = (Array.isArray(s.cycleHistory) ? s.cycleHistory : [])
      .filter(function(h){ return isObj(h) && isFinite(Number(h.n)) && isFinite(Number(h.ratio)); })
      .map(function(h){ var row = { n: Math.floor(Number(h.n)), ratio: Math.min(1, Math.max(0, Number(h.ratio))) };
        if(h.rest===true) row.rest = true;
        if(Number.isInteger(h.skipped) && h.skipped>0) row.skipped = Math.min(10,h.skipped);
        return row; })
      .slice(-45);
    var lb = Date.parse(s.lastBackupISO);
    s.lastBackupISO = isFinite(lb) ? new Date(lb).toISOString() : null;

    // --- display settings (a retired bgImage field is dropped) and preferences
    var dd = defaultDisplaySettings();
    var d = isObj(s.displaySettings) ? s.displaySettings : dd;
    d.zoom = Math.min(1.5, Math.max(0.8, num(d.zoom, dd.zoom)));
    d.weight = Math.min(900, Math.max(300, num(d.weight, dd.weight)));
    if(!THEMES.some(function(t){ return t.id === d.theme; })) d.theme = dd.theme;
    if(['off','soft','neon'].indexOf(d.glow) === -1) d.glow = dd.glow;
    delete d.bgImage; delete d.bgTheme; delete d.accent; delete d.clarity; // retired REV 3.0 display fields
    s.displaySettings = d;
    var p = isObj(s.prefs) ? s.prefs : {};
    var rem = isObj(p.reminders) ? p.reminders : {};
    s.prefs = {
      earlyStartGuard: (typeof p.earlyStartGuard === 'boolean') ? p.earlyStartGuard : defaultPrefs().earlyStartGuard,
      reminders: { cycle: rem.cycle === true, daily: rem.daily === true, newCycle: rem.newCycle === true }
    };

    // --- notes (a note of a front that no longer exists is dropped)
    if(!isObj(s.notes)) s.notes = {};
    Object.keys(s.notes).forEach(function(fid){ if(!hasFront(fid) || typeof s.notes[fid] !== 'string') delete s.notes[fid]; });
    normaliseClockExtras(s,frameOnly);
    dataModel(s,false);
    if(!frameOnly) localizeSeeds(s);
    return s;
  }

  /* ============ PERSISTENCE ============ */
  /* Storage has a small live document, a separate settings document and a lazy journal.
     Commit the root pointer last. Loading a task does not load any old cycles. */
  var PART='hayklor.23.', ROLLBACK=PART+'beforeRestore', recovering=false,recoveryPresent=null;
  function own(o,k){return !!o && Object.prototype.hasOwnProperty.call(o,k);}
  function object(x){return x!==null && typeof x==='object' && !Array.isArray(x);}
  function validId(k){return typeof k==='string' && !!k && k.length<=150 && !(k in Object.prototype) && k!==SKIP_TURN;}
  function hidden(o,k,v){Object.defineProperty(o,k,{configurable:true,writable:true,value:v});return v;}
  function newBook(){return {rows:{},pauses:0,full:0,half:0};}
  function dataModel(s,fresh){
    if(!object(s.archived))s.archived={};
    if(!s.book||!object(s.book.rows))s.book=newBook();
    if(!Number.isSafeInteger(s.fromCycle)||s.fromCycle<1)s.fromCycle=s.cycleNumber;
    if(!isFinite(Date.parse(s.trackedISO)))s.trackedISO=new Date().toISOString();
    Object.keys(s.fronts).forEach(function(id){
      var f=s.fronts[id];
      if(fresh)f.born=s.trackedISO;
      if(!f.since)f.since=f.born||s.trackedISO;
      if(!Number.isFinite(f.base))f.base=Math.min(100,(s.stats[id]||0)*f.tickRate);
    });
    return s;
  }
  function readLayer(type,ref){
    if(ref!==0 && ref!==1)throw Error('layer ref');
    var val=JSON.parse(localStorage.getItem(PART+type+ref));
    if(!object(val))throw Error('missing layer');
    return val;
  }
  function historyOf(s){
    if(s._ledger)return s._ledger;
    var h=s.parts && s.parts.log!=null?readLayer('log',s.parts.log):{blocks:[],cycles:[]};
    if(!Array.isArray(h.blocks)||!Array.isArray(h.cycles))throw Error('journal');
    return hidden(s,'_ledger',h);
  }
  function changedHistory(s){hidden(s,'_changed',true);}
  function restoreLocal(s){
    if(s.parts){
      var prefs=readLayer('prefs',s.parts.prefs);
      s.prefs=prefs.prefs;s.displaySettings=prefs.displaySettings;
    }
    if(s.parts)hidden(s,'parts',s.parts);
    var h=s.ledger;delete s.ledger;delete s.fileInfo;
    s=reconcileSchema(s);
    if(h){hidden(s,'_ledger',h);changedHistory(s);}
    return s;
  }
  function writeLayers(s){
    var old;try{old=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');}catch(ignore){}
    var committed=old&&old.parts||{};
    var refs=Object.assign({},s.parts||{}), pending=[];
    function stage(key,str){
      var prev=committed[key];
      if((prev===0||prev===1)&&localStorage.getItem(PART+key+prev)===str){refs[key]=prev;return;}
      refs[key]=prev===0?1:0;
      pending.push([PART+key+refs[key],str]);
    }
    stage('prefs',JSON.stringify({prefs:s.prefs,displaySettings:s.displaySettings}));
    if(s._changed)stage('log',JSON.stringify(historyOf(s)));
    var doc=Object.assign({},s,{parts:refs});delete doc.displaySettings;delete doc.prefs;
    var json=JSON.stringify(doc);
    if(!pending.length && json===lastWrittenJSON)return;
    try{
      pending.forEach(function(p){localStorage.setItem(p[0],p[1]);});
      localStorage.setItem(STORAGE_KEY,json);
    }catch(e){
      pending.forEach(function(p){try{localStorage.removeItem(p[0]);}catch(ignore){}});
      throw e;
    }
    lastWrittenJSON=json;hidden(s,'parts',refs);hidden(s,'_changed',false);
    ['prefs','log'].forEach(function(k){
      if(committed[k]!=null && refs[k]!==committed[k]){
        try{localStorage.removeItem(PART+k+committed[k]);}catch(ignore){}
      }
    });
  }
  /* Journal rows are [full taps, half taps, lost ticks, lost percentage points,
     obligations, credit, high, closing value]. Totals retain peak and end, not their sum. */
  function emptyRow(){return [0,0,0,0,0,0,0,0];}
  function rowOf(rows,id){return rows[id]||(rows[id]=emptyRow());}
  function roundStat(v){return Math.round(v*1e6)/1e6;}
  function combine(dst,src){
    if(!src)return dst;
    for(var j=0;j<6;j++)dst[j]=roundStat(dst[j]+src[j]);
    dst[6]=Math.max(dst[6],src[6]);dst[7]=src[7];return dst;
  }
  function countedStep(slot,step,undo){
    if(undo&&!step.counted)return;
    if(!undo)step.counted=true;
    var at=step.v===1?0:1,k=at?'half':'full',dir=undo?-1:1;
    var book=state.book;
    [slot.who,slot.companion].forEach(function(id){
      if(!id||!state.fronts[id])return;
      var row=rowOf(book.rows,id);
      row[at]=Math.max(0,row[at]+dir);
    });
    book[k]=Math.max(0,book[k]+dir);
  }
  function markPeak(id){
    var r=rowOf(state.book.rows,id);
    r[6]=Math.max(r[6],roundStat(pct(id)));
  }
  // Both the preview and the actual settlement consume the same list. Companions
  // count for the individual task, never as a second tap or a second dial segment.
  function settlement(cycle,days,protectedStart){
    var out={},a=state.currentAssignment,f=state.cycleFlags;
    function add(id,val,count){
      if(!state.fronts[id])return;
      var item=out[id]||(out[id]={id:id,due:0,credit:0,empty:0,half:0});
      var v=amount(val);item.due+=count;item.credit+=v;item.empty+=count-(v>0?1:0);if(v===.5)item.half++;
    }
    if(cycle){
      a.fixed.forEach(function(id){add(id,f.fixed[id],1);});
      Object.keys(a.groups).forEach(function(gid){
        if(!state.fronts[a.groups[gid]])return;
        add(a.groups[gid],f.groups[gid],1);
        var cid=snapshotCompanion(a,gid);if(cid)add(cid,f.groups[gid],1);
      });
    }
    if(days)state.schedule.daily.forEach(function(e){
      var arr=state.dailyFlags[e.frontId]||[];
      for(var i=0;i<e.segments;i++)add(e.frontId,arr[i],days);
    });
    if(cycle&&f.free&&state.freeTarget&&!out[state.freeTarget]&&state.fronts[state.freeTarget]){
      out[state.freeTarget]={id:state.freeTarget,due:0,credit:0,empty:0,half:f.free===0.5?1:0};
    }
    return Object.keys(out).map(function(id){
      var x=out[id];x.ticks=protectedStart?0:Math.min(state.stats[id]||0,x.empty);
      x.loss=roundStat(x.ticks*state.fronts[id].tickRate);
      return x;
    });
  }
  function settle(items){
    items.forEach(function(x){
      markPeak(x.id);
      var r=rowOf(state.book.rows,x.id);
      r[2]=roundStat(r[2]+decay(x.id,x.ticks));r[3]=roundStat(r[3]+x.loss);
      r[4]+=x.due;r[5]+=x.credit;
    });
  }
  function rollup(entries){
    var o={n:entries[0].n,end:entries[entries.length-1].n,rows:{},full:0,half:0,pauses:0};
    entries.forEach(function(c){
      o.full+=c.full;o.half+=c.half;o.pauses+=c.pauses;
      Object.keys(c.rows).forEach(function(id){combine(rowOf(o.rows,id),c.rows[id]);});
    });
    return o;
  }
  function closeBook(){
    var n=state.cycleNumber,book=state.book,history=historyOf(state);
    // A previous-cycle rewind retains one future record until the user re-closes it.
    history.cycles=history.cycles.filter(function(c){return c.n<n;});
    Object.keys(state.fronts).forEach(function(id){
      markPeak(id);rowOf(book.rows,id)[7]=roundStat(pct(id));
    });
    book.n=n;book.end=n;
    history.cycles.push(book);
    if(history.cycles.length>120){
      history.blocks.push(rollup(history.cycles.splice(0,30)));
    }
    changedHistory(state);state.book=newBook();
  }
  function historyRows(){
    var h=historyOf(state);
    return h.blocks.concat(h.cycles).filter(function(e){return e.end<state.cycleNumber;});
  }
  function forgetHistory(id){
    var h=historyOf(state);
    h.blocks.concat(h.cycles).forEach(function(row){delete row.rows[id];});
    [state,state.previousCycle,state.returnPoint].forEach(function(s){if(s&&s.book)delete s.book.rows[id];});
    changedHistory(state);
  }

  // Plain localStorage — standalone, no Claude wrapper needed. Works when this file
  // is opened directly (e.g. added to the Android home screen).
  var bootNotice = null; // shown once after init if the saved data had to be set aside
  async function loadState(){
    var raw = null;
    try{ raw = localStorage.getItem(STORAGE_KEY); }catch(e){ console.error('storage read error', e); }
    if(raw){
      try{
        var parsed = JSON.parse(raw);
        if(parsed && parsed.version===2){ state = restoreLocal(parsed); return state; }
        if(parsed && parsed.version===1){ state = reconcileSchema(migrateV1(parsed)); return state; }
        throw new Error('unknown state version');
      }catch(e){
        // Never let an unreadable save be silently overwritten by the fresh state that follows:
        // keep the raw text under a separate key first.
        console.error('saved state unreadable', e);
        try{ if(!localStorage.getItem(RECOVERY_KEY)) localStorage.setItem(RECOVERY_KEY, raw); }catch(e2){}
        bootNotice = L.readError;
      }
    }
    return freshState();
  }

  var saveTimer = null;
  var lastSaveFailed = false;
  var lastWrittenJSON = null;
  function writeNow(){
    try{
      writeLayers(state);



      lastSaveFailed = false;
    }catch(e){
      console.error('storage write error', e);
      if(!lastSaveFailed) toast(L.writeError, true);
      lastSaveFailed = true;
    }
  }
  function saveState(){
    clearTimeout(saveTimer);
    saveTimer = setTimeout(writeNow, 150);
  }
  function flushSave(){
    clearTimeout(saveTimer);
    writeNow();
  }

  /* ============ GROWTH / DECAY ============ */
  function clampTicks(id, t){
    if(!state.fronts[id]) return 0;
    var maxTicks = 100 / state.fronts[id].tickRate;
    return Math.max(0, Math.min(maxTicks, t));
  }
  // Both return the amount that was ACTUALLY applied (0 when the front already sits on a limit),
  // so an undo can take back exactly what the completion gave.
  function decay(id, amount){
    if(!state.fronts[id]) return 0;
    var k = (typeof amount === 'number' && isFinite(amount)) ? Math.max(0, amount) : 1;
    var before = state.stats[id] || 0;
    state.stats[id] = clampTicks(id, before - k);
    return before - state.stats[id];
  }
  function grow(id, gain){
    if(!state.fronts[id]) return 0;
    var before = state.stats[id] || 0;
    state.stats[id] = clampTicks(id, before + (gain==null ? 1 : gain));
    return Math.max(0, state.stats[id] - before);
  }
  function pct(id){ if(!state.fronts[id]) return 0; return Math.min(100, (state.stats[id]||0) * state.fronts[id].tickRate); }

  function stageLabel(p){
    var en = function(s){ return '<span class="mono" style="font-size:0.5625rem;opacity:.75">('+s+')</span>'; };
    if(p<20) return L.transient+(lang==='ar'?' '+en('Transient'):'');
    if(p<40) return L.rise+(lang==='ar'?' '+en('Rise Time'):'');
    if(p<60) return L.overshoot+(lang==='ar'?' '+en('Overshoot'):'');
    if(p<80) return L.settling+(lang==='ar'?' '+en('Settling'):'');
    return L.steady + ' 🎯'+(lang==='ar'?' '+en('Steady State'):'');
  }

  function findGroup(gid){ return state.schedule.groups.find(function(g){ return g.id===gid; }); }


  /* ============ CYCLE / DAILY ADVANCE + DECAY ============ */
  var CLOCK_SKEW_MS = 5*60*1000; // a device clock that steps back by less than this is treated as ordinary drift
  var clockRepaired = false;     // set when the clock moved backwards and a start time had to be re-anchored

  // Companion of a group FOR THE CURRENT CYCLE — the value snapshotted when the cycle began.
  function snapshotCompanion(assign, gid){
    if(assign.companions && Object.prototype.hasOwnProperty.call(assign.companions, gid)) return assign.companions[gid] || null;
    var g = findGroup(gid);
    return memberCompanion(g,assign.groups[gid]);
  }

  // Closes the active cycle. An obligation that was not logged costs one tick — unless penalty === false
  // (the early-start guard). Only fronts that are in THIS cycle's assignment can ever lose anything.
  function applyCycleDecayAndClose(penalty){
    var apply = (penalty !== false);
    settle(settlement(true,0,!apply));
    var assign = state.currentAssignment, flags = state.cycleFlags;
    var total=0, met=0;
    assign.fixed.forEach(function(id){
      if(!state.fronts[id]) return;
      total++;
      met+=amount(flags.fixed[id]);
    });
    Object.keys(assign.groups).forEach(function(gid){
      var activeId = assign.groups[gid];
      if(!state.fronts[activeId]) return;
      total++;
      met+=amount(flags.groups[gid]);
    });
    var entry = { n: state.cycleNumber, ratio: total ? met/total : 0 };
    if(!total) entry.rest = true;
    if(assign.skipped && assign.skipped.length) entry.skipped = assign.skipped.length;
    state.cycleHistory.push(entry);
    if(state.cycleHistory.length > 45) state.cycleHistory.shift();
  }

  function beginCycle(n, startMs){
    state.cycleNumber = n;
    state.cycleStartISO = new Date(startMs).toISOString();
    state.currentAssignment = resolveAssignment(n); // LIVE schedule -> future-only effect
    state.cycleFlags = buildCycleFlags();
    state.freeTarget = null;
  }

  // Moves the daily grid so that a window begins at startMs (used whenever the cycle clock itself is shifted).
  function reanchorDailyWindow(startMs){ state.dailyWindowStartISO = new Date(startMs).toISOString(); }

  // A bounded checkpoint includes progress, never user settings, the live schedule, notes or another checkpoint.
  var frameKeys=['cycleNumber','cycleStartISO','dailyWindowStartISO','currentAssignment','cycleFlags',
    'freeTarget','dailyFlags','dailyRec','stats','totalLogged','cycleHistory','pause','book'];
  function frameOf(s){
    var out={};
    frameKeys.forEach(function(k){ if(s[k]!=null) out[k]=s[k]; });
    return copyData(out);
  }
  function checkedFrame(s,x,n){
    if(n<1 || !x || x.cycleNumber!==n || !x.currentAssignment || !x.cycleFlags ||
       !x.stats || typeof x.stats!=='object' || Array.isArray(x.stats) || !Array.isArray(x.cycleHistory) ||
       !isFinite(Date.parse(x.cycleStartISO))) return null;
    var temp=frameOf(x);
    temp.fronts=copyData(s.fronts); temp.categories=copyData(s.categories);
    temp.schedule=copyData(s.schedule);
    return frameOf(reconcileSchema(temp,true));
  }
  function normaliseClockExtras(s,frameOnly){
    var p=s.pause, until=p && Date.parse(p.untilISO);
    if(p && (p.hours===24 || p.hours===48) && isFinite(until) &&
       until===Date.parse(s.dailyWindowStartISO) &&
       until-Date.parse(s.cycleStartISO)===(p.hours===24?DAY_MS:0)){
      s.pause={hours:p.hours,untilISO:new Date(until).toISOString()};
    } else delete s.pause;
    if(frameOnly) return;
    s.previousCycle=checkedFrame(s,s.previousCycle,s.cycleNumber-1);
    s.returnPoint=checkedFrame(s,s.returnPoint,s.cycleNumber+1);
  }
  function restoreFrame(source,n){
    var f=checkedFrame(state,source,n);
    if(!f) return false;
    frameKeys.forEach(function(k){ state[k]=f[k]==null ? null : f[k]; });
    resetUiMemory();
    return true;
  }
  function checkpoint(){
    state.previousCycle=frameOf(state);
    state.returnPoint=null;
  }
  function clockNow(){
    var now=Date.now();
    return state.pause ? Math.max(now,Date.parse(state.pause.untilISO)) : now;
  }
  function paused(){ return !!(state.pause && Date.parse(state.pause.untilISO)>Date.now()); }
  function timeText(d){
    return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);
  }
  function nextOccurrence(value){
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return NaN;
    var d=new Date(), hm=value.split(':');
    d.setHours(+hm[0],+hm[1],0,0);
    if(d.getTime()<=Date.now()) d.setDate(d.getDate()+1);
    return d.getTime();
  }
  function setPause(hours,until){
    state.pause={hours:hours,untilISO:new Date(until).toISOString()};
    state.cycleStartISO=new Date(until-(hours===24 ? DAY_MS : 0)).toISOString();
    reanchorDailyWindow(until);
  }
  function stumble(mode,time){
    var until=nextOccurrence(time);
    if(!isFinite(until) || (mode==='previous' && !state.previousCycle)) return false;
    var hours=48;
    if(mode==='previous'){
      var old=frameOf(state);
      if(!restoreFrame(state.previousCycle,state.cycleNumber-1)) return false;
      state.previousCycle=null;
      state.returnPoint=old;
      hours=24;
    } else if(mode==='day'){
      if(cycleRemainingMs()>DAY_MS) return false;
      hours=24;
    } else if(mode==='change' && paused()) hours=state.pause.hours;
    else if(mode!=='cycle') return false;
    if(mode!=='change')state.book.pauses++;
    setPause(hours,until);
    flushSave(); renderAll();
    toast(tr(L.pausedFor,hours,time));
    return true;
  }
  function undoReturn(){
    if(!state.returnPoint) return;
    var prev=frameOf(state);
    if(!restoreFrame(state.returnPoint,state.cycleNumber+1)) return;
    state.previousCycle=prev; state.returnPoint=null;
    checkCycleAdvance(); checkDailyAdvance(); flushSave(); renderAll();
    toast(tr(L.restoredN,state.cycleNumber));
  }
  function resumeNow(){
    if(!paused()) return;
    setPause(state.pause.hours,Date.now());
    delete state.pause;
    flushSave(); renderAll(); toast(L.resumed);
  }

  var resumed=false;
  function checkCycleAdvance(){
    if(paused()) return 0;
    if(state.pause){ delete state.pause; resumed=true; }
    var start = Date.parse(state.cycleStartISO);
    var now = Date.now();
    if(!isFinite(start) || start - now > CLOCK_SKEW_MS){
      // damaged value, or the device clock was moved backwards: restart the countdown from now instead of
      // freezing the cycle until real time catches up with a start time that lies in the future.
      state.cycleStartISO = new Date(now).toISOString();
      reanchorDailyWindow(now);
      clockRepaired = true;
      return 0;
    }
    var guard = 0;
    while(now - start >= CYCLE_MS && guard < 200){
      // Close the first day before saving the second day, even after a long offline interval.
      checkDailyAdvance(start+CYCLE_MS-1);
      checkpoint();
      applyCycleDecayAndClose();
      start += CYCLE_MS;
      checkDailyAdvance(start);
      closeBook();
      beginCycle(state.cycleNumber + 1, start);
      guard++;
    }
    return guard;
  }

  // k >= 1 daily windows have fully elapsed. The first of them used the real marks; every further one was
  // never opened by the user, so every segment of every daily front was missed in it. The deduction is
  // therefore retroactive and does not depend on the app having been open.
  function closeDailyWindows(k){
    settle(settlement(false,k,false));
    resetDailyFlags(state);
  }

  // Daily windows are 24h long and sit on the cycle's own clock: they turn over when the countdown shows
  // 48:00:00 (new cycle) and again at 24:00:00. Calendar midnight plays no role.
  function checkDailyAdvance(boundary){
    if(paused()) return 0;
    var now = typeof boundary==='number' ? boundary : Date.now();
    var cs = Date.parse(state.cycleStartISO);
    var grid = function(){ return isFinite(cs) ? cs + DAY_MS * Math.floor((now - cs) / DAY_MS) : now; };
    var ws = Date.parse(state.dailyWindowStartISO);
    if(!isFinite(ws) || ws - now > CLOCK_SKEW_MS){
      state.dailyWindowStartISO = new Date(grid()).toISOString(); // damaged value / clock moved backwards: re-align, no deduction
      clockRepaired = clockRepaired || isFinite(ws);
      return 0;
    }
    var k = Math.floor((now - ws) / DAY_MS);
    if(k < 1) return 0;
    closeDailyWindows(k);
    state.dailyWindowStartISO = new Date(ws + k*DAY_MS).toISOString();
    return k;
  }

  function cycleRemainingMs(){ return Date.parse(state.cycleStartISO) + CYCLE_MS - clockNow(); }
  function dailyRemainingMs(){ return Date.parse(state.dailyWindowStartISO) + DAY_MS - clockNow(); }
  function incompleteObligations(){
    var a = state.currentAssignment, f = state.cycleFlags, n = 0;
    a.fixed.forEach(function(id){ if(state.fronts[id]) n+=1-amount(f.fixed[id]); });
    Object.keys(a.groups).forEach(function(gid){ if(state.fronts[a.groups[gid]]) n+=1-amount(f.groups[gid]); });
    return n;
  }
  // The guard can be used only while more than 6h of the cycle are left, or when nothing would be deducted anyway.
  function guardAvailable(){ return !(cycleRemainingMs() <= GUARD_MIN_REMAINING_MS && incompleteObligations() > 0); }
  function guardEffective(){ return !!(state.prefs && state.prefs.earlyStartGuard) && guardAvailable(); }

  /* ============ ACTIONS ============ */
  var justCompletedKey = null; // one-shot: which control should play the completion celebration this render

  // A mark is false, 0.5, or true. Each step stores its own real gain (also at the ceiling).
  function cleanSteps(raw, value){
    var n = amount(value);
    function step(v, a, c){
      function safe(x){ return typeof x==='number' && isFinite(x) ? Math.max(0,Math.min(v,x)) : v; }
      return { v:v, a:safe(a), c:safe(c) };
    }
    if(!n) return [];
    if(Array.isArray(raw) && raw.length>0 && raw.length<=2 &&
       raw.every(function(x){ return x && (x.v===0.5 || x.v===1); }) &&
       raw.reduce(function(s,x){ return s+x.v; },0)===n){
      return raw.map(function(x){ var r=step(x.v,x.a,x.c);if(x.counted)r.counted=true;return r; });
    }
    // 2.0 saved a number for daily gains, and {a,c} only for clipped cycle gains.
    return [step(n,typeof raw==='number' ? raw : raw ? raw.a : undefined,raw ? raw.c : undefined)];
  }
  function recDrop(key){ if(state.cycleFlags.rec) delete state.cycleFlags.rec[key]; }

  function actionSlot(kind, id, index){
    var f = state.cycleFlags, a = state.currentAssignment, who = id;
    var flags, at = id, rec = f.rec, rk, companion, key = kind+':'+id;
    if(kind==='fixed'){
      if(a.fixed.indexOf(id)<0) return;
      flags=f.fixed; rk='f:'+id;
    } else if(kind==='group'){
      who=a.groups[id]; flags=f.groups; rk='g:'+id;
      companion=snapshotCompanion(a,id);
    } else if(kind==='free'){
      if(f.free && id && id!==state.freeTarget) return;
      who=state.freeTarget || id; flags=f; at='free'; rk='x'; key='free';
    } else {
      flags=state.dailyFlags[id];
      if(!Array.isArray(flags) || !Number.isInteger(index) || index<0 || index>=flags.length) return;
      rec=state.dailyRec[id]; rk=at=index; key+=':'+index;
    }
    if(!who || !Object.prototype.hasOwnProperty.call(state.fronts,who)) return;
    return { flags:flags, at:at, rec:rec, rk:rk, who:who, companion:companion, key:key };
  }
  function recordStep(kind,id,index,requested,undo){
    var slot=actionSlot(kind,id,index);
    if(!slot) return;
    var prev=amount(slot.flags[slot.at]);
    if(undo ? !prev : prev===1) return;
    var rec=slot.rec || (state.dailyRec[id]={}), rk=slot.rk;
    var stack=cleanSteps(rec[rk],prev), step, cid=slot.companion;
    if(undo){
      step=stack.pop();
      decay(slot.who,step.a);
      if(cid) decay(cid,step.c);
      justUndoneKey=slot.key;
    } else {
      var v=Math.min(requested===0.5 ? 0.5 : 1,1-prev);
      step={v:v, a:grow(slot.who,v), c:cid ? grow(cid,v) : 0};
      stack.push(step);
      justCompletedKey=slot.key;
      justGained=step.a*state.fronts[slot.who].tickRate;
    }
    countedStep(slot,step,undo);
    var diff=undo ? -step.v : step.v;
    slot.flags[slot.at]=mark(prev+diff);
    if(stack.length) rec[rk]=stack; else delete rec[rk];
    if(kind==='free') state.freeTarget=prev+diff ? slot.who : null;
    state.totalLogged=Math.max(0,state.totalLogged+diff);
    saveState(); renderAll();
    if(undo){ hideToast(true); return; }
    toastTick(slot.who,function(){
      var live=actionSlot(kind,id,index);
      if(live && live.rec && live.rec[rk]===stack) recordStep(kind,id,index,0,true);
    },slot.key,step);
  }
  function logFixed(id,v){ recordStep('fixed',id,null,v); }
  function undoFixed(id){ recordStep('fixed',id,null,0,true); }
  function logGroup(id,v){ recordStep('group',id,null,v); }
  function undoGroup(id){ recordStep('group',id,null,0,true); }
  function logFree(id,v){ recordStep('free',id,null,v); }
  function undoFree(){ recordStep('free',state.freeTarget,null,0,true); }
  function logDailyEntry(id,i,v){ recordStep('daily',id,i,v); }
  function undoDailyEntry(id,i){ recordStep('daily',id,i,0,true); }

  var justGained=0, cancelPress=null;
  var PAIR_MS=750, HOLD_MS=900;
  function cancelGesture(){ if(cancelPress) cancelPress(); }
  document.addEventListener('visibilitychange',function(){ if(document.hidden) cancelGesture(); });
  window.addEventListener('blur',cancelGesture);
  function wireCompletion(btn,key,log){
    var last=null, down=null, timer=0, suppress=false;
    rememberPress(btn,key);
    function submit(v){
      if(tourActive || modalState || !document.contains(btn)) return;
      if(cycleRemainingMs()<=0 || (key.indexOf('daily:')===0 && dailyRemainingMs()<=0)){
        catchUpNow(); return;
      }
      log(v);
    }
    function stop(){
      clearTimeout(timer); down=null; btn.classList.remove('holding');
      if(cancelPress===cancel) cancelPress=null;
    }
    function cancel(){ stop(); last=null; suppress=true; }
    function full(){ stop(); last=null; suppress=true; submit(1); }
    function begin(id,x,y){
      if(tourActive || modalState || btn.disabled) return;
      cancelGesture(); cancelPress=cancel; suppress=false;
      down={ id:id, x:x, y:y, time:Date.now() };
      btn.classList.add('holding');
      timer=setTimeout(full,HOLD_MS);
    }
    function release(){
      if(!down) return;
      if(Date.now()-down.time >= HOLD_MS){ full(); return; }
      stop();
    }
    btn.addEventListener('pointerdown',function(e){
      if(e.button!==0 || e.isPrimary===false && e.pointerType) return;
      begin(e.pointerId,e.clientX,e.clientY);
      try{btn.setPointerCapture(e.pointerId);}catch(_){}
    });
    btn.addEventListener('pointermove',function(e){
      if(down && down.id===e.pointerId && Math.hypot(e.clientX-down.x,e.clientY-down.y)>12) cancel();
    });
    btn.addEventListener('pointerup',function(e){ if(down && e.pointerId===down.id) release(); });
    ['pointercancel','lostpointercapture','blur'].forEach(function(name){
      btn.addEventListener(name,function(){ if(down) cancel(); });
    });
    btn.addEventListener('contextmenu',function(e){e.preventDefault();});
    btn.addEventListener('keydown',function(e){
      if(e.key===' ' || e.key==='Enter'){
        e.preventDefault();
        if(!e.repeat) begin('key',0,0);
      }
    });
    btn.addEventListener('keyup',function(e){
      if((e.key===' ' || e.key==='Enter') && down && down.id==='key'){
        e.preventDefault(); release(); if(!suppress) btn.click();
      }
    });
    btn.onclick=function(){
      if(suppress){ suppress=false; return; }
      if(down) stop();
      var now=Date.now();
      if(last!==null && now>=last && now-last<=PAIR_MS){ last=null; submit(0.5); }
      else last=now;
    };
    return function(){ last=null; };
  }

  /* ============ MANAGEMENT ============ */
  function genId(prefix){
    var id, tries = 0;
    do{
      id = prefix+'_'+Math.random().toString(36).slice(2,8);
      tries++;
    } while(tries < 20 && state && (
      (state.fronts && state.fronts[id]) ||
      (state.categories || []).some(function(c){ return c.id===id; }) ||
      ((state.schedule && state.schedule.groups) || []).some(function(g){ return g.id===id; })
    ));
    return id;
  }
  var NAME_MAX = 60;
  function cleanName(s, fallback){
    s = String(s == null ? '' : s).replace(/\s+/g,' ').trim().slice(0, NAME_MAX);
    return s || fallback || '';
  }

  function addFront(name, cluster, tickRate){
    var id = genId('f');
    var t = Number(tickRate);
    state.fronts[id] = {
      name: cleanName(name, L.newTask),
      cluster: findCategory(cluster) ? cluster : 'uncategorized', // the requested category may have been deleted meanwhile
      tickRate: isFinite(t) && t > 0 ? Math.min(5, Math.max(0.01, t)) : 0.10
    };
    state.stats[id] = 0;
    var f=state.fronts[id];f.since=f.born=new Date().toISOString();f.base=0;
    saveState(); renderAll();
    return id;
  }
  function renameFront(id, name){
    if(!state.fronts[id]) return;
    userNamed(id);
    state.fronts[id].name = cleanName(name, state.fronts[id].name);
    saveState(); renderAll();
  }
  function setFrontCluster(id, cluster){
    if(!state.fronts[id] || !findCategory(cluster)) return;
    state.fronts[id].cluster = cluster;
    saveState(); renderAll();
  }
  // Progress is stored as a TICK COUNT and shown as ticks x tickRate (documented model), so a new rate
  // rescales the displayed percentage by design. Invalid input is refused instead of silently becoming a default,
  // and ticks above the new ceiling are cut back so later misses are not absorbed by hidden surplus.
  function setFrontTick(id, tick){
    var t = Number(tick);
    if(!state.fronts[id] || !isFinite(t) || t <= 0) return false;
    markPeak(id);
    state.fronts[id].tickRate = Math.min(5, Math.max(0.01, t));
    state.stats[id] = clampTicks(id, state.stats[id] || 0);
    saveState(); renderAll();
    return true;
  }
  function deleteFront(id,archiving){
    if(!state.fronts[id]) return;
    if(!archiving)forgetHistory(id);
    delete state.fronts[id];
    delete state.stats[id];
    delete state.notes[id];
    state.schedule.fixed = state.schedule.fixed.filter(function(x){ return x!==id; });
    state.schedule.groups.forEach(function(g){
      g.members = g.members.filter(function(x){ return x!==id; });
      if(g.companion===id) g.companion=null;
      if(g.companions) Object.keys(g.companions).forEach(function(mid){
        if(mid===id || g.companions[mid]===id) delete g.companions[mid];
      });
    });
    state.schedule.daily = state.schedule.daily.filter(function(e){ return e.frontId!==id; });
    // The running cycle can no longer owe, grow or decay anything for a front that does not exist.
    var a = state.currentAssignment, fl = state.cycleFlags;
    a.fixed = a.fixed.filter(function(x){ return x!==id; });
    delete fl.fixed[id]; recDrop('f:'+id);
    Object.keys(a.groups).forEach(function(gid){
      if(a.groups[gid]===id){
        delete a.groups[gid]; delete fl.groups[gid]; recDrop('g:'+gid);
        if(a.companions) delete a.companions[gid];
        if(a.labels) delete a.labels[gid];
      } else if(a.companions && a.companions[gid]===id){
        a.companions[gid] = null;
      }
    });
    if(state.freeTarget===id){ state.freeTarget = null; fl.free = false; recDrop('x'); }
    reconcileDailyFlags();
    if(notesEditorTarget===id){ notesEditorTarget = null; }
    saveState(); renderAll();
  }

  /* ============ CATEGORIES ============ */
  function addCategory(name){
    var idx = state.categories.filter(function(c){ return !c.protected; }).length;
    state.categories.push({ id: genId('cat'), name: cleanName(name, L.newCategory), color: colorForNewCategory(idx), protected:false });
    saveState(); renderAll();
  }
  function renameCategory(id, name){
    var cat = findCategory(id);
    if(!cat || cat.protected) return;
    userNamed(cat.id);
    cat.name = cleanName(name, cat.name);
    saveState(); renderAll();
  }
  function deleteCategory(id){
    var cat = findCategory(id);
    if(!cat || cat.protected) return;
    Object.keys(state.fronts).forEach(function(fid){
      if(state.fronts[fid].cluster === id) state.fronts[fid].cluster = 'uncategorized';
    });
    state.categories = state.categories.filter(function(c){ return c.id !== id; });
    saveState(); renderAll();
  }

  var MAX_SLOTS = 10; // combined ceiling for schedule.fixed.length + schedule.groups.length

  function slotsUsed(){ return state.schedule.fixed.length + state.schedule.groups.length; }
  function slotsAvailable(){ return slotsUsed() < MAX_SLOTS; }

  function addFixed(id){
    if(!state.fronts[id] || state.schedule.fixed.indexOf(id)!==-1) return;
    if(!slotsAvailable()){ toast(tr(L.slotLimit,MAX_SLOTS), true); return; }
    state.schedule.fixed.push(id);
    saveState(); renderAll();
  }
  function removeFixed(id){
    state.schedule.fixed = state.schedule.fixed.filter(function(x){ return x!==id; });
    saveState(); renderAll();
  }

  function addGroup(label){
    if(!slotsAvailable()){ toast(tr(L.slotLimit,MAX_SLOTS), true); return null; }
    var id = genId('g');
    state.schedule.groups.push({ id:id, label: cleanName(label, L.newGroup), members:[], companions:{}, companion:null });
    saveState(); renderAll();
    return id;
  }
  function deleteGroup(gid){
    state.schedule.groups = state.schedule.groups.filter(function(g){ return g.id!==gid; });
    saveState(); renderAll();
  }
  function renameGroup(gid, label){
    var g = findGroup(gid); if(!g) return;
    userNamed(g.id);
    g.label = cleanName(label, g.label);
    saveState(); renderAll();
  }
  function addGroupMember(gid, fid){
    var g = findGroup(gid);
    if(!g || (fid!==SKIP_TURN && (!state.fronts[fid] || g.members.indexOf(fid)!==-1 ||
      g.members.some(function(mid){ return memberCompanion(g,mid)===fid; })))) return;
    g.members.push(fid);
    saveState(); renderAll();
  }
  function removeGroupMember(gid, fid, index){
    var g = findGroup(gid); if(!g) return;
    var i = index==null ? g.members.indexOf(fid) : index;
    if(i<0 || g.members[i]!==fid) return;
    g.members.splice(i,1);
    if(g.companions) delete g.companions[fid];
    saveState(); renderAll();
  }
  function moveMember(gid, from, to){
    var g = findGroup(gid);
    if(!g || from===to || !Number.isInteger(from) || !Number.isInteger(to) ||
       Math.min(from,to)<0 || Math.max(from,to)>=g.members.length) return false;
    g.members.splice(to,0,g.members.splice(from,1)[0]);
    saveState(); renderAll();
    return true;
  }
  function setMemberCompanion(gid, mid, fid){
    var g = findGroup(gid);
    if(!g || mid===SKIP_TURN || g.members.indexOf(mid)<0 ||
       (fid && (!state.fronts[fid] || g.members.indexOf(fid)!==-1))) return;
    if(!g.companions) g.companions = {};
    if(fid) g.companions[mid] = fid;
    else delete g.companions[mid];
    saveState(); renderAll();
  }

  function addDaily(fid, segments){
    if(!state.fronts[fid] || state.schedule.daily.find(function(e){ return e.frontId===fid; })) return;
    state.schedule.daily.push({ frontId:fid, segments: Math.max(1, Math.min(10, Math.floor(Number(segments)) || 1)) });
    reconcileDailyFlags();
    saveState(); renderAll();
  }
  function removeDailyEntry(fid){
    state.schedule.daily = state.schedule.daily.filter(function(e){ return e.frontId!==fid; });
    reconcileDailyFlags();
    saveState(); renderAll();
  }
  function setDailySegments(fid, segments){
    var e = state.schedule.daily.find(function(x){ return x.frontId===fid; });
    if(!e) return;
    var n = Math.floor(Number(segments));
    if(!isFinite(n)) return;
    e.segments = Math.max(1, Math.min(10, n));
    reconcileDailyFlags();
    saveState(); renderAll();
  }

  /* ============ SHARED RENDER HELPERS ============ */
  function fmtHMS(ms){
    var totalSec = Math.max(0, Math.floor(ms/1000));
    var h = Math.floor(totalSec/3600), m = Math.floor((totalSec%3600)/60), s = totalSec%60;
    function p2(x){ return (x<10?'0':'')+x; }
    return p2(h)+':'+p2(m)+':'+p2(s);
  }
  function clusterColor(key){
    var c = findCategory(key);
    return c ? c.color : 'var(--muted)';
  }

  // The early-start guard is locked (disabled, no explanation) while it cannot be used.
  function renderGuardButton(){
    var b = document.getElementById('early-start-guard-btn');
    if(!b || !state) return;
    var avail = guardAvailable();
    var on = !!(state.prefs && state.prefs.earlyStartGuard) && avail;
    b.disabled = !avail;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    var help = document.getElementById('guard-help');
    var desc = !avail ? L.guardUnavailable : on ? L.guardOnHint : L.guardOffHint;
    if(help && help.textContent!==desc) help.textContent=desc;
  }

  // Catmull-Rom -> cubic Bezier: a smooth curve that still passes through
  // every data point exactly (pure geometry, no DOM — reused for both the
  // hero mini-chart and the larger Activity Log chart).
  function buildSmoothPath(points){
    if(points.length===0) return '';
    if(points.length===1) return 'M'+points[0].x+','+points[0].y;
    var d = 'M'+points[0].x.toFixed(2)+','+points[0].y.toFixed(2);
    for(var i=0;i<points.length-1;i++){
      var p0 = points[i-1] || points[i];
      var p1 = points[i];
      var p2 = points[i+1];
      var p3 = points[i+2] || p2;
      var cp1x = p1.x + (p2.x-p0.x)/6, cp1y = p1.y + (p2.y-p0.y)/6;
      var cp2x = p2.x - (p3.x-p1.x)/6, cp2y = p2.y - (p3.y-p1.y)/6;
      d += ' C'+cp1x.toFixed(2)+','+cp1y.toFixed(2)+' '+cp2x.toFixed(2)+','+cp2y.toFixed(2)+' '+p2.x.toFixed(2)+','+p2.y.toFixed(2);
    }
    return d;
  }

  function frontOptionsHTML(excludeIds){
    return Object.keys(state.fronts)
      .filter(function(id){ return excludeIds.indexOf(id)===-1; })
      .map(function(id){ return '<option value="'+esc(id)+'">'+esc(state.fronts[id].name)+'</option>'; })
      .join('');
  }

  var mgmtSig = null;
  function renderManagement(){
    var sig = JSON.stringify([state.fronts, state.categories, state.schedule, state.cycleNumber]);
    if(sig !== mgmtSig){
      mgmtSig = sig;
      renderMgmtCategories();
      renderMgmtFronts();
      renderMgmtFixed();
      renderMgmtGroups();
      renderMgmtDaily();
    }
    renderGuardButton();
  }

  function renderMgmtCategories(){
    var wrap = document.getElementById('mgmt-categories-list');
    wrap.innerHTML='';
    orderedCategories().forEach(function(c){
      var row = document.createElement('div');
      row.className='mgmt-row';
      var color = safeColor(c.color);
      if(c.protected){
        row.innerHTML =
          '<span class="cat-dot" style="background:'+color+'"></span>'+
          '<span style="flex:1">'+esc(c.name)+'</span>'+
          '<span class="empty-note">'+L.protected+'</span>';
      } else {
        row.innerHTML =
          '<span class="cat-dot" style="background:'+color+'"></span>'+
          '<input type="text" maxlength="'+NAME_MAX+'" value="'+esc(c.name)+'">'+
          '<button type="button" class="mgmt-x meaning" aria-label="'+tr(L.deleteCategoryLabel,esc(c.name))+'"><span aria-hidden="true">✕</span><small>'+L.deleteCategory+'</small></button>';
        row.querySelector('input').onchange = function(){ renameCategory(c.id, this.value); };
        row.querySelector('.mgmt-x').onclick = function(){
          var count = Object.keys(state.fronts).filter(function(fid){ return state.fronts[fid].cluster===c.id; }).length;
          var msg = count>0
            ? tr(L.removeCatMove,c.name,count)
            : tr(L.removeCat,c.name);
          askConfirm(msg, { okLabel:L.deleteAction, danger:true }).then(function(ok){ if(ok) deleteCategory(c.id); });
        };
      }
      wrap.appendChild(row);
    });
    document.getElementById('add-category-btn').onclick = function(){
      var inp = document.getElementById('new-category-name');
      var name = inp.value.trim();
      if(!name) return;
      addCategory(name);
      inp.value='';
    };
  }

  function renderMgmtFronts(){
    var wrap = document.getElementById('mgmt-fronts-list');
    wrap.innerHTML='';
    Object.keys(state.fronts).forEach(function(id){
      var f = state.fronts[id];
      var row = document.createElement('div');
      row.className='mgmt-row';
      row.innerHTML =
        '<input type="text" maxlength="'+NAME_MAX+'" value="'+esc(f.name)+'">'+
        '<select>'+orderedCategories().map(function(c){ return '<option value="'+esc(c.id)+'"'+(c.id===f.cluster?' selected':'')+'>'+esc(c.name)+'</option>'; }).join('')+'</select>'+
        '<input type="number" step="0.01" min="0.01" max="5" aria-label="'+L.rate+'" class="tickmini mono" value="'+f.tickRate.toFixed(2)+'">'+
        '<button type="button" class="mgmt-x meaning" aria-label="'+tr(L.deleteTaskLabel,esc(f.name))+'"><span aria-hidden="true">✕</span><small>'+L.deleteForever+'</small></button>';
      var inputs = row.querySelectorAll('input');
      var nameInp = inputs[0], tickInp = inputs[1], clusterSel = row.querySelector('select'), delBtn = row.querySelector('.mgmt-x');
      nameInp.onchange = function(){ renameFront(id, nameInp.value); };
      clusterSel.onchange = function(){ setFrontCluster(id, clusterSel.value); };
      tickInp.onchange = function(){
        var v = parseFloat(tickInp.value);
        if(!isFinite(v) || v<=0){ // refuse instead of silently replacing the rate with a default
          tickInp.value = f.tickRate.toFixed(2);
          toast(L.invalidRate, true);
          return;
        }
        setFrontTick(id, v);
      };
      delBtn.onclick = function(){
        showModal({message:tr(L.removeTask,f.name,formatGain(pct(id))),dismissValue:false,buttons:[
          {label:L.cancel,cancel:true,value:false},
          {label:L.archiveDo,value:false,onClick:function(){askArchive(id);}},
          {label:L.deleteAction,kind:'danger',value:true,onClick:function(){if(state.fronts[id]===f)deleteFront(id);}}
        ]});
      };
      wrap.appendChild(row);
    });

    document.getElementById('add-front-btn').onclick = function(){
      var inp = document.getElementById('new-front-name');
      var name = inp.value.trim();
      if(!name) return;
      addFront(name, 'social', 0.10); // falls back to «غير مصنف» if that category no longer exists
      inp.value='';
    };
  }

  function renderMgmtFixed(){
    var wrap = document.getElementById('mgmt-fixed-list');
    wrap.innerHTML='';
    state.schedule.fixed.forEach(function(id){
      if(!state.fronts[id]) return;
      var row = document.createElement('div');
      row.className='mgmt-row';
      row.innerHTML = '<span style="flex:1">'+esc(state.fronts[id].name)+'</span><button type="button" class="mgmt-x meaning" aria-label="'+tr(L.unpinLabel,esc(state.fronts[id].name))+'"><span aria-hidden="true">✕</span><small>'+L.unpin+'</small></button>';
      row.querySelector('.mgmt-x').onclick = function(){ removeFixed(id); };
      wrap.appendChild(row);
    });
    if(state.schedule.fixed.length===0){
      wrap.innerHTML = '<div class="empty-note">'+L.nonePinned+'</div>';
    }
    var sel = document.getElementById('add-fixed-select');
    sel.innerHTML = frontOptionsHTML(state.schedule.fixed);
    var atCap = !slotsAvailable();
    sel.disabled = atCap;
    document.getElementById('add-fixed-btn').disabled = atCap;
    document.getElementById('add-fixed-btn').onclick = function(){
      if(sel.value) addFixed(sel.value);
    };
    document.getElementById('fixed-future-note').textContent =
      tr(L.slots,(state.cycleNumber+1),slotsUsed(),MAX_SLOTS)+(atCap?L.limitSuffix:'');
  }

  // Keep all hit testing inside this group. Scrolling the rest of the row remains native.
  function wireMember(box,row,g,i){
    var handle=row.querySelector('.member-grip'), fromY, fromX, y, active=false, to=i;
    var pid=null, timer=0, raf=0, rows=box.querySelectorAll('.member');
    function move(target,focus){
      if(!document.contains(row) || !moveMember(g.id,i,target)) return;
      var boxes=document.querySelectorAll('#mgmt-groups-list .group-box');
      var updated=boxes[state.schedule.groups.indexOf(g)];
      if(updated){
        var el=updated.querySelectorAll('.member-grip')[target];
        if(focus) el.focus({preventScroll:true});
        el.scrollIntoView({block:'nearest'});
      }
      toast(L.reordered);
    }
    function paint(){
      var rect=row.getBoundingClientRect(), first=rows[0].getBoundingClientRect(), last=rows[rows.length-1].getBoundingClientRect();
      var target=Math.min(last.bottom-1,Math.max(first.top+1,y)), best=Infinity;
      for(var n=0;n<rows.length;n++){
        var b=rows[n].getBoundingClientRect(), d=Math.abs(target-(b.top+b.bottom)/2);
        if(d<best){ best=d; to=n; }
      }
      for(var j=0;j<rows.length;j++) rows[j].classList.toggle('drop-target',j===to && j!==i);
      row.querySelector('.order').textContent=to+1;
      handle.style.setProperty('--lift-y',(target-rect.top-Math.min(rect.height/2,24))+'px');
    }
    function track(){
      if(!active || !document.contains(row)){ cancel(); return; }
      var dy=y<85 ? -9 : y>window.innerHeight-68 ? 9 : 0;
      if(dy){
        var r=box.getBoundingClientRect();
        if(dy<0 ? r.top<85 : r.bottom>innerHeight-68) window.scrollBy(0,dy);
      }
      paint(); raf=requestAnimationFrame(track);
    }
    function cancel(){
      clearTimeout(timer); cancelAnimationFrame(raf);
      active=false; pid=null;
      handle.style.removeProperty('--lift-y');
      row.classList.remove('lifting','moving');
      row.querySelector('.order').textContent=i+1;
      for(var j=0;j<rows.length;j++) rows[j].classList.remove('drop-target');
      if(cancelPress===cancel) cancelPress=null;
    }
    handle.oncontextmenu=function(e){e.preventDefault();};
    handle.onpointerdown=function(e){
      if(e.button!==0 || e.isPrimary===false && e.pointerType || tourActive || rows.length<2) return;
      cancelGesture(); cancelPress=cancel; pid=e.pointerId;
      fromX=e.clientX; fromY=y=e.clientY; row.classList.add('lifting');
      try{handle.setPointerCapture(pid);}catch(_){}
      timer=setTimeout(function(){
        if(!document.contains(row) || tourActive){cancel();return;}
        active=true; row.classList.add('moving'); haptic('tick'); track();
      },1000);
    };
    handle.onpointermove=function(e){
      if(pid!==e.pointerId) return;
      y=e.clientY;
      if(!active && Math.hypot(e.clientX-fromX,y-fromY)>12) cancel();
      else if(active) paint();
    };
    handle.onpointerup=function(e){
      if(e.pointerId!==pid) return;
      if(active){y=e.clientY; paint();}
      var dest=active?to:i; cancel();
      if(dest!==i) move(dest,false);
    };
    handle.onpointercancel=handle.onlostpointercapture=cancel;
    handle.onkeydown=function(e){
      if(e.key==='Escape'){cancel();return;}
      if(e.key!=='ArrowUp' && e.key!=='ArrowDown') return;
      e.preventDefault(); move(i+(e.key==='ArrowUp'?-1:1),true);
    };
    row.querySelector('.earlier').onclick=function(){move(i-1,true);};
    row.querySelector('.later').onclick=function(){move(i+1,true);};
    row.querySelector('.remove-member').onclick=function(){removeGroupMember(g.id,g.members[i],i);};
    var sel=row.querySelector('.companion-sel');
    if(sel) sel.onchange=function(){setMemberCompanion(g.id,g.members[i],this.value);};
  }

  function renderMgmtGroups(){
    var wrap = document.getElementById('mgmt-groups-list');
    wrap.innerHTML='';
    state.schedule.groups.forEach(function(g){
      var box = document.createElement('div');
      box.className='group-box';
      var chips = g.members.map(function(mid,i){
        var skip=mid===SKIP_TURN, name=skip?L.skipTurn:state.fronts[mid].name;
        var options=skip?'':Object.keys(state.fronts).filter(function(id){return g.members.indexOf(id)<0;}).map(function(id){
          return '<option value="'+esc(id)+'"'+(memberCompanion(g,mid)===id?' selected':'')+'>'+esc(state.fronts[id].name)+'</option>';
        }).join('');
        return '<div class="member'+(skip?' rest-slot':'')+'" data-m="'+esc(mid)+'">'+
          '<div class="member-head"><button class="member-grip" type="button" aria-label="'+tr(L.position,esc(name),(i+1))+'">'+
          '<span class="order">'+(i+1)+'</span><span class="member-name">'+esc(name)+'</span></button>'+
          '<button class="earlier" type="button" aria-label="'+tr(L.moveUp,esc(name))+'"'+(i?'':' disabled')+'><span aria-hidden="true">↑</span><small>'+L.earlier+'</small></button>'+
          '<button class="later" type="button" aria-label="'+tr(L.moveDown,esc(name))+'"'+(i===g.members.length-1?' disabled':'')+'><span aria-hidden="true">↓</span><small>'+L.later+'</small></button>'+
          '<button class="remove-member" type="button" aria-label="'+tr(L.remove,esc(name))+'"><span aria-hidden="true">×</span><small>'+L.takeOut+'</small></button></div>'+
          (skip?'<span class="skip-description">'+L.rest+'</span>':'<label class="member-link">'+L.linked+'<select class="companion-sel" aria-label="'+tr(L.linkedTo,esc(name))+'"><option value="">'+L.noLink+'</option>'+options+'</select></label>')+'</div>';
      }).join('') || '<span class="empty-note">'+L.noMembers+'</span>';
      var exclude=g.members.concat(g.members.map(function(mid){return memberCompanion(g,mid);}));
      var addOptions=frontOptionsHTML(exclude)+'<option value="'+SKIP_TURN+'">'+L.skipTurn+'</option>';
      box.innerHTML =
        '<div class="group-box-head"><input aria-label="'+L.groupName+'" type="text" maxlength="'+NAME_MAX+'" value="'+esc(g.label)+'"><button type="button" class="mgmt-x meaning" title="'+L.deleteGroup+'" aria-label="'+L.deleteGroup+'"><span aria-hidden="true">🗑</span><small>'+L.deleteGroup+'</small></button></div>'+
        '<div class="member-list">'+chips+'</div>'+
        '<div class="group-sub-row"><select aria-label="'+L.addOrSkip+'" class="add-member-sel">'+addOptions+'</select><button class="mgmt-x add-member" type="button">'+L.add+'</button></div>'+
        '<div class="future-note">'+tr(L.effective,(state.cycleNumber+1))+'</div>';


      box.querySelector('.group-box-head input').onchange = function(){ renameGroup(g.id, this.value); };
      box.querySelector('.group-box-head .mgmt-x').onclick = function(){
        askConfirm(tr(L.removeGroup,g.label), { okLabel:L.deleteAction, danger:true }).then(function(ok){ if(ok) deleteGroup(g.id); });
      };
      Array.prototype.forEach.call(box.querySelectorAll('.member'),function(row,i){wireMember(box,row,g,i);});
      var addSel = box.querySelector('.add-member-sel');
      box.querySelector('.add-member').onclick=function(){ if(addSel.value) addGroupMember(g.id,addSel.value); };

      wrap.appendChild(box);
    });

    document.getElementById('add-group-btn').onclick = function(){
      var inp = document.getElementById('new-group-name');
      addGroup(inp.value.trim() || L.newGroup);
      inp.value='';
    };
    var atCap = !slotsAvailable();
    document.getElementById('new-group-name').disabled = atCap;
    document.getElementById('add-group-btn').disabled = atCap;
    document.getElementById('add-group-btn').textContent = atCap
      ? tr(L.atLimit,MAX_SLOTS)
      : L.addGroup;
  }

  function renderMgmtDaily(){
    var wrap = document.getElementById('mgmt-daily-list');
    wrap.innerHTML='';
    state.schedule.daily.forEach(function(entry){
      if(!state.fronts[entry.frontId]) return;
      var row = document.createElement('div');
      row.className='mgmt-row';
      row.innerHTML =
        '<span style="flex:1">'+esc(state.fronts[entry.frontId].name)+'</span>'+
        '<input type="number" min="1" max="10" class="tickmini mono" value="'+entry.segments+'" title="'+L.timesDay+'">'+
        '<button type="button" class="mgmt-x meaning" aria-label="'+tr(L.removeDaily,esc(state.fronts[entry.frontId].name))+'"><span aria-hidden="true">✕</span><small>'+L.stopRepeating+'</small></button>';
      row.querySelector('input').onchange = function(){
        var v = parseInt(this.value,10);
        if(!isFinite(v)){ this.value = entry.segments; return; }
        setDailySegments(entry.frontId, v);
      };
      row.querySelector('.mgmt-x').onclick = function(){ removeDailyEntry(entry.frontId); };
      wrap.appendChild(row);
    });
    var sel = document.getElementById('add-daily-select');
    sel.innerHTML = frontOptionsHTML(state.schedule.daily.map(function(e){ return e.frontId; }));
    document.getElementById('add-daily-btn').onclick = function(){
      if(sel.value) addDaily(sel.value, 1);
    };
  }

  var roadmapSig = null;
  function renderRoadmap(){
    var wrap = document.getElementById('roadmap');
    var sig = JSON.stringify([state.cycleNumber, state.currentAssignment, state.schedule, state.categories,
      Object.keys(state.fronts).map(function(k){ return [k, state.fronts[k].name, state.fronts[k].cluster]; })]);
    if(sig === roadmapSig && wrap.firstChild) return;
    roadmapSig = sig;
    wrap.innerHTML='';
    function rowHTML(color,label){
      return '<div class="row"><span class="sw" style="background:'+safeColor(color)+'"></span>'+esc(label)+'</div>';
    }
    for(var i=0;i<6;i++){
      var n = state.cycleNumber+i;
      // the first card is the RUNNING cycle: it shows what that cycle was actually started with,
      // while the cards after it are projected from the current schedule
      var assign = (i===0) ? state.currentAssignment : resolveAssignment(n);
      var rows = assign.fixed.map(function(id){
        return state.fronts[id] ? rowHTML(clusterColor(state.fronts[id].cluster), state.fronts[id].name) : '';
      }).join('');
      rows += Object.keys(assign.groups).map(function(gid){
        var id = assign.groups[gid];
        var cid = snapshotCompanion(assign,gid);
        return state.fronts[id] ? rowHTML(clusterColor(state.fronts[id].cluster), state.fronts[id].name+
          (cid && state.fronts[cid] ? ' + '+state.fronts[cid].name : '')) : '';
      }).join('');
      if(!rows) rows='<div class="empty-note">'+L.noTasks+'</div>';
      var card = document.createElement('div');
      card.className='road-card'+(i===0?' current':'');
      card.innerHTML = '<div class="n">'+cycleName(n)+'</div>'+rows;
      wrap.appendChild(card);
    }
  }

  /* ============ NOTES ============ */
  function activeFrontIdsThisCycle(){
    var ids = state.currentAssignment.fixed.slice();
    Object.keys(state.currentAssignment.groups).forEach(function(gid){
      var id = state.currentAssignment.groups[gid];
      if(ids.indexOf(id)===-1) ids.push(id);
      var cid=snapshotCompanion(state.currentAssignment,gid);
      if(cid && ids.indexOf(cid)===-1) ids.push(cid);
    });
    if(state.freeTarget && ids.indexOf(state.freeTarget)===-1) ids.push(state.freeTarget);
    return ids.filter(function(id){ return !!state.fronts[id]; });
  }

  function escapeHtml(s){
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function linkify(text){
    var escaped = escapeHtml(text);
    return escaped.replace(/((?:https?:\/\/|www\.)[^\s<]+)/gi, function(match){
      var href = /^https?:\/\//i.test(match) ? match : 'https://'+match;
      return '<a href="'+href+'" target="_blank" rel="noopener noreferrer">'+match+'</a>';
    });
  }

  function openNoteEditor(frontId){
    notesEditorTarget = frontId;
    renderNotesView();
  }
  function closeNoteEditor(){
    notesEditorTarget = null;
    renderNotesView();
  }

  var notesSaveTimer = null;
  function saveNoteText(frontId, text){
    if(text && text.trim()){ state.notes[frontId] = text; }
    else { delete state.notes[frontId]; }
    clearTimeout(notesSaveTimer);
    notesSaveTimer = setTimeout(saveState, 200);
  }

  function noteRow(frontId){
    var f = state.fronts[frontId];
    var has = !!(state.notes[frontId] && state.notes[frontId].trim());
    var row = document.createElement('div');
    row.className = 'note-row';
    row.innerHTML =
      '<span class="note-dot'+(has?' has-note':'')+'"></span>'+
      '<span class="name">'+esc(f.name)+'</span>'+
      '<span class="note-arrow"><span aria-hidden="true">←</span><small>'+(has?L.readEdit:L.write)+'</small></span>';
    row.setAttribute('role','button'); row.tabIndex = 0;
    row.onclick = function(){ openNoteEditor(frontId); };
    row.onkeydown = function(e){ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); openNoteEditor(frontId); } };
    return row;
  }

  function renderNotesView(){
    if(document.getElementById('notes-view').hidden) return;

    document.getElementById('notes-list-panel').style.display = notesEditorTarget ? 'none' : 'block';
    document.getElementById('notes-editor-panel').style.display = notesEditorTarget ? 'block' : 'none';

    if(notesEditorTarget){
      var f = state.fronts[notesEditorTarget];
      if(!f){ closeNoteEditor(); return; } // front was deleted while its editor was open
      document.getElementById('notes-editor-title').textContent = f.name;
      var ta = document.getElementById('notes-textarea');
      var noteText = state.notes[notesEditorTarget] || '';
      if(ta.value !== noteText) ta.value = noteText; // untouched when equal, so a background re-render never moves the caret
      var preview = document.getElementById('notes-preview');
      preview.innerHTML = ta.value ? linkify(ta.value) : '';
      ta.oninput = function(){
        saveNoteText(notesEditorTarget, ta.value);
        preview.innerHTML = ta.value ? linkify(ta.value) : '';
      };
      document.getElementById('notes-back-btn').onclick = closeNoteEditor;
      return;
    }

    var activeIds = activeFrontIdsThisCycle();
    var activeWrap = document.getElementById('notes-active-list');
    activeWrap.innerHTML = '';
    activeIds.forEach(function(id){ activeWrap.appendChild(noteRow(id)); });
    if(activeIds.length===0) activeWrap.innerHTML = '<div class="empty-note">'+L.noActive+'</div>';

    var inactiveIds = Object.keys(state.fronts).filter(function(id){ return activeIds.indexOf(id)===-1; });
    var inactiveWrap = document.getElementById('notes-inactive-list');
    inactiveWrap.innerHTML = '';
    inactiveIds.forEach(function(id){ inactiveWrap.appendChild(noteRow(id)); });
    if(inactiveIds.length===0) inactiveWrap.innerHTML = '<div class="empty-note">'+L.noOthers+'</div>';
  }


  /* =====================================================================
     UI LAYER — Neo-Deco Neon
     ===================================================================== */
  var APP_BRAND = 'Hayklor';           // app name — also android/res/values/strings.xml
  var APP_VERSION = '2.3.0';
  var APP_OWNER = 'Kwrwzky';           // owner and sole developer
  var NATIVE = (typeof window.HayclorNative !== 'undefined' && window.HayclorNative) ? window.HayclorNative : null;
  function nativeHas(fn){ try{ return !!(NATIVE && typeof NATIVE[fn] === 'function'); }catch(e){ return false; } }

  /* ---------- BOOT (Deco sunburst + neon ring). Never able to leave the app blank. ---------- */
  (function boot(){
    var b = document.getElementById('boot');
    if(!b) return;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(reduced){ b.parentNode.removeChild(b); return; }
    var svg = document.getElementById('boot-art'), ns = 'http://www.w3.org/2000/svg', i;
    for(i=0;i<40;i++){
      var a = (i*9-90)*Math.PI/180, r0 = (i%2 ? 80 : 74), r1 = 104;
      var l = document.createElementNS(ns,'line');
      l.setAttribute('x1',(r0*Math.cos(a)).toFixed(2)); l.setAttribute('y1',(r0*Math.sin(a)).toFixed(2));
      l.setAttribute('x2',(r1*Math.cos(a)).toFixed(2)); l.setAttribute('y2',(r1*Math.sin(a)).toFixed(2));
      l.setAttribute('class','b-ray'); l.style.setProperty('--i', i);
      svg.appendChild(l);
    }
    // the Hayklor icon sits inside the sunburst (see .b-icon)
    document.getElementById('boot-name').textContent = APP_BRAND;
    var done = false;
    function finish(){ if(done) return; done = true; b.classList.add('gone'); setTimeout(function(){ if(b.parentNode) b.parentNode.removeChild(b); }, 650); }
    b.addEventListener('click', finish);
    setTimeout(finish, 1500);
  })();

  /* ---------- HAPTICS / NATIVE CHROME ---------- */
  function haptic(kind){
    try{
      if(nativeHas('haptic')){ NATIVE.haptic(kind || 'tick'); return; }
      if(navigator.vibrate) navigator.vibrate(kind === 'confirm' ? [6,32,10] : (kind === 'heavy' ? 16 : 5));
    }catch(e){}
  }

  /* ---------- VIEWS / TABS ---------- */
  var currentView = 'cycle';
  var notesEditorTarget = null; // frontId currently open in the notes editor, or null for the list
  var tourActive = false;       // while the guided tour is on screen, navigation + state-changing controls are locked
  var VIEWS = {
    cycle: { sec:'cycles-view', btn:'view-btn-cycles' },
    perf:  { sec:'log-view',    btn:'view-btn-log' },
    notes: { sec:'notes-view',  btn:'view-btn-notes' }
  };
  function setView(view, fromTour){
    if(tourActive && !fromTour) return; // navigation is locked during the tour; the tour moves between tabs itself
    if(!VIEWS[view]) view = 'cycle';
    var changed = currentView !== view;
    currentView = view;
    Object.keys(VIEWS).forEach(function(k){
      var sec = document.getElementById(VIEWS[k].sec), btn = document.getElementById(VIEWS[k].btn);
      if(sec) sec.hidden = (k !== view);
      if(btn){ btn.classList.toggle('active', k === view); btn.setAttribute('aria-current', k === view ? 'page' : 'false'); }
    });
    if(view !== 'notes') notesEditorTarget = null;
    if(view === 'notes') renderNotesView();
    if(view === 'perf'){ renderPerf(); renderLogView(); renderClusters(); }
    if(changed && !fromTour){ try{ window.scrollTo(0,0); }catch(e){} haptic('tick'); }
  }
  Object.keys(VIEWS).forEach(function(k){
    var btn = document.getElementById(VIEWS[k].btn);
    if(btn) btn.onclick = function(){ setView(k); };
  });

  /* =====================================================================
     THE CYCLE DIAL
     ===================================================================== */
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs, parent){
    var e = document.createElementNS(SVGNS, tag);
    for(var k in attrs){ if(Object.prototype.hasOwnProperty.call(attrs,k)) e.setAttribute(k, attrs[k]); }
    if(parent) parent.appendChild(e);
    return e;
  }
  function polar(r, deg){ var a = (deg-90)*Math.PI/180; return { x:160 + r*Math.cos(a), y:160 + r*Math.sin(a) }; }
  // clockwise arc from a0 to a1 (degrees, 0 = top)
  function arcD(r, a0, a1){
    var sweep = a1 - a0;
    if(!(sweep > 0.01)) return '';
    if(sweep > 359.9){ sweep = 359.9; a1 = a0 + sweep; }
    var p0 = polar(r,a0), p1 = polar(r,a1);
    return 'M'+p0.x.toFixed(2)+','+p0.y.toFixed(2)+' A'+r+','+r+' 0 '+(sweep>180?1:0)+' 1 '+p1.x.toFixed(2)+','+p1.y.toFixed(2);
  }
  function clamp01(x){ return Math.max(0, Math.min(1, x)); }

  var dial = null;
  function buildDial(){
    var svg = document.getElementById('dial');
    if(!svg) return;
    while(svg.firstChild) svg.removeChild(svg.firstChild);
    var defs = svgEl('defs', {}, svg);
    var lg = svgEl('linearGradient', { id:'dialGrad', x1:'0%', y1:'0%', x2:'100%', y2:'100%' }, defs);
    svgEl('stop', { offset:'0%', style:'stop-color:var(--neon)' }, lg);
    svgEl('stop', { offset:'100%', style:'stop-color:var(--accent2)' }, lg);
    var rg = svgEl('radialGradient', { id:'dialCore', cx:'50%', cy:'50%', r:'50%' }, defs);
    svgEl('stop', { offset:'0%', style:'stop-color:rgba(var(--neon-rgb),.13)' }, rg);
    svgEl('stop', { offset:'100%', style:'stop-color:rgba(var(--neon-rgb),0)' }, rg);

    // Everything that moves continuously lives OUTSIDE this SVG, in its own GPU layer: animating anything inside
    // the dial forced the whole dial (rays, ticks, arcs) to be repainted on every frame.
    var stage = document.getElementById('dial-stage');
    Array.prototype.forEach.call(stage.querySelectorAll('.dial-spin, .dial-fx, .now-pulse'), function(n){ n.parentNode.removeChild(n); });
    function overlay(cls, behind){
      var o = document.createElementNS(SVGNS, 'svg');
      o.setAttribute('viewBox', '0 0 320 320'); o.setAttribute('class', cls); o.setAttribute('aria-hidden', 'true');
      stage.insertBefore(o, behind ? svg : svg.nextSibling);
      return o;
    }
    svgEl('circle', { cx:160, cy:160, r:156, 'class':'d-dash' }, overlay('dial-spin', true));
    svgEl('circle', { cx:160, cy:160, r:152, 'class':'d-dash2' }, overlay('dial-spin rev', true));
    var fx = overlay('dial-fx', false);
    var pulse = document.createElement('div');
    pulse.className = 'now-pulse'; pulse.setAttribute('aria-hidden', 'true');
    stage.insertBefore(pulse, fx.nextSibling);

    var rays = svgEl('g', { 'class':'d-rays' }, svg), i;
    for(i=0;i<72;i++){
      var long = (i % 6 === 0), p0 = polar(long ? 126 : 133, i*5), p1 = polar(147, i*5);
      svgEl('line', { x1:p0.x.toFixed(2), y1:p0.y.toFixed(2), x2:p1.x.toFixed(2), y2:p1.y.toFixed(2), 'class': long ? 'long' : '' }, rays);
    }
    svgEl('circle', { cx:160, cy:160, r:98, 'class':'d-core' }, svg);

    // daily windows: two 24h halves of the cycle
    var w0 = svgEl('path', { d:arcD(120, 3, 177), 'class':'d-win' }, svg);
    var w1 = svgEl('path', { d:arcD(120, 183, 357), 'class':'d-win' }, svg);
    var wGlow = svgEl('path', { d:'', 'class':'d-win-glow' }, svg);
    var wArc = svgEl('path', { d:'', 'class':'d-win-arc' }, svg);

    var segs = svgEl('g', {}, svg); // obligations of this cycle (drawn by renderDialSegments)

    svgEl('circle', { cx:160, cy:160, r:101, 'class':'d-track' }, svg);
    var glow = svgEl('path', { d:'', 'class':'d-arc-glow' }, svg);
    var arc = svgEl('path', { d:'', 'class':'d-arc' }, svg);

    var ticks = [], tg = svgEl('g', {}, svg);
    for(i=0;i<48;i++){
      var major = (i % 6 === 0), t0 = polar(major ? 83 : 87, i*7.5), t1 = polar(92, i*7.5);
      ticks.push(svgEl('line', { x1:t0.x.toFixed(2), y1:t0.y.toFixed(2), x2:t1.x.toFixed(2), y2:t1.y.toFixed(2), 'class':'d-tick'+(major?' major':'') }, tg));
    }
    var lt = svgEl('text', { x:160, y:87, 'class':'d-label' }, svg); lt.textContent = '48';
    var lb = svgEl('text', { x:160, y:234, 'class':'d-label' }, svg); lb.textContent = '24';

    // daily reset markers at 48:00 (top) and 24:00 (bottom)
    var gems = [0,180].map(function(a){
      var p = polar(120, a);
      return svgEl('rect', { x:(p.x-4).toFixed(2), y:(p.y-4).toFixed(2), width:8, height:8, 'class':'d-gem', transform:'rotate(45 '+p.x.toFixed(2)+' '+p.y.toFixed(2)+')' }, svg);
    });
    var now = svgEl('circle', { cx:160, cy:59, r:4.6, 'class':'d-now' }, svg);
    dial = { svg:svg, stage:stage, arc:arc, glow:glow, w:[w0,w1], wArc:wArc, wGlow:wGlow, segs:segs, ticks:ticks, gems:gems,
             now:now, pulse:pulse, fx:fx, lastHrs:-1, lastAng:-1, lastWf:-1 };
    setTimeout(function(){ var st = document.getElementById('dial-stage'); if(st) st.classList.remove('intro'); }, 1600);
  }

  // The hand advances ~0.0075° a second — invisible. The dial is therefore redrawn only when the change can be
  // seen (about every two minutes) or when forced by a state change, instead of a full repaint every second.
  function updateDial(force){
    if(!dial || !state) return;
    var nowMs = clockNow(), start = Date.parse(state.cycleStartISO);
    var frac = clamp01((nowMs - start) / CYCLE_MS), ang = frac * 360;
    var ws = Date.parse(state.dailyWindowStartISO);
    var wf = clamp01((nowMs - ws) / DAY_MS);
    if(!force && Math.abs(ang - dial.lastAng) < 0.25 && Math.abs(wf - dial.lastWf) < 0.0015) return;
    dial.lastAng = ang; dial.lastWf = wf;
    var d = arcD(101, 0, Math.max(ang, 0.02));
    dial.arc.setAttribute('d', d); dial.glow.setAttribute('d', d);
    var p = polar(101, ang);
    dial.now.setAttribute('cx', p.x.toFixed(2)); dial.now.setAttribute('cy', p.y.toFixed(2));
    var k = (dial.stage.clientWidth || 0) / 320; // the pulse ring is an HTML layer: move it with a GPU transform
    dial.pulse.style.transform = 'translate3d('+(p.x*k).toFixed(1)+'px,'+(p.y*k).toFixed(1)+'px,0)';
    var wa0 = ((((ws - start) / CYCLE_MS) * 360) % 360 + 360) % 360;
    var wd = arcD(120, wa0, wa0 + Math.max(wf*180, 0.02));
    dial.wArc.setAttribute('d', wd); dial.wGlow.setAttribute('d', wd);
    var firstHalf = wa0 < 90 || wa0 > 270;
    dial.w[0].setAttribute('class', 'd-win'+(firstHalf ? ' current' : ''));
    dial.w[1].setAttribute('class', 'd-win'+(firstHalf ? '' : ' current'));
    dial.gems[0].setAttribute('class', 'd-gem'+(firstHalf ? ' active' : ''));
    dial.gems[1].setAttribute('class', 'd-gem'+(firstHalf ? '' : ' active'));
    var hrs = Math.floor(frac * 48);
    if(hrs !== dial.lastHrs){
      dial.lastHrs = hrs;
      dial.ticks.forEach(function(t, i){ t.setAttribute('class', 'd-tick'+(i % 6 === 0 ? ' major' : '')+(i < hrs ? ' past' : '')); });
    }
  }

  // Obligations of the running cycle in a fixed order: fixed fronts, then rotating groups.
  function cycleObligationList(){
    var a = state.currentAssignment, f = state.cycleFlags, list = [];
    a.fixed.forEach(function(id){ if(state.fronts[id]) list.push({ key:'fixed:'+id, done:amount(f.fixed[id]) }); });
    Object.keys(a.groups).forEach(function(gid){ if(state.fronts[a.groups[gid]]) list.push({ key:'group:'+gid, done:amount(f.groups[gid]) }); });
    return list;
  }
  function cycleObligations(){ return cycleObligationList().map(function(o){ return o.done; }); }
  function currentRatio(){
    var l = cycleObligations(), met = l.reduce(function(a,b){return a+b;},0);
    return l.length ? met / l.length : 0;
  }
  function renderDialSegments(){
    if(!dial) return;
    var g = dial.segs;
    while(g.firstChild) g.removeChild(g.firstChild);
    var l = cycleObligationList(), n = l.length;
    var stage = document.getElementById('dial-stage');
    if(stage) stage.classList.toggle('complete', n > 0 && l.every(function(o){ return o.done===1; }));
    if(!n) return;
    var gap = n > 1 ? Math.min(7, 120 / n) : 0, span = 360 / n;
    var flashD = '';
    l.forEach(function(o, i){
      var a0 = i*span + gap/2, a1 = (i+1)*span - gap/2;
      var dd = arcD(112, a0, a1 > a0 ? a1 : a0 + 0.5);
      if(o.done===0.5){
        svgEl('path', {d:dd,'class':'d-seg'},g);
        dd=arcD(112,a0,(a0+a1)/2);
      }
      if(o.done) svgEl('path', { d:dd, 'class':'d-seg-glow'+(o.done===1?' full':'') }, g); // static glow stroke instead of a blur filter
      svgEl('path', { d:dd, 'class':'d-seg'+(o.done ? ' done' : '')+(o.key === justCompletedKey ? ' flash' : '') }, g);
      if(o.key === justCompletedKey && o.done) flashD = dd;
    });
    // completion flash: drawn in the overlay layer and faded with opacity only (GPU), the dial is not repainted
    if(flashD && dial.fx){
      while(dial.fx.firstChild) dial.fx.removeChild(dial.fx.firstChild);
      svgEl('path', { d:flashD, 'class':'fx-arc' }, dial.fx);
      var fx = dial.fx;
      fx.classList.remove('go');
      requestAnimationFrame(function(){ fx.classList.add('go'); });
    }
    if(n < 2) return;
    // a bead of light in every gap — brighter where both neighbours are done
    l.forEach(function(o, i){
      var next = l[(i+1) % n], p = polar(112, (i+1)*span % 360), k = 2.1, lit = o.done===1 && next.done===1;
      svgEl('circle', { cx:p.x.toFixed(2), cy:p.y.toFixed(2), r:4.6, 'class':'d-bead-halo'+(lit ? ' lit' : '') }, g);
      svgEl('rect', { x:(p.x-k).toFixed(2), y:(p.y-k).toFixed(2), width:k*2, height:k*2,
        transform:'rotate(45 '+p.x.toFixed(2)+' '+p.y.toFixed(2)+')', 'class':'d-bead'+(lit ? ' lit' : '') }, g);
    });
  }
  window.addEventListener('resize', function(){ updateDial(true); });

  /* ---------- SCREEN FIT ----------
     Measures the real usable screen and fits the app to it on any phone, display-size setting, tablet or rotation:
       · a base text scale for very narrow screens (small phones / large "display size") and for tablets,
       · a dial sized from the width in portrait and from the height in landscape,
       · a guard that never lets the page rest shifted sideways.
     Portrait sizing depends on the width only, so the keyboard opening never resizes anything. Values are written
     only when they change (no layout thrash), and the work is batched into one animation frame. */
  var fitSig = '', fitQueued = false;
  function fitToScreen(){
    fitQueued = false;
    var root = document.documentElement;
    var w = root.clientWidth || window.innerWidth || 360;
    var vvh = window.visualViewport ? window.visualViewport.height : 0;
    var h = vvh || window.innerHeight || 640;
    var sw = (window.screen && screen.width) || w, sh = (window.screen && screen.height) || h;
    var landscape = sw > sh;                            // the device's orientation, not the keyboard-shrunk viewport
    var fit = w < 330 ? 0.88 : w < 360 ? 0.94 : w >= 900 ? 1.08 : w >= 600 ? 1.04 : 1;
    var dialPx = landscape ? Math.min(h * 0.62, w * 0.46, 400) : Math.min(w - 32, 400);
    dialPx = Math.round(Math.max(200, Math.min(dialPx, w - 24)));
    var sig = fit + '|' + dialPx;
    if(sig !== fitSig){
      fitSig = sig;
      root.style.setProperty('--fit', String(fit));
      root.style.setProperty('--dial-size', dialPx + 'px');
      updateDial(true);
    }
    if(window.scrollX) window.scrollTo(0, window.scrollY);
  }
  function queueFit(){ if(!fitQueued){ fitQueued = true; requestAnimationFrame(fitToScreen); } }
  window.addEventListener('resize', queueFit);
  window.addEventListener('orientationchange', function(){ setTimeout(queueFit, 120); setTimeout(queueFit, 450); });
  if(window.visualViewport) window.visualViewport.addEventListener('resize', queueFit);
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(queueFit);
  // last line of defence: the page can never stay shifted sideways, whatever moved it
  window.addEventListener('scroll', function(){ if(window.scrollX) window.scrollTo(0, window.scrollY); }, { passive:true });
  fitToScreen();

  /* ---------- CLOCK (every second: text + arcs only, no rebuilds) ---------- */
  function tickClock(force){
    document.getElementById('cycle-countdown').textContent = fmtHMS(cycleRemainingMs());
    document.getElementById('eyebrow-date').textContent = dates.format(new Date());
    var dc = document.getElementById('daily-countdown');
    if(dc) dc.textContent = fmtHMS(dailyRemainingMs());
    var dt = document.getElementById('daily-progress-time');
    if(dt) dt.textContent = '↻ ' + fmtHMS(dailyRemainingMs());
    updateDial(force);
    renderGuardButton();
  }
  var legendMemory = {};
  function setLegend(id, val){
    var el = document.getElementById(id);
    if(!el) return;
    var changed = legendMemory[id] != null && legendMemory[id] !== val;
    legendMemory[id] = val;
    el.textContent = val;
    if(changed){ el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  }
  function renderHero(){
    document.getElementById('cycle-number').textContent = cycleName(state.cycleNumber);
    var l = cycleObligations(), met = l.reduce(function(a,b){return a+b;},0);
    setLegend('leg-oblig', displayNumber(met)+'/'+l.length);
    var dt = dailyTotals();
    setLegend('leg-daily', displayNumber(dt.done)+'/'+dt.total);
    setLegend('leg-ratio', l.length ? ratioText(currentRatio()) : '—');
    renderDialSegments();
    renderPause();
    tickClock(true);
  }
  function dailyTotals(){
    var total = 0, done = 0;
    state.schedule.daily.forEach(function(e){
      if(!state.fronts[e.frontId]) return;
      var arr = state.dailyFlags[e.frontId] || [];
      total += e.segments;
      for(var i=0;i<e.segments;i++) done+=amount(arr[i]);
    });
    return { total:total, done:done };
  }

  /* =====================================================================
     FRONT CARDS
     ===================================================================== */
  var STAGES = [
    { get ar(){return L.transient}, en:'Transient',    c:'var(--st1)' },
    { get ar(){return L.rise}, en:'Rise Time',    c:'var(--st2)' },
    { get ar(){return L.overshoot}, en:'Overshoot',    c:'var(--st3)' },
    { get ar(){return L.settling}, en:'Settling',     c:'var(--st4)' },
    { get ar(){return L.steady}, en:'Steady State', c:'var(--st5)' }
  ];
  function stageOf(p){ return p < 20 ? 0 : p < 40 ? 1 : p < 60 ? 2 : p < 80 ? 3 : 4; }
  function fmtPct(p){ return (p>=100 ? '100' : formatGain(p))+'%'; }
  var ICON_NOTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>';
  var ICON_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
  var gaugeMemory = {}; // frontId -> last drawn percentage, so a change animates from the old value
  var lastPress = null;  // where the finger touched the card (survives the re-render that follows the tap)
  var justUndoneKey = null;
  function rememberPress(el, key){
    el.addEventListener('pointerdown', function(e){
      var r = el.getBoundingClientRect();
      lastPress = { key:key, x:e.clientX - r.left, y:e.clientY - r.top, t:Date.now() };
    }, { passive:true });
  }
  function pressStyle(key){
    if(lastPress && lastPress.key === key && Date.now() - lastPress.t < 3000) return '--px:'+Math.round(lastPress.x)+'px;--py:'+Math.round(lastPress.y)+'px';
    return '';
  }

  function gaugeHTML(fid, celebrate){
    var p = pct(fid), prev = gaugeMemory[fid];
    gaugeMemory[fid] = p;
    var st = STAGES[stageOf(p)];
    var moved = (prev != null && Math.abs(prev - p) > 1e-9);
    return '<div class="gauge'+(moved ? ' moved' : '')+'" style="--sc:'+st.c+';--to:'+(100-p).toFixed(3)+'px;--from:'+(100-(moved ? prev : p)).toFixed(3)+'px" aria-hidden="true">'+
      '<svg viewBox="0 0 40 40"><circle class="g-track" cx="20" cy="20" r="16"/><circle class="g-val" cx="20" cy="20" r="16" pathLength="100" style="stroke-dasharray:100px"/></svg>'+
      '<span class="g-txt">'+fmtPct(p)+'</span>'+
      (celebrate && moved ? '<span class="gain">+'+formatGain(p-prev)+'%</span>' : '')+'</div>';
  }
  function noteBtnHTML(fid){
    var has = !!(state.notes[fid] && state.notes[fid].trim());
    return '<button type="button" class="note-btn'+(has ? ' has' : '')+'" aria-label="'+tr(L.notesOf,esc(state.fronts[fid].name))+'">'+ICON_NOTE+'<small>'+L.note+'</small></button>';
  }
  function wireNoteBtn(el, fid){
    var b = el.querySelector('.note-btn');
    if(!b) return;
    b.onclick = function(e){
      e.stopPropagation();
      if(tourActive) return;
      setView('notes');
      openNoteEditor(fid);
    };
  }
  function burstHTML(){
    var s = '<span class="burst" aria-hidden="true">';
    for(var i=0;i<12;i++) s += '<i style="--a:'+(i*30)+'deg;--d:'+(i%3)*0.03+'s"></i>';
    return s + '</span>';
  }
  function frontCard(o){
    // o: { key, tag, tagClass, fid, sub, done, onLog, onUndo }
    var el = document.createElement('article');
    var celebrate = o.done && justCompletedKey === o.key;
    var full = amount(o.done)===1, half = o.done===0.5;
    var rewind = justUndoneKey === o.key;
    el.className = 'fcard hud'+(full ? ' done' : half ? ' half' : '')+(celebrate ? ' celebrate' : '')+(rewind ? ' rewind' : '');
    var p = pct(o.fid), st = STAGES[stageOf(p)];
    var ps = pressStyle(o.key);
    if(ps) el.setAttribute('style', ps);
    el.innerHTML =
      '<div class="fcard-head"><span class="tag'+(o.tagClass ? ' '+o.tagClass : '')+'">'+esc(o.tag)+'</span>'+noteBtnHTML(o.fid)+'</div>'+
      '<div class="fcard-body">'+gaugeHTML(o.fid, celebrate)+'<div class="fcard-name">'+esc(state.fronts[o.fid].name)+(o.sub ? '<small>+ '+esc(o.sub)+'</small>' : '')+'</div></div>'+
      '<div class="stage">'+esc(st.ar)+'</div>'+
      (full
        ? '<div class="done-row"><span class="done-badge'+(celebrate ? ' pop' : '')+'"><span class="chk">'+ICON_CHECK+'</span>'+L.done+'</span><button type="button" class="undo-link">'+L.undo+'</button></div>'
        : '<button type="button" class="btn cta log-btn">'+(half?L.finishHalf:L.logTask)+'</button>')+
      (celebrate ? '<span class="flashfill" aria-hidden="true"></span><span class="shock" aria-hidden="true"></span>' + burstHTML() : '');
    if(half) el.querySelector('.stage').innerHTML='<span class="half-mark">'+L.halfDone+'</span> <button class="undo-link" type="button">'+L.undo+'</button>';
    var undo=el.querySelector('.undo-link');
    if(!full) wireCompletion(el.querySelector('.log-btn'),o.key,o.onLog);
    if(undo) undo.onclick=function(){
      if(!document.contains(undo)) return;
      haptic('tick'); o.onUndo();
    };
    wireNoteBtn(el, o.fid);
    return el;
  }

  function renderActive(){
    var grid = document.getElementById('active-grid');
    grid.innerHTML = '';
    var assign = state.currentAssignment;
    assign.fixed.forEach(function(id){
      if(!state.fronts[id]) return;
      grid.appendChild(frontCard({ key:'fixed:'+id, tag:L.fixed, fid:id, done:state.cycleFlags.fixed[id],
        onLog:function(v){ logFixed(id,v); }, onUndo:function(){ undoFixed(id); } }));
    });
    Object.keys(assign.groups).forEach(function(gid){
      var activeId = assign.groups[gid];
      if(!state.fronts[activeId]) return;
      var g = findGroup(gid);
      var cid = snapshotCompanion(assign, gid);
      grid.appendChild(frontCard({ key:'group:'+gid, tag: g ? g.label : ((assign.labels && assign.labels[gid]) || L.rotation), fid:activeId,
        sub: (cid && state.fronts[cid]) ? state.fronts[cid].name : '', done:state.cycleFlags.groups[gid],
        onLog:function(v){ logGroup(gid,v); }, onUndo:function(){ undoGroup(gid); } }));
    });
    // the free card: one spontaneous completion of ANY front per cycle
    if(state.cycleFlags.free && state.freeTarget && state.fronts[state.freeTarget]){
      grid.appendChild(frontCard({ key:'free', tag:L.free, tagClass:'free', fid:state.freeTarget, done:state.cycleFlags.free,
        onLog:function(v){ logFree(state.freeTarget,v); }, onUndo:function(){ undoFree(); } }));
    } else {
      var el = document.createElement('article');
      el.className = 'fcard hud';
      var options = Object.keys(state.fronts).map(function(k){ return '<option value="'+esc(k)+'">'+esc(state.fronts[k].name)+'</option>'; }).join('');
      el.innerHTML =
        '<div class="fcard-head"><span class="tag free">'+L.free+'</span></div>'+
        '<div class="fcard-name">'+L.bonus+'<small>'+L.bonusHint+'</small></div>'+
        '<select id="free-select" aria-label="'+L.freeSelect+'">'+options+'</select>'+
        '<button type="button" class="btn cta log-btn"'+(options ? '' : ' disabled')+'>'+L.logTask+'</button>';
      var sel=el.querySelector('#free-select');
      sel.onchange=wireCompletion(el.querySelector('.log-btn'),'free',function(v){
        if(sel.value) logFree(sel.value,v);
      });
      grid.appendChild(el);
    }
  }

  /* =====================================================================
     DAILY ORBS
     ===================================================================== */
  function renderDaily(){
    var grid = document.getElementById('daily-grid');
    grid.innerHTML = '';
    var any = false;
    state.schedule.daily.forEach(function(entry){
      var f = state.fronts[entry.frontId];
      if(!f) return;
      any = true;
      var fid = entry.frontId, arr = state.dailyFlags[fid] || [];
      var doneN = 0, orbs = '';
      for(var i=0;i<entry.segments;i++){
        var d=amount(arr[i]), full=d===1;
        doneN+=d;
        var just=d && justCompletedKey==='daily:'+fid+':'+i;
        var lbl=(entry.segmentLabels && entry.segmentLabels[i]) ? entry.segmentLabels[i] : ('#'+(i+1));
        var title=esc(f.name)+(entry.segments>1 ? ' — '+esc(lbl) : '');
        orbs+='<span class="orb-unit"><button type="button" class="orb'+(full?' done':d?' half':'')+(just?' just':'')+
          '" data-i="'+i+'" aria-pressed="'+(full?'true':d?'mixed':'false')+'" aria-label="'+title+'"'+(full?' disabled':'')+'>'+
          '<span class="mark">'+(d===0.5?'½':ICON_CHECK)+'</span>'+(just?'<span class="gain" aria-hidden="true">+'+formatGain(justGained)+'%</span>':'')+'</button>'+
          '<small class="orb-meaning">'+(full?L.complete:d?L.half:entry.segments>1?tr(L.repN,(i+1)):L.record)+'</small>'+(d?'<button type="button" class="orb-back" aria-label="'+tr(L.undoTask,title)+'">'+L.undo+'</button>':'')+'</span>';
      }
      var row = document.createElement('div');
      row.className = 'drow hud';
      row.innerHTML = '<div class="drow-head"><span class="dname">'+esc(f.name)+'</span><span class="dcount"><b>'+displayNumber(doneN)+'</b> / '+entry.segments+'</span></div><div class="orbs">'+orbs+'</div>';
      Array.prototype.forEach.call(row.querySelectorAll('.orb'), function(btn){
        var idx = parseInt(btn.getAttribute('data-i'), 10);
        if(!btn.disabled) wireCompletion(btn,'daily:'+fid+':'+idx,function(v){logDailyEntry(fid,idx,v);});
        var back=btn.parentNode.querySelector('.orb-back');
        if(back) back.onclick=function(){
          if(document.contains(back)){ haptic('tick'); undoDailyEntry(fid,idx); }
        };
      });
      grid.appendChild(row);
    });
    if(!any) grid.innerHTML = '<div class="empty-note">'+L.noDaily+'</div>';
    renderDailyProgress();
  }

  // The line under the daily header = how much of THIS daily window is done (fills on every tap, gold when complete).
  var lastDailyDone = null;
  function renderDailyProgress(){
    var box = document.getElementById('daily-progress');
    if(!box) return;
    var t = dailyTotals(), frac = t.total ? t.done / t.total : 0;
    box.hidden = t.total === 0;
    document.getElementById('orb-tip').hidden=box.hidden;
    document.getElementById('daily-progress-fill').style.setProperty('--w', (frac*100).toFixed(2)+'%');
    var bar = document.getElementById('daily-progress-bar');
    bar.setAttribute('aria-valuenow', Math.round(frac*100));
    var full = t.total > 0 && t.done === t.total;
    box.classList.toggle('full', full);
    document.getElementById('daily-progress-text').textContent = full ? L.allDailyDone : (tr(L.doneCount,t.done,t.total));
    if(lastDailyDone != null && t.done > lastDailyDone){ box.classList.remove('grow'); void box.offsetWidth; box.classList.add('grow'); }
    lastDailyDone = t.done;
  }

  /* =====================================================================
     PERFORMANCE: KPIs, log, meters
     ===================================================================== */
  function renderPerf(){
    document.getElementById('total-count').textContent = displayNumber(state.totalLogged);
    var h = state.cycleHistory.filter(function(e){return !e.rest;}), last = h.slice(-5);
    document.getElementById('kpi-avg').textContent = last.length ? Math.round(last.reduce(function(s,x){ return s + x.ratio; }, 0) / last.length * 100)+'%' : '—';
    var streak = 0;
    for(var i=h.length-1;i>=0 && h[i].ratio >= 0.8;i--) streak++;
    document.getElementById('kpi-streak').textContent = streak;
  }
  function renderFooter(){
    renderPerf();
    var lb = document.getElementById('last-backup');
    if(lb) lb.textContent = state.lastBackupISO&&state.confirmedFile ? stamps.format(new Date(state.lastBackupISO)) : L.noneYet;
    var old=document.getElementById('legacy-backup');old.hidden=!state.lastBackupISO||!!state.confirmedFile;old.textContent=old.hidden?'':L.priorSave+' · '+stamps.format(new Date(state.lastBackupISO));
  }

  function renderSparkline(svg, entries, W, H, idPrefix){
    while(svg.firstChild) svg.removeChild(svg.firstChild);
    svg.setAttribute('viewBox', '0 0 '+W+' '+H);
    if(entries.length === 0) return;
    var padX = 14, top = 14, bot = 18, innerW = W - padX*2, innerH = H - top - bot, n = entries.length;
    var pts = entries.map(function(e, i){
      return { x: n === 1 ? padX + innerW/2 : padX + innerW * i/(n-1), y: top + innerH * (1 - clamp01(e.ratio)), e:e };
    });
    var defs = svgEl('defs', {}, svg);
    var lg = svgEl('linearGradient', { id:idPrefix+'-line', x1:'0%', y1:'0%', x2:'100%', y2:'0%' }, defs);
    svgEl('stop', { offset:'0%', style:'stop-color:var(--accent2)' }, lg);
    svgEl('stop', { offset:'100%', style:'stop-color:var(--neon)' }, lg);
    var ag = svgEl('linearGradient', { id:idPrefix+'-area', x1:'0%', y1:'0%', x2:'0%', y2:'100%' }, defs);
    svgEl('stop', { offset:'0%', style:'stop-color:rgba(var(--neon-rgb),.30)' }, ag);
    svgEl('stop', { offset:'100%', style:'stop-color:rgba(var(--neon-rgb),0)' }, ag);
    [0, .25, .5, .75, 1].forEach(function(v){
      var y = top + innerH * (1 - v);
      svgEl('line', { x1:padX, x2:W-padX, y1:y, y2:y, stroke:(v === .8 ? 'var(--gold)' : 'rgba(255,255,255,.07)'), 'stroke-dasharray':'3 6' }, svg);
    });
    var gy = top + innerH * 0.2;
    svgEl('line', { x1:padX, x2:W-padX, y1:gy, y2:gy, stroke:'rgba(var(--gold-rgb),.45)', 'stroke-dasharray':'2 5' }, svg);
    var line = buildSmoothPath(pts);
    if(n > 1){
      svgEl('path', { d: line+' L'+pts[n-1].x.toFixed(2)+','+(H-bot)+' L'+pts[0].x.toFixed(2)+','+(H-bot)+' Z', fill:'url(#'+idPrefix+'-area)' }, svg);
    }
    svgEl('path', { d:line, fill:'none', stroke:'url(#'+idPrefix+'-line)', 'stroke-width': n > 20 ? 2 : 2.6, 'stroke-linecap':'round', 'stroke-linejoin':'round',
      style:'filter:drop-shadow(0 0 calc(5px*var(--glow-k)) rgba(var(--neon-rgb),.7))' }, svg);
    pts.forEach(function(p){
      if(p.e.current) return;
      svgEl('circle', { cx:p.x.toFixed(2), cy:p.y.toFixed(2), r: n > 20 ? 2 : 3, fill: p.e.ratio >= 0.8 ? 'var(--gold)' : 'var(--bg-1)', stroke: p.e.ratio >= 0.8 ? 'var(--gold)' : 'var(--neon)', 'stroke-width':1.4 }, svg);
    });
    var last = pts[n-1];
    if(last.e.current){
      svgEl('circle', { cx:last.x.toFixed(2), cy:last.y.toFixed(2), r:7, 'class':'d-now-halo' }, svg);
      svgEl('circle', { cx:last.x.toFixed(2), cy:last.y.toFixed(2), r:4, fill:'#fff' }, svg);
    }
  }

  var logTimeframe = 5; // 5 | 15 | 45
  function setLogTimeframe(n){
    logTimeframe = n;
    [5,15,45].forEach(function(v){ document.getElementById('tf-btn-'+v).className = 'timeframe-btn'+(v === n ? ' active' : ''); });
    renderLogView();
  }
  [5,15,45].forEach(function(v){ var b = document.getElementById('tf-btn-'+v); if(b) b.onclick = function(){ setLogTimeframe(v); }; });
  function ratioText(v){ return displayNumber(Math.round(v*1000)/10)+'%'; }
  function renderLogView(){
    var svg = document.getElementById('log-svg');
    if(!svg) return;
    if(document.getElementById('log-view').hidden) return; // redrawn by setView('perf') when the tab opens
    var hist = state.cycleHistory.slice(-logTimeframe);
    var entries = hist.concat([{ n: state.cycleNumber, ratio: currentRatio(), rest:!cycleObligationList().length, current:true }]);
    renderSparkline(svg, entries.filter(function(x){return !x.rest;}), 600, 210, 'log');
    document.getElementById('log-range').textContent = cycleName(entries[0].n)+' – '+(lang==='ar'?'#'+entries[entries.length-1].n:cycleName(entries[entries.length-1].n));
    var listWrap = document.getElementById('log-list');
    listWrap.innerHTML = '';
    for(var i=entries.length-1;i>=0;i--){
      var e = entries[i];
      var row = document.createElement('div');
      row.className = 'log-row'+(e.current ? ' current' : '');
      var delta = '<span class="delta flat">—</span>';
      if(i > 0 && !e.rest && !entries[i-1].rest){
        var dv = (e.ratio - entries[i-1].ratio) * 100;
        delta = '<span class="delta '+(dv > 0 ? 'up' : dv < 0 ? 'down' : 'flat')+'">'+(dv > 0 ? '▲' : dv < 0 ? '▼' : '●')+' '+Math.abs(dv).toFixed(0)+'%</span>';
      }
      row.innerHTML = '<span class="n">#'+e.n+(e.current ? ' •' : '')+'</span>'+
        '<span class="bar"><i style="width:'+(clamp01(e.ratio)*100).toFixed(1)+'%"></i></span>'+
        '<span class="ratio">'+(e.rest ? '—' : ratioText(e.ratio))+'</span>'+delta;
      if(e.rest){ row.classList.add('rest'); row.querySelector('.bar').textContent=L.noTasks; }
      listWrap.appendChild(row);
    }
  }

  /* The journal is read on request. Dynamic text always goes through textContent. */
  function node(tag,cls,text){
    var n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;
  }
  function kpis(pairs){
    var grid=node('div','insight-grid');
    pairs.forEach(function(pair){
      var cell=node('div','insight-kpi');
      cell.appendChild(node('bdi','',displayNumber(pair[1])));
      cell.appendChild(node('span','',pair[0]));grid.appendChild(cell);
    });return grid;
  }
  function statLine(box,label,val,cls){
    var row=node('div','insight-line '+(cls||''));
    row.appendChild(node('bdi','',label));row.appendChild(node('bdi','insight-val',val));box.appendChild(row);return row;
  }
  function detail(title,content,extra){
    showModal({title:title,body:content,dismissValue:false,buttons:[{label:L.close,value:false,cancel:true}].concat(extra||[])});
  }
  function makePreview(items,safe){
    var el=node('div','insight-content');
    el.appendChild(node('div','safety-strip '+(safe?'':'warning'),safe?L.protectedNow:L.noShield));
    if(!items.length)el.appendChild(node('p','micro-help',L.noneYet));
    items.forEach(function(x){
      var msg=x.loss?'−'+fmtPct(x.loss):x.half?L.halfKept:L.noLoss;
      var row=statLine(el,state.fronts[x.id].name,msg,x.loss?'warning':'');
      if(x.due)row.firstChild.appendChild(node('small','',tr(L.credit,x.credit,x.due)));
    });
    return el;
  }
  function chart(points){
    var ns='http://www.w3.org/2000/svg', box=node('div','insight-chart'),svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 300 92');svg.setAttribute('aria-hidden','true');
    function shape(name,attrs){
      var s=document.createElementNS(ns,name);Object.keys(attrs).forEach(function(a){s.setAttribute(a,attrs[a]);});svg.appendChild(s);
    }
    var min=Math.min.apply(null,points.map(function(p){return p[1];})),max=Math.max.apply(null,points.map(function(p){return p[1];}));
    var span=Math.max(.1,max-min),lo=Math.max(0,min-span*.18),hi=Math.min(100,max+span*.18);
    var pts=points.map(function(p,i){return [6+288*i/Math.max(1,points.length-1),84-76*(p[1]-lo)/(hi-lo)];});
    [8,46,84].forEach(function(y){shape('line',{x1:6,y1:y,x2:294,y2:y,stroke:'var(--line-2)','stroke-dasharray':'3 5'});});
    shape('polygon',{points:'6,84 '+pts.join(' ')+' 294,84',fill:'rgba(var(--neon-rgb),.11)'});
    shape('polyline',{points:pts.join(' '),stroke:'var(--neon)',fill:'none','stroke-width':2.2,'stroke-linejoin':'round'});
    pts.forEach(function(p,i){if(i===0||i===pts.length-1)shape('circle',{cx:p[0],cy:p[1],r:3.5,fill:'var(--gold)'});});
    box.appendChild(svg);
    var ends=node('div','chart-ends');ends.dir='ltr';
    [points[0],points[points.length-1]].forEach(function(p){ends.appendChild(node('bdi','',p[0]+' · '+fmtPct(p[1])));});
    box.appendChild(ends);
    if(points.length>2){
      var scrub=node('input','point-control');scrub.type='range';scrub.min=0;scrub.max=points.length-1;scrub.value=points.length-1;scrub.dir='ltr';
      var marker=document.createElementNS(ns,'circle');marker.setAttribute('r',5);marker.setAttribute('fill','var(--gold)');marker.setAttribute('stroke','var(--bg)');svg.appendChild(marker);
      var output=node('div','point-label');scrub.setAttribute('aria-label',L.pickPoint);
      scrub.oninput=function(){
        var i=Number(scrub.value),v=points[i];marker.setAttribute('cx',pts[i][0]);marker.setAttribute('cy',pts[i][1]);
        output.textContent=v[0]+' · '+fmtPct(v[1]);scrub.setAttribute('aria-valuetext',output.textContent);
      };
      scrub.oninput();box.appendChild(scrub);box.appendChild(output);
    }
    return box;
  }
  function showTask(id){
    var arc=state.archived[id],f=state.fronts[id]||(arc&&arc.task);
    if(!f)return;
    var result=emptyRow(),points=[[L.startTrack,f.base||0]],current=arc?arc.stat*f.tickRate:pct(id);
    historyRows().forEach(function(c){var r=c.rows[id];if(r){combine(result,r);points.push([c.end===c.n?cycleName(c.n):tr(L.spanCycles,c.n,c.end),r[7]]);}});
    combine(result,state.book.rows[id]);points.push([arc?L.archiveTitle:L.nowLabel,current]);
    var el=node('div','insight-content');
    el.appendChild(node('p','micro-help',(f.born?L.created:L.sinceTrack)+' · '+dates.format(new Date(f.born||f.since||state.trackedISO))));
    el.appendChild(chart(points));
    el.appendChild(kpis([[L.fullMarks,result[0]],[L.halfMarks,result[1]],[L.lossSum,fmtPct(result[3])],
      [L.best,fmtPct(Math.max(f.base||0,result[6],current))],[L.commitment,result[4]?ratioText(result[5]/result[4]):'—'],[L.lossTicks,displayNumber(result[2])]]));
    el.appendChild(node('p','micro-help',L.trackHint));
    if(arc&&arc.note){el.appendChild(node('h4','insight-title',L.notes));el.appendChild(node('p','insight-note',arc.note));}
    detail(f.name,el,[{label:arc?L.bringBack:L.archiveDo,value:true,kind:'primary',onClick:function(){
      if(arc)unarchive(id);else askArchive(id);
    }}]);
  }
  function askArchive(id){
    var f=state.fronts[id];if(!f)return;
    askConfirm(tr(L.archiveQuestion,f.name),{okLabel:L.archiveDo}).then(function(ok){if(ok&&state.fronts[id]===f)archiveTask(id);});
  }
  function archiveTask(id){
    if(!state.fronts[id])return;
    var a=state.archived[id]={task:state.fronts[id],stat:state.stats[id],note:state.notes[id]||'',when:new Date().toISOString()};
    markPeak(id);state.book.rows[id][7]=roundStat(pct(id));
    deleteFront(id,true);
    [state.previousCycle,state.returnPoint].forEach(function(s){
      if(s){delete s.stats[id];if(s.book)delete s.book.rows[id];}
    });
    normaliseClockExtras(state,false);
    flushSave();toast(L.archivedOK);
  }
  function unarchive(id){
    var a=state.archived[id];if(!a||state.fronts[id])return;
    if(!findCategory(a.task.cluster))a.task.cluster='uncategorized';
    state.fronts[id]=a.task;state.stats[id]=a.stat;if(a.note)state.notes[id]=a.note;
    delete state.archived[id];
    [state.previousCycle,state.returnPoint].forEach(function(s){if(s){s.stats[id]=a.stat;if(s.book&&state.book.rows[id])s.book.rows[id]=copyData(state.book.rows[id]);}});
    flushSave();renderAll();toast(L.unscheduled);
  }
  function renderArchive(){
    var list=document.getElementById('archive-list');list.textContent='';
    var ids=Object.keys(state.archived);
    document.getElementById('archive-count').textContent=String(ids.length);
    if(!ids.length)list.appendChild(node('p','micro-help',L.archiveEmpty));
    ids.reverse().forEach(function(id){
      var a=state.archived[id],row=node('div','archive-entry');
      var open=node('button','archive-detail',a.task.name);
      open.appendChild(node('small','',fmtPct(a.stat*a.task.tickRate)+' · '+dates.format(new Date(a.when))));
      open.onclick=function(){showTask(id);};
      var back=node('button','btn ghost',L.bringBack);back.onclick=function(){unarchive(id);};
      row.appendChild(open);row.appendChild(back);list.appendChild(row);
    });
  }
  function completedReports(){
    var h=historyOf(state),blocks=h.blocks.slice(),cycles=h.cycles.filter(function(c){return c.n<state.cycleNumber;});
    for(var i=0;i+30<=cycles.length;i+=30)blocks.push(rollup(cycles.slice(i,i+30)));
    return blocks;
  }
  function ranking(report){
    var scored=[];
    Object.keys(report.rows).forEach(function(id){
      var row=report.rows[id],f=state.fronts[id]||(state.archived[id]||{}).task;
      if(f&&row[4])scored.push({id:id,name:f.name,rate:row[5]/row[4],due:row[4],met:row[5]});
    });
    return scored.sort(function(a,b){return b.rate-a.rate||b.due-a.due;});
  }
  function avg(rows){
    var n=0,d=0;rows.forEach(function(r){d+=r.due;n+=r.met;});return d?n/d:null;
  }
  function showReport(blocks,i){
    var b=blocks[i],prior=i>0?ranking(blocks[i-1]):null,list=ranking(b),el=node('div','insight-content');
    var now=avg(list),before=prior&&avg(prior),all=b.full+b.half;
    el.appendChild(kpis([[L.commitment,now==null?'—':ratioText(now)],[L.halfShare,all?ratioText(b.half/all):'—'],
      [L.fullMarks,b.full],[L.halfMarks,b.half],[L.stumbles,b.pauses],[L.previousRate,before==null?'—':ratioText(before)]]));
    if(before==null)el.appendChild(node('p','micro-help',L.noComparison));
    if(!list.length)el.appendChild(node('p','micro-help',L.noDue));
    else{
      var highest=list[0],lowest=list[list.length-1];
      if(highest.rate>lowest.rate){
        statLine(el,L.most,highest.name+' · '+ratioText(highest.rate));
        statLine(el,L.least,lowest.name+' · '+ratioText(lowest.rate));
      }else el.appendChild(node('p','micro-help',L.equalScore));
      el.appendChild(node('h4','insight-title',L.changes));
      list.forEach(function(t){
        var old=prior&&prior.find(function(x){return x.id===t.id;});
        var delta=old?Math.round((t.rate-old.rate)*1000)/10:0;
        var row=statLine(el,t.name,ratioText(t.rate),delta<0?'warning':'');
        row.firstChild.appendChild(node('small','',tr(L.credit,t.met,t.due)));
        if(old)row.lastChild.appendChild(node('small','',(delta>0?'↑ ':delta<0?'↓ ':'= ')+tr(L.points,Math.abs(delta))));
      });
    }
    el.appendChild(node('p','micro-help',L.reportHint));
    detail(tr(L.spanCycles,b.n,b.end),el);
  }
  function loadReports(){
    var list=document.getElementById('report-list');list.textContent='';
    var blocks=completedReports();
    blocks.forEach(function(b,i){
      var row=node('button','report-row');
      row.appendChild(node('bdi','',tr(L.spanCycles,b.n,b.end)));
      var v=avg(ranking(b));row.appendChild(node('bdi','',v==null?'—':ratioText(v)));
      row.onclick=function(){showReport(blocks,i);};
      list.insertBefore(row,list.firstChild);
    });
    if(blocks.length && state.readThrough!==blocks[blocks.length-1].end){state.readThrough=blocks[blocks.length-1].end;saveState();}
  }
  function renderInsights(){
    var n=Math.max(0,state.cycleNumber-state.fromCycle),progress=n%30;
    var report=document.getElementById('reports'),due=n>=30&&state.fromCycle+Math.floor(n/30)*30-1>(state.readThrough||0);
    document.getElementById('report-count').textContent=due?L.newReport:tr(L.nextReport,progress);
    document.getElementById('report-meter').value=progress;
    document.getElementById('report-timing').textContent=tr(L.nextReport,progress);
    if(report.open)loadReports();
    renderArchive();
    document.getElementById('view-btn-log').classList.toggle('report-badge',due&&!report.open);
    if(recoveryPresent==null)try{recoveryPresent=localStorage.getItem(ROLLBACK)!==null;}catch(e){}
    document.getElementById('undo-restore').hidden=!recoveryPresent;
  }
  document.getElementById('reports').ontoggle=function(){if(this.open){loadReports();document.getElementById('view-btn-log').classList.remove('report-badge');document.getElementById('report-count').textContent=document.getElementById('report-timing').textContent;}};

  function renderClusters(){
    var leg = document.getElementById('stage-legend');
    if(leg && !leg.firstChild){
      leg.innerHTML = STAGES.map(function(s){ return '<span style="--sc:'+s.c+'"><i></i>'+s.ar+'</span>'; }).join('');
    }
    var wrap = document.getElementById('clusters');
    wrap.innerHTML = '';
    var known = {};
    state.categories.forEach(function(c){ known[c.id] = true; });
    orderedCategories().forEach(function(c){
      var keys = Object.keys(state.fronts).filter(function(k){
        var cl = state.fronts[k].cluster;
        return cl === c.id || (c.protected && !known[cl]);
      });
      if(!keys.length) return;
      var box = document.createElement('div');
      box.className = 'cluster';
      var html = '<div class="cluster-title"><span class="dot" style="background:'+safeColor(c.color)+'"></span>'+esc(c.name)+'</div>';
      keys.forEach(function(k){
        var p = pct(k), st = STAGES[stageOf(p)];
        html += '<div class="meter" style="--sc:'+st.c+';--w:'+rawGain(Math.min(100,p))+'%">'+
          '<div class="meter-top"><span class="meter-name">'+esc(state.fronts[k].name)+'</span><span class="meter-pct">'+formatGain(p)+'%</span></div>'+
          '<div class="meter-bar"><div class="meter-fill"></div></div>'+
          '<div class="meter-stage">'+st.ar+(lang==='ar'?' <span class="en">('+st.en+')</span>':'')+'<span class="history-link">'+L.taskHistory+' ↗</span></div></div>';
      });
      box.innerHTML = html;
      Array.from(box.querySelectorAll('.meter')).forEach(function(m,i){
        m.setAttribute('role','button');m.tabIndex=0;
        m.onclick=function(){showTask(keys[i]);};
        m.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();m.click();}};
      });
      wrap.appendChild(box);
    });
  }

  /* =====================================================================
     DISPLAY SETTINGS (curated themes)
     ===================================================================== */
  var GLOW_LEVELS = { off:0, soft:0.45, neon:0.75 };
  function themeById(id){ return THEMES.filter(function(t){ return t.id === id; })[0] || THEMES[0]; }
  // Only when the colour really changes: re-colouring the Android bars on every render made the whole
  // WebView flash after each tap (the "app restarts" flicker seen when undoing).
  var lastChromeColor = null;
  function syncChrome(){
    var t = themeById(state.displaySettings.theme);
    if(t.bg === lastChromeColor) return;
    lastChromeColor = t.bg;
    var m = document.querySelector('meta[name="theme-color"]');
    if(m) m.setAttribute('content', t.bg);
    if(nativeHas('setBars')){ try{ NATIVE.setBars(t.bg); }catch(e){} }
  }
  var lastDisplaySig = null;
  function applyDisplaySettings(){
    var d = state.displaySettings, root = document.documentElement;
    var sig = [d.theme, d.glow, d.zoom, d.weight].join('|');
    if(sig === lastDisplaySig) return; // re-applying identical values forces a full-page restyle for nothing
    lastDisplaySig = sig;
    root.setAttribute('data-theme', d.theme);
    root.setAttribute('data-glow', d.glow);
    root.style.setProperty('--user-zoom', d.zoom);
    root.style.setProperty('--user-weight', d.weight);
    root.style.setProperty('--glow-k', GLOW_LEVELS[d.glow]);
    syncChrome();
  }
  function setDisplay(key, val){
    state.displaySettings[key] = val;
    applyDisplaySettings(); saveState(); renderDisplaySettings();
    haptic('tick');
  }
  var themeGridSig = null;
  function renderDisplaySettings(){
    var d = state.displaySettings;
    var grid = document.getElementById('theme-grid');
    if(themeGridSig !== d.theme){
    themeGridSig = d.theme;
    grid.innerHTML = '';
    THEMES.forEach(function(t){
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'theme-card'+(d.theme === t.id ? ' selected' : '');
      b.setAttribute('aria-pressed', d.theme === t.id ? 'true' : 'false');
      b.style.setProperty('--t-bg', t.bg); b.style.setProperty('--t-neon', t.neon); b.style.setProperty('--t-gold', t.gold);
      b.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="3"/>'+
        '<path d="M20 5 A15 15 0 1 1 6.2 25.9" fill="none" stroke="'+t.neon+'" stroke-width="3" stroke-linecap="round"/>'+
        '<circle cx="6.2" cy="25.9" r="2.4" fill="'+t.a2+'"/><rect x="17.5" y="17.5" width="5" height="5" fill="'+t.gold+'" transform="rotate(45 20 20)"/></svg>'+
        '<span class="tn">'+t.name+'</span>';
      b.onclick = function(){ setDisplay('theme', t.id); };
      grid.appendChild(b);
    });
    }
    var z = document.getElementById('disp-zoom'), zv = document.getElementById('disp-zoom-val');
    z.value = Math.round(d.zoom*100);
    zv.textContent = Math.round(d.zoom*100)+'%';
    z.oninput = function(){
      state.displaySettings.zoom = parseInt(z.value, 10)/100;
      zv.textContent = z.value+'%';
      applyDisplaySettings(); saveState();
    };
    [['disp-weight','weight', function(v){ return parseInt(v,10); }], ['disp-glow','glow', function(v){ return v; }]].forEach(function(cfg){
      Array.prototype.forEach.call(document.getElementById(cfg[0]).querySelectorAll('button'), function(btn){
        var v = cfg[2](btn.getAttribute('data-v'));
        btn.classList.toggle('on', d[cfg[1]] === v);
        btn.setAttribute('aria-pressed', d[cfg[1]] === v ? 'true' : 'false');
        btn.onclick = function(){ setDisplay(cfg[1], v); };
      });
    });
  }

  /* =====================================================================
     SNACKBAR (with undo)
     ===================================================================== */
  var toastTimer = null, toastCloseTimer = null;
  function hideToast(hold){
    var t = document.getElementById('toast');
    if(!/\bshow\b/.test(t.className)) return;
    t.className = 'closing'+(/\bwarn\b/.test(t.className) ? ' warn' : '');
    clearTimeout(toastCloseTimer);
    toastCloseTimer = setTimeout(function(){ t.className = ''; }, hold ? 480 : 180);
  }
  function toast(msg, warn, action){
    var t = document.getElementById('toast');
    t.querySelector('.sb-msg').textContent = msg;
    var b = t.querySelector('.sb-action');
    if(action){
      b.hidden = false; b.textContent = action.label;
      b.onclick = function(){ hideToast(true); action.fn(); };
    } else { b.hidden = true; b.onclick = null; }
    clearTimeout(toastCloseTimer);
    t.className = 'show'+(warn ? ' warn' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, action ? 5200 : 2800);
  }
  function toastTick(id, undoFn, key, step){
    haptic('confirm');
    if(!state.fronts[id]) return;
    toast((step.v===0.5 ? L.loggedHalf : L.logged)+' · \u2066+'+formatGain(step.a*state.fronts[id].tickRate)+'%\u2069 · '+state.fronts[id].name, false,
      undoFn ? { label:L.undo, fn:function(){ haptic('tick'); justUndoneKey = key || null; undoFn(); } } : null);
  }

  function formatGain(v){return displayNumber(rawGain(v));}
  function rawGain(v){ return Number(v.toFixed(3)).toFixed(Math.abs(v*100-Math.round(v*100))>1e-7 ? 3 : 2); }
  function renderAll(strict){
    cancelGesture();
    [applyDisplaySettings, renderDisplaySettings, renderHero, renderActive, renderDaily, renderPerf, renderClusters,
     renderManagement, renderRoadmap, renderFooter, renderNotesView, renderLogView, renderReminderSettings, renderInsights].forEach(function(fn){
      try{ fn(); }catch(e){ console.error('render failed:', fn.name, e); if(strict) throw e; }
    });
    justCompletedKey = null; // consumed — a later unrelated renderAll() must not replay the celebration
    justUndoneKey = null;
    if(!recovering)syncReminders();
  }
  // Forget per-render memories when the whole state is replaced (reset / restore / another tab).
  function resetUiMemory(){
    gaugeMemory = {}; legendMemory = {}; lastPress = null; pauseSig=''; lastChromeColor = null; lastDisplaySig = null; lastReminderSig = '';
    themeGridSig = null; mgmtSig = null; roadmapSig = null;
    if(dial){ dial.lastAng = -1; dial.lastWf = -1; }
  }

  /* =====================================================================
     REMINDERS (native app only)
     ===================================================================== */
  var REM_IDS = { cycle:4801, daily:4802, newCycle:4803 };
  var lastReminderSig = '';
  function reminderPrefs(){ return state.prefs.reminders || { cycle:false, daily:false, newCycle:false }; }
  function syncReminders(){
    if(!nativeHas('schedule') || !state) return;
    try{
      var r = reminderPrefs(), now = Date.now(), plan = [];
      var end = Date.parse(state.cycleStartISO) + CYCLE_MS;
      var pending = incompleteObligations();
      var at = end - GUARD_MIN_REMAINING_MS;
      plan.push(r.cycle && pending > 0 && at > now ? [REM_IDS.cycle, at, tr(L.notifyCycle,state.cycleNumber,pending)] : [REM_IDS.cycle]);
      var wEnd = Date.parse(state.dailyWindowStartISO) + DAY_MS, dp = 0;
      state.schedule.daily.forEach(function(e){
        if(!state.fronts[e.frontId]) return;
        var arr = state.dailyFlags[e.frontId] || [];
        for(var i=0;i<e.segments;i++) dp+=1-amount(arr[i]);
      });
      plan.push(r.daily && dp > 0 && wEnd - 3600e3 > now ? [REM_IDS.daily, wEnd - 3600e3, tr(L.notifyDaily,dp)] : [REM_IDS.daily]);
      plan.push(r.newCycle && end > now ? [REM_IDS.newCycle, end, tr(L.notifyNew,(state.cycleNumber+1))] : [REM_IDS.newCycle]);
      // The three precise, current-window messages expire once. The three
      // recurring messages start in the following window, with no stale counts.
      var future=state.schedule.fixed.length||state.schedule.groups.some(function(g){return g.members.some(function(id){return !!state.fronts[id];});});
      plan.unshift(r.newCycle?[4903,end+CYCLE_MS,L.futureStart]:[4903]);
      plan.unshift(r.daily && state.schedule.daily.length?[4902,wEnd+DAY_MS-3600e3,L.futureDay]:[4902]);
      // Encode a rotation only if it includes a possible all-rest cycle. The
      // receiver checks the phase of each group without starting the WebView.
      var template=L.futureCycle;
      if(future&&!state.schedule.fixed.length){
        var masks=state.schedule.groups.filter(function(g){return g.members.length;}).map(function(g){
          return g.members.map(function(_,i){return g.members[(state.cycleNumber+i)%g.members.length]===SKIP_TURN?'0':'1';}).join('');
        });
        if(masks.length&&masks.every(function(m){return m.indexOf('0')!==-1;}))template+='\n'+masks.join('\n');
      }
      plan.unshift(r.cycle && future?[4901,at+CYCLE_MS,template]:[4901]);
      var sig = JSON.stringify(plan);
      if(sig === lastReminderSig) return;
      lastReminderSig = sig;
      plan.forEach(function(p){
        if(p.length > 1) NATIVE.schedule(p[0], String(Math.round(p[1])), APP_BRAND+' · '+L.reminders, p[2]);
        else NATIVE.cancel(p[0]);
      });
    }catch(e){ console.error('reminders', e); }
  }
  function renderReminderSettings(){
    var box = document.getElementById('reminder-settings');
    if(!box) return;
    box.hidden = !nativeHas('schedule');
    if(box.hidden) return;
    var r = reminderPrefs();
    [['rem-cycle','cycle'],['rem-daily','daily'],['rem-new','newCycle']].forEach(function(cfg){
      var b = document.getElementById(cfg[0]);
      b.setAttribute('aria-checked', r[cfg[1]] ? 'true' : 'false');
      b.onclick = function(){
        var on = !reminderPrefs()[cfg[1]];
        state.prefs.reminders = state.prefs.reminders || { cycle:false, daily:false, newCycle:false };
        state.prefs.reminders[cfg[1]] = on;
        saveState(); renderReminderSettings(); syncReminders(); haptic('tick');
        if(on && nativeHas('notifPermission') && NATIVE.notifPermission() !== 'granted' && nativeHas('requestNotifPermission')){
          NATIVE.requestNotifPermission();
        }
      };
    });
  }
  window.__nativeNotifPermission = function(granted){
    if(granted) { toast(L.alertsOn); return; }
    state.prefs.reminders = { cycle:false, daily:false, newCycle:false };
    saveState(); renderReminderSettings(); syncReminders();
    toast(L.alertsDenied, true);
  };

  /* =====================================================================
     NATIVE HOOKS (called by the Android shell)
     ===================================================================== */
  window.__nativeBack = function(){
    try{
      if(modalState){ closeModal(false); return true; }
      if(tourActive){ endTour(); return true; }
      if(currentView === 'notes' && notesEditorTarget){ closeNoteEditor(); return true; }
      if(currentView !== 'cycle'){ setView('cycle'); return true; }
    }catch(e){}
    return false;
  };
  window.__nativeResume = function(){ try{ catchUpNow(); lastReminderSig = ''; syncReminders(); }catch(e){} };
  window.__nativePause = function(){ try{ flushSave(); }catch(e){} };
  window.__nativeFileOpened = function(text){ if(typeof text === 'string' && text) importBackupText(text);else toast(L.invalidFile,true); };
  window.__nativeSaved = function(ok){
    if(ok){ stampBackup(); toast(L.backupSaved); haptic('confirm'); }
    else toast(L.fileNotSaved, true);
  };

  document.getElementById('help-btn').onclick = function(){ startTour(); };
  document.getElementById('tour-start-btn').onclick = function(){ startTour(); };
  document.getElementById('brand-name').textContent = APP_BRAND;
  document.getElementById('about-name').textContent = APP_BRAND;
  document.getElementById('about-ver').textContent = 'V'+APP_VERSION + ' · '+(NATIVE ? L.android : L.web);
  document.title = APP_BRAND;

  /* ============ IN-APP DIALOG ============ */
  // window.confirm() is silently ignored by many Android WebView wrappers (it just returns false),
  // which would dead-lock every destructive button. This dialog needs nothing from the host.
  var modalState = null;
  function closeModal(result){
    if(!modalState) return;
    var m = modalState; modalState = null;
    document.removeEventListener('keydown', m.onKey, true);
    if(m.backdrop.parentNode) m.backdrop.parentNode.removeChild(m.backdrop);
    if(m.prevFocus && m.prevFocus.focus){ try{ m.prevFocus.focus(); }catch(e){} }
    if(m.onClose) m.onClose(result);
  }
  // opts: { title, message, textarea:{value,readOnly,placeholder}, dismissValue, onClose,
  //         buttons:[{ label, kind:'primary'|'danger', value, cancel, check(val)->false to stay open, onClick(val) }] }
  function showModal(opts){
    if(modalState) closeModal(opts.dismissValue);
    var backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.setAttribute('role','dialog');
    backdrop.setAttribute('aria-modal','true');
    var box = document.createElement('div');
    box.className = 'modal-box hud';
    if(opts.title){ var t = document.createElement('div'); t.className = 'modal-title'; t.textContent = opts.title; box.appendChild(t); }
    if(opts.message){ var p = document.createElement('div'); p.className = 'modal-msg'; p.textContent = opts.message; box.appendChild(p); }
    if(opts.body){box.classList.add("detail-box");box.appendChild(opts.body);}
    var ta = null;
    if(opts.textarea){
      ta = document.createElement('textarea');
      ta.className = 'modal-text';
      ta.value = opts.textarea.value || '';
      ta.readOnly = !!opts.textarea.readOnly;
      ta.placeholder = opts.textarea.placeholder || '';
      ta.spellcheck = false;
      box.appendChild(ta);
    }
    var actions = document.createElement('div');
    actions.className = 'modal-actions';
    var firstBtn = null, cancelBtn = null;
    (opts.buttons || []).forEach(function(b){
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'modal-btn' + (b.kind ? ' '+b.kind : '');
      btn.textContent = b.label;
      btn.onclick = function(){
        var val = ta ? ta.value : null;
        if(b.check && b.check(val) === false) return;
        closeModal(b.value);
        if(b.onClick) b.onClick(val);
      };
      actions.appendChild(btn);
      if(!firstBtn) firstBtn = btn;
      if(b.cancel) cancelBtn = btn;
    });
    box.appendChild(actions);
    backdrop.appendChild(box);
    var onKey = function(e){ if(e.key === 'Escape'){ e.preventDefault(); closeModal(opts.dismissValue); } };
    document.addEventListener('keydown', onKey, true);
    backdrop.addEventListener('mousedown', function(e){ if(e.target === backdrop) closeModal(opts.dismissValue); });
    modalState = { backdrop:backdrop, onKey:onKey, prevFocus:document.activeElement, onClose:opts.onClose };
    document.body.appendChild(backdrop);
    var focusBtn = cancelBtn || firstBtn;
    if(focusBtn) focusBtn.focus({preventScroll:true});box.scrollTop=0; // the safe choice has the focus
  }
  function askConfirm(message, o){
    o = o || {};
    return new Promise(function(resolve){
      showModal({
        title:o.title,body:o.body,
        message: message,
        dismissValue: false,
        buttons: [
          { label: o.cancelLabel || L.cancel, value:false, cancel:true },
          { label: o.okLabel || L.continueAction, value:true, kind: o.danger ? 'danger' : 'primary' }
        ],
        onClose: resolve
      });
    });
  }

  /* ============ BACKUP ============ */
  // Order of preference: File System Access API (native save dialog) -> download link -> copy as text.
  // Some Android WebView wrappers swallow downloads and file choosers silently, so the text route
  // (copy / paste) is always available and never depends on the host app.
  var IS_WEBVIEW = /;\s*wv\)/.test(navigator.userAgent || '');
  var IMPORT_MAX_BYTES = 6 * 1024 * 1024;

  // A checksum detects truncated or edited exports. Legacy files have no checksum,
  // so validate their structure before the normal migration and repair routines.
  function checksum(str){
    var crc=-1;
    for(var i=0;i<str.length;i++){
      var c=str.charCodeAt(i);
      for(var shift=0;shift<=8;shift+=8){
        crc^=(c>>>shift)&255;
        for(var j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
      }
    }
    return ('00000000'+((crc^-1)>>>0).toString(16)).slice(-8);
  }
  function serializeState(){
    var s=Object.assign({},state,{ledger:historyOf(state)});
    delete s.parts;delete s.fileInfo;
    s.fileInfo={app:'Hayklor',format:3,created:new Date().toISOString()};
    s.fileInfo.crc=checksum(JSON.stringify(s));
    return JSON.stringify(s);
  }
  function validateBackup(s){
    function must(ok){if(!ok)throw Error('incomplete backup');}
    function time(x){return typeof x==='string' && isFinite(Date.parse(x));}
    function positive(n){return Number.isSafeInteger(n)&&n>0;}
    function score(n){return Number.isFinite(n)&&n>=0;}
    function flags(v){return v===true||v===false||v===0||v===1||v===0.5;}
    function each(dict,fn){must(object(dict));Object.keys(dict).forEach(function(id){must(validId(id));fn(dict[id],id);});}
    function task(f){must(object(f)&&typeof f.name==='string'&&f.name.trim()&&typeof f.cluster==='string'&&Number.isFinite(f.tickRate)&&f.tickRate>0&&f.tickRate<=5);}
    function book(b){
      must(object(b)&&score(b.full)&&score(b.half)&&score(b.pauses));
      each(b.rows,function(r){must(Array.isArray(r)&&r.length===8&&r.every(score)&&r[4]>=r[5]&&r[6]<=100&&r[7]<=100);});
    }
    must(object(s)&&!own(s,'parts')&&!own(s,'_ledger')&&!own(s,'_changed'));
    must((s.version===1||s.version===2)&&time(s.cycleStartISO)&&positive(s.cycleNumber)&&score(s.totalLogged));
    must(Array.isArray(s.cycleHistory)&&s.cycleHistory.every(function(v){return object(v)&&positive(v.n)&&score(v.ratio)&&v.ratio<=1;}));
    if(s.version===1){must(!s.fileInfo&&!s.ledger);return;}
    if(s.fileInfo || own(s,'ledger')||s.confirmedFile || Object.keys(s.archived||{}).length){
      var f=s.fileInfo;
      must(object(f)&&f.app==='Hayklor'&&f.format===3&&time(f.created));
      var crc=f.crc;delete f.crc;must(checksum(JSON.stringify(s))===crc);f.crc=crc;
      must(time(s.trackedISO)&&positive(s.fromCycle)&&time(s.dailyWindowStartISO)&&object(s.prefs)&&object(s.displaySettings));
      var h=s.ledger;must(object(h)&&Array.isArray(h.blocks)&&Array.isArray(h.cycles));book(s.book);
      var prev=0;
      h.blocks.concat(h.cycles).forEach(function(b){book(b);must(positive(b.n)&&b.n>prev&&(b.end===b.n||b.end===b.n+29)&&b.end<=s.cycleNumber);prev=b.end;});
      each(s.archived,function(a,id){must(object(a)&&time(a.when)&&score(a.stat)&&typeof a.note==='string'&&!own(s.fronts,id));task(a.task);});
    }
    must(object(s.stats)&&object(s.schedule)&&object(s.cycleFlags)&&object(s.currentAssignment)&&Array.isArray(s.categories));
    each(s.fronts,function(f,id){task(f);must(score(s.stats[id]));});
    function exists(id){return validId(id)&&own(s.fronts,id);}
    s.categories.forEach(function(c){must(object(c)&&validId(c.id)&&typeof c.name==='string');});
    var q=s.schedule;
    must(Array.isArray(q.fixed)&&q.fixed.every(exists)&&Array.isArray(q.groups)&&Array.isArray(q.daily));
    q.groups.forEach(function(g){
      must(object(g)&&validId(g.id)&&Array.isArray(g.members)&&g.members.every(function(id){return id===SKIP_TURN||exists(id);}));
      if(g.companions)each(g.companions,function(cid,mid){must(exists(mid)&&(!cid||exists(cid)));});
    });
    q.daily.forEach(function(d){must(object(d)&&exists(d.frontId)&&positive(d.segments)&&d.segments<=10&&
      object(s.dailyFlags)&&Array.isArray(s.dailyFlags[d.frontId])&&s.dailyFlags[d.frontId].length===d.segments);});
    each(s.dailyFlags,function(a,id){must(exists(id)&&Array.isArray(a)&&a.every(flags));});
    each(s.notes,function(n,id){must(exists(id)&&typeof n==='string');});
    must(Array.isArray(s.currentAssignment.fixed)&&s.currentAssignment.fixed.every(exists));
    each(s.currentAssignment.groups,function(id){must(exists(id));});
    each(s.cycleFlags.fixed,function(v){must(flags(v));});
    each(s.cycleFlags.groups,function(v){must(flags(v));});
    must(flags(s.cycleFlags.free));
  }
  function parseBackupText(text){
    if(typeof text!=='string'||text.length>IMPORT_MAX_BYTES)throw Error('size');
    var raw=JSON.parse(text.replace(/^\uFEFF/,''));
    validateBackup(raw);
    var info=raw.fileInfo||null,h=raw.ledger||{blocks:[],cycles:[]};
    delete raw.fileInfo;delete raw.ledger;
    var s=reconcileSchema(raw.version===1?migrateV1(raw):raw);
    hidden(s,'_ledger',h);hidden(s,'_info',info);changedHistory(s);
    return s;
  }
  function restoreSummary(next){
    var cards=Object.keys(next.fronts),box=node('div','insight-content');
    var values=cards.map(function(id){return next.stats[id]*next.fronts[id].tickRate;});
    box.appendChild(node('p','micro-help',next._info?stamps.format(new Date(next._info.created)):L.oldFile));
    box.appendChild(kpis([[L.cycle,next.cycleNumber],[L.allTasks,cards.length],[L.archiveTitle,Object.keys(next.archived).length],
      [L.notes,Object.values(next.notes).filter(Boolean).length],[L.total,next.totalLogged],
      [L.meanProgress,values.length?fmtPct(values.reduce(function(a,b){return a+b;},0)/values.length):'—']]));
    if(!next.pause && Date.now()-Date.parse(next.cycleStartISO)>=DAY_MS)box.appendChild(node('p','micro-help warning',L.timeCatchup));
    box.appendChild(node('p','micro-help',L.keepCopy));
    return box;
  }
  function applyImportedState(next,rollback){
    var existing=state;
    askConfirm(L.replaceWarning,{ title:rollback?L.revert:L.restore,body:restoreSummary(next),okLabel:L.replaceAction,danger:true }).then(function(ok){
      if(!ok||state!==existing)return;
      var prev=state,oldCopy,swapped=false,originalWritten=lastWrittenJSON;
      try{
        clearTimeout(saveTimer);
        oldCopy=localStorage.getItem(ROLLBACK);
        var previous=serializeState();
        parseBackupText(previous);
        // Prove that the import renders before replacing either document.
        recovering=true;
        state=next;resetUiMemory();checkCycleAdvance();checkDailyAdvance();renderAll(true);
        localStorage.setItem(ROLLBACK,previous);swapped=true;
        writeLayers(next);lastSaveFailed=false;recoveryPresent=true;
      }catch(err){
        state=prev;lastWrittenJSON=originalWritten;
        if(swapped){try{if(oldCopy===null)localStorage.removeItem(ROLLBACK);else localStorage.setItem(ROLLBACK,oldCopy);}catch(ignore){}}
        recovering=false;resetUiMemory();renderAll();saveState();
        toast(err.name==='QuotaExceededError'?L.restoreSpace:L.importError,true);return;
      }
      recovering=false;resetUiMemory();renderAll();toast(L.imported);
    });
  }
  document.getElementById('undo-restore').onclick=function(){
    try{applyImportedState(parseBackupText(localStorage.getItem(ROLLBACK)),true);}
    catch(e){toast(L.invalidFile,true);}
  };

  function stampBackup(){ state.confirmedFile=true;state.lastBackupISO = new Date().toISOString(); saveState(); renderFooter(); }

  function copyToClipboard(text){
    return new Promise(function(resolve){
      function legacy(){
        try{
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly','');
          ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
          document.body.appendChild(ta);
          ta.select();
          ta.setSelectionRange(0, ta.value.length);
          var ok = !!(document.execCommand && document.execCommand('copy'));
          document.body.removeChild(ta);
          resolve(ok);
        }catch(e){ resolve(false); }
      }
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(text).then(function(){ resolve(true); }, legacy);
      } else { legacy(); }
    });
  }
  function copyBackupText(){
    var text = serializeState();
    copyToClipboard(text).then(function(ok){
      if(ok){

        toast(L.copied);
        return;
      }
      showModal({
        title: L.backup,
        message: L.manualCopy,
        textarea: { value:text, readOnly:true },
        dismissValue: false,
        buttons: [
          { label:L.close, value:false, cancel:true }
        ]
      });
    });
  }

  async function exportBackup(){
    var filename = 'hayklor-backup-'+localDateStr(new Date())+'.json';
    var jsonStr = serializeState();

    if(nativeHas('saveFile')){ // Android app: system "save as" dialog (Storage Access Framework)
      try{ NATIVE.saveFile(filename, jsonStr); return; }catch(e){ console.error('native save failed', e); }
    }

    if(window.showSaveFilePicker){
      try{
        var handle = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [{ description:'JSON', accept:{'application/json':['.json']} }]
        });
        var writable = await handle.createWritable();
        await writable.write(jsonStr);
        await writable.close();
        stampBackup();
        toast(L.backupSaved);
        return;
      }catch(err){
        if(err && err.name==='AbortError') return; // user cancelled — not a failure
        // any other error: fall through to the legacy method below
      }
    }

    try{
      var blob = new Blob([jsonStr], {type:'application/json'});
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function(){ URL.revokeObjectURL(url); }, 4000); // revoking at once can cancel the download on some browsers
    }catch(e){
      copyBackupText();
      return;
    }
    if(IS_WEBVIEW){
      // a WebView can swallow the download without any signal, so this is not recorded as a successful backup
      toast(L.noDownload, true);
      return;
    }

    toast(L.downloaded);
  }

  // Parses and validates a backup WITHOUT touching the live state; throws on anything unusable.
  function importBackupText(text){
    var next;
    try{ next = parseBackupText(text); }
    catch(err){
      toast(L.invalidFile, true);
      return;
    }
    applyImportedState(next);
  }
  function importBackupFile(file){
    if(file.size > IMPORT_MAX_BYTES){ toast(L.tooLarge, true); return; }
    var reader = new FileReader();
    reader.onload = function(e){ importBackupText(String(e.target.result || '')); };
    reader.onerror = function(){ toast(L.fileError, true); };
    reader.readAsText(file);
  }
  var pastedBackup = null;
  function openPasteImport(){
    showModal({
      title: L.fromText,
      message: L.pasteHere,
      textarea: { value:'', placeholder:'{ ... }' },
      dismissValue: false,
      buttons: [
        { label:L.cancel, value:false, cancel:true },
        { label:L.restore, kind:'primary', value:true,
          // an unusable text keeps the dialog open so the paste can be corrected instead of starting over
          check: function(v){
            if(!v || !v.trim()){ toast(L.pasteFirst, true); return false; }
            try{ pastedBackup = parseBackupText(v); }
            catch(err){ toast(L.badText, true); return false; }
            return true;
          },
          onClick: function(){ applyImportedState(pastedBackup); } }
      ]
    });
  }

  async function importBackupPicker(){
    if(nativeHas('openFile')){ // Android app: system file picker, the text comes back via window.__nativeFileOpened
      try{ NATIVE.openFile(); return; }catch(e){ console.error('native open failed', e); }
    }
    if(window.showOpenFilePicker){
      try{
        var handles = await window.showOpenFilePicker({
          types: [{ description:'JSON', accept:{'application/json':['.json']} }]
        });
        var file = await handles[0].getFile();
        importBackupFile(file);
        return;
      }catch(err){
        if(err && err.name==='AbortError') return;
      }
    }
    document.getElementById('import-file-input').click();
  }

  // NOTE for native packaging: file access uses the File System Access API where the WebView supports it,
  // otherwise a download link / <input type=file>. A real Android storage-permission dialog is controlled by
  // whatever wraps this page as an app, not by this HTML — which is why copy-as-text / paste-to-restore exist.
  document.getElementById('export-btn').onclick = exportBackup;
  document.getElementById('import-btn').onclick = importBackupPicker;
  document.getElementById('copy-backup-btn').onclick = copyBackupText;
  document.getElementById('paste-backup-btn').onclick = openPasteImport;
  // Android app only: hand the backup text to any app (Drive, Telegram saved messages, e-mail…)
  function shareBackup(){
    if(!nativeHas('share')) return;
    try{
      NATIVE.share(serializeState(), 'hayklor-backup-'+localDateStr(new Date())+'.json');

    }catch(e){ toast(L.shareFailed, true); }
  }
  if(nativeHas('share')){
    document.getElementById('share-backup-btn').hidden = false;
    document.getElementById('share-backup-btn').onclick = shareBackup;
  }
  document.getElementById('import-file-input').onchange = function(e){
    if(e.target.files && e.target.files[0]) importBackupFile(e.target.files[0]);
    e.target.value = '';
  };

  /* ============ TIME CONTROL ============ */
  // Pure clock adjustment: moves only the cycle start (and the daily grid with it). Never touches cycleNumber,
  // currentAssignment or any flag, so it never triggers a deduction or a reassignment.
  var pauseSig='';
  function renderPause(){
    var stopped=paused(), time=document.getElementById('resume-time');
    var sig=[state.cycleNumber,state.cycleStartISO,stopped,!!state.returnPoint].join('|');
    if(pauseSig!==sig){
      time.value=timeText(new Date(stopped ? state.pause.untilISO : state.cycleStartISO)); pauseSig=sig;
    }
    document.getElementById('pause-banner').hidden=!stopped;
    document.getElementById('resume-now').hidden=!stopped;
    document.getElementById('undo-return').hidden=!state.returnPoint;
    document.getElementById('stumble-label').textContent=stopped?L.editPause:L.pause;
    ['restart-now-btn','apply-custom-time-btn','custom-start-time','force-next-cycle-btn'].forEach(function(id){
      document.getElementById(id).disabled=stopped;
    });
    if(stopped){
      var t=new Date(state.pause.untilISO);
      document.getElementById('pause-notice').textContent=tr(L.pausedUntil,shortDate(t),timeText(t));
    }
    document.getElementById('resume-hint').textContent=stopped ?
      L.editPauseHint :
      L.tomorrow;
  }
  function showStumble(){
    catchUpNow();
    var when=document.getElementById('resume-time').value, until=nextOccurrence(when);
    if(!isFinite(until)){ toast(L.pickTime,true); return; }
    var start=state.cycleStartISO, n=state.cycleNumber, day=cycleRemainingMs()<=DAY_MS, was=paused();
    var date=new Date(until), msg=tr(L.resumeAt,shortDate(date),when);
    var choices=[];
    function pick(mode,label,primary){
      choices.push({label:label,kind:primary?'primary':'',onClick:function(){
        catchUpNow();
        if(state.cycleNumber!==n || state.cycleStartISO!==start || day!==(cycleRemainingMs()<=DAY_MS) ||
           was!==paused() || nextOccurrence(when)!==until || !stumble(mode,when)){
          toast(L.clockChanged,true);
        }
      }});
    }
    if(was) pick('change',L.saveTime,true);
    if(day && !was) pick('day',L.thisHalf,true);
    if(!was || state.pause.hours===24) pick('cycle',L.thisCycle,!day);
    if(state.previousCycle){
      msg+=tr(L.rewindWarning,(n-1));
      pick('previous',tr(L.rewindTo,(n-1)));
    } else if(n>1 && !state.returnPoint){
      msg+=L.noSnapshot;
    }
    choices.push({label:L.cancel,cancel:true});
    showModal({title:was?L.editPause:L.pause,message:msg,buttons:choices});
  }
  document.getElementById('stumble-btn').onclick=showStumble;
  document.getElementById('edit-pause').onclick=function(){
    document.getElementById('clock-settings').open=true;
    document.getElementById('stumble-panel').scrollIntoView({block:'center'});
    document.getElementById('resume-time').focus();
  };
  document.getElementById('resume-now').onclick=resumeNow;
  document.getElementById('undo-return').onclick=function(){
    var saved=state.returnPoint;
    if(!saved) return;
    askConfirm(tr(L.restoreWarning,saved.cycleNumber),{okLabel:L.restoreCycle}).then(function(ok){
      if(ok && saved===state.returnPoint) undoReturn();
    });
  };

  function restartNow(){
    delete state.pause;
    var now = Date.now();
    state.cycleStartISO = new Date(now).toISOString();
    reanchorDailyWindow(now);
    saveState(); renderHero(); syncReminders();
    toast(L.restarted);
  }
  function applyCustomStartTime(timeStr){
    var m = /^(\d{1,2}):(\d{2})/.exec(String(timeStr||''));
    if(!m) return;
    var h = parseInt(m[1],10), mi = parseInt(m[2],10);
    if(h>23 || mi>59) return;
    var d = new Date();
    d.setHours(h, mi, 0, 0);
    if(d.getTime() > Date.now()){
      toast(L.futureTime, true);
      return;
    }
    delete state.pause;
    state.cycleStartISO = d.toISOString();
    reanchorDailyWindow(d.getTime());
    saveState(); renderHero(); syncReminders();
    toast(tr(L.startedAt,timeStr));
  }
  document.getElementById('restart-now-btn').onclick = restartNow;
  document.getElementById('apply-custom-time-btn').onclick = function(){
    var inp = document.getElementById('custom-start-time');
    if(inp.value) applyCustomStartTime(inp.value);
  };

  // Manually closes the current cycle right now and opens the next one with whatever schedule edits exist at
  // this moment, so edits can be tested immediately instead of waiting up to 48 real hours.
  // Normally unlogged obligations decay exactly as in a natural rollover. With the early-start guard on
  // (and more than 6h left) the cycle closes WITHOUT any deduction. The daily window turns over together
  // with the cycle, because daily windows hang off the cycle clock.
  function forceNextCycle(){
    if(paused()) return;
    var closing=state.cycleNumber;
    var noPenalty = guardEffective(), preview=settlement(true,1,noPenalty);
    var msg = L.closeInfo;
    askConfirm(msg, { title:L.previewClose, body:makePreview(preview,noPenalty), okLabel:L.startNext, danger: !noPenalty }).then(function(ok){
      if(!ok) return;
      if(paused() || state.cycleNumber!==closing || guardEffective() !== noPenalty || dailyRemainingMs()<=0 || JSON.stringify(settlement(true,1,noPenalty))!==JSON.stringify(preview)){ // the situation changed while the dialog was open: do not act on a stale promise
        toast(L.retry, true);
        renderGuardButton();
        return;
      }
      var now = Date.now();
      checkpoint();
      applyCycleDecayAndClose(!noPenalty);
      settle(settlement(false,1,noPenalty)); resetDailyFlags(state);closeBook();
      beginCycle(state.cycleNumber + 1, now);
      reanchorDailyWindow(now);
      saveState(); renderAll();
      toast(tr(L.startedN,state.cycleNumber));
    });
  }
  document.getElementById('force-next-cycle-btn').onclick = forceNextCycle;
  document.getElementById('early-start-guard-btn').onclick = function(){
    if(this.disabled || !guardAvailable()) return;
    state.prefs.earlyStartGuard = !state.prefs.earlyStartGuard;
    saveState(); renderGuardButton();
    toast(state.prefs.earlyStartGuard ? L.protectionOn : L.protectionOff);
  };

  /* ============ RESET ============ */
  document.getElementById('reset-btn').onclick = function(){
    askConfirm(L.eraseConfirm, { okLabel:L.eraseAll, danger:true })
      .then(function(ok){
        if(!ok) return;
        var keepDisplay = state.displaySettings, keepPrefs = state.prefs;
        freshState();
        resetUiMemory();
        state.displaySettings = keepDisplay;
        state.prefs = keepPrefs;
        notesEditorTarget = null;
        flushSave();
        if(!lastSaveFailed)try{ localStorage.removeItem(ROLLBACK);recoveryPresent=false;localStorage.removeItem(RECOVERY_KEY); }catch(ignore){}
        renderAll();
      });
  };

  /* ============ GUIDED TOUR ============ */
  var ONBOARDING_KEY = 'life-os-onboarding-done-v1'; // separate from app data on purpose —
  // resetting your schedule/stats should never bring the tutorial back uninvited.

  // Step fields: sel (CSS selector, or null for a centred card) · title · text · open (id of a <details> to open) ·
  // view ('cycle' by default, or 'perf' / 'notes': the tour switches tabs itself) ·
  // editor (true: show a task's note editor) · live (true: the lit control can be tried; every other step is
  // look-only, so a tap during the tour can never change or delete real data) · nativeOnly (Android app only).
  var ALL_TOUR_STEPS = [
    { sel:null, get title(){return L.title1}, get text(){return L.body1} },
    { sel:'#dial-stage', get title(){return L.title2}, get text(){return L.body2} },
    { sel:'#cycle-countdown', get title(){return L.title3}, get text(){return L.body3} },
    { sel:'.dial-daily', get title(){return L.title4}, get text(){return L.body4} },
    { sel:'#dial-legend', get title(){return L.title5}, get text(){return L.body5} },
    { sel:'#time-ctrl', open:'clock-settings', get title(){return L.title6}, get text(){return L.body6} },
    { sel:'#stumble-panel', open:'clock-settings', get title(){return L.title7}, get text(){return L.body7} },
    { sel:'#force-next-cycle-btn', open:'clock-settings', get title(){return L.title8}, get text(){return L.body8} },
    { sel:'#early-start-guard-btn', open:'clock-settings', get title(){return L.title9}, get text(){return L.body9} },
    { sel:'#reminder-settings', open:'reminder-settings', nativeOnly:true, get title(){return L.title10}, get text(){return L.body10} },
    { sel:'#active-grid', sample:'.log-btn', get title(){return L.title11}, get text(){return L.body11} },
    { sel:'#active-grid', sample:'.undo-link', get title(){return L.title12}, get text(){return L.body12} },
    { sel:'#active-grid .fcard:last-child', get title(){return L.title13}, get text(){return L.body13} },
    { sel:'#daily-grid', get title(){return L.title14}, get text(){return L.body14} },
    { sel:'#daily-progress', get title(){return L.title15}, get text(){return L.body15} },
    { sel:'#theme-grid', open:'display-settings', live:true, get title(){return L.title16}, get text(){return L.body16} },
    { sel:'#disp-zoom', open:'display-settings', live:true, get title(){return L.title17}, get text(){return L.body17} },
    { sel:'#disp-glow', open:'display-settings', live:true, get title(){return L.title18}, get text(){return L.body18} },
    { sel:'#tabbar', get title(){return L.title19}, get text(){return L.body19} },
    { sel:'.kpis', view:'perf', get title(){return L.title20}, get text(){return L.body20} },
    { sel:'#log-panel .timeframe-row', view:'perf', live:true, get title(){return L.title21}, get text(){return L.body21} },
    { sel:'#log-chart', view:'perf', get title(){return L.title22}, get text(){return L.body22} },
    { sel:'#log-list', view:'perf', get title(){return L.title23}, get text(){return L.body23} },
    { sel:'#clusters', view:'perf', get title(){return L.title24}, get text(){return L.body24} },
    { sel:'#mgmt-categories-list', view:'perf', open:'mgmt-settings', get title(){return L.title25}, get text(){return L.body25} },
    { sel:'#mgmt-fronts-list', view:'perf', open:'mgmt-settings', get title(){return L.title26}, get text(){return L.body26} },
    { sel:'#mgmt-fixed-list', view:'perf', open:'mgmt-settings', get title(){return L.title27}, get text(){return L.body27} },
    { sel:'#mgmt-groups-list', view:'perf', open:'mgmt-settings', get title(){return L.title28}, get text(){return L.body28} },
    { sel:'#mgmt-groups-list', sample:'.group-sub-row', view:'perf', open:'mgmt-settings', get title(){return L.title29}, get text(){return L.body29} },
    { sel:'#mgmt-daily-list', view:'perf', open:'mgmt-settings', get title(){return L.title30}, get text(){return L.body30} },
    { sel:'#roadmap', view:'perf', get title(){return L.title31}, get text(){return L.body31} },
    { sel:'#backup-panel', view:'perf', open:'backup-panel', get title(){return L.title32}, get text(){return L.body32} },
    { sel:'#notes-list-panel', view:'notes', get title(){return L.title33}, get text(){return L.body33} },
    { sel:'#notes-textarea', view:'notes', editor:true, get title(){return L.title34}, get text(){return L.body34} },
    { sel:'#notes-preview', view:'notes', editor:true, get title(){return L.title35}, get text(){return L.body35} },
    { sel:'#about-panel', view:'notes', get title(){return L.title36}, get text(){return L.body36} },
    { sel:null, get title(){return L.title37}, get text(){return L.body37} }
  ];
  // Keep the same 37 positions. The web build has no Android notification controls.
  var TOUR_STEPS = ALL_TOUR_STEPS.map(function(s){
    if(!s.nativeOnly || nativeHas('schedule')) return s;
    return {sel:'.dial-daily',get title(){return L.titleWeb},get text(){return L.bodyWeb}};
  });


  var tourIndex = 0;
  var tourPollTimer = null;

  // Pure geometry: given the rect to leave uncovered (or a degenerate
  // zero-size centered rect for "no target"), return the four panels that
  // tile the rest of the viewport. Nothing is ever painted over `rect`.
  function computeScrimPanels(rect, vw, vh){
    return {
      top:    { x:0,           y:0,           w:vw,                    h:Math.max(0,rect.top) },
      bottom: { x:0,           y:rect.bottom, w:vw,                    h:Math.max(0,vh-rect.bottom) },
      left:   { x:0,           y:rect.top,    w:Math.max(0,rect.left), h:rect.height },
      right:  { x:rect.right,  y:rect.top,    w:Math.max(0,vw-rect.right), h:rect.height }
    };
  }

  // A target that is not on screen (another view, a closed panel) counts as "no target": centred card.
  function currentTourTarget(){
    var step = TOUR_STEPS[tourIndex];
    if(!step || !step.sel) return null;
    var el = document.querySelector(step.sel);
    if(!el) return null;
    // Long lists do not fit inside the spotlight. Point to the relevant example or keep the empty-state hint.
    var sample = {
      '#reminder-settings':'.panel-body', '#active-grid':'.fcard', '#daily-grid':'.drow', '#log-list':'.log-row',
      '#clusters':'.meter', '#mgmt-categories-list':'.mgmt-row',
      '#mgmt-fronts-list':'.mgmt-row', '#mgmt-fixed-list':'.mgmt-row',
      '#mgmt-groups-list':step.sample || '.member',
      '#mgmt-daily-list':'.mgmt-row', '#notes-list-panel':'.note-row',
      '#backup-panel':'.backup-grid', '#about-panel':'.row', '#roadmap':'.road-card'
    };
    if(step.sel==='#active-grid'){
      var button=el.querySelector(step.sample) || el.querySelector('.log-btn,.undo-link');
      if(button) el=button.closest('.fcard') || button;
    }
    if(sample[step.sel]) el=el.querySelector(sample[step.sel]) || el;
    var limit=window.innerHeight-document.getElementById('tour-caption').getBoundingClientRect().height-50;
    if(el.getBoundingClientRect().height>limit){
      var focus={
        '#active-grid': step.sample, '#active-grid .fcard:last-child':'select',
        '#reminder-settings':'.switch', '#stumble-panel':'.pause-row', '#backup-panel':'#export-btn',
        '#daily-grid':'.orb-unit', '#time-ctrl':'.row'
      };
      if(focus[step.sel]) el=el.querySelector(focus[step.sel]) || button || el;
    }
    var r = el.getBoundingClientRect();
    return (r.width > 0 || r.height > 0) ? el : null;
  }

  function applyScrim(rect, live){
    var vw = window.innerWidth, vh = window.innerHeight;
    var panels = computeScrimPanels(rect, vw, vh);
    ['top','bottom','left','right'].forEach(function(k){
      var el = document.getElementById('tour-scrim-'+k);
      var p = panels[k];
      el.style.display = 'block';
      el.style.left = p.x+'px'; el.style.top = p.y+'px';
      el.style.width = p.w+'px'; el.style.height = p.h+'px';
    });
    var ring = document.getElementById('tour-ring');
    var shield = document.getElementById('tour-shield');
    if(rect.width>0 && rect.height>0){
      var pad = 6;
      ring.style.display = 'block';
      ring.style.left = (rect.left-pad)+'px'; ring.style.top = (rect.top-pad)+'px';
      ring.style.width = (rect.width+pad*2)+'px'; ring.style.height = (rect.height+pad*2)+'px';
      if(live){ shield.style.display = 'none'; }
      else {
        shield.style.display = 'block';
        shield.style.left = rect.left+'px'; shield.style.top = rect.top+'px';
        shield.style.width = rect.width+'px'; shield.style.height = rect.height+'px';
      }
    } else {
      ring.style.display = 'none';
      shield.style.display = 'none';
    }
  }

  function repositionCurrentStep(){
    if(!tourActive) return;
    var step = TOUR_STEPS[tourIndex];
    var target = currentTourTarget();
    var caption = document.getElementById('tour-caption');
    var vw = window.innerWidth, vh = window.innerHeight;

    if(!target){
      // No anchor for this step (or it no longer resolves) — degenerate
      // centered rect makes the same 4-panel code cover the whole screen.
      applyScrim({ top:vh/2, bottom:vh/2, left:vw/2, right:vw/2, width:0, height:0 }, false);
      caption.className = 'tour-caption centered';
      var capRect = caption.getBoundingClientRect();
      var margin = 14;
      var top = Math.max(margin, (vh-capRect.height)/2);
      var left = Math.max(margin, Math.min((vw-capRect.width)/2, vw - capRect.width - margin));
      caption.style.top = top+'px';
      caption.style.left = left+'px';
      return;
    }

    caption.className = 'tour-caption';
    var h = caption.getBoundingClientRect().height;
    var room = Math.max(32, vh - h - 36);
    if(step.sel === '#theme-grid'){
      // Every theme stays reachable, including on narrow screens.
      target.style.maxHeight = Math.max(60,room-62)+'px';
    }
    var rect = target.getBoundingClientRect();
    if(target.id !== 'tabbar' && (rect.bottom > room && vh - rect.top > room || rect.top < 0 || rect.bottom > vh)){
      // Move the example into the space above the card. At the bottom of
      // the page scrolling may stop early, so try the other side as well.
      var gap = Math.max(9,Math.round((room-rect.height)/2));
      window.scrollBy(0,Math.round(rect.top-gap));
      rect = target.getBoundingClientRect();
      if(rect.bottom>room+1 && rect.top>gap+1 && rect.height<room-10){
        window.scrollBy(0,Math.round(rect.bottom-vh+gap));
        rect = target.getBoundingClientRect();
      }
    }
    if(rect.bottom>room && vh-rect.top>room){
      // Oversized, noninteractive examples (the dial, editor) need a
      // smaller window into the example at large font scales.
      var t = Math.max(0,rect.top), b = Math.min(rect.bottom,room);
      if(t >= b){ t=Math.max(vh-room,rect.top); b=Math.min(vh,rect.bottom); }
      if(b>t) rect={left:rect.left,right:rect.right,width:rect.width,top:t,bottom:b,height:b-t};
    }
    applyScrim(rect, !!step.live);
    positionTourCaption(rect);
  }

  function positionTourCaption(rect){
    var caption = document.getElementById('tour-caption');
    var margin = 14;
    var vw = window.innerWidth, vh = window.innerHeight;
    var capRect = caption.getBoundingClientRect();
    var spaceBelow = vh - rect.bottom - 2*margin;
    var spaceAbove = rect.top - 2*margin;
    var top;
    if(capRect.height <= spaceBelow){
      top = rect.bottom + margin; // fits fully below — preferred
    } else if(capRect.height <= spaceAbove){
      top = rect.top - margin - capRect.height; // fits fully above
    } else if(spaceBelow >= spaceAbove){
      // neither side fully fits: still never overlap the target — use the
      // roomier side and let the caption's own max-height/scroll (see CSS)
      // absorb the rest, instead of centering over the highlighted content.
      top = Math.max(margin, rect.bottom + margin);
    } else {
      top = Math.max(margin, rect.top - margin - capRect.height);
    }
    var left = Math.min(Math.max(margin, rect.left), vw - capRect.width - margin);
    top = Math.min(Math.max(margin, top), vh - margin - Math.min(capRect.height, vh - margin*2));
    caption.style.top = top+'px';
    caption.style.left = left+'px';
  }

  // Puts the app on the view (and note editor state) a step needs. Only the tour may do this while navigation is locked.
  function tourNoteFront(){
    var ids = activeFrontIdsThisCycle();
    return ids[0] || Object.keys(state.fronts)[0] || null;
  }
  function prepareTourView(step){
    var want = step.view || 'cycle';
    if(currentView !== want) setView(want, true);
    if(want === 'notes'){
      if(step.editor){ var fid = tourNoteFront(); if(fid && notesEditorTarget !== fid) openNoteEditor(fid); }
      else if(notesEditorTarget){ closeNoteEditor(); }
    }
  }

  function showTourStep(i){
    if(i<0) i=0;
    if(i>=TOUR_STEPS.length){ endTour(); return; }
    tourIndex = i;
    var step = TOUR_STEPS[i];

    prepareTourView(step);
    if(step.open){
      var d = document.getElementById(step.open);
      if(d && !d.open) d.open = true;
    }
    if(document.activeElement && document.activeElement.blur && !document.getElementById('tour-caption').contains(document.activeElement)){
      document.activeElement.blur(); // keyboard focus must not stay on a control the tour has made look-only
    }

    document.getElementById('tour-progress').textContent = (i+1)+' / '+TOUR_STEPS.length;
    document.getElementById('tour-title').textContent = step.title;
    document.getElementById('tour-text').textContent = step.text;
    document.getElementById('tour-prev').style.visibility = i===0 ? 'hidden' : 'visible';
    document.getElementById('tour-next').textContent = (i===TOUR_STEPS.length-1) ? L.finish : L.next;
    var card = document.getElementById('tour-caption');
    card.style.display = 'flex';
    card.scrollTop = 0;
    document.getElementById('tour-text').scrollTop = 0;

    var target = currentTourTarget();
    var themes = document.getElementById('theme-grid');
    themes.classList.toggle('tour-choices',target === themes);
    themes.style.maxHeight = '';
    if(target){
      if(target===themes) themes.scrollTop = 0;
      target.scrollIntoView({ behavior:'auto', block:'center' });
    }
    // Re-measure repeatedly rather than once after a guessed delay: the
    // scrollIntoView above, a just-opened <details> animating, a view switch and
    // web fonts finishing all shift layout after this point.
    repositionCurrentStep();
    setTimeout(repositionCurrentStep, 120);
    setTimeout(repositionCurrentStep, 260);
    setTimeout(repositionCurrentStep, 420);
  }

  var savedBodyOverflow, savedHtmlOverflow, savedScrollOverflow = [];
  function lockScroll(){
    savedBodyOverflow = document.body.style.overflow;
    savedHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    savedScrollOverflow = [];
    Array.prototype.forEach.call(document.querySelectorAll('.mgmt-scroll'), function(el){
      savedScrollOverflow.push([el, el.style.overflowY]);
      el.style.overflowY = 'hidden';
    });
  }
  function unlockScroll(){
    document.body.style.overflow = savedBodyOverflow || '';
    document.documentElement.style.overflow = savedHtmlOverflow || '';
    savedScrollOverflow.forEach(function(p){ p[0].style.overflowY = p[1] || ''; });
    savedScrollOverflow = [];
  }

  // During the tour a click (pointer OR keyboard) can reach the app only through the tour's own card, or through
  // the lit control of a step marked live. Everything else is swallowed before any handler sees it.
  document.addEventListener('click', function(e){
    if(!tourActive) return;
    var t = e.target;
    if(t && t.closest && t.closest('#tour-caption')) return;
    var step = TOUR_STEPS[tourIndex];
    if(step && step.live){
      var lit = currentTourTarget();
      if(lit && t && lit.contains(t)) return;
    }
    e.preventDefault();
    e.stopPropagation();
  }, true);

  function startTour(){
    closeModal(false);
    tourActive = true;
    document.body.classList.add('touring');
    document.getElementById('tabbar').classList.add('tour-locked');
    notesEditorTarget = null;
    setView('cycle', true); // the tour always starts from the cycle tab
    window.scrollTo(0, 0);
    lockScroll();
    showTourStep(0);
    clearInterval(tourPollTimer);
    tourPollTimer = setInterval(repositionCurrentStep, 400);
  }
  function endTour(){
    if(!tourActive) return;
    tourActive = false;
    document.body.classList.remove('touring');
    var themes = document.getElementById('theme-grid');
    themes.classList.remove('tour-choices');
    themes.style.maxHeight = '';
    clearInterval(tourPollTimer);
    unlockScroll();
    ['top','bottom','left','right'].forEach(function(k){
      document.getElementById('tour-scrim-'+k).style.display = 'none';
    });
    document.getElementById('tour-ring').style.display = 'none';
    document.getElementById('tour-shield').style.display = 'none';
    document.getElementById('tour-caption').style.display = 'none';
    document.getElementById('tabbar').classList.remove('tour-locked');
    setView('cycle');
    window.scrollTo(0, 0);
    try{ localStorage.setItem(ONBOARDING_KEY, '1'); }catch(e){}
  }

  document.getElementById('tour-next').onclick = function(){ showTourStep(tourIndex+1); };
  document.getElementById('tour-prev').onclick = function(){ showTourStep(tourIndex-1); };
  document.getElementById('tour-skip').onclick = endTour;

  window.addEventListener('resize', repositionCurrentStep);
  window.addEventListener('scroll', repositionCurrentStep, true); // capture phase — the
  // scrolling element during the tour is often .mgmt-scroll, not window itself

  /* ============ INIT ============ */
  function catchUpNow(){
    clockRepaired = false; resumed = false;
    var c = checkCycleAdvance();
    var d = checkDailyAdvance();
    if(c>0 || d>0){
      saveState(); renderAll();
      toast(c>0 ? L.advanced : L.dailyReset);
    } else if(resumed){
      saveState(); renderAll(); toast(L.autoResumed);
    } else if(clockRepaired){
      saveState(); renderAll();
      toast(L.clockBack, true);
    } else {
      tickClock();
    }
  }

  async function init(){
    if(navigator.storage && navigator.storage.persist){
      navigator.storage.persist().catch(function(){});
    }

    state = await loadState();
    checkCycleAdvance();
    checkDailyAdvance();
    saveState();
    buildDial();
    setView('cycle');
    renderAll();
    // the thumb was measured while the page was still scaled/hidden by the boot animation and before fonts settled

    var hasSeenOnboarding = false;
    try{ hasSeenOnboarding = !!localStorage.getItem(ONBOARDING_KEY); }catch(e){}
    var isFirstVisit = !hasSeenOnboarding;

    if(isFirstVisit){
      setTimeout(startTour, 1700); // after the boot animation
    } else {
      var neverBackedUp = !state.lastBackupISO||!state.confirmedFile;
      var backupStale = state.lastBackupISO && (Date.now() - new Date(state.lastBackupISO).getTime()) > 14*24*3600*1000;
      if(neverBackedUp || backupStale){
        setTimeout(function(){
          toast(neverBackedUp ? L.backupFirst : L.backupStale);
        }, 2200);
      }
    }
    if(bootNotice) setTimeout(function(){ toast(bootNotice, true); }, 900);

    setInterval(catchUpNow, 1000);
    // Explicit saves are debounced. Visibility changes flush them immediately.

    document.addEventListener('visibilitychange', function(){
      if(document.visibilityState === 'visible') catchUpNow();
      else flushSave();
    });
    window.addEventListener('focus', catchUpNow);
    window.addEventListener('pageshow', catchUpNow);
    window.addEventListener('pagehide', flushSave);

    // another tab/window of this app wrote newer data: adopt it instead of overwriting it later
    window.addEventListener('storage', function(e){
      if(e.key===ROLLBACK){recoveryPresent=!!e.newValue;document.getElementById('undo-restore').hidden=!recoveryPresent;}
      if(e.key !== STORAGE_KEY || !e.newValue || e.newValue === lastWrittenJSON) return;
      try{
        var next = restoreLocal(JSON.parse(e.newValue));
        state = next;
        resetUiMemory();
        checkCycleAdvance(); checkDailyAdvance();
        lastWrittenJSON = e.newValue;
        renderAll();
      }catch(err){ console.error('could not adopt state written by another tab', err); }
    });
  }

  init().catch(function(e){ console.error('init failed', e); });
})();
});
})();
