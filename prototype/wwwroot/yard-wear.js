import * as T from './three.js';

// One repeating, mip-filtered mask for hairline cracks, oil and sand. Use
// separate channels so the road shader can change both colour and gloss.
export function roadWear() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const c = canvas.getContext('2d');
  let seed = 707;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  c.fillStyle = '#000';
  c.fillRect(0, 0, 512, 1024);
  c.globalCompositeOperation = 'lighter';
  function crack(x, y, heading, steps, weight) {
    const line = new Path2D();
    line.moveTo(x, y);
    for (let i = 0; i < steps; i++) {
      const a = heading + (random() - 0.5) * 1.84;
      x += Math.cos(a) * (2 + random() * 7);
      y += Math.sin(a) * (2 + random() * 7);
      if (y < 2 || y > 1022) break;
      line.lineTo(x, y);
      if (weight > 0.9 && random() < 0.115)
        crack(x, y, a + (random() > 0.5 ? 0.89 : -0.89), 9, 0.55);
    }
    c.strokeStyle = 'rgba(255,0,0,.2)';
    c.lineWidth = 4 * weight;
    c.stroke(line);
    c.strokeStyle = 'rgba(255,0,0,.78)';
    c.lineWidth = weight;
    c.stroke(line);
  }
  for (let i = 0; i < 12; i++)
    crack(
      34 + random() * 427,
      64 + random() * 882,
      random() * 6.28,
      12 + random() * 49,
      0.7 + 0.93 * random(),
    );
  for (let i = 0; i < 34; i++) {
    const sand = i >= 12;
    const x = sand ? (random() > 0.5 ? 49 : 463) + random() * 56 - 28 : 126 + random() * 260;
    const y = 85 + random() * 854;
    c.fillStyle = sand ? 'rgba(0,0,245,.15)' : 'rgba(0,255,0,.13)';
    for (let j = 0; j < 23; j++) {
      const r = 0.6 + 13 * random() ** 2;
      c.beginPath();
      c.ellipse(
        x + random() * 36 - 18,
        y + random() * 79 - 40,
        r,
        r * (sand ? 2.7 : 1.2),
        -0.32,
        0,
        2 * Math.PI,
      );
      c.fill();
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 2;
  return map;
}
