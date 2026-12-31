import * as THREE from 'three';
import { GLTFLoader } from './vendor/addons/loaders/GLTFLoader.js';
import { COMMON, ROCK, FLORA, SKY, WATER, MIST, SHAFT, DUST, POST } from './shaders.js';
const $ = s => document.querySelector(s), A = './assets/', canvas = $('#c');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(pointer:coarse)').matches;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;

// ---------- 读取资源 ----------
const got = {}, need = { 'rock.glb.json': 8.36e6, 'flora.glb.json': 5474310, 'rock_n.jpg': 9e5, 'water_n.png': 3.1e5, 'rock_m.jpg': 2.4e5, 'moon.jpg': 5e5, 'river.png': 8e4, 'noise.jpg': 7e4, 'scene.json': 1e5 };
const total = Object.values(need).reduce((a, b) => a + b);
async function bytes(n) {
  if (globalThis.EMBED) { const b = await (await fetch('data:application/octet-stream;base64,' + EMBED[n])).blob(); got[n] = need[n]; return b; }   // 离线单文件版
  const r = await fetch(A + n); if (!r.ok) throw new Error(n + ' ' + r.status);
  const rd = r.body.getReader(), ch = []; let k = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); k += value.length; got[n] = Math.min(k, need[n]); $('#bar i').style.width = Object.values(got).reduce((a, b) => a + b, 0) / total * 100 + '%'; }
  return new Blob(ch);
}
async function tex(n, wrap = true, flip = false) {
  const bmp = await createImageBitmap(await bytes(n), { imageOrientation: flip ? 'flipY' : 'none', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new THREE.Texture(bmp); t.flipY = false; t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = wrap ? 8 : 1; t.generateMipmaps = wrap; if (!wrap) t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
// 模型以 base64 存在 .glb.json 里, 这样公开分享网页时访客也能读到
const glb = async n => { const s = atob(JSON.parse(await (await bytes(n + '.json')).text()).glb), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return (await new GLTFLoader().parseAsync(u.buffer, '')).scene; };

async function start() {
  const [rock, flora, tRN, tRM, tW, tMoon, tRiv, tNoise, S] = await Promise.all([glb('rock.glb'), glb('flora.glb'), tex('rock_n.jpg'), tex('rock_m.jpg'), tex('water_n.png'), tex('moon.jpg', true, true), tex('river.png', false), tex('noise.jpg'), bytes('scene.json').then(b => b.text()).then(JSON.parse)]);
  $('#msg').textContent = '正在让花开放';
  const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); gl.autoClear = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, .08, 900), mir = new THREE.PerspectiveCamera(); mir.layers.enable(1); scene.matrixAutoUpdate = false;
  const moon = new THREE.Vector3(S.moon[0], S.moon[2], -S.moon[1]).normalize();
  const G = { uT: { value: 0 }, uMoon: { value: moon }, uClip: { value: 0 }, tNoise: { value: tNoise } };
  const mat = (d, u = {}, o = {}) => new THREE.ShaderMaterial({ vertexShader: COMMON + d.vs, fragmentShader: COMMON + d.fs, uniforms: { ...G, ...u }, ...o });

  // ---------- 岩石 ----------
  const rockMat = mat(ROCK, { tRN: { value: tRN }, tRM: { value: tRM } }); rock.updateMatrixWorld(true);
  rock.traverse(o => { if (o.isMesh) { o.material = rockMat; o.renderOrder = 1; } }); scene.add(rock);
  // ---------- 天空 ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat(SKY, { tMoon: { value: tMoon } }, { side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth })); sky.frustumCulled = false; sky.renderOrder = 5; scene.add(sky);

  // ---------- 植物: 按距离切换精度的实例化 ----------
  const geo = {}; flora.updateMatrixWorld(true);
  const toF = a => { const r = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) r[i * a.itemSize + k] = a.getComponent(i, k); return new THREE.BufferAttribute(r, a.itemSize); };
  flora.traverse(o => { if (!o.isMesh) return; const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(o.geometry.attributes)) g.setAttribute(k, toF(a)); g.setIndex(o.geometry.index); g.applyMatrix4(o.matrixWorld); geo[o.name || o.parent.name] = g; });
  const fu = { uPx: { value: .001 }, uEye: { value: new THREE.Vector3() } };
  const fMat = mat(FLORA, { ...fu, uGhost: { value: 0 } }, { side: THREE.DoubleSide }), gMat = mat(FLORA, { ...fu, uGhost: { value: 1 } }, { side: THREE.DoubleSide });
  const FAR = { lily: 95, leaf: 75, pad: 80, bud: 45, lotusTall: 60, lotus: 60, wild: 34, fern: 38, vine: 45 }, sets = [];
  const mkInst = (g, n, m, layer) => { const ig = new THREE.BufferGeometry(); Object.assign(ig.attributes, g.attributes); ig.setIndex(g.index); const d = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); d.setUsage(THREE.DynamicDrawUsage); ig.setAttribute('aI', d); const im = new THREE.InstancedMesh(ig, m, n); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.layers.set(layer); im.count = 0; im.renderOrder = 0; scene.add(im); return im; };
  { const by = {}; for (const it of S.items) (by[it[0] + '|' + it[7]] ??= []).push(it);
    const q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), M = new THREE.Matrix4(); let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
    for (const [k, l] of Object.entries(by)) { const [n, ly] = k.split('|'), ls = [['_hi', n.startsWith('lily') ? 8.5 : 7], ['_md', 19], ['_lo', 1e9]].filter(l => geo[n + l[0]]), lods = ls.length ? ls : [['', 1e9]], far = FAR[n] || FAR[n.slice(0, -1)], m = +ly ? gMat : fMat;
      sets.push({ far: far * (touch ? .65 : 1), lod: lods.map(([k, d]) => ({ d: d * (touch ? .55 : 1), n: 0, m: mkInst(geo[n + k], l.length, m, +ly) })), it: l.map(i => { e.set(0, i[4], 0); M.compose(p.set(i[1], i[3], -i[2]), q.setFromEuler(e), s.setScalar(i[5])); return { x: i[1], z: -i[2], m: M.toArray(), pal: i[6], seed: rnd() }; }) }); } }
  const last = { x: 1e9, z: 0, yaw: 0, a: 0 };
  function cull(force) {
    const y = P.yaw; if (!force && Math.hypot(P.x - last.x, P.z - last.z) < .25 && Math.abs(y - last.yaw) < .03) return; last.x = P.x; last.z = P.z; last.yaw = y;
    const fx = -Math.sin(y), fz = -Math.cos(y), c = Math.cos(Math.min(3, Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) + .16));
    for (const s of sets) { for (const l of s.lod) l.n = 0;
      for (const i of s.it) { const dx = i.x - P.x, dz = i.z - P.z, d = Math.hypot(dx, dz); if (d > s.far || (d > 5 && (dx * fx + dz * fz) / d < c)) continue;
        const l = s.lod.find(l => d < l.d) || s.lod[s.lod.length - 1], n = l.n++; l.m.instanceMatrix.array.set(i.m, n * 16); const D = l.m.geometry.attributes.aI.array; D[n * 4] = i.pal; D[n * 4 + 1] = i.seed; }
      for (const { m: t, n } of s.lod) { t.count = n; t.visible = n > 0; t.instanceMatrix.needsUpdate = t.geometry.attributes.aI.needsUpdate = true; } }
  }

  // ---------- 水面 ----------
  const rip = Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, -99, 0)); let ri = 0;
  const ripple = (x, z, a = 1) => { rip[ri].set(x, z, G.uT.value, a); ri = (ri + 1) % 16; };
  const mapV = new THREE.Vector4(S.x0, S.y0, S.nx * S.cell, S.ny * S.cell);
  const wU = { tR: { value: null }, tW: { value: tW }, tRiv: { value: tRiv }, uTM: { value: new THREE.Matrix4() }, uRip: { value: rip }, uMap: { value: mapV } };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), mat(WATER, wU)); water.position.set(0, 0, -300); water.frustumCulled = false; water.renderOrder = 2; scene.add(water);

  // ---------- 雾、光束、浮尘、花瓣 ----------
  const quad = n => { const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); g.index = b.index; Object.assign(g.attributes, b.attributes); g.instanceCount = n; return g; };
  const fx = new THREE.Group(); scene.add(fx); const R = Math.random, rt = S.route;
  { const n = 44, g = quad(n), a = new Float32Array(n * 4), b = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { let c; do c = rt[R() * rt.length | 0]; while (c[1] < 22 || (c[1] > 132 && c[1] < 164)); const w = c[1] > 84 && c[1] < 124 ? 9 : 3.5; a.set([c[0] + (R() * 2 - 1) * w, .35 + R() * .5, -c[1] + R() * 4, .55 + R() * .45], i * 4); b.set([7 + R() * 8, 2.4 + R() * 3, R(), 0], i * 4); }
    a.set([.6, .3, -22, 1, 0, .4, -27, 1, -1, .5, -33, 1], 0); g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(b, 4));
    const m = new THREE.Mesh(g, mat(MIST, {}, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.frustumCulled = false; m.renderOrder = 8; fx.add(m); }
  { const D = [], a = []; const md = moon.clone().negate(); for (let i = 0; i < 7; i++) { a.push(-3 + i * 1.0, 5 + 2.6 * Math.sin(i * 2.1), -15.6, .1 + i * .13); D.push(md.x, md.y, md.z, 17); } for (let i = 0; i < 3; i++) { a.push(-5.4 + (i - 1) * .8, 9, -148 + (i - 1) * .5, -1 - i * .37); D.push(.04 * (i - 1), -1, .1, 9.2); }
    const g = quad(10); g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('aD', new THREE.InstancedBufferAttribute(new Float32Array(D), 4));
    const m = new THREE.Mesh(g, mat(SHAFT, {}, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })); m.frustumCulled = false; m.renderOrder = 9; fx.add(m); }
  const dU = { uH: { value: 800 } };
  { const n = 420, p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([R() * 26, R() * 5, R() * 26], i * 3); s[i] = R(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    const m = new THREE.Points(g, mat(DUST, dU, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })); m.frustumCulled = false; m.renderOrder = 10; fx.add(m); }
  const petals = []; let pMesh; const NP = 56;
  { const ps = [], uv = [], u1 = [], ix = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const t = i / 5, x = j - 1, w = .036 * Math.sin(Math.PI * (t * .85 + .09)); ps.push(x * w, .012 * x * x + .045 * t * t, (t - .5) * .2); uv.push(j / 2, 1 - (.45 + t * .5)); u1.push(1 / 16, 1); if (i < 5 && j < 2) { const o = i * 3 + j; ix.push(o, o + 1, o + 4, o, o + 4, o + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('uv1', new THREE.Float32BufferAttribute(u1, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(ps.length).fill(.9), 3)); g.setIndex(ix); g.computeVertexNormals(); pMesh = mkInst(g, NP, fMat, 0); pMesh.count = NP;
    for (let i = 0; i < NP; i++) { petals.push({ x: 0, y: -9, z: 0, r: 0, s: 1, f: 0, seed: R() }); pMesh.geometry.attributes.aI.array.set([[0, 0, 2, 1, 3][i % 5], R(), 0, 0], i * 4); } }

  // ---------- 河道距离场(碰撞)与水流 ----------
  const dc = document.createElement('canvas'); dc.width = S.nx; dc.height = S.ny; const d2 = dc.getContext('2d', { willReadFrequently: true }); d2.drawImage(tRiv.image, 0, 0); const px = d2.getImageData(0, 0, S.nx, S.ny).data;
  const samp = (x, z, c) => { const u = clamp((x - S.x0) / S.cell - .5, 0, S.nx - 1.001), v = clamp((-z - S.y0) / S.cell - .5, 0, S.ny - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, q = (i, j) => px[(j * S.nx + i) * 4 + c]; return lerp(lerp(q(i, j), q(i + 1, j), a), lerp(q(i, j + 1), q(i + 1, j + 1), a), b) / 255; };
  const sdf = (x, z) => samp(x, z, 0) * 8 - 2, flow = (x, z) => [samp(x, z, 1) * 2 - 1, -(samp(x, z, 2) * 2 - 1)];

  // ---------- 操作 ----------
  const P = { x: 0, z: 0, h: 1.5, yaw: 0, pitch: .115, vx: 0, vz: 0 }, look = { yaw: 0, pitch: .115 }, keys = {}; let drift = false, dir = 1, idle = 0, joy = null, tour = 0, push = 0, moved = false;
  const STOPS = [[0, 0, 0, .115], ...[29, 87, 137, 176].map(y => { let i = rt.findIndex(r => r[1] >= y), a = rt[i], b = rt[Math.min(i + 4, rt.length - 1)]; return [a[0], -a[1], lerp(-Math.atan2(b[0] - a[0], b[1] - a[1]), .086, y == 137 ? 0 : .8), y == 137 ? -.13 : .07]; })];
  const NAMES = [['月窗洞', ''], ['石峡', ''], ['莲池', ''], ['倒影洞', '有些花只开在倒影里，低头看水面'], ['镜月湖', '']]; const zoneOf = y => y < 21 ? 0 : y < 84 ? 1 : y < 128 ? 2 : y < 162 ? 3 : 4; let zone = 0;
  const nearest = () => { let b = 0, m = 1e9; rt.forEach((r, i) => { const d = Math.hypot(r[0] - P.x, r[1] + P.z); if (d < m) { m = d; b = i; } }); return b; };
  const go = i => { const s = STOPS[i]; fade = 0; P.x = s[0]; P.z = s[1]; P.vx = P.vz = 0; P.yaw = look.yaw = s[2]; P.pitch = look.pitch = s[3]; tour = nearest(); dir = 1; last.x = 1e9; };
  const setDrift = v => { drift = v; tour = nearest(); $('#drift').setAttribute('aria-pressed', v); };
  let fade = 0, hintT = 14; const hint = t => { $('#hint').textContent = t; $('#hint').style.opacity = t ? 1 : 0; };
  hint(touch ? '左半屏拖动前进，右半屏拖动环顾，轻点水面起涟漪' : 'W A S D 或方向键移动，拖动环顾，滚轮前进，点水面起涟漪');
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code; if (/^(Key[WASDQE]|Arrow|Shift)/.test(k)) { keys[k] = 1; idle = 0; if (drift && !/Key[QE]|Shift/.test(k)) setDrift(false); if (k.startsWith('Arrow')) e.preventDefault(); } if (k === 'KeyR') go(0); if (k === 'KeyF') setDrift(!drift); });
  addEventListener('keyup', e => delete keys[e.code]); addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
  const ptr = new Map();
  canvas.addEventListener('pointerdown', e => { canvas.focus({ preventScroll: true }); canvas.setPointerCapture(e.pointerId); const l = e.pointerType !== 'mouse' && e.clientX < innerWidth * .5 && !joy; const p = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, joy: l, far: 0 }; ptr.set(e.pointerId, p); if (l) joy = p; idle = 0; });
  canvas.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.far = Math.max(p.far, Math.hypot(p.x - p.sx, p.y - p.sy)); idle = 0;
    if (p.joy) { if (p.far > 8) { const s = $('#stick'); s.style.display = 'block'; s.style.left = p.sx + 'px'; s.style.top = p.sy + 'px'; s.firstElementChild.style.transform = `translate(${clamp(p.x - p.sx, -40, 40)}px,${clamp(p.y - p.sy, -40, 40)}px)`; if (drift) setDrift(false); } return; }
    const k = cam.fov * Math.PI / 180 / innerHeight * 1.15; look.yaw += dx * k; look.pitch = clamp(look.pitch + dy * k, -1.1, 1.05); lookHold = 3.5; });
  let lookHold = 0; const ray = new THREE.Raycaster();
  const up = e => { const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId); if (p.joy) { joy = null; $('#stick').style.display = 'none'; }
    if (p.far < 6 && e.type === 'pointerup') { ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam); const d = ray.ray.direction; if (d.y < -.01) { const t = -cam.position.y / d.y; if (t < 60) { ripple(cam.position.x + d.x * t, cam.position.z + d.z * t, 1.5); drop(.5); } } } };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); push = clamp(push - e.deltaY * .012, -5, 5); idle = 0; if (drift) setDrift(false); }, { passive: false });
  $('#drift').onclick = () => { setDrift(!drift); canvas.focus(); }; document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { go(+b.dataset.go); say(+b.dataset.go); canvas.focus(); });
  let sayT = 0; const say = i => { zone = i; const e = $('#place'); e.children[0].textContent = NAMES[i][0]; e.children[1].textContent = NAMES[i][1]; e.classList.add('on'); sayT = NAMES[i][1] ? 7 : 3.5; };

  // ---------- 声音: 全部由 WebAudio 合成 ----------
  let ac, out; function drop(g = .3) { if (!ac || ac.state !== 'running') return; const o = ac.createOscillator(), v = ac.createGain(), f = [523, 587, 698, 784, 880, 1047][R() * 6 | 0], t = ac.currentTime; o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + .06); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g * .16, t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + 1.6); o.connect(v).connect(out); o.start(); o.stop(t + 1.7); }
  $('#snd').onclick = async () => { const b = $('#snd'); try { if (!ac) { ac = new AudioContext(); out = ac.createGain(); out.connect(ac.destination); const dl = ac.createDelay(1), fb = ac.createGain(); dl.delayTime.value = .37; fb.gain.value = .42; out.connect(dl); dl.connect(fb).connect(dl); fb.connect(ac.destination);
      const n = ac.sampleRate * 6, bf = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = bf.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { l = (l + .02 * (R() * 2 - 1)) / 1.02; d[i] = l * 3.2; } for (let i = 0; i < 4000; i++) d[i] = lerp(d[n - 4000 + i], d[i], i / 4000); }
      const s = ac.createBufferSource(); s.buffer = bf; s.loop = true; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = .5; const v = ac.createGain(); v.gain.value = .32; const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = .11; lg.gain.value = 180; lfo.connect(lg).connect(bp.frequency); lfo.start(); s.connect(bp).connect(v).connect(ac.destination); s.start(); b.setAttribute('aria-pressed', true); }
    else if (ac.state === 'running') { await ac.suspend(); b.setAttribute('aria-pressed', false); } else { await ac.resume(); b.setAttribute('aria-pressed', true); } } catch { b.setAttribute('aria-pressed', false); } canvas.focus(); };

  // ---------- 后期 ----------
  const rtO = { type: THREE.HalfFloatType, depthBuffer: false }; let main, refl, chain = []; const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); tri.frustumCulled = false; const oc = new THREE.Camera();
  const pm = (f, u) => new THREE.ShaderMaterial({ vertexShader: POST.vs, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
  const v2 = () => ({ value: new THREE.Vector2() }), nt = () => ({ value: null });
  const mD = pm(POST.down, { t: nt(), px: v2(), first: { value: 0 } }), mU = pm(POST.up, { t: nt(), b: nt(), px: v2() }), mO = pm(POST.out, { t: nt(), b: nt(), px: v2(), uT: G.uT, fade: { value: 0 } });
  const pass = (m, t) => { tri.material = m; gl.setRenderTarget(t); gl.render(tri, oc); };
  let Q = Math.min(devicePixelRatio || 1, touch ? 1.4 : 1.6), W = 0, H = 0;
  function size() {
    const w = innerWidth || 1, h = innerHeight || 1; gl.setPixelRatio(1); gl.setSize(Math.max(2, w * Q | 0), Math.max(2, h * Q | 0), false); W = canvas.width; H = canvas.height; cam.aspect = w / h; cam.fov = cam.aspect < .8 ? 64 : 50; cam.updateProjectionMatrix();
    [main, refl, ...chain.flat()].forEach(t => t?.dispose()); main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }); refl = new THREE.WebGLRenderTarget(Math.max(2, W * .6 | 0), Math.max(2, H * .6 | 0), { type: THREE.HalfFloatType, samples: touch ? 0 : 2 });
    chain = []; for (let i = 0, a = W >> 1, b = H >> 1; i < 6 && a > 3 && b > 3; i++, a >>= 1, b >>= 1) chain.push([new THREE.WebGLRenderTarget(a, b, rtO), new THREE.WebGLRenderTarget(a, b, rtO)]); 
    wU.tR.value = refl.texture; fu.uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / H; dU.uH.value = H; last.x = 1e9; }
  const resize = size; resize(); let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(resize, 120); });
  const bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  function draw() {
    cam.updateMatrixWorld(); fu.uEye.value.copy(cam.position); cull();
    // 镜像相机渲染倒影
    mir.projectionMatrix.copy(cam.projectionMatrix); mir.projectionMatrixInverse.copy(cam.projectionMatrixInverse); mir.position.set(cam.position.x, -cam.position.y, cam.position.z); mir.rotation.set(-cam.rotation.x, cam.rotation.y, -cam.rotation.z, 'YXZ'); mir.updateMatrixWorld();
    wU.uTM.value.copy(bias).multiply(mir.projectionMatrix).multiply(mir.matrixWorldInverse);
    G.uClip.value = 1; water.visible = fx.visible = false; gl.setRenderTarget(refl); gl.clear(); gl.render(scene, mir); G.uClip.value = 0; water.visible = fx.visible = true;
    gl.setRenderTarget(main); gl.clear(); gl.render(scene, cam);
    let s = main; chain.forEach(([a], i) => { mD.uniforms.t.value = s.texture; mD.uniforms.px.value.set(1 / s.width, 1 / s.height); mD.uniforms.first.value = i ? 0 : 1; pass(mD, a); s = a; });
    for (let i = chain.length - 2; i >= 0; i--) { mU.uniforms.t.value = s.texture; mU.uniforms.b.value = chain[i][0].texture; mU.uniforms.px.value.set(1 / s.width, 1 / s.height); pass(mU, chain[i][1]); s = chain[i][1]; }
    mO.uniforms.t.value = main.texture; mO.uniforms.b.value = s.texture; mO.uniforms.px.value.set(1 / W, 1 / H); mO.uniforms.fade.value = fade; pass(mO, null);
  }

  // ---------- 每帧更新 ----------
  let wake = 0, drip = 2; const M = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
  const lil = S.items.filter(i => i[0].startsWith('lily') && !i[7]);
  function step(dt) {
    G.uT.value += dt; const T = G.uT.value; fade = Math.min(1, fade + dt * 1.1);
    let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); look.yaw += ((keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0)) * dt * 1.3;
    if (joy && joy.far > 8) { f -= clamp((joy.y - joy.sy) / 40, -1, 1); s += clamp((joy.x - joy.sx) / 40, -1, 1) * .7; } f += push * .35; push *= Math.exp(-dt * 2.2);
    P.h = clamp(P.h + ((keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0)) * dt * .9, .45, 2.8);
    let ax = 0, az = 0; const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), sp = keys.ShiftLeft || keys.ShiftRight ? 9 : 4.6;
    if (drift) { while (tour > 0 && tour < rt.length - 1 && Math.hypot(rt[tour][0] - P.x, rt[tour][1] + P.z) < 1.6) tour += dir; if (tour >= rt.length - 1) dir = -1, tour = rt.length - 2; if (tour <= 0) dir = 1, tour = 1; const g = rt[tour], l = Math.hypot(g[0] - P.x, -g[1] - P.z) + 1e-3; ax = (g[0] - P.x) / l * 1.75; az = (-g[1] - P.z) / l * 1.75; const n = rt[clamp(tour + dir * 4, 0, rt.length - 1)], w = -Math.atan2(n[0] - P.x, -(-n[1] - P.z)); if ((lookHold -= dt) < 0 && !ptr.size) { look.yaw += Math.atan2(Math.sin(w - look.yaw), Math.cos(w - look.yaw)) * dt * .7; look.pitch += ((zone == 3 ? -.10 : .05) - look.pitch) * dt * .4; } }
    else { ax = (-sy * f + cy * s) * sp; az = (-cy * f - sy * s) * sp; const c = flow(P.x, P.z); ax += moved ? c[0] * .10 : 0; az += moved ? c[1] * .10 : 0; } if (f || s || drift) moved = true;
    P.vx += (ax - P.vx) * Math.min(1, dt * 1.9); P.vz += (az - P.vz) * Math.min(1, dt * 1.9); const n = Math.ceil(Math.hypot(P.vx, P.vz) * dt / .1) || 1;
    for (let i = 0; i < n; i++) { P.x += P.vx * dt / n; P.z = clamp(P.z + P.vz * dt / n, -S.bounds[1], -S.bounds[0] - 2); P.x = clamp(P.x, -28.5, 28.5); const d = sdf(P.x, P.z), r = .46; if (d < r) { const e = .3; let gx = sdf(P.x + e, P.z) - sdf(P.x - e, P.z), gz = sdf(P.x, P.z + e) - sdf(P.x, P.z - e), l = Math.hypot(gx, gz); if (l > 1e-4) { gx /= l; gz /= l; P.x += gx * (r - d); P.z += gz * (r - d); const v = P.vx * gx + P.vz * gz; if (v < 0) { P.vx -= gx * v; P.vz -= gz * v; } } } }
    P.yaw += (look.yaw - P.yaw) * Math.min(1, dt * 9); P.pitch += (look.pitch - P.pitch) * Math.min(1, dt * 9);
    const b = calm ? 0 : 1, v = Math.hypot(P.vx, P.vz); cam.position.set(P.x, P.h + b * (Math.sin(T * .9) * .022 + Math.sin(T * 1.7) * .010), P.z); cam.rotation.set(P.pitch + b * Math.sin(T * .7) * .0035, P.yaw, b * Math.sin(T * .55) * .006 - (look.yaw - P.yaw) * .05 * b, 'YXZ');
    if ((wake -= dt * (v + .02)) < 0 && v > .3) { wake = .85; ripple(P.x + P.vx * .28 - sy * .6, P.z + P.vz * .28 - cy * .6, .55); }
    if ((drip -= dt) < 0) { drip = 1.2 + R() * 3; const a = P.yaw + (R() - .5) * 1.4, d = 3 + R() * 9, x = P.x - Math.sin(a) * d, z = P.z - Math.cos(a) * d; if (sdf(x, z) > .2) { ripple(x, z, .8); drop(.25); } }
    // 花瓣: 从花上飘落, 落水后随流漂走
    const L = lil.near ?? []; for (let i = 0; i < NP; i++) { const p = petals[i]; p.age = (p.age ?? 99) + dt; const dd = Math.hypot(p.x - P.x, p.z - P.z);
      if (p.y < -5 || dd > 26 || p.age > 70) { const o = L[R() * L.length | 0]; if (o && (i % 2 || R() < dt * .5)) { p.x = o[1] + (R() - .5) * 2; p.z = -o[2] + (R() - .5) * 2; p.y = i % 2 && p.age > 98 ? .02 : o[3] + 2.4 * o[5] + R(); p.r = R() * 6; p.s = .45 + R() * .5; p.age = R() * 8; } else { p.y = -9; } }
      else if (p.y > .02) { p.y -= dt * (.34 + .14 * Math.sin(T * 2 + p.seed * 9)); p.x += Math.sin(T * 1.3 + p.seed * 30) * dt * .35; p.z += Math.cos(T * 1.1 + p.seed * 20) * dt * .3; p.r += dt * .9; if (p.y <= .02) { p.y = .02; if (sdf(p.x, p.z) > .1) ripple(p.x, p.z, .35); else p.y = -9; } }
      else { const c = flow(p.x, p.z), sd = sdf(p.x, p.z); p.x += c[0] * dt * .32; p.z += c[1] * dt * .32; p.r += dt * .1 * Math.sin(p.seed * 50); if (sd < .12) p.y = -9; }
      const air = p.y > .03 ? 1 : 0; ee.set(air * Math.sin(T * 1.7 + p.seed * 9), p.r, air * Math.cos(T * 1.4 + p.seed * 7)); M.compose(pv.set(p.x, p.y, p.z), qq.setFromEuler(ee), sv.setScalar(p.s)); pMesh.setMatrixAt(i, M); }
    pMesh.instanceMatrix.needsUpdate = true;
    if (!(lil.t > T)) { lil.t = T + 1.5; lil.near = lil.filter(i => Math.hypot(i[1] - P.x, -i[2] - P.z) < 22); }
    const z = zoneOf(-P.z); if (z !== zone) say(z); if (sayT > 0 && (sayT -= dt) <= 0) $('#place').classList.remove('on');
    if (hintT > 0 && (hintT -= dt * (v > .5 ? 3 : 1)) <= 0) hint(''); idle += dt; $('#ui').classList.toggle('idle', idle > 5);
  }
  // ---------- 主循环与自适应分辨率 ----------
  let pt = performance.now(), acc = 0, cnt = 0, run = true, cool = 0;
  function frame(t) { if (run) requestAnimationFrame(frame); const raw = (t - pt) / 1000; pt = t; const dt = clamp(raw, .001, .05); step(dt); draw(); if (raw < .4) { acc += raw; cnt++; } if (cnt >= 40) { const a = acc / cnt; acc = cnt = 0; const mx = Math.min(devicePixelRatio || 1, touch ? 1.4 : 1.6); if (a > .026 && Q > .55) { Q = Math.max(.55, Q * .84); cool = 8; resize(); } else if (a < .0135 && Q < mx && --cool < 0) { Q = Math.min(mx, Q * 1.1); cool = 12; resize(); } } }
  const hot = window.claude?.hot; if (hot?.data?.p) { Object.assign(P, hot.data.p); look.yaw = P.yaw; look.pitch = P.pitch; zone = zoneOf(-P.z); } hot?.snapshot?.(() => ({ p: { x: P.x, z: P.z, h: P.h, yaw: P.yaw, pitch: P.pitch } }));
  step(.016); draw(); $('#load').classList.add('done'); setTimeout(() => $('#load')?.remove(), 1800);
  window.moonriver = { P, look, go, setDrift, sdf, gl, step, draw, keys, G, stop: () => run = false, setQ: q => { Q = q; resize(); }, show: () => fade = 1 };
  requestAnimationFrame(frame);
}
start().catch(e => { console.error(e); $('#msg').textContent = '场景没有加载成功，请刷新重试（需要支持 WebGL 2 的浏览器）'; });
