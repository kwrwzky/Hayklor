// Run unmodified app assets in a mobile browser, with a simulated Android bridge on alternate runs.
const {chromium}=require('playwright'),path=require('path'),fs=require('fs'),assert=require('node:assert/strict'),{pathToFileURL}=require('url');
(async()=>{
 const base=path.resolve(process.argv[2]||path.join(__dirname,'../www')),url=pathToFileURL(path.join(base,'index.html')).href;
 const shots=process.argv[3]&&path.resolve(process.argv[3]);
 if(shots)fs.mkdirSync(shots,{recursive:true});
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{})});
 const regions={ar:'ar-IQ',en:'en-US',fr:'fr-CA',de:'de-AT',es:'es-MX',ko:'ko-KR',zh:'zh-TW',fallback:'it-IT'};
 let failures=[];
 try{
 for(let k of (process.env.TEST_LANGS||'ar en fr de es ko zh fallback').split(' ')){
  const code=k==='fallback'?'en':k,native=k!=='fallback',width=320,height=568;
  const ctx=await browser.newContext({locale:regions[k],timezoneId:'Asia/Baghdad',offline:true,isMobile:true,hasTouch:true,viewport:{width,height},reducedMotion:'reduce'});
  const p=await ctx.newPage(),errors=[],requests=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  p.on('request',r=>{if(r.url().includes('/locales/'))requests.push(r.url().split('/').pop())});
  await p.addInitScript(native=>{
   localStorage.setItem('life-os-onboarding-done-v1','1');
   window.alerts=[];
   if(native) window.HayclorNative={version(){return '2.3.0'},setBars(){},share(){},schedule(...s){window.alerts.push(s)},cancel(){},haptic(){},notifPermission(){return 'granted'}};
  },native);
  const ready=()=>p.waitForSelector('#active-grid .fcard',{timeout:6000});
  const photo=async name=>{if(shots&&k!=='fallback')await p.screenshot({path:path.join(shots,k+'-'+name+'.png'),animations:'disabled'})};
  const run=async fn=>p.evaluate(fn);
  const check=(value,name)=>{if(!value)failures.push(k+' '+name)};
  const jump=async id=>{await p.evaluate(id=>document.querySelector(id).scrollIntoView({block:'center',behavior:'instant'}),id);await p.waitForTimeout(70)};
  await p.goto(url);await ready();
  await p.addStyleTag({content:'*{transition-duration:0s!important;animation-duration:0s!important;scroll-behavior:auto!important}#toast{display:none!important}'});
  const tick=()=>run(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await tick();
  assert.deepEqual(requests,[code+'.js']);
  assert.equal(await run(()=>localStorage.getItem('hayklor.language.v1')),code);
  assert.equal(await run(()=>document.documentElement.dir),code==='ar'?'rtl':'ltr');
  await photo('dial');
  const leftovers=await run(()=>{
   let texts=[document.body.textContent,...Array.from(document.querySelectorAll('*')).flatMap(el=>['title','placeholder','aria-label'].map(a=>el.getAttribute(a)||''))];
   return texts.join(' ').match(/\{\{\w+\}\}/g)||[];
  });check(!leftovers.length,'placeholders '+JSON.stringify(leftovers.slice(0,9)));
  await run(()=>{document.querySelector('#language-settings').open=true;});
  await jump('#language-settings');await photo('languages');
  const geometry=await run(()=>['#language-settings','#display-settings'].map(id=>{const el=document.querySelector(id+' .ic');return [el.offsetWidth,el.offsetHeight]}));
  assert.deepEqual(geometry[0],geometry[1]);
  await run(()=>{document.querySelectorAll('details:not([hidden])').forEach(d=>d.open=true);document.querySelector('#rem-cycle').click()});
  if(native) {
   const pack=file=>{const raw=fs.readFileSync(path.join(base,'locales',file+'.js'),'utf8');return JSON.parse(raw.slice(raw.indexOf('{'),raw.lastIndexOf('}')+1))};
   const reminder=(await run(()=>window.alerts)).at(-1);
   assert.equal(reminder[2],'Hayklor · '+pack(code).reminders);
   assert.equal(reminder[3],pack(code).notifyCycle.replace('{0}','1').replace('{1}','4'));
  }
  const fit=async view=>{
   const r=await run(()=>{
    let elements=Array.from(document.querySelectorAll('button, input, select, .fcard,.meter,.member,.orb,.kpi,.lchip,summary,.lang-choice,.dial-daily,.tab-btn small,.meaning-text,.theme-card .tn,.seg-ctl,.member-head,.mgmt-row,.micro-help,.mgmt-x small,.tab-btn span'));
    return [...new Set(elements.filter(e=>{const b=e.getBoundingClientRect();return b.width&&!e.closest('#toast,#tour-caption')&&(b.left< -1||b.right>innerWidth+1 || (e.tagName!=='INPUT'&&e.tagName!=='SELECT'&&e.clientWidth&&e.scrollWidth>e.clientWidth+3))}).map(e=>e.id||e.className||e.parentElement.className))];
   });
   check(!r.length,view+' overflow '+JSON.stringify(r));
  };
  await tick();await fit('cycle');
  await jump('#stumble-panel');await photo('pause');
  await run(()=>document.querySelector('#view-btn-log').click());await tick();await fit('progress');
  await jump('#mgmt-fronts-list .mgmt-row');await photo('tasks');await jump('.backup-grid');await photo('backup');
  await run(()=>document.querySelector('#mgmt-fronts-list .mgmt-x').click());await tick();
  const txt=await run(()=>document.querySelector('.modal-box')?.innerText||'');
  check(txt.length>15&&!txt.includes('{0}'),'delete message');
  await run(()=>document.querySelector('.modal-btn').click());await tick();
  await run(()=>document.querySelector('#view-btn-notes').click());await tick();await fit('notes');
  const inherited=await run(()=>{
    let text=[document.body.textContent,...Array.from(document.querySelectorAll('*')).flatMap(e=>['title','aria-label','placeholder'].map(n=>e.getAttribute(n))),...window.alerts.map(r=>r[3])].join(' ');
    return text.match(/[\u0600-\u06ff][^\n]{0,32}/g)||[];
  });if(code!=='ar')check(!inherited.filter(s=>!s.startsWith('العربية')).length,'Arabic from app '+JSON.stringify(inherited.filter(s=>!s.startsWith('العربية')).slice(0,5))+' count '+inherited.length);
  await run(()=>{document.querySelectorAll('details').forEach(d=>d.open=false);document.querySelector('#help-btn').click()});
  const titles=new Set();
  for(let j=1;j<=37;j++){
    await tick();
    const v=await run(()=>{
     const box=id=>document.getElementById(id).getBoundingClientRect();
     let c=box('tour-caption'),b=box('tour-next'),a=box('tour-ring'),title=document.getElementById('tour-title').innerText,body=document.getElementById('tour-text').innerText;
     return {title,body,number:document.querySelector('#tour-progress').innerText,bad:c.left<0||c.right>innerWidth+1||c.bottom>innerHeight+1||b.bottom>innerHeight+1||b.width<=0,overlap:Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top)>8&&Math.min(a.right,c.right)-Math.max(a.left,c.left)>8};
    });
    check(v.number===j+' / 37'&&v.title&&v.body.length>16,'empty step '+j);
    if(code!=='ar')check(!/[\u0600-\u06ff]/.test(v.title+v.body),'Arabic guide '+j);
    check(!v.bad&&!v.overlap,'guide fit '+j);
    titles.add(v.title);if(j===11||j===16)await photo('tour'+j);
    await run(()=>document.querySelector('#tour-next').click());
  }
  assert.equal(titles.size,37);
  assert.deepEqual(requests,[code+'.js']);
  await run(()=>{document.querySelector('#view-btn-log').click();document.querySelector('#mgmt-settings').open=true;let x=document.querySelector('#mgmt-fronts-list input');x.value='قراءتي {{help}} ✓';x.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#view-btn-cycles').click();document.getElementById('language-settings').open=true});
  let next=code==='ar'?'de':'ar';
  await p.locator('button[data-lang="'+next+'"]').tap();
  await p.waitForFunction(next=>document.documentElement.lang===next,next,{timeout:5000});
  await tick();
  check((await run(()=>document.querySelector('#active-grid .fcard-name').textContent)).includes('قراءتي {{help}} ✓'),'user text');
  assert.deepEqual(requests,[code+'.js',next+'.js']);
  if(native){
    const switched=(await run(()=>window.alerts)).at(-1);
    const raw=fs.readFileSync(path.join(base,'locales',next+'.js'),'utf8'),pk=JSON.parse(raw.slice(raw.indexOf('{'),raw.lastIndexOf('}')+1));
    assert.equal(switched[2],'Hayklor · '+pk.reminders);
    assert.equal(switched[3],pk.notifyCycle.replace('{0}','1').replace('{1}','4'));
    assert.equal(await run(()=>document.querySelector('#view-btn-log span').textContent),pk.progress);
    assert.equal(await run(()=>document.querySelector('#theme-grid .tn').textContent),pk.neonDeco);
  }
  await p.reload();await ready();
  assert.equal(await run(()=>document.documentElement.lang),next);
  assert.equal(await run(()=>JSON.parse(localStorage.getItem('life-os-state-v1')).fronts.task1.name),'قراءتي {{help}} ✓');
  assert.deepEqual(requests,[code+'.js',next+'.js',next+'.js']);
  check(!errors.length,errors.join(' '));
  console.log('CHECK',regions[k],requests.join(' '),failures.filter(x=>x.startsWith(k+' ')).slice(0,10));
  await ctx.close();
 }
 assert.deepEqual(failures,[]);
 console.log('PASS detection, single-pack loading, saved choice, all tour steps, translations, layout, custom labels, alerts and direction');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
