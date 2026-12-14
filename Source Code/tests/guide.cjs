// Exercise every real guide card offline, without a test hook in app.js.
const {chromium}=require('playwright'), path=require('path'), fs=require('fs'), {pathToFileURL}=require('url');
const assert=require('node:assert/strict');
(async()=>{
 const root=path.resolve(process.argv[2]||path.join(__dirname,'../www'));
 const photos=process.argv[3] && path.resolve(process.argv[3]);
 if(photos)fs.mkdirSync(photos,{recursive:true});
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{})});
 try{
 for(const [width,height,native] of [[390,844,true],[320,568,false],[360,640,true]]){
  const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,locale:'ar-IQ',offline:true});
  const p=await ctx.newPage();const errors=[];
  p.on('pageerror',err=>errors.push(err.message));p.on('console',m=>{if(m.type()==='error') errors.push(m.text())});
  await p.addInitScript(native=>{
    localStorage.setItem('life-os-onboarding-done-v1','1');
    if(native)window.HayclorNative={haptic(){},setBars(){},schedule(){},cancel(){},share(){},notifPermission(){return 'granted'}};
  },native);
  await p.goto(pathToFileURL(path.join(root,'index.html')).href);await p.waitForTimeout(1700);
  const snap=async name=>{if(photos) await p.screenshot({path:path.join(photos,width+'-'+name+'.png'),animations:'disabled'})};
  const sel=t=>p.locator(t).first();
  await p.addStyleTag({content:'*{scroll-behavior:auto!important;transition-duration:0s!important;animation-duration:0s!important;}'});
  if(width===360) await p.evaluate(()=>{const z=document.getElementById('disp-zoom'); z.value='150';z.dispatchEvent(new Event('input',{bubbles:true}))});
  await sel('#help-btn').click();
  const titles=new Set(),bodies=new Set();
  let overlaps=[];
  for(let j=1;j<=37;j++){
   const report=await p.evaluate(j=>{
     const el=id=>document.getElementById(id),box=id=>el(id).getBoundingClientRect();
     const c=box('tour-caption'),a=box('tour-ring'),b=box('tour-next'),text=el('tour-text');
     const btn=document.querySelector('#active-grid .log-btn')?.getBoundingClientRect();
     if(j===11 && (!btn||btn.top<a.top-1||btn.bottom>a.bottom+1)) throw Error('completion target hidden at '+innerWidth);
     return {title:el('tour-title').textContent,body:text.textContent,step:el('tour-progress').textContent,
      overflow:c.left<0||c.right>innerWidth+1||c.top<0||c.bottom>innerHeight+1||el('tour-caption').scrollWidth>el('tour-caption').clientWidth+1||b.bottom>innerHeight+1,
      overlap:Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top)>8&&Math.min(a.right,c.right)-Math.max(a.left,c.left)>8,
      active:a.width>0 && a.bottom>0 && a.top<innerHeight};
    },j);
   assert.equal(report.step,j+' / 37');
   assert.ok(report.title && report.body.length>34,'missing text on '+j);
   assert.ok(!report.overflow,'caption overflow on '+j+' at '+width);
   if(j!==1&&j!==37) assert.ok(report.active,'no spotlight step '+j+' '+width);
   if(report.overlap) overlaps.push(j);
   if(j===10)assert.equal(report.title.includes('يذكّرك'),native);
   titles.add(report.title);bodies.add(report.body);
   if([1,2,7,10,11,16,28,29,32,37].includes(j))await snap('step'+j);
   await p.evaluate(()=>document.getElementById('tour-next').click());
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  }
  assert.equal(titles.size,37);assert.equal(bodies.size,37);assert.equal(await sel('#tour-caption').isVisible(),false);
  assert.deepEqual(overlaps,[],'spotlight intersects the guide card on '+width+' at steps '+overlaps.join(','));
  console.log('PASS 37 unique cards, captions, targets + exit',width,native?'Android bridge':'web',width===360?'150% font':'default font','no spotlight overlap');
  await p.evaluate(()=>{document.getElementById('clock-settings').open=true;document.getElementById('stumble-panel').scrollIntoView({block:'center'})});
  await snap('clock');
  await p.evaluate(()=>{document.getElementById('view-btn-log').click();document.getElementById('mgmt-settings').open=true;document.getElementById('mgmt-fronts-list').firstElementChild.scrollIntoView({block:'center'})});
  await snap('tasks');
  await p.evaluate(()=>{document.getElementById('backup-panel').open=true;document.querySelector('.backup-grid').scrollIntoView({block:'center'})});
  await snap('backups');
  const captions=await p.evaluate(()=>Array.from(document.querySelectorAll('#help-btn,.note-btn,.note-arrow,.member-head button:not(.member-grip),.mgmt-x:not(.add-member),.orb-unit,#stumble-btn,#early-start-guard-btn,#force-next-cycle-btn,.tab-btn,#notes-back-btn,.backup-grid button')).map(el=>[el.id||el.className,el.querySelector('small')?.textContent]));
  assert.ok(captions.length>35);assert.deepEqual(captions.filter(a=>!a[1]),[]);
  console.log('PASS',captions.length,'inline labels and descriptions on default schedule');
  assert.deepEqual(errors,[]);await ctx.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
