/* 导入完整性校验：确认除 main.js（依赖 DOM）外的所有模块在加载时无错误 */
import { PHYSICS, AUDIO, GAME, BLUR, INPUT } from '../js/config.js';
import { Simulator, rpmFromOmega } from '../js/physics.js';
import { CicadaSynth, carrierFreq, loudness, rotationHz, lowpassHz } from '../js/audio.js';
import { InputController } from '../js/input.js';
import { GestureController } from '../js/gesture.js';
import { Game } from '../js/game.js';
import { BambooCicada } from '../js/bamboo.js';
import * as THREE from '../vendor/three.module.js';

const ok = [
  PHYSICS && AUDIO && GAME && BLUR && INPUT,
  Simulator && rpmFromOmega,
  CicadaSynth && carrierFreq && loudness && rotationHz && lowpassHz,
  InputController,
  GestureController,
  Game,
  BambooCicada,
  typeof THREE.WebGLRenderer === 'function',
  typeof THREE.Shape === 'function',
].every(Boolean);

console.log('THREE 版本:', THREE.REVISION);
console.log(ok ? 'IMPORT_OK: 所有模块导入成功 ✅' : 'IMPORT_FAIL ❌');
process.exit(ok ? 0 : 1);
