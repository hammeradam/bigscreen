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
    validMedia(value.playlist,value.base);
    return chooseSource(value).then(function(chosen){
      if(!current())return;
      return captureSubtitles(generation,state).catch(function(){}).then(function(){
        if(!current())return;
        state.done=true;
        window.cinesphereDirect.postMessage(JSON.stringify({kind:'stream-capture',generation:generation,base:chosen.base,playlist:chosen.playlist,variants:chosen.variants||[]}));
      });
    });
  }).catch(function(){}).finally(function(){clearTimeout(timeout);state.busy=false;});

  function current(){return state===window.__cinesphereCapture&&state.generation===generation&&!state.done&&Date.now()<state.deadline;}
  function validMedia(text,base){
    if(text.length>1000000||text.indexOf('#EXTM3U')!==0||text.indexOf('#EXTINF:')<0||text.indexOf('#EXT-X-ENDLIST')<0||/#EXT-X-(KEY|MAP|BYTERANGE|MEDIA|STREAM-INF):/.test(text))throw Error('unsupported');
    text.split(/\r?\n/).forEach(function(line){
      line=line.trim();if(!line||line[0]==='#')return;
      var u=new URL(line,base);
      if(u.protocol!=='https:'||u.username||u.password||u.port||u.hostname.indexOf('.')<0||/^[\d.]+$/.test(u.hostname)||u.hostname.indexOf(':')>=0||/\.(localhost|local|internal|test|invalid)$/.test(u.hostname))throw Error('unsupported');
    });
  }
  async function chooseSource(initial){
    // Observe only the provider's own sources. Never ask the native host to fetch.
    if(typeof document==='undefined'||!document.getElementById('bSet'))return initial;
    var budget=Math.min(state.deadline-14000,Date.now()+45000);
    function addresses(){return performance.getEntriesByType('resource').map(function(r){return r.name;}).filter(function(n){var u=new URL(n);return u.origin===location.origin&&u.pathname==='/_stream';});}
    async function read(url){
      var u=new URL(url,location.origin);
      if(u.origin!==location.origin||u.pathname!=='/_stream'||u.username||u.password||!current()||Date.now()>budget)throw Error('unsupported');
      var abort=new AbortController(),timer=setTimeout(function(){abort.abort();},Math.min(3500,Math.max(1,budget-Date.now())));
      try{var r=await fetch(u.href,{signal:abort.signal});if(!r.ok)throw Error('unavailable');var text=await r.text();if(text.length>1000000)throw Error('large');return {base:r.url,playlist:text};}finally{clearTimeout(timer);}
    }
    async function bundle(url,requiredMedia){
      var master=await read(url);if(master.playlist.indexOf('#EXT-X-STREAM-INF:')<0)return null;
      var lines=master.playlist.split(/\r?\n/),rows=[];
      for(var i=0;i<lines.length;i++){
        if(lines[i].indexOf('#EXT-X-STREAM-INF:')!==0)continue;
        var size=lines[i].match(/RESOLUTION=(\d+)x(\d+)/),rate=lines[i].match(/(?:[:,])BANDWIDTH=(\d+)/),codec=lines[i].match(/CODECS=""([^""]+)""/),range=lines[i].match(/VIDEO-RANGE=(SDR|PQ|HLG)/);
        if(!size||!rate||!codec||!(/avc[13]\.[a-zA-Z0-9]+/.test(codec[1])&&/mp4a\.[a-zA-Z0-9.]+/.test(codec[1])&&/^[a-zA-Z0-9., -]{1,120}$/.test(codec[1]))||/(?:[:,])(?:AUDIO|VIDEO)=/.test(lines[i]))continue;
        var next=i+1;while(next<lines.length&&!lines[next].trim())next++;
        if(!lines[next]||lines[next][0]==='#')continue;
        rows.push({url:new URL(lines[next].trim(),master.base).href,width:+size[1],height:+size[2],bandwidth:+rate[1],codecs:codec[1],videoRange:range?range[1]:'SDR'});
      }
      if(!rows.length||rows.length>8||requiredMedia&&!rows.some(function(row){return row.url===requiredMedia;}))return null;
      var variants=await Promise.all(rows.map(async function(row){try{var media=await read(row.url);validMedia(media.playlist,media.base);if(row.width<1||row.width>8192||row.height<1||row.height>8192||row.bandwidth<1||row.bandwidth>100000000)return null;return {base:media.base,playlist:media.playlist,width:row.width,height:row.height,bandwidth:row.bandwidth,codecs:row.codecs,videoRange:row.videoRange};}catch(_){return null;}}));
      variants=variants.filter(function(v){return !!v;});
      if(!variants.length||variants.reduce(function(n,v){return n+v.playlist.length;},0)>2000000)return null;
      var best=variants.slice().sort(function(a,b){return b.width*b.height-a.width*a.height||b.bandwidth-a.bandwidth;})[0];
      return {base:best.base,playlist:best.playlist,variants:variants,score:best.width*best.height,rate:best.bandwidth};
    }
    async function inspect(urls,requiredMedia){
      var best=null;
      // Latest observed master first, but ignore media playlists and failed masters.
      for(var i=urls.length-1;i>=0&&i>=urls.length-8&&current()&&Date.now()<budget;i--){
        try{var candidate=await bundle(urls[i],requiredMedia);if(candidate&&(!best||candidate.score>best.score||candidate.score===best.score&&candidate.rate>best.rate))best=candidate;}catch(_){}
      }
      return best;
    }
    function servers(){
      var toggle=document.getElementById('bSet'),menu=document.getElementById('mSet');
      if(!menu||!menu.classList.contains('on'))toggle.click();
      var tabs=document.querySelectorAll('#tabs button');if(tabs[0])tabs[0].click();
      return Array.prototype.slice.call(document.querySelectorAll('#tabbody .srv'),0,6);
    }
    var buttons=servers(),selected=buttons.findIndex(function(b){return b.classList.contains('sel');});
    if(selected<0)selected=0;
    // Bind the initial master to the media actually captured, not historical servers.
    var best=await inspect(addresses(),initial.base)||initial,bestIndex=selected;
    for(var index=0;index<buttons.length&&current()&&Date.now()<budget;index++){
      if(index===selected)continue;
      var before=addresses().length,choices=servers();
      if(!choices[index]||choices[index].classList.contains('bad'))continue;
      choices[index].click();
      var until=Math.min(budget,Date.now()+5000),fresh=[];
      while(current()&&Date.now()<until){
        fresh=addresses().slice(before);
        // Wait for the media request too: a master entry alone can precede its response.
        if(fresh.length>=2)break;
        await new Promise(function(resolve){setTimeout(resolve,200);});
      }
      var candidate=await inspect(fresh);
      if(candidate&&(!best.score||candidate.score>best.score||candidate.score===best.score&&candidate.rate>best.rate)){best=candidate;bestIndex=index;}
    }
    if(current()){
      var restore=servers();if(restore[bestIndex])restore[bestIndex].click();
      // Let the chosen server restore its subtitle context before enumerating tracks.
      await new Promise(function(resolve){setTimeout(resolve,500);});
      var close=document.querySelector('#mSet .mx');if(close)close.click();
    }
    return best;
  }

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
    public static readonly string CoverScript = CoverScriptTemplate.Replace("__MATERIAL_LOADING_DATA__", LoadingShapeData.Json);

    public const string CoverScriptTemplate = @"(function(remaining,artwork){
  if(location.origin!=='https://vidsrc.buzz'&&location.origin!=='https://vidlink.pro'&&location.origin!=='https://www.vidy.st')return;
  var id='cinesphere-stream-cover';
  var cover=document.getElementById(id);
  if(remaining<=0){if(cover)cover.remove();document.querySelectorAll('video').forEach(function(v){v.muted=false;});return;}
  document.querySelectorAll('video').forEach(function(v){v.muted=true;});
  function setArtwork(){
    var url='';
    try{var parsed=new URL(artwork);if(parsed.protocol==='https:'&&parsed.hostname==='image.tmdb.org'&&!parsed.username&&!parsed.password&&!parsed.port&&parsed.pathname.indexOf('/t/p/')===0)url=parsed.href;}catch(_){}
    if(cover.getAttribute('data-artwork')===url)return;
    cover.setAttribute('data-artwork',url);
    var old=cover.querySelector('img');if(old)old.remove();
    if(!url)return;
    var img=document.createElement('img');img.alt='';img.referrerPolicy='no-referrer';
    img.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;opacity:0';
    img.onload=function(){img.style.opacity='.6';};img.onerror=function(){img.remove();};
    cover.insertBefore(img,cover.firstChild);img.src=url;
  }
  if(cover){setArtwork();return;}
  if(!document.body)return;
  cover=document.createElement('div');cover.id=id;cover.setAttribute('aria-hidden','true');
  cover.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#000;display:flex;align-items:center;justify-content:center;color:#fff;font:600 28px system-ui,sans-serif;pointer-events:none';
  cover.style.flexDirection='column';cover.style.gap='24px';
  cover.innerHTML='<div style=""position:absolute;inset:0;background:radial-gradient(ellipse at 50% 42%,transparent 25%,rgba(0,0,0,.35) 100%),linear-gradient(to bottom,rgba(0,0,0,.25),rgba(0,0,0,.60) 48%,rgba(0,0,0,.96))""></div><svg style=""position:relative"" width=88 height=88 viewBox=""0 0 64 64"" aria-hidden=""true""><path fill=""white"" stroke=""none""/></svg><span style=""position:relative"">Loading video…</span>';
  document.body.appendChild(cover);
  setArtwork();
  var path=cover.querySelector('path'),start=performance.now();
  var data=__MATERIAL_LOADING_DATA__,scale=data.scale*64*38/48;
  function response(t){var w=Math.sqrt(200);return 1-Math.exp(-.6*w*t)*(Math.cos(.8*w*t)+.75*Math.sin(.8*w*t));}
  var coordinates=[];
  function bounds(a,b,c,d){
    var min=Math.min(a,d),max=Math.max(a,d),aa=-a+3*b-3*c+d,bb=2*(a-2*b+c),cc=b-a;
    function at(t){if(t<=0||t>=1)return;var u=1-t,v=u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d;min=Math.min(min,v);max=Math.max(max,v);}
    if(Math.abs(aa)<1e-10){if(Math.abs(bb)>1e-10)at(-cc/bb);}
    else{var det=bb*bb-4*aa*cc;if(det>=0){var root=Math.sqrt(det);at((-bb+root)/(2*aa));at((-bb-root)/(2*aa));}}
    return [min,max];
  }
  function draw(now){
    if(!cover.isConnected)return;
    var reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var seconds=reduced?0:Math.max(0,(now-start)/1000),phase=seconds/.65,step=Math.floor(phase);
    var spring=response((phase-step)*.65)/response(.65),p=Math.max(0,Math.min(1,spring));
    var pair=data.morphs[step%7],a=pair[0],b=pair[1],minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(var i=0;i<a.length;i+=2){
      var x=a[i]+(b[i]-a[i])*p,y=a[i+1]+(b[i+1]-a[i+1])*p;
      coordinates[i]=x;coordinates[i+1]=y;
    }
    for(var i=0;i<a.length;i+=8){
      var bx=bounds(coordinates[i],coordinates[i+2],coordinates[i+4],coordinates[i+6]);
      var by=bounds(coordinates[i+1],coordinates[i+3],coordinates[i+5],coordinates[i+7]);
      minX=Math.min(minX,bx[0]);maxX=Math.max(maxX,bx[1]);minY=Math.min(minY,by[0]);maxY=Math.max(maxY,by[1]);
    }
    var cx=(minX+maxX)/2,cy=(minY+maxY)/2,angle=((step%4+1+spring)*90+seconds%4.666/4.666*360)*Math.PI/180;
    var cos=Math.cos(angle),sin=Math.sin(angle);
    for(var i=0;i<a.length;i+=2){
      var x=(coordinates[i]-cx)*scale,y=(coordinates[i+1]-cy)*scale;
      coordinates[i]=32+x*cos-y*sin;coordinates[i+1]=32+x*sin+y*cos;
    }
    var d='M'+coordinates[0].toFixed(3)+' '+coordinates[1].toFixed(3);
    for(var i=0;i<a.length;i+=8){d+='C';for(var j=2;j<8;j++)d+=coordinates[i+j].toFixed(3)+' ';}
    path.setAttribute('d',d+'Z');
    if(!reduced)requestAnimationFrame(draw);
  }
  draw(start);
})
";
}
