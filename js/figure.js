// Version two characters: small painted figurines built from rounded shapes, after the reference sheets (Wick's rose
// cape and brass lantern, the Snuffers' ragged cloaks and pale masks, Mags with her goggles and apron, Hobb with his cap,
// rope and lamp). Parts that move together are merged into one mesh with vertex colours, so a figure costs only a handful
// of draw calls (and shadow-map draws) on a phone. Each figure has a simple procedural rig: legs, arms, head, cloak.
import * as THREE from 'three';
import { INK, PAPER } from './under.js';

const V = (x, y) => new THREE.Vector2(x, y);
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// —— geometry helpers ——
function prep(g, col, jit = .06) {
  if (!g.attributes.normal) g.computeVertexNormals(); g = g.index ? g.toNonIndexed() : g;   // keep the smooth normals
  const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3), p = g.attributes.position;
  for (let i = 0; i < n; i++) {   // felt mottling: a soft per-vertex variation, steadier on nearby vertices
    const h = Math.sin(p.getX(i) * 71.3 + p.getY(i) * 37.9 + p.getZ(i) * 53.1) * 43758.55, k = 1 + ((h - Math.floor(h)) - .5) * jit;
    a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
function merge(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), Cc = new Float32Array(n * 3); let o = 0;
  for (const g of list) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); Cc.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(P, 3)); m.setAttribute('normal', new THREE.BufferAttribute(N, 3)); m.setAttribute('color', new THREE.BufferAttribute(Cc, 3));
  m.computeBoundingSphere(); return m;
}
const T = (g, x = 0, y = 0, z = 0) => g.translate(x, y, z);
const sph = (r, sx = 1, sy = 1, sz = 1, ws = 12, hs = 9) => new THREE.SphereGeometry(r, ws, hs).scale(sx, sy, sz);
const cyl = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s);
const cap = (r, len, s = 8) => new THREE.CapsuleGeometry(r, len, 3, s);
const tor = (r, t, rs = 6, ts = 14, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc);
// lathe (r, y) profile; gap = opening at the front (radians); jag = ragged hem depth
function lathe(pts, seg, gap = 0, jag = 0, jn = 9) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => V(r, y)), seg, Math.PI + gap / 2 - Math.PI, Math.PI * 2 - gap);
  // three's lathe puts phi = 0 at +z; shift so the opening faces +z (the figure's front)
  g.rotateY(0);
  if (jag) { const p = g.attributes.position, y0 = pts[0][1];
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - y0) < 1e-4) { const a = Math.atan2(p.getX(i), p.getZ(i)); const s = Math.abs(Math.sin(a * jn + rnd() * .8)); p.setY(i, y0 + s * jag + rnd() * jag * .4); } }
  return g;
}

// —— a bucket of parts → merged cloth and metal meshes on a pivot ——
class Part {
  constructor(parent, x = 0, y = 0, z = 0) { this.g = new THREE.Group(); this.g.position.set(x, y, z); parent.add(this.g); this.cl = []; this.mt = []; this.em = []; }
  c(geo, col, jit) { this.cl.push(prep(geo, col, jit)); return this; }
  m(geo, col) { this.mt.push(prep(geo, col, .02)); return this; }
  bake(F) {
    if (this.cl.length) { const me = new THREE.Mesh(merge(this.cl), F.cloth); me.castShadow = true; me.receiveShadow = true; this.g.add(me); F.meshes.push(me); }
    if (this.mt.length) { const me = new THREE.Mesh(merge(this.mt), F.metal); me.castShadow = true; this.g.add(me); F.meshes.push(me); }
    return this.g;
  }
}

function newFig(opts = {}) {
  const clip = opts.clip || null, planes = clip ? [clip] : [];
  const F = { meshes: [], clip };
  F.cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, metalness: 0, side: THREE.DoubleSide, clippingPlanes: planes });
  F.metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .8, clippingPlanes: planes });
  // a touch of self-light so a figure never sinks to black when the lamp is behind it
  for (const m of [F.cloth, F.metal]) m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ' + (opts.self ?? .06).toFixed(3) + ';'); };
  F.root = new THREE.Group(); F.squash = new THREE.Group(); F.root.add(F.squash);
  F.body = new THREE.Group(); F.body.scale.setScalar(opts.scale ?? 1); F.squash.add(F.body);
  return F;
}
function glassMesh(F, geo, col, i = 2.6) {
  const m = new THREE.MeshStandardMaterial({ color: '#2a1a10', emissive: new THREE.Color(col), emissiveIntensity: i, roughness: .2, clippingPlanes: F.clip ? [F.clip] : [] });
  const me = new THREE.Mesh(geo, m); me.userData.glow = true; F.meshes.push(me); return me;
}
// brass hurricane lantern, centred on its glass, hanging from a bail at +.2
function lantern(F, parent, s, col = '#ffb466') {
  const P = new Part(parent);
  P.m(T(cyl(.07 * s, .085 * s, .05 * s, 12), 0, -.11 * s), '#8a6a30').m(T(cyl(.05 * s, .07 * s, .05 * s, 12), 0, .1 * s), '#8a6a30')
    .m(T(new THREE.ConeGeometry(.055 * s, .06 * s, 12), 0, .15 * s), '#7a5a28').m(T(tor(.06 * s, .006 * s, 4, 12, Math.PI), 0, .17 * s), '#5a4420');
  for (const a of [0, 1, 2, 3]) P.m(T(cyl(.006 * s, .006 * s, .2 * s, 4), Math.cos(a * 1.57 + .78) * .072 * s, 0, Math.sin(a * 1.57 + .78) * .072 * s), '#6a5226');
  P.bake(F);
  const g = glassMesh(F, new THREE.CylinderGeometry(.055 * s, .065 * s, .17 * s, 12), col); P.g.add(g);
  return { g: P.g, glass: g };
}

// —— shared rig motion ——
function rigWalk(R, dt, sp, o = {}) {
  const amt = Math.min(1, sp / 2.2), prev = R.ph;
  if (sp > .05) R.ph += dt * (5 + sp * 2.2); else R.ph += (Math.round(R.ph / Math.PI) * Math.PI - R.ph) * Math.min(1, dt * 8);
  R.amt += ((sp > .05 ? amt : 0) - R.amt) * Math.min(1, dt * 10);
  const s = Math.sin(R.ph), a = R.amt * (o.stride ?? .62);
  R.legL.rotation.x = s * a; R.legR.rotation.x = -s * a;
  if (R.armL && !o.holdL) R.armL.rotation.x = -s * a * .7; if (R.armR && !o.holdR) R.armR.rotation.x = s * a * .45;
  R.hip.position.y = Math.abs(Math.cos(R.ph)) * .035 * R.amt + Math.sin(R.t * 2.1) * .004;
  R.hip.rotation.x = .08 * R.amt; R.hip.rotation.z = Math.sin(R.ph) * .03 * R.amt;
  if (R.cape) { R.cape.rotation.x = .1 + .22 * R.amt + Math.sin(R.ph * 2) * .04 * R.amt + Math.sin(R.t * 1.3) * .015; R.cape.rotation.z = Math.sin(R.ph) * .04 * R.amt; }
  // a footfall each time a foot passes under the hip
  return sp > .05 && Math.floor(prev / Math.PI) !== Math.floor(R.ph / Math.PI);
}
function face(F, R, fx, fz, dt, k = 10) {
  if (Math.hypot(fx, fz) < .01) return; const tgt = Math.atan2(fx, fz); let d = tgt - R.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); R.yaw += d * Math.min(1, dt * k); F.body.rotation.y = R.yaw;
}

// ———————————— Wick ————————————
export function wickFigure(clip) {
  seed = 11; const F = newFig({ clip, scale: 1.36, self: .08 }), R = { ph: 0, amt: 0, t: 0, yaw: 0, blink: 2 };
  const ROSE = '#9c4a5e', ROSE2 = '#a9566a', JACK = '#5e605c', JACK2 = '#464844', BROWN = '#5a3a26', SKIN = '#eab691', HAIR = '#3a2418', PANT = '#4d4136', BRASS = '#9a7838';
  R.hip = new THREE.Group(); F.body.add(R.hip);
  for (const s of [-1, 1]) { const L = new Part(R.hip, s * .075, .56, 0);
    L.c(T(cap(.064, .3), 0, -.25), PANT).c(T(cyl(.078, .074, .07), 0, -.42), '#4a3020').c(T(sph(.08, 1, .72, 1.45), 0, -.5, .03), BROWN, .1);
    L.bake(F); if (s < 0) R.legL = L.g; else R.legR = L.g; }
  const Tq = new Part(R.hip);
  Tq.c(lathe([[.15, .48], [.19, .5], [.182, .6], [.162, .7], [.168, .84], [.172, .94], [.13, 1.0], [.05, 1.03]], 16), JACK, .1);
  for (const y of [.58, .72, .86]) Tq.c(T(tor(.18 - (y - .58) * .05, .006, 4, 18).rotateX(Math.PI / 2), 0, y), JACK2);
  Tq.c(T(tor(.17, .02, 6, 18).rotateX(Math.PI / 2), 0, .645), '#5c3820').m(T(new THREE.BoxGeometry(.05, .04, .02), 0, .645, .175), BRASS);
  for (const y of [.74, .82, .9]) Tq.c(T(new THREE.BoxGeometry(.05, .012, .02), 0, y, .168), '#3a2a1e');
  Tq.m(T(sph(.045), -.13, .575, .1), BRASS).m(T(tor(.022, .005, 4, 10), -.085, .56, .14), '#8a7040').c(T(new THREE.BoxGeometry(.075, .07, .04), .13, .6, .12), '#6a4428');
  Tq.c(T(cyl(.05, .055, .06), 0, 1.04), SKIN);
  Tq.bake(F);
  // cloak: the long rose cape (open at the front) and the capelet over the shoulders
  const Cp = new Part(R.hip, 0, .99, -.01);
  Cp.c(lathe([[.33, -.66], [.29, -.45], [.245, -.22], [.215, -.04], [.17, .03]], 18, 1.25, .035, 7), ROSE, .12);
  Cp.bake(F); R.cape = Cp.g;
  const Cl = new Part(R.hip, 0, .99, 0);
  Cl.c(lathe([[.26, -.15], [.235, -.08], [.2, -.01], [.13, .05], [.07, .07]], 18, 0, .02, 5), ROSE2, .1).m(T(new THREE.BoxGeometry(.08, .022, .02), 0, .02, .135), BRASS);
  Cl.bake(F);
  // arms: the right one carries the lantern
  for (const s of [-1, 1]) { const A = new Part(R.hip, s * .2, .93, 0);
    A.c(T(cap(.05, .22), 0, -.16), JACK, .08).c(T(cyl(.058, .055, .1), 0, -.29), '#5a3c28').c(T(sph(.05, 1, 1.1, 1), 0, -.37), '#6a4630');
    A.bake(F); if (s < 0) R.armL = A.g; else R.armR = A.g; A.g.rotation.z = s * .08; }
  R.lan = lantern(F, R.armR, 1, '#ffb466'); R.lan.g.position.set(0, -.55, .02);
  { const Cl2 = new Part(R.hip, -.17, .6, -.06); Cl2.m(T(sph(.07), 0, -.08), '#9a7838').m(T(cyl(.018, .018, .2, 6), 0, .04), '#7a5a28'); Cl2.bake(F); R.clap = Cl2.g; R.clap.visible = false; }   // Ostrel's clapper, once found
  R.flame = R.lan.glass;
  // head and hood
  const H = new Part(R.hip, 0, 1.03, 0);
  H.c(T(sph(.155, 1, 1.04, .96, 16, 12), 0, .15), SKIN, .03)
    .c(T(sph(.11, 1.15, .3, .62), 0, .272, .088), HAIR, .1)
    .c(T(sph(.022, 1, .6, .7), 0, .13, .15), '#d89a78', .02)
    .c(T(new THREE.BoxGeometry(.04, .008, .01), 0, .07, .148), '#a8605a', .02);
  for (const s of [-1, 1]) H.c(T(new THREE.BoxGeometry(.05, .012, .02).rotateZ(s * -.15), s * .058, .215, .14), HAIR);
  // hood: a sphere shell open at the front, and its soft point at the back
  const hood = new THREE.SphereGeometry(.2, 18, 12, Math.PI / 2 + .95, Math.PI * 2 - 1.9, 0, 2.05); 
  H.c(T(hood.scale(1, 1.05, 1.02), 0, .15, -.005), ROSE, .1).c(T(new THREE.ConeGeometry(.07, .16, 10).rotateX(-.9), 0, .33, -.13), ROSE, .1);
  H.bake(F); R.head = H.g;
  // eyes on their own so they can blink
  const E = new Part(R.head); for (const s of [-1, 1]) E.c(T(sph(.024, 1, 1.3, .6), s * .056, .16, .138), '#24160f', .0); E.c(T(sph(.006), -.05, .175, .152), '#fff6e8', 0).c(T(sph(.006), .062, .175, .152), '#fff6e8', 0); E.bake(F); R.eyes = E.g;
  F.R = R;
  F.animate = (vx, vz, dt) => {
    R.t += dt; const sp = Math.hypot(vx, vz); face(F, R, vx, vz, dt, 12);
    const step = rigWalk(R, dt, sp);
    R.lan.g.rotation.x = -R.armR.rotation.x + Math.sin(R.t * 3.1) * .06 * (1 + R.amt * 2);   // the lantern keeps hanging straight, swinging a little
    R.head.rotation.x = -.04 * R.amt + Math.sin(R.t * .9) * .02; R.head.rotation.y = Math.sin(R.t * .45) * .12 * (1 - R.amt);
    R.blink -= dt; R.eyes.scale.y = R.blink < .12 ? .15 : 1; if (R.blink < 0) R.blink = 2.4 + Math.random() * 3;
    return step;
  };
  return F;
}

// ———————————— a Snuffer ————————————
export function snufferFigure(head = false, o = {}) {
  // head = the Head Warden: taller, in an oxblood cloak with a brass-trimmed mantle, a gilded mask and a heavier bell
  seed = head ? 29 : 23; const F = newFig({ scale: head ? 1.42 : 1.24, self: head ? .08 : .06 }), R = { ph: 0, amt: 0, t: Math.random() * 9, yaw: 0 };
  const ROBE = head ? '#2c1a1e' : o.lantern ? '#2a3230' : '#2a2b36', CLOAK = head ? '#3a1a1e' : o.lantern ? '#26302c' : '#1f2029', CAPL = head ? '#2e1418' : o.lantern ? '#2c3632' : '#262630', GLOVE = '#2b2420', MASK = head ? '#e6dcc4' : '#ddd5c2', BRASS = '#8e7034';
  R.hip = new THREE.Group(); F.body.add(R.hip);
  for (const s of [-1, 1]) { const L = new Part(R.hip, s * .1, .5, 0); L.c(T(cap(.07, .3), 0, -.2), '#1e1c22').c(T(sph(.09, 1, .7, 1.5), 0, -.45, .05), '#1a1716', .1); L.bake(F); if (s < 0) R.legL = L.g; else R.legR = L.g; }
  const Tq = new Part(R.hip);
  Tq.c(lathe([[.3, .14], [.27, .4], [.215, .78], [.2, 1.02], [.225, 1.3], [.21, 1.42], [.11, 1.5], [.05, 1.52]], 18, 0, .07, 11), ROBE, .12);
  Tq.c(T(tor(.205, .022, 6, 18).rotateX(Math.PI / 2), 0, .98), '#4e3420').m(T(new THREE.BoxGeometry(.06, .045, .02), 0, .98, .21), '#6a6a70');
  Tq.c(T(new THREE.BoxGeometry(.03, .02, .5).rotateX(-.6).rotateY(.3), .05, 1.2, .14), '#4e3420');
  Tq.m(T(sph(.05, 1, 1.2, 1), -.13, .9, .17), BRASS).m(T(sph(.045, 1, 1.2, 1), -.2, .88, .11), BRASS).m(T(tor(.05, .007, 4, 12), .1, .88, .19), '#55555c').m(T(new THREE.BoxGeometry(.015, .12, .01), .12, .82, .2), '#55555c');
  Tq.c(T(new THREE.BoxGeometry(.09, .1, .05), .19, .93, .13), '#4a2c1c');
  Tq.bake(F);
  const Cp = new Part(R.hip, 0, 1.45, -.02);
  Cp.c(lathe([[.44, -1.28], [.39, -.9], [.33, -.45], [.27, -.12], [.21, .04]], 20, 1.35, .16, 13), CLOAK, .14); Cp.bake(F); R.cape = Cp.g;
  if (head) { const Tr = new Part(R.hip, 0, 1.45, 0); Tr.m(T(tor(.33, .016, 5, 24).rotateX(Math.PI / 2), 0, -.32), BRASS).m(T(tor(.025, .007, 4, 8).rotateY(Math.PI / 2), 0, -.05, .2), BRASS);
    for (let i = 0; i < 7; i++) Tr.m(T(tor(.022, .006, 4, 8), Math.sin(i * .3 - .9) * .2, -.12 - Math.cos(i * .3 - .9) * .08, .2), BRASS);   // a chain across the chest
    Tr.bake(F); }
  const Cl = new Part(R.hip, 0, 1.45, 0); Cl.c(lathe([[.37, -.34], [.32, -.18], [.24, -.02], [.14, .06], [.07, .08]], 20, 0, .09, 12), CAPL, .14).m(T(new THREE.BoxGeometry(.05, .03, .02), 0, .04, .15), '#55555c'); Cl.bake(F);
  for (const s of [-1, 1]) { const A = new Part(R.hip, s * .26, 1.36, 0); A.c(T(cap(.065, .36), 0, -.24), CLOAK, .1).c(T(sph(.062, 1, 1.2, 1), 0, -.5), GLOVE); A.bake(F); if (s < 0) R.armL = A.g; else R.armR = A.g; A.g.rotation.z = s * .1; }
  // the snuffer pole: a long iron rod with a crook and a bronze bell
  const Po = new Part(R.armR, 0, -.5, .02);
  Po.c(T(cyl(.018, .022, 2.3, 6), 0, .45), '#24222a').m(T(tor(.08, .012, 4, 12, Math.PI * 1.3).rotateZ(-.2), .07, 1.62), '#3a3840').m(T(tor(.05, .01, 4, 10, Math.PI * 1.2).rotateZ(Math.PI), -.05, 1.25), '#3a3840');
  if (!o.lantern) Po.m(T(new THREE.LatheGeometry([V(0, 0), V(.09, 0), V(.085, .02), V(.065, .08), V(.05, .15), V(.02, .17), V(0, .17)], 12).scale(head ? 1.5 : 1, head ? 1.5 : 1, head ? 1.5 : 1), .15, head ? 1.32 : 1.4), BRASS);
  Po.bake(F); R.pole = Po.g;
  // the marsh's Lantern Warden carries a lantern of pale glass on the crook instead of the bell: its light breaks shadows
  if (o.lantern) { R.lan = lantern(F, R.pole, 1.5, '#e4f2ff'); R.lan.g.position.set(.12, 1.42, 0); R.lan.glass.material.emissiveIntensity = 3.2; }
  const H = new Part(R.hip, 0, 1.5, 0);
  const hood = new THREE.SphereGeometry(.21, 18, 12, Math.PI / 2 + 1.05, Math.PI * 2 - 2.1, 0, 2.1); 
  H.c(T(sph(.17, 1, 1.1, 1), 0, .12, -.02), '#09090c', 0).c(T(hood.scale(1, 1.12, 1.05), 0, .13, -.01), CAPL, .12).c(T(new THREE.ConeGeometry(.08, .2, 10).rotateX(-1.1), 0, .33, -.15), CAPL, .1);
  H.c(T(sph(.13, .92, 1.25, .5, 16, 12), 0, .12, .085), MASK, .04);
  if (head) H.m(T(tor(.115, .012, 4, 16, Math.PI).rotateZ(0), 0, .2, .1), '#b08a3a').m(T(new THREE.OctahedronGeometry(.03), 0, .3, .13), '#b08a3a');
  for (const s of [-1, 1]) H.c(T(sph(.03, 1.5, .55, .5), s * .048, .155, .145), '#050506', 0);
  H.c(T(sph(.014, 1, 1.6, .6), 0, .1, .15), '#c8c0ad', .02);
  H.bake(F); R.head = H.g;
  F.R = R;
  // state: 'walk' | 'snuff' (k 0..1 raising the pole) | 'alert'
  F.animate = (fx, fz, sp, dt, mode = {}) => {
    R.t += dt; face(F, R, fx, fz, dt, mode.snuff ? 6 : 8);
    const step = rigWalk(R, dt, sp, { stride: .45, holdR: true });
    const raise = mode.snuff ?? 0, alert = mode.alert ? 1 : 0;
    R.armR.rotation.x += ((-1.05 * raise + (alert ? -.35 : 0) + Math.sin(R.ph) * .12 * R.amt) - R.armR.rotation.x) * Math.min(1, dt * 7);
    R.pole.rotation.x = -R.armR.rotation.x * (1 - raise * .55) - .05;
    R.head.rotation.x = -.15 * raise + .1 * alert + Math.sin(R.t * .7) * .03; R.head.rotation.y = mode.look ?? Math.sin(R.t * .35) * .18;
    R.hip.rotation.x += alert * .06;
    return step;
  };
  return F;
}

// ———————————— townsfolk ————————————
export function folkFigure(who) {
  seed = { mags: 31, hobb: 37, bram: 41, pip: 43, nell: 47, corin: 53 }[who]; const F = newFig({ scale: { mags: 1.3, hobb: 1.38, bram: 1.42, pip: 1.12, nell: 1.22, corin: 1.4 }[who], self: .1 }), R = { ph: 0, amt: 0, t: Math.random() * 9, yaw: 0 };
  R.hip = new THREE.Group(); F.body.add(R.hip);
  const SKIN = '#e2aa86', BOOT = '#3e2a1e';
  if (who === 'mags') {
    const DRESS = '#3c2e28', APRON = '#7a4a2a', GREY = '#9a9690';
    for (const s of [-1, 1]) { const L = new Part(R.hip, s * .07, .4, 0); L.c(T(sph(.075, 1, .7, 1.4), 0, -.35, .04), BOOT, .1); L.bake(F); if (s < 0) R.legL = L.g; else R.legR = L.g; }
    const Tq = new Part(R.hip);
    Tq.c(lathe([[.26, .1], [.24, .35], [.2, .62], [.175, .8], [.18, .95], [.13, 1.0], [.05, 1.02]], 16, 0, .02, 8), DRESS, .1);
    // the leather apron: a front panel and its bib, with tools in the pocket
    Tq.c(new THREE.LatheGeometry([V(.275, .16), V(.25, .4), V(.212, .64)], 10, -.95, 1.9), APRON, .14);
    Tq.c(T(new THREE.BoxGeometry(.2, .26, .02), 0, .78, .17), APRON, .12).c(T(new THREE.BoxGeometry(.16, .09, .02), 0, .5, .25), '#6a3e22', .1);
    for (const [x, c] of [[-.05, '#888890'], [0, '#6a6a72'], [.05, '#8a7040']]) Tq.m(T(cyl(.008, .008, .14, 4), x, .58, .255), c);
    Tq.c(T(tor(.19, .014, 4, 16).rotateX(Math.PI / 2), 0, .65), '#4a2c1a');
    Tq.bake(F);
    for (const s of [-1, 1]) { const A = new Part(R.hip, s * .2, .92, 0); A.c(T(cap(.05, .12), 0, -.1), DRESS).c(T(cap(.042, .14), 0, -.25), SKIN).c(T(sph(.055, 1, 1.2, 1), 0, -.37), '#6a4428'); A.bake(F); if (s < 0) R.armL = A.g; else R.armR = A.g; }
    // she holds a piece of rose glass up to the lamplight
    R.armL.rotation.set(-2.5, 0, -.25); const sh = glassMesh(F, new THREE.OctahedronGeometry(.07).scale(.7, 1, .35), '#ff6aa8', 1.8); sh.position.set(0, -.44, 0); R.armL.add(sh); R.shard = sh;
    const H = new Part(R.hip, 0, 1.02, 0);
    H.c(T(sph(.15, 1, 1.05, .96, 16, 12), 0, .14), SKIN, .03).c(T(sph(.16, 1.02, .85, 1), 0, .19, -.025), GREY, .12).c(T(sph(.07), 0, .2, -.16), GREY, .1).c(T(sph(.022, 1, .7, .8), 0, .12, .145), '#d08a6a', .02);
    for (const s of [-1, 1]) H.c(T(sph(.02, 1, 1.2, .6), s * .052, .145, .13), '#241812', 0);
    for (const s of [-1, 1]) H.m(T(tor(.04, .012, 6, 14), s * .055, .27, .1).rotateX(0), '#9a7838').m(T(cyl(.034, .034, .01, 12).rotateX(Math.PI / 2), s * .055, .27, .105), '#8ab0c0');
    H.c(T(tor(.15, .01, 4, 18, Math.PI).rotateX(Math.PI / 2 - .2), 0, .26, .0), '#3a2418');
    H.bake(F); R.head = H.g;
  } else if (who === 'bram') {   // the canal barge hand: oilskin coat, sou'wester, a long pole with a hooked lantern
    const COAT = '#3b4034', COAT2 = '#2e3229', HAT = '#454a3a', PANT = '#3a3028';
    for (const s of [-1, 1]) { const L = new Part(R.hip, s * .09, .56, 0); L.c(T(cap(.075, .26), 0, -.22), PANT).c(T(cyl(.085, .08, .22), 0, -.42), '#1e2020').c(T(sph(.09, 1, .7, 1.4), 0, -.51, .04), '#1a1c1c', .1); L.bake(F); if (s < 0) R.legL = L.g; else R.legR = L.g; }
    const Tq = new Part(R.hip);
    Tq.c(lathe([[.27, .28], [.25, .5], [.225, .75], [.22, .92], [.15, 1.0], [.06, 1.03]], 18, .35, .02, 6), COAT, .1);   // the oilskin, open a little at the front
    Tq.c(lathe([[.2, .35], [.19, .6], [.2, .9], [.14, .99]], 14), '#5a4636', .1);   // knitted jumper under it
    for (const y of [.5, .63, .76, .89]) Tq.c(T(sph(.018), .06, y, .228), '#1a1a18', 0);
    Tq.c(T(lathe([[.24, -.04], [.19, .02], [.13, .05]], 16, .5), 0, .97), COAT2, .1);   // collar
    Tq.bake(F);
    for (const s of [-1, 1]) { const A = new Part(R.hip, s * .235, .93, 0); A.c(T(cap(.064, .26), 0, -.18), COAT, .1).c(T(sph(.058, 1, 1.1, 1), 0, -.39), '#c89a7a'); A.bake(F); if (s < 0) R.armL = A.g; else R.armR = A.g; A.g.rotation.z = s * .1; }
    R.armR.rotation.set(-.55, 0, .12);
    const Po = new Part(R.armR, 0, -.4, .02); Po.c(T(cyl(.02, .024, 2.0, 6), 0, .45), '#5a3e26').m(T(tor(.06, .01, 4, 10, Math.PI * 1.2).rotateZ(-.3), .05, 1.48), '#3a3840'); Po.bake(F); R.pole = Po.g;
    R.lan = lantern(F, R.pole, .8, '#ffb466'); R.lan.g.position.set(.1, 1.28, 0);
    const H = new Part(R.hip, 0, 1.03, 0);
    H.c(T(sph(.155, 1, 1.04, .96, 16, 12), 0, .15), '#c89272', .05).c(T(sph(.13, 1.05, .85, .8), 0, .06, .06), '#8a8278', .14).c(T(sph(.03, 1, .8, .9), 0, .14, .155), '#b87a60', .03);
    for (const s of [-1, 1]) H.c(T(sph(.02, 1, 1.1, .6), s * .055, .18, .135), '#201410', 0).c(T(new THREE.BoxGeometry(.05, .014, .02).rotateZ(s * .2), s * .056, .215, .14), '#6a6258');
    H.c(T(sph(.17, 1, .55, 1), 0, .25, -.01), HAT, .12).c(T(new THREE.LatheGeometry([V(.15, 0), V(.27, -.06), V(.3, -.1)], 18).scale(1, 1, 1.1), 0, .22, -.03), HAT, .12);
    H.bake(F); R.head = H.g;
  } else if (who === 'pip') {   // the lantern apprentice: scarf, patched jacket, a crate of oil bottles
    const JK = '#6a6258', PATCH = '#a0503a', SCARF = '#8a5a3a', PANT = '#4a4038';
    for (const s of [-1, 1]) { const L = new Part(R.hip, s * .07, .5, 0); L.c(T(cap(.06, .24), 0, -.2), PANT).c(T(sph(.075, 1, .72, 1.4), 0, -.45, .03), '#4a3020', .1); L.bake(F); if (s < 0) R.legL = L.g; else R.legR = L.g; }
    const Tq = new Part(R.hip);
    Tq.c(lathe([[.15, .44], [.175, .48], [.168, .62], [.16, .78], [.162, .88], [.12, .93], [.05, .96]], 16), JK, .12);
    Tq.c(T(new THREE.BoxGeometry(.07, .07, .02).rotateZ(.2), .08, .7, .16), PATCH, .1).c(T(new THREE.BoxGeometry(.02, .5, .02).rotateZ(.7), 0, .72, .165), '#4a3020', .1);
    Tq.c(T(tor(.12, .045, 8, 16).rotateX(Math.PI / 2), 0, .93), SCARF, .2).c(T(new THREE.BoxGeometry(.07, .26, .03).rotateZ(.15), .06, .8, .15), SCARF, .2);
    for (const y of [.8, .7]) Tq.c(T(new THREE.BoxGeometry(.075, .02, .035).rotateZ(.15), .045 + (.8 - y) * .15, y, .168), '#c8a070', .1);
    Tq.c(T(new THREE.BoxGeometry(.13, .12, .06), -.17, .48, .06), '#6a4a2e', .1);   // satchel
    Tq.bake(F);
    for (const s of [-1, 1]) { const A = new Part(R.hip, s * .19, .87, 0); A.c(T(cap(.048, .2), 0, -.15), JK, .1).c(T(sph(.05, 1, 1.1, 1), 0, -.32), '#c09070'); A.bake(F); if (s < 0) R.armL = A.g; else R.armR = A.g; A.g.rotation.set(-.85, 0, s * -.25); }
    // the crate he carries, with three bottles of lamp oil
    const Cr = new Part(R.hip, 0, .56, .28); Cr.c(new THREE.BoxGeometry(.34, .14, .2), '#8a6038', .12).c(T(new THREE.BoxGeometry(.03, .18, .03), -.16, .12, 0), '#7a5430').c(T(new THREE.BoxGeometry(.03, .18, .03), .16, .12, 0), '#7a5430').c(T(new THREE.BoxGeometry(.32, .025, .025), 0, .2, 0), '#7a5430');
    Cr.bake(F); R.crate = Cr.g;
    for (const x of [-.09, 0, .09]) { const b = glassMesh(F, new THREE.CylinderGeometry(.03, .035, .13, 8), '#ffa040', .6); b.position.set(x, .1, 0); R.crate.add(b); }
    const H = new Part(R.hip, 0, .96, 0);
    H.c(T(sph(.15, 1, 1.04, .96, 16, 12), 0, .14), '#e8b896', .03).c(T(sph(.155, 1.04, .7, 1.02), 0, .21, -.02), '#4a2e1c', .16).c(T(sph(.09, 1.3, .4, .6), .03, .25, .09), '#4a2e1c', .16).c(T(sph(.02, 1, .7, .8), 0, .12, .145), '#d89a78', .02);
    for (const s of [-1, 1]) H.c(T(sph(.024, 1, 1.3, .6), s * .054, .15, .13), '#24160f', 0).c(T(sph(.006), s * .05 - .006, .165, .145), '#fff6e8', 0);
    H.bake(F); R.head = H.g;
  } else if (who === 'nell') {   // the lighthouse keeper's daughter: a knitted cap, a fisher's jumper, sea boots, and a shard of sea-blue lens
    const JUMP = '#2f4a52', SKIRT = '#2a2e3a', CAPC = '#7a2e2e';
    for (const s of [-1, 1]) { const L = new Part(R.hip, s * .08, .5, 0); L.c(T(cap(.07, .24), 0, -.2), '#2a2622').c(T(cyl(.085, .08, .26, 10), 0, -.4), '#1c2a2c', .08).c(T(sph(.085, 1, .7, 1.4), 0, -.5, .04), BOOT, .1); L.bake(F); if (s < 0) R.legL = L.g; else R.legR = L.g; }
    const Tq = new Part(R.hip);
    Tq.c(lathe([[.24, .34], [.22, .5], [.2, .62]], 16, 0, .02, 6), SKIRT, .1);   // an oilskin skirt
    Tq.c(lathe([[.2, .58], [.21, .72], [.2, .86], [.18, .94], [.12, .99], [.05, 1.02]], 16), JUMP, .12);
    for (const y of [.66, .74, .82]) Tq.c(T(tor(.205, .008, 4, 18).rotateX(Math.PI / 2), 0, y), '#3c5c64', .1);   // the jumper's cabled bands
    Tq.c(T(tor(.15, .03, 6, 16).rotateX(Math.PI / 2), 0, .96), '#c8b890', .15);   // a cream scarf
    Tq.bake(F);
    for (const s of [-1, 1]) { const A = new Part(R.hip, s * .2, .9, 0); A.c(T(cap(.05, .2), 0, -.13), JUMP, .1).c(T(sph(.05, 1, 1.1, 1), 0, -.31), SKIN); A.bake(F); if (s < 0) R.armL = A.g; else R.armR = A.g; A.g.rotation.z = s * .1; }
    R.armL.rotation.set(-2.5, 0, -.25); const sh = glassMesh(F, new THREE.OctahedronGeometry(.07).scale(.7, 1, .35), '#4ad0ff', 1.8); sh.position.set(0, -.4, 0); R.armL.add(sh); R.shard = sh;
    const H = new Part(R.hip, 0, 1.0, 0);
    H.c(T(sph(.15, 1, 1.04, .96, 16, 12), 0, .14), SKIN, .03).c(T(sph(.02, 1, .7, .8), 0, .12, .145), '#d89a78', .02);
    for (const s of [-1, 1]) H.c(T(sph(.022, 1, 1.2, .6), s * .052, .15, .13), '#241812', 0);
    for (const s of [-1, 1]) H.c(T(sph(.05, .8, 1.6, .8), s * .13, .06, -.04), '#b0602a', .12);   // red-brown braids
    H.c(T(sph(.162, 1.02, .62, 1.02), 0, .22, -.01), CAPC, .16).c(T(tor(.15, .02, 4, 16).rotateX(Math.PI / 2), 0, .2), '#5a2222', .1).c(T(sph(.045), 0, .34, -.01), '#c8b890', .2);
    H.bake(F); R.head = H.g;
  } else if (who === 'corin') {   // chapter three: Corin the lighthouse keeper, Nell's father: a pea coat, a peaked keeper's cap, a white beard, an oil can and the crowbar he came ashore for
    const COAT = '#232a3c', COAT2 = '#1a2030', PANT = '#2c2a2a', BRASS = '#b08a3a';
    for (const s of [-1, 1]) { const L = new Part(R.hip, s * .09, .56, 0); L.c(T(cap(.075, .24), 0, -.2), PANT).c(T(cyl(.088, .082, .28, 10), 0, -.42), '#1c1c1e', .08).c(T(sph(.09, 1, .7, 1.4), 0, -.52, .04), '#161616', .1); L.bake(F); if (s < 0) R.legL = L.g; else R.legR = L.g; }
    const Tq = new Part(R.hip);
    Tq.c(lathe([[.26, .36], [.25, .52], [.235, .74], [.23, .9], [.16, .99], [.06, 1.02]], 18, .3, .02, 6), COAT, .1);   // the pea coat, double-breasted
    Tq.c(lathe([[.2, .5], [.2, .7], [.2, .9], [.14, .98]], 14), '#c8c0b0', .1);   // a cream jumper under it
    for (const y of [.55, .67, .79]) for (const x of [-.07, .07]) Tq.m(T(sph(.02), x, y, .232), BRASS);
    Tq.c(T(lathe([[.25, -.05], [.2, .02], [.13, .05]], 16, .55), 0, .97), COAT2, .1);   // the turned-up collar
    Tq.c(T(tor(.24, .018, 5, 18).rotateX(Math.PI / 2), 0, .56), '#2a2420');
    Tq.bake(F);
    for (const s of [-1, 1]) { const A = new Part(R.hip, s * .24, .93, 0); A.c(T(cap(.065, .26), 0, -.18), COAT, .1).c(T(sph(.058, 1, 1.1, 1), 0, -.39), '#c8967a'); A.bake(F); if (s < 0) R.armL = A.g; else R.armR = A.g; A.g.rotation.z = s * .12; }
    // the oil can in his left hand, the crowbar in his right
    const Can = new Part(R.armL, 0, -.47, .02); Can.m(T(cyl(.07, .075, .16, 10), 0, -.06), '#5a6a5a').m(T(new THREE.ConeGeometry(.035, .1, 8), 0, .07), '#4a5a4a').m(T(cyl(.008, .008, .16, 4).rotateZ(.9), .07, .05), '#4a5a4a').m(T(tor(.05, .008, 4, 10, Math.PI), 0, .04), '#3a3a3a'); Can.bake(F);
    R.armR.rotation.set(-.3, 0, .15);
    const Bar = new Part(R.armR, 0, -.42, .03); Bar.m(T(cyl(.014, .014, .9, 6), 0, -.1), '#3a3c44').m(T(tor(.05, .014, 5, 10, Math.PI).rotateZ(Math.PI), -.05, -.55), '#3a3c44'); Bar.bake(F); R.bar = Bar.g;
    const H = new Part(R.hip, 0, 1.03, 0);
    H.c(T(sph(.155, 1, 1.04, .96, 16, 12), 0, .15), '#d0a084', .05).c(T(sph(.14, 1.05, .95, .8), 0, .04, .07), '#e6e2d8', .12).c(T(sph(.05, 1.6, .45, .6), 0, .11, .14), '#e6e2d8', .1).c(T(sph(.03, 1, .8, .9), 0, .15, .155), '#c07a62', .03);
    for (const s of [-1, 1]) H.c(T(sph(.02, 1, 1.1, .6), s * .055, .19, .135), '#201410', 0).c(T(new THREE.BoxGeometry(.055, .016, .02).rotateZ(s * -.15), s * .056, .225, .14), '#d8d4ca');
    // the peaked keeper's cap with its brass badge
    H.c(T(cyl(.15, .162, .13, 16), 0, .28, -.01), '#1a2030', .1).c(T(cyl(.158, .158, .02, 16), 0, .22, -.01), '#111', .05).c(T(new THREE.CylinderGeometry(.12, .12, .016, 14, 1, false, -Math.PI / 2 - .9, 1.8).scale(1, 1, .9), 0, .215, .06), '#111', .05);
    H.m(T(new THREE.OctahedronGeometry(.025).scale(1, 1, .4), 0, .29, .15), BRASS);
    H.bake(F); R.head = H.g;
  } else {   // Hobb
    const SHIRT = '#8a7a60', VEST = '#5a3a24', FLEECE = '#d6c6a4', PANT = '#4a3c2e', CAPC = '#6a5a48';
    for (const s of [-1, 1]) { const L = new Part(R.hip, s * .085, .56, 0); L.c(T(cap(.07, .3), 0, -.25), PANT).c(T(sph(.085, 1, .75, 1.45), 0, -.5, .04), BOOT, .1); L.bake(F); if (s < 0) R.legL = L.g; else R.legR = L.g; }
    const Tq = new Part(R.hip);
    Tq.c(lathe([[.17, .5], [.2, .56], [.205, .7], [.2, .86], [.19, .95], [.13, 1.0], [.05, 1.03]], 16), SHIRT, .1);
    Tq.c(lathe([[.21, .52], [.215, .7], [.21, .88], [.17, .97]], 16, .7), VEST, .14);
    Tq.c(T(lathe([[.24, -.04], [.2, .0], [.15, .05]], 16, .6), 0, .95), FLEECE, .2);
    for (const s of [-1, 1]) Tq.c(T(new THREE.BoxGeometry(.04, .42, .04), s * .1, .74, .19), FLEECE, .2);
    Tq.c(T(tor(.2, .02, 6, 18).rotateX(Math.PI / 2), 0, .6), '#3a2616').m(T(new THREE.BoxGeometry(.05, .045, .02), 0, .6, .205), '#7a6a50');
    // the rope coil over his shoulder, and the oil jug at his hip
    Tq.c(T(tor(.13, .025, 6, 18).rotateY(Math.PI / 2).rotateZ(-.5), -.1, .78, .02), '#a08a5a', .15);
    Tq.c(T(new THREE.LatheGeometry([V(0, 0), V(.07, 0), V(.08, .06), V(.06, .14), V(.03, .17), V(.032, .2), V(0, .2)], 10), -.23, .42, .02), '#8a5a38', .08);
    Tq.bake(F);
    for (const s of [-1, 1]) { const A = new Part(R.hip, s * .225, .93, 0); A.c(T(cap(.055, .24), 0, -.17), SHIRT).c(T(sph(.055, 1, 1.1, 1), 0, -.37), SKIN); A.bake(F); if (s < 0) R.armL = A.g; else R.armR = A.g; A.g.rotation.z = s * .08; }
    R.armR.rotation.set(-.75, 0, .05); R.lan = lantern(F, R.armR, 1.05, '#ffb466'); R.lan.g.position.set(0, -.55, .03);
    const H = new Part(R.hip, 0, 1.03, 0);
    H.c(T(sph(.155, 1, 1.04, .96, 16, 12), 0, .15), SKIN, .04).c(T(sph(.13, 1.05, .9, .8), 0, .07, .06), '#5a4636', .14).c(T(sph(.03, 1, .8, .9), 0, .15, .155), '#d08868', .03);
    for (const s of [-1, 1]) H.c(T(sph(.02, 1, 1.1, .6), s * .055, .18, .135), '#201410', 0);
    // flat cap
    H.c(T(sph(.168, 1.02, .45, 1.05), 0, .25, -.01), CAPC, .16).c(T(cyl(.12, .12, .018, 14).scale(1, 1, .7), 0, .24, .12), '#5a4a3a', .1);
    H.bake(F); R.head = H.g;
  }
  F.R = R;
  F.idle = (dt, look) => {   // breathing, and a glance toward Wick when he's close
    R.t += dt; R.hip.position.y = Math.sin(R.t * 1.8) * .006; R.legL.rotation.x = R.legR.rotation.x = 0;
    const want = look ?? 0; R.head.rotation.y += (want - R.head.rotation.y) * Math.min(1, dt * 3);
    if (R.shard) { R.armL.rotation.x = -2.5 + Math.sin(R.t * .8) * .08; R.shard.rotation.y = R.t * .7; R.shard.material.emissiveIntensity = 1.6 + Math.sin(R.t * 2.3) * .4; }
    if (R.lan) R.lan.g.rotation.x = -R.armR.rotation.x + Math.sin(R.t * 1.4) * .05;
  };
  return F;
}

// —— the underside: figures printed as an etching, ink with paper hatching that follows the light, and a paper edge ——
export function etchMat(clip, glow = false) {
  return new THREE.ShaderMaterial({
    uniforms: { uInk: { value: INK }, uPaper: { value: PAPER } }, side: THREE.DoubleSide, clipping: true, clippingPlanes: clip ? [clip] : [], vertexColors: true,
    vertexShader: `#include <clipping_planes_pars_vertex>
      varying vec3 vN, vW, vV; varying float vL;
      void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vec4 mvPosition = viewMatrix * w; vV = normalize(cameraPosition - w.xyz); vL = dot(color, vec3(.3,.55,.15)); gl_Position = projectionMatrix * mvPosition;
      #include <clipping_planes_vertex>
      }`,
    fragmentShader: `#include <clipping_planes_pars_fragment>
      varying vec3 vN, vW, vV; varying float vL; uniform vec3 uInk, uPaper;
      void main(){
        #include <clipping_planes_fragment>
        ${glow ? 'gl_FragColor = vec4(uPaper, 1.); return;' : ''}
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
        float rim = 1. - abs(dot(n, normalize(vV)));
        float sh = clamp(dot(n, normalize(vec3(.4, .8, .5))) * .5 + .5, 0., 1.) * (.45 + vL * 1.6);
        float line = abs(fract(vW.y * 46. + vW.x * 6.) - .5) * 2.;           // engraved lines
        float cross = abs(fract(vW.y * 46. - vW.x * 46. * .7) - .5) * 2.;
        float tone = sh;
        float on = (line < tone * 1.1 ? 1. : 0.);
        if (tone < .35) on *= step(.25, cross);
        if (rim > .72) on = 1.;
        gl_FragColor = vec4(mix(uInk, uPaper, on), 1.);
      }`,
  });
}
// swap a figure into and out of the etched underside
export function underSwap(F) {
  const glowM = etchMat(F.clip, true), m = etchMat(F.clip);
  F.saved = F.meshes.map(me => [me, me.material]);
  F.setUnder = on => { for (const [me, mat] of F.saved) me.material = on ? (me.userData.glow ? glowM : m) : mat; };
}
