import * as THREE from 'three';

export interface CardText {
  one: string;
  two: string;
  date: string;
}

const W = 2.9;
const H = 2.2;
const CARD_W = 2.62;
const CARD_H = 1.98;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Progress through one stretch of the scroll, eased at both ends. */
const stage = (p: number, from: number, to: number) => {
  const t = clamp01((p - from) / (to - from));
  return t * t * (3 - 2 * t);
};

function drawCorner(c: CanvasRenderingContext2D, x: number, y: number, sx: number, sy: number) {
  c.save();
  c.translate(x, y);
  c.scale(sx, sy);
  c.beginPath();
  c.moveTo(0, 190);
  c.bezierCurveTo(-4, 90, 60, 100, 66, 56);
  c.bezierCurveTo(70, 22, 26, 18, 28, 46);
  c.moveTo(190, 0);
  c.bezierCurveTo(90, -4, 100, 60, 56, 66);
  c.bezierCurveTo(22, 70, 18, 26, 46, 28);
  c.moveTo(66, 66);
  c.quadraticCurveTo(96, 68, 104, 104);
  c.quadraticCurveTo(68, 96, 66, 66);
  c.stroke();
  c.restore();
}

/** The printed face of the invitation, redrawn whenever someone types a name. */
function paintCard(canvas: HTMLCanvasElement, text: CardText, family: string) {
  const c = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas;
  c.fillStyle = '#fffaf4';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#b07a2c';
  c.lineWidth = 5;
  c.strokeRect(44, 44, w - 88, h - 88);
  c.lineWidth = 2;
  c.strokeRect(58, 58, w - 116, h - 116);
  c.lineWidth = 4;
  c.lineCap = 'round';
  for (const [x, y, sx, sy] of [[82, 82, 1, 1], [w - 82, 82, -1, 1], [82, h - 82, 1, -1], [w - 82, h - 82, -1, -1]] as const) drawCorner(c, x, y, sx, sy);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const line = (value: string, y: number, size: number, weight: number, color: string, max = w - 330) => {
    let s = size;
    do c.font = `${weight} ${s}px ${family}, Georgia, serif`;
    while (c.measureText(value).width > max && (s -= 4) > 24);
    c.fillStyle = color;
    c.fillText(value, w / 2, y);
  };
  line('සුභ මංගලම්', h * 0.19, 62, 700, '#a62a2a');
  line(text.one, h * 0.385, 138, 800, '#43283a');
  line('and', h * 0.505, 58, 500, '#8f5a1c');
  line(text.two, h * 0.625, 138, 800, '#43283a');
  line(text.date, h * 0.8, 58, 500, '#43283a');
}

function linerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#d98a2b';
  c.fillRect(0, 0, 256, 256);
  c.strokeStyle = '#f8cd80';
  c.lineWidth = 5;
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const cx = x + ((y / 64) % 2 ? 32 : 0) + 16;
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        c.beginPath();
        c.ellipse(cx + Math.cos(a) * 12, y + 32 + Math.sin(a) * 12, 10, 4.5, a, 0, Math.PI * 2);
        c.stroke();
      }
    }
  }
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1.1, 1.1);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function sealTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#808080';
  c.fillRect(0, 0, 256, 256);
  c.strokeStyle = '#e8e8e8';
  c.lineWidth = 9;
  c.beginPath();
  c.arc(128, 128, 96, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = '#e8e8e8';
  c.beginPath();
  c.moveTo(128, 200);
  c.bezierCurveTo(84, 164, 62, 134, 62, 102);
  c.bezierCurveTo(62, 62, 112, 58, 128, 88);
  c.bezierCurveTo(144, 58, 194, 62, 194, 102);
  c.bezierCurveTo(194, 134, 172, 164, 128, 200);
  c.fill();
  return new THREE.CanvasTexture(canvas);
}

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const c = canvas.getContext('2d')!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,226,170,1)');
  g.addColorStop(0.25, 'rgba(248,190,100,.7)');
  g.addColorStop(1, 'rgba(228,147,46,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

const shape = (points: [number, number][]) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));

/** Builds the envelope and returns the few things the page needs to drive it. Throws without WebGL. */
export function createInvitation(canvas: HTMLCanvasElement, { still, family }: { still: boolean; family: string }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);

  scene.add(new THREE.HemisphereLight('#fbeaf0', '#4a2c3e', 1.5));
  const key = new THREE.DirectionalLight('#fff0dc', 2.5);
  key.position.set(2.4, 3.6, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0008;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  const lamp = new THREE.PointLight('#ff9d3c', 14, 9);
  lamp.position.set(-2.8, -1.4, 2.2);
  scene.add(key, lamp);

  const paper = new THREE.MeshStandardMaterial({ color: '#8a5170', roughness: 0.82, side: THREE.DoubleSide });
  const paperLight = new THREE.MeshStandardMaterial({ color: '#9c6080', roughness: 0.82, side: THREE.DoubleSide });
  const liner = new THREE.MeshStandardMaterial({ map: linerTexture(), roughness: 0.6, metalness: 0.15, side: THREE.DoubleSide });

  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[]) => {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = m.receiveShadow = true;
    return m;
  };

  const envelope = new THREE.Group();
  const back = mesh(new THREE.PlaneGeometry(W, H), paper);
  const inside = mesh(new THREE.PlaneGeometry(W - 0.1, H - 0.1), liner);
  inside.position.z = 0.006;
  const pocket = mesh(new THREE.ShapeGeometry(shape([[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [0, -0.12], [-W / 2, H / 2]])), paperLight);
  pocket.position.z = 0.07;
  const fold = mesh(new THREE.ShapeGeometry(shape([[-W / 2, -H / 2], [W / 2, -H / 2], [0, 0.06]])), paper);
  fold.position.z = 0.078;

  const hinge = new THREE.Group();
  hinge.position.set(0, H / 2, 0.09);
  const flapPoints: [number, number][] = [[-W / 2, 0], [W / 2, 0], [0.12, -1.28], [-0.12, -1.28]];
  const flap = mesh(new THREE.ShapeGeometry(shape(flapPoints)), paperLight);
  const flapLiner = mesh(new THREE.ShapeGeometry(shape(flapPoints.map(([x, y]) => [x * 0.95, y * 0.95 - 0.01]))), liner);
  flapLiner.position.z = -0.006;
  const bump = sealTexture();
  const seal = mesh(new THREE.CylinderGeometry(0.27, 0.3, 0.07, 48), [
    new THREE.MeshStandardMaterial({ color: '#a62a2a', roughness: 0.38 }),
    new THREE.MeshStandardMaterial({ color: '#b43030', roughness: 0.36, bumpMap: bump, bumpScale: 3 }),
    new THREE.MeshStandardMaterial({ color: '#a62a2a' }),
  ]);
  seal.rotation.set(Math.PI / 2, Math.PI / 2, 0);
  seal.position.set(0, -1.16, 0.035);
  hinge.add(flap, flapLiner, seal);
  envelope.add(back, inside, pocket, fold, hinge);

  const face = document.createElement('canvas');
  face.width = 1310;
  face.height = 990;
  const faceTexture = new THREE.CanvasTexture(face);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  faceTexture.anisotropy = 8;
  const edge = new THREE.MeshStandardMaterial({ color: '#f3e4d2', roughness: 0.9 });
  const card = mesh(new THREE.BoxGeometry(CARD_W, CARD_H, 0.022), [edge, edge, edge, edge, new THREE.MeshStandardMaterial({ map: faceTexture, roughness: 0.78 }), edge]);
  card.position.z = 0.03;

  const world = new THREE.Group();
  world.add(envelope, card);
  scene.add(world);

  const count = still ? 0 : 110;
  const seeds = Array.from({ length: count }, () => ({ x: (Math.random() - 0.5) * 11, y: Math.random() * 8, z: (Math.random() - 0.5) * 5 - 0.5, v: 0.12 + Math.random() * 0.26, w: Math.random() * 6.28 }));
  const positions = new Float32Array(count * 3);
  const emberGeometry = new THREE.BufferGeometry();
  emberGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const embers = new THREE.Points(
    emberGeometry,
    new THREE.PointsMaterial({ map: glowTexture(), size: 0.11, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  embers.frustumCulled = false;
  scene.add(embers);

  let progress = still ? 1 : 0;
  let shown = progress;
  let raf = 0;
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };

  const pose = (p: number, t: number) => {
    const open = stage(p, 0.08, 0.34);
    const rise = stage(p, 0.32, 0.62);
    const settle = stage(p, 0.6, 0.92);
    const sway = still ? 0 : Math.sin(t * 0.8) * 0.02;

    hinge.rotation.x = -open * 3.28;
    hinge.position.z = 0.09 - stage(p, 0.26, 0.34) * 0.1;
    card.position.set(0, rise * 1.75 - settle * 1.55, 0.03 + settle * 1.5);
    card.rotation.set(-settle * 0.02, settle * -0.1, settle * -0.025);
    envelope.position.set(0, -settle * 1.35, -settle * 0.7);
    envelope.rotation.set(-settle * 0.5, settle * 0.12, settle * 0.03);
    world.position.y = -0.4 - rise * 0.5 + settle * 0.55 + sway;
    world.rotation.set(0.12 * (1 - open) + tilt.y * 0.12, -0.5 * (1 - stage(p, 0, 0.3)) + tilt.x * 0.2, 0.05 * (1 - open));
  };

  const render = (now: number) => {
    const t = now / 1000;
    shown += (progress - shown) * 0.14;
    tilt.x += (tilt.tx - tilt.x) * 0.06;
    tilt.y += (tilt.ty - tilt.y) * 0.06;
    pose(shown, t);
    for (let i = 0; i < count; i++) {
      const s = seeds[i]!;
      positions[i * 3] = s.x + Math.sin(t * 0.5 + s.w) * 0.35;
      positions[i * 3 + 1] = ((s.y + t * s.v) % 8) - 4;
      positions[i * 3 + 2] = s.z;
    }
    emberGeometry.attributes.position!.needsUpdate = true;
    lamp.intensity = still ? 14 : 13 + Math.sin(t * 7) * 0.8 + Math.sin(t * 11.3) * 0.7;
    renderer.render(scene, camera);
  };
  const loop = (now: number) => {
    render(now);
    raf = requestAnimationFrame(loop);
  };

  return {
    setProgress(p: number) {
      progress = p;
    },
    setText(text: CardText) {
      paintCard(face, text, family);
      faceTexture.needsUpdate = true;
      if (!raf) render(performance.now());
    },
    look(x: number, y: number) {
      tilt.tx = x;
      tilt.ty = y;
    },
    resize(width: number, height: number, shift: number) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // Keep the whole card in view on narrow canvases; `shift` slides the scene off centre.
      const usable = camera.aspect * (1 - Math.abs(shift));
      camera.position.set(0, 0, Math.max(9, 8.4 / Math.max(usable, 0.4)));
      camera.setViewOffset(width, height, (-shift * width) / 2, 0, width, height);
      camera.updateProjectionMatrix();
      if (!raf) render(performance.now());
    },
    run(on: boolean) {
      if (on && !raf && !still) raf = requestAnimationFrame(loop);
      if (!on && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    dispose() {
      cancelAnimationFrame(raf);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        for (const mat of [m.material].flat()) {
          if (!mat) continue;
          (mat as THREE.MeshStandardMaterial).map?.dispose();
          mat.dispose();
        }
      });
      bump.dispose();
      renderer.dispose();
    },
  };
}
