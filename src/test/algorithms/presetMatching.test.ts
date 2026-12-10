import { describe, expect, it } from 'vitest';
import { connectedComponents } from '../../algorithms/connectedComponents';
import { deltaE2000, rgbToLab } from '../../algorithms/colorUtils';
import { fixedPaletteQuantize } from '../../algorithms/fixedPalette';
import { matchRegionColors } from '../../algorithms/regionColors';
import { allPresetPalettes } from '../../data/paletteRegistry';

type Color = [number, number, number];
const gray = (level: number): Color => [level, level, level];
const rgba = (colors: Color[]) => new Uint8ClampedArray(colors.flatMap(c => [...c, 255]));

describe('full-precision fixed swatches', () => {
  it('distinguishes RGB values in the same old lookup cell and retains custom palette order', () => {
    const p: Color[] = [[166, 120, 97], [163, 121, 97]];
    expect([...fixedPaletteQuantize(rgba([p[0], p[1], p[0]]), 3, 1, p).indexMap]).toEqual([0, 1, 0]);
  });

  it('agrees with an exhaustive CIEDE2000 search for every shipped set', () => {
    let state = 203;
    const byte = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state >>> 24; };
    const colors: Color[] = [[31, 18, 12], [81, 47, 31], [140, 94, 67], [226, 188, 158],
      [10, 9, 63], [201, 201, 202], ...Array.from({ length: 160 }, (): Color => [byte(), byte(), byte()])];
    for (const preset of allPresetPalettes) {
      const swatches = preset.colors.map(c => c.rgb);
      const inputs = [...colors, ...swatches, ...colors];
      const result = fixedPaletteQuantize(rgba(inputs), inputs.length, 1, swatches);
      const expected = inputs.map(rgb => {
        const pixel = rgbToLab(...rgb);
        const distances = result.labPalette.map(lab => deltaE2000(...pixel, ...lab));
        return distances.indexOf(Math.min(...distances));
      });
      expect([...result.indexMap], preset.label).toEqual(expected);
      expect(result.palette).toEqual(swatches);
    }
  });

  it('uses the first tied index and can return index 255 for white', () => {
    const palette = Array.from({ length: 256 }, (_, i) => gray(i));
    palette[13] = gray(12);
    const inputs = [gray(12), gray(255), gray(255), gray(12)];
    expect([...fixedPaletteQuantize(rgba(inputs), 4, 1, palette).indexMap]).toEqual([12, 255, 255, 12]);
  });
});

describe('matching finished regions', () => {
  const palette = [gray(100), gray(125)].map(c => rgbToLab(...c));
  // A one-pixel vertical strip between two wider patches of the second swatch.
  function stripe(middle: number, border: number) {
    const width = 31, height = 8;
    const indices = Uint8Array.from({ length: width * height }, (_, i) => Number(i % width !== 15));
    const pixels = rgba(Array.from(indices, (_, i) => {
      const distance = Math.abs(i % width - 15);
      return gray(distance === 0 ? middle : distance === 1 ? border : 125);
    }));
    const parts = connectedComponents(indices, width, height);
    return matchRegionColors(parts.labelMap, parts.regions, width, height, pixels, palette);
  }
  it('joins weak near-tie patches into one correctly sized and numbered paint region', () => {
    const result = stripe(112, 125);
    expect(result.regions).toHaveLength(1);
    expect(result.regions[0]).toMatchObject({ colorIndex: 1, pixelCount: 248,
      boundingBox: { x: 0, y: 0, w: 31, h: 8 } });
    expect(new Set(result.labelMap)).toEqual(new Set([result.regions[0].id]));
  });
  it('protects visibly different source edges and exact painted stripes', () => {
    for (const result of [stripe(112, 180), stripe(100, 125)]) {
      expect(result.regions.map(r => r.colorIndex)).toEqual([1, 0, 1]);
      expect(result.labelMap[0]).not.toBe(result.labelMap[30]);
    }
  });
  it('refits an inherited merge color to the photo even when no brush cleanup runs', () => {
    const parts = connectedComponents(new Uint8Array(4), 2, 2);
    const result = matchRegionColors(parts.labelMap, parts.regions, 2, 2,
      rgba([gray(119), gray(127), gray(126), gray(124)]), palette);
    expect(result.regions[0].colorIndex).toBe(1);
  });
});
