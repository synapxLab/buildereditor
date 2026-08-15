import type { Store } from '../core/Store';
import type { EventBus } from '../core/EventBus';
import type { SelectedNode, PropertyField, AssetConfig } from '../types';
import { getBlock } from '../blocks/registry';

interface PanelOptions {
  store: Store;
  bus: EventBus;
  assets?: AssetConfig;
}

const SECTION_SCHEMA: PropertyField[] = [
  { key: 'background', label: 'Couleur de fond', type: 'color' },
  { key: 'padding', label: 'Padding', type: 'text', placeholder: '20px 0' },
];

const ROW_SCHEMA: PropertyField[] = [
  { key: 'gap', label: 'Espacement (px)', type: 'range', min: 0, max: 60 },
  { key: 'background', label: 'Fond de ligne', type: 'color' },
  { key: 'padding', label: 'Padding', type: 'text', placeholder: '0' },
];

const COLUMN_SCHEMA: PropertyField[] = [
  { key: 'padding', label: 'Padding', type: 'text', placeholder: '0 8px' },
  { key: 'verticalAlign', label: 'Alignement vertical', type: 'select', options: [
    { label: 'Haut', value: 'top' },
    { label: 'Centre', value: 'middle' },
    { label: 'Bas', value: 'bottom' },
  ]},
];

export class PropertiesPanel {
  el: HTMLElement;

  constructor(private opts: PanelOptions) {
    this.el = document.createElement('div');
    this.el.className = 'be-properties';
    this.render(null);

    this.opts.bus.on<SelectedNode | null>('select', (node) => this.render(node));
  }

  render(node: SelectedNode | null): void {
    this.el.innerHTML = '';

    if (!node) {
      this.el.innerHTML = `<div class="be-properties__empty">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="32" height="32">
          <path d="M15 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V8z"/>
          <polyline points="14 3 14 8 19 8"/>
        </svg>
        <p>Sélectionnez un élément pour modifier ses propriétés</p>
      </div>`;
      return;
    }

    const title = document.createElement('div');
    title.className = 'be-properties__title';
    const labels: Record<string, string> = { section: 'Section', row: 'Ligne', column: 'Colonne', block: 'Bloc' };
    title.textContent = labels[node.type] ?? node.type;
    this.el.appendChild(title);

    let schema: PropertyField[] = [];
    let currentProps: Record<string, unknown> = {};
    let onUpdate: (key: string, value: unknown) => void = () => {};

    if (node.type === 'section') {
      const section = this.opts.store.findSection(node.id);
      if (!section) return;
      schema = SECTION_SCHEMA;
      currentProps = section.props;
      onUpdate = (key, value) => {
        this.opts.store.updateSection(node.id, { [key]: value });
      };
    } else if (node.type === 'row' && node.sectionId) {
      const row = this.opts.store.findRow(node.sectionId, node.id);
      if (!row) return;
      schema = ROW_SCHEMA;
      currentProps = row.props;
      onUpdate = (key, value) => {
        this.opts.store.updateRow(node.sectionId!, node.id, { [key]: value });
      };
    } else if (node.type === 'column' && node.sectionId && node.rowId) {
      const col = this.opts.store.findColumn(node.sectionId, node.rowId, node.id);
      if (!col) return;
      schema = COLUMN_SCHEMA;
      currentProps = col.props;
      onUpdate = (key, value) => {
        this.opts.store.updateColumn(node.sectionId!, node.rowId!, node.id, { [key]: value });
      };
    } else if (node.type === 'block') {
      const found = this.opts.store.findBlockById(node.id);
      if (!found) return;
      const def = getBlock(found.block.type);
      if (!def) return;

      const blockLabel = document.createElement('div');
      blockLabel.className = 'be-properties__block-type';
      blockLabel.innerHTML = `${def.icon}<span>${def.label}</span>`;
      this.el.insertBefore(blockLabel, title.nextSibling);

      schema = def.propertiesSchema;
      currentProps = found.block.props;
      onUpdate = (key, value) => {
        this.opts.store.updateBlock(node.id, { [key]: value });
      };
    }

    const form = document.createElement('div');
    form.className = 'be-properties__form';

    for (const field of schema) {
      const group = this.buildField(field, currentProps[field.key], (value) => {
        onUpdate(field.key, value);
      });
      form.appendChild(group);
    }

    // ── Rangée ID + Classe (universelle, toujours en bas) ─────────────────────
    const attrsRow = document.createElement('div');
    attrsRow.className = 'be-props-attrs';

    // ID
    const idGroup = document.createElement('div');
    idGroup.className = 'be-props-attrs__field';
    const idLabel = document.createElement('label');
    idLabel.className = 'be-props-attrs__label';
    idLabel.textContent = 'ID';
    const idInput = document.createElement('input');
    idInput.type = 'text';
    idInput.className = 'be-field__input be-props-attrs__input';
    idInput.placeholder = 'mon-id';
    idInput.value = String(currentProps['customId'] ?? '');
    idInput.addEventListener('input', () => onUpdate('customId', idInput.value));
    idGroup.appendChild(idLabel);
    idGroup.appendChild(idInput);

    // Classe
    const clsGroup = document.createElement('div');
    clsGroup.className = 'be-props-attrs__field';
    const clsLabel = document.createElement('label');
    clsLabel.className = 'be-props-attrs__label';
    clsLabel.textContent = 'Classe(s)';
    const clsInput = document.createElement('input');
    clsInput.type = 'text';
    clsInput.className = 'be-field__input be-props-attrs__input';
    clsInput.placeholder = 'ma-classe';
    clsInput.value = String(currentProps['customClass'] ?? '');
    clsInput.addEventListener('input', () => onUpdate('customClass', clsInput.value));
    clsGroup.appendChild(clsLabel);
    clsGroup.appendChild(clsInput);

    attrsRow.appendChild(idGroup);
    attrsRow.appendChild(clsGroup);
    form.appendChild(attrsRow);

    this.el.appendChild(form);
  }

  private buildField(field: PropertyField, value: unknown, onChange: (v: unknown) => void): HTMLElement {
    const group = document.createElement('div');
    group.className = 'be-field';

    const label = document.createElement('label');
    label.className = 'be-field__label';
    label.textContent = field.label;
    group.appendChild(label);

    let input: HTMLElement;

    if (field.type === 'color') {
      input = this.buildColor(field, value as string, onChange);
    } else if (field.type === 'select') {
      input = this.buildSelect(field, value as string, onChange);
    } else if (field.type === 'range') {
      input = this.buildRange(field, value, onChange);
    } else if (field.type === 'textarea' || field.type === 'html') {
      input = this.buildTextarea(field, value as string, onChange);
    } else if (field.type === 'asset') {
      input = this.buildAsset(field, value as string, onChange);
    } else {
      input = this.buildText(field, value as string, onChange);
    }

    group.appendChild(input);
    return group;
  }

  private buildText(field: PropertyField, value: string, onChange: (v: unknown) => void): HTMLElement {
    const input = document.createElement('input');
    input.type = field.type === 'url' ? 'url' : field.type === 'number' ? 'number' : 'text';
    input.className = 'be-field__input';
    input.value = value ?? '';
    if (field.placeholder) input.placeholder = field.placeholder;
    if (field.min !== undefined) input.min = String(field.min);
    if (field.max !== undefined) input.max = String(field.max);
    input.addEventListener('input', () => onChange(input.value));
    return input;
  }

  private buildColor(field: PropertyField, value: string, onChange: (v: unknown) => void): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'be-field__color-wrap';
    const swatch = document.createElement('input');
    swatch.type = 'color';
    swatch.className = 'be-field__color';
    swatch.value = value || '#ffffff';
    const text = document.createElement('input');
    text.type = 'text';
    text.className = 'be-field__input';
    text.value = value || '';
    if (field.placeholder) text.placeholder = field.placeholder ?? '#ffffff';
    swatch.addEventListener('input', () => { text.value = swatch.value; onChange(swatch.value); });
    text.addEventListener('input', () => { if (CSS.supports('color', text.value)) { swatch.value = text.value; } onChange(text.value); });
    wrap.appendChild(swatch);
    wrap.appendChild(text);
    return wrap;
  }

  private buildSelect(field: PropertyField, value: string, onChange: (v: unknown) => void): HTMLElement {
    const select = document.createElement('select');
    select.className = 'be-field__select';
    for (const opt of field.options ?? []) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      if (opt.value === value) o.selected = true;
      select.appendChild(o);
    }
    select.addEventListener('change', () => onChange(select.value));
    return select;
  }

  private buildRange(field: PropertyField, value: unknown, onChange: (v: unknown) => void): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'be-field__range-wrap';
    const range = document.createElement('input');
    range.type = 'range';
    range.className = 'be-field__range';
    range.min = String(field.min ?? 0);
    range.max = String(field.max ?? 100);
    range.step = String(field.step ?? 1);
    range.value = String(value ?? field.min ?? 0);
    const num = document.createElement('span');
    num.className = 'be-field__range-val';
    num.textContent = `${range.value}${field.unit ?? ''}`;
    range.addEventListener('input', () => {
      num.textContent = `${range.value}${field.unit ?? ''}`;
      onChange(Number(range.value));
    });
    wrap.appendChild(range);
    wrap.appendChild(num);
    return wrap;
  }

  private buildTextarea(field: PropertyField, value: string, onChange: (v: unknown) => void): HTMLElement {
    const ta = document.createElement('textarea');
    ta.className = 'be-field__textarea';
    ta.value = value ?? '';
    ta.rows = 4;
    if (field.placeholder) ta.placeholder = field.placeholder;
    ta.addEventListener('input', () => onChange(ta.value));
    return ta;
  }

  private buildAsset(_field: PropertyField, value: string, onChange: (v: unknown) => void): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'be-field__asset';

    const preview = document.createElement('img');
    preview.className = 'be-field__asset-preview';
    preview.src = value || '';
    preview.style.display = value ? 'block' : 'none';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'be-btn be-btn--sm be-btn--outline';
    btn.textContent = value ? 'Changer' : 'Choisir une image';

    btn.addEventListener('click', async () => {
      if (!this.opts.assets) return;
      try {
        const asset = await this.opts.assets.pick();
        onChange(asset.url);
        preview.src = asset.url;
        preview.style.display = 'block';
        btn.textContent = 'Changer';
      } catch (_) {}
    });

    wrap.appendChild(preview);
    wrap.appendChild(btn);
    return wrap;
  }
}
