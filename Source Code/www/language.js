/* Hayklor · local, on-demand language packs. No network API or translation timer. */
(function(){
  'use strict';
  var key='hayklor.language.v1';
  var languages={ar:'العربية',en:'English',fr:'Français',de:'Deutsch',es:'Español',ko:'한국어',zh:'简体中文'};
  var bindings=[], active='', pending='', onChange, current=null, staged=null;
  var root=document.documentElement;
  var byId=function(id){return document.getElementById(id);};
  function supported(code){return Object.prototype.hasOwnProperty.call(languages,code);}
  function firstLanguage(){
    var saved;
    try{saved=localStorage.getItem(key);}catch(ignore){}
    if(supported(saved)) return saved;
    var language=navigator.language || (navigator.languages && navigator.languages[0]) || 'en';
    var base=language.toLowerCase().split(/[-_]/)[0];
    return supported(base)?base:'en';
  }
  // Bind only author-supplied placeholders, once and before the first render.
  // User notes, imported data, task names and URLs never pass through here.
  function bind(){
    var walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT), node;
    function collect(el,attr){
      var raw=attr?el.getAttribute(attr):el.nodeValue;
      var m=/^\{\{([A-Za-z0-9_]+)\}\}$/.exec(raw);
      if(m) bindings.push({el:el,attr:attr,name:m[1]});
    }
    while((node=walker.nextNode())) collect(node,null);
    ['aria-label','placeholder','title'].forEach(function(attr){
      document.querySelectorAll('['+attr+']').forEach(function(el){collect(el,attr);});
    });
    var list=byId('language-options');
    Object.keys(languages).forEach(function(code){
      var btn=document.createElement('button');
      btn.type='button'; btn.className='lang-choice'; btn.dataset.lang=code;
      var label=document.createElement('bdi'); label.lang=code; label.textContent=languages[code];
      var check=document.createElement('span');check.className='lang-check';check.setAttribute('aria-hidden','true');
      btn.appendChild(label);btn.appendChild(check);
      btn.onclick=function(){if(!pending && active!==code) load(code);};
      list.appendChild(btn);
    });
  }
  function apply(code,strings){
    var first=!active;
    current=strings;active=code;
    root.lang=code==='zh'?'zh-Hans':code;
    root.dir=code==='ar'?'rtl':'ltr';
    bindings.forEach(function(b){
      if(b.attr) b.el.setAttribute(b.attr,strings[b.name]);
      else b.el.nodeValue=strings[b.name];
    });
    byId('language-current').textContent=languages[code];
    document.querySelectorAll('#language-options button').forEach(function(b){
      b.setAttribute('aria-pressed',String(b.dataset.lang===code));
    });
    var message=byId('language-message');
    message.textContent=strings.languageSaved;
    try{if(localStorage.getItem(key)!==code) localStorage.setItem(key,code);}
    catch(e){message.textContent=strings.saveFailed;}
    if(first) root.removeAttribute('data-loading');
    onChange(code,strings,first);
  }
  function load(code){
    if(!supported(code)||pending) return;
    pending=code; staged=null;
    var list=byId('language-options'),script=document.createElement('script');
    list.setAttribute('aria-busy','true');
    script.src='locales/'+code+'.js';
    script.onerror=script.onload=function(){
      var pack=staged;staged=null;pending='';
      script.remove();list.removeAttribute('aria-busy');
      if(!pack || !pack.body37 || !bindings.every(function(b){return typeof pack[b.name]==='string';})){
        if(active){byId('language-message').textContent=current.loadFailed;return;}
        if(code!=='en'){load('en');return;}
        root.removeAttribute('data-loading');
        document.body.textContent='Hayklor · Could not open the language files. Please restore the complete app folder.';
        return;
      }
      apply(code,pack);
    };
    document.head.appendChild(script);
  }
  window.HayklorI18n={
    start:function(cb){onChange=cb;bind();load(firstLanguage());},
    register:function(code,pack){if(code===pending)staged=pack;}
  };
})();
