// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { readCredits } from '../../src/render/renderMode';
import { isRenderMode, settle } from '../../src/render/settle';

describe('isRenderMode', () => {
  it('is on only for ?render=1', () => {
    expect(isRenderMode('?render=1')).toBe(true);
    expect(isRenderMode('?x=2&render=1')).toBe(true);
    expect(isRenderMode('')).toBe(false);
    expect(isRenderMode('?render=0')).toBe(false);
    expect(isRenderMode('?rendering=1')).toBe(false);
  });
});

describe('settle', () => {
  const clock = () => {
    let t = 0;
    return { now: () => t, step: async () => { t += 16; } };
  };

  it('resolves once the scene stays settled for the required frames', async () => {
    const c = clock();
    const states = [false, false, true, true, true, true];
    let i = 0;
    const r = await settle(() => states[Math.min(i++, states.length - 1)], c.step, { minStableFrames: 3, timeoutMs: 10000, now: c.now });
    expect(r.settled).toBe(true);
    expect(r.frames).toBe(5);
  });

  it('restarts the stable count when loading resumes', async () => {
    const c = clock();
    const states = [true, true, false, true, true, true];
    let i = 0;
    const r = await settle(() => states[Math.min(i++, states.length - 1)], c.step, { minStableFrames: 3, timeoutMs: 10000, now: c.now });
    expect(r.frames).toBe(6);
  });

  it('gives up after the timeout instead of hanging', async () => {
    const c = clock();
    const r = await settle(() => false, c.step, { minStableFrames: 3, timeoutMs: 160, now: c.now });
    expect(r.settled).toBe(false);
    expect(r.frames).toBeLessThanOrEqual(11);
  });
});

describe('readCredits', () => {
  it('lists every credit once, logos by name, without the expand control', () => {
    const container = document.createElement('div');
    container.innerHTML = `
      <div class="cesium-widget-credits">
        <div class="cesium-credit-logoContainer">
          <span><a href="https://cesium.com/"><img src="ion.png" title="Cesium ion"></a></span>
          <span><img src="google.png" alt="Google"></span>
        </div>
        <div class="cesium-credit-textContainer">
          <span>Google</span><span class="cesium-credit-delimiter"> • </span><span>Data SIO, NOAA,   U.S. Navy</span>
        </div>
        <a class="cesium-credit-expand-link">Data attribution</a>
        <div class="cesium-credit-lightbox"><ul><li>Landsat / Copernicus</li><li>Google</li></ul></div>
      </div>`;
    expect(readCredits(container)).toEqual(['Cesium ion', 'Google', 'Data SIO, NOAA, U.S. Navy', 'Landsat / Copernicus']);
  });

  it('adds the data providers from the full list kept outside the container', () => {
    const container = document.createElement('div');
    container.innerHTML = '<span><img alt="Google"></span>';
    const full = document.createElement('div');
    full.innerHTML = '<h2>Data provided by:</h2><ul><li>Google</li><li>Airbus</li><li>Maxar Technologies</li></ul>';
    expect(readCredits(container, full)).toEqual(['Google', 'Airbus', 'Maxar Technologies']);
  });

  it('is empty when nothing is credited', () => {
    expect(readCredits(document.createElement('div'))).toEqual([]);
  });
});
