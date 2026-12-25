import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/* ---------- Settings that are safe to tweak ---------- */
const HOPPERS = 3, STARS = 5, WARM_SECONDS = 5, PERCH_SECONDS = 4;
const HIDES = 3, FOUND_PERCH_SECONDS = 1.5, HIDDEN_SECONDS = 6, HINT_SECONDS = 6; // hide-and-seek: rounds, time on the hand after each find, how long it only hoots before it peeks out, wait before sparkles show the way
const STARS_AGAIN = 8, HIDES_AGAIN = 5; // the same two games when they are chosen from the menu
const CALL_SECONDS = 10; // how long the owl looks out for a hand after the bell
const COPIES = 5; // rounds of Copycat: the last one has this many moves
const FETCHES = 2; // how many times the owl brings the toy mouse before it earns its graduation cap
const REACH_NEAR = 0.44, REACH_FAR = 0.55; // meters from the player to the nest: short or seated players, tall standing players
const GRAB_FRESH = 0.16, GRAB_HELD = 0.08, GRAB_AIM = 0.07, FEED_RADIUS = 0.08; // how forgiving grasshopper grabbing and feeding are
// Owl colors as [dark, main, light]. Each new egg gets the next one in a shuffled order. Add new ones at the end (16 at most): the links to
// people's owls count lines, so moving or removing one gives some of those owls another color. The same goes for the names below.
const OWL_COLORS = [
  [0x35477a, 0x5f7bb5, 0x93aadf], // blue
  [0x1f5a5c, 0x3f9a94, 0x86cfc4], // teal
  [0x4a2f70, 0x8560b0, 0xb898dc], // purple
  [0x7a2848, 0xc25878, 0xec9ab0], // rose
  [0x5a3420, 0x9a6540, 0xcfa077], // brown
  [0x3d4254, 0x7f889c, 0xbcc5d8], // silver
];
// Toy mouse colors as [body, ears and tail]. Every owl has its own.
const TOY_COLORS = [
  [0xff5fa2, 0xffe066], // pink and yellow
  [0x21b8c4, 0xff8a3d], // turquoise and orange
  [0x9bd63a, 0x8a4fd0], // lime and purple
  [0xff8126, 0x3b7de0], // orange and blue
  [0x9a5be0, 0x6fe3b4], // purple and mint
  [0xf0483e, 0xfff1da], // red and cream
];
const TOSS_NEAR = 0.8, TOSS_FAR = 2.2; // meters from the player: how far the toy mouse goes, from a gentle drop to a strong throw
// Every owl gets a first name (one word) and a last name. Add new ones at the end (up to 256 first names and 512 last names).
const NAMES_A = ['Biscuit', 'Pickle', 'Waffle', 'Juniper', 'Pebble', 'Mango', 'Clover', 'Noodle', 'Maple', 'Ziggy', 'Pumpkin', 'Dumpling', 'Tater', 'Olive', 'Crouton', 'Peanut', 'Mochi', 'Nugget', 'Sprout', 'Truffle',
  'Button', 'Acorn', 'Pretzel', 'Figgy', 'Doodle', 'Gizmo', 'Bramble', 'Hazel', 'Sprinkles', 'Turnip', 'Bubbles', 'Churro', 'Marshmallow', 'Fern', 'Tofu', 'Professor', 'Captain', 'Kiwi', 'Snickerdoodle', 'Muffin'];
const NAMES_B = ['McHoots', 'Comet', 'Moonbeam', 'Thunder', 'Whisper', 'Starling', 'Drizzle', 'Lantern', 'Tumble', 'Hootington', 'Featherbottom', 'Fluffington', 'Von Hoot', 'Owlsworth', 'Beaksley', 'Wingfield', 'Nightfeather', 'Puddlejump',
  'O\'Feathers', 'Snugglewing', 'Twigsworth', 'Hootenanny', 'Fuzzbottom', 'Starwhisker', 'McFluff', 'Talonbury', 'Thistledown', 'Wobbleton', 'Moonwhistle', 'Hoo', 'Swoopington', 'Nestlebrook', 'Bumbleton', 'Whooferton', 'Pinecone', 'the Magnificent'];

/* ---------- Basics ---------- */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp, rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.xr.enabled = true;
// Newer browsers have two ways to draw to the headset, and three picks the newer one. There three smooths the edges itself, which is only quick
// with this extension (Meta's browser has it). Without it, as in Wolvic's Chromium version, that costs extra for every picture, so the game
// hides the newer way from three and the browser smooths the edges.
if (globalThis.XRWebGLBinding && !renderer.extensions.has('WEBGL_multisampled_render_to_texture')) Reflect.deleteProperty(XRWebGLBinding.prototype, 'createProjectionLayer');
renderer.xr.setReferenceSpaceType('local-floor');
document.getElementById('stage').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const BG = new THREE.Color(0x27304f);
scene.background = BG;
const camera = new THREE.PerspectiveCamera(45, 1, 0.02, 30);
const air = new THREE.HemisphereLight(0xfff4e0, 0x56607f, 2.3); scene.add(air);
const sun = new THREE.DirectionalLight(0xffe2b8, 2.2); sun.position.set(1.5, 4, 2.5); scene.add(sun);

// Everything in the game lives in `root`: origin = nest, +z = toward the player.
const root = new THREE.Group(); scene.add(root);
// Matte things use the simple kind of material, which is quicker to draw. Only shiny ones (low roughness) need the full kind.
const mat = (color, { roughness = 0.85, ...o } = {}) => roughness < 0.5 ? new THREE.MeshStandardMaterial({ color, roughness, ...o }) : new THREE.MeshLambertMaterial({ color, ...o });
const recolored = color => { const m = mat(color); m.userData.changes = true; return m; }; // for things that get a new color during play
const painted = mat(0xffffff, { vertexColors: true });
const mesh = (g, m, parent, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]) => {
  if (g === ball && !parent.closeUp) { const big = Math.max(...s); g = big < 0.005 ? ballTiny : big < 0.013 ? ballSmall : ball; } // small things need less detail, except on the owl's face
  const o = new THREE.Mesh(g, m); o.position.set(...p); o.scale.set(...s); o.rotation.set(...r); parent.add(o); return o;
};
const ball = new THREE.SphereGeometry(1, 28, 20), ballSmall = new THREE.SphereGeometry(1, 18, 13), ballTiny = new THREE.SphereGeometry(1, 11, 8), cone = new THREE.ConeGeometry(1, 1, 14);

/* ---------- Stump and nest ---------- */
const stump = new THREE.Group(); root.add(stump);
const trunk = mesh(new THREE.CylinderGeometry(0.15, 0.19, 1, 18), mat(0x6d4c3d), stump);
const stumpTop = new THREE.Group(); stump.add(stumpTop);
mesh(new THREE.CylinderGeometry(0.147, 0.147, 0.012, 24), mat(0xd6ad7b), stumpTop, [0, -0.052, 0]);
mesh(new THREE.TorusGeometry(0.1, 0.003, 6, 30), mat(0xa77c52), stumpTop, [0, -0.045, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
{
  const n = 110, twigs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0035, 0.0025, 0.1, 5), mat(0xffffff), n);
  const d = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 * 5, t = rand(0, 1);
    d.position.set(Math.cos(a) * (0.066 + t * 0.03), -0.035 + t * 0.045, Math.sin(a) * (0.066 + t * 0.03));
    d.rotation.set(Math.PI / 2 + rand(-0.3, 0.3), 0, a + rand(-0.35, 0.35), 'XYZ');
    d.updateMatrix(); twigs.setMatrixAt(i, d.matrix);
    twigs.setColorAt(i, c.set(pick([0x8a6242, 0xa67c52, 0x73503a, 0xc29a68])));
  }
  stump.add(twigs);
  mesh(ball, mat(0x73503a), stumpTop, [0, -0.035, 0], [0.075, 0.018, 0.075]); fuse(stumpTop);
}

/* ---------- Egg ---------- */
const egg = new THREE.Group(); root.add(egg);
const shellMat = mat(0xf6ead2, { emissive: 0xff9a3d, emissiveIntensity: 0, roughness: 0.5, side: THREE.DoubleSide });
const R = 0.062;
const eggPoint = (th, ph, k = 1) => { // th from top
  const r = R * Math.sin(th) * (1 - 0.13 * Math.cos(th)) * k;
  return V(r * Math.cos(ph), R * 1.3 * Math.cos(th) * k, r * Math.sin(ph));
};
const eggOut = (th, ph) => { const e = eggPoint(th, ph); return eggPoint(th + 0.01, ph).sub(e).cross(eggPoint(th, ph + 0.01).sub(e)).normalize().negate(); }; // which way the shell faces there
const zig = ph => 1.35 + 0.13 * Math.asin(Math.sin(ph * 9)) / 1.57;
function shell(top) {
  const g = new THREE.BufferGeometry(), p = [], n = [], ix = [], W = 72, H = 18;
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    const ph = i / W * Math.PI * 2, z = zig(ph), th = top ? z * j / H : z + (Math.PI - z) * j / H;
    p.push(...eggPoint(th, ph)); n.push(...(th < 0.02 ? [0, 1, 0] : th > 3.12 ? [0, -1, 0] : eggOut(th, ph)));
    if (i < W && j < H) { const a = j * (W + 1) + i, b = a + W + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix);
  return new THREE.Mesh(g, shellMat);
}
const eggTop = shell(true), eggBottom = shell(false); egg.add(eggTop, eggBottom);
const spotMat = recolored(0x8fa7c9);
{ // The spots are cut from the shell's own curve, a hair above it, so they look painted on
  const p = [], n = [], ix = [], RINGS = 5, AROUND = 28;
  [[0.55, 1.2, 8], [0.9, 2.2, 7.4], [0.8, 0.3, 8.4], [1.05, 1.5, 7], [0.7, 3.6, 8], [1, 4.8, 8.6], [0.6, 5.5, 7.2]].forEach(([th, ph, mm], k) => {
    const q = eggPoint(th, ph), out = eggOut(th, ph), a = V(0, 1, 0).cross(out).normalize(), b = out.clone().cross(a), first = p.length / 3;
    for (let j = 0; j <= RINGS; j++) for (let i = 0; i < AROUND; i++) {
      const t = i / AROUND * Math.PI * 2, r = mm / 1000 * j / RINGS * (1 + 0.05 * Math.sin(2 * t + k * 2) + 0.018 * Math.sin(3 * t + k)), c = q.clone().addScaledVector(a, Math.cos(t) * r).addScaledVector(b, Math.sin(t) * r); // not quite round, like a real egg's
      const T = Math.acos(clamp(c.y / (R * 1.3), -1, 1)), P = Math.atan2(c.z, c.x), up = eggOut(T, P);
      p.push(...eggPoint(T, P).addScaledVector(up, 0.00016)); n.push(...up);
      if (j) { const w = first + (j - 1) * AROUND, v = first + j * AROUND, i2 = (i + 1) % AROUND; ix.push(w + i, v + i, v + i2, w + i, v + i2, w + i2); }
    }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); eggTop.add(new THREE.Mesh(g, spotMat));
}
const crackPts = [];
for (let i = 0; i <= 144; i++) { const ph = Math.PI / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) / 72 * Math.PI; crackPts.push({ ph, p: eggPoint(zig(ph), ph, 1.012) }); }
const crackDots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0022, 6, 5), new THREE.MeshBasicMaterial({ color: 0x5b3a22 }), crackPts.length);
crackPts.forEach((c, i) => crackDots.setMatrixAt(i, new THREE.Matrix4().setPosition(c.p))); crackDots.frustumCulled = false; crackDots.count = 0; egg.add(crackDots);

/* ---------- Owl ---------- */
function fuse(group) { // joins a group's own meshes into as few as possible, so the headset has fewer things to draw
  const parts = group.children.filter(o => o.isMesh), plain = m => m.isMeshLambertMaterial && !m.vertexColors && !m.userData.changes && !m.emissive.getHex();
  const kind = o => plain(o.material) ? painted : o.material; // matte colors are painted onto the shape itself, so different colors can share one mesh
  for (const m of new Set(parts.map(kind))) {
    const same = parts.filter(o => kind(o) === m); if (same.length < 2) continue;
    const joined = mergeGeometries(same.map(o => {
      o.updateMatrix(); const g = o.geometry.clone().applyMatrix4(o.matrix), c = o.material.color, n = g.attributes.position.count; if (m !== painted) return g;
      g.deleteAttribute('uv'); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3)); return g;
    }));
    group.remove(...same); group.add(new THREE.Mesh(joined, m));
  }
}
const owl = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(); head.closeUp = true; root.add(owl); owl.add(body); body.add(head);
const apricot = mat(0xf0a052, { roughness: 0.6 }), black = mat(0x17151f, { roughness: 0.15 }), pupilMat = mat(0x17151f) /* matte, so no reflection sits next to the gleam */, lidMat = recolored(0xffffff);
const amber = mat(0xffc13b, { roughness: 0.3, emissive: 0xff9d00, emissiveIntensity: 0.25 }), white = new THREE.MeshBasicMaterial({ color: 0xffffff });
const plumage = mat(0xffffff, { vertexColors: true });
// Paint is mixed from six numbers: a fixed red, green and blue, plus how much of the owl's dark, main and light color to add.
// That way the whole owl can change color without being rebuilt.
const DARK = [0, 0, 0, 1, 0, 0], MAIN = [0, 0, 0, 0, 1, 0], LIGHT = [0, 0, 0, 0, 0, 1], paint = c => [...new THREE.Color(c).toArray(), 0, 0, 0];
const CREAM = paint(0xfff1da), PEACH = paint(0xf4b978), TAN = paint(0xf0a052);
const mix = (a, b, t) => { t = clamp(t, 0, 1); return a.map((v, i) => v + (b[i] - v) * t); }, ss = THREE.MathUtils.smoothstep;
function form(w, h, shape, color, front) { // a ball pushed into shape and painted point by point; front = finest detail facing the player
  let g = new THREE.SphereGeometry(1, w, h); if (front) g.rotateX(Math.PI / 2);
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-5);
  const p = g.attributes.position, fixed = [], dyed = [];
  for (let i = 0; i < p.count; i++) { const d = V().fromBufferAttribute(p, i).normalize(), q = shape(d), c = color(q, d); p.setXYZ(i, q.x, q.y, q.z); fixed.push(...c.slice(0, 3)); dyed.push(...c.slice(3)); }
  g.setAttribute('fixed', new THREE.Float32BufferAttribute(fixed, 3)); g.setAttribute('dyed', new THREE.Float32BufferAttribute(dyed, 3)); g.computeVertexNormals(); return g;
}
const feather = (len, w, thick, from, to, edge, point = 0.5) => form(10, 7, d => { // hangs down from its root
  const t = (1 - d.y) / 2; return V(d.x * w * (1 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.15)) - (t > 0.7 ? (t - 0.7) * point : 0)), -len * t, d.z * thick);
}, p => { const t = -p.y / len, c = mix(from, to, ss(t, 0.2, 1)); return edge ? mix(c, edge, ss(t, 0.8, 0.97)) : c; });
const slim = y => 1 - 0.16 * y - 0.1 * y * y; // narrower toward the shoulders
mesh(form(52, 36, d => V(d.x * 0.0485 * slim(d.y), 0.054 + d.y * 0.057, d.z * 0.044 * slim(d.y)),
  (p, d) => mix(mix(DARK, MAIN, ss(p.y, 0, 0.075)), CREAM, ss(d.z, 0.1, 0.2) * (1 - ss(Math.hypot(p.x / 0.0365, (p.y - 0.062) / 0.056), 0.9, 1.06))), true), plumage, body);
[[0.092, 4], [0.079, 5], [0.066, 4], [0.053, 5], [0.041, 4]].forEach(([y, n], row) => { // overlapping chest feathers
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.0145, dy = (y - 0.054) / 0.057, k = slim(dy), q = 1 - dy * dy - (x / (0.0485 * k)) ** 2; if (q <= 0) continue;
    mesh(feather(0.021, 0.0072, 0.0024, CREAM, mix(CREAM, PEACH, 0.35 + 0.1 * row), mix(PEACH, TAN, 0.75), 0), plumage, body, [x, y + 0.003, Math.sqrt(q) * 0.044 * k - 0.0012], [1, 1, 1], [-0.1 - dy * 0.7, x * 13, 0]);
  }
});
fuse(body);
const tail = new THREE.Group(); tail.position.set(0, 0.034, -0.034); tail.rotation.x = 0.95; body.add(tail);
[-2, -1, 0, 1, 2].forEach(i => mesh(feather(0.046 - Math.abs(i) * 0.004, 0.0085, 0.0022, DARK, MAIN, LIGHT), plumage, tail, [i * 0.003, 0, -Math.abs(i) * 0.0012], [1, 1, 1], [0, 0, i * 0.17])); fuse(tail);
const feet = [-1, 1].map(s => {
  const f = new THREE.Group(); f.position.set(s * 0.018, 0.003, 0.022); body.add(f);
  [-0.42, 0, 0.42].forEach(a => mesh(ball, apricot, f, [Math.sin(a) * 0.011, 0, Math.cos(a) * 0.011], [0.0038, 0.0036, 0.0095], [0, a, 0])); mesh(ball, apricot, f, [0, 0.001, -0.004], [0.0038, 0.0036, 0.005]); fuse(f); return f;
});
head.position.set(0, 0.106, 0.002);
// Heart-shaped face: how far a point is outside (+) or inside (-) its outline
const blend = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); };
const faceEdge = (x, y) => blend(blend(Math.hypot(x - 0.0205, y - 0.0195) - 0.0225, Math.hypot(x + 0.0205, y - 0.0195) - 0.0225, 0.004), Math.hypot(x, y - clamp(y, 0.001, 0.006)) - 0.0125, 0.012);
const onHead = (across, turn) => V(Math.cos(turn) * Math.sin(across) * 0.0525, 0.019 + Math.sin(turn) * Math.sin(across) * 0.043 * (1 - 0.05 * Math.sin(turn) * Math.sin(across)), Math.cos(across) * 0.046);
const outline = new Map(); // where the face ends in each direction, so rings of points can follow it for a clean edge
const faceEnds = turn => {
  const key = turn.toFixed(4); if (outline.has(key)) return outline.get(key);
  let lo = 0, hi = 1.45; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2, p = onHead(m, turn); if (faceEdge(p.x, p.y) < 0) lo = m; else hi = m; } outline.set(key, lo); return lo;
};
mesh(form(84, 52, d => {
  const u = Math.acos(clamp(d.z, -1, 1)) / Math.PI, turn = Math.hypot(d.x, d.y) < 1e-6 ? 0 : Math.atan2(d.y, d.x), end = faceEnds(turn);
  const p = onHead(u < 0.45 ? end * (1 - (1 - u / 0.45) ** 1.7) : end + (Math.PI - end) * ((u - 0.45) / 0.55) ** 1.7, turn);
  if (p.z > 0) { const f = faceEdge(p.x, p.y); p.z += 0.0022 * Math.exp(-(((f - 0.001) / 0.0028) ** 2)) - 0.0025 * ss(-f, 0, 0.012); } return p; // raised rim, dished face
}, p => {
  const f = faceEdge(p.x, p.y), top = mix(MAIN, DARK, ss(p.y, 0.03, 0.06) * 0.75); if (p.z < 0.004) return top;
  return mix(mix(CREAM, PEACH, ss(-f, 0.009, 0.016) * 0.45), mix(DARK, top, ss(f, 0.0018, 0.0055)), ss(f, -0.0008, 0.0012));
}, true), plumage, head);
const lids = [], smiles = [], tufts = [], EYE = 0.0152;
[-1, 1].forEach(s => {
  const at = (x, y, z) => V(x * EYE, y * EYE, z * EYE).applyEuler(turn).add(V(s * 0.0205, 0.0205, 0.0388)).toArray(), turn = new THREE.Euler(-0.03, s * 0.22, 0), r = [-0.03, s * 0.22, 0];
  const part = (m, p, sx, sz) => mesh(ball, m, head, at(...p), [EYE * sx, EYE * sx, EYE * sz], r);
  part(apricot, [0, 0, -0.05], 1.07, 0.44); part(amber, [0, 0, 0], 1, 0.5); part(pupilMat, [-s * 0.05, 0, 0.2], 0.74, 0.38);
  { // one gleam, on the same side in both eyes. It lies flat on the pupil, so both look equally round
    const x = 0.27 - s * 0.065, y = 0.3, z = 0.38 * Math.sqrt(1 - (x * x + y * y) / 0.74 ** 2), out = V(x / 0.74 ** 2, y / 0.74 ** 2, z / 0.38 ** 2).normalize();
    const flat = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(turn).multiply(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), out))); mesh(ball, white, head, at(x - s * 0.05, y, 0.2 + z), [EYE * 0.19, EYE * 0.19, EYE * 0.035], [flat.x, flat.y, flat.z]);
  }
  const face = new THREE.Group(); head.add(face);
  const lid = mesh(ball, lidMat, face, at(0, 0, 0.03), [EYE * 1.08, EYE * 1.08, EYE * 0.72], r); lid.visible = false; lids.push(lid);
  const smile = mesh(new THREE.TorusGeometry(EYE * 0.62, EYE * 0.085, 8, 20, Math.PI), black, face, at(0, -0.25, 0.7), [1, 1, 1], r); smile.visible = false; smiles.push(smile);
  const t = new THREE.Group(); t.position.set(s * 0.024, 0.049, 0.018); t.rotation.set(-0.3, s * 0.35, -s * 0.85); head.add(t);
  [[0, 0.047, 0.0052, 0.1], [0.004, 0.038, 0.005, -0.1], [-0.004, 0.036, 0.0048, 0.3], [0.008, 0.028, 0.0046, -0.28]]
    .forEach(([x, len, w, a], i) => mesh(feather(len, w, 0.0032, i % 2 ? MAIN : DARK, i % 2 ? LIGHT : MAIN, null, 2.2), plumage, t, [s * x, -0.007, -i * 0.0012], [1, 1, 1], [Math.PI, 0, s * a]));
  fuse(t); tufts.push(t);
});
fuse(head);
// The beak: a solid, rounded drop that bulges forward and curves down to a point, with a small lower half tucked behind it
const beak = mesh(new THREE.SphereGeometry(1, 18, 16), apricot, head, [0, 0.0165, 0.0455]);
{
  const p = beak.geometry.attributes.position, wide = t => t < 0.36 ? Math.sin(t / 0.36 * Math.PI / 2) ** 0.75 : Math.cos((t - 0.36) / 0.64 * Math.PI / 2) ** 0.9;
  for (let i = 0; i < p.count; i++) {
    const t = (1 - p.getY(i)) / 2, r = Math.hypot(p.getX(i), p.getZ(i)) || 1, w = wide(clamp(t, 0, 1)); // t: 0 at the top, 1 at the tip
    p.setXYZ(i, p.getX(i) / r * w * 0.0068, -0.0225 * t, p.getZ(i) / r * w * 0.0062 + 0.0052 * Math.sin(Math.min(1, t * 1.05) * 2.35));
  }
  beak.geometry.computeVertexNormals();
}
mesh(ball, mat(0xc9762f, { roughness: 0.6 }), head, [0, 0.0012, 0.0468], [0.0044, 0.0062, 0.0034], [0.25, 0, 0]);
const grip = new THREE.Object3D(); grip.position.set(0, -0.0022, 0.0492); head.add(grip); // between the two halves: where it holds things
// Wings: three layers of feathers. Each wing is one mesh with two poses, folded against the body (0) and fanned out (1).
const wings = [-1, 1].map(s => {
  const parts = [], hug = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.1, s * 0.42, 0));
  [[5, 0.074, 0.0022, DARK, mix(DARK, MAIN, 0.4), LIGHT, 0.12, 0.52, -0.12, 1.05, 0.002, 0, 0.004, 0.3],
    [4, 0.05, 0.0024, mix(DARK, MAIN, 0.6), MAIN, mix(LIGHT, CREAM, 0.15), 0.02, 0.42, -0.1, 0.95, 0.0045, 0, 0.006, 0],
    [3, 0.03, 0.003, MAIN, mix(MAIN, LIGHT, 0.3), mix(LIGHT, CREAM, 0.35), -0.05, 0.4, -0.1, 0.8, 0.0066, 0.002, 0.007, 0]
  ].forEach(([n, len, thick, from, to, edge, fold0, fold1, fan0, fan1, x, y, z, grow]) => {
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), g = feather(len * (1 - grow * (1 - u) ** 2 * 0.6 - (u > 0.8 ? 0.03 : 0)), 0.0105, thick, from, to, edge).rotateY(Math.PI / 2), at = [s * (x - u * 0.0022), y, z - u * 0.004];
      const open = g.clone().rotateX(THREE.MathUtils.lerp(fan0, fan1, u)).translate(...at);
      g.rotateX(THREE.MathUtils.lerp(fold0, fold1, u)).translate(...at).applyMatrix4(hug); g.morphAttributes.position = [open.attributes.position]; g.morphAttributes.normal = [open.attributes.normal]; parts.push(g);
    }
  });
  return mesh(mergeGeometries(parts), plumage, body, [s * 0.041, 0.086, -0.004]);
});
const dyes = []; // every painted mesh, with its paint recipe kept off the graphics card
owl.traverse(o => { if (o.material === plumage) { const a = o.geometry.attributes; dyes.push({ g: o.geometry, fixed: a.fixed.array, dyed: a.dyed.array }); o.geometry.deleteAttribute('fixed'); o.geometry.deleteAttribute('dyed'); o.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(a.position.count * 3), 3)); } });
function dressOwl(hexes) {
  const c = hexes.map(h => new THREE.Color(h).toArray());
  dyes.forEach(({ g, fixed, dyed }) => { const out = g.attributes.color; for (let i = 0; i < fixed.length; i++) { const j = i - i % 3; out.array[i] = fixed[i] + dyed[j] * c[0][i % 3] + dyed[j + 1] * c[1][i % 3] + dyed[j + 2] * c[2][i % 3]; } out.needsUpdate = true; });
  lidMat.color.set(hexes[1]).lerp(new THREE.Color(hexes[2]), 0.25); spotMat.color.set(hexes[2]); // the egg's spots hint at who is inside
}

/* ---------- Whose egg is this? ---------- */
// Every owl has a code in the page's address, such as ?owl=K7RFX. It stands for the owl's color, name and favorite hat, so the same address always
// brings back the same owl. Nothing is saved anywhere. The code leaves out vowels and look-alikes such as 0 and O, so it can be written down.
const FAVORITES = ['party hat', 'top hat', 'flower crown', 'wizard hat', 'chef\'s hat']; // hats that can be an owl's favorite. Add new ones at the end (8 at most).
const LETTERS = '23456789BCDFGHJKLMNPQRSTVWXZ', ROOM = 2 ** 24, MIX = 10368889, UNMIX = 11764425, SHIFT = 7654321; // mixed up, so owls with similar codes are nothing alike
const who = { code: '', color: 0, hat: 0, first: 0, last: 0 }, met = new Map(); // met: the owls raised since the page was opened, as code -> name
let returning = false; // true when somebody came back with an owl's address
const nameOf = w => NAMES_A[w.first % NAMES_A.length] + ' ' + NAMES_B[w.last % NAMES_B.length];
function encode(w) {
  let n = ((w.color + 16 * (w.hat + 8 * (w.first + 256 * w.last))) * MIX + SHIFT) % ROOM, code = '';
  for (let i = 0; i < 5; i++) { code = LETTERS[n % 28] + code; n = Math.floor(n / 28); } return code;
}
function decode(code) { // the owl behind a code, or null if there is no such code
  let n = 0; for (const c of code) { const d = LETTERS.indexOf(c); if (d < 0) return null; n = n * 28 + d; } if (code.length !== 5 || n >= ROOM) return null;
  n = (n - SHIFT + ROOM) % ROOM * UNMIX % ROOM; return { code, color: n % 16, hat: Math.floor(n / 16) % 8, first: Math.floor(n / 128) % 256, last: Math.floor(n / 32768) };
}
let deck = []; // shuffled, so no color repeats until all have been seen
function newOwl() {
  if (!deck.length) { deck = OWL_COLORS.map((c, i) => [Math.random(), i]).sort((a, b) => a[0] - b[0]).map(c => c[1]); if (deck.length > 1 && deck[0] === who.color % OWL_COLORS.length) deck.push(deck.shift()); }
  const any = a => Math.floor(Math.random() * a.length); Object.assign(who, { color: deck.shift(), hat: any(FAVORITES), first: any(NAMES_A), last: any(NAMES_B) }); who.code = encode(who); returning = false;
  const others = location.search.slice(1).split('&').filter(x => x && !/^owl=/i.test(x)); // such as ?fps
  try { history.replaceState({ egg: true }, '', '?' + [...others, 'owl=' + who.code].join('&') + location.hash); } catch { /* the address stays as it is, for example inside another page */ }
}
{
  const owl = decode((new URLSearchParams(location.search).get('owl') ?? '').trim().toUpperCase());
  if (owl) { Object.assign(who, owl); returning = !history.state?.egg; } else newOwl(); // reloading the page is not coming back
}

const O = { pos: V(), vel: V(), target: V(), look: V(0, 0.2, 1), size: 0, sizeTo: 0, grow: 0, growTo: 0, yaw: 0, flap: 0, blink: 2, hop: 0, dance: 0, chew: 0, flying: false, pet: 0, petTo: 0, lean: 1, fan: 0, face: 0, turn: 0, watch: V(0, 0.3, 0.65), watching: true, noticed: false, mime: { on: false, tilt: 0, up: 0, wing: 0, spin: 0 } }; // mime: what it acts out in Copycat. tilt: 1 toward the player's left, -1 right; wing: which one is up; spin: how far the head is turned around
const headAt = () => O.pos.clone().add(V(0, 0.115 * O.size, 0));
const mouthAt = (part = beak) => part.getWorldPosition(V()).sub(root.position).applyAxisAngle(V(0, 1, 0), -root.rotation.y);

/* ---------- Grasshoppers, stars, sparks, guide ring, button ---------- */
const hoppers = [], hopGreen = mat(0xa9cf3f, { roughness: 0.5 }), hopDark = mat(0x6d9427, { roughness: 0.5 }), hopTan = mat(0xd3bf6a);
function limb(parent, from, to, r1, r2, m) { // a thin tapered rod between two points
  const a = V(...from), b = V(...to), o = mesh(new THREE.CylinderGeometry(r2, r1, a.distanceTo(b), 8), m, parent, a.clone().add(b).multiplyScalar(0.5).toArray());
  o.quaternion.setFromUnitVectors(V(0, 1, 0), b.sub(a).normalize());
}
const hopperHome = [V(-0.15, 0.03, 0.15), V(0.15, 0.03, 0.15), V(-0.15, 0.13, 0.12), V(0.15, 0.13, 0.12)];
for (let i = 0; i < HOPPERS; i++) {
  const g = new THREE.Group(); root.add(g);
  const leaf = mesh(ball, mat(0x6fae5c), g, [0, -0.013, 0], [0.046, 0.002, 0.021]);
  const bug = new THREE.Group(); g.add(bug); bug.rotation.y = i % 2 ? Math.PI + 0.4 : -0.4; // +x is the front; it faces the owl and a little toward the player
  mesh(ball, hopGreen, bug, [-0.008, 0, 0], [0.027, 0.0068, 0.0065], [0, 0, -0.1]); mesh(ball, hopDark, bug, [-0.012, 0.0045, 0], [0.027, 0.0042, 0.0058], [0, 0, -0.08]);
  mesh(ball, hopGreen, bug, [0.015, 0.001, 0], [0.0085, 0.0085, 0.0075]); mesh(ball, hopGreen, bug, [0.0245, 0.0005, 0], [0.0062, 0.0088, 0.0062], [0, 0, 0.2]);
  const feelers = [], legs = [];
  [-1, 1].forEach(z => {
    mesh(ball, black, bug, [0.0262, 0.0045, z * 0.0048], [0.0022, 0.003, 0.0017]);
    const f = new THREE.Group(); f.position.set(0.027, 0.008, z * 0.002); bug.add(f); feelers.push(f); limb(f, [0, 0, 0], [0.017, 0.013, z * 0.007], 0.0007, 0.0004, hopTan);
    const l = new THREE.Group(); l.position.set(0.002, -0.001, z * 0.007); bug.add(l); legs.push(l); // big jumping leg, hinged at the hip
    limb(l, [0, 0, 0], [-0.021, 0.018, z * 0.0055], 0.0036, 0.0016, hopGreen); limb(l, [-0.021, 0.018, z * 0.0055], [-0.027, -0.011, z * 0.0075], 0.0013, 0.0009, hopDark); limb(l, [-0.027, -0.011, z * 0.0075], [-0.019, -0.0115, z * 0.0085], 0.0009, 0.0007, hopDark);
    [[0.012, 0.018], [0.005, 0.001]].forEach(([x, foot]) => { limb(bug, [x, -0.003, z * 0.005], [foot + 0.002, 0.001, z * 0.0125], 0.0011, 0.0009, hopDark); limb(bug, [foot + 0.002, 0.001, z * 0.0125], [foot + 0.004, -0.0125, z * 0.015], 0.0009, 0.0006, hopDark); });
  });
  [bug, ...legs].forEach(fuse);
  hoppers.push({ g, leaf, bug, feelers, legs, home: hopperHome[i % 4], eaten: false, by: null });
}
function fidget(b, i) { // twitches and does a little hop now and then; kicks gently once picked up
  const t = clock + i * 1.3, up = Math.max(0, Math.sin((t % 3.2) / 0.35 * Math.PI)) * (t % 3.2 < 0.35 ? 1 : 0); b.leaf.visible = !b.by;
  b.bug.position.y = b.by ? 0 : up * 0.014;
  b.feelers.forEach((f, k) => { f.rotation.z = Math.sin(t * 5 + k * 1.7) * 0.18; f.rotation.y = Math.sin(t * 3.1 + k * 2.4) * 0.15; });
  b.legs.forEach((l, k) => { l.rotation.z = b.by ? 0.2 + Math.sin(clock * 11 + k * Math.PI) * 0.22 : up * 0.35; });
}
const starShape = new THREE.Shape();
for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? 0.017 : 0.038; starShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.008, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }); starGeo.center();
const starMat = mat(0xffd95a, { emissive: 0xffb000, emissiveIntensity: 0.7, roughness: 0.3 });
let stars = [];
const N = 160, sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.005), new THREE.MeshBasicMaterial({ color: 0xffffff }), N);
sparks.frustumCulled = false; root.add(sparks);
const sp = Array.from({ length: N }, () => ({ p: V(), v: V(), life: 0 })); let spI = 0;
const tmpO = new THREE.Object3D(), tmpC = new THREE.Color();
for (let i = 0; i < N; i++) sparks.setColorAt(i, tmpC.set(0xffffff));
function burst(p, n, colors, speed = 0.35) {
  for (let i = 0; i < n; i++) {
    const s = sp[spI]; s.p.copy(p); s.v.set(rand(-1, 1), rand(-0.3, 1.3), rand(-1, 1)).normalize().multiplyScalar(rand(0.3, 1) * speed); s.life = rand(0.6, 1.2);
    sparks.setColorAt(spI, tmpC.set(pick(colors))); spI = (spI + 1) % N;
  }
  sparks.instanceColor.needsUpdate = true;
}
const GOLD = [0xffd95a, 0xfff2b8, 0xf2a65a], GREEN = [0xa9cf3f, 0xdff08a], PINK = [0xff9db5, 0xffd0dc];
const ring = mesh(new THREE.TorusGeometry(0.05, 0.003, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffd95a, transparent: true, opacity: 0.8 }), root);
// Buttons: poke one, squeeze or pinch while touching or pointing at it, or tap it on a screen.
// w, h: size; front: how far it stands out; slop: how much room around it counts too; dip: how far it moves when pressed; rivals: buttons right next to it
function button(g, cap, w, h, front, { slop = 0.012, dip = 0.01, deep = 0.06, glow = () => {} } = {}) {
  const b = { g, cap, w, h, front, slop, dip, deep, glow, lit: 0, hot: false, out: 0, wait: 0, going: 0, ahead: new Map() }; b.rivals = [b]; return b; // going: seconds left of moving down after a press; ahead: hands that are in front of it, ready to poke
}
const rounded = (w, h, r) => { const q = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r; q.absarc(x, -y, r, -Math.PI / 2, 0); q.absarc(x, y, r, 0, Math.PI / 2); q.absarc(-x, y, r, Math.PI / 2, Math.PI); q.absarc(-x, -y, r, Math.PI, Math.PI * 1.5); return q; };
const slab = (w, h, depth, r, soft = 0.002) => new THREE.ExtrudeGeometry(rounded(w - soft * 2, h - soft * 2, r - soft), { depth: depth - soft * 2, bevelSize: soft, bevelThickness: soft, bevelSegments: 3, curveSegments: 12 }).translate(0, 0, soft);
function sheet(w, h, parent, p, wide = 512) { // a flat picture that can be drawn again: draw(x => ...) gets a canvas that is `wide` pixels across
  const c = document.createElement('canvas'); c.width = wide; c.height = Math.round(wide * h / w); const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true }), parent, p); return { m, draw: f => { x.clearRect(0, 0, c.width, c.height); x.save(); f(x, c.width, c.height); x.restore(); t.needsUpdate = true; } };
}
const FONT = 'system-ui, sans-serif', leavePos = V(-0.31, 0.315, 0.06);
const leave = (() => { // "All done" ends a night hunt early
  const g = new THREE.Group(), cap = new THREE.Group(), face = mat(0x3d4c96, { roughness: 0.55, emissive: 0x7f97ff, emissiveIntensity: 0 }); root.add(g); g.add(cap); g.visible = false; g.position.copy(leavePos); g.rotation.set(-0.2, 0.35, 0, 'YXZ');
  mesh(slab(0.152, 0.068, 0.008, 0.034), mat(0x2b3152), g, [0, 0, -0.004]); mesh(slab(0.14, 0.056, 0.016, 0.028), face, cap);
  sheet(0.14, 0.056, cap, [0, 0, 0.0166], 560).draw(x => { x.fillStyle = '#fff3cf'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 92px ' + FONT; x.fillText('All done', 280, 116, 500); });
  return button(g, cap, 0.14, 0.056, 0.016, { glow: k => { face.emissiveIntensity = k; } });
})();
function animateLeave() { leave.out = hunt.phase === 'dawn' ? 0 : Math.min(hunt.size, 1 - Math.max(sizes.dress, sizes.fetch, menu.u)); leave.g.visible = leave.out > 0.02; leave.g.scale.setScalar(Math.max(0.001, leave.out)); }

/* ---------- Dressing up: hats and a scarf on two branches, for free play after the ending ---------- */
// Each one is modeled where the owl wears it: hats around the top of the head (between the ear tufts), the scarf around the neck.
const hats = [], coral = mat(0xe8604c), butter = mat(0xffd978), mint = mat(0x58c4ae), ink = mat(0x2b2a3a, { roughness: 0.6 }), cloth = mat(0xfff1da), leaf = mat(0x6fae5c), petal = mat(0xf59ab5), gown = mat(0x1f6b4c), tweed = mat(0xc39a66), tweedDark = mat(0x8f6a43), wizard = mat(0x4b3fa6), linen = mat(0xfffbf2), gold = mat(0xffc23d, { roughness: 0.3, emissive: 0x8a5200, emissiveIntensity: 0.35 });
const bead = new THREE.SphereGeometry(1, 12, 9), dot = new THREE.SphereGeometry(1, 8, 6), leaves = new THREE.SphereGeometry(1, 22, 15), HAT_SCALE = 1.4; // the grown owl's size, so nothing changes size when it is put on
function addHat(title, slot, spot, turn, home, make, { prize = null, cheer = null } = {}) { // slot: 'head' or 'neck'; home: its place on the branches; prize: what the sign says about a hat the owl has to earn; cheer: said when it is put on
  const g = new THREE.Group(); make(g); fuse(g); g.visible = false; root.add(g);
  hats.push({ g, title, slot, spot: V(...spot), turn: new THREE.Euler(...turn), home: V(...home), by: null, worn: false, away: true, prize, cheer, got: !prize, isNew: false });
}
addHat('party hat', 'head', [0, 0.0585, 0.001], [-0.08, 0, 0.1], [-0.185, 0.024, 0.13], g => {
  for (let i = 0; i < 5; i++) mesh(new THREE.CylinderGeometry(0.0172 * (1 - (i + 1) / 5.4), 0.0172 * (1 - i / 5.4), 0.0082, 24), i % 2 ? butter : mint, g, [0, 0.0041 + i * 0.0082, 0]);
  mesh(bead, coral, g, [0, 0.043, 0], [0.0062, 0.0062, 0.0062]);
  for (let i = 0; i < 14; i++) mesh(dot, coral, g, [Math.cos(i / 14 * 6.283) * 0.0172, 0.0005, Math.sin(i / 14 * 6.283) * 0.0172], [0.0034, 0.0028, 0.0034]);
});
addHat('top hat', 'head', [0, 0.0575, -0.001], [-0.1, 0, -0.12], [-0.262, 0.062, 0.085], g => {
  mesh(new THREE.CylinderGeometry(0.0255, 0.0255, 0.0022, 32), ink, g, [0, 0.001, 0]); mesh(new THREE.TorusGeometry(0.0255, 0.0018, 8, 32), ink, g, [0, 0.0016, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  mesh(new THREE.CylinderGeometry(0.0185, 0.0158, 0.028, 28), ink, g, [0, 0.0155, 0]); mesh(new THREE.CylinderGeometry(0.0167, 0.0163, 0.0062, 28), coral, g, [0, 0.0055, 0]);
});
addHat('flower crown', 'head', [0, 0.05, -0.002], [-0.16, 0, 0], [-0.215, 0.138, 0.03], g => {
  mesh(new THREE.TorusGeometry(1, 0.075, 8, 40), leaf, g, [0, 0, 0], [0.0375, 0.0335, 0.036], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 9; i++) { // five petals and a middle, facing outward
    const a = (i + 0.5) / 9 * Math.PI * 2 + Math.PI / 2, f = new THREE.Group(), big = i % 2 ? 0.85 : 1.1; f.position.set(Math.cos(a) * 0.039, 0.002, Math.sin(a) * 0.035); f.rotation.set(-0.5, Math.PI / 2 - a, 0, 'YXZ'); f.updateMatrix();
    const add = (m, p, r) => { const o = mesh(dot, m, g); o.scale.set(...r); o.position.set(...p); o.updateMatrix(); o.matrix.premultiply(f.matrix); o.matrix.decompose(o.position, o.quaternion, o.scale); };
    for (let k = 0; k < 5; k++) add([cloth, petal, coral][i % 3], [Math.cos(k * 1.2566) * 0.0042 * big, Math.sin(k * 1.2566) * 0.0042 * big, 0], [0.0032 * big, 0.0032 * big, 0.0016]); add(butter, [0, 0, 0.0012], [0.0026 * big, 0.0026 * big, 0.0018]);
  }
});
addHat('scarf', 'neck', [0, 0.0875, 0.001], [0.1, 0, 0], [-0.25, 0.212, -0.01], g => {
  const at = a => V(Math.sin(a) * 0.0425, Math.sin(a * 2) * 0.0006, Math.cos(a) * 0.0395);
  for (let i = 0; i < 18; i++) mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 1, 2, 3].map(k => at((i - 0.03 + k * 0.353) / 18 * Math.PI * 2))), 4, i % 2 ? 0.0078 : 0.0079, 10), i % 2 ? cloth : coral, g, [0, 0, 0], [1, 0.95, 1]);
  mesh(bead, coral, g, [0.016, -0.001, 0.0435], [0.0085, 0.0085, 0.0065]);
  [[0.0115, 0.2], [0.0205, -0.12]].forEach(([x, lean], n) => { for (let i = 0; i < 5; i++) { // two striped ends
    const d = 0.008 + i * 0.0072; mesh(bead, (i + n) % 2 ? coral : cloth, g, [x - Math.sin(lean) * d, -d, 0.0475 - i * i * 0.00022 + (i ? 0.0012 : 0)], [0.0072, 0.0052, 0.003], [0, 0.3 * (n ? 1 : 0.4), -lean]); } });
});
// Hats the owl earns. They are never its favorite, because they aren't there from the start.
addHat('graduation cap', 'head', [0, 0.056, -0.001], [-0.12, 0, 0.07], [0.345, 0.135, 0.045], g => {
  mesh(new THREE.CylinderGeometry(0.0195, 0.0215, 0.012, 28), gown, g, [0, 0.005, 0]); mesh(new THREE.CylinderGeometry(0.0219, 0.0219, 0.003, 28), butter, g, [0, 0.0008, 0]);
  mesh(new THREE.BoxGeometry(0.052, 0.0026, 0.052), gown, g, [0, 0.0122, 0], [1, 1, 1], [0, Math.PI / 4, 0]); mesh(bead, butter, g, [0, 0.0142, 0], [0.0032, 0.0018, 0.0032]);
  limb(g, [0, 0.0145, 0], [0.0165, 0.0142, 0.0185], 0.001, 0.001, butter); limb(g, [0.0165, 0.0142, 0.0185], [0.0172, 0.001, 0.0198], 0.001, 0.001, butter); // the tassel
  mesh(bead, butter, g, [0.0172, 0.0005, 0.0198], [0.0025, 0.0025, 0.0025]); mesh(new THREE.CylinderGeometry(0.0018, 0.0039, 0.0115, 10), butter, g, [0.0172, -0.0062, 0.0198]);
}, { prize: { won: n => n + ' finished fetch school and earned a graduation cap!', on: n => ['So smart!', n + ' is top of the class.'] } });
addHat('detective hat', 'head', [0, 0.0535, -0.001], [-0.1, 0, -0.06], [-0.345, 0.098, 0.06], g => {
  const dome = (i, m) => mesh(new THREE.SphereGeometry(1, 6, 10, i * Math.PI / 4, Math.PI / 4, 0, Math.PI / 2), m, g, [0, 0.001, 0], [0.0255, 0.0245, 0.027]);
  for (let i = 0; i < 8; i++) dome(i, i % 2 ? tweed : tweedDark);
  mesh(new THREE.CylinderGeometry(0.0262, 0.0262, 0.0036, 32), tweedDark, g, [0, 0.0018, 0], [1, 1, 1.055]);
  [1, -1].forEach(s => { mesh(leaves, tweed, g, [0, 0.0006, s * 0.0275], [0.0195, 0.0021, 0.0165], [s * 0.2, 0, 0]); mesh(leaves, tweedDark, g, [s * 0.0215, 0.0135, 0], [0.0042, 0.0125, 0.0125], [0, 0, s * 0.5]); }); // a brim in front and behind, and ear flaps
  [1, -1].forEach(s => { mesh(bead, coral, g, [s * 0.0062, 0.0262, 0.0005], [0.0062, 0.0028, 0.0036], [0, 0, s * 0.35]); limb(g, [s * 0.002, 0.0262, 0.001], [s * 0.0065, 0.0228, 0.0085], 0.0013, 0.0017, coral); }); mesh(bead, coral, g, [0, 0.0262, 0.0008], [0.0027, 0.0027, 0.0027]);
}, { prize: { won: n => n + ' is a master hunter and earned a detective hat!', on: n => ['Case closed!', 'No moth can hide from ' + n + '.'] } });
function taper(points, radii, m, parent, around = 26) { // a bent cone: a tube along a path that gets thinner
  const path = new THREE.CatmullRomCurve3(points.map(p => V(...p))), n = 22, g = new THREE.TubeGeometry(path, n, 1, around), p = g.attributes.position, c = V(), v = V();
  for (let i = 0; i < p.count; i++) { const t = Math.floor(i / (around + 1)) / n, at = t * (radii.length - 1), k = Math.min(radii.length - 2, Math.floor(at)); path.getPointAt(t, c); v.fromBufferAttribute(p, i).sub(c).multiplyScalar(radii[k] + (radii[k + 1] - radii[k]) * (at - k)).add(c); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return mesh(g, m, parent);
}
const spark = (() => { const q = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? 0.45 : 1; q[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } return new THREE.ShapeGeometry(q); })();
addHat('wizard hat', 'head', [0, 0.0565, -0.001], [-0.12, 0, -0.06], [0.25, 0.2, -0.015], g => {
  mesh(leaves, wizard, g, [0, 0.0008, 0], [0.0285, 0.0024, 0.0285]); taper([[0, 0, 0], [0.0005, 0.017, 0], [0.002, 0.033, -0.001], [0.0085, 0.0465, -0.002], [0.0195, 0.0515, -0.002]], [0.0185, 0.0138, 0.0092, 0.0055, 0.0012], wizard, g);
  mesh(new THREE.CylinderGeometry(0.0179, 0.0189, 0.0052, 30, 1, true), butter, g, [0, 0.0042, 0]); mesh(bead, butter, g, [0.0195, 0.0515, -0.002], [0.0032, 0.0032, 0.0032]);
  [[0.25, 0.0135, 0.0158, 0.0046], [-0.62, 0.0205, 0.0138, 0.0034], [0.95, 0.024, 0.0126, 0.0031], [0.02, 0.0285, 0.0115, 0.0037], [2.4, 0.016, 0.0151, 0.0042], [3.6, 0.0255, 0.0121, 0.0036], [-1.75, 0.013, 0.0159, 0.004]].forEach(([a, y, r, big]) => mesh(spark, butter, g, [Math.sin(a) * r + 0.0006, y, Math.cos(a) * r], [big, big, big], [-0.28 * Math.cos(a), a, a * 1.7]).rotation.order = 'YXZ');
}, { cheer: 'Abracadabra!' });
addHat('chef\'s hat', 'head', [0, 0.056, -0.001], [-0.1, 0, 0.08], [0.275, 0.05, 0.09], g => {
  mesh(new THREE.CylinderGeometry(0.0184, 0.0174, 0.0175, 30), linen, g, [0, 0.0085, 0]); mesh(new THREE.TorusGeometry(0.0176, 0.0011, 8, 34), linen, g, [0, 0.0008, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + 0.2; mesh(leaves, linen, g, [Math.cos(a) * 0.0158, 0.0242, Math.sin(a) * 0.0158], [0.0092, 0.0088, 0.0092]); }
  mesh(leaves, linen, g, [0, 0.0265, 0], [0.0205, 0.0098, 0.0205]);
}, { cheer: 'Order up!' });
addHat('crown', 'head', [0, 0.0565, -0.001], [-0.1, 0, 0.05], [0.195, 0.135, 0.06], g => {
  mesh(leaves, coral, g, [0, 0.0065, 0], [0.0172, 0.0115, 0.0172]); mesh(new THREE.CylinderGeometry(0.0205, 0.0192, 0.0078, 36, 1, true), gold, g, [0, 0.0039, 0]); mesh(new THREE.CylinderGeometry(0.0188, 0.0178, 0.0078, 36, 1, true).scale(-1, 1, 1), gold, g, [0, 0.0039, 0]);
  [0.0003, 0.0078].forEach((y, i) => mesh(new THREE.TorusGeometry(i ? 0.0197 : 0.0186, 0.0011, 8, 40), gold, g, [0, y, 0], [1, 1, 1], [Math.PI / 2, 0, 0]));
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); mesh(new THREE.ConeGeometry(0.0062, 0.0135, 4), gold, g, [x * 0.0205, 0.0143, z * 0.0205], [1, 1, 0.34], [0.12, a, 0]).rotation.order = 'YXZ'; mesh(bead, gold, g, [x * 0.0214, 0.0218, z * 0.0214], [0.0024, 0.0024, 0.0024]); mesh(bead, [coral, mint, petal][i % 3], g, [x * 0.0203, 0.0042, z * 0.0203], [0.0026, 0.0026, 0.0026]); }
}, { prize: { won: n => n + ' has every stamp and earned a crown!', on: n => ['All hail ' + n + '!', 'You collected every stamp. What a royal owl!'] } });
let news = []; // hats that were just earned, until the sign has said so
function earn(title) { const hat = hats.find(x => x.title === title); if (!hat.got) { hat.got = hat.isNew = true; news.push({ hat, t: 0 }); } }
// Branches grow out of the stump for the activity that needs them, or for the menu, so only one thing is out at a time.
const sizes = { dress: 0, fetch: 0 }, boughs = [], bough = (id, ...base) => { const g = new THREE.Group(); g.visible = false; root.add(g); boughs.push({ g, id, base: V(...base) }); return g; };
const sprout = ({ g, base }, s) => { g.visible = s > 0.02; g.scale.setScalar(Math.max(0.001, s)); g.position.copy(base).multiplyScalar(1 - s); }; // s: 0 not there, 1 grown
const wood = mat(0x7a553f), twiggy = (g, path, thick) => path.slice(1).forEach((p, i) => { limb(g, path[i], p, thick - i * 0.002, thick - 0.002 - i * 0.002, wood); mesh(ball, wood, g, p, [1, 1, 1].map(() => thick - 0.002 - i * 0.002)); });
const sprigs = (g, list) => list.forEach(([x, y, z, r]) => mesh(ball, leaf, g, [x, y, z], [0.013, 0.003, 0.007], [0.5, 0, r]));
{
  const left = [[-0.12, -0.12, 0.05], [-0.19, -0.055, 0.07], [-0.235, 0.04, 0.045], [-0.245, 0.13, 0.01], [-0.25, 0.212, -0.01]], right = [[0.12, -0.12, 0.05], [0.2, -0.055, 0.055], [0.24, 0.025, 0.035], [0.25, 0.11, 0.005], [0.25, 0.2, -0.015]];
  const a = bough('dress', ...left[0]), b = bough('dress', ...right[0]), c = bough('fetch', ...right[0]);
  twiggy(a, left, 0.011); limb(a, left[1], [-0.185, 0.028, 0.13], 0.006, 0.0035, wood); limb(a, left[2], [-0.262, 0.064, 0.085], 0.005, 0.0035, wood); limb(a, left[2], [-0.215, 0.138, 0.03], 0.005, 0.003, wood); sprigs(a, [[-0.2, -0.005, 0.055, 0.6], [-0.257, 0.11, 0.02, -0.8], [-0.234, 0.172, 0.005, 0.5]]);
  twiggy(b, right, 0.011); limb(b, right[2], [0.275, 0.052, 0.09], 0.005, 0.0035, wood); sprigs(b, [[0.212, -0.02, 0.055, -0.6], [0.262, 0.075, 0.018, 0.7], [0.238, 0.16, -0.002, -0.5]]);
  twiggy(c, [right[0], [0.21, -0.03, 0.075], [0.238, 0.075, 0.015], [0.215, 0.166, -0.01]], 0.01); mesh(new THREE.CylinderGeometry(0.034, 0.031, 0.006, 24), wood, c, [0.215, 0.169, -0.01]); mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.001, 24), mat(0xd6ad7b), c, [0.215, 0.1724, -0.01]); sprigs(c, [[0.236, 0.02, 0.05, -0.6], [0.244, 0.11, 0.004, 0.6]]); // the toy mouse's shelf
  [a, b, c].forEach(fuse);
  const twigs = { 'graduation cap': [[0.249, 0.1, 0.009], [0.305, 0.112, 0.025]], 'detective hat': [[-0.226, 0.018, 0.05], [-0.302, 0.04, 0.062]], crown: [[0.243, 0.05, 0.028], [0.212, 0.085, 0.052]] };
  hats.filter(x => x.prize).forEach(x => { // a twig that grows once the hat is earned
    const [from, bend] = twigs[x.title], to = x.home.clone().add(V(0, 0.004, 0)).toArray(), at = p => p.map((v, i) => v - from[i]);
    x.twig = new THREE.Group(); x.twig.visible = false; x.twig.position.set(...from); root.add(x.twig);
    limb(x.twig, at(from), at(bend), 0.0055, 0.0045, wood); limb(x.twig, at(bend), at(to), 0.0045, 0.0035, wood); mesh(ball, wood, x.twig, at(bend), [0.0046, 0.0046, 0.0046]); mesh(ball, leaf, x.twig, at([bend[0] + 0.01 * Math.sign(to[0]), bend[1] + 0.004, bend[2] + 0.004]), [0.012, 0.003, 0.0065], [0.4, 0, to[0] > 0 ? 0.5 : -0.4]); fuse(x.twig);
  });
}
const wearer = hat => hat.slot === 'head' ? head : body;
const place = (parent, p) => root.worldToLocal(parent.localToWorld(p.clone())); // a point on the owl, in game space
function putOn(hat) {
  hats.forEach(o => { if (o !== hat && o.worn && o.slot === hat.slot) takeOff(o); });
  wearer(hat).add(hat.g); hat.g.position.copy(hat.spot); hat.g.rotation.copy(hat.turn); hat.g.scale.setScalar(1); hat.worn = true; hat.by = null;
}
function takeOff(hat) { if (hat.worn) { root.attach(hat.g); hat.worn = false; } }
const there = x => x.worn || (x.got && sizes.dress > 0.5 && x.g.scale.x > 0.5); // can be picked up
function animateHats(dt) {
  const k = 1 - Math.exp(-6 * dt), free = state === 'finale' && grown && !hunt.phase;
  for (const id in sizes) sizes[id] += ((free && !menu.u && (activity === id || trial) ? 1 : 0) - sizes[id]) * (1 - Math.exp((menu.u ? -10 : -3) * dt)); // the smoothness test shows everything
  boughs.forEach(b => sprout(b, sizes[b.id]));
  hats.forEach((x, i) => {
    if (x.twig) { x.grown = clamp((x.grown ?? 0) + (x.got ? 1.4 : -9) * (sizes.dress > 0.8 ? dt : 0), 0, 1); const s = sizes.dress * x.grown; x.twig.visible = s > 0.02; x.twig.scale.setScalar(Math.max(0.001, s)); }
    if (x.worn) { x.g.visible = true; return; }
    x.g.scale.setScalar(THREE.MathUtils.lerp(x.g.scale.x, HAT_SCALE * (x.by ? 1 : Math.max(0.001, sizes.dress * (x.twig ? ss(x.grown, 0.3, 1) : 1))), k)); x.g.visible = x.got && x.g.scale.x > 0.03; x.g.quaternion.slerp(upright, k); // without its branch, a hat that is taken off shrinks away
    if (!x.by) x.g.position.lerp(x.home.clone().add(V(0, Math.sin(clock * 1.8 + i * 1.7) * 0.004, 0)), k);
  });
}
const upright = new THREE.Quaternion();

/* ---------- Fetch: a squeaky toy mouse, for free play after the ending ---------- */
// mode: home (on its shelf), held (in a hand), air (tossed), down (landed, the owl is on its way), beak (being brought back)
const toy = { g: new THREE.Group(), mode: 'home', by: null, aimed: false, t: 0, home: V(0.215, 0.189, -0.01), start: V(), from: V(), to: V(), stand: V(), rise: 0, time: 1, due: false, rest: 0, fetched: 0, brought: 0, coming: false }, TOY_SCALE = 1.3, TAIL = 0.054;
const toyMain = recolored(0xffffff), toyTrim = recolored(0xffffff), toyShade = mesh(new THREE.CircleGeometry(0.035, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }), root, [0, 0, 0], [1, 1, 1], [-Math.PI / 2, 0, 0]);
{ // +z is its nose
  const g = toy.g; root.add(g); g.visible = toyShade.visible = false;
  mesh(ball, toyMain, g, [0, 0, -0.003], [0.0145, 0.0132, 0.021]); mesh(ball, toyMain, g, [0, -0.001, 0.0135], [0.0098, 0.0092, 0.0145], [0.12, 0, 0]); mesh(bead, coral, g, [0, -0.002, 0.0285], [0.0029, 0.0027, 0.0025]);
  mesh(ball, toyTrim, g, [0.0045, 0.0052, -0.009], [0.0088, 0.0086, 0.0095]); // a sewn-on patch
  [-1, 1].forEach(s => {
    mesh(ball, toyMain, g, [s * 0.0098, 0.0118, 0.0065], [0.0082, 0.0082, 0.0024], [-0.15, s * 0.35, 0]); mesh(ball, toyTrim, g, [s * 0.0101, 0.0117, 0.0082], [0.0056, 0.0056, 0.0016], [-0.15, s * 0.35, 0]);
    mesh(bead, black, g, [s * 0.0062, 0.0042, 0.0205], [0.0021, 0.0024, 0.0019]);
  });
  for (let i = 0; i < 5; i++) mesh(bead, cloth, g, [-0.0075 - Math.sin(i * 0.8) * 0.0012, 0.0098 - i * 0.0004, -0.013 + i * 0.0042], [0.0019, 0.0007, 0.0006], [0, 0.2, 0.6]); // stitches
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, -0.002, -0.022), V(0.004, -0.004, -0.031), V(-0.0045, -0.003, -0.042), V(0, 0, -TAIL)]), 20, 0.0017, 7), toyTrim, g); mesh(bead, toyTrim, g, [0, 0, -TAIL], [0.0027, 0.0027, 0.0027]);
  fuse(g);
}
function resetToy() {
  Object.assign(toy, { mode: 'home', by: null, t: 0, due: false, rest: 0, fetched: 0, brought: 0, coming: false }); toy.g.visible = toyShade.visible = false; toy.g.position.copy(toy.home); toy.g.scale.setScalar(0.001);
  const [a, b] = TOY_COLORS[(who.first + who.last) % TOY_COLORS.length]; toyMain.color.set(a); toyTrim.color.set(b);
}
const toyMode = mode => { toy.mode = mode; toy.t = 0; };
function takeToy(h) { toyMode('held'); toy.by = h; toy.aimed = h.flat; h.speeds.length = 0; toy.due = false; toy.start.copy(toy.g.position); h.petting = false; if (h === buddy) buddy = null; sfx.squeak(toy.g.position); notice(); }
// Where a toss lands. Players choose the direction and roughly how far; the game keeps it off the stump, off the player's feet and out of the space behind them.
function landing(h) {
  if (!renderer.xr.isPresenting) { const p = h.origin.clone().addScaledVector(h.dir, (-0.45 - h.origin.z) / h.dir.z); return p.set(clamp(p.x, -0.42, 0.42), clamp(p.y, 0, 0.3), p.z); }
  const floor = 0.017 - root.position.y, ahead = gaze.clone().setY(0).normalize(), dir = V(); let far = 1.7;
  if (toy.aimed) { dir.copy(h.dir).setY(0); const k = (floor - h.origin.y) / h.dir.y; if (k > 0) far = clamp(k * dir.length(), TOSS_NEAR, TOSS_FAR); } // the spot on the floor that is pointed at
  else { const v = h.fling; far = clamp(TOSS_NEAR + (v.length() - 0.4) * 0.5, TOSS_NEAR, TOSS_FAR); dir.copy(v).setY(0); if (dir.length() < 0.7) dir.copy(h.pos).sub(headPos).setY(0); }
  if (dir.lengthSq() < 1e-4 || dir.normalize().dot(ahead) < -0.1) dir.copy(ahead); // let go while still winding up: it goes forward anyway
  const p = V(), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  do { p.copy(headPos).addScaledVector(dir, far).setY(floor); far += 0.1; } while (far < 4 && (flat(p, V()) < 0.65 || flat(p, headPos) < 0.75));
  return p;
}
function toss(h) {
  toyMode('air'); toy.from.copy(toy.g.position); toy.to.copy(landing(h)); toy.fetched++;
  toy.rise = toy.aimed ? 1.2 : clamp(h.fling.y, 0.5, 2.2); toy.time = Math.max(0.35, (toy.rise + Math.sqrt(toy.rise ** 2 + 10 * Math.max(0, toy.from.y - toy.to.y))) / 5); // gentle gravity, easy to follow
  toy.rise = (toy.to.y - toy.from.y) / toy.time + 2.5 * toy.time; O.hop = 0.8; sfx.whoosh(toy.from);
}
// While the owl has the toy, a hand near its beak wants the toy. Petting still works on its head and back, or after a while.
const nearToy = h => toy.mode === 'beak' && !h.flat && h.pos.distanceTo(toy.g.position) < 0.13;
// Picking it up, tossing it, and the owl's trip. Returns true while the owl is busy fetching.
function playFetch(dt, hs) {
  const at = toy.g.position, middle = O.pos.clone().add(V(0, 0.09 * O.size, 0)); toy.t += dt;
  if (toy.mode === 'beak' || (toy.mode === 'home' && sizes.fetch > 0.5)) for (const h of hs) {
    if (!h.pinch || h.done || carrying(h) || (h === buddy && sat)) continue;
    const near = grabGap(h, at) < (h.flat ? (h.down ? 0.045 : 0) : h.down ? (toy.mode === 'beak' ? 0.11 : 0.1) : toy.mode === 'beak' ? 0 : 0.055);
    const handed = toy.mode === 'beak' && h.down && !h.flat && gap(h, middle) < 0.2 && !hats.some(x => x.worn && grabGap(h, holdAt(x)) < wornReach(x)); // squeezing anywhere on the owl takes it, except on something it wears
    if (near || handed || (h.down && !h.flat && gap(h, middle) > 0.22 && new THREE.Ray(h.origin, h.dir).distanceToPoint(at) < 0.045)) { takeToy(h); break; }
  }
  if (toy.mode === 'held') {
    const h = toy.by; if (h.active && h.pinch) { at.lerp(h.pos, 1 - Math.exp(-25 * dt)); return false; }
    toy.by = null; h.wait = 3;
    const kept = toy.aimed ? at.distanceTo(toy.start) < 0.08 : toy.t < 0.35 ? at.distanceTo(toy.start) < 0.1 : h.fling.length() < 0.5 && at.distanceTo(toy.home) < 0.12; // a quick tap only squeaks
    if (kept) toyMode('home'); else toss(h);
  }
  if (toy.mode === 'air') {
    const t = Math.min(toy.t, toy.time); at.lerpVectors(toy.from, toy.to, t / toy.time); at.y = toy.from.y + toy.rise * t - 2.5 * t * t;
    if (nested()) O.face = Math.atan2(at.x, at.z);
    if (toy.t >= toy.time) { toyMode('down'); const d = toy.to.clone().sub(O.pos).setY(0); if (d.lengthSq() < 1e-4) d.set(0, 0, -1); toy.stand.copy(toy.to).addScaledVector(d.normalize(), -0.085).y -= renderer.xr.isPresenting ? 0.017 : 0.02; sfx.squeak(at); burst(at, 8, GOLD, 0.15); }
  } else if (toy.mode === 'down') {
    at.copy(toy.to); at.y += Math.abs(Math.sin(toy.t * 9)) * 0.06 * Math.max(0, 1 - toy.t / 0.7);
    if (O.pos.distanceTo(toy.stand) < 0.05) toy.rest += dt; else toy.rest = 0;
    if (toy.rest > 0.45 || toy.t > 12) { toyMode('beak'); toy.due = toy.coming = true; toy.rest = 0; O.hop = 0.6; sfx.squeak(at); } // 12 s: never stuck
  } else if (toy.mode === 'beak') {
    if (toy.coming && ((buddy && sat) || nested())) { toy.coming = false; if (++toy.brought >= FETCHES) { earn('graduation cap'); stamp('fetch'); } }
    if (buddy && sat) toy.due = false;
    toy.rest = nested() ? toy.rest + dt : 0; if (toy.rest > 10) { toyMode('home'); toy.due = false; } // nobody wants it: the owl puts it back
  }
  return toy.mode === 'air' || toy.mode === 'down';
}
// Bends the owl's way: over the stump, down to the floor in a glide, and around the player instead of past their face.
function route() {
  const to = O.target, way = to.clone().sub(O.pos).setY(0), far = way.length(); if (far < 0.12 || !renderer.xr.isPresenting) return;
  const side = headPos.clone().sub(O.pos).setY(0), u = side.dot(way) / far ** 2, off = way.clone().multiplyScalar(u).sub(side);
  if (u > 0 && u < 0.85 && off.length() < 0.5) { if (off.length() < 0.01) off.set(-way.z, 0, way.x); const y = to.y; to.copy(headPos).add(off.setLength(0.75)).setY(Math.max(y, headPos.y - 0.6)); }
  if (toy.mode === 'down') { to.y += Math.min(far * 1.3, root.position.y + 0.12); if (Math.hypot(O.pos.x, O.pos.z) < 0.3) to.y = Math.max(to.y, 0.1); } // clear the nest before gliding down
  else if (O.pos.y < to.y - 0.1) { const k = clamp(1 - (to.y + 0.12 - O.pos.y) / (far < 0.9 ? 0.35 : 0.7), far < 0.9 ? 0.08 : 0.3, 1); to.x = O.pos.x + (to.x - O.pos.x) * k; to.z = O.pos.z + (to.z - O.pos.z) * k; to.y += 0.12; }
}
const toyTurn = new THREE.Quaternion(), toyEuler = new THREE.Euler(0, 0, 0, 'YXZ');
function animateToy(dt) {
  const g = toy.g, k = 1 - Math.exp(-6 * dt), big = TOY_SCALE * Math.max(0.001, sizes.fetch); g.visible = sizes.fetch > 0.02; g.scale.setScalar(THREE.MathUtils.lerp(g.scale.x, big, k));
  toyShade.visible = g.visible && (toy.mode === 'air' || toy.mode === 'down'); if (toyShade.visible) { toyShade.position.copy(toy.to); toyShade.position.y -= 0.0155; toyShade.scale.setScalar(toy.mode === 'air' ? 0.3 + 0.7 * Math.min(1, toy.t / toy.time) : 1); }
  if (toy.mode === 'home') { g.position.lerp(toy.home, k); toyEuler.set(0, -0.75, 0); }
  else if (toy.mode === 'held') toyEuler.set(0.15, Math.PI + 0.5 + Math.sin(clock * 9) * 0.12, 0);
  else if (toy.mode === 'air') toyEuler.set(toy.t * 9, Math.atan2(toy.to.x - toy.from.x, toy.to.z - toy.from.z), 0);
  else if (toy.mode === 'down') toyEuler.set(0, 0.6, 0);
  else { // it dangles from the beak by its tail
    toyEuler.set(Math.PI / 2 + Math.sin(clock * 5) * 0.05 + (O.flying ? 0.1 : -0.2), owl.rotation.y + head.rotation.y * 0.6, 0); toyTurn.setFromEuler(toyEuler); g.quaternion.slerp(toyTurn, 1 - Math.exp(-16 * dt));
    const hang = mouthAt(grip).add(V(0, 0, TAIL * g.scale.x).applyQuaternion(g.quaternion)); g.position.lerp(hang, toy.t < 0.3 ? 1 - Math.exp(-20 * dt) : 1); return;
  }
  toyTurn.setFromEuler(toyEuler); if (toy.mode === 'air') g.quaternion.copy(toyTurn); else g.quaternion.slerp(toyTurn, 1 - Math.exp(-10 * dt));
}

/* ---------- Hide-and-seek trees ---------- */
// The owl sits behind the low front leaves: up = its face peeks out, ducked = hidden.
const leafA = mat(0x5f9e4f), leafB = mat(0x7dbb5c), bark = mat(0x7a553f);
const trees = [0, 1, 2, 3, 4].map(() => { // three the first time, all five when it is played again
  const g = new THREE.Group(), crown = new THREE.Group(); g.add(crown); g.visible = false; root.add(g);
  [[-0.17, 0.08, 0, 0.12], [0.17, 0.08, 0, 0.12], [0, 0.14, -0.16, 0.15], [-0.11, 0.25, -0.08, 0.11], [0.11, 0.25, -0.08, 0.11], [0, 0.32, -0.1, 0.11], [0, -0.08, -0.02, 0.15]]
    .forEach(([x, y, z, r]) => mesh(leaves, leafA, crown, [x, y, z], [r, r, r]));
  [[-0.09, -0.01, 0.13, 0.095], [0.09, -0.01, 0.13, 0.095], [0, -0.03, 0.15, 0.1], [-0.17, -0.05, 0.07, 0.09], [0.17, -0.05, 0.07, 0.09]]
    .forEach(([x, y, z, r]) => mesh(leaves, leafB, crown, [x, y, z], [r, r, r]));
  fuse(crown);
  const stem = mesh(new THREE.CylinderGeometry(0.03, 0.045, 1, 12), bark, g);
  return { g, crown, stem, at: V(), dir: V(), size: 0, sizeTo: 0, shake: 0 };
});
function plantTrees() {
  const xr = renderer.xr.isPresenting, side = pick([-1, 1]), k = xr ? 1 : 0.6;
  // [angle from straight ahead, height from the eyes]: a short turn, a big turn the other way, then up. All reachable from a chair.
  const spots = xr ? [[0.95 * side, -0.25], [-1.35 * side, -0.2], [0.3 * side, 0.38], [-0.62 * side, 0.12], [1.75 * side, 0.2]] : [[-0.22, 0.1, -0.12], [0.22, 0.1, -0.12], [0, 0.13, -0.32], [-0.4, 0.27, -0.6], [0.4, 0.27, -0.6]];
  trees.slice(0, grown ? 5 : 3).forEach((t, i) => {
    const [a, y, z] = spots[i];
    if (xr) { t.dir.set(Math.sin(a), 0, -Math.cos(a)); t.at.copy(headPos).addScaledVector(t.dir, 1.3); t.at.y = Math.min(headPos.y + y, 2.1 - root.position.y); }
    else { t.dir.set(0, 0, -1); t.at.set(a, y, z); }
    t.g.position.copy(t.at); t.g.rotation.y = xr ? Math.atan2(-t.dir.x, -t.dir.z) : 0; t.k = k; t.size = 0; t.sizeTo = 1; t.shake = 0;
    const tall = Math.max(0.05, (t.at.y + root.position.y) / k - 0.12); t.stem.scale.y = tall; t.stem.position.y = -0.12 - tall / 2;
  });
}
function animateTrees(dt) {
  trees.forEach((t, i) => {
    t.size += (t.sizeTo - t.size) * (1 - Math.exp(-4 * dt)); t.g.visible = t.size > 0.02; t.g.scale.setScalar(t.k * t.size || 0.001);
    t.shake = Math.max(0, t.shake - dt * 1.6); t.crown.rotation.z = Math.sin(clock * 1.1 + i * 2) * 0.012 + Math.sin(clock * 26) * 0.06 * t.shake;
  });
}
// Eyelids: for later rounds the player's eyes "close" softly while the owl hides. They hang in front of both eyes and turn with the head. The room stays faintly
// visible, for balance. Not on phones, and not for someone who is walking.
const eyelids = new THREE.Mesh(new THREE.SphereGeometry(0.4, 24, 16), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide, uniforms: { shut: { value: 0 } },
  vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float shut; varying vec3 d; void main() {
    vec3 n = normalize(d); float up = degrees(asin(n.y)), side = 1.0 - n.x * n.x * 0.5, gap = mix(75.0, -9.0, shut) * side, low = mix(75.0, -3.0, shut) * side;
    float lid = max(smoothstep(-6.0, 6.0, up + 6.0 - gap), smoothstep(-6.0, 6.0, -up - 6.0 - low)), rim = lid * (1.0 - lid) * 4.0;
    gl_FragColor = vec4(mix(vec3(0.085, 0.045, 0.06), vec3(0.42, 0.2, 0.16), rim * 0.6), lid * 0.93); }` }));
eyelids.renderOrder = 50; eyelids.frustumCulled = false; eyelids.visible = false; scene.add(eyelids);
const blink = { shut: 0, want: 0, speed: 0, was: V() }; // speed: how fast the player walks, smoothed
function animateEyelids(dt) {
  if (dt > 0) { blink.speed += (Math.min(3, headW.distanceTo(blink.was) / dt) - blink.speed) * (1 - Math.exp(-4 * dt)); blink.was.copy(headW); }
  const want = state === 'hide' && seek.phase === 'away' && !menu.open ? blink.want : 0; if (!want) blink.want = 0;
  blink.shut += clamp(want - blink.shut, -dt / 0.45, dt / 0.4); eyelids.visible = blink.shut > 0.01 && renderer.xr.isPresenting; panel.renderOrder = eyelids.visible ? 51 : 0; if (!eyelids.visible) return; // the sign can still be read
  eyelids.material.uniforms.shut.value = ss(blink.shut, 0, 1); eyelids.position.copy(headW); camera.getWorldQuaternion(eyelids.quaternion); eyelids.updateMatrixWorld();
}
const rustle = (t, much = 1) => { if (t.shake < 0.2) { t.shake = much; sfx.rustle(t.at); } };

/* ---------- Night hunt: a round window onto a moonlit meadow, for free play after the ending ---------- */
// The meadow really is behind the window. Anything back there is only drawn where that eye sees it through the opening, so moving your head shows more of it.
// Window space: the middle of the opening is the origin, +z points into the room, and the meadow lies behind (negative z).
const PANE = 0.5, HUNTS = 3, PERCH_AT = V(0.545, -0.3, 0.07); // size of the opening (meters from its middle), catches per hunt, where the owl waits
// Places where something can hide, as [sideways, away]. The first three are easy to see; for the others players may have to lean a little.
const SPOTS = [[-0.5, -1.5], [0.52, -1.9], [-0.1, -2.6], [-1.25, -2.7], [1.4, -2.9]];
const night = new THREE.Group(), frame = new THREE.Group(); night.visible = false; root.add(night); night.add(frame);
const view = { pane: { value: new THREE.Matrix4() }, opening: { value: 0 }, dawn: { value: 0 }, time: { value: 0 }, rustle: { value: V() }, moon: { value: V(-0.17, 0.115, -1).normalize() } };
// Where a point lies on the opening as seen by this eye (xy / z), and how far in front of the window it is (w)
const SEE = 'vec3 C = (pane * vec4(cameraPosition, 1.0)).xyz; vPane = C.z > 0.0 ? vec4(C.z * P.xy - P.z * C.xy, C.z - P.z, P.z) : vec4(1.0, 1.0, 0.0, P.z);';
const CUT = 'if (vPane.w < 0.0 && dot(vPane.xy, vPane.xy) > opening * opening * vPane.z * vPane.z) discard;';
const CUT_FAR = CUT.replace('vPane.w < 0.0 &&', 'vPane.w > -0.001 ||'); // for scenery, which never comes into the room
const twins = new Map(); // the same material, but cut off by the window
function clipped(m) {
  if (!twins.has(m)) {
    const t = m.clone(); twins.set(m, t); twins.set(t, t);
    t.onBeforeCompile = s => {
      Object.assign(s.uniforms, { pane: view.pane, opening: view.opening });
      s.vertexShader = 'uniform mat4 pane; varying vec4 vPane;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 W = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          W = instanceMatrix * W;
        #endif
        vec3 P = (pane * modelMatrix * W).xyz; ${SEE} }`);
      s.fragmentShader = 'uniform float opening; varying vec4 vPane;\n' + s.fragmentShader.replace('void main() {', 'void main() { ' + CUT);
    };
  }
  const t = twins.get(m); if (m.color) t.color.copy(m.color); return t;
}
const meadowMat = new THREE.ShaderMaterial({ uniforms: view, side: THREE.DoubleSide, // colors for night and for dawn; grass sways, and shakes where something hides
  vertexShader: `attribute vec3 dark, light; attribute float sway; uniform mat4 pane; uniform float dawn, time; uniform vec3 rustle; varying vec4 vPane; varying vec3 vTint;
    void main() { vec3 P = position; vec2 off = P.xz - rustle.xy; float shake = exp(-dot(off, off) / 0.03) * rustle.z;
      P.x += sway * (sin(time * 1.3 + P.x * 2.1 + P.z * 1.7) * 0.02 + shake * sin(time * 31.0 + P.x * 40.0) * 0.05); P.z += sway * shake * cos(time * 27.0) * 0.03;
      ${SEE} vTint = mix(dark, light, dawn); gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.0); }`,
  fragmentShader: `uniform float opening; varying vec4 vPane; varying vec3 vTint; void main() { ${CUT_FAR} gl_FragColor = vec4(vTint, 1.0); #include <colorspace_fragment>
    }`.replace('#include', '\n#include') });
const rgb = hex => new THREE.Color(hex).toArray(), glsl = hex => `vec3(${rgb(hex).map(v => v.toFixed(4))})`;
const MIST = [0x41599a, 0xffc39a], SKY = [0x0d1438, 0x7d93d6]; // [night, dawn]
const skyMat = new THREE.ShaderMaterial({ uniforms: view, side: THREE.DoubleSide,
  vertexShader: `uniform mat4 pane; varying vec4 vPane; varying vec3 vWay; void main() { vec3 P = position; ${SEE} vWay = P; gl_Position = projectionMatrix * modelViewMatrix * vec4(P, 1.0); }`,
  fragmentShader: `uniform float opening, dawn; uniform vec3 moon; varying vec4 vPane; varying vec3 vWay;
    float pit(vec2 q, vec2 c, float r) { return smoothstep(r + 0.09, r - 0.09, distance(q, c)); }
    void main() { ${CUT_FAR}
      vec3 d = normalize(vWay); float up = smoothstep(-0.03, 0.42, d.y), away = length(cross(d, moon)); // away: from the middle of the moon
      vec3 color = mix(mix(${glsl(MIST[0])}, ${glsl(MIST[1])}, dawn), mix(${glsl(SKY[0])}, ${glsl(SKY[1])}, dawn), up);
      color += vec3(0.32, 0.38, 0.5) * (1.0 - 0.8 * dawn) * (0.55 * exp(-away * 22.0) + 0.3 * exp(-away * 6.0));
      vec3 side = normalize(cross(moon, vec3(0.0, 1.0, 0.0))); vec2 q = vec2(dot(d, side), dot(d, cross(side, moon))) / 0.062;
      vec3 face = mix(vec3(0.93, 0.89, 0.74), vec3(0.72, 0.69, 0.62), 0.6 * max(max(pit(q, vec2(-0.32, 0.3), 0.26), pit(q, vec2(0.36, -0.05), 0.2)), max(pit(q, vec2(-0.1, -0.45), 0.17), pit(q, vec2(0.25, 0.52), 0.11))));
      color = mix(color, face, smoothstep(1.03, 0.97, length(q)) * (1.0 - 0.75 * dawn)); gl_FragColor = vec4(color, 1.0);
      #include <colorspace_fragment>
    }` });
const groundAt = (x, z) => -0.9 + 0.045 * Math.sin(x * 1.3 + z * 0.7) + 0.04 * Math.sin(z * 1.9 - x * 0.6) + ss(-z, 5, 14) * (0.95 + 0.4 * Math.sin(x * 0.45 + 1) + 0.12 * Math.sin(x * 1.3));
const inMeadow = ([x, z]) => V(x, groundAt(x, z), z), intoRoom = p => p.applyMatrix4(night.matrix); // window space to game space
{
  const P = [], D = [], L = [], W = [], glow = view.moon.value, shade = (p, hexes, k = 1) => hexes.map((h, i) => { const c = rgb(h), m = rgb(MIST[i]); return mix(c.map(v => v * k), m, ss(-p.z, 3, 15) * 0.85); });
  const dab = (p, colors, sway = 0) => { P.push(p.x, p.y, p.z); D.push(...colors[0]); L.push(...colors[1]); W.push(sway); };
  const shape = (g, hexes, m, flat) => { // adds a solid shape, lit softly from the moon's side
    g = g.index ? g.toNonIndexed() : g.clone(); if (m) g.applyMatrix4(m); const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { const at = V().fromBufferAttribute(p, i); dab(at, flat ? hexes.map(rgb) : shade(at, hexes, 0.55 + 0.75 * Math.max(0, V().fromBufferAttribute(n, i).dot(glow) * 0.6 + n.getY(i) * 0.4))); }
  };
  const at = (x, y, z, sx, sy = sx, sz = sx) => new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z), GRASS = [0x1d4247, 0x6d9a5a], TIPS = [0x4f8a86, 0xc3cf7c], LEAF = [0x1b3547, 0x5d8558], BARK = [0x2a2b45, 0x8a6350];
  const land = new THREE.PlaneGeometry(2, 1, 40, 30), q = land.attributes.position; // fans out into the distance
  for (let i = 0; i < q.count; i++) { const v = 0.5 + q.getY(i), z = -(0.02 + 16 * v ** 1.6), x = q.getX(i) * (2.2 - z * 0.95); q.setXYZ(i, x, groundAt(x, z), z); }
  land.computeVertexNormals(); shape(land, GRASS);
  const blade = (x, z, h, w, lean, colors = [GRASS, TIPS]) => { // one triangle
    const y = groundAt(x, z), a = rand(-0.9, 0.9), base = V(x, y, z), low = shade(base, colors[0], 0.9), tip = V(x + lean[0], y + h, z + lean[1]);
    dab(V(x - Math.cos(a) * w, y, z - Math.sin(a) * w), low); dab(V(x + Math.cos(a) * w, y, z + Math.sin(a) * w), low); dab(tip, shade(tip, colors[1], rand(0.7, 1.15)), 1);
  };
  const tuft = (x, z, n, r, tall) => { for (let i = 0; i < n; i++) { const a = rand(0, 6.283), d = Math.sqrt(Math.random()) * r; blade(x + Math.cos(a) * d, z + Math.sin(a) * d, tall * rand(0.6, 1) * (1 - 0.35 * d / r), 0.011, [Math.cos(a) * d * 0.7 + rand(-0.02, 0.02), Math.sin(a) * d * 0.5]); } };
  for (let i = 0; i < 1500; i++) { const z = -0.35 - 6.5 * Math.random() ** 1.25, x = rand(-1, 1) * (1.2 - z * 0.85); blade(x, z, rand(0.05, 0.12), 0.009 - z * 0.0012, [rand(-0.03, 0.03), rand(-0.02, 0.02)]); }
  SPOTS.forEach(([x, z]) => tuft(x, z, 85, 0.17, 0.25)); [[0.05, -1.35], [-1.15, -1.9], [1.25, -2.1], [0.75, -3.2], [-0.75, -3.3], [-2.1, -3.4], [2.2, -3.8], [0.2, -4.2]].forEach(([x, z]) => tuft(x, z, 45, 0.14, 0.2));
  const seed = new THREE.OctahedronGeometry(1), puff = new THREE.IcosahedronGeometry(1, 2), stem = new THREE.CylinderGeometry(0.6, 1, 1, 7).translate(0, 0.5, 0);
  for (let i = 0; i < 34; i++) { // pale flowers
    const z = -0.9 - 4 * Math.random(), x = rand(-1, 1) * (0.7 - z * 0.75), y = groundAt(x, z), h = rand(0.09, 0.16), c = pick([[0xaebfe8, 0xffffff], [0xc9b4ea, 0xf0c4e6], [0xd9d3b0, 0xffe59a]]); blade(x, z, h, 0.004, [0, 0]);
    for (let k = 0; k < 5; k++) shape(seed, c, at(x + Math.cos(k * 1.257) * 0.012, y + h + Math.sin(k * 1.257) * 0.012, z, 0.009, 0.009, 0.004), true); shape(seed, [0xe8d58a, 0xffcf5a], at(x, y + h, z + 0.004, 0.007), true);
  }
  const tree = (x, z, s) => { const y = groundAt(x, z) - 0.05; shape(stem, BARK, at(x, y, z, 0.09 * s, 0.75 * s, 0.09 * s)); [[0, 1.05, 0, 0.42], [-0.3, 0.85, 0.05, 0.3], [0.3, 0.88, -0.05, 0.32], [0.05, 1.38, 0, 0.27]].forEach(([a, b, c, r]) => shape(puff, LEAF, at(x + a * s, y + b * s, z + c * s, r * s))); };
  const pine = (x, z, s) => { const y = groundAt(x, z) - 0.05; shape(stem, BARK, at(x, y, z, 0.05 * s, 0.4 * s, 0.05 * s)); [[0.25, 0.36, 0.6], [0.6, 0.28, 0.5], [0.92, 0.2, 0.45]].forEach(([b, r, h]) => shape(cone, LEAF, at(x, y + (b + h / 2) * s, z, r * s, h * s, r * s))); };
  [[2.9, -4.6, 1.35], [-3.3, -5.6, 1.4], [-1.3, -8.5, 1.1], [4.6, -8, 1.5], [0.9, -10.5, 1.15], [-5.6, -9, 1.6]].forEach(t => tree(...t)); [[1.9, -7.4, 1.2], [2.5, -8.1, 1.5], [-2.5, -7.6, 1.35], [-3.4, -9.5, 1.6], [3.4, -10.5, 1.7], [-0.3, -12, 1.5], [6.8, -10.5, 1.9], [-7.4, -11, 1.8]].forEach(t => pine(...t));
  for (let i = 0; i < 130; i++) { // stars, which fade into the morning sky
    const a = rand(-1.25, 1.25), up = rand(0.1, 1.05), d = V(Math.sin(a) * Math.cos(up), Math.sin(up), -Math.cos(a) * Math.cos(up)); if (d.angleTo(glow) < 0.13) continue;
    const k = ss(d.y, -0.03, 0.42), c = [pick([0xffffff, 0xcfdcff, 0xfff0c8]), 0], g = seed.clone(); c[1] = new THREE.Color(...mix(rgb(MIST[1]), rgb(SKY[1]), k)).getHex(); shape(g, c, at(d.x * 18.5, d.y * 18.5, d.z * 18.5, rand(0.022, 0.05)), true);
  }
  shape(new THREE.CylinderGeometry(PANE + 0.004, PANE + 0.004, 0.09, 48, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.045), [0x35273a, 0x7a553f], null, true); // the thickness of the window
  const g = new THREE.BufferGeometry(); [['position', P, 3], ['dark', D, 3], ['light', L, 3], ['sway', W, 1]].forEach(([n, a, k]) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)));
  const sky = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 14, Math.PI, Math.PI), skyMat), meadow = new THREE.Mesh(g, meadowMat); sky.frustumCulled = meadow.frustumCulled = false; night.add(meadow, sky);
  // The frame: a wooden ring with a few leaves and flowers, and a twig for the owl to wait on
  const wood = mat(0x7a553f), pale = mat(0x94694c); mesh(new THREE.TorusGeometry(PANE + 0.022, 0.03, 10, 60), wood, frame); mesh(new THREE.TorusGeometry(PANE + 0.004, 0.011, 8, 60), pale, frame, [0, 0, 0.022]);
  limb(frame, [0.4, -0.35, 0.01], [0.5, -0.315, 0.06], 0.014, 0.012, wood); limb(frame, [0.5, -0.315, 0.06], [0.62, -0.31, 0.075], 0.012, 0.007, wood);
  for (let i = 0; i < 22; i++) { const a = 2.1 + (i < 13 ? i * 0.085 : 2.9 + (i - 13) * 0.09), r = PANE + 0.024 + (i % 2 ? 0.03 : -0.004); mesh(dot, i % 3 ? leaf : mint, frame, [Math.cos(a) * r, Math.sin(a) * r, 0.03 + (i % 3) * 0.006], [0.03, 0.013, 0.006], [0.3, 0.2, a + (i % 2 ? 0.7 : 2.2)]); }
  [[2.3, petal], [2.62, cloth], [2.95, petal], [5.2, cloth], [5.55, petal]].forEach(([a, m]) => { const x = Math.cos(a) * (PANE + 0.022), y = Math.sin(a) * (PANE + 0.022); for (let k = 0; k < 5; k++) mesh(dot, m, frame, [x + Math.cos(k * 1.257) * 0.014, y + Math.sin(k * 1.257) * 0.014, 0.043], [0.011, 0.011, 0.005]); mesh(dot, butter, frame, [x, y, 0.047], [0.009, 0.009, 0.006]); });
  fuse(frame);
}
// Fireflies wander over the grass, and gather above a hiding place when a player needs help
const FLIES = 18, flies = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.011), clipped(new THREE.MeshBasicMaterial({ color: 0xe9ff8c })), FLIES), flyAt = Array.from({ length: FLIES }, () => V()); flies.frustumCulled = false; night.add(flies);
const flyHome = flyAt.map((_, i) => { const z = -1 - 3.2 * (i / FLIES), x = rand(-1, 1) * (0.55 - z * 0.45); return V(x, groundAt(x, z) + rand(0.2, 0.75), z); });
const mark = mesh(new THREE.TorusGeometry(0.15, 0.007, 8, 40), clipped(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })), root); mark.visible = false; // where the player is pointing
const dusk = new THREE.Mesh(new THREE.SphereGeometry(28, 16, 10), new THREE.MeshBasicMaterial({ color: 0x050920, transparent: true, opacity: 0, side: THREE.BackSide, depthWrite: false })); dusk.renderOrder = -10; dusk.visible = false; scene.add(dusk); // darkens the room a little
// What there is to catch. live: how it moves in its hiding place (seconds, position to change); call: the sound that gives it away
const shell2 = mat(0x2f8f8a, { roughness: 0.25 }), husk = mat(0xc08a4e), huskDark = mat(0x8a5c36), luna = mat(0xc9f0cf);
const PREY = [
  { thing: 'a cricket', title: 'Crunchy!', fact: 'A cricket! Owls hear so well that some can hunt in total darkness.', call: p => sfx.chirp(p), live: (t, p) => { p.y += 0.13 + 0.2 * Math.max(0, Math.sin(t % 2.6 / 0.45 * Math.PI)) * (t % 2.6 < 0.45 ? 1 : 0); p.z += 0.14; },
    make: g => {
      mesh(ball, husk, g, [0, 0, -0.004], [0.0085, 0.0075, 0.02]); mesh(ball, huskDark, g, [0, 0.004, -0.008], [0.0078, 0.0052, 0.018]); mesh(ball, huskDark, g, [0, 0.001, 0.0185], [0.0078, 0.0078, 0.007]);
      [-1, 1].forEach(s => { mesh(bead, black, g, [s * 0.0058, 0.003, 0.0225], [0.002, 0.0024, 0.002]); limb(g, [s * 0.002, 0.006, 0.023], [s * 0.014, 0.02, 0.043], 0.0007, 0.0004, huskDark);
        limb(g, [s * 0.007, 0, -0.002], [s * 0.015, 0.015, -0.017], 0.0034, 0.0015, husk); limb(g, [s * 0.015, 0.015, -0.017], [s * 0.017, -0.01, -0.025], 0.0013, 0.0009, huskDark); [0.004, 0.013].forEach(z => limb(g, [s * 0.006, -0.002, z], [s * 0.016, -0.01, z + 0.004], 0.0012, 0.0008, huskDark)); });
    } },
  { thing: 'a moth', title: 'Caught a moth!', fact: 'Soft feathers let owls fly almost without a sound.', call: p => sfx.flutter(p), live: (t, p) => { p.x += Math.sin(t * 1.7) * 0.12; p.y += 0.36 + Math.sin(t * 2.9) * 0.05; p.z += Math.cos(t * 1.3) * 0.08; },
    make: g => {
      mesh(ball, cloth, g, [0, 0, -0.002], [0.0058, 0.006, 0.0145]); mesh(ball, cloth, g, [0, 0.0015, 0.0135], [0.0052, 0.0052, 0.005]); [-1, 1].forEach(s => { mesh(bead, black, g, [s * 0.0038, 0.003, 0.0165], [0.0016, 0.0018, 0.0014]); limb(g, [s * 0.0015, 0.005, 0.016], [s * 0.0095, 0.011, 0.027], 0.0009, 0.0005, butter); });
      return [-1, 1].map(s => { const w = new THREE.Group(); w.position.x = s * 0.003; g.add(w); mesh(bead, luna, w, [s * 0.021, 0, 0.0055], [0.0225, 0.0013, 0.0125], [0, -s * 0.35, 0]); mesh(bead, luna, w, [s * 0.0135, -0.0004, -0.0135], [0.0125, 0.0012, 0.0165], [0, s * 0.35, 0]); mesh(bead, petal, w, [s * 0.026, 0.0012, 0.0065], [0.0042, 0.0008, 0.0042]); mesh(bead, butter, w, [s * 0.014, 0.0009, -0.014], [0.0036, 0.0008, 0.0036]); fuse(w); return w; });
    } },
  { thing: 'a beetle', title: 'A shiny beetle!', fact: 'Small owls love beetles, crickets and moths.', call: p => sfx.buzz(p), live: (t, p) => { p.x += Math.sin(t * 0.9) * 0.05; p.y += 0.12 + Math.sin(t * 0.8) * 0.05; p.z += 0.15; },
    make: g => {
      mesh(ball, shell2, g, [0, 0.002, -0.004], [0.0145, 0.0115, 0.0185]); mesh(bead, black, g, [0, 0.0045, -0.005], [0.0007, 0.0095, 0.0178]); mesh(ball, shell2, g, [0, 0.001, 0.0125], [0.0105, 0.0085, 0.0075]); mesh(ball, black, g, [0, 0, 0.0195], [0.0065, 0.0058, 0.005]);
      [-1, 1].forEach(s => { limb(g, [s * 0.003, 0.002, 0.022], [s * 0.008, 0.007, 0.032], 0.0012, 0.0007, huskDark); [-0.012, 0, 0.011].forEach(z => limb(g, [s * 0.01, -0.002, z], [s * 0.021, -0.011, z * 1.5], 0.0013, 0.0009, huskDark)); });
    } },
].map(p => { const g = new THREE.Group(); g.visible = false; root.add(g); p.wings = p.make(g) ?? []; fuse(g); g.traverse(o => { if (o.isMesh) o.material = clipped(o.material); }); return { ...p, g }; });

/* ---------- The menu: every activity on a tree, once the owl is grown ---------- */
// A small sign hangs from a twig beside the stump. Choosing it, or pressing B or Y, grows a branch on each side of the owl with a sign for every activity,
// and a worm comes out from behind the one it suggests. Every activity earns a stamp the first time. All the stamps together earn the crown.
const ICONS = { // drawn around the middle, about 70 across
  dress: x => { x.fillRect(-36, 14, 72, 10); x.fillRect(-22, -32, 44, 48); x.fillStyle = '#e8604c'; x.fillRect(-22, 2, 44, 10); },
  fetch: x => { [[-18, -13, 12, 12], [4, -15, 12, 12], [-2, 8, 32, 20]].forEach(([a, b, c, d]) => { x.beginPath(); x.ellipse(a, b, c, d, 0, 0, 7); x.fill(); }); x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(27, 10); x.quadraticCurveTo(46, -6, 36, -24); x.stroke(); },
  hunt: x => { x.beginPath(); x.arc(0, 0, 32, 0.347, 4.517); x.arc(14, -12, 28, 3.907, 0.958, true); x.fill(); },
  hide: x => { x.fillRect(-6, 8, 12, 28); [[0, -14, 22], [-18, 3, 16], [18, 3, 16]].forEach(([a, b, r]) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }); },
  stars: x => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? 15 : 36; x.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } x.fill(); },
  copy: x => [[-19, 6, -0.22], [20, 2, -0.22]].forEach(([a, b, turn]) => { // two owls with their heads tipped the same way
    const dots = (r, y) => { x.beginPath(); [-7, 7].forEach(c => { x.moveTo(c + r, y); x.arc(c, y, r, 0, 7); }); x.fill(); }; x.save(); x.translate(a, b); x.rotate(turn); x.beginPath(); x.arc(0, 0, 18, 0, 7); x.fill();
    x.beginPath(); [-1, 1].forEach(s => { x.moveTo(s * 17, -4); x.lineTo(s * 17, -27); x.lineTo(s * 2, -16); }); x.fill(); x.fillStyle = '#fff6ea'; dots(6.5, -3); x.fillStyle = INK; dots(3, -3); x.fillStyle = '#f2a65a'; x.beginPath(); x.moveTo(-4, 4); x.lineTo(4, 4); x.lineTo(0, 11); x.fill(); x.restore(); }),
  egg: x => { x.beginPath(); x.moveTo(0, -36); x.bezierCurveTo(20, -36, 30, -4, 30, 10); x.bezierCurveTo(30, 28, 16, 37, 0, 37); x.bezierCurveTo(-16, 37, -30, 28, -30, 10); x.bezierCurveTo(-30, -4, -20, -36, 0, -36); x.fill(); x.fillStyle = '#58bfb2'; [[-9, -12, 6], [11, 2, 7], [-12, 16, 5]].forEach(([a, b, r]) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }); },
};
const GAMES = [ // at: which side of the owl the sign is on, and how far down
  { id: 'dress', at: [-1, 0], title: 'Dress up', color: 0xf9cfae, about: n => 'Try hats and a scarf on ' + n + '.' },
  { id: 'fetch', at: [-1, 1], title: 'Fetch', color: 0xbfe5d0, about: n => 'Toss a toy mouse, and ' + n + ' brings it back.' },
  { id: 'hunt', at: [1, 0], title: 'Night hunt', color: 0xccd4f8, about: n => 'Send ' + n + ' out into a moonlit meadow.' },
  { id: 'hide', at: [1, 1], title: 'Hide and seek', color: 0xd3e6a8, about: n => n + ' hides in the trees around you. Can you find it?' },
  { id: 'stars', at: [1, 2], title: 'Stars', color: 0xfde08d, about: n => 'Hang stars in your room for ' + n + ' to catch.' },
  { id: 'copy', at: [-1, 2], title: 'Copycat', color: 0xf7c9d4, about: n => 'Copy what ' + n + ' does. Can you remember all the moves?' },
  { id: 'egg', title: 'New egg', color: 0xf1e2d0, about: () => 'Start over and hatch a new owl.' },
], STAMPED = GAMES.filter(x => x.at), SOLO = ['hunt', 'hide', 'stars', 'copy'] /* games that put everything else away */, stamps = new Set(), gameOf = id => GAMES.find(x => x.id === id);
const menuTree = new THREE.Group(); root.add(menuTree); menuTree.visible = false; // turns, so that it also grows toward a player who stands behind the nest
const SIGN = [0.168, 0.062], HUNG = [0.116, 0.046]; // signs on the branches, and the two that hang from twigs
const INK = '#3a2418';
function makeSign(parent, p, turn, [w, h], game, color, title = game.title) { // a painted board that can be pressed
  const g = new THREE.Group(), cap = new THREE.Group(), face = mat(color, { roughness: 0.55, emissive: 0xffa63d, emissiveIntensity: 0 }); g.position.set(...p); g.rotation.set(...turn, 'YXZ'); parent.add(g); g.add(cap); g.visible = false;
  mesh(slab(w + 0.006, h + 0.006, 0.006, 0.013, 0.0015), wood, g, [0, 0, -0.006]); mesh(slab(w, h, 0.008, 0.01, 0.0015), face, cap);
  return Object.assign(button(g, cap, w, h, 0.008, { slop: 0.005, dip: 0.005, deep: 0.05, glow: k => { face.emissiveIntensity = k; } }), { game, title, label: sheet(w, h, cap, [0, 0, 0.0084], 640) });
}
const onBranch = (s, i) => [[s * 0.232, 0.195 - i * 0.076, 0.028 + i * 0.014], [-0.22 - i * 0.07, -s * 0.3, s * [0.03, -0.025, 0.02][i]]]; // where a sign goes, and how it is turned
const [branches, twigs] = [[[0.12, -0.12, 0.05], [0.17, -0.07, 0.06], [0.2, -0.02, 0.03], [0.225, 0.06, 0.005], [0.215, 0.15, -0.01], [0.235, 0.235, -0.02]], [[0.12, -0.12, 0.05], [0.155, -0.072, 0.065], [0.195, -0.047, 0.076], [0.246, -0.038, 0.076]]].map((path, k) => [-1, 1].map(s => {
  const g = new THREE.Group(), at = path.map(([x, y, z]) => [s * x, y, z]); menuTree.add(g); twiggy(g, at, k ? 0.0092 : 0.0125);
  sprigs(g, (k ? [[0.252, -0.031, 0.078, -0.7], [0.176, -0.049, 0.078, 0.6]] : [[0.19, -0.03, 0.055, -0.6], [0.247, 0.236, -0.016, 0.5], [0.222, 0.247, -0.018, -0.7], [0.137, 0.15, 0.004, 0.4], [0.33, 0.112, 0.02, -0.4], [0.142, 0.03, 0.03, 0.5]]).map(([x, y, z, r]) => [s * x, y, z, s * r]));
  if (!k) [[at[4], [0.142, 0.144, 0.002]], [at[3], [0.324, 0.106, 0.016]], [at[2], [0.146, 0.024, 0.028]]].forEach(([from, [x, y, z]]) => limb(g, from, [s * x, y, z], 0.0045, 0.0025, wood));
  fuse(g); const hook = new THREE.Group(), strings = new THREE.Group(); if (k) { // two strings, and room for a sign that sways a little
    g.add(hook); hook.add(strings); hook.position.set(s * 0.206, -0.045, 0.078); [-1, 1].forEach(e => limb(strings, [e * 0.032, 0, -0.001], [e * 0.031, -0.049, 0.008 + e * s * 0.0077], 0.0011, 0.0011, cloth));
  } return { g, hook, strings, base: V(...at[0]) };
}));
const hung = (k, ...a) => makeSign(twigs[k].hook, [0, -0.069, 0.018], [-0.45, k ? -0.25 : 0.25, 0], HUNG, ...a), signs = GAMES.map(x => x.at ? makeSign(menuTree, ...onBranch(...x.at), SIGN, x, x.color) : hung(0, x, x.color));
// "Keep playing" hangs where "New egg" was, so pressing twice by accident never says goodbye to an owl.
const sure = makeSign(menuTree, ...onBranch(-1, 2), SIGN, gameOf('egg'), 0xf1e2d0), keep = hung(0, null, 0xa5dfbf, 'Keep playing'), menuSign = hung(1, null, 0xe8604c, 'Menu'), skip = hung(1, null, 0xa5dfbf, 'Played before?'); // the menu sign says Close while the menu is open. skip: hangs in its place while the egg is waiting
menuSign.slop = 0.014; menuSign.deep = 0.07; skip.steady = 0.4; // a beam that only sweeps over it doesn't count, so nobody skips the beginning by accident
 signs.forEach(b => { b.rivals = signs; }); sure.rivals = keep.rivals = [sure, keep];
const SIGN_AT = V(0.206, -0.114, 0.096); // the middle of the menu sign
// The bell hangs on the other side of the stump, where New egg goes while the menu is open. In between games only the bell calls the owl, so it never lands on a hand that is busy with something else.
const BELL_AT = V(-0.206, -0.112, 0.088), call = { t: 0, age: 0, rang: false }; // t: seconds the owl still looks out for a hand; age: seconds since the bell; rang: rung for the first landing
const bell = (() => {
  const g = new THREE.Group(), cap = new THREE.Group(), swing = new THREE.Group(), clapper = new THREE.Group(), brass = mat(0xffc23d, { roughness: 0.3, emissive: 0x8a5200, emissiveIntensity: 0.35 }), hook = twigs[0].hook, top = -0.034;
  hook.add(g); g.position.copy(BELL_AT).sub(hook.position); g.add(cap); cap.add(swing); swing.position.copy(g.position).negate(); g.visible = false;
  const wall = [[0.004, -0.008], [0.016, -0.02], [0.02, -0.038], [0.027, -0.051], [0.031, -0.054], [0.0345, -0.052], [0.0335, -0.049], [0.0255, -0.039], [0.022, -0.025], [0.019, -0.011], [0.0125, -0.0025], [0.0001, 0]].map(([x, y]) => new THREE.Vector2(x, y + top));
  mesh(new THREE.LatheGeometry(wall, 32), brass, swing); mesh(new THREE.TorusGeometry(0.0065, 0.0019, 8, 20), brass, swing, [0, top + 0.005, 0]); limb(swing, [0, 0, 0], [0, top + 0.01, 0], 0.0016, 0.0016, coral); fuse(swing);
  swing.add(clapper); clapper.position.set(0, top - 0.008, 0); mesh(ballSmall, mat(0xb87c1c), clapper, [0, -0.048, 0], [0.0085, 0.0085, 0.0085]);
  return Object.assign(button(g, cap, 0.062, 0.064, 0.03, { slop: 0.014, dip: 0.003, deep: 0.07, glow: k => { brass.emissiveIntensity = 0.35 + k; } }), { swing, clapper, sway: 9, quiet: true }); // sway: seconds since it was rung
})();
const byBell = h => !h.flat && Math.min(h.pos.distanceTo(BELL_AT), h.tip.distanceTo(BELL_AT)) < 0.13;
function chimeBell() { bell.sway = 0; bell.wait = 0.6; sfx.bell(); }
function rung(dt, hs) { // true at the moment somebody rings it: like a sign, or by touching it in any way
  const was = bell.going; pushed(bell, dt, hs); let hit = !!bell.going && !was;
  for (const h of hands) {
    const on = h.active && !h.flat && h.sure > 0.2 && bell.out > 0.8 && h.tip.distanceTo(BELL_AT) < (h.atBell ? 0.06 : 0.038);
    if (on && !h.atBell && !hit && !bell.wait && hs.includes(h) && !carrying(h) && !(h === buddy && sat)) hit = true; h.atBell = on;
  }
  if (hit) chimeBell(); return hit;
}
function animateBell(dt) { bell.sway += dt; const k = Math.exp(-1.6 * bell.sway); bell.swing.rotation.z = 0.5 * k * Math.sin(12 * bell.sway); bell.clapper.rotation.z = -0.55 * k * Math.sin(12 * bell.sway - 0.7); }
// The worm
const worm = new THREE.Group(), wormHead = new THREE.Group(), LINKS = 9, rings = new THREE.InstancedMesh(ballSmall, mat(0xffffff), LINKS), bubble = sheet(0.096, 0.045, worm, [0, 0, 0], 512); menuSign.g.add(worm); // it lives behind the signs
worm.add(rings, wormHead); rings.frustumCulled = false;
{
  const pink = mat(0xf3a48f), blush = mat(0xf07f7c), dark = mat(0x4a2f25), eye = mat(0xffffff), pupil = mat(0x1a1722), blue = mat(0x3f6fb5);
  for (let i = 0; i < LINKS; i++) rings.setColorAt(i, new THREE.Color(i % 2 ? 0xf9c6b1 : 0xf3a48f));
  mesh(ballSmall, pink, wormHead, [0, 0, 0], [0.0142, 0.0136, 0.0134]);
  [-1, 1].forEach(s => { mesh(ballSmall, eye, wormHead, [s * 0.0062, 0.003, 0.0109], [0.0046, 0.0052, 0.003]); mesh(ballSmall, pupil, wormHead, [s * 0.0059, 0.0027, 0.0134], [0.0024, 0.0029, 0.0012]); mesh(ballSmall, eye, wormHead, [s * 0.0059 + 0.0008, 0.0038, 0.0145], [0.0008, 0.0009, 0.0004]);
    mesh(new THREE.TorusGeometry(0.0066, 0.0009, 8, 24), dark, wormHead, [s * 0.0067, 0.003, 0.0135], [1, 1, 1], [0, s * 0.2, 0]); mesh(ballSmall, blush, wormHead, [s * 0.0092, -0.0042, 0.0098], [0.0026, 0.0017, 0.0016]); });
  mesh(new THREE.TorusGeometry(0.0038, 0.0006, 6, 14, Math.PI), dark, wormHead, [0, -0.0035, 0.0132], [1, 1, 1], [0, 0, Math.PI]); // glasses above, a smile, and a bow tie
  [-1, 1].forEach(s => mesh(ballSmall, blue, wormHead, [s * 0.0056, -0.0142, 0.0085], [0.0052, 0.0036, 0.0022], [0, 0, s * 0.45])); mesh(ballSmall, blue, wormHead, [0, -0.0142, 0.0095], [0.0023, 0.0023, 0.0021]); fuse(wormHead);
}
const menu = { open: false, u: 0, size: 0, left: 0, page: 'main', t: 0, asked: false, later: 0, over: null, pick: null, inked: new Set(), rise: 0, side: 0, look: V(), trail: null, saying: false }; // u: 0 folded away, 1 grown; size: of the twig with the menu sign; left: of the other twig; later: seconds until it opens by itself; inked: the stamps that have been seen; side: which way it faces; look: what the owl looks at
const label = (x, text, cx, cy, width, size) => { // up to two lines, as large as fits
  x.font = `700 ${size}px ${FONT}`; const lines = ['']; text.split(' ').forEach(w => { const t = (lines.at(-1) + ' ' + w).trim(); if (lines.at(-1) && x.measureText(t).width > width) lines.push(w); else lines[lines.length - 1] = t; });
  lines.forEach((l, i) => x.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * size * 1.08, width));
};
function drawSign(b) {
  const id = b.game?.id, playing = id && id === activity && SOLO.includes(id), stamped = STAMPED.includes(b.game), key = [b.title, playing, menu.inked.has(id), id === 'dress' && hats.some(y => y.isNew)].join(); if (key === b.key) return; b.key = key;
  b.label.draw((x, w, h) => {
    x.fillStyle = x.strokeStyle = b === menuSign ? '#ffffff' : INK; x.textBaseline = 'middle';
    if (!b.game) { x.textAlign = 'center'; label(x, b.title, w / 2, h / 2 + 4, w - 50, b.title.length > 6 ? 94 : 150); return; }
    x.save(); x.translate(82, h / 2); x.scale(1.5, 1.5); ICONS[id](x); x.restore(); x.textAlign = 'left'; label(x, playing ? 'Stop playing' : b.title, 162, h / 2 + 4, stamped ? 322 : 440, stamped ? 62 : 88);
    if (!stamped) return; const cx = w - 78, cy = h / 2;
    if (!menu.inked.has(id)) { x.globalAlpha = 0.4; x.lineWidth = 5; x.setLineDash([13, 12]); x.beginPath(); x.arc(cx, cy, 50, 0, 7); x.stroke(); }
    else { // a round ink stamp with an owl's footprint
      x.translate(cx, cy); x.rotate(-0.22); x.fillStyle = x.strokeStyle = '#c23a30'; x.globalAlpha = 0.92; x.lineWidth = 8; x.beginPath(); x.arc(0, 0, 54, 0, 7); x.stroke(); x.lineWidth = 3; x.beginPath(); x.arc(0, 0, 43, 0, 7); x.stroke();
      x.lineCap = 'round'; x.lineWidth = 13; [[-20, -17], [0, -27], [20, -17], [0, 24]].forEach(([a, c]) => { x.beginPath(); x.moveTo(0, 4); x.lineTo(a, c); x.stroke(); });
    }
    if (id === 'dress' && hats.some(y => y.isNew)) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.setLineDash([]); x.fillStyle = '#e8604c'; x.beginPath(); x.roundRect(w - 172, 8, 164, 62, 31); x.fill(); x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.font = `700 44px ${FONT}`; x.fillText('New hat', w - 90, 41, 146); }
  });
}
const drawSigns = () => [...signs, sure, keep, menuSign, skip].forEach(drawSign);
const nextUp = () => hats.some(x => x.isNew) && activity !== 'dress' ? gameOf('dress') : STAMPED.find(x => !stamps.has(x.id) && x.id !== activity) ?? null; // what the worm suggests
function openMenu() {
  if (toy.mode !== 'home') toyMode('home'); toy.by = null; toy.due = toy.coming = false; hats.forEach(x => { x.by = null; }); wow = 0; idle = call.t = 0;
  Object.assign(menu, { open: true, t: 0, later: 0, page: 'main', over: null, pick: nextUp(), trail: null }); news = []; hands.forEach(h => { h.done = h.pinch; h.petting = false; }); sfx.grow(); notice();
  const side = Math.atan2(headPos.x, headPos.z); menu.side = renderer.xr.isPresenting && Math.hypot(headPos.x, headPos.z) > 0.2 && Math.abs(side) > 0.6 ? side : 0; // it faces the front, unless the player stands somewhere else
  turnTo('main'); const s = (menu.pick ?? GAMES[0]).at[0];
  bubble.draw((x, w, h) => { const say = !menu.pick ? 'Pick any you like!' : menu.pick.id === 'dress' && hats.some(y => y.isNew) ? 'Try your new hat!' : 'Try ' + menu.pick.title + '!', b = h - 44, tip = w / 2 - s * 64; // its tail points down at the worm
    x.fillStyle = '#ffffff'; x.strokeStyle = INK; x.lineWidth = 8; x.lineJoin = 'round'; x.beginPath(); x.roundRect(8, 8, w - 16, b - 8, 60); x.fill(); x.stroke(); x.beginPath(); x.moveTo(tip - 26, b - 6); x.lineTo(tip, h - 6); x.lineTo(tip + 26, b - 6); x.fill(); x.beginPath(); x.moveTo(tip - 26, b); x.lineTo(tip, h - 6); x.lineTo(tip + 26, b); x.stroke();
    x.fillStyle = INK; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 56px ${FONT}`; x.fillText(say, w / 2, b / 2 + 7, w - 60); });
}
function turnTo(page) { menu.page = page; menu.t = 0; [...signs, sure, keep, menuSign].forEach(b => { b.wait = 0.55; b.going = 0; b.ahead.clear(); }); drawSigns(); }
function closeMenu() { menu.open = false; menu.over = null; menuSign.wait = 0.6; menuSign.ahead.clear(); idle = since = 0; hands.forEach(h => { h.done = h.pinch; h.wait = Math.max(h.wait, 1); }); sat = buddy ? 1 : 0; armed = false; if (buddy) satY = buddy.pos.y; sfx.grow(); }
function stamp(id) { stamps.add(id); if (STAMPED.every(x => stamps.has(x.id))) earn('crown'); }
const HOW = (hs, touch) => { // how to press something, in the words for what this player holds
  const ctrl = hs.some(isController); return { pick: touch && !pointing ? 'Tap one.' : pointing ? 'Look at one and pinch.' : ctrl ? 'Touch one, or point and squeeze the trigger.' : 'Touch one, or point at it and pinch.',
    open: touch && !pointing ? 'Tap the Menu sign to choose a game.' : pointing ? 'Look at the Menu sign and pinch.' : ctrl ? 'Point at the Menu sign and squeeze the trigger' + (hs.some(h => isController(h) && h.src.gamepad?.buttons.length > 5) ? ', or press B or Y.' : '.') : 'Touch the Menu sign, or point at it and pinch.' };
};
// The open menu. Returns true when the player really wants a new egg.
function browse(dt, hs, touch) {
  if (menu.u === 1) menu.t += dt; idle = hs.some(h => h.down) ? 0 : idle + dt; const first = name.split(' ')[0], sureNow = menu.page === 'sure', say = (...a) => { menu.saying = true; caption(...a); menu.saying = false; };
  const middle = V(0, 0.1, 0), away = renderer.xr.isPresenting && offTo(V()) > 0.7 && Math.hypot(headPos.x, headPos.z) > 0.25; // the tree can't follow a player who has turned away, so sparkles lead back to it
  if (away) { if (!menu.trail || menu.trail.u > 1.2) menu.trail = { u: 0, from: gaze.clone() }; comet(menu.trail, middle, dt); } else menu.trail = null;
  if (menu.u === 1) for (const h of hs) if (h.dir.angleTo(middle.clone().sub(h.origin)) < 0.8) showPointer(h, 0.45);
  let hit = null, over = null; for (const b of sureNow ? [sure, keep, menuSign] : [...signs, menuSign]) { if (pushed(b, dt, hs, true)) hit = b; if (b.hot) over = b; }
  if (over && over !== menu.over) sfx.tick(); menu.over = over; const id = over?.game?.id;
  if (over) menu.look.copy(root.worldToLocal(menuTree.localToWorld(menuTree.worldToLocal(over.g.getWorldPosition(V())).add(V(0, 0, 0.12))))); // a little in front of the sign, or the owl would have to turn its head too far
  if (away) say('This way!', 'Follow the sparkles back to the nest to choose.', 5);
  else if (sureNow) say('Start over?', 'This says goodbye to ' + first + ' and starts with a new egg.', 5);
  else if (id && id === activity && SOLO.includes(id)) say('Stop playing?', first + ' comes back to the nest.', 5);
  else if (id) say(over.title, over.game.about(first), 5); else say('What shall we play?', HOW(hs, touch).pick + (stamps.size < STAMPED.length ? ' ' + stamps.size + ' of ' + STAMPED.length + ' stamps. Collect them all for a crown!' : ' You have every stamp!'), 5);
  const fresh = [...stamps].find(x => !menu.inked.has(x)); // new stamps are pressed onto the signs one by one
  if (fresh && !sureNow && !away && menu.t > 0.7 && (menu.inkAt ?? 0) < clock) { menu.inked.add(fresh); menu.inkAt = clock + 0.45; const b = signs.find(x => x.game.id === fresh); drawSigns(); b.cap.position.z = -0.005; sfx.thump(); burst(root.worldToLocal(b.g.localToWorld(V(0.063, 0, 0.012))), 7, [0xe8604c, ...GOLD], 0.12); }
  if (sureNow && menu.t > 15) turnTo('main'); if (!hit) return false;
  if (hit === sure) return true; if (hit === menuSign || hit === keep) closeMenu(); else if (hit.game.id === 'egg') { sfx.grow(); turnTo('sure'); }
  else { const stop = hit.game.id === activity && SOLO.includes(activity); closeMenu(); if (stop) stopGame(); else play(hit.game.id); } return false;
}
/* Starting and stopping activities. activity: what is out right now ('dress', 'fetch', 'hunt', 'hide', 'stars', 'copy'), or null */
function play(id) { if (id === activity) return; stopGame(); if (hunt.phase) next = id; else begin(id); } // the night window has to close first
function begin(id) {
  activity = id; next = cheer = null; since = 0; menu.later = call.t = 0; if (id !== 'dress' && id !== 'fetch') { buddy = null; O.petTo = 0; }
  if (id === 'hunt') startHunt(); else if (id === 'hide') startHide(); else if (id === 'stars') { go('stars'); caught = 0; } else if (id === 'copy') startCopy();
}
function stopGame() { // back to the nest
  menu.later = 0; stopMime(); if (hunt.phase) { menu.later = -1; if (hunt.phase !== 'close') { hunt.eye = hunt.hand = null; huntTo('close'); } } // -1: whoever stops a hunt in the menu has just seen the menu
  else if (state !== 'finale') { stars.forEach(s => root.remove(s.m)); stars = []; if (state === 'hide') endSeek(); go('finale'); T = 20; }
  activity = null;
}
function finishGame(title, text) { stopGame(); cheer = { title, text, t: 0 }; menu.later = 4; sfx.win(); burst(V(0, 0.42, -0.1), 40, GOLD, 0.4); } // the menu opens by itself, so there is always something to do next
const wormTurn = new THREE.Euler(), poseQ = new THREE.Quaternion();
function animateMenu(dt) {
  const side = menu.open ? menu.side : 0, moves = Math.abs(menuTree.rotation.y - side) > 0.01, hides = moves && !menu.u; // to face another way, everything folds up, turns and grows again
  const egging = !grown && (state === 'ready' || state === 'warm'), belled = !menu.open && !paused && (state === 'perch' || (grown && state === 'finale' && !hunt.phase)), ease = 1 - Math.exp((hides ? -16 : -5) * dt); // the bell is only there when it does something
  menu.size += (((grown || egging) && !hides ? 1 : 0) - menu.size) * ease; menu.left += (((belled || (grown && menu.open)) && !hides ? 1 : 0) - menu.left) * ease; if (hides && Math.max(menu.size, menu.left) < 0.04) menuTree.rotation.y = side;
  bell.out = clamp(bell.out + (belled && !menu.u && menu.left > 0.75 ? 4 : -7) * dt, 0, 1); bell.g.visible = bell.out > 0.02; bell.g.scale.setScalar(Math.max(0.001, bell.out * (1 + bell.lit * 0.15))); animateBell(dt); skip.out = grown ? 0 : menu.size; skip.g.visible = !grown; skip.g.scale.setScalar(1 + skip.lit * 0.12);
  menu.u = clamp(menu.u + (menu.open && !moves && menu.size > 0.8 ? dt / 0.7 : -dt / 0.45), 0, 1); menuTree.visible = Math.max(menu.size, menu.left) > 0.02 || menu.u > 0; const small = handheld ? 0.8 : 1; if (menuTree.scale.x !== small) { [SIGN_AT, BELL_AT].forEach(p => p.multiplyScalar(small / menuTree.scale.x)); menuTree.scale.setScalar(small); }
  const title = !menu.open ? 'Menu' : SOLO.includes(activity) ? 'Keep playing' : 'Close'; if (menuSign.title !== title) { menuSign.title = title; drawSign(menuSign); }
  if (!menuTree.visible) return;
  const e = ss(menu.u, 0.1, 0.85), asks = menu.page === 'sure', list = asks ? [sure, keep] : signs; branches.forEach(x => sprout(x, e)); sprout(twigs[0], menu.left); sprout(twigs[1], menu.size); twigs[0].strings.visible = e > 0.02; twigs[0].strings.scale.setScalar(Math.max(0.001, e));
  twigs.forEach(({ hook }, i) => { hook.rotation.z = Math.sin(clock * 1.3 + i * 2) * 0.025; }); menuSign.out = grown ? menu.size : 0; menuSign.g.visible = grown; menuSign.g.scale.setScalar(1 + menuSign.lit * 0.12);
  [...signs, sure, keep].forEach(b => { const i = list.indexOf(b), on = menu.u === 1 && menu.open && i >= 0 && menu.t > i * 0.06; b.out = clamp(b.out + (on ? 6 : -9) * dt, 0, 1); b.g.visible = b.out > 0.02; b.g.scale.setScalar(Math.max(0.001, b.out * (1 + 0.12 * Math.sin(Math.PI * b.out)))); }); // they pop up one after the other
  const picked = menu.pick && !asks ? signs.find(b => b.game === menu.pick) : null; if (picked && !menu.over) picked.glow(0.16 + 0.14 * Math.sin(clock * 5));
  // The worm: peeks over the menu sign now and then, comes out beside the sign it suggests when the menu is open, and looks at whatever the player points to
  const home = menu.open ? picked ?? signs[0] : menuSign, s = menu.open ? home.game.at[0] : 0, there = worm.parent === home.g; if (!there && menu.rise < 0.05) home.g.add(worm);
  const peek = menuSign.lit > 0.2 ? 0.42 : clock % 7 < 2.4 && !SOLO.includes(activity) ? 0.3 : 0, up = !there || menu.u % 1 ? 0 : !menu.open ? peek : asks || home.out < 0.9 ? 0 : 1; menu.rise += (up - menu.rise) * (1 - Math.exp((up > menu.rise ? -7 : -14) * dt));
  worm.visible = menu.rise > 0.02; if (!worm.visible || !there) return; const r = menu.rise, tall = 0.07 * r; worm.position.set(s * home.w / 2, s ? 0 : home.h / 2, -0.012);
  const wave = t => Math.sin(clock * 2.2 + t * 2.4) * 0.0045 * t * r, curve = s ? t => V(s * (-0.014 + 0.062 * r * Math.sin(t * 1.4)), 0.034 * r * (1 - Math.cos(t * 1.5)) + wave(t), 0.016 * t * t * r) : t => V(wave(t), -0.012 + (tall + 0.012) * t, 0.012 * t * t * r); // out to the side and up, or straight up
  for (let i = 0; i < LINKS; i++) { const p = curve(i / (LINKS - 1)); tmpO.position.copy(p); tmpO.rotation.set(0, 0, 0); tmpO.scale.set(0.0105, 0.0095, 0.0105).multiplyScalar(clamp(((s ? s * p.x : p.y) + 0.006) / 0.006, 0.001, 1)); tmpO.updateMatrix(); rings.setMatrixAt(i, tmpO.matrix); } rings.instanceMatrix.needsUpdate = true;
  const look = menu.over && menu.over !== home ? menu.over : null; wormHead.position.copy(curve(1)).add(V(s * 0.004, 0.009, 0.002)); wormHead.scale.setScalar(clamp(r * 2.5, 0.001, 1));
  if (look && menu.open) { const at = worm.worldToLocal(look.g.getWorldPosition(V())).sub(wormHead.position); wormTurn.set(clamp(-Math.atan2(at.y, 0.1) * 0.55, -0.4, 0.62), clamp(Math.atan2(at.x, 0.09), -0.95, 0.95), Math.sin(clock * 2.2) * 0.08); } else wormTurn.set(menu.open ? 0 : -0.2, menu.over ? -s * 0.7 : 0, Math.sin(clock * 2.2) * 0.12);
  wormHead.quaternion.slerp(poseQ.setFromEuler(wormTurn), 1 - Math.exp(-9 * dt));
  const talk = menu.open && !asks && r > 0.8 ? 1 : 0; menu.talk = (menu.talk ?? 0) + (talk - (menu.talk ?? 0)) * (1 - Math.exp(-10 * dt)); bubble.m.visible = menu.talk > 0.03; bubble.m.scale.setScalar(Math.max(0.001, menu.talk)); bubble.m.position.copy(wormHead.position).add(V(s * 0.012, 0.016 + 0.0225 * menu.talk, 0.004));
}

/* ---------- Caption panel ---------- */
const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 380;
const cx = cv.getContext('2d'), panelTex = new THREE.CanvasTexture(cv); panelTex.colorSpace = THREE.SRGBColorSpace; panelTex.anisotropy = 4;
const NEST_SIGN = V(0, 0.37, -0.12), panelHome = NEST_SIGN.clone(), panelAt = panelHome.clone(); // where the panel should be: over the nest (or the night window), unless the player has turned away from it
let homeTurn = 0, homeSize = 1; // which way it faces there, and how big it is
function hang(p, turn, size) { if (!panelAt.equals(panelHome) || panelAt.distanceTo(p) > 0.001) panelAt.copy(p); panelHome.copy(p); homeTurn = turn; homeSize = size; }
const panel = mesh(new THREE.PlaneGeometry(0.5, 0.5 * 380 / 1024), new THREE.MeshBasicMaterial({ map: panelTex, transparent: true }), root, [0, 0.37, -0.12]);
let capKey = '';
// The panel lives over the nest. Players who turn away and can't see it get it in front of them once they stop turning; it never chases a moving head.
const sign = { key: '', read: 0, lost: 0, back: 0, was: V(0, 0, -1), turning: 0 };
const yawOf = d => Math.atan2(d.x, -d.z), offTo = p => Math.abs(swing(yawOf(p.clone().sub(headPos)) - yawOf(gaze))); // how far the player has turned away from a place
function bringPanel(dir) { // about a meter in front, a little below or above eye level, wherever it doesn't cover the owl
  const flat = dir.clone().setY(0); if (flat.length() < 0.2) return; flat.normalize();
  const owlward = headAt().sub(headPos), [low, high] = [-0.3, 0.24].map(y => headPos.clone().add(flat).add(V(0, y, 0))), clear = p => p.clone().sub(headPos).angleTo(owlward);
  const spot = clear(low) > 0.32 || clear(low) > clear(high) ? low : high; if (spot.distanceTo(panelAt) > 0.3) panelAt.copy(spot); sign.lost = sign.back = 0;
}
function movePanel(dt) {
  const at = panel.position, ink = panel.material;
  if (!renderer.xr.isPresenting) { at.copy(panelHome); panelAt.copy(panelHome); panel.rotation.set(0, 0, 0); panel.scale.setScalar(homeSize); ink.opacity = 1; return; }
  sign.turning += (gaze.angleTo(sign.was) / Math.max(dt, 0.004) - sign.turning) * (1 - Math.exp(-6 * dt)); sign.was.copy(gaze);
  const wide = handheld ? 0.3 : 0.6, front = headPos.clone().sub(panelHome).normalize().dot(V(Math.sin(homeTurn), 0, Math.cos(homeTurn))) > 0.25, home = panelAt.equals(panelHome); // front: standing where the panel over the nest can be read
  if (sign.key !== capKey) { sign.key = capKey; sign.read = 0; }
  if (offTo(at) < wide && (front || !home)) { sign.read += dt; sign.lost = 0; } else if (sign.turning < 0.6) sign.lost += dt;
  if (state !== 'ready' && !trial && sign.lost > (sign.read < 1.5 ? 1 : state === 'hide' ? 2.5 : Infinity)) bringPanel(gaze); // something new to read, or a player who may be lost
  sign.back = !home && front && offTo(panelHome) < 0.4 && !(state === 'hide' && seek.phase === 'found') ? sign.back + dt : 0; if (sign.back > 0.8) panelAt.copy(panelHome);
  const jump = at.distanceTo(panelAt) > 0.25; ink.opacity = clamp(ink.opacity + (jump ? -5 : 4) * dt, 0, 1); // it fades out and in again somewhere else, rather than flying through the room
  if (!jump) at.lerp(panelAt, 1 - Math.exp(-5 * dt)); else if (!ink.opacity) at.copy(panelAt);
  const away = at.distanceTo(panelHome) > 0.02; panel.rotation.set(away ? 0 : homeSize > 1 ? 0.2 : -0.08, away ? Math.atan2(headPos.x - at.x, headPos.z - at.z) : homeTurn, 0, 'YXZ'); if (ink.opacity < 0.05 || !away) panel.scale.setScalar(away || at.distanceTo(panelAt) > 0.25 ? 1 : homeSize);
}
function caption(title, text, dots = -1, of = 5) { // dots: how many of them are done
  if ((trial && !trial.saying) || (menu.open && !menu.saying)) return; // the smoothness test, or the open menu, has the panel to itself
  const key = [title, text, dots, of].join('|'); if (key === capKey) return; capKey = key;
  cx.clearRect(0, 0, 1024, 380);
  cx.fillStyle = 'rgba(24,28,50,0.93)'; cx.beginPath(); cx.roundRect(8, 8, 1008, 364, 48); cx.fill();
  cx.textAlign = 'center'; cx.fillStyle = '#ffd37a'; cx.font = '700 74px system-ui, sans-serif'; cx.fillText(title, 512, 108, 940);
  cx.fillStyle = '#ffffff'; cx.font = '500 48px system-ui, sans-serif';
  const lines = ['']; text.split(' ').forEach(w => { const t = (lines.at(-1) + ' ' + w).trim(); if (cx.measureText(t).width > 900) lines.push(w); else lines[lines.length - 1] = t; });
  lines.slice(0, 3).forEach((l, i) => cx.fillText(l, 512, 188 + i * 60));
  if (dots >= 0) for (let i = 0; i < of; i++) { cx.fillStyle = i < dots ? '#ffd37a' : i === dots ? '#ffffff' : '#59628a'; cx.beginPath(); cx.arc(512 + (i - (of - 1) / 2) * 44, 340, i === dots ? 12 : 9, 0, 7); cx.fill(); }
  panelTex.needsUpdate = true;
  document.getElementById('live').textContent = title + '. ' + text;
}

/* ---------- Sound (all synthesized, no files) ---------- */
let ac = null;
const audioOn = () => { try { ac ??= new AudioContext(); ac.resume(); } catch { /* silent play is fine */ } };
// Sound coming from a place in the room, so players can turn toward it. In the flat preview it is ordinary sound.
function placed(p) {
  if (!ac || !renderer.xr.isPresenting) return ac?.destination;
  const v = camera.worldToLocal(root.localToWorld(p.clone())), n = new PannerNode(ac, { panningModel: 'HRTF', positionX: v.x, positionY: v.y, positionZ: v.z, refDistance: 1, rolloffFactor: 0.4 });
  n.connect(ac.destination); return n;
}
function noise(dur, vol, out, delay = 0) {
  if (!ac) return; const b = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = rand(-1, 1) * vol * Math.sin(Math.PI * i / d.length) * (0.5 + 0.5 * Math.sin(i / ac.sampleRate * 70));
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800; s.buffer = b; s.connect(f).connect(out); s.start(ac.currentTime + delay);
}
function tone(f0, f1, dur, vol = 0.12, type = 'sine', delay = 0, out = ac?.destination) {
  if (!ac) return; const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.04, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
const PENTA = [523, 587, 659, 784, 880, 1047];
// Loudness: a sound in the meadow should reach the player about as loud as a hoot from the nest.
const sfx = {
  hoot: (vol = 1) => { const k = 1.7 - O.grow * 0.8, out = placed(headAt()); tone(400 * k, 440 * k, 0.16, 0.14 * vol, 'sine', 0, out); tone(430 * k, 330 * k, 0.4, 0.16 * vol, 'sine', 0.24, out); },
  coo: () => { const out = placed(headAt()); [0, 0.13, 0.26, 0.39].forEach((d, i) => tone(350 + i * 14, 320 + i * 14, 0.15, 0.07, 'sine', d, out)); },
  rustle: (p, vol = 0.12) => noise(0.45, vol, placed(p)),
  chirp: p => { const out = placed(p); [0, 0.05, 0.1, 0.32, 0.37, 0.42, 0.7, 0.75, 0.8].forEach(d => tone(4300, 4150, 0.04, 0.09, 'sine', d, out)); },
  flutter: p => { const out = placed(p); for (let i = 0; i < 9; i++) noise(0.05, 0.13, out, 0.1 + i * 0.07); },
  buzz: p => { const out = placed(p); tone(190, 230, 0.35, 0.09, 'sawtooth', 0.15, out); tone(230, 180, 0.3, 0.08, 'sawtooth', 0.6, out); },
  far: p => { const out = placed(p); tone(300, 320, 0.2, 0.3, 'sine', 0, out); tone(320, 250, 0.5, 0.32, 'sine', 0.35, out); }, // another owl, far away
  whoosh: p => noise(0.25, 0.06, placed(p)),
  squeak: p => { const out = placed(p); tone(1150, 1900, 0.07, 0.07, 'triangle', 0, out); tone(1900, 1300, 0.09, 0.06, 'triangle', 0.075, out); },
  grow: () => { const out = placed(V(0, 0.1, 0)); noise(0.16, 0.07, out); noise(0.3, 0.07, out, 0.13); }, tick: () => tone(900, 980, 0.03, 0.025), thump: () => { tone(170, 70, 0.12, 0.2); noise(0.06, 0.05, placed(V(0, 0.1, 0))); },
  crack: () => { tone(1800, 300, 0.05, 0.08, 'square'); tone(1300, 200, 0.06, 0.06, 'square', 0.06); },
  bell: () => { const out = placed(BELL_AT); [[0, 1], [0.17, 0.6]].forEach(([d, k]) => { tone(1320, 1316, 1.3, 0.13 * k, 'sine', d, out); tone(2650, 2640, 0.8, 0.05 * k, 'sine', d, out); tone(3960, 3940, 0.35, 0.03 * k, 'sine', d, out); }); },
  grab: () => tone(500, 760, 0.09, 0.08), munch: () => [0, 0.13, 0.26].forEach(d => tone(260, 140, 0.08, 0.1, 'triangle', d)),
  chime: i => { const f = PENTA[i % 6]; tone(f, f, 0.7, 0.12); tone(f * 2, f * 2, 0.5, 0.04); },
  win: () => PENTA.forEach((f, i) => tone(f, f, 0.6, 0.1, 'sine', i * 0.11)),
};

/* ---------- Input: hands, controllers and mouse/touch all become the same thing ---------- */
// Four slots for the headset's or phone's inputs (some headsets report extra ones for a pinch), then one for the mouse.
const MOUSE = 4, hands = [0, 1, 2, 3, 4].map(i => ({ i, active: false, pinch: false, down: false, pos: V(), dir: V(0, 0, -1), origin: V(), flat: i === MOUSE, src: null, held: new Set(), last: V(), fling: V(), speeds: [], tip: V(), hot: false, aims: 0, still: 0, petting: false, done: false, hold: 0, wait: 0, atBell: false, park: 0, anchor: V(), atToy: 0, atOwl: 0,
  raw: V(), seen: -9, good: -9, calm: 9, odd: false, aimed: -9, points: false, palmed: false, open: 0, turned: 0, cup: false, lax: false, seat: V(), wrist: V(), sure: 0, same: 0, unseen: 0, astray: 0, hosted: -9 }));
// sure: seconds of believable readings in a row. same: seconds without any movement at all. unseen: seconds that a part of a bare hand has been missing. astray: seconds outside the player's view. hosted: when the owl was last on it or on its way to it.
// `flat` = a mouse or a finger on a phone screen: it aims a ray instead of reaching into the room.
const press = (H, b) => { if (!H.held.has(b)) { H.held.add(b); H.down = true; } H.pinch = true; };
const release = (H, b) => { H.held.delete(b); H.pinch = H.held.size > 0; };
const releaseAll = H => { H.held.clear(); H.pinch = false; };
// Headsets and browsers sometimes report a hand where there is none: a joint they can't see at some fixed spot, the hand of someone standing by, a controller
// on a shelf. The owl would fly there, so a reading only counts if it can be this player's own hand. With ?fps the sign says what was ignored.
const REACH = 1.15, oddities = { list: {}, last: '' }; // REACH: meters from the headset
function doubt(H, at, dt, tip, thumb, wrist, knuckle) { // what is wrong with this reading, or null. All in room space
  const far = at.distanceTo(headW), gone = clock - H.seen > 0.3, moved = at.distanceTo(H.raw), jump = !gone && moved > 0.3 + 6 * dt, palm = wrist && knuckle ? wrist.distanceTo(knuckle) : 0.08;
  H.raw.copy(at); H.seen = clock; H.calm = jump ? 0 : H.calm + dt; H.same = tip && !gone && moved < 1e-5 ? H.same + dt : 0; if (gone) H.sure = 0; // a hand that was lost may come back as something else
  const why = far > REACH ? 'too far (' + far.toFixed(1) + ' m)' : tip && (tip.distanceTo(thumb) > 0.2 || (wrist && tip.distanceTo(wrist) > 0.28)) ? 'odd fingers' : palm < 0.04 || palm > 0.14 ? 'squeezed'
    : H.same > 0.5 ? 'frozen' : H.calm < 0.15 ? 'jumped' : null; // frozen: real hands always tremble a little
  H.sure = why ? 0 : H.sure + dt; return why;
}
const odd = why => { const kind = why.split(' (')[0]; oddities.list[kind] = (oddities.list[kind] ?? 0) + 1; oddities.last = why; };
const there3 = j => j?.visible && Math.hypot(...j.matrix.elements.slice(0, 3)) > 0.5; // Wolvic shrinks a finger joint it can't see to nothing
const palmUp = h => h.cup && !h.turned; // held out for the owl, so not pointing at anything
const isController = h => h.src && !h.src.hand && !h.flat;
let handheld = false; // true in AR on a phone or tablet
let pointing = false; // true in a headset that only says where a pinch is aimed, for example when hand tracking was not allowed
let pinchEvents = false; // true once the headset has reported a bare-hand pinch itself; until then the game also watches the fingertips
const tracked = () => hands.some(h => h.src && !h.flat), bare = () => hands.some(h => h.src?.hand); // bare: playing without controllers
const dots = hands.map(() => mesh(ball, new THREE.MeshBasicMaterial({ color: 0xffd95a, transparent: true, opacity: 0.75 }), root, [0, 0, 0], [0.006, 0.006, 0.006]));
// Pointers: a short beam from the hand and a dot where it lands, whenever pointing does something. Faint while it is aimed at nothing in particular.
const BEAM = 0.45, soft = o => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, ...o });
const tinted = (g, f) => { const p = g.attributes.position, c = []; for (let i = 0; i < p.count; i++) c.push(...f(V().fromBufferAttribute(p, i))); return g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); };
const beamGeo = tinted(new THREE.CylinderGeometry(0.0009, 0.0024, 1, 8, 8, true).translate(0, 0.5, 0).rotateX(-Math.PI / 2), p => [1, 0.96, 0.8, Math.min(1, -p.z * 7) * (1 + p.z) ** 0.8 * 0.95]);
const dotGeo = mergeGeometries([tinted(new THREE.RingGeometry(0.9, 1.5, 28), () => [0.09, 0.1, 0.2, 0.6]), tinted(new THREE.CircleGeometry(1, 28).translate(0, 0, 0.01), () => [1, 0.85, 0.35, 1])]);
const beams = hands.slice(0, MOUSE).map(() => { const b = { line: mesh(beamGeo, soft(), root), dot: mesh(dotGeo, soft({ depthTest: false }), root), want: 0, hit: null, at: V() }; b.dot.renderOrder = 20; b.line.visible = b.dot.visible = false; return b; });
const showPointer = (h, want, hit = null) => { const b = beams[h.i]; if (b) { b.want = Math.max(b.want, want); if (hit) b.hit = hit; } }; // for this moment only. hit: where it lands, if that is anything
function animatePointers(dt) {
  beams.forEach((b, i) => {
    const h = hands[i], far = b.hit ? h.origin.distanceTo(b.hit) : BEAM, near = h.src?.hand ? ss(far, 0.05, 0.13) : ss(far, 0.02, 0.05); // so close to a surface, touching takes over
    const want = h.active && h.points && !h.flat && !palmUp(h) && !h.petting && !carrying(h) ? b.want : 0, k = 1 - Math.exp(-14 * dt), line = b.line.material, dot = b.dot.material;
    line.opacity += (want * near - line.opacity) * k; dot.opacity += ((want && b.hit ? 1 : 0) - dot.opacity) * k; b.line.visible = line.opacity > 0.02; b.dot.visible = dot.opacity > 0.02;
    if (h.active && h.points) { b.line.position.copy(h.origin); b.line.quaternion.setFromUnitVectors(V(0, 0, -1), h.dir); b.line.scale.set(1, 1, Math.max(0.01, Math.min(BEAM, far))); }
    if (b.hit) { b.at.copy(b.hit); b.dot.position.copy(b.hit); b.dot.scale.setScalar(b.hit.distanceTo(headPos) * (h.pinch ? 0.0055 : 0.0075)); b.dot.lookAt(headW); }
    b.want = 0; b.hit = null;
  });
}
const ctl = [0, 1, 2, 3].map(i => {
  const c = renderer.xr.getController(i), g = renderer.xr.getControllerGrip(i), h = renderer.xr.getHand(i); scene.add(c, g, h);
  const H = hands[i];
  c.addEventListener('connected', e => { 
    const src = e.data, screen = src.targetRayMode === 'screen'; H.src = src;
    H.flat = screen || src.targetRayMode !== 'tracked-pointer' || !(src.hand || src.gripSpace); // no position to reach with, only a direction
    if (screen) handheld = true; else if (!H.flat) handheld = false;
    pointing = !handheld && !tracked();
  });
  c.addEventListener('disconnected', () => { H.src = null; H.flat = false; releaseAll(H); });
  // Beginners squeeze whichever button they find, so trigger and grip both count (A/B/X/Y are read in readInput).
  c.addEventListener('selectstart', () => { if (H.src?.hand) pinchEvents = true; press(H, 'trigger'); }); c.addEventListener('selectend', () => release(H, 'trigger'));
  c.addEventListener('squeezestart', () => press(H, 'grip')); c.addEventListener('squeezeend', () => release(H, 'grip'));
  return { c, g, h };
});
const rayc = new THREE.Raycaster(), mouse = new THREE.Vector2();
const el = renderer.domElement;
const setMouse = e => { mouse.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); hands[MOUSE].active = true; };
el.addEventListener('pointermove', setMouse);
el.addEventListener('pointerdown', e => { setMouse(e); audioOn(); el.setPointerCapture(e.pointerId); hands[MOUSE].pinch = hands[MOUSE].down = true; });
const mouseUp = e => { hands[MOUSE].pinch = false; if (e.pointerType !== 'mouse') hands[MOUSE].active = false; };
el.addEventListener('pointerup', mouseUp); el.addEventListener('pointercancel', mouseUp);

// An open hand with the palm up is what calls the owl, so a bare hand that reaches, points or pinches never does. cup: true while the hand is held out like that.
function readPalm(H, joints, apart, dt) {
  const at = ['wrist', 'index-finger-phalanx-proximal', 'pinky-finger-phalanx-proximal', 'middle-finger-phalanx-proximal', 'middle-finger-tip', 'ring-finger-tip'].map(n => H.src.hand && there3(joints[n]) ? joints[n].getWorldPosition(V()) : null);
  H.seat.copy(H.pos); H.palmed = at.every(Boolean); H.unseen = H.palmed || !H.src.hand ? 0 : H.unseen + dt; if (!H.palmed) { if (H.unseen > 0.5) H.cup = H.lax = false; H.open = 0; return; }
  const [wrist, index, pinky, middle, tip, ring] = at, out = index.clone().sub(wrist).cross(pinky.clone().sub(wrist)).normalize(), up = H.src.handedness === 'left' ? -out.y : out.y; // up: 1 with the palm up, -1 with it down
  const long = wrist.distanceTo(middle), open = Math.min(wrist.distanceTo(tip), wrist.distanceTo(ring)) > 1.45 * long && apart > 0.025;
  H.open = up > 0.5 && (open || H.cup) ? H.open + dt : 0; H.turned = up < 0.1 ? H.turned + dt : 0; if (H.open > 0.25 && !H.cup) { H.cup = true; H.lax = false; } if (H.turned > 0.3) H.cup = false;
  const palm = root.worldToLocal(wrist.add(index).add(pinky).add(middle).divideScalar(4)); H.seat.lerp(palm, ss(up, 0.2, 0.6)); // the owl sits in the palm
}
const perchOn = h => (h.flat ? h.pos : h.seat).clone().add(V(0, 0.022, 0)); // where the owl's feet go
const keeps = h => h.flat || (h.astray < 0.7 && (h.palmed ? h.cup || h.lax : h.unseen < 0.5)); // still held out for the owl. Headsets lose sight of a finger now and then, so that is fine for a moment
// Headsets can report a hand where there is none, most often while the real one hangs down out of sight. So the owl only goes to a hand that has been there for a moment, in view
// and not above the player's head, and to a bare hand only if all of it can be seen.
const offView = h => { const back = gaze.clone().setY(0).normalize().multiplyScalar(-0.12), to = h.seat.clone().sub(headPos).sub(back); return Math.hypot(to.x, to.z) < 0.1 ? 0 : Math.min(gaze.angleTo(to), Math.abs(swing(yawOf(to) - yawOf(gaze)))); }; // how far it is from where the player looks, from the middle of the head, or a hand held close would seem to be far to the side. Low hands count as in view, or players would have to look down
const callable = h => h.flat || (h.sure > 0.6 && offView(h) < 0.96 && h.seat.y < headPos.y + 0.15 && (!h.src?.hand || h.palmed));
const lastCall = { text: '' }; // what the owl went to, for ?fps
function noteCall(h) {
  if (h.flat) return; lastCall.text = `${h.src?.handedness ?? 'unknown'} ${h.src?.hand ? 'hand, ' + (h.cup ? 'palm up' : 'after waiting') : 'controller'}, ${h.seat.distanceTo(headPos).toFixed(2)} m away, ${Math.round(offView(h) * 180 / Math.PI)}° off, seen for ${h.sure.toFixed(1)} s`;
}
const headPos = V(0, 0.3, 0.65), headW = V(), headDir = V(), gaze = V(0, 0, -1); // gaze = where the player looks, in game space
function readInput(dt) {
  root.updateMatrixWorld();
  const xr = renderer.xr.isPresenting;
  if (xr) renderer.xr.updateCamera(camera); // three normally does this while drawing, which is too late: everything here would use the head position from the picture before
  camera.getWorldPosition(headW); camera.getWorldDirection(headDir); headPos.copy(headW); root.worldToLocal(headPos); gaze.copy(headDir).applyAxisAngle(V(0, 1, 0), -root.rotation.y);
  ctl.forEach(({ c, g, h }, i) => {
    const H = hands[i]; H.active = false; if (!xr || !H.src) return;
    const a = h.joints?.['index-finger-tip'], b = h.joints?.['thumb-tip'];
    if (H.flat) { // a finger on a phone screen, or an aimed pinch: use the point on its ray that passes closest to the nest
      if (!c.visible || (!handheld && tracked())) return; H.active = true; c.getWorldPosition(H.origin); root.worldToLocal(H.origin);
      H.dir.set(0, 0, -1).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion())).applyAxisAngle(V(0, 1, 0), -root.rotation.y);
      H.pos.copy(H.origin).addScaledVector(H.dir, Math.max(0.3, V(0, 0.08, 0.08).sub(H.origin).dot(H.dir))); return;
    }
    if (!H.src.hand) [4, 5].forEach(n => { // 4: A or X, 5: B or Y. B or Y opens the menu, but until there is a menu it squeezes like any other button
      const on = !!H.src.gamepad?.buttons[n]?.pressed, key = n === 5 && grown; if (key && on && !H.key) menu.asked = true; if (n === 5) H.key = on; if (on && !key) press(H, n); else release(H, n);
    });
    const at = V(), tip = V(); let apart = 1, why;
    if (H.src.hand) {
      if (!h.visible || !there3(a) || !there3(b)) { if (!pinchEvents) release(H, 'trigger'); return; }
      const thumb = b.getWorldPosition(V()), [wrist, knuckle] = ['wrist', 'middle-finger-phalanx-proximal'].map(n => there3(h.joints[n]) ? h.joints[n].getWorldPosition(V()) : null); apart = a.getWorldPosition(tip).distanceTo(thumb); at.copy(tip).lerp(thumb, 0.5); why = doubt(H, at, dt, tip, thumb, wrist, knuckle); H.wrist.copy(wrist ?? at);
    } else { if (!g.visible) return; g.getWorldPosition(at); why = doubt(H, at, dt); }
    if (why) { // for a moment the hand stays where it was, so it doesn't drop what it holds
      if (!H.odd) odd(why); H.odd = true; H.active = clock - H.good < 0.15; if (!H.active && H.src.hand && !pinchEvents) release(H, 'trigger'); return;
    }
    H.odd = false; H.good = clock; H.active = true; H.pos.copy(root.worldToLocal(at));
    if (H.src.hand && !pinchEvents) { H.touching = apart < 0.017 ? (H.touching ?? 0) + dt : 0; if (H.touching > 0.12) press(H, 'trigger'); else if (apart > 0.03) release(H, 'trigger'); }
    if (c.visible) { c.getWorldPosition(H.origin); root.worldToLocal(H.origin); H.dir.set(0, 0, -1).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion())).applyAxisAngle(V(0, 1, 0), -root.rotation.y); H.aimed = clock; }
    H.points = clock - H.aimed < 0.2; if (!H.points) { H.origin.copy(H.pos); H.dir.set(0, 1, 0); } // not known where it points, as with a palm turned to the face: nowhere, then
    if (H.src.hand) H.tip.copy(root.worldToLocal(tip)); else H.tip.copy(H.points ? H.origin : H.pos); // what the player would poke with
    readPalm(H, h.joints, apart, dt);
  });
  if (tracked()) barehanded = bare();
  const [one, two] = hands.filter(h => h.active && h.src?.hand && !h.flat), twins = !!two && one.wrist.distanceTo(two.wrist) < 0.03; // both hands in one place: at least one of them isn't really there
  if (twins) { one.sure = two.sure = 0; if (!oddities.twins) odd('two hands in one place'); } oddities.twins = twins;
  const M = hands[MOUSE]; if (xr) M.active = false;
  else if (M.active) {
    rayc.setFromCamera(mouse, camera); M.origin.copy(rayc.ray.origin); root.worldToLocal(M.origin); M.dir.copy(rayc.ray.direction);
    M.pos.copy(M.origin).addScaledVector(M.dir, (0.08 - M.origin.z) / M.dir.z);
  }
  hands.forEach(h => { if (!h.active) h.cup = h.lax = false; if (h.flat || !h.active) h.seat.copy(h.pos); if (h.flat) h.points = h.active; h.astray = h.active && !h.flat && offView(h) > 1.4 ? h.astray + dt : 0; });
  hands.forEach(h => { // the fastest movement of the last moment, for tossing things. It outlives a short loss of tracking, which is common when bare hands throw.
    if (h.active && !h.odd && dt > 0) { const v = h.pos.clone().sub(h.last).divideScalar(dt); if (v.length() < 9) h.speeds.push([clock, v, h.pos.clone()]); }
    while (h.speeds.length && clock - h.speeds[0][0] > 0.16) h.speeds.shift();
    h.fling.set(0, 0, 0); for (let i = 2; i < h.speeds.length; i++) { const v = h.speeds[i][1].clone().add(h.speeds[i - 1][1]).add(h.speeds[i - 2][1]).divideScalar(3); if (v.length() > h.fling.length()) h.fling.copy(v); }
  });
  hands.forEach(h => { h.still = h.active && h.pos.distanceTo(h.last) < 0.25 * dt ? h.still + dt : 0; h.last.copy(h.pos); }); // seconds held (nearly) still
  hands.forEach(h => {
    h.hold = h.pinch ? h.hold + dt : 0; // seconds a button or pinch has been held
    if (h.active && h.pos.distanceTo(h.anchor) < 0.002) h.park += dt; else { h.park = 0; h.anchor.copy(h.pos); } // seconds without any hand tremor: a controller lying on a table
  });
  hands.forEach((h, i) => { dots[i].visible = h.active && !h.flat && h.sure > 0.3; dots[i].position.copy(h.pos); });
}
const gap = (h, p) => h.flat ? new THREE.Ray(h.origin, h.dir).distanceToPoint(p) : h.pos.distanceTo(p);
const grabGap = (h, p) => Math.min(gap(h, p), ...(h.down && !h.flat ? h.speeds.filter(s => clock - s[0] < 0.06).map(s => s[2].distanceTo(p)) : [])); // a fresh pinch also counts from where the hand was just before it closed
const live = () => hands.filter(h => h.active);

/* ---------- Game flow ---------- */
let state = 'ready', T = 0, clock = 0, warm = 0, perch = 0, fed = 0, caught = 0, both = 0, buddy = null, sat = 0, satY = 0, armed = false, idle = 0, wow = 0, tried = null, favorite = null, found = false, cooed = 0, name = '';
let grown = false, activity = null, next = null, since = 0, cheer = null; // grown: the first time through is done, so there is a menu; since: seconds this activity has been out; cheer: what the sign says after a game
let paused = null, arriving = 0, barehanded = false, skipping = false; // skipping: straight from the egg to a grown owl; paused: set while the player is out of the headset view and can come back; arriving: seconds left of putting the nest in front of a player who came back; barehanded: played without controllers
const go = s => { state = s; T = 0; };
const seek = { round: 0, order: [0, 1, 2], phase: 'grow', t: 0, look: 0, held: 0, hoot: 0, trail: null };
const seekTo = phase => { seek.phase = phase; seek.t = seek.look = seek.held = seek.hoot = 0; seek.trail = null; };
const endSeek = () => { trees.forEach(t => { t.sizeTo = 0; }); O.sizeTo = 1.4; };
function startHide() { // three rounds the first time, more rounds and trees when it is chosen from the menu
  go('hide'); seek.round = 0; seekTo('grow'); plantTrees(); O.sizeTo = 1.4 * trees[0].k; seek.order = [0, 1, 2];
  if (grown) for (seek.order = [Math.floor(Math.random() * 5)]; seek.order.length < HIDES_AGAIN;) { const t = Math.floor(Math.random() * 5); if (t !== seek.order.at(-1)) seek.order.push(t); } // never the same tree twice in a row
}
function reset(fresh = false) { // back to the egg: the same one, or a new one
  paused = null; arriving = 0; skipping = call.rang = false; call.t = bell.out = 0; stopMime(); if (fresh) { newOwl(); greet(); }
  grown = false; activity = next = cheer = null; since = 0; stamps.clear(); menu.inked.clear(); Object.assign(menu, { open: false, u: 0, size: 0, left: 0, asked: false, later: 0, over: null, rise: 0 }); menuTree.visible = false; menuTree.rotation.y = 0; sizes.dress = sizes.fetch = 0;
  Object.assign(hunt, { phase: null, eye: null, hand: null, ride: null, size: 0, dark: 0, done: 0 }); animateNight(0); hang(NEST_SIGN, 0, 1); panel.scale.setScalar(1);
  endSeek(); trees.forEach(t => { t.size = 0; }); seek.round = 0; seekTo('grow'); panel.position.copy(panelHome); panelAt.copy(panelHome);
  go('ready'); warm = perch = fed = caught = both = 0;
  egg.visible = true; egg.position.set(0, 0.045, 0); egg.scale.setScalar(1); eggTop.visible = true; eggTop.position.set(0, 0, 0); eggTop.rotation.set(0, 0, 0); eggBottom.scale.setScalar(1); crackDots.visible = true; crackDots.count = 0; shellMat.emissiveIntensity = 0;
  Object.assign(O, { size: 0, sizeTo: 0, grow: 0, growTo: 0, hop: 0, flying: false, pet: 0, petTo: 0, yaw: 0, face: 0, turn: 0, noticed: false }); buddy = null; idle = 0; hands.forEach(h => { h.wait = 0; }); wow = 0; tried = null; found = false; favorite = hats.find(x => x.title === FAVORITES[who.hat % FAVORITES.length]); news = []; O.dance = 0; resetToy(); hats.forEach(x => { takeOff(x); x.by = null; x.isNew = false; x.got = !x.prize; x.grown = 0; if (x.twig) x.twig.visible = false; x.g.visible = false; x.g.position.copy(x.home); x.g.scale.setScalar(0.001); }); O.pos.set(0, -0.02, 0); O.vel.set(0, 0, 0); O.target.copy(O.pos);
  hoppers.forEach(b => { b.eaten = false; b.by = null; b.g.position.copy(b.home); });
  stars.forEach(s => root.remove(s.m)); stars = [];
  name = nameOf(who); dressOwl(OWL_COLORS[who.color % OWL_COLORS.length]); drawSign(skip);
}
function hatch() { go('hatch'); egg.rotation.z = 0; crackDots.visible = false; O.sizeTo = 0.8; O.target.set(0, 0, 0); burst(V(0, 0.09, 0), 45, GOLD); sfx.win(); setTimeout(() => sfx.hoot(), 900); }
function grownUp(later) { setTimeout(() => sfx.hoot(), 1200); grown = true; since = 0; menu.later = later; if (!trial) met.set(who.code, name); } // from here on there is a menu. later: seconds until it opens by itself
// Leaving the headset view happens by accident too: in Wolvic, a pinch with the left palm toward the face is its Back gesture. So the owl waits in its nest for a while, with
// everything it has earned, and the start page offers to keep playing. A game that was going on is over. The first time through, the part they were in starts again.
const WAITS = 10; // minutes
function pause() {
  hands.forEach(h => { releaseAll(h); h.down = h.petting = h.done = false; }); hoppers.forEach(b => { b.by = null; }); hats.forEach(x => { x.by = null; }); if (toy.mode !== 'home') toyMode('home'); toy.by = null; toy.due = toy.coming = false;
  if (hunt.phase) { hunt.hand = null; endHunt(); } else if (grown) stopGame(); else if (state === 'hide') endSeek();
  stars.forEach(s => root.remove(s.m)); stars = []; Object.assign(menu, { open: false, over: null, asked: false, later: 0 }); buddy = next = cheer = null; sat = wow = idle = perch = both = 0;
  Object.assign(O, { petTo: 0, hop: 0, dance: 0 }); O.pos.set(0, 0, 0); O.vel.set(0, 0, 0); O.target.set(0, 0, 0); hang(NEST_SIGN, 0, 1); paused = { at: performance.now(), barehanded };
}
function resume() { paused = null; arriving = 0.6; }
function arrive(dt) {
  clock += dt; ring.visible = panel.visible = false; if (V().copy(headDir).setY(0).lengthSq() < 0.05) return; // looking straight up or down: wait
  placeRoot(arriving > 0.5 ? 1 : 1 - Math.exp(-6 * dt)); arriving = Math.max(0, arriving - dt); if (arriving) return;
  hands.forEach(h => { h.wait = 0; }); panel.position.copy(panelHome); panelAt.copy(panelHome); idle = since = 0; if (state === 'hide') startHide(); else if (!grown) go(state);
}
function placeRoot(ease = 1, yaw = null) { // put the nest within easy reach of this player, sitting or standing. Returns how far off it was.
  if (!renderer.xr.isPresenting) { root.position.set(0, 1, 0); root.rotation.y = 0; setStump(1); return 0; }
  const d = yaw === null ? headDir.clone().setY(0) : V(-Math.sin(yaw), 0, -Math.cos(yaw)); if (d.lengthSq() < 0.05) return 0; d.normalize();
  // Phones see a narrow view, so the nest sits farther away and higher there. Otherwise shorter players get it closer.
  const y = clamp(headW.y - (handheld ? 0.22 : 0.42), 0.45, 1.25);
  const reach = handheld ? 0.8 : THREE.MathUtils.mapLinear(clamp(headW.y, 1.2, 1.55), 1.2, 1.55, REACH_NEAR, REACH_FAR);
  const goal = headW.clone().addScaledVector(d, reach).setY(y), off = goal.distanceTo(root.position); if (!ease) return off;
  root.position.lerp(goal, ease); root.rotation.y += swing(Math.atan2(-d.x, -d.z) - root.rotation.y) * ease;
  setStump(root.position.y); return off;
}
// On the start screen the nest stays put while the player looks around. It moves only when they have really moved or turned away from it.
let adrift = 0, moving = false;
function settleRoot(dt) {
  if (T < 0.6) { placeRoot(T < 0.1 ? 1 : 1 - Math.exp(-6 * dt)); adrift = 0; moving = false; return; }
  const turned = Math.abs(swing(Math.atan2(-headDir.x, -headDir.z) - root.rotation.y)) > 0.75, off = placeRoot(0, root.rotation.y);
  adrift = turned || off > 0.13 ? adrift + dt : 0; if (adrift > 0.7) moving = true;
  if (moving && placeRoot(1 - Math.exp(-4 * dt)) < 0.015) moving = false;
}
function setStump(h) { trunk.scale.y = Math.max(0.1, h - 0.058); trunk.position.y = -0.058 - trunk.scale.y / 2; }

function update(dt) {
  T += dt; clock += dt; ring.visible = false; panel.visible = !(state === 'finale' && T > 1.8 && T < 6);
  hands.forEach(h => { h.aims = h.hot ? h.aims + dt : 0; h.hot = false; if (!h.pinch) h.done = false; });
  let hs = live(), clicked = hs.filter(h => h.down); const pulse = 1 + Math.sin(clock * 4) * 0.12;
  const guide = (p, r = 1) => { if (menu.open) return; ring.visible = true; ring.position.copy(p); ring.scale.setScalar(r * pulse); ring.lookAt(headW); };
  const touch = !renderer.xr.isPresenting || handheld || pointing, ctrl = hs.some(isController);
  // Restart shortcut: raise both hands to eye level and pinch (or hold both triggers) for 3 seconds to restart.
  // The raised hands matter: beginners often squeeze both hands without meaning anything by it.
  const raised = h => h.active && !h.flat && h.held.has('trigger') && h.pos.y > headPos.y - 0.05;
  both = hands.filter(raised).length > 1 && state !== 'ready' ? both + dt : 0;
  if (both > 3) { reset(true); return; }
  if (clicked.length) notice(); // any squeeze, pinch or tap calls the owl
  const how = HOW(hs, touch); since += dt;
  if (grown && !trial) {
    if (menu.asked) { if (menu.open) closeMenu(); else openMenu(); } else if (!menu.open && pushed(menuSign, dt, hs)) openMenu();
    if (!menu.open && state === 'finale' && !hunt.phase && T > 6) for (const h of hs) if (h.dir.angleTo(SIGN_AT.clone().sub(h.origin)) < 0.4 && gap(h, O.pos) > 0.2 && !nearThing(h)) showPointer(h, 0.4);
  }
  menu.asked = false;
  if (menu.open) { if (browse(dt, hs, touch) || idle > 90) { reset(true); return; } hs = []; clicked = []; } // whatever else is going on carries on by itself, but the hands belong to the menu

  hoppers.forEach((b, i) => {
    const on = state === 'feed' && !b.eaten; b.g.visible = on; if (!on) return; fidget(b, i);
    if (!b.by) b.g.position.lerp(b.home.clone().add(V(0, Math.sin(clock * 2 + i * 2) * 0.006, 0)), 1 - Math.exp(-6 * dt));
  });

  let skips = false; if (state === 'ready' || state === 'warm') { // who has played before can go straight to the grown owl and the menu
    skips = pushed(skip, dt, hs); for (const h of hs) if (h.dir.angleTo(SIGN_AT.clone().sub(h.origin)) < 0.3 && skip.out > 0.8) showPointer(h, 0.4);
  }
  if (skips) { if (moving) placeRoot(1); skipping = true; shellMat.emissiveIntensity = 0; hatch(); }
  else if (skip.hot && skip.out > 0.8 && !menu.open && (state === 'ready' || (state === 'warm' && !warm))) { if (state === 'ready') settleRoot(dt); caption('Played before?', (touch && !pointing ? 'Tap here' : ctrl ? 'Squeeze here' : 'Pinch here') + ' to skip ahead to a grown owl and all the games.'); }
  else if (state === 'ready') {
    settleRoot(dt);
    const unseen = !touch && !hs.length && T > 5; // nothing to play with: hands out of view, controllers asleep, or hand tracking not allowed
    caption('Hatchling', unseen ? 'Hold up your hands or pick up a controller. Not working? Restart and allow hand tracking.' : pointing ? 'Get comfortable, then touch your thumb and finger together to begin.' : touch ? 'Tap or click anywhere to begin.' : ctrl ? 'Get comfortable, then squeeze the trigger to begin.' : 'Get comfortable, then touch your thumb and finger together to begin.');
    if (T > 1 && clicked.some(h => !h.hot && !h.done)) { if (moving || placeRoot(0, root.rotation.y) > 0.13) placeRoot(1); sfx.grab(); go('warm'); }
  } else if (state === 'warm') {
    const c = V(0, 0.05, 0), near = hs.some(h => gap(h, c) < (h.flat ? 0.08 : 0.17));
    caption('Reach', near ? handheld || pointing ? 'It feels you! Keep holding.' : 'It feels you! Keep your hand there.' : pointing ? 'Something is inside. Aim at the egg, then pinch and hold to warm it.' : handheld ? 'Something is inside. Press and hold on the egg to warm it.' : hands[MOUSE].active && hs.length === 1 ? 'Something is inside. Hold over the egg to warm it.' : 'Something is inside. Hold your hand close to the egg to warm it.', 0);
    if (near) { const was = Math.floor(warm * 5); warm = Math.min(1, warm + dt / WARM_SECONDS); if (Math.floor(warm * 5) > was) sfx.crack(); }
    else guide(c, 1.9);
    shellMat.emissiveIntensity = warm * 0.45 + (near ? 0.08 + Math.sin(clock * 6) * 0.05 : 0);
    crackDots.count = Math.floor(warm * crackPts.length);
    egg.rotation.z = Math.sin(clock * 24) * 0.07 * warm * (Math.sin(clock * 2.3) > 0 ? 1 : 0.1);
    if (warm >= 1) hatch();
  } else if (state === 'hatch') {
    if (skipping) caption(returning ? 'Hello again!' : 'Hello!', name.split(' ')[0] + ' is growing up fast.'); else if (returning) caption('Hello again!', name.split(' ')[0] + ' is so happy that you came back.', 0); else caption('Hello, little one!', 'You are the first thing this owl has ever seen.', 0);
    eggTop.position.set(-T * 0.16, 0.05 + T * 0.35 - T * T * 0.5, -T * 0.12); eggTop.rotation.z = T * 3; if (T > 1.1) eggTop.visible = false;
    if (T > 1) eggBottom.scale.setScalar(Math.max(0.001, 1 - (T - 1) * 1.6)); if (T > 1.7) egg.visible = false;
    if (skipping && T > 2.2 && O.sizeTo < 1.4) { O.sizeTo = 1.4; O.growTo = O.hop = 1; burst(headAt(), 30, GOLD); sfx.win(); warmUp(); }
    if (T > 3.8 && skipping) { go('finale'); T = 6; grownUp(8); } else if (T > 3.8) go('feed');
  } else if (state === 'feed') {
    const holding = hoppers.some(b => b.by);
    caption(touch ? 'Drag' : ctrl ? 'Grab' : 'Pinch', holding ? 'Bring the grasshopper to the owl.' : touch ? 'Feeding time! Drag a grasshopper to the owl.' : ctrl ? 'Feeding time! Reach for a grasshopper, then squeeze and hold.' : 'Feeding time! Pinch a grasshopper and hold on.', 1);
    const mouth = mouthAt();
    const aim = (h, p) => new THREE.Ray(h.origin, h.dir).distanceToPoint(p);
    for (const h of hs) { // forgiving: a fresh squeeze grabs nearby or whatever is pointed at; an early squeeze grabs on touch
      if (!h.pinch || hoppers.some(b => b.by === h)) continue;
      const free = hoppers.filter(b => !b.eaten && !b.by), nearest = by => free.toSorted((a, b) => by(h, a.g.position) - by(h, b.g.position))[0];
      let b = nearest(gap); if (b && gap(h, b.g.position) >= (h.flat ? 0.05 : h.down ? GRAB_FRESH : GRAB_HELD)) b = null;
      if (!b && h.down && !h.flat) { b = nearest(aim); if (b && aim(h, b.g.position) >= GRAB_AIM) b = null; }
      if (b) { b.by = h; sfx.grab(); }
    }
    for (const b of hoppers) if (b.by) {
      if (!b.by.active || !b.by.pinch) { b.by = null; }
      else b.g.position.lerp(b.by.pos, 1 - Math.exp(-25 * dt));
      if (b.g.position.distanceTo(mouth) < FEED_RADIUS || (b.by?.flat && gap(b.by, mouth) < 0.045)) {
        b.eaten = true; b.by = null; fed++; O.chew = 0.7; O.hop = 1; O.sizeTo = 0.8 + 0.35 * fed / HOPPERS; O.growTo = 0.5 * fed / HOPPERS; burst(mouth, 12, GREEN, 0.2); sfx.munch();
      }
    }
    if (!holding) { const b = hoppers.find(b => !b.eaten); if (b) guide(b.g.position, 1); } else guide(mouth, 0.8);
    if (fed >= HOPPERS) { go('grow'); setTimeout(() => sfx.hoot(), 500); }
  } else if (state === 'grow') {
    caption('Look at those wings!', 'Your owl is ready to try flying.', 2);
    O.hop = Math.max(O.hop, 0.4); if (T > 2.8) go('perch');
  } else if (state === 'perch') {
    if (T <= dt) call.rang = false; const rings = rung(dt, hs); // the first landing teaches the bell, because that is how the owl is called from then on
    if (!call.rang) {
      caption('Ring the bell', pointing ? 'Look at the bell and pinch to call your owl.' : touch ? 'Tap the bell to call your owl.' : 'Touch the bell to call your owl.', 2); O.target.set(0, 0, 0); if (bell.out > 0.5) guide(BELL_AT, 1);
      for (const h of hs) if (h.dir.angleTo(BELL_AT.clone().sub(h.origin)) < 0.3) showPointer(h, 0.4);
      if (!rings && T > 25) chimeBell(); if (rings || T > 25) { call.rang = true; call.age = 0; notice(); O.hop = 0.7; setTimeout(() => sfx.hoot(), 350); } // in the end it rings by itself, so nobody gets stuck
      return;
    }
    call.age += dt; const h = nearestHand(hs.filter(h => !byBell(h)), true, PATIENCE, call.age), landed = h && O.pos.distanceTo(h.seat) < 0.1;
    caption('Hold still', landed ? 'It trusts you! Keep steady.' : touch ? 'Press and hold in open space. The owl will come to you.' : bare() ? 'Hold out one hand with the palm up. The owl will come to you.' : 'Hold out one hand in front of you. The owl will come to you.', 2);
    if (h) O.target.copy(perchOn(h)); else { O.target.set(0, 0, 0); guide(V(0.16, 0.08, 0.16), 1.1); }
    if (landed) { if (perch === 0) sfx.hoot(); perch += dt; }
    if (perch > PERCH_SECONDS) { O.sizeTo = 1.4; O.growTo = 1; burst(headAt(), 30, GOLD); sfx.win(); O.target.set(0, 0, 0); go('stars'); }
  } else if (state === 'stars') {
    const goal = grown ? STARS_AGAIN : STARS; caption('Point', `${touch ? 'Tap open space' : ctrl ? 'Point into the room and squeeze the trigger' : 'Point into the room and pinch'} to hang a star. ${goal - caught} to go!`, grown ? 5 : 3);
    const starAt = h => { const p = h.flat ? h.pos.clone() : h.origin.clone().addScaledVector(h.dir, 1.15); p.y = clamp(p.y, 0.3 - root.position.y, 2.2 - root.position.y); return h.points && (h.flat || p.distanceTo(headPos) > 0.6) ? p : null; }; // where this hand would hang one
    for (const h of hs) if (!h.hot) showPointer(h, 0.75, starAt(h));
    if (T > 1) for (const h of clicked) if (!h.hot && !h.done && stars.length < 3 && caught + stars.length < goal) {
      const p = starAt(h); if (!p) continue;
      const m = new THREE.Mesh(starGeo, starMat); m.position.copy(p); m.scale.setScalar(0.01); root.add(m); stars.push({ m, t: 0 }); sfx.grab();
    }
    for (const s of stars) { s.t += dt; s.m.scale.setScalar(Math.min(1, s.t * 4)); s.m.rotation.y = clock * 2; }
    if (stars[0]) {
      const p = stars[0].m.position; O.target.copy(p).add(V(0, -0.08, 0));
      if (O.pos.distanceTo(O.target) < 0.07 && stars[0].t > 0.3) { burst(p, 22, GOLD); sfx.chime(caught); root.remove(stars.shift().m); caught++; }
    } else O.target.set(0, 0, 0);
    if (caught >= goal) { stamp('stars'); if (grown) finishGame('Every star!', name.split(' ')[0] + ' caught them all.'); else startHide(); }
  } else if (state === 'hide') {
    hideAndSeek(dt, hs, clicked, guide, touch);
  } else if (state === 'copy') {
    copycat(dt, hs, guide, touch);
  } else if (state === 'finale') {
    if (T < 6) { // victory loop stays on the far side of the nest, never behind or into the player
      caption('Well done!', 'Watch it fly!', 5); if (T > 2 && T - dt <= 2) warmUp();
      const a = T * 2.1; O.target.set(Math.sin(a) * 0.45, 0.22 + Math.sin(T * 1.5) * 0.1, -0.5 + Math.cos(a) * 0.35);
      // Fireworks on the opposite side from the owl. Keep them off its body: a trail from there looks like droppings.
      if (Math.floor(T / 0.35) > Math.floor((T - dt) / 0.35)) burst(V((O.pos.x > 0 ? -1 : 1) * rand(0.15, 0.4), rand(0.36, 0.52), rand(-0.6, -0.3)), 26, GOLD, 0.35);
    } else if (hunt.phase) nightHunt(dt, hs, clicked, guide, ctrl, touch);
    else {
      if (!grown) grownUp(24);
      if (next) { begin(next); return; }
      if (menu.open) { // the owl waits, on the player's hand or in its nest
        if (buddy && !(buddy.active && keeps(buddy) && buddy.seat.y > headPos.y - 0.66 && buddy.pos.distanceTo(headPos) > 0.14)) buddy = null; O.petTo = 0;
        if (buddy) O.target.copy(perchOn(buddy)); else O.target.set(0, 0, 0); if (O.pos.length() > 0.7) route(); return;
      }
      const pal = freePlay(dt, hs), first = name.split(' ')[0], now = news[0], carried = hats.find(x => x.by); if (carried) { guide(wearAt(carried), 0.8); carried.isNew = false; }
      const squeeze = ctrl ? 'Squeeze the trigger' : 'Pinch', bored = idle > 20 && activity;
      if (now) { // a hat was earned: the sign says so for a while
        if (!now.t) { burst(activity === 'dress' ? now.hat.home : SIGN_AT, 40, GOLD, 0.3); sfx.win(); setTimeout(() => sfx.hoot(), 900); } now.t += dt; if (now.t > 6.5) news.shift();
      }
      if (cheer) { cheer.t += dt; if (cheer.t > 6) cheer = null; }
      if (menu.later && !trial && !now && !O.petTo && !carried && pal !== 'call') { menu.later = Math.max(0, menu.later - dt); if (!menu.later) { openMenu(); return; } }
      if (pal === 'carry') caption('Dress up', carried?.slot === 'neck' ? 'Bring the scarf to ' + first + '\'s neck.' : 'Put the ' + (carried?.title ?? 'hat') + ' on ' + first + '\'s head.', 5);
      else if (pal === 'wow') {
        if (tried.prize) caption(...tried.prize.on(first), 5);
        else if (tried === favorite) caption('You found it!', 'The ' + tried.title + ' is ' + first + '\'s favorite!', 5);
        else caption(tried.cheer ?? (tried.slot === 'neck' ? 'So cozy!' : 'Very fancy!'), found ? first + ' likes it, but the ' + favorite.title + ' is still the favorite.' : tried.slot === 'neck' ? 'Now, which hat is ' + first + '\'s favorite?' : first + ' likes it, but it is not the favorite. Try another hat!', 5);
      } else if (now && pal !== 'toy' && pal !== 'fetch') caption('A new hat!', now.hat.prize.won(first) + (activity === 'dress' ? '' : ' Look in the menu.'), 5);
      else if (pal === 'toy') caption('Play fetch', touch ? 'Drag the mouse where you like, then let go.' : 'Swing your arm and let go to toss the mouse!', 5);
      else if (pal === 'fetch') caption('Fetch!', 'Go get it, ' + first + '!', 5);
      else if (pal === 'offer') { guide(toy.g.position, 0.8); caption('Take the mouse', squeeze + ' and hold to take it, then toss it.', 5); }
      else if (pal === 'back') caption('Good fetch!', touch ? 'Press and hold in open space, or take the mouse from the owl.' : (bare() ? 'Hold out your hand, palm up. ' : 'Hold out your hand. ') + first + ' will bring it to you.', 5);
      else if (pal === 'gift') caption('Good fetch, ' + first + '!', touch ? 'Let go to send the owl back to the nest.' : !bare() ? squeeze + ' and hold to take the mouse, then toss it again.' : hs.length > 1 ? 'Take the mouse with your other hand, or turn your hand over.' : 'Turn your hand over to send ' + first + ' home with it.', 5); // no pinching with the palm up: in Wolvic, a pinch with the left palm toward the face leaves the headset view
      else if (pal === 'keep') caption('Again?', touch ? 'Drag the mouse to toss it again.' : 'Take the mouse from ' + first + ' to toss it again.', 5);
      else if (cheer) caption(cheer.title, cheer.text, 5);
      else if (pal === 'pet') caption(first + ' likes that!', 'Gently does it.', 5);
      else if (pal === 'perch') caption(first + ' likes you!', touch ? 'Let go to send it back to the nest.'
        : hs.length < 2 ? (!buddy.src?.hand ? squeeze : buddy.lax ? 'Lower your hand' : 'Turn your hand over') + ' to send it home. Then reach out and pet it.'
        : sat < 6 ? 'Try petting it with your other hand.' : (!buddy.src?.hand ? squeeze + ' or lower' : buddy.lax ? 'Lower' : 'Turn over or lower') + ' your hand to send it home.', 5);
      else if (pal === 'call') { caption(first + ' heard you!', touch ? 'Press and hold in open space. The owl will come to you.' : bare() ? 'Hold out one hand with the palm up.' : 'Hold out one hand and keep it still.', 5); if (!buddy && !activity) guide(V(0.16, 0.08, 0.16), 1.1); }
      else if (T < 14 && !activity) caption('Meet ' + name + '!', skipping ? 'Ring the bell to call your owl, or choose a game from the menu.' : touch ? 'You raised an owl!' : 'You reached, held, pointed and looked around: you know VR now!', 5);
      else if (bored || !activity) { caption(bored ? 'Something else?' : 'What next?', how.open + ' Or ring the bell to call ' + first + '.', 5); guide(SIGN_AT, 1.35); }
      else if (activity === 'dress') caption('Dress up', found ? 'Try on anything you like. The ' + favorite.title + ' is the favorite.' : 'Put a hat on ' + first + '. Can you find the favorite?', 5);
      else caption('Fetch', touch ? 'Drag the toy mouse where you like, then let go.' : 'Grab the toy mouse, swing your arm and let go!', 5);
      if (!pal && !bored && !now && since > 1.5) { // point out a new hat, or the first thing to try
        const fresh = hats.find(x => x.isNew && there(x)); if (activity === 'dress' && fresh) guide(fresh.g.position.clone().add(V(0, 0.02, 0)), 1); else if (activity === 'dress' && !tried) guide(hats[0].g.position.clone().add(V(0, 0.025, 0)), 0.9); else if (activity === 'fetch' && !toy.fetched) guide(toy.g.position, 0.9);
      }
      if (idle > 90) reset(true);
    }
  }
}

function comet(c, spot, dt) { // a comet of sparkles that leads from where the player looks (c.from) to a place in the room
  c.u += dt / 1.5; if (c.u >= 1) return; // turn level, never through the player
  const to = spot.clone().sub(headPos).normalize(), a = Math.atan2(c.from.x, -c.from.z), b = Math.atan2(to.x, -to.z), turn = a + swing(b - a) * c.u, y = clamp(THREE.MathUtils.lerp(c.from.y, to.y, c.u), -0.6, 0.6);
  burst(headPos.clone().add(V(Math.sin(turn), y, -Math.cos(turn))), 1, GOLD, 0.05);
}
// One round: the owl flies off or vanishes, peeks out of a tree and hoots; the player finds it by looking; it flies to their hand.
function hideAndSeek(dt, hs, clicked, guide, touch) {
  const xr = renderer.xr.isPresenting, k = trees[0].k, tree = trees[seek.order[seek.round]], rounds = grown ? HIDES_AGAIN : HIDES, dots = grown ? 5 : 4, looking = grown ? 'Round ' + (seek.round + 1) + ' of ' + rounds : 'Look around'; seek.t += dt;
  const peek = tree.at.clone().addScaledVector(tree.dir, -0.02 * k); peek.y += tree.at.y > headPos.y ? 0.07 * k : 0;
  if (seek.phase === 'grow') {
    caption('Hide and seek', 'Your owl wants to play! Trees are growing around you.', dots); O.target.set(0, 0, 0);
    if (seek.t > 2.8) seekTo('away');
  } else if (seek.phase === 'away') {
    if (seek.round === 0 && !grown) { // first time: just follow it with your eyes
      caption('Hide and seek', 'Watch the owl. Where is it going?', dots); O.target.copy(peek);
      if (O.pos.distanceTo(peek) < 0.08 || seek.t > 5) { rustle(tree); seekTo('seek'); }
    } else if (!menu.open && (blink.want || (seek.t <= dt && xr && !handheld && blink.speed < 0.35))) {
      blink.want = seek.t < 1.7 ? 1 : 0.001; caption('No peeking!', 'It is hiding. Listen...', dots);
      if (seek.t > 0.5 && O.size) { O.size = O.sizeTo = 0; O.pos.copy(peek); O.pos.y -= 0.17 * k; O.vel.set(0, 0, 0); sfx.flutter(headPos.clone().add(V(0, 0.4, 0))); } // from above, so it doesn't give away the tree
      if (seek.t > 2.1) { O.sizeTo = 1.4 * k; O.size = 0; seekTo('seek'); }
    } else {
      caption('Ready?', seek.round ? 'It is going to hide again...' : 'It is going to hide...', dots); O.sizeTo = 1.4 * k;
      if (seek.t > 1.2) { burst(headAt(), 30, GOLD); sfx.chime(3); O.size = 0; O.pos.copy(peek); O.pos.y -= 0.17 * k; O.vel.set(0, 0, 0); seekTo('seek'); }
    }
  } else if (seek.phase === 'seek') {
    const quiet = xr && !handheld && (seek.round || grown) ? HIDDEN_SECONDS : 0, late = seek.t - quiet, up = late < 0 ? 0 : clamp(Math.sin(late * 2 - 0.6) * 1.8 + 0.7, 0, 1); // later rounds: at first it can only be heard
    caption(looking, !xr ? 'Where is the owl? Tap its tree.' : handheld ? 'Where is the owl? Turn around with your phone to find it.' : late < 0 ? 'Listen! Which tree is hooting?' : 'Where is the owl? Turn your head and listen for the hoot.', dots);
    O.pos.copy(peek); O.pos.y -= 0.17 * k * (1 - up * up * (3 - 2 * up)); O.target.copy(O.pos); O.vel.set(0, 0, 0);
    seek.hoot -= dt; if (seek.hoot <= 0) { seek.hoot = late < 0 ? 2.4 : 3.14; sfx.hoot(1.5); rustle(tree, late < 0 ? 0.35 : 1); }
    const spot = tree.at.clone().add(V(0, 0.13 * k, 0)), seen = p => xr && !menu.open && gaze.angleTo(p.clone().sub(headPos)) < 0.24;
    const picked = p => clicked.some(h => !h.hot && !h.done && new THREE.Ray(h.origin, h.dir).distanceToPoint(p) < 0.2 * k);
    seek.look = seen(spot) ? seek.look + dt : 0;
    trees.forEach(t => { if (t !== tree && t.sizeTo) { const p = t.at.clone().add(V(0, 0.13 * k, 0)); if (picked(p)) rustle(t); } });
    if (seek.t > 1 && (seek.look > (late < 0 ? 0.7 : 0.5) || picked(spot))) {
      burst(spot, 35, GOLD); sfx.win(); O.hop = 1; seekTo('found');
      if (xr) bringPanel(tree.dir);
    } else if (xr && !menu.open && seek.t > HINT_SECONDS + (quiet ? 4 : 0) + (grown ? 2 : 0)) { // a comet of sparkles leads from where they look to the owl
      if (!seek.trail || seek.trail.u > 1.2) seek.trail = { u: 0, from: gaze.clone() };
      comet(seek.trail, spot, dt);
    }
  } else if (seek.phase === 'found') {
    const h = nearestHand(hs, true, 6, seek.t), landed = h && O.pos.distanceTo(h.seat) < 0.1, n = seek.round + 1;
    if (landed || seek.held) caption('Found ' + n + ' of ' + rounds + '!', n < rounds ? 'It wants to hide again. Get ready!' : 'You found every hiding place.', dots);
    else caption('You found it!', touch ? 'Press and hold in open space. The owl will come to you.' : bare() ? 'Hold out your hand, palm up. The owl will come to you.' : 'Hold out your hand. The owl will come to you.', dots);
    if (h && seek.t > 0.8) O.target.copy(perchOn(h));
    else { O.target.copy(peek).addScaledVector(tree.dir, -0.12 * k).add(V(0, 0.06 * k, 0)); if (xr) guide(headPos.clone().addScaledVector(tree.dir, handheld ? 0.7 : 0.42).add(V(0, handheld ? -0.1 : -0.25, 0)), 1.1); }
    if (landed) { if (!seek.held) sfx.hoot(); seek.held += dt; }
    if (seek.held > FOUND_PERCH_SECONDS || seek.t > 25) { // 25 s: nobody gets stuck here
      seek.round++; burst(headAt(), 20, GOLD); sfx.chime(seek.round + 1);
      if (seek.round < rounds) seekTo('away'); else { stamp('hide'); if (grown) finishGame('You win!', 'You found ' + name.split(' ')[0] + ' ' + rounds + ' times.'); else { endSeek(); go('finale'); sfx.win(); } }
    }
  }
}
/* ---------- Copycat: first the owl copies the player, then the player repeats what the owl does, one more move every round ---------- */
const NOTES = { left: 0, right: 2, raise: 3, up: 5 }; // the moves, and the note that goes with each. left and right are the player's
const copy = { phase: 'intro', t: 0, n: 0, round: 0, seq: [], misses: 0, on: {}, ready: false, last: null, flip: null, side: 1, idle: 0, until: 0, count: 0, held: 0 }; // on: seconds each move has been held; flip: true for a player who tilts to the owl's left instead of mirroring it
const copyTo = phase => Object.assign(copy, { phase, t: 0, n: 0, idle: 0, held: 0, ready: false, last: null });
const moves = () => renderer.xr.isPresenting && !tracked() || !renderer.xr.isPresenting ? ['left', 'right', 'up'] : ['left', 'right', 'up', 'raise']; // no hands to raise on a phone or with a mouse
function act(move, side = 1) { // the owl does it, with its note
  Object.assign(O.mime, { tilt: move === 'left' ? 1 : move === 'right' ? -1 : 0, up: move === 'up' ? 1 : 0, wing: move === 'raise' ? side : 0 }); if (move) { copy.until = clock + 0.75; sfx.chime(NOTES[move]); }
}
function stopMime() { Object.assign(O.mime, { on: false, tilt: 0, up: 0, wing: 0, spin: 0 }); }
function startCopy() {
  go('copy'); const all = moves(), seq = shuffled(all).slice(0, 3); while (seq.length < COPIES) seq.push(pick(all.filter(m => m !== seq.at(-1)))); // never the same move twice in a row
  Object.assign(copy, { seq, round: 0, misses: 0, on: {}, flip: null, count: 0, shown: null }); copyTo('intro');
}
function readMoves(dt, hs) { // which moves the player is making right now
  const was = m => copy.on[m] ? 0.75 : 1, is = {}, M = hands[MOUSE]; // easier to keep up than to start, so it doesn't flicker
  if (renderer.xr.isPresenting) {
    const right = V(1, 0, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())), roll = Math.asin(clamp(right.y, -1, 1)), pitch = Math.asin(clamp(headDir.y, -1, 1));
    is.left = roll > 0.24 * was('left'); is.right = roll < -0.24 * was('right'); is.up = pitch > 0.33 * was('up'); right.applyAxisAngle(V(0, 1, 0), -root.rotation.y);
    const up = hs.find(h => !h.flat && h.sure > 0.2 && h.pos.y > headPos.y - 0.2 / was('raise')); is.raise = !!up; if (up) copy.side = up.pos.clone().sub(headPos).dot(right) >= 0 ? 1 : -1;
    if (copy.flip) [is.left, is.right] = [is.right, is.left];
  } else { const on = M.active && M.pinch && !M.hot && !M.done; is.up = on && M.pos.y > 0.27; is.left = on && !is.up && M.pos.x < -0.06; is.right = on && !is.up && M.pos.x > 0.06; }
  for (const m in NOTES) copy.on[m] = is[m] ? (copy.on[m] ?? 0) + dt : 0;
}
function copycat(dt, hs, guide, touch) {
  const c = copy, xr = renderer.xr.isPresenting, first = name.split(' ')[0], list = c.seq.slice(0, c.round + 1), len = list.length, round = 'Round ' + (c.round + 1) + ' of ' + COPIES, does = (m, s = xr ? 0.12 : 0) => c.on[m] > s;
  O.mime.on = O.still = c.phase !== 'perch'; O.target.set(0, 0, 0);
  if (menu.open) { act(null); if (['show', 'turn', 'together'].includes(c.phase)) copyTo('show'); return; }
  c.t += dt; readMoves(dt, hs); if (clock > c.until && c.phase !== 'intro') act(null);
  const miss = () => { c.misses++; act(null); sfx.coo(); copyTo(c.misses > 1 ? 'together' : 'show'); };
  if (c.phase === 'intro') { // the owl copies the player, so they find out what the moves are
    caption('Copycat', (!xr ? 'Tap to the left, to the right or above. ' : moves().length > 3 ? 'Tilt your head, look up or raise a hand. ' : 'Tilt your head to one side, or look up. ') + first + ' copies you!', 5);
    const now = moves().filter(m => does(m)).sort((a, b) => c.on[a] - c.on[b])[0] ?? null; // the newest one
    if (now ? now !== c.shown : c.shown && clock > c.until) { if (now) c.count++; act(now, c.side); c.shown = now; }
    if ((c.count > 2 && !now && c.t > 5 && clock > c.until + 1.3) || c.t > 20) { act(null); sfx.hoot(); copyTo('swap'); }
  } else if (c.phase === 'swap') {
    caption('Now copy ' + first + '!', 'Watch closely, then do the same.', 5); if (c.t > 2.8) copyTo('show');
  } else if (c.phase === 'show') {
    const i = Math.floor((c.t - 1) / 1.25); caption(c.misses ? 'Almost!' : round, c.misses ? 'Watch once more.' : 'Watch ' + first + '.', clamp(i, 0, len), len);
    if (i >= c.n && c.n < len) act(list[c.n++]); else if (i >= len) copyTo('turn');
  } else if (c.phase === 'turn') {
    caption('Your turn!', len > 1 ? 'Do the same ' + len + ' moves.' : 'Do the same.', c.n, len); c.idle += dt; const want = list[c.n], other = { left: 'right', right: 'left' }[want];
    if (!Object.values(c.on).some(Boolean)) c.ready = true; if (!c.ready) { if (c.idle > 8) miss(); return; } // starts from a level head and lowered hands
    if (other && c.flip === null && (does(want) || does(other))) { c.flip = does(other); if (c.flip) [c.on.left, c.on.right] = [c.on.right, c.on.left]; } // the first tilt decides which way is left
    if (does(want)) { act(want, c.side); c.last = want; c.idle = 0; if (++c.n === len) { copyTo('good'); O.hop = 0.8; burst(headAt(), 14 + 6 * c.round, GOLD, 0.25); setTimeout(() => sfx.hoot(0.8), 500); } }
    else if (moves().some(m => m !== want && m !== c.last && does(m, xr ? 0.6 : 0)) || c.idle > 8) miss(); // a wrong move only counts when it is held
  } else if (c.phase === 'together') { // after two misses they do it at the same time, and that counts
    caption('Together!', 'Do it along with ' + first + '.', c.n, len); if (c.t < 1.2) return; const want = list[c.n];
    if (!c.held) act(want, c.side); c.held += dt; if (c.held < 2.8 && !(does(want) && c.held > 0.7)) c.until = clock + 0.1; else if (c.idle === 0) c.idle = c.held;
    if (c.idle && c.held > c.idle + 0.45) { c.held = c.idle = 0; if (++c.n === len) { copyTo('good'); O.hop = 0.8; burst(headAt(), 14, GOLD, 0.25); } }
  } else if (c.phase === 'good') {
    caption(['Yes!', 'That\'s it!', 'Well done!', 'Amazing!', 'All five!'][c.round] ?? 'Yes!', c.misses > 1 ? 'Good teamwork.' : c.round + 1 < COPIES ? 'One more move this time.' : 'What a memory!', len, len);
    if (c.t > 1.7) { c.misses = 0; if (++c.round < COPIES) copyTo('show'); else { c.round = COPIES - 1; stamp('copy'); copyTo('trick'); } }
  } else if (c.phase === 'trick') { // real owls can do this
    caption('Don\'t copy this one!', 'Owls can turn their heads almost all the way around.', 5); O.mime.spin = 4.5 * (ss(c.t, 1, 2.6) - ss(c.t, 3.4, 4.8)); if (c.t > 5.2) { O.mime.spin = 0; copyTo('perch'); }
  } else {
    const h = nearestHand(hs, true, 6, c.t), landed = h && O.pos.distanceTo(h.seat) < 0.1;
    caption('You did it!', landed ? first + ' had so much fun.' : touch ? 'Press and hold in open space. The owl will come to you.' : bare() ? 'Hold out your hand, palm up. The owl will come to you.' : 'Hold out your hand. The owl will come to you.', 5);
    if (h) O.target.copy(perchOn(h)); else guide(V(0.16, 0.08, 0.16), 1.1); if (landed) { if (!c.held) sfx.hoot(); c.held += dt; }
    if (c.held > 2 || c.t > 15) { finishGame('What a memory!', 'You copied every move.'); if (landed) { buddy = h; sat = 1; satY = h.pos.y; armed = false; } } // 15 s: nobody gets stuck here
  }
}
const inZone = (b, at) => { const p = b.g.worldToLocal(root.localToWorld(at.clone())); return Math.abs(p.x) < b.w / 2 + b.slop && Math.abs(p.y) < b.h / 2 + b.slop && Math.abs(p.z) < b.deep; };
// Closing the fingers moves a hand a little, so a pinch counts for the button the hand was at just before.
function touches(b, h) { const was = h.down && h.speeds[0]?.[2]; return inZone(b, was && b.rivals.some(x => inZone(x, was)) ? was : h.pos); }
// Returns true once this button has been pressed all the way down. mine: nothing else wants the hands right now, as with the open menu.
function pushed(b, dt, hs, mine = false) {
  const slide = z => { b.cap.position.z += (z - b.cap.position.z) * (1 - Math.exp(-30 * dt)); }; b.hot = false;
  if (b.going) { b.going -= dt; slide(-b.dip); if (b.going > 0) return false; b.going = 0; return true; }
  b.wait = Math.max(0, b.wait - dt);
  const local = p => b.g.worldToLocal(root.localToWorld(p.clone())), over = (p, slop) => Math.abs(p.x) < b.w / 2 + slop && Math.abs(p.y) < b.h / 2 + slop, middle = O.pos.clone().add(V(0, 0.09 * O.size, 0));
  let push = 0;
  if (b.out > 0.8) for (const h of hs) {
    const t = local(h.tip);
    // Hands that are busy with the owl, a hat or the toy don't count, even if they happen to point this way.
    const calling = !mine && h === buddy, perch = calling && sat; // the hand that holds the owl can still point, unless the owl holds out the toy: then a squeeze takes that
    if (h.done || (!mine && (carrying(h) || h.petting || nearToy(h) || (perch && toy.mode === 'beak') || (!h.flat && ((!calling && gap(h, middle) < 0.2 && !O.flying) || nearThing(h)) && !inZone(b, h.pos))))) { b.ahead.delete(h); continue; }
    const o = local(h.origin), d = local(h.origin.clone().add(h.dir)).sub(o), k = (b.front - o.z) / d.z, aimed = !palmUp(h) && d.z < 0 && k > 0 && over(o.addScaledVector(d, k), h.flat ? b.slop / 2 : b.slop);
    const touching = !h.flat && !perch && touches(b, h); if (aimed || touching) b.hot = h.hot = true; if (aimed) showPointer(h, 1, root.worldToLocal(b.g.localToWorld(o.clone())));
    let poked = false; if (!h.flat && !perch) { // a fingertip or controller tip that comes from the front and pushes in
      const from = b.ahead.get(h); // where it was just before it touched. Sliding across, or passing by on the way down, is not a poke
      if (t.z > b.front) { if (!from || t.z > b.front + 0.02) b.ahead.set(h, t); } else if (!over(t, b.slop / 2)) b.ahead.delete(h); else if (from && t.z > -0.05 && from.z - t.z > 0.7 * Math.hypot(from.x - t.x, from.y - t.y)) { push = Math.max(push, b.front - t.z); poked = push > 0.008; }
    }
    if (!b.wait && (poked || (h.down && (touching || (aimed && (h.flat || h.aims >= (b.steady ?? 0))))))) { b.going = 0.25; h.done = true; if (!mine && h === buddy) { buddy = null; h.wait = 3; } b.rivals.forEach(x => x.ahead.clear()); if (!b.quiet) sfx.grab(); }
  }
  slide(-Math.min(push, b.dip)); b.lit += ((b.hot ? 0.45 : 0) - b.lit) * (1 - Math.exp(-12 * dt)); b.glow(b.lit); return false;
}
const DANCE = 2.4; // seconds the owl twirls when it gets its favorite hat
// Picking up a hat and putting it on the owl. It goes on by itself when it gets close; letting go anywhere else sends it back to the branch.
const carrying = h => toy.by === h || hats.some(x => x.by === h);
const nearThing = h => hats.some(x => !x.worn && there(x) && h.pos.distanceTo(x.g.position) < 0.13) || (toy.mode === 'home' && sizes.fetch > 0.5 && h.pos.distanceTo(toy.g.position) < 0.13); // probably reaching for a hat or the toy
const aimsAtThing = h => { const r = new THREE.Ray(h.origin, h.dir); return hats.some(x => !x.worn && there(x) && r.distanceToPoint(holdAt(x)) < 0.05) || (toy.mode === 'home' && sizes.fetch > 0.5 && r.distanceToPoint(toy.g.position) < 0.05); };
const wearAt = x => place(wearer(x), x.spot);
const wornReach = x => x.slot === 'neck' ? 0.06 : 0.085;
const holdAt = x => x.worn ? place(wearer(x), x.slot === 'neck' ? V(0.016, 0.084, 0.046) : x.spot.clone().add(V(0, 0.016, 0))) : x.g.position.clone().add(V(0, x.slot === 'neck' ? 0 : 0.02, 0)); // where to take hold: a worn scarf by its knot
function dressUp(dt, hs) {
  wow = Math.max(0, wow - dt);
  const owlAt = O.pos.clone().add(V(0, 0.09 * O.size, 0));
  for (const h of hs) {
    if (!h.pinch || h.done || carrying(h) || (h === buddy && sat)) continue;
    const reach = x => h.flat ? (x.worn ? 0.022 : 0.045) : x.worn ? (h.down ? wornReach(x) : 0) : h.down ? 0.11 : 0.06;
    if (h.flat && !h.down) continue;
    let x = hats.filter(x => !x.by && there(x) && reach(x)).map(x => [grabGap(h, holdAt(x)) / reach(x), x]).sort((a, b) => a[0] - b[0])[0]; x = x && x[0] < 1 ? x[1] : null;
    if (!x && h.down && !h.flat && gap(h, owlAt) > 0.22) { // or point at one
      const aim = x => new THREE.Ray(h.origin, h.dir).distanceToPoint(holdAt(x)); x = hats.filter(x => !x.by && !x.worn && there(x)).toSorted((a, b) => aim(a) - aim(b))[0]; if (x && aim(x) > 0.05) x = null;
    }
    if (x) { x.away = !x.worn; takeOff(x); x.by = h; h.petting = false; if (h === buddy) buddy = null; sfx.grab(); }
  }
  for (const x of hats) if (x.by) {
    const h = x.by, spot = wearAt(x), far = h.flat ? gap(h, spot) : x.g.position.distanceTo(spot), let_go = !h.active || !h.pinch;
    if (far > 0.13) x.away = true; // one just taken off has to leave the owl before it goes back on
    if (!let_go) x.g.position.lerp(h.pos, 1 - Math.exp(-25 * dt));
    if (let_go ? far < (h.flat ? 0.07 : 0.15) : x.away && far < (h.flat ? 0.05 : 0.085)) {
      putOn(x); tried = x; x.isNew = false; stamp('dress'); const best = x === favorite; wow = best ? 6 : 4.5; h.wait = 3; h.done = h.pinch; O.hop = best ? 1 : 0.6;
      if (best) { found = true; O.dance = DANCE; sfx.win(); setTimeout(() => sfx.hoot(), 700); setTimeout(() => sfx.hoot(), 1500); } else { sfx.chime(hats.indexOf(x)); setTimeout(() => sfx.coo(), 350); }
      burst(headAt().add(V(0, 0.09 * O.size, 0)), best ? 45 : 12, best ? [...PINK, ...GOLD] : GOLD, best ? 0.4 : 0.2);
    } else if (let_go) x.by = null;
  }
  return hats.find(x => x.by) ?? null;
}
function enjoy(petter, middle, dt) { // the owl likes being stroked
  if (!petter) { cooed = Math.min(cooed, 0.15); return; }
  const to = petter.flat ? petter.origin.clone().addScaledVector(petter.dir, middle.clone().sub(petter.origin).dot(petter.dir)) : petter.pos;
  O.lean = to.clone().sub(middle).applyAxisAngle(V(0, 1, 0), -O.yaw).x >= 0 ? -1 : 1; // tip the head toward the hand
  cooed -= dt; if (cooed <= 0) { cooed = 1.7; sfx.coo(); burst(headAt().add(V(0, 0.07 * O.size, 0)), 5, PINK, 0.14); }
}
// After the game: the owl comes when the bell is rung, enjoys being stroked, and can be dressed up. Returns what is going on, for the caption, or null.
function freePlay(dt, hs) {
  const middle = O.pos.clone().add(V(0, 0.09 * O.size, 0)), near = h => gap(h, middle), hadBuddy = buddy, rings = rung(dt, hs), away = playFetch(dt, hs), carried = dressUp(dt, hs); if (away) buddy = null;
  if (rings && hadBuddy) { buddy = null; hadBuddy.wait = 3; call.t = 0; } // rung again: back to the nest
  else if (rings) { call.t = CALL_SECONDS; call.age = 0; notice(); if (nested()) O.hop = 0.6; setTimeout(() => sfx.hoot(), 350); }
  else if (!buddy) { call.t = Math.max(0, call.t - dt); call.age += dt; }
  // Petting: a hand that reaches the owl. On a screen, a press that starts on the owl.
  for (const h of hands) {
    if (!h.active || h === buddy || carrying(h) || (h.flat && !h.pinch)) h.petting = false;
    else if (h.flat) h.petting = h.petting || (h.down && near(h) < 0.1);
    else {
      let pets = near(h) < (h.petting ? 0.21 : 0.16) && !O.flying && h.wait < 2 && (h.petting || (!inZone(menuSign, h.pos) && !h.cup));
      h.atToy = nearToy(h) ? h.atToy + dt : 0; h.atOwl = pets ? h.atOwl + dt : 0;
      if (toy.mode === 'beak') pets = pets && (h.petting ? h.atToy < 0.35 || h.atToy > 3 : nearToy(h) ? h.atToy > 3 : h.atOwl > 0.5); // is this hand here for the toy, or to pet?
      h.petting = pets;
    }
    if (h.petting && !O.petTo) notice();
  }
  const petter = hs.find(h => h.petting), offering = !petter && hs.some(h => h !== buddy && nearToy(h) && !h.wait);
  O.still = offering;
  // Perching: once the bell has been rung, the owl goes to an open hand with the palm up and stays until it turns over or goes down, or to a controller that is held up and still,
  // away from the nest (or it is probably reaching to pet), without pointing at anything.
  const offered = h => h.active && !h.petting && h.pos.distanceTo(headPos) > (h === buddy ? 0.14 : 0.22) && gap(h, SIGN_AT) > 0.1 && (h.flat ? h.pinch : h.seat.y > headPos.y - (h.cup ? 0.62 : 0.58)) && keeps(h);
  const reading = h => h.hot && h.aims < 1.5; // pointing at the menu sign: the owl waits a moment
  const calls = h => call.t > 0 && offered(h) && callable(h) && !carrying(h) && !h.done && !byBell(h) && (h.flat || (!nearThing(h) && h.seat.y > headPos.y - (h.cup ? 0.57 : 0.52) && (h.cup || near(h) > 0.22) && (h.src?.hand ? h.cup || h.lax : !reading(h) && h.still > 0.3 && h.park < 3 && !aimsAtThing(h))));
  if (call.t && call.age > 4) hs.forEach(h => { if (h.src?.hand && h.palmed && !h.cup && !h.pinch && !h.hot && h.still > 0.5 && !byBell(h) && !nearThing(h) && near(h) > 0.22 && h.seat.y > headPos.y - 0.5) h.lax = true; }); // after a while any hand that is held up will do
  // Going home: lower the hand, or squeeze anything. A seated lap can be as high as a held-out hand, so lowering is measured from where the owl landed.
  const aboard = b => O.pos.distanceTo(b.seat) < (O.flying ? 0.1 : 0.25); // it may sit a little off a hand held close to the player's face
  if (buddy) {
    const b = buddy;
    if (aboard(b)) { if (!sat) satY = b.pos.y; sat += dt; call.t = 0; }
    if (sat && !b.pinch) armed = true; // a button held since before the landing doesn't count
    const squeezed = armed && sat > (toy.mode === 'beak' ? 0.15 : 0.8) && b.hold > (isController(b) ? 0 : 0.4) && (toy.mode === 'beak' || !b.src?.hand); // bare hands often pinch for a moment by accident, so those turn over instead
    const lowered = sat && b.pos.y < Math.min(satY - 0.15, headPos.y - 0.35);
    if (!b.flat && squeezed && toy.mode === 'beak') { takeToy(b); b.wait = 3; } // the same squeeze takes the toy, ready for another toss
    else if (!b.flat && (squeezed || lowered || b.park > 8)) { buddy = null; b.wait = 3; }
    else if (!keeps(b) && b.active && b.astray < 0.7 && (b.palmed || !b.src?.hand)) { buddy = null; b.wait = 2.5; } // turned over: the owl goes home
    else if (!keeps(b) || !offered(b) || (!sat && reading(b))) { buddy = null; call.t = Math.max(call.t, 4); call.age = 0; } // e.g. hand tracking lost for a moment: it may come straight back
  }
  for (const h of hands) h.wait = Math.max(0, h.wait - dt);
  const waits = h => toy.mode === 'beak' && toy.due && offered(h) && callable(h) && !carrying(h) && (h.flat || (h.seat.y > headPos.y - (h.cup ? 0.57 : 0.52) && (h.src?.hand ? h.cup : !reading(h) && h.still > 0.25))); // waiting for the owl to bring the toy
  if (!buddy && !petter && !away) { buddy = hs.find(waits) ?? hs.find(calls) ?? null; sat = 0; armed = false; if (buddy) noteCall(buddy); }
  if (buddy) O.target.copy(perchOn(buddy)); else if (!petter || hadBuddy) O.target.set(0, 0, 0);
  if (toy.mode === 'down') O.target.copy(toy.stand); if (toy.mode === 'down' || O.pos.length() > 0.7) route();
  const landed = buddy && aboard(buddy);
  O.petTo = petter ? 1 : 0; idle = petter || buddy || carried || wow || toy.mode !== 'home' || call.t ? 0 : idle + dt;
  enjoy(petter, middle, dt);
  return carried ? 'carry' : toy.by ? 'toy' : away ? 'fetch' : wow ? 'wow' : petter ? 'pet' : offering ? 'offer' : toy.mode === 'beak' ? (landed ? 'gift' : toy.due ? 'back' : 'keep') : landed ? 'perch' : buddy || call.t ? 'call' : null;
}
// phase: null (no hunt), open, listen (something rustles), fly, catch, back (to the player's hand), eat, dawn, close
const hunt = { phase: null, t: 0, round: 0, order: [], spots: [], prey: null, home: V(), eye: null, hand: null, ride: null, clue: 0, miss: 0, held: 0, size: 0, dark: 0, big: 0, aimed: false, done: 0 };
const huntTo = phase => { hunt.phase = phase; hunt.t = 0; };
const shuffled = a => a.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
const swaps = []; // what wears its cut-off material during a hunt
function cutByWindow(on) {
  if (on === swaps.length > 0) return;
  if (on) [owl, sparks].forEach(g => g.traverse(o => { if (o.isMesh) { swaps.push([o, o.material]); o.material = clipped(o.material); } }));
  else swaps.splice(0).forEach(([o, m]) => { o.material = m; });
}
function warmUp() { // gets the graphics card ready while the owl does its victory loop, so opening the window doesn't make the picture stutter
  cutByWindow(true); try { renderer.compileAsync(scene, camera).catch(() => {}); } catch { /* it gets ready later instead */ } cutByWindow(false); drawSigns();
}
function startHunt() {
  activity = 'hunt';   if (toy.mode !== 'home') toyMode('home'); toy.by = null; toy.due = false; hats.forEach(x => { x.by = null; }); buddy = null; wow = O.petTo = 0; hands.forEach(h => { h.petting = false; h.wait = 0; });
  Object.assign(hunt, { round: 0, order: shuffled(PREY), spots: [...shuffled(SPOTS.slice(0, 3)).slice(0, HUNTS - 1), pick(SPOTS.slice(3))], eye: null, hand: null, ride: null, prey: null });
  if (renderer.xr.isPresenting) { // on the far side of the nest, at about eye level, with the sign over its top edge
    const way = headPos.clone().negate().setY(0); if (way.length() < 0.25 || way.length() > 1.2) way.copy(gaze).setY(0); if (way.length() < 0.1) way.set(0, 0, -1); way.normalize();
    night.position.copy(headPos).addScaledVector(way, handheld ? 1.7 : 1.35).setY(Math.max(headPos.y - 0.12, 0.65 - root.position.y)); night.rotation.y = Math.atan2(-way.x, -way.z); night.scale.setScalar(1); night.updateMatrix();
    hang(intoRoom(V(0, PANE + 0.03, 0.08)), night.rotation.y, 1.6);
  } else { night.position.set(0, 0.115, -0.42); night.rotation.y = 0; night.scale.setScalar(0.52); night.updateMatrix(); hang(V(0, 0.43, -0.12), 0, 0.75); }
  view.dawn.value = 0; leave.wait = 1.2; leave.going = 0; leave.ahead.clear(); cutByWindow(true); huntTo('open');
}
function endHunt() { // the hats, the toy and the buttons come back. The owl is in its nest, or still on the player's hand
  const h = hunt.hand; hunt.phase = hunt.eye = hunt.hand = hunt.ride = null; hunt.done++; idle = 0; hands.forEach(x => { x.wait = 1.9; }); hang(NEST_SIGN, 0, 1);
  if (h && O.pos.distanceTo(h.seat) < 0.25) { buddy = h; sat = 1; satY = h.pos.y; armed = false; }
  if (hunt.round) { earn('detective hat'); stamp('hunt'); } activity = null; since = 0; menu.later = next || menu.later < 0 ? 0 : 3;
}
function nextPrey() { hunt.prey = hunt.order[hunt.round % PREY.length]; hunt.home.copy(inMeadow(hunt.spots[hunt.round])); Object.assign(hunt, { clue: 0.6, miss: 0, eye: null, held: 0 }); huntTo('listen'); }
function ride(points) { const c = new THREE.CatmullRomCurve3(points, false, 'centripetal'); hunt.ride = { c, t: 0, time: Math.max(0.9, c.getLength() / (1.55 * Math.max(0.6, night.scale.x))) }; }
const gate = (z, x = 0) => intoRoom(V(clamp(x * 0.12, -0.15, 0.15), -0.12, z)); // through the middle of the window
function nightHunt(dt, hs, clicked, guide, ctrl, touch) {
  const first = name.split(' ')[0], p = hunt.prey, middle = O.pos.clone().add(V(0, 0.09 * O.size, 0)), squeeze = pointing ? 'pinch' : touch ? 'tap' : ctrl ? 'squeeze the trigger' : 'pinch', calm = ['open', 'listen', 'eat', 'dawn', 'close'].includes(hunt.phase); hunt.t += dt; idle = 0; mark.visible = false;
  hands.forEach(h => { h.wait = Math.max(0, h.wait - dt); });
  if (['listen', 'back', 'eat'].includes(hunt.phase)) { if (pushed(leave, dt, hs)) { hunt.eye = hunt.hand = null; huntTo('close'); } } else pushed(leave, dt, []);
  // The hand it sits on. While something rustles, only the hand it already sits on counts, or it would fly to every hand that points.
  if (hunt.hand && !(hunt.hand.active && keeps(hunt.hand) && hunt.hand.seat.y > headPos.y - 0.66 && hunt.hand.pos.distanceTo(headPos) > 0.14)) hunt.hand = null;
  const rest = () => { if (hunt.hand) O.target.copy(perchOn(hunt.hand)); else O.target.copy(intoRoom(PERCH_AT.clone())); };
  for (const h of hands) h.petting = !touch && calm && !menu.open && h.active && h !== hunt.hand && !O.flying && !h.hot && gap(h, middle) < (h.petting ? 0.21 : 0.16);
  const petter = hs.find(h => h.petting); O.petTo = petter ? 1 : 0; enjoy(petter, middle, dt);
  // Where a hand points in the grass, in window space, or null. The pointers show from the moment the window opens.
  const grassAt = h => { const o = h.origin.clone().applyMatrix4(paneNow), d = h.origin.clone().add(h.dir).applyMatrix4(paneNow).sub(o), k = d.y < -0.02 ? (-0.8 - o.y) / d.y : 0; if (k <= 0 || !h.points) return null; o.addScaledVector(d, k); return o.z < -0.3 && o.z > -9 ? o : null; };
  const seenThrough = p => { const e = headPos.clone().applyMatrix4(paneNow), k = e.z / (e.z - p.z); return Math.hypot(e.x + (p.x - e.x) * k, e.y + (p.y - e.y) * k) < PANE * 0.96 * hunt.big; };
  const aims = () => { for (const h of hs) if (!h.petting && !h.hot) { const g = grassAt(h); showPointer(h, g ? 0.9 : 0.4, g && seenThrough(g) ? intoRoom(g.clone()) : null); } };
  if (hunt.phase === 'open') {
    if (hunt.t > 0.8) aims();
    caption('Night hunt', 'It is getting dark. A window opens to the meadow...', 5); rest();
    if (hunt.t > 1.3 && hunt.t - dt <= 1.3) sfx.far(intoRoom(V(2, 0.4, -8))); if (hunt.t > 2.5 && hunt.t - dt <= 2.5) sfx.hoot();
    if (hunt.t > 3.6) nextPrey();
  } else if (hunt.phase === 'listen') {
    rest(); const at = p.g.position; hunt.miss = Math.max(0, hunt.miss - dt); hunt.clue -= dt; if (hunt.clue <= 0) { hunt.clue = 2.6; view.rustle.value.set(hunt.home.x, hunt.home.z, 1); sfx.rustle(at, 0.15); p.call(at); }
    if (hunt.t > 1.4) hunt.eye = at; // owls hear it first: watch where it looks
    if (hunt.miss) caption('Not there', 'Listen for the rustle, and watch the grass.', 5);
    else caption(hunt.round ? 'Listen again' : 'Listen', (hunt.round ? 'Where is it now? ' : 'Something is rustling in the grass. ') + (pointing ? 'Look at it and pinch' : touch ? 'Tap it' : 'Point at it and ' + squeeze) + ' to send ' + first + '.', 5);
    let best = null; // the hand that points closest to it, and how far off that is
    aims();
    for (const h of hs) {
      if (h.petting || h.hot || h.done) continue; const off = h.dir.angleTo(at.clone().sub(h.origin)), on = off < (h.flat ? 0.1 : 0.15);
      const ground = grassAt(h), inside = !!ground; if ((on || inside) && (!best || off < best.off)) best = { h, off, on, spot: on ? at.clone() : intoRoom(ground) };
      if (h.down) { if (on) { send(); return; } if (inside) { hunt.miss = 2.6; hunt.clue = Math.min(hunt.clue, 0.5); sfx.rustle(intoRoom(ground.clone()), 0.1); } }
    }
    if (best) { mark.visible = true; if (hunt.aimed !== null && mark.position.distanceTo(best.spot) > 3) mark.position.copy(best.spot); mark.position.lerp(best.spot, 1 - Math.exp(-14 * dt)); mark.scale.setScalar((best.on ? pulseOf(1.25) : 1) * night.scale.x); mark.lookAt(headW); mark.material.color.set(best.on ? 0xffd95a : 0xbfd2ff); }
    if (hunt.t > 40) send(); // nobody gets stuck here: it goes by itself
  } else if (hunt.phase === 'fly') {
    caption('Go, ' + first + '!', 'Shhh... watch it glide.', 5);
    if (!hunt.ride) { const at = p.g.position; burst(at, 10, GREEN, 0.25); burst(at, 14, GOLD, 0.3); sfx.rustle(at, 0.15); sfx.chime(hunt.round + 1); view.rustle.value.z = 1; hunt.eye = null; huntTo('catch'); }
  } else if (hunt.phase === 'catch') {
    O.target.copy(O.pos); caption('Got it!', first + ' caught ' + p.thing + '!', 5);
    if (hunt.t > 0.8) { const h = hunt.home; ride([O.pos.clone(), intoRoom(V(h.x * 0.8, h.y + 0.75, h.z * 0.72)), gate(-0.4, h.x), gate(0.3)]); huntTo('back'); }
  } else if (hunt.phase === 'back') {
    const h = touch ? null : nearestHand(hs.filter(x => !x.hot), true, 6, hunt.t); hunt.hand = h; rest();
    caption('Got it!', first + ' is bringing you ' + p.thing + '. ' + (touch ? '' : bare() ? 'Hold out your hand, palm up!' : 'Hold out your hand!'), 5);
    if (!h && !touch) guide(headPos.clone().addScaledVector(V(0, 0, -1).applyAxisAngle(V(0, 1, 0), night.rotation.y), 0.42).add(V(0, -0.25, 0)), 1.1);
    const landed = !hunt.ride && O.pos.distanceTo(O.target) < (O.flying ? 0.06 : 0.2); hunt.held = landed && (h || touch || hunt.t > 11) ? hunt.held + dt : 0; if (hunt.held > 0.5) huntTo('eat');
  } else if (hunt.phase === 'eat') {
    rest(); caption(p.title, p.fact, 5);
    if (hunt.t > 0.7 && hunt.t - dt <= 0.7) { sfx.munch(); O.chew = 1; O.hop = 0.5; } if (hunt.t > 1.5 && hunt.t - dt <= 1.5) { burst(mouthAt(), 10, GOLD, 0.15); sfx.coo(); }
    if (hunt.t > 4.2) { hunt.round++; if (hunt.round < HUNTS) nextPrey(); else { huntTo('dawn'); sfx.win(); burst(headAt(), 25, GOLD); } }
  } else if (hunt.phase === 'dawn') {
    caption('Good hunting!', 'The sun is coming up. ' + (hunt.hand ? first + ' is full and happy.' : 'Time for owls to rest.'), 5); if (hunt.hand || petter || hunt.t < 2) rest(); else O.target.set(0, 0, 0); // on a hand it stays there
    if (hunt.t > 2.4 && hunt.t - dt <= 2.4) sfx.hoot();
    if (hunt.t > 5.5) huntTo('close');
  } else if (hunt.phase === 'close') {
    if (hunt.hand) rest(); else O.target.set(0, 0, 0); if (O.pos.clone().applyMatrix4(paneNow).z < 0) { hunt.ride = null; O.pos.set(0, 0, 0); O.vel.set(0, 0, 0); O.size = 0; } // never left behind in the meadow
    if (hunt.t > 0.9) endHunt();
  }
}
function send() {
  const at = hunt.prey.g.position.clone(), h = hunt.home; hunt.miss = 0; hunt.hand = null; hunt.eye = at; O.hop = 0.6; sfx.whoosh(O.pos);
  ride([O.pos.clone(), gate(0.28), gate(-0.4, h.x), intoRoom(V(h.x * 0.85, h.y + 0.8, h.z * 0.75)), at.clone().add(V(0, -0.02, 0))]); huntTo('fly');
}
const pulseOf = k => k * (1 + Math.sin(clock * 7) * 0.1), paneNow = new THREE.Matrix4(), DAYLIGHT = [air.color.clone(), sun.color.clone()], MOONLIGHT = [new THREE.Color(0xa9bbf5), new THREE.Color(0xb9ccff)];
function animateNight(dt) { // the window, the light in the room, and everything that moves in the meadow
  const { phase } = hunt, on = phase && phase !== 'close', dark = on && phase !== 'dawn' ? 1 : 0;
  hunt.size = clamp(hunt.size + (on && (phase !== 'open' || hunt.t > 0.7) ? 0.75 : on ? 0 : -1.4) * dt, 0, 1); hunt.dark = clamp(hunt.dark + (dark ? 0.6 : -0.45) * dt, 0, 1);
  const k = ss(hunt.dark, 0, 1); dusk.visible = k > 0; dusk.position.copy(headW); dusk.material.opacity = 0.42 * k;
  air.intensity = 2.3 - 0.6 * k; sun.intensity = 2.2 - 0.4 * k; air.color.lerpColors(DAYLIGHT[0], MOONLIGHT[0], k); sun.color.lerpColors(DAYLIGHT[1], MOONLIGHT[1], k);
  night.visible = hunt.size > 0; if (!night.visible) { cutByWindow(false); PREY.forEach(p => { p.g.visible = false; }); mark.visible = false; return; }
  const u = hunt.size - 1, big = 1 + 2.2 * u ** 3 + 1.2 * u ** 2; hunt.big = Math.max(0.001, big); frame.scale.setScalar(hunt.big); // opens with a little spring
  night.updateMatrix(); paneNow.copy(night.matrix).invert(); night.updateWorldMatrix(true, false); view.pane.value.copy(night.matrixWorld).invert(); view.opening.value = PANE * hunt.big; view.time.value = clock % 1000;
  view.rustle.value.z *= Math.exp(-3.2 * dt); if (phase === 'dawn') view.dawn.value = ss(hunt.t, 0.2, 4);
  const p = hunt.prey, helping = phase === 'listen' && hunt.t > HINT_SECONDS + 1;
  PREY.forEach(x => { x.g.visible = x === p && ['listen', 'fly', 'catch', 'back', 'eat'].includes(phase) && !(phase === 'eat' && hunt.t > 1.7); });
  if (p?.g.visible) {
    const g = p.g; p.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (phase === 'listen' || phase === 'fly' ? 0.35 + Math.sin(clock * 26) * 0.65 : -0.95 + Math.sin(clock * 9) * 0.15); });
    if (phase === 'listen' || phase === 'fly') { const at = hunt.home.clone(); if (phase === 'listen') { p.live(hunt.t, at); g.position.copy(intoRoom(at)); } g.rotation.set(-0.35, night.rotation.y + 0.9 + Math.sin(hunt.t * 0.7) * 0.5, 0, 'YXZ'); g.scale.setScalar(2.8 * night.scale.x); }
    else { // in the owl's beak
      const small = phase === 'eat' ? 1.1 * (1 - ss(hunt.t, 0.8, 1.6)) : 1.1; g.scale.setScalar(Math.max(0.001, THREE.MathUtils.lerp(g.scale.x, small, 1 - Math.exp(-7 * dt)))); g.rotation.set(0.25, owl.rotation.y + head.rotation.y + Math.PI / 2, 0.12, 'YXZ'); g.position.copy(mouthAt(grip));
    }
  }
  flyAt.forEach((f, i) => {
    const h = flyHome[i], t = clock * 0.6 + i * 2.4, to = V(h.x + Math.sin(t) * 0.22, h.y + Math.sin(t * 1.7) * 0.1, h.z + Math.cos(t * 0.8) * 0.2);
    if (helping && i % 2) { const a = clock * 1.5 + i * 0.7; to.set(hunt.home.x + Math.cos(a) * 0.17, hunt.home.y + 0.36 + Math.sin(a * 2 + i) * 0.07, hunt.home.z + 0.1 + Math.sin(a) * 0.12); }
    if (f.lengthSq()) f.lerp(to, 1 - Math.exp(-1.6 * dt)); else f.copy(to);
    tmpO.position.copy(f); tmpO.rotation.set(0, t, 0); tmpO.scale.setScalar((0.35 + 0.65 * Math.max(0, Math.sin(clock * 1.9 + i * 1.9))) * (1 - 0.9 * view.dawn.value)); tmpO.updateMatrix(); flies.setMatrixAt(i, tmpO.matrix);
  }); flies.instanceMatrix.needsUpdate = true;
}

// The free hand closest to the owl. raised = ignore hands resting in a lap or at someone's side.
// Bare hands have to be open with the palm up. After `patience` seconds without one, any hand that is held up will do, so nobody gets stuck.
const PATIENCE = 8;
function nearestHand(hs, raised = false, patience = PATIENCE, waited = 0) {
  const has = h => clock - h.hosted < 0.3, near = hs.filter(h => (has(h) ? keeps(h) : callable(h)) && h.pos.distanceTo(headPos) > 0.22 && (!h.flat || h.pinch) && (!raised || h.flat || h.seat.y > headPos.y - (h.cup ? 0.62 : 0.58))).sort((a, b) => a.pos.distanceTo(O.pos) - b.pos.distanceTo(O.pos));
  const best = near.find(keeps) ?? (waited > patience ? near.find(h => h.still > 0.3 && h.pos.y > headPos.y - 0.58) : null); if (!best) return null;
  if (best.palmed && !best.cup) best.lax = true; if (!has(best)) noteCall(best); best.hosted = clock; return best;
}

// The way to the player, and how far the owl is turned away from that (in radians)
const facing = () => Math.atan2(headPos.x - O.pos.x, headPos.z - O.pos.z), swing = a => Math.atan2(Math.sin(a), Math.cos(a));
const nested = () => O.target.lengthSq() < 1e-6 && O.pos.length() < 0.06; // sitting in the nest and staying there
function notice() { // something got the owl's attention: it turns to the player once, then holds still again
  if (!nested() || Math.abs(swing(facing() - O.face)) < 0.3) return;
  O.noticed = true; if (Math.abs(swing(facing() - O.face)) > 0.8) sfx.hoot(0.5);
}
function animateOwl(dt) {
  owl.visible = O.size > 0.02;
  const k = 1 - Math.exp(-4 * dt); O.size += (O.sizeTo - O.size) * k; O.grow += (O.growTo - O.grow) * k;
  // Smooth flight: speed capped, slows near the target
  const to = O.target.clone().sub(O.pos), dist = to.length();
  const want = to.multiplyScalar(dist > 1e-4 ? Math.min(dist * 3.5, toy.mode === 'down' || toy.mode === 'beak' ? 1.3 : 0.95) / dist : 0);
  if (hunt.ride) { // on its way through the window it follows a planned path
    const r = hunt.ride, was = O.pos.clone(); r.t += dt; r.c.getPointAt(ss(Math.min(1, r.t / r.time), 0, 1), O.pos); if (dt > 0) O.vel.copy(O.pos).sub(was).divideScalar(dt); if (r.t >= r.time) hunt.ride = null;
  } else { O.vel.lerp(want, 1 - Math.exp(-7 * dt)); O.pos.addScaledVector(O.vel, dt); }
  const out = Math.hypot(O.pos.x, O.pos.z); if (O.pos.y < -0.06 && out < 0.23 && out > 0.001) { O.pos.x *= 0.23 / out; O.pos.z *= 0.23 / out; } // fly around the stump, not through it
  // Comfort: never fly into the player's face. In the nest it stays put, so players can lean in for a closer look.
  const away = headAt().sub(headPos), d = away.length(); if (renderer.xr.isPresenting && !nested() && d < 0.32 && d > 0.001) {
    away.divideScalar(d); if (d < 0.3) O.pos.addScaledVector(away, (0.3 - d) * Math.min(1, dt * 10));
    O.vel.addScaledVector(away, Math.max(0, -O.vel.dot(away))); // stop pressing closer, so it settles on a hand held near the face
  }
  const speed = O.vel.length(); O.flying = O.flying ? speed > 0.06 : speed > 0.16;
  owl.position.copy(O.pos); owl.scale.setScalar(Math.max(0.001, O.size));
  O.dance = Math.max(0, O.dance - dt); if (O.dance > 0.5) O.hop = Math.max(O.hop, 0.9); O.hop = Math.max(0, O.hop - dt * 0.9); if (!O.flying) owl.position.y += Math.abs(Math.sin(clock * 9)) * 0.02 * O.hop;
  // In the nest the body keeps facing the same way, so players can walk around it; see notice(). On a hand or in a tree it turns only when it is well off.
  if (O.flying) O.face = speed > 0.2 ? Math.atan2(O.vel.x, O.vel.z) : facing();
  else if (hunt.eye) O.face = Math.atan2(hunt.eye.x - O.pos.x, hunt.eye.z - O.pos.z);
  else if (toy.mode === 'down' && !nested()) O.face = Math.atan2(toy.to.x - O.pos.x, toy.to.z - O.pos.z);
  else if (O.noticed || O.mime.on || (!nested() && Math.abs(swing(facing() - O.face)) > (state === 'hide' ? 0.15 : 0.6))) O.face = facing();
  O.noticed = false;
  const off = swing(O.face - O.yaw); O.turn += ((O.flying ? off * 6 : clamp(off * 5, -3.5, 3.5)) - O.turn) * (1 - Math.exp(-14 * dt)); O.yaw += O.turn * dt;
  const spun = 1 - O.dance / DANCE; owl.rotation.y = O.yaw + (O.dance ? spun * spun * (3 - 2 * spun) * Math.PI * 4 : 0); // two happy turns
  body.rotation.x += ((O.flying ? 0.5 : 0) - body.rotation.x) * k * 1.5;
  const breathe = 1 + Math.sin(clock * 2.4) * 0.015; body.scale.set(breathe, 2 - breathe, breathe);
  O.fan += ((O.flying ? 1 : O.hop * 0.7) - O.fan) * (1 - Math.exp(-9 * dt));
  wings.forEach((w, i) => {
    const s = i ? 1 : -1, a = O.flying ? 1.45 + Math.sin(clock * 21) * (hunt.ride ? 0.22 : 0.8) : 0.1 + O.hop * (0.7 + Math.sin(clock * 24) * 0.5);
    const up = O.mime.wing === s; w.lift = (w.lift ?? 0) + ((up ? 1 : 0) - (w.lift ?? 0)) * (1 - Math.exp(-12 * dt));
    w.rotation.z += (s * (up ? 2.25 + Math.sin(clock * 10) * 0.16 : a) - w.rotation.z) * (1 - Math.exp((up ? -14 : -22) * dt)); w.scale.set(1, 0.7 + O.grow * 0.3, 0.75 + O.grow * 0.25); w.morphTargetInfluences[0] = Math.max(O.fan, w.lift);
  });
  tufts.forEach(t => t.scale.setScalar(0.45 + O.grow * 0.55)); tail.scale.setScalar(0.7 + O.grow * 0.3);
  feet.forEach(f => { f.rotation.x = O.flying ? 0.9 : 0; });
  // Head follows a held grasshopper or hat, otherwise the player, as far as it can comfortably turn. Beyond that it looks ahead.
  O.watch.lerp(headPos, 1 - Math.exp(-5 * dt)); // smoothed, so it doesn't nod along with every step
  const held = hoppers.find(b => b.by) ?? hats.find(x => x.by) ?? (['held', 'air', 'down'].includes(toy.mode) ? toy : menu.open && menu.over ? { g: { position: menu.look } } : null), aim = (hunt.eye ?? (held ? held.g.position : O.watch)).clone().sub(headAt()).applyAxisAngle(V(0, 1, 0), -O.yaw);
  const side = Math.atan2(aim.x, aim.z); O.watching = Math.abs(side) < (O.watching ? 1.35 : 1.05);
  const hy = O.watching ? clamp(side, -1.05, 1.05) : 0, hp = O.mime.up ? -1.05 : O.watching ? clamp(-Math.atan2(aim.y, Math.hypot(aim.x, aim.z)), O.mime.on ? -0.22 : -0.5, 0.4) : 0, hk = 1 - Math.exp((O.mime.on ? -11 : -6) * dt);
  if (O.mime.spin) head.rotation.y = O.mime.spin; else head.rotation.y += clamp((hy - head.rotation.y) * hk, -1.8 * dt, 1.8 * dt); head.rotation.x += (hp - body.rotation.x * 0.7 - head.rotation.x) * hk;
  head.rotation.z += ((O.mime.on ? O.mime.tilt * 0.62 : Math.sin(clock * 0.8) > 0.75 && !held && !O.still ? 0.35 : 0) - head.rotation.z) * hk;
  O.pet += (O.petTo - O.pet) * hk; head.rotation.z = THREE.MathUtils.lerp(head.rotation.z, O.lean * 0.32, O.pet * 0.5); body.scale.y *= 1 - 0.04 * O.pet;
  O.chew = Math.max(0, O.chew - dt); beak.scale.y = (1 + (O.chew ? Math.sin(clock * 30) * 0.3 : 0));
  O.blink -= dt; if (O.blink < -0.13) O.blink = rand(1.8, 4.5); lids.forEach(l => { l.visible = O.blink < 0 || O.pet > 0.5 || O.dance > 0; }); smiles.forEach(l => { l.visible = O.pet > 0.5 || O.dance > 0; });
}
function animateSparks(dt) {
  sparks.visible = sp.some(s => s.life > 0); if (!sparks.visible) return;
  sp.forEach((s, i) => { s.life -= dt; s.v.y -= 0.35 * dt; s.p.addScaledVector(s.v, dt); tmpO.position.copy(s.p); tmpO.rotation.set(clock * 3 + i, clock * 2, 0); tmpO.scale.setScalar(Math.max(0, Math.min(1, s.life * 2))); tmpO.updateMatrix(); sparks.setMatrixAt(i, tmpO.matrix); });
  sparks.instanceMatrix.needsUpdate = true;
}

/* ---------- Loop, resize, entering the headset ---------- */
function fit() {
  if (renderer.xr.isPresenting) return; const a = innerWidth / innerHeight; renderer.setSize(innerWidth, innerHeight); camera.aspect = a;
  const need = Math.max(0.72, 0.8 / a), dist = need / 2 / Math.tan(Math.PI / 8);
  camera.position.set(0, 1.19 + dist * 0.12, dist); camera.lookAt(0, 1.165, 0); camera.updateProjectionMatrix();
}
addEventListener('resize', fit); reset(); placeRoot(); fit();
// Smoothness in the headset. Browsers that offer the controls are asked for 90 pictures a second at full sharpness, and the game steps down
// if the headset can't keep up. Others, such as both versions of Wolvic, offer no such controls, so there the game draws a smaller picture instead.
// Add ?fps to the page's address to see how it is doing while playing, and to get a smoothness test on the start page.
const EASY_SIZE = 0.8; let easy = false; // easy: true in a headset browser without those controls
const PACES = [[90, 0], [90, 1], [72, 1]], pace = { at: 0, on: false, bad: 0, wait: 0, share: 0, rate: 0, gaps: [], busy: 0 }; // [pictures per second, how much the edges of the view may blur: 0 to 1]
const sum = a => a.reduce((x, y) => x + y, 0);
function screenRate(gaps) { // how often the screen refreshes. Not every browser says, but the shortest gaps between pictures show it.
  const told = renderer.xr.getSession()?.frameRate; if (told) return told;
  const short = [...gaps].sort((a, b) => a - b).slice(0, Math.ceil(gaps.length / 2)), typical = 1 / short[short.length >> 1]; // the middle of the shorter half
  return [60, 72, 90, 120].reduce((a, b) => Math.abs(b - typical) < Math.abs(a - typical) ? b : a);
}
const rating = (gaps, rate) => ({ speed: gaps.length / sum(gaps), late: gaps.filter(g => g > 1.5 / rate).length / gaps.length });
function setPace(i) {
  const s = renderer.xr.getSession(); if (!s) return; Object.assign(pace, { at: i, on: true, bad: 0, wait: 2, gaps: [], busy: 0 }); // give a change two seconds to settle
  renderer.xr.setFoveation(PACES[i][1]);
  const best = Math.max(0, ...[...(s.supportedFrameRates ?? [])].filter(r => r <= PACES[i][0] + 1)); if (best && best !== s.frameRate) s.updateTargetFrameRate?.(best)?.catch(() => {});
}
function watchPace(gone, busy) { // seconds since the last picture, and how long the game worked on it
  if (!pace.on || gone > 0.5 || renderer.xr.getSession()?.visibilityState !== 'visible') return; // pauses and the headset's own menu don't count
  if (pace.wait > 0) { pace.wait -= gone; return; }
  pace.gaps.push(gone); pace.busy += busy; if (sum(pace.gaps) < 2) return;
  const told = renderer.xr.getSession().frameRate; pace.rate = told || Math.max(pace.rate, screenRate(pace.gaps));
  const { speed, late } = rating(pace.gaps, pace.rate); pace.share = late; pace.bad = late > 0.1 || speed < pace.rate * 0.9 ? pace.bad + 1 : 0;
  if (readout) report(speed, pace.busy / pace.gaps.length); pace.gaps = []; pace.busy = 0;
  if (!easy && pace.bad > 2 && pace.at < PACES.length - 1) setPace(pace.at + 1);
}
const readout = /[?&]fps\b/.test(location.search) ? document.createElement('canvas') : null; let report, readoutSign;
if (readout) {
  readout.width = 1024; readout.height = 184; const x = readout.getContext('2d'), t = new THREE.CanvasTexture(readout); t.colorSpace = THREE.SRGBColorSpace;
  readoutSign = mesh(new THREE.PlaneGeometry(0.4, 0.4 * 184 / 1024), new THREE.MeshBasicMaterial({ map: t }), root, [0, 0.511, -0.12]);
  report = (speed, busy) => { x.fillStyle = '#181c32'; x.fillRect(0, 0, 1024, 184); x.fillStyle = '#ffffff'; x.font = '500 50px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(`${speed.toFixed(0)} of ${pace.rate.toFixed(0)} per second · ${(pace.share * 100).toFixed(0)}% late · ${(busy * 1000).toFixed(1)} ms · ${easy ? 'size ' + EASY_SIZE * 100 + '%' : 'setting ' + (pace.at + 1)}`, 512, 40, 990);
    const odd = Object.entries(oddities.list); x.font = '500 40px system-ui, sans-serif'; x.fillStyle = odd.length ? '#ffd37a' : '#9aa3c7'; x.fillText(odd.length ? 'Hands ignored: ' + odd.map(([k, n]) => `${k} ${n}×`).join(', ') + '. Last: ' + oddities.last : 'No strange hand readings so far', 512, 94, 990);
    x.fillStyle = '#9aa3c7'; x.fillText(lastCall.text ? 'Owl called by ' + lastCall.text : 'Nobody has called the owl yet', 512, 146, 990); t.needsUpdate = true; };
}

/* ---------- Smoothness test (only with ?fps) ---------- */
// Shows the finished owl in different ways for a few seconds each and measures every one. Tells apart "the game is too heavy" from "the browser is slow".
const TESTS = [ // [name, show the game?, picture size, smooth edges?, open the night window?]
  ['Sign only', false, 1, true], ['Whole game', true, 1, true], ['Whole game, rough edges', true, 1, false], ['Whole game, 80% size', true, 0.8, true], ['Whole game, 60% size', true, 0.6, true], ['Sign only, 60% size', false, 0.6, true], ['Night hunt', true, 1, true, true]];
let trial = null;
function startTrial() {
  const base = renderer.xr.getBaseLayer(), canSwap = typeof XRWebGLLayer !== 'undefined' && base instanceof XRWebGLLayer; // some browsers can't change the picture size while running
  setPace(0); pace.on = false; trial = { i: -1, t: 0, gaps: [], busy: 0, list: canSwap ? TESTS : TESTS.filter(t => t[2] === 1 && t[3]), done: [], base, size: [base.framebufferWidth ?? base.textureWidth, base.framebufferHeight ?? base.textureHeight] };
}
function nextTrial() {
  trial.i++; trial.t = 0; trial.gaps = []; trial.busy = 0; const now = trial.list[trial.i], s = renderer.xr.getSession(); if (!now) { s.end(); return; }
  if (now[4]) startHunt(); const [title, , size, smooth] = now, was = trial.list[trial.i - 1]; trial.saying = true; caption(`Test ${trial.i + 1} of ${trial.list.length}`, title + '. Slowly look left and right until the test ends.'); trial.saying = false;
  if (trial.list === TESTS && was && (was[2] !== size || was[3] !== smooth)) s.updateRenderState({ baseLayer: size === 1 && smooth ? trial.base : new XRWebGLLayer(s, renderer.getContext(), { alpha: true, depth: true, stencil: false, antialias: smooth, framebufferScaleFactor: size }) });
}
function watchTrial(gone, busy) {
  if (gone > 0.5 || renderer.xr.getSession()?.visibilityState !== 'visible') return;
  if (trial.i < 0) { // first the nest finds its place in front of the player, then the grown owl appears in it
    if (state === 'ready' && T > 0.8) { go('finale'); egg.visible = false; Object.assign(O, { size: 1.4, sizeTo: 1.4, grow: 1, growTo: 1 }); nextTrial(); }
    return;
  }
  trial.t += gone; if (trial.t < 3) return; trial.gaps.push(gone); trial.busy += busy;
  if (trial.t > 9) { trial.done.push({ title: trial.list[trial.i][0], gaps: trial.gaps, busy: trial.busy / trial.gaps.length }); nextTrial(); }
}
function drawTrial(frame) { // like the normal drawing, but into the picture being tested
  const layer = renderer.xr.getSession()?.renderState.baseLayer, hidden = trial.list[trial.i]?.[1] ? [] : root.children.filter(o => o !== panel && o.visible);
  if (layer && layer !== trial.base) {
    const t = renderer.getRenderTarget(), views = frame.getViewerPose(renderer.xr.getReferenceSpace())?.views ?? [], w = layer.framebufferWidth, h = layer.framebufferHeight;
    t.width = w; t.height = h; t.viewport.set(0, 0, w, h); t.scissor.set(0, 0, w, h); renderer.setRenderTargetFramebuffer(t, layer.framebuffer); renderer.setRenderTarget(t);
    renderer.xr.getCamera().cameras.forEach((c, i) => { const v = views[i] && layer.getViewport(views[i]); if (v) c.viewport.set(v.x, v.y, v.width, v.height); });
  }
  panel.visible = true; hidden.forEach(o => { o.visible = false; }); renderer.render(scene, camera); hidden.forEach(o => { o.visible = true; });
}
function endTrial() { // the results wait on the page for when the headset view closes
  const { done, size } = trial, rate = done.length ? Math.max(...done.map(d => screenRate(d.gaps))) : 0; trial = null; const out = document.getElementById('results'); out.hidden = false;
  out.textContent = done.length ? ['Smoothness test results', `Screen: ${rate.toFixed(0)} pictures per second`, `Browser: ${navigator.userAgent.match(/(Firefox|OculusBrowser|Chrome)\/\d+/)?.[0] ?? 'unknown'}, full picture ${size.join(' × ')}`, '',
    ...done.map((d, i) => { const r = rating(d.gaps, rate); return `${i + 1}. ${d.title}: ${r.speed.toFixed(0)} per second, ${(r.late * 100).toFixed(0)}% late, ${(d.busy * 1000).toFixed(1)} ms`; })].join('\n') : 'The smoothness test stopped before the first result.';
}
let last = 0;
const rest = dt => { clock += dt; ring.visible = panel.visible = false; if (performance.now() - paused.at > WAITS * 60000) reset(true); }; // nobody came back: a new egg for the next player
const step = dt => { readInput(dt); if (trial) hands.forEach(h => { h.active = h.down = false; }); if (paused) rest(dt); else if (arriving) arrive(dt); else update(dt); animateOwl(dt); animateTrees(dt); animateHats(dt); animateMenu(dt); animateLeave(); animateToy(dt); animateNight(dt); animateEyelids(dt); animatePointers(dt); animateSparks(dt); hands.forEach(h => { h.down = false; }); };
renderer.setAnimationLoop((t, frame) => {
  const began = performance.now(), gone = (t - last) / 1000, dt = Math.min(0.05, gone || 0.016); last = t;
  step(dt); movePanel(dt); if (atStart !== (state === 'ready' || !!paused)) greet();
  if (trial) drawTrial(frame); else renderer.render(scene, camera);
  const busy = (performance.now() - began) / 1000; if (trial) watchTrial(gone, busy); else if (renderer.xr.isPresenting) watchPace(gone, busy);
});
const ui = document.getElementById('ui'), enter = document.getElementById('enter'), testing = document.getElementById('test'), note = document.getElementById('note'), owls = document.getElementById('owls'), swap = document.getElementById('swap');
let atStart = true, mode = null; // mode: the kind of headset view this browser offers, if any
function greet() { // on the start screen: says who is in the egg if the player can know, and gives the addresses of the owls raised so far. Offers to keep playing after leaving the headset view
  if (mode) {
    enter.textContent = paused ? 'Keep playing' + (returning || met.has(who.code) ? ' with ' + name.split(' ')[0] : '') : mode === 'immersive-ar' ? 'Start in your room' : 'Start in headset';
    note.textContent = paused?.barehanded ? 'Closed by accident? In some browsers, pinching with your left palm toward your face goes back. Turn that palm away when you pinch.' : 'Clear some space around you, then start.';
  }
  atStart = state === 'ready' || !!paused; const known = returning || met.has(who.code), rest = [...met].filter(([code]) => code !== who.code), link = ([code, name]) => { const a = document.createElement('a'); a.href = '?owl=' + code; a.textContent = name; return a; }; owls.replaceChildren(); owls.hidden = !atStart || (!known && !rest.length); swap.hidden = !atStart || !(known || paused);
  if (known) owls.append(returning && !met.has(who.code) && !paused ? 'Welcome back! ' + nameOf(who) + ' is waiting in this egg.' : 'Bookmark this page to visit ' + nameOf(who) + ' again.');
  if (rest.length) { if (known) owls.append(document.createElement('br')); owls.append(known ? 'You also raised ' : 'You raised '); rest.forEach((r, i) => owls.append(i ? ', ' : '', link(r))); owls.append('.'); }
}
swap.onclick = () => reset(true);
greet();
async function check() {
  try { if (await navigator.xr?.isSessionSupported('immersive-ar')) mode = 'immersive-ar'; else if (await navigator.xr?.isSessionSupported('immersive-vr')) mode = 'immersive-vr'; } catch { /* no headset */ }
  if (mode) { enter.hidden = false; testing.hidden = !readout; greet(); }
  else if (document.featurePolicy?.allowsFeature?.('xr-spatial-tracking') === false) note.textContent = 'Preview mode. This website blocks headset mode, so the full game needs a different host.';
  else if (/Android/.test(navigator.userAgent) && /Firefox|SamsungBrowser|OPR\/|EdgA|DuckDuckGo/.test(navigator.userAgent)) note.textContent = 'Preview mode. To play in your room, open this page in Chrome.';
  else note.textContent = 'Preview mode. To play in your room, open this page in the web browser on your headset.';
}
check();
const enterGame = async test => {
  audioOn(); enter.disabled = testing.disabled = true;
  try {
    const s = await navigator.xr.requestSession(mode, { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking'] });
    handheld = s.interactionMode === 'screen-space'; easy = !handheld && !s.frameRate && !s.supportedFrameRates?.length;
    renderer.xr.setFramebufferScaleFactor(easy && !test ? EASY_SIZE : 1);
    if (mode === 'immersive-ar') scene.background = null;
    s.addEventListener('end', () => { const kept = !trial && !['ready', 'warm', 'hatch'].includes(state); if (trial) endTrial(); scene.background = BG; ui.hidden = false; enter.disabled = testing.disabled = false; handheld = pointing = pinchEvents = pace.on = false; hands.forEach(releaseAll); if (kept) pause(); else reset(); greet(); setTimeout(() => { placeRoot(); fit(); }, 50); });
    await renderer.xr.setSession(s); ui.hidden = true; if (paused && !test) resume(); else reset(); if (test) startTrial(); else setPace(0);
  } catch (e) { enter.disabled = testing.disabled = false; note.textContent = e.name === 'NotAllowedError' || e.name === 'SecurityError'
    ? 'The game needs permission to use your room and your hands. Press start again and choose Allow. If nothing asks you, allow it in the browser\'s settings for this site.'
    : 'Could not start: ' + e.message; }
};
enter.onclick = () => enterGame(false); testing.onclick = () => enterGame(true);
window.__owl = { sfx, bell, BELL_AT, call, skip, copy, SOLO, rung, get skipping() { return skipping; }, who, met, encode, decode, newOwl, earn, reset, FAVORITES, sizes, boughs, menu, menuTree, menuSign, signs, sure, keep, stamps, stamp, SIGN_AT, beams, blink, eyelids, oddities, lastCall, resume, get paused() { return paused; }, openMenu, closeMenu, begin, play, stopGame, there, GAMES, get grown() { return grown; }, get activity() { return activity; }, get news() { return news; }, get returning() { return returning; }, step, go, egg, hunt, night, view, startHunt, PREY, SPOTS, leave, mark, flies, dusk, air, sun, PERCH_AT, get swapped() { return swaps.length; }, get panelScale() { return panel.scale.x; }, pace, setPace, get easy() { return easy; }, sign, panelAt, panelHome, screenRate, get trial() { return trial; }, grip, TAIL, nearToy, facing, toy, get favorite() { return favorite; }, get found() { return found; }, get name() { return name; }, NAMES_A, NAMES_B, landing, hats, putOn, takeOff, owl, dressOwl, OWL_COLORS, wings, tufts, lids, smiles, renderer, scene, hands, get state() { return state; }, get fed() { return fed; }, get caught() { return caught; }, O, root, hoppers, get pointing() { return pointing; }, get pinchEvents() { return pinchEvents; }, get handheld() { return handheld; }, get buddy() { return buddy; }, get idle() { return idle; }, seek, trees, ring, panel, headPos, gaze, mouthAt, camera, V };
