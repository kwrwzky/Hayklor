// Run suite.js inside real Chromium. Each boot gets its own document, clock and storage.
const fs=require('fs'), path=require('path'), {chromium}=require('playwright');
(async()=>{
 const www=path.resolve(process.argv[2]||path.join(__dirname,'../www'));
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_CHANNEL?{channel:process.env.CHROME_CHANNEL}:{})});
 try{
 const page=await browser.newPage({viewport:{width:430,height:890},timezoneId:'Asia/Baghdad'});
 await page.route('**/*',route=>{
   const name=new URL(route.request().url()).pathname.slice(1);
   if(!name) return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'});
   if(/^(fonts|brand)\/[\w.-]+$/.test(name))return route.fulfill({path:path.join(www,name)});
   return route.fulfill({status:204});
 });
 page.on('console',v=>{if(v.type()==='log'||v.type()==='error')console.log(v.text())});
 page.on('pageerror',err=>console.log('PAGE ERROR',err.message));
 await page.goto('https://hayklor.test/');
 const files=Object.fromEntries(['index.html','app.js','app.css','language.js','locales/ar.js'].map(n=>[n,fs.readFileSync(path.join(www,n),'utf8')]));
 const suite=fs.readFileSync(path.join(__dirname,'suite.js'),'utf8');
 const result=await page.evaluate(({files,suite})=>new Promise((resolve,reject)=>{
   class VirtualConsole{on(k,fn){this[k]=fn}}
   class JSDOM{
     constructor(html,options){
       const frame=document.createElement('iframe');frame.width=390;frame.height=824;document.body.appendChild(frame);
       const w=this.window=frame.contentWindow, d=w.document; d.open();
       const map=new Map();
       Object.assign(w.Storage.prototype,{getItem:k=>map.get(String(k))??null,setItem:(k,v)=>map.set(String(k),String(v)),removeItem:k=>map.delete(String(k)),key:n=>Array.from(map.keys())[n]??null,clear:()=>map.clear()});
       Object.defineProperty(w.Storage.prototype,'length',{get:()=>map.size});
       w.close=()=>frame.remove();
       w.showSaveFilePicker=w.showOpenFilePicker=undefined;
       w.HTMLAnchorElement.prototype.click=function(){};
       w.console.error=(...args)=>options.virtualConsole.error(...args);
       w.addEventListener('error',e=>options.virtualConsole.jsdomError(e));
       Object.defineProperty(w.navigator,'vibrate',{value:()=>false,configurable:true});
       options.beforeParse(w);
       d.write(html);d.close();
     }
   }
   let report='';
   const modules={fs:{readFileSync:n=>files[n],writeFileSync:(_,s)=>report=s},path:{join:(...a)=>a.at(-1)},jsdom:{JSDOM,VirtualConsole}};
   const process={argv:['','','www'],exit:code=>resolve({code,report})};
   try{new Function('require','process','__dirname',suite)(n=>modules[n],process,'.')}catch(e){reject(e)}
 }),{files,suite});
 if(result.report)fs.writeFileSync(path.join(__dirname,'last-results.json'),result.report);
 process.exitCode=result.code;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=2});
