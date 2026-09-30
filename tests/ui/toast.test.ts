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
});
