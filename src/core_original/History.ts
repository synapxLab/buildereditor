import type { BuilderDocument } from '../types';
import type { Store } from './Store';
import type { EventBus } from './EventBus';

const MAX = 50;

export class History {
  private past: BuilderDocument[] = [];
  private future: BuilderDocument[] = [];
  private paused = false;

  constructor(private store: Store, private bus: EventBus) {
    this.bus.on('change', () => {
      if (!this.paused) {
        this.future = [];
        const snap = this.store.snapshot();
        this.past.push(snap);
        if (this.past.length > MAX) this.past.shift();
        this.bus.emit('history:update', { canUndo: this.canUndo(), canRedo: this.canRedo() });
      }
    });
  }

  undo(): void {
    if (this.past.length < 2) return;
    const current = this.past.pop()!;
    this.future.unshift(current);
    const prev = this.past[this.past.length - 1];
    this.paused = true;
    this.store.setDocument(prev);
    this.paused = false;
    this.bus.emit('history:update', { canUndo: this.canUndo(), canRedo: this.canRedo() });
  }

  redo(): void {
    if (!this.future.length) return;
    const next = this.future.shift()!;
    this.past.push(next);
    this.paused = true;
    this.store.setDocument(next);
    this.paused = false;
    this.bus.emit('history:update', { canUndo: this.canUndo(), canRedo: this.canRedo() });
  }

  canUndo(): boolean { return this.past.length > 1; }
  canRedo(): boolean { return this.future.length > 0; }

  init(): void {
    this.past = [this.store.snapshot()];
    this.future = [];
  }
}
