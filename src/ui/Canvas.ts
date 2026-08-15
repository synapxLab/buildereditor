import type { Store } from '../core/Store';
import type { EventBus } from '../core/EventBus';
import type { DndManager } from '../core/DndManager';
import type { AssetConfig, Section, Row, Column, Block, SelectedNode, PageStyles } from '../types';
import { getBlock } from '../blocks/registry';
import { attachBlockToolbar } from './BlockToolbar';
import type { PropertiesModal } from './PropertiesModal';

/** Applique les classes CSS personnalisées issues de props.customClass */
function applyCustomClass(el: HTMLElement, value: unknown): void {
  if (!value) return;
  const classes = String(value).trim().split(/\s+/).filter(Boolean);
  if (classes.length) el.classList.add(...classes);
}

/** Applique l'ID HTML personnalisé issu de props.customId */
function applyCustomId(el: HTMLElement, value: unknown): void {
  if (!value) return;
  const id = String(value).trim();
  if (id) el.id = id;
}

interface CanvasOptions {
  store: Store;
  bus: EventBus;
  dnd: DndManager;
  assets?: AssetConfig;
  getHtml?: () => string;
  modal?: PropertiesModal;
}

export class Canvas {
  el: HTMLElement;
  private styleEl: HTMLStyleElement;
  private previewActive = false;
  private previewIframeEl: HTMLIFrameElement | null = null;

  constructor(private opts: CanvasOptions) {
    this.el = document.createElement('div');
    this.el.className = 'be-canvas-wrap';

    // ── Scoped page styles ──
    this.styleEl = document.createElement('style');
    this.styleEl.id = 'be-page-styles';
    document.head.appendChild(this.styleEl);
    this.applyPageStyles(this.opts.store.getPageStyles());

    this.opts.bus.on<PageStyles>('styles:update', (styles) => {
      this.applyPageStyles(styles);
    });

    // ── Render events ──
    this.opts.bus.on('render', () => this.render());
    this.opts.bus.on<string>('viewport', (vp) => {
      this.el.dataset.viewport = vp;
      if (this.previewIframeEl) {
        const widths: Record<string, string> = { desktop: '100%', tablet: '768px', mobile: '375px' };
        this.previewIframeEl.style.maxWidth = widths[vp] ?? '100%';
      }
    });

    // ── Preview toggle ──
    this.opts.bus.on('preview:toggle', () => this.togglePreview());

    this.render();
  }

  render(): void {
    if (this.previewActive) return;
    const doc = this.opts.store.getDocument();
    this.el.innerHTML = '';

    if (!doc.sections.length) {
      this.el.appendChild(this.buildEmpty());
      return;
    }

    for (const section of doc.sections) {
      this.el.appendChild(this.buildSection(section));
    }

    this.el.appendChild(this.buildAddSectionBar());
  }

  // ─── Page styles injection ────────────────────────────────────────────────

  private applyPageStyles(ps: PageStyles): void {
    const s = '.be-canvas-wrap';
    this.styleEl.textContent = `
      ${s} { font-family: ${ps.fontFamily}; background: ${ps.background}; }
      ${s} p { font-size: ${ps.pSize}px; color: ${ps.pColor}; line-height: ${ps.pLineHeight}; }
      ${s} h1 { font-size: ${ps.h1Size}px; color: ${ps.h1Color}; font-weight: ${ps.h1Weight}; }
      ${s} h2 { font-size: ${ps.h2Size}px; color: ${ps.h2Color}; font-weight: ${ps.h2Weight}; }
      ${s} h3 { font-size: ${ps.h3Size}px; color: ${ps.h3Color}; font-weight: ${ps.h3Weight}; }
      ${s} a { color: ${ps.linkColor}; text-decoration: ${ps.linkDecoration}; }
      ${s} label { font-size: ${ps.labelSize}px; color: ${ps.labelColor}; font-weight: ${ps.labelWeight}; }
    `;
  }

  // ─── Preview overlay ──────────────────────────────────────────────────────

  private togglePreview(): void {
    this.previewActive = !this.previewActive;
    if (this.previewActive) {
      this.showPreview();
    } else {
      this.hidePreview();
    }
  }

  private showPreview(): void {
    this.el.scrollTop = 0;
    this.el.style.overflowY = 'hidden';

    const overlay = document.createElement('div');
    overlay.className = 'be-preview-overlay';
    overlay.id = 'be-preview-overlay';

    const iframeWrap = document.createElement('div');
    iframeWrap.className = 'be-preview-iframe-wrap';

    this.previewIframeEl = document.createElement('iframe');
    this.previewIframeEl.className = 'be-preview-iframe';
    this.previewIframeEl.srcdoc = this.opts.getHtml?.() ?? '';
    iframeWrap.appendChild(this.previewIframeEl);

    overlay.appendChild(iframeWrap);
    this.el.appendChild(overlay);
  }

  private hidePreview(): void {
    this.el.style.overflowY = '';
    const overlay = this.el.querySelector('#be-preview-overlay');
    if (overlay) overlay.remove();
    this.previewIframeEl = null;
  }

  // ─── Section ─────────────────────────────────────────────────────────────

  private buildSection(section: Section): HTMLElement {
    const el = document.createElement('div');
    el.className = 'be-section';
    el.dataset.sectionId = section.id;
    el.style.background = section.props.background ?? '#ffffff';
    el.style.padding = section.props.padding ?? '20px 0';
    applyCustomId(el, section.props.customId);
    applyCustomClass(el, section.props.customClass);

    // Section toolbar
    const sectionBar = this.buildSectionToolbar(section);
    el.appendChild(sectionBar);

    // Rows
    for (const row of section.rows) {
      el.appendChild(this.buildRow(row, section));
    }

    // Add row button
    el.appendChild(this.buildAddRowBtn(section));

    // Click on section background → select section
    el.addEventListener('click', (e) => {
      if (e.target === el || (e.target as HTMLElement).classList.contains('be-section')) {
        this.opts.store.select({ type: 'section', id: section.id });
        this.highlightSelected(el, 'section');
      }
    });

    return el;
  }

  private buildSectionToolbar(section: Section): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'be-section-toolbar';

    const label = document.createElement('span');
    label.className = 'be-section-toolbar__label';
    label.textContent = 'Section';
    bar.appendChild(label);

    const actions: { icon: string; label: string; fn: () => void }[] = [
      { icon: icons.up, label: 'Monter', fn: () => { this.opts.store.moveSectionUp(section.id); this.render(); } },
      { icon: icons.down, label: 'Descendre', fn: () => { this.opts.store.moveSectionDown(section.id); this.render(); } },
      { icon: icons.duplicate, label: 'Dupliquer', fn: () => { this.opts.store.duplicateSection(section.id); this.render(); } },
      { icon: icons.settings, label: 'Propriétés', fn: () => { this.opts.modal?.open({ type: 'section', id: section.id }, 'Section — Propriétés'); } },
      { icon: icons.delete, label: 'Supprimer', fn: () => { this.opts.store.removeSection(section.id); this.render(); } },
    ];

    for (const a of actions) {
      const btn = this.makeBtn(a.icon, a.label, a.fn);
      bar.appendChild(btn);
    }

    // Cliquer sur le label de la barre ouvre la modale de propriétés.
    // Les boutons appellent e.stopPropagation() donc ils ne déclenchent pas ceci.
    bar.addEventListener('click', (e) => {
      e.stopPropagation();
      this.opts.modal?.open({ type: 'section', id: section.id }, 'Section — Propriétés');
    });

    return bar;
  }

  // ─── Row ────────────────────────────────────────────────────────────────

  private buildRow(row: Row, section: Section): HTMLElement {
    const el = document.createElement('div');
    el.className = 'be-row';
    el.dataset.rowId = row.id;
    el.style.gap = `${row.props.gap ?? 16}px`;
    if (row.props.background) el.style.background = row.props.background as string;
    if (row.props.padding) el.style.padding = row.props.padding as string;
    applyCustomId(el, row.props.customId);
    applyCustomClass(el, row.props.customClass);

    for (const col of row.columns) {
      el.appendChild(this.buildColumn(col, row, section));
    }

    el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).classList.contains('be-row')) {
        this.highlightSelected(el, 'row');
        this.opts.modal?.open({ type: 'row', id: row.id, sectionId: section.id }, 'Ligne — Propriétés');
      }
    });

    return el;
  }

  // ─── Column ──────────────────────────────────────────────────────────────

  private buildColumn(col: Column, row: Row, section: Section): HTMLElement {
    const el = document.createElement('div');
    el.className = 'be-column';
    el.dataset.columnId = col.id;
    el.style.flex = String(col.props.width ?? 1);
    if (col.props.padding) el.style.padding = col.props.padding as string;
    if (col.props.verticalAlign) el.style.alignSelf = col.props.verticalAlign as string;
    applyCustomId(el, col.props.customId);
    applyCustomClass(el, col.props.customClass);

    // Make droppable
    this.opts.dnd.makeColumnDroppable(el, section.id, row.id, col.id, (type) => {
      const def = getBlock(type);
      return def?.defaultProps ?? {};
    });

    // Render blocks
    for (const block of col.blocks) {
      el.appendChild(this.buildBlock(block, col, row, section));
    }

    // Empty drop hint
    if (!col.blocks.length) {
      const hint = document.createElement('div');
      hint.className = 'be-column__empty';
      hint.textContent = 'Glissez un bloc ici';
      el.appendChild(hint);
    }

    el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).classList.contains('be-column') ||
          (e.target as HTMLElement).classList.contains('be-column__empty')) {
        this.highlightSelected(el, 'column');
        this.opts.modal?.open({ type: 'column', id: col.id, sectionId: section.id, rowId: row.id }, 'Colonne — Propriétés');
      }
    });

    return el;
  }

  // ─── Block ───────────────────────────────────────────────────────────────

  private buildBlock(block: Block, _col: Column, _row: Row, _section: Section): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'be-block';
    wrapper.dataset.blockId = block.id;
    wrapper.setAttribute('tabindex', '0');

    const def = getBlock(block.type);
    if (!def) {
      wrapper.innerHTML = `<div class="be-block__unknown">Bloc inconnu : ${block.type}</div>`;
      return wrapper;
    }

    const content = def.render(block, {
      editable: true,
      assets: this.opts.assets,
      onUpdate: (props) => {
        // noRender=true : mise à jour du store sans reconstruire le canvas,
        // ce qui évite de perdre le curseur pendant la saisie.
        this.opts.store.updateBlock(block.id, props, true);
      },
    });
    content.className += ' be-block__content';
    applyCustomId(content, block.props.customId);
    applyCustomClass(content, block.props.customClass);
    wrapper.appendChild(content);

    // Toolbar
    const toolbar = attachBlockToolbar({
      store: this.opts.store,
      bus: this.opts.bus,
      blockId: block.id,
      blockEl: wrapper,
      modal: this.opts.modal,
    });
    wrapper.appendChild(toolbar);

    // DnD
    this.opts.dnd.makeBlockDraggable(wrapper, block.id);

    // Selection
    wrapper.addEventListener('click', (e) => {
      e.stopPropagation();
      const sel: SelectedNode = { type: 'block', id: block.id };
      this.opts.store.select(sel);
      document.querySelectorAll('.be-block--selected').forEach(el => el.classList.remove('be-block--selected'));
      wrapper.classList.add('be-block--selected');
    });

    wrapper.addEventListener('keydown', (e) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (document.activeElement === wrapper) {
          this.opts.store.removeBlock(block.id);
          this.render();
        }
      }
    });

    return wrapper;
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private buildEmpty(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'be-canvas-empty';
    el.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="48" height="48">
        <rect x="3" y="3" width="18" height="18" rx="3"/>
        <line x1="12" y1="8" x2="12" y2="16"/>
        <line x1="8" y1="12" x2="16" y2="12"/>
      </svg>
      <h3>Canvas vide</h3>
      <p>Glissez un bloc depuis la sidebar, ou ajoutez une section.</p>
      <button type="button" class="be-btn be-btn--primary" id="be-add-first-section">
        Ajouter une section
      </button>`;
    el.querySelector('#be-add-first-section')?.addEventListener('click', () => {
      this.opts.store.addSection();
      this.render();
    });
    return el;
  }

  private buildAddSectionBar(): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'be-add-section-bar';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'be-add-section-bar__btn';
    btn.innerHTML = `${icons.plus} Ajouter une section`;
    btn.addEventListener('click', () => {
      const doc = this.opts.store.getDocument();
      const lastId = doc.sections[doc.sections.length - 1]?.id;
      this.opts.store.addSection(lastId);
      this.render();
    });
    bar.appendChild(btn);
    return bar;
  }

  private buildAddRowBtn(section: Section): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'be-add-row-wrap';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'be-add-row-btn';
    btn.innerHTML = `${icons.plus} Ajouter une ligne`;
    btn.addEventListener('click', () => {
      this.opts.store.addRow(section.id);
      this.render();
    });
    wrap.appendChild(btn);
    return wrap;
  }

  private makeBtn(icon: string, label: string, fn: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'be-section-toolbar__btn';
    btn.innerHTML = icon;
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
    return btn;
  }

  private highlightSelected(el: HTMLElement, type: string): void {
    document.querySelectorAll('.be-selected').forEach(e => e.classList.remove('be-selected'));
    document.querySelectorAll('.be-block--selected').forEach(e => e.classList.remove('be-block--selected'));
    el.classList.add('be-selected', `be-selected--${type}`);
  }
}

const icons = {
  up: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="18 15 12 9 6 15"/></svg>`,
  down: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="6 9 12 15 18 9"/></svg>`,
  duplicate: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>`,
  delete: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M9 6V4h6v2"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
};
