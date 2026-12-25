// can each height mark be reached with only the parts opened before it, one part per slot?
import * as THREE from 'three';import fs from 'fs';const rd=f=>fs.readFileSync('../src/'+f,'utf8');
const M=new Function('THREE',rd('1core.js')+rd('2phys.js')+';return {PARTS,START_PARTS,GOALS,analyse,estimate,compose,parse,fit,rate,rules,moreStages,slotOf}')(THREE);
let seed=11;const R=()=>(seed=seed*16807%2147483647)/2147483647,pk=a=>a[R()*a.length|0],P=M.PARTS,own=new Set(M.START_PARTS);let best=null,bh=0;const N=+process.argv[2]||2500,t0=Date.now(),has=x=>own.has(x);
const C=k=>[...own].filter(i=>P[i]&&M.slotOf(P[i])===k&&i!=='tank_s1'&&i!=='tank_s2');
function gen(){const b={nose:{id:pk(C('nose'))},pod:{id:pk(C('pod'))},stages:[]},n=1+(R()*4|0);for(let i=0;i<n;i++){const s={body:{id:pk(C('body'))},engine:{id:pk(C('engine'))}};if(R()<.85)s.wings={id:pk(C('wings'))};const B=C('boost');if(B.length&&R()<.35)s.boost={id:pk(B)};b.stages.push(s)}
 const r=M.compose(b,has);if(!r.D)return null;const a=M.analyse(r.D),e=a.info.filter(i=>i.eng);if(!e.length||e[0].twr<1.1||e.some(i=>i.cal<.05&&!i.sas))return null;return r.D}
const str=D=>D.stack.map(s=>s.id+(s.rad||[]).map(r=>'+'+r.id+r.n).join('')).join(' ');
for(const g of M.GOALS){if(g.alt){let n=0,ok=0;for(;n<N&&bh<199000;n++){const D=gen();if(!D)continue;ok++;const h=M.estimate(D).h;if(h>bh){bh=h;best=D}}console.log(String(g.alt).padStart(7),bh>=g.alt?'ok':'NOT REACHED',bh|0,'valid',ok,best&&str(best),best&&JSON.stringify(M.rate(best).k))}for(const u of g.u)own.add(u)}
console.log((Date.now()-t0)/1000|0,'s');
