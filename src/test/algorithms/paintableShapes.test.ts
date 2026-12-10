import { describe, expect, it } from 'vitest';
import { trimBrushTips } from '../../algorithms/brushCleanup';
import { connectedComponents } from '../../algorithms/connectedComponents';
import { extractAllContours } from '../../algorithms/sharedContours';
import { smoothPhotoTexture } from '../../algorithms/textureSmoothing';
import { calculateLayout } from '../../export/printLayout';
import { pointInPolygon, polygonArea } from '../../utils/geometry';
import { regionAtPoint } from '../../utils/regionAtPoint';
import type { Point } from '../../state/types';

function image(w: number, h: number, value: (x: number, y: number) => number) {
  return Uint8Array.from({ length: w * h }, (_, i) => value(i % w, Math.floor(i / w)));
}
function rgba(values: Uint8Array) {
  return Uint8ClampedArray.from({ length: 4 * values.length }, (_, i) => i % 4 === 3 ? 255 : values[i >> 2]);
}
function trace(w: number, h: number, colors: Uint8Array, smoothing: number) {
  const { regions, labelMap } = connectedComponents(colors, w, h);
  const contours = extractAllContours(labelMap, regions, w, h, smoothing);
  return { regions, labelMap, contours, width: w, height: h, labels: [], palette: [] };
}
function sharpTurns(ring: Point[]) {
  return ring.filter((p, i) => {
    const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length];
    const ax = p.x - a.x, ay = p.y - a.y, bx = b.x - p.x, by = b.y - p.y;
    return ax * bx + ay * by < Math.cos(Math.PI / 4) * Math.hypot(ax, ay) * Math.hypot(bx, by);
  }).length;
}

describe('shared paint boundaries', () => {
  it('fits both sides of a curved island identically and removes staircase turns', () => {
    const grid = image(64, 64, (x, y) => Number((x - 32) ** 2 + (y - 32) ** 2 < 21 ** 2));
    const raw = trace(64, 64, grid, 0);
    const fitted = trace(64, 64, grid, 1.5);
    const island = fitted.contours[1].outerRing;
    const key = (p: Point) => p.x + ',' + p.y;
    expect(island.map(key).sort()).toEqual(fitted.contours[0].holes[0].map(key).sort());
    expect(sharpTurns(island)).toBeLessThan(sharpTurns(raw.contours[1].outerRing) / 3);
    expect(Math.abs(polygonArea(island) / polygonArea(raw.contours[1].outerRing) - 1)).toBeLessThan(0.02);
    let changedPicks = 0;
    for (let y = 5.3; y < 60; y += 0.5) {
      for (let x = 5.2; x < 60; x += 0.5) {
        const visibleId = pointInPolygon(x, y, island) ? fitted.regions[1].id : fitted.regions[0].id;
        expect(regionAtPoint(fitted, x, y)).toBe(visibleId);
        if (visibleId !== fitted.labelMap[Math.floor(y) * 64 + Math.floor(x)]) changedPicks++;
      }
    }
    expect(changedPicks).toBeGreaterThan(0);
  });

  it('keeps the frame, substantial corners and a three-color junction fixed', () => {
    const colors = image(26, 20, (x, y) => x < 12 ? 0 : y < 8 ? 1 : 2);
    const { contours } = trace(26, 20, colors, 5);
    for (const contour of contours) expect(contour.outerRing).toContainEqual({ x: 12, y: 8 });
    expect(contours[1].outerRing).toContainEqual({ x: 26, y: 0 });
    expect(contours.reduce((sum, c) => sum + polygonArea(c.outerRing), 0)).toBe(520);
  });

  it('tiles the entire sheet even at four-way junctions, thin necks and nested holes', () => {
    let seed = 7481;
    const colors = image(30, 24, (x, y) => {
      seed = Math.imul(seed, 1664525) + 1013904223 | 0;
      if (x >= 8 && x <= 18 && y >= 6 && y <= 16) return x === 12 && y === 10 ? 2 : 1;
      return (seed >>> 29) % 3;
    });
    const { contours, regions } = trace(30, 24, colors, 5);
    expect(contours).toHaveLength(regions.length);
    const areas = contours.map(c => polygonArea(c.outerRing) - c.holes.reduce((s, h) => s + polygonArea(h), 0));
    expect(Math.min(...areas)).toBeGreaterThan(0);
    expect(areas.reduce((s, a) => s + a, 0)).toBeCloseTo(720, 5);
    for (let y = 0.37; y < 24; y++) {
      for (let x = 0.27; x < 30; x++) {
        expect(contours.filter(c => pointInPolygon(x, y, c.outerRing) &&
          !c.holes.some(h => pointInPolygon(x, y, h)))).toHaveLength(1);
      }
    }
  });
});

describe('brush-scale cleanup', () => {
  const shapes = image(38, 23, (x, y) => Number(
    ((x > 3 && x < 14 || x > 24 && x < 35) && y > 4 && y < 17) ||
    (x >= 14 && x <= 24 && y === 12) || (x >= 14 && x < 23 && y === 7)));
  it('trims a weak tip but keeps a thin bridge and both brush-sized interiors', () => {
    const labels = Int32Array.from(shapes);
    expect(trimBrushTips(labels, 38, 23, rgba(shapes), 5)).toBe(true);
    expect(labels[7 * 38 + 21]).toBe(0);
    for (let x = 8; x < 32; x++) expect(labels[12 * 38 + x]).toBe(1);
  });
  it('preserves a high-contrast tip and honors the off setting', () => {
    const labels = Int32Array.from(shapes);
    const source = rgba(shapes.map(n => n * 200));
    trimBrushTips(labels, 38, 23, source, 5);
    expect(labels).toEqual(Int32Array.from(shapes));
    expect(trimBrushTips(labels, 38, 23, rgba(shapes), 0)).toBe(false);
  });
  it('uses the finished page and legend when converting millimeters to pixels', () => {
    const a4 = calculateLayout(1000, 2000, 12, 'a4').scale;
    expect(1 / a4).toBeCloseTo(2000 / (297 - 20 - 12 - 3 * 7 - 5));
    expect(1 / calculateLayout(1000, 2000, 12, 'a3').scale).toBeLessThan(1 / a4);
  });
});

it('softens fine texture on each side of a strong edge without modifying the source', () => {
  const data = rgba(image(16, 12, (x, y) => (x < 8 ? 45 : 210) + 12 * ((x + y) % 2)));
  const original = data.slice();
  const result = smoothPhotoTexture(data, 16, 12);
  expect(data).toEqual(original);
  const i = 4 * (6 * 16 + 6);
  expect(Math.abs(result[i] - result[i + 4])).toBeLessThan(6);
  expect(result[i + 8] - result[i + 4]).toBeGreaterThan(150);
  expect(result[i + 3]).toBe(255);
});
