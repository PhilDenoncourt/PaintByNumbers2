import type { PipelineSettings, PipelineStage, PipelineResult } from '../state/types';
import type { QuantizeOutput, SegmentOutput, MergeOutput, ContourOutput, LabelOutput } from './types';
import { runWorker } from '../utils/workerHelper';
import { findPresetPalette } from '../data/paletteRegistry';
import { applyPreprocessing } from '../utils/preprocessImage';
import { calculateLayout } from '../export/printLayout';
import QuantizeWorker from '../workers/quantize.worker?worker';
import SegmentWorker from '../workers/segment.worker?worker';
import MergeWorker from '../workers/merge.worker?worker';
import ContourWorker from '../workers/contour.worker?worker';
import LabelWorker from '../workers/label.worker?worker';

type QuantizeOutputExt = QuantizeOutput & { labPalette: [number, number, number][] };

export async function runPipeline(
  imageData: ImageData,
  settings: PipelineSettings,
  onProgress: (stage: PipelineStage, percent: number) => void
): Promise<PipelineResult> {
  const { width, height } = imageData;

  // Apply preprocessing adjustments
  const hasPreprocessing = settings.brightness !== 0 || settings.contrast !== 0 || settings.saturation !== 0 || settings.sharpness !== 0;
  if (hasPreprocessing) {
    applyPreprocessing(imageData, {
      brightness: settings.brightness,
      contrast: settings.contrast,
      saturation: settings.saturation,
      sharpness: settings.sharpness,
    });
  }

  // Make a copy of pixel data since we transfer ownership
  const pixelsCopy = new Uint8ClampedArray(imageData.data);

  // Resolve preset palette if selected, falling back to a user-supplied custom palette
  let fixedPalette: [number, number, number][] | undefined;
  if (settings.presetPaletteId) {
    const preset = findPresetPalette(settings.presetPaletteId);
    if (preset) {
      fixedPalette = preset.colors.map((c) => c.rgb);
    }
  } else if (settings.customPalette && settings.customPalette.length > 0) {
    fixedPalette = settings.customPalette;
  }

  // Stage 1: Quantize
  onProgress('quantize', 0);
  const quantized = await runWorker<unknown, QuantizeOutputExt>(
    QuantizeWorker,
    {
      pixels: pixelsCopy,
      width,
      height,
      paletteSize: fixedPalette ? fixedPalette.length : settings.paletteSize,
      algorithm: settings.algorithm,
      fixedPalette,
      smoothTexture: settings.smoothTexture,
    },
    [pixelsCopy.buffer],
    (pct) => onProgress('quantize', pct)
  );

  // Stage 2: Segment
  onProgress('segment', 0);
  const segmented = await runWorker<unknown, SegmentOutput>(
    SegmentWorker,
    { indexMap: quantized.indexMap, width, height },
    [quantized.indexMap.buffer],
    (pct) => onProgress('segment', pct)
  );

  // Stage 3: Merge
  onProgress('merge', 0);
  const printScale = calculateLayout(width, height, quantized.palette.length, settings.printSize).scale;
  const brushWidth = (settings.brushWidthMm ?? 0) / printScale;
  const matchPresetRegions = Boolean(settings.presetPaletteId && fixedPalette);
  const sourcePixels = brushWidth > 1 || matchPresetRegions ? new Uint8ClampedArray(imageData.data) : undefined;
  const merged = await runWorker<unknown, MergeOutput>(
    MergeWorker,
    {
      labelMap: segmented.labelMap,
      regions: segmented.regions,
      width,
      height,
      minRegionSize: settings.minRegionSize,
      minRegionThickness: settings.minRegionThickness,
      brushWidth,
      sourcePixels,
      matchPresetRegions,
      palette: quantized.palette,
      labPalette: quantized.labPalette,
    },
    sourcePixels ? [segmented.labelMap.buffer, sourcePixels.buffer] : [segmented.labelMap.buffer],
    (pct) => onProgress('merge', pct)
  );

  // Stage 4: Contour
  onProgress('contour', 0);
  // Copy labelMap before transferring since we need it in the result
  const labelMapForResult = new Int32Array(merged.labelMap);
  const contoured = await runWorker<unknown, ContourOutput>(
    ContourWorker,
    {
      labelMap: merged.labelMap,
      regions: merged.regions,
      width,
      height,
      simplificationEpsilon: settings.simplificationEpsilon,
      smoothingPasses: settings.smoothingPasses,
      preserveCorners: settings.preserveCorners,
    },
    [merged.labelMap.buffer],
    (pct) => onProgress('contour', pct)
  );

  // Stage 5: Label placement
  onProgress('label', 0);
  const labeled = await runWorker<unknown, LabelOutput>(
    LabelWorker,
    { contours: contoured.contours, keepInside: settings.keepNumbersInside ?? true },
    [],
    (pct) => onProgress('label', pct)
  );

  return {
    palette: quantized.palette,
    labPalette: quantized.labPalette,
    labelMap: labelMapForResult,
    regions: merged.regions,
    contours: contoured.contours,
    labels: labeled.labels,
    width,
    height,
  };
}
