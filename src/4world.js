/* ============================================================
   4. THE WORLD: brick terrain, brick clouds, brick smoke, planet and moon
   ============================================================ */
const FS = .001; // far scene is in kilometres
class World {
  constructor(renderer) {
    this.r = renderer; this.near = new THREE.Scene(); this.far = new THREE.Scene(); this.ncam = new THREE.PerspectiveCamera(50, 1, .3, 40000); this.fcam = new THREE.PerspectiveCamera(50, 1, .004, 4000);
    this.u = { sun: { value: SUN.clone() }, fogC: { value: new THREE.Color() }, fogD: { value: 0 }, cam: { value: V() }, up: { value: V(0, 1, 0) }, air: { value: 1 }, day: { value: 1 }, time: { value: 0 }, inside: { value: 1 } };
    this.focus = V(0, HOME.R, 0); this.body = HOME;
    this.sun = new THREE.DirectionalLight(0xfff1dc, 3.3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .04; this.near.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfe2ff, 0x6a8a4a, .9); this.near.add(this.hemi);
    this.near.fog = new THREE.FogExp2(0xbfe0f5, .00005);
    this.env(); this.sky(); this.planet(HOME); this.planet(MOON); this.terrain(); this.clouds(); this.puffs(); this.site();
    this.loose = new Loose(this.near, 900); this.loose.air = true;
    const self = this; this.loose.floor = { up: (p, n) => n.copy(p).normalize(), h: p => { const l = p.length(); return l - self.body.R - groundAt(self.body, p.x / l, p.y / l, p.z / l); } };
  }
  env() { // soft sky and ground for reflections on the plastic
    const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=mix(vec3(.75,.9,1.)*1.25,vec3(.13,.36,.85),smoothstep(0.,.7,n.y));c=mix(c,vec3(.2,.32,.13),smoothstep(.03,-.06,n.y));c+=vec3(9.,7.6,5.6)*smoothstep(.965,.99,dot(n,normalize(vec3(-.52,.6,.61))));gl_FragColor=vec4(c,1.);}` });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m)); const p = new THREE.PMREMGenerator(this.r); this.envTex = p.fromScene(s, .02).texture; this.near.environment = this.envTex;
  }
  sky() {
    this.skyM = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 sun,up,fogC;uniform float air,day,time;
      float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      void main(){vec3 n=normalize(d);float e=dot(n,up),s=max(dot(n,sun),0.);
      vec3 zen=vec3(.03,.17,.68),hor=fogC;vec3 a=mix(hor,zen,pow(clamp(e*1.7,0.,1.),.6));a=mix(a,hor,smoothstep(0.,-.1,e));
      a+=vec3(1.,.75,.4)*pow(s,24.)*.22*day;float k=clamp(air*day,0.,1.);
      vec3 g=n*140.,i=floor(g);float r=h(i);float st=0.;if(r>.9925){vec3 f=fract(g)-.5;float sz=.1+.13*fract(r*777.);st=smoothstep(sz,sz*.3,length(f))*(.4+1.8*fract(r*311.));}
      vec3 c=vec3(.004,.006,.014)+vec3(.02,.012,.04)*pow(max(0.,1.-abs(dot(n,normalize(vec3(.3,.5,.8))))*2.2),2.)+st*mix(vec3(.7,.85,1.),vec3(1.,.85,.6),fract(r*99.))*(1.-k);
      c=mix(c,a,k);float disc=smoothstep(.99945,.9996,dot(n,sun));c+=vec3(14.,11.5,8.)*disc+vec3(1.,.8,.55)*pow(s,900.)*1.4;gl_FragColor=vec4(c,1.);}` }));
    this.skyM.frustumCulled = false; this.skyM.renderOrder = -10; this.far.add(this.skyM);
  }
  planet(B) {
    const root = new THREE.Group(), T = B === HOME ? 256 : 128, SG = B === HOME ? 48 : 32, o = [0, 0, 0], col = new THREE.Color(); this.far.add(root); B.root = root; B.mats = [];
    const vs = 'varying vec2 u;varying vec3 n,w;void main(){u=uv;n=normalize(position);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
    for (let f = 0; f < 6; f++) {
      const px = new Uint8Array(T * T * 4), cl = B === HOME ? new Uint8Array(T * T * 4) : null;
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { cellToDir(f, i + .5, j + .5, T, o); const h = B.height(o[0], o[1], o[2]), c = B.color(h, o[0], o[1], o[2], hash2(i * 7 + f, j * 3)), q = (j * T + i) * 4; px[q] = c >> 16; px[q + 1] = c >> 8 & 255; px[q + 2] = c & 255; px[q + 3] = h <= 0 && B === HOME ? 0 : 255; if (cl) { const n = fbm(o[0] * 4.2 + 30, o[1] * 6 + 3, o[2] * 4.2, 4); cl[q] = cl[q + 1] = cl[q + 2] = 255; cl[q + 3] = 255 * smooth(.02, .22, n); } }
      const tex = d => { const t = new THREE.DataTexture(d, T, T); t.colorSpace = d === px ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
      const g = new THREE.BufferGeometry(), P = [], U = [], I = []; for (let j = 0; j <= SG; j++) for (let i = 0; i <= SG; i++) { cellToDir(f, i / SG, j / SG, 1, o); P.push(o[0], o[1], o[2]); U.push(i / SG, j / SG); if (i < SG && j < SG) { const a = j * (SG + 1) + i; I.push(a, a + 1, a + SG + 1, a + 1, a + SG + 2, a + SG + 1); } }
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...this.u, map: { value: tex(px) }, K: { value: T }, nzT: { value: noiseTex() } }, vertexShader: vs, fragmentShader: `varying vec2 u;varying vec3 n,w;uniform sampler2D nzT;uniform sampler2D map;uniform vec3 sun,cam,fogC;uniform float K,fogD;
        void main(){vec3 N=normalize(n),v=normalize(cam-w);if(dot(N,v)<0.)discard;vec4 t=texture2D(map,u);vec3 c=t.rgb;float water=smoothstep(.35,.65,1.-t.a);vec4 q=texture2D(nzT,u*9.),q2=texture2D(nzT,u*47.);c*=1.+((q.r-.5)*.5+(q2.r-.5)*.45)*(1.-water*.8);
        float d=max(dot(N,sun),0.);vec3 h=normalize(sun+v);vec3 o=c*(d*1.12+.2*smoothstep(-.25,.3,dot(N,sun))+.006);o+=vec3(1.,.85,.6)*pow(max(dot(N,h),0.),mix(18.,160.,water))*mix(.03,1.3,water)*d;
        ${B === HOME ? 'float rim=pow(1.-max(dot(N,v),0.),2.6);o=mix(o,vec3(.3,.6,1.)*(d*1.1+.02),rim*.75*(1.-min(1.,fogD*9000.)));' : ''}
        float D=length(cam-w)*1000.;o=mix(o,fogC,${B === HOME ? '1.-exp(-D*D*fogD*fogD)' : '0.'});gl_FragColor=vec4(o,1.);}` })); m.scale.setScalar(B.R * FS); m.frustumCulled = false; root.add(m);
      if (cl) { const c = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...this.u, map: { value: tex(cl) }, nzT: { value: noiseTex() }, op: this.cloudOp ||= { value: 0 } }, vertexShader: vs, fragmentShader: 'varying vec2 u;varying vec3 n,w;uniform sampler2D map,nzT;uniform vec3 sun,cam;uniform float op;void main(){vec3 N=normalize(n);if(dot(N,normalize(cam-w))<0.)discard;float q=texture2D(nzT,u*7.).r*.6+texture2D(nzT,u*31.).r*.4;float a=smoothstep(.25,.85,texture2D(map,u).a+(q-.5)*.9);if(a<.02)discard;float d=max(dot(N,sun),0.);gl_FragColor=vec4(vec3(1.)*(d*1.05+.05),a*op);}' })); c.scale.setScalar((B.R + 2600) * FS); c.frustumCulled = false; c.renderOrder = 1; root.add(c); }
    }
    if (B === HOME) { const g = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u, vertexShader: vs, fragmentShader: `varying vec3 n,w;uniform vec3 sun,cam;uniform float air;void main(){vec3 v=normalize(w-cam);vec3 c=-n*${(B.R * FS).toFixed(1)};float b=dot(normalize(n),v);float k=pow(clamp(b*2.2,0.,1.),2.6);float d=smoothstep(-.35,.45,dot(normalize(n),sun));gl_FragColor=vec4(vec3(.25,.56,1.)*k*d*1.5*(1.-air),1.);}` })); g.scale.setScalar(B.R * FS * 1.075); g.frustumCulled = false; g.renderOrder = 2; root.add(g); }
  }
  terrain() { // rings of ground around the rocket, fine near by and coarse far away, shaded per pixel
    const mat = this.gMat = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .35 }); this.uMoon = { value: 0 }; this.uAlt = { value: 0 };
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, { nzT: { value: noiseTex() }, uT: this.u.time, uUp: this.u.up, uMoon: this.uMoon });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aP;attribute float aH;varying vec2 vP;varying float vH;varying vec3 vWn;varying float vDst;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=aP;vH=aH;vWn=normal;').replace('#include <project_vertex>', '#include <project_vertex>\nvDst=length(mvPosition.xyz);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vP;varying float vH;varying vec3 vWn;varying float vDst;uniform sampler2D nzT;uniform float uT,uMoon;uniform vec3 uUp;float gRough;vec2 gB;
float bh(vec2 p,float k,int c){vec4 t=texture2D(nzT,p*k);return c==0?t.r:t.g;}`)
        .replace('#include <color_fragment>', `
vec4 a=texture2D(nzT,vP/4.),b=texture2D(nzT,vP/32.+.37),c=texture2D(nzT,vP/256.+.11),d=texture2D(nzT,vP/2048.+.53);float slope=1.-dot(normalize(vWn),uUp),near=1.-smoothstep(20.,160.,vDst),mid=1.-smoothstep(200.,1800.,vDst);vec3 col;gRough=.96;
if(uMoon>.5){float t=clamp(vH/420.,0.,1.);col=mix(vec3(.075,.073,.07),vec3(.25,.245,.235),t);col*=.72+.3*b.r+.35*(c.r-.5)+.4*(a.g-.5)*near;col=mix(col,vec3(.3),smoothstep(.25,.5,slope)*.35);gB=vec2(bh(vP+vec2(.12,0.),1./4.,0)-a.r,bh(vP+vec2(0.,.12),1./4.,0)-a.r)*3.*near+vec2(bh(vP+vec2(1.,0.),1./32.,0)-bh(vP,1./32.,0),bh(vP+vec2(0.,1.),1./32.,0)-bh(vP,1./32.,0))*2.5*mid;}
else{
 float patchy=c.r*.55+d.r*.45;vec3 g1=vec3(.045,.075,.016),g2=vec3(.105,.135,.034),dry=vec3(.23,.185,.075);vec3 grass=mix(g1,g2,b.r*.7+a.g*.5*near+.15);grass=mix(grass,dry,smoothstep(.5,.72,patchy)*.62);grass*=mix(1.,.55+.9*a.g,near*.8);
 float wood=smoothstep(.52,.6,d.a+(c.g-.5)*.12)*smoothstep(250.,900.,vDst);grass=mix(grass,vec3(.018,.036,.012)*(.6+b.g),wood*.85);
 vec3 dirt=vec3(.13,.085,.05)*(.6+.8*a.r);grass=mix(grass,dirt,smoothstep(.6,.75,b.b)*.35*near);
 vec3 rock=mix(vec3(.085,.08,.074),vec3(.25,.235,.215),b.r*.5+a.r*.3+c.b*.3);rock*=.86+.28*texture2D(nzT,vec2(vH*.013+c.r*.4,c.g)).r;
 vec3 sand=vec3(.46,.37,.235)*(.8+.35*a.r);col=mix(grass,rock,clamp(smoothstep(.13,.24,slope+(b.r-.5)*.12)+smoothstep(260.,430.,vH+c.r*160.)*.85,0.,1.));col=mix(sand,col,smoothstep(1.2,5.,vH+(b.r-.5)*3.));float snow=smoothstep(500.,620.,vH+(c.r-.5)*220.-slope*500.);col=mix(col,vec3(.78,.82,.88)*(.88+.16*b.r),snow);gRough=mix(gRough,.6,snow);
 gB=(vec2(bh(vP+vec2(.1,0.),1./4.,1)-a.g,bh(vP+vec2(0.,.1),1./4.,1)-a.g)*2.2*near+vec2(bh(vP+vec2(.9,0.),1./32.,0)-bh(vP,1./32.,0),bh(vP+vec2(0.,.9),1./32.,0)-bh(vP,1./32.,0))*2.*mid)*(1.-snow*.6);
 if(vH<=0.05){float dp=-vH;vec2 q=vP/26.+vec2(uT*.018,uT*.011),q2=vP/9.-vec2(uT*.03,-uT*.021);vec2 e=vec2(.02,0.);float w0=texture2D(nzT,q).r,w1=texture2D(nzT,q2).r;gB=vec2(texture2D(nzT,q+e).r-w0,texture2D(nzT,q+e.yx).r-w0)*1.3*mid+vec2(texture2D(nzT,q2+e).r-w1,texture2D(nzT,q2+e.yx).r-w1)*.8*near;col=mix(vec3(.05,.17,.17),vec3(.006,.03,.06),smoothstep(0.,40.,dp));float foam=1.-smoothstep(0.,2.2,dp+(w1-.5)*2.6);col=mix(col,vec3(.7),foam*.55);gRough=mix(.07,.7,foam*.6);}
}
diffuseColor.rgb=col;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=gRough;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal-(viewMatrix*vec4(gB.x,0.,gB.y,0.)).xyz);');
    };
    this.lv = [[N0, 96], [N0 / 4, 96], [N0 / 16, 96], [N0 / 32, 136]].map(([N, n], l) => { const V1 = (n + 1) ** 2, g = new THREE.BufferGeometry(); for (const [k, z] of [['position', 3], ['normal', 3], ['aP', 2], ['aH', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(V1 * z), z)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(n * n * 6), 1)); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = l < 2; this.near.add(m); return { N, n, m, anchor: V(), key: '', cache: new Map() }; });
    this.flora();
  }
  updateTerrain(B, force) {
    const p = this.focus, r = p.length(), x = p.x / r, y = p.y / r, z = p.z / r, f = faceOf(x, y, z), alt = r - B.R, o = [0, 0, 0], on = []; this.uMoon.value = B === MOON ? 1 : 0;
    const top = B === HOME ? 12500 : 5500; this.lv.forEach((L, l) => { L.cell = B.R * Math.PI / 2 / L.N; on[l] = alt < top && (l === 3 || alt < L.cell * (l === 0 ? 130 : 120)); });
    this.lv.forEach((L, l) => {
      if (!on[l]) { L.m.visible = false; L.key = ''; return; } L.m.visible = true; const [ci, cj] = dirToCell(f, x, y, z, L.N), i0 = Math.round(ci / 4) * 4, j0 = Math.round(cj / 4) * 4, k = B.id + f + '_' + i0 + '_' + j0 + (l && on[l - 1] ? this.lv[l - 1].key : '');
      if (k !== L.key || force) {
        L.key = k; L.i0 = i0; L.j0 = j0; const n = L.n, hs = n / 2, W = n + 1, cell = L.cell, G = L.m.geometry.attributes, P = G.position.array, Nn = G.normal.array, A = G.aP.array, Hh = G.aH.array; L.anchor.set(x, y, z).multiplyScalar(B.R); if (L.cb !== B || L.cache.size > 5e4) { L.cache.clear(); L.cb = B; }
        const at = (i, j) => { const key = f + 6 * (i + 20000 * j); let h = L.cache.get(key); if (h === undefined) { cellToDir(f, i, j, L.N, o); h = B.height(o[0], o[1], o[2]); L.cache.set(key, h); } return h; };
        const q = this.lv[l + 1], e = q ? L.N / q.N : 1, wi = Math.floor(i0 * cell / 4096) * 4096, wj = Math.floor(j0 * cell / 4096) * 4096;
        for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
          const I = i0 - hs + i, J = j0 - hs + j, c = j * W + i; let h = at(I, J);
          if (e > 1) { if ((i === 0 || i === n) && J % e) { const a = Math.floor(J / e) * e; h = lerp(at(I, a), at(I, a + e), (J - a) / e); } else if ((j === 0 || j === n) && I % e) { const a = Math.floor(I / e) * e; h = lerp(at(a, J), at(a + e, J), (I - a) / e); } } // edges meet the coarser ring exactly
          cellToDir(f, I, J, L.N, o); const R = B.R + (B === HOME ? Math.max(0, h) : h) - (l > 1 ? .5 * l : 0); P[c * 3] = o[0] * R - L.anchor.x; P[c * 3 + 1] = o[1] * R - L.anchor.y; P[c * 3 + 2] = o[2] * R - L.anchor.z; A[c * 2] = I * cell - wi; A[c * 2 + 1] = J * cell - wj; Hh[c] = h;
          const F = FACES[f], c0 = v => B === HOME ? Math.max(0, v) : v, du = (c0(at(I + 1, J)) - c0(at(I - 1, J))) / (2 * cell), dv = (c0(at(I, J + 1)) - c0(at(I, J - 1))) / (2 * cell); let nx = o[0] - F.u[0] * du - F.v[0] * dv, ny = o[1] - F.u[1] * du - F.v[1] * dv, nz = o[2] - F.u[2] * du - F.v[2] * dv; const il = 1 / Math.hypot(nx, ny, nz); Nn[c * 3] = nx * il; Nn[c * 3 + 1] = ny * il; Nn[c * 3 + 2] = nz * il;
        }
        let ha = 1e9, hb = 0, hc = 0, hd = 0; if (l && on[l - 1]) { const q = this.lv[l - 1], e = q.N / L.N; ha = (q.i0 - q.n / 2) / e; hb = (q.i0 + q.n / 2) / e; hc = (q.j0 - q.n / 2) / e; hd = (q.j0 + q.n / 2) / e; }
        const X = L.m.geometry.index.array; let t = 0; const fl = new THREE.Vector3(...FACES[f].u).cross(new THREE.Vector3(...FACES[f].v)).dot(new THREE.Vector3(...FACES[f].n)) < 0;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const I = i0 - hs + i, J = j0 - hs + j; if (I >= ha && I < hb && J >= hc && J < hd) continue; const a = j * W + i, b = a + 1, c = a + W, d = c + 1; if (fl) { X[t++] = a; X[t++] = c; X[t++] = b; X[t++] = b; X[t++] = c; X[t++] = d; } else { X[t++] = a; X[t++] = b; X[t++] = c; X[t++] = b; X[t++] = d; X[t++] = c; } }
        L.m.geometry.setDrawRange(0, t); L.m.geometry.index.needsUpdate = true; for (const a of Object.values(G)) a.needsUpdate = true; if (l === 1) this.plant(B, f, i0, j0, L);
      }
      L.m.position.copy(L.anchor).sub(p);
    });
    const tv = B === HOME && on[1] && !!this.treeOk; for (const t of this.trees) { t.visible = tv; if (tv) t.position.copy(this.treeA || p).sub(p); } this.grassUpdate(B, alt);
  }
  flora() {
    // four trees rendered from full models (bake/trees.py); each stands as a card that always turns to the camera
    let sd = 9; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647, I = (g, m, n) => { const q = new THREE.InstancedMesh(g, m, n); q.castShadow = true; q.frustumCulled = false; q.count = 0; this.near.add(q); return q; };
    const card = new THREE.PlaneGeometry(6, 9, 2, 3); card.translate(0, 4.4, 0); const tex = new THREE.Texture(); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; this.treeTex = tex;
    const turn = sh => { sh.vertexShader = 'attribute float kind;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nfloat kx=floor(kind),fl=fract(kind)>.4?-1.:1.;vMapUv=vec2((kx+(uv.x-.5)*fl*.985+.5)/4.,uv.y);').replace('#include <beginnormal_vertex>', 'vec3 tU=normalize(instanceMatrix[1].xyz),tB=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]),tR=normalize(cross(tU,tB)+vec3(1e-5,0.,0.)),tF=cross(tR,tU);mat3 tI=mat3(instanceMatrix);vec3 tS=vec3(dot(tI[0],tI[0]),dot(tI[1],tI[1]),dot(tI[2],tI[2]));vec3 objectNormal=((tU*.62+tR*(uv.x-.5)*1.3+tF*.5)*tI);').replace('#include <begin_vertex>', `#ifndef USE_INSTANCING
vec3 tU,tR,tF;mat3 tI;vec3 tS;
#endif
${sh.isDepth ? 'vec3 tU=normalize(instanceMatrix[1].xyz),tB=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]),tR=normalize(cross(tU,tB)+vec3(1e-5,0.,0.)),tF=cross(tR,tU);mat3 tI=mat3(instanceMatrix);vec3 tS=vec3(dot(tI[0],tI[0]),dot(tI[1],tI[1]),dot(tI[2],tI[2]));' : ''}
vec3 tW=tR*position.x*length(tI[0])+tU*position.y*length(tI[1]);vec3 transformed=(tW*tI)/tS;`); };
    const tm = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .45, side: THREE.DoubleSide, roughness: 1, envMapIntensity: .6 }); tm.color.setRGB(1.55, 1.6, 1.35); tm.onBeforeCompile = turn; tm.customProgramCacheKey = () => 'tree'; const td = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .45, side: THREE.DoubleSide }); td.onBeforeCompile = sh => { sh.isDepth = 1; turn(sh); }; td.customProgramCacheKey = () => 'treeD';
    card.setAttribute('kind', new THREE.InstancedBufferAttribute(new Float32Array(2200), 1)); const tq = I(card, tm, 2200); tq.customDepthMaterial = td; tq.visible = false; this.trees = [tq];
    fetch('shop/trees.webp').then(r => r.ok ? r.blob() : Promise.reject()).then(b => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none' })).then(im => { tex.image = im; tex.flipY = false; tex.needsUpdate = true; this.treeOk = true; }).catch(() => {});
    { const P = [], N = [], C = [], blade = (x, z, q, h, w) => { const c = Math.cos(q), s = Math.sin(q), l = .35 * h; for (const [a, y, k] of [[-w, 0, .35], [w, 0, .35], [0, h, 1.15]]) { P.push(x + c * a + (y ? s * l : 0), y, z + s * a - (y ? c * l : 0)); N.push(0, 1, 0); C.push(k, k, k); } }; for (let i = 0; i < 26; i++) blade((R() - .5) * 1.5, (R() - .5) * 1.5, R() * 6.28, .16 + R() * .34, .022); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); this.grass = I(g, new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, side: THREE.DoubleSide, roughness: .85, envMapIntensity: .3 }), 5200); this.grass.castShadow = false; this.grass.receiveShadow = true; this.grass.setColorAt(0, new THREE.Color(1, 1, 1)); this.grassA = V(); this.grassK = ''; }
  }
  grassUpdate(B, alt) { // a few thousand tufts close to the camera
    const on = B === HOME && alt < 170; this.grass.visible = on; if (!on) return; const p = this.focus, l = p.length(), f = faceOf(p.x / l, p.y / l, p.z / l), [a, b] = dirToCell(f, p.x / l, p.y / l, p.z / l, N0), i0 = Math.round(a / 3) * 3, j0 = Math.round(b / 3) * 3, k = f + '_' + i0 + '_' + j0;
    if (k !== this.grassK) { this.grassK = k; this.grassA.copy(p); const o = [0, 0, 0], M = new THREE.Matrix4(), q = Q(), q2 = Q(), up = V(), at = V(), s = V(), col = new THREE.Color(); let c = 0;
      for (let j = -16; j < 16; j++) for (let i = -16; i < 16; i++) for (let m = 0; m < 6 && c < 5200; m++) { const I = i0 + i, J = j0 + j, r = hash2(I * 7 + m * 13, J * 5 + m), r2 = hash2(J * 3 + m * 29, I + m * 7); if (Math.hypot(i, j) > 9 + r * 8) continue; cellToDir(f, I + r, J + r2, N0, o); if (Math.abs(o[0]) * B.R < 13.5 && Math.abs(o[2]) * B.R < 13.5 && o[1] > .9) continue; const h = groundAt(B, o[0], o[1], o[2]); if (h < 4 || h > 300) continue; up.set(...o); q.setFromUnitVectors(V(0, 1, 0), up).multiply(q2.setFromAxisAngle(V(0, 1, 0), r * 40)); at.copy(up).multiplyScalar(B.R + h).sub(this.grassA); const z = .9 + r2 * 1.3; this.grass.setMatrixAt(c, M.compose(at, q, s.set(z, z * (.7 + r * .7), z))); this.grass.setColorAt(c++, col.setRGB(.075 + r * .1, .115 + r * .075, .022 + r2 * .02)); }
      this.grass.count = c; this.grass.instanceMatrix.needsUpdate = true; this.grass.instanceColor.needsUpdate = true; }
    this.grass.position.copy(this.grassA).sub(p);
  }
  plant(B, f, i0, j0, L) {
    if (B !== HOME) return; const N = N0 / 4, o = [0, 0, 0], M = new THREE.Matrix4(), q = Q(), q2 = Q(), up = V(), s = V(), at = V(), T = this.trees[0], K = T.geometry.attributes.kind; let n = 0; this.treeA = L.anchor.clone();
    for (let j = j0 - 44; j < j0 + 44; j++) for (let i = i0 - 44; i < i0 + 44; i++) { const r = hash2(i * 5 + 1, j * 3 + 7); if (r > .78 || n >= 2190) continue; const oi = i + hash2(j, i) * .9, oj = j + hash2(j + 9, i) * .9; cellToDir(f, oi, oj, N, o); if (noise3(o[0] * 260, o[1] * 260 + 5, o[2] * 260) < .02 + r * .55) continue; if (o[1] > .9 && Math.hypot(o[0], o[2]) * B.R < 95) continue; const h = groundAt(B, o[0], o[1], o[2]); if (h < 5 || h > 330 || Math.abs(o[2]) > .8) continue; const t = h > 110 || noise3(o[0] * 90, 3, o[2] * 90) > .05 ? 0 : 1; 
      up.set(...o); q.setFromUnitVectors(V(0, 1, 0), up).multiply(q2.setFromAxisAngle(V(0, 1, 0), r * 40)); const k = 1.15 + hash2(i + 3, j + 5) * 1.05, r3 = hash2(i + 11, j * 7); at.copy(up).multiplyScalar(B.R + h - .2).sub(this.treeA); M.compose(at, q, s.set(k, k * (.9 + r * .5), k)); K.setX(n, (t ? 2 : 0) + (r3 > .55 ? 1 : 0) + (r3 * 10 % 1 > .5 ? .5 : .1)); T.setMatrixAt(n++, M); }
    T.count = n; T.instanceMatrix.needsUpdate = K.needsUpdate = true;
  }
  /* soft billboards for cloud, smoke and fire */
  sprites(cap, o = {}) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); const at = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; const A = at('iA', 4), C = at('iC', 4), T = at('iT', 2); g.instanceCount = 0;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { nzT: { value: noiseTex() }, sunV: this.sunV ||= { value: V(0, 1, 0) }, day: this.u.day, amb: { value: o.amb ?? .5 }, fogC: this.u.fogC, fogD: this.u.fogD }, vertexShader: 'attribute vec4 iA,iC;attribute vec2 iT;varying vec2 u;varying vec4 c;varying float r,D;void main(){u=uv*2.-1.;c=iC;r=iT.y;float a=iT.x,s=sin(a),k=cos(a);vec4 p=modelViewMatrix*vec4(iA.xyz,1.);p.xy+=mat2(k,s,-s,k)*position.xy*iA.w;D=length(p.xyz);gl_Position=projectionMatrix*p;}',
      fragmentShader: `varying vec2 u;varying vec4 c;varying float r,D;uniform sampler2D nzT;uniform vec3 sunV,fogC;uniform float day,amb,fogD;void main(){float d=length(u);if(d>1.)discard;vec4 n=texture2D(nzT,u*.23+vec2(r,r*3.7)),n2=texture2D(nzT,u*.6+vec2(r*2.1,r));float e=n.r*.75+n2.g*.35;float a=1.-smoothstep(.25,1.,d+(.62-e)*${o.add ? '.9' : '1.35'});if(a<.004)discard;${o.add ? 'gl_FragColor=vec4(c.rgb*(.5+e),a*c.a);' : 'vec3 N=normalize(vec3(u+(vec2(n2.r,n.g)-.5)*.9,sqrt(max(0.,1.-d*d))+.25));float l=max(dot(N,sunV),0.)*.75+.3;vec3 o=c.rgb*(l*day*1.25*vec3(1.,.96,.9)+amb*vec3(.55,.68,.85)*(.25+.75*day));o=mix(o,fogC,1.-exp(-D*D*fogD*fogD));gl_FragColor=vec4(o,a*c.a);'}}` })); m.frustumCulled = false; m.renderOrder = o.add ? 5 : 4; this.near.add(m);
    return { m, cap, n: 0, begin() { this.n = 0; }, put(x, y, z, s, cr, cg, cb, a, rot, sd) { const i = this.n; if (i >= cap) return; A.array.set([x, y, z, s], i * 4); C.array.set([cr, cg, cb, a], i * 4); T.array.set([rot, sd], i * 2); this.n++; }, end() { g.instanceCount = this.n; m.visible = this.n > 0; A.needsUpdate = C.needsUpdate = T.needsUpdate = true; } };
  }
  clouds() { this.cl = this.sprites(900, { amb: .62 }); this.clA = V(); this.clK = ''; }
  updateClouds(B) {
    const p = this.focus, r = p.length(), alt = r - B.R, vis = B === HOME && alt < 14000; this.cl.m.visible = vis; if (!vis) return; const x = p.x / r, y = p.y / r, z = p.z / r, f = faceOf(x, y, z), N = 96, [a, b] = dirToCell(f, x, y, z, N), i0 = Math.floor(a), j0 = Math.floor(b), k = f + '_' + i0 + '_' + j0 + (alt > 2600 ? 'u' : 'd');
    if (k !== this.clK) { this.clK = k; this.clA.copy(p); const L = [], o = [0, 0, 0], up = V(), X = V(), Z = V(), at = V(); for (let j = j0 - 8; j <= j0 + 8; j++) for (let i = i0 - 8; i <= i0 + 8; i++) { const h = hash2(i * 3 + 11, j * 7 + 5); if (h > .3) continue; cellToDir(f, i + hash2(i, j + 40), j + hash2(i + 40, j), N, o); up.set(...o); X.set(1, 0, 0).addScaledVector(up, -up.x).normalize(); Z.crossVectors(X, up); const base = 1900 + h * 4200, sz = 130 + hash2(j, i * 3) * 230, n = 9 + (hash2(j + 3, i) * 9 | 0); for (let m = 0; m < n; m++) { const q = m * 2.4, rr = Math.sqrt(m / n) * sz * 1.6, w = sz * (1.05 - .55 * m / n) * (.8 + hash2(m, i + j) * .5); at.copy(up).multiplyScalar(B.R + base + (1 - m / n) * sz * .45 * hash2(m + 5, i)).addScaledVector(X, Math.cos(q) * rr * 1.5).addScaledVector(Z, Math.sin(q) * rr * .9).sub(this.clA); L.push([at.x, at.y, at.z, w, at.lengthSq(), hash2(m, j * 3 + i)]); } }
      L.sort((a, b) => b[4] - a[4]); this.cl.begin(); for (const c of L) this.cl.put(c[0], c[1], c[2], c[3], 1, 1, 1, .82, c[5] * 6, c[5]); this.cl.end(); }
    this.cl.m.position.copy(this.clA).sub(p);
  }
  puffs() {
    this.smoke = this.sprites(1500, { amb: .55 }); this.fire = this.sprites(900, { add: true }); this.pf = []; this.flT = { value: 0 };
    this.flame = () => { // a glowing plume with shock diamonds, brightest at the nozzle
      const g = new THREE.Group(); for (const [r, h, k] of [[.42, 3.1, 0], [.2, 2, 1]]) { const c = new THREE.CylinderGeometry(r * .62, r * .25, h, 24, 24, true); c.translate(0, -h / 2, 0); const m = new THREE.Mesh(c, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: this.flT, nzT: { value: noiseTex() }, k: { value: k }, vac: { value: 0 } }, vertexShader: 'varying vec2 u;varying vec3 n,e;uniform float t,vac;void main(){u=uv;vec3 p=position;float y=1.-uv.y;p.xz*=1.+sin(y*3.1416)*.55*(1.-vac*.5)+vac*y*1.6+sin(y*22.-t*46.)*.04*y;n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(p,1.);e=normalize(-q.xyz);gl_Position=projectionMatrix*q;}', fragmentShader: 'varying vec2 u;varying vec3 n,e;uniform float t,k,vac;uniform sampler2D nzT;void main(){float y=clamp(1.-u.y,0.,1.);float f=pow(clamp(abs(dot(normalize(n),normalize(e))),0.,1.),1.6);float w=texture2D(nzT,vec2(u.x*2.,y*1.1-t*3.2)).r;float a=f*pow(max(0.,1.-y),1.25)*(.5+w*1.1);float d=.5+.5*cos(y*30.);vec3 c=mix(vec3(1.,.92,.72)*2.6,vec3(1.,.34,.05)*1.7,smoothstep(0.,.55,y+w*.25-k*.2));c+=vec3(1.,.8,.5)*d*d*(1.-y)*(1.-vac)*k*1.6;gl_FragColor=vec4(c*(1.+k*.8),a*(1.-vac*.55));}' })); m.frustumCulled = false; m.renderOrder = 6; g.add(m); }
      g.visible = false; return g; };
  }
  puff(p, v, o) { if (this.pf.length > 2200) this.pf.splice(0, 60); const c = new THREE.Color(o.c); this.pf.push({ p: p.clone(), v: v.clone(), t: 0, L: o.L, s0: o.s0, s1: o.s1, r: c.r, g: c.g, b: c.b, fire: o.fire, a: Math.random() * 6.28, w: (Math.random() - .5) * 1.2, sd: Math.random(), op: o.op ?? (o.fire ? .9 : .5), drag: o.drag ?? 1.2, rise: o.rise || 0, fall: o.fall || 0 }); }
  stepPuffs(dt) {
    const B = this.body, n = V(), at = V(), keep = [], F = this.focus; this.flT.value += dt; this.smoke.begin(); this.fire.begin(); const cam = this.ncam.position;
    for (const p of this.pf) { p.t += dt; if (p.t > p.L) continue; keep.push(p); p.v.multiplyScalar(Math.max(0, 1 - p.drag * dt)); const l = p.p.length(); n.copy(p.p).multiplyScalar(1 / l); p.v.addScaledVector(n, (p.rise - p.fall) * dt); p.p.addScaledVector(p.v, dt); p.a += p.w * dt;
      if (l - B.R < 400) { const d = B.R + groundAt(B, n.x, n.y, n.z) + .1 - l; if (d > 0) { p.p.addScaledVector(n, d); const vn = p.v.dot(n); if (vn < 0) { p.v.addScaledVector(n, -vn); at.set(Math.random() - .5, Math.random() - .5, Math.random() - .5); at.addScaledVector(n, -at.dot(n)).normalize(); p.v.addScaledVector(at, -vn * (p.fall ? .2 : .45)).addScaledVector(n, -vn * .05); } } } }
    this.pf = keep; const s = keep.map(p => { at.copy(p.p).sub(F); return [at.distanceToSquared(cam), p, at.x, at.y, at.z]; }).sort((a, b) => b[0] - a[0]);
    for (const [, p, x, y, z] of s) { const k = p.t / p.L, r = lerp(p.s0, p.s1, Math.sqrt(k)) * 1.5; p.fire ? this.fire.put(x, y, z, r, p.r, p.g, p.b, p.op * (1 - k), p.a, p.sd) : this.smoke.put(x, y, z, r * 1.25, p.r, p.g, p.b, p.op * Math.min(1, k * 12) * (1 - k) ** 1.2, p.a, p.sd); } this.smoke.end(); this.fire.end();
  }
  site() { // a small real launch site: concrete, steel, a control hut and a fence
    const S = this.siteG = new THREE.Group(); this.near.add(S); const M = (c, r = .8, m = 0, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, envMapIntensity: .6, ...o }), by = new Map();
    const put = (mat, g, x, y, z, rx = 0, ry = 0, rz = 0) => { g = bare(g); g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), Q().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1))); if (!by.has(mat)) by.set(mat, []); by.get(mat).push(g); }, B = (w, h, d) => new THREE.BoxGeometry(w, h, d), C = (r, h, n = 14, r2 = r) => new THREE.CylinderGeometry(r, r2, h, n);
    const slab = canvasTex(2048, 2048, (g, w) => { g.fillStyle = '#8f8c86'; g.fillRect(0, 0, w, w); for (let i = 0; i < 26000; i++) { const v = 105 + Math.random() * 80 | 0; g.fillStyle = `rgba(${v},${v - 2},${v - 7},.32)`; g.fillRect(Math.random() * w, Math.random() * w, 1 + Math.random() * 4, 1 + Math.random() * 4); } for (let i = 0; i < 46; i++) { const x = Math.random() * w, y = Math.random() * w, r = 40 + Math.random() * 190, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(55,50,44,${.05 + Math.random() * .12})`); q.addColorStop(1, 'rgba(55,50,44,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); } g.strokeStyle = 'rgba(40,38,35,.75)'; g.lineWidth = 7; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, w); g.moveTo(0, i * w / 4); g.lineTo(w, i * w / 4); g.stroke(); } g.lineWidth = 1.6; for (let i = 0; i < 16; i++) { let x = Math.random() * w, y = Math.random() * w, a = Math.random() * 6; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 26; k++) { a += (Math.random() - .5) * .9; x += Math.cos(a) * 15; y += Math.sin(a) * 15; g.lineTo(x, y); } g.stroke(); } const q = g.createRadialGradient(w / 2, w / 2, 20, w / 2, w / 2, 420); q.addColorStop(0, 'rgba(14,12,10,.93)'); q.addColorStop(.4, 'rgba(24,20,17,.6)'); q.addColorStop(1, 'rgba(24,20,17,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); for (let i = 0; i < 80; i++) { const a = Math.random() * 6.28; g.strokeStyle = `rgba(18,15,13,${Math.random() * .3})`; g.lineWidth = 3 + Math.random() * 12; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 80, w / 2 + Math.sin(a) * 80); g.lineTo(w / 2 + Math.cos(a) * (240 + Math.random() * 330), w / 2 + Math.sin(a) * (240 + Math.random() * 330)); g.stroke(); } g.strokeStyle = '#d8b21a'; g.lineWidth = 16; g.setLineDash([70, 40]); g.strokeRect(90, 90, w - 180, w - 180); });
    const pad = new THREE.Mesh(B(24, .5, 24), [0, 0, 1, 0, 0, 0].map(k => k ? new THREE.MeshStandardMaterial({ map: slab, bumpMap: slab, bumpScale: 1.2, roughness: .92, envMapIntensity: .4 }) : M(0x77746e, .95))); pad.position.y = .15; pad.receiveShadow = true; S.add(pad);
    const st = M(0x9aa1a6, .42, .85), red = M(0x9e231b, .5, .3), wh = M(0xdadad4, .55, .2), dk = M(0x2b2f33, .6, .5), yl = M(0xd6a712, .55, .2), wood = M(0x7d6a52, .95), rust = M(0x6b4a35, .85, .4), corr = M(0x5f7f86, .6, .5), glass = M(0x1a2a33, .1, .6);
    const bar = (m, a, b, w = .07) => { const d = V().subVectors(b, a), l = d.length(), g = B(w, l, w); g.applyQuaternion(Q().setFromUnitVectors(V(0, 1, 0), d.normalize())); const c = V().addVectors(a, b).multiplyScalar(.5); put(m, g, c.x, c.y, c.z); };
    const tx = -5.4, hw = .85, H = 18; for (let l = 0; l < 12; l++) { const y = .4 + l * 1.5, m = l % 2 ? red : wh; for (const [x, z] of [[-hw, -hw], [hw, -hw], [hw, hw], [-hw, hw]]) bar(m, V(tx + x, y, z), V(tx + x, y + 1.5, z), .13); const c = [[-hw, -hw], [hw, -hw], [hw, hw], [-hw, hw]]; for (let i = 0; i < 4; i++) { const [a, b] = c[i], [e, f] = c[(i + 1) % 4]; bar(m, V(tx + a, y + 1.5, b), V(tx + e, y + 1.5, f)); bar(st, V(tx + a, y, b), V(tx + e, y + 1.5, f), .045); } for (let k = 0; k < 5; k++) bar(st, V(tx - .22, y + k * .3, hw + .1), V(tx + .22, y + k * .3, hw + .1), .03); if (l % 4 === 3) { put(st, B(2.3, .06, 2.3), tx, y + 1.53, 0); for (const [x, z] of [[-1.1, 0], [1.1, 0], [0, -1.1], [0, 1.1]]) bar(yl, V(tx + (z ? -1.1 : x), y + 2.4, z || -1.1), V(tx + (z ? 1.1 : x), y + 2.4, z || 1.1), .045); } } put(red, C(.09, 2.4), tx, H + 1.6, 0); put(yl, new THREE.SphereGeometry(.17, 12, 8), tx, H + 2.8, 0); for (const s of [-.28, .28]) bar(st, V(tx - .28, .4, s - hw - .1), V(tx - .28, H, s - hw - .1), .05);
    for (let i = 0; i < 4; i++) { const q = i * 1.571 + .785; bar(dk, V(Math.cos(q) * 1.5, .4, Math.sin(q) * 1.5), V(Math.cos(q) * .62, .44, Math.sin(q) * .62), .12); } put(dk, new THREE.TorusGeometry(1.5, .06, 8, 40), 0, .42, 0, Math.PI / 2);
    // control hut
    put(corr, B(12, 3.1, 6), -30, 1.55, 19); for (let i = 0; i < 48; i++) { put(corr, B(.09, 3.1, .07), -35.9 + i * .25, 1.55, 15.98); put(corr, B(.09, 3.1, .07), -35.9 + i * .25, 1.55, 22.02); } put(rust, B(12.7, .14, 3.6), -30, 3.55, 17.5, .32); put(rust, B(12.7, .14, 3.6), -30, 3.55, 20.6, -.32); for (const x of [-33.6, -30.6]) { put(wh, B(2, 1.15, .1), x, 1.9, 15.95); put(glass, B(1.8, .95, .12), x, 1.9, 15.93); } put(wh, B(1.1, 2.2, .1), -26.6, 1.1, 15.95); put(st, C(.05, 5), -35, 5, 21); put(st, new THREE.SphereGeometry(.8, 20, 8, 0, 6.29, 0, 1), -25.6, 4.6, 19, -1);
    for (const [x, z, m] of [[21, -17, wh], [26.5, -19.5, wh]]) { put(m, C(1.6, 5.4, 32), x, 3.3, z); put(m, new THREE.SphereGeometry(1.6, 32, 10, 0, 6.29, 0, 1.571), x, 6, z); put(red, C(1.62, .5, 32), x, 4.6, z); for (let i = 0; i < 4; i++) { const q = i * 1.571 + .4; bar(st, V(x + Math.cos(q) * 1.35, 0, z + Math.sin(q) * 1.35), V(x + Math.cos(q) * 1.35, .8, z + Math.sin(q) * 1.35), .16); } bar(st, V(x, .5, z), V(8, .5, z * .4), .1); }
    for (const [x, z] of [[14, 14], [-14, -14], [14, -14]]) { bar(st, V(x, 0, z), V(x, 9, z), .16); for (const s of [-.45, .45]) put(dk, B(.7, .5, .3), x + s, 9, z, .5, Math.atan2(x, z), 0); }
    for (let i = 0; i < 64; i++) { const a = i / 64 * 6.2832; if (Math.abs(a - 1.57) < .16) continue; const p = V(Math.cos(a) * 52, 0, Math.sin(a) * 52), n = V(Math.cos(a + .0982) * 52, 0, Math.sin(a + .0982) * 52); put(wood, C(.07, 1.5, 7), p.x, .7, p.z); if (Math.abs(a + .0982 - 1.57) > .16) for (const h of [.45, .85, 1.25]) bar(st, V(p.x, h, p.z), V(n.x, h, n.z), .018); }
    for (const [x, z] of [[9, 9], [-9, 9], [9, -9]]) { put(M(0xd6521a, .6), new THREE.ConeGeometry(.2, .62, 16), x, .73, z); put(wh, C(.115, .13, 16, .14), x, .74, z); } put(wood, B(2.4, .08, .9), 9.6, .95, 4); for (const [x, z] of [[8.5, 3.7], [8.5, 4.3], [10.7, 3.7], [10.7, 4.3]]) put(wood, B(.08, .9, .08), x, .45, z); put(red, B(.9, .4, .45), 9.2, 1.2, 4); put(dk, B(.7, .05, .5), 10.2, 1.02, 4); put(dk, B(.7, .5, .04), 10.2, 1.25, 4.27, -.2);
    for (const [m, l] of by) { const q = new THREE.Mesh(BGU.mergeGeometries(l), m); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; S.add(q); }
    this.siteP = V(0, HOME.R + 5, 0);
    this.ring = new THREE.Group(); { const t = new THREE.Mesh(new THREE.TorusGeometry(14, .22, 10, 90), new THREE.MeshStandardMaterial({ color: 0xffb000, emissive: 0xff9500, emissiveIntensity: .9, roughness: .4 })); t.rotation.x = Math.PI / 2; this.ring.add(t); } this.near.add(this.ring); this.ringAlt = 0;
    const F = this.flag = new THREE.Group(), pole = new THREE.Mesh(C(.04, 3), st); pole.position.y = 1.5; F.add(pole); const cl = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1, 12, 4), M(0xc4170f, .8, 0, { side: THREE.DoubleSide })); { const a = cl.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(a.getX(i) * 5) * .07); cl.geometry.computeVertexNormals(); } cl.position.set(.84, 2.45, 0); F.add(cl); F.visible = false; this.near.add(F);
  }
  /* put everything where the camera needs it */
  update(cam, body, focus, t, dt) {
    this.body = body; this.focus.copy(focus); const alt = focus.length() - body.R, up = this.u.up.value.copy(focus).normalize(), camAlt = Math.max(0, alt + cam.off.dot(up));
    const day = body === HOME ? smooth(-.18, .28, up.dot(SUN)) : 1, air = body === HOME ? Math.exp(-Math.pow(camAlt / 7600, 1.7)) : 0; this.u.air.value = air; this.u.day.value = day; this.u.time.value = t;
    const fc = this.u.fogC.value.setRGB(.42, .72, .98).lerp(new THREE.Color(1, .5, .25), (1 - smooth(.05, .4, up.dot(SUN))) * .7).multiplyScalar(Math.max(.02, air * day)); this.near.fog.color.copy(fc); this.near.fog.density = this.u.fogD.value = body === HOME ? 0.00004 * Math.sqrt(air) * smooth(0, .4, air) : 0;
    this.ncam.quaternion.copy(cam.q); this.ncam.position.copy(cam.off); this.fcam.quaternion.copy(cam.q); this.fcam.position.copy(cam.off).multiplyScalar(FS); this.u.cam.value.copy(this.fcam.position); const d = cam.off.length(); this.ncam.near = clamp(d * .03, .12, 5); this.ncam.fov = this.fcam.fov = cam.fov || 50; this.ncam.updateProjectionMatrix(); this.fcam.updateProjectionMatrix();
    this.skyM.position.copy(this.fcam.position); const mp = moonState(t, V()); // both worlds, relative to the focus
    if (body === HOME) { HOME.root.position.copy(focus).multiplyScalar(-FS); MOON.root.position.copy(mp).sub(focus).multiplyScalar(FS); } else { MOON.root.position.copy(focus).multiplyScalar(-FS); HOME.root.position.copy(mp).add(focus).multiplyScalar(-FS); }
    this.cloudOp.value = body === HOME ? smooth(9000, 14500, camAlt) : .92;
     this.sun.intensity = 3.3 * smooth(-.12, .1, up.dot(SUN)); this.hemi.position.copy(up); this.hemi.intensity = body === HOME ? lerp(.12, .7, air * day) : .14; this.hemi.color.setHex(body === HOME ? 0xbfe2ff : 0xffffff); this.hemi.groundColor.setHex(body === HOME ? 0x6a8a4a : 0x55585c);
    const ei = lerp(.35, 1, body === HOME ? air * day : .1); for (const m of [MAT.brick, MAT.loose]) m.envMapIntensity = .62 * ei; MAT.metal.envMapIntensity = 1.3 * lerp(.6, 1, ei); this.gMat.envMapIntensity = .4 * ei * (body === HOME ? 1 : .05);
    const sh = clamp(d * .9, 14, 70), c = this.sun.shadow.camera; if (Math.abs(c.right - sh) > 2) { c.left = c.bottom = -sh; c.right = c.top = sh; c.near = 1; c.far = 160; c.updateProjectionMatrix(); }
    { // lock the shadow grid to the ground, so shadow edges hold still while the rocket moves
      const rx = V().crossVectors(V(0, 1, 0), SUN).normalize(), ry = V().crossVectors(SUN, rx), tx = 2 * c.right / 2048, a = focus.dot(rx) % tx, b = focus.dot(ry) % tx; this.sun.target.position.set(0, 0, 0).addScaledVector(rx, -a).addScaledVector(ry, -b); this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, 60); this.sun.target.updateMatrixWorld(); }
    this.ncam.updateMatrixWorld(); this.ncam.matrixWorldInverse.copy(this.ncam.matrixWorld).invert(); this.updateTerrain(body); this.updateClouds(body); this.siteG.visible = body === HOME && focus.distanceTo(this.siteP) < 9000; if (this.siteG.visible) this.siteG.position.copy(this.siteP).sub(focus);
    this.sunV.value.copy(SUN).transformDirection(this.ncam.matrixWorldInverse); this.ring.visible = body === HOME && this.ringAlt > 0; if (this.ring.visible) { this.ring.position.set(0, HOME.R + 5 + this.ringAlt, 0).sub(focus); this.ring.scale.setScalar(.8 + this.ringAlt * .0035); this.ring.quaternion.setFromUnitVectors(V(0, 1, 0), V().copy(focus).normalize()); }
    this.flag.visible = !!this.flagP && body === MOON; if (this.flag.visible) this.flag.position.copy(this.flagP).sub(focus);
    this.loose.g = body.mu / body.R ** 2; this.loose.air = body === HOME; this.loose.draw(focus); this.stepPuffs(dt);
  }
}
/* the drawn rocket */
class VesselView {
  constructor(v, w) { this.v = v; this.w = w; this.g = new THREE.Group(); this.in = new THREE.Group(); this.g.add(this.in); w.near.add(this.g); this.build(); }
  build() {
    this.in.clear(); this.fl = []; this.ch = []; this.lg = []; this.fn = [];
    for (const p of this.v.parts) {
      const o = placePart(partMesh(p.d.id, p.hr || .5, paintOf(p), p.v), p); this.in.add(o); p.mesh = o;
      if (p.d.T) { const f = this.w.flame(), s = p.d.boost ? p.d.br * 1.5 : p.d.s === 2 ? 2 : p.d.solid ? .95 : 1; f.position.set(p.rad ? p.hr + p.d.br : 0, -p.d.h / 2 + .1, 0); f.userData.s = p.d.id === 'eng_sv' ? 1 : s; o.add(f); this.fl.push([p, f]); }
      if (p.d.chute) { const c = this.chute(p); this.in.add(c); this.ch.push([p, c]); }
      if (p.d.leg) this.lg.push([p, o]); if (p.d.fin?.ctl) this.fn.push([p, o]);
    }
    this.v.dirty = false;
  }
  chute(p) {
    const g = new THREE.Group(), R = Math.sqrt(p.d.chute / Math.PI) * .72, n = 12, main = new THREE.Color(PAINT[paintOf(p)]), wh = new THREE.Color(0xf8f8f4), P = [], C = [], c = V();
    const pt = (i, j) => { const a = i / n * 6.2832, t = j / 6 * 1.45; return [Math.sin(t) * R * Math.cos(a), Math.cos(t) * R * .8 + R * 1.25, Math.sin(t) * R * Math.sin(a)]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) { const a = pt(i, j), b = pt(i + 1, j), e = pt(i + 1, j + 1), d = pt(i, j + 1); P.push(...a, ...b, ...e, ...a, ...e, ...d); const k = (i % 2) ? main : wh; for (let q = 0; q < 6; q++) C.push(k.r, k.g, k.b); }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); ge.computeVertexNormals(); const m = new THREE.Mesh(ge, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .85, emissive: 0xffffff, emissiveIntensity: .06 })); m.castShadow = true; g.add(m);
    const L = []; for (let i = 0; i < n; i++) { L.push(0, 0, 0, ...pt(i, 6)); } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xf0f0f0, transparent: true, opacity: .8 }))); g.visible = false; g.position.set(p.x, p.y + p.d.h / 2, p.z); return g;
  }
  update(focus, dt, t) {
    const v = this.v; if (v.dirty) this.build(); this.g.position.copy(v.pos).sub(focus); this.g.quaternion.copy(v.q); this.in.position.copy(v.com).negate(); const B = v.body, rho = airDensity(B, v.alt()), pr = rho / 1.225;
    for (const [p, f] of this.fl) { const on = !!p.on && p.out > .01; f.visible = on; if (on) { const s = f.userData.s, j = .85 + Math.random() * .3, wide = 1 + (1 - pr) * 1.4; f.scale.set(s * wide * (.7 + p.out * .3), s * (.45 + p.out * .75) * j * (1 + (1 - pr) * .5), s * wide * (.7 + p.out * .3)); f.rotation.set(-(p.gz || 0) * 1, 0, (p.gx || 0) * 1); this.exhaust(p, f, dt, pr, s); } }
    for (const [p, c] of this.ch) { c.visible = (p.open || 0) > 0; if (c.visible) { const o = p.open; c.scale.set(.12 + o * .88, .5 + .5 * o, .12 + o * .88); _t.copy(v.vel); if (_t.lengthSq() < 1) _t.copy(v.pos).negate(); _t.negate().normalize().applyQuaternion(_qi.copy(v.q).invert()); _dq.setFromUnitVectors(V(0, 1, 0), _t); c.quaternion.slerp(_dq, Math.min(1, dt * 4)); } }
    for (const [p, o] of this.lg) poseLeg(o, p.d, p.hr, smooth(0, 1, v.legs));
    for (const [p, o] of this.fn) { o.rotation.order = 'YXZ'; o.rotation.x = (p.dfl || 0) * 1.4; }
    // re-entry glow
    const heat = v.parts.reduce((m, p) => Math.max(m, p.temp / Math.min(1100, p.d.hot)), 0); this.heat = heat; if (heat > .34 && rho > 0 && v.vel.length() > 250) { const n = Math.min(5, heat * 5 * dt * 60 | 0) + 1, vd = V().copy(v.vel).normalize(), r = v.stack[0]?.d.r || .5, fw = V().copy(v.pos).addScaledVector(vd, v.len * .45); for (let i = 0; i < n; i++) { const o = V(Math.random() - .5, Math.random() - .5, Math.random() - .5); o.addScaledVector(vd, -o.dot(vd)).normalize().multiplyScalar(r * (.6 + Math.random() * .8)); this.w.puff(fw.clone().add(o), v.vel.clone().multiplyScalar(.93).addScaledVector(o, 8), { L: .35, s0: .3, s1: .06, c: new THREE.Color(Math.random() < .5 ? 0xff5a1f : 0xffa040).multiplyScalar(1.2 + heat * 1.6), fire: 1, drag: 2 }); } }
  }
  exhaust(p, f, dt, pr, s) {
    const v = this.v, W = this.w, dn = V(0, -1, 0).applyQuaternion(v.q), at = v.toWorld(p.rad ? Math.cos(p.az) * (p.hr + p.d.br) : 0, p.y - p.d.h / 2 - .3, p.rad ? Math.sin(p.az) * (p.hr + p.d.br) : 0, V()); this.acc = (this.acc || 0) + dt * 60 * p.out * (this.fl.length > 5 ? .5 : 1);
    let n = Math.min(4, Math.floor(this.acc)); this.acc -= n; if (this.acc > 4) this.acc = 0;
    for (const m of f.children) m.material.uniforms.vac.value = 1 - pr; const low = v.agl !== undefined && v.agl < 40 && v.body === HOME && v.alt() < 900;
    for (let i = 0; i < n; i++) {
      const jit = V(Math.random() - .5, Math.random() - .5, Math.random() - .5), g = p.d.solid ? .7 + Math.random() * .25 : .84 + Math.random() * .14;
      if (Math.random() < .7) W.puff(at.clone().addScaledVector(dn, Math.random() * 1.6 * s), v.vel.clone().addScaledVector(dn, 24).addScaledVector(jit, 4 * s), { L: .2 + Math.random() * .2, s0: .3 * s, s1: .5 * s, c: new THREE.Color(1.6, .62, .16), fire: 1, op: .4, drag: .5 });
      if (pr > .02 && Math.random() < (p.d.solid ? 1 : low ? .8 : .22)) W.puff(at.clone().addScaledVector(dn, 2.4 * s + Math.random()), v.vel.clone().multiplyScalar(.12).addScaledVector(dn, 15).addScaledVector(jit, 4), { L: (p.d.solid ? 4.5 : 2.4) + Math.random() * 3, s0: .35 * s, s1: (2.2 + Math.random() * 2.2) * Math.sqrt(s) * (1.7 - pr * .7), c: new THREE.Color(g, g * .985, g * .96), op: p.d.solid ? .5 : .28, drag: 1.5, rise: .9 });
    }
  }
  dispose() { this.w.near.remove(this.g); }
}
