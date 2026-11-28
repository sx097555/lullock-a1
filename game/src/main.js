// Boot and the one loop for Moon Phase Dial: input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there.
//
// ?seed=N fixes the night. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady.
import { createAudio, createWorld, drawWorld, soundLevel, stepWorld } from './game.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
const world = createWorld(seed);
const audio = createAudio();

function announce(text) {
  status.textContent = text;
}

/** Pointer drag turns the dial: the angle follows the hand, never faster than the cap. */
function pointerAngle(e) {
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * 1280 - 640;
  const y = ((e.clientY - rect.top) / rect.height) * 480 - 238;
  return Math.atan2(y, x);
}

let dragging = false;
let lastAngle = 0;
canvas.addEventListener('pointerdown', (e) => {
  audio.start();
  if (world.phase === 'done') {
    const fresh = createWorld(Math.floor(Math.random() * 4294967296));
    Object.assign(world, fresh);
    announce('A new night begins. Turn the dial slowly.');
    return;
  }
  dragging = true;
  lastAngle = pointerAngle(e);
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const a = pointerAngle(e);
  let d = a - lastAngle;
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  // A drag is a wish, not a command: the dial turns toward it at its own slow pace.
  world.steer = Math.max(-1.5, Math.min(1.5, d * 12));
  lastAngle = a;
});
canvas.addEventListener('pointerup', () => {
  dragging = false;
  world.steer = 0;
});
window.addEventListener('keydown', (e) => {
  audio.start();
  if (e.key === 'ArrowLeft') world.steer = -0.45;
  if (e.key === 'ArrowRight') world.steer = 0.45;
});
window.addEventListener('keyup', () => {
  if (!dragging) world.steer = 0;
});

function runShot(name) {
  if (name === 'play') {
    for (let i = 0; i < 12000 && world.progress < 0.55; i += 1) stepWorld(world, STEP, true);
  } else if (name === 'end') {
    for (let i = 0; i < 20000 && world.phase !== 'breathe'; i += 1) stepWorld(world, STEP, true);
    for (let i = 0; i < 240; i += 1) stepWorld(world, STEP, false);
  } else {
    for (let i = 0; i < 90; i += 1) stepWorld(world, STEP, false);
  }
  let painted = 0;
  function paint() {
    drawWorld(ctx, world);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let last = performance.now();
  let accumulator = 0;
  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    accumulator += elapsed;
    while (accumulator >= STEP) {
      stepWorld(world, STEP, false);
      accumulator -= STEP;
    }
    drawWorld(ctx, world);
    audio.setLevel(soundLevel(world));
    if (world.phase === 'breathe' && world.breathsDone === 0 && world.breathTime < STEP * 2) {
      announce('The moon has settled. Three slow breaths, then sleep.');
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
