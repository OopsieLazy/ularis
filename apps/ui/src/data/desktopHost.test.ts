import { describe, expect, it } from 'vitest';
import { describePhoneUrl, phoneQrTargets, qrSvgDataUrl } from './desktopHost';

describe('desktopHost phone QR helpers', () => {
  it('labels Tailscale, LAN, and loopback addresses clearly', () => {
    expect(describePhoneUrl('http://100.64.0.10:4173/')).toBe('Tailscale');
    expect(describePhoneUrl('http://100.127.0.1:4173/')).toBe('Tailscale');
    expect(describePhoneUrl('http://192.168.1.10:4173/')).toBe('Wi-Fi / LAN');
    expect(describePhoneUrl('http://127.0.0.1:4173/')).toBe('This PC only');
    expect(describePhoneUrl('http://localhost:4173/')).toBe('This PC only');
  });

  it('builds QR targets for phone-reachable addresses only', () => {
    expect(
      phoneQrTargets([
        'http://100.64.0.10:4173/',
        'http://192.168.1.10:4173/',
        'http://127.0.0.1:4173/',
        'not a url',
      ]),
    ).toEqual([
      { url: 'http://100.64.0.10:4173/', label: 'Tailscale' },
      { url: 'http://192.168.1.10:4173/', label: 'Wi-Fi / LAN' },
    ]);
  });

  it('encodes the local SVG as a data URL for an image preview', () => {
    expect(qrSvgDataUrl('<svg/>')).toBe(
      'data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E',
    );
  });
});
