// Scrap Swarm: one mech against a thousand scrap robots. Portrait, one thumb.
// ?demo starts mid-run with weapons; ?auto steers by itself; ?rec does both and hands control to shared/rec.js.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { track, offer, F } from '../shared/funnel.js';

const Q = new URLSearchParams(location.search);
const REC = Q.has('rec'), DEMO = REC || Q.has('demo');
let AUTO = REC || Q.has('auto');
let seed = +(Q.get('seed') || 11);
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const rr = (a, b) => a + (b - a) * rnd();
const TAU = Math.PI * 2;
const lerpA = (a, b, t) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * Math.min(1, t); };
const FONT = '"Saira Extra Condensed", Impact, sans-serif';

// ---------------------------------------------------------------- renderer
const box = document.getElementById('game'), hud = document.getElementById('hud'), hx = hud.getContext('2d');
const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
box.insertBefore(renderer.domElement, hud);
let W = 360, H = 640, PR = 1;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(48, 9 / 16, .5, 160);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .7, .45, 1.15);
composer.addPass(bloom); composer.addPass(new OutputPass());
function fit() {
  if (REC) { W = 540; H = 960; PR = 2; }
  else { H = innerHeight; W = Math.min(innerWidth, Math.round(H * 9 / 16)); PR = Math.min(devicePixelRatio || 1, 2); }
  box.style.width = W + 'px'; box.style.height = H + 'px';
  renderer.setPixelRatio(PR); renderer.setSize(W, H, false);
  composer.setPixelRatio(PR); composer.setSize(W, H);
  hud.width = W * PR; hud.height = H * PR; vign = null;
  camera.aspect = W / H; camera.updateProjectionMatrix();
}
addEventListener('resize', fit);

// ---------------------------------------------------------------- textures
function cvs(n, f) { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const groundTex = cvs(512, (g, n) => {
  g.fillStyle = '#2b2e32'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 9000; i++) { const v = 34 + rnd() * 34 | 0; g.fillStyle = `rgba(${v},${v + 2},${v + 5},${.2 + rnd() * .3})`; g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 3, 1 + rnd() * 3); }
  for (let i = 0; i < 16; i++) { const x = rnd() * n, y = rnd() * n, r = 20 + rnd() * 80, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(12,9,6,${.3 + rnd() * .3})`); gr.addColorStop(1, 'rgba(12,9,6,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  g.lineWidth = 1.2; g.strokeStyle = 'rgba(10,10,12,.7)';
  for (let i = 0; i < 10; i++) { let x = rnd() * n, y = rnd() * n; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += rr(-22, 22); y += rr(-22, 22); g.lineTo(x, y); } g.stroke(); }
  for (const p of [0, n / 2]) { g.fillStyle = 'rgba(6,7,8,.95)'; g.fillRect(p, 0, 3, n); g.fillRect(0, p, n, 3); g.fillStyle = 'rgba(120,125,130,.18)'; g.fillRect(p + 3, 0, 1, n); g.fillRect(0, p + 3, n, 1); }
  for (let k = 0; k < 2; k++) { const y = k ? 300 : 60; for (let x = 20; x < 220; x += 26) { g.fillStyle = `rgba(210,150,40,${.18 + rnd() * .2})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 13, y); g.lineTo(x + 3, y + 14); g.lineTo(x - 10, y + 14); g.fill(); } }
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(15,16,18,.9)'; const x = rr(8, n - 8), y = rr(8, n - 8); g.beginPath(); g.arc(x, y, 2.5, 0, TAU); g.fill(); }
});
groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping; groundTex.repeat.set(50, 50); groundTex.anisotropy = 8;
const panelTex = cvs(128, (g, n) => {
  g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 900; i++) { const v = 150 + rnd() * 105 | 0; g.fillStyle = `rgba(${v},${v},${v},.35)`; g.fillRect(rnd() * n, rnd() * n, 2, 2); }
  for (let i = 0; i < 10; i++) { g.strokeStyle = `rgba(255,255,255,${.3 + rnd() * .4})`; g.beginPath(); const x = rnd() * n, y = rnd() * n; g.moveTo(x, y); g.lineTo(x + rr(-30, 30), y + rr(-8, 8)); g.stroke(); }
  for (let i = 0; i < 9; i++) { g.strokeStyle = `rgba(40,40,40,${.5 - i * .05})`; g.lineWidth = 1; g.strokeRect(i + .5, i + .5, n - 1 - i * 2, n - 1 - i * 2); }
});
const blobTex = cvs(64, (g, n) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.5, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, n, n); });

// ---------------------------------------------------------------- world
const BG = new THREE.Color(0x0b0d10);
scene.background = BG; scene.fog = new THREE.Fog(BG, 27, 48);
scene.add(new THREE.HemisphereLight(0xb4c6d6, 0x2c2219, 1.1));
const sun = new THREE.DirectionalLight(0xffe2c4, 1.9); sun.position.set(-6, 14, 6); scene.add(sun);
const plight = new THREE.PointLight(0xff8a3a, 0, 10, 1.4); scene.add(plight);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: groundTex, roughness: .92, metalness: .1 }));
scene.add(ground);

const G = (geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { geo.rotateX(rx); geo.rotateY(ry); geo.rotateZ(rz); geo.translate(x, y, z); return geo; };
const B = (w, h, d, ...a) => G(new THREE.BoxGeometry(w, h, d), ...a);
const std = (c, m = .5, r = .5) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r, map: panelTex });
const glowM = (r, g, b, add) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: true, ...(add ? { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false } : {}) });
const dm = new THREE.Object3D(), M4 = new THREE.Matrix4();
function inst(geo, mat, n, colors) { const m = new THREE.InstancedMesh(geo, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; if (colors) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; }

// scrap yard props, fixed around the arena
{
  const piles = inst(new THREE.DodecahedronGeometry(1, 0), std(0xffffff, .4, .8), 220, true);
  const barrels = inst(G(new THREE.CylinderGeometry(.42, .42, 1.1, 12), 0, .55), std(0xffffff, .5, .55), 90, true);
  const lamps = inst(B(.9, .05, .2, 0, .03), glowM(1.3, .65, .18), 70);
  const cP = [[.32, .22, .16], [.24, .25, .27], [.4, .3, .2], [.18, .19, .2]], cB = [[.6, .2, .08], [.15, .3, .45], [.5, .42, .1]];
  for (let i = 0; i < 220; i++) { let x, z; do { x = rr(-90, 90); z = rr(-90, 90); } while (Math.hypot(x, z) < 7); dm.position.set(x, rr(-.2, .1), z); dm.rotation.set(rr(0, 1), rr(0, TAU), rr(0, 1)); dm.scale.set(rr(.5, 1.7), rr(.25, .6), rr(.5, 1.7)); dm.updateMatrix(); piles.setMatrixAt(i, dm.matrix); const c = cP[i % 4]; piles.instanceColor.setXYZ(i, ...c); }
  for (let i = 0; i < 90; i++) { let x, z; do { x = rr(-90, 90); z = rr(-90, 90); } while (Math.hypot(x, z) < 6); const tip = rnd() < .3; dm.position.set(x, tip ? .42 : 0, z); dm.rotation.set(tip ? Math.PI / 2 : 0, rr(0, TAU), 0); dm.scale.setScalar(1); dm.updateMatrix(); barrels.setMatrixAt(i, dm.matrix); const c = cB[i % 3]; barrels.instanceColor.setXYZ(i, ...c); }
  for (let i = 0; i < 70; i++) { dm.position.set(rr(-90, 90), 0, rr(-90, 90)); dm.rotation.set(0, rnd() < .5 ? 0 : Math.PI / 2, 0); dm.scale.set(rr(1, 3), 1, 1); dm.updateMatrix(); lamps.setMatrixAt(i, dm.matrix); }
  for (const m of [piles, barrels, lamps]) m.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------- player mech
const PM = { dark: std(0x2a2f36, .7, .38), steel: std(0x77808b, .65, .4), orange: std(0xff6414, .3, .42), black: std(0x16181b, .5, .6), cyan: glowM(.5, 3.4, 4.4), hot: glowM(6, 2.6, .7) };
const mech = new THREE.Group(); mech.scale.setScalar(1.3); scene.add(mech);
const part = (geo, mat, par, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); par.add(m); return m; };
const grp = (par, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); return g; };
const box3 = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const legs = grp(mech), upper = grp(mech, 0, 1.12, 0); upper.rotation.order = 'YXZ';
part(box3(.72, .26, .5), PM.dark, legs, 0, 1.06, 0);
const thighs = [], shins = [];
for (const s of [-1, 1]) {
  const th = grp(legs, s * .27, 1.02, 0); thighs.push(th);
  part(box3(.27, .56, .33), PM.steel, th, 0, -.27, 0);
  part(box3(.3, .2, .12), PM.orange, th, 0, -.18, .19);
  const sh = grp(th, 0, -.55, 0); shins.push(sh);
  part(box3(.32, .56, .4), PM.dark, sh, 0, -.25, 0);
  part(box3(.26, .36, .1), PM.orange, sh, 0, -.18, .22, -.12);
  part(box3(.38, .14, .62), PM.black, sh, 0, -.5, .08);
  part(box3(.06, .06, .3), PM.cyan, sh, s * .17, -.28, 0);
}
part(box3(.96, .62, .62), PM.dark, upper, 0, .4, 0);
part(box3(.62, .26, .46), PM.black, upper, 0, .05, 0);
for (const s of [-1, 1]) {
  part(box3(.38, .3, .08), PM.orange, upper, s * .22, .5, .33, 0, s * .25);
  part(box3(.46, .3, .54), PM.orange, upper, s * .66, .64, 0, 0, 0, s * -.18);
  part(box3(.5, .08, .58), PM.dark, upper, s * .66, .48, 0, 0, 0, s * -.18);
  part(box3(.22, .42, .24), PM.steel, upper, s * .68, .26, 0);
}
part(box3(.1, .1, .04), PM.cyan, upper, 0, .3, .32);
const head = grp(upper, 0, .86, .02);
part(box3(.36, .28, .4), PM.steel, head);
part(box3(.31, .07, .05), PM.cyan, head, 0, .02, .21);
part(box3(.04, .18, .34), PM.orange, head, 0, .2, -.02, -.3);
for (const s of [-1, 1]) part(box3(.03, .03, .34), PM.steel, head, s * .2, .1, -.15, .5);
const gun = grp(upper, .7, .1, .18);
part(box3(.3, .3, .74), PM.dark, gun, 0, 0, .2);
part(box3(.32, .1, .5), PM.orange, gun, 0, .18, .12);
for (const s of [-1, 1]) part(G(new THREE.CylinderGeometry(.06, .06, .55, 10), 0, 0, 0, Math.PI / 2), PM.steel, gun, s * .07, 0, .78);
const muzzle = part(new THREE.IcosahedronGeometry(.22, 0), PM.hot, gun, 0, 0, 1.12);
const pod = grp(upper, -.72, .12, .1);
part(box3(.32, .34, .6), PM.dark, pod);
for (let i = 0; i < 4; i++) part(box3(.07, .07, .03), PM.cyan, pod, (i % 2 - .5) * .14, (i > 1 ? -.5 : .5) * .14, .31);
part(box3(.72, .62, .34), PM.steel, upper, 0, .42, -.46);
const jets = [];
for (const s of [-1, 1]) { part(G(new THREE.CylinderGeometry(.11, .16, .34, 10), 0, 0, 0, -.4), PM.black, upper, s * .22, .14, -.66); jets.push(part(new THREE.CylinderGeometry(.1, .02, .5, 8), glowM(4, 1.6, .5, true), upper, s * .22, -.12, -.76, -.4)); }
const pshadow = new THREE.Mesh(new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0, map: blobTex, transparent: true, opacity: .6, depthWrite: false }));
pshadow.position.y = .03; scene.add(pshadow);
const sawGeo = mergeGeometries([new THREE.CylinderGeometry(.55, .55, .06, 16), ...Array.from({ length: 10 }, (_, k) => B(.16, .05, .22, Math.sin(k / 10 * TAU) * .6, 0, Math.cos(k / 10 * TAU) * .6, 0, k / 10 * TAU + .5))]);
const saws = Array.from({ length: 7 }, () => { const g = new THREE.Group(); part(sawGeo, std(0xc9ced4, .9, .25), g); part(new THREE.TorusGeometry(.38, .045, 6, 24).rotateX(Math.PI / 2), glowM(5, 2.2, .6), g); g.visible = false; scene.add(g); return g; });

// ---------------------------------------------------------------- enemies
const MAXE = 1500;
const ex = new Float32Array(MAXE), ez = new Float32Array(MAXE), ekx = new Float32Array(MAXE), ekz = new Float32Array(MAXE), ehp = new Float32Array(MAXE),
  efl = new Float32Array(MAXE), eph = new Float32Array(MAXE), ecd = new Float32Array(MAXE), etn = new Float32Array(MAXE), esp = new Float32Array(MAXE),
  et = new Uint8Array(MAXE), ealive = new Uint8Array(MAXE), etag = new Int32Array(MAXE), ewave = new Int32Array(MAXE);
const efree = []; for (let i = MAXE - 1; i >= 0; i--) efree.push(i);
let eCount = 0;
const ET = [
  { hp: 3, sp: 2.6, sc: .8, r: .42, col: [.62, .34, .18], dps: 9, xp: 1, kb: 1 },
  { hp: 2, sp: 4.4, sc: .62, r: .33, col: [.42, .5, .56], dps: 7, xp: 1, kb: 1.2 },
  { hp: 26, sp: 1.8, sc: 1.6, r: .84, col: [.36, .3, .22], dps: 20, xp: 5, kb: .3 },
  { hp: 900, sp: 1.45, sc: 4.2, r: 2.1, col: [.26, .25, .28], dps: 40, xp: 0, kb: 0 },
];
const botGeo = mergeGeometries([
  B(.78, .58, .66, 0, .68), B(.62, .12, .52, 0, .99), B(.46, .3, .42, 0, 1.17, .04),
  B(.18, .42, .2, -.22, .21), B(.18, .42, .2, .22, .21), B(.24, .08, .32, -.22, .04, .05), B(.24, .08, .32, .22, .04, .05),
  B(.14, .46, .16, -.5, .62, .12, .5), B(.14, .46, .16, .5, .62, .12, .5), B(.48, .38, .22, 0, .72, -.42), B(.04, .32, .04, .14, 1.45, -.05),
]);
const eyeGeo = mergeGeometries([B(.34, .07, .04, 0, 1.2, .26), B(.1, .1, .03, 0, .74, .34)]);
const ebody = inst(botGeo, std(0xffffff, .55, .55), MAXE, true);
const eeye = inst(eyeGeo, glowM(4.5, .7, .25), MAXE); eeye.instanceMatrix = ebody.instanceMatrix;
const eshad = inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0, map: blobTex, transparent: true, opacity: .55, depthWrite: false }), MAXE);

// spatial grid around the player
const GN = 80, GS = 1.6, gHead = new Int32Array(GN * GN), gNext = new Int32Array(MAXE); gHead.fill(-1);
let gox = 0, goz = 0;
function gridBuild() {
  gHead.fill(-1); gox = P.x - GN * GS / 2; goz = P.z - GN * GS / 2;
  for (let i = 0; i < MAXE; i++) { if (!ealive[i]) continue; const cx = (ex[i] - gox) / GS | 0, cz = (ez[i] - goz) / GS | 0; if (cx < 0 || cz < 0 || cx >= GN || cz >= GN) continue; const c = cz * GN + cx; gNext[i] = gHead[c]; gHead[c] = i; }
}
const NB = new Int32Array(MAXE); // scratch list of neighbours
function near(x, z, r) {
  let n = 0; const x0 = Math.max(0, (x - r - gox) / GS | 0), x1 = Math.min(GN - 1, (x + r - gox) / GS | 0), z0 = Math.max(0, (z - r - goz) / GS | 0), z1 = Math.min(GN - 1, (z + r - goz) / GS | 0);
  for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) for (let j = gHead[cz * GN + cx]; j >= 0; j = gNext[j]) NB[n++] = j;
  return n;
}

// ---------------------------------------------------------------- pools: bullets, gems, sparks, debris, flashes, bolts, rings
const MAXB = 260, bx = new Float32Array(MAXB), bz = new Float32Array(MAXB), bvx = new Float32Array(MAXB), bvz = new Float32Array(MAXB), bl = new Float32Array(MAXB), bp = new Int8Array(MAXB), bd = new Float32Array(MAXB), bseen = new Int32Array(MAXB);
const bmesh = inst(B(.13, .13, .8), glowM(6, 3, .9), MAXB);
const MAXG = 1400, gx = new Float32Array(MAXG), gz = new Float32Array(MAXG), gv = new Uint8Array(MAXG), ga = new Uint8Array(MAXG), gs = new Float32Array(MAXG), gpull = new Uint8Array(MAXG);
const gmesh = inst(new THREE.OctahedronGeometry(.17).scale(1, 1.7, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAXG, true);
const GEMC = { 1: [.3, 2.4, 1.3], 5: [.6, 1.3, 4], 25: [4, 2.4, .4] };
const MAXS = 2200, sx = new Float32Array(MAXS), sy = new Float32Array(MAXS), sz = new Float32Array(MAXS), svx = new Float32Array(MAXS), svy = new Float32Array(MAXS), svz = new Float32Array(MAXS), sl = new Float32Array(MAXS), sl0 = new Float32Array(MAXS), sc = new Float32Array(MAXS * 3);
const smesh = inst(new THREE.BoxGeometry(.07, .07, 1), glowM(1, 1, 1, true), MAXS, true); let sHead = 0;
const MAXD = 500, dx_ = new Float32Array(MAXD), dy = new Float32Array(MAXD), dz = new Float32Array(MAXD), dvx = new Float32Array(MAXD), dvy = new Float32Array(MAXD), dvz = new Float32Array(MAXD), dl = new Float32Array(MAXD), ds = new Float32Array(MAXD), dr = new Float32Array(MAXD), dc = new Float32Array(MAXD * 3);
const dmesh = inst(new THREE.TetrahedronGeometry(.5, 0), std(0xffffff, .6, .55), MAXD, true); let dHead = 0;
const MAXF = 80, fx = new Float32Array(MAXF), fz = new Float32Array(MAXF), fr = new Float32Array(MAXF), fl = new Float32Array(MAXF), fl0 = new Float32Array(MAXF), fc = new Float32Array(MAXF * 3);
const fmesh = inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, map: blobTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), MAXF, true); let fHead = 0;
const MAXQ = 700, qpos = new Float32Array(MAXQ * 18), qcol = new Float32Array(MAXQ * 18);
const qgeo = new THREE.BufferGeometry(); qgeo.setAttribute('position', new THREE.BufferAttribute(qpos, 3).setUsage(THREE.DynamicDrawUsage)); qgeo.setAttribute('color', new THREE.BufferAttribute(qcol, 3).setUsage(THREE.DynamicDrawUsage));
const qmesh = new THREE.Mesh(qgeo, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide })); qmesh.frustumCulled = false; scene.add(qmesh);
const bolts = [];
const rings = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 2.6, 4), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); m.visible = false; m.position.y = .15; scene.add(m); return { m, t: 0, life: 0, r: 0, x: 0, z: 0 }; });

// ---------------------------------------------------------------- game state
const UP = {
  blaster: { name: 'AUTO CANNON', col: '#ffad3b', glyph: '»', max: 6, d: ['Faster shots', 'Twin barrels', 'Shots pierce', 'Triple barrels', 'Quad barrels'] },
  saw: { name: 'BUZZ SAWS', col: '#ff6a2b', glyph: '✹', max: 6, d: ['Two saws orbit you', 'Third saw', 'Fourth saw, bigger orbit', 'Fifth saw', 'Sixth saw', 'Seventh saw'] },
  bolt: { name: 'ARC CHAIN', col: '#7fd8ff', glyph: 'ϟ', max: 6, d: ['Lightning jumps 4 bots', 'Jumps 6 bots', 'Jumps 8 bots', 'Jumps 10 bots', 'Jumps 12 bots', 'Jumps 14 bots'] },
  nova: { name: 'SHOCK NOVA', col: '#9fb6ff', glyph: '◎', max: 5, d: ['Blast ring knocks bots back', 'Wider ring', 'Faster blasts', 'Wider ring', 'Huge ring'] },
  magnet: { name: 'SCRAP MAGNET', col: '#58f0a8', glyph: '⊕', max: 4, d: ['Pull scrap from further', 'Further', 'Further', 'Whole screen'] },
  speed: { name: 'OVERCLOCK', col: '#ffe066', glyph: '▲', max: 4, d: ['Move 10% faster', '+10% speed', '+10% speed', '+10% speed'] },
  armor: { name: 'HEAVY PLATING', col: '#d0d6dc', glyph: '▣', max: 4, d: ['+30 max armor, repair', '+30 armor', '+30 armor', '+30 armor'] },
};
const P = { x: 0, z: 0, vx: 0, vz: 0, face: 0, aim: 0, hp: 100, xp: 0, lvl: 1, need: 6, kills: 0, walk: 0, move: 0, fireT: 0, sawA: 0, boltT: 1, novaT: 2, recoil: 0, muzzle: 0, hurt: 0, lv: { blaster: 1, saw: 0, bolt: 0, nova: 0, magnet: 0, speed: 0, armor: 0 } };
let ST;
const stats = () => { const L = P.lv; ST = {
  rate: 2.6 + L.blaster * .7, shots: 1 + (L.blaster >= 3) + (L.blaster >= 5) + (L.blaster >= 6), dmg: 3 + L.blaster * 1.3, pierce: L.blaster >= 4 ? 2 : 1,
  saws: L.saw ? L.saw + 1 : 0, sawD: 4 + L.saw * 1.6, sawR: 2.2 + L.saw * .17,
  bolts: L.bolt ? 2 + L.bolt * 2 : 0, boltI: 1.7 - L.bolt * .15, boltD: 7 + L.bolt * 2.5,
  nova: L.nova, novaI: 3.2 - L.nova * .35, novaR: 4.2 + L.nova * .9, novaD: 6 + L.nova * 3,
  mag: 2.6 + L.magnet * 2.2, sp: 5.4 * (1 + .1 * L.speed), maxhp: 100 + L.armor * 30 }; };
stats();
let T = 0, state = DEMO ? 'play' : 'title', shake = 0, stop = 0, spawnAcc = 0, nextHorde = 30, nextBoss = 80, bossI = -1, uiT = 0, warnT = 0, cards = [], cardRects = [], pickI = -1, waveId = 0, tagId = 0, camZ = 1, deadT = 0;
const nova = { on: false, r: 0, max: 0, id: 0 };
const texts = [];
const cam = new THREE.Vector3(), CAMOFF = new THREE.Vector3(0, 25, 14);

// ---------------------------------------------------------------- spawning and damage
function spawn(type, x, z) {
  if (!efree.length) return -1;
  const i = efree.pop(), ty = ET[type];
  ealive[i] = 1; et[i] = type; ex[i] = x; ez[i] = z; ekx[i] = ekz[i] = 0; efl[i] = 0; eph[i] = rnd() * TAU; ecd[i] = 0; etag[i] = -1; ewave[i] = -1;
  ehp[i] = ty.hp * (1 + T / 100); etn[i] = rr(.82, 1.18); esp[i] = rr(.85, 1.15); eCount++; return i;
}
function ringPos(sx = 12.5, top = 21, bot = 14) { const a = rnd() * TAU, c = Math.cos(a); return [P.x + Math.sin(a) * sx, P.z + c * (c < 0 ? top : bot)]; }
function pickType() { const r = rnd(); if (T > 30 && r > .955) return 2; if (T > 20 && r < .24) return 1; return 0; }
function spawnStep(dt) {
  spawnAcc += (2.4 + T * .11 + Math.max(0, T - 45) * .14) * dt * (DEMO ? 1.8 : 1);
  while (spawnAcc >= 1) { spawnAcc--; if (eCount < 1250) spawn(pickType(), ...ringPos()); }
  if (T >= nextHorde) { nextHorde = T + 26; for (let k = 0; k < 170; k++) { const a = k / 170 * TAU, c = Math.cos(a); spawn(k % 9 ? 0 : 1, P.x + Math.sin(a) * 11 + rr(-.6, .6), P.z + c * (c < 0 ? 18 : 12) + rr(-.6, .6)); } warnT = 1.6; warnTxt = 'SWARM INCOMING'; }
  if (T >= nextBoss && bossI < 0) { nextBoss = T + 90; bossI = spawn(3, P.x + rr(-3, 3), P.z - 20); warnT = 2.4; warnTxt = 'WARNING: SCRAP TITAN'; sfx.alarm(); }
}
let warnTxt = '';
function hurt(i, dmg, kx, kz, kind) {
  if (!ealive[i]) return;
  const crit = rnd() < .1; if (crit) dmg *= 2;
  const ty = ET[et[i]]; ehp[i] -= dmg; efl[i] = 1; ekx[i] += kx * ty.kb; ekz[i] += kz * ty.kb;
  if (crit || et[i] >= 2) addText(ex[i], ty.sc * 1.5, ez[i], Math.round(dmg), crit);
  if (ehp[i] <= 0) kill(i, kind);
}
function kill(i, kind) {
  const t = et[i], ty = ET[t]; ealive[i] = 0; efree.push(i); eCount--; P.kills++;
  const x = ex[i], z = ez[i], s = ty.sc;
  if (t === 3) {
    bossI = -1; if (!DEMO) track('boss_kill'); for (let k = 0; k < 40; k++) gem(x + rr(-3, 3), z + rr(-3, 3), k < 8 ? 25 : 5);
    burst(x, 1.5, z, 160, 3, [5, 2.6, .8], 16); for (let k = 0; k < 60; k++) debris(x, 1.5, z, ty.col, 1.6, 14);
    flash(x, z, 14, [4, 2, .7], .6); shake += 1.6; stop = .14; sfx.boom(3); return;
  }
  gem(x, z, ty.xp);
  const hot = kind === 'bolt' ? [1.4, 2.6, 5] : [5, 2.4, .7];
  burst(x, .7 * s, z, t === 2 ? 22 : 7, s, hot, 9);
  for (let k = 0; k < (t === 2 ? 9 : 3); k++) debris(x, .6 * s, z, ty.col, s, 7);
  flash(x, z, 1.5 * s, hot, .25);
  if (t === 2) { shake += .3; stop = Math.max(stop, .03); }
  sfx.boom(t === 2 ? 1.5 : .6);
}
function gem(x, z, v) { for (let g = 0; g < MAXG; g++) if (!ga[g]) { ga[g] = 1; gx[g] = x + rr(-.3, .3); gz[g] = z + rr(-.3, .3); gv[g] = v; gs[g] = 0; gpull[g] = 0; return; } }
function burst(x, y, z, n, s, c, sp) {
  for (let k = 0; k < n; k++) {
    const i = sHead = (sHead + 1) % MAXS, a = rnd() * TAU, u = rr(-.2, 1), v = rr(.3, 1) * sp * (.6 + s * .3);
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
function addText(x, y, z, v, crit) { if (texts.length > 50) texts.shift(); texts.push({ x, y, z, v, crit, t: 0 }); }

// ---------------------------------------------------------------- simulation
const keys = {}; const joy = { on: false, ox: 0, oy: 0, x: 0, y: 0 };
function steer() {
  if (!AUTO) {
    let ix = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0), iz = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
    if (joy.on) { ix = joy.x / 46; iz = joy.y / 46; }
    return [ix, iz];
  }
  let ax = 0, az = 0; const n = near(P.x, P.z, 6);
  for (let k = 0; k < n; k++) { const j = NB[k], dx = P.x - ex[j], dz = P.z - ez[j], d2 = dx * dx + dz * dz + .3, w = ET[et[j]].sc; ax += dx / d2 * w * .4; az += dz / d2 * w * .4; }
  let best = 1e9, bg = -1; for (let g = 0; g < MAXG; g++) if (ga[g]) { const d = (gx[g] - P.x) ** 2 + (gz[g] - P.z) ** 2; if (d < best && d < 64) { best = d; bg = g; } }
  if (bg >= 0) { const d = Math.sqrt(best) + .1; ax += (gx[bg] - P.x) / d * .8; az += (gz[bg] - P.z) / d * .8; }
  ax += Math.cos(T * .5) * .5 - P.x * .08; az += Math.sin(T * .5) * .5 - P.z * .08;
  P.ax = (P.ax || 0) + (ax - (P.ax || 0)) * .15; P.az = (P.az || 0) + (az - (P.az || 0)) * .15;
  const m = Math.hypot(P.ax, P.az) || 1; return [P.ax / m, P.az / m];
}
function nearest(r) { const n = near(P.x, P.z, r); let best = r * r, bi = -1; for (let k = 0; k < n; k++) { const j = NB[k], d = (ex[j] - P.x) ** 2 + (ez[j] - P.z) ** 2; if (d < best) { best = d; bi = j; } } return bi; }

function step(dt) {
  if (F.open && state === 'play') return;
  if (state !== 'play') { uiT += dt; if (state === 'pick' && AUTO && uiT > 1.25) choose(pickI); fxStep(dt * .25); return; }
  if (stop > 0) { stop -= dt; return; }
  T += dt; uiT += dt; warnT = Math.max(0, warnT - dt);
  if (!DEMO) for (const s of [30, 60, 120, 300]) if (T >= s) track('play_' + s + 's'); camZ += (1 - camZ) * Math.min(1, dt * 1.6);
  let [ix, iz] = steer(); const m = Math.hypot(ix, iz); if (m > 1) { ix /= m; iz /= m; }
  const k = Math.min(1, dt * 12); P.vx += (ix * ST.sp - P.vx) * k; P.vz += (iz * ST.sp - P.vz) * k;
  P.x = Math.max(-85, Math.min(85, P.x + P.vx * dt)); P.z = Math.max(-85, Math.min(85, P.z + P.vz * dt));
  const sp = Math.hypot(P.vx, P.vz); P.move = Math.min(1, sp / ST.sp); if (sp > .4) P.face = lerpA(P.face, Math.atan2(P.vx, P.vz), dt * 12);
  P.walk += sp * dt * .9;
  gridBuild(); spawnStep(dt); enemyStep(dt); gridBuild(); weaponStep(dt); bulletStep(dt); gemStep(dt); fxStep(dt);
  P.hp = Math.min(ST.maxhp, P.hp + dt * 1.5); P.hurt = Math.max(0, P.hurt - dt * 3);
  if (DEMO) P.hp = Math.max(P.hp, ST.maxhp * .4);
  if (P.hp <= 0) { state = 'dead'; uiT = 0; if (!DEMO) { track('game_over', { secs: Math.round(T), kills: P.kills, lvl: P.lvl }, false); setTimeout(() => offer('dead'), 1100); } sfx.boom(3); burst(P.x, 1.2, P.z, 90, 2, [5, 2.4, .7], 12); }
  shake *= Math.exp(-dt * 7); P.recoil *= Math.exp(-dt * 18); P.muzzle = Math.max(0, P.muzzle - dt);
  const tx = P.x, tz = P.z - 1.5, s = shake * .5;
  cam.set(tx + CAMOFF.x * camZ + rr(-s, s), CAMOFF.y * camZ + rr(-s, s), tz + CAMOFF.z * camZ + 1.5 * camZ);
  camera.position.copy(cam); camera.lookAt(tx + rr(-s, s) * .3, 0, tz);
}
function enemyStep(dt) {
  const kd = Math.exp(-dt * 7);
  for (let i = 0; i < MAXE; i++) {
    if (!ealive[i]) continue;
    const t = et[i], ty = ET[t]; let dx = P.x - ex[i], dz = P.z - ez[i]; const d = Math.hypot(dx, dz) || 1;
    if (d > 36) { const p = ringPos(); ex[i] = p[0]; ez[i] = p[1]; continue; }
    const v = ty.sp * esp[i] * (efl[i] > .5 ? .3 : 1);
    let px = 0, pz = 0; const n = near(ex[i], ez[i], t >= 2 ? ty.r + .5 : 1);
    for (let k = 0; k < n; k++) {
      const j = NB[k]; if (j === i) continue;
      const ax = ex[i] - ex[j], az = ez[i] - ez[j], R = ty.r + ET[et[j]].r, d2 = ax * ax + az * az;
      if (d2 < R * R && d2 > 1e-6) { const dd = Math.sqrt(d2), w = ET[et[j]].sc / (ty.sc + ET[et[j]].sc); px += ax / dd * (R - dd) * w; pz += az / dd * (R - dd) * w; }
    }
    ex[i] += (dx / d * v + ekx[i]) * dt + px * .6; ez[i] += (dz / d * v + ekz[i]) * dt + pz * .6;
    ekx[i] *= kd; ekz[i] *= kd;
    const R = ty.r + .55; dx = P.x - ex[i]; dz = P.z - ez[i]; const d2 = Math.hypot(dx, dz) || 1;
    if (d2 < R) { ex[i] -= dx / d2 * (R - d2); ez[i] -= dz / d2 * (R - d2); P.hp -= ty.dps * dt * (100 / ST.maxhp) * .9; P.hurt = 1; }
    efl[i] = Math.max(0, efl[i] - dt * 7); eph[i] += dt * v * 3.2;
    if (t === 3 && Math.sin(eph[i]) * Math.sin(eph[i] - dt * v * 3.2) < 0) { shake += .25; flash(ex[i], ez[i], 6, [.8, .5, .3], .3); }
  }
}
function weaponStep(dt) {
  const tg = nearest(15);
  if (tg >= 0) P.aim = lerpA(P.aim, Math.atan2(ex[tg] - P.x, ez[tg] - P.z), dt * 22); else P.aim = lerpA(P.aim, P.face, dt * 8);
  P.fireT -= dt;
  if (tg >= 0 && P.fireT <= 0) {
    P.fireT = Math.max(P.fireT + 1 / ST.rate, 0); const base = Math.atan2(ex[tg] - P.x, ez[tg] - P.z);
    const c = Math.cos(P.aim), s = Math.sin(P.aim), mx = P.x + .9 * c + 1.45 * s, mz = P.z - .9 * s + 1.45 * c;
    for (let k = 0; k < ST.shots; k++) {
      const a = base + (k - (ST.shots - 1) / 2) * .12;
      for (let b = 0; b < MAXB; b++) if (bl[b] <= 0) { bx[b] = mx; bz[b] = mz; bvx[b] = Math.sin(a) * 32; bvz[b] = Math.cos(a) * 32; bl[b] = .6; bp[b] = ST.pierce; bd[b] = ST.dmg; bseen[b] = -1; break; }
    }
    P.recoil = 1; P.muzzle = .05; burst(mx, 1.5, mz, 3, .4, [5, 2.6, .8], 6); sfx.shot();
  } else if (tg < 0) P.fireT = Math.max(P.fireT, 0);
  // saws
  P.sawA += dt * 3.6;
  for (let k = 0; k < saws.length; k++) {
    const on = k < ST.saws; saws[k].visible = on; if (!on) continue;
    const a = P.sawA + k / ST.saws * TAU, x = P.x + Math.sin(a) * ST.sawR, z = P.z + Math.cos(a) * ST.sawR;
    saws[k].position.set(x, .7, z); saws[k].rotation.y = -P.sawA * 4;
    const n = near(x, z, 2.4);
    for (let q = 0; q < n; q++) { const j = NB[q], R = ET[et[j]].r + .5, dx = ex[j] - x, dz = ez[j] - z; if (dx * dx + dz * dz < R * R && ecd[j] <= T) { ecd[j] = T + .3; const d = Math.hypot(ex[j] - P.x, ez[j] - P.z) || 1; burst(x + dx * .5, .7, z + dz * .5, 4, .5, [5, 2.2, .5], 7); hurt(j, ST.sawD, (ex[j] - P.x) / d * 6, (ez[j] - P.z) / d * 6, 'saw'); sfx.grind(); } }
  }
  // arc chain
  if (ST.bolts && (P.boltT -= dt) <= 0) {
    let cur = nearest(11);
    if (cur >= 0) {
      P.boltT = ST.boltI; const id = ++tagId, pts = [[P.x - .94 * Math.cos(P.aim), 2.6, P.z + .94 * Math.sin(P.aim)]];
      for (let h = 0; h < ST.bolts && cur >= 0; h++) {
        pts.push([ex[cur], .9 * ET[et[cur]].sc, ez[cur]]); etag[cur] = id; const cx = ex[cur], cz = ez[cur];
        flash(cx, cz, 2, [1.2, 2.4, 5], .25); hurt(cur, ST.boltD, 0, 0, 'bolt');
        const n = near(cx, cz, 5.5); let best = 30.25, nx = -1;
        for (let q = 0; q < n; q++) { const j = NB[q]; if (etag[j] === id || !ealive[j]) continue; const d = (ex[j] - cx) ** 2 + (ez[j] - cz) ** 2; if (d < best) { best = d; nx = j; } }
        cur = nx;
      }
      bolts.push({ pts: jag(pts), life: .28, max: .28 }); sfx.zap();
    }
  }
  // shock nova
  if (ST.nova && (P.novaT -= dt) <= 0) { P.novaT = ST.novaI; nova.on = true; nova.r = .5; nova.max = ST.novaR; nova.id = ++waveId; ring(P.x, P.z, ST.novaR, .4); shake += .2; sfx.nova(); }
  if (nova.on) {
    nova.r += dt * nova.max / .3; if (nova.r >= nova.max) nova.on = false;
    const n = near(P.x, P.z, nova.r);
    for (let q = 0; q < n; q++) { const j = NB[q]; if (ewave[j] === nova.id) continue; const dx = ex[j] - P.x, dz = ez[j] - P.z, d = Math.hypot(dx, dz) || 1; if (d < nova.r) { ewave[j] = nova.id; hurt(j, ST.novaD, dx / d * 16, dz / d * 16, 'nova'); } }
  }
}
function jag(pts) {
  const out = [pts[0]];
  for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k]; for (let s = 1; s <= 4; s++) { const t = s / 4, j = s < 4 ? .45 : 0; out.push([a[0] + (b[0] - a[0]) * t + rr(-j, j), a[1] + (b[1] - a[1]) * t + rr(-j, j) * .5, a[2] + (b[2] - a[2]) * t + rr(-j, j)]); } }
  return out;
}
function ring(x, z, r, life) { const g = rings.find(q => q.t <= 0) || rings[0]; g.x = x; g.z = z; g.r = r; g.t = g.life = life; }
function bulletStep(dt) {
  for (let b = 0; b < MAXB; b++) {
    if (bl[b] <= 0) continue;
    bx[b] += bvx[b] * dt; bz[b] += bvz[b] * dt; bl[b] -= dt;
    const n = near(bx[b], bz[b], 2.4);
    for (let q = 0; q < n; q++) {
      const j = NB[q]; if (j === bseen[b]) continue; const R = ET[et[j]].r + .15, dx = ex[j] - bx[b], dz = ez[j] - bz[b];
      if (dx * dx + dz * dz < R * R) { bseen[b] = j; burst(bx[b], 1, bz[b], 3, .4, [5, 2.6, .8], 6); hurt(j, bd[b], bvx[b] * .07, bvz[b] * .07, 'shot'); if (--bp[b] <= 0) { bl[b] = 0; break; } }
    }
  }
}
function gemStep(dt) {
  for (let g = 0; g < MAXG; g++) {
    if (!ga[g]) continue;
    const dx = P.x - gx[g], dz = P.z - gz[g], d = Math.hypot(dx, dz) || 1;
    if (d < ST.mag) gpull[g] = 1;
    if (gpull[g]) { gs[g] += dt * 45; const v = Math.min(gs[g], d / dt); gx[g] += dx / d * v * dt; gz[g] += dz / d * v * dt; }
    if (d < .7) { ga[g] = 0; P.xp += gv[g]; sfx.gem(); }
  }
  if (P.xp >= P.need) {
    P.xp -= P.need; P.lvl++; if (!DEMO && P.lvl >= 5) track('level_' + P.lvl); P.need = Math.round((6 + P.lvl * 3 + P.lvl * P.lvl * .15) * (DEMO && P.lvl > 7 ? 3 : 1));
    cards = roll(); state = 'pick'; uiT = 0; pickI = autoPick(); ring(P.x, P.z, 6, .5); sfx.lvl();
  }
}
function fxStep(dt) {
  for (let i = 0; i < MAXS; i++) { if (sl[i] <= 0) continue; sl[i] -= dt; svy[i] -= 22 * dt; sx[i] += svx[i] * dt; sy[i] += svy[i] * dt; sz[i] += svz[i] * dt; if (sy[i] < .05) { sy[i] = .05; svy[i] *= -.4; svx[i] *= .6; svz[i] *= .6; } }
  for (let i = 0; i < MAXD; i++) { if (dl[i] <= 0) continue; dl[i] -= dt; dvy[i] -= 24 * dt; dx_[i] += dvx[i] * dt; dy[i] += dvy[i] * dt; dz[i] += dvz[i] * dt; dr[i] += dt * 9; if (dy[i] < ds[i] * .4) { dy[i] = ds[i] * .4; dvy[i] *= -.35; dvx[i] *= .7; dvz[i] *= .7; } }
  for (let i = 0; i < MAXF; i++) if (fl[i] > 0) fl[i] -= dt;
  for (let k = bolts.length - 1; k >= 0; k--) if ((bolts[k].life -= dt) <= 0) bolts.splice(k, 1);
  for (const g of rings) if (g.t > 0) g.t -= dt;
  for (let k = texts.length - 1; k >= 0; k--) if ((texts[k].t += dt) > .8) texts.splice(k, 1);
}
function roll() {
  const pool = Object.keys(UP).filter(k => P.lv[k] < UP[k].max), out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(rnd() * pool.length | 0, 1)[0]);
  return out;
}
const PREF = ['saw', 'bolt', 'nova', 'blaster', 'magnet', 'armor', 'speed'];
function autoPick() { let best = 0; for (let k = 0; k < cards.length; k++) if (PREF.indexOf(cards[k]) < PREF.indexOf(cards[best])) best = k; return best; }
function choose(k) {
  const key = cards[k]; if (!key) return;
  P.lv[key]++; stats(); if (key === 'armor') P.hp = ST.maxhp;
  state = 'play'; uiT = 0; ring(P.x, P.z, 7, .45); shake += .2; sfx.pick();
  const n = near(P.x, P.z, 4); for (let q = 0; q < n; q++) { const j = NB[q], dx = ex[j] - P.x, dz = ez[j] - P.z, d = Math.hypot(dx, dz) || 1; ekx[j] += dx / d * 14; ekz[j] += dz / d * 14; }
}

// ---------------------------------------------------------------- drawing
const C3 = new THREE.Color();
function draw() {
  // mech pose
  const mv = P.move, w = P.walk * 2.6, sw = Math.sin(w);
  mech.position.set(P.x, Math.abs(Math.cos(w)) * .11 * mv, P.z);
  legs.rotation.y = P.face; upper.rotation.y = P.aim; upper.rotation.x = mv * .14; upper.position.y = 1.12 - Math.abs(Math.cos(w)) * .04 * mv;
  thighs[0].rotation.x = sw * .75 * mv; thighs[1].rotation.x = -sw * .75 * mv;
  shins[0].rotation.x = Math.max(0, -Math.cos(w)) * 1.0 * mv; shins[1].rotation.x = Math.max(0, Math.cos(w)) * 1.0 * mv;
  gun.position.z = .18 - P.recoil * .16; muzzle.visible = P.muzzle > 0; muzzle.scale.setScalar(.7 + Math.random() * .6);
  for (const j of jets) j.scale.set(1, .6 + mv * .9 + Math.random() * .2, 1);
  plight.position.set(P.x, 2.2, P.z + .6); plight.intensity = 6 + P.muzzle * 400;
  pshadow.position.x = P.x; pshadow.position.z = P.z;
  ground.position.x = Math.round(P.x / 8) * 8; ground.position.z = Math.round(P.z / 8) * 8;
  // enemies
  let n = 0; const ec = ebody.instanceColor.array;
  for (let i = 0; i < MAXE; i++) {
    if (!ealive[i]) continue;
    const ty = ET[et[i]], s = ty.sc * (1 + efl[i] * .15), ph = eph[i], f = efl[i], tn = etn[i];
    dm.position.set(ex[i], Math.abs(Math.sin(ph)) * .1 * ty.sc, ez[i]); dm.rotation.set(.1, Math.atan2(P.x - ex[i], P.z - ez[i]), Math.sin(ph) * .14); dm.scale.setScalar(s); dm.updateMatrix();
    ebody.setMatrixAt(n, dm.matrix);
    for (let c = 0; c < 3; c++) ec[n * 3 + c] = ty.col[c] * tn + (1.5 - ty.col[c] * tn) * f;
    M4.makeScale(s * 1.5, 1, s * 1.5); M4.setPosition(ex[i], .02, ez[i]); eshad.setMatrixAt(n, M4);
    n++;
  }
  ebody.count = eeye.count = eshad.count = n;
  ebody.instanceMatrix.needsUpdate = ebody.instanceColor.needsUpdate = eshad.instanceMatrix.needsUpdate = true;
  // bullets
  n = 0; for (let b = 0; b < MAXB; b++) { if (bl[b] <= 0) continue; dm.position.set(bx[b], 1.5, bz[b]); dm.rotation.set(0, Math.atan2(bvx[b], bvz[b]), 0); dm.scale.setScalar(1); dm.updateMatrix(); bmesh.setMatrixAt(n++, dm.matrix); }
  bmesh.count = n; bmesh.instanceMatrix.needsUpdate = true;
  // gems
  n = 0; const gc = gmesh.instanceColor.array;
  for (let g = 0; g < MAXG; g++) { if (!ga[g]) continue; const big = gv[g] > 1 ? 1.6 : 1; dm.position.set(gx[g], .35 + Math.sin(T * 4 + g) * .08, gz[g]); dm.rotation.set(0, T * 3 + g, 0); dm.scale.setScalar(big * (gv[g] >= 25 ? 1.5 : 1)); dm.updateMatrix(); gmesh.setMatrixAt(n, dm.matrix); gc.set(GEMC[gv[g]] || GEMC[1], n * 3); n++; }
  gmesh.count = n; gmesh.instanceMatrix.needsUpdate = gmesh.instanceColor.needsUpdate = true;
  // sparks
  n = 0; const scA = smesh.instanceColor.array;
  for (let i = 0; i < MAXS; i++) {
    if (sl[i] <= 0) continue; const v = Math.hypot(svx[i], svy[i], svz[i]) + .01, k = sl[i] / sl0[i];
    dm.position.set(sx[i], sy[i], sz[i]); dm.lookAt(sx[i] + svx[i], sy[i] + svy[i], sz[i] + svz[i]); dm.scale.set(1, 1, Math.min(.9, v * .035)); dm.updateMatrix(); smesh.setMatrixAt(n, dm.matrix);
    scA[n * 3] = sc[i * 3] * k; scA[n * 3 + 1] = sc[i * 3 + 1] * k; scA[n * 3 + 2] = sc[i * 3 + 2] * k; n++;
  }
  smesh.count = n; smesh.instanceMatrix.needsUpdate = smesh.instanceColor.needsUpdate = true;
  // debris
  n = 0; const dcA = dmesh.instanceColor.array;
  for (let i = 0; i < MAXD; i++) { if (dl[i] <= 0) continue; dm.position.set(dx_[i], dy[i], dz[i]); dm.rotation.set(dr[i], dr[i] * .7, 0); dm.scale.setScalar(ds[i] * Math.min(1, dl[i] * 3)); dm.updateMatrix(); dmesh.setMatrixAt(n, dm.matrix); dcA.set(dc.subarray(i * 3, i * 3 + 3), n * 3); n++; }
  dmesh.count = n; dmesh.instanceMatrix.needsUpdate = dmesh.instanceColor.needsUpdate = true;
  // ground flashes
  n = 0; const fcA = fmesh.instanceColor.array;
  for (let i = 0; i < MAXF; i++) { if (fl[i] <= 0) continue; const k = fl[i] / fl0[i], r = fr[i] * (1.4 - k * .6); M4.makeScale(r * 2, 1, r * 2); M4.setPosition(fx[i], .06, fz[i]); fmesh.setMatrixAt(n, M4); for (let c = 0; c < 3; c++) fcA[n * 3 + c] = fc[i * 3 + c] * k * .35; n++; }
  fmesh.count = n; fmesh.instanceMatrix.needsUpdate = fmesh.instanceColor.needsUpdate = true;
  // lightning strips
  let q = 0;
  for (const b of bolts) {
    const k = b.life / b.max, flick = .6 + Math.random() * .4;
    for (const [wd, ci] of [[.55, .35], [.16, 1]]) for (let p = 1; p < b.pts.length && q < MAXQ; p++) {
      const a = b.pts[p - 1], c = b.pts[p], ddx = c[0] - a[0], ddz = c[2] - a[2], L = Math.hypot(ddx, ddz) || 1, nx = -ddz / L * wd, nz = ddx / L * wd;
      const v = [a[0] + nx, a[1], a[2] + nz, a[0] - nx, a[1], a[2] - nz, c[0] + nx, c[1], c[2] + nz, c[0] + nx, c[1], c[2] + nz, a[0] - nx, a[1], a[2] - nz, c[0] - nx, c[1], c[2] - nz];
      qpos.set(v, q * 18); const r = 1.4 * ci * k * flick, g = 2.6 * ci * k * flick, bl_ = 5 * k * flick;
      for (let u = 0; u < 6; u++) { qcol[q * 18 + u * 3] = r; qcol[q * 18 + u * 3 + 1] = g; qcol[q * 18 + u * 3 + 2] = bl_; }
      q++;
    }
  }
  qgeo.setDrawRange(0, q * 6); qgeo.attributes.position.needsUpdate = qgeo.attributes.color.needsUpdate = true;
  for (const g of rings) { g.m.visible = g.t > 0; if (g.t > 0) { const k = g.t / g.life, r = g.r * (1 - k * k * .9); g.m.position.set(g.x, .15, g.z); g.m.scale.set(r, 1, r); g.m.material.opacity = k; } }
  composer.render();
  drawHud();
}

// ---------------------------------------------------------------- HUD
let vign = null;
const V = new THREE.Vector3();
const proj = (x, y, z) => { V.set(x, y, z).project(camera); return [(V.x + 1) / 2 * W, (1 - V.y) / 2 * H]; };
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
function rrect(x, y, w, h, r) { hx.beginPath(); hx.roundRect(x, y, w, h, r); }
function txt(s, x, y, size, col, align = 'center', weight = 800) { hx.font = `${weight} ${size}px ${FONT}`; hx.textAlign = align; hx.fillStyle = col; hx.fillText(s, x, y); }
function drawHud() {
  hx.setTransform(PR, 0, 0, PR, 0, 0); hx.clearRect(0, 0, W, H); hx.textBaseline = 'middle';
  if (!vign) { vign = hx.createRadialGradient(W / 2, H * .55, H * .25, W / 2, H * .55, H * .78); vign.addColorStop(0, 'rgba(0,0,0,0)'); vign.addColorStop(1, 'rgba(0,0,0,.62)'); }
  hx.fillStyle = vign; hx.fillRect(0, 0, W, H);
  if (P.hurt > 0) { const g = hx.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, H * .7); g.addColorStop(0, 'rgba(255,30,10,0)'); g.addColorStop(1, `rgba(255,30,10,${.28 * P.hurt})`); hx.fillStyle = g; hx.fillRect(0, 0, W, H); }
  for (const t of texts) { const [x, y] = proj(t.x, t.y + t.t * 1.6, t.z), a = 1 - t.t / .8, s = (t.crit ? 26 : 18) * (1 + Math.max(0, .15 - t.t) * 3); hx.globalAlpha = a; hx.lineWidth = 3; hx.strokeStyle = 'rgba(0,0,0,.7)'; hx.font = `800 ${s}px ${FONT}`; hx.textAlign = 'center'; hx.strokeText(t.v, x, y); txt(t.v, x, y, s, t.crit ? '#ffd23a' : '#fff'); }
  hx.globalAlpha = 1;
  if (state === 'title') return titleHud();
  // armor bar over the mech
  const [mx, my] = proj(P.x, 3.3, P.z), hpk = Math.max(0, P.hp / ST.maxhp);
  rrect(mx - 26, my - 4, 52, 7, 3); hx.fillStyle = 'rgba(0,0,0,.6)'; hx.fill(); rrect(mx - 25, my - 3, 50 * hpk, 5, 2); hx.fillStyle = hpk < .3 ? '#ff4a3a' : '#7dff9c'; hx.fill();
  // xp bar + level + timer + kills
  const top = 14 + (REC ? 0 : 0);
  rrect(12, top, W - 24, 10, 5); hx.fillStyle = 'rgba(0,0,0,.55)'; hx.fill(); hx.strokeStyle = 'rgba(140,255,220,.35)'; hx.lineWidth = 1; hx.stroke();
  const xk = Math.min(1, P.xp / P.need); if (xk > 0) { rrect(13, top + 1, (W - 26) * xk, 8, 4); const g = hx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#2de0a0'); g.addColorStop(1, '#8affe0'); hx.fillStyle = g; hx.fill(); }
  hx.lineWidth = 4; hx.strokeStyle = 'rgba(0,0,0,.55)';
  hx.font = `800 22px ${FONT}`; hx.textAlign = 'left'; hx.strokeText('LV ' + P.lvl, 14, top + 28); txt('LV ' + P.lvl, 14, top + 28, 22, '#8affe0', 'left');
  const mm = Math.floor(T / 60), ss = Math.floor(T % 60), clock = `${mm}:${String(ss).padStart(2, '0')}`;
  hx.font = `800 30px ${FONT}`; hx.textAlign = 'center'; hx.strokeText(clock, W / 2, top + 32); txt(clock, W / 2, top + 32, 30, '#fff');
  const kl = P.kills.toLocaleString('en-US');
  hx.font = `800 22px ${FONT}`; hx.textAlign = 'right'; hx.strokeText(kl, W - 14, top + 28); txt(kl, W - 14, top + 28, 22, '#fff', 'right');
  hx.font = `800 22px ${FONT}`; const kw = hx.measureText(kl).width; skull(W - 24 - kw, top + 28);
  // boss bar
  if (bossI >= 0 && ealive[bossI]) {
    const k = ehp[bossI] / (ET[3].hp * (1 + T / 100)), y = top + 58;
    txt('SCRAP TITAN', W / 2, y, 18, '#ff8a6a'); rrect(30, y + 12, W - 60, 10, 3); hx.fillStyle = 'rgba(0,0,0,.6)'; hx.fill(); rrect(31, y + 13, (W - 62) * Math.max(0, Math.min(1, k)), 8, 2); hx.fillStyle = '#ff4a2a'; hx.fill();
  }
  if (warnT > 0) {
    const a = Math.min(1, warnT * 2) * (.75 + .25 * Math.sin(T * 18)); hx.globalAlpha = a;
    hx.fillStyle = 'rgba(180,20,10,.35)'; hx.fillRect(0, H * .3 - 26, W, 52); hx.fillStyle = '#ff5a3a'; hx.fillRect(0, H * .3 - 26, W, 2); hx.fillRect(0, H * .3 + 24, W, 2);
    txt(warnTxt, W / 2, H * .3, 34, '#fff'); hx.globalAlpha = 1;
  }
  if (joy.on && state === 'play') { hx.strokeStyle = 'rgba(255,255,255,.25)'; hx.lineWidth = 2; hx.beginPath(); hx.arc(joy.ox, joy.oy, 46, 0, TAU); hx.stroke(); hx.fillStyle = 'rgba(255,255,255,.3)'; hx.beginPath(); hx.arc(joy.ox + joy.x, joy.oy + joy.y, 22, 0, TAU); hx.fill(); }
  if (state === 'pick') pickHud();
  if (state === 'dead') deadHud();
  if (window.ENDCARD) endCard(window.ENDCARD, 'SCRAP', 'SWARM', 'One mech. A thousand robots.', '#ff6a1a');
}
function endCard(k, l1, l2, tag, col) {
  const a = Math.min(1, k * 2.5); hx.fillStyle = `rgba(4,6,9,${.78 * a})`; hx.fillRect(0, 0, W, H); hx.globalAlpha = a;
  const s = 1 + Math.max(0, .3 - k) * .6; hx.save(); hx.translate(W / 2, H * .38); hx.scale(s, s);
  hx.font = `800 84px ${FONT}`; hx.textAlign = 'center'; hx.lineWidth = 8; hx.strokeStyle = 'rgba(0,0,0,.6)'; hx.strokeText(l1, 0, -40); txt(l1, 0, -40, 84, '#fff'); hx.strokeText(l2, 0, 36); txt(l2, 0, 36, 84, col);
  hx.restore(); txt(tag, W / 2, H * .38 + 100, 24, '#c9d1d8', 'center', 600);
  rrect(W / 2 - 100, H * .62, 200, 50, 25); hx.fillStyle = col; hx.fill(); txt('COMING SOON', W / 2, H * .62 + 26, 26, '#111');
  txt('iOS  ·  Android', W / 2, H * .62 + 80, 18, '#8d979f', 'center', 600); hx.globalAlpha = 1;
}

function skull(x, y) { hx.fillStyle = '#ff6a4a'; hx.beginPath(); hx.arc(x, y - 2, 7, 0, TAU); hx.fill(); hx.fillRect(x - 4, y + 2, 8, 6); hx.fillStyle = '#111'; hx.fillRect(x - 4, y - 3, 3, 3); hx.fillRect(x + 1, y - 3, 3, 3); }
function pickHud() {
  const a = ease(uiT * 4); hx.fillStyle = `rgba(4,6,9,${.62 * a})`; hx.fillRect(0, 0, W, H);
  const ts = 54 * (1 + Math.max(0, .25 - uiT) * 2); hx.globalAlpha = a;
  hx.font = `800 ${ts}px ${FONT}`; hx.textAlign = 'center'; hx.lineWidth = 6; hx.strokeStyle = 'rgba(0,0,0,.6)'; hx.strokeText('LEVEL UP!', W / 2, H * .2); txt('LEVEL UP!', W / 2, H * .2, ts, '#8affe0');
  txt('Pick an upgrade', W / 2, H * .2 + 40, 20, '#b8c4cc', 'center', 600); hx.globalAlpha = 1;
  cardRects = [];
  const cw = W * .86, ch = 92, x0 = (W - cw) / 2;
  cards.forEach((key, k) => {
    const u = UP[key], lv = P.lv[key], e = ease((uiT - .1 - k * .08) * 4), x = x0 + (1 - e) * W, y = H * .33 + k * (ch + 14);
    const hot = AUTO && k === pickI && uiT > .75, pop = hot ? 1 + Math.sin(Math.min(1, (uiT - .75) * 3) * Math.PI) * .05 : 1;
    hx.save(); hx.translate(x + cw / 2, y + ch / 2); hx.scale(pop, pop); hx.translate(-cw / 2, -ch / 2);
    rrect(0, 0, cw, ch, 12); hx.fillStyle = hot ? '#1f2a2e' : '#14181c'; hx.fill(); hx.lineWidth = hot ? 3 : 2; hx.strokeStyle = u.col; hx.stroke();
    hx.fillStyle = u.col; hx.globalAlpha = .16; rrect(0, 0, 80, ch, 12); hx.fill(); hx.globalAlpha = 1;
    txt(u.glyph, 40, ch / 2 + 2, 40, u.col);
    txt(u.name, 92, 26, 26, '#fff', 'left');
    txt(u.d[lv] || u.d[u.d.length - 1], 92, 58, 18, '#b9c2ca', 'left', 600);
    if (lv === 0) { rrect(cw - 62, 12, 50, 22, 6); hx.fillStyle = u.col; hx.fill(); txt('NEW', cw - 37, 24, 16, '#111'); }
    else for (let p = 0; p < u.max; p++) { rrect(cw - 16 - (u.max - p) * 12, 18, 9, 9, 2); hx.fillStyle = p < lv ? u.col : p === lv ? '#fff' : 'rgba(255,255,255,.18)'; hx.fill(); }
    hx.restore();
    cardRects.push([x, y, cw, ch]);
    if (hot) { const t = Math.min(1, (uiT - .75) * 2.5); hx.strokeStyle = `rgba(255,255,255,${1 - t})`; hx.lineWidth = 3; hx.beginPath(); hx.arc(x + cw * .7, y + ch * .6, 10 + t * 30, 0, TAU); hx.stroke(); hx.fillStyle = 'rgba(255,255,255,.85)'; hx.beginPath(); hx.arc(x + cw * .7, y + ch * .6, 12, 0, TAU); hx.fill(); }
  });
}
function titleHud() {
  hx.fillStyle = 'rgba(4,6,9,.45)'; hx.fillRect(0, 0, W, H);
  hx.lineWidth = 8; hx.strokeStyle = 'rgba(0,0,0,.6)'; hx.font = `800 76px ${FONT}`; hx.textAlign = 'center';
  hx.strokeText('SCRAP', W / 2, H * .2); txt('SCRAP', W / 2, H * .2, 76, '#fff'); hx.strokeText('SWARM', W / 2, H * .2 + 66); txt('SWARM', W / 2, H * .2 + 66, 76, '#ff6a1a');
  txt('One mech. A thousand robots.', W / 2, H * .2 + 118, 22, '#c9d1d8', 'center', 600);
  const a = .55 + .45 * Math.sin(uiT * 4); hx.globalAlpha = a; txt('TAP TO START', W / 2, H * .82, 30, '#fff'); hx.globalAlpha = 1;
  txt('Drag anywhere to move. You shoot on your own.', W / 2, H * .82 + 34, 16, '#8d979f', 'center', 600);
}
function deadHud() {
  hx.fillStyle = `rgba(20,4,4,${.7 * ease(uiT * 2)})`; hx.fillRect(0, 0, W, H);
  hx.lineWidth = 8; hx.strokeStyle = 'rgba(0,0,0,.6)'; hx.font = `800 72px ${FONT}`; hx.textAlign = 'center'; hx.strokeText('WRECKED', W / 2, H * .2); txt('WRECKED', W / 2, H * .2, 72, '#ff5a3a');
  const mm = Math.floor(T / 60), ss = Math.floor(T % 60);
  txt(`Survived ${mm}:${String(ss).padStart(2, '0')}  ·  ${P.kills.toLocaleString('en-US')} bots scrapped`, W / 2, H * .2 + 52, 20, '#e0e4e8', 'center', 600);
  cardRects = [];
  const bw = W * .7, x = (W - bw) / 2, y0 = H * .2 + 84;
  if (!revived) { rrect(x, y0, bw, 62, 14); hx.fillStyle = '#2bd47d'; hx.fill(); txt('REVIVE', W / 2, y0 + 24, 30, '#08130c'); txt('once per run', W / 2, y0 + 47, 15, '#0d3a22', 'center', 600); }
  cardRects.push(revived ? [0, 0, 0, 0] : [x, y0, bw, 62]);
  const y1 = revived ? y0 : y0 + 78; rrect(x, y1, bw, 52, 14); hx.strokeStyle = 'rgba(255,255,255,.5)'; hx.lineWidth = 2; hx.stroke(); txt('TRY AGAIN', W / 2, y1 + 26, 26, '#fff'); cardRects.push([x, y1, bw, 52]);
}

// ---------------------------------------------------------------- sound (simple synth, only after a tap)
let AC = null; const last = {};
const lim = (k, t) => { if (!AC || REC) return false; const n = AC.currentTime; if (n - (last[k] || 0) < t) return false; last[k] = n; return true; };
function tone(f0, f1, dur, type, vol) { const o = AC.createOscillator(), g = AC.createGain(), n = AC.currentTime; o.type = type; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(f1, n + dur); g.gain.setValueAtTime(vol, n); g.gain.exponentialRampToValueAtTime(.001, n + dur); o.connect(g).connect(AC.destination); o.start(n); o.stop(n + dur); }
let NBUF = null;
function noise(dur, vol, f) { if (!NBUF) { NBUF = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = NBUF.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = AC.createBufferSource(), b = AC.createBiquadFilter(), g = AC.createGain(), n = AC.currentTime; s.buffer = NBUF; b.type = 'lowpass'; b.frequency.setValueAtTime(f, n); b.frequency.exponentialRampToValueAtTime(80, n + dur); g.gain.setValueAtTime(vol, n); g.gain.exponentialRampToValueAtTime(.001, n + dur); s.connect(b).connect(g).connect(AC.destination); s.start(n, Math.random() * .5); s.stop(n + dur); }
const sfx = {
  shot: () => lim('shot', .06) && tone(700, 180, .07, 'square', .025),
  boom: s => lim('boom', .035) && noise(.15 + s * .12, .07 + s * .05, 1400 + s * 400),
  gem: () => lim('gem', .03) && tone(1500 + Math.random() * 500, 2400, .05, 'sine', .03),
  grind: () => lim('grind', .08) && noise(.06, .04, 4000),
  zap: () => lim('zap', .1) && (noise(.12, .07, 6000), tone(1800, 300, .12, 'sawtooth', .02)),
  nova: () => lim('nova', .2) && (tone(220, 60, .35, 'sine', .15), noise(.25, .06, 900)),
  lvl: () => lim('lvl', .2) && [523, 659, 784, 1047].forEach((f, k) => setTimeout(() => AC && tone(f, f * 1.01, .14, 'triangle', .07), k * 70)),
  pick: () => lim('pick', .2) && tone(880, 1760, .12, 'triangle', .06),
  alarm: () => lim('alarm', 1) && [0, 1, 2].forEach(k => setTimeout(() => AC && tone(440, 330, .25, 'sawtooth', .05), k * 320)),
};

// ---------------------------------------------------------------- input
const hit = (r, x, y) => x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3];
box.addEventListener('pointerdown', e => {
  if (!AC && !REC) { try { AC = new AudioContext(); } catch (_) { } }
  const b = box.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
  if (state === 'title') { state = 'play'; uiT = 0; track('start'); return; }
  if (state === 'pick') { if (uiT < .35) return; cardRects.forEach((r, k) => { if (hit(r, x, y)) choose(k); }); return; }
  if (state === 'dead') { if (uiT < .6) return; if (hit(cardRects[0], x, y)) revive(); else if (hit(cardRects[1], x, y)) location.reload(); return; }
  joy.on = true; joy.ox = x; joy.oy = y; joy.x = joy.y = 0; box.setPointerCapture(e.pointerId);
});
box.addEventListener('pointermove', e => { if (!joy.on) return; const b = box.getBoundingClientRect(); let x = e.clientX - b.left - joy.ox, y = e.clientY - b.top - joy.oy; const d = Math.hypot(x, y); if (d > 46) { joy.ox += x - x / d * 46; joy.oy += y - y / d * 46; x = x / d * 46; y = y / d * 46; } joy.x = x; joy.y = y; });
const end = () => { joy.on = false; joy.x = joy.y = 0; };
box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; if (state === 'title' && (e.key === ' ' || e.key === 'Enter')) { state = 'play'; track('start'); } if (state === 'pick' && '123'.includes(e.key)) choose(+e.key - 1); });
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
let revived = false;
function revive() { revived = true; track('revive'); P.hp = ST.maxhp; state = 'play'; uiT = 0; ring(P.x, P.z, 9, .5); const n = near(P.x, P.z, 9); for (let q = 0; q < n; q++) hurt(NB[q], 999, 0, 0, 'nova'); }

// ---------------------------------------------------------------- start
fit();
if (DEMO) {
  T = 58; P.lvl = 7; P.need = 34; P.xp = 27; P.kills = 412; Object.assign(P.lv, { blaster: 3, saw: 2, bolt: 1 }); stats(); P.hp = ST.maxhp;
  nextHorde = T + 3.5; nextBoss = T + 7; camZ = REC ? .42 : 1;
  for (let k = 0; k < 420; k++) { const a = rnd() * TAU, r = rr(7, 17); spawn(pickType(), Math.sin(a) * r * .7, Math.cos(a) * r); }
}
cam.copy(CAMOFF).multiplyScalar(camZ); camera.position.copy(cam); camera.lookAt(0, 0, -1.5);
const SUB = 1 / 60;
function frame(dt) { let n = Math.max(1, Math.round(dt / SUB)); while (n--) step(SUB); draw(); }
window.GAME = { frame, step, draw, P, get state() { return state; }, set auto(v) { AUTO = v; }, get T() { return T; }, get count() { return eCount; }, canvas: renderer.domElement, hud, size: () => [W * PR, H * PR] };
if (REC) import('../shared/rec.js');
else { let t0 = performance.now(); const loop = now => { const dt = Math.min(.05, (now - t0) / 1000); t0 = now; let n = Math.max(1, Math.round(dt / SUB)); while (n--) step(SUB); draw(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
