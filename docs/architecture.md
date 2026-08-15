# Architecture — @synapxlab/buildereditor

## Vue d'ensemble

BuilderEditor est un éditeur de pages visuel **zero-dependency** en TypeScript pur.
Architecture orientée composants sans framework, communication via pub/sub interne.

```
┌─────────────────────────────────────────────────────────────────┐
│                       BuilderEditor                              │
│                   (Orchestrateur principal)                      │
│  - Monte tous les sous-systèmes                                  │
│  - Expose l'API publique                                         │
│  - Gère les modes (builder / source / markdown / preview)        │
└───────────────────────────┬─────────────────────────────────────┘
                            │ EventBus (pub/sub)
        ┌───────────────────┼──────────────────┐
        │                   │                  │
        ▼                   ▼                  ▼
┌──────────────┐   ┌────────────────┐  ┌──────────────────┐
│  Core Layer  │   │   UI Layer     │  │  Block Layer     │
│              │   │                │  │                  │
│ Store        │   │ Canvas         │  │ registry.ts      │
│ EventBus     │   │ Sidebar        │  │ TextBlock        │
│ History      │   │ PropertiesPanel│  │ ButtonBlock      │
│ Serializer   │   │ BlockToolbar   │  │ ImageBlock       │
│ DndManager   │   │ SourceEditor   │  │ DividerBlock     │
└──────────────┘   │ MarkdownEditor │  │ SpacerBlock      │
                   └────────────────┘  │ TableBlock       │
                                       └──────────────────┘
                            │
              ┌─────────────┴──────────────┐
              │                            │
              ▼                            ▼
┌─────────────────────┐        ┌───────────────────────┐
│   Plugin System     │        │   Utils               │
│ PluginManager       │        │ nanoid (IDs)           │
│ Plugin interface    │        │ sanitize (sécurité)    │
└─────────────────────┘        └───────────────────────┘
```

---

## Couche Core

### BuilderEditor (`src/core/BuilderEditor.ts`)

Point d'entrée principal. Instancie et connecte tous les sous-systèmes.

**Responsabilités :**
- Créer le DOM racine (`.be-root`)
- Instancier Store, EventBus, History, DndManager, Canvas, Sidebar, etc.
- Gérer les transitions de modes (builder ↔ source ↔ markdown ↔ preview)
- Exposer l'API publique (`getJson`, `setJson`, `toHtml`, `undo`, `redo`, `use`, `on`, `off`, `destroy`)
- Gérer les raccourcis clavier globaux (Ctrl+Z, Ctrl+Y)

**Cycle de vie :**
```
new BuilderEditor(options)
  → crée .be-root dans options.mount
  → instancie tous les composants
  → monte le layout (topbar + sidebar + canvas)
  → enregistre les blocs par défaut
  → charge initialJson si fourni
  → installe les plugins si fournis

editor.destroy()
  → supprime les event listeners
  → vide le DOM
  → nettoie History/Store
```

---

### Store (`src/core/Store.ts`)

**Unique source de vérité** pour l'état du document.

**Structure interne :**
```typescript
{
  doc: BuilderDocument,     // Arbre du document
  selectedId: string | null // ID du nœud sélectionné
}
```

**Opérations disponibles :**
- `addSection(props?)` — Ajoute une section
- `removeSection(id)` — Supprime une section et son contenu
- `addRow(sectionId, props?)` — Ajoute une ligne dans une section
- `removeRow(sectionId, rowId)` — Supprime une ligne
- `addColumn(rowId, props?)` — Ajoute une colonne
- `removeColumn(rowId, colId)` — Supprime une colonne
- `addBlock(columnId, blockDef, props?)` — Ajoute un bloc
- `removeBlock(columnId, blockId)` — Supprime un bloc
- `moveBlock(...)` — Déplace un bloc entre colonnes
- `updateBlock(blockId, props)` — Met à jour les props d'un bloc
- `updatePageStyles(styles)` — Met à jour les styles globaux
- `setSelected(id | null)` — Sélectionne un nœud
- `getSelected()` — Retourne le nœud sélectionné

**Événements émis :** `change` (après mutation), `render` (pour re-render UI), `select`

---

### EventBus (`src/core/EventBus.ts`)

Système pub/sub interne. Basé sur `Map<string, Set<Handler>>`.

```typescript
// API
bus.on('event', handler)    // → retourne unsubscribe()
bus.off('event', handler)
bus.emit('event', payload)
```

**Événements clés :**

| Événement | Émetteur | Écouteurs |
|-----------|----------|-----------|
| `change` | Store | History (snapshot), Canvas (re-render) |
| `render` | Store | Canvas, PropertiesPanel |
| `select` | Store, Canvas | PropertiesPanel, BlockToolbar |
| `history:update` | History | BuilderEditor (topbar buttons) |
| `preview:toggle` | Canvas | BuilderEditor |
| `styles:update` | Sidebar/Settings | Canvas, Serializer |
| `viewport` | Canvas | — |

---

### History (`src/core/History.ts`)

Implémente undo/redo par snapshots JSON du document.

```
past: [...snapshot_n-2, snapshot_n-1]  ← undo
present: (state actuel dans Store)
future: [snapshot_n+1, ...]            ← redo
```

**Règles :**
- Max 50 snapshots dans `past` (FIFO, supprime le plus ancien)
- `isPaused = true` pendant undo/redo pour éviter les boucles
- `history:update` émis après chaque snapshot → active/désactive les boutons

---

### Serializer (`src/core/Serializer.ts`)

Convertit `BuilderDocument` → HTML standalone avec styles inlinés.

**Processus :**
1. Parcourt l'arbre sections → rows → columns → blocks
2. Pour chaque bloc : appelle `blockDef.render(props)` du registre
3. Applique les `pageStyles` (typographie, couleurs) en CSS inline
4. Enveloppe dans un `<html>` complet avec `<style>` globaux
5. Applique les styles de layout (centered/full, maxWidth)

---

### DndManager (`src/core/DndManager.ts`)

Gère le drag & drop avec HTML5 Drag & Drop API.

**Deux types de DnD :**

| Type DataTransfer | Source → Cible | Résultat |
|-------------------|----------------|----------|
| `application/x-be-block-type` | Palette sidebar → zone de drop | Crée un nouveau bloc |
| `application/x-be-block-id` | Bloc canvas → autre zone | Déplace le bloc |

**Drop zones :** Les colonnes sont des zones de drop. La position d'insertion est calculée par la coordonnée Y de la souris relative aux blocs existants.

**CSS classes ajoutées pendant DnD :**
- `.be-dragging` — sur l'élément en cours de drag
- `.be-drop-over` — sur la zone cible valide

---

## Couche UI

### Canvas (`src/ui/Canvas.ts`)

Éditeur visuel principal. Rendu de l'arbre complet du document.

**Responsabilités :**
- Écoute `render` → re-render complet (innerHTML rebuild)
- Injecte les styles de page via CSS custom properties dans `.be-canvas-inner`
- Gère les clics pour la sélection de blocs/sections
- Affiche les DnD drop zones
- Overlay preview (Desktop 1200px / Tablet 768px / Mobile 375px)
- "État vide" (placeholder quand aucun contenu)

**Pattern de rendu :**
```
store.doc.sections.forEach(section → renderSection)
  → section.rows.forEach(row → renderRow)
    → row.columns.forEach(col → renderColumn)
      → col.blocks.forEach(block → renderBlock via registry)
```

---

### Sidebar (`src/ui/Sidebar.ts`)

Panneau gauche à onglets.

**Onglet Blocs :**
- Lit `getAllBlocks()` du registre
- Affiche des tuiles draggable (`draggable="true"`)
- `dragstart` → set DataTransfer `application/x-be-block-type`

**Onglet Layout :**
- Présets de colonnes prédéfinis (1col, 2col égal, 3col, 4col, 1/3+2/3, etc.)
- Clic → `store.addRow()` avec colonnes préconfigurées

**Onglet Settings :**
- Formulaire `PageStyles` (typographie, couleurs globales, layout)
- Modifie `store.doc.pageStyles` → émet `styles:update`

---

### PropertiesPanel (`src/ui/PropertiesPanel.ts`)

Générateur de formulaires dynamique basé sur les `PropertyField[]` de chaque bloc.

**Types de champs supportés :**

| Type | Rendu HTML |
|------|-----------|
| `text` | `<input type="text">` |
| `textarea` | `<textarea>` |
| `number` | `<input type="number">` |
| `range` | `<input type="range">` + valeur affichée |
| `color` | `<input type="color">` |
| `select` | `<select>` avec options |
| `url` | `<input type="url">` |
| `asset` | Bouton "Choisir" → `options.assets.pick()` |
| `html` | `<textarea>` pour HTML brut |

**Flux :**
```
select event (blockId)
  → find block in store
  → get BlockDefinition from registry
  → render PropertyField[] as form
  → on input change → store.updateBlock(id, newProps)
```

---

### SourceEditor (`src/ui/SourceEditor.ts`)

Éditeur de code plein écran (mode Source).

**Fonctionnalités :**
- Coloration syntaxique CSS (pas de librairie externe)
- Toggle de langage : HTML / CSS / Twig
- Rechercher & Remplacer (Find & Replace)
- Numéros de lignes
- Formatage de code

---

### MarkdownEditor (`src/ui/MarkdownEditor.ts`)

Éditeur Markdown avec preview HTML en temps réel.

**Fonctionnalités :**
- Split-view : textarea gauche + preview HTML droite
- Barre d'outils : Gras, Italique, Barré, H1-H3, Code, Listes, Citations, Liens, Images, Tableaux
- Formules mathématiques : inline `$...$` et bloc `$$...$$`
- Diagrammes Mermaid (chargés dynamiquement depuis CDN, thème dark)
- Sync de scroll (les deux panes restent alignés)
- Task lists GFM `- [x] done`
- Panneau gauche de templates Mermaid (22 types de diagrammes)

---

## Couche Blocs

### Block Registry (`src/blocks/registry.ts`)

```typescript
// Interface BlockDefinition
{
  type: string,            // Identifiant unique ('text', 'button', etc.)
  label: string,           // Label affiché dans la palette
  icon: string,            // Emoji ou SVG inline
  defaultProps: object,    // Props par défaut à la création
  properties: PropertyField[], // Formulaire de l'éditeur
  render(props): string,   // HTML généré (pour canvas et export)
}

// API
registerBlock(def: BlockDefinition): void
getBlock(type: string): BlockDefinition | undefined
getAllBlocks(): BlockDefinition[]
```

Tous les blocs sont enregistrés **avant** l'instantiation de BuilderEditor.

### Blocs intégrés

| Type | Fichier | Props clés |
|------|---------|------------|
| `text` | TextBlock.ts | tagType (p/h1-h6/label), html, align, color, size, lineHeight |
| `button` | ButtonBlock.ts | text, url, bgcolor, color, padding, borderRadius, align, fullWidth |
| `image` | ImageBlock.ts | src, alt, width(%), clickable |
| `divider` | DividerBlock.ts | style(solid/dashed/dotted), thickness, color, marginTop, marginBottom |
| `spacer` | SpacerBlock.ts | height(px) |
| `table` | TableBlock.ts | rows, cols, hasHeader, data[][], colspan/rowspan |

---

## Utilitaires

### nanoid (`src/utils/nanoid.ts`)
```typescript
nanoid(size = 10): string
// Génère des IDs aléatoires via crypto.getRandomValues()
// Alphabet : [A-Za-z0-9]
// Utilisé pour tous les IDs de section/row/column/block
```

### sanitize (`src/utils/sanitize.ts`)
```typescript
sanitizeHtml(input: string): string
// Supprime : <script>, <iframe>, <object>, <embed>, <form>, <input>, <button>
// Supprime : attributs on*, href="javascript:*", src="data:*"
// Utilisé OBLIGATOIREMENT avant tout innerHTML de contenu utilisateur

sanitizeText(input: string): string
// Encode les entités HTML (<, >, &, ", ')
```

---

## Styles et Thème

### CSS Custom Properties (scopées à `.be-root`)

```scss
// Couleurs
--be-primary:     #4f46e5   // Actions principales, sélection
--be-danger:      #ef4444   // Suppression, erreurs
--be-bg:          #f8f9fa   // Fond général
--be-surface:     #ffffff   // Cards, panneaux
--be-border:      #e5e7eb   // Bordures
--be-text:        #111827   // Texte principal
--be-text-muted:  #6b7280   // Texte secondaire

// Layout
--be-sidebar-w:   260px     // Largeur de la sidebar
--be-topbar-h:    52px      // Hauteur de la topbar

// Tokens
--be-radius:      6px
--be-shadow:      0 1px 3px rgba(0,0,0,.12), 0 1px 2px rgba(0,0,0,.08)
--be-font:        system-ui, -apple-system, sans-serif
--be-font-mono:   'Courier New', monospace
```

### Surcharge via options

```typescript
new BuilderEditor({
  mount: el,
  theme: {
    'primary': '#7c3aed',
    'bg': '#1a1a2e',
  }
  // Les clés sont les noms sans '--be-'
});
```

---

## Flux de données

### Création d'un bloc (drag from palette)

```
[Sidebar] dragstart → DataTransfer.set('application/x-be-block-type', 'text')
[DndManager] dragover sur Column → affiche drop indicator
[DndManager] drop → store.addBlock(columnId, blockDef, defaultProps)
[Store] addBlock → mutate doc → emit('change') → emit('render')
[History] on('change') → push snapshot
[Canvas] on('render') → re-render DOM
[PropertiesPanel] on('select') → génère formulaire
```

### Modification d'une prop

```
[PropertiesPanel] input event → store.updateBlock(id, { key: value })
[Store] updateBlock → mutate block props → emit('change') → emit('render')
[History] push snapshot
[Canvas] re-render → block.render(newProps) → nouveau HTML
```

### Export HTML

```
editor.toHtml()
  → Serializer.serialize(store.doc, pageStyles)
    → parcourt arbre
    → appelle blockDef.render(props) pour chaque bloc
    → wrap dans <html> complet avec styles inline
    → retourne string HTML
```

---

## Sécurité

1. **Sanitisation HTML** : Tout contenu HTML utilisateur passe par `sanitizeHtml()` avant injection
2. **IDs cryptographiques** : `nanoid()` utilise `crypto.getRandomValues()`, pas `Math.random()`
3. **Pas d'`eval()`** ni de `Function()` dans le codebase
4. **CSS scoped** : tous les styles sont sous `.be-root`, pas de pollution globale
5. **DnD sécurisé** : les types DataTransfer sont préfixés `application/x-be-*` pour éviter les conflits

---

## Extension du système

### Ajouter un bloc personnalisé

```typescript
import { registerBlock } from '@synapxlab/buildereditor/blocks/registry';

registerBlock({
  type: 'video',
  label: 'Vidéo YouTube',
  icon: '▶',
  defaultProps: { videoId: '', autoplay: false },
  properties: [
    { key: 'videoId', label: 'ID YouTube', type: 'text' },
    { key: 'autoplay', label: 'Autoplay', type: 'select', options: [
      { value: 'false', label: 'Non' },
      { value: 'true', label: 'Oui' },
    ]},
  ],
  render(props) {
    return `<iframe src="https://www.youtube.com/embed/${props.videoId}?autoplay=${props.autoplay ? 1 : 0}"
      width="100%" height="315" frameborder="0" allowfullscreen></iframe>`;
  },
});
```

### Ajouter un plugin

```typescript
const AutoSavePlugin = {
  name: 'auto-save',
  install(builder) {
    const unsub = builder.on('change', (doc) => {
      localStorage.setItem('be:autosave', JSON.stringify(doc));
    });
    // Note: unsub() pour arrêter l'écoute
  }
};

editor.use(AutoSavePlugin);
```

### Intégration médiathèque

```typescript
new BuilderEditor({
  mount: el,
  assets: {
    async pick() {
      // Ouvrir votre modal médiathèque
      const asset = await openMediaLibraryModal();
      return { url: asset.url, alt: asset.alt };
    }
  }
});
```

---

## Tests

- Framework : **Vitest** + **jsdom** (émule le DOM)
- Lancer : `npm test`
- Pattern : `**/*.test.ts` ou `**/*.spec.ts`
- Pas d'accès aux APIs browser natives dans les tests (jsdom les émule)

---

## Build

- **Dev** : `npm run dev` → Vite dev server sur port 5173 (host 0.0.0.0)
- **Prod** : `npm run build` → bundle dans `httpdocs/dist/`
- **Config Vite** : `vite.config.ts` (root: ".", server.host: "0.0.0.0")
- **tsconfig** : strict, ES2020, moduleResolution bundler, noEmit true

---

## Points d'attention

- **Pas de framework** : ne pas introduire React/Vue. Le pattern est composant TypeScript vanilla.
- **Mutations Store** : toujours via les méthodes du Store, jamais directement sur `store.doc`
- **EventBus** : ne pas appeler `emit('change')` pendant un handler de `change` (boucle infinie)
- **Mermaid** : chargé depuis CDN — ne pas bundler, laisser le chargement dynamique
- **History.isPaused** : toujours vérifier avant d'émettre des events dans undo/redo
- **`httpdocs/dist/`** : répertoire de build (non `dist/`) — configurable dans vite.config.ts
