import type { BuilderOptions, BuilderDocument, Plugin, SelectedNode } from '../types';
import { EventBus } from './EventBus';
import { Store } from './Store';
import { History } from './History';
import { Serializer } from './Serializer';
import { DndManager } from './DndManager';
import { PluginManager } from '../plugins/PluginManager';
import { Sidebar } from '../ui/Sidebar';
import { Canvas } from '../ui/Canvas';
import { registerDefaultBlocks } from '../blocks/index';

export class BuilderEditor {
  private bus: EventBus;
  private store: Store;
  private history: History;
  private serializer: Serializer;
  private dnd: DndManager;
  private plugins: PluginManager;
  private sidebar: Sidebar;
  private canvas: Canvas;
  private root: HTMLElement;
  private undoBtn?: HTMLButtonElement;
  private redoBtn?: HTMLButtonElement;

  constructor(private opts: BuilderOptions) {
    if (!opts.mount) throw new Error('[BuilderEditor] Option "mount" requise.');

    // ── Core ──
    this.bus = new EventBus();
    this.store = new Store(this.bus, opts.initialJson);
    this.history = new History(this.store, this.bus);
    this.serializer = new Serializer();
    this.dnd = new DndManager(this.store, this.bus);
    this.plugins = new PluginManager();

    // ── Register built-in blocks ──
    registerDefaultBlocks();

    // ── Register extra plugins ──
    if (opts.plugins) {
      for (const p of opts.plugins) this.use(p);
    }

    // ── Build UI ──
    this.root = document.createElement('div');
    this.root.className = 'be-root';
    if (opts.theme) this.applyTheme(opts.theme);

    this.root.appendChild(this.buildTopbar());

    const workspace = document.createElement('div');
    workspace.className = 'be-workspace';

    this.sidebar = new Sidebar({ store: this.store, bus: this.bus, dnd: this.dnd, assets: opts.assets });
    this.canvas = new Canvas({ store: this.store, bus: this.bus, dnd: this.dnd, assets: opts.assets });

    workspace.appendChild(this.sidebar.el);
    workspace.appendChild(this.canvas.el);
    this.root.appendChild(workspace);

    opts.mount.appendChild(this.root);

    // ── Keyboard shortcuts ──
    this.root.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); this.undo(); }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.shiftKey && e.key === 'z'))) { e.preventDefault(); this.redo(); }
    });

    // ── History ──
    this.history.init();
    this.bus.on<{ canUndo: boolean; canRedo: boolean }>('history:update', ({ canUndo, canRedo }) => {
      if (this.undoBtn) this.undoBtn.disabled = !canUndo;
      if (this.redoBtn) this.redoBtn.disabled = !canRedo;
    });
  }

  // ── Public API ────────────────────────────────────────────────────────────

  on<T = unknown>(event: string, handler: (payload: T) => void): () => void {
    return this.bus.on(event, handler);
  }

  off<T = unknown>(event: string, handler: (payload: T) => void): void {
    this.bus.off(event, handler);
  }

  getJson(): BuilderDocument {
    return this.store.getDocument();
  }

  setJson(doc: BuilderDocument): void {
    this.store.setDocument(doc);
  }

  toHtml(): string {
    return this.serializer.toHtml(this.store.getDocument());
  }

  undo(): void {
    this.history.undo();
  }

  redo(): void {
    this.history.redo();
  }

  use(plugin: Plugin): this {
    this.plugins.install(plugin, this);
    return this;
  }

  destroy(): void {
    this.bus.destroy();
    this.root.remove();
  }

  // ── Topbar ────────────────────────────────────────────────────────────────

  private buildTopbar(): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'be-topbar';

    // Left: title
    const title = document.createElement('div');
    title.className = 'be-topbar__title';
    title.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg> Builder Editor`;
    bar.appendChild(title);

    // Center: undo/redo
    const center = document.createElement('div');
    center.className = 'be-topbar__actions';

    this.undoBtn = this.makeTopBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l4-4-4-4"/><path d="M7 5H14a7 7 0 010 14H7"/></svg>`,
      'Annuler (Ctrl+Z)',
      () => this.undo(),
    );
    this.undoBtn.disabled = true;

    this.redoBtn = this.makeTopBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 9l-4-4 4-4"/><path d="M17 5H10a7 7 0 000 14h7"/></svg>`,
      'Rétablir (Ctrl+Y)',
      () => this.redo(),
    );
    this.redoBtn.disabled = true;

    center.appendChild(this.undoBtn);
    center.appendChild(this.redoBtn);
    bar.appendChild(center);

    // Right: export/preview
    const right = document.createElement('div');
    right.className = 'be-topbar__right';

    const previewBtn = this.makeTopBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
      'Aperçu HTML',
      () => this.openPreview(),
    );
    previewBtn.innerHTML += ' <span>Aperçu</span>';

    const exportBtn = this.makeTopBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
      'Exporter JSON',
      () => this.downloadJson(),
    );
    exportBtn.innerHTML += ' <span>Export</span>';
    exportBtn.className += ' be-btn--primary';

    right.appendChild(previewBtn);
    right.appendChild(exportBtn);
    bar.appendChild(right);

    return bar;
  }

  private makeTopBtn(icon: string, label: string, fn: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'be-topbar__btn';
    btn.innerHTML = icon;
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.addEventListener('click', fn);
    return btn;
  }

  private openPreview(): void {
    const html = this.toHtml();
    const win = window.open('', '_blank');
    if (win) { win.document.write(html); win.document.close(); }
  }

  private downloadJson(): void {
    const json = JSON.stringify(this.getJson(), null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'builder-content.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  private applyTheme(theme: Record<string, string>): void {
    for (const [key, value] of Object.entries(theme)) {
      this.root.style.setProperty(`--be-${key}`, value);
    }
  }
}
