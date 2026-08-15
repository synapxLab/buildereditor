import type { BuilderDocument, Section, Row, Column, Block } from '../types';
import { getBlock } from '../blocks/registry';

export class Serializer {
  toHtml(doc: BuilderDocument): string {
    const sections = doc.sections.map(s => this.sectionToHtml(s)).join('\n');
    return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, sans-serif; }
.be-section { width: 100%; }
.be-row { display: flex; flex-wrap: wrap; }
.be-col { flex: 1; min-width: 0; }
</style>
</head>
<body>
${sections}
</body>
</html>`;
  }

  private sectionToHtml(section: Section): string {
    const style = [
      section.props.background ? `background:${section.props.background}` : '',
      section.props.padding ? `padding:${section.props.padding}` : '',
    ].filter(Boolean).join(';');

    const rows = section.rows.map(r => this.rowToHtml(r)).join('\n');
    return `<div class="be-section" style="${style}">\n${rows}\n</div>`;
  }

  private rowToHtml(row: Row): string {
    const gap = row.props.gap ?? 16;
    const style = `display:flex;flex-wrap:wrap;gap:${gap}px`;
    const cols = row.columns.map(c => this.columnToHtml(c)).join('\n');
    return `  <div class="be-row" style="${style}">\n${cols}\n  </div>`;
  }

  private columnToHtml(column: Column): string {
    const w = column.props.width ?? 12;
    const style = [
      `flex:${w}`,
      column.props.padding ? `padding:${column.props.padding}` : '',
    ].filter(Boolean).join(';');
    const blocks = column.blocks.map(b => this.blockToHtml(b)).join('\n');
    return `    <div class="be-col" style="${style}">\n${blocks}\n    </div>`;
  }

  private blockToHtml(block: Block): string {
    const def = getBlock(block.type);
    if (!def) return `<!-- unknown block type: ${block.type} -->`;
    const el = def.render(block, { editable: false });
    return `      ${el.outerHTML}`;
  }
}
