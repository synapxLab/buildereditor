import type { Store } from '../core/Store';
import type { EventBus } from '../core/EventBus';
import type { SelectedNode, AssetConfig } from '../types';
import { PropertiesPanel } from './PropertiesPanel';
import { pushModal, popModal, installEscapeHandler } from './modalStack';

interface ModalOptions {
  store: Store;
  bus: EventBus;
  assets?: AssetConfig;
  container: HTMLElement;
}

const TYPE_LABELS: Record<string, string> = {
  section: 'Section',
  row: 'Ligne',
  column: 'Colonne',
  block: 'Bloc',
};

export class PropertiesModal {
  readonly overlay: HTMLElement;
  private titleEl: HTMLElement;
  private panel: PropertiesPanel;
  isOpen = false;

  constructor(private opts: ModalOptions) {
    this.panel = new PropertiesPanel({ store: opts.store, bus: opts.bus, assets: opts.assets });

    this.overlay = document.createElement('div');
    this.overlay.className = 'be-props-modal';
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-modal', 'true');
    this.overlay.style.display = 'none';

    const dialog = document.createElement('div');
    dialog.className = 'be-props-modal__dialog';

    // ── Header ──
    const header = document.createElement('div');
    header.className = 'be-props-modal__header';

    this.titleEl = document.createElement('span');
    this.titleEl.className = 'be-props-modal__title';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'be-props-modal__close';
    closeBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
    closeBtn.title = 'Fermer';
    closeBtn.setAttribute('aria-label', 'Fermer');
    closeBtn.addEventListener('click', () => this.close());

    header.appendChild(this.titleEl);
    header.appendChild(closeBtn);

    // ── Body ──
    const body = document.createElement('div');
    body.className = 'be-props-modal__body';
    body.appendChild(this.panel.el);

    dialog.appendChild(header);
    dialog.appendChild(body);
    this.overlay.appendChild(dialog);

    // Fermeture sur clic backdrop
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });

    installEscapeHandler();
    opts.container.appendChild(this.overlay);
  }

  open(node: SelectedNode, title?: string): void {
    this.titleEl.textContent = title ?? (TYPE_LABELS[node.type] ?? 'Propriétés') + ' — Propriétés';
    this.panel.render(node);
    this.overlay.style.display = 'flex';
    this.isOpen = true;
    pushModal(() => this.close());
  }

  close(): void {
    if (!this.isOpen) return;
    this.overlay.style.display = 'none';
    this.isOpen = false;
    popModal();
  }
}
