namespace CineSphere.Direct.Host;
internal static class VidyCapture
{
    public const string Script = @"(function(generation){
 if(location.origin!=='https://www.vidy.st')return;
 var state=window.__cinesphereVidy;
 if(!state||state.generation!==generation){var navigation=performance.getEntriesByType('navigation')[0];if(state&&state.cleanup)state.cleanup();state=window.__cinesphereVidy={generation:generation,busy:false,done:false,count:0,after:!state&&navigation&&navigation.name===location.href?navigation.startTime:performance.now(),revision:0,ownClick:false,deadline:Date.now()+90000};var changed=function(){if(!state.ownClick)state.revision++;};document.addEventListener('click',changed,true);document.addEventListener('loadstart',changed,true);state.cleanup=function(){document.removeEventListener('click',changed,true);document.removeEventListener('loadstart',changed,true);};}
 if(state.busy||state.done||Date.now()>state.deadline)return;
 function report(error){
  if(!current())return;
  var code=error.message==='no quality controls'?'capture-quality':error.message==='unproven source'||error.message==='no fresh source'?'capture-source':error.message==='unsupported'?'capture-format':'capture-network';
  if(state.issue===code)return;state.issue=code;window.cinesphereDirect.postMessage(JSON.stringify({kind:'vidy-capture-diagnostic',generation:generation,errorCode:code}));
 }
 function current(){return state===window.__cinesphereVidy&&state.generation===generation&&!state.done&&Date.now()<state.deadline;}
 function safe(value){try{var u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&(u.pathname.indexOf('/vd/')===0||u.pathname.indexOf('/fine/')===0)&&!/%/.test(u.pathname);}catch(_){return false;}}
 function addresses(){return performance.getEntriesByType('resource').filter(function(r){return safe(r.name)&&childAddresses.indexOf(r.name)<0&&/\.m3u8$/.test(new URL(r.name).pathname);});}
 var address,video,videoSource,revision,staged=[],childAddresses=[];
 if(state.count++>=20)return;
 state.busy=true;
 function click(button){state.ownClick=true;try{button.click();}finally{state.ownClick=false;}}
 function stable(){var a=addresses(),v=document.querySelector('video');return current()&&state.revision===revision&&a.length&&a[a.length-1].name===address&&v===video&&v.currentSrc===videoSource&&v.readyState>=2;}
 async function select(button){
  var old=document.querySelector('video'),oldSource=old&&old.currentSrc,after=performance.now(),until=Math.min(state.deadline,Date.now()+12000);
  click(button);
  while(current()&&Date.now()<until){
   var entries=addresses().filter(function(r){return Number.isFinite(r.startTime)&&r.startTime>=after;}),v=document.querySelector('video');
   if(entries.length&&v&&v.currentSrc&&(v!==old||v.currentSrc!==oldSource)&&v.readyState>=2&&v.videoWidth>0)return {entry:entries[entries.length-1],video:v};
   await new Promise(function(resolve){setTimeout(resolve,100);});
  }
  throw Error('unproven source');
 }
 function attribute(line,name){var m=line.match(new RegExp('(?:[:,])'+name+'=(""([^"" ]*(?: [^"" ]*)*)""|[^,]*)'));return m?(m[2]===undefined?m[1]:m[2]):'';}
 async function master(entry){
  address=entry.name;video=document.querySelector('video');videoSource=video.currentSrc;revision=state.revision;
  var root=await read(address,1000000,10000),lines=root.text.split('\n'),variants=[],audio=[];
  lines.forEach(function(line,i){if(line.indexOf('#EXT-X-MEDIA:TYPE=AUDIO,')===0)audio.push(line);if(line.indexOf('#EXT-X-STREAM-INF:')===0&&lines[i+1]&&lines[i+1][0]!=='#')variants.push({line:line,url:new URL(lines[i+1].trim(),root.base).href,height:Number(attribute(line,'RESOLUTION').split('x')[1]),bandwidth:Number(attribute(line,'BANDWIDTH'))});});
  variants.sort(function(a,b){return b.height-a.height||b.bandwidth-a.bandwidth;});
  var selected=variants[0];if(!selected||!safe(selected.url))throw Error('unsupported');
  var group=attribute(selected.line,'AUDIO'),tracks=audio.filter(function(line){return attribute(line,'GROUP-ID')===group;}),track=tracks.find(function(line){return attribute(line,'DEFAULT')==='YES';})||tracks[0];
  if(!track)throw Error('unsupported');
  var audioUrl=new URL(attribute(track,'URI'),root.base).href;if(!safe(audioUrl))throw Error('unsupported');
  childAddresses=[selected.url,audioUrl];
  var media=await read(selected.url,1000000,10000),sound=await read(audioUrl,1000000,10000);childAddresses.push(media.base,sound.base);
  [media,sound].forEach(function(value){if(value.text.indexOf('#EXTM3U')!==0||value.text.indexOf('#EXTINF:')<0||value.text.indexOf('#EXT-X-ENDLIST')<0||/#EXT-X-(KEY|MAP|BYTERANGE|MEDIA|STREAM-INF):/.test(value.text))throw Error('unsupported');});
  if(!stable())throw Error('unproven source');
  var masterText='#EXTM3U\n#EXT-X-VERSION:3\n'+track.replace(/URI=""[^""]+""/,'URI=""'+sound.base+'""')+'\n'+selected.line+'\n'+media.base+'\n';
  state.done=true;state.cleanup();window.cinesphereDirect.postMessage(JSON.stringify({kind:'vidy-hls-capture',generation:generation,base:root.base,manifest:masterText,playlists:[{base:media.base,manifest:media.text},{base:sound.base,manifest:sound.text}]}));
 }
 async function fresh(){
  var choices=Array.from(document.querySelectorAll('button')).filter(function(b){return /^\d{3,4}p$/.test(b.textContent.trim());}).sort(function(a,b){return parseInt(b.textContent)-parseInt(a.textContent);}).slice(0,8);
  if(!choices.length)throw Error('no quality controls');
  var highest=choices[0],v=document.querySelector('video'),selected=Array.from(document.querySelectorAll('button')).find(function(b){return /Quality\s*\d{3,4}p/i.test(b.textContent);}),same=selected?selected.textContent.replace(/\s/g,'').endsWith(highest.textContent.trim()):v&&v.videoHeight===parseInt(highest.textContent);
  if(same){if(choices.length<2)throw Error('no fresh source');await select(choices[1]);}
  var chosen=await select(highest);address=chosen.entry.name;video=chosen.video;videoSource=video.currentSrc;revision=state.revision;
  return read(address,1000000,10000);
 }
 function read(url,limit,ms){
  var abort=new AbortController(),timer=setTimeout(function(){abort.abort();},Math.max(1,Math.min(ms,state.deadline-Date.now())));
  return fetch(url,{credentials:'omit',signal:abort.signal}).then(function(r){
   if(!r.ok||!safe(r.url)||Number(r.headers.get('content-length')||0)>limit)throw Error('unavailable');
   var reader=r.body.getReader(),chunks=[],length=0;
   function next(){return reader.read().then(function(part){if(part.done){var bytes=new Uint8Array(length),offset=0;chunks.forEach(function(c){bytes.set(c,offset);offset+=c.length;});return {base:r.url,text:new TextDecoder().decode(bytes)};}length+=part.value.length;if(length>limit){abort.abort();throw Error('oversize');}chunks.push(part.value);return next();});}return next();
  }).finally(function(){clearTimeout(timer);});
 }
 function subtitles(){
  var until=Math.min(state.deadline,Date.now()+12000),total=0,labels={};
  function capture(label,url){
   label=(label||'').trim();if(!safe(url)||!label||Array.from(label).length>64||/[\x00-\x1f\x7f]/.test(label)||labels[label]||Object.keys(labels).length>=64||Date.now()>=until)return Promise.resolve();
   labels[label]=true;return read(url,262144,Math.min(1500,until-Date.now())).then(function(value){if(!stable()||!/^WEBVTT(?:\s|$)/.test(value.text)||total+value.text.length>4194304)return;total+=value.text.length;staged.push({kind:'stream-subtitle',generation:generation,label:label,text:value.text});}).catch(function(){});
  }
  var tracks=Array.from(document.querySelectorAll('track')).filter(function(t){return t.kind==='subtitles'||t.kind==='captions';}).slice(0,64);
  var chain=Promise.resolve();tracks.forEach(function(t){chain=chain.then(function(){return capture(t.label||t.srclang,t.src);});});
  // Vidy may load captions as fetch responses instead of track src elements.
  var buttons=Array.from(document.querySelectorAll('button')).filter(function(b){return /^[a-z]{2,3}(?: \([a-zA-Z0-9 ]+\))?$/.test(b.textContent.trim());}).slice(0,64);
  buttons.forEach(function(button){chain=chain.then(async function(){
   if(!stable()||Date.now()+400>=until)return;
   var label=button.textContent.trim(),key=label.toLowerCase().replace(/[^a-z0-9]/g,''),directory=new URL(address).pathname.replace(/[^/]+$/,''),stop=Math.min(until,Date.now()+1500);
   click(button);
   while(stable()&&Date.now()<stop){
    var matching=performance.getEntriesByType('resource').map(function(r){return r.name;}).filter(function(n){if(!safe(n))return false;var path=new URL(n).pathname;if(path.indexOf(directory+'subs/')!==0)return false;return path.split('/').pop().replace(/\.vtt$/,'').toLowerCase().replace(/[^a-z0-9]/g,'')===key;});
    if(matching.length)return capture(label,matching[matching.length-1]);
    await new Promise(function(resolve){setTimeout(resolve,100);});
   }
  });});
  return chain.finally(function(){var off=Array.from(document.querySelectorAll('button')).find(function(b){return b.textContent.trim()==='Off';});if(off)click(off);});
 }
 var observed=addresses().filter(function(r){return new URL(r.name).pathname.indexOf('/fine/')===0&&r.startTime>=state.after;}).pop(),ready=document.querySelector('video');
 if(observed&&ready&&ready.currentSrc&&ready.readyState>=2&&ready.videoWidth>0){master(observed).catch(report).finally(function(){state.busy=false;});return;}
 fresh().then(function(value){
  if(!stable()||value.text.indexOf('#EXTM3U')!==0||value.text.indexOf('#EXT-X-MAP:')<0||value.text.indexOf('#EXTINF:')<0||value.text.indexOf('#EXT-X-ENDLIST')<0||/#EXT-X-(KEY|BYTERANGE|MEDIA|STREAM-INF):/.test(value.text))throw Error('unsupported');
  return subtitles().then(function(){if(!stable())throw Error('unproven source');staged.forEach(function(track){window.cinesphereDirect.postMessage(JSON.stringify(track));});state.done=true;state.cleanup();window.cinesphereDirect.postMessage(JSON.stringify({kind:'vidy-hls-capture',generation:generation,base:value.base,manifest:value.text}));});
 }).catch(report).finally(function(){state.busy=false;});
})
";
}
