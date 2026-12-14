const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const base=path.resolve(process.argv[2]||'../www');
const photos=process.argv[3]&&path.resolve(process.argv[3]);
if(photos)fs.mkdirSync(photos,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{})});
 try{
 for(let code of ['ar','en','de','ko','es','fr','zh']){
  let errs=[],max=code==='de'||code==='ar',width=max?360:320,height=max?660:568;
  const ctx=await browser.newContext({locale:code,offline:true,viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const p=await ctx.newPage(),wait=()=>p.waitForTimeout(90);
  p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{
   localStorage.setItem('life-os-onboarding-done-v1','1');window.future=0;
   const nativeNow=Date.now;Date.now=()=>nativeNow()+window.future;
  });
  await p.goto(pathToFileURL(path.join(base,'index.html')).href);
  await p.waitForSelector('#active-grid .fcard');
  await p.addStyleTag({content:'*{animation:none!important;transition:none!important;scroll-behavior:auto!important}#boot,#toast{display:none!important}'});
  const click=async sel=>{await p.evaluate(s=>document.querySelector(s).click(),sel);await wait()};
  const check=async name=>{
   await wait();
   const bad=await p.evaluate(()=>{
     let els=[...document.querySelectorAll('.modal-box,.insight-grid,.insight-kpi,.insight-line,.modal-btn,.history-link,.archive-entry,.archive-detail,.report-row,#reports,#archive-panel')];
     return els.filter(e=>e.offsetWidth>0&&(e.scrollWidth>e.clientWidth+3||e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left<-1)).map(e=>e.className);
   });
   if(bad.length)errs.push([name,bad]);
   let dialog=p.locator('.modal-box');
   if(await dialog.count()) {
    assert.ok(!/\{\{|\{\d+\}|undefined|NaN/.test(await dialog.innerText()),code+' '+name);
    if(code!=='ar')assert.ok(!/[\u0600-\u06ff]/.test(await dialog.innerText()),code+' '+name);
   }
   if(photos&&['ar','en','de'].includes(code))await p.screenshot({path:path.join(photos,code+'-new-'+name+'.png')});
  };
  if(max)await p.evaluate(()=>{let s=document.querySelector('#disp-zoom');s.value='150';s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}))});
  await click('#view-btn-log');
  await p.evaluate(()=>{let f=document.querySelector('#mgmt-fronts-list input');f.value='Study · 123456789012345678901234567890123456789';f.dispatchEvent(new Event('change',{bubbles:true}))});
  await click('#clusters .meter');await check('history');
  await click('.modal-btn.primary');await check('confirm');await click('.modal-btn.primary');
  await p.evaluate(()=>{let a=document.querySelector('#archive-panel');a.open=true;a.scrollIntoView({block:'center'})});await check('archived');
  assert.equal(await p.locator('#archive-list .archive-entry').count(),1);
  await click('.archive-entry .btn');await click('#view-btn-cycles');
  await click('#force-next-cycle-btn');await check('preview');await click('.modal-btn:not(.primary)');
  await p.evaluate(()=>{window.future=60*48*3600e3;window.dispatchEvent(new Event('focus'));});
  await click('#view-btn-log');
  await p.evaluate(()=>{let r=document.getElementById('reports');r.open=true;r.scrollIntoView({block:'center'})});
  await check('reports');assert.equal(await p.locator('.report-row').count(),2);
  await click('.report-row');await check('result');await click('.modal-btn');
  await click('#clusters .meter');await check('detail');await click('.modal-btn');
  await p.evaluate(()=>{let d=document.querySelector('#backup-panel');d.open=true;d.scrollIntoView({block:'center'})});
  await p.evaluate(()=>{window.buf='';Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.buf=s}}});});
  await click('#copy-backup-btn');await click('#paste-backup-btn');
  await p.evaluate(()=>document.querySelector('.modal-text').value=window.buf);await click('.modal-btn.primary');await check('replace');
  assert.equal(await p.locator('.insight-kpi').count(),6);await click('.modal-btn.danger');
  assert.equal(await p.locator('#undo-restore').getAttribute('hidden'),null);
  await click('#undo-restore');await check('rollback');await click('.modal-btn.danger');
  assert.deepEqual(errs,[],code+' '+JSON.stringify(errs));
  console.log('PASS',code,width,height,max?'150%':'100%','history, archive, preview, 60 cycles, reports, import, undo');
  await ctx.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
