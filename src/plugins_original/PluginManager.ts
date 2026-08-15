import type { Plugin } from '../types';

export class PluginManager {
  private installed = new Set<string>();

  install(plugin: Plugin, builder: unknown): void {
    if (this.installed.has(plugin.name)) {
      console.warn(`[BuilderEditor] Plugin "${plugin.name}" déjà installé.`);
      return;
    }
    plugin.install(builder);
    this.installed.add(plugin.name);
  }

  isInstalled(name: string): boolean {
    return this.installed.has(name);
  }
}
