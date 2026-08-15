import type { BlockDefinition, Block, RenderContext, PropertyField } from '../types';
import { pushModal, popModal, installEscapeHandler } from '../ui/modalStack';

// ─── Data types ───────────────────────────────────────────────────────────────

export interface CellData {
  content: string;
  type: 'td' | 'th';
  width: string;
  height: string;
  colspan: number;
  rowspan: number;
  textWrap: boolean;
  textAlign: string;
  verticalAlign: string;
  backgroundColor: string;
  borderColor: string;
  _hidden: boolean;
}

export interface TableProps {
  rows: number;
  cols: number;
  width: string;
  height: string;
  headerType: 'none' | 'first-row' | 'first-col' | 'both';
  borderSize: number;
  cellSpacing: number;
  cellPadding: number;
  textAlign: string;
  caption: string;
  ariaDescription: string;
  cells: CellData[][];
}

// ─── Cell factory ─────────────────────────────────────────────────────────────

export function blankCell(type: 'td' | 'th' = 'td'): CellData {
  return {
    content: '', type, width: '', height: '',
    colspan: 1, rowspan: 1, textWrap: true,
    textAlign: '', verticalAlign: '',
    backgroundColor: '', borderColor: '', _hidden: false,
  };
}

export function inferType(r: number, c: number, headerType: string): 'td' | 'th' {
  if (headerType === 'first-row' && r === 0) return 'th';
  if (headerType === 'first-col' && c === 0) return 'th';
  if (headerType === 'both' && (r === 0 || c === 0)) return 'th';
  return 'td';
}

export function ensureCells(src: CellData[][] | undefined, rows: number, cols: number, headerType: string): CellData[][] {
  const existing = src ?? [];
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) =>
      existing[r]?.[c] ? { ...existing[r][c] } : blankCell(inferType(r, c, headerType)),
    ),
  );
}

// ─── Table structural operations ──────────────────────────────────────────────

export function insertRow(cells: CellData[][], at: number, cols: number, headerType: string): CellData[][] {
  const result = cells.map(row => row.map(cd => ({ ...cd })));
  const newRow = Array.from({ length: cols }, (_, c) => blankCell(inferType(at, c, headerType)));

  // If a cell above spans over 'at', extend it instead of adding a new visible cell
  for (let c = 0; c < cols; c++) {
    for (let r = at - 1; r >= 0; r--) {
      if (!result[r]?.[c]) break;
      if (!result[r][c]._hidden) {
        if (r + result[r][c].rowspan > at) {
          result[r][c].rowspan++;
          newRow[c]._hidden = true;
        }
        break;
      }
    }
  }

  result.splice(at, 0, newRow);
  return result;
}

export function deleteRow(cells: CellData[][], r: number): CellData[][] {
  if (cells.length <= 1) return cells;
  // Reset all spans to avoid dangling references
  return cells
    .filter((_, i) => i !== r)
    .map(row => row.map(cd => ({ ...cd, rowspan: 1, _hidden: false })));
}

export function insertCol(cells: CellData[][], at: number, rows: number, headerType: string): CellData[][] {
  return cells.map((row, r) => {
    const result = row.map(cd => ({ ...cd }));
    const newCell = blankCell(inferType(r, at, headerType));

    // If a cell to the left spans over 'at', extend it instead
    for (let c = at - 1; c >= 0; c--) {
      if (!result[c]) break;
      if (!result[c]._hidden) {
        if (c + result[c].colspan > at) {
          result[c].colspan++;
          newCell._hidden = true;
        }
        break;
      }
    }

    result.splice(at, 0, newCell);
    return result;
  });
}

export function deleteCol(cells: CellData[][], c: number): CellData[][] {
  if (cells[0]?.length <= 1) return cells;
  // Reset all colspan spans to avoid dangling references
  return cells
    .map(row => row.filter((_, i) => i !== c))
    .map(row => row.map(cd => ({ ...cd, colspan: 1, _hidden: false })));
}

export function mergeRight(cells: CellData[][], r: number, c: number): CellData[][] {
  const result = cells.map(row => row.map(cd => ({ ...cd })));
  const src = result[r][c];
  const nextC = c + src.colspan;
  if (nextC >= result[r].length) return result;
  const tgt = result[r][nextC];
  if (tgt._hidden) return result;
  if (tgt.content.trim()) src.content = src.content ? src.content + ' ' + tgt.content : tgt.content;
  const absorbed = tgt.colspan;
  src.colspan += absorbed;
  for (let i = 0; i < absorbed && nextC + i < result[r].length; i++) {
    result[r][nextC + i]._hidden = true;
  }
  return result;
}

export function mergeDown(cells: CellData[][], r: number, c: number): CellData[][] {
  const result = cells.map(row => row.map(cd => ({ ...cd })));
  const src = result[r][c];
  const nextR = r + src.rowspan;
  if (nextR >= result.length) return result;
  const tgt = result[nextR][c];
  if (tgt._hidden) return result;
  if (tgt.content.trim()) src.content = src.content ? src.content + ' ' + tgt.content : tgt.content;
  const absorbed = tgt.rowspan;
  src.rowspan += absorbed;
  for (let i = 0; i < absorbed && nextR + i < result.length; i++) {
    result[nextR + i][c]._hidden = true;
  }
  return result;
}

export function splitH(cells: CellData[][], r: number, c: number): CellData[][] {
  const result = cells.map(row => row.map(cd => ({ ...cd })));
  const src = result[r][c];
  if (src.colspan <= 1) return result;
  const freed = c + src.colspan - 1;
  src.colspan--;
  result[r][freed] = blankCell(src.type);
  result[r][freed].rowspan = src.rowspan;
  return result;
}

export function splitV(cells: CellData[][], r: number, c: number): CellData[][] {
  const result = cells.map(row => row.map(cd => ({ ...cd })));
  const src = result[r][c];
  if (src.rowspan <= 1) return result;
  const freed = r + src.rowspan - 1;
  src.rowspan--;
  result[freed][c] = blankCell(src.type);
  result[freed][c].colspan = src.colspan;
  return result;
}

// ─── Small DOM helpers ────────────────────────────────────────────────────────

function mkBtn(svg: string, title: string, fn: () => void, disabled = false): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'be-table-toolbar__btn';
  b.innerHTML = svg;
  b.title = title;
  b.disabled = disabled;
  b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
  return b;
}

function mkSep(): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = 'be-table-toolbar__sep';
  return s;
}

function mkSelect(
  opts: { v: string; l: string }[],
  value: string,
  onChange: (v: string) => void,
): HTMLSelectElement {
  const sel = document.createElement('select');
  sel.className = 'be-field__select';
  for (const o of opts) {
    const opt = document.createElement('option');
    opt.value = o.v;
    opt.textContent = o.l;
    if (o.v === value) opt.selected = true;
    sel.appendChild(opt);
  }
  sel.addEventListener('change', () => onChange(sel.value));
  return sel;
}

function mkInput(type: string, value: string, ph: string, onChange: (v: string) => void): HTMLInputElement {
  const inp = document.createElement('input');
  inp.type = type;
  inp.className = 'be-field__input';
  inp.value = value;
  inp.placeholder = ph;
  inp.addEventListener('change', () => onChange(inp.value));
  return inp;
}

function mkColor(value: string, onChange: (v: string) => void): HTMLInputElement {
  const inp = document.createElement('input');
  inp.type = 'color';
  inp.value = /^#[0-9a-f]{3,6}$/i.test(value) ? value : '#d1d5db';
  inp.style.cssText = 'width:100%;height:28px;border:1px solid var(--be-border);border-radius:4px;cursor:pointer;';
  inp.addEventListener('input', () => onChange(inp.value));
  return inp;
}

// ─── Static render (for HTML export) ─────────────────────────────────────────

function renderStatic(props: TableProps): HTMLElement {
  const wrap = document.createElement('div');
  const table = document.createElement('table');
  if (props.width) table.style.width = props.width;
  if (props.height) table.style.height = props.height;
  table.style.borderCollapse = props.cellSpacing === 0 ? 'collapse' : 'separate';
  if (props.cellSpacing > 0) table.style.borderSpacing = `${props.cellSpacing}px`;
  if (props.textAlign) table.style.textAlign = props.textAlign;
  if (props.ariaDescription) table.setAttribute('aria-label', props.ariaDescription);

  if (props.caption) {
    const cap = document.createElement('caption');
    cap.textContent = props.caption;
    table.appendChild(cap);
  }

  const cells = ensureCells(props.cells, props.rows, props.cols, props.headerType);
  const hasHeadRow = props.headerType === 'first-row' || props.headerType === 'both';
  let thead: HTMLTableSectionElement | null = null;
  const tbody = document.createElement('tbody');
  if (hasHeadRow) { thead = document.createElement('thead'); table.appendChild(thead); }
  table.appendChild(tbody);

  for (let r = 0; r < props.rows; r++) {
    const tr = document.createElement('tr');
    (hasHeadRow && r === 0 ? thead! : tbody).appendChild(tr);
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

// ─── Editable render (for canvas) ────────────────────────────────────────────

function renderEditable(props: TableProps, ctx: RenderContext): HTMLElement {
  const state: TableProps = {
    ...props,
    cells: ensureCells(props.cells, props.rows, props.cols, props.headerType),
  };

  let selR = -1;
  let selC = -1;

  const container = document.createElement('div');
  container.className = 'be-table-container';

  const toolbar = document.createElement('div');
  toolbar.className = 'be-table-toolbar';
  container.appendChild(toolbar);

  const scrollWrap = document.createElement('div');
  scrollWrap.className = 'be-table-scroll';
  container.appendChild(scrollWrap);

  const modal = new TablePropsModal();
  let modalMode: 'table' | 'cell' = 'table';

  // ── Gestion JS de la visibilité de la toolbar ─────────────────────────────
  // La toolbar reste visible tant qu'une cellule est focalisée OU que la modale est ouverte.
  const setActive = (on: boolean): void => container.classList.toggle('be-table-container--active', on);

  // focusout : si le focus quitte le container ET que la modale est fermée → désactiver
  container.addEventListener('focusout', (e) => {
    const next = (e as FocusEvent).relatedTarget as Node | null;
    if (next && container.contains(next)) return; // focus resté dans le container
    if (modal.isOpen) return;                      // modale ouverte : on garde la toolbar
    setTimeout(() => {
      if (!modal.isOpen && !container.contains(document.activeElement)) setActive(false);
    }, 150);
  });

  // Quand la modale se ferme : retirer --active si plus de focus dans le container
  modal.onClose = () => {
    if (!container.contains(document.activeElement)) setActive(false);
  };

  const persist = (): void => {
    ctx.onUpdate?.(state as unknown as Record<string, unknown>);
  };

  const save = (): void => {
    persist();
    buildTable();
    buildToolbar();
    if (modal.isOpen) buildPropsPanel();
  };

  const buildTable = (): void => {
    scrollWrap.innerHTML = '';
    const table = document.createElement('table');
    table.className = 'be-table';
    if (state.width) table.style.width = state.width;
    if (state.height) table.style.height = state.height;
    table.style.borderCollapse = state.cellSpacing === 0 ? 'collapse' : 'separate';
    if (state.cellSpacing > 0) table.style.borderSpacing = `${state.cellSpacing}px`;
    if (state.textAlign) table.style.textAlign = state.textAlign;

    if (state.caption) {
      const cap = document.createElement('caption');
      cap.className = 'be-table__caption';
      cap.textContent = state.caption;
      table.appendChild(cap);
    }

    for (let r = 0; r < state.rows; r++) {
      const tr = document.createElement('tr');
      for (let c = 0; c < state.cols; c++) {
        const cd = state.cells[r]?.[c];
        if (!cd || cd._hidden) continue;

        const cell = document.createElement(cd.type) as HTMLTableCellElement;
        cell.className = 'be-table__cell';
        cell.dataset.r = String(r);
        cell.dataset.c = String(c);
        if (r === selR && c === selC) cell.classList.add('be-table__cell--selected');
        if (cd.colspan > 1) cell.colSpan = cd.colspan;
        if (cd.rowspan > 1) cell.rowSpan = cd.rowspan;

        cell.style.padding = `${state.cellPadding}px`;
        if (state.borderSize > 0) cell.style.border = `${state.borderSize}px solid ${cd.borderColor || '#d1d5db'}`;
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
          selR = rr; selC = cc;
          setActive(true);
          scrollWrap.querySelectorAll('.be-table__cell--selected').forEach(el => el.classList.remove('be-table__cell--selected'));
          cell.classList.add('be-table__cell--selected');
          buildToolbar();
          if (modal.isOpen) buildPropsPanel();
        });

        cell.addEventListener('blur', () => {
          if (state.cells[rr]?.[cc]) {
            state.cells[rr][cc].content = cell.innerHTML;
            persist();
          }
        });

        cell.addEventListener('keydown', (e) => {
          if (e.key === 'Tab') {
            e.preventDefault(); e.stopPropagation();
            const nextC = cc + cd.colspan;
            const nxt = nextC < state.cols
              ? scrollWrap.querySelector<HTMLElement>(`[data-r="${rr}"][data-c="${nextC}"]`)
              : scrollWrap.querySelector<HTMLElement>(`[data-r="${rr + 1}"][data-c="0"]`);
            nxt?.focus();
          }
        });

        tr.appendChild(cell);
      }
      table.appendChild(tr);
    }
    scrollWrap.appendChild(table);
  };

  const buildToolbar = (): void => {
    toolbar.innerHTML = '';
    const has = selR >= 0 && selC >= 0 && !!state.cells[selR]?.[selC];
    const cd = has ? state.cells[selR][selC] : null;

    const canMR = has && cd !== null && selC + cd.colspan < state.cols && !state.cells[selR]?.[selC + cd.colspan]?._hidden;
    const canMD = has && cd !== null && selR + cd.rowspan < state.rows && !state.cells[selR + cd.rowspan]?.[selC]?._hidden;

    // ── Row ops ──
    toolbar.appendChild(mkBtn(ICONS.rowBefore, 'Insérer ligne avant', () => {
      state.cells = insertRow(state.cells, selR, state.cols, state.headerType);
      state.rows++; selR++; save();
    }, !has));

    toolbar.appendChild(mkBtn(ICONS.rowAfter, 'Insérer ligne après', () => {
      state.cells = insertRow(state.cells, selR + 1, state.cols, state.headerType);
      state.rows++; save();
    }, !has));

    toolbar.appendChild(mkBtn(ICONS.rowDel, 'Supprimer ligne', () => {
      state.cells = deleteRow(state.cells, selR);
      state.rows = Math.max(1, state.rows - 1);
      selR = Math.min(selR, state.rows - 1);
      save();
    }, !has || state.rows <= 1));

    toolbar.appendChild(mkSep());

    // ── Col ops ──
    toolbar.appendChild(mkBtn(ICONS.colBefore, 'Insérer colonne avant', () => {
      state.cells = insertCol(state.cells, selC, state.rows, state.headerType);
      state.cols++; selC++; save();
    }, !has));

    toolbar.appendChild(mkBtn(ICONS.colAfter, 'Insérer colonne après', () => {
      state.cells = insertCol(state.cells, selC + 1, state.rows, state.headerType);
      state.cols++; save();
    }, !has));

    toolbar.appendChild(mkBtn(ICONS.colDel, 'Supprimer colonne', () => {
      state.cells = deleteCol(state.cells, selC);
      state.cols = Math.max(1, state.cols - 1);
      selC = Math.min(selC, state.cols - 1);
      save();
    }, !has || state.cols <= 1));

    toolbar.appendChild(mkSep());

    // ── Merge / split ──
    toolbar.appendChild(mkBtn(ICONS.mergeR, 'Fusionner →', () => {
      state.cells = mergeRight(state.cells, selR, selC); save();
    }, !canMR));

    toolbar.appendChild(mkBtn(ICONS.mergeD, 'Fusionner ↓', () => {
      state.cells = mergeDown(state.cells, selR, selC); save();
    }, !canMD));

    toolbar.appendChild(mkBtn(ICONS.splitH, 'Scinder horizontalement (↔)', () => {
      state.cells = splitH(state.cells, selR, selC); save();
    }, !has || !cd || cd.colspan <= 1));

    toolbar.appendChild(mkBtn(ICONS.splitV, 'Scinder verticalement (↕)', () => {
      state.cells = splitV(state.cells, selR, selC); save();
    }, !has || !cd || cd.rowspan <= 1));

    toolbar.appendChild(mkSep());
    toolbar.appendChild(mkBtn(ICONS.cellProps, 'Propriétés du tableau', () => {
      if (modal.isOpen && modalMode === 'table') { modal.close(); return; }
      modalMode = 'table';
      modal.setTitle('Propriétés du tableau');
      buildPropsPanel();
      if (!modal.isOpen) modal.open();
    }));
    toolbar.appendChild(mkBtn(ICONS.cellEdit, 'Propriétés de la cellule', () => {
      if (modal.isOpen && modalMode === 'cell') { modal.close(); return; }
      modalMode = 'cell';
      modal.setTitle(has ? `Cellule L${selR + 1} · C${selC + 1} — Propriétés` : 'Propriétés de la cellule');
      buildPropsPanel();
      if (!modal.isOpen) modal.open();
    }, !has));

    // ── Formatage texte cellule ──
    // mousedown.preventDefault() sur toolbar empêche la perte de focus de la cellule
    toolbar.appendChild(mkSep());
    toolbar.appendChild(mkBtn(ICONS.bold,      'Gras',    () => document.execCommand('bold',          false)));
    toolbar.appendChild(mkBtn(ICONS.italic,    'Italique',() => document.execCommand('italic',        false)));
    toolbar.appendChild(mkBtn(ICONS.underline, 'Souligné',() => document.execCommand('underline',     false)));
    toolbar.appendChild(mkBtn(ICONS.strike,    'Barré',   () => document.execCommand('strikeThrough', false)));

    // Row / col position indicator
    if (has) {
      const info = document.createElement('span');
      info.className = 'be-table-toolbar__info';
      info.textContent = `L${selR + 1} · C${selC + 1}`;
      if (cd && (cd.colspan > 1 || cd.rowspan > 1)) info.textContent += ` (${cd.colspan}×${cd.rowspan})`;
      toolbar.appendChild(info);
    }
  };

  const buildPropsPanel = (): void => {
    buildTablePropsPanel(modal.body, state, selR, selC, save, modalMode);
  };

  buildTable();
  buildToolbar();

  // Empêche la perte de focus de la cellule quand on clique sur un bouton de la toolbar.
  // Identique au pattern mousedown.preventDefault() de TextBlock.
  toolbar.addEventListener('mousedown', (e) => e.preventDefault());

  return container;
}

// ─── Shared props panel builder (utilisé par renderEditable + WysiwygTable) ───

// Remplit le body d'une modale avec les propriétés Tableau et/ou Cellule.
// mode='table' → section Tableau uniquement ; 'cell' → section Cellule ; 'both' → les deux.
export function buildTablePropsPanel(
  body: HTMLElement,
  state: TableProps,
  selR: number,
  selC: number,
  save: () => void,
  mode: 'table' | 'cell' | 'both' = 'both',
): void {
  body.innerHTML = '';

  const wrap = document.createElement('div');
  wrap.className = 'be-properties';
  body.appendChild(wrap);

  const field = (grid: HTMLElement, label: string, el: HTMLElement): void => {
    const row = document.createElement('div');
    row.className = 'be-field';
    const lbl = document.createElement('label');
    lbl.className = 'be-field__label';
    lbl.textContent = label;
    row.appendChild(lbl);
    row.appendChild(el);
    grid.appendChild(row);
  };

  // ── Section Tableau ──
  if (mode === 'table' || mode === 'both') {
    const tableTitle = document.createElement('div');
    tableTitle.className = 'be-properties__title';
    tableTitle.textContent = 'Tableau';
    wrap.appendChild(tableTitle);

    const tableGrid = document.createElement('div');
    tableGrid.className = 'be-table-props-grid';
    wrap.appendChild(tableGrid);

    field(tableGrid, 'Largeur', mkInput('text', state.width, '100%', v => { state.width = v; save(); }));
    field(tableGrid, 'En-têtes', mkSelect([
      { v: 'none', l: 'Aucun' }, { v: 'first-row', l: 'Première ligne' },
      { v: 'first-col', l: 'Première colonne' }, { v: 'both', l: 'Les deux' },
    ], state.headerType, v => {
      state.headerType = v as TableProps['headerType'];
      state.cells = ensureCells(state.cells, state.rows, state.cols, state.headerType);
      save();
    }));
    field(tableGrid, 'Bordure (px)', mkInput('number', String(state.borderSize), '0', v => { state.borderSize = Math.max(0, parseInt(v) || 0); save(); }));
    field(tableGrid, 'Espacement (px)', mkInput('number', String(state.cellSpacing), '0', v => { state.cellSpacing = Math.max(0, parseInt(v) || 0); save(); }));
    field(tableGrid, 'Marge interne (px)', mkInput('number', String(state.cellPadding), '8', v => { state.cellPadding = Math.max(0, parseInt(v) || 0); save(); }));
    field(tableGrid, 'Alignement', mkSelect([
      { v: 'left', l: 'Gauche' }, { v: 'center', l: 'Centré' }, { v: 'right', l: 'Droite' },
    ], state.textAlign, v => { state.textAlign = v; save(); }));
    field(tableGrid, 'Titre (caption)', mkInput('text', state.caption, 'Optionnel', v => { state.caption = v; save(); }));
  }

  // ── Section Cellule (si sélectionnée) ──
  if ((mode === 'cell' || mode === 'both') && selR >= 0 && selC >= 0 && state.cells[selR]?.[selC] && !state.cells[selR][selC]._hidden) {
    const cd = state.cells[selR][selC];

    const cellTitle = document.createElement('div');
    cellTitle.className = 'be-properties__title';
    if (mode === 'both') cellTitle.style.marginTop = '16px';
    cellTitle.textContent = `Cellule L${selR + 1} · C${selC + 1}`;
    wrap.appendChild(cellTitle);

    const cellGrid = document.createElement('div');
    cellGrid.className = 'be-table-props-grid';
    wrap.appendChild(cellGrid);

    field(cellGrid, 'Type', mkSelect(
      [{ v: 'td', l: 'Donnée (td)' }, { v: 'th', l: 'En-tête (th)' }],
      cd.type, v => { state.cells[selR][selC].type = v as 'td' | 'th'; save(); },
    ));
    field(cellGrid, 'Largeur', mkInput('text', cd.width, 'auto', v => { state.cells[selR][selC].width = v; save(); }));
    field(cellGrid, 'Hauteur', mkInput('text', cd.height, 'auto', v => { state.cells[selR][selC].height = v; save(); }));
    field(cellGrid, 'Colspan', mkInput('number', String(cd.colspan), '1', v => { state.cells[selR][selC].colspan = Math.max(1, parseInt(v) || 1); save(); }));
    field(cellGrid, 'Rowspan', mkInput('number', String(cd.rowspan), '1', v => { state.cells[selR][selC].rowspan = Math.max(1, parseInt(v) || 1); save(); }));
    field(cellGrid, 'Alignement H', mkSelect([
      { v: '', l: 'Hérité' }, { v: 'left', l: 'Gauche' }, { v: 'center', l: 'Centré' }, { v: 'right', l: 'Droite' },
    ], cd.textAlign, v => { state.cells[selR][selC].textAlign = v; save(); }));
    field(cellGrid, 'Alignement V', mkSelect([
      { v: '', l: 'Hérité' }, { v: 'top', l: 'Haut' }, { v: 'middle', l: 'Milieu' }, { v: 'bottom', l: 'Bas' },
    ], cd.verticalAlign, v => { state.cells[selR][selC].verticalAlign = v; save(); }));
    field(cellGrid, 'Fond', mkColor(cd.backgroundColor || '#ffffff', v => { state.cells[selR][selC].backgroundColor = v; save(); }));
    field(cellGrid, 'Bordure', mkColor(cd.borderColor || '#d1d5db', v => { state.cells[selR][selC].borderColor = v; save(); }));

    const wrapWrap = document.createElement('label');
    wrapWrap.className = 'be-field__label';
    wrapWrap.style.cssText = 'display:flex;align-items:center;gap:6px;cursor:pointer;';
    const wrapChk = document.createElement('input');
    wrapChk.type = 'checkbox';
    wrapChk.checked = cd.textWrap;
    wrapChk.addEventListener('change', () => { state.cells[selR][selC].textWrap = wrapChk.checked; save(); });
    wrapWrap.appendChild(wrapChk);
    wrapWrap.append('Retour à la ligne');
    field(cellGrid, 'Texte', wrapWrap as unknown as HTMLElement);
  } else if (mode === 'cell') {
    const msg = document.createElement('p');
    msg.style.cssText = 'padding:12px;color:var(--be-text-muted);font-size:12px;margin:0;';
    msg.textContent = 'Cliquez sur une cellule pour afficher ses propriétés.';
    wrap.appendChild(msg);
  }
}

// ─── Modale propriétés tableau (position:fixed, style be-props-modal) ─────────
// Partagée entre Builder (renderEditable) et Wysiwyg (WysiwygTable).

export class TablePropsModal {
  isOpen = false;
  readonly body: HTMLElement;
  /** Appelé après chaque fermeture (Escape, backdrop, bouton ✕). */
  onClose?: () => void;
  private readonly overlay: HTMLElement;
  private readonly titleEl: HTMLElement;

  constructor() {
    installEscapeHandler();

    this.overlay = document.createElement('div');
    this.overlay.className = 'be-props-modal be-table-props-modal';
    this.overlay.style.cssText = 'position:fixed;inset:0;display:none;z-index:9999;';
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-modal', 'true');

    const dialog = document.createElement('div');
    dialog.className = 'be-props-modal__dialog';

    const header = document.createElement('div');
    header.className = 'be-props-modal__header';

    this.titleEl = document.createElement('span');
    this.titleEl.className = 'be-props-modal__title';
    this.titleEl.textContent = 'Propriétés du tableau';
    const titleEl = this.titleEl;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'be-props-modal__close';
    closeBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
    closeBtn.title = 'Fermer';
    closeBtn.addEventListener('click', () => this.close());

    header.appendChild(titleEl);
    header.appendChild(closeBtn);

    this.body = document.createElement('div');
    this.body.className = 'be-props-modal__body';

    dialog.appendChild(header);
    dialog.appendChild(this.body);
    this.overlay.appendChild(dialog);

    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
  }

  open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    document.body.appendChild(this.overlay);
    this.overlay.style.display = 'flex';
    pushModal(() => this.close());
  }

  setTitle(text: string): void {
    this.titleEl.textContent = text;
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.overlay.style.display = 'none';
    this.overlay.remove();
    popModal();
    this.onClose?.();
  }
}

// ─── Icons ────────────────────────────────────────────────────────────────────

export const ICONS = {
  rowBefore: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="3" y="14" width="18" height="7" rx="1"/><line x1="12" y1="3" x2="12" y2="11"/><line x1="8" y1="7" x2="16" y2="7"/></svg>`,
  rowAfter:  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="3" y="3" width="18" height="7" rx="1"/><line x1="12" y1="13" x2="12" y2="21"/><line x1="8" y1="17" x2="16" y2="17"/></svg>`,
  rowDel:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="3" y="8" width="18" height="8" rx="1"/><line x1="9" y1="12" x2="15" y2="12"/></svg>`,
  colBefore: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="14" y="3" width="7" height="18" rx="1"/><line x1="3" y1="12" x2="11" y2="12"/><line x1="7" y1="8" x2="7" y2="16"/></svg>`,
  colAfter:  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="3" y="3" width="7" height="18" rx="1"/><line x1="13" y1="12" x2="21" y2="12"/><line x1="17" y1="8" x2="17" y2="16"/></svg>`,
  colDel:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="8" y="3" width="8" height="18" rx="1"/><line x1="12" y1="8" x2="12" y2="16"/></svg>`,
  mergeR:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="2" y="5" width="8" height="14" rx="1"/><rect x="14" y="5" width="8" height="14" rx="1"/><polyline points="10 9 14 12 10 15"/><line x1="10" y1="12" x2="14" y2="12"/></svg>`,
  mergeD:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="5" y="2" width="14" height="8" rx="1"/><rect x="5" y="14" width="14" height="8" rx="1"/><polyline points="9 10 12 14 15 10"/><line x1="12" y1="10" x2="12" y2="14"/></svg>`,
  splitH:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="2" y="5" width="20" height="14" rx="1"/><line x1="12" y1="5" x2="12" y2="19"/><polyline points="9 8 6 12 9 16"/><polyline points="15 8 18 12 15 16"/></svg>`,
  splitV:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="2" y="5" width="20" height="14" rx="1"/><line x1="2" y1="12" x2="22" y2="12"/><polyline points="6 9 12 6 18 9"/><polyline points="6 15 12 18 18 15"/></svg>`,
  cellProps: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="9" x2="9" y2="21"/></svg>`,
  cellEdit:  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/><rect x="9" y="9" width="6" height="6" fill="currentColor"/></svg>`,
  // Text formatting (for cell wysiwyg editing)
  bold:      `<svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14"><path d="M6 4h8a4 4 0 014 4 4 4 0 01-4 4H6z"/><path d="M6 12h9a4 4 0 014 4 4 4 0 01-4 4H6z"/></svg>`,
  italic:    `<svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14"><path d="M19 4H10M14 20H5M15 4L9 20"/></svg>`,
  underline: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M6 3v7a6 6 0 006 6 6 6 0 006-6V3"/><line x1="4" y1="21" x2="20" y2="21"/></svg>`,
  strike:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M17.3 12H6.7C5.2 12 4 10.9 4 9.5S5.2 7 6.7 7h1.6"/><path d="M6.7 12h10.6c1.5 0 2.7 1.1 2.7 2.5S18.8 17 17.3 17h-1.6"/><line x1="4" y1="12" x2="20" y2="12"/></svg>`,
};

// ─── Block definition ─────────────────────────────────────────────────────────

const DEFAULT_CELLS: CellData[][] = ensureCells(undefined, 3, 3, 'first-row');

export const TableBlock: BlockDefinition = {
  type: 'table',
  label: 'Tableau',
  icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="9" x2="9" y2="21"/><line x1="15" y1="9" x2="15" y2="21"/></svg>`,
  defaultProps: {
    rows: 3, cols: 3,
    width: '100%', height: '',
    headerType: 'first-row',
    borderSize: 1, cellSpacing: 0, cellPadding: 8,
    textAlign: 'left',
    caption: '', ariaDescription: '',
    cells: DEFAULT_CELLS,
  } as unknown as Record<string, unknown>,
  propertiesSchema: [
    { key: 'rows', label: 'Nombre de lignes', type: 'number', min: 1, max: 50 },
    { key: 'cols', label: 'Nombre de colonnes', type: 'number', min: 1, max: 20 },
    { key: 'width', label: 'Largeur (px ou %)', type: 'text', placeholder: '100%' },
    { key: 'height', label: 'Hauteur', type: 'text', placeholder: 'auto' },
    {
      key: 'headerType', label: "Type d'en-tête", type: 'select', options: [
        { label: 'Aucun', value: 'none' },
        { label: 'Première ligne', value: 'first-row' },
        { label: 'Première colonne', value: 'first-col' },
        { label: 'Les deux', value: 'both' },
      ],
    },
    { key: 'borderSize', label: 'Taille de bordure (px)', type: 'number', min: 0, max: 10 },
    { key: 'cellSpacing', label: 'Espacement cellules (px)', type: 'number', min: 0, max: 20 },
    { key: 'cellPadding', label: 'Marge interne (px)', type: 'number', min: 0, max: 40 },
    {
      key: 'textAlign', label: 'Alignement global', type: 'select', options: [
        { label: 'Gauche', value: 'left' },
        { label: 'Centré', value: 'center' },
        { label: 'Droite', value: 'right' },
      ],
    },
    { key: 'caption', label: 'Titre du tableau', type: 'text', placeholder: 'Caption (optionnel)' },
    { key: 'ariaDescription', label: 'Description accessible (aria)', type: 'textarea', placeholder: 'Description du tableau pour les lecteurs d\'écran' },
  ] as PropertyField[],

  render(block: Block, ctx: RenderContext): HTMLElement {
    const props = block.props as unknown as TableProps;
    if (!ctx.editable) return renderStatic(props);
    return renderEditable(props, ctx);
  },
};
