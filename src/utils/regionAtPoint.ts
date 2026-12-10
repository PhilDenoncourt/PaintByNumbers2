import type { ContourData, PipelineResult } from '../state/types';
import { pointInPolygon } from './geometry';

const byRegion = new WeakMap<ContourData[], Map<number, ContourData>>();

/** The label grid is a fast first guess. Use the displayed border for close calls. */
export function regionAtPoint(result: PipelineResult, x: number, y: number): number | null {
  if (x < 0 || y < 0 || x >= result.width || y >= result.height) return null;
  const guess = result.labelMap[Math.floor(y) * result.width + Math.floor(x)];
  let index = byRegion.get(result.contours);
  if (!index) {
    index = new Map(result.contours.map(c => [c.regionId, c]));
    byRegion.set(result.contours, index);
  }
  const contains = (c: ContourData) => pointInPolygon(x, y, c.outerRing) &&
    !c.holes.some(hole => pointInPolygon(x, y, hole));
  const candidate = index.get(guess);
  if (candidate && contains(candidate)) return guess;
  // New outlines move at most the smoothing slider's 5 px. The same padding
  // also covers the simplification tolerance of saved templates.
  for (const { id, boundingBox: b } of result.regions) {
    if (id === guess || x < b.x - 5 || y < b.y - 5 || x > b.x + b.w + 5 || y > b.y + b.h + 5) continue;
    const c = index.get(id);
    if (c && contains(c)) return id;
  }
  return guess >= 0 ? guess : null;
}
