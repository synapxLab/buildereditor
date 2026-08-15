import type { BlockDefinition, Block, RenderContext } from '../types';

export const ButtonBlock: BlockDefinition = {
  type: 'button',
  label: 'Bouton',
  icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="8" width="18" height="8" rx="4"/><path d="M8 12h8"/></svg>`,
  defaultProps: {
    label: 'Cliquez ici',
    url: '#',
    align: 'center',
    bgColor: '#007bff',
    textColor: '#ffffff',
    borderRadius: '6',
    paddingX: '24',
    paddingY: '12',
    fullWidth: false,
  },
  propertiesSchema: [
    { key: 'label', label: 'Texte du bouton', type: 'text', placeholder: 'Cliquez ici' },
    { key: 'url', label: 'URL', type: 'url', placeholder: 'https://' },
    { key: 'align', label: 'Alignement', type: 'select', options: [
      { label: 'Gauche', value: 'left' },
      { label: 'Centre', value: 'center' },
      { label: 'Droite', value: 'right' },
    ]},
    { key: 'bgColor', label: 'Couleur fond', type: 'color' },
    { key: 'textColor', label: 'Couleur texte', type: 'color' },
    { key: 'borderRadius', label: 'Rayon (px)', type: 'range', min: 0, max: 50 },
    { key: 'paddingX', label: 'Padding H (px)', type: 'range', min: 4, max: 80 },
    { key: 'paddingY', label: 'Padding V (px)', type: 'range', min: 4, max: 40 },
  ],
  render(block: Block, ctx: RenderContext): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'be-block-button';
    wrap.style.textAlign = (block.props.align as string) || 'center';
    wrap.style.padding = '8px';

    const btn = document.createElement('a');
    btn.className = 'be-block-button__btn';
    btn.href = ctx.editable ? '#' : (block.props.url as string) || '#';
    btn.textContent = (block.props.label as string) || 'Cliquez ici';
    btn.style.backgroundColor = (block.props.bgColor as string) || '#007bff';
    btn.style.color = (block.props.textColor as string) || '#ffffff';
    btn.style.borderRadius = `${block.props.borderRadius ?? 6}px`;
    btn.style.padding = `${block.props.paddingY ?? 12}px ${block.props.paddingX ?? 24}px`;
    if (block.props.fullWidth) btn.style.display = 'block';

    if (ctx.editable) {
      btn.addEventListener('click', e => e.preventDefault());
      btn.contentEditable = 'true';
      btn.addEventListener('input', () => {
        ctx.onUpdate?.({ label: btn.textContent ?? '' });
      });
    }

    wrap.appendChild(btn);
    return wrap;
  },
};
