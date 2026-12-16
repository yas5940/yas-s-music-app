/* Sample playback engine. Audio assets derived from TimGM6mb, GPL-2. */
(()=>{'use strict';
const banks={tuba:'tuba',trumpet:'trumpet',cornet:'trumpet',altohorn:'frenchhorn',frenchhorn:'frenchhorn',trombone:'trombone',euphonium:'tuba'};
const cache=new WeakMap();
async function prepare(ctx,name){const bank=banks[name];if(!bank)return false;let map=cache.get(ctx);if(!map){map=new Map();cache.set(ctx,map)}if(!map.has(bank)){const entry={};map.set(bank,entry);entry.promise=(async()=>{const r=await fetch('sound-'+bank+'.wav');if(!r.ok)throw Error('音源取得失敗');entry.buffer=await ctx.decodeAudioData(await r.arrayBuffer());return true})().catch(()=>{map.delete(bank);return false})}return map.get(bank).promise}
function play(ctx,dest,name,m,t,len,level=1,endLevel=level){const buf=cache.get(ctx)?.get(banks[name])?.buffer;if(!buf||len<=0)return null;
 const root=Math.max(24,Math.min(96,24+6*Math.round((m-24)/6))),offset=(root-24)/6*2;
 const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();src.buffer=buf;src.playbackRate.value=2**((m-root)/12);src.loop=true;src.loopStart=offset+.65;src.loopEnd=offset+1.8;
 const a=Math.min(.018,len*.25),r=Math.min(.075,len*.35),end=t+len;
 const vol=v=>Math.max(0,Math.min(1.3,Number(v)||0));const bright=v=>Math.min(14000,Math.max(500, (name==='tuba'||name==='euphonium'?2400:5000)*(.35+.65*vol(v))));
 filter.type='lowpass';filter.frequency.setValueAtTime(bright(level),t);filter.frequency.linearRampToValueAtTime(bright(endLevel),end);
 gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.36*vol(level),t+a);gain.gain.linearRampToValueAtTime(.36*vol(endLevel),Math.max(t+a,end-r));gain.gain.linearRampToValueAtTime(0,end);
 src.connect(filter);filter.connect(gain);gain.connect(dest);src.start(t,offset);src.stop(end+.01);src.onended=()=>{src.disconnect();filter.disconnect();gain.disconnect()};return src;
}
window.scoreSamples={prepare,play,has:name=>!!banks[name]};
})();
