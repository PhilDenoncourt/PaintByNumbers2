import { findPresetPalette } from '../data/paletteRegistry';
import type { ActivePanel, PipelineSettings } from '../state/types';
import { trackEvent } from './analytics';

// One editor visit starts when a photo or saved project successfully opens.
// Keep counters in memory only. No project identifier goes to Analytics.
const changed = new Set<keyof PipelineSettings>();
let manualRuns = 0;

export function editorOpened(entry_method: 'upload' | 'resume' | 'import', panel: ActivePanel, hasResult: boolean) {
  changed.clear();
  manualRuns = 0;
  trackEvent('editor_open', { entry_method });
  trackEvent('panel_view', { panel });
  if (hasResult) trackEvent('template_ready');
}

export function paletteParams(settings: PipelineSettings | null) {
  if (!settings) return {};
  if (settings.customPalette !== null) return { palette_mode: 'custom' };
  if (!settings.presetPaletteId) return { palette_mode: 'auto' };
  // Imported projects may contain arbitrary strings. Only send catalog values.
  const preset = findPresetPalette(settings.presetPaletteId);
  return preset ? { palette_mode: 'preset', set_id: preset.id, brand: preset.brand } : { palette_mode: 'unknown' };
}

export function settingsChanged(before: PipelineSettings, patch: Partial<PipelineSettings>) {
  // A palette mode switch also clears the previous mode's setting. Count that
  // switch via palette_selected, without claiming the cleared tool was used.
  for (const key of Object.keys(patch) as (keyof PipelineSettings)[]) {
    if (key === 'presetPaletteId' || (key === 'customPalette' && !patch.customPalette?.length)) continue;
    if (before[key] === patch[key] || changed.has(key)) continue;
    changed.add(key);
    trackEvent('feature_used', { feature: key });
  }
  if ('presetPaletteId' in patch || 'customPalette' in patch) {
    const previous = paletteParams(before);
    const next = paletteParams({ ...before, ...patch });
    if (previous.palette_mode !== next.palette_mode || previous.set_id !== next.set_id) {
      trackEvent('palette_selected', next);
    }
  }
}

export function generationStarted(run_trigger: 'manual' | 'automatic', settings: PipelineSettings, defaults: PipelineSettings) {
  if (run_trigger === 'manual') manualRuns++;
  const keys = Object.keys(defaults) as (keyof PipelineSettings)[];
  const context = {
    ...paletteParams(settings), run_trigger,
    settings_profile: keys.every(key => settings[key] === defaults[key]) ? 'default' : 'modified',
    algorithm: ['mediancut', 'kmeans'].includes(settings.algorithm) ? settings.algorithm : 'unknown',
  };
  trackEvent('pipeline_start', {
    ...context,
    palette_size: Number.isFinite(settings.paletteSize) ? settings.paletteSize : undefined,
    min_region_size: Number.isFinite(settings.minRegionSize) ? settings.minRegionSize : undefined,
    min_region_thickness: Number.isFinite(settings.minRegionThickness) ? settings.minRegionThickness : undefined,
    detail_level: Number.isFinite(settings.detailLevel) ? settings.detailLevel : undefined,
  });
  return context;
}

export function trackExport(settings: PipelineSettings | null, options: {
  format: 'svg' | 'png' | 'pdf';
  variant: string;
  pageSize?: string;
  tileOnto?: string;
}) {
  trackEvent('export', { ...options, ...paletteParams(settings), manual_runs: manualRuns });
}
