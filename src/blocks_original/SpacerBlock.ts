import type { BlockDefinition, Block, RenderContext } from '../types';

export const SpacerBlock: BlockDefinition = {
  type: 'spacer',
  label: 'Espaceur',
  icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="3" x2="12" y2="21"/><polyline points="8 7 12 3 16 7"/><polyline points="8 17 12 21 16 17"/></svg>`,
  defaultProps: { height: '40' },
  propertiesSchema: [
    { key: 'height', label: 'Hauteur (px)', type: 'range', min: 8, max: 200, step: 4 },
  ],
  render(block: Block, ctx: RenderContext): HTMLElement {
    const el = document.createElement('div');
    el.className = 'be-block-spacer';
    el.style.height = `${block.props.height ?? 40}px`;

    if (ctx.editable) {
      el.innerHTML = `<span class="be-block-spacer__label">${block.props.height ?? 40}px</span>`;
    }
    return el;
  },
};
