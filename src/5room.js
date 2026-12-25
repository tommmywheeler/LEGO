/* ============================================================
   5. THE WORKSHOP: bench, tools, medals, and the rocket being built
   ============================================================ */
const $ = id => document.getElementById(id);
function canvasTex(w, h, fn, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; }
class Room {
  constructor(renderer, envTex) {
    const s = this.near = new THREE.Scene(); this.r = renderer; this.cam = new THREE.PerspectiveCamera(33, 1, .5, 500); this.yaw = .42; this.pit = .15; this.dist = 15; this.ty = 2.4; this.d2 = 15; this.ty2 = 2.4; this.exposure = .92; s.environment = envTex; s.background = new THREE.Color(0x1a1613); this.parts = []; this.t = 0;
    const base = new THREE.InstancedMesh(geo('b,8,8,.2'), wear(new THREE.MeshStandardMaterial({ color: 0x6f767c, roughness: .36, envMapIntensity: 1 })), 4); for (let i = 0; i < 4; i++) base.setMatrixAt(i, _m4.makeTranslation((i % 2 - .5) * 4, -.1, ((i >> 1) - .5) * 4)); base.castShadow = base.receiveShadow = true; s.add(base); const pl = new THREE.Mesh(new THREE.BoxGeometry(7.98, .27, 7.98), new THREE.MeshStandardMaterial({ color: 0x6f767c, roughness: .4 })); pl.position.y = -.33; pl.castShadow = true; s.add(pl);
    this.bits = new Loose(s, 420); this.bits.floor = { up: (p, n) => n.set(0, 1, 0), h: p => p.y - (Math.abs(p.x) < 4 && Math.abs(p.z) < 4 ? 0 : -.46) }; this.bits.g = 20;
    // the same sun and lamp the room was baked with, for the rocket itself
    const sun = this.sun = new THREE.DirectionalLight(0xffd6a0, 11); sun.position.set(-44, 27.5, 18); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 4, far: 120 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .03; sun.shadow.radius = 2.5; s.add(sun, sun.target);
    const lp = this.lamp = new THREE.SpotLight(0xffd09a, 2400, 0, .95, .6, 2); lp.position.set(22, 29.6, -11); lp.castShadow = true; lp.shadow.mapSize.set(1024, 1024); lp.shadow.bias = -.0006; lp.shadow.normalBias = .04; lp.shadow.radius = 6; lp.shadow.camera.near = 6; s.add(lp, lp.target);
    for (const [y, w, d] of [[-.452, 26.9, 26.9], [-.588, 90, 58]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.ShadowMaterial({ color: 0x140b04, opacity: .5, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; m.renderOrder = 1; s.add(m); }
    this.root = new THREE.Group(); s.add(this.root); this.ghost = new THREE.Group(); s.add(this.ghost); this.ray = new THREE.Raycaster(); this.edge = new THREE.Group(); s.add(this.edge);
    this.edgeM = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'void main(){vec4 p=modelViewMatrix*vec4(position+normal*.03,1.);p.z-=.02;gl_Position=projectionMatrix*p;}', fragmentShader: 'void main(){gl_FragColor=vec4(1.9,1.2,.16,1.);}' });
    this.wind = new THREE.InstancedMesh(new THREE.BoxGeometry(.03, 1, .03), new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: .5 }), 130); this.wind.frustumCulled = false; this.wind.visible = false; s.add(this.wind); this.wp = Array.from({ length: 130 }, () => [Math.random() * 6 - 3, Math.random() * 16, Math.random() * 6 - 3]);
  }
  /* the workshop: modelled and lit offline with ray tracing (see bake/), loaded as meshes with their light painted on */
  async load(prog) {
    try {
      const get = async u => { const r = await fetch('shop/' + u); if (!r.ok) throw new Error(u); return r; }, meta = await (await get('shop.json')).json(); await prog(.1);
      const tex = async k => { const b = await (await get(k + '.webp')).blob(), im = await createImageBitmap(b, { imageOrientation: 'flipY' }), t = new THREE.Texture(im); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; };
      const [bin, env, ...tx] = await Promise.all([get('shop.bin').then(r => r.arrayBuffer()), get('env.hdr').then(r => r.arrayBuffer()), tex('room'), tex('bench'), tex('props')]); await prog(.7);
      const h = new RGBELoader().parse(env), et = new THREE.DataTexture(h.data, h.width, h.height, THREE.RGBAFormat, h.type); et.mapping = THREE.EquirectangularReflectionMapping; et.minFilter = et.magFilter = THREE.LinearFilter; et.flipY = true; et.needsUpdate = true; const pm = new THREE.PMREMGenerator(this.r); this.near.environment = pm.fromEquirectangular(et).texture; pm.dispose();
      let o = 0; const pad = n => n + (4 - n % 4) % 4; ['room', 'bench', 'props', 'metal'].forEach((k, n) => {
        const m = meta[k], P = new Uint16Array(bin, o, m.v * 3); o += pad(m.v * 6); const N = new Int8Array(bin, o, m.v * 3); o += pad(m.v * 3); const U = new Uint16Array(bin, o, m.v * 2); o += pad(m.v * 4); const I = new Uint32Array(bin, o, m.i); o += pad(m.i * 4);
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3, true)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); let mt;
        if (k === 'metal') { const cs = [[.46, .48, .5], [.1, .105, .11], [.56, .36, .12]], C = new Float32Array(m.v * 3); for (let i = 0; i < m.v; i++) C.set(cs[Math.round(U[i * 2] / 65535 * 2)], i * 3); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); mt = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: .34, envMapIntensity: 1 }); }
        else mt = new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffffff, emissiveMap: tx[n], emissiveIntensity: meta.scale[k], roughness: k === 'bench' ? .5 : .55, envMapIntensity: k === 'room' ? .25 : .8 });
        const q = new THREE.Mesh(g, mt); q.position.set(...m.lo); q.scale.set(m.hi[0] - m.lo[0], m.hi[1] - m.lo[1], m.hi[2] - m.lo[2]); // unit cube back to size; normals are along the axes' own scale, so undo it
        const S = q.scale, na = new Float32Array(m.v * 3); for (let i = 0; i < m.v; i++) { na[i * 3] = N[i * 3] / 127 * S.x; na[i * 3 + 1] = N[i * 3 + 1] / 127 * S.y; na[i * 3 + 2] = N[i * 3 + 2] / 127 * S.z; const l = Math.hypot(na[i * 3], na[i * 3 + 1], na[i * 3 + 2]) || 1; na[i * 3] /= l; na[i * 3 + 1] /= l; na[i * 3 + 2] /= l; } g.setAttribute('normal', new THREE.BufferAttribute(na, 3)); q.matrixAutoUpdate = false; q.updateMatrix(); this.near.add(q);
      });
      if (meta.exposure) this.exposure = meta.exposure; this.baked = true; await prog(1);
    } catch (e) { console.warn('workshop scenery missing', e.message); const m = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ color: 0x8a6338, roughness: .7 })); m.rotation.x = -Math.PI / 2; m.position.y = -.62; m.receiveShadow = true; this.near.add(m); this.near.background = new THREE.Color(0x6d675e); }
  }
  show(design, fresh) {
    this.root.clear(); this.parts = []; const { parts, H } = layout(design); this.H = H; this.nk = design.stack.length;
    for (const p of parts) { const m = placePart(partMesh(p.d.id, p.hr || .5, paintOf(p), p.v), p); m.userData.p = p; this.root.add(m); this.parts.push(m); if (fresh && p.ref === fresh) m.userData.drop = 1; }
    this.ty2 = clamp(H * .46, 1.6, 40); this.d2 = clamp(Math.max(H * 2.65, 15), 15, 84) * (innerWidth < 900 ? 1.35 : 1);
  }
  pick(x, y) { this.ray.setFromCamera({ x: x / innerWidth * 2 - 1, y: 1 - y / innerHeight * 2 }, this.cam); const h = this.ray.intersectObjects(this.root.children, true)[0]; if (!h) return null; let o = h.object; while (o && !o.userData.p) o = o.parent; return o ? { p: o.userData.p, at: h.point } : null; }
  axisY(x, y) { // height on the rocket's centre line nearest the pointer
    this.ray.setFromCamera({ x: x / innerWidth * 2 - 1, y: 1 - y / innerHeight * 2 }, this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction, b = d.y, w = o.y, D = d.x * o.x + d.z * o.z, k = 1 - b * b; const t = -D / k; const px = o.x + d.x * t, pz = o.z + d.z * t; return { y: w + b * t, off: Math.hypot(px, pz) };
  }
  setGhost(id, list, ok) { const k = id + ok; if (this.gk !== k || this.ghost.children.length !== list.length) { this.gk = k; this.ghost.clear(); this.gm ||= new THREE.MeshStandardMaterial({ color: 0x64ff9a, transparent: true, opacity: .62, emissive: 0x1a7a3a, roughness: .3, depthWrite: true }); for (const p of list) { const g = partMesh(id, p.hr || .5, 'white'); g.traverse(m => { if (m.isMesh) { m.material = this.gm; m.castShadow = false; } }); this.ghost.add(g); } } list.forEach((p, i) => { const g = this.ghost.children[i]; placePart(g, p); }); this.ghost.visible = list.length > 0; }
  update(dt, sel) {
    this.t += dt; const k = 1 - Math.exp(-dt * 7); this.dist += (this.d2 - this.dist) * k; this.ty += (this.ty2 - this.ty) * k; this.pit = clamp(this.pit, -.02, 1.35);
    const asp = innerWidth / innerHeight, c = this.cam; c.aspect = asp; c.position.set(Math.sin(this.yaw) * Math.cos(this.pit), Math.sin(this.pit), Math.cos(this.yaw) * Math.cos(this.pit)).multiplyScalar(this.dist); c.position.y += this.ty; c.position.y = Math.max(.1, c.position.y); c.position.z = clamp(c.position.z, -31, 140); c.position.x = clamp(c.position.x, -68, 150); c.lookAt(0, this.ty, 0);
    if (innerWidth < 900) c.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .1, innerWidth, innerHeight); else c.clearViewOffset(); c.updateProjectionMatrix();
    const hot = []; for (const m of this.root.children) { const p = m.userData.p; if (!p) continue; const lift = this.gap && p.k < this.gap.i ? this.gap.h : 0; m.userData.l = (m.userData.l || 0) + (lift - (m.userData.l || 0)) * Math.min(1, dt * 14); if (m.userData.drop > 0) m.userData.drop = Math.max(0, m.userData.drop - dt * 5); m.position.y = p.y + m.userData.l + (m.userData.drop || 0) ** 2 * 1.6; m.visible = this.hide !== p.ref; const on = sel && p.ref === sel; if (on) hot.push(m); }
    this.edge.clear(); for (const m of hot) for (const c of m.children) { if (c.material.map) continue; const e = new THREE.Mesh(c.geometry, this.edgeM); m.updateMatrixWorld(true); e.matrixAutoUpdate = false; e.matrix.copy(c.matrixWorld); this.edge.add(e); }
  }
}
