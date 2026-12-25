// thousands of random part swaps: every rocket must stay legal and keep exactly one part per slot
import * as THREE from 'three';import fs from 'fs';const rd=f=>fs.readFileSync('../src/'+f,'utf8');
const M=new Function('THREE',rd('1core.js')+rd('2phys.js')+';return {PARTS,rules,fit,parse,compose,moreStages,slotOf,TOP,LOW,FREE,GOALS,START_PARTS,rate}')(THREE);
let seed=7;const R=()=>(seed=seed*16807%2147483647)/2147483647,pk=a=>a[R()*a.length|0],P=M.PARTS,by={};for(const k in P){const s=M.slotOf(P[k]);if(s&&!/tank_s[12]|_m$/.test(k)||/tank_m|leg_m|chute_m|pod_m/.test(k))(by[s]||=[]).push(k)}
let D={stack:[{id:'nose_c'},{id:'pod_s'},{id:'tube_s',rad:[]},{id:'motor_s'}]},ok=0,no=0,bad=0,lost=0,notes={};const own=()=>true;
for(let n=0;n<6000;n++){const b=M.parse(D);if(R()<.08){const r=M.moreStages(D);if(r.D)D=r.D;continue}if(R()<.06&&b.stages.length>1){b.stages.splice(R()*b.stages.length|0,1);const r=M.compose(b);if(r.D)D=r.D;continue}
 const slot=pk([...M.TOP,...M.LOW]),i=R()*b.stages.length|0,id=M.FREE.includes(slot)&&R()<.25?null:pk(by[slot]),r=M.fit(D,slot,i,id,own);if(!r.D){no++;notes[r.err]=(notes[r.err]||0)+1;continue}ok++;for(const x of r.note||[])notes['gave way: '+x]=(notes['gave way: '+x]||0)+1;D=r.D;
 if(M.rules(D.stack).length)bad++;const q=M.parse(D),t=M.TOP.includes(slot)?q:q.stages[i],w={ring_m:'ring_s',shield_m:'shield_s',tank_s1:'tube_s',tank_s2:'tube_l'},nm=x=>w[x]||x;if((t[slot]?nm(t[slot].id):null)!==(id&&nm(id))){lost++;if(lost<4)console.log('lost',slot,id,t[slot])}
 for(const s of D.stack){const c={};for(const o of s.rad||[]){const k=M.slotOf(P[o.id]);c[k]=(c[k]||0)+1;if(c[k]>1)bad++}}}
console.log('swaps',ok,'refused',no,'illegal',bad,'slot not kept',lost,notes);
const all=new Set([...M.START_PARTS,...M.GOALS.flatMap(g=>g.u)]);console.log('never unlocked:',Object.keys(P).filter(k=>!all.has(k)&&M.slotOf(P[k])).join());
