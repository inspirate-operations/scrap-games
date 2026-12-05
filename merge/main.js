// Scrap Merge: drag two matching scrap bots together to build a bigger one. Your bots hold the wall on their own.
// ?demo starts with a board ready to chain into the giant; ?auto plays by itself; ?rec does both and hands control to shared/rec.js.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { track, offer, F } from '../shared/funnel.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const Q = new URLSearchParams(location.search);
const REC = Q.has('rec'), DEMO = REC || Q.has('demo');
let AUTO = REC || Q.has('auto');
let seed = +(Q.get('seed') || 5);
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const rr = (a, b) => a + (b - a) * rnd();
const TAU = Math.PI * 2;
const FONT = '"Saira Extra Condensed", Impact, sans-serif';
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const elastic = t => t >= 1 ? 1 : 1 - Math.pow(2, -9 * t) * Math.cos(t * 13);
const lerpA = (a, b, t) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * Math.min(1, t); };

// ---------------------------------------------------------------- renderer
const box = document.getElementById('game'), hud = document.getElementById('hud'), hx = hud.getContext('2d');
const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
box.insertBefore(renderer.domElement, hud);
let W = 360, H = 640, PR = 1;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(44, 9 / 16, .5, 160);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), .75, .45, 1.1)); composer.addPass(new OutputPass());
let vign = null;
function fit() {
  if (REC) { W = 540; H = 960; PR = 2; }
  else { H = innerHeight; W = Math.min(innerWidth, Math.round(H * 9 / 16)); PR = Math.min(devicePixelRatio || 1, 2); }
  box.style.width = W + 'px'; box.style.height = H + 'px';
  renderer.setPixelRatio(PR); renderer.setSize(W, H, false); composer.setPixelRatio(PR); composer.setSize(W, H);
  hud.width = W * PR; hud.height = H * PR; vign = null;
  camera.aspect = W / H; camera.updateProjectionMatrix();
}
addEventListener('resize', fit);

// ---------------------------------------------------------------- textures and helpers
function cvs(n, f) { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const groundTex = cvs(512, (g, n) => {
  g.fillStyle = '#2a2d31'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 9000; i++) { const v = 34 + rnd() * 34 | 0; g.fillStyle = `rgba(${v},${v + 2},${v + 5},${.2 + rnd() * .3})`; g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 3, 1 + rnd() * 3); }
  for (let i = 0; i < 16; i++) { const x = rnd() * n, y = rnd() * n, r = 20 + rnd() * 80, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(12,9,6,${.3 + rnd() * .3})`); gr.addColorStop(1, 'rgba(12,9,6,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  g.lineWidth = 1.2; g.strokeStyle = 'rgba(10,10,12,.7)';
  for (let i = 0; i < 10; i++) { let x = rnd() * n, y = rnd() * n; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += rr(-22, 22); y += rr(-22, 22); g.lineTo(x, y); } g.stroke(); }
  for (const p of [0, n / 2]) { g.fillStyle = 'rgba(6,7,8,.95)'; g.fillRect(p, 0, 3, n); g.fillRect(0, p, n, 3); g.fillStyle = 'rgba(120,125,130,.18)'; g.fillRect(p + 3, 0, 1, n); g.fillRect(0, p + 3, n, 1); }
});
groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(30, 30); groundTex.anisotropy = 8;
const panelTex = cvs(128, (g, n) => {
  g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 900; i++) { const v = 150 + rnd() * 105 | 0; g.fillStyle = `rgba(${v},${v},${v},.35)`; g.fillRect(rnd() * n, rnd() * n, 2, 2); }
  for (let i = 0; i < 9; i++) { g.strokeStyle = `rgba(40,40,40,${.5 - i * .05})`; g.lineWidth = 1; g.strokeRect(i + .5, i + .5, n - 1 - i * 2, n - 1 - i * 2); }
});
const blobTex = cvs(64, (g, n) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.5, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, n, n); });
const G = (geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { geo.rotateX(rx); geo.rotateY(ry); geo.rotateZ(rz); geo.translate(x, y, z); return geo; };
const B = (w, h, d, ...a) => G(new THREE.BoxGeometry(w, h, d), ...a);
const std = (c, m = .5, r = .5) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r, map: panelTex });
const glowM = (r, g, b, add) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), ...(add ? { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false } : {}) });
const dm = new THREE.Object3D(), M4 = new THREE.Matrix4();
function inst(geo, mat, n, colors) { const m = new THREE.InstancedMesh(geo, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; if (colors) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; }
const part = (geo, mat, par, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); par.add(m); return m; };
const grp = (par, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); return g; };
const bx3 = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r0, r1, h, n = 12) => new THREE.CylinderGeometry(r0, r1, h, n);

// ---------------------------------------------------------------- world
const BG = new THREE.Color(0x0b0d10);
scene.background = BG; scene.fog = new THREE.Fog(BG, 30, 52);
scene.add(new THREE.HemisphereLight(0xb4c6d6, 0x2c2219, 1.15));
const sun = new THREE.DirectionalLight(0xffe2c4, 2.0); sun.position.set(-5, 12, 8); scene.add(sun);
const fill = new THREE.DirectionalLight(0xbfd4ff, 1.3); fill.position.set(3, 10, 22); scene.add(fill);
scene.add(new THREE.Mesh(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: groundTex, roughness: .92, metalness: .1 })));
const COLS = 4, ROWS = 3, SP = 2.2, Z0 = 2.9, WALLZ = 1.0;
const pads = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) pads.push({ x: (c - (COLS - 1) / 2) * SP, z: Z0 + r * SP, bot: null });
const padMesh = inst(mergeGeometries([B(2.05, .16, 2.05, 0, .08), B(1.7, .04, 1.7, 0, .17)]), std(0x30353c, .7, .45), 12);
const padGlow = inst(mergeGeometries([B(2.12, .03, .06, 0, .18, 1.04), B(2.12, .03, .06, 0, .18, -1.04), B(.06, .03, 2.12, 1.04, .18), B(.06, .03, 2.12, -1.04, .18)]), new THREE.MeshBasicMaterial({ color: 0xffffff }), 12, true);
pads.forEach((p, i) => { M4.makeTranslation(p.x, 0, p.z); padMesh.setMatrixAt(i, M4); padGlow.setMatrixAt(i, M4); });
// the wall the bots defend
const wall = grp(scene, 0, 0, WALLZ);
for (let k = 0; k < 6; k++) {
  const x = (k - 2.5) * 1.62;
  part(bx3(1.5, .9, .7), std(0x8a8d90, .2, .85), wall, x, .45, 0);
  part(bx3(1.52, .16, .72), std(0xffb020, .3, .6), wall, x, .74, 0);
  for (let s = 0; s < 3; s++) part(bx3(.18, .12, .74), std(0x15171a, .3, .6), wall, x - .45 + s * .45, .74, 0, 0, 0, .5);
}
const wallLight = part(bx3(9.8, .05, .08), glowM(4, 1.2, .3), wall, 0, .05, -.4);
// lane edges and scrap
{
  const piles = inst(new THREE.DodecahedronGeometry(1, 0), std(0xffffff, .4, .8), 120, true);
  for (let i = 0; i < 120; i++) { const s = rnd() < .5 ? -1 : 1, x = s * rr(6.2, 22), z = rr(-40, 12); dm.position.set(x, rr(-.2, .1), z); dm.rotation.set(rr(0, 1), rr(0, TAU), rr(0, 1)); dm.scale.set(rr(.6, 2), rr(.3, .9), rr(.6, 2)); dm.updateMatrix(); piles.setMatrixAt(i, dm.matrix); const c = [[.32, .22, .16], [.24, .25, .27], [.4, .3, .2]][i % 3]; piles.instanceColor.setXYZ(i, ...c); }
  const lamps = inst(B(.08, .04, 1.4, 0, .03), glowM(1.4, .7, .2), 40);
  for (let i = 0; i < 40; i++) { M4.makeTranslation((i % 2 ? 1 : -1) * 5.4, 0, -40 + (i >> 1) * 2.6); lamps.setMatrixAt(i, M4); }
}

// ---------------------------------------------------------------- bot tiers
const TIERS = [
  { name: 'SCRAP BOT', s: .62, body: 0x8a5a3a, trim: 0x553624, eye: [4, 1, .3], rate: 1.3, shot: [5, 2.4, .7] },
  { name: 'BOLT BOT', s: .74, body: 0x7c858e, trim: 0xff7a1a, eye: [4, 1.2, .3], rate: 1.5, shot: [5, 2.6, .8] },
  { name: 'CRUSHER', s: .86, body: 0xc06a2a, trim: 0x2a2e34, eye: [4, 2, .3], rate: 1.6, shot: [5, 2.2, .5] },
  { name: 'SENTINEL', s: 1.0, body: 0x5d7288, trim: 0xe8e8e8, eye: [.6, 3, 4], rate: 1.8, shot: [1.2, 3, 5] },
  { name: 'WARDEN', s: 1.14, body: 0x2f3a46, trim: 0x2fd0ff, eye: [.6, 3.4, 4.4], rate: 2, shot: [.8, 3.6, 5] },
  { name: 'TITAN', s: 1.4, body: 0x3a2c2c, trim: 0xff3a2a, eye: [5, .8, .4], rate: 2.1, shot: [5, 1.2, .5] },
  { name: 'COLOSSUS', s: 1.7, body: 0xdfe3e8, trim: 0x2a5cff, eye: [.8, 2.6, 5], rate: 2.2, shot: [1.2, 2.4, 6] },
  { name: 'OMEGA', s: 2.25, body: 0x1d1d22, trim: 0xffc22a, eye: [2.6, 1.8, .45], rate: 2.6, shot: [6, 4, 1] },
];
const DMG = t => 3 * Math.pow(2.35, t - 1);
const dark = std(0x1b1e22, .6, .5), steel = std(0x7b848e, .7, .4);
function buildBot(t) {
  const T = TIERS[t - 1], g = new THREE.Group(), root = grp(g), body = std(T.body, .55, .45), trim = std(T.trim, .4, .4), eye = glowM(...T.eye);
  root.scale.setScalar(T.s);
  const legs = [], o = { g, root, t, legs, tip: null, guns: [] };
  // legs
  if (t <= 2) for (const s of [-1, 1]) { legs.push(part(bx3(.24, .4, .28), dark, root, s * .24, .2, 0)); part(bx3(.32, .1, .4), body, root, s * .24, .05, .05); }
  else for (const s of [-1, 1]) {
    const L = grp(root, s * (.26 + t * .015), .92, 0); legs.push(L);
    part(bx3(.28, .5, .32), steel, L, 0, -.2, 0); part(bx3(.32, .5, .38), body, L, 0, -.62, 0); part(bx3(.26, .26, .1), trim, L, 0, -.55, .21, -.15);
    part(bx3(.38, .14, .56), dark, L, 0, -.86, .08);
    if (t >= 6) part(bx3(.1, .3, .4), trim, L, s * .2, -.6, 0);
  }
  const hip = t <= 2 ? .42 : .95;
  // torso
  const tw = t <= 2 ? .78 : .9 + t * .03, th = t <= 2 ? .56 : .66;
  const torso = grp(root, 0, hip, 0); o.torso = torso;
  part(bx3(tw, th, .62), body, torso, 0, th / 2, 0);
  part(bx3(tw * .7, .14, .66), trim, torso, 0, th * .62, .01);
  part(bx3(.14, .14, .04), eye, torso, 0, th * .35, .32);
  // head
  const head = grp(torso, 0, th + .16, .02);
  part(bx3(t <= 2 ? .46 : .38, .3, .4), t >= 5 ? steel : body, head);
  part(bx3(.32, .07, .05), eye, head, 0, .02, .21);
  if (t === 1) part(bx3(.04, .3, .04), steel, head, .12, .28, 0);
  if (t >= 5) part(bx3(.05, .2, .36), trim, head, 0, .22, -.02, -.35);
  if (t >= 6) for (const s of [-1, 1]) part(bx3(.05, .34, .06), trim, head, s * .16, .26, .08, -.3, 0, s * -.5);
  // back
  if (t >= 3) part(bx3(tw * .75, th * .9, .32), steel, torso, 0, th * .55, -.45);
  if (t >= 5) for (const s of [-1, 1]) { part(cyl(.1, .14, .3), dark, torso, s * .2, .1, -.62); part(cyl(.08, .01, .4, 8), glowM(4, 1.6, .5, true), torso, s * .2, -.15, -.62); }
  if (t >= 7) for (const s of [-1, 1]) { const w = grp(torso, s * .3, th * .9, -.55); w.rotation.set(-.35, s * -.35, s * -.5); part(bx3(.12, 1.4 + (t - 7) * .4, .36), trim, w, 0, .6, 0); part(bx3(.06, 1.2, .08), eye, w, s * .07, .5, .16); part(bx3(.1, .9, .3), body, w, s * .1, .4, -.15); }
  if (t === 8) { const halo = part(new THREE.TorusGeometry(.55, .04, 6, 40), glowM(2.2, 1.5, .4), torso, 0, th + .55, -.3); o.halo = halo; }
  // shoulders and arms
  for (const s of [-1, 1]) {
    const sh = grp(torso, s * (tw / 2 + .12), th * .82, 0);
    if (t >= 2) part(bx3(.34 + t * .02, .26, .44), t >= 3 ? trim : body, sh, s * .04, .06, 0, 0, 0, s * -.15);
    const right = s > 0;
    if (t === 1) part(bx3(.12, .38, .14), dark, sh, 0, -.25, .05, .4);
    else if (t === 3 || (t === 2 && !right)) { part(bx3(.2, .4, .22), steel, sh, 0, -.25, 0); part(bx3(.34, .32, .36), t === 3 ? trim : dark, sh, 0, -.58, .1); }
    else {
      part(bx3(.2, .38, .24), steel, sh, 0, -.22, 0);
      const gun = grp(sh, 0, -.4, .12); o.guns.push(gun);
      const len = .55 + t * .06, w = .2 + t * .02;
      part(bx3(w, w, len), dark, gun, 0, 0, len / 2 - .1); part(bx3(w * 1.05, w * .4, len * .6), trim, gun, 0, w * .6, len * .3);
      const bar = part(G(cyl(.05 + t * .006, .05 + t * .006, .4, 10), 0, 0, 0, Math.PI / 2), steel, gun, 0, 0, len + .05);
      if (!o.tip || right) o.tip = grp(gun, 0, 0, len + .3);
    }
    if (t >= 4 && t !== 5) { const c = grp(torso, s * (tw * .32), th + .22, -.25); part(bx3(.22, .22, .5), dark, c, 0, 0, .1); part(bx3(.1, .1, .3), eye, c, 0, 0, .38); }
  }
  if (!o.tip) o.tip = grp(torso, 0, th * .5, .5);
  part(new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0, map: blobTex, transparent: true, opacity: .55, depthWrite: false }), g, 0, .2, 0);
  scene.add(g);
  return o;
}

// ---------------------------------------------------------------- enemies
const MAXE = 400;
const ex = new Float32Array(MAXE), ez = new Float32Array(MAXE), ehp = new Float32Array(MAXE), efl = new Float32Array(MAXE), eph = new Float32Array(MAXE), esp = new Float32Array(MAXE), ekz = new Float32Array(MAXE), et = new Uint8Array(MAXE), ealive = new Uint8Array(MAXE);
const ET = [
  { hp: 1, sp: 1.9, sc: .78, r: .42, col: [.62, .34, .18], dps: 4, coin: 1 },
  { hp: .6, sp: 3.1, sc: .6, r: .33, col: [.42, .5, .56], dps: 3, coin: 1 },
  { hp: 7, sp: 1.25, sc: 1.55, r: .84, col: [.36, .3, .22], dps: 12, coin: 6 },
  { hp: 60, sp: 1, sc: 3.4, r: 1.7, col: [.26, .25, .28], dps: 30, coin: 60 },
];
const botGeo = mergeGeometries([
  B(.78, .58, .66, 0, .68), B(.62, .12, .52, 0, .99), B(.46, .3, .42, 0, 1.17, .04),
  B(.18, .42, .2, -.22, .21), B(.18, .42, .2, .22, .21), B(.24, .08, .32, -.22, .04, .05), B(.24, .08, .32, .22, .04, .05),
  B(.14, .46, .16, -.5, .62, .12, .5), B(.14, .46, .16, .5, .62, .12, .5), B(.48, .38, .22, 0, .72, -.42), B(.04, .32, .04, .14, 1.45, -.05),
]);
const ebody = inst(botGeo, std(0xffffff, .55, .55), MAXE, true);
const eeye = inst(mergeGeometries([B(.34, .07, .04, 0, 1.2, .26), B(.1, .1, .03, 0, .74, .34)]), glowM(4.5, .7, .25), MAXE); eeye.instanceMatrix = ebody.instanceMatrix;
const eshad = inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0, map: blobTex, transparent: true, opacity: .55, depthWrite: false }), MAXE);

// ---------------------------------------------------------------- effects pools
const MAXB = 200, bx = new Float32Array(MAXB), by = new Float32Array(MAXB), bz = new Float32Array(MAXB), bvx = new Float32Array(MAXB), bvy = new Float32Array(MAXB), bvz = new Float32Array(MAXB), bl = new Float32Array(MAXB), bd = new Float32Array(MAXB), bs = new Float32Array(MAXB), bt = new Uint8Array(MAXB);
const bmesh = inst(B(.14, .14, .8), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAXB, true);
const MAXS = 1800, sx = new Float32Array(MAXS), sy = new Float32Array(MAXS), sz = new Float32Array(MAXS), svx = new Float32Array(MAXS), svy = new Float32Array(MAXS), svz = new Float32Array(MAXS), sl = new Float32Array(MAXS), sl0 = new Float32Array(MAXS), sc = new Float32Array(MAXS * 3);
const smesh = inst(new THREE.BoxGeometry(.07, .07, 1), glowM(1, 1, 1, true), MAXS, true); let sHead = 0;
const MAXD = 400, dx_ = new Float32Array(MAXD), dy = new Float32Array(MAXD), dz = new Float32Array(MAXD), dvx = new Float32Array(MAXD), dvy = new Float32Array(MAXD), dvz = new Float32Array(MAXD), dl = new Float32Array(MAXD), ds = new Float32Array(MAXD), dr = new Float32Array(MAXD), dc = new Float32Array(MAXD * 3);
const dmesh = inst(new THREE.TetrahedronGeometry(.5, 0), std(0xffffff, .6, .55), MAXD, true); let dHead = 0;
const MAXF = 60, fx = new Float32Array(MAXF), fz = new Float32Array(MAXF), fr = new Float32Array(MAXF), fl = new Float32Array(MAXF), fl0 = new Float32Array(MAXF), fc = new Float32Array(MAXF * 3);
const fmesh = inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, map: blobTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), MAXF, true); let fHead = 0;
const MAXQ = 64, qpos = new Float32Array(MAXQ * 18), qcol = new Float32Array(MAXQ * 18);
const qgeo = new THREE.BufferGeometry(); qgeo.setAttribute('position', new THREE.BufferAttribute(qpos, 3).setUsage(THREE.DynamicDrawUsage)); qgeo.setAttribute('color', new THREE.BufferAttribute(qcol, 3).setUsage(THREE.DynamicDrawUsage));
const qmesh = new THREE.Mesh(qgeo, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide })); qmesh.frustumCulled = false; scene.add(qmesh);
const beams = [];
const rings = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); m.visible = false; scene.add(m); return { m, t: 0, life: 0, r: 0 }; });
const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 30, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, map: cvs(64, (g, n) => { const gr = g.createLinearGradient(0, 0, n, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, n, n); }) }));
pillar.visible = false; scene.add(pillar); let pillarT = 0;

// ---------------------------------------------------------------- game state
let T = 0, wave = 1, waveLeft = 0, waveT = 0, spawnT = 0, between = 2, coins = 30, buys = 0, baseHp = 100, shake = 0, slow = 1, state = DEMO ? 'play' : 'title', uiT = 0, bossOn = false;
let drag = null, banner = null, best = 1, kills = 0;
const texts = [], fing = { on: false, x: 0, y: 0, down: 0 };
const cost = () => Math.round(10 * Math.pow(1.13, buys));
const camBase = new THREE.Vector3(0, 25, 21.5), camLook = new THREE.Vector3(0, 0, -2.6), camF = { x: 0, z: 0, k: 0, hold: 0 };

function place(t, i, pop = true) {
  const p = pads[i]; const o = buildBot(t); o.pad = i; o.cd = rr(0, .5); o.pop = pop ? 0 : 1; o.aim = Math.PI; o.recoil = 0; o.x = p.x; o.z = p.z; o.y = 0;
  o.g.position.set(p.x, .2, p.z); p.bot = o; best = Math.max(best, t); return o;
}
function removeBot(o) { scene.remove(o.g); o.g.traverse(m => { if (m.geometry) m.geometry.dispose(); }); if (pads[o.pad].bot === o) pads[o.pad].bot = null; }
function buy() {
  const c = cost(); if (coins < c) return false; const free = pads.findIndex(p => !p.bot); if (free < 0) return false;
  coins -= c; buys++; place(1, free); sfx.buy(); burst(pads[free].x, .6, pads[free].z, 14, [3, 2, .8], 5); return true;
}
function merge(a, b) {
  const t = a.t + 1, i = b.pad, p = pads[i];
  removeBot(a); removeBot(b);
  const o = place(t, i); o.pop = 0;
  const big = t >= 6, col = TIERS[t - 1].eye;
  burst(p.x, 1, p.z, 30 + t * 8, col, 6 + t);
  for (let k = 0; k < 6 + t * 2; k++) debris(p.x, 1, p.z, [.5, .5, .55], .6, 4 + t);
  ring(p.x, p.z, 2 + t * .6, .5, col); flash(p.x, p.z, 2 + t * .5, col, .45);
  pillar.position.set(p.x, 15, p.z); pillar.material.color.setRGB(...col).multiplyScalar(t === 8 ? .3 : .6); pillarT = .55; pillar.scale.set(.35 + t * .08, 1, .35 + t * .08);
  shake += .15 + t * .06; sfx.merge(t);
  const isNew = !seen.has(t); seen.add(t);
  if (!DEMO && t >= 3) track('tier_' + t);
  if (!DEMO && t === 6 && isNew) setTimeout(() => offer('titan', { pause: true }), 3200);
  banner = { t: 0, tier: t, fresh: isNew };
  if (t >= 7) slowmo(t === 8 ? 1.4 : .7);
  if (t >= 6) { camF.x = p.x; camF.z = p.z; camF.hold = t === 8 ? 2.2 : 1.1; }
  if (t === 8) omegaStomp(o);
}
const seen = new Set([1]);
function slowmo(d) { slow = .25; slowT = d; }
let slowT = 0;
function omegaStomp(o) {
  for (let i = 0; i < MAXE; i++) if (ealive[i]) { ekz[i] -= 10; hurtE(i, 1e9, 6); }
  ring(o.x, o.z, 30, 1.1, [2.4, 1.6, .4]); flash(o.x, o.z, 9, [3, 2, .5], .6); shake += 1.6; if (DEMO) finale = 1.6;
}

// ---------------------------------------------------------------- waves
function spawnE(type) {
  for (let i = 0; i < MAXE; i++) if (!ealive[i]) {
    ealive[i] = 1; et[i] = type; ex[i] = rr(-3.9, 3.9); ez[i] = rr(-38, -32); ehp[i] = ET[type].hp * 6 * Math.pow(1.28, wave - 1) * (DEMO ? 5 : 1); efl[i] = 0; eph[i] = rnd() * TAU; esp[i] = rr(.85, 1.15); ekz[i] = 0; return i;
  }
  return -1;
}
function waveStep(dt) {
  if (between > 0) { between -= dt; if (between <= 0) { waveLeft = DEMO ? 400 : 10 + wave * 4; bossOn = wave % 5 === 0; if (bossOn) spawnE(3); banner = banner || null; waveFlash = 1.5; } return; }
  spawnT -= dt;
  if (waveLeft > 0 && spawnT <= 0) { spawnT = DEMO ? .07 : Math.max(.12, .55 - wave * .03); waveLeft--; const r = rnd(); spawnE(wave > 2 && r > .9 ? 2 : wave > 1 && r < .25 ? 1 : 0); }
  if (waveLeft <= 0 && !ealive.some(a => a)) { wave++; between = 2.2; }
}
let waveFlash = 0;
function hurtE(i, d, fly = 0) {
  if (!ealive[i]) return; ehp[i] -= d; efl[i] = 1;
  if (ehp[i] <= 0) {
    const ty = ET[et[i]]; ealive[i] = 0; kills++; const c = Math.round(ty.coin * (1 + wave * .25)); coins += c;
    if (et[i] >= 2 && texts.length < 10) texts.push({ x: ex[i], y: 1.4 * ty.sc, z: ez[i], v: '+' + c, t: 0, col: '#ffd24a' });
    burst(ex[i], .7 * ty.sc, ez[i], et[i] >= 2 ? 26 : 8, [5, 2.4, .7], 7 + fly);
    for (let k = 0; k < (et[i] >= 2 ? 10 : 3); k++) debris(ex[i], .6 * ty.sc, ez[i], ty.col, ty.sc, 6 + fly);
    if (!fly) flash(ex[i], ez[i], 1.5 * ty.sc, [5, 2.4, .7], .3); sfx.boom(et[i] >= 2 ? 1.6 : .6);
    if (et[i] === 3) { shake += 1; bossOn = false; }
  }
}

// ---------------------------------------------------------------- simulation
function nearestE(x, z) { let b = 1e9, bi = -1; for (let i = 0; i < MAXE; i++) if (ealive[i] && ez[i] > -17) { const d = (ex[i] - x) ** 2 + (ez[i] - z) ** 2; if (d < b) { b = d; bi = i; } } return bi; }
const tmpV = new THREE.Vector3();
function step(rdt) {
  uiT += rdt;
  if (state !== 'play' || F.open) return;
  if (slowT > 0) { slowT -= rdt; if (slowT <= 0) slow = 1; }
  const dt = rdt * slow; T += dt;
  if (!DEMO) for (const s of [30, 60, 120, 300]) if (T >= s) track('play_' + s + 's');
  if (finale > 0 && (finale -= dt) <= 0) { const b = spawnE(3); if (b >= 0) { ez[b] = -24; ex[b] = 0; ehp[b] *= 3; } for (let k = 0; k < 70; k++) { const i = spawnE(rnd() < .15 ? 2 : 0); if (i >= 0) ez[i] = rr(-30, -14); } bossOn = true; waveFlash = 1.5; }
  waveStep(dt); waveFlash = Math.max(0, waveFlash - rdt);
  // enemies walk to the wall and hit it
  for (let i = 0; i < MAXE; i++) {
    if (!ealive[i]) continue; const ty = ET[et[i]];
    const stopZ = WALLZ - .5 - ty.r;
    if (ez[i] < stopZ) { ez[i] = Math.min(stopZ, ez[i] + (ty.sp * esp[i] * (efl[i] > .5 ? .4 : 1) + ekz[i]) * dt); eph[i] += dt * ty.sp * 3; }
    else { baseHp -= ty.dps * dt * .25; eph[i] += dt * 6; wallHit = .3; }
    ekz[i] *= Math.exp(-dt * 6);
    for (let j = i + 1; j < MAXE; j++) { if (!ealive[j]) continue; const ax = ex[i] - ex[j], az = ez[i] - ez[j], R = ty.r + ET[et[j]].r, d2 = ax * ax + az * az; if (d2 < R * R && d2 > 1e-6) { const d = Math.sqrt(d2), p = (R - d) * .5 / d; ex[i] += ax * p; ez[i] += az * p * .3; ex[j] -= ax * p; ez[j] -= az * p * .3; } }
    ex[i] = Math.max(-4.4, Math.min(4.4, ex[i]));
    efl[i] = Math.max(0, efl[i] - dt * 7);
  }
  wallHit = Math.max(0, wallHit - dt);
  if (baseHp <= 0 && !DEMO) { state = 'dead'; uiT = 0; banner = null; pillarT = 0; track('game_over', { secs: Math.round(T), wave, best }, false); setTimeout(() => offer('dead'), 1100); }
  if (DEMO) baseHp = Math.max(baseHp, 40);
  // bots aim and fire
  for (const p of pads) {
    const o = p.bot; if (!o || o === drag?.bot) continue;
    o.pop = Math.min(1, o.pop + rdt * 2.2); o.recoil *= Math.exp(-dt * 14);
    const tg = nearestE(o.x, o.z);
    if (tg >= 0) o.aim = lerpA(o.aim, Math.atan2(ex[tg] - o.x, ez[tg] - o.z), dt * 10);
    o.cd -= dt;
    if (tg >= 0 && o.cd <= 0 && o.pop > .6) { o.cd = 1 / TIERS[o.t - 1].rate; fire(o, tg); }
  }
  // bullets
  for (let b = 0; b < MAXB; b++) {
    if (bl[b] <= 0) continue;
    bx[b] += bvx[b] * dt; by[b] += bvy[b] * dt; bz[b] += bvz[b] * dt; bl[b] -= dt;
    for (let i = 0; i < MAXE; i++) { if (!ealive[i]) continue; const R = ET[et[i]].r + .25 * bs[b], ddx = ex[i] - bx[b], ddz = ez[i] - bz[b]; if (ddx * ddx + ddz * ddz < R * R) { const c = TIERS[bt[b] - 1].shot; burst(bx[b], by[b], bz[b], 3 + bt[b], c, 5); if (bt[b] >= 3) { splash(bx[b], bz[b], .6 + bt[b] * .15, bd[b] * .5, c); } hurtE(i, bd[b]); ekz[i] -= .6 * bs[b]; bl[b] = 0; break; } }
  }
  fxStep(dt);
  if (AUTO) autoPlay(rdt);
  shake *= Math.exp(-rdt * 6);
  const s = shake * .4;
  camF.hold -= rdt; camF.k += ((camF.hold > 0 ? 1 : 0) - camF.k) * Math.min(1, rdt * (camF.hold > 0 ? 5 : 2.5)); const k = ease(camF.k) * .55;
  camera.position.set(camBase.x + (camF.x - camBase.x) * k + rr(-s, s), camBase.y + (9 - camBase.y) * k + rr(-s, s), camBase.z + (camF.z + 9 - camBase.z) * k);
  camera.lookAt(camLook.x + (camF.x - camLook.x) * k + rr(-s, s) * .3, camLook.y + 2 * k, camLook.z + (camF.z - 3 - camLook.z) * k);
}
let wallHit = 0, finale = 0;
function fire(o, tg) {
  const T_ = TIERS[o.t - 1]; o.recoil = 1; o.tip.getWorldPosition(tmpV);
  const tx = ex[tg], tz = ez[tg], ty_ = .6 * ET[et[tg]].sc;
  if (o.t >= 5) {
    beams.push({ a: [tmpV.x, tmpV.y, tmpV.z], b: [tx, ty_, tz], life: .16, max: .16, w: .09 + o.t * .03, c: T_.shot });
    burst(tx, ty_, tz, 6 + o.t, T_.shot, 6); flash(tx, tz, 1 + o.t * .2, T_.shot, .2);
    hurtE(tg, DMG(o.t)); splash(tx, tz, o.t >= 7 ? 2.6 : 1.3, DMG(o.t) * .5, T_.shot); sfx.laser(o.t);
    if (o.t >= 7) shake += .06;
  } else {
    for (let b = 0; b < MAXB; b++) if (bl[b] <= 0) { const dx = tx - tmpV.x, dz = tz - tmpV.z, d = Math.hypot(dx, dz) || 1, v = 26; bx[b] = tmpV.x; by[b] = tmpV.y; bz[b] = tmpV.z; bvx[b] = dx / d * v; bvz[b] = dz / d * v; bvy[b] = (ty_ - tmpV.y) / (d / v); bl[b] = 2; bd[b] = DMG(o.t); bs[b] = .8 + o.t * .2; bt[b] = o.t; break; }
    sfx.shot(o.t);
  }
  burst(tmpV.x, tmpV.y, tmpV.z, 3, T_.shot, 4);
}
function splash(x, z, r, d, c) { for (let i = 0; i < MAXE; i++) if (ealive[i]) { const dd = (ex[i] - x) ** 2 + (ez[i] - z) ** 2; if (dd < r * r) { hurtE(i, d); ekz[i] -= 2; } } if (r > 2) { flash(x, z, r, c, .3); ring(x, z, r, .3, c); } }
function burst(x, y, z, n, c, sp) {
  for (let k = 0; k < n; k++) {
    const i = sHead = (sHead + 1) % MAXS, a = rnd() * TAU, u = rr(-.2, 1), v = rr(.3, 1) * sp;
    sx[i] = x; sy[i] = y; sz[i] = z; svx[i] = Math.cos(a) * v * Math.sqrt(1 - u * u); svz[i] = Math.sin(a) * v * Math.sqrt(1 - u * u); svy[i] = u * v + 2;
    sl[i] = sl0[i] = rr(.2, .5); const w = rr(.6, 1.2); sc[i * 3] = c[0] * w; sc[i * 3 + 1] = c[1] * w; sc[i * 3 + 2] = c[2] * w;
  }
}
function debris(x, y, z, c, s, sp) {
  const i = dHead = (dHead + 1) % MAXD, a = rnd() * TAU, v = rr(.4, 1) * sp;
  dx_[i] = x; dy[i] = y; dz[i] = z; dvx[i] = Math.cos(a) * v; dvz[i] = Math.sin(a) * v; dvy[i] = rr(4, 9); dl[i] = rr(.9, 1.6); ds[i] = rr(.12, .3) * s; dr[i] = rnd() * TAU;
  const w = rr(.6, 1.1); dc[i * 3] = c[0] * w; dc[i * 3 + 1] = c[1] * w; dc[i * 3 + 2] = c[2] * w;
}
function flash(x, z, r, c, life) { const i = fHead = (fHead + 1) % MAXF; fx[i] = x; fz[i] = z; fr[i] = r; fl[i] = fl0[i] = life; fc.set(c, i * 3); }
function ring(x, z, r, life, c = [1.2, 2.6, 4]) { const g = rings.find(q => q.t <= 0) || rings[0]; g.m.position.set(x, .25, z); g.r = r; g.t = g.life = life; g.m.material.color.setRGB(...c); }
function fxStep(dt) {
  for (let i = 0; i < MAXS; i++) { if (sl[i] <= 0) continue; sl[i] -= dt; svy[i] -= 22 * dt; sx[i] += svx[i] * dt; sy[i] += svy[i] * dt; sz[i] += svz[i] * dt; if (sy[i] < .05) { sy[i] = .05; svy[i] *= -.4; svx[i] *= .6; svz[i] *= .6; } }
  for (let i = 0; i < MAXD; i++) { if (dl[i] <= 0) continue; dl[i] -= dt; dvy[i] -= 24 * dt; dx_[i] += dvx[i] * dt; dy[i] += dvy[i] * dt; dz[i] += dvz[i] * dt; dr[i] += dt * 9; if (dy[i] < ds[i] * .4) { dy[i] = ds[i] * .4; dvy[i] *= -.35; dvx[i] *= .7; dvz[i] *= .7; } }
  for (let i = 0; i < MAXF; i++) if (fl[i] > 0) fl[i] -= dt;
  for (let k = beams.length - 1; k >= 0; k--) if ((beams[k].life -= dt) <= 0) beams.splice(k, 1);
  for (const g of rings) if (g.t > 0) g.t -= dt;
  for (let k = texts.length - 1; k >= 0; k--) if ((texts[k].t += dt) > .9) texts.splice(k, 1);
  if (pillarT > 0) pillarT -= dt;
  if (banner && (banner.t += dt / Math.max(slow, .25) * slow) > 1.6) banner = null;
}

// ---------------------------------------------------------------- auto play (and the scripted ad demo)
let plan = [], planT = .6;
function pairs() { const by = {}; for (const p of pads) if (p.bot) (by[p.bot.t] = by[p.bot.t] || []).push(p.bot); const cen = o => Math.abs(o.x) + Math.abs(o.z - (Z0 + SP)) * .9 + o.pad * .001;
  for (let t = 1; t < 8; t++) if (by[t] && by[t].length >= 2) { const [a, b] = by[t].sort((p, q) => cen(q) - cen(p)); return [a, b]; } return null; }
function autoPlay(dt) {
  if (drag && drag.auto) {
    const d = drag; d.t += dt; const a = pads[d.from], b = pads[d.to];
    if (d.t < .3) { const k = ease(d.t / .3); moveFinger(lerpS(d.fx, scr(a.x, 1, a.z)[0], k), lerpS(d.fy, scr(a.x, 1, a.z)[1], k)); fing.down = 0; }
    else if (d.t < .78) { const k = ease((d.t - .3) / .48); fing.down = 1; d.bot.x = a.x + (b.x - a.x) * k; d.bot.z = a.z + (b.z - a.z) * k; d.bot.y = 1.1 * Math.sin(k * Math.PI) + .4; const [x, y] = scr(d.bot.x, 1, d.bot.z); moveFinger(x, y); }
    else { fing.down = 0; drop(); planT = .35; }
    return;
  }
  if (DEMO && best >= 8) return;
  if ((planT -= dt) > 0) return;
  const pr = pairs();
  if (pr) { startDrag(pr[0], true); drag.to = pr[1].pad; drag.fx = fing.x || W * .5; drag.fy = fing.y || H * .9; fing.on = true; return; }
  fing.down = 0;
  if (buy()) { planT = .25; fing.on = true; moveFinger(W / 2, H - 46); fing.down = 1; return; }
  planT = .4;
}
const lerpS = (a, b, k) => a + (b - a) * k;
function moveFinger(x, y) { fing.x = x; fing.y = y; }
function startDrag(bot, auto = false) { drag = { bot, from: bot.pad, auto, t: 0 }; sfx.pick(); }
function drop(tx, tz) {
  const d = drag; drag = null; if (!d) return;
  let to = d.to;
  if (to === undefined) { let b = 1.3 * 1.3; to = -1; pads.forEach((p, i) => { const dd = (p.x - tx) ** 2 + (p.z - tz) ** 2; if (dd < b) { b = dd; to = i; } }); }
  const o = d.bot, home = pads[d.from];
  o.y = 0;
  if (to < 0 || to === d.from) { o.x = home.x; o.z = home.z; return; }
  const q = pads[to].bot;
  if (q && q.t === o.t && o.t < 8) return merge(o, q);
  if (q) { q.pad = d.from; home.bot = q; q.x = home.x; q.z = home.z; } else home.bot = null;
  o.pad = to; pads[to].bot = o; o.x = pads[to].x; o.z = pads[to].z; sfx.pick();
}

// ---------------------------------------------------------------- draw
const C3 = new THREE.Color();
function draw() {
  const hl = drag ? drag.bot.t : -1;
  pads.forEach((p, i) => { const m = p.bot && p.bot.t === hl && p.bot !== drag.bot, k = m ? 2.5 + Math.sin(uiT * 12) * 1.2 : 0; const c = m ? TIERS[hl - 1].eye : [.25, .9, 1.2]; padGlow.instanceColor.setXYZ(i, c[0] * (m ? k * .4 : .5), c[1] * (m ? k * .4 : .5), c[2] * (m ? k * .4 : .5)); });
  padGlow.instanceColor.needsUpdate = true;
  wallLight.material.color.setRGB(4 + wallHit * 10, 1.2, .3);
  for (const p of pads) if (p.bot) poseBot(p.bot);
  if (drag) poseBot(drag.bot);
  // enemies
  let n = 0; const ec = ebody.instanceColor.array;
  for (let i = 0; i < MAXE; i++) {
    if (!ealive[i]) continue; const ty = ET[et[i]], s = ty.sc * (1 + efl[i] * .15), ph = eph[i], f = efl[i];
    dm.position.set(ex[i], Math.abs(Math.sin(ph)) * .1 * ty.sc, ez[i]); dm.rotation.set(.1, 0, Math.sin(ph) * .14); dm.scale.setScalar(s); dm.updateMatrix(); ebody.setMatrixAt(n, dm.matrix);
    for (let c = 0; c < 3; c++) ec[n * 3 + c] = ty.col[c] + (1.5 - ty.col[c]) * f;
    M4.makeScale(s * 1.5, 1, s * 1.5); M4.setPosition(ex[i], .02, ez[i]); eshad.setMatrixAt(n, M4); n++;
  }
  ebody.count = eeye.count = eshad.count = n; ebody.instanceMatrix.needsUpdate = ebody.instanceColor.needsUpdate = eshad.instanceMatrix.needsUpdate = true;
  n = 0; const bc = bmesh.instanceColor.array;
  for (let b = 0; b < MAXB; b++) { if (bl[b] <= 0) continue; dm.position.set(bx[b], by[b], bz[b]); dm.lookAt(bx[b] + bvx[b], by[b] + bvy[b], bz[b] + bvz[b]); dm.scale.setScalar(bs[b]); dm.updateMatrix(); bmesh.setMatrixAt(n, dm.matrix); bc.set(TIERS[bt[b] - 1].shot, n * 3); n++; }
  bmesh.count = n; bmesh.instanceMatrix.needsUpdate = bmesh.instanceColor.needsUpdate = true;
  n = 0; const scA = smesh.instanceColor.array;
  for (let i = 0; i < MAXS; i++) { if (sl[i] <= 0) continue; const v = Math.hypot(svx[i], svy[i], svz[i]) + .01, k = sl[i] / sl0[i]; dm.position.set(sx[i], sy[i], sz[i]); dm.lookAt(sx[i] + svx[i], sy[i] + svy[i], sz[i] + svz[i]); dm.scale.set(1, 1, Math.min(.9, v * .035)); dm.updateMatrix(); smesh.setMatrixAt(n, dm.matrix); scA[n * 3] = sc[i * 3] * k; scA[n * 3 + 1] = sc[i * 3 + 1] * k; scA[n * 3 + 2] = sc[i * 3 + 2] * k; n++; }
  smesh.count = n; smesh.instanceMatrix.needsUpdate = smesh.instanceColor.needsUpdate = true;
  n = 0; const dcA = dmesh.instanceColor.array;
  for (let i = 0; i < MAXD; i++) { if (dl[i] <= 0) continue; dm.position.set(dx_[i], dy[i], dz[i]); dm.rotation.set(dr[i], dr[i] * .7, 0); dm.scale.setScalar(ds[i] * Math.min(1, dl[i] * 3)); dm.updateMatrix(); dmesh.setMatrixAt(n, dm.matrix); dcA.set(dc.subarray(i * 3, i * 3 + 3), n * 3); n++; }
  dmesh.count = n; dmesh.instanceMatrix.needsUpdate = dmesh.instanceColor.needsUpdate = true;
  n = 0; const fcA = fmesh.instanceColor.array;
  for (let i = 0; i < MAXF; i++) { if (fl[i] <= 0) continue; const k = fl[i] / fl0[i], r = fr[i] * (1.4 - k * .6); M4.makeScale(r * 2, 1, r * 2); M4.setPosition(fx[i], .06, fz[i]); fmesh.setMatrixAt(n, M4); for (let c = 0; c < 3; c++) fcA[n * 3 + c] = fc[i * 3 + c] * k * .35; n++; }
  fmesh.count = n; fmesh.instanceMatrix.needsUpdate = fmesh.instanceColor.needsUpdate = true;
  let q = 0;
  for (const b of beams) {
    const k = b.life / b.max;
    for (const [wm, ci] of [[3, .3], [1, 1]]) {
      if (q >= MAXQ) break; const a = b.a, c = b.b, ddx = c[0] - a[0], ddz = c[2] - a[2], L = Math.hypot(ddx, ddz) || 1, w = b.w * wm * (.5 + k * .5), nx = -ddz / L * w, nz = ddx / L * w;
      qpos.set([a[0] + nx, a[1], a[2] + nz, a[0] - nx, a[1], a[2] - nz, c[0] + nx, c[1], c[2] + nz, c[0] + nx, c[1], c[2] + nz, a[0] - nx, a[1], a[2] - nz, c[0] - nx, c[1], c[2] - nz], q * 18);
      for (let u = 0; u < 6; u++) for (let ch = 0; ch < 3; ch++) qcol[q * 18 + u * 3 + ch] = (ci === 1 ? Math.max(1.5, b.c[ch]) : b.c[ch]) * ci * k;
      q++;
    }
  }
  qgeo.setDrawRange(0, q * 6); qgeo.attributes.position.needsUpdate = qgeo.attributes.color.needsUpdate = true;
  for (const g of rings) { g.m.visible = g.t > 0; if (g.t > 0) { const k = g.t / g.life, r = g.r * (1 - k * k * .92); g.m.scale.set(r, 1, r); g.m.material.opacity = k; } }
  pillar.visible = pillarT > 0; if (pillarT > 0) pillar.material.opacity = Math.min(.55, pillarT * 2);
  composer.render();
  drawHud();
}
function poseBot(o) {
  const pop = o.pop < 1 ? .3 + elastic(o.pop) * .7 : 1, lifted = drag && drag.bot === o;
  o.g.position.set(o.x, .2 + o.y, o.z);
  o.g.scale.setScalar(pop * (lifted ? 1.12 : 1));
  o.root.rotation.y = lifted ? Math.sin(uiT * 10) * .15 + Math.PI : o.aim;
  const b = Math.sin(uiT * 3 + o.pad) * .03;
  o.torso.position.y = (o.t <= 2 ? .42 : .95) + b - o.recoil * .03;
  for (const gn of o.guns) gn.position.z = .12 - o.recoil * .12;
  if (o.halo) o.halo.rotation.z = uiT * 2;
  o.legs.forEach((L, k) => { L.rotation.x = lifted ? Math.sin(uiT * 14 + k * 3) * .5 : 0; });
}

// ---------------------------------------------------------------- HUD
const V = new THREE.Vector3();
function scr(x, y, z) { V.set(x, y, z).project(camera); return [(V.x + 1) / 2 * W, (1 - V.y) / 2 * H]; }
function rrect(x, y, w, h, r) { hx.beginPath(); hx.roundRect(x, y, w, h, r); }
function txt(s, x, y, size, col, align = 'center', weight = 800) { hx.font = `${weight} ${size}px ${FONT}`; hx.textAlign = align; hx.fillStyle = col; hx.fillText(s, x, y); }
function otxt(s, x, y, size, col, align = 'center', lw = 5) { hx.font = `800 ${size}px ${FONT}`; hx.textAlign = align; hx.lineWidth = lw; hx.strokeStyle = 'rgba(0,0,0,.65)'; hx.lineJoin = 'round'; hx.strokeText(s, x, y); hx.fillStyle = col; hx.fillText(s, x, y); }
const hexc = c => '#' + c.map(v => Math.round(Math.min(1, v / 5 + .25) * 255).toString(16).padStart(2, '0')).join('');
function drawHud() {
  hx.setTransform(PR, 0, 0, PR, 0, 0); hx.clearRect(0, 0, W, H); hx.textBaseline = 'middle';
  if (!vign) { vign = hx.createRadialGradient(W / 2, H * .5, H * .25, W / 2, H * .5, H * .78); vign.addColorStop(0, 'rgba(0,0,0,0)'); vign.addColorStop(1, 'rgba(0,0,0,.6)'); }
  hx.fillStyle = vign; hx.fillRect(0, 0, W, H);
  // tier labels on bots
  for (const p of pads) if (p.bot && p.bot !== drag?.bot) { const [x, y] = scr(p.x - .72, .2, p.z + .78); rrect(x - 11, y - 9, 22, 18, 5); hx.fillStyle = 'rgba(0,0,0,.7)'; hx.fill(); txt(p.bot.t, x, y + 1, 15, hexc(TIERS[p.bot.t - 1].eye)); }
  for (const t of texts) { const [x, y] = scr(t.x, t.y + t.t * 1.5, t.z); hx.globalAlpha = 1 - t.t / .9; otxt(t.v, x, y, 18, t.col, 'center', 3); }
  hx.globalAlpha = 1;
  if (state === 'title') return titleHud();
  // top bar
  otxt('WAVE ' + wave, 16, 30, 30, '#fff', 'left');
  rrect(16, 50, W * .44, 9, 4); hx.fillStyle = 'rgba(0,0,0,.6)'; hx.fill(); rrect(17, 51, (W * .44 - 2) * Math.max(0, baseHp / 100), 7, 3); hx.fillStyle = baseHp < 30 ? '#ff4a3a' : '#7dff9c'; hx.fill();
  txt('WALL', 16 + W * .44 + 8, 55, 14, '#9aa4ac', 'left', 600);
  const cs = Math.round(coins).toLocaleString('en-US'); hx.font = `800 30px ${FONT}`; const cw = hx.measureText(cs).width;
  gear(W - 30 - cw, 30, 11); otxt(cs, W - 14, 30, 30, '#ffd24a', 'right');
  if (waveFlash > 0) { hx.globalAlpha = Math.min(1, waveFlash * 2); otxt('WAVE ' + wave, W / 2, H * .22, 54, bossOn ? '#ff5a3a' : '#fff'); if (bossOn) otxt('BOSS INCOMING', W / 2, H * .22 + 42, 24, '#ff8a6a'); hx.globalAlpha = 1; }
  // buy button
  const c = cost(), can = coins >= c && pads.some(p => !p.bot), bw = W * .62, bh = 64, bx0 = (W - bw) / 2, by0 = H - bh - 18;
  const press = AUTO && fing.down && Math.abs(fing.y - (H - 46)) < 30 ? .96 : 1;
  hx.save(); hx.translate(W / 2, by0 + bh / 2); hx.scale(press, press); hx.translate(-W / 2, -(by0 + bh / 2));
  rrect(bx0, by0 + 5, bw, bh, 16); hx.fillStyle = can ? '#8a4a10' : '#222'; hx.fill();
  rrect(bx0, by0, bw, bh, 16); const gr = hx.createLinearGradient(0, by0, 0, by0 + bh); gr.addColorStop(0, can ? '#ffb02e' : '#3a3e44'); gr.addColorStop(1, can ? '#ff7a14' : '#2a2e33'); hx.fillStyle = gr; hx.fill();
  txt('+ SCRAP BOT', W / 2, by0 + 24, 28, can ? '#2a1200' : '#7a8088'); gear(W / 2 - 20, by0 + 48, 7, can ? '#2a1200' : '#7a8088'); txt(c, W / 2 - 8, by0 + 49, 18, can ? '#2a1200' : '#7a8088', 'left');
  hx.restore(); btnRect = [bx0, by0, bw, bh];
  // merge banner
  if (banner) {
    const T_ = TIERS[banner.tier - 1], k = banner.t, a = k < 1.2 ? 1 : 1 - (k - 1.2) / .4, s = 1 + Math.max(0, .2 - k) * 2.5, y = H * .36;
    hx.globalAlpha = Math.max(0, a); hx.save(); hx.translate(W / 2, y); hx.scale(s, s);
    if (banner.tier >= 6) { hx.fillStyle = 'rgba(0,0,0,.45)'; hx.fillRect(-W / 2, -46, W, 92); hx.fillStyle = hexc(T_.eye); hx.fillRect(-W / 2, -46, W, 3); hx.fillRect(-W / 2, 43, W, 3); }
    otxt(banner.fresh ? 'NEW BOT!' : 'MERGED!', 0, -18, banner.tier >= 6 ? 30 : 24, '#fff'); otxt(T_.name, 0, 18, banner.tier >= 6 ? 50 : 38, hexc(T_.eye), 'center', 6);
    hx.restore(); hx.globalAlpha = 1;
  }
  if (AUTO && fing.on && !(DEMO && best >= 8)) finger(fing.x, fing.y, fing.down);
  if (window.ENDCARD) endCard(window.ENDCARD, 'SCRAP', 'MERGE', 'Build junk into giants.', '#ffb02e');
  if (state === 'dead') { hx.fillStyle = `rgba(20,4,4,${.7 * ease(uiT * 2)})`; hx.fillRect(0, 0, W, H); otxt('WALL DOWN', W / 2, H * .35, 64, '#ff5a3a', 'center', 7); txt(`You held ${wave - 1} waves`, W / 2, H * .35 + 50, 22, '#e0e4e8', 'center', 600); txt('TAP TO TRY AGAIN', W / 2, H * .35 + 110, 28, '#fff'); }
}
let btnRect = [0, 0, 0, 0];
function endCard(k, l1, l2, tag, col) {
  const a = Math.min(1, k * 2.5); hx.fillStyle = `rgba(4,6,9,${.78 * a})`; hx.fillRect(0, 0, W, H); hx.globalAlpha = a;
  const s = 1 + Math.max(0, .3 - k) * .6; hx.save(); hx.translate(W / 2, H * .38); hx.scale(s, s);
  hx.font = `800 84px ${FONT}`; hx.textAlign = 'center'; hx.lineWidth = 8; hx.strokeStyle = 'rgba(0,0,0,.6)'; hx.strokeText(l1, 0, -40); txt(l1, 0, -40, 84, '#fff'); hx.strokeText(l2, 0, 36); txt(l2, 0, 36, 84, col);
  hx.restore(); txt(tag, W / 2, H * .38 + 100, 24, '#c9d1d8', 'center', 600);
  rrect(W / 2 - 100, H * .62, 200, 50, 25); hx.fillStyle = col; hx.fill(); txt('COMING SOON', W / 2, H * .62 + 26, 26, '#111');
  txt('iOS  ·  Android', W / 2, H * .62 + 80, 18, '#8d979f', 'center', 600); hx.globalAlpha = 1;
}

function gear(x, y, r, col = '#ffd24a') { hx.fillStyle = col; hx.beginPath(); for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, rr_ = k % 2 ? r : r * 1.3; hx.lineTo(x + Math.cos(a) * rr_, y + Math.sin(a) * rr_); } hx.fill(); hx.fillStyle = 'rgba(0,0,0,.55)'; hx.beginPath(); hx.arc(x, y, r * .4, 0, TAU); hx.fill(); }
function finger(x, y, down) {
  hx.save(); hx.translate(x, y); const s = down ? .9 : 1; hx.scale(s, s);
  if (down) { hx.strokeStyle = 'rgba(255,255,255,.7)'; hx.lineWidth = 3; hx.beginPath(); hx.arc(0, 0, 26, 0, TAU); hx.stroke(); }
  hx.fillStyle = 'rgba(255,255,255,.95)'; hx.strokeStyle = 'rgba(0,0,0,.5)'; hx.lineWidth = 2;
  hx.beginPath(); hx.roundRect(-9, -6, 18, 52, 9); hx.fill(); hx.stroke(); hx.beginPath(); hx.roundRect(-9, 26, 40, 44, 14); hx.fill(); hx.stroke();
  hx.restore();
}
function titleHud() {
  hx.fillStyle = 'rgba(4,6,9,.45)'; hx.fillRect(0, 0, W, H);
  otxt('SCRAP', W / 2, H * .18, 76, '#fff', 'center', 8); otxt('MERGE', W / 2, H * .18 + 66, 76, '#ffb02e', 'center', 8);
  txt('Build junk into giants.', W / 2, H * .18 + 118, 22, '#c9d1d8', 'center', 600);
  hx.globalAlpha = .55 + .45 * Math.sin(uiT * 4); txt('TAP TO START', W / 2, H * .8, 30, '#fff'); hx.globalAlpha = 1;
  txt('Drag a bot onto its twin to merge.', W / 2, H * .8 + 34, 16, '#8d979f', 'center', 600);
}

// ---------------------------------------------------------------- sound
let AC = null; const last = {};
const lim = (k, t) => { if (!AC || REC) return false; const n = AC.currentTime; if (n - (last[k] || 0) < t) return false; last[k] = n; return true; };
function tone(f0, f1, dur, type, vol, at = 0) { const o = AC.createOscillator(), g = AC.createGain(), n = AC.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(f1, n + dur); g.gain.setValueAtTime(vol, n); g.gain.exponentialRampToValueAtTime(.001, n + dur); o.connect(g).connect(AC.destination); o.start(n); o.stop(n + dur); }
let NBUF = null;
function noise(dur, vol, f) { if (!NBUF) { NBUF = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = NBUF.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = AC.createBufferSource(), b = AC.createBiquadFilter(), g = AC.createGain(), n = AC.currentTime; s.buffer = NBUF; b.type = 'lowpass'; b.frequency.setValueAtTime(f, n); b.frequency.exponentialRampToValueAtTime(80, n + dur); g.gain.setValueAtTime(vol, n); g.gain.exponentialRampToValueAtTime(.001, n + dur); s.connect(b).connect(g).connect(AC.destination); s.start(n, Math.random() * .5); s.stop(n + dur); }
const sfx = {
  shot: t => lim('shot', .07) && tone(800 - t * 60, 200, .07, 'square', .02),
  laser: t => lim('laser', .09) && tone(1600 - t * 100, 120, .14, 'sawtooth', .025),
  boom: s => lim('boom', .04) && noise(.15 + s * .12, .07 + s * .05, 1400 + s * 400),
  buy: () => lim('buy', .05) && tone(500, 900, .1, 'triangle', .06),
  pick: () => lim('pick', .05) && tone(700, 1000, .05, 'sine', .05),
  merge: t => { if (!lim('merge', .05)) return; [0, 1, 2].forEach(k => tone(300 * Math.pow(1.19, t + k), 300 * Math.pow(1.19, t + k) * 1.01, .18, 'triangle', .07, k * .06)); noise(.3 + t * .05, .05 + t * .02, 2000); },
};

// ---------------------------------------------------------------- input
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3(), NDC = new THREE.Vector2();
function groundAt(cx, cy) { NDC.set(cx / W * 2 - 1, -(cy / H) * 2 + 1); ray.setFromCamera(NDC, camera); return ray.ray.intersectPlane(plane, hitP) ? hitP : null; }
const loc = e => { const b = box.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
box.addEventListener('pointerdown', e => {
  if (!AC && !REC) { try { AC = new AudioContext(); } catch (_) { } }
  const [x, y] = loc(e);
  if (state === 'title') { state = 'play'; uiT = 0; track('start'); return; }
  if (state === 'dead') { if (uiT > .6) location.reload(); return; }
  if (AUTO) return;
  if (x >= btnRect[0] && x <= btnRect[0] + btnRect[2] && y >= btnRect[1] && y <= btnRect[1] + btnRect[3]) { buy(); return; }
  const g = groundAt(x, y); if (!g) return;
  let b = 1.25 * 1.25, pick = null; for (const p of pads) if (p.bot) { const d = (p.x - g.x) ** 2 + (p.z - g.z) ** 2; if (d < b) { b = d; pick = p.bot; } }
  if (pick) { startDrag(pick); box.setPointerCapture(e.pointerId); dragMove(x, y); }
});
function dragMove(x, y) { if (!drag || drag.auto) return; const g = groundAt(x, y); if (!g) return; drag.bot.x = g.x; drag.bot.z = g.z + .6; drag.bot.y = 1; drag.lx = g.x; drag.lz = g.z; }
box.addEventListener('pointermove', e => dragMove(...loc(e)));
box.addEventListener('pointerup', () => { if (drag && !drag.auto) drop(drag.lx, drag.lz); });

// ---------------------------------------------------------------- start
fit();
camera.position.copy(camBase); camera.lookAt(camLook);
if (DEMO) {
  wave = 6; between = .3; coins = 60; buys = 9;
  [7, 6, 5, 4, 3, 2, 1, 1].forEach((t, i) => place(t, [5, 1, 7, 2, 4, 10, 8, 11][i], false));
  seen.clear(); [1, 2, 3, 4, 5, 6, 7].forEach(t => seen.add(t));
  for (let k = 0; k < 90; k++) { const i = spawnE(rnd() < .12 ? 2 : rnd() < .25 ? 1 : 0); if (i >= 0) ez[i] = rr(-30, -4); }
}
const SUB = 1 / 60;
function frame(dt) { let n = Math.max(1, Math.round(dt / SUB)); while (n--) step(SUB); draw(); }
window.GAME = { frame, step, draw, get state() { return state; }, set auto(v) { AUTO = v; }, get T() { return T; }, canvas: renderer.domElement, hud, pads, place, merge, wall: v => { baseHp = v; }, size: () => [W * PR, H * PR] };
if (REC) import('../shared/rec.js');
else { let t0 = performance.now(); const loop = now => { const dt = Math.min(.05, (now - t0) / 1000); t0 = now; let n = Math.max(1, Math.round(dt / SUB)); while (n--) step(SUB); draw(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
