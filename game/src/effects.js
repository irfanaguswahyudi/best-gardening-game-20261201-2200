const TAU = Math.PI * 2;
const MAX_PARTICLES = 900;
const MAX_TEXTS = 32;
const random = (min, max) => min + Math.random() * (max - min);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function createEffects() {
  const particles = [];
  const floatingTexts = [];

  function emit(kind, x, y, color, options = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (particles.length >= MAX_PARTICLES) particles.shift();
    const life = options.life ?? random(0.4, 0.9);
    particles.push({
      kind, x, y, color,
      vx: options.vx ?? random(-45, 45),
      vy: options.vy ?? random(-75, -20),
      gravity: options.gravity ?? 80,
      size: options.size ?? random(2, 4),
      rotation: options.rotation ?? random(0, TAU),
      spin: options.spin ?? random(-4, 4),
      drag: options.drag ?? 0.8,
      life, maxLife: life
    });
  }

  function spawnDroplets(x, y, n = 5) {
    const count = clamp(Math.floor(Number(n) || 0), 0, 80);
    for (let i = 0; i < count; i++) {
      emit("drop", x + random(-3, 3), y + random(-2, 2), "#85d7ef", {
        vx: random(-42, -7), vy: random(45, 95), gravity: 290,
        size: random(1.8, 3.1), life: random(0.28, 0.58), spin: 0, drag: 0
      });
    }
  }

  function spawnSparkle(x, y, color = "#ffdc79") {
    for (let i = 0; i < 6; i++) {
      const angle = random(0, TAU);
      const speed = random(16, 64);
      emit("spark", x, y, color, {
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 20,
        gravity: 16, size: random(2, 4.5), life: random(0.35, 0.8)
      });
    }
  }

  function spawnBeeTrail(x, y, color = "#f9d685") {
    emit(Math.random() < 0.16 ? "heart" : "spark", x, y, color, {
      vx: random(-9, 9), vy: random(-12, -3), gravity: -8,
      size: random(1.2, 2.6), life: random(0.3, 0.65), spin: 0, rotation: 0
    });
  }

  function burst(x, y, color = "#ffdc79", n = 18) {
    const count = clamp(Math.floor(Number(n) || 0), 0, 160);
    for (let i = 0; i < count; i++) {
      const angle = random(0, TAU);
      const speed = random(30, 125);
      const kind = i % 5 === 0 ? "leaf" : i % 7 === 0 ? "heart" : "spark";
      emit(kind, x, y, kind === "leaf" ? "#9dc478" : color, {
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 45,
        gravity: kind === "heart" ? -10 : 105,
        size: random(2.5, 5.5), life: random(0.5, 1.1)
      });
    }
  }

  function addFloatText(x, y, text, color = "#fff0ae") {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (floatingTexts.length >= MAX_TEXTS) floatingTexts.shift();
    floatingTexts.push({
      x, y, text: String(text), color,
      vx: random(-5, 5), vy: -29, life: 1.25, maxLife: 1.25
    });
  }

  function update(dt) {
    const step = clamp(Number(dt) || 0, 0, 0.1);
    if (!step) return;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= step;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * step;
      p.vx *= Math.exp(-p.drag * step);
      p.x += p.vx * step;
      p.y += p.vy * step;
      p.rotation += p.spin * step;
    }
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const text = floatingTexts[i];
      text.life -= step;
      if (text.life <= 0) floatingTexts.splice(i, 1);
      else {
        text.x += text.vx * step;
        text.y += text.vy * step;
        text.vy -= 3 * step;
      }
    }
  }

  function drawParticle(ctx, p) {
    ctx.save();
    ctx.globalAlpha *= clamp(p.life / Math.min(p.maxLife, 0.22), 0, 1);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.kind === "drop" ? Math.atan2(-p.vx, p.vy) : p.rotation);
    ctx.fillStyle = p.color;
    const s = p.size;
    ctx.beginPath();
    if (p.kind === "drop") {
      ctx.moveTo(0, -s * 1.8);
      ctx.bezierCurveTo(s * 1.2, -s * 0.2, s, s, 0, s);
      ctx.bezierCurveTo(-s, s, -s * 1.2, -s * 0.2, 0, -s * 1.8);
    } else if (p.kind === "leaf") {
      ctx.moveTo(-s, s * 0.6);
      ctx.quadraticCurveTo(-s * 1.2, -s * 1.5, s, -s * 0.6);
      ctx.quadraticCurveTo(s * 1.2, s * 1.5, -s, s * 0.6);
    } else if (p.kind === "heart") {
      ctx.moveTo(0, s);
      ctx.bezierCurveTo(-s * 2, -s * 0.2, -s, -s * 1.6, 0, -s * 0.5);
      ctx.bezierCurveTo(s, -s * 1.6, s * 2, -s * 0.2, 0, s);
    } else {
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        const radius = i % 2 ? s * 0.28 : s;
        const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function draw(ctx) {
    ctx.save();
    for (const particle of particles) drawParticle(ctx, particle);
    ctx.font = "700 16px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 3;
    for (const text of floatingTexts) {
      ctx.save();
      ctx.globalAlpha *= clamp(text.life / 0.35, 0, 1);
      ctx.strokeStyle = "#294537bb";
      ctx.fillStyle = text.color;
      ctx.strokeText(text.text, text.x, text.y);
      ctx.fillText(text.text, text.x, text.y);
      ctx.restore();
    }
    ctx.restore();
  }

  return {
    spawnDroplets, spawnSparkle, spawnBeeTrail, update, draw, burst,
    floatingTexts, addFloatText
  };
}
