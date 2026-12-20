import * as THREE from 'three';
import { Paint, THEME } from '../../shared/src/paint.js';
import { wrap, lineCells } from '../../shared/src/font.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const sstep = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SIZE_SCALE = { s: 0.9, m: 1, l: 1.1 };
const countCells = (S) => wrap(S.sentence || ' ').reduce((n, l) => n + lineCells(l).cells.length, 0);

function woodTexture() {
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }), g = c.getContext('2d');
  g.fillStyle = '#d8bb7c'; g.fillRect(0, 0, 1024, 1024);
  let s = 3; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    const y = rnd() * 1024, a = 0.03 + rnd() * 0.09, w = 0.5 + rnd() * 2.2, ph = rnd() * 6;
    g.strokeStyle = `rgba(120,78,30,${a})`; g.lineWidth = w; g.beginPath();
    for (let x = 0; x <= 1024; x += 16) g.lineTo(x, y + Math.sin(x * 0.012 + ph) * (6 + rnd() * 2) + Math.sin(x * 0.04 + ph) * 2);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2);
  return t;
}

export class BlanketScene {
  constructor({ canvas, studio, S }) {
    this.cv = canvas; this.studio = studio; this.S = S;
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.setClearColor(0x1f4a48);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(30, 1.7, 0.1, 60);

    // light: one warm lamp (the beam in the hero photo) + a cool, low fill
    this.hemi = new THREE.HemisphereLight(0xfff0dc, 0x2a4a47, 0.5); this.scene.add(this.hemi);
    this.key = new THREE.SpotLight(0xffe6c4, 2.1, 0, 1, 0.9, 0);
    this.key.castShadow = true; this.key.shadow.mapSize.set(2048, 2048); this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.02;
    this.key.shadow.camera.near = 1; this.key.shadow.camera.far = 14;
    this.scene.add(this.key, this.key.target);
    const fill = new THREE.DirectionalLight(0xbfe0ff, 0.35); fill.position.set(4, -3, 2); this.scene.add(fill);

    this.table = new THREE.Mesh(new THREE.PlaneGeometry(22, 14), new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xf0e8d2, roughness: 0.85 }));
    this.table.position.z = -0.03; this.table.receiveShadow = true; this.scene.add(this.table);

    this.matFront = new THREE.MeshPhysicalMaterial({ roughness: 0.95, metalness: 0, bumpScale: 3.2, sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color(0x9cc9c0) });
    this.matBack = new THREE.MeshStandardMaterial({ color: 0x19514e, roughness: 1, side: THREE.BackSide });

    // needle that stitches the sentence in
    this.needle = new THREE.Group();
    const gold = new THREE.MeshStandardMaterial({ color: 0xe6d6a8, metalness: 0.25, roughness: 0.3 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.9, 10), gold); shaft.position.y = 0.47;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.05, 10), gold); tip.rotation.x = Math.PI; tip.position.y = 0.0;
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 8, 16), gold); eye.position.y = 0.82; eye.rotation.y = Math.PI / 2;
    this.needle.add(shaft, tip, eye); this.needle.rotation.set(1.15, 0, 0.25); this.needle.visible = false; this.scene.add(this.needle);
    this.thread = null;
    this.threadMat = new THREE.MeshBasicMaterial({ color: THEME.tan });

    // state
    this.t = 0; this.last = performance.now(); this.sp = 1; this.drawn = 0; this.dirty = true;
    this.kind = 'flat'; this.shapeP = 1; this.scrollP = 0; this.intro = false; this.introT = 0; this.introDone = RM;
    this.lm = 0; this.sc = 1; this.hug = 0; this.hugging = false; this.energy = 0;
    this.lamp = new THREE.Vector2(0, 0); this.lampT = new THREE.Vector2(0, 0); this.ptr = null;
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0); this.hitv = new THREE.Vector3();
    this.drag = null; this.running = false; this.visible = false;

    this.resize(true);
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.sync(); this.maybeIntro(e); }, { threshold: [0, 0.4] }).observe(canvas);
    document.addEventListener('visibilitychange', () => this.sync());
    this.bindPointer();
    this.setMode(S.mode);
  }

  // ---------- build / size
  build() {
    const asp = this.cv.clientWidth / Math.max(1, this.cv.clientHeight);
    this.portrait = asp < 1.05;
    const pw = (this.pw = this.portrait ? 2.5 : 4.4), ph = (this.ph = this.portrait ? pw / 0.72 : pw / 1.45);
    const nx = (this.nx = this.portrait ? 80 : innerWidth < 760 ? 100 : 150), ny = (this.ny = Math.round((nx * ph) / pw));
    this.n1 = nx + 1;
    if (this.mesh) { this.scene.remove(this.mesh, this.back); this.mesh.geometry.dispose(); this.map.dispose(); this.bump.dispose(); }
    const geo = new THREE.PlaneGeometry(pw, ph, nx, ny);
    this.pos = geo.attributes.position;
    this.bx = new Float32Array(this.n1); this.by = new Float32Array(ny + 1);
    for (let i = 0; i < this.n1; i++) this.bx[i] = this.pos.getX(i);
    for (let j = 0; j <= ny; j++) this.by[j] = this.pos.getY(j * this.n1);
    this.d0 = new Float32Array(this.n1 * (ny + 1)); this.d1 = new Float32Array(this.n1 * (ny + 1));
    this.px = new Float32Array(this.n1); this.pz = new Float32Array(this.n1);

    const tw = this.portrait ? 1024 : 1792, th = Math.round((tw * ph) / pw);
    this.paint = new Paint(tw, th);
    this.map = new THREE.CanvasTexture(this.paint.col); this.map.colorSpace = THREE.SRGBColorSpace;
    this.bump = new THREE.CanvasTexture(this.paint.hgt);
    this.map.anisotropy = this.bump.anisotropy = Math.min(8, this.r.capabilities.getMaxAnisotropy());
    this.matFront.map = this.map; this.matFront.bumpMap = this.bump; this.matFront.needsUpdate = true;

    this.mesh = new THREE.Mesh(geo, this.matFront); this.back = new THREE.Mesh(geo, this.matBack);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.back.receiveShadow = true;
    this.mesh.frustumCulled = this.back.frustumCulled = false;
    this.scene.add(this.mesh, this.back);
    this.total = countCells(this.S);
    this.dirty = true;
  }

  resize(first) {
    const w = this.cv.clientWidth || 800, h = this.cv.clientHeight || 500;
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth < 760 ? 1.5 : 2));
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    const portrait = w / h < 1.05;
    if (first || portrait !== this.portrait) this.build();
    // frame the blanket: ~82% of the width, leave room for the dock below
    const tan = Math.tan((this.cam.fov * Math.PI) / 360), tilt = 0.4;
    const dist = Math.max((this.pw / 0.8) / (2 * tan * this.cam.aspect), (this.ph / 0.72) / (2 * tan));
    this.cam.position.set(0, -dist * Math.sin(tilt), dist * Math.cos(tilt));
    this.cam.lookAt(0, -this.ph * 0.02, 0);
    this.cam.updateProjectionMatrix();
    this.kick();
  }

  // ---------- state coming from the UI
  update(keys) {
    if (keys.includes('mode')) this.setMode(this.S.mode);
    if (keys.some((k) => ['sentence', 'addon', 'size', 'pos'].includes(k))) {
      if (keys.includes('sentence')) {
        const total = countCells(this.S), had = this.drawn;
        this.total = total;
        this.sp = RM || had >= total ? 1 : clamp(had / Math.max(1, total));
      }
      this.dirty = true;
    }
    this.kick();
  }

  setMode(mode) {
    this.intro = false;
    if (mode === 'roll' || mode === 'fold') this.kind = mode;
    this.kick();
  }

  maybeIntro(e) {
    if (this.introDone || !e.isIntersecting || e.intersectionRatio < 0.4) return;
    this.introDone = true;
    if (this.S.mode === 'roll' || this.S.mode === 'fold') return;
    this.intro = true; this.introT = 0; this.kind = 'fold'; this.shapeP = 0; this.sp = 0; this.dirty = true;
  }

  sync() {
    const on = this.visible && !document.hidden;
    if (on && !this.running) { this.running = true; this.last = performance.now(); this.r.setAnimationLoop((n) => this.tick(n)); }
    else if (!on && this.running) { this.running = false; this.r.setAnimationLoop(null); }
  }
  kick() { this.idle = 0; this.sync(); }

  // ---------- pointer
  world(e) {
    const b = this.cv.getBoundingClientRect();
    this.ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.cam);
    return this.ray.ray.intersectPlane(this.plane, this.hitv) ? { x: this.hitv.x / this.sc, y: this.hitv.y / this.sc } : null;
  }
  toPx(p) { return { x: (p.x / this.pw + 0.5) * this.paint.W, y: (0.5 - p.y / this.ph) * this.paint.H }; }

  bindPointer() {
    const cv = this.cv, S = this.S;
    cv.addEventListener('pointermove', (e) => {
      const p = this.world(e); this.ptr = p; if (!p) return;
      this.lampT.set(p.x * this.sc, p.y * this.sc);
      if (this.hugging) this.hugAt = p;
      if (S.mode === 'drape' && !RM) this.poke(p, e.pressure > 0 && e.buttons ? 0.06 : 0.02);
      if (S.mode === 'patch' && this.shapeP > 0.98) {
        const q = this.toPx(p);
        if (this.drag) {
          const g = this.paint.geo, o = this.drag.what === 'sentence' ? g.sentence : g.addon;
          const nx = clamp((q.x - this.drag.dx) / Math.max(1, this.paint.W - o.w)), ny = clamp((q.y - this.drag.dy) / Math.max(1, this.paint.H - o.h));
          S.set({ pos: { ...S.pos, [this.drag.what]: [nx, ny] } });
        } else cv.style.cursor = this.paint.hit(q.x, q.y) ? 'grab' : '';
      }
      this.kick();
    });
    cv.addEventListener('pointerdown', (e) => {
      const p = this.world(e); if (!p) return;
      cv.setPointerCapture(e.pointerId);
      if (S.mode === 'hug') { this.hugging = true; this.hugAt = p; }
      if (S.mode === 'drape' && !RM) this.poke(p, 0.12);
      if (S.mode === 'patch' && this.shapeP > 0.98) {
        const q = this.toPx(p), what = this.paint.hit(q.x, q.y);
        if (what) {
          const o = what === 'sentence' ? this.paint.geo.sentence : this.paint.geo.addon;
          this.drag = { what, dx: q.x - o.x, dy: q.y - o.y }; cv.style.cursor = 'grabbing';
        }
      }
      this.kick();
    });
    const up = () => { this.hugging = false; this.drag = null; if (S.mode === 'patch') cv.style.cursor = ''; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => { this.ptr = null; });
  }

  poke(p, amp) {
    const gx = Math.round((p.x / this.pw + 0.5) * this.nx), gy = Math.round((0.5 - p.y / this.ph) * this.ny), n1 = this.n1;
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = gx + dx, y = gy + dy;
      if (x < 1 || y < 1 || x >= this.nx || y >= this.ny) continue;
      this.d1[y * n1 + x] -= amp * Math.exp(-(dx * dx + dy * dy) / 5);
    }
    this.energy = 1;
  }

  // ---------- per-frame
  tick(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.t += dt;
    const S = this.S, mode = S.mode;

    if (mode === 'roll' || mode === 'fold') {
      const b = this.studio.getBoundingClientRect(), span = Math.max(1, b.height - innerHeight);
      this.scrollP = clamp(-b.top / span);
    }
    if (this.intro) {
      this.introT += dt / 2.8;
      this.shapeP = sstep(this.introT / 0.7);
      if (this.introT > 0.5 && this.sp === 0 && !RM) this.sp = 0.0001;
      if (this.introT >= 1) { this.intro = false; this.shapeP = 1; }
    } else {
      const target = mode === 'roll' || mode === 'fold' ? this.scrollP : 1;
      this.shapeP += (target - this.shapeP) * Math.min(1, dt * (mode === 'roll' || mode === 'fold' ? 7 : 3));
      if (this.shapeP > 0.999 && mode !== 'roll' && mode !== 'fold') this.shapeP = 1;
    }

    const stitching = this.sp < 1 && !(this.intro && this.introT <= 0.5);
    if (this.sp < 1 && stitching) { this.sp = Math.min(1, this.sp + (dt * 60) / Math.max(1, this.total)); this.dirty = true; }
    if (this.dirty) {
      const g = this.paint.draw(this.S, this.sp);
      this.drawn = Math.min(g.cells, Math.ceil(this.sp * g.cells));
      this.map.needsUpdate = true; this.bump.needsUpdate = true; this.dirty = false;
    }

    this.sc += (SIZE_SCALE[S.size] - this.sc) * Math.min(1, dt * 5);
    this.mesh.scale.setScalar(this.sc); this.back.scale.setScalar(this.sc);

    this.simulate();
    this.deform();
    this.light(dt, mode);
    this.stitchNeedle(stitching);
    this.r.render(this.scene, this.cam);
  }

  simulate() {
    if (this.energy < 0.0005) return;
    const { n1, nx, ny } = this; let d0 = this.d0, d1 = this.d1, m = 0;
    for (let y = 1; y < ny; y++) for (let x = 1; x < nx; x++) {
      const i = y * n1 + x, v = ((d1[i - 1] + d1[i + 1] + d1[i - n1] + d1[i + n1]) * 0.5 - d0[i]) * 0.985;
      d0[i] = v; const a = Math.abs(v); if (a > m) m = a;
    }
    this.d0 = d1; this.d1 = d0; this.energy = m < 0.0004 ? 0 : 1;
    if (!this.energy) { this.d0.fill(0); this.d1.fill(0); }
  }

  profile() {
    const { n1, pw, bx, px, pz } = this, p = clamp(this.shapeP), k = this.kind;
    if (p >= 0.9995 || k === 'flat') { for (let i = 0; i < n1; i++) { px[i] = bx[i]; pz[i] = 0; } return; }
    if (k === 'roll') {
      const L = (1 - p) * pw, Rc = 0.05, th = 0.075, Ro = Math.sqrt(Rc * Rc + (L * th) / Math.PI), a = th / (2 * Math.PI), X0 = -pw / 2 + L;
      for (let i = 0; i < n1; i++) {
        const s = bx[i] + pw / 2;
        if (s >= L) { px[i] = bx[i]; pz[i] = 0; continue; }
        const l = L - s, ang = (Ro - Math.sqrt(Math.max(Rc * Rc, Ro * Ro - 2 * a * l))) / a, r = Ro - a * ang;
        px[i] = X0 - r * Math.sin(ang); pz[i] = Ro - r * Math.cos(ang);
      }
    } else {
      // concertina: 8 pleats that open flat as you scroll, always resting near the table
      const n = 8, wp = pw / n, ell = wp * 0.35, alpha = (Math.PI / 2.15) * (1 - p), ds = pw / this.nx;
      let X = 0, Z = 0; px[0] = 0; pz[0] = 0;
      for (let i = 1; i < n1; i++) {
        const u = (bx[i] - ds / 2 + pw / 2) / wp, k = Math.min(n - 1, Math.floor(u)), f = u - k, r = ell / wp, sg = (q) => (q % 2 ? -1 : 1);
        let sign = sg(k);
        if (f < r / 2 && k > 0) sign = sg(k - 1) + (sg(k) - sg(k - 1)) * sstep(f / r + 0.5);
        else if (f > 1 - r / 2 && k < n - 1) sign = sg(k) + (sg(k + 1) - sg(k)) * sstep((f - (1 - r / 2)) / r);
        const psi = alpha * sign;
        X += Math.cos(psi) * ds; Z += Math.sin(psi) * ds; px[i] = X; pz[i] = Z;
      }
      const mid = px[n1 - 1] / 2; for (let i = 0; i < n1; i++) px[i] -= mid;
    }
  }

  deform() {
    this.profile();
    const { n1, ny, px, pz, by, d1, pos } = this, P = pos.array, flat = sstep(this.shapeP);
    const A = RM ? 0 : 0.02 * flat * flat, t = this.t;
    this.hug += ((this.hugging ? 1 : 0) - this.hug) * (this.hugging ? 0.07 : 0.045);
    const hug = this.hug > 0.003 && this.hugAt ? this.hug : 0, hx = this.hugAt ? this.hugAt.x : 0, hy = this.hugAt ? this.hugAt.y : 0;
    for (let j = 0; j <= ny; j++) {
      const y = by[j];
      for (let i = 0; i < n1; i++) {
        const k = j * n1 + i; let x = px[i], yy = y, z = pz[i] + d1[k];
        z += A * Math.sin(x * 0.9 + y * 0.7 - t * 1.2);
        if (hug) {
          const dx = hx - x, dy = hy - yy, d2 = dx * dx + dy * dy, w = hug * Math.exp(-d2 / 1.5);
          x += dx * w * 0.5; yy += dy * w * 0.5; z += w * (0.34 + 0.035 * Math.sin(Math.sqrt(d2) * 16 - t * 2));
        }
        P[k * 3] = x; P[k * 3 + 1] = yy; P[k * 3 + 2] = z;
      }
    }
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }

  light(dt, mode) {
    this.lm += ((mode === 'light' ? 1 : 0) - this.lm) * Math.min(1, dt * 4);
    const lm = this.lm;
    this.lamp.lerp(mode === 'light' && this.ptr ? this.lampT : new THREE.Vector2(0, 0), Math.min(1, dt * 5));
    this.hemi.intensity = lerp(0.5, 0.22, lm);
    this.key.intensity = lerp(2.5, 7, lm);
    this.key.angle = lerp(1.15, 0.62, lm);
    const lx = this.lamp.x, ly = this.lamp.y;
    this.key.position.set(lx - lerp(1.8, 0.8, lm), ly + lerp(1.4, 0.7, lm), 3.6);
    this.key.target.position.set(lx, ly, 0); this.key.target.updateMatrixWorld();
  }

  stitchNeedle(stitching) {
    const g = this.paint.geo, n = this.needle;
    if (!stitching || !g || !g.last) {
      n.visible = false;
      if (this.thread) { this.scene.remove(this.thread); this.thread.geometry.dispose(); this.thread = null; }
      return;
    }
    const wx = (g.last.x / this.paint.W - 0.5) * this.pw * this.sc, wy = (0.5 - g.last.y / this.paint.H) * this.ph * this.sc;
    const lift = 0.03 + 0.2 * Math.abs(Math.sin(this.t * 11));
    n.visible = true; n.position.set(wx, wy - 0.12, lift);
    const eye = new THREE.Vector3(0, 0.82, 0).applyEuler(n.rotation).add(n.position);
    const curve = new THREE.QuadraticBezierCurve3(eye, new THREE.Vector3(eye.x + 0.5, eye.y + 0.6, eye.z + 0.5 + Math.sin(this.t * 3) * 0.08), new THREE.Vector3(this.pw * 0.45, this.ph * 0.62, 1.1));
    const tube = new THREE.TubeGeometry(curve, 24, 0.006, 4, false);
    if (this.thread) { this.thread.geometry.dispose(); this.thread.geometry = tube; }
    else { this.thread = new THREE.Mesh(tube, this.threadMat); this.thread.frustumCulled = false; this.scene.add(this.thread); }
  }
}
