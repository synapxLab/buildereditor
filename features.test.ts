/**
 * Unit tests for recent features:
 *  1. Serializer – toHtml with customCss
 *  2. Store      – customCss management
 *  3. CssEditor  – panel open/close state
 *  4. PropertiesPanel – ID + Class row
 *  5. Canvas helpers – applyCustomId / applyCustomClass
 *  6. BuilderEditor.toHtml({ includeCss: false })
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function makeMinimalDoc(customCss?: string) {
  return {
    version: 1 as const,
    sections: [] as import('./src/types').Section[],
    customCss,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Serializer
// ─────────────────────────────────────────────────────────────────────────────

describe('Serializer – toHtml', () => {
  let Serializer: typeof import('./src/core/Serializer').Serializer;

  beforeEach(async () => {
    // Re-import each time so tests are isolated from each other
    const mod = await import('./src/core/Serializer');
    Serializer = mod.Serializer;
  });

  it('includes customCss in <style> tag when present and includeCss=true (default)', () => {
    const s = new Serializer();
    const doc = makeMinimalDoc('.my-class { color: red; }');
    const html = s.toHtml(doc);
    expect(html).toContain('.my-class { color: red; }');
    expect(html).toContain('<style>');
  });

  it('does NOT include customCss when includeCss=false', () => {
    const s = new Serializer();
    const doc = makeMinimalDoc('.my-class { color: red; }');
    const html = s.toHtml(doc, { includeCss: false });
    expect(html).not.toContain('.my-class');
  });

  it('includes the customCss comment separator when customCss is present', () => {
    const s = new Serializer();
    const doc = makeMinimalDoc('body { margin: 0; }');
    const html = s.toHtml(doc);
    expect(html).toContain('/* ── CSS personnalisé ── */');
    expect(html).toContain('body { margin: 0; }');
  });

  it('does NOT append CSS block when customCss is undefined', () => {
    const s = new Serializer();
    const doc = makeMinimalDoc(undefined);
    const html = s.toHtml(doc);
    expect(html).not.toContain('CSS personnalisé');
  });

  it('does NOT append CSS block when customCss is empty string', () => {
    const s = new Serializer();
    const doc = makeMinimalDoc('');
    const html = s.toHtml(doc);
    expect(html).not.toContain('CSS personnalisé');
  });

  it('does NOT append CSS block when customCss is only whitespace', () => {
    const s = new Serializer();
    const doc = makeMinimalDoc('   \n  ');
    const html = s.toHtml(doc);
    expect(html).not.toContain('CSS personnalisé');
  });

  it('trims customCss before inserting it', () => {
    const s = new Serializer();
    const doc = makeMinimalDoc('  .trimmed { }  ');
    const html = s.toHtml(doc);
    // The trimmed version should appear, not the leading/trailing spaces
    expect(html).toContain('.trimmed { }');
  });

  it('returns a complete HTML document with doctype', () => {
    const s = new Serializer();
    const doc = makeMinimalDoc();
    const html = s.toHtml(doc);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain('</html>');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Store – customCss management
// ─────────────────────────────────────────────────────────────────────────────

describe('Store – customCss management', () => {
  let EventBus: typeof import('./src/core/EventBus').EventBus;
  let Store: typeof import('./src/core/Store').Store;

  beforeEach(async () => {
    const busMod = await import('./src/core/EventBus');
    const storeMod = await import('./src/core/Store');
    EventBus = busMod.EventBus;
    Store = storeMod.Store;
  });

  it('getCustomCss() returns empty string by default', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    expect(store.getCustomCss()).toBe('');
  });

  it('getCustomCss() returns the initial customCss from document', () => {
    const bus = new EventBus();
    const doc = makeMinimalDoc('.init { color: blue; }');
    const store = new Store(bus, doc);
    expect(store.getCustomCss()).toBe('.init { color: blue; }');
  });

  it('setCustomCss(css) emits "customcss" event with the css value', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    const handler = vi.fn();
    bus.on('customcss', handler);
    store.setCustomCss('.test { }');
    expect(handler).toHaveBeenCalledWith('.test { }');
  });

  it('setCustomCss(css) emits "change" event', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    const handler = vi.fn();
    bus.on('change', handler);
    store.setCustomCss('.test { }');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('setCustomCss(css) updates the stored css', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    store.setCustomCss('.red { color: red; }');
    expect(store.getCustomCss()).toBe('.red { color: red; }');
  });

  it('getDocument() includes customCss field', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    store.setCustomCss('.doc-css { }');
    const doc = store.getDocument();
    expect(doc.customCss).toBe('.doc-css { }');
  });

  it('getDocument() returns customCss as empty string when not set', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    const doc = store.getDocument();
    expect(doc.customCss).toBe('');
  });

  it('setDocument(doc) restores customCss from the document', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    const doc = makeMinimalDoc('.restored { }');
    store.setDocument(doc);
    expect(store.getCustomCss()).toBe('.restored { }');
  });

  it('setDocument(doc) emits "customcss" event with restored css', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    const handler = vi.fn();
    bus.on('customcss', handler);
    const doc = makeMinimalDoc('.set-doc { color: green; }');
    store.setDocument(doc);
    expect(handler).toHaveBeenCalledWith('.set-doc { color: green; }');
  });

  it('setDocument(doc, silent=true) does NOT emit "customcss"', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    const handler = vi.fn();
    bus.on('customcss', handler);
    const doc = makeMinimalDoc('.silent { }');
    store.setDocument(doc, true);
    expect(handler).not.toHaveBeenCalled();
  });

  it('setDocument(doc) with no customCss resets to empty string', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    store.setCustomCss('.initial { }');
    const doc = makeMinimalDoc(undefined);
    store.setDocument(doc);
    expect(store.getCustomCss()).toBe('');
  });

  it('snapshot() includes customCss', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    store.setCustomCss('.snap { }');
    const snap = store.snapshot();
    expect(snap.customCss).toBe('.snap { }');
  });

  it('snapshot() returns customCss as empty string when not set', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    const snap = store.snapshot();
    expect(snap.customCss).toBe('');
  });

  it('snapshot() is a clone – mutating it does not affect the store', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    store.setCustomCss('.original { }');
    const snap = store.snapshot();
    snap.customCss = '.mutated { }';
    // store should be unchanged
    expect(store.getCustomCss()).toBe('.original { }');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. CssEditor – panel state
// ─────────────────────────────────────────────────────────────────────────────

describe('CssEditor – panel open/close state', () => {
  let CssEditor: typeof import('./src/ui/CssEditor').CssEditor;

  beforeEach(async () => {
    const mod = await import('./src/ui/CssEditor');
    CssEditor = mod.CssEditor;
  });

  function makeEditor() {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const editor = new CssEditor(container);
    // The element is not automatically appended by the constructor
    // BuilderEditor does that; append manually for DOM testing
    container.appendChild(editor.el);
    return { editor, container };
  }

  it('open() adds class "be-css-panel--open" to el', () => {
    const { editor } = makeEditor();
    editor.open('', () => {});
    expect(editor.el.classList.contains('be-css-panel--open')).toBe(true);
  });

  it('close() removes class "be-css-panel--open"', () => {
    const { editor } = makeEditor();
    editor.open('', () => {});
    editor.close();
    expect(editor.el.classList.contains('be-css-panel--open')).toBe(false);
  });

  it('calling open() when already open (toggle) calls close() – panel ends closed', () => {
    const { editor } = makeEditor();
    editor.open('', () => {});
    expect(editor.el.classList.contains('be-css-panel--open')).toBe(true);
    // Second call should close
    editor.open('', () => {});
    expect(editor.el.classList.contains('be-css-panel--open')).toBe(false);
  });

  it('close() when not open does nothing – no error thrown', () => {
    const { editor } = makeEditor();
    expect(() => editor.close()).not.toThrow();
    expect(editor.el.classList.contains('be-css-panel--open')).toBe(false);
  });

  it('onChange callback is called when textarea receives input', () => {
    const { editor } = makeEditor();
    const onChange = vi.fn();
    editor.open('.init { }', onChange);

    const textarea = editor.el.querySelector('textarea')!;
    expect(textarea).not.toBeNull();

    // Simulate user typing
    textarea.value = '.new-value { color: blue; }';
    textarea.dispatchEvent(new Event('input'));

    expect(onChange).toHaveBeenCalledWith('.new-value { color: blue; }');
  });

  it('onChange callback receives updated CSS value on each input', () => {
    const { editor } = makeEditor();
    const onChange = vi.fn();
    editor.open('', onChange);

    const textarea = editor.el.querySelector('textarea')!;

    textarea.value = 'a';
    textarea.dispatchEvent(new Event('input'));
    textarea.value = 'ab';
    textarea.dispatchEvent(new Event('input'));
    textarea.value = 'abc';
    textarea.dispatchEvent(new Event('input'));

    expect(onChange).toHaveBeenCalledTimes(3);
    expect(onChange).toHaveBeenLastCalledWith('abc');
  });

  it('el has class "be-css-panel" by default', () => {
    const { editor } = makeEditor();
    expect(editor.el.classList.contains('be-css-panel')).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. PropertiesPanel – ID + Class row
// ─────────────────────────────────────────────────────────────────────────────

describe('PropertiesPanel – ID + Class row', () => {
  let EventBus: typeof import('./src/core/EventBus').EventBus;
  let Store: typeof import('./src/core/Store').Store;
  let PropertiesPanel: typeof import('./src/ui/PropertiesPanel').PropertiesPanel;

  beforeEach(async () => {
    // Import blocks to initialize registry before PropertiesPanel renders blocks
    await import('./src/blocks/index').then(m => m.registerDefaultBlocks());

    const busMod = await import('./src/core/EventBus');
    const storeMod = await import('./src/core/Store');
    const ppMod = await import('./src/ui/PropertiesPanel');
    EventBus = busMod.EventBus;
    Store = storeMod.Store;
    PropertiesPanel = ppMod.PropertiesPanel;
  });

  function makePanel(doc?: import('./src/types').BuilderDocument) {
    const bus = new EventBus();
    const store = new Store(bus, doc);
    const panel = new PropertiesPanel({ store, bus });
    document.body.appendChild(panel.el);
    return { bus, store, panel };
  }

  it('renders empty state when no node is selected', () => {
    const { panel } = makePanel();
    expect(panel.el.querySelector('.be-properties__empty')).not.toBeNull();
  });

  it('renders a form containing .be-props-attrs when a section is selected', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    // Add a section
    const section = store.addSection();
    const panel = new PropertiesPanel({ store, bus });
    document.body.appendChild(panel.el);

    // Trigger render by selecting the section
    bus.emit('select', { type: 'section', id: section.id });

    expect(panel.el.querySelector('.be-props-attrs')).not.toBeNull();
  });

  it('.be-props-attrs has 2 child fields (ID and Classe)', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    const section = store.addSection();
    const panel = new PropertiesPanel({ store, bus });
    document.body.appendChild(panel.el);

    bus.emit('select', { type: 'section', id: section.id });

    const attrsRow = panel.el.querySelector('.be-props-attrs');
    expect(attrsRow).not.toBeNull();
    const fields = attrsRow!.querySelectorAll('.be-props-attrs__field');
    expect(fields).toHaveLength(2);
  });

  it('ID input reflects props.customId when set', () => {
    const bus = new EventBus();
    const store = new Store(bus, {
      version: 1,
      sections: [],
    });
    const section = store.addSection();
    // Set customId on the section
    store.updateSection(section.id, { customId: 'my-section-id' });

    const panel = new PropertiesPanel({ store, bus });
    document.body.appendChild(panel.el);
    bus.emit('select', { type: 'section', id: section.id });

    const idInput = panel.el.querySelector<HTMLInputElement>('.be-props-attrs__input[placeholder="mon-id"]');
    expect(idInput).not.toBeNull();
    expect(idInput!.value).toBe('my-section-id');
  });

  it('Class input reflects props.customClass when set', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    const section = store.addSection();
    store.updateSection(section.id, { customClass: 'hero featured' });

    const panel = new PropertiesPanel({ store, bus });
    document.body.appendChild(panel.el);
    bus.emit('select', { type: 'section', id: section.id });

    const clsInput = panel.el.querySelector<HTMLInputElement>('.be-props-attrs__input[placeholder="ma-classe"]');
    expect(clsInput).not.toBeNull();
    expect(clsInput!.value).toBe('hero featured');
  });

  it('ID input defaults to empty string when customId is not set', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    const section = store.addSection();

    const panel = new PropertiesPanel({ store, bus });
    document.body.appendChild(panel.el);
    bus.emit('select', { type: 'section', id: section.id });

    const idInput = panel.el.querySelector<HTMLInputElement>('.be-props-attrs__input[placeholder="mon-id"]');
    expect(idInput!.value).toBe('');
  });

  it('Class input defaults to empty string when customClass is not set', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    const section = store.addSection();

    const panel = new PropertiesPanel({ store, bus });
    document.body.appendChild(panel.el);
    bus.emit('select', { type: 'section', id: section.id });

    const clsInput = panel.el.querySelector<HTMLInputElement>('.be-props-attrs__input[placeholder="ma-classe"]');
    expect(clsInput!.value).toBe('');
  });

  it('changing ID input calls store.updateSection with key "customId"', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    const section = store.addSection();
    const updateSpy = vi.spyOn(store, 'updateSection');

    const panel = new PropertiesPanel({ store, bus });
    document.body.appendChild(panel.el);
    bus.emit('select', { type: 'section', id: section.id });

    const idInput = panel.el.querySelector<HTMLInputElement>('.be-props-attrs__input[placeholder="mon-id"]');
    idInput!.value = 'new-id';
    idInput!.dispatchEvent(new Event('input'));

    expect(updateSpy).toHaveBeenCalledWith(section.id, { customId: 'new-id' });
  });

  it('changing Class input calls store.updateSection with key "customClass"', () => {
    const bus = new EventBus();
    const store = new Store(bus);
    const section = store.addSection();
    const updateSpy = vi.spyOn(store, 'updateSection');

    const panel = new PropertiesPanel({ store, bus });
    document.body.appendChild(panel.el);
    bus.emit('select', { type: 'section', id: section.id });

    const clsInput = panel.el.querySelector<HTMLInputElement>('.be-props-attrs__input[placeholder="ma-classe"]');
    clsInput!.value = 'my-class another';
    clsInput!.dispatchEvent(new Event('input'));

    expect(updateSpy).toHaveBeenCalledWith(section.id, { customClass: 'my-class another' });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. Canvas helpers – applyCustomId / applyCustomClass
// ─────────────────────────────────────────────────────────────────────────────

// These functions are not exported from Canvas.ts, so we test them via
// the actual DOM output of the Canvas after rendering sections with customId/customClass.
// However, since Canvas requires many dependencies (Store, EventBus, DndManager, etc.)
// and heavily manipulates document.head, we test the logic directly by extracting it
// from the source using the same implementation.

describe('Canvas helpers – applyCustomId / applyCustomClass', () => {
  // Inline the same logic as Canvas.ts for isolated unit testing
  function applyCustomClass(el: HTMLElement, value: unknown): void {
    if (!value) return;
    const classes = String(value).trim().split(/\s+/).filter(Boolean);
    if (classes.length) el.classList.add(...classes);
  }

  function applyCustomId(el: HTMLElement, value: unknown): void {
    if (!value) return;
    const id = String(value).trim();
    if (id) el.id = id;
  }

  it('applyCustomId sets el.id correctly', () => {
    const el = document.createElement('div');
    applyCustomId(el, 'my-section');
    expect(el.id).toBe('my-section');
  });

  it('applyCustomId trims whitespace from the id', () => {
    const el = document.createElement('div');
    applyCustomId(el, '  trimmed-id  ');
    expect(el.id).toBe('trimmed-id');
  });

  it('applyCustomId does nothing when value is undefined', () => {
    const el = document.createElement('div');
    el.id = 'original';
    applyCustomId(el, undefined);
    expect(el.id).toBe('original');
  });

  it('applyCustomId does nothing when value is empty string', () => {
    const el = document.createElement('div');
    el.id = 'original';
    applyCustomId(el, '');
    expect(el.id).toBe('original');
  });

  it('applyCustomId does nothing when value is whitespace-only', () => {
    const el = document.createElement('div');
    el.id = 'original';
    applyCustomId(el, '   ');
    expect(el.id).toBe('original');
  });

  it('applyCustomClass adds a single class', () => {
    const el = document.createElement('div');
    applyCustomClass(el, 'hero');
    expect(el.classList.contains('hero')).toBe(true);
  });

  it('applyCustomClass adds multiple space-separated classes', () => {
    const el = document.createElement('div');
    applyCustomClass(el, 'hero featured dark');
    expect(el.classList.contains('hero')).toBe(true);
    expect(el.classList.contains('featured')).toBe(true);
    expect(el.classList.contains('dark')).toBe(true);
  });

  it('applyCustomClass does nothing when value is undefined', () => {
    const el = document.createElement('div');
    el.classList.add('existing');
    applyCustomClass(el, undefined);
    expect(el.className).toBe('existing');
  });

  it('applyCustomClass does nothing when value is empty string', () => {
    const el = document.createElement('div');
    el.classList.add('existing');
    applyCustomClass(el, '');
    expect(el.className).toBe('existing');
  });

  it('applyCustomClass does nothing when value is null', () => {
    const el = document.createElement('div');
    el.classList.add('existing');
    applyCustomClass(el, null);
    expect(el.className).toBe('existing');
  });

  it('applyCustomClass handles extra whitespace between class names', () => {
    const el = document.createElement('div');
    applyCustomClass(el, '  hero   featured  ');
    expect(el.classList.contains('hero')).toBe(true);
    expect(el.classList.contains('featured')).toBe(true);
  });

  it('applyCustomClass does not duplicate existing classes', () => {
    const el = document.createElement('div');
    el.classList.add('existing');
    applyCustomClass(el, 'existing new-class');
    // classList.add is idempotent for existing classes
    expect(el.classList.contains('existing')).toBe(true);
    expect(el.classList.contains('new-class')).toBe(true);
    // Should not have duplicates
    const classArr = Array.from(el.classList);
    const existingCount = classArr.filter(c => c === 'existing').length;
    expect(existingCount).toBe(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. Serializer – toHtml({ includeCss: false }) integration (mirrors save button)
// ─────────────────────────────────────────────────────────────────────────────

describe('Serializer.toHtml – includeCss option (save split button scenario)', () => {
  let Serializer: typeof import('./src/core/Serializer').Serializer;

  beforeEach(async () => {
    const mod = await import('./src/core/Serializer');
    Serializer = mod.Serializer;
  });

  it('HTML without CSS (includeCss=false) does not contain the customCss string', () => {
    const s = new Serializer();
    const css = '.my-secret-rule { display: none; }';
    const doc = makeMinimalDoc(css);
    const html = s.toHtml(doc, { includeCss: false });
    expect(html).not.toContain(css);
    expect(html).not.toContain('.my-secret-rule');
  });

  it('HTML with CSS (includeCss=true) contains customCss inside <style> tag', () => {
    const s = new Serializer();
    const css = '.my-important-rule { font-weight: bold; }';
    const doc = makeMinimalDoc(css);
    const html = s.toHtml(doc, { includeCss: true });

    // Should be inside <style> tag
    const styleStart = html.indexOf('<style>');
    const styleEnd = html.indexOf('</style>');
    expect(styleStart).toBeGreaterThan(-1);
    expect(styleEnd).toBeGreaterThan(styleStart);
    const styleContent = html.slice(styleStart, styleEnd);
    expect(styleContent).toContain('.my-important-rule { font-weight: bold; }');
  });

  it('HTML with CSS by default (no options) behaves same as includeCss=true', () => {
    const s = new Serializer();
    const css = '.default-behavior { color: orange; }';
    const doc = makeMinimalDoc(css);
    const htmlDefault = s.toHtml(doc);
    const htmlExplicit = s.toHtml(doc, { includeCss: true });
    expect(htmlDefault).toBe(htmlExplicit);
  });

  it('HTML without CSS still has valid <style> tag with base styles', () => {
    const s = new Serializer();
    const doc = makeMinimalDoc('.some-css { }');
    const html = s.toHtml(doc, { includeCss: false });
    // Base styles should still be present
    expect(html).toContain('<style>');
    expect(html).toContain('box-sizing: border-box');
    expect(html).toContain('</style>');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 7. EventBus – sanity checks
// ─────────────────────────────────────────────────────────────────────────────

describe('EventBus – basic pub/sub', () => {
  let EventBus: typeof import('./src/core/EventBus').EventBus;

  beforeEach(async () => {
    const mod = await import('./src/core/EventBus');
    EventBus = mod.EventBus;
  });

  it('on() registers a handler and emit() calls it', () => {
    const bus = new EventBus();
    const handler = vi.fn();
    bus.on('test', handler);
    bus.emit('test', 'payload');
    expect(handler).toHaveBeenCalledWith('payload');
  });

  it('off() removes a handler', () => {
    const bus = new EventBus();
    const handler = vi.fn();
    bus.on('test', handler);
    bus.off('test', handler);
    bus.emit('test');
    expect(handler).not.toHaveBeenCalled();
  });

  it('on() returns an unsubscribe function that works', () => {
    const bus = new EventBus();
    const handler = vi.fn();
    const unsub = bus.on('test', handler);
    unsub();
    bus.emit('test');
    expect(handler).not.toHaveBeenCalled();
  });

  it('multiple handlers for the same event are all called', () => {
    const bus = new EventBus();
    const h1 = vi.fn();
    const h2 = vi.fn();
    bus.on('evt', h1);
    bus.on('evt', h2);
    bus.emit('evt');
    expect(h1).toHaveBeenCalledTimes(1);
    expect(h2).toHaveBeenCalledTimes(1);
  });

  it('destroy() clears all handlers', () => {
    const bus = new EventBus();
    const handler = vi.fn();
    bus.on('evt', handler);
    bus.destroy();
    bus.emit('evt');
    expect(handler).not.toHaveBeenCalled();
  });
});
