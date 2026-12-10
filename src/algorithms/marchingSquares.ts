import type { ContourData, RegionInfo } from '../state/types';
import { extractAllContours } from './sharedContours';

// Keep the original contour entry points for callers tracing one region or a subset.
export { extractAllContours };

export function extractContour(labelMap: Int32Array, region: RegionInfo, width: number,
  height: number, epsilon: number, smoothingPasses = 0): ContourData {
  return extractAllContours(labelMap, [region], width, height, epsilon, smoothingPasses)[0] ??
    { regionId: region.id, colorIndex: region.colorIndex, outerRing: [], holes: [] };
}
