// Correr con: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const src=html.match(/<script id="core">([\s\S]*?)<\/script>/)[1];
const C=new Function(src+';return{yin,m2f,f2m,med,attack,heldNotes,toMelody,phrases,matchPhrase,fit,keyName,voiceLoop,nName,kind,diagnose,findGroup}')();

// Voz sintética: midi(t) a muestras, con armónicos
function sing(midi,dur,sr=48000,amp=.1){const x=new Float32Array(dur*sr);let p=0;for(let i=0;i<x.length;i++){const m=midi(i/sr);if(m==null)continue;p+=2*Math.PI*C.m2f(m)/sr;x[i]=amp*(Math.sin(p)+.6*Math.sin(2*p)+.4*Math.sin(3*p)+.2*Math.sin(4*p))+(Math.random()-.5)*.002}return x}
const frames=(x,fps=60,sr=48000)=>{const o=[];for(let e=2048;e<x.length;e+=sr/fps|0){const w=x.subarray(e-2048,e);let r=0;for(const v of w)r+=v*v;r=Math.sqrt(r/2048);const f=r>.008?C.yin(w,sr):0;o.push({t:e/sr*1000,m:f>65&&f<1100?C.f2m(f):null,r})}return o};
const enter=(fn,fps)=>{const A=C.attack();for(const p of frames(sing(fn,2),fps))A.push(p.t,p.m==null?null:(p.m-57)*100);return A.result()};

test('una entrada pareja se mide bien, a 60 y 30 cuadros por segundo',()=>{for(const f of [60,30])for(const c of [-80,0,60]){const r=enter(t=>t<.3?null:57+c/100,f);assert.ok(Math.abs(r.entry-c)<=6,`${f} ${c} ${r.entry}`)}});
test('entrar mal y corregir no cuenta como acierto',()=>{for(const f of [60,30]){const r=enter(t=>t<.3?null:t<.5?55.5:57,f);assert.ok(r.entry<-100,String(r.entry));assert.ok(Math.abs(r.late)<10)}});
test('un sonido suelto no gasta el intento',()=>{const r=enter(t=>t>.2&&t<.27?62:t<.9?null:57);assert.ok(Math.abs(r.entry)<8)});
test('silencio no da resultado',()=>assert.equal(enter(()=>null),null));
test('saca la melodía, también con la misma nota repetida',()=>{
  const n=[60,60,62,64,60];const x=new Float32Array(48000*2.5);
  n.forEach((m,i)=>{const y=sing(()=>m,.45);for(let j=0;j<y.length;j++)x[i*24000+j]+=y[j]*Math.exp(-j/9600)});
  assert.deepEqual(C.toMelody(C.heldNotes(frames(x),90,true)).map(a=>a.m),n)});
test('las frases no pierden notas',()=>{const n=Array.from({length:23},(_,i)=>({m:i,d:1,gap:i%5===4}));const p=C.phrases(n);assert.equal(p.flat().length,23);assert.ok(p.every(q=>q.length<=8&&q.length>=2))});
test('cuenta las notas cantadas de una frase',()=>{const tr=frames(sing(t=>[57,59,61.5,62][Math.min(3,t/.4|0)],1.6));assert.deepEqual(C.matchPhrase(tr,[57,59,61,62].map(m=>({m})),40),{hit:3,of:4})});
test('calce de canciones',()=>{
  let f=C.fit(52,64,45,64);assert.deepEqual([f.ok,f.k],[true,0]);
  f=C.fit(64,76,45,64);assert.deepEqual([f.ok,f.k,f.d],[true,-12,0]);
  f=C.fit(55,67,48,64);assert.equal(f.d,-3);
  f=C.fit(40,67,45,64);assert.deepEqual([f.ok,f.over],[false,8]);
  assert.equal(C.keyName('Am',-3),'Fa# menor');assert.equal(C.keyName('Bb',2),'Do mayor')});
test('la propia voz queda en bucle sin cambiar de nota',()=>{
  const x=sing(t=>t<.5?null:50+.1*Math.sin(2*Math.PI*5*t),3.5);const l=C.voiceLoop(x,48000);assert.ok(l);
  const y=new Float32Array(l.y.length*2);y.set(l.y);y.set(l.y,l.y.length);
  for(let i=0;i+2048<y.length;i+=1500)assert.ok(Math.abs(C.f2m(C.yin(y.subarray(i,i+2048),48000))-50)<.3)});

test('explica qué pasó en la entrada',()=>{
  const k=fn=>C.kind(enter(t=>t<.3?null:fn(t-.3)));
  assert.equal(k(()=>57),'ok');
  assert.equal(k(t=>t<.2?55.5:57),'sube');
  assert.equal(k(t=>55+2*Math.min(1,t/.3)),'sube');
  assert.equal(k(t=>t<.2?58.5:57),'baja');
  assert.equal(k(()=>55),'otra');
  assert.equal(k(t=>54+Math.min(1.5,t*3)),'busca')});
test('resume el patrón de las entradas',()=>{
  const l=(n,k,e,m=50)=>Array.from({length:n},()=>({m,e,k}));
  assert.equal(C.diagnose(l(5,'ok',0)),null);
  assert.equal(C.diagnose(l(20,'ok',5)).main,null);
  const d=C.diagnose([...l(10,'ok',0,48),...l(8,'sube',-120,56),...l(2,'otra',-90,56)]);assert.equal(d.main,'sube');assert.equal(d.times,8);assert.equal(d.zone,'agudas')});
test('encuentra grupos con errores de tipeo',()=>{const n=['Coldplay','José González','Alex Warren','Beirut','Oasis'];
  assert.equal(C.findGroup('jose gonzalez',n),'José González');assert.equal(C.findGroup('Cold play',n),'Coldplay');assert.equal(C.findGroup('alex waren',n),'Alex Warren');assert.equal(C.findGroup('Muse',n),null);assert.equal(C.findGroup('Los Bunkers',n),null)});
test('el rango cuenta una nota aguda temblorosa',()=>{const h=C.heldNotes(frames(sing(t=>60+.6*Math.sin(2*Math.PI*5*t),1)),300,false,1.2);assert.ok(h.length&&h.every(x=>Math.abs(x.m-60)<.5))});
