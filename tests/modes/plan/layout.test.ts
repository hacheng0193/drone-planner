import { expect, it } from 'vitest';
import { planPreviewRect } from '../../../src/modes/plan/layout';
it('gives phone previews the full screen width and keeps desktop previews beside the route',()=> {
 expect(planPreviewRect(375,800,44,16/9).width).toBe(375);
 expect(planPreviewRect(320,640,44,4/3).width).toBe(320);
 const desktop=planPreviewRect(1440,900,52,16/9);
 expect(desktop.left).toBeGreaterThanOrEqual(880);
 expect(desktop.width/desktop.height).toBeCloseTo(16/9);
 expect(desktop.left+desktop.width).toBeLessThanOrEqual(1440);
});
