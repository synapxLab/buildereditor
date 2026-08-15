// ─── WysiwygEditor ────────────────────────────────────────────────────────────
// Éditeur WYSIWYG riche (contenteditable).
// Les tableaux utilisent exactement le même code que le bloc TableBlock du Builder :
// props panel partagé via buildTablePropsPanel, ouverture via bouton toolbar.

import type { CellData, TableProps } from '../blocks/TableBlock';
import {
  ensureCells,
  insertRow, deleteRow, insertCol, deleteCol,
  mergeRight, mergeDown, splitH, splitV,
  buildTablePropsPanel,
  TablePropsModal,
  ICONS as TBL,
} from '../blocks/TableBlock';

// ─── WysiwygEditor ────────────────────────────────────────────────────────────

export interface WysiwygOptions {
  /** Masque le bouton Source HTML (utile en mode embedded dans un bloc) */
  hideSource?: boolean;
}

export class WysiwygEditor {
  el: HTMLElement;
  /** Appelé à chaque modification du contenu (saisie, table, etc.) */
  onChange?: () => void;

  private opts: WysiwygOptions;
  private editorEl!: HTMLDivElement;
  private sourceEl!: HTMLTextAreaElement;
  private toolbarEl!: HTMLElement;
  private sourceMode = false;
  private savedRange: Range | null = null;
  private activePanel: HTMLElement | null = null;
  private activePanelBtn: HTMLElement | null = null;

  constructor(opts: WysiwygOptions = {}) {
    this.opts = opts;
    this.el = document.createElement('div');
    this.el.className = opts.hideSource ? 'be-wysiwyg be-wysiwyg--embedded' : 'be-wysiwyg';

    this.toolbarEl = this.buildToolbar();
    this.el.appendChild(this.toolbarEl);

    this.buildBody();
    this.setupPasteHandler();
    this.setupClickOutside();
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  getValue(): string {
    return this.sourceMode ? this.sourceEl.value : this.getHtml();
  }

  setValue(html: string): void {
    const content = html || '<p></p>';
    this.applyHtml(content);
    this.sourceEl.value = content;
  }

  focus(): void {
    if (this.sourceMode) this.sourceEl.focus();
    else this.editorEl.focus();
  }

  // ── Private — layout ───────────────────────────────────────────────────────

  private buildBody(): void {
    const body = document.createElement('div');
    body.className = 'be-wysiwyg__body';

    // Main area (editor + source)
    const main = document.createElement('div');
    main.className = 'be-wysiwyg__main';

    this.editorEl = document.createElement('div');
    this.editorEl.className = 'be-wysiwyg__editor';
    this.editorEl.contentEditable = 'true';
    this.editorEl.spellcheck = true;
    this.editorEl.innerHTML = '<p></p>';

    this.editorEl.addEventListener('keyup', () => this.syncState());
    this.editorEl.addEventListener('mouseup', () => this.syncState());
    this.editorEl.addEventListener('focus', () => this.syncState());
    // Notifie onChange sur toute saisie dans l'éditeur principal ou un widget tableau
    this.editorEl.addEventListener('input', () => this.onChange?.());
    this.editorEl.addEventListener('tableStateChange', () => this.onChange?.());

    this.editorEl.addEventListener('mousedown', () => { /* no-op: selection managed per widget */ });

    this.sourceEl = document.createElement('textarea');
    this.sourceEl.className = 'be-wysiwyg__source';
    this.sourceEl.style.display = 'none';
    this.sourceEl.spellcheck = false;

    main.appendChild(this.editorEl);
    main.appendChild(this.sourceEl);

    body.appendChild(main);
    this.el.appendChild(body);
  }

  // ── HTML helpers ───────────────────────────────────────────────────────────

  private getHtml(): string {
    // Serialize, replacing table widgets with their clean HTML
    const clone = this.editorEl.cloneNode(true) as HTMLElement;
    clone.querySelectorAll<HTMLElement>('.be-wysiwyg-table-widget').forEach(widget => {
      const jsonStr = widget.dataset.tableState;
      if (!jsonStr) return;
      const state = JSON.parse(jsonStr) as TableProps;
      const html = renderTableHtml(state);
      widget.replaceWith(html);
    });
    return clone.innerHTML;
  }

  private applyHtml(html: string): void {
    this.editorEl.innerHTML = html;
    // Re-hydrate any plain <table> elements? For now just set content.
  }

  // ── Paste ──────────────────────────────────────────────────────────────────

  private setupPasteHandler(): void {
    this.editorEl.addEventListener('paste', (e) => {
      e.preventDefault();
      const html = e.clipboardData?.getData('text/html');
      const text = e.clipboardData?.getData('text/plain') ?? '';
      if (html) {
        const clean = this.cleanPastedHtml(html);
        document.execCommand('insertHTML', false, clean);
      } else {
        document.execCommand('insertText', false, text);
      }
    });
  }

  private setupClickOutside(): void {
    document.addEventListener('mousedown', (e) => {
      if (this.activePanel && !this.activePanel.contains(e.target as Node) &&
          this.activePanelBtn !== e.target &&
          !this.activePanelBtn?.contains(e.target as Node)) {
        this.closePanel();
      }
    });
  }

  private cleanPastedHtml(html: string): string {
    return html
      .replace(/<o:p[^>]*>[\s\S]*?<\/o:p>/gi, '')
      .replace(/<w:[^>]+>[\s\S]*?<\/w:[^>]+>/gi, '')
      .replace(/<m:[^>]+>[\s\S]*?<\/m:[^>]+>/gi, '')
      .replace(/\s*mso-[^;":]+:[^;";]+/gi, '')
      .replace(/class="[^"]*"/gi, '')
      .replace(/style="[^"]*"/gi, '')
      .replace(/<span\s*>([\s\S]*?)<\/span>/gi, '$1')
      .replace(/<font[^>]*>([\s\S]*?)<\/font>/gi, '$1')
      .replace(/<!--[\s\S]*?-->/g, '');
  }

  // ── Exec helpers ────────────────────────────────────────────────────────────

  private exec(cmd: string, value?: string): void {
    if (this.sourceMode) return;
    // Si un contenteditable imbriqué (cellule de tableau) est focalisé, le garder.
    // Sinon, s'assurer que l'éditeur principal a le focus.
    const active = document.activeElement as HTMLElement | null;
    if (!active || !this.el.contains(active) || !active.isContentEditable) {
      this.editorEl.focus();
    }
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand(cmd, false, value);
    this.syncState();
  }

  private saveRange(): void {
    const sel = window.getSelection();
    this.savedRange = sel?.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
  }

  private restoreRange(): void {
    if (!this.savedRange) return;
    const sel = window.getSelection();
    if (sel) { sel.removeAllRanges(); sel.addRange(this.savedRange); }
  }

  private insertHtml(html: string): void {
    if (this.sourceMode) return;
    this.restoreRange();
    this.editorEl.focus();
    document.execCommand('insertHTML', false, html);
    this.syncState();
  }

  private syncState(): void {
    this.toolbarEl.querySelectorAll<HTMLElement>('[data-cmd]').forEach(el => {
      const cmd = el.dataset.cmd;
      if (!cmd) return;
      try {
        el.classList.toggle('be-wysiwyg__btn--active', document.queryCommandState(cmd));
      } catch { /* ignore */ }
    });
  }

  // ── Source toggle ──────────────────────────────────────────────────────────

  private toggleSourceMode(): void {
    this.sourceMode = !this.sourceMode;
    const sourceBtn = this.toolbarEl.querySelector<HTMLElement>('[data-id="source"]');
    if (this.sourceMode) {
      this.sourceEl.value = this.getHtml();
      this.editorEl.style.display = 'none';
      this.sourceEl.style.display = '';
      sourceBtn?.classList.add('be-wysiwyg__btn--active');
      setTimeout(() => this.sourceEl.focus(), 0);
    } else {
      this.applyHtml(this.sourceEl.value);
      this.sourceEl.style.display = 'none';
      this.editorEl.style.display = '';
      sourceBtn?.classList.remove('be-wysiwyg__btn--active');
      this.editorEl.focus();
    }
  }

  // ── Panel helpers ───────────────────────────────────────────────────────────

  private openPanel(btn: HTMLElement, content: HTMLElement): void {
    this.closePanel();
    const panel = document.createElement('div');
    panel.className = 'be-wysiwyg__panel';
    const rect = btn.getBoundingClientRect();
    const barRect = this.toolbarEl.getBoundingClientRect();
    panel.style.left = `${rect.left - barRect.left}px`;
    this.toolbarEl.appendChild(panel);
    panel.appendChild(content);
    this.activePanel = panel;
    this.activePanelBtn = btn;
  }

  private closePanel(): void {
    this.activePanel?.remove();
    this.activePanel = null;
    this.activePanelBtn = null;
  }

  // ── Panels ─────────────────────────────────────────────────────────────────

  private openTablePanel(): void {
    this.saveRange();
    const wrap = document.createElement('div');
    wrap.className = 'be-wysiwyg__panel-form';

    const rowsInput = this.makePanelInput('3', 'number');
    rowsInput.min = '1'; rowsInput.max = '20'; rowsInput.style.width = '60px';
    const colsInput = this.makePanelInput('3', 'number');
    colsInput.min = '1'; colsInput.max = '20'; colsInput.style.width = '60px';

    const headerSel = document.createElement('select');
    headerSel.className = 'be-wysiwyg__panel-input';
    [['none', 'Aucun'], ['first-row', 'Première ligne'], ['first-col', 'Première colonne'], ['both', 'Les deux']].forEach(([v, l]) => {
      const o = document.createElement('option'); o.value = v; o.textContent = l; headerSel.appendChild(o);
    });
    headerSel.value = 'first-row';

    wrap.appendChild(this.makePanelRow('Lignes :', rowsInput));
    wrap.appendChild(this.makePanelRow('Colonnes :', colsInput));
    wrap.appendChild(this.makePanelRow('En-têtes :', headerSel));

    const btnRow = document.createElement('div');
    btnRow.className = 'be-wysiwyg__panel-btns';
    btnRow.appendChild(this.makePanelBtn('Insérer', () => {
      const r = Math.max(1, parseInt(rowsInput.value) || 3);
      const c = Math.max(1, parseInt(colsInput.value) || 3);
      this.insertTableWidget(r, c, headerSel.value as TableProps['headerType']);
      this.closePanel();
    }));
    btnRow.appendChild(this.makePanelBtn('✕', () => this.closePanel(), true));
    wrap.appendChild(btnRow);

    this.openPanel(this.toolbarEl.querySelector('[data-id="table"]') as HTMLElement ?? this.toolbarEl, wrap);
    setTimeout(() => rowsInput.focus(), 0);
  }

  private insertTableWidget(rows: number, cols: number, headerType: TableProps['headerType']): void {
    const table = new WysiwygTable({ rows, cols, headerType });

    const p1 = document.createElement('p');
    p1.innerHTML = '<br>';
    const p2 = document.createElement('p');
    p2.innerHTML = '<br>';

    this.restoreRange();
    this.editorEl.appendChild(p1);
    this.editorEl.appendChild(table.el);
    this.editorEl.appendChild(p2);
  }

  private openSpecialCharPanel(): void {
    const chars = [
      '«', '»', '—', '–', '…', '°', '±', '×', '÷', '≠', '≤', '≥',
      '©', '®', '™', '€', '£', '¥', '¢', '§', '¶', '•', '†', '‡',
      '½', '¼', '¾', 'α', 'β', 'γ', 'δ', 'π', 'Σ', 'Ω', 'µ', '∞',
      '←', '→', '↑', '↓', '↔', '↵', '♠', '♣', '♥', '♦', '✓', '✗',
    ];
    const wrap = document.createElement('div');
    wrap.className = 'be-wysiwyg__char-grid';

    for (const ch of chars) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'be-wysiwyg__char-btn';
      btn.textContent = ch;
      btn.title = ch;
      btn.addEventListener('click', () => { this.insertHtml(ch); this.closePanel(); });
      wrap.appendChild(btn);
    }

    this.openPanel(this.toolbarEl.querySelector('[data-id="special"]') as HTMLElement ?? this.toolbarEl, wrap);
  }

  // ── Insert helpers ─────────────────────────────────────────────────────────

  private insertImage(): void {
    this.saveRange();
    const url = prompt('URL de l\'image :', 'https://');
    if (!url) return;
    const alt = prompt('Texte alternatif :', '') ?? '';
    this.insertHtml(`<img src="${esc(url)}" alt="${esc(alt)}" style="max-width:100%">`);
  }

  private insertLink(): void {
    this.saveRange();
    const url = prompt('URL du lien :', 'https://');
    if (!url) return;
    const sel = window.getSelection();
    if (sel && sel.toString().length > 0) {
      this.exec('createLink', url);
    } else {
      const label = prompt('Texte du lien :', url) ?? url;
      this.insertHtml(`<a href="${esc(url)}">${esc(label)}</a>`);
    }
  }

  private insertAnchor(): void {
    this.saveRange();
    const name = prompt('Nom de l\'ancre :');
    if (!name) return;
    this.insertHtml(`<a id="${esc(name)}" name="${esc(name)}"></a>`);
  }

  private insertPageBreak(): void {
    this.insertHtml('<div class="be-page-break" style="page-break-after:always;border-top:2px dashed #aaa;margin:12px 0" contenteditable="false">&nbsp;</div><p></p>');
  }

  private insertDiv(): void {
    this.saveRange();
    const text = window.getSelection()?.toString() ?? '';
    this.insertHtml(`<div class="be-custom-div">${text || '&nbsp;'}</div><p></p>`);
  }

  private setDir(dir: 'ltr' | 'rtl'): void {
    const sel = window.getSelection();
    if (!sel?.rangeCount) return;
    let node: Node | null = sel.getRangeAt(0).startContainer;
    while (node && node !== this.editorEl) {
      if ((node as HTMLElement).style !== undefined) {
        (node as HTMLElement).setAttribute('dir', dir);
        break;
      }
      node = node.parentNode;
    }
  }

  // ── Toolbar ────────────────────────────────────────────────────────────────

  private buildToolbar(): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'be-wysiwyg__toolbar';

    if (!this.opts.hideSource) {
      bar.appendChild(this.makeBtn(icn.source, 'Source HTML', () => this.toggleSourceMode(), 'source'));
      bar.appendChild(this.makeSep());
    }

    bar.appendChild(this.makeBtn(icn.pageBreak, 'Saut de page', () => this.insertPageBreak()));
    bar.appendChild(this.makeExecBtn('selectAll', icn.selectAll, 'Tout sélectionner'));
    bar.appendChild(this.makeExecBtn('removeFormat', icn.removeFormat, 'Supprimer mise en forme'));
    bar.appendChild(this.makeSep());

    bar.appendChild(this.makeExecBtn('insertOrderedList', icn.ol, 'Liste numérotée', 'insertOrderedList'));
    bar.appendChild(this.makeExecBtn('insertUnorderedList', icn.ul, 'Liste à puces', 'insertUnorderedList'));
    bar.appendChild(this.makeSep());
    bar.appendChild(this.makeExecBtn('justifyLeft', icn.alignLeft, 'Aligner gauche', 'justifyLeft'));
    bar.appendChild(this.makeExecBtn('justifyCenter', icn.alignCenter, 'Centrer', 'justifyCenter'));
    bar.appendChild(this.makeExecBtn('justifyRight', icn.alignRight, 'Aligner droite', 'justifyRight'));
    bar.appendChild(this.makeExecBtn('justifyFull', icn.alignJustify, 'Justifier', 'justifyFull'));
    bar.appendChild(this.makeSep());
    bar.appendChild(this.makeBtn(icn.bidiLtr, 'De gauche à droite', () => this.setDir('ltr')));
    bar.appendChild(this.makeBtn(icn.bidiRtl, 'De droite à gauche', () => this.setDir('rtl')));
    bar.appendChild(this.makeSep());

    bar.appendChild(this.makeBtn(icn.div, 'Insérer un div', () => { this.saveRange(); this.insertDiv(); }));
    bar.appendChild(this.makeBtn(icn.table, 'Tableau', () => { this.saveRange(); this.openTablePanel(); }, 'table'));
    bar.appendChild(this.makeExecBtn('insertHorizontalRule', icn.hr, 'Ligne horizontale'));
    bar.appendChild(this.makeBtn(icn.specialChar, 'Caractère spécial', () => { this.saveRange(); this.openSpecialCharPanel(); }, 'special'));
    bar.appendChild(this.makeBtn(icn.image, 'Image', () => this.insertImage()));
    bar.appendChild(this.makeSep());

    bar.appendChild(this.makeBtn(icn.link, 'Lien', () => this.insertLink()));
    bar.appendChild(this.makeExecBtn('unlink', icn.unlink, 'Supprimer lien'));
    bar.appendChild(this.makeBtn(icn.anchor, 'Ancre', () => this.insertAnchor()));
    bar.appendChild(this.makeSep());

    bar.appendChild(this.makeFontSelect());
    bar.appendChild(this.makeFontSizeSelect());
    bar.appendChild(this.makeExecBtn('bold', icn.bold, 'Gras (Ctrl+B)', 'bold'));
    bar.appendChild(this.makeExecBtn('italic', icn.italic, 'Italique (Ctrl+I)', 'italic'));
    bar.appendChild(this.makeExecBtn('underline', icn.underline, 'Souligné (Ctrl+U)', 'underline'));
    bar.appendChild(this.makeExecBtn('strikeThrough', icn.strike, 'Barré', 'strikeThrough'));
    bar.appendChild(this.makeExecBtn('subscript', icn.sub, 'Indice', 'subscript'));
    bar.appendChild(this.makeExecBtn('superscript', icn.sup, 'Exposant', 'superscript'));
    bar.appendChild(this.makeColorPicker('foreColor', '#000000', 'Couleur du texte', icn.textColor));
    bar.appendChild(this.makeColorPicker('backColor', '#ffff00', 'Couleur de fond', icn.bgColor));

    // ── Appliquer une classe CSS ──────────────────────────────────────────────
    bar.appendChild(this.makeClassApplier());

    return bar;
  }

  private makeClassApplier(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'be-wysiwyg__class-wrap';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'be-wysiwyg__btn';
    btn.title = 'Appliquer une classe CSS';
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><path d="M12 3L1 9l11 6 9-5V17M1 9v8l11 6"/></svg>`;

    const panel = document.createElement('div');
    panel.className = 'be-wysiwyg__class-panel';
    panel.style.display = 'none';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'be-wysiwyg__class-input';
    input.placeholder = 'nom-de-classe';
    input.title = 'Appliquer cette classe à la sélection ou au bloc actif';

    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'be-wysiwyg__class-apply';
    applyBtn.textContent = 'OK';

    applyBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const cls = input.value.trim();
      if (cls) { this.applyClassToSelection(cls); input.value = ''; }
      panel.style.display = 'none';
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); applyBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); }
      if (e.key === 'Escape') panel.style.display = 'none';
    });

    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const visible = panel.style.display !== 'none';
      panel.style.display = visible ? 'none' : 'flex';
      if (!visible) requestAnimationFrame(() => input.focus());
    });

    document.addEventListener('mousedown', (e) => {
      if (!wrap.contains(e.target as Node)) panel.style.display = 'none';
    }, { capture: true });

    panel.appendChild(input);
    panel.appendChild(applyBtn);
    wrap.appendChild(btn);
    wrap.appendChild(panel);
    return wrap;
  }

  private applyClassToSelection(className: string): void {
    this.editorEl.focus();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);

    if (!range.collapsed) {
      const span = document.createElement('span');
      span.className = className;
      try {
        range.surroundContents(span);
      } catch {
        const frag = range.extractContents();
        span.appendChild(frag);
        range.insertNode(span);
        range.selectNodeContents(span);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    } else {
      // Aucune sélection → appliquer au bloc parent le plus proche
      let node: Node | null = range.commonAncestorContainer;
      if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
      while (node && node !== this.editorEl) {
        const tag = (node as HTMLElement).tagName?.toLowerCase();
        if (['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'div'].includes(tag ?? '')) {
          (node as HTMLElement).classList.add(className);
          break;
        }
        node = (node as HTMLElement).parentElement;
      }
    }
    this.onChange?.();
  }

  // ── Button factories ───────────────────────────────────────────────────────

  private makeExecBtn(cmd: string, icon: string, title: string, stateCmd?: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'be-wysiwyg__btn';
    if (stateCmd) btn.dataset.cmd = stateCmd;
    btn.innerHTML = icon;
    btn.title = title;
    // mousedown + preventDefault : préserve le focus sur la cellule (ou l'éditeur)
    btn.addEventListener('mousedown', (e) => { e.preventDefault(); this.exec(cmd); });
    return btn;
  }

  private makeBtn(icon: string, title: string, fn: () => void, dataId?: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'be-wysiwyg__btn';
    btn.innerHTML = icon;
    btn.title = title;
    if (dataId) btn.dataset.id = dataId;
    btn.addEventListener('click', fn);
    return btn;
  }

  private makeSep(): HTMLElement {
    const sep = document.createElement('span');
    sep.className = 'be-wysiwyg__sep';
    return sep;
  }

  private makeFontSelect(): HTMLSelectElement {
    const sel = document.createElement('select');
    sel.className = 'be-wysiwyg__select be-wysiwyg__select--font';
    sel.title = 'Police';
    [['(Police)', ''], ['Arial', 'Arial, sans-serif'], ['Georgia', 'Georgia, serif'],
     ["Courier New", "'Courier New', monospace"], ['Verdana', 'Verdana, sans-serif'],
     ["Times New Roman", "'Times New Roman', serif"], ["Trebuchet MS", "'Trebuchet MS', sans-serif"],
     ['Impact', 'Impact, sans-serif']].forEach(([l, v]) => {
      const o = document.createElement('option'); o.value = v; o.textContent = l;
      if (v) o.style.fontFamily = v;
      sel.appendChild(o);
    });
    sel.addEventListener('mousedown', () => this.saveRange());
    sel.addEventListener('change', () => { if (sel.value) { this.restoreRange(); this.exec('fontName', sel.value); } sel.selectedIndex = 0; });
    return sel;
  }

  private makeFontSizeSelect(): HTMLSelectElement {
    const sel = document.createElement('select');
    sel.className = 'be-wysiwyg__select be-wysiwyg__select--size';
    sel.title = 'Taille';
    [['(Taille)', ''], ['8px', '1'], ['10px', '2'], ['12px', '3'], ['14px', '4'],
     ['18px', '5'], ['24px', '6'], ['36px', '7']].forEach(([l, v]) => {
      const o = document.createElement('option'); o.value = v; o.textContent = l; sel.appendChild(o);
    });
    sel.addEventListener('mousedown', () => this.saveRange());
    sel.addEventListener('change', () => { if (sel.value) { this.restoreRange(); this.exec('fontSize', sel.value); } sel.selectedIndex = 0; });
    return sel;
  }

  private makeColorPicker(cmd: 'foreColor' | 'backColor', defaultColor: string, title: string, icon: string): HTMLElement {
    const wrap = document.createElement('span');
    wrap.className = 'be-wysiwyg__color-wrap';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'be-wysiwyg__btn be-wysiwyg__color-btn';
    btn.title = title;
    btn.innerHTML = icon;
    const swatch = document.createElement('span');
    swatch.className = 'be-wysiwyg__color-swatch';
    swatch.style.background = defaultColor;
    btn.appendChild(swatch);
    const input = document.createElement('input');
    input.type = 'color';
    input.value = defaultColor;
    input.className = 'be-wysiwyg__color-input';
    btn.addEventListener('mousedown', (e) => { e.preventDefault(); this.saveRange(); input.click(); });
    input.addEventListener('input', () => { swatch.style.background = input.value; });
    input.addEventListener('change', () => {
      swatch.style.background = input.value;
      this.restoreRange();
      this.exec(cmd, input.value);
    });
    wrap.appendChild(btn);
    wrap.appendChild(input);
    return wrap;
  }

  // ── Panel form helpers ─────────────────────────────────────────────────────

  private makePanelInput(placeholder: string, type = 'text'): HTMLInputElement {
    const input = document.createElement('input');
    input.type = type;
    input.placeholder = placeholder;
    input.className = 'be-wysiwyg__panel-input';
    return input;
  }

  private makePanelRow(label: string, input: HTMLElement): HTMLElement {
    const row = document.createElement('div');
    row.className = 'be-wysiwyg__panel-row';
    const lbl = document.createElement('label');
    lbl.textContent = label;
    lbl.className = 'be-wysiwyg__panel-label';
    row.appendChild(lbl);
    row.appendChild(input);
    return row;
  }

  private makePanelBtn(label: string, fn: () => void, secondary = false): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = secondary ? 'be-wysiwyg__panel-btn be-wysiwyg__panel-btn--secondary' : 'be-wysiwyg__panel-btn';
    btn.textContent = label;
    btn.addEventListener('click', fn);
    return btn;
  }
}

// ─── WysiwygTable ─────────────────────────────────────────────────────────────
// Widget tableau interactif (non-contenteditable wrapper) réutilisant la logique
// du TableBlock du Builder.

interface WysiwygTableOptions {
  rows?: number;
  cols?: number;
  headerType?: TableProps['headerType'];
  state?: TableProps;
}

class WysiwygTable {
  el: HTMLElement;
  selR = -1;
  selC = -1;

  private state: TableProps;
  private toolbarEl: HTMLElement;
  private scrollWrapEl: HTMLElement;
  private modal: TablePropsModal;
  private modalMode: 'table' | 'cell' = 'table';

  constructor(opts: WysiwygTableOptions = {}) {
    const rows = opts.rows ?? 3;
    const cols = opts.cols ?? 3;
    const headerType = opts.headerType ?? 'first-row';

    this.state = opts.state ?? {
      rows, cols, width: '100%', height: '',
      headerType,
      borderSize: 1, cellSpacing: 0, cellPadding: 8,
      textAlign: 'left', caption: '', ariaDescription: '',
      cells: ensureCells(undefined, rows, cols, headerType),
    };

    // Outer wrapper: contenteditable="false" so it's treated as an atomic widget
    this.el = document.createElement('div');
    this.el.className = 'be-wysiwyg-table-widget';
    this.el.contentEditable = 'false';

    this.toolbarEl = document.createElement('div');
    this.toolbarEl.className = 'be-table-toolbar';
    this.el.appendChild(this.toolbarEl);

    this.scrollWrapEl = document.createElement('div');
    this.scrollWrapEl.className = 'be-table-scroll';
    this.el.appendChild(this.scrollWrapEl);

    this.modal = new TablePropsModal();

    this.buildTable();
    this.buildToolbar();
    this.persistState();

    // ── Gestion JS de la visibilité de la toolbar ────────────────────────────
    // focusout : si le focus quitte le widget ET que la modale est fermée → retirer --active
    this.el.addEventListener('focusout', (e) => {
      const next = (e as FocusEvent).relatedTarget as Node | null;
      if (next && this.el.contains(next)) return;
      if (this.modal.isOpen) return;
      setTimeout(() => {
        if (!this.modal.isOpen && !this.el.contains(document.activeElement)) {
          this.el.classList.remove('be-wysiwyg-table-widget--active');
        }
      }, 150);
    });

    // Quand la modale se ferme : retirer --active si plus de focus dans le widget
    this.modal.onClose = () => {
      if (!this.el.contains(document.activeElement)) {
        this.el.classList.remove('be-wysiwyg-table-widget--active');
      }
    };

    // Empêche la perte de focus de la cellule quand on clique sur les boutons toolbar.
    this.toolbarEl.addEventListener('mousedown', (e) => e.preventDefault());
  }

  private persistState(): void {
    this.el.dataset.tableState = JSON.stringify(this.state);
    // Notifie le WysiwygEditor parent que le contenu a changé
    this.el.dispatchEvent(new CustomEvent('tableStateChange', { bubbles: true }));
  }

  private buildPropsPanel(): void {
    buildTablePropsPanel(
      this.modal.body,
      this.state,
      this.selR,
      this.selC,
      () => this.rebuild(),
      this.modalMode,
    );
  }

  private rebuild(): void {
    this.buildTable();
    this.buildToolbar();
    this.persistState();
    if (this.modal.isOpen) this.buildPropsPanel();
  }

  private buildTable(): void {
    this.scrollWrapEl.innerHTML = '';
    const table = document.createElement('table');
    table.className = 'be-table';
    if (this.state.width) table.style.width = this.state.width;
    if (this.state.height) table.style.height = this.state.height;
    table.style.borderCollapse = this.state.cellSpacing === 0 ? 'collapse' : 'separate';
    if (this.state.cellSpacing > 0) table.style.borderSpacing = `${this.state.cellSpacing}px`;
    if (this.state.textAlign) table.style.textAlign = this.state.textAlign;

    if (this.state.caption) {
      const cap = document.createElement('caption');
      cap.className = 'be-table__caption';
      cap.textContent = this.state.caption;
      table.appendChild(cap);
    }

    for (let r = 0; r < this.state.rows; r++) {
      const tr = document.createElement('tr');
      for (let c = 0; c < this.state.cols; c++) {
        const cd = this.state.cells[r]?.[c];
        if (!cd || cd._hidden) continue;

        const cell = document.createElement(cd.type) as HTMLTableCellElement;
        cell.className = 'be-table__cell';
        cell.dataset.r = String(r);
        cell.dataset.c = String(c);
        if (r === this.selR && c === this.selC) cell.classList.add('be-table__cell--selected');
        if (cd.colspan > 1) cell.colSpan = cd.colspan;
        if (cd.rowspan > 1) cell.rowSpan = cd.rowspan;

        cell.style.padding = `${this.state.cellPadding}px`;
        if (this.state.borderSize > 0) cell.style.border = `${this.state.borderSize}px solid ${cd.borderColor || '#d1d5db'}`;
        if (cd.width) cell.style.width = cd.width;
        if (cd.height) cell.style.height = cd.height;
        if (cd.backgroundColor) cell.style.backgroundColor = cd.backgroundColor;
        if (cd.textAlign) cell.style.textAlign = cd.textAlign;
        if (cd.verticalAlign) cell.style.verticalAlign = cd.verticalAlign;
        if (!cd.textWrap) cell.style.whiteSpace = 'nowrap';

        cell.contentEditable = 'true';
        cell.innerHTML = cd.content;

        const rr = r;
        const cc = c;

        cell.addEventListener('focus', () => {
          this.selR = rr; this.selC = cc;
          this.el.classList.add('be-wysiwyg-table-widget--active');
          this.scrollWrapEl.querySelectorAll('.be-table__cell--selected')
            .forEach(el => el.classList.remove('be-table__cell--selected'));
          cell.classList.add('be-table__cell--selected');
          this.buildToolbar();
          if (this.modal.isOpen) this.buildPropsPanel();
        });

        cell.addEventListener('blur', () => {
          if (this.state.cells[rr]?.[cc]) {
            this.state.cells[rr][cc].content = cell.innerHTML;
            this.persistState();
          }
        });

        cell.addEventListener('keydown', (e) => {
          if (e.key === 'Tab') {
            e.preventDefault(); e.stopPropagation();
            const nextC = cc + cd.colspan;
            const nxt = nextC < this.state.cols
              ? this.scrollWrapEl.querySelector<HTMLElement>(`[data-r="${rr}"][data-c="${nextC}"]`)
              : this.scrollWrapEl.querySelector<HTMLElement>(`[data-r="${rr + 1}"][data-c="0"]`);
            nxt?.focus();
          }
        });

        tr.appendChild(cell);
      }
      table.appendChild(tr);
    }

    this.scrollWrapEl.appendChild(table);
  }

  private buildToolbar(): void {
    this.toolbarEl.innerHTML = '';
    const has = this.selR >= 0 && this.selC >= 0 && !!this.state.cells[this.selR]?.[this.selC];
    const cd = has ? this.state.cells[this.selR][this.selC] : null;

    const canMR = has && cd !== null && this.selC + cd.colspan < this.state.cols && !this.state.cells[this.selR]?.[this.selC + cd.colspan]?._hidden;
    const canMD = has && cd !== null && this.selR + cd.rowspan < this.state.rows && !this.state.cells[this.selR + cd.rowspan]?.[this.selC]?._hidden;

    const btn = (svg: string, title: string, fn: () => void, disabled = false): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'be-table-toolbar__btn';
      b.innerHTML = svg; b.title = title; b.disabled = disabled;
      b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
      return b;
    };
    const sep = (): HTMLElement => {
      const s = document.createElement('span'); s.className = 'be-table-toolbar__sep'; return s;
    };

    this.toolbarEl.appendChild(btn(TBL.rowBefore, 'Insérer ligne avant', () => {
      this.state.cells = insertRow(this.state.cells, this.selR, this.state.cols, this.state.headerType);
      this.state.rows++; this.selR++; this.rebuild();
    }, !has));
    this.toolbarEl.appendChild(btn(TBL.rowAfter, 'Insérer ligne après', () => {
      this.state.cells = insertRow(this.state.cells, this.selR + 1, this.state.cols, this.state.headerType);
      this.state.rows++; this.rebuild();
    }, !has));
    this.toolbarEl.appendChild(btn(TBL.rowDel, 'Supprimer ligne', () => {
      this.state.cells = deleteRow(this.state.cells, this.selR);
      this.state.rows = Math.max(1, this.state.rows - 1);
      this.selR = Math.min(this.selR, this.state.rows - 1);
      this.rebuild();
    }, !has || this.state.rows <= 1));

    this.toolbarEl.appendChild(sep());

    this.toolbarEl.appendChild(btn(TBL.colBefore, 'Insérer colonne avant', () => {
      this.state.cells = insertCol(this.state.cells, this.selC, this.state.rows, this.state.headerType);
      this.state.cols++; this.selC++; this.rebuild();
    }, !has));
    this.toolbarEl.appendChild(btn(TBL.colAfter, 'Insérer colonne après', () => {
      this.state.cells = insertCol(this.state.cells, this.selC + 1, this.state.rows, this.state.headerType);
      this.state.cols++; this.rebuild();
    }, !has));
    this.toolbarEl.appendChild(btn(TBL.colDel, 'Supprimer colonne', () => {
      this.state.cells = deleteCol(this.state.cells, this.selC);
      this.state.cols = Math.max(1, this.state.cols - 1);
      this.selC = Math.min(this.selC, this.state.cols - 1);
      this.rebuild();
    }, !has || this.state.cols <= 1));

    this.toolbarEl.appendChild(sep());

    this.toolbarEl.appendChild(btn(TBL.mergeR, 'Fusionner →', () => {
      this.state.cells = mergeRight(this.state.cells, this.selR, this.selC); this.rebuild();
    }, !canMR));
    this.toolbarEl.appendChild(btn(TBL.mergeD, 'Fusionner ↓', () => {
      this.state.cells = mergeDown(this.state.cells, this.selR, this.selC); this.rebuild();
    }, !canMD));
    this.toolbarEl.appendChild(btn(TBL.splitH, 'Scinder ↔', () => {
      this.state.cells = splitH(this.state.cells, this.selR, this.selC); this.rebuild();
    }, !has || !cd || cd.colspan <= 1));
    this.toolbarEl.appendChild(btn(TBL.splitV, 'Scinder ↕', () => {
      this.state.cells = splitV(this.state.cells, this.selR, this.selC); this.rebuild();
    }, !has || !cd || cd.rowspan <= 1));

    this.toolbarEl.appendChild(sep());
    this.toolbarEl.appendChild(btn(TBL.cellProps, 'Propriétés du tableau', () => {
      if (this.modal.isOpen && this.modalMode === 'table') { this.modal.close(); return; }
      this.modalMode = 'table';
      this.modal.setTitle('Propriétés du tableau');
      this.buildPropsPanel();
      if (!this.modal.isOpen) this.modal.open();
    }));
    this.toolbarEl.appendChild(btn(TBL.cellEdit, 'Propriétés de la cellule', () => {
      if (this.modal.isOpen && this.modalMode === 'cell') { this.modal.close(); return; }
      this.modalMode = 'cell';
      this.modal.setTitle(has ? `Cellule L${this.selR + 1} · C${this.selC + 1} — Propriétés` : 'Propriétés de la cellule');
      this.buildPropsPanel();
      if (!this.modal.isOpen) this.modal.open();
    }, !has));

    // ── Formatage texte cellule ──
    this.toolbarEl.appendChild(sep());
    this.toolbarEl.appendChild(btn(TBL.bold,      'Gras',    () => document.execCommand('bold',          false)));
    this.toolbarEl.appendChild(btn(TBL.italic,    'Italique',() => document.execCommand('italic',        false)));
    this.toolbarEl.appendChild(btn(TBL.underline, 'Souligné',() => document.execCommand('underline',     false)));
    this.toolbarEl.appendChild(btn(TBL.strike,    'Barré',   () => document.execCommand('strikeThrough', false)));

    if (has) {
      const info = document.createElement('span');
      info.className = 'be-table-toolbar__info';
      info.textContent = `L${this.selR + 1} · C${this.selC + 1}`;
      if (cd && (cd.colspan > 1 || cd.rowspan > 1)) info.textContent += ` (${cd.colspan}×${cd.rowspan})`;
      this.toolbarEl.appendChild(info);
    }
  }
}

// ── HTML export helper ────────────────────────────────────────────────────────

function renderTableHtml(props: TableProps): HTMLElement {
  const wrap = document.createElement('div');
  const table = document.createElement('table');
  if (props.width) table.style.width = props.width;
  if (props.height) table.style.height = props.height;
  table.style.borderCollapse = props.cellSpacing === 0 ? 'collapse' : 'separate';
  if (props.cellSpacing > 0) table.style.borderSpacing = `${props.cellSpacing}px`;
  if (props.textAlign) table.style.textAlign = props.textAlign;
  if (props.caption) {
    const cap = document.createElement('caption');
    cap.textContent = props.caption;
    table.appendChild(cap);
  }
  const cells = ensureCells(props.cells, props.rows, props.cols, props.headerType);
  const tbody = document.createElement('tbody');
  table.appendChild(tbody);
  for (let r = 0; r < props.rows; r++) {
    const tr = document.createElement('tr');
    tbody.appendChild(tr);
    for (let c = 0; c < props.cols; c++) {
      const cd = cells[r]?.[c];
      if (!cd || cd._hidden) continue;
      const cell = document.createElement(cd.type) as HTMLTableCellElement;
      if (cd.colspan > 1) cell.colSpan = cd.colspan;
      if (cd.rowspan > 1) cell.rowSpan = cd.rowspan;
      const st: string[] = [`padding:${props.cellPadding}px`];
      if (props.borderSize > 0) st.push(`border:${props.borderSize}px solid ${cd.borderColor || '#d1d5db'}`);
      if (cd.width) st.push(`width:${cd.width}`);
      if (cd.height) st.push(`height:${cd.height}`);
      if (cd.backgroundColor) st.push(`background:${cd.backgroundColor}`);
      if (cd.textAlign) st.push(`text-align:${cd.textAlign}`);
      if (cd.verticalAlign) st.push(`vertical-align:${cd.verticalAlign}`);
      if (!cd.textWrap) st.push('white-space:nowrap');
      cell.style.cssText = st.join(';');
      cell.innerHTML = cd.content;
      tr.appendChild(cell);
    }
  }
  wrap.appendChild(table);
  return wrap;
}

// ── Shared helpers ────────────────────────────────────────────────────────────

function esc(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ── Icons (SVG 14×14) ─────────────────────────────────────────────────────────
const S = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">${d}</svg>`;
const F = (d: string) => `<svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14">${d}</svg>`;

const icn = {
  source:       S('<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>'),
  pageBreak:    S('<line x1="2" y1="12" x2="22" y2="12" stroke-dasharray="4 2"/><polyline points="8 8 12 12 16 8"/><polyline points="8 16 12 12 16 16"/>'),
  selectAll:    S('<rect x="2" y="2" width="20" height="20" rx="2" stroke-dasharray="4 2"/><line x1="9" y1="9" x2="15" y2="15"/><line x1="15" y1="9" x2="9" y2="15"/>'),
  removeFormat: S('<line x1="6" y1="18" x2="18" y2="6"/><path d="M6 6h8M10 6v12"/>'),
  ol:           S('<line x1="10" y1="6" x2="21" y2="6"/><line x1="10" y1="12" x2="21" y2="12"/><line x1="10" y1="18" x2="21" y2="18"/><path d="M4 6h1v4"/><path d="M4 10h2"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>'),
  ul:           S('<line x1="9" y1="6" x2="20" y2="6"/><line x1="9" y1="12" x2="20" y2="12"/><line x1="9" y1="18" x2="20" y2="18"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/>'),
  alignLeft:    S('<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="15" y2="12"/><line x1="3" y1="18" x2="18" y2="18"/>'),
  alignCenter:  S('<line x1="3" y1="6" x2="21" y2="6"/><line x1="6" y1="12" x2="18" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/>'),
  alignRight:   S('<line x1="3" y1="6" x2="21" y2="6"/><line x1="9" y1="12" x2="21" y2="12"/><line x1="6" y1="18" x2="21" y2="18"/>'),
  alignJustify: S('<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>'),
  bidiLtr:      S('<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="15" y2="12"/><polyline points="11 8 15 12 11 16"/>'),
  bidiRtl:      S('<line x1="3" y1="6" x2="21" y2="6"/><line x1="9" y1="12" x2="21" y2="12"/><polyline points="13 8 9 12 13 16"/>'),
  div:          S('<rect x="3" y="5" width="18" height="14" rx="1" stroke-dasharray="4 2"/><line x1="3" y1="9" x2="21" y2="9"/>'),
  table:        S('<rect x="3" y="3" width="18" height="18" rx="1"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/>'),
  hr:           S('<line x1="2" y1="12" x2="22" y2="12"/>'),
  specialChar:  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M12 3C8 3 5 7 5 12s3 9 7 9 7-4 7-9"/><path d="M16 8l-2 4h4l-2 4"/></svg>`,
  image:        S('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>'),
  link:         S('<path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/>'),
  unlink:       S('<path d="M18.84 12.25l1.72-1.71a5 5 0 00-7.07-7.07L11.78 5.18M5.16 11.75L3.44 13.46a5 5 0 007.07 7.07l1.71-1.71"/><line x1="1" y1="1" x2="23" y2="23"/>'),
  anchor:       S('<circle cx="12" cy="5" r="3"/><line x1="12" y1="8" x2="12" y2="21"/><path d="M5 12l7 9 7-9"/>'),
  bold:         `<svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14"><path d="M6 4h8a4 4 0 014 4 4 4 0 01-4 4H6z"/><path d="M6 12h9a4 4 0 014 4 4 4 0 01-4 4H6z"/></svg>`,
  italic:       `<svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14"><path d="M19 4H10M14 20H5M15 4L9 20"/></svg>`,
  underline:    S('<path d="M6 3v7a6 6 0 006 6 6 6 0 006-6V3"/><line x1="4" y1="21" x2="20" y2="21"/>'),
  strike:       S('<path d="M17.3 12H6.7C5.2 12 4 10.9 4 9.5S5.2 7 6.7 7h1.6"/><path d="M6.7 12h10.6c1.5 0 2.7 1.1 2.7 2.5S18.8 17 17.3 17h-1.6"/><line x1="4" y1="12" x2="20" y2="12"/>'),
  sub:          `<svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14"><path d="M4 5l8 8M12 5L4 13"/><path d="M20 21h-4c0-1.5.44-2 1.5-2.5S20 18 20 16.5a1.5 1.5 0 00-3 0"/></svg>`,
  sup:          `<svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14"><path d="M4 19l8-8M12 19L4 11"/><path d="M20 8h-4c0-1.5.44-2 1.5-2.5S20 5 20 3.5a1.5 1.5 0 00-3 0"/></svg>`,
  textColor:    `<svg viewBox="0 0 24 24" width="14" height="14"><text x="3" y="16" font-size="14" font-weight="bold" font-family="serif" fill="currentColor">A</text><rect x="3" y="18" width="18" height="3" fill="currentColor" rx="1"/></svg>`,
  bgColor:      `<svg viewBox="0 0 24 24" width="14" height="14"><path d="M20 14.66V20a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2h5.34" fill="none" stroke="currentColor" stroke-width="2"/><polygon points="18 2 22 6 12 16 8 16 8 12 18 2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="2" y="20" width="20" height="2" fill="currentColor" rx="1"/></svg>`,
};
