// Lullock: Moon Phase Dial — one slow rotating puzzle that dims you to sleep.
//
// A ring of eight moon phases turns under your hand. Drag anywhere (or use the
// arrow keys) to turn the dial at a gentle pace and carry the full moon up to
// the gold marker at the top. As the moon settles, the night deepens: the sky
// darkens, the hum quiets, and the session closes on three slow breaths.
// No score, no timer, no fail state — just one slow turn toward sleep.

const TAU = Math.PI * 2;
const TOP = -Math.PI / 2;
const WEDGES = 8;
const FULL_WEDGE = 4; // the wedge that carries the full moon
const LOCK_TOLERANCE = 0.07; // radians: close enough to settle
const MAX_TURN = 0.6; // radians per second: the dial never hurries
const BREATH_IN = 4; // seconds
const BREATH_OUT = 6; // seconds
const BREATHS = 3;

/** Small deterministic generator so a seed always deals the same night. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Shortest signed turn from angle `from` to angle `to`. */
function angleDelta(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/** The world: stars, the dial, how far the night has deepened, the breath. */
export function createWorld(seed) {
  const rand = mulberry32(seed);
  const stars = [];
  for (let i = 0; i < 90; i += 1) {
    stars.push({
      x: rand() * 1280,
      y: rand() * 460,
      r: 0.6 + rand() * 1.3,
      phase: rand() * TAU,
      speed: 0.2 + rand() * 0.5,
    });
  }
  // The full moon starts a slow turn away from the top marker: the dial is set
  // so the full-moon wedge sits exactly `startGap` radians from the top.
  const startGap = 1.8 + rand() * 1.0;
  const dial = TOP - Math.PI + (rand() < 0.5 ? startGap : -startGap);
  return {
    time: 0,
    stars,
    dial, // rotation of the phase ring, radians
    startGap,
    steer: 0, // radians per second the player asks for this step
    progress: 0, // 0 at dusk, 1 when the moon settles
    phase: 'play', // 'play' | 'breathe' | 'done'
    breathTime: 0,
    breathsDone: 0,
    settled: false,
  };
}

/** Angle of the full-moon wedge, measured from the top marker. */
function fullMoonGap(world) {
  const wedgeAngle = world.dial + FULL_WEDGE * (TAU / WEDGES);
  return Math.abs(angleDelta(wedgeAngle, TOP));
}

export function stepWorld(world, dt, autopilot) {
  world.time += dt;
  if (world.phase === 'done') return;
  if (world.phase === 'breathe') {
    world.breathTime += dt;
    const cycle = BREATH_IN + BREATH_OUT;
    if (world.breathTime >= cycle) {
      world.breathTime -= cycle;
      world.breathsDone += 1;
      if (world.breathsDone >= BREATHS) world.phase = 'done';
    }
    return;
  }
  // How fast the dial turns this step: the player's hand, or the autopilot.
  let turn = world.steer;
  if (autopilot) {
    const gap = angleDelta(world.dial + FULL_WEDGE * (TAU / WEDGES), TOP);
    turn = clamp(gap * 0.8, -0.25, 0.25);
  }
  turn = clamp(turn, -MAX_TURN, MAX_TURN);
  world.dial = (world.dial + turn * dt) % TAU;
  const gap = fullMoonGap(world);
  world.progress = clamp(1 - gap / world.startGap, 0, 1);
  if (gap <= LOCK_TOLERANCE) {
    world.progress = 1;
    world.settled = true;
    world.phase = 'breathe';
    world.breathTime = 0;
    world.breathsDone = 0;
  }
}

/** How loud the night hum is: it fades as the moon settles. */
export function soundLevel(world) {
  return world.phase === 'done' ? 0 : 0.32 * (1 - 0.75 * world.progress);
}

/** How dark the night has grown: the dimming the player can see. */
export function dimAlpha(world) {
  return 0.1 + 0.55 * world.progress + (world.phase === 'done' ? 0.12 : 0);
}

function phaseDisc(ctx, x, y, r, lit, light, dark) {
  // A moon of phase `lit` (0 = new, 1 = full): a lit disc, a dark disc slid over it.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = light;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.fillStyle = dark;
  const slide = (1 - lit) * r * 1.9;
  ctx.beginPath();
  ctx.arc(x + slide, y, r * 1.05, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(236, 231, 217, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
}

function drawStars(ctx, world) {
  for (const s of world.stars) {
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(world.time * s.speed + s.phase));
    ctx.globalAlpha = tw * (0.9 - 0.55 * world.progress);
    ctx.fillStyle = '#e8ecff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawDial(ctx, world) {
  const cx = 640;
  const cy = 238;
  const outer = 168;
  const inner = 104;
  // The ring the phases ride on.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(world.dial);
  for (let k = 0; k < WEDGES; k += 1) {
    const a0 = (k * TAU) / WEDGES - Math.PI / WEDGES;
    const a1 = ((k + 1) * TAU) / WEDGES - Math.PI / WEDGES;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, outer, a0, a1);
    ctx.arc(0, 0, inner, a1, a0, true);
    ctx.closePath();
    ctx.fillStyle = k % 2 === 0 ? 'rgba(38, 48, 88, 0.55)' : 'rgba(28, 36, 68, 0.55)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(207, 212, 230, 0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const mid = (a0 + a1) / 2;
    const lit = k <= 4 ? k / 4 : (WEDGES - k) / 4;
    const mx = Math.cos(mid) * 136;
    const my = Math.sin(mid) * 136;
    const glow = k === FULL_WEDGE;
    if (glow) {
      ctx.save();
      ctx.shadowColor = '#d9b36c';
      ctx.shadowBlur = 22;
      phaseDisc(ctx, mx, my, 17, lit, '#f4ead2', '#1a2140');
      ctx.restore();
    } else {
      phaseDisc(ctx, mx, my, 14, lit, '#cfd4e6', '#1a2140');
    }
  }
  ctx.restore();
  // The hub: a small crescent that never turns.
  phaseDisc(ctx, cx, cy, 34, 0.35, '#e8dfc8', '#12172e');
  ctx.strokeStyle = 'rgba(217, 179, 108, 0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, outer + 10, 0, TAU);
  ctx.stroke();
  // The gold marker at the top: where the full moon belongs.
  ctx.save();
  ctx.translate(cx, cy - outer - 26);
  ctx.fillStyle = '#d9b36c';
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.lineTo(-9, -6);
  ctx.lineTo(9, -6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBreath(ctx, world) {
  const cx = 640;
  const cy = 220;
  const cycle = BREATH_IN + BREATH_OUT;
  const t = world.breathTime % cycle;
  const inhaling = t < BREATH_IN;
  const f = inhaling ? t / BREATH_IN : 1 - (t - BREATH_IN) / BREATH_OUT;
  const r = 58 + f * 52;
  ctx.save();
  ctx.strokeStyle = 'rgba(232, 223, 200, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = 'rgba(232, 223, 200, 0.10)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ece7d9';
  ctx.font = '30px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(inhaling ? 'Breathe in…' : 'Breathe out…', cx, cy - r - 26);
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = '#c9cede';
  ctx.fillText('three slow breaths, then sleep', cx, cy + r + 34);
  ctx.restore();
}

export function drawWorld(ctx, world) {
  const g = ctx.createLinearGradient(0, 0, 0, 480);
  g.addColorStop(0, '#0b1026');
  g.addColorStop(0.7, '#111736');
  g.addColorStop(1, '#0a0d20');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 480);
  drawStars(ctx, world);
  // Sleepy hills along the bottom, for the moon to set behind.
  ctx.fillStyle = '#0a0e22';
  ctx.beginPath();
  ctx.ellipse(240, 520, 420, 90, 0, Math.PI, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(1060, 530, 460, 100, 0, Math.PI, TAU);
  ctx.fill();
  ctx.fillStyle = '#ece7d9';
  ctx.font = '30px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Moon Phase Dial', 36, 52);
  ctx.fillStyle = '#9aa1bd';
  ctx.font = '16px Georgia, serif';
  ctx.fillText('Turn the dial slowly — carry the full moon to the gold marker.', 36, 80);
  if (world.phase === 'play') {
    drawDial(ctx, world);
    ctx.fillStyle = '#8b90a8';
    ctx.font = '15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('drag slowly · the night deepens as the moon settles', 640, 452);
  } else if (world.phase === 'breathe') {
    drawDial(ctx, world);
    drawBreath(ctx, world);
  } else {
    drawDial(ctx, world);
    ctx.fillStyle = '#ece7d9';
    ctx.font = '40px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Good night.', 640, 200);
    ctx.fillStyle = '#9aa1bd';
    ctx.font = '17px Georgia, serif';
    ctx.fillText('click anywhere to begin again', 640, 240);
  }
  // The dimming: the night grows darker as the puzzle settles.
  ctx.fillStyle = `rgba(4, 6, 18, ${dimAlpha(world)})`;
  ctx.fillRect(0, 0, 1280, 480);
}

/** A soft two-tone hum, made live by WebAudio — no audio files, no network. */
export function createAudio() {
  let actx = null;
  let gain = null;
  return {
    start() {
      try {
        if (actx) return;
        const AC = window.AudioContext ?? window.webkitAudioContext;
        if (!AC) return;
        actx = new AC();
        gain = actx.createGain();
        gain.gain.value = 0;
        gain.connect(actx.destination);
        for (const freq of [110, 164.8]) {
          const osc = actx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = freq;
          const g = actx.createGain();
          g.gain.value = 0.5;
          osc.connect(g);
          g.connect(gain);
          osc.start();
        }
      } catch {
        // Silence is fine: the game never needs sound to play.
      }
    },
    setLevel(v) {
      if (actx && gain) gain.gain.setTargetAtTime(v, actx.currentTime, 0.4);
    },
  };
}
