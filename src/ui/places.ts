export interface Place {
  id: string;
  lat: number;
  lon: number;
  zh: string;
  en: string;
}

/** One-click starting points on the welcome card; chosen for dense 3D coverage. */
export const PLACES: readonly Place[] = [
  { id: 'taipei101', lat: 25.0339, lon: 121.5645, zh: '台北 101', en: 'Taipei 101' },
  { id: 'tokyoTower', lat: 35.6586, lon: 139.7454, zh: '東京鐵塔', en: 'Tokyo Tower' },
  { id: 'newYork', lat: 40.7484, lon: -73.9857, zh: '紐約', en: 'New York' },
  { id: 'london', lat: 51.5007, lon: -0.1246, zh: '倫敦', en: 'London' },
  { id: 'pragueCastle', lat: 50.0909, lon: 14.4, zh: '布拉格城堡', en: 'Prague Castle' },
];
