import type { RegionInfo } from '../state/types';
import { deltaE2000, rgbToLab } from './colorUtils';
import { connectedComponents } from './connectedComponents';
import { createSwatchMatcher } from './fixedPalette';

type Lab = [number, number, number];
type ColoredRegion = {
  region: RegionInfo;
  mean: Lab;
  neighbors: Map<number, number>;
  closest: number;
  distance: number;
  color: number;
};

/** Fit paintable regions to the source photo, then resolve near ties along weak edges. */
export function matchRegionColors(labelMap: Int32Array, regions: RegionInfo[], width: number,
  height: number, pixels: Uint8ClampedArray, palette: Lab[]) {
  const nodes: ColoredRegion[] = regions.map(region => ({
    region, mean: [0, 0, 0], neighbors: new Map(), closest: region.colorIndex,
    distance: 0, color: region.colorIndex,
  }));
  const byId = new Map(nodes.map(n => [n.region.id, n]));

  function recordBoundary(i: number, j: number, a: ColoredRegion) {
    if (labelMap[i] === labelMap[j]) return;
    const b = byId.get(labelMap[j])!;
    const dr = pixels[4 * i] - pixels[4 * j];
    const dg = pixels[4 * i + 1] - pixels[4 * j + 1];
    const db = pixels[4 * i + 2] - pixels[4 * j + 2];
    const contrastSq = dr * dr + dg * dg + db * db;
    // Count weak shared edges in pixel lengths. Strong and alpha edges get no vote.
    const weight = contrastSq < 48 ** 2 && pixels[4 * i + 3] === pixels[4 * j + 3]
      ? 1 / (1 + contrastSq / 24 ** 2) : 0;
    a.neighbors.set(b.region.id, (a.neighbors.get(b.region.id) ?? 0) + weight);
    b.neighbors.set(a.region.id, (b.neighbors.get(a.region.id) ?? 0) + weight);
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const n = byId.get(labelMap[i])!;
      const lab = rgbToLab(pixels[4 * i], pixels[4 * i + 1], pixels[4 * i + 2]);
      for (let c = 0; c < 3; c++) n.mean[c] += lab[c];
      if (x + 1 < width) recordBoundary(i, i + 1, n);
      if (y + 1 < height) recordBoundary(i, i + width, n);
    }
  }
  const nearest = createSwatchMatcher(palette);
  for (const n of nodes) {
    for (let c = 0; c < 3; c++) n.mean[c] /= n.region.pixelCount;
    n.closest = nearest(n.mean, n.color);
    n.distance = deltaE2000(...n.mean, ...palette[n.closest]);
    n.color = n.closest;
  }

  // Prefer a neighbor only within two delta-E of the closest source match.
  // Normalize shared length by area so a small fleck is easier to absorb than
  // a broad highlight. Nearly exact swatches, including flat artwork, stay put.
  const ordered = [...nodes].sort((a, b) => a.region.pixelCount - b.region.pixelCount || a.region.id - b.region.id);
  const weights = new Map<number, number>();
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (const n of ordered) {
      if (n.distance <= 1) continue;
      weights.clear();
      for (const [id, length] of n.neighbors) {
        if (length <= 0) continue;
        const color = byId.get(id)!.color;
        weights.set(color, (weights.get(color) ?? 0) + length);
      }
      let winner = n.closest;
      const reward = 14 / n.region.pixelCount;
      let score = n.distance - reward * (weights.get(winner) ?? 0);
      for (const [color, length] of weights) {
        const distance = deltaE2000(...n.mean, ...palette[color]);
        const cost = distance - reward * length;
        if (distance <= n.distance + 2 && cost < score) {
          score = cost;
          winner = color;
        }
      }
      if (winner !== n.color) changed = true;
      n.color = winner;
    }
    if (!changed) break;
  }

  // Give touching regions of the same paint one outline and one number.
  const needsJoining = nodes.some(n => {
    for (const id of n.neighbors.keys()) if (byId.get(id)!.color === n.color) return true;
    return false;
  });
  if (needsJoining) {
    const colors = new Uint8Array(labelMap.length);
    for (let i = 0; i < colors.length; i++) colors[i] = byId.get(labelMap[i])!.color;
    return connectedComponents(colors, width, height);
  }
  return { labelMap, regions: nodes.map(n => ({ ...n.region, colorIndex: n.color })) };
}
