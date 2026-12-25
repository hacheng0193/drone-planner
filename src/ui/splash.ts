import { t, type Lang } from '../i18n';
import { el } from '../util/dom';
import { LOGO_SVG } from './icons';
import { createOrb, ORB_ACCENT } from './orb';

/**
 * Full-screen cover shown while the 3D scene loads. For first-time visitors it also asks which
 * language to use, so the wait is not wasted; its own text is bilingual because no language is chosen yet.
 */
export class Splash {
  private readonly root = el('div', 'splash');
  private readonly status = el('span', undefined, 'Loading the 3D map… · 3D 地圖載入中…');
  private readonly choices = el('div', 'splash-choices');
  private readonly prompt = el('p', 'splash-prompt', 'Choose a language · 選擇語言');
  private readonly orb = createOrb(32, ORB_ACCENT);

  constructor() {
    const statusRow = el('div', 'splash-status');
    statusRow.append(this.orb.canvas, this.status);
    const mark = el('div', 'splash-mark');
    mark.innerHTML = LOGO_SVG;
    this.root.append(mark, el('h1', undefined, 'Drone Preview · 空拍預演'), this.prompt, this.choices, statusRow);
    document.body.append(this.root);
  }

  /** Resolves with the language the visitor clicks. */
  chooseLanguage(): Promise<Lang> {
    return new Promise((resolve) => {
      for (const [lang, label] of [['en', 'English'], ['zh-Hant', '繁體中文']] as const) {
        const button = el('button', undefined, label);
        button.type = 'button';
        button.dataset.lang = lang;
        button.lang = lang === 'en' ? 'en' : 'zh-Hant';
        button.addEventListener('click', () => resolve(lang));
        this.choices.append(button);
      }
      (this.choices.firstElementChild as HTMLElement | null)?.focus();
    });
  }

  /** Called once the language is set: drops the picker and shows the loading text in that language. */
  showLoading(): void {
    this.prompt.remove();
    this.choices.remove();
    this.status.textContent = t('splash.loading');
  }

  dismiss(): void {
    this.root.classList.add('done');
    setTimeout(() => this.orb.destroy(), 600);
    this.root.addEventListener('transitionend', () => this.root.remove(), { once: true });
    setTimeout(() => this.root.remove(), 600);
  }
}
