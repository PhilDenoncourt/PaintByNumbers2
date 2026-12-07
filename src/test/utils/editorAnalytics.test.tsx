import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { AmazonCta } from '../../components/affiliate/AmazonCta';
import { allPresetPalettes } from '../../data/paletteRegistry';
import { defaultSettings, useAppStore } from '../../state/appStore';
import { runPipeline } from '../../pipeline/PipelineController';
import { trackEvent } from '../../utils/analytics';
import { editorOpened, generationStarted, trackExport } from '../../utils/editorAnalytics';

vi.mock('../../utils/analytics', () => ({ trackEvent: vi.fn() }));
vi.mock('../../pipeline/PipelineController', () => ({ runPipeline: vi.fn() }));
vi.mock('../../utils/imageLoader', () => ({
  loadImageFromFile: async () => ({ src: 'test' }),
  imageToImageData: () => ({ imageData: new ImageData(1, 1) }),
  applyCropRotate: () => ({ imageData: new ImageData(1, 1) }),
}));

const store = useAppStore.getState;
const calls = vi.mocked(trackEvent).mock.calls;
beforeEach(() => {
  vi.useFakeTimers();
  store().reset();
  editorOpened('upload', 'palette', false);
  calls.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('counts navigation changes, ignores invalid edits and groups slider changes per opening', () => {
  store().setActivePanel('adjust');
  store().setActivePanel('adjust');
  store().setViewMode('print');
  store().setViewMode('print');
  store().setLabelOverride(123, 10, 20);
  store().updateSettings({ brightness: 10 });
  store().updateSettings({ brightness: 20 });
  editorOpened('resume', 'adjust', true);
  store().updateSettings({ brightness: 30 });
  expect(calls).toEqual([
    ['panel_view', { panel: 'adjust' }], ['preview_changed', { view_mode: 'print' }],
    ['feature_used', { feature: 'brightness' }], ['editor_open', { entry_method: 'resume' }],
    ['panel_view', { panel: 'adjust' }], ['template_ready'], ['feature_used', { feature: 'brightness' }],
  ]);
});

it('separates automatic runs, preserves local errors and sends only stage and timing', async () => {
  await store().loadImage(new File(['private'], 'private.png', { type: 'image/png' }));
  vi.mocked(runPipeline).mockImplementationOnce(async (_, __, progress) => {
    progress('segment', 20);
    throw new Error('private.png failed');
  });
  store().updateSettings({ contrast: 10 });
  await vi.advanceTimersByTimeAsync(700);
  expect(store().pipeline.error).toBe('private.png failed');
  expect(trackEvent).toHaveBeenCalledWith('pipeline_error', expect.objectContaining({
    failure_stage: 'segment', run_trigger: 'automatic', processing_ms: expect.any(Number),
  }));
  expect(JSON.stringify(calls)).not.toContain('private');
});

it('reports a committed result and counts manual runs only since the current entry', async () => {
  await store().loadImage(new File([], 'photo.png'));
  vi.mocked(runPipeline).mockResolvedValueOnce({
    width: 1, height: 1, palette: [[1, 2, 3]], contours: [], regions: [], labels: [], labelMap: new Int32Array(1),
  });
  await store().startPipeline();
  expect(trackEvent).toHaveBeenCalledWith('pipeline_complete', expect.objectContaining({
    run_trigger: 'manual', palette_size: 1, settings_profile: 'default', processing_ms: expect.any(Number),
  }));
  expect(trackEvent).toHaveBeenCalledWith('template_ready');
  trackExport(store().resultSettings, { format: 'pdf', variant: 'outline' });
  expect(trackEvent).toHaveBeenLastCalledWith('export', expect.objectContaining({ manual_runs: 1, set_id: 'crayola-24' }));
  editorOpened('import', 'export', true);
  trackExport(null, { format: 'png', variant: 'colored' });
  expect(trackEvent).toHaveBeenLastCalledWith('export', expect.objectContaining({ manual_runs: 0 }));
});

it('excludes custom colors, unknown catalog IDs and arbitrary imported settings', () => {
  store().updateSettings({ customPalette: [[123, 234, 111]], presetPaletteId: null });
  expect(trackEvent).toHaveBeenCalledWith('palette_selected', { palette_mode: 'custom' });
  generationStarted('manual', { ...defaultSettings, presetPaletteId: 'private' }, defaultSettings);
  expect(JSON.stringify(calls)).not.toMatch(/private|234/);
});

it('counts a visible affiliate link once and attributes its click to the same placement', () => {
  let notify!: (entries: Partial<IntersectionObserverEntry>[]) => void;
  vi.stubGlobal('IntersectionObserver', class {
    constructor(cb: typeof notify) { notify = cb; }
    observe() {}
    disconnect() {}
  });
  const preset = allPresetPalettes[0];
  const { getByRole } = render(<AmazonCta preset={preset} placement="export" label="Buy" />);
  notify([{ isIntersecting: true, intersectionRatio: 0.2 }]);
  expect(calls).toHaveLength(0);
  for (let i = 0; i < 2; i++) notify([{ isIntersecting: true, intersectionRatio: 0.5 }]);
  const link = getByRole('link');
  link.addEventListener('click', event => event.preventDefault());
  fireEvent.click(link);
  const params = { brand: preset.brand, set_id: preset.id, placement: 'export' };
  expect(calls).toEqual([['affiliate_impression', params], ['affiliate_click', params]]);
});
