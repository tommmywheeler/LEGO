import * as THREE from 'three';import fs from 'fs';const rd=f=>fs.readFileSync('../src/'+f,'utf8');
const M=new Function('THREE',rd('1core.js')+rd('2phys.js')+';return {PARTS,rules,spots,mend,legal,tidy,START_PARTS,GOALS,analyse,settle,estimate,layout}')(THREE);
let seed=7;const R=()=>(seed=seed*16807%2147483647)/2147483647,P=M.PARTS,ids=Object.keys(P).filter(k=>!P[k].rad&&!/^adapt/.test(k));let D=M.legal({stack:[{id:'pod_s'}]}),bad=0,ed=0,mx=0;console.log(D.stack.map(s=>s.id).join());
for(let n=0;n<4000;n++){if(R()<.6&&D.stack.length<18){const id=ids[R()*ids.length|0],{out}=M.spots(D.stack,id);if(out.length){D.stack=out[R()*out.length|0].stack;ed++}}else{const t=[...D.stack];t.splice(R()*t.length|0,1);M.mend(t,()=>true,false);if(t.some(s=>P[s.id].pod)){D.stack=t;ed++}}
 for(const s of D.stack)delete s._n;M.tidy(D);const e=M.rules(D.stack),d=D.stack.map(s=>P[s.id]);if(e.length||d[0].cat!='Noses'||!d.at(-1).T){bad++;if(bad<4)console.log(D.stack.map(s=>s.id).join(),e[0]?.m)}mx=Math.max(mx,d.length)}
console.log('edits',ed,'illegal',bad,'tallest',mx);
const all=new Set([...M.START_PARTS,...M.GOALS.flatMap(g=>g.u)]);console.log('never unlocked:',Object.keys(P).filter(k=>!all.has(k)).join());
const S=(id,rad)=>({id,rad:(rad||[]).map(([id,n,y])=>({id,n,y:y??-1}))});
const show=(n,st)=>{const D=M.legal({stack:st});const a=M.analyse(D),e=M.estimate(D);console.log(n.padEnd(16),D.stack.map(s=>s.id+(s.rad.length?'('+s.rad.map(r=>r.id+r.n)+')':'')).join(' '),'cal',a.info.filter(i=>i.eng).map(i=>i.cal.toFixed(2)).join('/'),'twr',a.info.filter(i=>i.eng).map(i=>i.twr.toFixed(1)).join('/'),'est',e.h|0,'m',e.v|0,'m/s')};
for(const n of ['nose_f','nose_s','nose_r','nose_c','nose_o','nose_k','nose_p'])show(n,[S(n),S('pod_s'),S('tube_s',[['fin_m',4]]),S('motor_s')]);
for(const f of ['fin_s','fin_w','fin_l'])show(f,[S('nose_c'),S('pod_s'),S('tube_s',[[f,4]]),S('motor_s')]);
show('slow',[S('nose_c'),S('pod_s'),S('tube_l',[['fin_w',4]]),S('motor_l')]);show('chute',[S('nose_c'),S('chute_s'),S('pod_s'),S('tube_s',[['fin_m',4]]),S('motor_s')]);
show('two',[S('nose_c'),S('chute_s'),S('pod_s'),S('tube_s',[['fin_s',4]]),S('motor_s'),S('dec_s'),S('tube_s',[['fin_m',4]]),S('motor_m')]);
for(const n of ['nose_r','nose_o','nose_k','nose_p'])show('fast '+n,[S(n),S('chute_s'),S('pod_s'),S('tube_s',[['fin_s',4]]),S('eng_s1'),S('dec_s'),S('tube_l',[['fin_l',4]]),S('eng_s2')]);
show('orbit',[S('nose_o'),S('chute_s'),S('pod_g'),S('shield_s'),S('dec_s'),S('tank_s2'),S('eng_sv'),S('dec_s'),S('tank_s3'),S('tank_s2',[['fin_c',4]]),S('eng_s2')]);
show('moon',[S('nose_o'),S('chute_m'),S('pod_m'),S('shield_m'),S('dec_m'),S('tank_m1',[['leg_m',4,-.5]]),S('eng_mv'),S('dec_m'),S('tank_m1'),S('eng_mv'),S('dec_m'),S('tank_m2'),S('tank_m2',[['fin_x',4]]),S('eng_m9')]);
