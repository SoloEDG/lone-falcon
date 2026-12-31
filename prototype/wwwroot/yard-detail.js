// Non-blocking trim follows the existing cargo and vehicle footprints.
export function dressYard(
  { part, post, wire, metal, ink, green, cream, orange = 0xb65c33, half, pi },
  plan,
) {
  // Vehicle trim stays within the existing silhouette.

  for (const s of [-1, 1]) {
    const x = 6 + s * 1.534;
    for (const j of [-1.91, 1.89]) {
      const xx = 6 + s * 1.61;
      post(null, 0x393c38, xx, 0.57, 36 + j, 0.32, 0.028, half);
      post(null, 0x777665, xx + s * 0.019, 0.57, 36 + j, 0.246, 0.036, half);
      post(null, 0x262927, xx + s * 0.04, 0.57, 36 + j, 0.129, 0.041, half);
      for (let k = 0; k < 7; k++) {
        const a = (2 * pi * k) / 7;
        post(
          null,
          0x232823,
          xx + s * 0.043,
          0.57 + 0.19 * Math.sin(a),
          36 + j + 0.19 * Math.cos(a),
          0.033,
          0.04,
          half,
        );
      }
      part(metal, 0x3e4949, x, 1.208, 36 + j, 0.15, 0.12, 1.43);
      for (const dx of [-1, 1])
        part(null, ink, x, 1.038, 36 + j + dx * 0.68, 0.156, 0.12, 0.39, 0, 0, -dx * 0.85);
    }
    for (const dz of [-3.07, -2.44, -0.05, 0.86, 2.77])
      part(metal, 0x485856, x, 1.985, 36 + dz, 0.07, 1.18, 0.052);
    part(metal, ink, x, 2.63, 34.94, 0.074, 0.064, 4.14);
    part(metal, 0xa8a486, x, 1.45, 34.94, 0.079, 0.12, 4.14);
    part(metal, 0x303931, x, 0.835, 35.85, 0.073, 0.25, 2.2);
    for (const dx of [-0.71, -0.2, 0.3, 0.8])
      part(metal, 0x837f68, x, 0.838, 35.7 + dx, 0.108, 0.218, 0.034);
    part(null, 0xffb147, x, 1.456, 33.18, 0.086, 0.062, 0.24);
    part(null, 0xcc742c, x, 1.461, 36.45, 0.086, 0.062, 0.22);
    for (const dx of [-0.57, 0.33]) {
      part(null, 0x303b3a, x, 2.06, 37.78 + dx, 0.14, 0.975, 0.82);
      part(null, 0x678497, x, 2.1, 37.78 + dx, 0.154, 0.764, 0.728);
      part(metal, cream, x, 1.54, 37.75 + dx, 0.08, 0.046, 0.21);
    }
    for (let j = 0; j < 8; j++)
      part(null, 0x434845, x, 1.722 + j * 0.071, 33.31, 0.117, 0.037, 0.39);
    part(metal, 0x718176, x, 2.72, 34.94, 0.045, 0.052, 4.04);
    for (let k = 0; k < 5; k++) post(metal, 0x647174, x, 2.67, 33.07 + k * 0.91, 0.024, 0.22);
    for (const j of [-0.8, 0, 0.8]) part(null, 0x1b2425, x, 2.37, 34.75 + j, 0.112, 0.073, 0.161);
  }
  // Visual lead-in from the west roofs. Catenary and low roof silhouettes.
  for (const z of [19, -9]) {
    wire([z < 0 ? -15.9 : -13.72, 7.8, z], [14.32, 10.52, z - 9], 2.31);
    wire([z < 0 ? -15.9 : -13.72, 7.45, z], [14.32, 10.54, z - 9], 2.92);
    post(metal, 0x4d4841, z < 0 ? -15.9 : -13.72, 6.2, z, 0.068, 3.45);
  }
  for (const [x, z, y] of [
    [-18, 22, 6.3],
    [-12, 10, 3.6],
    [-20, -12, 6.7],
    [19, -29, 5.9],
  ]) {
    for (let k = 0; k < 3; k++) {
      const xx = x + 1.2 + k * 0.68;
      part(metal, 0xaeb19e, xx, y + 0.64, z + 1, 0.64, 1.05, 0.75);
      for (let j = 0; j < 5; j++)
        part(null, 0x404a44, xx, y + 0.45 + j * 0.11, z + 1.39, 0.48, 0.045, 0.036);
    }
  }
  for (const x of [-6, 7]) {
    for (const dx of [-2.28, 2.28])
      for (let j = 0; j < 3; j++)
        part(null, 0x534a3c, x + dx, 0.25 + j * 0.34, 27.51, 0.075, 0.075, 0.022);
    for (let i = 0; i < 2; i++)
      post(metal, 0x4b4b3c, x - 1.86 + i * 3.72, 1.2, 27, 0.04, 0.38, half);
  }
  for (const x of [-3.78, 3.78]) {
    part(metal, 0x534335, x, 6.54, -23.36, 0.176, 3.2, 0.157);
    post(metal, ink, x, 7.6, -23.45, 0.043, 2.75);
    part(null, orange, x + 0.48, 8.63, -23.45, 1.04, 0.63, 0.05);
  }
  for (const x of [-6, 6]) {
    for (const dz of [0, 3, 6, 9]) part(metal, ink, x, 5.2, -25.35 - dz, 0.1, 0.2, 3);
  }
  // Bay lighting rails and exposed triangular roof trusses.
  for (const z of [-25.5, -32.3, -35.6]) {
    part(metal, 0x445852, 0, 4.61, z, 13.3, 0.17, 0.18);
    for (let j = -7; j <= 7; j++)
      part(metal, 0x65807a, 0.86 * j, 5.09, z, 0.095, 1.43, 0.12, 0, j % 2 ? 0.733 : -0.733);
  }
  for (const s of [-1, 1]) {
    for (const j of [0, 1, 2]) {
      const x = s * 6.52;
      const y = 3.14 + j * 0.194;
      post(metal, j === 1 ? green : 0xa18a67, x, y, -30, 0.056, 12.29, 0, half);
      post(
        metal,
        j === 1 ? green : 0xa18a67,
        s > 0 ? 4.4 : -6.2,
        y,
        -36.0,
        0.056,
        s > 0 ? 4 : 1.21,
        half,
      );
    }
  }
  for (const x of [-1.96, 2.27, 6.02]) {
    part(metal, 0x5f7368, x, 2.5, -36.11, 0.15, 5, 0.12);
  }
  part(metal, 0x85633f, 0, 4.26, -36.12, 13.6, 0.12, 0.19);
  for (let k = 0; k < 10; k++)
    part(metal, 0x526765, 4.17, 2.12 + 0.13 * k, -36.07, 2.42, 0.073, 0.22);
  part(metal, cream, 4.17, 2.75, -36.12, 2.56, 1.48, 0.12);
  for (let j = 0; j < 12; j++)
    part(null, 0x665539, -1.65 + j * 0.31, 1.52, -36.13, 0.132, 0.18, 0.075, 0, -0.5);
}
