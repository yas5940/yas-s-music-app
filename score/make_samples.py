# Generate loopable practice samples from TimGM6mb (GPL-2).
import ctypes as C, numpy as np, wave, pathlib
L=C.CDLL('libfluidsynth.so.3')
def f(n,r,a):
 x=getattr(L,n);x.restype=r;x.argtypes=a;return x
P=C.c_void_p; I=C.c_int; S=C.c_char_p
settings=f('new_fluid_settings',P,[])(); f('fluid_settings_setnum',I,[P,S,C.c_double])(settings,b'synth.sample-rate',22050); f('fluid_settings_setnum',I,[P,S,C.c_double])(settings,b'synth.gain',0.8)
synth=f('new_fluid_synth',P,[P])(settings); sf=f('fluid_synth_sfload',I,[P,S,I])(synth,str(pathlib.Path(__file__).parent/'TimGM6mb.sf2').encode(),1)
select=f('fluid_synth_program_select',I,[P,I,I,I,I]); on=f('fluid_synth_noteon',I,[P,I,I,I]); off=f('fluid_synth_all_sounds_off',I,[P,I]); write=f('fluid_synth_write_float',I,[P,I,P,I,I,P,I,I]);
for name in ['reverb','chorus']:
 f('fluid_synth_set_'+name+'_on',None,[P,I])(synth,0)
root=pathlib.Path(__file__).parent/'score'; root.mkdir(exist_ok=True); rate=22050; N=rate*2; start=int(.65*rate); end=int(1.8*rate); cross=int(.12*rate)
for name,program in [('trumpet',56),('trombone',57),('tuba',58),('frenchhorn',60)]:
 select(synth,0,sf,0,program); chunks=[]
 for m in range(24,97,6):
  off(synth,0); on(synth,0,m,90); a=np.zeros(N,np.float32); b=a.copy();write(synth,N,a.ctypes.data,0,1,b.ctypes.data,0,1); x=(a+b)/2; peak=np.max(np.abs(x)); x=x/max(peak,1e-6)*.72
  # Crossfade the loop tail to the segment immediately preceding loop start.
  w=np.linspace(0,1,cross); x[end-cross:end]=x[end-cross:end]*(1-w)+x[start-cross:start]*w
  chunks.append(np.int16(np.clip(x,-1,1)*32767))
 with wave.open(str(root/('sound-'+name+'.wav')),'wb') as w:w.setparams((1,2,rate,0,'NONE','not compressed'));w.writeframes(np.concatenate(chunks).tobytes())
