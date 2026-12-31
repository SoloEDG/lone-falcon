// The ground shader samples this square in metres, from (-20,-20) to (20,20).
// Keep moving characters and the removable recorder out of the static mask.
export const groundSpan = 40;

export function bakeGround(layout, size, span = groundSpan) {
  const mask = new Uint8Array(size * size).fill(255);
  const scale = size / span;
  const world = (i) => (i + 0.5 - size / 2) / scale;
  const yard = span !== groundSpan;
  const footprints = yard
    ? layout
    : [
        ...layout,
        [-5, 7, 5, 0.5],
        [5, 7, 5, 3],
        [9, 1, 0.73, 0.74],
        ...[-4.39, -1.48, 1.48, 4.39].map((x) => [x, -7.64, 0.42, 0.42]),
        [11.65, 0.8, 0.8, 5.15],
        [11.28, 2.36, 0.6, 1.3],
        [8.9, -2.62, 0.7, 0.7],
      ];
  // Only visit texels near each footprint. Overlapping walls share the darkest contact.
  for (const [x, z, w, d] of footprints) {
    const left = Math.max(0, Math.floor((x - w / 2 - 2.5) * scale + size / 2));
    const top = Math.max(0, Math.floor((z - d / 2 - 2.5) * scale + size / 2));
    for (let j = top; j < size && world(j) < z + d / 2 + 2.5; j++) {
      const dz = Math.abs(world(j) - z) - d / 2;
      for (let i = left; i < size && world(i) < x + w / 2 + 2.5; i++) {
        const dist = Math.max(0, Math.abs(world(i) - x) - w / 2, dz);
        const light = 1 - 0.46 * Math.exp(-dist * 7) - 0.25 * Math.exp(-dist * 1.45);
        const k = j * size + i;
        mask[k] = Math.min(mask[k], Math.round(light * 255));
      }
    }
  }
  // Gradual falloff under the two roofs.
  for (let j = 0; j < size; j++) {
    const z = world(j);
    for (let i = 0; i < size; i++) {
      const x = world(i);
      if (yard) {
        if (Math.abs(x) < 7 && z < -23 && z > -36.5)
          mask[j * size + i] *= 1 - Math.min(0.5, (-z - 23) * 0.14);
        continue;
      }
      if (Math.abs(x) < 4.2 && z < -7.5 && z > -17)
        mask[j * size + i] *= 1 - Math.min(0.35, (-z - 7.5) * 0.12);
      if (x > 7.5 && x < 12.5 && Math.abs(z) < 4)
        mask[j * size + i] *= 1 - Math.min(0.39, (x - 7.5) * 0.14);
    }
  }
  return mask;
}
