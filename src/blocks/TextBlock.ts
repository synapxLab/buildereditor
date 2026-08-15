import type { BlockDefinition, Block, RenderContext } from '../types';
import { sanitizeHtml } from '../utils/sanitize';
import { WysiwygEditor } from '../ui/WysiwygEditor';

export const TextBlock: BlockDefinition = {
  type: 'text',
  label: 'Texte',
  icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7V4h16v3M9 20h6M12 4v16"/></svg>`,
  defaultProps: {
    tagType: 'p',
    html: '<p>Cliquez pour éditer ce texte.</p>',
    align: 'left',
    padding: '8px',
  },
  propertiesSchema: [
    // ── Mise en page ──────────────────────────────────────────────────────────
    { key: 'align', label: 'Alignement texte', type: 'select', options: [
      { label: 'Gauche',   value: 'left' },
      { label: 'Centre',   value: 'center' },
      { label: 'Droite',   value: 'right' },
      { label: 'Justifié', value: 'justify' },
    ]},
    { key: 'padding',    label: 'Padding',          type: 'text', placeholder: '8px' },
    { key: 'margin',     label: 'Marge externe',     type: 'text', placeholder: '0' },
    { key: 'minHeight',  label: 'Hauteur minimale',  type: 'text', placeholder: 'auto' },
    // ── Typographie ───────────────────────────────────────────────────────────
    { key: 'fontFamily', label: 'Police', type: 'select', options: [
      { label: '(héritée)',       value: '' },
      { label: 'Arial',           value: 'Arial, sans-serif' },
      { label: 'Georgia',         value: 'Georgia, serif' },
      { label: 'Courier New',     value: "'Courier New', monospace" },
      { label: 'Verdana',         value: 'Verdana, sans-serif' },
      { label: 'Times New Roman', value: "'Times New Roman', serif" },
      { label: 'Trebuchet MS',    value: "'Trebuchet MS', sans-serif" },
      { label: 'Impact',          value: 'Impact, sans-serif' },
    ]},
    { key: 'fontSize',     label: 'Taille de police',    type: 'text', placeholder: 'inherit' },
    { key: 'fontWeight',   label: 'Graisse',             type: 'select', options: [
      { label: '(héritée)',     value: '' },
      { label: 'Fine (300)',    value: '300' },
      { label: 'Normale (400)', value: '400' },
      { label: 'Moyenne (500)', value: '500' },
      { label: 'Semi-gras (600)', value: '600' },
      { label: 'Gras (700)',    value: '700' },
    ]},
    { key: 'lineHeight',    label: 'Hauteur de ligne',    type: 'text', placeholder: '1.6' },
    { key: 'letterSpacing', label: 'Espacement lettres',  type: 'text', placeholder: '0' },
    // ── Couleurs ──────────────────────────────────────────────────────────────
    { key: 'color',           label: 'Couleur du texte', type: 'color' },
    { key: 'backgroundColor', label: 'Couleur de fond',  type: 'color' },
  ],
  render(block: Block, ctx: RenderContext): HTMLElement {
    const el = document.createElement('div');
    el.className = 'be-block-text';

    // ── Styles du conteneur ──────────────────────────────────────────────────
    el.style.textAlign = (block.props.align as string) || 'left';
    el.style.padding   = (block.props.padding as string) || '8px';
    if (block.props.margin)          el.style.margin          = block.props.margin as string;
    if (block.props.minHeight)       el.style.minHeight       = block.props.minHeight as string;
    if (block.props.fontFamily)      el.style.fontFamily      = block.props.fontFamily as string;
    if (block.props.fontSize)        el.style.fontSize        = block.props.fontSize as string;
    if (block.props.fontWeight)      el.style.fontWeight      = block.props.fontWeight as string;
    if (block.props.lineHeight)      el.style.lineHeight      = block.props.lineHeight as string;
    if (block.props.letterSpacing)   el.style.letterSpacing   = block.props.letterSpacing as string;
    if (block.props.color)           el.style.color           = block.props.color as string;
    if (block.props.backgroundColor) el.style.backgroundColor = block.props.backgroundColor as string;


    const html = (block.props.html as string) || '';

    if (ctx.editable) {
      // Éditeur WYSIWYG complet (sans bouton Source)
      const editor = new WysiwygEditor({ hideSource: true });
      editor.setValue(sanitizeHtml(html));
      editor.onChange = () => {
        ctx.onUpdate?.({ html: editor.getValue() });
      };
      el.appendChild(editor.el);
    } else {
      // Rendu statique : on réutilise le contenu tel quel
      const tag = (block.props.tagType as string) || 'p';
      const htmlTag = tag === 'label' ? 'span' : tag;
      const content = document.createElement(htmlTag);
      content.className = 'be-block-text__content';
      content.dataset.tag = tag;
      content.innerHTML = sanitizeHtml(html);
      el.appendChild(content);
    }

    return el;
  },
};
