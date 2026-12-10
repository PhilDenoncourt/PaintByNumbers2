import { DEFAULT_PAPER_SIZE, findPaperSize, type PaperSizeId } from './paperSizes';

export const MARGIN_MM = 10;
export const LEGEND_ENTRY_WIDTH = 45; // mm per legend column
export const LEGEND_ENTRY_HEIGHT = 7; // mm per legend row
export const LEGEND_TITLE_HEIGHT = 12; // mm for "Color Legend" title + padding
export const LEGEND_GAP = 5; // mm gap between image and legend

export interface Layout {
  orientation: 'portrait' | 'landscape';
  pageW: number;
  pageH: number;
  scale: number; // px -> mm
  offsetX: number; // mm, image left edge
  offsetY: number; // mm, image top edge
  imageBottomY: number; // mm
  /**
   * Translation applied to the whole template when it is being windowed onto a
   * smaller sheet. Zero for single-sheet output.
   */
  shiftX: number;
  shiftY: number;
}

export function estimateLegendHeight(paletteSize: number, availableWidth: number): number {
  const cols = Math.max(1, Math.floor(availableWidth / LEGEND_ENTRY_WIDTH));
  const rows = Math.ceil(paletteSize / cols);
  return LEGEND_TITLE_HEIGHT + rows * LEGEND_ENTRY_HEIGHT;
}

export function calculateLayout(
  imgW: number,
  imgH: number,
  paletteSize: number,
  pageSize: PaperSizeId = DEFAULT_PAPER_SIZE,
): Layout {
  const orientation: 'portrait' | 'landscape' = imgW > imgH ? 'landscape' : 'portrait';
  const dims = findPaperSize(pageSize);
  const pageW = orientation === 'landscape' ? dims.h : dims.w;
  const pageH = orientation === 'landscape' ? dims.w : dims.h;

  const drawableW = pageW - 2 * MARGIN_MM;
  const drawableH = pageH - 2 * MARGIN_MM;

  const legendH = estimateLegendHeight(paletteSize, drawableW);
  // When a large legend needs a separate page, give the image the full height.
  const imageAreaH = legendH + LEGEND_GAP < drawableH ? drawableH - legendH - LEGEND_GAP : drawableH;

  const scaleX = drawableW / imgW;
  const scaleY = imageAreaH / imgH;
  const scale = Math.min(scaleX, scaleY);

  const actualW = imgW * scale;
  const actualH = imgH * scale;

  const offsetX = MARGIN_MM + (drawableW - actualW) / 2;
  const offsetY = MARGIN_MM + (imageAreaH - actualH) / 2;
  const imageBottomY = offsetY + actualH;

  return { orientation, pageW, pageH, scale, offsetX, offsetY, imageBottomY, shiftX: 0, shiftY: 0 };
}
