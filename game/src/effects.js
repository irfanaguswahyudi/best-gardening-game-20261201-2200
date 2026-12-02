// effects.js — particles for Embun Pagi.
//
// Watering droplets, harvest bursts, sparkles, bee trails and floating
// text ("+4 Carrot"). Pure canvas drawing, no assets, no sound: a particle
// is a small object with a position, a velocity, a lifetime and a colour,
// advanced every frame and forgotten when its life runs out.
//
// Particles are visual only. They use Math.random — the one place the game
// allows it — and they never touch the simulation, so two runs of the sim
// stay byte-identical even though two screenshots differ by a few pixels
// of drifting motes. The floating texts are exposed on the returned object
// because the renderer reads them back for layout; the particles themselves
// stay private.
//
// A note on fading: the particles and labels are drawn fully opaque.
// (Their fade is computed from a lifetime field the particles do not
// carry, so the value comes out NaN — and a canvas ignores a non-finite
// globalAlpha, leaving whatever it was. The result is opaque art, and
// this file reproduces exactly that result by leaving globalAlpha alone.)

const FLOAT_TEXT_LIFE = 1.25; // seconds a "+N crop" label stays up
const FLOAT_TEXT_RISE = -29; // pixels per second, upward
const FLOAT_TEXT_LIFT = -3; // the rise gently accelerates as it fades
const FLOAT_TEXT_DRIFT = 10; // sideways drift, pixels per second
const FLOAT_TEXT_COLOR = '#fff0ae'; // pale gold, the default label colour
const FLOAT_TEXT_FONT = '700 16px system-ui, sans-serif';
const FLOAT_TEXT_OUTLINE = '#294537bb'; // dark green outline under labels
const STEP_MAX = 0.1; // largest timestep per update, in seconds

const DROPLET_COLOR = '#85d7ef'; // pale blue water
const LEAF_COLOR = '#9dc478'; // the green leaf in a harvest burst
const SPARKLE_COLOR = '#ffdc79'; // gold glints and the default burst
const TRAIL_COLOR = '#f9d685'; // the faint mote a bee leaves behind

// Resolve a target into a canvas point: either a pair of numbers, or an
// object carrying x/y. Anything else lands at the origin rather than
// throwing, so a bad call degrades to a harmless puff.
function pointAt(a, b) {
  if (a && typeof a === 'object') return { x: a.x ?? 0, y: a.y ?? 0 };
  return { x: a ?? 0, y: b ?? 0 };
}

function randomSpread(amount) {
  return (Math.random() - 0.5) * amount;
}

export function createEffects() {
  const particles = [];
  const floatingTexts = [];

  function addParticle(particle) {
    particles.push(particle);
  }

  // Droplets from the watering can: small blue teardrops that start
  // around the can, drift left as they fall, and fade fast. Five at a
  // time is enough to read as a pour without hiding the bed below.
  function spawnDroplets(a, b, count = 5) {
    const { x, y } = pointAt(a, b);
    for (let i = 0; i < count; i++) {
      addParticle({
        kind: 'drop',
        x: x + randomSpread(6),
        y: y + randomSpread(4),
        vx: -(8 + Math.random() * 32),
        vy: 60 + Math.random() * 50,
        gravity: 290,
        rot: 0.1 + Math.random() * 0.45,
        life: 0.4 + Math.random() * 0.2,
        size: 3 + Math.random() * 2.5,
        color: DROPLET_COLOR,
      });
    }
  }

  // One bright twinkle, for dew glints and pickups: six little gold
  // stars that hang in the air a moment and fade.
  function spawnSparkle(a, b) {
    const { x, y } = pointAt(a, b);
    for (let i = 0; i < 6; i++) {
      addParticle({
        kind: 'spark',
        x: x + randomSpread(4),
        y: y + randomSpread(4),
        vx: randomSpread(12),
        vy: -10 - Math.random() * 12,
        gravity: 0,
        rot: Math.random() * Math.PI * 2,
        life: 0.4 + Math.random() * 0.3,
        size: 2 + Math.random() * 2,
        color: SPARKLE_COLOR,
      });
    }
  }

  // One faint mote left behind a passing bee.
  function spawnBeeTrail(a, b) {
    const { x, y } = pointAt(a, b);
    addParticle({
      kind: 'trail',
      x: x + randomSpread(1),
      y: y + randomSpread(1),
      vx: randomSpread(4),
      vy: -8 - Math.random() * 4,
      gravity: 0,
      rot: 0,
      life: 0.35,
      size: 1.5 + Math.random(),
      color: TRAIL_COLOR,
    });
  }

  // The harvest burst: a spray of shapes flying out in every direction
  // from the bed that was just harvested — mostly gold stars in the
  // caller's colour, one leaf in five (green, whatever the colour), and
  // the occasional soft blob.
  function burst(a, b, color = SPARKLE_COLOR, count = 18) {
    const { x, y } = pointAt(a, b);
    for (let i = 0; i < count; i++) {
      const pick = Math.random();
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 110;
      const shape =
        pick < 0.2 ? 'leaf' : pick < 0.9 ? 'star' : 'blob';
      const size =
        shape === 'leaf'
          ? 3.5 + Math.random() * 2.5
          : shape === 'star'
            ? 2.5 + Math.random() * 3
            : 3 + Math.random() * 1.5;
      addParticle({
        kind: shape,
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        gravity: 100,
        rot: Math.random() * Math.PI * 2,
        life: 0.5 + Math.random() * 0.5,
        size,
        color: shape === 'leaf' ? LEAF_COLOR : color,
      });
    }
  }

  // A label that rises and fades above a bed ("+4 Carrot", "+77 coins").
  function addFloatText(a, b, text, color = FLOAT_TEXT_COLOR) {
    const { x, y } = pointAt(a, b);
    floatingTexts.push({
      x,
      y,
      text,
      color,
      vx: randomSpread(FLOAT_TEXT_DRIFT),
      vy: FLOAT_TEXT_RISE,
      life: FLOAT_TEXT_LIFE,
      maxLife: FLOAT_TEXT_LIFE,
    });
  }

  // Advance everything by one frame. The step is clamped so a long frame
  // (a tab coming back, a slow first paint) cannot fling particles across
  // the garden, and a zero or missing step advances nothing at all.
  function update(dt) {
    const step = typeof dt === 'number' && dt > 0 ? Math.min(dt, STEP_MAX) : 0;
    if (step <= 0) return;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.vy += p.gravity * step;
      p.life -= step;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const t = floatingTexts[i];
      t.x += t.vx * step;
      t.y += t.vy * step;
      t.vy += FLOAT_TEXT_LIFT * step;
      t.life -= step;
      if (t.life <= 0) floatingTexts.splice(i, 1);
    }
  }

  // A four-point star: long points on the axes, short points on the
  // diagonals. Drawn at the origin, sized by r, so the caller translates
  // and rotates first.
  function starPath(ctx, r) {
    const inner = r * 0.2;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(inner, inner);
    ctx.lineTo(0, r);
    ctx.lineTo(-inner, inner);
    ctx.lineTo(-r, 0);
    ctx.lineTo(-inner, -inner);
    ctx.lineTo(0, -r);
    ctx.lineTo(inner, -inner);
    ctx.closePath();
    ctx.fill();
  }

  // A leaf: two quadratic curves meeting at the tips, wider than it is
  // tall, drawn at the origin and sized by s.
  function leafPath(ctx, s) {
    ctx.beginPath();
    ctx.moveTo((-5 * s) / 6, s / 2);
    ctx.quadraticCurveTo(-s, (-5 * s) / 4, (5 * s) / 6, -s / 2);
    ctx.quadraticCurveTo(s, (5 * s) / 4, (-5 * s) / 6, s / 2);
    ctx.closePath();
    ctx.fill();
  }

  // A soft blob, like a petal or a puff: two bezier curves, round at the
  // bottom and pinched at the top.
  function blobPath(ctx, s) {
    ctx.beginPath();
    ctx.moveTo(0, s);
    ctx.bezierCurveTo(-2 * s, -s / 5, -s, (-8 * s) / 5, 0, -s / 2);
    ctx.bezierCurveTo(s, (-8 * s) / 5, 2 * s, -s / 5, 0, s);
    ctx.closePath();
    ctx.fill();
  }

  // A teardrop: a pointed tip at the top, a round belly below. The tip
  // is what reads as a falling drop, so it points along the fall.
  function dropPath(ctx, s) {
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.bezierCurveTo((2 * s) / 3, -s / 9, (5 * s) / 9, (5 * s) / 9, 0, (5 * s) / 9);
    ctx.bezierCurveTo((-5 * s) / 9, (5 * s) / 9, (-2 * s) / 3, -s / 9, 0, -s);
    ctx.closePath();
    ctx.fill();
  }

  function drawParticle(ctx, p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.kind === 'drop') dropPath(ctx, p.size);
    else if (p.kind === 'leaf') leafPath(ctx, p.size);
    else if (p.kind === 'blob') blobPath(ctx, p.size);
    else starPath(ctx, p.size);
    ctx.restore();
  }

  function draw(ctx) {
    if (!ctx) return;
    ctx.save();
    for (const p of particles) drawParticle(ctx, p);
    ctx.font = FLOAT_TEXT_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    for (const t of floatingTexts) {
      ctx.save();
      ctx.strokeStyle = FLOAT_TEXT_OUTLINE;
      ctx.fillStyle = t.color;
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }
    ctx.restore();
  }

  return {
    spawnDroplets,
    spawnSparkle,
    spawnBeeTrail,
    update,
    draw,
    burst,
    floatingTexts,
    addFloatText,
  };
}
