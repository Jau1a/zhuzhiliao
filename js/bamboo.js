/* Three.js 3D 场景：竹签 + 中心穿孔薄竹片，竹制质感 + 残影/运动模糊 */
import * as THREE from '../vendor/three.module.js';
import { BLUR } from './config.js';

function smoothstep(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/* 程序化竹材质纹理：黄竹底色 + 竖向纹理 + 竹节 */
function makeBambooTexture(withNodes = true) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#ecd08a');
  grad.addColorStop(0.25, '#e2c06e');
  grad.addColorStop(0.5, '#d9b45f');
  grad.addColorStop(0.75, '#e2c06e');
  grad.addColorStop(1, '#ecd08a');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);

  // 竖向竹纤维纹理
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 256;
    g.strokeStyle = `rgba(${140 + Math.random() * 40},${105 + Math.random() * 30},55,${0.05 + Math.random() * 0.12})`;
    g.lineWidth = 0.6 + Math.random();
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + (Math.random() * 6 - 3), 256);
    g.stroke();
  }
  // 细微斑点
  for (let i = 0; i < 300; i++) {
    g.fillStyle = `rgba(120,90,45,${Math.random() * 0.12})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5);
  }
  if (withNodes) {
    // 竹节（横向暗带 + 高光）
    for (let y = 50; y < 256; y += 100) {
      g.fillStyle = 'rgba(120,86,40,0.45)';
      g.fillRect(0, y, 256, 3.5);
      g.fillStyle = 'rgba(120,86,40,0.22)';
      g.fillRect(0, y + 3.5, 256, 2);
      g.fillStyle = 'rgba(255,235,190,0.35)';
      g.fillRect(0, y - 2, 256, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* 竹片形状：圆角矩形 + 中心圆孔 */
function makeBladeShape() {
  const w = 0.72, h = 0.30, r = 0.07;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.095, 0, Math.PI * 2, true);
  s.holes.push(hole);
  return s;
}

export class BambooCicada {
  constructor(container) {
    this.container = container;
    this.omega = 0;
    this.bladeAngle = 0;
    this._azimuth = 0.7;
    this._polar = 1.02;
    this._dist = 5.2;
    this._target = new THREE.Vector3(0, 0.15, 0);
    this._init();
  }

  _init() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);

    // 灯光
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const hemi = new THREE.HemisphereLight(0xdfeeff, 0x2a1d0e, 0.55);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff3dd, 2.4);
    key.position.set(3.5, 5, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 30;
    key.shadow.camera.left = -6;
    key.shadow.camera.right = 6;
    key.shadow.camera.top = 8;
    key.shadow.camera.bottom = -6;
    key.shadow.bias = -0.0004;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9cc4ff, 0.9);
    rim.position.set(-3.5, 1.2, -3.5);
    this.scene.add(rim);

    // 竹签 + 竹片
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this._buildStick();
    this._buildBlade();

    this._applyCamera();
    this._onResize = this._resize.bind(this);
    window.addEventListener('resize', this._onResize);
  }

  _buildStick() {
    const tex = makeBambooTexture(true);
    tex.repeat.set(2, 3);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.04 });
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.6, 24), mat);
    stick.position.y = 0.05;
    stick.castShadow = true;
    stick.receiveShadow = true;
    this.group.add(stick);

    // 竹片上下的止挡环
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xb9884a, roughness: 0.6, metalness: 0.02 });
    const mk = (y) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.02, 12, 24), collarMat);
      m.rotation.x = Math.PI / 2;
      m.position.y = y;
      m.castShadow = true;
      this.group.add(m);
      return m;
    };
    mk(0.12);
    mk(0.62);
  }

  _buildBlade() {
    const tex = makeBambooTexture(false);
    const mat = new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.48, metalness: 0.03, side: THREE.DoubleSide,
    });
    const geo = new THREE.ExtrudeGeometry(makeBladeShape(), {
      depth: 0.02, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005,
      bevelSegments: 1, curveSegments: 14,
    });
    geo.rotateX(-Math.PI / 2); // XY 平面 → XZ 水平面（绕 Y 轴旋转）

    this.bladeGroup = new THREE.Group();
    this.bladeGroup.position.y = 0.37;
    this.group.add(this.bladeGroup);

    this.blade = new THREE.Mesh(geo, mat);
    this.blade.castShadow = true;
    this.blade.receiveShadow = true;
    this.bladeGroup.add(this.blade);

    // 残影（拖尾竹片副本）
    this.ghosts = [];
    for (let i = 0; i < BLUR.ghosts; i++) {
      const m = mat.clone();
      m.transparent = true;
      m.opacity = 0;
      const gm = new THREE.Mesh(geo, m);
      gm.castShadow = false;
      this.bladeGroup.add(gm);
      this.ghosts.push({ mesh: gm, mat: m });
    }

    // 高速模糊圆盘
    const discMat = new THREE.MeshBasicMaterial({
      color: 0xd9b45f, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false,
    });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.74, 48), discMat);
    disc.rotation.x = -Math.PI / 2;
    this.bladeGroup.add(disc);
    this.disc = { mesh: disc, mat: discMat };
  }

  setState(omega, angle) {
    this.omega = omega;
    this.bladeAngle = angle;
  }

  update(dt) {
    const rpm = Math.abs(this.omega) * 60 / (2 * Math.PI);
    const blur = smoothstep(BLUR.startRpm, BLUR.fullRpm, rpm);

    this.blade.rotation.y = this.bladeAngle;

    // 残影：角度向后拖，越快拖得越开
    const spread = Math.min(BLUR.maxSpread, Math.abs(this.omega) * 0.004 + 0.05);
    for (let i = 0; i < this.ghosts.length; i++) {
      const k = (i + 1) / this.ghosts.length;
      this.ghosts[i].mesh.rotation.y = this.bladeAngle - spread * (i + 1);
      this.ghosts[i].mat.opacity = blur * (1 - k) * 0.5;
    }
    // 模糊圆盘
    this.disc.mat.opacity = blur * 0.22;
    this.disc.mesh.rotation.z += dt * 0.6;

    this._applyCamera();
  }

  setView(azimuth, polar, dist) {
    this._azimuth = azimuth;
    this._polar = polar;
    this._dist = dist;
    this._applyCamera();
  }

  _applyCamera() {
    const t = this._target;
    const sp = Math.sin(this._polar);
    this.camera.position.set(
      t.x + this._dist * sp * Math.sin(this._azimuth),
      t.y + this._dist * Math.cos(this._polar),
      t.z + this._dist * sp * Math.cos(this._azimuth),
    );
    this.camera.lookAt(t);
  }

  _resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
