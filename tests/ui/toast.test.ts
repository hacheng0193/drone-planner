// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { toast } from '../../src/ui/toast';

describe('toast', () => {
  it('does not stack the same message while it is still on screen', () => {
    toast('本機儲存空間已滿', 'warn');
    toast('本機儲存空間已滿', 'warn');
    toast('另一則訊息');
    const texts = [...document.querySelectorAll('.toast')].map((t) => t.textContent);
    expect(texts).toEqual(['本機儲存空間已滿', '另一則訊息']);
  });

  it('keeps notifications inside the app so they remain visible in native fullscreen', () => {
    const app = document.createElement('div');
    app.id = 'app';
    document.body.append(app);
    toast('全螢幕儲存通知');
    expect(app.querySelector('.toasts')?.textContent).toContain('全螢幕儲存通知');
  });
});
