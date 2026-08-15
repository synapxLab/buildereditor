import type { BuilderOptions, BuilderDocument, Plugin, EditorMode } from '../types';
import { EventBus } from './EventBus';
import { Store } from './Store';
import { History } from './History';
import { Serializer } from './Serializer';
import { DndManager } from './DndManager';
import { PluginManager } from '../plugins/PluginManager';
import { Sidebar } from '../ui/Sidebar';
import { Canvas } from '../ui/Canvas';
import { registerDefaultBlocks } from '../blocks/index';
import { SourceEditor } from '../ui/SourceEditor';
import { MarkdownEditor } from '../ui/MarkdownEditor';
import { WysiwygEditor } from '../ui/WysiwygEditor';
import { PropertiesModal } from '../ui/PropertiesModal';
import { CssEditor } from '../ui/CssEditor';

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

  // Mode tracking
  private sourceActive = false;
  private markdownActive = false;
  private previewActive = false;
  private wysiwygActive = false;

  // Editors
  private sourceEditor!: SourceEditor;
  private markdownEditor!: MarkdownEditor;
  private wysiwygEditor!: WysiwygEditor;
  private propsModal!: PropertiesModal;

  // Topbar mode buttons
  private builderBtnEl!: HTMLButtonElement;
  private markdownBtnEl!: HTMLButtonElement;
  private wysiwygBtnEl!: HTMLButtonElement;

  // Builder sub-header
  private builderBarEl!: HTMLElement;

  // Configuration helpers
  private textareaEl?: HTMLTextAreaElement;

  // CSS Editor
  private cssEditor!: CssEditor;
  private userCssEl!: HTMLStyleElement;

  constructor(private opts: BuilderOptions) {
    if (!opts.mount) throw new Error('[BuilderEditor] Option "mount" requise.');

    // ── Core ──
    this.bus = new EventBus();
    this.store = new Store(this.bus, opts.initialJson);
    this.history = new History(this.store, this.bus);
    this.serializer = new Serializer();
    this.dnd = new DndManager(this.store, this.bus);
    this.plugins = new PluginManager();

    registerDefaultBlocks();

    if (opts.plugins) {
      for (const p of opts.plugins) this.use(p);
    }

    // ── Build UI ──
    this.root = document.createElement('div');
    this.root.className = 'be-root';
    if (opts.theme) this.applyTheme(opts.theme);

    // ── CSS personnalisé : <style> injecté dans <head> ──
    this.userCssEl = document.createElement('style');
    this.userCssEl.id = `be-user-css-${Math.random().toString(36).slice(2)}`;
    this.userCssEl.textContent = opts.initialJson?.customCss ?? '';
    document.head.appendChild(this.userCssEl);

    // PropertiesModal doit être créé avant Canvas pour lui être passé
    this.propsModal = new PropertiesModal({
      store: this.store,
      bus: this.bus,
      assets: opts.assets,
      container: this.root,
    });

    this.root.appendChild(this.buildTopbar());
    this.root.appendChild(this.buildBuilderBar());

    const workspace = document.createElement('div');
    workspace.className = 'be-workspace';

    this.sidebar = new Sidebar({ store: this.store, bus: this.bus, dnd: this.dnd, assets: opts.assets, blocks: opts.blocks });
    this.canvas = new Canvas({
      store: this.store,
      bus: this.bus,
      dnd: this.dnd,
      assets: opts.assets,
      getHtml: () => this.toHtml(),
      modal: this.propsModal,
    });

    this.sourceEditor = new SourceEditor(() => this.toggleSourceMode());
    this.sourceEditor.el.style.display = 'none';

    this.markdownEditor = new MarkdownEditor(() => this.toggleMarkdownMode(), opts.markdown);
    this.markdownEditor.el.style.display = 'none';

    this.wysiwygEditor = new WysiwygEditor();
    this.wysiwygEditor.el.style.display = 'none';

    // ── CssEditor — dernier flex-item du workspace (pousse le canvas, pas la sidebar) ──
    this.cssEditor = new CssEditor(workspace);

    workspace.appendChild(this.sidebar.el);
    workspace.appendChild(this.canvas.el);
    workspace.appendChild(this.sourceEditor.el);
    workspace.appendChild(this.markdownEditor.el);
    workspace.appendChild(this.wysiwygEditor.el);
    workspace.appendChild(this.cssEditor.el);
    this.root.appendChild(workspace);

    opts.mount.appendChild(this.root);
    // Synchroniser <style> quand le CSS change (via éditeur ou setDocument)
    this.bus.on<string>('customcss', (css) => {
      this.userCssEl.textContent = css;
    });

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

    // ── Textarea replacement ──────────────────────────────────────────────────
    if (opts.replaceTextarea) {
      const el = typeof opts.replaceTextarea === 'string'
        ? document.querySelector<HTMLTextAreaElement>(opts.replaceTextarea)
        : opts.replaceTextarea;
      if (el instanceof HTMLTextAreaElement) {
        this.textareaEl = el;
        el.style.display = 'none';
      }
    }

    // ── Permanent toolbar ─────────────────────────────────────────────────────
    if (opts.permanentToolbar) {
      this.root.classList.add('be-root--permanent-toolbar');
    }

    // ── Content change sync (store → textarea + onChange) ────────────────────
    this.bus.on('change', () => {
      if (this.wysiwygActive || this.markdownActive) return; // handled by their own onChange
      const html = this.toHtml();
      if (this.textareaEl) this.textareaEl.value = html;
      opts.onChange?.(html);
    });

    // ── WysiwygEditor (full-page) onChange ───────────────────────────────────
    this.wysiwygEditor.onChange = () => {
      if (!this.wysiwygActive) return;
      const html = this.wysiwygEditor.getValue();
      if (this.textareaEl) this.textareaEl.value = html;
      opts.onChange?.(html);
    };

    // ── Activate default mode ─────────────────────────────────────────────────
    const enabled = this.getEnabledModes();
    const defaultMode: EditorMode = opts.defaultMode
      ?? (opts.replaceTextarea ? 'wysiwyg' : (enabled[0] ?? 'builder'));

    if (defaultMode === 'wysiwyg' && enabled.includes('wysiwyg')) {
      // Pre-fill wysiwyg from textarea value if provided
      if (this.textareaEl?.value) this.wysiwygEditor.setValue(this.textareaEl.value);
      this.toggleWysiwygMode();
    } else if (defaultMode === 'markdown' && enabled.includes('markdown')) {
      this.toggleMarkdownMode();
    }
    // 'builder' is already default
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

  toHtml(opts?: { includeCss?: boolean }): string {
    return this.serializer.toHtml(this.store.getDocument(), opts);
  }

  private toBodyHtml(): string {
    const html = this.toHtml();
    const m = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    return m ? m[1].trim() : '';
  }

  undo(): void { this.history.undo(); }
  redo(): void { this.history.redo(); }

  use(plugin: Plugin): this {
    this.plugins.install(plugin, this);
    return this;
  }

  destroy(): void {
    this.bus.destroy();
    this.userCssEl.remove();
    this.root.remove();
  }

  // ── Builder mode (default) ────────────────────────────────────────────────

  private activateBuilderMode(): void {
    if (this.markdownActive) this.toggleMarkdownMode();
    else if (this.wysiwygActive) this.toggleWysiwygMode();
  }

  // ── Markdown mode ─────────────────────────────────────────────────────────

  private toggleMarkdownMode(): void {
    this.markdownActive = !this.markdownActive;
    if (this.markdownActive) {
      if (this.wysiwygActive) { this.wysiwygActive = false; this.wysiwygEditor.el.style.display = 'none'; this.wysiwygBtnEl.classList.remove('be-topbar__btn--active'); }
      if (this.sourceActive) this.closeSourceMode();
      if (this.previewActive) this.closePreviewMode();
      this.sidebar.el.style.display = 'none';
      this.canvas.el.style.display = 'none';
      this.builderBarEl.style.display = 'none';
      this.markdownEditor.el.style.display = 'flex';
      this.markdownEditor.focus();
      this.markdownBtnEl.classList.add('be-topbar__btn--active');
      this.builderBtnEl.classList.remove('be-topbar__btn--active');
    } else {
      this.sidebar.el.style.display = '';
      this.canvas.el.style.display = '';
      this.builderBarEl.style.display = '';
      this.markdownEditor.el.style.display = 'none';
      this.markdownBtnEl.classList.remove('be-topbar__btn--active');
      this.builderBtnEl.classList.add('be-topbar__btn--active');
    }
  }

  // ── Wysiwyg mode ───────────────────────────────────────────────────────────

  private toggleWysiwygMode(): void {
    this.wysiwygActive = !this.wysiwygActive;
    if (this.wysiwygActive) {
      if (this.markdownActive) { this.markdownActive = false; this.markdownEditor.el.style.display = 'none'; this.markdownBtnEl.classList.remove('be-topbar__btn--active'); }
      if (this.sourceActive) this.closeSourceMode();
      if (this.previewActive) this.closePreviewMode();
      this.sidebar.el.style.display = 'none';
      this.canvas.el.style.display = 'none';
      this.builderBarEl.style.display = 'none';
      this.wysiwygEditor.el.style.display = 'flex';
      this.wysiwygEditor.focus();
      this.wysiwygBtnEl.classList.add('be-topbar__btn--active');
      this.builderBtnEl.classList.remove('be-topbar__btn--active');
    } else {
      this.sidebar.el.style.display = '';
      this.canvas.el.style.display = '';
      this.builderBarEl.style.display = '';
      this.wysiwygEditor.el.style.display = 'none';
      this.wysiwygBtnEl.classList.remove('be-topbar__btn--active');
      this.builderBtnEl.classList.add('be-topbar__btn--active');
    }
  }

  // ── Source mode ───────────────────────────────────────────────────────────

  private toggleSourceMode(): void {
    if (this.sourceActive) this.closeSourceMode();
    else this.openSourceMode();
  }

  private openSourceMode(): void {
    this.cssEditor.close(); // exclusion mutuelle : ferme le CSS panel
    this.sourceActive = true;
    this.sourceEditor.setValue(this.toHtml()); // HTML inclut déjà le customCss
    this.sidebar.el.style.display = 'none';
    this.canvas.el.style.display = 'none';
    this.sourceEditor.el.style.display = 'flex';
    this.sourceEditor.focus();
    this.renderBuilderBarSource();
  }

  private closeSourceMode(): void {
    this.sourceActive = false;
    this.sidebar.el.style.display = '';
    this.canvas.el.style.display = '';
    this.sourceEditor.el.style.display = 'none';
    this.renderBuilderBarDefault();
  }

  // ── Preview mode ──────────────────────────────────────────────────────────

  private togglePreviewMode(): void {
    if (this.previewActive) this.closePreviewMode();
    else this.openPreviewMode();
  }

  private openPreviewMode(): void {
    this.previewActive = true;
    this.bus.emit('preview:toggle');
    this.renderBuilderBarPreview();
  }

  private closePreviewMode(): void {
    this.previewActive = false;
    this.bus.emit('preview:toggle');
    this.renderBuilderBarDefault();
  }

  // ── Builder bar ───────────────────────────────────────────────────────────

  private buildBuilderBar(): HTMLElement {
    this.builderBarEl = document.createElement('div');
    this.builderBarEl.className = 'be-builder-bar';
    this.renderBuilderBarDefault();
    return this.builderBarEl;
  }

  private renderBuilderBarDefault(): void {
    const prevUndoDisabled = this.undoBtn?.disabled ?? true;
    const prevRedoDisabled = this.redoBtn?.disabled ?? true;

    this.builderBarEl.innerHTML = '';
    const row = document.createElement('div');
    row.className = 'be-builder-bar__row';

    // Spacer pousse tout à droite
    const spacer = document.createElement('div');
    spacer.className = 'be-builder-bar__spacer';
    row.appendChild(spacer);

    const showSource = this.opts.toolbar?.showSource !== false;
    const showPreview = this.opts.toolbar?.showPreview !== false;

    if (showSource) {
      const sourceBtn = this.makeBarBtn(
        `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
        'Code source',
        () => this.openSourceMode(),
      );
      sourceBtn.innerHTML += ' <span>Code source</span>';
      row.appendChild(sourceBtn);
    }

    if (showPreview) {
      const previewBtn = this.makeBarBtn(
        `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
        'Aperçu',
        () => this.openPreviewMode(),
      );
      previewBtn.innerHTML += ' <span>Aperçu</span>';
      row.appendChild(previewBtn);
    }

    if (showSource || showPreview) {
      const sep = document.createElement('div');
      sep.className = 'be-builder-bar__sep';
      row.appendChild(sep);
    }

    this.undoBtn = this.makeBarBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l4-4-4-4"/><path d="M7 5H14a7 7 0 010 14H7"/></svg>`,
      'Annuler (Ctrl+Z)',
      () => this.undo(),
    );
    this.undoBtn.disabled = prevUndoDisabled;

    this.redoBtn = this.makeBarBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 9l-4-4 4-4"/><path d="M17 5H10a7 7 0 000 14h7"/></svg>`,
      'Rétablir (Ctrl+Y)',
      () => this.redo(),
    );
    this.redoBtn.disabled = prevRedoDisabled;

    row.appendChild(this.undoBtn);
    row.appendChild(this.redoBtn);

    this.builderBarEl.appendChild(row);
  }

  private renderBuilderBarSource(): void {
    const prevUndoDisabled = this.undoBtn?.disabled ?? true;
    const prevRedoDisabled = this.redoBtn?.disabled ?? true;

    this.builderBarEl.innerHTML = '';
    const row = document.createElement('div');
    row.className = 'be-builder-bar__row';

    const label = document.createElement('span');
    label.className = 'be-builder-bar__mode-label';
    label.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg> Code source`;
    row.appendChild(label);

    const spacer = document.createElement('div');
    spacer.className = 'be-builder-bar__spacer';
    row.appendChild(spacer);

    this.undoBtn = this.makeBarBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l4-4-4-4"/><path d="M7 5H14a7 7 0 010 14H7"/></svg>`,
      'Annuler (Ctrl+Z)',
      () => this.undo(),
    );
    this.undoBtn.disabled = prevUndoDisabled;

    this.redoBtn = this.makeBarBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 9l-4-4 4-4"/><path d="M17 5H10a7 7 0 000 14h7"/></svg>`,
      'Rétablir (Ctrl+Y)',
      () => this.redo(),
    );
    this.redoBtn.disabled = prevRedoDisabled;

    const closeBtn = this.makeBarBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
      'Fermer',
      () => this.closeSourceMode(),
    );
    closeBtn.innerHTML += ' <span>Fermer</span>';

    row.appendChild(this.undoBtn);
    row.appendChild(this.redoBtn);
    row.appendChild(closeBtn);
    this.builderBarEl.appendChild(row);
  }

  private renderBuilderBarPreview(): void {
    const prevUndoDisabled = this.undoBtn?.disabled ?? true;
    const prevRedoDisabled = this.redoBtn?.disabled ?? true;

    this.builderBarEl.innerHTML = '';
    const row = document.createElement('div');
    row.className = 'be-builder-bar__row';

    const vpGroup = document.createElement('div');
    vpGroup.className = 'be-builder-bar__vp-btns';

    const viewports = [
      {
        id: 'desktop', label: 'Bureau',
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
      },
      {
        id: 'tablet', label: 'Tablette',
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="4" y="2" width="16" height="20" rx="2"/><circle cx="12" cy="18" r="1" fill="currentColor"/></svg>`,
      },
      {
        id: 'mobile', label: 'Mobile',
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="7" y="2" width="10" height="20" rx="2"/><circle cx="12" cy="18" r="1" fill="currentColor"/></svg>`,
      },
    ];

    for (const vp of viewports) {
      const btn = this.makeBarBtn(vp.icon, vp.label, () => {
        vpGroup.querySelectorAll('.be-bar-btn--vp-active').forEach(b => b.classList.remove('be-bar-btn--vp-active'));
        btn.classList.add('be-bar-btn--vp-active');
        this.bus.emit('viewport', vp.id);
      });
      btn.innerHTML += ` <span>${vp.label}</span>`;
      if (vp.id === 'desktop') btn.classList.add('be-bar-btn--vp-active');
      vpGroup.appendChild(btn);
    }

    row.appendChild(vpGroup);

    const spacer = document.createElement('div');
    spacer.className = 'be-builder-bar__spacer';
    row.appendChild(spacer);

    this.undoBtn = this.makeBarBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l4-4-4-4"/><path d="M7 5H14a7 7 0 010 14H7"/></svg>`,
      'Annuler (Ctrl+Z)',
      () => this.undo(),
    );
    this.undoBtn.disabled = prevUndoDisabled;

    this.redoBtn = this.makeBarBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 9l-4-4 4-4"/><path d="M17 5H10a7 7 0 000 14h7"/></svg>`,
      'Rétablir (Ctrl+Y)',
      () => this.redo(),
    );
    this.redoBtn.disabled = prevRedoDisabled;

    const closeBtn = this.makeBarBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
      'Fermer',
      () => this.closePreviewMode(),
    );
    closeBtn.innerHTML += ' <span>Fermer</span>';

    row.appendChild(this.undoBtn);
    row.appendChild(this.redoBtn);
    row.appendChild(closeBtn);
    this.builderBarEl.appendChild(row);
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  /** Retourne les modes activés, dans l'ordre par défaut si non spécifié. */
  private getEnabledModes(): EditorMode[] {
    const all: EditorMode[] = ['builder', 'markdown', 'wysiwyg'];
    if (!this.opts.modes || this.opts.modes.length === 0) return all;
    // Preserve declaration order
    return all.filter(m => this.opts.modes!.includes(m));
  }

  // ── Topbar ────────────────────────────────────────────────────────────────

  private buildTopbar(): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'be-topbar';

    // ── Mode buttons ─────────────────────────────────────────────────────────
    const enabled = this.getEnabledModes();
    const modesEl = document.createElement('div');
    modesEl.className = 'be-topbar__modes';

    // Always create all button elements (referenced by toggle methods)
    this.builderBtnEl = this.makeTopBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>`,
      'Éditeur Builder',
      () => this.activateBuilderMode(),
    );
    this.builderBtnEl.innerHTML += ' <span>Builder</span>';
    this.builderBtnEl.classList.add('be-topbar__btn--active');

    this.markdownBtnEl = this.makeTopBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h10M4 18h16"/></svg>`,
      'Éditeur Markdown',
      () => this.toggleMarkdownMode(),
    );
    this.markdownBtnEl.innerHTML += ' <span>Markdown</span>';

    this.wysiwygBtnEl = this.makeTopBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
      'Éditeur Wysiwyg',
      () => this.toggleWysiwygMode(),
    );
    this.wysiwygBtnEl.innerHTML += ' <span>Wysiwyg</span>';

    // Only append buttons for enabled modes
    if (enabled.includes('builder'))  modesEl.appendChild(this.builderBtnEl);
    if (enabled.includes('markdown')) modesEl.appendChild(this.markdownBtnEl);
    if (enabled.includes('wysiwyg'))  modesEl.appendChild(this.wysiwygBtnEl);

    // Hide mode switcher when only one mode is available
    if (enabled.length <= 1) modesEl.style.display = 'none';

    bar.appendChild(modesEl);

    // ── Right: save ──────────────────────────────────────────────────────────
    const right = document.createElement('div');
    right.className = 'be-topbar__right';

    // ── Bouton CSS (ferme le source avant d'ouvrir) ──────────────────────────
    const cssBtn = this.makeTopBtn(
      `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3L1 9l11 6 9-5V17M1 9v8l11 6"/></svg>`,
      'Éditeur CSS',
      () => {
        if (this.sourceActive) this.closeSourceMode();
        this.cssEditor.open(this.store.getCustomCss(), (css) => this.store.setCustomCss(css));
      },
    );
    cssBtn.innerHTML += ' <span>CSS</span>';
    right.appendChild(cssBtn);

    // ── Bouton Sauvegarder (split button avec dropdown format) ───────────────
    const showSave = this.opts.toolbar?.showSave !== false;
    if (showSave) {
      right.appendChild(this.buildSaveBtn());
    }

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

  private makeBarBtn(icon: string, label: string, fn: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'be-bar-btn';
    btn.innerHTML = icon;
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.addEventListener('click', fn);
    return btn;
  }

  // ── Split button Sauvegarder ─────────────────────────────────────────────

  private buildSaveBtn(): HTMLElement {
    const SAVE_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`;

    const wrap = document.createElement('div');
    wrap.className = 'be-save-split';

    // ── Bouton principal
    const mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = 'be-topbar__btn be-btn--primary be-save-split__main';
    mainBtn.innerHTML = `${SAVE_ICON} <span>Sauvegarder</span>`;
    mainBtn.title = 'Sauvegarder (HTML + CSS)';
    mainBtn.addEventListener('click', () => {
      if (this.opts.onSave) {
        this.opts.onSave({ json: this.getJson(), html: this.toHtml(), css: this.store.getCustomCss() });
      } else {
        this.triggerDownload(this.toHtml(), 'text/html', 'page.html');
      }
    });

    // ── Chevron dropdown
    const chevron = document.createElement('button');
    chevron.type = 'button';
    chevron.className = 'be-topbar__btn be-btn--primary be-save-split__chevron';
    chevron.title = 'Options de sauvegarde';
    chevron.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="11" height="11"><polyline points="6 9 12 15 18 9"/></svg>`;

    // ── Menu dropdown
    const menu = document.createElement('div');
    menu.className = 'be-save-split__menu';
    menu.hidden = true;

    const items: { label: string; hint: string; action: () => void }[] = [
      {
        label: 'HTML + CSS',
        hint: 'Fichier complet avec styles',
        action: () => this.triggerDownload(this.toHtml(), 'text/html', 'page.html'),
      },
      {
        label: 'HTML seulement',
        hint: 'Sans le CSS personnalisé',
        action: () => this.triggerDownload(this.toHtml({ includeCss: false }), 'text/html', 'page.html'),
      },
      {
        label: 'CSS seulement',
        hint: 'Feuille de style personnalisée',
        action: () => this.triggerDownload(this.store.getCustomCss(), 'text/css', 'styles.css'),
      },
      {
        label: 'JSON',
        hint: 'Structure du document',
        action: () => this.triggerDownload(JSON.stringify(this.getJson(), null, 2), 'application/json', 'builder-content.json'),
      },
    ];

    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'be-save-split__item';
      btn.innerHTML = `<span class="be-save-split__item-label">${item.label}</span><span class="be-save-split__item-hint">${item.hint}</span>`;
      btn.addEventListener('click', () => { item.action(); menu.hidden = true; });
      menu.appendChild(btn);
    }

    chevron.addEventListener('click', (e) => {
      e.stopPropagation();
      menu.hidden = !menu.hidden;
    });
    document.addEventListener('click', () => { menu.hidden = true; });

    wrap.appendChild(mainBtn);
    wrap.appendChild(chevron);
    wrap.appendChild(menu);
    return wrap;
  }

  private triggerDownload(content: string, type: string, filename: string): void {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  private applyTheme(theme: Record<string, string>): void {
    for (const [key, value] of Object.entries(theme)) {
      this.root.style.setProperty(`--be-${key}`, value);
    }
  }
}
