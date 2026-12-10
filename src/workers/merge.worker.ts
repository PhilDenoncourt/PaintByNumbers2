import { mergeSmallRegions } from '../algorithms/regionMerge';
import { matchRegionColors } from '../algorithms/regionColors';
import type { MergeInput, MergeOutput } from '../pipeline/types';

self.onmessage = (e: MessageEvent) => {
  if (e.data.type !== 'run') return;
  const input = e.data.payload as MergeInput & {
    palette: [number, number, number][];
    labPalette: [number, number, number][];
  };

  try {
    const merged = mergeSmallRegions(
      input.labelMap,
      input.regions,
      input.width,
      input.height,
      input.minRegionSize,
      input.palette,
      input.labPalette,
      {
        minThickness: input.minRegionThickness,
        brushWidth: input.brushWidth,
        sourcePixels: input.sourcePixels,
        onProgress: (percent) => {
          self.postMessage({ type: 'progress', percent: input.matchPresetRegions ? Math.round(percent * 0.8) : percent,
            message: 'Merging small regions...' });
        },
      }
    );

    let output: MergeOutput = merged;
    if (input.matchPresetRegions && input.sourcePixels) {
      self.postMessage({ type: 'progress', percent: 80, message: 'Matching paint colors...' });
      output = matchRegionColors(merged.labelMap, merged.regions, input.width, input.height, input.sourcePixels, input.labPalette);
      self.postMessage({ type: 'progress', percent: 100, message: 'Matching paint colors...' });
    }

    self.postMessage(
      { type: 'result', payload: output },
      { transfer: [output.labelMap.buffer] }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Merge failed';
    self.postMessage({ type: 'error', message });
  }
};
