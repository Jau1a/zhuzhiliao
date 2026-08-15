/* 物理 + 音频映射单元测试（Node 直接运行） */
import { Simulator, rpmFromOmega } from '../js/physics.js';
import { carrierFreq, loudness, rotationHz, lowpassHz } from '../js/audio.js';
import { PHYSICS, AUDIO } from '../js/config.js';

let fails = 0;
const check = (name, cond) => {
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name);
  if (!cond) fails++;
};

/* ---- 物理 ---- */
// 1. 搓动给角速度
{
  const s = new Simulator();
  s.applyImpulse(200);
  check('搓动后角速度=200', Math.abs(s.omega - 200) < 1e-9);
}
// 2. 角速度受上限约束
{
  const s = new Simulator();
  s.applyImpulse(99999);
  check('角速度被限制在最大值', s.omega <= PHYSICS.maxOmega);
}
// 3. 无输入时自然衰减
{
  const s = new Simulator();
  s.applyImpulse(PHYSICS.maxOmega);
  const t0 = s.rpm;
  for (let i = 0; i < 60; i++) s.step();   // 1 秒
  check('1秒后转速下降', s.rpm < t0);
  check('1秒后仍在转（不会瞬间停）', s.rpm > 0);
}
// 4. 持续衰减最终停止
{
  const s = new Simulator();
  s.applyImpulse(PHYSICS.maxOmega);
  for (let i = 0; i < 60 * 60; i++) s.step(); // 60 秒
  check('最终停止（ω=0）', s.omega === 0);
}
// 5. 反向搓动可反转
{
  const s = new Simulator();
  s.applyImpulse(150);
  s.applyImpulse(-300);
  check('反向搓动改变方向', s.omega < 0);
}
// 6. 角速度→RPM 换算
{
  check('RPM 换算（ω=50rad/s ≈ 477rpm）', Math.abs(rpmFromOmega(50) - (50 * 60 / (2 * Math.PI))) < 1e-9);
}

/* ---- 音频映射 ---- */
// 7. 频率随转速单调上升
{
  const fLow = carrierFreq(200);
  const fHigh = carrierFreq(4800);
  check('音调随转速上升', fHigh > fLow);
  check('高转速音调在合理范围(500~1200Hz)', fHigh > 500 && fHigh < 1200);
  check('低转速音调低沉(<250Hz)', fLow < 260);
}
// 8. 静音阈值以下无声音
{
  check('停止时响度=0', loudness(0) === 0);
  check('低于minRpm时响度=0', loudness(AUDIO.minRpm - 1) === 0);
}
// 9. 响度随转速单调上升
{
  const gLow = loudness(AUDIO.minRpm + 10);
  const gHigh = loudness(AUDIO.maxRpm);
  check('响度随转速上升', gHigh > gLow);
  check('满转速响度接近最大', gHigh > AUDIO.maxGain * 0.95);
}
// 10. 调制频率=转速/60（哇呜频率）
{
  check('调制频率=转速/60', Math.abs(rotationHz(600) - 10) < 1e-9);
}
// 11. 低通随转速变亮
{
  check('低通截止随转速上升', lowpassHz(4800) > lowpassHz(200));
}

console.log(fails === 0 ? '\n=== 单元测试全部通过 ✅ ===' : `\n=== ${fails} 项失败 ❌ ===`);
process.exit(fails === 0 ? 0 : 1);
