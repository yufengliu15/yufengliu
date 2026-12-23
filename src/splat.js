// The intro animation: SPUT, drawn in dots, walking over broken rock.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { $ } from "./dom.js";
import sput from "./assets/sput.json";

// 1 unit = 100 mm. X forward, Y left, Z up. Link lengths from SPUTv2/kinematics.py.
const A1 = 0.1, L1 = 0.606, L2 = 1.111, L4 = 1.181, FOOT = 0.2;
const canvas = $("#splat");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
camera.up.set(0, 0, 1);
camera.position.set(6.2, -11.2, 5.0);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0.1, 0, 1.25);
controls.enableZoom = controls.enablePan = false;
controls.enableDamping = true;
controls.minPolarAngle = 0.9;
controls.maxPolarAngle = 1.5;

/* Soft gaussian dots. The ground is drawn twice: black discs that only write depth,
   so near rock hides what is behind it, then its dots. SPUT is see-through. */
const SPUT_DOTS = 3100, GROUND_DOTS = 90000;
const PERIOD = 24;
const shared = { uScale: { value: 1 }, uShift: { value: 0 } };
function material(size, gain, ...flags) {
  const depth = flags.includes("DEPTH");
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uSize: { value: size }, uGain: { value: gain } },
    defines: Object.fromEntries(flags.map((f) => [f, 1])),
    transparent: !depth, depthWrite: depth, colorWrite: !depth,
    blending: depth ? THREE.NoBlending : THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 nrm;
      uniform float uScale, uShift, uSize, uGain;
      varying float vA;
      void main() {
        vec3 p = position;
        #ifdef TERRAIN
          p.x = mod(p.x - uShift + ${(PERIOD / 2).toFixed(1)}, ${PERIOD.toFixed(1)}) - ${(PERIOD / 2).toFixed(1)};
        #endif
        vec4 w = modelMatrix * vec4(p, 1.);
        vec3 n = normalize(mat3(modelMatrix) * nrm);
        vec3 toEye = normalize(cameraPosition - w.xyz);
        float facing = dot(n, toEye);
        vec4 mv = viewMatrix * w;
        vA = uGain * .6 * smoothstep(-.02, .02, facing);
        float size = uSize;
        #ifdef TERRAIN
          float r = length(w.xy * vec2(1., .92));
          vA *= 1. - smoothstep(4.5, 11.5, r);
        #endif
        #ifdef MARK
          vA = uGain * nrm.x; size = uSize * nrm.y;
        #endif
        #ifdef DEPTH
          mv.z -= .12; size = uSize * 2.1;
          if (facing < -.05) size = 0.;
        #endif
        gl_Position = projectionMatrix * mv;
        gl_PointSize = size * uScale / -mv.z;
        if (vA < .012 || size == 0.) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `
      varying float vA;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        if (r > 1.) discard;
        gl_FragColor = vec4(vec3(1.), min(vA * exp(-r * r * 2.6) * 1.5, 1.));
      }`,
  });
}
/* Visible dots share the full cloud's points through an index sorted coarse to fine:
   the first N entries are evenly spaced for any N, so the draw range sets the dot count. */
function ordered(full, gaps) {
  const p = full.attributes.position.array, n = p.length / 3;
  const queue = Uint32Array.from({ length: n }, (_, i) => i);
  let seed = 5;
  for (let i = n - 1; i > 0; i--) {
    seed = (seed * 48271) % 2147483647;
    const j = seed % (i + 1), t = queue[i];
    queue[i] = queue[j]; queue[j] = t;
  }
  full.computeBoundingBox();
  const { min, max } = full.boundingBox;
  const index = new Uint32Array(n), taken = new Uint8Array(n), next = new Int32Array(n);
  let count = 0;
  for (const gap of gaps) {
    const size = (k) => Math.floor((max[k] - min[k]) / gap) + 3;
    const nx = size("x"), ny = size("y"), head = new Int32Array(nx * ny * size("z")).fill(-1);
    const cell = (i) => Math.floor((p[i * 3] - min.x) / gap) + 1
      + nx * (Math.floor((p[i * 3 + 1] - min.y) / gap) + 1 + ny * (Math.floor((p[i * 3 + 2] - min.z) / gap) + 1));
    const put = (i) => { const c = cell(i); next[i] = head[c]; head[c] = i; };
    const near = (i) => {
      const c = cell(i), x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
      for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
        for (let j = head[c + dx + nx * (dy + ny * dz)]; j >= 0; j = next[j])
          if ((p[j * 3] - x) ** 2 + (p[j * 3 + 1] - y) ** 2 + (p[j * 3 + 2] - z) ** 2 < gap * gap) return true;
      return false;
    };
    for (let k = 0; k < count; k++) put(index[k]);
    for (const i of queue) if (!taken[i] && !near(i)) { taken[i] = 1; index[count++] = i; put(i); }
  }
  for (const i of queue) if (!taken[i]) index[count++] = i;
  const g = new THREE.BufferGeometry();
  for (const k of ["position", "nrm"]) g.setAttribute(k, full.attributes[k]);
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}
function points(geo, mat) {
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}
function geometry(pos, nrm) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("nrm", new THREE.Float32BufferAttribute(nrm, 3));
  return g;
}
// SPUT's surface, sampled from the CAD meshes in SPUTv2/housing. 10 bytes per dot.
const ROBOT_GAPS = [0.3, 0.2, 0.14, 0.1, 0.07, 0.05, 0.036];
function decode(b64, side = 1) {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer), pos = [], nrm = [];
  for (let o = 0; o < bytes.length; o += 10)
    for (let k = 0; k < 3; k++) {
      const s = k === 1 ? side : 1;
      pos.push((s * view.getInt16(o + k * 2, true)) / 1000);
      nrm.push((s * view.getInt8(o + 6 + k)) / 127);
    }
  return ordered(geometry(pos, nrm), ROBOT_GAPS);
}

/* terrain: broken stepping stones with gaps, repeating every PERIOD along X */
const CELL = 0.8, NX = PERIOD / CELL;
const hash = (i, j, k) => {
  let h = Math.imul(((i % NX) + NX) % NX, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function height(x, y) {
  const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL);
  let d1 = 9, d2 = 9, si = 0, sj = 0, sx = 0, sy = 0;
  for (let i = ci - 1; i <= ci + 1; i++)
    for (let j = cj - 1; j <= cj + 1; j++) {
      const px = (i + 0.12 + 0.76 * hash(i, j, 1)) * CELL, py = (j + 0.12 + 0.76 * hash(i, j, 2)) * CELL;
      const d = Math.hypot(x - px, y - py);
      if (d < d1) { d2 = d1; d1 = d; si = i; sj = j; sx = x - px; sy = y - py; }
      else if (d < d2) d2 = d;
    }
  const a = (2 * Math.PI) / PERIOD;
  const swell = 0.2 * Math.sin(3 * a * x + 0.6 * y) + 0.12 * Math.sin(7 * a * x - 0.9 * y);
  const path = Math.min(1, Math.max(0, (y - 1.8) / 2.5)); // taller rock only behind SPUT
  if (d2 - d1 < 0.07 || hash(si, sj, 3) < 0.1) return swell - 0.55 + 0.05 * hash(si, sj, 4);
  const tall = 0.42 + 1.25 * path * hash(si, sj, 6);
  const tilt = (hash(si, sj, 7) - 0.5) * 0.45 * sx + (hash(si, sj, 8) - 0.5) * 0.45 * sy;
  return swell + tall * hash(si, sj, 5) + tilt;
}
{
  const pos = [], nrm = [], step = 0.056, e = 0.03;
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let x = 0; x < PERIOD; x += step)
    for (let y = -4.2; y < 9.5; y += step) {
      const px = x + (rnd() - 0.5) * step, py = y + (rnd() - 0.5) * step, h = height(px, py);
      const gx = (height(px + e, py) - height(px - e, py)) / (2 * e), gy = (height(px, py + e) - height(px, py - e)) / (2 * e);
      const l = Math.hypot(gx, gy, 1);
      pos.push(px, py, h);
      nrm.push(-gx / l, -gy / l, 1 / l);
      // fill rock faces, which a height grid alone leaves empty
      const drop = h - Math.min(height(px + step, py), height(px - step, py), height(px, py + step), height(px, py - step));
      for (let z = step; z < drop; z += step) {
        pos.push(px + (rnd() - 0.5) * 0.03, py + (rnd() - 0.5) * 0.03, h - z + (rnd() - 0.5) * step);
        nrm.push(-gx / l, -gy / l, 1 / l);
      }
    }
  const rock = geometry(pos, nrm); // all of it goes in the depth mask, so the ground stays solid
  const dots = ordered(rock, [0.9, 0.6, 0.42, 0.3, 0.21, 0.15, 0.11, 0.08]);
  dots.setDrawRange(0, GROUND_DOTS);
  scene.add(points(rock, material(0.034, 1, "TERRAIN", "DEPTH")), points(dots, material(0.042, 0.5, "TERRAIN")));
}

/* robot */
const dog = new THREE.Group(), robotMat = material(0.044, 1.6);
const torso = decode(sput.body);
dog.add(points(torso, robotMat));
scene.add(dog);
const parts = {};
for (const s of [1, -1]) parts[s] = Object.fromEntries(["joint", "thigh", "shin"].map((k) => [k, decode(sput[k], s)]));
// crawl gait: one foot in the air at a time
const legs = [[-1.031, 1, 0], [1.029, 1, 0.25], [-1.031, -1, 0.5], [1.029, -1, 0.75]].map(([hx, s, phase]) => {
  const roll = new THREE.Group(), thigh = new THREE.Group(), shin = new THREE.Group();
  roll.position.set(hx, s * 0.394, 0);
  thigh.position.set(0, s * L1, -A1);
  shin.position.set(0, 0, -L2);
  roll.add(points(parts[s].joint, robotMat), thigh);
  thigh.add(points(parts[s].thigh, robotMat), shin);
  shin.add(points(parts[s].shin, robotMat));
  dog.add(roll);
  return { hx, s, phase, roll, thigh, shin, foot: null, from: null, to: null, swing: false };
});
const total = (g) => g.index.count;
const legClouds = [1, -1].flatMap((s) => Object.values(parts[s])); // each drawn on two legs
const legTotal = 2 * legClouds.reduce((n, g) => n + total(g), 0), robotTotal = total(torso) + legTotal;
function setRobot(n) {
  // at low counts legs get extra dots, or they vanish into the rock
  const full = total(torso) / robotTotal, body = Math.round(n * (0.2 + (full - 0.2) * (n / robotTotal)));
  torso.setDrawRange(0, body);
  for (const g of legClouds) g.setDrawRange(0, Math.round(((n - body) * total(g)) / legTotal));
}
setRobot(SPUT_DOTS);

const CYCLE = 2.1, STRIDE = 0.92, AIR = 0.23, SPEED = STRIDE / CYCLE, STAND = 1.78;

/* Foothold choice: start at the default landing spot, score nearby spots for
   flatness and distance, take the best. */
const RING = Array.from({ length: 8 }, (_, i) => [0.17 * Math.cos((i * Math.PI) / 4), 0.17 * Math.sin((i * Math.PI) / 4)]);
function choose(x, y, near) {
  const options = [];
  for (let dx = -0.4; dx <= 0.41; dx += 0.1)
    for (let dy = -0.2; dy <= 0.21; dy += 0.1) {
      const h = height(x + dx, y + dy);
      let lo = h, hi = h;
      for (const [a, b] of RING) { const q = height(x + dx + a, y + dy + b); lo = Math.min(lo, q); hi = Math.max(hi, q); }
      options.push({ x: x + dx, y: y + dy, z: hi, cost: (hi - lo) * 4 + Math.hypot(dx, dy) * 0.5 + Math.abs(hi - near) * 0.5 });
    }
  return options.reduce((a, b) => (b.cost < a.cost ? b : a));
}

const marks = geometry(new Float32Array(3 * 12), new Float32Array(3 * 12));
scene.add(points(marks, material(0.075, 1, "MARK")));
function drawMarks(bodyX) {
  const p = marks.attributes.position, n = marks.attributes.nrm;
  n.array.fill(0);
  const leg = legs.find((l) => l.swing);
  if (leg) {
    const fade = Math.min(1, leg.t * 5) * Math.min(1, (1 - leg.t) * 6 + 0.25);
    let i = 0;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * 2 * Math.PI;
      p.setXYZ(i, leg.to.x - bodyX + 0.24 * Math.cos(a), leg.to.y + 0.24 * Math.sin(a), leg.to.z + 0.09);
      n.setXYZ(i++, fade, 1, 0);
    }
  }
  p.needsUpdate = n.needsUpdate = true;
}

const body = { x: 0, z: 0, pitch: 0, roll: 0, ready: false };
let clock = 0;
const local = new THREE.Vector3(), inverse = new THREE.Matrix4();
function step(dt) {
  clock += dt;
  body.x = SPEED * clock;
  for (const leg of legs) {
    const u = (((clock / CYCLE - leg.phase) % 1) + 1) % 1;
    const plant = (x) => { const y = leg.s * 1.0; return choose(x, y, height(x, y)); };
    if (!leg.foot) leg.foot = plant(body.x + leg.hx);
    if (u < AIR) {
      if (!leg.swing) {
        leg.swing = true;
        leg.from = leg.foot;
        const hipAtLanding = body.x + leg.hx + SPEED * CYCLE * (AIR - u);
        leg.to = plant(hipAtLanding + 0.5 * STRIDE * (1 - AIR));
      }
      const t = (leg.t = u / AIR), e = t * t * (3 - 2 * t), { from, to } = leg;
      const lift = 0.28 + Math.max(0, to.z - from.z) * 0.5;
      leg.foot = {
        x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e,
        z: from.z + (to.z - from.z) * Math.min(1, e * 1.35) + lift * Math.sin(Math.PI * t),
      };
    } else if (leg.swing) { leg.swing = false; leg.foot = leg.to; }
  }
  const g = legs.map((l) => (l.swing ? l.from.z + (l.to.z - l.from.z) * l.t : l.foot.z));
  const want = {
    z: (g[0] + g[1] + g[2] + g[3]) / 4 + STAND,
    pitch: -0.75 * Math.atan((g[1] + g[3] - g[0] - g[2]) / 2 / 2.06),
    roll: 0.6 * Math.atan((g[0] + g[1] - g[2] - g[3]) / 2 / 2),
  };
  const k = body.ready ? 1 - Math.exp(-dt * 5) : 1;
  for (const key in want) body[key] += (want[key] - body[key]) * k;
  body.ready = true;
}
const clamp1 = (v) => Math.max(-1, Math.min(1, v));
function pose() {
  dog.position.set(0, -0.07 * Math.sin((clock / CYCLE) * 2 * Math.PI), body.z);
  dog.rotation.set(body.roll, body.pitch, 0);
  dog.updateMatrixWorld(true);
  inverse.copy(dog.matrixWorld).invert();
  for (const leg of legs) {
    local.set(leg.foot.x - body.x, leg.foot.y, leg.foot.z + FOOT).applyMatrix4(inverse).sub(leg.roll.position);
    // same closed-form IK as kinematics.py: x down, y toward the body, z backward
    const x = -local.z, y = -leg.s * local.y, z = -local.x;
    const E = Math.sqrt(Math.max(x * x + y * y - L1 * L1, 0.01)), A = E - A1;
    const D = Math.min(Math.hypot(A, z), 0.998 * (L2 + L4));
    const t3 = Math.PI - Math.acos(clamp1((L2 * L2 + L4 * L4 - D * D) / (2 * L2 * L4)));
    const t2 = -Math.atan2(z, A) - Math.acos(clamp1((L2 * L2 + D * D - L4 * L4) / (2 * L2 * D)));
    const t1 = Math.atan2(y, x) - Math.atan2(-L1, E);
    leg.roll.rotation.x = -leg.s * t1;
    leg.thigh.rotation.y = -t2;
    leg.shin.rotation.y = -t3;
  }
  shared.uShift.value = body.x % PERIOD;
  drawMarks(body.x);
}

function resize() {
  const w = innerWidth, h = innerHeight, narrow = w < 760;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = narrow ? 44 : 28;
  // keep SPUT clear of the text: right of it on wide screens, above it on phones
  camera.setViewOffset(w, h, narrow ? 0 : -0.13 * w, narrow ? 0.17 * h : 0.06 * h, w, h);
  shared.uScale.value = (h * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360));
}
addEventListener("resize", () => { resize(); if (still) draw(); });

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
function draw() { pose(); controls.update(); renderer.render(scene, camera); }
resize();
for (let i = 0; i < 260; i++) step(1 / 60);
if (still) {
  controls.enableDamping = false;
  controls.addEventListener("change", () => renderer.render(scene, camera));
  draw();
} else {
  let last = 0;
  renderer.setAnimationLoop((t) => {
    const dt = Math.min((t - last) / 1000, 0.05);
    last = t;
    if (canvas.hidden) return;
    step(dt);
    draw();
  });
}
