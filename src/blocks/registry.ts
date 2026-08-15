import type { BlockDefinition } from '../types';

const registry = new Map<string, BlockDefinition>();

export function registerBlock(def: BlockDefinition): void {
  registry.set(def.type, def);
}

export function getBlock(type: string): BlockDefinition | undefined {
  return registry.get(type);
}

export function getAllBlocks(): BlockDefinition[] {
  return Array.from(registry.values());
}
