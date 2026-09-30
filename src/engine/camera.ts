export type OutputAspect = '16:9' | '4:3';

/** Diagonal of a 36×24 mm full frame; 35mm-equivalent focal lengths are defined against it. */
const FULL_FRAME_DIAGONAL_MM = Math.hypot(36, 24);
/** DJI sensors are 4:3, so the sensor width is 4/5 of its diagonal. */
const SENSOR_WIDTH_EQ_MM = FULL_FRAME_DIAGONAL_MM * 0.8;

export function aspectRatio(aspect: OutputAspect): number {
  return aspect === '16:9' ? 16 / 9 : 4 / 3;
}

/** Horizontal FOV of the full 4:3 sensor; 16:9 video crops height, not width. */
export function sensorHorizontalFovRad(focal35: number): number {
  return 2 * Math.atan(SENSOR_WIDTH_EQ_MM / (2 * focal35));
}

export function verticalFovRad(hfovRad: number, aspect: number): number {
  return 2 * Math.atan(Math.tan(hfovRad / 2) / aspect);
}
