import type { Store } from '../core/Store';
import type { EventBus } from '../core/EventBus';
import type { DndManager } from '../core/DndManager';
import type { AssetConfig, SelectedNode } from '../types';
import { getAllBlocks } from '../blocks/registry';
import { PropertiesPanel } from './PropertiesPanel';

export type SidebarTab = 'blocks' | 'layout' | 'design' | 'settings';

interface SidebarOptions {
  store: Store;
  bus: EventBus;
  dnd: DndManager;
  assets?: AssetConfig;
}

const LAYOUT_PRESETS = [
  { label: '1 colonne', cols: 1, icon: '▮' },
  { label: '2 colonnes', cols: 2, icon: '▮▮' },
  { label: '3 colonnes', cols: 3, icon: '▮▮▮' },
  { label: '4 colonnes', cols: 4, icon: '▮▮▮▮' },
  { label: '1/3 + 2/3', cols: -1, icon: '▯▮', custom: [4, 8] },
  { label: '2/3 + 1/3', cols: -1, icon: '▮▯', custom: [8, 4] },
];

export class Sidebar {
  el: HTMLElement;
  private activeTab: SidebarTab = 'blocks';
  private propertiesPanel: PropertiesPanel;
  private showingProps = false;

  constructor(private opts: SidebarOptions) {
    this.propertiesPanel = new PropertiesPanel({ store: opts.store, bus: opts.bus, assets: opts.assets });

    this.el = document.createElement('aside');
    this.el.className = 'be-sidebar';
    this.el.setAttribute('aria-label', 'Panneau latéral');

    this.renderTabs();
    this.renderContent();

    // Switch to properties when something is selected
    this.opts.bus.on<SelectedNode | null>('select', (node) => {
      if (node) {
        this.showingProps = true;
        this.renderContent();
      } else {
        this.showingProps = false;
        this.renderContent();
      }
    });
  }

  private renderTabs(): void {
    const tabs = document.createElement('div');
    tabs.className = 'be-sidebar__tabs';

    const tabDefs: { id: SidebarTab; label: string; icon: string }[] = [
      { id: 'blocks', label: 'Contenu', icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>` },
      { id: 'layout', label: 'Mise en page', icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="3" x2="12" y2="21"/></svg>` },
      { id: 'design', label: 'Design', icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 2a10 10 0 010 20"/><path d="M12 2v20"/></svg>` },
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
        this.showingProps = false;
        this.opts.bus.emit('select', null);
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

    if (this.showingProps) {
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'be-sidebar__back';
      backBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg> Retour`;
      backBtn.addEventListener('click', () => {
        this.showingProps = false;
        this.opts.bus.emit('select', null);
        this.renderContent();
      });
      content.appendChild(backBtn);
      content.appendChild(this.propertiesPanel.el);
    } else if (this.activeTab === 'blocks') {
      content.appendChild(this.buildBlocksTab());
    } else if (this.activeTab === 'layout') {
      content.appendChild(this.buildLayoutTab());
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'be-sidebar__placeholder';
      placeholder.textContent = this.activeTab === 'design' ? 'Design (bientôt disponible)' : 'Paramètres (bientôt disponible)';
      content.appendChild(placeholder);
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

    for (const def of getAllBlocks()) {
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
    const { getBlock } = require('../blocks/registry');
    const def = getBlock(blockType);
    this.opts.store.addBlock(section.id, row.id, col.id, blockType, def?.defaultProps ?? {});
    this.opts.bus.emit('render');
  }

  private buildLayoutTab(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'be-layout-list';

    const title = document.createElement('div');
    title.className = 'be-blocks-list__title';
    title.textContent = 'Ajouter une section';
    wrap.appendChild(title);

    for (const preset of LAYOUT_PRESETS) {
      const item = document.createElement('div');
      item.className = 'be-layout-item';
      item.setAttribute('tabindex', '0');
      item.setAttribute('aria-label', preset.label);

      const cols = preset.custom
        ? preset.custom.map(w => `<div class="be-layout-item__col" style="flex:${w}">${w}/12</div>`).join('')
        : Array.from({ length: preset.cols > 0 ? preset.cols : 2 }, () => `<div class="be-layout-item__col"></div>`).join('');

      item.innerHTML = `<div class="be-layout-item__preview">${cols}</div><span>${preset.label}</span>`;

      item.addEventListener('click', () => {
        if (preset.custom) {
          this.addCustomSection(preset.custom);
        } else {
          this.opts.store.addSection(undefined, preset.cols);
          this.opts.bus.emit('render');
        }
      });
      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          item.click();
        }
      });

      wrap.appendChild(item);
    }

    return wrap;
  }

  private addCustomSection(colWidths: number[]): void {
    const section = this.opts.store.addSection();
    // The default section has 1 column. We need to replace the row with custom columns.
    const doc = this.opts.store.getDocument();
    const s = doc.sections.find(s => s.id === section.id);
    if (!s) return;

    // Remove the auto row and add custom one
    this.opts.store.removeRow(section.id, s.rows[0].id);

    const { nanoid } = require('../utils/nanoid');
    const row = {
      id: nanoid(),
      props: { gap: 16 },
      columns: colWidths.map(w => ({ id: nanoid(), props: { width: w }, blocks: [] })),
    };
    // Directly update via store private - use addRow with custom logic instead
    this.opts.store.addRow(section.id, colWidths.length);

    // Actually let's just set the row widths after the fact
    this.opts.bus.emit('render');
  }
}
