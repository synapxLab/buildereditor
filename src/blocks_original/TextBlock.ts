import type { BlockDefinition, Block, RenderContext } from '../types';
import { sanitizeHtml } from '../utils/sanitize';

export const TextBlock: BlockDefinition = {
  type: 'text',
  label: 'Texte',
  icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7V4h16v3M9 20h6M12 4v16"/></svg>`,
  defaultProps: {
    html: '<p>Cliquez pour éditer ce texte.</p>',
    align: 'left',
    padding: '8px',
  },
  propertiesSchema: [
    { key: 'align', label: 'Alignement', type: 'select', options: [
      { label: 'Gauche', value: 'left' },
      { label: 'Centre', value: 'center' },
      { label: 'Droite', value: 'right' },
    ]},
    { key: 'padding', label: 'Padding', type: 'text', placeholder: '8px' },
    { key: 'color', label: 'Couleur texte', type: 'color' },
    { key: 'fontSize', label: 'Taille (px)', type: 'number', min: 10, max: 80 },
  ],
  render(block: Block, ctx: RenderContext): HTMLElement {
    const el = document.createElement('div');
    el.className = 'be-block-text';
    el.style.textAlign = (block.props.align as string) || 'left';
    el.style.padding = (block.props.padding as string) || '8px';
    if (block.props.color) el.style.color = block.props.color as string;
    if (block.props.fontSize) el.style.fontSize = `${block.props.fontSize}px`;

    const content = document.createElement('div');
    content.className = 'be-block-text__content';
    content.innerHTML = sanitizeHtml((block.props.html as string) || '');

    if (ctx.editable) {
      content.contentEditable = 'true';
      content.setAttribute('data-placeholder', 'Tapez votre texte...');

      // Mini toolbar for text formatting
      const toolbar = buildTextToolbar(content, block, ctx);
      el.appendChild(toolbar);

      content.addEventListener('input', () => {
        ctx.onUpdate?.({ html: content.innerHTML });
      });
      content.addEventListener('focus', () => toolbar.classList.add('be-text-toolbar--visible'));
      content.addEventListener('blur', () => {
        setTimeout(() => toolbar.classList.remove('be-text-toolbar--visible'), 150);
      });
    }

    el.appendChild(content);
    return el;
  },
};

function buildTextToolbar(target: HTMLElement, _block: Block, _ctx: RenderContext): HTMLElement {
  const bar = document.createElement('div');
  bar.className = 'be-text-toolbar';

  const actions: { cmd: string; label: string; icon: string }[] = [
    { cmd: 'bold', label: 'Gras', icon: '<strong>B</strong>' },
    { cmd: 'italic', label: 'Italique', icon: '<em>I</em>' },
    { cmd: 'underline', label: 'Souligné', icon: '<u>U</u>' },
    { cmd: 'justifyLeft', label: 'Gauche', icon: '⟵' },
    { cmd: 'justifyCenter', label: 'Centre', icon: '≡' },
    { cmd: 'justifyRight', label: 'Droite', icon: '⟶' },
  ];

  for (const a of actions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.innerHTML = a.icon;
    btn.title = a.label;
    btn.className = 'be-text-toolbar__btn';
    btn.setAttribute('aria-label', a.label);
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      target.focus();
      document.execCommand(a.cmd, false);
    });
    bar.appendChild(btn);
  }

  // Link button
  const linkBtn = document.createElement('button');
  linkBtn.type = 'button';
  linkBtn.innerHTML = '🔗';
  linkBtn.title = 'Lien';
  linkBtn.className = 'be-text-toolbar__btn';
  linkBtn.setAttribute('aria-label', 'Insérer un lien');
  linkBtn.addEventListener('mousedown', (e) => {
    e.preventDefault();
    target.focus();
    const url = prompt('URL du lien :');
    if (url) document.execCommand('createLink', false, url);
  });
  bar.appendChild(linkBtn);

  return bar;
}
