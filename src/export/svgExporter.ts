import type { PipelineResult } from '../state/types';
import { rgbToHex } from '../algorithms/colorUtils';
import { findPresetPalette } from '../data/paletteRegistry';
import {
  computeRenderLabels,
  NUMBER_FONTS,
  DEFAULT_NUMBER_FONT,
  type RenderLabel,
} from '../utils/labels';

/** Font stacks contain double quotes (e.g. "Courier New") — they must not break the attribute. */
function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function polygonToPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  // Keep subpixel curve samples aligned on both sides of narrow channels.
  const coord = (value: number) => value.toFixed(3).replace(/0{1,2}$/, '');
  const parts = [`M${coord(points[0].x)} ${coord(points[0].y)}`];
  for (let i = 1; i < points.length; i++) {
    parts.push(`L${coord(points[i].x)} ${coord(points[i].y)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

export function generateSvg(
  result: PipelineResult,
  includeColor: boolean = false,
  presetPaletteId: string | null = null,
  renderLabels?: RenderLabel[]
): string {
  const { width, height, contours, palette } = result;
  // Fall back to unscaled defaults so the exporter still works standalone (tests, scripts).
  const labels =
    renderLabels ?? computeRenderLabels(result.labels, { numberScale: 1, numberMinSize: 0 });

  const legendHeight = palette.length * 25 + 40;
  const totalHeight = height + legendHeight;

  // Resolve preset palette for crayon names
  let presetColors: { name: string; rgb: [number, number, number] }[] | null = null;
  if (presetPaletteId) {
    const preset = findPresetPalette(presetPaletteId);
    if (preset) {
      presetColors = preset.colors;
    }
  }

  const lines: string[] = [];
  lines.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${totalHeight}" width="${width}" height="${totalHeight}">`);

  // White background
  lines.push(`  <rect width="100%" height="100%" fill="white"/>`);

  // Region outlines
  lines.push(`  <g id="regions" stroke="black" stroke-width="0.5" stroke-linejoin="round">`);
  for (const c of contours) {
    const fill = includeColor
      ? `rgb(${palette[c.colorIndex][0]},${palette[c.colorIndex][1]},${palette[c.colorIndex][2]})`
      : 'white';

    let d = polygonToPath(c.outerRing);
    for (const hole of c.holes) {
      d += ' ' + polygonToPath(hole);
    }
    lines.push(`    <path d="${d}" fill="${fill}" fill-rule="evenodd"/>`);
  }
  lines.push(`  </g>`);

  // Number labels — the family is uniform, so it lives on the group
  const labelFont = (labels[0]?.font ?? NUMBER_FONTS[DEFAULT_NUMBER_FONT]).css;
  lines.push(`  <g id="labels" font-family="${escapeXml(labelFont)}" fill="black" text-anchor="middle" dominant-baseline="central">`);
  for (const label of labels) {
    // Display 1-based color numbers
    const num = label.colorIndex + 1;
    lines.push(`    <text x="${label.x.toFixed(1)}" y="${label.y.toFixed(1)}" font-size="${label.fontSize.toFixed(1)}">${num}</text>`);
  }
  lines.push(`  </g>`);

  // Color legend below the image
  lines.push(`  <g id="legend" transform="translate(0,${height + 10})">`);
  lines.push(`    <text x="10" y="15" font-size="14" font-weight="bold" font-family="Arial,Helvetica,sans-serif">Color Legend</text>`);
  for (let i = 0; i < palette.length; i++) {
    const [r, g, b] = palette[i];
    const yOff = 30 + i * 25;
    let labelText: string;
    if (presetColors) {
      const match = presetColors.find(
        (c) => c.rgb[0] === r && c.rgb[1] === g && c.rgb[2] === b
      );
      labelText = match ? `${i + 1} - ${match.name}` : `${i + 1} - ${rgbToHex(r, g, b)}`;
    } else {
      labelText = `${i + 1} - ${rgbToHex(r, g, b)}`;
    }
    lines.push(`    <rect x="10" y="${yOff}" width="20" height="20" fill="rgb(${r},${g},${b})" stroke="black" stroke-width="0.5"/>`);
    lines.push(`    <text x="40" y="${yOff + 14}" font-size="12" font-family="Arial,Helvetica,sans-serif" dominant-baseline="auto">${labelText}</text>`);
  }
  lines.push(`  </g>`);

  lines.push(`</svg>`);
  return lines.join('\n');
}

/**
 * Laser/CNC variant of the template: geometry only, split into a red cut layer
 * and a blue engrave layer.
 *
 * Laser software (Glowforge, xTool, LightBurn, Epilog, Trotec) assigns an
 * operation per stroke colour, so the convention is red = cut through,
 * blue = engrave. Everything is unfilled hairline stroke — a filled path would
 * be interpreted as a raster engrave of the whole region.
 *
 * The colour legend is deliberately left out: it belongs on the printed guide,
 * not burned into the workpiece. Export the colour guide separately for that.
 */
export function generateLaserSvg(
  result: PipelineResult,
  renderLabels?: RenderLabel[],
  includeNumbers: boolean = true
): string {
  const { width, height, contours } = result;
  const labels =
    renderLabels ?? computeRenderLabels(result.labels, { numberScale: 1, numberMinSize: 0 });

  const CUT_COLOR = '#FF0000';
  const ENGRAVE_COLOR = '#0000FF';
  const STROKE = 0.1; // hairline — cutters read the colour, not the width

  const lines: string[] = [];
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`
  );

  // Cut layer: the outline of the workpiece itself.
  lines.push(
    `  <g id="cut" fill="none" stroke="${CUT_COLOR}" stroke-width="${STROKE}" data-operation="cut">`
  );
  lines.push(`    <rect x="0" y="0" width="${width}" height="${height}"/>`);
  lines.push(`  </g>`);

  // Engrave layer: every interior region boundary.
  lines.push(
    `  <g id="engrave" fill="none" stroke="${ENGRAVE_COLOR}" stroke-width="${STROKE}" stroke-linejoin="round" data-operation="engrave">`
  );
  for (const c of contours) {
    let d = polygonToPath(c.outerRing);
    for (const hole of c.holes) {
      d += ' ' + polygonToPath(hole);
    }
    lines.push(`    <path d="${d}"/>`);
  }
  lines.push(`  </g>`);

  if (includeNumbers) {
    // Kept in its own group so it can be switched off without touching the
    // outlines. Most laser software wants text converted to paths first.
    const labelFont = (labels[0]?.font ?? NUMBER_FONTS[DEFAULT_NUMBER_FONT]).css;
    lines.push(
      `  <g id="engrave-numbers" font-family="${escapeXml(labelFont)}" fill="none" stroke="${ENGRAVE_COLOR}" stroke-width="${STROKE}" text-anchor="middle" dominant-baseline="central" data-operation="engrave">`
    );
    for (const label of labels) {
      const num = label.colorIndex + 1;
      lines.push(
        `    <text x="${label.x.toFixed(1)}" y="${label.y.toFixed(1)}" font-size="${label.fontSize.toFixed(1)}">${num}</text>`
      );
    }
    lines.push(`  </g>`);
  }

  lines.push(`</svg>`);
  return lines.join('\n');
}

export function downloadSvg(svgContent: string, filename: string = 'paint-by-numbers.svg') {
  const blob = new Blob([svgContent], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
