import { COLORS, STAGES, clamp, number, getCrop, cropKind, toolKind } from "./garden-utils.js";

function rounded(ctx, x, y, w, h, r = 8) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry, color, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function line(ctx, points, color, width = 2) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
}

function leaf(ctx, x, y, size, angle, color = "#599c59") {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-size * 0.2, -size, size, -size * 0.7);
  ctx.quadraticCurveTo(size * 0.9, size * 0.2, 0, 0);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function flower(ctx, x, y, size, color = "#fff0bc") {
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 2 / 5;
    ellipse(ctx, x + Math.cos(angle) * size * 0.65,
      y + Math.sin(angle) * size * 0.65, size * 0.55, size * 0.55, color);
  }
  ellipse(ctx, x, y, size * 0.42, size * 0.42, "#efbc4d");
}

function droplet(ctx, x, y, size, color = "#85d5f5") {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.bezierCurveTo(x + size, y, x + size, y + size, x, y + size);
  ctx.bezierCurveTo(x - size, y + size, x - size, y, x, y - size);
  ctx.fillStyle = color;
  ctx.fill();
}

function heart(ctx, x, y, size, color) {
  ctx.beginPath();
  ctx.moveTo(x, y + size);
  ctx.bezierCurveTo(x - size * 2, y - size * 0.3,
    x - size * 0.8, y - size * 1.6, x, y - size * 0.6);
  ctx.bezierCurveTo(x + size * 0.8, y - size * 1.6,
    x + size * 2, y - size * 0.3, x, y + size);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawCrop(ctx, x, y, size, crop, stage) {
  const data = getCrop(crop);
  if (!data) return;
  const kind = cropKind(data);
  const color = data.fruitColor || COLORS[kind];
  const level = clamp(Math.floor(number(stage)), 0, 5);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 72, size / 72);
  if (level === 0) {
    ellipse(ctx, 0, 20, 28, 7, "#68432f");
    line(ctx, [[-22, 20], [22, 20]], "#9b7050", 2);
    [-12, 0, 12].forEach((sx, i) => ellipse(ctx, sx, 18 + i % 2 * 3, 2.6, 1.6, "#e7c68c"));
    ctx.restore();
    return;
  }
  if (level === 1) {
    line(ctx, [[0, 20], [0, 6]], "#569253", 2.5);
    leaf(ctx, 0, 9, 12, -0.35);
    leaf(ctx, 0, 9, 12, -2.8, "#7db366");
    ctx.restore();
    return;
  }
  if (level === 2) {
    line(ctx, [[0, 20], [0, -9]], "#4c8950", 3);
    leaf(ctx, 0, 10, 16, -0.4);
    leaf(ctx, 0, 3, 15, -2.6, "#7aaf60");
    leaf(ctx, 0, -6, 11, -0.5, "#8bbc6b");
    ctx.restore();
    return;
  }

  const roots = ["carrot", "garlic", "turnip"].includes(kind);
  const greens = ["lettuce", "kale"].includes(kind);
  if (kind === "mushroom") {
    const scale = level === 3 ? 0.56 : level === 4 ? 0.78 : 1;
    ctx.scale(scale, scale);
    rounded(ctx, -7, -4, 14, 29, 5);
    ctx.fillStyle = "#f1e7d1";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-29, -3);
    ctx.bezierCurveTo(-27, -38, 26, -38, 29, -3);
    ctx.quadraticCurveTo(0, 7, -29, -3);
    ctx.fillStyle = color;
    ctx.fill();
    if (level >= 4) {
      [[-15, -11], [0, -22], [15, -10]].forEach(([sx, sy]) =>
        ellipse(ctx, sx, sy, 4, 2.6, "#f6dfbc"));
    }
    ellipse(ctx, 0, -2, 26, 4, "#e1bc9c");
    ctx.restore();
    return;
  }

  if (kind === "corn") {
    line(ctx, [[0, 24], [0, -40]], "#5b9451", 4);
    for (let i = 0; i < 4; i++) {
      leaf(ctx, 0, 17 - i * 13, 27 - i * 2, i % 2 ? -2.75 : -0.25);
    }
  } else if (roots) {
    for (let i = 0; i < 5; i++) {
      const angle = -2.8 + i * 0.55;
      line(ctx, [[0, 8], [Math.cos(angle) * 25, -12 - Math.sin(i) * 9]], "#579451", 3);
      leaf(ctx, 0, 8, 27, angle, i % 2 ? "#70a95b" : "#4c8e4d");
    }
  } else if (greens) {
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const sx = Math.cos(angle) * 15;
      const sy = Math.sin(angle) * 11 + 5;
      ellipse(ctx, sx, sy, kind === "kale" ? 12 : 15, 16,
        i % 2 ? "#72aa58" : "#4f914b", angle);
      if (kind === "kale") {
        for (let j = 0; j < 5; j++) {
          const a = j * Math.PI * 2 / 5;
          ellipse(ctx, sx + Math.cos(a) * 10, sy + Math.sin(a) * 12, 6, 6, "#639e50");
        }
      }
    }
  } else {
    line(ctx, [[0, 23], [0, -25]], "#4e8950", 3);
    [[-21, 2], [20, 5], [-13, -15], [13, -20]].forEach(([sx, sy], i) => {
      line(ctx, [[0, 13], [sx, sy]], "#4e8950", 2);
      leaf(ctx, sx, sy, 18, i % 2 ? -0.5 : -2.7, i % 2 ? "#71a85d" : "#52964f");
    });
    if (kind === "pea") {
      ctx.beginPath();
      ctx.moveTo(1, -25);
      ctx.bezierCurveTo(19, -43, 27, -13, 12, -19);
      ctx.strokeStyle = "#80ad66";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  if (level === 4) {
    if (kind === "corn") {
      for (let i = -2; i <= 2; i++) line(ctx, [[0, -36], [i * 5, -48 + Math.abs(i) * 2]], "#d6c17b", 2);
    } else {
      flower(ctx, -12, -17, 5, kind === "strawberry" ? "#fff4e1" : "#ffe49b");
      flower(ctx, 13, -8, 4, "#ffe8b1");
    }
  }

  if (level === 5) {
    if (kind === "tomato") {
      [[-15, 2], [14, 7], [2, -16]].forEach(([sx, sy]) => {
        ellipse(ctx, sx, sy, 12, 11, color);
        ellipse(ctx, sx - 3, sy - 3, 3, 2, "#ffb18e");
        leaf(ctx, sx, sy - 8, 7, -0.2, "#3f7e45");
        leaf(ctx, sx, sy - 8, 7, -2.9, "#3f7e45");
      });
    } else if (kind === "corn") {
      [-1, 1].forEach(side => {
        ellipse(ctx, side * 10, -3, 8, 21, color, side * 0.25);
        for (let row = 0; row < 6; row++) {
          ellipse(ctx, side * 10 - 2, -18 + row * 5, 1.5, 1.8, "#fff0a2");
          ellipse(ctx, side * 10 + 3, -17 + row * 5, 1.5, 1.8, "#cfa33f");
        }
        leaf(ctx, side * 7, 17, 25, side < 0 ? -2.4 : -0.7, "#77a454");
      });
    } else if (kind === "pumpkin") {
      ellipse(ctx, 0, 10, 31, 23, color);
      [-17, -7, 7, 17].forEach(sx => {
        ctx.beginPath();
        ctx.ellipse(sx * 0.5, 10, 9, 22, 0, -1.4, 1.4);
        ctx.strokeStyle = "#ce742e";
        ctx.lineWidth = 2;
        ctx.stroke();
      });
      line(ctx, [[0, -10], [3, -21], [9, -22]], "#6a8550", 5);
    } else if (kind === "carrot") {
      ctx.beginPath();
      ctx.moveTo(-11, 4);
      ctx.quadraticCurveTo(0, -3, 11, 4);
      ctx.quadraticCurveTo(8, 21, -1, 36);
      ctx.quadraticCurveTo(-8, 23, -11, 4);
      ctx.fillStyle = color;
      ctx.fill();
      line(ctx, [[-7, 11], [1, 13]], "#d57532", 2);
      line(ctx, [[-4, 21], [2, 22]], "#d57532", 2);
    } else if (kind === "garlic") {
      ellipse(ctx, 0, 13, 20, 17, color);
      [-10, 0, 10].forEach(sx => ellipse(ctx, sx, 14, 7, 15, sx ? "#e4dcc8" : "#fff5df"));
      line(ctx, [[0, -5], [0, 3]], "#c3b99d", 6);
      line(ctx, [[-5, 29], [-8, 34]], "#c0ad83", 1.5);
      line(ctx, [[3, 29], [6, 34]], "#c0ad83", 1.5);
    } else if (kind === "turnip") {
      ellipse(ctx, 0, 13, 21, 19, "#f1e8da");
      ctx.beginPath();
      ctx.ellipse(0, 10, 21, 15, 0, Math.PI, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      line(ctx, [[0, 29], [-3, 38]], "#ded5bf", 3);
    } else if (kind === "pea") {
      [-1, 1].forEach(side => {
        ctx.save();
        ctx.translate(side * 14, 0);
        ctx.rotate(side * 0.35);
        ellipse(ctx, 0, 0, 8, 23, color);
        [-12, 0, 12].forEach(sy => ellipse(ctx, 0, sy, 4.5, 5, "#b5d984"));
        ctx.restore();
      });
    } else if (kind === "lettuce") {
      ellipse(ctx, 0, 3, 22, 22, color);
      for (let i = 0; i < 5; i++) {
        const angle = i * Math.PI * 2 / 5;
        ellipse(ctx, Math.cos(angle) * 8, 3 + Math.sin(angle) * 8, 11, 14, "#acd777", angle);
      }
      ellipse(ctx, 0, 1, 10, 12, "#c4e48e");
    } else if (kind === "kale") {
      for (let i = -2; i <= 2; i++) line(ctx, [[0, 20], [i * 8, -12]], "#b1ce87", 1.5);
    } else if (kind === "strawberry") {
      [-1, 1].forEach(side => {
        const sx = side * 13, sy = side < 0 ? 7 : -7;
        heart(ctx, sx, sy, 11, color);
        leaf(ctx, sx, sy - 8, 8, -0.2, "#488949");
        leaf(ctx, sx, sy - 8, 8, -2.8, "#488949");
        [[-4, -1], [4, 0], [0, 5]].forEach(([dx, dy]) => ellipse(ctx, sx + dx, sy + dy, 1, 1.5, "#f9d48a"));
      });
    } else if (kind === "chilli") {
      [-1, 1].forEach(side => {
        ctx.save();
        ctx.translate(side * 12, -7);
        ctx.rotate(side * 0.2);
        ctx.beginPath();
        ctx.moveTo(-6, 0);
        ctx.bezierCurveTo(-14, 17, 1, 31, 13, 27);
        ctx.bezierCurveTo(1, 19, 10, 7, 5, 0);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        line(ctx, [[0, 1], [1, -7], [6, -10]], "#477e43", 3);
        ctx.restore();
      });
    }
  }
  ctx.restore();
}

function drawCan(ctx, x, y, scale, tilt = 0, active = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(scale, scale);
  ctx.strokeStyle = "#d7e8ce";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(17, -11, 15, 16, 0, -1.7, 1.7);
  ctx.stroke();
  rounded(ctx, -19, -23, 36, 36, 7);
  ctx.fillStyle = active ? "#a2d8cd" : "#82b8ae";
  ctx.fill();
  line(ctx, [[-18, -7], [-43, -22], [-47, -17]], "#a2d8cd", 9);
  ellipse(ctx, -47, -20, 4, 9, "#d5e9d5", -0.6);
  ellipse(ctx, -1, -22, 12, 4, "#456f68");
  line(ctx, [[-8, -29], [9, -29]], "#d7e8ce", 4);
  line(ctx, [[-10, 4], [8, 4]], "#679b92", 2);
  ctx.restore();
}

function drawBee(ctx, x, y, scale, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ellipse(ctx, -3, -6, 5, 3 + Math.abs(Math.sin(time * 35)) * 3, "#f3f5d9", -0.5);
  ellipse(ctx, 4, -6, 5, 3 + Math.abs(Math.cos(time * 35)) * 3, "#e5eddf", 0.5);
  ellipse(ctx, 0, 0, 9, 5.5, "#f4cb57");
  line(ctx, [[-2, -4], [-2, 4]], "#66503c", 2.5);
  line(ctx, [[3, -4], [3, 4]], "#66503c", 2.5);
  ellipse(ctx, 8, -1, 3, 3, "#594b3b");
  ctx.restore();
}

function drawBug(ctx, x, y) {
  for (let i = -1; i <= 1; i++) {
    line(ctx, [[x - 3, y + i * 4], [x - 8, y + i * 6]], "#483a32", 1.5);
    line(ctx, [[x + 3, y + i * 4], [x + 8, y + i * 6]], "#483a32", 1.5);
  }
  ellipse(ctx, x, y, 5, 7, "#bc6651");
  line(ctx, [[x, y - 5], [x, y + 5]], "#633f36", 1.5);
}

function drawToolIcon(canvas, tool) {
  const ctx = canvas.getContext("2d");
  ctx.translate(14, 14);
  const kind = toolKind(tool);
  if (kind === "can") drawCan(ctx, 4, 4, 0.32, -0.1);
  else if (kind === "seed") {
    rounded(ctx, -8, -10, 16, 21, 3);
    ctx.fillStyle = "#d7b47b";
    ctx.fill();
    leaf(ctx, -2, 5, 10, -0.8, "#517d45");
  } else if (kind === "hoe") {
    line(ctx, [[-8, 11], [7, -9]], "#cfaa73", 4);
    line(ctx, [[0, -10], [11, -4]], "#9cb9b2", 6);
  } else if (kind === "harvest") {
    rounded(ctx, -10, -3, 20, 14, 3);
    ctx.fillStyle = "#c39360";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -3, 8, Math.PI, 0);
    ctx.strokeStyle = "#e0bd84";
    ctx.lineWidth = 2;
    ctx.stroke();
    line(ctx, [[-7, 2], [7, 2]], "#8c6945", 1);
    line(ctx, [[-6, 6], [6, 6]], "#8c6945", 1);
  } else if (kind === "pest") {
    line(ctx, [[-8, 11], [2, -2]], "#c9a77a", 3);
    ctx.beginPath();
    ctx.ellipse(4, -5, 8, 6, -0.5, 0, Math.PI * 2);
    ctx.fillStyle = "#a5d4c066";
    ctx.fill();
    ctx.strokeStyle = "#b5ceaa";
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (kind === "bees") drawBee(ctx, 0, 2, 1, 0);
  else {
    line(ctx, [[0, -5], [0, 12]], "#c39b6b", 3);
    line(ctx, [[-10, 1], [10, 1]], "#c39b6b", 3);
    ellipse(ctx, 0, -7, 6, 6, "#d8b68a");
    line(ctx, [[-8, -11], [8, -11]], "#8c7952", 3);
  }
}

export { rounded, ellipse, line, leaf, flower, droplet, heart, drawCrop, drawCan, drawBee, drawBug, drawToolIcon };
