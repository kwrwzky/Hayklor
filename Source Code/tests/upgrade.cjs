const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('path');
(async()=>{
 const b=await chromium.launch({headless:true,...(process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{})});
 try{
 let www=path.resolve(process.argv[2]), current=path.resolve(process.argv[3]);
 const p=await b.newPage({viewport:{width:380,height:790},hasTouch:true,isMobile:true,locale:"ar-IQ"});
 await p.route('**/*',r=>{
  const name=new URL(r.request().url()).pathname.slice(1)||'index.html';
  if(!/^(?:app\.(?:css|js)|language\.js|locales\/[a-z]+\.js|index\.html|(?:fonts|brand)\/[\w.-]+)$/.test(name))return r.fulfill({status:204});
  return r.fulfill({path:path.join(www,name),headers:{'cache-control':'no-store'}});
 });
 await p.addInitScript(()=>localStorage.setItem('life-os-onboarding-done-v1','1'));
 let errs=[];p.on('pageerror',e=>errs.push(e.message));
 const get=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('life-os-state-v1')));
 await p.goto('https://hayklor.test/index.html');
 await p.waitForTimeout(1800);
 for(let i=0;i<4;i++) await p.locator('#active-grid .fcard:first-child .log-btn').first().tap();
 for(let i=0;i<4;i++) await p.locator('#daily-grid .orb').first().tap();await p.waitForTimeout(450);
 const old=await get();
 assert.equal(old.totalLogged,2);
 assert.equal(old.schedule.groups[2].companions.task7,'task10');
 www=current;await p.reload();await p.waitForTimeout(1850);
 const fresh=await get();
 assert.equal(fresh.totalLogged,2);
 const options=await p.evaluate(()=>{let s=JSON.parse(localStorage.getItem('life-os-state-v1'));return JSON.parse(localStorage.getItem('hayklor.23.prefs'+s.parts.prefs))});
 assert.deepEqual(options.prefs,old.prefs);assert.deepEqual(options.displaySettings,old.displaySettings);
 assert.equal(fresh.prefs,undefined);assert.equal(fresh.displaySettings,undefined);
 assert.deepEqual(Object.keys(fresh.fronts),Object.keys(old.fronts));
 for(const id of Object.keys(old.fronts))for(const k of Object.keys(old.fronts[id]))assert.deepEqual(fresh.fronts[id][k],old.fronts[id][k]);
 for(const k of ['categories','stats','dailyFlags','cycleNumber','cycleStartISO','notes','freeTarget','cycleHistory'])assert.deepEqual(fresh[k],old[k],k);
 assert.deepEqual(fresh.schedule.groups[2].companions,{task7:'task10',task8:'task10',task9:'task10'});
 assert.deepEqual(fresh.currentAssignment.groups,old.currentAssignment.groups);
 assert.equal(fresh.cycleFlags.fixed.task1,true); assert.equal(fresh.dailyFlags.task11[0],true);
 assert.equal(await p.locator('#active-grid .fcard.done').count(),1);
 assert.equal(await p.locator('#daily-grid .orb.done').count(),1);
 for(let i=0;i<2;i++) await p.locator('#active-grid .undo-link').first().tap();for(let i=0;i<2;i++) await p.locator('.orb-back').first().tap();await p.waitForTimeout(300);
 const undone=await get();assert.equal(undone.totalLogged,0);assert.equal(undone.stats.task1,0);assert.equal(undone.stats.task11,0);
 assert.deepEqual(errs,[]);console.log('PASS Android asset upgrade simulation: 2.2.0 to 2.3.0 using the same storage origin, four half steps and four precise undos');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
