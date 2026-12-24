export function buildObservatory({ box, drum, ring, label, simple }) {
  const D = Math.PI / 180;
  const H = {
    navy: 0x101c2b, abyss: 0x0f1926, slate: 0x26374b, mid: 0x455970,
    steel: 0x6c8299, ti: 0x9ab0c6, ceramic: 0xe3ebf3, pearl: 0xf2f7fc,
    glass: 0x2d78b8, blue: 0x439ce0, azure: 0x5eb8f2, cyan: 0x5cdbff,
    glow: 0x7ce8ff, white: 0xdff6ff, ice: 0xaeeeff,
  };

  const pBox = (r, a, z, w, h, d, hex, lit = false) =>
    box(r * Math.cos(a), r * Math.sin(a), z, w, h, d, hex, a - Math.PI / 2, lit);
  const segBox = (x1, y1, x2, y2, z, t, d, hex, lit = false) =>
    box((x1 + x2) / 2, (y1 + y2) / 2, z, Math.hypot(x2 - x1, y2 - y1), t, d, hex, Math.atan2(y2 - y1, x2 - x1), lit);

  const arcGallery = (r, a0Deg, a1Deg, n, zB, h, glassHex, crownHex, visor = true) => {
    const a0 = a0Deg * D, step = (a1Deg - a0Deg) * D / n;
    const w = 2 * r * Math.sin(step / 2) * 1.05;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i + 0.5) * step;
      pBox(r, a, zB + 0.9, w, h, 1.8, H.slate);
      pBox(r + 0.6, a, zB + 2.3, w * 0.98, h * 0.48, 1.0, glassHex, true);
      pBox(r - h * 0.14, a, zB + 1.9, w * 1.01, h * 0.24, 1.3, H.ceramic);
      if (simple) continue;
      if (visor) {
        pBox(r + h * 0.35, a, zB + 3.25, w * 1.01, h * 0.18, 0.9, H.ti);
        pBox(r + h * 0.36, a, zB + 3.85, w * 0.94, h * 0.08, 0.45, crownHex, true);
      }
      pBox(r + 0.4, a0 + i * step, zB + 2.55, 1.1, h * 0.72, 1.5, H.steel);
    }
  };

  const constellation = (stars, links) => {
    if (simple) return;
    for (const [i, j] of links) segBox(stars[i][0], stars[i][1], stars[j][0], stars[j][1], 2.95, 0.72, 0.4, H.cyan, true);
    for (const [x, y, sz] of stars) box(x, y, 3.18, sz, sz, 0.55, sz > 2.3 ? H.white : H.ice, Math.PI / 4, true);
  };

  const researchPod = (x, y, rad, h) => {
    drum(x, y, 2.2 + h * 0.5, rad, h, H.ceramic);
    drum(x, y, 2.2 + h + 1.4, rad * 0.74, 3.4, H.pearl);
    if (!simple) drum(x, y, 2.2 + h + 3.3, rad * 0.35, 1.1, H.glow, true);
    ring(x, y, 2.2 + h * 0.58, rad * 0.94, rad * 1.18, H.ceramic);
    ring(x, y, 2.2 + h + 3.2, rad * 0.64, rad * 0.74, H.cyan, true);
  };

  const refractor = (r, aDeg, rad, depth) => {
    const a = aDeg * D, x = r * Math.cos(a), y = r * Math.sin(a);
    drum(x, y, 2.3 + depth * 0.5, rad, depth, H.ceramic);
    drum(x, y, 2.3 + depth + 0.5, rad * 0.54, 1.1, H.blue, true);
    ring(x, y, 2.3 + depth * 0.62, rad * 0.92, rad * 1.2, H.slate);
    ring(x, y, 2.3 + depth + 0.45, rad * 0.6, rad * 0.74, H.glow, true);
  };

  // Concentric astrolabe rings & velvet midnight-navy sky chart bands
  const baseRings = [
    [2.65, 134, 184, H.navy], [2.65, 211, 255, H.abyss], [3.2, 66, 71, H.ti],
    [3.8, 71, 73.2, H.glow, true], [2.85, 76, 86, H.slate], [3.4, 98, 104, H.ceramic],
    [3.5, 178, 184, H.ti], [4.2, 184, 185.6, H.cyan, true], [3.6, 294, 304, H.ceramic],
    [4.4, 304, 307, H.glow, true],
  ];
  const fineRings = [
    [4.0, 104, 105.6, H.white, true], [3.2, 150, 158, H.mid],
    [3.1, 234, 242, H.slate], [3.0, 308, 313, H.mid],
  ];
  for (const [z, ri, ro, hex, lit = false] of baseRings) ring(0, 0, z, ri, ro, hex, lit);
  if (!simple) for (const [z, ri, ro, hex, lit = false] of fineRings) ring(0, 0, z, ri, ro, hex, lit);

  // Sweeping stepped panoramic blue viewing galleries (focus lower half) + upper crown
  for (const spec of [
    [266, -156, -116, 9, 2.2, 22, H.glass, H.glow, true],
    [266, -64, -24, 9, 2.2, 22, H.glass, H.glow, true],
    [200, -164, -96, 12, 2.1, 22, H.blue, H.white, true],
    [200, -84, -16, 12, 2.1, 22, H.blue, H.white, true],
    [124, -168, -12, 16, 2.0, 20, H.azure, H.glow, true],
    [258, 28, 78, 7, 2.1, 18, H.glass, H.cyan, false],
    [258, 102, 152, 7, 2.1, 18, H.glass, H.cyan, false],
  ]) arcGallery(...spec);

  // Brushed radial buttress ribs & outer celestial azimuth reticle ticks
  for (const deg of [-158, -138, -118, -62, -42, -22, 38, 66, 114, 142]) {
    pBox(138, deg * D, 2.92, 3.2, 108, 1.4, H.steel);
    if (!simple) pBox(138, deg * D, 3.65, 1.2, 98, 0.5, H.ti);
  }
  for (const deg of [-158, -122, -58, -22, 42, 138]) {
    pBox(242, deg * D, 2.9, 3.8, 64, 1.5, H.steel);
    if (!simple) pBox(242, deg * D, 3.8, 1.3, 56, 0.55, H.cyan, true);
  }
  if (!simple) {
    for (let i = 0; i < 36; i++) {
      const m = i % 3 === 0;
      pBox(299, i * 10 * D, 4.65, m ? 1.8 : 0.85, m ? 7.4 : 4.2, 0.55, m ? H.white : H.ti, m);
    }
  }

  // Central south meridian spine & calibration trusses
  pBox(136, -90 * D, 2.9, 18, 124, 1.7, H.slate);
  pBox(136, -90 * D, 4.05, 10, 118, 0.9, H.ceramic);
  pBox(136, -90 * D, 4.65, 1.4, 112, 0.45, H.glow, true);
  if (!simple) pBox(136, -90 * D, 3.55, 22, 24, 1.1, H.ti);
  for (const s of [-1, 1]) {
    segBox(0, -236, s * 82, -218, 5.4, 4.2, 2.0, H.steel);
    segBox(0, -236, s * 32, -196, 4.8, 3.6, 1.8, H.ti);
    segBox(s * 82, -218, s * 112, -184, 4.4, 3.0, 1.4, H.mid);
    box(s * 35, -236, 6.2, 18, 5.6, 2.8, H.ceramic, s * 0.25);
    box(s * 18, -264, 5.2, 6.0, 14, 2.2, H.pearl, s * -0.18);
  }

  // Hero primary optical aperture on the lower approach sightline
  for (const [z, rad, d, hex, lit = false] of [
    [4.5, 36, 4.8, H.slate], [8.4, 28, 5.6, H.ceramic], [11.4, 19.5, 5.2, H.mid],
    [13.2, 13, 3.2, H.abyss], [14.6, 9, 1.2, H.blue, true],
  ]) drum(0, -236, z, rad, d, hex, lit);
  for (const [z, ri, ro, hex, lit = false] of [
    [7.4, 27, 35, H.ceramic], [11.6, 21, 27, H.ti], [13.4, 16.5, 19, H.glow, true], [14.5, 11.5, 15.5, H.slate],
  ]) ring(0, -236, z, ri, ro, hex, lit);
  if (!simple) ring(0, -236, 15.4, 6.2, 7.2, H.white, true);

  // Twin flanking white ceramic research pods, wing observatories, inner domes & upper pods
  for (const s of [-1, 1]) {
    researchPod(s * 82, -218, 19.5, 6.2);
    const wa = (s < 0 ? -138 : -42) * D, wx = 234 * Math.cos(wa), wy = 234 * Math.sin(wa);
    pBox(234, wa, 5.2, 46, 5.0, 1.8, H.ceramic);
    drum(wx, wy, 5.5, 16, 6.0, H.ceramic);
    drum(wx, wy, 9.4, 8.5, 2.6, H.blue, true);
    ring(wx, wy, 5.8, 15, 19.5, H.pearl);
    ring(wx, wy, 9.8, 10.5, 12.2, H.cyan, true);
    if (!simple) {
      segBox(s * 66, -234, s * 98, -202, 5.0, 2.4, 1.4, H.ti);
      segBox(s * 82, -218, s * 82, -242, 4.9, 1.6, 1.0, H.cyan, true);
      segBox(wx, wy, wx - s * 14, wy + 18, 4.6, 2.2, 1.2, H.ti);
    }
    drum(s * 64, -74, 5.1, 9.2, 5.2, H.pearl);
    ring(s * 64, -74, 6.8, 8.8, 11.4, H.ceramic);
    drum(s * 138, 138, 5.2, 10.5, 5.6, H.ceramic);
    ring(s * 138, 138, 7.6, 10, 12, H.cyan, true);
  }

  // Secondary mid refractors, outer interferometer array & upper zenith aperture
  refractor(164, -130, 12.5, 8.0);
  refractor(164, -50, 12.5, 8.0);
  for (const deg of [-152, -134, -46, -28]) {
    const a = deg * D, x = 285 * Math.cos(a), y = 285 * Math.sin(a);
    pBox(278, a, 3.8, 9, 11, 1.8, H.steel);
    pBox(285, a, 4.8, 2.2, 13, 0.7, H.cyan, true);
    drum(x, y, 5.4, 7.2, 5.8, H.ceramic);
    drum(x, y, 8.8, 3.8, 1.3, H.glow, true);
  }
  for (const [z, rad, d, hex, lit = false] of [[5.8, 21, 6.8, H.ceramic], [9.8, 12, 2.6, H.abyss], [11.2, 7.2, 1.0, H.cyan, true]]) {
    drum(0, 180, z, rad, d, hex, lit);
  }
  for (const [z, ri, ro, hex, lit = false] of [[6.0, 20, 26, H.pearl], [9.5, 14, 18, H.ti], [11.2, 9.5, 11.2, H.glow, true]]) {
    ring(0, 180, z, ri, ro, hex, lit);
  }

  // Luminous sky chart constellations & flank micro-stars
  constellation([[-38, -142, 2.5], [-58, -136, 2.0], [-60, -156, 2.6], [-82, -146, 2.1]], [[0, 1], [1, 2], [2, 3]]);
  constellation([[38, -142, 2.5], [58, -136, 2.0], [60, -156, 2.6], [82, -146, 2.1]], [[0, 1], [1, 2], [2, 3]]);
  constellation([[-68, 114, 2.4], [-74, 146, 2.9], [-80, 178, 2.2], [-102, 142, 2.3], [-46, 150, 2.1]], [[0, 1], [1, 2], [3, 1], [1, 4]]);
  constellation([[46, 148, 2.2], [62, 168, 2.7], [78, 142, 2.4], [96, 164, 2.6], [106, 122, 2.1]], [[0, 1], [1, 2], [2, 3], [3, 4]]);
  if (!simple) {
    for (const [x, y] of [[-158, -42], [-146, -68], [-150, -56], [158, -42], [146, -68], [150, -56]]) {
      box(x, y, 3.1, 2.0, 2.0, 0.5, H.ice, Math.PI / 4, true);
    }
  }

  // Observatory labels (science designations only; no entry text)
  for (const args of [
    [0, -150, 5.4, 44, 8.0, 'ASTROMETRY', H.ice],
    [0, -288, 5.8, 40, 7.8, 'DEEP SKY', H.glow],
    [-82, -258, 5.4, 38, 7.2, 'MERIDIAN LAB', H.white],
    [82, -258, 5.4, 40, 7.2, 'SPECTROGRAPH', H.white],
    [-136, -180, 5.6, 38, 7.2, 'PHOTOMETRY', H.ice],
    [0, 140, 5.4, 42, 7.8, 'ZENITH ARRAY', H.ice],
  ]) label(...args, 0);
  box(0, -156, 5.05, 36, 0.8, 0.4, H.cyan, 0, true);
  box(0, -292.8, 5.2, 32, 0.8, 0.4, H.cyan, 0, true);
}
