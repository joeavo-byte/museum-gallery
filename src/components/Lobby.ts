import { getLocale, setLocale, t, type SupportedLocale, trackEvent } from '../theme';

export interface LobbyCallbacks {
  onEnterFreeExplore: () => void;
  onStartGuidedTour: () => void;
}

export class Lobby {
  private root: HTMLDivElement;

  constructor(callbacks: LobbyCallbacks) {
    this.root = document.createElement('div');
    this.root.id = 'museum-lobby';
    this.root.className = 'museum-lobby';

    this.root.innerHTML = `
      <div class="museum-lobby-card" role="dialog" aria-label="${t('appTitle')}">
        <div class="museum-lobby-top">
          <div class="museum-logo-badge">[${t('clientLogoPlaceholder')}]</div>
          <label class="museum-lang-wrap">
            <span>${t('languageLabel')}</span>
            <select class="museum-lang-select" aria-label="${t('languageLabel')}">
              <option value="en"${getLocale() === 'en' ? ' selected' : ''}>English</option>
            </select>
          </label>
        </div>

        <div class="museum-lobby-hero">
          <p class="museum-step-pill">${t('step1Banner')}</p>
          <h1 class="museum-title">${t('appTitle')}</h1>
          <p class="museum-subtitle">
            Inspect scale-accurate architectural landmarks and planetary models in your space.
          </p>
        </div>

        <div class="museum-lobby-actions">
          <button type="button" class="museum-btn museum-btn-primary" data-action="tour">
            ${t('startGuidedTour')}
          </button>
          <button type="button" class="museum-btn museum-btn-secondary" data-action="explore">
            ${t('freeExplore')}
          </button>
        </div>

        <p class="museum-footer">${t('footerNote')}</p>
      </div>
    `;

    const select = this.root.querySelector<HTMLSelectElement>('.museum-lang-select');
    select?.addEventListener('change', () => {
      setLocale(select.value as SupportedLocale);
    });

    const tourBtn = this.root.querySelector<HTMLButtonElement>('[data-action="tour"]');
    tourBtn?.addEventListener('click', () => {
      trackEvent('tour_started', { step: 1 });
      this.hide();
      callbacks.onStartGuidedTour();
    });

    const exploreBtn = this.root.querySelector<HTMLButtonElement>('[data-action="explore"]');
    exploreBtn?.addEventListener('click', () => {
      this.hide();
      callbacks.onEnterFreeExplore();
    });

    document.body.appendChild(this.root);
  }

  show(): void {
    this.root.classList.remove('museum-lobby-hidden');
  }

  hide(): void {
    this.root.classList.add('museum-lobby-hidden');
  }

  dispose(): void {
    this.root.remove();
  }
}
