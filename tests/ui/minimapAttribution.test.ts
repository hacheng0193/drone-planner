import { describe, expect, it } from 'vitest';
import { googleAttributionHtml, lonLatToTile } from '../../src/ui/minimap/attribution';

describe('lonLatToTile', () => {
  it('matches the standard XYZ tile scheme', () => {
    expect(lonLatToTile(0, 0, 0)).toEqual({ x: 0, y: 0 });
    expect(lonLatToTile(121.5645, 25.0339, 14)).toEqual({ x: 13724, y: 7014 });
    expect(lonLatToTile(-180, 85, 2)).toEqual({ x: 0, y: 0 });
  });
});

describe('googleAttributionHtml', () => {
  const credits = [
    '<span><a href="https://cesium.com" target="_blank"><img src="https://assets.ion.cesium.com/ion-credit.png" alt="Cesium ion"></a></span>',
    '<img alt="Google" src="https://assets.ion.cesium.com/google-credit.png" style="vertical-align:-6px">',
    "<b>This application is using Cesium's default ion access token.</b>",
    '<a href="https://cesium.com/pricing/" target="_blank">Upgrade for commercial use.</a>',
    'Map data ©2026',
  ];

  it('keeps the Google logo and the data attribution, drops ion branding and warnings', () => {
    const html = googleAttributionHtml(credits);
    expect(html).toContain('google-credit.png');
    expect(html).toContain('Map data ©2026');
    expect(html).not.toContain('ion-credit');
    expect(html).not.toContain('default ion access token');
    expect(html).not.toContain('Upgrade for commercial use');
  });

  it('always includes the Google logo even before viewport credits arrive', () => {
    expect(googleAttributionHtml([])).toContain('alt="Google"');
  });
});
