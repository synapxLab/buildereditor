import type { BlockDefinition, Block, RenderContext } from '../types';

export const DividerBlock: BlockDefinition = {
  type: 'divider',
  label: 'Séparateur',
  icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="12" x2="21" y2="12"/></svg>`,
  defaultProps: {
    thickness: '1',
    color: '#dddddd',
    marginY: '16',
    style: 'solid',
  },
  propertiesSchema: [
    { key: 'style', label: 'Style', type: 'select', options: [
      { label: 'Plein', value: 'solid' },
      { label: 'Tirets', value: 'dashed' },
      { label: 'Pointillés', value: 'dotted' },
    ]},
    { key: 'color', label: 'Couleur', type: 'color' },
    { key: 'thickness', label: 'Épaisseur (px)', type: 'range', min: 1, max: 10 },
    { key: 'marginY', label: 'Marge verticale (px)', type: 'range', min: 0, max: 60 },
  ],
  render(block: Block, _ctx: RenderContext): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'be-block-divider';
    const marginY = `${block.props.marginY ?? 16}px`;
    wrap.style.padding = `${marginY} 0`;

    const hr = document.createElement('hr');
    hr.style.border = 'none';
    hr.style.borderTop = `${block.props.thickness ?? 1}px ${block.props.style ?? 'solid'} ${block.props.color ?? '#dddddd'}`;
    hr.style.margin = '0';

    wrap.appendChild(hr);
    return wrap;
  },
};
