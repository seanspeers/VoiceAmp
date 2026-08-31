import { describe, expect, it } from 'vitest';
import { canSelectOutput, selectOutputPath } from './output-routing';

describe('low-latency output choice', () => {
  it('prefers direct routing when both APIs exist', () => {
    expect(selectOutputPath(false, 'auto', 'usb', { direct: true, mediaElement: true })).toBe('Direct Web Audio');
  });
  it('uses direct system output without either setSinkId API', () => {
    expect(selectOutputPath(false, 'auto', '', { direct: false, mediaElement: false })).toBe('Direct Web Audio');
  });
  it('uses compatibility routing only for explicit devices lacking direct selection', () => {
    expect(selectOutputPath(false, 'auto', 'usb', { direct: false, mediaElement: true })).toContain('fallback');
    expect(selectOutputPath(false, 'auto', 'default', { direct: false, mediaElement: true })).toBe('Direct Web Audio');
  });
  it('allows an explicit old-path A/B experiment but never in minimum mode', () => {
    expect(selectOutputPath(false, 'media-element', 'usb', { direct: true, mediaElement: true })).toContain('fallback');
    expect(selectOutputPath(true, 'media-element', 'usb', { direct: false, mediaElement: true })).toBe('Direct Web Audio');
    expect(canSelectOutput(true, 'auto', { direct: false, mediaElement: true })).toBe(false);
  });
});
