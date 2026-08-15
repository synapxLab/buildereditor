import type { BuilderDocument, Section, Row, Column, Block, PageStyles } from '../types';
import { DEFAULT_PAGE_STYLES } from '../types';
import { getBlock } from '../blocks/registry';

export class Serializer {
  toHtml(doc: BuilderDocument, { includeCss = true }: { includeCss?: boolean } = {}): string {
    const ps: PageStyles = { ...DEFAULT_PAGE_STYLES, ...(doc.pageStyles ?? {}) };
    const sections = doc.sections.map(s => this.sectionToHtml(s)).join('\n');
    const layoutCss = ps.layout === 'centered'
      ? `.be-page { max-width: ${ps.maxWidth}px; margin: 0 auto; }`
      : `.be-page { width: 100%; }`;

    const customCssBlock = includeCss && doc.customCss?.trim()
      ? `\n\n/* ── CSS personnalisé ── */\n${doc.customCss.trim()}`
      : '';

    return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: ${ps.fontFamily};
  background: ${ps.background};
  color: ${ps.pColor};
  font-size: ${ps.pSize}px;
  line-height: ${ps.pLineHeight};
}
${layoutCss}
.be-section { width: 100%; }
.be-row { display: flex; flex-wrap: wrap; }
.be-col { flex: 1; min-width: 0; }
p { font-size: ${ps.pSize}px; color: ${ps.pColor}; line-height: ${ps.pLineHeight}; margin: 0 0 .5em; }
p:last-child { margin-bottom: 0; }
h1 { font-size: ${ps.h1Size}px; color: ${ps.h1Color}; font-weight: ${ps.h1Weight}; }
h2 { font-size: ${ps.h2Size}px; color: ${ps.h2Color}; font-weight: ${ps.h2Weight}; }
h3 { font-size: ${ps.h3Size}px; color: ${ps.h3Color}; font-weight: ${ps.h3Weight}; }
a { color: ${ps.linkColor}; text-decoration: ${ps.linkDecoration}; }
label { font-size: ${ps.labelSize}px; color: ${ps.labelColor}; font-weight: ${ps.labelWeight}; }${customCssBlock}
</style>
</head>
<body>
<div class="be-page">
${sections}
</div>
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
