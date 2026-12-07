import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  document.getElementById('ga4-gtag-script')?.remove();
  delete window.gtag;
  delete window.dataLayer;
  vi.unstubAllEnvs();
  vi.resetModules();
});

it('does not load or send anything when no measurement ID is configured', async () => {
  vi.stubEnv('VITE_GA_MEASUREMENT_ID', '');
  const analytics = await import('../../utils/analytics');
  analytics.initAnalytics();
  window.gtag = vi.fn();
  analytics.trackEvent('paint_open');
  expect(window.gtag).not.toHaveBeenCalled();
  expect(document.getElementById('ga4-gtag-script')).toBeNull();
});

it('queues GA-compatible arguments once and isolates tag failures from the editor', async () => {
  vi.stubEnv('VITE_GA_MEASUREMENT_ID', 'G-TEST');
  const analytics = await import('../../utils/analytics');
  analytics.initAnalytics();
  analytics.initAnalytics();
  analytics.trackEvent('panel_view', { panel: 'export' });
  expect(window.dataLayer).toHaveLength(3);
  const event = window.dataLayer![2];
  expect(Object.prototype.toString.call(event)).toBe('[object Arguments]');
  expect(Array.from(event)).toEqual(['event', 'panel_view', { panel: 'export' }]);
  window.gtag = () => { throw new Error('Tag unavailable'); };
  expect(() => analytics.trackEvent('paint_start')).not.toThrow();
});
