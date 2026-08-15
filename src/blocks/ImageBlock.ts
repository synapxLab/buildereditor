import type { BlockDefinition, Block, RenderContext } from '../types';

const PLACEHOLDER = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='200' viewBox='0 0 400 200'%3E%3Crect width='400' height='200' fill='%23f0f0f0'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' font-family='sans-serif' font-size='14' fill='%23aaa'%3ECliquez pour choisir une image%3C/text%3E%3C/svg%3E`;

export const ImageBlock: BlockDefinition = {
  type: 'image',
  label: 'Image',
  icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`,
  defaultProps: {
    src: '',
    alt: '',
    align: 'center',
    width: '100',
    link: '',
    padding: '8px',
  },
  propertiesSchema: [
    { key: 'src', label: 'Image', type: 'asset' },
    { key: 'alt', label: 'Texte alternatif', type: 'text', placeholder: 'Description...' },
    { key: 'link', label: 'Lien', type: 'url', placeholder: 'https://' },
    { key: 'width', label: 'Largeur (%)', type: 'range', min: 10, max: 100 },
    { key: 'align', label: 'Alignement', type: 'select', options: [
      { label: 'Gauche', value: 'left' },
      { label: 'Centre', value: 'center' },
      { label: 'Droite', value: 'right' },
    ]},
    { key: 'padding', label: 'Padding', type: 'text', placeholder: '8px' },
  ],
  render(block: Block, ctx: RenderContext): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'be-block-image';
    wrap.style.textAlign = (block.props.align as string) || 'center';
    wrap.style.padding = (block.props.padding as string) || '8px';

    const img = document.createElement('img');
    img.src = (block.props.src as string) || PLACEHOLDER;
    img.alt = (block.props.alt as string) || '';
    img.style.width = `${block.props.width ?? 100}%`;
    img.style.maxWidth = '100%';
    img.style.display = 'inline-block';

    if (ctx.editable && ctx.assets) {
      const overlay = document.createElement('div');
      overlay.className = 'be-block-image__overlay';
      overlay.innerHTML = `<span>Choisir une image</span>`;
      overlay.addEventListener('click', async () => {
        try {
          const asset = await ctx.assets!.pick();
          img.src = asset.url;
          if (asset.alt) img.alt = asset.alt;
          ctx.onUpdate?.({ src: asset.url, alt: asset.alt ?? block.props.alt });
        } catch (_) { /* cancelled */ }
      });
      const container = document.createElement('div');
      container.className = 'be-block-image__container';
      container.appendChild(img);
      container.appendChild(overlay);
      wrap.appendChild(container);
    } else if (block.props.link) {
      const a = document.createElement('a');
      a.href = block.props.link as string;
      a.appendChild(img);
      wrap.appendChild(a);
    } else {
      wrap.appendChild(img);
    }

    return wrap;
  },
};
