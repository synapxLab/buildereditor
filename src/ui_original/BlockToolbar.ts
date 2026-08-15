import type { Store } from '../core/Store';
import type { EventBus } from '../core/EventBus';

interface ToolbarOptions {
  store: Store;
  bus: EventBus;
  blockId: string;
  blockEl: HTMLElement;
}

export function attachBlockToolbar({ store, bus, blockId, blockEl }: ToolbarOptions): HTMLElement {
  const toolbar = document.createElement('div');
  toolbar.className = 'be-block-toolbar';
  toolbar.setAttribute('aria-label', 'Actions du bloc');

  const actions: { icon: string; label: string; fn: () => void }[] = [
    {
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="8 6 12 2 16 6"/><line x1="12" y1="2" x2="12" y2="14"/><polyline points="8 18 12 22 16 18"/></svg>`,
      label: 'Déplacer',
      fn: () => {},  // handled by DndManager (drag handle)
    },
    {
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="18 15 12 9 6 15"/></svg>`,
      label: 'Monter',
      fn: () => { store.moveBlockUp(blockId); bus.emit('render'); },
    },
    {
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>`,
      label: 'Descendre',
      fn: () => { store.moveBlockDown(blockId); bus.emit('render'); },
    },
    {
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>`,
      label: 'Dupliquer',
      fn: () => { store.duplicateBlock(blockId); bus.emit('render'); },
    },
    {
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>`,
      label: 'Supprimer',
      fn: () => {
        store.removeBlock(blockId);
        bus.emit('render');
      },
    },
  ];

  for (const a of actions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'be-block-toolbar__btn';
    btn.innerHTML = a.icon;
    btn.title = a.label;
    btn.setAttribute('aria-label', a.label);

    if (a.label === 'Déplacer') {
      btn.style.cursor = 'grab';
      blockEl.draggable = true;
      btn.addEventListener('mousedown', () => { blockEl.draggable = true; });
    } else {
      btn.addEventListener('click', (e) => { e.stopPropagation(); a.fn(); });
    }
    toolbar.appendChild(btn);
  }

  return toolbar;
}
