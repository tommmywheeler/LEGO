// can each height mark be reached with only the parts opened before it?
import * as THREE from 'three';import fs from 'fs';const rd=f=>fs.readFileSync('../src/'+f,'utf8');
const M=new Function('THREE',rd('1core.js')+rd('2phys.js')+';return {PARTS,rules,spots,mend,legal,tidy,START_PARTS,GOALS,analyse,settle,estimate}')(THREE);
let seed=11;const R=()=>(seed=seed*16807%2147483647)/2147483647,pk=a=>a[R()*a.length|0],P=M.PARTS,own=new Set(M.START_PARTS);let best=null,bh=0;const t0=Date.now();
const C=(k,f)=>[...own].filter(i=>P[i]&&f(P[i]));
function gen(small){const noses=C(0,p=>p.cat=='Noses'),pods=C(0,p=>p.pod),tanks=C(0,p=>(p.cat=='Body')&&!p.dec&&!/^adapt/.test(p.id)),eng=C(0,p=>p.T&&!p.rad),fins=C(0,p=>p.fin),bo=C(0,p=>p.rad&&p.T);const st=[{id:pk(noses)},{id:pk(pods)}],ns=1+(R()*(small?2:4)|0);const w=P[st[1].id].r>.6;
 for(let s=0;s<ns;s++){if(s)st.push({id:R()<.5&&own.has('dec_m')?'dec_m':'dec_s'});const n=1+(R()*3|0);for(let k=0;k<n;k++)st.push({id:pk(tanks),rad:k==n-1?[{id:pk(fins),n:4,y:-1},...(bo.length&&R()<.3?[{id:pk(bo),n:2,y:.4}]:[])]:[]});st.push({id:pk(eng)})}
 try{const D=M.legal({stack:st});if(M.rules(D.stack).length||D.stack.some(x=>!own.has(x.id)&&!/^adapt/.test(x.id)))return null;const a=M.analyse(D),e=a.info.filter(i=>i.eng);if(!e.length||e[0].twr<1.1||e.some(i=>i.cal<0&&!i.sas))return null;return D}catch{return null}}
for(const g of M.GOALS){if(g.alt){let n=0;for(;n<6000&&bh<g.alt*1.02;n++){const D=gen(g.alt<3000);if(!D)continue;const h=M.estimate(D).h;if(h>bh){bh=h;best=D}}console.log(String(g.alt).padStart(7),bh>=g.alt?'ok':'NOT REACHED',bh|0,'tries',n,best&&best.stack.map(s=>s.id+(s.rad||[]).map(r=>'+'+r.id+r.n).join('')).join(' '))}for(const u of g.u)own.add(u)}
console.log((Date.now()-t0)/1000|0,'s');
