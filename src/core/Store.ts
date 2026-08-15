import type { BuilderDocument, Section, Row, Column, Block, SelectedNode, PageStyles } from '../types';
import { DEFAULT_PAGE_STYLES } from '../types';
import { EventBus } from './EventBus';
import { nanoid } from '../utils/nanoid';

export class Store {
  private doc: BuilderDocument;
  private selection: SelectedNode | null = null;
  private pageStyles: PageStyles;
  private customCss = '';

  constructor(private bus: EventBus, initial?: BuilderDocument) {
    this.doc = initial ? structuredClone(initial) : { version: 1, sections: [] };
    this.pageStyles = { ...DEFAULT_PAGE_STYLES, ...(initial?.pageStyles ?? {}) };
    this.customCss = initial?.customCss ?? '';
  }

  // ─── Document ───────────────────────────────────────────────────────────────

  getDocument(): BuilderDocument {
    return { ...structuredClone(this.doc), pageStyles: { ...this.pageStyles }, customCss: this.customCss };
  }

  setDocument(doc: BuilderDocument, silent = false): void {
    this.doc = structuredClone(doc);
    this.pageStyles = { ...DEFAULT_PAGE_STYLES, ...(doc.pageStyles ?? {}) };
    this.customCss = doc.customCss ?? '';
    if (!silent) {
      this.bus.emit('change', this.getDocument());
      this.bus.emit('render');
      this.bus.emit('styles:update', this.getPageStyles());
      this.bus.emit('customcss', this.customCss);
    }
  }

  snapshot(): BuilderDocument {
    return { ...structuredClone(this.doc), pageStyles: { ...this.pageStyles }, customCss: this.customCss };
  }

  // ─── Custom CSS ───────────────────────────────────────────────────────────────

  getCustomCss(): string { return this.customCss; }

  setCustomCss(css: string): void {
    this.customCss = css;
    this.bus.emit('change', this.getDocument());
    this.bus.emit('customcss', css);
  }

  // ─── Page styles ─────────────────────────────────────────────────────────────

  getPageStyles(): PageStyles {
    return { ...this.pageStyles };
  }

  updatePageStyles(patch: Partial<PageStyles>): void {
    Object.assign(this.pageStyles, patch);
    this.bus.emit('change', this.getDocument());
    this.bus.emit('styles:update', this.getPageStyles());
  }

  // ─── Selection ──────────────────────────────────────────────────────────────

  getSelection(): SelectedNode | null {
    return this.selection;
  }

  select(node: SelectedNode | null): void {
    this.selection = node;
    this.bus.emit('select', node);
  }

  // ─── Section ────────────────────────────────────────────────────────────────

  addSection(afterId?: string, cols = 1): Section {
    const section = this.makeSection(cols);
    if (afterId) {
      const i = this.doc.sections.findIndex(s => s.id === afterId);
      this.doc.sections.splice(i + 1, 0, section);
    } else {
      this.doc.sections.push(section);
    }
    this.changed();
    return section;
  }

  private makeSection(cols = 1): Section {
    return {
      id: nanoid(),
      props: { padding: '20px 0', background: '#ffffff' },
      rows: [this.makeRow(cols)],
    };
  }

  private makeRow(cols = 1): Row {
    return {
      id: nanoid(),
      props: { gap: 16 },
      columns: Array.from({ length: cols }, () => ({
        id: nanoid(),
        props: { width: Math.floor(12 / cols) },
        blocks: [],
      })),
    };
  }

  updateSection(id: string, props: Partial<Section['props']>): void {
    const s = this.findSection(id);
    if (!s) return;
    Object.assign(s.props, props);
    this.changed();
  }

  removeSection(id: string): void {
    this.doc.sections = this.doc.sections.filter(s => s.id !== id);
    this.changed();
  }

  duplicateSection(id: string): void {
    const i = this.doc.sections.findIndex(s => s.id === id);
    if (i < 0) return;
    const clone = structuredClone(this.doc.sections[i]);
    this.regenIds(clone);
    this.doc.sections.splice(i + 1, 0, clone);
    this.changed();
  }

  moveSectionUp(id: string): void {
    const i = this.doc.sections.findIndex(s => s.id === id);
    if (i > 0) { this.swap(this.doc.sections, i - 1, i); this.changed(); }
  }

  moveSectionDown(id: string): void {
    const i = this.doc.sections.findIndex(s => s.id === id);
    if (i >= 0 && i < this.doc.sections.length - 1) { this.swap(this.doc.sections, i, i + 1); this.changed(); }
  }

  // ─── Row ────────────────────────────────────────────────────────────────────

  addRow(sectionId: string, cols = 1, afterRowId?: string): Row {
    const section = this.findSection(sectionId)!;
    const row = this.makeRow(cols);
    if (afterRowId) {
      const i = section.rows.findIndex(r => r.id === afterRowId);
      section.rows.splice(i + 1, 0, row);
    } else {
      section.rows.push(row);
    }
    this.changed();
    return row;
  }

  removeRow(sectionId: string, rowId: string): void {
    const s = this.findSection(sectionId);
    if (!s) return;
    s.rows = s.rows.filter(r => r.id !== rowId);
    this.changed();
  }

  updateRow(sectionId: string, rowId: string, props: Partial<Row['props']>): void {
    const row = this.findRow(sectionId, rowId);
    if (!row) return;
    Object.assign(row.props, props);
    this.changed();
  }

  // ─── Column ─────────────────────────────────────────────────────────────────

  updateColumn(sectionId: string, rowId: string, columnId: string, props: Partial<Column['props']>): void {
    const col = this.findColumn(sectionId, rowId, columnId);
    if (!col) return;
    Object.assign(col.props, props);
    this.changed();
  }

  // ─── Block ──────────────────────────────────────────────────────────────────

  addBlock(sectionId: string, rowId: string, columnId: string, type: string, defaultProps: Record<string, unknown>, beforeBlockId?: string): Block {
    const col = this.findColumn(sectionId, rowId, columnId)!;
    const block: Block = { id: nanoid(), type, props: structuredClone(defaultProps) };
    if (beforeBlockId) {
      const i = col.blocks.findIndex(b => b.id === beforeBlockId);
      col.blocks.splice(i >= 0 ? i : col.blocks.length, 0, block);
    } else {
      col.blocks.push(block);
    }
    this.changed();
    return block;
  }

  updateBlock(blockId: string, props: Record<string, unknown>, noRender = false): void {
    const found = this.findBlockById(blockId);
    if (!found) return;
    Object.assign(found.block.props, props);
    if (noRender) {
      // Mise à jour silencieuse (ex. saisie texte live) : on sauvegarde l'état
      // pour l'historique mais on ne re-rend pas le canvas.
      this.bus.emit('change', this.getDocument());
    } else {
      this.changed();
    }
  }

  removeBlock(blockId: string): void {
    this.forEachColumn(col => {
      col.blocks = col.blocks.filter(b => b.id !== blockId);
    });
    this.changed();
  }

  duplicateBlock(blockId: string): void {
    this.forEachColumn(col => {
      const i = col.blocks.findIndex(b => b.id === blockId);
      if (i >= 0) {
        const clone = structuredClone(col.blocks[i]);
        clone.id = nanoid();
        col.blocks.splice(i + 1, 0, clone);
      }
    });
    this.changed();
  }

  moveBlockUp(blockId: string): void {
    this.forEachColumn(col => {
      const i = col.blocks.findIndex(b => b.id === blockId);
      if (i > 0) this.swap(col.blocks, i - 1, i);
    });
    this.changed();
  }

  moveBlockDown(blockId: string): void {
    this.forEachColumn(col => {
      const i = col.blocks.findIndex(b => b.id === blockId);
      if (i >= 0 && i < col.blocks.length - 1) this.swap(col.blocks, i, i + 1);
    });
    this.changed();
  }

  moveBlockTo(blockId: string, targetSectionId: string, targetRowId: string, targetColumnId: string, beforeBlockId?: string): void {
    let block: Block | null = null;
    this.forEachColumn(col => {
      const i = col.blocks.findIndex(b => b.id === blockId);
      if (i >= 0) [block] = col.blocks.splice(i, 1);
    });
    if (!block) return;
    const col = this.findColumn(targetSectionId, targetRowId, targetColumnId)!;
    if (beforeBlockId) {
      const i = col.blocks.findIndex(b => b.id === beforeBlockId);
      col.blocks.splice(i >= 0 ? i : col.blocks.length, 0, block);
    } else {
      col.blocks.push(block);
    }
    this.changed();
  }

  // ─── Finders ────────────────────────────────────────────────────────────────

  findSection(id: string): Section | undefined {
    return this.doc.sections.find(s => s.id === id);
  }

  findRow(sectionId: string, rowId: string): Row | undefined {
    return this.findSection(sectionId)?.rows.find(r => r.id === rowId);
  }

  findColumn(sectionId: string, rowId: string, columnId: string): Column | undefined {
    return this.findRow(sectionId, rowId)?.columns.find(c => c.id === columnId);
  }

  findBlockById(blockId: string): { block: Block; column: Column; row: Row; section: Section } | null {
    for (const section of this.doc.sections) {
      for (const row of section.rows) {
        for (const column of row.columns) {
          const block = column.blocks.find(b => b.id === blockId);
          if (block) return { block, column, row, section };
        }
      }
    }
    return null;
  }

  // ─── Helpers ────────────────────────────────────────────────────────────────

  private forEachColumn(fn: (col: Column, row: Row, section: Section) => void): void {
    for (const section of this.doc.sections) {
      for (const row of section.rows) {
        for (const col of row.columns) fn(col, row, section);
      }
    }
  }

  private swap<T>(arr: T[], i: number, j: number): void {
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }

  private regenIds(section: Section): void {
    section.id = nanoid();
    for (const row of section.rows) {
      row.id = nanoid();
      for (const col of row.columns) {
        col.id = nanoid();
        for (const block of col.blocks) block.id = nanoid();
      }
    }
  }

  private changed(): void {
    this.bus.emit('change', this.getDocument());
    this.bus.emit('render');
  }
}
