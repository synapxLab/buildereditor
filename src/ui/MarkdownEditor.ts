// ─── MarkdownEditor ───────────────────────────────────────────────────────────
// Éditeur Markdown avec split view live (sans dépendance externe)

import type { MarkdownConfig } from '../types';

export class MarkdownEditor {
  el: HTMLElement;
  private textarea!: HTMLTextAreaElement;
  private preview!: HTMLElement;
  private scrollSync: boolean;
  private syncLock = false;
  private mermaidConfigs = new Map<number, { bg: string }>();
  private cfg: MarkdownConfig;

  constructor(private onClose: () => void, config: MarkdownConfig = {}) {
    this.cfg = config;
    // scrollSync actif par défaut, désactivable via config
    this.scrollSync = config.scrollSync !== false;

    this.el = document.createElement('div');
    this.el.className = 'be-markdown-editor';

    this.el.appendChild(this.buildToolbar());

    const body = document.createElement('div');
    body.className = 'be-markdown-editor__body';

    // Panneau latéral conditionnel
    if (this.cfg.samplesPanel !== false) {
      body.appendChild(this.buildSamplesPanel());
    }

    body.appendChild(this.buildEditorPane());
    body.appendChild(this.buildDivider());
    body.appendChild(this.buildPreviewPane());
    this.el.appendChild(body);
  }

  getValue(): string { return this.textarea.value; }

  setValue(val: string): void {
    this.textarea.value = val;
    this.refreshPreview();
  }

  focus(): void { this.textarea.focus(); }

  // ── Toolbar ──────────────────────────────────────────────────────────────────

  private buildToolbar(): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'be-markdown-toolbar';

    // Titre
    const title = document.createElement('span');
    title.className = 'be-markdown-toolbar__title';
    title.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><path d="M4 6h16M4 12h10M4 18h16"/></svg> Markdown`;
    bar.appendChild(title);

    // Séparateur
    bar.appendChild(this.makeSep());

    // Boutons de formatage
    type BtnDef = { id: string; label: string; title: string; fn: () => void };
    const allBtns: BtnDef[] = [
      { id: 'bold',         label: 'B',   title: 'Gras (Ctrl+B)',         fn: () => this.wrap('**', '**', 'texte en gras') },
      { id: 'italic',       label: 'I',   title: 'Italique (Ctrl+I)',      fn: () => this.wrap('*', '*', 'texte en italique') },
      { id: 'strike',       label: 'S',   title: 'Barré',                  fn: () => this.wrap('~~', '~~', 'texte barré') },
      { id: 'h1',           label: 'H1',  title: 'Titre 1',                fn: () => this.insertLinePrefix('# ') },
      { id: 'h2',           label: 'H2',  title: 'Titre 2',                fn: () => this.insertLinePrefix('## ') },
      { id: 'h3',           label: 'H3',  title: 'Titre 3',                fn: () => this.insertLinePrefix('### ') },
      { id: 'code',         label: '`',   title: 'Code inline',            fn: () => this.wrap('`', '`', 'code') },
      { id: 'codeblock',    label: '```', title: 'Bloc de code',           fn: () => this.insertCodeBlock() },
      { id: 'hr',           label: '—',   title: 'Règle horizontale',      fn: () => this.insertAtLine('\n---\n') },
      { id: 'link',         label: '🔗',  title: 'Lien',                   fn: () => this.insertLink() },
      { id: 'list',         label: '• ',  title: 'Liste non ordonnée',     fn: () => this.insertLinePrefix('- ') },
      { id: 'orderedList',  label: '1.',  title: 'Liste ordonnée',         fn: () => this.insertLinePrefix('1. ') },
      { id: 'quote',        label: '> ',  title: 'Citation (blockquote)',  fn: () => this.insertLinePrefix('> ') },
      { id: 'task',         label: '[ ]', title: 'Case à cocher (tâche)', fn: () => this.insertLinePrefix('- [ ] ') },
      { id: 'image',        label: '🖼',  title: 'Image',                  fn: () => this.insertImage() },
      { id: 'table',        label: '⊞',   title: 'Tableau',                fn: () => this.insertTable() },
      { id: 'math',         label: '$',   title: 'Formule inline ($…$)',   fn: () => this.wrap('$', '$', 'a + b') },
      { id: 'mathblock',    label: '$$',  title: 'Bloc de formule',        fn: () => this.insertMathBlock() },
    ];

    // Filtrer selon toolbarButtons si défini
    const allowed = this.cfg.toolbarButtons?.length ? new Set(this.cfg.toolbarButtons) : null;
    const fmtBtns = allowed ? allBtns.filter(b => allowed.has(b.id as never)) : allBtns;

    for (const b of fmtBtns) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'be-markdown-toolbar__btn';
      btn.dataset.btnId = b.id;
      btn.textContent = b.label;
      btn.title = b.title;
      btn.addEventListener('click', () => { b.fn(); this.textarea.focus(); });
      bar.appendChild(btn);
    }

    bar.appendChild(this.makeSep());

    // Bouton sync scroll
    const syncBtn = document.createElement('button');
    syncBtn.type = 'button';
    syncBtn.className = 'be-markdown-toolbar__sync be-markdown-toolbar__sync--on';
    syncBtn.title = 'Synchroniser les scrollbars';
    syncBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M8 3H5a2 2 0 00-2 2v14a2 2 0 002 2h3"/><path d="M16 3h3a2 2 0 012 2v14a2 2 0 01-2 2h-3"/><line x1="12" y1="8" x2="12" y2="16"/><polyline points="9 11 12 8 15 11"/><polyline points="9 13 12 16 15 13"/></svg> Sync`;
    syncBtn.addEventListener('click', () => {
      this.scrollSync = !this.scrollSync;
      syncBtn.classList.toggle('be-markdown-toolbar__sync--on', this.scrollSync);
      syncBtn.classList.toggle('be-markdown-toolbar__sync--off', !this.scrollSync);
    });
    bar.appendChild(syncBtn);

    return bar;
  }

  private makeSep(): HTMLElement {
    const s = document.createElement('span');
    s.className = 'be-markdown-toolbar__sep';
    return s;
  }

  // ── Panes ─────────────────────────────────────────────────────────────────────

  private buildEditorPane(): HTMLElement {
    const pane = document.createElement('div');
    pane.className = 'be-markdown-editor__pane be-markdown-editor__pane--md';

    const label = document.createElement('div');
    label.className = 'be-markdown-editor__pane-label';
    label.textContent = 'Markdown';
    pane.appendChild(label);

    this.textarea = document.createElement('textarea');
    this.textarea.className = 'be-markdown-editor__textarea';
    this.textarea.placeholder = '# Titre\n\nCommencez à écrire en **Markdown**…';
    this.textarea.spellcheck = false;

    this.textarea.addEventListener('input', () => this.refreshPreview());
    this.textarea.addEventListener('keydown', (e) => this.handleKeydown(e));
    this.textarea.addEventListener('scroll', () => {
      if (!this.scrollSync || this.syncLock) return;
      this.syncLock = true;
      const pct = this.textarea.scrollTop / (this.textarea.scrollHeight - this.textarea.clientHeight || 1);
      this.preview.scrollTop = pct * (this.preview.scrollHeight - this.preview.clientHeight);
      this.syncLock = false;
    });

    pane.appendChild(this.textarea);
    return pane;
  }

  private buildDivider(): HTMLElement {
    const div = document.createElement('div');
    div.className = 'be-markdown-editor__divider';
    return div;
  }

  private buildPreviewPane(): HTMLElement {
    const pane = document.createElement('div');
    pane.className = 'be-markdown-editor__pane be-markdown-editor__pane--preview';

    const label = document.createElement('div');
    label.className = 'be-markdown-editor__pane-label';
    label.textContent = 'Aperçu';
    pane.appendChild(label);

    this.preview = document.createElement('div');
    this.preview.className = 'be-markdown-editor__preview be-markdown-preview';
    this.preview.addEventListener('scroll', () => {
      if (!this.scrollSync || this.syncLock) return;
      this.syncLock = true;
      const pct = this.preview.scrollTop / (this.preview.scrollHeight - this.preview.clientHeight || 1);
      this.textarea.scrollTop = pct * (this.textarea.scrollHeight - this.textarea.clientHeight);
      this.syncLock = false;
    });
    pane.appendChild(this.preview);

    return pane;
  }

  // ── Samples panel ─────────────────────────────────────────────────────────────

  private buildSamplesPanel(): HTMLElement {
    const panel = document.createElement('div');
    panel.className = 'be-markdown-samples';

    const chevronSvg = `<svg class="be-markdown-samples__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="11" height="11"><polyline points="6 9 12 15 18 9"/></svg>`;

    const makeCollapse = (label: string, open = true): HTMLElement => {
      const section = document.createElement('div');
      section.className = 'be-markdown-samples__section' + (open ? ' be-markdown-samples__section--open' : '');

      const header = document.createElement('button');
      header.type = 'button';
      header.className = 'be-markdown-samples__title';
      header.innerHTML = `<span>${label}</span>${chevronSvg}`;
      header.addEventListener('click', () => section.classList.toggle('be-markdown-samples__section--open'));

      const body = document.createElement('div');
      body.className = 'be-markdown-samples__body';

      section.appendChild(header);
      section.appendChild(body);
      panel.appendChild(section);
      return body;
    };

    const makeItem = (body: HTMLElement, icon: string, label: string, titleAttr: string, onClick: () => void) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'be-markdown-samples__item';
      btn.innerHTML = `<span class="be-markdown-samples__icon">${icon}</span><span>${label}</span>`;
      btn.title = titleAttr;
      btn.addEventListener('click', () => { onClick(); this.textarea.focus(); });
      body.appendChild(btn);
    };

    // Diagrammes (masqués si diagrams: false)
    if (this.cfg.diagrams !== false) {
      const diagramBody = makeCollapse('Diagrammes', true);
      for (const s of DIAGRAM_SAMPLES) {
        makeItem(diagramBody, s.icon, s.label, `Insérer un diagramme ${s.label}`, () => {
          this.insertAt('\n```mermaid\n' + s.code + '\n```\n');
        });
      }
    }

    // Formules (masquées si math: false)
    if (this.cfg.math !== false) {
      const mathBody = makeCollapse('Formules', true);
      for (const s of MATH_SAMPLES) {
        makeItem(mathBody, s.icon, s.label, `Insérer la formule ${s.label}`, () => {
          this.insertAt('\n$$\n' + s.code + '\n$$\n');
        });
      }
    }

    return panel;
  }

  // ── Refresh ───────────────────────────────────────────────────────────────────

  private refreshPreview(): void {
    this.preview.innerHTML = parseMarkdown(this.textarea.value);

    // Mermaid (désactivable via diagrams: false)
    if (this.cfg.diagrams !== false) {
      const diagrams = Array.from(this.preview.querySelectorAll<HTMLElement>('.be-mermaid'));
      if (diagrams.length > 0) {
        loadMermaid().then(() => {
          const still = diagrams.filter(el => this.preview.contains(el));
          if (still.length) {
            (window as unknown as { mermaid: { run(o: { nodes: HTMLElement[] }): Promise<void> } })
              .mermaid.run({ nodes: still })
              .then(() => {
                this.attachMermaidControls();
                this.reapplyMermaidConfigs();
              })
              .catch(() => {});
          }
        }).catch(() => {});
      }
    }

    // KaTeX (désactivable via math: false)
    if (this.cfg.math !== false && this.textarea.value.includes('$')) {
      loadKaTeX().then(() => {
        if (!this.preview.isConnected) return;
        (window as unknown as {
          renderMathInElement(el: HTMLElement, opts: object): void
        }).renderMathInElement(this.preview, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$',  right: '$',  display: false },
          ],
          throwOnError: false,
        });
      }).catch(() => {});
    }
  }

  // ── Mermaid per-block controls ────────────────────────────────────────────────

  private attachMermaidControls(): void {
    const wraps = this.preview.querySelectorAll<HTMLElement>('.be-mermaid-wrap');
    wraps.forEach(wrap => {
      if (wrap.querySelector('.be-mermaid-controls')) return;
      const idx = Number(wrap.dataset.mermaidIndex ?? 0);

      const panel = document.createElement('div');
      panel.className = 'be-mermaid-controls';

      const label = document.createElement('span');
      label.className = 'be-mermaid-controls__label';
      label.textContent = 'Fond';

      const colorInput = document.createElement('input');
      colorInput.type = 'color';
      colorInput.className = 'be-mermaid-controls__color';
      colorInput.value = this.mermaidConfigs.get(idx)?.bg ?? '#1e1e2e';
      colorInput.title = 'Couleur de fond';
      colorInput.addEventListener('input', () => {
        this.mermaidConfigs.set(idx, { bg: colorInput.value });
        const mermaidEl = wrap.querySelector<HTMLElement>('.be-mermaid');
        if (mermaidEl) mermaidEl.style.background = colorInput.value;
      });

      panel.appendChild(label);
      panel.appendChild(colorInput);
      wrap.appendChild(panel);
    });
  }

  private reapplyMermaidConfigs(): void {
    this.mermaidConfigs.forEach((config, idx) => {
      const wrap = this.preview.querySelector<HTMLElement>(
        `.be-mermaid-wrap[data-mermaid-index="${idx}"]`,
      );
      const mermaidEl = wrap?.querySelector<HTMLElement>('.be-mermaid');
      if (mermaidEl) mermaidEl.style.background = config.bg;
    });
  }

  // ── Keyboard ──────────────────────────────────────────────────────────────────

  private handleKeydown(e: KeyboardEvent): void {
    if (e.key === 'Tab') {
      e.preventDefault();
      this.insertAt('  ');
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
      e.preventDefault();
      this.wrap('**', '**', 'texte en gras');
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'i') {
      e.preventDefault();
      this.wrap('*', '*', 'texte en italique');
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
      e.preventDefault();
      this.insertLink();
    }
  }

  // ── Insertion helpers ─────────────────────────────────────────────────────────

  private insertAt(text: string): void {
    const s = this.textarea.selectionStart;
    const e = this.textarea.selectionEnd;
    const v = this.textarea.value;
    this.textarea.value = v.slice(0, s) + text + v.slice(e);
    this.textarea.selectionStart = this.textarea.selectionEnd = s + text.length;
    this.refreshPreview();
  }

  private wrap(before: string, after: string, placeholder: string): void {
    const s = this.textarea.selectionStart;
    const e = this.textarea.selectionEnd;
    const v = this.textarea.value;
    const selected = v.slice(s, e) || placeholder;
    const replacement = before + selected + after;
    this.textarea.value = v.slice(0, s) + replacement + v.slice(e);
    this.textarea.selectionStart = s + before.length;
    this.textarea.selectionEnd = s + before.length + selected.length;
    this.refreshPreview();
  }

  private insertLinePrefix(prefix: string): void {
    const s = this.textarea.selectionStart;
    const v = this.textarea.value;
    const lineStart = v.lastIndexOf('\n', s - 1) + 1;
    const line = v.slice(lineStart, v.indexOf('\n', s) < 0 ? v.length : v.indexOf('\n', s));
    // Toggle: si déjà préfixé, retirer le préfixe
    if (line.startsWith(prefix)) {
      this.textarea.value = v.slice(0, lineStart) + line.slice(prefix.length) + v.slice(lineStart + line.length);
      this.textarea.selectionStart = this.textarea.selectionEnd = Math.max(lineStart, s - prefix.length);
    } else {
      this.textarea.value = v.slice(0, lineStart) + prefix + v.slice(lineStart);
      this.textarea.selectionStart = this.textarea.selectionEnd = s + prefix.length;
    }
    this.refreshPreview();
  }

  private insertAtLine(text: string): void {
    const s = this.textarea.selectionStart;
    const v = this.textarea.value;
    const lineEnd = v.indexOf('\n', s);
    const insertPos = lineEnd < 0 ? v.length : lineEnd;
    this.textarea.value = v.slice(0, insertPos) + text + v.slice(insertPos);
    this.textarea.selectionStart = this.textarea.selectionEnd = insertPos + text.length;
    this.refreshPreview();
  }

  private insertCodeBlock(): void {
    const s = this.textarea.selectionStart;
    const e = this.textarea.selectionEnd;
    const v = this.textarea.value;
    const selected = v.slice(s, e) || 'code';
    const block = '\n```\n' + selected + '\n```\n';
    this.textarea.value = v.slice(0, s) + block + v.slice(e);
    this.textarea.selectionStart = s + 5;
    this.textarea.selectionEnd = s + 5 + selected.length;
    this.refreshPreview();
  }

  private insertMathBlock(): void {
    const s = this.textarea.selectionStart;
    const e = this.textarea.selectionEnd;
    const v = this.textarea.value;
    const selected = v.slice(s, e) || 'E = mc^2';
    const block = '\n$$\n' + selected + '\n$$\n';
    this.textarea.value = v.slice(0, s) + block + v.slice(e);
    this.textarea.selectionStart = s + 4;
    this.textarea.selectionEnd = s + 4 + selected.length;
    this.refreshPreview();
  }

  private insertImage(): void {
    const url = prompt('URL de l\'image :') || 'https://';
    const alt = prompt('Texte alternatif :') || 'image';
    this.insertAt(`![${alt}](${url})`);
  }

  private insertTable(): void {
    const table = '\n| Colonne 1 | Colonne 2 | Colonne 3 |\n| --- | --- | --- |\n| Cellule | Cellule | Cellule |\n| Cellule | Cellule | Cellule |\n';
    this.insertAt(table);
  }

  private insertLink(): void {
    const s = this.textarea.selectionStart;
    const e = this.textarea.selectionEnd;
    const v = this.textarea.value;
    const selected = v.slice(s, e) || 'texte du lien';
    const url = prompt('URL du lien :') || 'https://';
    const link = `[${selected}](${url})`;
    this.textarea.value = v.slice(0, s) + link + v.slice(e);
    this.textarea.selectionStart = s + 1;
    this.textarea.selectionEnd = s + 1 + selected.length;
    this.refreshPreview();
  }
}

// ─── KaTeX loader ─────────────────────────────────────────────────────────────

let katexLoaded: Promise<void> | null = null;

function loadKaTeX(): Promise<void> {
  if (katexLoaded) return katexLoaded;
  katexLoaded = new Promise<void>((resolve, reject) => {
    const w = window as unknown as { katex?: object; renderMathInElement?: object };
    // CSS
    if (!document.getElementById('katex-css')) {
      const link = document.createElement('link');
      link.id = 'katex-css';
      link.rel = 'stylesheet';
      link.href = 'https://cdn.jsdelivr.net/npm/katex@0.16/dist/katex.min.css';
      document.head.appendChild(link);
    }
    if (w.renderMathInElement) { resolve(); return; }
    // KaTeX core
    const core = document.createElement('script');
    core.src = 'https://cdn.jsdelivr.net/npm/katex@0.16/dist/katex.min.js';
    core.onload = () => {
      // Auto-render extension
      const ar = document.createElement('script');
      ar.src = 'https://cdn.jsdelivr.net/npm/katex@0.16/dist/contrib/auto-render.min.js';
      ar.onload = () => resolve();
      ar.onerror = () => reject(new Error('KaTeX auto-render load failed'));
      document.head.appendChild(ar);
    };
    core.onerror = () => reject(new Error('KaTeX load failed'));
    document.head.appendChild(core);
  });
  return katexLoaded;
}

// ─── Math samples ─────────────────────────────────────────────────────────────

const MATH_SAMPLES: { label: string; icon: string; code: string }[] = [
  { label: 'Fraction',     icon: '½',  code: '\\frac{a}{b}' },
  { label: 'Racine',       icon: '√',  code: '\\sqrt{a^2 + b^2}' },
  { label: 'Intégrale',    icon: '∫',  code: '\\int_0^\\infty f(x)\\,dx' },
  { label: 'Somme',        icon: '∑',  code: '\\sum_{n=1}^{N} x_n' },
  { label: 'Produit',      icon: '∏',  code: '\\prod_{k=1}^{n} k' },
  { label: 'Quadratique',  icon: 'x²', code: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}' },
  { label: 'Dérivée',      icon: "f'", code: "f'(x) = \\lim_{h \\to 0} \\frac{f(x+h) - f(x)}{h}" },
  { label: 'Matrice',      icon: '⊡',  code: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' },
  { label: 'Binôme',       icon: 'Cⁿ', code: '\\binom{n}{k} = \\frac{n!}{k!(n-k)!}' },
  { label: 'Taylor',       icon: 'eˣ', code: 'e^x = \\sum_{n=0}^\\infty \\frac{x^n}{n!}' },
  { label: 'Euler',        icon: 'eⁱ', code: 'e^{i\\pi} + 1 = 0' },
  { label: 'Pythagore',    icon: 'a²', code: 'a^2 + b^2 = c^2' },
];

// ─── Mermaid loader ───────────────────────────────────────────────────────────

let mermaidLoaded: Promise<void> | null = null;

function loadMermaid(): Promise<void> {
  if (mermaidLoaded) return mermaidLoaded;
  mermaidLoaded = new Promise<void>((resolve, reject) => {
    const w = window as unknown as { mermaid?: { initialize(c: object): void } };
    if (w.mermaid) { resolve(); return; }
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js';
    script.onload = () => {
      w.mermaid!.initialize({ startOnLoad: false, theme: 'dark' });
      resolve();
    };
    script.onerror = () => reject(new Error('Mermaid load failed'));
    document.head.appendChild(script);
  });
  return mermaidLoaded;
}

// ─── Diagram samples ──────────────────────────────────────────────────────────

const DIAGRAM_SAMPLES: { label: string; icon: string; code: string }[] = [
  {
    label: 'Flowchart', icon: '◇',
    code: `flowchart TD\n    A([Start]) --> B{Decision?}\n    B -->|Yes| C[Action]\n    B -->|No| D([End])`,
  },
  {
    label: 'Class', icon: '⬡',
    code: `classDiagram\n    Animal <|-- Dog\n    Animal <|-- Cat\n    Animal : +String name\n    Animal : +makeSound() void\n    Dog : +fetch() void\n    Cat : +purr() void`,
  },
  {
    label: 'Sequence', icon: '↔',
    code: `sequenceDiagram\n    actor User\n    User->>Server: GET /api/data\n    Server-->>DB: SELECT *\n    DB-->>Server: rows\n    Server-->>User: 200 OK`,
  },
  {
    label: 'Entity Relationship', icon: '⊞',
    code: `erDiagram\n    CUSTOMER ||--o{ ORDER : places\n    ORDER ||--|{ LINE-ITEM : contains\n    CUSTOMER {\n        string name\n        string email\n    }\n    ORDER {\n        int id\n        date created\n    }`,
  },
  {
    label: 'State', icon: '◉',
    code: `stateDiagram-v2\n    [*] --> Idle\n    Idle --> Active : start\n    Active --> Paused : pause\n    Paused --> Active : resume\n    Active --> [*] : finish`,
  },
  {
    label: 'Mindmap', icon: '✦',
    code: `mindmap\n  root((Project))\n    Frontend\n      React\n      CSS\n    Backend\n      Node\n      Database\n    DevOps\n      CI/CD\n      Docker`,
  },
  {
    label: 'Architecture', icon: '🏗',
    code: `architecture-beta\n    group api(cloud)[API]\n        service db(database)[Database] in api\n        service server(server)[App Server] in api\n        service cache(disk)[Cache] in api\n    db:L -- R:server\n    server:T -- B:cache`,
  },
  {
    label: 'Block', icon: '▦',
    code: `block-beta\n    columns 3\n    A["Input"] B["Process"] C["Output"]\n    space D["Log"] space\n    A --> B\n    B --> C\n    B --> D`,
  },
  {
    label: 'C4', icon: '🧱',
    code: `C4Context\n    title System Context\n    Person(user, "User", "End user")\n    System(app, "Application", "Main system")\n    System_Ext(ext, "External API", "Third-party")\n    Rel(user, app, "Uses")\n    Rel(app, ext, "Calls")`,
  },
  {
    label: 'Gantt', icon: '📅',
    code: `gantt\n    title Project Timeline\n    dateFormat YYYY-MM-DD\n    section Phase 1\n    Design     :a1, 2024-01-01, 7d\n    Dev        :a2, after a1, 14d\n    section Phase 2\n    Testing    :2024-01-25, 7d\n    Deploy     :2024-02-01, 3d`,
  },
  {
    label: 'Git', icon: '⎇',
    code: `gitGraph\n    commit id: "init"\n    branch feature\n    checkout feature\n    commit id: "feat: login"\n    commit id: "feat: logout"\n    checkout main\n    merge feature\n    commit id: "v1.0"`,
  },
  {
    label: 'Kanban', icon: '📋',
    code: `kanban\n    todo[To Do]\n        t1[Design mockups]\n        t2[Write specs]\n    doing[In Progress]\n        t3[Implement auth]\n    done[Done]\n        t4[Setup project]`,
  },
  {
    label: 'Packet', icon: '📦',
    code: `packet-beta\n    0-7: "Source Port"\n    8-15: "Dest Port"\n    16-31: "Sequence Number"\n    32-63: "Acknowledgment Number"\n    64-67: "Data Offset"\n    68-71: "Reserved"`,
  },
  {
    label: 'Pie', icon: '🥧',
    code: `pie title Browser Market Share\n    "Chrome"  : 65\n    "Safari"  : 19\n    "Firefox" : 4\n    "Edge"    : 4\n    "Other"   : 8`,
  },
  {
    label: 'Quadrant', icon: '⊕',
    code: `quadrantChart\n    title Feature Priority Matrix\n    x-axis Low Effort --> High Effort\n    y-axis Low Impact --> High Impact\n    Auth: [0.25, 0.80]\n    Search: [0.60, 0.90]\n    Dark mode: [0.15, 0.40]\n    Export: [0.70, 0.55]\n    Notifications: [0.50, 0.70]`,
  },
  {
    label: 'Radar', icon: '🕸',
    code: `radar-beta\n    title Team Skills Assessment\n    axis Speed, Quality, Cost, Delivery, Innovation\n    "Team A": [85, 90, 60, 75, 80]\n    "Team B": [70, 75, 85, 88, 65]`,
  },
  {
    label: 'Requirement', icon: '📝',
    code: `requirementDiagram\n    requirement perf_req {\n        id: 1\n        text: Response time under 200ms\n        risk: high\n        verifymethod: test\n    }\n    element api_service {\n        type: service\n    }\n    api_service - satisfies -> perf_req`,
  },
  {
    label: 'Sankey', icon: '〰',
    code: `sankey-beta\n    Revenue,Product A,400\n    Revenue,Product B,300\n    Revenue,Product C,200\n    Product A,EU,250\n    Product A,US,150\n    Product B,EU,180\n    Product B,US,120`,
  },
  {
    label: 'Timeline', icon: '📆',
    code: `timeline\n    title Product History\n    2021 : v1.0 Public launch\n         : v1.1 Bug fixes\n    2022 : v2.0 Major redesign\n         : v2.1 Performance\n    2023 : v3.0 New features\n    2024 : v4.0 Full rewrite`,
  },
  {
    label: 'Treemap', icon: '▤',
    code: `treemap-beta\n    title Company Budget\n    "Engineering": 500\n    "Marketing": 200\n    "Sales": 150\n    "Operations": 100\n    "HR": 50`,
  },
  {
    label: 'User Journey', icon: '🧭',
    code: `journey\n    title User Onboarding\n    section Discovery\n        Visit site: 5: User\n        Read docs: 4: User\n    section Registration\n        Sign up: 3: User\n        Verify email: 2: User\n    section First Use\n        Create project: 5: User\n        Invite team: 4: User`,
  },
  {
    label: 'XY Chart', icon: '📈',
    code: `xychart-beta\n    title "Monthly Revenue ($K)"\n    x-axis [Jan, Feb, Mar, Apr, May, Jun]\n    y-axis "Revenue" 0 --> 120\n    bar [40, 55, 70, 65, 80, 95]\n    line [35, 50, 65, 60, 75, 90]`,
  },
];

// ─── Parser Markdown ──────────────────────────────────────────────────────────

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function inlineFmt(raw: string): string {
  // Protéger les formules $…$ et $$…$$ avant tout traitement
  // (évite que _ dans les subscripts déclenche l'italique)
  const slots: string[] = [];
  let s = raw
    .replace(/\$\$([^$]+)\$\$/g, (_, f) => { slots.push('$$' + f + '$$'); return `\x02${slots.length - 1}\x03`; })
    .replace(/\$([^$\n]+)\$/g,   (_, f) => { slots.push('$'  + f + '$');  return `\x02${slots.length - 1}\x03`; });

  s = escHtml(s)
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" style="max-width:100%">')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank">$1</a>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    .replace(/_([^_\n]+)_/g, '<em>$1</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
    .replace(/  $/gm, '<br>');

  // Restaurer les formules
  return s.replace(/\x02(\d+)\x03/g, (_, i) => slots[+i]);
}

export function parseMarkdown(md: string): string {
  const lines = md.split('\n');
  let html = '';
  let i = 0;
  let mermaidIdx = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Ligne vide
    if (!line.trim()) { i++; continue; }

    // Bloc de code ```
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim();
      const codelines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codelines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      if (lang === 'mermaid') {
        // Mermaid lit textContent directement — pas d'échappement HTML
        html += `<div class="be-mermaid-wrap" data-mermaid-index="${mermaidIdx++}"><pre class="mermaid be-mermaid">${codelines.join('\n')}</pre></div>\n`;
      } else {
        const safeLines = codelines.map(escHtml);
        html += `<pre><code${lang ? ` class="language-${escHtml(lang)}"` : ''}>${safeLines.join('\n')}</code></pre>\n`;
      }
      continue;
    }

    // Titre
    const hm = line.match(/^(#{1,6})\s+(.+)/);
    if (hm) {
      html += `<h${hm[1].length}>${inlineFmt(hm[2])}</h${hm[1].length}>\n`;
      i++; continue;
    }

    // Règle horizontale
    if (/^[-*_]{3,}\s*$/.test(line)) {
      html += '<hr>\n';
      i++; continue;
    }

    // Citation (blockquote)
    if (line.startsWith('> ')) {
      const bqLines: string[] = [];
      while (i < lines.length && lines[i].startsWith('> ')) {
        bqLines.push(lines[i].slice(2));
        i++;
      }
      html += `<blockquote>${parseMarkdown(bqLines.join('\n'))}</blockquote>\n`;
      continue;
    }

    // Liste non ordonnée (+ task list GFM)
    if (/^[-*+] /.test(line)) {
      html += '<ul>\n';
      while (i < lines.length && /^[-*+] /.test(lines[i])) {
        const content = lines[i].slice(2);
        const task = content.match(/^\[([ xX])\] (.*)/);
        if (task) {
          const checked = task[1].toLowerCase() === 'x';
          html += `  <li class="be-task-item"><input type="checkbox"${checked ? ' checked' : ''} disabled> ${inlineFmt(task[2])}</li>\n`;
        } else {
          html += `  <li>${inlineFmt(content)}</li>\n`;
        }
        i++;
      }
      html += '</ul>\n';
      continue;
    }

    // Liste ordonnée
    if (/^\d+\. /.test(line)) {
      html += '<ol>\n';
      while (i < lines.length && /^\d+\. /.test(lines[i])) {
        html += `  <li>${inlineFmt(lines[i].replace(/^\d+\.\s+/, ''))}</li>\n`;
        i++;
      }
      html += '</ol>\n';
      continue;
    }

    // Tableau (GFM)
    if (line.includes('|') && i + 1 < lines.length && /^\|?[\s\-:|]+\|/.test(lines[i + 1])) {
      const parseCells = (l: string) =>
        l.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const headers = parseCells(line);
      const aligns = parseCells(lines[i + 1]).map(c =>
        c.startsWith(':') && c.endsWith(':') ? 'center'
        : c.endsWith(':') ? 'right'
        : c.startsWith(':') ? 'left' : '');
      i += 2;
      html += '<table>\n<thead>\n  <tr>';
      headers.forEach((h, idx) => {
        html += `<th${aligns[idx] ? ` style="text-align:${aligns[idx]}"` : ''}>${inlineFmt(h)}</th>`;
      });
      html += '</tr>\n</thead>\n<tbody>\n';
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        html += '  <tr>';
        parseCells(lines[i]).forEach((c, idx) => {
          html += `<td${aligns[idx] ? ` style="text-align:${aligns[idx]}"` : ''}>${inlineFmt(c)}</td>`;
        });
        html += '</tr>\n';
        i++;
      }
      html += '</tbody>\n</table>\n';
      continue;
    }

    // Paragraphe (collecte jusqu'à ligne vide ou élément bloc)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].startsWith('#') &&
      !lines[i].startsWith('```') &&
      !lines[i].startsWith('> ') &&
      !/^[-*+] /.test(lines[i]) &&
      !/^\d+\. /.test(lines[i]) &&
      !/^[-*_]{3,}\s*$/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    if (paraLines.length) {
      html += `<p>${inlineFmt(paraLines.join(' '))}</p>\n`;
    }
  }

  return html;
}
