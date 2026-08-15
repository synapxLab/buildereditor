// ─── CssEditor ────────────────────────────────────────────────────────────────
// Panneau CSS glissant (drawer) depuis la droite — pas de modale
// Coloration syntaxique via textarea + pre overlay

import { pushModal, popModal, installEscapeHandler } from './modalStack';

export class CssEditor {
  el: HTMLElement;
  private textareaEl!: HTMLTextAreaElement;
  private highlightEl!: HTMLElement;
  private lineNumsEl!: HTMLElement;
  private onChange?: (css: string) => void;
  private isOpen = false;

  constructor(container: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'be-css-panel';
    this.el.setAttribute('role', 'complementary');
    this.el.setAttribute('aria-label', 'Éditeur CSS');

    this.el.appendChild(this.buildHeader());
    this.el.appendChild(this.buildEditor());
    this.el.appendChild(this.buildFooter());

    installEscapeHandler();
    // container.appendChild est géré par BuilderEditor pour contrôler l'ordre flex
    void container; // référence conservée pour usage éventuel futur
  }

  // ── API publique ─────────────────────────────────────────────────────────────

  open(initialCss: string, onChange: (css: string) => void): void {
    if (this.isOpen) { this.close(); return; }
    this.onChange = onChange;
    this.textareaEl.value = initialCss;
    this.refreshHighlight();
    this.refreshLineNumbers();
    this.isOpen = true;
    this.el.classList.add('be-css-panel--open');
    pushModal(() => this.close());
    requestAnimationFrame(() => this.textareaEl.focus());
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.remove('be-css-panel--open');
    popModal();
  }

  // ── Construction UI ───────────────────────────────────────────────────────────

  private buildHeader(): HTMLElement {
    const header = document.createElement('div');
    header.className = 'be-css-panel__header';

    const left = document.createElement('div');
    left.className = 'be-css-panel__header-left';

    const icon = document.createElement('span');
    icon.className = 'be-css-panel__icon';
    icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
      <path d="M12 3L1 9l11 6 9-5V17M1 9v8l11 6"/></svg>`;

    const title = document.createElement('span');
    title.className = 'be-css-panel__title';
    title.textContent = 'CSS personnalisé';

    left.appendChild(icon);
    left.appendChild(title);

    const hint = document.createElement('span');
    hint.className = 'be-css-panel__hint';
    hint.textContent = 'Appliqué en temps réel';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'be-css-panel__close';
    closeBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15">
      <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
    closeBtn.title = 'Fermer';
    closeBtn.setAttribute('aria-label', 'Fermer');
    closeBtn.addEventListener('click', () => this.close());

    header.appendChild(left);
    header.appendChild(hint);
    header.appendChild(closeBtn);

    return header;
  }

  private buildEditor(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'be-css-editor__wrap';

    // Line numbers
    this.lineNumsEl = document.createElement('div');
    this.lineNumsEl.className = 'be-css-editor__lines';
    this.lineNumsEl.setAttribute('aria-hidden', 'true');

    // Syntax-highlighted pre (behind textarea)
    const pre = document.createElement('pre');
    pre.className = 'be-css-editor__pre';
    pre.setAttribute('aria-hidden', 'true');
    this.highlightEl = document.createElement('code');
    this.highlightEl.className = 'be-css-editor__code';
    pre.appendChild(this.highlightEl);

    // Transparent textarea (on top)
    this.textareaEl = document.createElement('textarea');
    this.textareaEl.className = 'be-css-editor__input';
    this.textareaEl.spellcheck = false;
    this.textareaEl.autocomplete = 'off';
    this.textareaEl.placeholder =
      '/* Vos classes personnalisées */\n.ma-classe {\n  color: #e74c3c;\n  font-weight: bold;\n}\n\n.highlight {\n  background: #fff3cd;\n  border-left: 3px solid #ffc107;\n  padding: 8px 12px;\n}';

    this.textareaEl.addEventListener('input', () => {
      this.refreshHighlight();
      this.refreshLineNumbers();
      this.onChange?.(this.textareaEl.value);
    });

    // Sync scroll textarea → pre + line numbers
    this.textareaEl.addEventListener('scroll', () => {
      pre.scrollTop = this.textareaEl.scrollTop;
      pre.scrollLeft = this.textareaEl.scrollLeft;
      this.lineNumsEl.scrollTop = this.textareaEl.scrollTop;
    });

    // Tab key → 2 espaces
    this.textareaEl.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        const s = this.textareaEl.selectionStart;
        const v = this.textareaEl.value;
        this.textareaEl.value = v.slice(0, s) + '  ' + v.slice(this.textareaEl.selectionEnd);
        this.textareaEl.selectionStart = this.textareaEl.selectionEnd = s + 2;
        this.refreshHighlight();
        this.onChange?.(this.textareaEl.value);
      }
      // Auto-close braces
      if (e.key === '{') {
        e.preventDefault();
        const s = this.textareaEl.selectionStart;
        const v = this.textareaEl.value;
        this.textareaEl.value = v.slice(0, s) + '{\n  \n}' + v.slice(this.textareaEl.selectionEnd);
        this.textareaEl.selectionStart = this.textareaEl.selectionEnd = s + 4;
        this.refreshHighlight();
        this.onChange?.(this.textareaEl.value);
      }
    });

    wrap.appendChild(this.lineNumsEl);
    wrap.appendChild(pre);
    wrap.appendChild(this.textareaEl);

    return wrap;
  }

  private buildFooter(): HTMLElement {
    const footer = document.createElement('div');
    footer.className = 'be-css-panel__footer';

    const info = document.createElement('span');
    info.className = 'be-css-panel__footer-info';
    info.innerHTML = `<kbd>Tab</kbd> = 2 espaces &nbsp;·&nbsp; <kbd>{</kbd> = auto-fermeture`;
    footer.appendChild(info);

    return footer;
  }

  // ── Syntax highlighting ───────────────────────────────────────────────────────

  private refreshHighlight(): void {
    this.highlightEl.innerHTML = highlightCss(this.textareaEl.value);
  }

  private refreshLineNumbers(): void {
    const count = Math.max(this.textareaEl.value.split('\n').length, 1);
    this.lineNumsEl.innerHTML = Array.from({ length: count }, (_, i) =>
      `<span>${i + 1}</span>`,
    ).join('');
  }
}

// ─── CSS Syntax Highlighter ───────────────────────────────────────────────────

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightCss(raw: string): string {
  let out = '';
  let i = 0;
  type State = 'outside' | 'inside' | 'value';
  let state: State = 'outside';
  let buf = '';

  const flush = (cls: string) => {
    if (!buf) return;
    out += `<span class="css-hl-${cls}">${esc(buf)}</span>`;
    buf = '';
  };

  while (i < raw.length) {
    const ch = raw[i];

    // ── Comment /* ... */
    if (ch === '/' && raw[i + 1] === '*') {
      if (state === 'outside') flush('sel');
      else if (state === 'inside') flush('prop');
      else flush('val');
      const end = raw.indexOf('*/', i + 2);
      const comment = end < 0 ? raw.slice(i) : raw.slice(i, end + 2);
      out += `<span class="css-hl-comment">${esc(comment)}</span>`;
      i += comment.length;
      continue;
    }

    // ── String (inside block only)
    if ((ch === '"' || ch === "'") && state !== 'outside') {
      const q = ch;
      let s = ch;
      i++;
      while (i < raw.length) {
        if (raw[i] === '\\' && i + 1 < raw.length) { s += raw[i] + raw[i + 1]; i += 2; continue; }
        s += raw[i];
        if (raw[i] === q) { i++; break; }
        i++;
      }
      out += `<span class="css-hl-str">${esc(s)}</span>`;
      continue;
    }

    // ── State: outside
    if (state === 'outside') {
      if (ch === '@') {
        flush('sel');
        const m = raw.slice(i).match(/^@[\w-]+/);
        if (m) { out += `<span class="css-hl-at">${esc(m[0])}</span>`; i += m[0].length; continue; }
      }
      if (ch === '{') {
        flush('sel');
        out += `<span class="css-hl-brace">{</span>`;
        state = 'inside'; i++; continue;
      }
      buf += ch; i++; continue;
    }

    // ── State: inside (property name)
    if (state === 'inside') {
      if (ch === ':') {
        flush('prop');
        out += `<span class="css-hl-punct">:</span>`;
        state = 'value'; i++; continue;
      }
      if (ch === '}') {
        flush('prop');
        out += `<span class="css-hl-brace">}</span>`;
        state = 'outside'; i++; continue;
      }
      if (ch === '{') {
        flush('sel');
        out += `<span class="css-hl-brace">{</span>`;
        i++; continue;
      }
      buf += ch; i++; continue;
    }

    // ── State: value
    if (state === 'value') {
      if (ch === ';') {
        out += highlightValue(buf);
        buf = '';
        out += `<span class="css-hl-punct">;</span>`;
        state = 'inside'; i++; continue;
      }
      if (ch === '}') {
        out += highlightValue(buf);
        buf = '';
        out += `<span class="css-hl-brace">}</span>`;
        state = 'outside'; i++; continue;
      }
      buf += ch; i++; continue;
    }

    i++;
  }

  // Flush remaining buffer
  if (state === 'outside') flush('sel');
  else if (state === 'inside') flush('prop');
  else { out += highlightValue(buf); buf = ''; }

  return out + '\n';
}

/** Tokenise les valeurs CSS : couleurs, nombres+unités, keywords */
function highlightValue(val: string): string {
  if (!val) return '';

  const RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|var\(--[^)]+\)|url\([^)]*\)|[-\d.]+(?:px|em|rem|vh|vw|vmin|vmax|%|deg|grad|turn|s|ms|fr|ch|ex|pt|pc|cm|mm|in)\b|\b(?:auto|none|inherit|initial|unset|normal|bold|italic|underline|transparent|solid|dashed|dotted|hidden|visible|block|inline|flex|grid|absolute|relative|fixed|sticky)\b/g;

  let result = '';
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = RE.exec(val)) !== null) {
    if (m.index > last) {
      result += `<span class="css-hl-val">${esc(val.slice(last, m.index))}</span>`;
    }
    result += `<span class="css-hl-num">${esc(m[0])}</span>`;
    last = m.index + m[0].length;
  }

  if (last < val.length) {
    result += `<span class="css-hl-val">${esc(val.slice(last))}</span>`;
  }

  return result || `<span class="css-hl-val">${esc(val)}</span>`;
}
