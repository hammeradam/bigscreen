namespace CineSphere.Direct.Host;
// Observe the actual provider request, never synthesize its bootstrap API or
// retain an upstream cookie. Only the native relay may register media resources.
internal static class VidLinkCapture
{
    public const string Script = @"(function(generation){
  if(location.origin!=='https://vidlink.pro')return;
  var state=window.__cinesphereVidlink;
  if(!state||state.generation!==generation)state=window.__cinesphereVidlink={generation:generation,busy:false,done:false,seen:{},count:0,deadline:Date.now()+90000};
  if(state.busy||state.done||Date.now()>state.deadline)return;
  function current(){return state===window.__cinesphereVidlink&&state.generation===generation&&!state.done&&Date.now()<state.deadline;}
  function validAddress(address){try{var u=new URL(address);return u.origin==='https://surge.flooderrr.store'&&!u.username&&!u.password&&!u.hash&&u.pathname.indexOf('/sacdn/dash/')===0&&/\.mpd$/.test(u.pathname);}catch(_){return false;}}
  var entries=performance.getEntriesByType('resource'),address;
  for(var i=entries.length-1;i>=0;i--){if(validAddress(entries[i].name)&&!state.seen[entries[i].name]){address=entries[i].name;break;}}
  if(!address||state.count++>=20)return;
  state.seen[address]=true;state.busy=true;
  boundedText(address,1000000,10000).then(function(value){
    if(!current()||!validAddress(value.base)||value.text.indexOf('<!DOCTYPE')>=0)throw Error('unsupported');
    var doc=new DOMParser().parseFromString(value.text,'application/xml');
    if(doc.documentElement.localName!=='MPD'||doc.getElementsByTagName('parsererror').length)throw Error('unsupported');
    return subtitles().then(function(){
      if(!current())return;state.done=true;
      window.cinesphereDirect.postMessage(JSON.stringify({kind:'dash-capture',generation:generation,base:value.base,manifest:value.text}));
    });
  }).catch(function(){}).finally(function(){state.busy=false;});
  function boundedText(url,limit,milliseconds){
    var controller=new AbortController(),timer=setTimeout(function(){controller.abort();},milliseconds);
    return fetch(url,{credentials:'same-origin',signal:controller.signal}).then(function(response){
      if(!response.ok||Number(response.headers.get('content-length')||0)>limit)throw Error('unavailable');
      var base=response.url,reader=response.body.getReader(),size=0,chunks=[];
      function read(){return reader.read().then(function(part){
        if(part.done){var bytes=new Uint8Array(size),offset=0;chunks.forEach(function(chunk){bytes.set(chunk,offset);offset+=chunk.length;});return {base:base,text:new TextDecoder('utf-8').decode(bytes)};}
        size+=part.value.length;if(size>limit){controller.abort();throw Error('oversize');}chunks.push(part.value);return read();
      });}return read();
    }).finally(function(){clearTimeout(timer);});
  }
  function subtitles(){
    var tracks=Array.from(document.querySelectorAll('track')).filter(function(t){return t.kind==='subtitles'||t.kind==='captions';}).map(function(t){return {label:t.label,srclang:t.srclang,src:t.src};}).slice(0,64),until=Math.min(state.deadline,Date.now()+12000),labels={},total=0;
    // VidLink creates track elements with empty src and adds cues itself. Read
    // caption locations from its already-observed source response instead.
    var api;
    for(var j=entries.length-1;j>=0;j--){try{var candidate=new URL(entries[j].name);if(candidate.origin===location.origin&&!candidate.username&&!candidate.password&&/^\/api\/b\/(movie|tv)\//.test(candidate.pathname)){api=candidate.href;break;}}catch(_){}}
    var metadata=api?boundedText(api,262144,Math.min(4000,Math.max(1,until-Date.now()))).then(function(value){
      var data=JSON.parse(value.text),captions=data&&data.stream&&data.stream.captions;
      if(Array.isArray(captions))tracks=captions.slice(0,64).map(function(t){return {label:t.language,src:t.url};}).concat(tracks).slice(0,64);
    }).catch(function(){}):Promise.resolve();
    function next(index){
      if(index>=tracks.length||!current()||Date.now()>=until)return Promise.resolve();
      var track=tracks[index],rawLabel=track.label||track.srclang||'',label=typeof rawLabel==='string'?rawLabel.trim():'',url;
      if(!label||Array.from(label).length>64||/[\u0000-\u001f\u007f]/.test(label)||/^(Off|Upload)$/i.test(label)||labels[label])return next(index+1);
      try{url=new URL(track.src);if(url.origin!=='https://cacdn.hakunaymatata.com'||url.username||url.password||url.hash)return next(index+1);}catch(_){return next(index+1);}
      labels[label]=true;
      return boundedText(url.href,262144,Math.max(1,Math.min(2000,until-Date.now()))).then(function(value){
        if(!current()||Date.now()>until)return;
        var text=value.text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
        if(!/^WEBVTT(?:\s|$)/.test(text)){
          if(!/\d{2}:\d{2}:\d{2},\d{3}\s+-->\s+\d{2}:\d{2}:\d{2},\d{3}/.test(text))return;
          text='WEBVTT\n\n'+text.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g,'$1.$2');
        }
        if(text.length>262144||total+text.length>4194304)return;total+=text.length;
        window.cinesphereDirect.postMessage(JSON.stringify({kind:'stream-subtitle',generation:generation,label:label,text:text}));
      }).catch(function(){}).then(function(){return next(index+1);});
    }return metadata.then(function(){return next(0);});
  }
})
";
}
