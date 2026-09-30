/** Standard Web Mercator XYZ tile index containing a point. */
export function lonLatToTile(lon: number, lat: number, zoom: number): { x: number; y: number } {
  const n = 2 ** zoom;
  const latRad = (Math.max(Math.min(lat, 85.0511), -85.0511) * Math.PI) / 180;
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return { x: Math.min(Math.max(x, 0), n - 1), y: Math.min(Math.max(y, 0), n - 1) };
}

export const GOOGLE_LOGO_HTML = '<img class="google-logo" alt="Google" src="https://assets.ion.cesium.com/google-credit.png">';

/**
 * Minimap attribution from Cesium's Google 2D tile credits: the Google logo (required on every
 * Google map) plus the viewport "Map data ©…" text. ion's own logo and warnings are left to the 3D view.
 */
export function googleAttributionHtml(creditHtml: readonly string[]): string {
  const data = creditHtml
    .filter((h) => !h.includes('<img') && !h.includes('<b>') && !h.includes('cesium.com'))
    .map((h) => h.trim());
  return [GOOGLE_LOGO_HTML, ...data].join(' ');
}
