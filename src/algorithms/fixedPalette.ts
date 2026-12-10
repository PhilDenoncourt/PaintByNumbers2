import { deltaE2000, rgbToLab } from './colorUtils';

type Color = [number, number, number];

/** Exact CIEDE2000 search. A nearby pixel's answer is only a starting distance. */
export function createSwatchMatcher(palette: Color[]) {
  const maxChroma = palette.map(([, a, b]) => Math.hypot(1.5 * a, b));
  return (lab: Color, seed = 0): number => {
    const [l, a, b] = lab;
    const sourceChroma = Math.hypot(1.5 * a, b);
    let best = seed;
    let distance = deltaE2000(l, a, b, ...palette[seed]);
    for (let i = 0; i < palette.length; i++) {
      if (i === seed) continue;
      const [pl, pa, pb] = palette[i];
      // Upper bounds on the CIEDE2000 scale factors: S_L <= 1 + .015 |Lbar-50|
      // and S_H <= S_C <= 1 + .045 Cbar(max), since a' scales a by at most 1.5.
      const dl = (pl - l) / (1 + 0.015 * Math.abs((l + pl) / 2 - 50));
      const sc = 1 + 0.0225 * (sourceChroma + maxChroma[i]);
      const da = pa - a, db = pb - b;
      // The chroma/hue quadratic form has minimum eigenvalue >= 1 - sqrt(3)/2.
      // Also, dC'^2 + dH'^2 >= da^2 + db^2. Round the bound down to keep ties.
      const lowerBoundSq = dl * dl + 0.13 * (da * da + db * db) / (sc * sc);
      if (lowerBoundSq > distance * distance + 1e-10) continue;
      const d = deltaE2000(l, a, b, pl, pa, pb);
      if (d < distance || (d === distance && i < best)) {
        best = i;
        distance = d;
      }
    }
    return best;
  };
}

export function fixedPaletteQuantize(pixels: Uint8ClampedArray, width: number, height: number,
  fixedPalette: Color[], onProgress?: (percent: number) => void) {
  if (!fixedPalette.length || fixedPalette.length > 256) throw new Error('Expected 1 to 256 fixed swatches');
  const palette = fixedPalette.map((c): Color => [...c]);
  const labPalette = palette.map(c => rgbToLab(...c));
  const nearest = createSwatchMatcher(labPalette);
  const indexMap = new Uint8Array(width * height);
  // Bound worker memory even on a noisy four-megapixel photo. A hash collision
  // evicts a cached answer; the full 24-bit key is checked on every hit.
  const cache = new Int32Array(1 << 18).fill(-1);
  const hints = new Uint8Array(32 ** 3);
  for (let i = 0; i < indexMap.length; i++) {
    const off = 4 * i;
    const r = pixels[off], g = pixels[off + 1], b = pixels[off + 2];
    const key = (r << 16) | (g << 8) | b;
    const slot = Math.imul(key, 0x9e3779b1) >>> 14;
    const cached = cache[slot];
    if (cached !== -1 && (cached >>> 8) === key) {
      indexMap[i] = cached & 255;
    } else {
      const bin = ((r >>> 3) << 10) | ((g >>> 3) << 5) | (b >>> 3);
      const winner = nearest(rgbToLab(r, g, b), hints[bin]);
      hints[bin] = winner;
      cache[slot] = (key << 8) | winner;
      indexMap[i] = winner;
    }
    if ((i & 0x3fff) === 0) onProgress?.(Math.floor(100 * i / indexMap.length));
  }
  onProgress?.(100);
  return { indexMap, palette, labPalette };
}
