import type { Store } from './Store';
import type { EventBus } from './EventBus';

export const DND_BLOCK_TYPE = 'application/x-be-block-type';
export const DND_BLOCK_ID = 'application/x-be-block-id';

export interface DropTarget {
  sectionId: string;
  rowId: string;
  columnId: string;
  beforeBlockId?: string;
}

export class DndManager {
  private activeTarget: HTMLElement | null = null;

  constructor(private store: Store, private bus: EventBus) {}

  // ── Sidebar block drag ──────────────────────────────────────────────────────

  makeSidebarDraggable(el: HTMLElement, blockType: string): void {
    el.draggable = true;
    el.addEventListener('dragstart', e => {
      e.dataTransfer!.setData(DND_BLOCK_TYPE, blockType);
      e.dataTransfer!.effectAllowed = 'copy';
      el.classList.add('be-dragging');
    });
    el.addEventListener('dragend', () => el.classList.remove('be-dragging'));
  }

  // ── Canvas block drag ───────────────────────────────────────────────────────

  makeBlockDraggable(el: HTMLElement, blockId: string): void {
    el.draggable = true;
    el.addEventListener('dragstart', e => {
      e.dataTransfer!.setData(DND_BLOCK_ID, blockId);
      e.dataTransfer!.effectAllowed = 'move';
      el.classList.add('be-dragging');
      // prevent text selection from interfering
      e.stopPropagation();
    });
    el.addEventListener('dragend', () => {
      el.classList.remove('be-dragging');
      this.clearTarget();
    });
  }

  // ── Column drop zone ────────────────────────────────────────────────────────

  makeColumnDroppable(
    el: HTMLElement,
    sectionId: string,
    rowId: string,
    columnId: string,
    getDefaultProps: (type: string) => Record<string, unknown>,
  ): void {
    el.addEventListener('dragover', e => {
      e.preventDefault();
      e.dataTransfer!.dropEffect = 'copy';
      if (this.activeTarget !== el) {
        this.clearTarget();
        this.activeTarget = el;
        el.classList.add('be-drop-over');
      }
    });

    el.addEventListener('dragleave', e => {
      if (!el.contains(e.relatedTarget as Node)) {
        el.classList.remove('be-drop-over');
        if (this.activeTarget === el) this.activeTarget = null;
      }
    });

    el.addEventListener('drop', e => {
      e.preventDefault();
      el.classList.remove('be-drop-over');
      this.activeTarget = null;

      const blockType = e.dataTransfer!.getData(DND_BLOCK_TYPE);
      const blockId = e.dataTransfer!.getData(DND_BLOCK_ID);
      const beforeId = this.getDropBeforeId(e, el);

      if (blockType) {
        const props = getDefaultProps(blockType);
        this.store.addBlock(sectionId, rowId, columnId, blockType, props, beforeId);
        this.bus.emit('render');
      } else if (blockId) {
        this.store.moveBlockTo(blockId, sectionId, rowId, columnId, beforeId);
        this.bus.emit('render');
      }
    });
  }

  // Determine which block we're dropping before based on cursor Y position
  private getDropBeforeId(e: DragEvent, column: HTMLElement): string | undefined {
    const blocks = Array.from(column.querySelectorAll<HTMLElement>('.be-block'));
    for (const block of blocks) {
      const rect = block.getBoundingClientRect();
      if (e.clientY < rect.top + rect.height / 2) {
        return block.dataset.blockId;
      }
    }
    return undefined;
  }

  private clearTarget(): void {
    this.activeTarget?.classList.remove('be-drop-over');
    this.activeTarget = null;
  }
}
