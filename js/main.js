/* 主入口：整合 3D 场景 / 物理 / 音频合成 / 输入 / 挑战玩法 */
import { BambooCicada } from './bamboo.js';
import { Simulator } from './physics.js';
import { CicadaSynth, carrierFreq, loudness } from './audio.js';
import { InputController } from './input.js';
import { GestureController } from './gesture.js';
import { Game } from './game.js';
import { PHYSICS, AUDIO, GAME } from './config.js';

const $ = (s) => document.querySelector(s);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/* ---------- 实例化 ---------- */
const container = $('#stage');
const scene = new BambooCicada(container);
const sim = new Simulator();
const game = new Game(window.localStorage);

let synth = null;
let audioCtx = null;
let started = false;
let muted = false;

let az = 0.7, polar = 1.02, dist = 5.2;

/* ---------- 音频 ---------- */
function startAudio() {
  if (started) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AC();
    synth = new CicadaSynth(audioCtx);
    if (audioCtx.state === 'suspended') audioCtx.resume();
    synth.setVolume(muted ? 0 : 0.9);
  } catch (e) {
    console.warn('音频不可用', e);
  }
  started = true;
  $('#overlay').classList.add('hide');
}

function ensureStarted() {
  if (!started) startAudio();
  else if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}

/* ---------- 输入 ---------- */
const input = new InputController(container, {
  onRub: (imp) => { ensureStarted(); sim.applyImpulse(imp); },
  onOrbit: (dAz, dPol) => {
    az += dAz;
    polar = clamp(polar + dPol, 0.35, 1.5);
    scene.setView(az, polar, dist);
  },
  onZoom: (dir) => {
    dist = clamp(dist - dir * 0.3, 2.4, 9);
    scene.setView(az, polar, dist);
  },
  onShake: (imp) => {
    ensureStarted();
    const dir = sim.omega >= 0 ? 1 : -1;
    sim.applyImpulse(dir * imp);
  },
});

/* ---------- 手势 ---------- */
const gesture = new GestureController({
  onRub: (imp) => { ensureStarted(); sim.applyImpulse(imp); },
  onStatus: (s) => {
    const el = $('#gestureStatus');
    const btn = $('#gestureBtn');
    if (s === 'loading') { el.hidden = false; el.textContent = '🙌 正在加载手势模型…'; btn.classList.add('active'); }
    else if (s === 'on') { el.hidden = false; el.textContent = '🙌 手势已开启：用两掌搓动驱动转速'; btn.textContent = '🙌 关闭手势'; }
    else if (s === 'off') { el.hidden = true; btn.classList.remove('active'); btn.textContent = '🙌 手势'; }
  },
  onError: (e) => {
    const el = $('#gestureStatus');
    el.hidden = false;
    el.textContent = '⚠️ ' + (e && e.message ? e.message : '手势开启失败');
    el.classList.add('err');
    setTimeout(() => { el.hidden = true; el.classList.remove('err'); }, 4000);
    $('#gestureBtn').classList.remove('active');
  },
});

$('#gestureBtn').addEventListener('click', () => {
  if (gesture.running) gesture.stop();
  else gesture.start();
});

/* ---------- 其它按钮 ---------- */
$('#muteBtn').addEventListener('click', () => {
  muted = !muted;
  if (synth) synth.setVolume(muted ? 0 : 0.9);
  $('#muteBtn').textContent = muted ? '🔇 已静音' : '🔊 静音';
});

$('#helpBtn').addEventListener('click', () => $('#helpModal').hidden = false);
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => $('#helpModal').hidden = true));

$('#resetBtn').addEventListener('click', () => {
  game.records = { bestStreak: 0, bestRpm: 0, bestScore: 0 };
  game.reset();
  game.persist();
  toast('🗑 已清零最好成绩');
  updateHUD();
});

$('#startBtn').addEventListener('click', startAudio);
container.addEventListener('pointerdown', ensureStarted, { once: false });
window.addEventListener('keydown', (e) => {
  if (e.key === ' ') ensureStarted();
  if (e.key === 'Escape') $('#helpModal').hidden = true;
});
window.addEventListener('beforeunload', () => game.persist());
document.addEventListener('visibilitychange', () => { if (document.hidden) game.persist(); });

/* ---------- Toast ---------- */
let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

/* ---------- HUD ---------- */
let hudTimer = 0;
function updateHUD() {
  const rpm = sim.rpm;
  const freq = synth ? Math.round(carrierFreq(rpm)) : Math.round(carrierFreq(rpm));
  const gain = synth ? loudness(rpm) : loudness(rpm);

  $('#rpmVal').textContent = Math.round(rpm);
  $('#rpmPeak').textContent = Math.round(Math.max(game.peakRpm, rpm));
  $('#freqVal').textContent = rpm >= AUDIO.minRpm ? freq : '—';
  $('#streakVal').textContent = game.streak.toFixed(1);
  $('#scoreVal').textContent = game.score;
  $('#streakBest').textContent = game.bestStreak.toFixed(1);
  $('#scoreBest').textContent = game.bestScore;

  const rpmPct = Math.min(100, (rpm / 5000) * 100);
  $('#rpmBar').style.width = rpmPct.toFixed(1) + '%';
  $('#volBar').style.width = Math.min(100, (gain * 100) / AUDIO.maxGain).toFixed(0) + '%';
  $('#streakBar').style.width = Math.min(100, (game.streak / 60) * 100).toFixed(1) + '%';
  $('#scoreBar').style.width = Math.min(100, (game.score / Math.max(1, game.bestScore || 2000)) * 100).toFixed(1) + '%';

  // 停转时的搓动提示：已开始且转速很低时显示
  $('#rubHint').classList.toggle('show', started && rpm < 120);
}

/* ---------- 里程碑事件 ---------- */
function handleEvents() {
  for (const ev of game.drainEvents()) {
    if (ev.type === 'streak') {
      toast(`🎉 连续鸣叫 ${ev.value} 秒！`);
      game.persist();
    } else if (ev.type === 'rpm') {
      toast(`🚀 冲上 ${ev.value} RPM（+${GAME.rpmBonus[ev.value]} 分）！`);
      game.persist();
    }
  }
}

/* ---------- 主循环 ---------- */
let lastT = performance.now();
let acc = 0;
let persistClock = 0;

function loop(now) {
  requestAnimationFrame(loop);
  let dtReal = (now - lastT) / 1000;
  lastT = now;
  dtReal = Math.min(0.1, Math.max(0, dtReal));

  // 固定步长物理
  acc += dtReal;
  const DT = PHYSICS.dt;
  let steps = 0;
  while (acc >= DT && steps < 6) { sim.step(DT); acc -= DT; steps++; }
  if (steps >= 6) acc = 0;

  if (synth) synth.update(sim.omega);

  const rpm = sim.rpm;
  game.onFrame(dtReal, rpm, rpm >= AUDIO.minRpm);

  scene.setState(sim.omega, sim.angle);
  scene.update(dtReal);
  scene.render();

  // HUD 每 80ms 刷新
  hudTimer += dtReal;
  if (hudTimer >= 0.08) { updateHUD(); hudTimer = 0; }
  handleEvents();

  // 每 2 秒持久化
  persistClock += dtReal;
  if (persistClock >= 2) { game.persist(); persistClock = 0; }
}

/* ---------- 自动化测试模式 ---------- */
function runAutotest() {
  sim.applyImpulse(PHYSICS.maxOmega);
  const out = $('#autotest-out');
  setTimeout(() => {
    const r0 = sim.rpm;
    const f0 = Math.round(carrierFreq(r0));
    const g0 = loudness(r0).toFixed(3);
    setTimeout(() => {
      const r1 = sim.rpm;
      const f1 = Math.round(carrierFreq(r1));
      const g1 = loudness(r1).toFixed(3);
      const decay = r1 < r0 && r0 > 100;
      const follow = f0 > f1 && g0 > g1;
      const ok = decay && follow;
      out.textContent = `AUTOTEST rpm0=${Math.round(r0)} rpm1=${Math.round(r1)} f0=${f0} f1=${f1} g0=${g0} g1=${g1} decay=${decay} pitchFollow=${follow} => ${ok ? 'PASS' : 'FAIL'}`;
      document.title = 'AUTOTEST_' + (ok ? 'PASS' : 'FAIL');
    }, 3000);
  }, 600);
}

/* ---------- 调试钩子 ---------- */
window.__zzl = {
  sim, game, scene,
  get synth() { return synth; },
  rub: (v) => sim.applyImpulse(v),
  state: () => ({
    omega: sim.omega,
    rpm: sim.rpm,
    angle: sim.angle,
    freq: carrierFreq(sim.rpm),
    gain: loudness(sim.rpm),
    streak: game.streak,
    score: game.score,
  }),
};

/* ---------- 启动 ---------- */
updateHUD();
requestAnimationFrame(loop);
if (location.search.includes('autotest')) runAutotest();
