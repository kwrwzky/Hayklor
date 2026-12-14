// Touch acceptance on the release files. No network requests or app test hooks are needed.
const {chromium}=require('playwright'), path=require('path'),fs=require('fs'),{pathToFileURL}=require('url');
const assert=require('node:assert/strict');
(async()=>{
 const dir=path.resolve(process.argv[2]||path.join(__dirname,'../www'));
 const out=process.argv[3] ? path.resolve(process.argv[3]) : null;
 if(out) fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{})});
 try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,locale:'ar-IQ',timezoneId:'Asia/Baghdad'});
 await ctx.setOffline(true);
 await ctx.addInitScript(()=>{
  localStorage.setItem('life-os-onboarding-done-v1','1');
  window.calls=[];
  window.HayclorNative={haptic:()=>{},setBars:()=>{},version:()=>'2.3.0',notifPermission:()=>'granted',schedule:(...a)=>calls.push(a),cancel:()=>{}};
 });
 const p=await ctx.newPage(), errors=[]; p.setDefaultTimeout(6500);
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error') errors.push(m.text())});
 const l=s=>p.locator(s).first(),tap=async s=>l(s).tap(),count=async s=>p.locator(s).count();
 const shot=async name=>{if(out)await p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'})};
 const center=async s=>{await l(s).evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));await p.waitForTimeout(100)};
 const get=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('life-os-state-v1')));
 const cdp=await ctx.newCDPSession(p);
 const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:type==='End'||type==='Cancel'?[]:[{x,y}]});
 const xy=async s=>{const b=await l(s).boundingBox();return [b.x+b.width/2,b.y+b.height/2]};
 async function drag(a,b,ms){
   const [x,y]=await xy(a),[tx,ty]=await xy(b);
   await touch('Start',x,y);await p.waitForTimeout(ms);
   for(let j=1;j<=8;j++){await touch('Move',x+(tx-x)*j/8,y+(ty-y)*j/8);await p.waitForTimeout(22);}
   await touch('End');await p.waitForTimeout(270);
 }
 await p.goto(pathToFileURL(path.join(dir,'index.html')).href);await p.waitForTimeout(2300);
 await shot('home');console.log('start',await l('#about-ver').textContent());
 const first='#active-grid .fcard:first-child',log=first+' .log-btn';
 await center(log);await tap(log);await p.waitForTimeout(820);assert.equal(await count(first+'.half'),0);
 await tap(log);assert.equal(await count(first+'.half'),0);await tap(log);
 assert.equal(await count(first+'.half'),1);await p.waitForTimeout(380);await shot('half');
 await tap(log);await tap(log);assert.equal(await count(first+'.done'),1);
 await p.waitForTimeout(300);await p.reload();await p.waitForTimeout(1800);await center(first);
 await tap(first+' .undo-link');assert.equal(await count(first+'.half'),1);
 await tap(first+' .undo-link');assert.equal(await count(log),1);
 await center(log);let [x,y]=await xy(log);
 await touch('Start',x,y);await p.waitForTimeout(450);assert.equal(await count('.holding'),1);
 await touch('Cancel');await p.waitForTimeout(530);assert.equal(await count(first+'.done'),0);
 await touch('Start',x,y);await p.waitForTimeout(1000);await touch('End');await p.waitForTimeout(300);
 assert.equal(await count(first+'.done'),1);assert.equal((await get()).totalLogged,1);
 console.log('PASS touch: single, expired pair, two pairs, reload, two undos, cancellation, full hold');
 await center('#daily-grid');await tap('.orb');await tap('.orb');await p.waitForTimeout(250);assert.equal(await count('.orb.half'),1);await shot('daily');
 await tap('.orb-back');assert.equal(await count('.orb.half'),0);
 await tap('#view-btn-log');await p.waitForTimeout(300);await tap('#mgmt-settings summary');
 const group='#mgmt-groups-list .group-box:nth-child(2)';
 const src=group+' .member:nth-child(3) .member-grip',dest=group+' .member:first-child .member-grip';
 await center(group); await shot('members');
 await l(group+' .companion-sel').selectOption('task11');await p.waitForTimeout(200);
 await center(group);await drag(src,dest,250);assert.deepEqual((await get()).schedule.groups[1].members,['task4','task5','task6']);
 await drag(src,dest,1090);
 assert.deepEqual((await get()).schedule.groups[1].members,['task6','task4','task5']);
 assert.equal((await get()).schedule.groups[1].companions.task4,'task11');
 await l(group+' .add-member-sel').selectOption('@skip');await tap(group+' .add-member');
 assert.equal(await count(group+' .rest-slot'),1);
 await center(group);await shot('skip');
 console.log('PASS touch: daily, member companion, early drag, long-press reordering, rest slot');
 await tap('#view-btn-cycles');await p.waitForTimeout(240);await center('#clock-settings');await tap('#clock-settings summary');await center('#stumble-panel');
 await l('#resume-time').fill('03:00');await tap('#stumble-btn');await shot('stumble');await tap('.modal-btn.primary');
 await p.waitForTimeout(260);assert.equal(await l('#cycle-countdown').textContent(),'48:00:00');await center('#pause-banner');await shot('frozen');
 await p.reload();await p.waitForTimeout(1850);assert.equal(await l('#cycle-countdown').textContent(),'48:00:00');
 await tap('#edit-pause');await center('#stumble-panel');await l('#resume-time').fill('23:00');await tap('#stumble-btn');await tap('.modal-btn.primary');
 await tap('#resume-now');await p.waitForTimeout(1100);assert.equal(await l('#pause-banner').isVisible(),false);
 console.log('PASS touch: freeze, reload, reschedule and resume');
 await p.evaluate(()=>document.querySelector('#clock-settings').open=false);
 for(const width of [320,360,390,430,768]){
   await p.setViewportSize({width,height:820});await p.waitForTimeout(130);
   for(const view of ['#view-btn-cycles','#view-btn-log','#view-btn-notes']){
     await tap(view);await p.waitForTimeout(150);
     const overflow=await p.evaluate(()=>[...document.querySelectorAll('button, input, select, .fcard, .member, .orb')].filter(e=>{
       const r=e.getBoundingClientRect();return r.width && !e.closest('#toast,#tour') && (r.left< -1 || r.right>innerWidth+1)
     }).map(e=>e.id||e.className));
     assert.deepEqual(overflow,[],width+' '+view+' '+overflow.join(','));
   }
 }
 console.log('PASS layout: 5 widths x 3 tabs');assert.deepEqual(errors,[]);console.log('PASS no runtime errors');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
