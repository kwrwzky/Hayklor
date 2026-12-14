// Round trip a real old-version browser state through the new import flow.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{})});
 try {
 const p=await browser.newPage({viewport:{width:390,height:780},locale:'ar-IQ',hasTouch:true,isMobile:true,reducedMotion:'reduce'});
 let root=path.resolve(process.argv[2]),errs=[];
 await p.route('**/*',r=>{
  const name=new URL(r.request().url()).pathname.slice(1);
  if(!/^(?:app\.(css|js)|language\.js|index\.html|locales\/[a-z]+\.js|(?:fonts|brand)\/[\w.-]+)$/.test(name))return r.fulfill({status:204});
  return r.fulfill({path:path.join(root,name),headers:{'cache-control':'no-store'}});
 });
 p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{
  localStorage.setItem('life-os-onboarding-done-v1','1');
  window.events=[];window.HayclorNative={schedule(...a){events.push(a)},cancel(){},haptic(){},setBars(){},version(){return '2.3.0'},notifPermission(){return 'granted'}};
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.copy=s}}});
 });
 const ready=()=>p.waitForSelector('#active-grid .fcard'),get=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('life-os-state-v1')));
 await p.goto('https://hayklor.test/index.html');await ready();
 const old=await p.evaluate(()=>{
  const btn=s=>document.querySelector(s).click();btn('#view-btn-log');document.querySelector('#mgmt-settings').open=true;
  const x=document.querySelector('#mgmt-fronts-list input');x.value='الدراسة ✦ 學';x.dispatchEvent(new Event('change',{bubbles:true}));
  btn('#copy-backup-btn');return window.copy;
 });
 assert.ok(old);assert.equal(JSON.parse(old).fronts.task1.name,'الدراسة ✦ 學');
 root=path.resolve(process.argv[3]);await p.reload();await ready();
 await p.evaluate(source=>window.__nativeFileOpened(source),old);
 assert.equal(await p.locator('.insight-kpi').count(),6);
 await p.evaluate(()=>document.querySelector('.modal-btn.danger').click());await p.waitForTimeout(300);
 const s=await get();
 assert.equal(s.fronts.task1.name,'الدراسة ✦ 學');assert.ok(!s.fronts.task1.born&&s.fronts.task1.since);
 assert.equal(s.lastBackupISO,null);
 const skip=await p.evaluate(()=>{const g=document.querySelectorAll('#mgmt-groups-list select');return [...g].flatMap(s=>Array.from(s.options).map(v=>v.value)).find(s=>/skip|rest/i.test(s))});
 assert.ok(skip);const rot=JSON.parse(old);rot.schedule.fixed=[];rot.schedule.groups=rot.schedule.groups.slice(0,1);
 rot.schedule.groups[0].members=['task2',skip,'task3'];rot.prefs.reminders.cycle=true;
 await p.evaluate(json=>window.__nativeFileOpened(json),JSON.stringify(rot));
 await p.evaluate(()=>document.querySelector('.modal-btn.danger').click());await p.waitForTimeout(300);
 let next=await p.evaluate(()=>window.events.filter(e=>e[0]===4901).at(-1));
 assert.deepEqual(next[3].split('\n').slice(1),['011']);
 assert.deepEqual(errs,[]);
 console.log('PASS 2.2.0 backup imported with mixed-language names, original age unknown, future rest mask 011');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
