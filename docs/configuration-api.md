# Configuration API — BuilderEditor

## Options disponibles

```typescript
import { BuilderEditor } from '@synapxlab/buildereditor';

const editor = new BuilderEditor({
  // ── Obligatoire ──────────────────────────────────────────────────────────
  mount: document.getElementById('editor'),

  // ── Modes disponibles ────────────────────────────────────────────────────
  // Quels onglets afficher dans la topbar (défaut : tous)
  modes: ['builder', 'markdown', 'wysiwyg'],

  // Mode actif au démarrage (défaut : 'builder', ou 'wysiwyg' si replaceTextarea fourni)
  defaultMode: 'builder',

  // ── Intégration textarea ─────────────────────────────────────────────────
  // Remplace un <textarea> par l'éditeur (formulaires HTML, CMS...)
  replaceTextarea: '#my-textarea',        // sélecteur CSS
  // replaceTextarea: document.querySelector('textarea'), // ou élément direct

  // ── Toolbar permanente ───────────────────────────────────────────────────
  // Les toolbars (formatage, tableau) restent toujours visibles
  permanentToolbar: true,

  // ── Callbacks ────────────────────────────────────────────────────────────
  // Appelé au clic "Sauvegarder" (remplace le téléchargement JSON par défaut)
  onSave: ({ json, html }) => {
    fetch('/api/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ json, html }),
    });
  },

  // Appelé à chaque modification (debounce recommandé)
  onChange: (html) => {
    console.log('Contenu modifié :', html.length, 'caractères');
  },

  // ── Options de la barre d'outils ─────────────────────────────────────────
  toolbar: {
    showSave: true,       // Afficher le bouton Sauvegarder (défaut: true)
    showSource: false,    // Masquer le bouton Code source
    showPreview: true,    // Afficher le bouton Aperçu (défaut: true)
  },

  // ── Filtrage des blocs Builder ────────────────────────────────────────────
  blocks: {
    allow: ['text', 'image', 'button'],   // liste blanche (ordre respecté)
    // deny: ['spacer', 'divider'],        // liste noire (ignorée si allow défini)
  },

  // ── Configuration Markdown ────────────────────────────────────────────────
  markdown: {
    diagrams: true,          // Rendu Mermaid dans l'aperçu (défaut: true)
    math: true,              // Rendu KaTeX dans l'aperçu (défaut: true)
    samplesPanel: true,      // Panneau latéral des exemples (défaut: true)
    scrollSync: true,        // Sync scroll éditeur↔aperçu (défaut: true)
    // Filtrer les boutons toolbar (tous affichés si absent)
    toolbarButtons: ['bold', 'italic', 'h1', 'h2', 'h3', 'link', 'list', 'table', 'math', 'mathblock'],
  },

  // ── Autres options existantes ─────────────────────────────────────────────
  initialJson: { version: 1, sections: [] },
  theme: { primary: '#6366f1' },
  assets: { pick: () => mediaLibraryPicker() },
  plugins: [myPlugin],
});
```

---

## Cas d'usage

### Intégration WordPress / PrestaShop

```html
<!-- Dans le template du plugin -->
<textarea id="content" name="content"><?= $post_content ?></textarea>
<div id="editor-mount"></div>

<script type="module">
import { BuilderEditor } from '/wp-content/plugins/my-plugin/buildereditor.js';

new BuilderEditor({
  mount: document.getElementById('editor-mount'),
  replaceTextarea: '#content',  // sync automatique pour la soumission du formulaire
  defaultMode: 'wysiwyg',
  modes: ['wysiwyg'],           // masquer Builder et Markdown si inutiles
  permanentToolbar: true,
  toolbar: { showSource: false, showPreview: false },
});
</script>
```

### Éditeur Wysiwyg seul (pas de Builder)

```js
new BuilderEditor({
  mount: el,
  modes: ['wysiwyg'],
  defaultMode: 'wysiwyg',
  onSave: ({ html }) => saveToBackend(html),
  onChange: (html) => autoSave(html),
});
```

### Markdown technique (diagrammes + formules activés, toolbar épurée)

```js
new BuilderEditor({
  mount: el,
  modes: ['markdown'],
  defaultMode: 'markdown',
  markdown: {
    diagrams: true,
    math: true,
    samplesPanel: true,
    toolbarButtons: ['bold', 'italic', 'code', 'codeblock', 'h1', 'h2', 'h3',
                     'link', 'list', 'table', 'math', 'mathblock'],
  },
  onSave: ({ html }) => saveContent(html),
});
```

### Builder limité (blocs texte et image seulement)

```js
new BuilderEditor({
  mount: el,
  blocks: { allow: ['text', 'image'] },
  toolbar: { showSource: false },
});
```

### Builder + sauvegarde JSON via API

```js
new BuilderEditor({
  mount: el,
  modes: ['builder'],
  initialJson: await fetchDocumentJson(),
  onSave: ({ json, html }) => {
    patchDocument({ json, renderedHtml: html });
  },
  toolbar: { showSource: false },
});
```

### Builder complet avec thème personnalisé

```js
new BuilderEditor({
  mount: el,
  theme: {
    primary:    '#10b981',
    'topbar-h': '52px',
    radius:     '8px',
  },
  onSave: ({ json }) => localStorage.setItem('doc', JSON.stringify(json)),
  onChange: (html) => document.getElementById('preview').innerHTML = html,
});
```

---

## API publique (méthodes)

```typescript
editor.getJson()            // → BuilderDocument  (état actuel)
editor.setJson(doc)         // Charger un document
editor.toHtml()             // → string HTML standalone
editor.undo()               // Annuler
editor.redo()               // Rétablir
editor.on('event', fn)      // Écouter les événements internes
editor.off('event', fn)
editor.use(plugin)          // Ajouter un plugin
editor.destroy()            // Démonter l'éditeur
```

## Événements (bus interne)

```js
editor.on('change', (doc) => { /* BuilderDocument */ });
editor.on('history:update', ({ canUndo, canRedo }) => { });
editor.on('render', () => { });
```
