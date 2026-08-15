import type { Store } from '../core/Store';
import type { EventBus } from '../core/EventBus';
import type { DndManager } from '../core/DndManager';
import type { AssetConfig, BlocksConfig } from '../types';
import { getAllBlocks, getBlock } from '../blocks/registry';

export type SidebarTab = 'blocks' | 'layout' | 'design' | 'settings';

interface SidebarOptions {
  store: Store;
  bus: EventBus;
  dnd: DndManager;
  assets?: AssetConfig;
  blocks?: BlocksConfig;
}

interface ColumnPreset { label: string; widths: number[] }
interface ColumnPresetGroup { label: string; presets: ColumnPreset[] }

const COLUMN_PRESET_GROUPS: ColumnPresetGroup[] = [
  {
    label: 'Colonnes égales',
    presets: [
      { label: 'Conteneur', widths: [1] },
      { label: '2 colonnes', widths: [1, 1] },
      { label: '3 colonnes', widths: [1, 1, 1] },
      { label: '4 colonnes', widths: [1, 1, 1, 1] },
      { label: '5 colonnes', widths: [1, 1, 1, 1, 1] },
      { label: '6 colonnes', widths: [1, 1, 1, 1, 1, 1] },
    ],
  },
  {
    label: 'Asymétriques',
    presets: [
      { label: '40 / 60', widths: [2, 3] },
      { label: '60 / 40', widths: [3, 2] },
      { label: '20 / 80', widths: [1, 4] },
      { label: '80 / 20', widths: [4, 1] },
      { label: '30 / 70', widths: [3, 7] },
      { label: '70 / 30', widths: [7, 3] },
    ],
  },
  {
    label: '3 colonnes',
    presets: [
      { label: '25 / 25 / 50', widths: [1, 1, 2] },
      { label: '25 / 50 / 25', widths: [1, 2, 1] },
      { label: '50 / 25 / 25', widths: [2, 1, 1] },
      { label: '20 / 60 / 20', widths: [1, 3, 1] },
    ],
  },
  {
    label: '4 colonnes',
    presets: [
      { label: '50 / 16 / 16 / 16', widths: [3, 1, 1, 1] },
      { label: '16 / 16 / 16 / 50', widths: [1, 1, 1, 3] },
      { label: '16 / 50 / 16 / 16', widths: [1, 3, 1, 1] },
      { label: '16 / 16 / 50 / 16', widths: [1, 1, 3, 1] },
    ],
  },
  {
    label: 'Grille',
    presets: [
      { label: '2 : 1', widths: [2, 1] },
      { label: '1 : 2', widths: [1, 2] },
      { label: '3 : 1', widths: [3, 1] },
      { label: '1 : 3', widths: [1, 3] },
      { label: '4 : 1', widths: [4, 1] },
      { label: '1 : 4', widths: [1, 4] },
      { label: '1 : 2 : 1', widths: [1, 2, 1] },
      { label: '1 : 1 : 2', widths: [1, 1, 2] },
      { label: '2 : 1 : 2', widths: [2, 1, 2] },
      { label: '3 : 4', widths: [3, 4] },
    ],
  },
];

const FONT_OPTIONS = [
  { value: 'system-ui, -apple-system, sans-serif', label: 'Système (défaut)' },
  { value: 'Arial, Helvetica, sans-serif', label: 'Arial' },
  { value: 'Georgia, serif', label: 'Georgia' },
  { value: "'Times New Roman', serif", label: 'Times New Roman' },
  { value: 'Verdana, sans-serif', label: 'Verdana' },
  { value: "'Trebuchet MS', sans-serif", label: 'Trebuchet MS' },
  { value: 'Tahoma, sans-serif', label: 'Tahoma' },
  { value: "'Courier New', monospace", label: 'Courier New' },
];

const WEIGHT_OPTIONS = [
  { value: '400', label: 'Normal (400)' },
  { value: '500', label: 'Medium (500)' },
  { value: '600', label: 'Semi-bold (600)' },
  { value: '700', label: 'Gras (700)' },
];

export class Sidebar {
  el: HTMLElement;
  private activeTab: SidebarTab = 'blocks';

  constructor(private opts: SidebarOptions) {
    this.el = document.createElement('aside');
    this.el.className = 'be-sidebar';
    this.el.setAttribute('aria-label', 'Panneau latéral');

    this.renderTabs();
    this.renderContent();
  }

  private renderTabs(): void {
    const tabs = document.createElement('div');
    tabs.className = 'be-sidebar__tabs';

    const tabDefs: { id: SidebarTab; label: string; icon: string }[] = [
      { id: 'blocks', label: 'Contenu', icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>` },
      { id: 'layout', label: 'Mise en page', icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="3" x2="12" y2="21"/></svg>` },
      { id: 'settings', label: 'Paramètres', icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>` },
    ];

    for (const tab of tabDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `be-sidebar__tab${this.activeTab === tab.id ? ' be-sidebar__tab--active' : ''}`;
      btn.dataset.tab = tab.id;
      btn.innerHTML = `${tab.icon}<span>${tab.label}</span>`;
      btn.setAttribute('aria-label', tab.label);
      btn.addEventListener('click', () => {
        this.activeTab = tab.id;
        this.renderTabs();
        this.renderContent();
      });
      tabs.appendChild(btn);
    }

    const existing = this.el.querySelector('.be-sidebar__tabs');
    if (existing) existing.replaceWith(tabs);
    else this.el.prepend(tabs);
  }

  private renderContent(): void {
    const existing = this.el.querySelector('.be-sidebar__content');

    const content = document.createElement('div');
    content.className = 'be-sidebar__content';

    if (this.activeTab === 'blocks') {
      content.appendChild(this.buildBlocksTab());
    } else if (this.activeTab === 'layout') {
      content.appendChild(this.buildLayoutTab());
    } else if (this.activeTab === 'settings') {
      content.appendChild(this.buildSettingsTab());
    }

    if (existing) existing.replaceWith(content);
    else this.el.appendChild(content);
  }

  private buildBlocksTab(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'be-blocks-list';

    const title = document.createElement('div');
    title.className = 'be-blocks-list__title';
    title.textContent = 'Glissez un bloc dans le canvas';
    wrap.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'be-blocks-grid';

    // Filtrage selon BlocksConfig
    const cfg = this.opts.blocks;
    let blocks = getAllBlocks();
    if (cfg?.allow?.length) {
      // Liste blanche : respecter l'ordre déclaré dans allow
      const allowed = new Map(blocks.map(d => [d.type, d]));
      blocks = cfg.allow.flatMap(t => (allowed.has(t) ? [allowed.get(t)!] : []));
    } else if (cfg?.deny?.length) {
      const denied = new Set(cfg.deny);
      blocks = blocks.filter(d => !denied.has(d.type));
    }

    for (const def of blocks) {
      const item = document.createElement('div');
      item.className = 'be-block-item';
      item.setAttribute('tabindex', '0');
      item.setAttribute('aria-label', `Bloc ${def.label}`);
      item.innerHTML = `<span class="be-block-item__icon">${def.icon}</span><span class="be-block-item__label">${def.label}</span>`;
      this.opts.dnd.makeSidebarDraggable(item, def.type);

      // Click to add to first available column
      item.addEventListener('click', () => this.addBlockToCanvas(def.type));
      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.addBlockToCanvas(def.type); }
      });

      grid.appendChild(item);
    }

    wrap.appendChild(grid);
    return wrap;
  }

  private addBlockToCanvas(blockType: string): void {
    const doc = this.opts.store.getDocument();
    if (!doc.sections.length) {
      this.opts.store.addSection();
    }
    const doc2 = this.opts.store.getDocument();
    const section = doc2.sections[doc2.sections.length - 1];
    const row = section.rows[section.rows.length - 1];
    const col = row.columns[0];
    const def = getBlock(blockType);
    this.opts.store.addBlock(section.id, row.id, col.id, blockType, def?.defaultProps ?? {});
    this.opts.bus.emit('render');
  }

  private buildLayoutTab(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'be-layout-list';

    const title = document.createElement('div');
    title.className = 'be-blocks-list__title';
    title.textContent = 'Insérer une section';
    wrap.appendChild(title);

    for (let gi = 0; gi < COLUMN_PRESET_GROUPS.length; gi++) {
      const group = COLUMN_PRESET_GROUPS[gi];
      const { el: collapseEl, body } = this.makeCollapse(group.label, gi === 0);

      const grid = document.createElement('div');
      grid.className = 'be-layout-grid';

      for (const preset of group.presets) {
        const card = document.createElement('div');
        card.className = 'be-layout-card';
        card.setAttribute('tabindex', '0');
        card.setAttribute('aria-label', preset.label);
        card.setAttribute('title', preset.label);

        const preview = document.createElement('div');
        preview.className = 'be-layout-card__preview';
        preview.innerHTML = this.makeColumnPreviewSvg(preset.widths);

        const label = document.createElement('span');
        label.className = 'be-layout-card__label';
        label.textContent = preset.label;

        card.appendChild(preview);
        card.appendChild(label);

        const apply = () => this.applyColumnPreset(preset.widths);
        card.addEventListener('click', apply);
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); apply(); }
        });

        grid.appendChild(card);
      }

      body.appendChild(grid);
      wrap.appendChild(collapseEl);
    }

    return wrap;
  }

  private makeColumnPreviewSvg(widths: number[]): string {
    const total = widths.reduce((a, b) => a + b, 0);
    const gap = 3;
    const totalGap = gap * (widths.length - 1);
    let x = 0;
    const rects = widths.map((w, i) => {
      const wPct = (w / total) * (100 - totalGap / 10);
      const rect = `<rect x="${x.toFixed(2)}%" y="0" width="${(wPct - (i < widths.length - 1 ? 0.3 : 0)).toFixed(2)}%" height="100%" rx="2"/>`;
      x += wPct + (i < widths.length - 1 ? 0.3 : 0);
      return rect;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 20" preserveAspectRatio="none" class="be-layout-card__svg">${rects.join('')}</svg>`;
  }

  private applyColumnPreset(widths: number[]): void {
    const section = this.opts.store.addSection(undefined, widths.length);
    const doc = this.opts.store.getDocument();
    const s = doc.sections.find(sec => sec.id === section.id);
    if (!s) return;
    const row = s.rows[0];
    widths.forEach((width, i) => {
      if (row.columns[i]) {
        this.opts.store.updateColumn(s.id, row.id, row.columns[i].id, { width });
      }
    });
    this.opts.bus.emit('render');
  }

  // ─── Settings tab ─────────────────────────────────────────────────────────

  private buildSettingsTab(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'be-settings';

    const ps = this.opts.store.getPageStyles();

    // ── Style de page ────────────────────────────────────────────────────────
    const { el: pageEl, body: pageBody } = this.makeCollapse('Style de page', true);

    const maxWidthRow = this.makeFieldRow('Largeur max (px)');
    maxWidthRow.style.display = ps.layout === 'centered' ? '' : 'none';
    maxWidthRow.appendChild(this.makeNumberInput(ps.maxWidth, 320, 3840, 10, (v) => {
      this.opts.store.updatePageStyles({ maxWidth: v });
    }));

    const layoutRow = this.makeFieldRow('Mise en page');
    layoutRow.appendChild(this.makeSelect(
      [{ value: 'centered', label: 'Centré (largeur max)' }, { value: 'full', label: 'Pleine page' }],
      ps.layout,
      (v) => {
        this.opts.store.updatePageStyles({ layout: v as 'centered' | 'full' });
        maxWidthRow.style.display = v === 'centered' ? '' : 'none';
      },
    ));
    pageBody.appendChild(layoutRow);
    pageBody.appendChild(maxWidthRow);
    pageBody.appendChild(this.makeColorRow('Couleur de fond', ps.background, (v) => {
      this.opts.store.updatePageStyles({ background: v });
    }));
    wrap.appendChild(pageEl);

    // ── Texte général ─────────────────────────────────────────────────────────
    const { el: fontEl, body: fontBody } = this.makeCollapse('Texte général');
    const fontRow = this.makeFieldRow('Police globale');
    fontRow.appendChild(this.makeSelect(FONT_OPTIONS, ps.fontFamily, (v) => {
      this.opts.store.updatePageStyles({ fontFamily: v });
    }));
    fontBody.appendChild(fontRow);
    wrap.appendChild(fontEl);

    // ── Paragraphe ───────────────────────────────────────────────────────────
    const { el: pEl, body: pBody } = this.makeCollapse('Paragraphe');
    pBody.appendChild(this.makeInlineColorNumber(
      'Couleur', 'Taille (px)',
      ps.pColor, ps.pSize, 8, 72,
      (c) => this.opts.store.updatePageStyles({ pColor: c }),
      (n) => this.opts.store.updatePageStyles({ pSize: n }),
    ));
    const lineHRow = this.makeFieldRow('Hauteur de ligne');
    lineHRow.appendChild(this.makeRangeInput(ps.pLineHeight, 1, 3, 0.1, (v) => {
      this.opts.store.updatePageStyles({ pLineHeight: v });
    }));
    pBody.appendChild(lineHRow);
    wrap.appendChild(pEl);

    // ── Titres ───────────────────────────────────────────────────────────────
    wrap.appendChild(this.makeTitleCollapse(
      'Titre 1 (H1)', ps.h1Size, ps.h1Color, ps.h1Weight,
      (s) => this.opts.store.updatePageStyles({ h1Size: s }),
      (c) => this.opts.store.updatePageStyles({ h1Color: c }),
      (w) => this.opts.store.updatePageStyles({ h1Weight: w }),
    ));
    wrap.appendChild(this.makeTitleCollapse(
      'Titre 2 (H2)', ps.h2Size, ps.h2Color, ps.h2Weight,
      (s) => this.opts.store.updatePageStyles({ h2Size: s }),
      (c) => this.opts.store.updatePageStyles({ h2Color: c }),
      (w) => this.opts.store.updatePageStyles({ h2Weight: w }),
    ));
    wrap.appendChild(this.makeTitleCollapse(
      'Titre 3 (H3)', ps.h3Size, ps.h3Color, ps.h3Weight,
      (s) => this.opts.store.updatePageStyles({ h3Size: s }),
      (c) => this.opts.store.updatePageStyles({ h3Color: c }),
      (w) => this.opts.store.updatePageStyles({ h3Weight: w }),
    ));

    // ── Liens ─────────────────────────────────────────────────────────────────
    const { el: linkEl, body: linkBody } = this.makeCollapse('Liens');
    linkBody.appendChild(this.makeColorRow('Couleur', ps.linkColor, (v) => {
      this.opts.store.updatePageStyles({ linkColor: v });
    }));
    const decoRow = this.makeFieldRow('Décoration');
    decoRow.appendChild(this.makeSelect(
      [{ value: 'underline', label: 'Souligné' }, { value: 'none', label: 'Aucune' }],
      ps.linkDecoration,
      (v) => this.opts.store.updatePageStyles({ linkDecoration: v }),
    ));
    linkBody.appendChild(decoRow);
    wrap.appendChild(linkEl);

    // ── Labels ────────────────────────────────────────────────────────────────
    const { el: labelEl, body: labelBody } = this.makeCollapse('Labels');
    labelBody.appendChild(this.makeInlineColorNumber(
      'Couleur', 'Taille (px)',
      ps.labelColor, ps.labelSize, 8, 48,
      (c) => this.opts.store.updatePageStyles({ labelColor: c }),
      (n) => this.opts.store.updatePageStyles({ labelSize: n }),
    ));
    const labelWeightRow = this.makeFieldRow('Graisse');
    labelWeightRow.appendChild(this.makeSelect(WEIGHT_OPTIONS, String(ps.labelWeight), (v) => {
      this.opts.store.updatePageStyles({ labelWeight: Number(v) });
    }));
    labelBody.appendChild(labelWeightRow);
    wrap.appendChild(labelEl);

    // ── Import JSON ───────────────────────────────────────────────────────────
    const { el: importEl, body: importBody } = this.makeCollapse('Importer du contenu JSON');

    const textarea = document.createElement('textarea');
    textarea.className = 'be-settings__json-input';
    textarea.placeholder = '{ "version": 1, "sections": [...] }';
    textarea.rows = 4;
    importBody.appendChild(textarea);

    const importBtns = document.createElement('div');
    importBtns.className = 'be-settings__import-btns';

    const fileBtn = document.createElement('button');
    fileBtn.type = 'button';
    fileBtn.className = 'be-btn be-btn--sm be-btn--outline';
    fileBtn.textContent = 'Ouvrir un fichier…';
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => { textarea.value = reader.result as string; };
      reader.readAsText(file);
    });
    fileBtn.addEventListener('click', () => fileInput.click());

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.className = 'be-btn be-btn--sm be-btn--primary';
    loadBtn.textContent = 'Charger';

    const feedback = document.createElement('span');
    feedback.className = 'be-settings__feedback';

    loadBtn.addEventListener('click', () => {
      try {
        const doc = JSON.parse(textarea.value.trim());
        if (typeof doc !== 'object' || !Array.isArray(doc.sections)) throw new Error();
        this.opts.store.setDocument(doc);
        feedback.textContent = '✓ Contenu chargé';
        feedback.className = 'be-settings__feedback be-settings__feedback--ok';
        textarea.value = '';
      } catch {
        feedback.textContent = '✗ JSON invalide';
        feedback.className = 'be-settings__feedback be-settings__feedback--err';
      }
      setTimeout(() => { feedback.textContent = ''; }, 3000);
    });

    importBtns.appendChild(fileInput);
    importBtns.appendChild(fileBtn);
    importBtns.appendChild(loadBtn);
    importBody.appendChild(importBtns);
    importBody.appendChild(feedback);
    wrap.appendChild(importEl);

    // ── Zone de danger ────────────────────────────────────────────────────────
    const { el: dangerEl, body: dangerBody } = this.makeCollapse('Zone de danger');
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'be-btn be-btn--sm be-btn--danger';
    clearBtn.textContent = 'Réinitialiser le canvas';
    clearBtn.addEventListener('click', () => {
      if (confirm('Supprimer tout le contenu ?')) {
        this.opts.store.setDocument({ version: 1, sections: [] });
      }
    });
    dangerBody.appendChild(clearBtn);
    wrap.appendChild(dangerEl);

    return wrap;
  }

  // ─── Settings helpers ─────────────────────────────────────────────────────

  private makeCollapse(title: string, open = false): { el: HTMLElement; body: HTMLElement } {
    const el = document.createElement('div');
    el.className = `be-collapse${open ? ' be-collapse--open' : ''}`;

    const header = document.createElement('button');
    header.type = 'button';
    header.className = 'be-collapse__header';
    header.innerHTML = `<span>${title}</span><svg class="be-collapse__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>`;
    header.addEventListener('click', () => el.classList.toggle('be-collapse--open'));

    const body = document.createElement('div');
    body.className = 'be-collapse__body';

    el.appendChild(header);
    el.appendChild(body);
    return { el, body };
  }

  private makeTitleCollapse(
    title: string, size: number, color: string, weight: number,
    onSize: (v: number) => void, onColor: (v: string) => void, onWeight: (v: number) => void,
  ): HTMLElement {
    const { el, body } = this.makeCollapse(title);
    body.appendChild(this.makeInlineColorNumber(
      'Couleur', 'Taille (px)', color, size, 8, 120, onColor, onSize,
    ));
    const weightRow = this.makeFieldRow('Graisse');
    weightRow.appendChild(this.makeSelect(WEIGHT_OPTIONS, String(weight), (v) => onWeight(Number(v))));
    body.appendChild(weightRow);
    return el;
  }

  private makeFieldRow(label: string): HTMLElement {
    const row = document.createElement('div');
    row.className = 'be-settings__field-row';
    const lbl = document.createElement('label');
    lbl.className = 'be-settings__field-label';
    lbl.textContent = label;
    row.appendChild(lbl);
    return row;
  }

  private makeColorRow(label: string, value: string, onChange: (v: string) => void): HTMLElement {
    const row = this.makeFieldRow(label);
    const wrap = document.createElement('div');
    wrap.className = 'be-settings__color-wrap';
    const input = document.createElement('input');
    input.type = 'color';
    input.className = 'be-settings__color';
    input.value = value;
    input.addEventListener('input', () => onChange(input.value));
    const hex = document.createElement('span');
    hex.className = 'be-settings__color-hex';
    hex.textContent = value;
    input.addEventListener('input', () => { hex.textContent = input.value; });
    wrap.appendChild(input);
    wrap.appendChild(hex);
    row.appendChild(wrap);
    return row;
  }

  private makeInlineColorNumber(
    colorLabel: string, numLabel: string,
    colorVal: string, numVal: number, numMin: number, numMax: number,
    onColor: (v: string) => void, onNum: (v: number) => void,
  ): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'be-settings__inline-group';
    wrap.appendChild(this.makeColorRow(colorLabel, colorVal, onColor));
    const numRow = this.makeFieldRow(numLabel);
    numRow.appendChild(this.makeNumberInput(numVal, numMin, numMax, 1, onNum));
    wrap.appendChild(numRow);
    return wrap;
  }

  private makeSelect(
    options: { value: string; label: string }[],
    value: string,
    onChange: (v: string) => void,
  ): HTMLSelectElement {
    const select = document.createElement('select');
    select.className = 'be-field__select';
    for (const opt of options) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      if (opt.value === value) o.selected = true;
      select.appendChild(o);
    }
    select.addEventListener('change', () => onChange(select.value));
    return select;
  }

  private makeNumberInput(
    value: number, min: number, max: number, step: number,
    onChange: (v: number) => void,
  ): HTMLInputElement {
    const input = document.createElement('input');
    input.type = 'number';
    input.className = 'be-field__input';
    input.value = String(value);
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.addEventListener('input', () => {
      const v = parseFloat(input.value);
      if (!isNaN(v)) onChange(v);
    });
    return input;
  }

  private makeRangeInput(
    value: number, min: number, max: number, step: number,
    onChange: (v: number) => void,
  ): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'be-field__range-wrap';
    const input = document.createElement('input');
    input.type = 'range';
    input.className = 'be-field__range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    const val = document.createElement('span');
    val.className = 'be-field__range-val';
    val.textContent = String(value);
    input.addEventListener('input', () => {
      const v = parseFloat(input.value);
      val.textContent = String(v);
      onChange(v);
    });
    wrap.appendChild(input);
    wrap.appendChild(val);
    return wrap;
  }
}
