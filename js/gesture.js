/* MediaPipe Hands 手势控制：手掌搓动驱动竹片转速（懒加载，失败优雅降级） */
import { INPUT } from './config.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class GestureController {
  constructor({ onRub, onStatus, onError }) {
    this.onRub = onRub;
    this.onStatus = onStatus;
    this.onError = onError;
    this.running = false;
    this._prev = null;
  }

  async start() {
    if (this.running) return;
    if (!window.isSecureContext) {
      this.onError && this.onError(new Error('摄像头手势需要 HTTPS 或 localhost 环境'));
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.onError && this.onError(new Error('当前浏览器不支持摄像头'));
      return;
    }
    try {
      this.onStatus && this.onStatus('loading');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 640, height: 480 },
        audio: false,
      });
      this.stream = stream;
      this.video = document.createElement('video');
      this.video.srcObject = stream;
      this.video.muted = true;
      this.video.playsInline = true;
      await this.video.play();

      const mp = await import('../vendor/mediapipe/vision_bundle.mjs');
      // 注意：FilesetResolver 与 modelAssetPath 都是「相对页面根目录」解析的 fetch
      const WASM_BASE = 'vendor/mediapipe/wasm';
      const vision = await mp.FilesetResolver.forVisionTasks(WASM_BASE);
      let landmarker = null;
      try {
        landmarker = await mp.HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: `${WASM_BASE}/hand_landmarker.task`, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 2,
        });
      } catch (_e) {
        landmarker = await mp.HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: `${WASM_BASE}/hand_landmarker.task`, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numHands: 2,
        });
      }
      this.landmarker = landmarker;
      this.running = true;
      this.onStatus && this.onStatus('on');
      this._prev = null;
      this._loop();
    } catch (e) {
      this.running = false;
      this.onError && this.onError(e);
    }
  }

  _loop() {
    const tick = () => {
      if (!this.running) return;
      if (this.video && this.video.readyState >= 2 && this.landmarker) {
        try {
          const res = this.landmarker.detectForVideo(this.video, performance.now());
          this._process(res);
        } catch (_e) { /* 忽略单帧错误 */ }
      }
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }

  _process(res) {
    const hands = (res && res.landmarks) || [];
    const t = performance.now() / 1000;
    if (!this._prev) this._prev = { t };
    const dt = Math.max(1 / 120, t - this._prev.t);

    const palms = hands.map((lm) => (lm[9] || lm[0])); // 掌心中点
    let impulse = 0;

    if (palms.length === 2) {
      const a = palms[0], b = palms[1];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const va = (a.y - (this._prev.pa ? this._prev.pa.y : a.y)) / dt;
      const vb = (b.y - (this._prev.pb ? this._prev.pb.y : b.y)) / dt;
      // 两掌靠近且相对反向移动 = 搓动
      if (dist < 0.3 && va * vb < 0) {
        impulse = Math.abs(va - vb) * INPUT.gestureRubGain * dt;
        impulse *= (va < 0 ? 1 : -1);
      }
      this._prev.pa = a;
      this._prev.pb = b;
    } else if (palms.length === 1) {
      const a = palms[0];
      const vy = (a.y - (this._prev.pa ? this._prev.pa.y : a.y)) / dt;
      impulse = -vy * INPUT.gestureRubGain * dt;
      this._prev.pa = a;
      this._prev.pb = null;
    } else {
      this._prev.pa = null;
      this._prev.pb = null;
    }

    this._prev.t = t;
    if (Math.abs(impulse) > 0.8) {
      this.onRub && this.onRub(clamp(impulse, -INPUT.maxStrokeImpulse, INPUT.maxStrokeImpulse));
    }
  }

  stop() {
    this.running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    if (this.landmarker) { try { this.landmarker.close(); } catch (_e) {} this.landmarker = null; }
    if (this.stream) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; }
    if (this.video) { this.video.srcObject = null; this.video = null; }
    this.onStatus && this.onStatus('off');
  }
}
