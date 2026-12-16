/* v4.0 beta: standard MIDI type 0 and PCM WAV export for single melody. */
(()=>{'use strict';
const $=id=>document.getElementById(id),api=()=>window.scoreV4API;
const download=(blob,filename)=>{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)};
const filename=ext=>(api().exportScoreData().title||'楽譜').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,60)+'.'+ext;
const variable=n=>{n=Math.max(0,Math.floor(n));const a=[n&127];while(n>>=7)a.unshift((n&127)|128);return a};
const word=n=>[(n>>>8)&255,n&255];const dword=n=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255];
function midi(){
 const events=api().getAudioEvents(),out=[];let ticks=0,tempo=0;
 const push=(t,priority,bytes)=>out.push({t:Math.max(0,Math.round(t)),priority,bytes});
 for(const e of events){
   const nextTempo=api().getTempoAt(e._measure||1);
   if(nextTempo!==tempo){tempo=nextTempo;const micro=Math.round(60000000/tempo);push(ticks,0,[0xff,0x51,0x03,(micro>>16)&255,(micro>>8)&255,micro&255])}
   const duration=Math.round(e.d*480);
   if(e.type==='note'&&Number.isInteger(e.m)){
     push(ticks,2,[0x90,e.m,Math.max(1,Math.min(127,Math.round(127*(e._level??.75))))]);push(ticks+Math.max(1,duration-1),1,[0x80,e.m,0]);
   }
   ticks+=duration;
 }
 out.sort((a,b)=>a.t-b.t||a.priority-b.priority);
 let last=0;const track=[];
 track.push(0,0xff,0x03,0x0a,...new TextEncoder().encode('Yasu Score').slice(0,10));
 for(const e of out){track.push(...variable(e.t-last),...e.bytes);last=e.t}
 track.push(...variable(ticks-last),0xff,0x2f,0);
 const header=[77,84,104,100,0,0,0,6,0,0,0,1,...word(480)];
 const bytes=new Uint8Array([...header,77,84,114,107,...dword(track.length),...track]);
 download(new Blob([bytes],{type:'audio/midi'}),filename('mid'));
 $('status').textContent='MIDIファイルを書き出しました（再生先により音色が変わります）';
}
function wavBytes(buffer){
 const sampleRate=buffer.sampleRate,channels=1,length=buffer.length,bytes=new ArrayBuffer(44+length*2),view=new DataView(bytes);
 let p=0;const str=t=>{for(const c of t)view.setUint8(p++,c.charCodeAt(0))};
 const u16=n=>{view.setUint16(p,n,true);p+=2},u32=n=>{view.setUint32(p,n,true);p+=4};
 str('RIFF');u32(36+length*2);str('WAVEfmt ');u32(16);u16(1);u16(channels);u32(sampleRate);u32(sampleRate*2);u16(2);u16(16);str('data');u32(length*2);
 const samples=buffer.getChannelData(0);
 for(let i=0;i<samples.length;i++){const v=Math.max(-1,Math.min(1,samples[i]));view.setInt16(p,v<0?v*32768:v*32767,true);p+=2}
 return new Blob([bytes],{type:'audio/wav'});
}
async function renderAudio(){
 const events=api().getAudioEvents();if(!events.length)throw Error('先に音符を入力してください');
 const timed=[];let t=0;
 for(const e of events){const d=e.d*60/api().getTempoAt(e._measure||1);timed.push({e,t,d});t+=d}
 if(t>180)throw Error('WAVは現在3分以内の曲に対応しています。長い曲はMIDIで保存してください');
 const rate=22050,Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
 if(!Offline)throw Error('このブラウザではWAV音声合成が利用できません');
 const ctx=new Offline(1,Math.ceil((t+.4)*rate),rate);
 const compressor=ctx.createDynamicsCompressor();compressor.threshold.value=-14;compressor.ratio.value=12;compressor.connect(ctx.destination);
 const name=api().getTimbre();const sampled=await window.scoreSamples.prepare(ctx,name);
 const sampleMaster=ctx.createGain();sampleMaster.gain.value=2.8*Math.pow(Number($('volume').value)/100,1.2);sampleMaster.connect(compressor);
 const preset={tuba:[.85,.43,.2,.09],trumpet:[.8,.65,.36,.18],cornet:[.85,.51,.25,.1],altohorn:[.85,.43,.2,.09],frenchhorn:[.9,.4,.17,.06],brass:[.85,.43,.2,.09],sine:[1]};
 const harm=preset[api().getTimbre()]||preset.brass;
 const real=new Float32Array(harm.length+1),imag=new Float32Array(harm.length+1);harm.forEach((v,i)=>imag[i+1]=v);
 const wave=ctx.createPeriodicWave(real,imag);
 const vol=Number($('volume').value)/100;
 const level=.18*Math.min(1.5,Math.max(0,vol*2));
 for(const {e,t:start,d} of timed){
   if(e.type!=='note'||!Number.isInteger(e.m))continue;
   if(sampled&&window.scoreSamples.play(ctx,sampleMaster,name,e.m,start,Math.max(.025,d*.92),e._level??.75,e._endLevel??e._level??.75))continue;
   const osc=ctx.createOscillator(),gain=ctx.createGain();osc.frequency.value=440*Math.pow(2,(e.m-69)/12);
   osc.setPeriodicWave(wave);
   const attack=Math.min(.04,d*.25),end=start+Math.max(.03,d*.92);
   gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(level*(e._level??.75),start+attack);
   gain.gain.linearRampToValueAtTime(level*(e._endLevel??e._level??.75),Math.max(start+attack,end-.07));gain.gain.linearRampToValueAtTime(0,end);
   osc.connect(gain);gain.connect(compressor);osc.start(start);osc.stop(end+.005);
 }
 $('status').textContent='WAVを書き出し中…（数秒かかることがあります）';
 return await ctx.startRendering();
}
async function wav(){const rendered=await renderAudio();download(wavBytes(rendered),filename('wav'));
 $('status').textContent='WAVを書き出しました。選択音源を使用（読み込み失敗時は合成音）。';
}
let mp3File=null,encoderPromise=null;
function loadEncoder(){if(window.lamejs?.Mp3Encoder)return Promise.resolve(window.lamejs);if(!encoderPromise)encoderPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js';script.onload=()=>window.lamejs?.Mp3Encoder?resolve(window.lamejs):reject(Error('MP3エンコーダーを初期化できません'));script.onerror=()=>reject(Error('MP3変換ライブラリを取得できません。ネット接続を確認してください'));document.head.append(script)}).catch(e=>{encoderPromise=null;throw e});return encoderPromise}
async function mp3(){const lib=await loadEncoder(),buffer=await renderAudio(),samples=buffer.getChannelData(0),encoder=new lib.Mp3Encoder(1,buffer.sampleRate,128),chunks=[];for(let i=0;i<samples.length;i+=1152){const part=new Int16Array(Math.min(1152,samples.length-i));for(let j=0;j<part.length;j++){const v=Math.max(-1,Math.min(1,samples[i+j]));part[j]=v<0?v*32768:v*32767}const bytes=encoder.encodeBuffer(part);if(bytes.length)chunks.push(new Uint8Array(bytes));if(i%(1152*100)===0)await new Promise(r=>setTimeout(r,0))}const tail=encoder.flush();if(tail.length)chunks.push(new Uint8Array(tail));mp3File=new File(chunks,filename('mp3'),{type:'audio/mpeg'});$('shareMp3').hidden=false;download(mp3File,mp3File.name);$('status').textContent='MP3作成完了。「MP3を共有」から送信できます'}
$('exportMp3').onclick=async()=>{const b=$('exportMp3');b.disabled=true;mp3File=null;$('shareMp3').hidden=true;try{$('status').textContent='MP3変換準備中…';await mp3()}catch(e){$('status').textContent='MP3作成失敗：'+e.message}finally{b.disabled=false}};
$('shareMp3').onclick=async()=>{if(!mp3File)return;try{if(navigator.canShare?.({files:[mp3File]})&&navigator.share)await navigator.share({files:[mp3File]});else download(mp3File,mp3File.name)}catch(e){if(e.name!=='AbortError')$('status').textContent='共有できません。保存したMP3をファイルアプリから共有してください'}};
$('exportMidi').onclick=()=>{try{midi()}catch(e){$('status').textContent='MIDI保存失敗：'+e.message}};
$('exportWav').onclick=async()=>{const b=$('exportWav');b.disabled=true;try{await wav()}catch(e){$('status').textContent='WAV保存失敗：'+e.message}finally{b.disabled=false}};
})();
