import { cpSync, existsSync, rmSync } from 'node:fs';

const src = 'node_modules/cesium/Build/Cesium';
const dest = 'public/cesiumStatic';

if (!existsSync(src)) {
  console.warn('[copy-cesium] cesium not installed yet, skipping');
  process.exit(0);
}
rmSync(dest, { recursive: true, force: true });
for (const dir of ['Workers', 'ThirdParty', 'Assets', 'Widgets']) {
  cpSync(`${src}/${dir}`, `${dest}/${dir}`, { recursive: true });
}
console.log('[copy-cesium] copied Cesium static assets to', dest);
