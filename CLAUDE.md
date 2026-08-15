# CLAUDE.md — @synapxlab/buildereditor

## Présentation du projet

Visual page builder **zero-dependency** écrit en TypeScript + SCSS pur.
Pas de framework frontend (pas de React/Vue). Manipulation directe du DOM.
Conçu comme librairie NPM installable ET comme application standalone.

- **Repo :** `git@github.com:synapxLab/buildereditor.git`
- **Version :** 1.0.0
- **Licence :** MIT
- **Node :** >= 14.0.0

---

## Stack technique

| Outil | Rôle |
|-------|------|
| TypeScript (strict) | Langage principal |
| SCSS | Styles |
| Vite 7.3.1 | Build + dev server |
| Vitest 3.2.4 | Tests unitaires |
| jsdom 27.0.1 | DOM pour les tests |

**Aucune dépendance runtime externe.** Tout est self-contained.

---

## Commandes essentielles

```bash
npm run dev          # Dev server → http://localhost:5173
npm run build        # Build → httpdocs/dist/
npm run test         # Tests unitaires (vitest run)
npm run test:watch   # Tests en mode watch
npm run preview      # Preview du build
```

---

## Structure des répertoires

```
src/
├── main.ts              # Entry point (monte l'éditeur sur #app)
├── types.ts             # Tous les types TypeScript
├── layout.ts            # Utilitaires HTML layout
├── core/                # Moteur central
│   ├── BuilderEditor.ts # Orchestrateur principal + API publique
│   ├── Store.ts         # État du document (sections/rows/columns/blocks)
│   ├── EventBus.ts      # Pub/Sub interne
│   ├── History.ts       # Undo/Redo (50 snapshots max)
│   ├── Serializer.ts    # JSON → HTML standalone (styles inlinés)
│   └── DndManager.ts    # Drag & Drop (sidebar→canvas + réordonnancement)
├── blocks/              # Blocs disponibles
│   ├── registry.ts      # Registre des blocs (Map<type, definition>)
│   ├── TextBlock.ts     # Texte riche (p, h1-h6, label)
│   ├── ButtonBlock.ts   # CTA button
│   ├── ImageBlock.ts    # Image responsive
│   ├── DividerBlock.ts  # Séparateur horizontal
│   ├── SpacerBlock.ts   # Espaceur vertical
│   └── TableBlock.ts    # Tableau avec merge/split de cellules
├── ui/                  # Composants UI
│   ├── Canvas.ts        # Éditeur visuel principal
│   ├── Sidebar.ts       # Sidebar gauche (Blocs | Layout | Settings)
│   ├── PropertiesPanel.ts # Panneau propriétés du bloc sélectionné
│   ├── BlockToolbar.ts  # Barre d'outils inline du bloc
│   ├── SourceEditor.ts  # Éditeur code HTML/CSS/Twig
│   └── MarkdownEditor.ts# Éditeur Markdown split-view + Mermaid
├── plugins/
│   └── PluginManager.ts # Gestion plugins (install, déduplique)
├── utils/
│   ├── nanoid.ts        # Génération IDs (crypto.getRandomValues)
│   └── sanitize.ts      # Sanitisation HTML (supprime script/iframe/etc.)
└── styles/
    ├── main.scss         # Import global
    ├── _variables.scss   # Variables CSS --be-* + tokens de design
    └── _editor.scss      # Styles composants UI
```

**Build output :** `httpdocs/dist/`
**Dev entry point HTML :** `index.html`

---

## Modèle de données (Document JSON)

```
BuilderDocument
├── version: 1
├── sections: Section[]
│   └── id, props{ padding, background }, rows[]
│       └── id, props{ gap, background, padding }, columns[]
│           └── id, props{ width(%), padding, verticalAlign }, blocks[]
│               └── id, type, props{}
└── pageStyles?: PageStyles (typographie, layout, couleurs globales)
```

**Grille :** 12 colonnes (flex, largeurs proportionnelles en %).

---

## API publique (BuilderEditor)

```typescript
new BuilderEditor(options: BuilderOptions)

// Options
{
  mount: HTMLElement,           // Requis - élément #app
  initialJson?: BuilderDocument,
  theme?: Record<string, string>, // Surcharge variables CSS --be-*
  assets?: { pick: () => Promise<{ url, alt? }> }, // Media library
  plugins?: Plugin[],
}

// Méthodes
editor.getJson(): BuilderDocument      // Export JSON
editor.setJson(doc): void              // Import JSON
editor.toHtml(): string                // Export HTML standalone (styles inline)
editor.undo() / editor.redo(): void
editor.use(plugin): this
editor.on(event, handler): unsubscribe
editor.off(event, handler): void
editor.destroy(): void
```

---

## Événements système

| Événement | Quand |
|-----------|-------|
| `change` | Document modifié → sauvegarder |
| `render` | Re-render nécessaire |
| `select` | Bloc/section sélectionné(e) |
| `history:update` | Undo/Redo state change |
| `preview:toggle` | Preview overlay toggle |
| `styles:update` | Styles page modifiés |
| `viewport` | Changement viewport preview |

---

## Modes de l'éditeur

| Mode | Description |
|------|-------------|
| **Builder** | WYSIWYG visuel (défaut) |
| **Source** | Éditeur code HTML/CSS/Twig plein écran |
| **Markdown** | Split-view Markdown + preview + Mermaid |
| **Preview** | Overlay responsive Desktop/Tablette/Mobile |

---

## Variables CSS (thème `--be-*`)

Toutes les variables sont scopées à `.be-root`. Préfixe : `--be-`

```scss
--be-primary: #4f46e5
--be-danger: #ef4444
--be-bg: #f8f9fa
--be-surface: #ffffff
--be-border: #e5e7eb
--be-text: #111827
--be-text-muted: #6b7280
--be-sidebar-w: 260px
--be-topbar-h: 52px
--be-radius: 6px
--be-font: system-ui, -apple-system, sans-serif
--be-font-mono: 'Courier New', monospace
```

---

## Système de blocs personnalisés

```typescript
import { registerBlock } from './src/blocks/registry';

registerBlock({
  type: 'my-block',
  label: 'Mon Bloc',
  icon: '★',
  defaultProps: { text: 'Hello' },
  properties: [
    { key: 'text', label: 'Texte', type: 'text' },
    { key: 'color', label: 'Couleur', type: 'color' },
  ],
  render(props) {
    return `<div style="color:${props.color}">${props.text}</div>`;
  },
});
```

Types de champs disponibles : `text | textarea | number | range | color | select | url | asset | html`

---

## Système de plugins

```typescript
interface Plugin {
  name: string;
  install(builder: BuilderEditor): void;
}

const MyPlugin: Plugin = {
  name: 'my-plugin',
  install(builder) {
    builder.on('change', (doc) => { /* ... */ });
  }
};

editor.use(MyPlugin);
```

---

## Notes importantes pour le développement

- **Aucun framework** — tout est vanilla TypeScript + DOM APIs
- **Pas de `document.write`** ni manipulation globale du DOM en dehors de `.be-root`
- **IDs** toujours générés par `nanoid()` (src/utils/nanoid.ts)
- **HTML user content** toujours passé par `sanitizeHtml()` avant injection
- **History** : max 50 snapshots — ne pas bypasser `store.beginBatch()` pour les opérations groupées
- **DnD** : deux types d'events — `application/x-be-block-type` (palette) et `application/x-be-block-id` (réordonnancement)
- **Tests** : utiliser jsdom, pas de browser API native dans les tests
- **Build** : la sortie va dans `httpdocs/dist/` (pas `dist/`)
- **Mermaid** : chargé dynamiquement depuis CDN, ne pas bundler

---

## Documentation

- `README.md` — documentation complète utilisateur
- `docs/architecture.md` — architecture technique détaillée
- `src/types.ts` — référence des types TypeScript
