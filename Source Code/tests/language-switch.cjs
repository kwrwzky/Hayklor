// Check each offline pack and a full round trip through every language in one page.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict'), {pathToFileURL}=require('node:url');
const base=path.resolve(process.argv[2] || path.join(__dirname,'../www'));
const packs={};
const fields=s=>(s.match(/\{\d+\}/g)||[]).sort();
for(const code of ['ar','en','fr','de','es','ko','zh']){
  const raw=fs.readFileSync(path.join(base,'locales',code+'.js'),'utf8');
  assert.ok(raw.startsWith('window.HayklorI18n.register("'+code+'", {'));
  const pack=packs[code]=JSON.parse(raw.slice(raw.indexOf('{'),raw.lastIndexOf('}')+1));
  assert.deepEqual(Object.keys(pack).sort(),Object.keys(packs.ar).sort());
  for(const [key,v] of Object.entries(pack)){
    assert.ok(typeof v==='string' && v.trim().length,code+' '+key);
    assert.deepEqual(fields(v),fields(packs.ar[key]),code+' '+key);
  }
}
console.log('PASS 7 packs x '+Object.keys(packs.ar).length+' nonempty entries and all interpolation fields');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{})});
  try {
    const ctx=await browser.newContext({locale:'pl-PL',offline:true,viewport:{width:360,height:640},reducedMotion:'reduce'});
    const p=await ctx.newPage(), requests=[],errors=[];
    p.on('request',r=>{if(r.url().includes('/locales/'))requests.push(r.url().split('/').pop())});
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      localStorage.setItem('life-os-onboarding-done-v1','1');
      window.createdIntervals=[];
      const original=window.setInterval;
      window.setInterval=function(cb,delay,...args){
        window.createdIntervals.push(delay);
        return original.call(window,cb,delay,...args);
      };
    });
    await p.goto(pathToFileURL(path.join(base,'index.html')).href);
    const ready=()=>p.waitForSelector('#active-grid .fcard',{timeout:6000});
    await ready();
    assert.equal(await p.evaluate(()=>document.documentElement.lang),'en');
    const intervals=await p.evaluate(()=>window.createdIntervals);
    const expected=['en.js'];
    await p.evaluate(()=>document.getElementById('language-settings').open=true);
    let last='en';
    for(const code of ['en','ar','es','de','fr','zh','ko','ko','en','ar','ar']){
      await p.evaluate(code=>document.querySelector('button[data-lang="'+code+'"]').click(),code);
      await p.waitForFunction(code=>document.documentElement.lang===(code==='zh'?'zh-Hans':code),code,{timeout:5000});
      if(code!==last) expected.push(code+'.js');
      last=code;
      assert.deepEqual(requests,expected);
      assert.equal(await p.locator('#language-options [aria-pressed="true"]').getAttribute('data-lang'),code);
      assert.equal(await p.locator('#view-btn-log span').textContent(),packs[code].progress);
      assert.equal(await p.locator('#language-prompt').textContent(),packs[code].pickLanguage);
      assert.equal(await p.locator('script[src*="locales/"]').count(),0);
    }
    await p.waitForTimeout(2200);
    assert.deepEqual(await p.evaluate(()=>window.createdIntervals),intervals);
    assert.deepEqual(requests,expected);
    assert.deepEqual(errors,[]);
    await p.reload();await ready();
    assert.equal(await p.evaluate(()=>document.documentElement.lang),'ar');
    assert.deepEqual(requests,[...expected,'ar.js']);
    console.log('PASS repeated language changes offline, no duplicate requests, no extra intervals, saved choice on reload');
  } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
