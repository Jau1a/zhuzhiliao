/* Web Audio 实时合成「竹知了」蝉鸣声：无任何录音文件。
 * 音高/响度/滤波截止/调制频率 全部由实时转速 omega 连续驱动。 */
import { AUDIO } from './config.js';
import { rpmFromOmega } from './physics.js';

/* ---- 纯映射函数（可单元测试） ---- */
export function carrierFreq(rpm, cfg = AUDIO) {
  return Math.max(20, cfg.baseFreq + cfg.freqSlope * Math.pow(rpm, cfg.freqExp));
}

export function loudness(rpm, cfg = AUDIO) {
  if (rpm < cfg.minRpm) return 0;
  const x = Math.min(1, (rpm - cfg.minRpm) / (cfg.maxRpm - cfg.minRpm));
  return cfg.minGain + (cfg.maxGain - cfg.minGain) * Math.pow(x, cfg.gainExp);
}

export function rotationHz(rpm) {
  return rpm / 60;
}

export function lowpassHz(rpm, cfg = AUDIO) {
  const x = Math.min(1, Math.max(0, rpm / cfg.maxRpm));
  return cfg.lpMin + (cfg.lpMax - cfg.lpMin) * x;
}

export class CicadaSynth {
  constructor(ctx) {
    this.ctx = ctx;
    this._build();
  }

  _build() {
    const ctx = this.ctx;

    // 载波：锯齿波（丰富谐波，接近蝉鸣）
    this.carrier = ctx.createOscillator();
    this.carrier.type = 'sawtooth';
    this.carrier.frequency.value = 200;
    this.carrierGain = ctx.createGain();
    this.carrierGain.gain.value = 0.9;
    this.carrierBP = ctx.createBiquadFilter();
    this.carrierBP.type = 'bandpass';
    this.carrierBP.frequency.value = 760;
    this.carrierBP.Q.value = 1.1;

    // 空气噪声（高速切割空气的「嘶」声）
    const len = 2 * ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = ctx.createBufferSource();
    this.noise.buffer = buf;
    this.noise.loop = true;
    this.noiseGain = ctx.createGain();
    this.noiseGain.gain.value = 0.3;
    this.noiseBP = ctx.createBiquadFilter();
    this.noiseBP.type = 'bandpass';
    this.noiseBP.frequency.value = 1600;
    this.noiseBP.Q.value = 0.6;

    // 低通：慢转时闷、快转时亮
    this.lp = ctx.createBiquadFilter();
    this.lp.type = 'lowpass';
    this.lp.frequency.value = 6000;

    // 转速 → 响度
    this.speedGain = ctx.createGain();
    this.speedGain.gain.value = 0;

    // 「哇呜」幅度调制
    this.wawuGain = ctx.createGain();
    this.wawuGain.gain.value = 1 - AUDIO.amDepth;
    this.lfo = ctx.createOscillator();
    this.lfo.type = 'sine';
    this.lfo.frequency.value = 5;
    this.lfoGain = ctx.createGain();
    this.lfoGain.gain.value = AUDIO.amDepth;

    // 音高颤动（竹片每圈轻微偏摆）
    this.vibGain = ctx.createGain();
    this.vibGain.gain.value = 0;

    this.master = ctx.createGain();
    this.master.gain.value = 0;

    // 接线
    this.carrier.connect(this.carrierGain).connect(this.carrierBP);
    this.noise.connect(this.noiseGain).connect(this.noiseBP);
    this.carrierBP.connect(this.lp);
    this.noiseBP.connect(this.lp);
    this.lp.connect(this.speedGain).connect(this.wawuGain).connect(this.master).connect(ctx.destination);

    this.lfo.connect(this.lfoGain).connect(this.wawuGain.gain);   // 幅度调制
    this.lfo.connect(this.vibGain).connect(this.carrier.frequency);// 频率颤动

    this.carrier.start();
    this.noise.start();
    this.lfo.start();
  }

  setVolume(v) {
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  update(omega) {
    const rpm = rpmFromOmega(omega);
    const t = this.ctx.currentTime;
    const f = carrierFreq(rpm);
    this.carrier.frequency.setTargetAtTime(f, t, 0.03);
    this.lp.frequency.setTargetAtTime(lowpassHz(rpm), t, 0.05);
    this.speedGain.gain.setTargetAtTime(loudness(rpm), t, 0.03);
    const frot = Math.max(0.15, rotationHz(rpm));
    this.lfo.frequency.setTargetAtTime(frot, t, 0.03);
    this.vibGain.gain.setTargetAtTime(f * AUDIO.vibratoDepth, t, 0.03);
  }
}
