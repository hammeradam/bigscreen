namespace CineSphere.Direct.Host;
// Executed callback-free in the current provider document. Unsupported sources
// stay with the provider; no fetches are made by the privileged native host.
internal static class StreamCapture
{
    public const string Script = @"(function(generation){
  if(location.origin!=='https://vidsrc.buzz')return;
  var state=window.__cinesphereCapture;
  if(!state||state.generation!==generation)state=window.__cinesphereCapture={generation:generation,busy:false,done:false,seen:{},deadline:Date.now()+90000,count:0};
  if(state.busy||state.done||Date.now()>state.deadline)return;
  var entries=performance.getEntriesByType('resource');
  var address;
  for(var i=entries.length-1;i>=0;i--){
    var u=new URL(entries[i].name);
    if(u.origin===location.origin&&u.pathname==='/_stream'&&!state.seen[u.href]){address=u.href;break;}
  }
  if(!address||state.count++>=30)return;
  state.seen[address]=true;state.busy=true;
  var controller=new AbortController();var timeout=setTimeout(function(){controller.abort();},10000);
  fetch(address,{signal:controller.signal}).then(function(response){
    if(!response.ok)throw Error('unavailable');
    var base=response.url;
    return response.text().then(function(text){return {base:base,playlist:text};});
  }).then(function(value){
    var text=value.playlist;
    if(text.length>1000000||text.indexOf('#EXTM3U')!==0||text.indexOf('#EXTINF:')<0||text.indexOf('#EXT-X-ENDLIST')<0||/#EXT-X-(KEY|MAP|BYTERANGE|MEDIA):/.test(text))return;
    text.split(/\r?\n/).forEach(function(line){
      line=line.trim();if(!line||line[0]==='#')return;
      var u=new URL(line,value.base);
      if(u.protocol!=='https:'||u.username||u.password||u.port||u.hostname.indexOf('.')<0||/^[\d.]+$/.test(u.hostname)||u.hostname.indexOf(':')>=0||/\.(localhost|local|internal|test|invalid)$/.test(u.hostname))throw Error('unsupported');
    });
    if(state!==window.__cinesphereCapture||Date.now()>state.deadline)return;
    return captureSubtitles(generation,state).catch(function(){}).then(function(){
      if(state!==window.__cinesphereCapture||Date.now()>state.deadline)return;
      state.done=true;
      window.cinesphereDirect.postMessage(JSON.stringify({kind:'stream-capture',generation:generation,base:value.base,playlist:text}));
    });
  }).catch(function(){}).finally(function(){clearTimeout(timeout);state.busy=false;});

  // The provider exposes subtitle languages as buttons under #mSubs, but it
  // builds that menu lazily: #mSubs is empty until its Subtitles button is
  // clicked. Open the menu first, wait for the Loading... row to be replaced
  // by the language list, then click each language so the provider attaches a
  // short-lived <track>. Capture its URL, discard the element, then fetch every
  // URL from inside the provider page, which is the only session that can read
  // them. Failure is soft: this always resolves within its budget, and the
  // playlist handoff does not wait for it.
  function captureSubtitles(scope,state){
    return new Promise(function(resolve){
      var menu=document.getElementById('mSubs');
      if(!menu)return resolve();
      var deadline=Math.min(state.deadline,Date.now()+12000);
      var buildDeadline=Math.min(deadline,Date.now()+4000);
      var opened=false;
      function labelOf(button){
        var text=button.querySelector('.n1');
        var label=((text?text.textContent:button.textContent)||'').trim();
        var lower=label.toLowerCase();
        if(!label||lower==='off'||lower==='upload'||lower==='loading...'||lower==='loading…')return null;
        return label;
      }
      function languageButtons(){
        var list=[];
        var buttons=menu.querySelectorAll('button');
        for(var i=0;i<buttons.length&&list.length<64;i++){
          var label=labelOf(buttons[i]);
          if(label)list.push({label:label,button:buttons[i]});
        }
        return list;
      }
      (function ready(){
        var choices=languageButtons();
        if(choices.length)return start(choices);
        if(Date.now()>=buildDeadline)return resolve();
        if(!opened){
          opened=true;
          var toggle=document.getElementById('bSubs');
          if(!toggle)return resolve();
          try{if(!menu.classList.contains('on'))toggle.click();}catch(_){return resolve();}
        }
        setTimeout(ready,100);
      })();
      function start(choices){
        var video=document.querySelector('video');
        var pending=null;
        var observer=new MutationObserver(function(records){
          records.forEach(function(record){
            record.addedNodes.forEach(function(node){
              if(!node||node.nodeType!==1||node.tagName!=='TRACK')return;
              var src=node.getAttribute('src');
              if(src&&!pending)pending=src;
              node.removeAttribute('src');
              if(node.parentNode)node.parentNode.removeChild(node);
            });
          });
        });
        if(video)observer.observe(video,{childList:true});
        var sources=[];
        var index=0;
        function collect(){
          observer.disconnect();
          if(!sources.length)return resolve();
          var budget=new Promise(function(done){
            setTimeout(function(){done(null);},Math.max(0,deadline-Date.now()));
          });
          Promise.all(sources.map(function(source){
            var request=fetch(source.url).then(function(response){
              if(!response.ok)throw Error('unavailable');
              return response.text().then(function(text){return {label:source.label,text:text};});
            }).catch(function(){return null;});
            return Promise.race([request,budget.then(function(){return null;})]);
          })).then(function(results){
            results.forEach(function(result){
              if(!result||Date.now()>state.deadline)return;
              if(result.text.indexOf('WEBVTT')!==0||result.text.length>262144)return;
              window.cinesphereDirect.postMessage(JSON.stringify({kind:'stream-subtitle',generation:generation,label:result.label,text:result.text}));
            });
            resolve();
          }).catch(function(){resolve();});
        }
        function next(){
          if(index>=choices.length||Date.now()>deadline)return collect();
          var choice=choices[index++];
          pending=null;
          try{choice.button.click();}catch(_){}
          var waited=0;
          (function poll(){
            if(pending){
              sources.push({label:choice.label,url:new URL(pending,document.baseURI).href});
              return next();
            }
            if(Date.now()>deadline)return collect();
            if(waited>=300)return next();
            waited+=30;setTimeout(poll,30);
          })();
        }
        next();
      }
    });
  }
})
";
    // Injected only for capture-enabled VidSrc launches. It hides provider UI
    // and mutes provider audio while the native player starts, and removes
    // itself once the remaining lifetime reaches zero so a stuck capture can
    // never leave a permanent black screen.
    public const string CoverScript = @"(function(remaining){
  if(location.origin!=='https://vidsrc.buzz')return;
  var id='cinesphere-stream-cover';
  var cover=document.getElementById(id);
  if(remaining<=0){if(cover)cover.remove();document.querySelectorAll('video').forEach(function(v){v.muted=false;});return;}
  document.querySelectorAll('video').forEach(function(v){v.muted=true;});
  if(cover||!document.body)return;
  cover=document.createElement('div');cover.id=id;cover.setAttribute('aria-hidden','true');
  cover.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#000;display:flex;align-items:center;justify-content:center;color:#fff;font:600 28px system-ui,sans-serif;pointer-events:none';
  cover.textContent='Loading video…';document.body.appendChild(cover);
})
";
}
