// ─── SourceEditor ─────────────────────────────────────────────────────────────
// Éditeur de code inline : textarea + pre overlay (colorisateur sans dépendance)
// Panneau gauche : langage, recherche/remplacement, outils, validation

export type SourceLang = 'html' | 'css' | 'twig';

export class SourceEditor {
  el: HTMLElement;
  private lang: SourceLang = 'html';
  private textarea!: HTMLTextAreaElement;
  private pre!: HTMLPreElement;
  private codeEl!: HTMLElement;
  private lineNumbersEl!: HTMLElement;
  private lineInfoEl!: HTMLElement;
  private findInput!: HTMLInputElement;
  private replaceInput!: HTMLInputElement;

  constructor(private onClose: () => void) {
    this.el = document.createElement('div');
    this.el.className = 'be-source-editor';
    this.el.style.flexDirection = 'column';

    const body = document.createElement('div');
    body.className = 'be-source-editor__body';
    body.appendChild(this.buildPanel());
    body.appendChild(this.buildArea());
    this.el.appendChild(body);
  }

  private buildToolbar(): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'be-source-toolbar';

    const title = document.createElement('span');
    title.className = 'be-source-toolbar__title';
    title.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg> Code source`;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'be-source-toolbar__close';
    closeBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg> Fermer`;
    closeBtn.addEventListener('click', () => this.onClose());

    bar.appendChild(title);
    bar.appendChild(closeBtn);
    return bar;
  }

  getValue(): string {
    return this.textarea.value;
  }

  setValue(val: string): void {
    this.textarea.value = val;
    this.refresh();
  }

  focus(): void {
    this.textarea.focus();
  }

  // ── Panel gauche ────────────────────────────────────────────────────────────

  private buildPanel(): HTMLElement {
    const panel = document.createElement('div');
    panel.className = 'be-source-panel';

    // ── Langage ────────────────────────────────────────────────────────────
    const langSec = this.makePanelSection('Langage');
    const langBtns = document.createElement('div');
    langBtns.className = 'be-source-panel__lang-btns';
    const langs: SourceLang[] = ['html', 'css', 'twig'];
    for (const l of langs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = l.toUpperCase();
      btn.className = `be-source-panel__lang-btn${l === this.lang ? ' be-source-panel__lang-btn--active' : ''}`;
      btn.addEventListener('click', () => {
        this.lang = l;
        panel.querySelectorAll('.be-source-panel__lang-btn')
          .forEach(b => b.classList.remove('be-source-panel__lang-btn--active'));
        btn.classList.add('be-source-panel__lang-btn--active');
        this.refresh();
      });
      langBtns.appendChild(btn);
    }
    langSec.appendChild(langBtns);
    panel.appendChild(langSec);

    // ── Rechercher / Remplacer ─────────────────────────────────────────────
    const findSec = this.makePanelSection('Rechercher / Remplacer');
    this.findInput = this.makePanelInput('Rechercher…');
    this.replaceInput = this.makePanelInput('Remplacer par…');

    const findRow = document.createElement('div');
    findRow.className = 'be-source-panel__row';
    findRow.appendChild(this.makePanelBtn('Suivant', () => this.findNext()));
    findRow.appendChild(this.makePanelBtn('Préc.', () => this.findPrev()));

    const replRow = document.createElement('div');
    replRow.className = 'be-source-panel__row';
    replRow.appendChild(this.makePanelBtn('Remplacer', () => this.replaceOne()));
    replRow.appendChild(this.makePanelBtn('Tout', () => this.replaceAll()));

    findSec.appendChild(this.findInput);
    findSec.appendChild(findRow);
    findSec.appendChild(this.replaceInput);
    findSec.appendChild(replRow);
    panel.appendChild(findSec);

    // ── Outils ────────────────────────────────────────────────────────────
    const toolsSec = this.makePanelSection('Outils');
    toolsSec.appendChild(this.makePanelBtn('Formater le code', () => this.formatCode()));
    toolsSec.appendChild(this.makePanelBtn('Tout copier', () => {
      navigator.clipboard.writeText(this.textarea.value).then(() => {
        const btn = toolsSec.querySelector<HTMLButtonElement>('.be-source-panel__btn');
        if (btn) { btn.textContent = '✓ Copié !'; setTimeout(() => { btn.textContent = 'Tout copier'; }, 2000); }
      });
    }));
    toolsSec.appendChild(this.makePanelBtn('Tout sélectionner', () => {
      this.textarea.focus();
      this.textarea.select();
    }));
    this.lineInfoEl = document.createElement('div');
    this.lineInfoEl.className = 'be-source-panel__line-info';
    this.lineInfoEl.textContent = 'Ligne 1 — Col 1';
    toolsSec.appendChild(this.lineInfoEl);
    panel.appendChild(toolsSec);

    // ── Validation balises ─────────────────────────────────────────────────
    const valSec = this.makePanelSection('Contrôle des balises');
    const valResult = document.createElement('div');
    valResult.className = 'be-source-panel__val-result';
    valSec.appendChild(this.makePanelBtn('Vérifier les balises', () => {
      this.validateTags(valResult);
    }));
    valSec.appendChild(valResult);
    panel.appendChild(valSec);

    return panel;
  }

  // ── Zone éditeur ────────────────────────────────────────────────────────────

  private buildArea(): HTMLElement {
    const area = document.createElement('div');
    area.className = 'be-source-editor__area';

    // Numéros de lignes
    this.lineNumbersEl = document.createElement('div');
    this.lineNumbersEl.className = 'be-source-editor__line-numbers';
    this.lineNumbersEl.setAttribute('aria-hidden', 'true');

    // Code wrap (pre + textarea superposés)
    const codeWrap = document.createElement('div');
    codeWrap.className = 'be-source-editor__code-wrap';

    this.pre = document.createElement('pre');
    this.pre.className = 'be-source-editor__pre';
    this.pre.setAttribute('aria-hidden', 'true');
    this.codeEl = document.createElement('code');
    this.pre.appendChild(this.codeEl);

    this.textarea = document.createElement('textarea');
    this.textarea.className = 'be-source-editor__textarea';
    this.textarea.spellcheck = false;
    this.textarea.setAttribute('autocomplete', 'off');
    this.textarea.setAttribute('autocorrect', 'off');
    this.textarea.setAttribute('autocapitalize', 'off');

    // Sync scroll
    this.textarea.addEventListener('scroll', () => {
      this.pre.scrollTop = this.textarea.scrollTop;
      this.pre.scrollLeft = this.textarea.scrollLeft;
      this.lineNumbersEl.scrollTop = this.textarea.scrollTop;
    });

    this.textarea.addEventListener('input', () => this.refresh());
    this.textarea.addEventListener('keydown', (e) => this.handleKeydown(e));
    this.textarea.addEventListener('click', () => this.updateLineInfo());
    this.textarea.addEventListener('keyup', () => this.updateLineInfo());

    codeWrap.appendChild(this.pre);
    codeWrap.appendChild(this.textarea);
    area.appendChild(this.lineNumbersEl);
    area.appendChild(codeWrap);
    return area;
  }

  // ── Refresh ─────────────────────────────────────────────────────────────────

  private refresh(): void {
    const colored = this.colorize(this.textarea.value);
    // trailing newline needed for last-line display
    this.codeEl.innerHTML = colored + '\n';
    this.updateLineNumbers();
    this.updateLineInfo();
  }

  private updateLineNumbers(): void {
    const count = (this.textarea.value.match(/\n/g) || []).length + 1;
    let html = '';
    for (let i = 1; i <= count; i++) html += `<span>${i}</span>`;
    this.lineNumbersEl.innerHTML = html;
  }

  private updateLineInfo(): void {
    const pos = this.textarea.selectionStart;
    const before = this.textarea.value.substring(0, pos);
    const lines = before.split('\n');
    const total = this.textarea.value.split('\n').length;
    this.lineInfoEl.textContent =
      `Ligne ${lines.length} — Col ${lines[lines.length - 1].length + 1} — ${total} lignes`;
  }

  // ── Keyboard ────────────────────────────────────────────────────────────────

  private handleKeydown(e: KeyboardEvent): void {
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = this.textarea.selectionStart;
      const end = this.textarea.selectionEnd;
      const val = this.textarea.value;
      if (e.shiftKey) {
        // Dé-indenter
        const lineStart = val.lastIndexOf('\n', s - 1) + 1;
        if (val.slice(lineStart, lineStart + 2) === '  ') {
          this.textarea.value = val.slice(0, lineStart) + val.slice(lineStart + 2);
          this.textarea.selectionStart = this.textarea.selectionEnd = Math.max(s - 2, lineStart);
        }
      } else {
        this.textarea.value = val.slice(0, s) + '  ' + val.slice(end);
        this.textarea.selectionStart = this.textarea.selectionEnd = s + 2;
      }
      this.refresh();
    }
    // Ctrl+S → no-op (prevent browser save)
    if ((e.ctrlKey || e.metaKey) && e.key === 's') e.preventDefault();
  }

  // ── Recherche / Remplacement ─────────────────────────────────────────────────

  private findNext(): void {
    const q = this.findInput.value;
    if (!q) return;
    const text = this.textarea.value;
    const from = this.textarea.selectionEnd;
    let idx = text.indexOf(q, from);
    if (idx < 0) idx = text.indexOf(q, 0); // wrap
    if (idx >= 0) {
      this.textarea.focus();
      this.textarea.setSelectionRange(idx, idx + q.length);
    }
  }

  private findPrev(): void {
    const q = this.findInput.value;
    if (!q) return;
    const text = this.textarea.value;
    const from = this.textarea.selectionStart - 1;
    let idx = text.lastIndexOf(q, from);
    if (idx < 0) idx = text.lastIndexOf(q); // wrap
    if (idx >= 0) {
      this.textarea.focus();
      this.textarea.setSelectionRange(idx, idx + q.length);
    }
  }

  private replaceOne(): void {
    const q = this.findInput.value;
    const r = this.replaceInput.value;
    if (!q) return;
    const text = this.textarea.value;
    const s = this.textarea.selectionStart;
    const e = this.textarea.selectionEnd;
    if (text.slice(s, e) === q) {
      this.textarea.value = text.slice(0, s) + r + text.slice(e);
      this.textarea.setSelectionRange(s, s + r.length);
      this.refresh();
    } else {
      this.findNext();
    }
  }

  private replaceAll(): void {
    const q = this.findInput.value;
    const r = this.replaceInput.value;
    if (!q) return;
    this.textarea.value = this.textarea.value.split(q).join(r);
    this.refresh();
  }

  // ── Formateur ────────────────────────────────────────────────────────────────

  private formatCode(): void {
    if (this.lang === 'css') {
      this.textarea.value = formatCss(this.textarea.value);
    } else {
      this.textarea.value = formatHtml(this.textarea.value);
    }
    this.refresh();
  }

  // ── Validation balises HTML ──────────────────────────────────────────────────

  private validateTags(result: HTMLElement): void {
    const text = this.textarea.value;
    const errors: string[] = [];
    const stack: string[] = [];
    const voidTags = new Set(['area','base','br','col','embed','hr','img',
      'input','link','meta','param','source','track','wbr']);
    const re = /<\/?([a-zA-Z][a-zA-Z0-9-]*)(?:\s[^>]*)?\/?>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const full = m[0];
      const name = m[1].toLowerCase();
      if (voidTags.has(name) || full.endsWith('/>')) continue;
      if (full.startsWith('</')) {
        if (stack[stack.length - 1] === name) stack.pop();
        else errors.push(`Balise fermante inattendue : &lt;/${name}&gt;`);
      } else {
        stack.push(name);
      }
    }
    for (const u of stack) errors.push(`Balise non fermée : &lt;${u}&gt;`);

    if (errors.length === 0) {
      result.innerHTML = '<span class="be-source-panel__ok">✓ Balises valides</span>';
    } else {
      result.innerHTML = errors.map(e => `<div class="be-source-panel__err">✗ ${e}</div>`).join('');
    }
  }

  // ── Colorisateur ────────────────────────────────────────────────────────────

  private colorize(raw: string): string {
    switch (this.lang) {
      case 'css':  return highlightCss(raw);
      case 'twig': return highlightTwig(raw);
      default:     return highlightHtml(raw);
    }
  }

  // ── Helpers panel ────────────────────────────────────────────────────────────

  private makePanelSection(title: string): HTMLElement {
    const sec = document.createElement('div');
    sec.className = 'be-source-panel__section';
    const h = document.createElement('div');
    h.className = 'be-source-panel__section-title';
    h.textContent = title;
    sec.appendChild(h);
    return sec;
  }

  private makePanelInput(placeholder: string): HTMLInputElement {
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = placeholder;
    input.className = 'be-source-panel__input';
    return input;
  }

  private makePanelBtn(label: string, fn: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.className = 'be-source-panel__btn';
    btn.addEventListener('click', fn);
    return btn;
  }
}

// ─── Colorisateurs ────────────────────────────────────────────────────────────

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ── HTML ──────────────────────────────────────────────────────────────────────

function highlightHtml(raw: string): string {
  let out = '';
  let i = 0;
  while (i < raw.length) {
    if (raw[i] !== '<') {
      // Text node — collect up to next <
      let j = raw.indexOf('<', i);
      if (j < 0) j = raw.length;
      out += esc(raw.slice(i, j));
      i = j;
      continue;
    }

    // Comment
    if (raw.startsWith('<!--', i)) {
      const end = raw.indexOf('-->', i + 4);
      const endIdx = end >= 0 ? end + 3 : raw.length;
      out += `<span class="be-hl-comment">${esc(raw.slice(i, endIdx))}</span>`;
      i = endIdx;
      continue;
    }

    // DOCTYPE / CDATA
    if (raw.slice(i, i + 2) === '<!' ) {
      const end = raw.indexOf('>', i);
      const endIdx = end >= 0 ? end + 1 : raw.length;
      out += `<span class="be-hl-meta">${esc(raw.slice(i, endIdx))}</span>`;
      i = endIdx;
      continue;
    }

    // Regular tag — find end respecting quoted attributes
    const endIdx = findTagEnd(raw, i);
    out += colorizeHtmlTag(raw.slice(i, endIdx + 1));
    i = endIdx + 1;
  }
  return out;
}

function findTagEnd(raw: string, start: number): number {
  let i = start + 1;
  let inQ: string | null = null;
  while (i < raw.length) {
    const ch = raw[i];
    if (inQ) { if (ch === inQ) inQ = null; }
    else if (ch === '"' || ch === "'") { inQ = ch; }
    else if (ch === '>') return i;
    i++;
  }
  return raw.length - 1;
}

function colorizeHtmlTag(tag: string): string {
  let out = '';
  let i = 0;
  const len = tag.length;

  // Opening bracket(s)
  if (tag.startsWith('</')) {
    out += `<span class="be-hl-bracket">&lt;/</span>`;
    i = 2;
  } else {
    out += `<span class="be-hl-bracket">&lt;</span>`;
    i = 1;
  }

  // Tag name
  let nameEnd = i;
  while (nameEnd < len && !/[\s>/]/.test(tag[nameEnd])) nameEnd++;
  out += `<span class="be-hl-tag-name">${esc(tag.slice(i, nameEnd))}</span>`;
  i = nameEnd;

  // Attributes
  while (i < len) {
    const ch = tag[i];

    // Closing bracket
    if (ch === '>') { out += `<span class="be-hl-bracket">&gt;</span>`; break; }
    if (ch === '/' && tag[i + 1] === '>') { out += `<span class="be-hl-bracket">/&gt;</span>`; break; }

    // Whitespace
    if (/\s/.test(ch)) { out += ch; i++; continue; }

    // Attribute name
    let attrEnd = i;
    while (attrEnd < len && !/[\s=>/]/.test(tag[attrEnd])) attrEnd++;
    out += `<span class="be-hl-attr-name">${esc(tag.slice(i, attrEnd))}</span>`;
    i = attrEnd;

    // = value
    if (tag[i] === '=') {
      out += `<span class="be-hl-eq">=</span>`;
      i++;
      const q = tag[i];
      if (q === '"' || q === "'") {
        const closeQ = tag.indexOf(q, i + 1);
        const end2 = closeQ >= 0 ? closeQ + 1 : len;
        out += `<span class="be-hl-string">${esc(tag.slice(i, end2))}</span>`;
        i = end2;
      } else {
        let valEnd = i;
        while (valEnd < len && !/[\s>]/.test(tag[valEnd])) valEnd++;
        out += `<span class="be-hl-string">${esc(tag.slice(i, valEnd))}</span>`;
        i = valEnd;
      }
    }
  }

  return out;
}

// ── CSS ───────────────────────────────────────────────────────────────────────

function highlightCss(raw: string): string {
  let out = '';
  let i = 0;
  while (i < raw.length) {
    // Block comment
    if (raw.startsWith('/*', i)) {
      const end = raw.indexOf('*/', i + 2);
      const endIdx = end >= 0 ? end + 2 : raw.length;
      out += `<span class="be-hl-comment">${esc(raw.slice(i, endIdx))}</span>`;
      i = endIdx;
      continue;
    }
    // At-rule
    if (raw[i] === '@') {
      let j = i + 1;
      while (j < raw.length && /[\w-]/.test(raw[j])) j++;
      out += `<span class="be-hl-at-rule">${esc(raw.slice(i, j))}</span>`;
      i = j;
      continue;
    }
    // Inside braces: prop: value;
    if (raw[i] === '{') {
      out += `<span class="be-hl-bracket">{</span>`;
      i++;
      // Collect declarations until }
      while (i < raw.length && raw[i] !== '}') {
        if (raw.startsWith('/*', i)) {
          const end = raw.indexOf('*/', i + 2);
          const endIdx = end >= 0 ? end + 2 : raw.length;
          out += `<span class="be-hl-comment">${esc(raw.slice(i, endIdx))}</span>`;
          i = endIdx;
          continue;
        }
        // Whitespace / newlines
        if (/[\s]/.test(raw[i])) { out += raw[i]; i++; continue; }
        // Property name (up to :)
        const colon = raw.indexOf(':', i);
        const nl = raw.indexOf('\n', i);
        const brace = raw.indexOf('}', i);
        if (colon < 0 || (brace >= 0 && brace < colon)) { out += esc(raw[i]); i++; continue; }
        out += `<span class="be-hl-prop">${esc(raw.slice(i, colon))}</span>`;
        out += `<span class="be-hl-eq">:</span>`;
        i = colon + 1;
        // Value (up to ; or })
        const semi = raw.indexOf(';', i);
        const brace2 = raw.indexOf('}', i);
        const valueEnd = semi >= 0 && (brace2 < 0 || semi < brace2) ? semi + 1 : (brace2 >= 0 ? brace2 : raw.length);
        out += `<span class="be-hl-value">${esc(raw.slice(i, valueEnd))}</span>`;
        i = valueEnd;
      }
      if (raw[i] === '}') { out += `<span class="be-hl-bracket">}</span>`; i++; }
      continue;
    }
    // Selector text (up to { or end)
    let j = i;
    while (j < raw.length && raw[j] !== '{' && raw[j] !== '}') {
      if (raw.startsWith('/*', j)) break;
      j++;
    }
    if (j > i) {
      out += `<span class="be-hl-selector">${esc(raw.slice(i, j))}</span>`;
      i = j;
    } else {
      out += esc(raw[i]);
      i++;
    }
  }
  return out;
}

// ── Twig (HTML + Twig tokens) ─────────────────────────────────────────────────

function highlightTwig(raw: string): string {
  let out = '';
  let i = 0;
  while (i < raw.length) {
    // Twig comment {# ... #}
    if (raw.startsWith('{#', i)) {
      const end = raw.indexOf('#}', i + 2);
      const endIdx = end >= 0 ? end + 2 : raw.length;
      out += `<span class="be-hl-twig-comment">${esc(raw.slice(i, endIdx))}</span>`;
      i = endIdx;
      continue;
    }
    // Twig expression {{ ... }}
    if (raw.startsWith('{{', i)) {
      const end = raw.indexOf('}}', i + 2);
      const endIdx = end >= 0 ? end + 2 : raw.length;
      const inner = raw.slice(i + 2, end >= 0 ? end : raw.length);
      out += `<span class="be-hl-twig-delim">{{</span>`
           + `<span class="be-hl-twig-expr">${esc(inner)}</span>`
           + `<span class="be-hl-twig-delim">}}</span>`;
      i = endIdx;
      continue;
    }
    // Twig block {% ... %}
    if (raw.startsWith('{%', i)) {
      const end = raw.indexOf('%}', i + 2);
      const endIdx = end >= 0 ? end + 2 : raw.length;
      const inner = raw.slice(i + 2, end >= 0 ? end : raw.length);
      out += `<span class="be-hl-twig-delim">{%</span>`
           + `<span class="be-hl-twig-block">${esc(inner)}</span>`
           + `<span class="be-hl-twig-delim">%}</span>`;
      i = endIdx;
      continue;
    }
    // HTML Comment
    if (raw.startsWith('<!--', i)) {
      const end = raw.indexOf('-->', i + 4);
      const endIdx = end >= 0 ? end + 3 : raw.length;
      out += `<span class="be-hl-comment">${esc(raw.slice(i, endIdx))}</span>`;
      i = endIdx;
      continue;
    }
    // HTML tag
    if (raw[i] === '<') {
      if (raw.slice(i, i + 2) === '<!') {
        const end = raw.indexOf('>', i);
        const endIdx = end >= 0 ? end + 1 : raw.length;
        out += `<span class="be-hl-meta">${esc(raw.slice(i, endIdx))}</span>`;
        i = endIdx;
        continue;
      }
      const endIdx = findTagEnd(raw, i);
      out += colorizeHtmlTag(raw.slice(i, endIdx + 1));
      i = endIdx + 1;
      continue;
    }
    // Plain text
    let j = i + 1;
    while (j < raw.length && raw[j] !== '<' && raw[j] !== '{') j++;
    out += esc(raw.slice(i, j));
    i = j;
  }
  return out;
}

// ─── Formateurs ───────────────────────────────────────────────────────────────

const VOID_TAGS = new Set(['area','base','br','col','embed','hr','img',
  'input','link','meta','param','source','track','wbr']);

function formatHtml(raw: string): string {
  // Normalise les espaces entre les balises
  const lines = raw.replace(/>\s*</g, '>\n<').split('\n');
  let indent = 0;
  const pad = '  ';
  return lines.map(line => {
    const t = line.trim();
    if (!t) return '';
    const isClose = /^<\//.test(t);
    const isOpen  = /^<[^/!]/.test(t) && !t.endsWith('/>') &&
                    !VOID_TAGS.has((t.match(/^<(\w[\w-]*)/) || [])[1]?.toLowerCase() ?? '');
    if (isClose) indent = Math.max(0, indent - 1);
    const result = pad.repeat(indent) + t;
    if (isOpen && !isClose) indent++;
    return result;
  }).filter(Boolean).join('\n');
}

function formatCss(raw: string): string {
  return raw
    .replace(/\s*\{\s*/g, ' {\n  ')
    .replace(/;\s*/g, ';\n  ')
    .replace(/\s*\}\s*/g, '\n}\n\n')
    .replace(/  \n\}/g, '\n}')
    .trim();
}
