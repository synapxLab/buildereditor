# @synapxlab/buildereditor

A zero-dependency visual page builder with drag-and-drop, a source code editor (HTML/CSS/Twig) and a Markdown split-view editor — all in TypeScript + SCSS.

[![npm](https://img.shields.io/npm/v/@synapxlab/buildereditor)](https://www.npmjs.com/package/@synapxlab/buildereditor)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

---

## Table of Contents

- [Installation](#installation)
- [Quick Start](#quick-start)
- [Options](#options)
- [Public API](#public-api)
- [Events](#events)
- [Document Model](#document-model)
- [Built-in Blocks](#built-in-blocks)
- [Custom Blocks](#custom-blocks)
- [Plugin System](#plugin-system)
- [Theme Customization](#theme-customization)
- [Asset Picker](#asset-picker)
- [Page Styles Reference](#page-styles-reference)
- [Editor Modes](#editor-modes)

---

## Installation

```bash
npm install @synapxlab/buildereditor
```

Import the stylesheet alongside the JS entry point:

```ts
import { BuilderEditor } from '@synapxlab/buildereditor';
import '@synapxlab/buildereditor/src/styles/main.scss';
```

> **Note:** The package ships SCSS sources. Your bundler (Vite, webpack…) needs a SCSS preprocessor (`sass`).

---

## Quick Start

```html
<!-- index.html -->
<div id="editor"></div>
```

```ts
import { BuilderEditor } from '@synapxlab/buildereditor';
import '@synapxlab/buildereditor/src/styles/main.scss';

const editor = new BuilderEditor({
  mount: document.getElementById('editor')!,
});
```

The editor mounts itself inside the provided element and fills the available space.

---

## Options

All options are passed to the `BuilderEditor` constructor.

```ts
interface BuilderOptions {
  /** Required — DOM element to mount the editor into */
  mount: HTMLElement;

  /** Pre-load an existing document */
  initialJson?: BuilderDocument;

  /** Override CSS custom properties (see Theme Customization) */
  theme?: Record<string, string>;

  /** Asset picker integration (see Asset Picker) */
  assets?: AssetConfig;

  /** Extra plugins to install at startup */
  plugins?: Plugin[];
}
```

### Example with all options

```ts
const editor = new BuilderEditor({
  mount: document.getElementById('editor')!,

  initialJson: savedDocument,

  theme: {
    'topbar-bg': '#1a1a2e',
    'accent':    '#7c3aed',
  },

  assets: {
    pick: () => myMediaLibrary.open(), // returns Promise<{ url, alt? }>
  },

  plugins: [myAnalyticsPlugin],
});
```

---

## Public API

### `getJson(): BuilderDocument`

Returns the current document as a serializable JSON object.

```ts
const doc = editor.getJson();
localStorage.setItem('page', JSON.stringify(doc));
```

### `setJson(doc: BuilderDocument): void`

Replaces the current document.

```ts
const saved = JSON.parse(localStorage.getItem('page')!);
editor.setJson(saved);
```

### `toHtml(): string`

Renders the full document as a standalone HTML string (includes inline `<style>` block with page styles).

```ts
const html = editor.toHtml();
fetch('/api/save', { method: 'POST', body: html });
```

### `undo() / redo()`

Navigate through the history stack. Keyboard shortcuts `Ctrl+Z` / `Ctrl+Y` are also active inside the editor.

```ts
editor.undo();
editor.redo();
```

### `use(plugin): this`

Install a plugin after initialization. Returns `this` for chaining.

```ts
editor.use(pluginA).use(pluginB);
```

### `on(event, handler): () => void`

Subscribe to an internal event. Returns an unsubscribe function.

```ts
const off = editor.on('document:change', (doc) => {
  console.log('Document changed', doc);
});

// later
off();
```

### `off(event, handler): void`

Unsubscribe a specific handler.

### `destroy(): void`

Unmounts the editor from the DOM and clears all event listeners.

```ts
editor.destroy();
```

---

## Events

Subscribe via `editor.on(event, handler)`.

| Event              | Payload                          | Description                              |
|--------------------|----------------------------------|------------------------------------------|
| `document:change`  | `BuilderDocument`                | Fired on every document mutation         |
| `block:select`     | `SelectedNode`                   | A block / row / column / section selected|
| `block:deselect`   | `void`                           | Selection cleared                        |
| `history:update`   | `{ canUndo: boolean, canRedo: boolean }` | Undo/redo stack changed          |
| `preview:toggle`   | `void`                           | Preview overlay toggled                  |

---

## Document Model

The document is a plain JSON tree: **Document → Sections → Rows → Columns → Blocks**.

```ts
interface BuilderDocument {
  version: number;
  sections: Section[];
  pageStyles?: Partial<PageStyles>;
}

interface Section {
  id: string;
  props: { padding?: string; background?: string };
  rows: Row[];
}

interface Row {
  id: string;
  props: { gap?: number; background?: string; padding?: string };
  columns: Column[];
}

interface Column {
  id: string;
  props: { width?: number; padding?: string; verticalAlign?: 'top' | 'middle' | 'bottom' };
  blocks: Block[];
}

interface Block {
  id: string;
  type: string;                     // matches a registered BlockDefinition
  props: Record<string, unknown>;
}
```

### Minimal document

```json
{
  "version": 1,
  "sections": [
    {
      "id": "s1",
      "props": {},
      "rows": [
        {
          "id": "r1",
          "props": { "gap": 16 },
          "columns": [
            {
              "id": "c1",
              "props": { "width": 100 },
              "blocks": [
                {
                  "id": "b1",
                  "type": "text",
                  "props": { "tagType": "h1", "html": "Hello world" }
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

---

## Built-in Blocks

| Type      | Description                                   | Key props                                         |
|-----------|-----------------------------------------------|---------------------------------------------------|
| `text`    | Rich text (heading, paragraph, label)         | `tagType`, `html`, `align`, `padding`             |
| `button`  | Call-to-action button                         | `label`, `href`, `target`, `align`, `variant`     |
| `image`   | Responsive image                              | `src`, `alt`, `width`, `align`, `borderRadius`    |
| `divider` | Horizontal rule                               | `color`, `thickness`, `style`, `margin`           |
| `spacer`  | Empty vertical spacer                         | `height`                                          |
| `table`   | Data table with cell merging & split          | `rows`, `cols`, inline cell props                 |

### `text` — `tagType` values

| Value   | Rendered as          |
|---------|----------------------|
| `p`     | `<p>`                |
| `h1`–`h6` | `<h1>`–`<h6>`    |
| `label` | `<span data-tag="label">` styled as label |

---

## Custom Blocks

Implement `BlockDefinition` and register it before (or after) instantiating the editor.

```ts
import { registerBlock } from '@synapxlab/buildereditor';
import type { BlockDefinition, Block, RenderContext } from '@synapxlab/buildereditor';

const VideoBlock: BlockDefinition = {
  type: 'video',
  label: 'Video',
  icon: '▶',

  defaultProps: {
    src: '',
    autoplay: false,
  },

  propertiesSchema: [
    { key: 'src',      label: 'URL',      type: 'url' },
    { key: 'autoplay', label: 'Autoplay', type: 'select',
      options: [{ label: 'No', value: 'false' }, { label: 'Yes', value: 'true' }] },
  ],

  render(block: Block, ctx: RenderContext): HTMLElement {
    const wrap = document.createElement('div');
    const video = document.createElement('video');
    video.src = block.props.src as string;
    video.controls = true;
    video.autoplay = block.props.autoplay === 'true';
    wrap.appendChild(video);
    return wrap;
  },
};

registerBlock(VideoBlock);

const editor = new BuilderEditor({ mount: el });
```

### Property field types

| `type`     | UI control                       |
|------------|----------------------------------|
| `text`     | `<input type="text">`            |
| `textarea` | `<textarea>`                     |
| `html`     | Inline contenteditable           |
| `color`    | `<input type="color">`           |
| `number`   | `<input type="number">`          |
| `range`    | `<input type="range">`           |
| `select`   | `<select>` with `options`        |
| `url`      | `<input type="url">`             |
| `asset`    | Button → opens `assets.pick()`   |

---

## Plugin System

A plugin is a plain object with a `name` and an `install` method that receives the `BuilderEditor` instance.

```ts
import type { Plugin } from '@synapxlab/buildereditor';

const AutoSavePlugin: Plugin = {
  name: 'auto-save',
  install(builder) {
    builder.on('document:change', (doc) => {
      localStorage.setItem('autosave', JSON.stringify(doc));
    });
  },
};

// via options
const editor = new BuilderEditor({
  mount: el,
  plugins: [AutoSavePlugin],
});

// or after construction
editor.use(AutoSavePlugin);
```

---

## Theme Customization

Pass a `theme` record to override CSS custom properties. All keys are prefixed with `--be-`.

```ts
const editor = new BuilderEditor({
  mount: el,
  theme: {
    'topbar-bg':      '#0f172a',
    'topbar-color':   '#f1f5f9',
    'sidebar-bg':     '#1e293b',
    'accent':         '#6366f1',
    'canvas-bg':      '#f8fafc',
    'border':         '#334155',
  },
});
```

See `src/styles/_variables.scss` for the full list of available tokens.

---

## Asset Picker

Provide a `pick` function that opens your media library and resolves with a `{ url, alt? }` object. It is called when the user clicks an image block or an `asset`-type property field.

```ts
const editor = new BuilderEditor({
  mount: el,
  assets: {
    pick: () =>
      new Promise((resolve) => {
        // open your media library UI
        myLibrary.open((file) => resolve({ url: file.publicUrl, alt: file.name }));
      }),
  },
});
```

---

## Page Styles Reference

Page-wide typography and layout settings are stored in `BuilderDocument.pageStyles` and are exposed in the **Paramètres** sidebar tab.

| Key              | Default                               | Description                     |
|------------------|---------------------------------------|---------------------------------|
| `layout`         | `'centered'`                          | `'centered'` or `'full'`        |
| `maxWidth`       | `1200`                                | Max content width in px         |
| `background`     | `'#ffffff'`                           | Page background color           |
| `fontFamily`     | `'system-ui, -apple-system, sans-serif'` | Global font stack            |
| `pSize`          | `16`                                  | Paragraph font size (px)        |
| `pColor`         | `'#374151'`                           | Paragraph color                 |
| `pLineHeight`    | `1.6`                                 | Paragraph line-height           |
| `h1Size`–`h3Size`| `40` / `32` / `24`                   | Heading sizes (px)              |
| `h1Color`–`h3Color` | `'#111827'`                        | Heading colors                  |
| `h1Weight`–`h3Weight` | `700` / `700` / `600`           | Heading font weights            |
| `linkColor`      | `'#4f46e5'`                           | Anchor color                    |
| `linkDecoration` | `'underline'`                         | Anchor text-decoration          |
| `labelSize`      | `14`                                  | Label font size (px)            |
| `labelColor`     | `'#374151'`                           | Label color                     |
| `labelWeight`    | `500`                                 | Label font weight               |

---

## Editor Modes

The editor has four modes, all accessible from the top bar.

| Mode          | Button      | What is shown                                    |
|---------------|-------------|--------------------------------------------------|
| **Builder**   | *(default)* | Sidebar + drag-and-drop canvas                   |
| **Source**    | `</> Code source` | Syntax-highlighted editor (HTML / CSS / Twig) with find & replace, formatter, tag validation |
| **Markdown**  | `Markdown`  | Split view — raw Markdown (left) + live HTML preview (right) |
| **Preview**   | `Aperçu`    | Iframe overlay with Desktop / Tablet / Mobile breakpoints |

> The **Code source** and **Aperçu** buttons are automatically disabled while the **Markdown** editor is active.

### Markdown toolbar shortcuts

| Button | Action              | Keyboard    |
|--------|---------------------|-------------|
| **B**  | Bold                | `Ctrl+B`    |
| *I*    | Italic              | `Ctrl+I`    |
| ~~S~~  | Strikethrough       | —           |
| H1–H3  | Heading prefix      | —           |
| `` ` ``| Inline code         | —           |
| ` ``` `| Code block          | —           |
| —      | Horizontal rule     | —           |
| 🔗    | Insert link         | `Ctrl+K`    |
| •      | Unordered list      | —           |
| 1.     | Ordered list        | —           |
| >      | Blockquote          | —           |
| `[ ]`  | Task list item      | —           |
| 🖼     | Insert image        | —           |
| ⊞      | Insert table        | —           |
| Sync   | Toggle scroll sync  | —           |

### Mermaid diagrams

The Markdown editor supports [Mermaid](https://mermaid.js.org/) diagram rendering. Use a fenced code block with the `mermaid` language identifier:

````markdown
```mermaid
flowchart TD
    A([Start]) --> B{Decision?}
    B -->|Yes| C[Action]
    B -->|No| D([End])
```
````

The Mermaid library is loaded **on demand** from the CDN (`mermaid@11`) the first time a diagram is rendered — no extra install required. Diagrams are rendered live in the preview pane with a dark theme.

#### Diagram samples panel

A **Diagrams** panel on the left side of the editor lists all supported diagram types. Clicking any entry inserts a ready-to-use template into the editor.

---

#### Flowchart

```mermaid
flowchart TD
    A([Start]) --> B{Decision?}
    B -->|Yes| C[Action]
    B -->|No| D([End])
```

---

#### Class

```mermaid
classDiagram
    Animal <|-- Dog
    Animal <|-- Cat
    Animal : +String name
    Animal : +makeSound() void
    Dog : +fetch() void
    Cat : +purr() void
```

---

#### Sequence

```mermaid
sequenceDiagram
    actor User
    User->>Server: GET /api/data
    Server-->>DB: SELECT *
    DB-->>Server: rows
    Server-->>User: 200 OK
```

---

#### Entity Relationship

```mermaid
erDiagram
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--|{ LINE-ITEM : contains
    CUSTOMER {
        string name
        string email
    }
    ORDER {
        int id
        date created
    }
```

---

#### State

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Active : start
    Active --> Paused : pause
    Paused --> Active : resume
    Active --> [*] : finish
```

---

#### Mindmap

```mermaid
mindmap
  root((Project))
    Frontend
      React
      CSS
    Backend
      Node
      Database
    DevOps
      CI/CD
      Docker
```

---

#### Architecture

```mermaid
architecture-beta
    group api(cloud)[API]
        service db(database)[Database] in api
        service server(server)[App Server] in api
        service cache(disk)[Cache] in api
    db:L -- R:server
    server:T -- B:cache
```

---

#### Block

```mermaid
block-beta
    columns 3
    A["Input"] B["Process"] C["Output"]
    space D["Log"] space
    A --> B
    B --> C
    B --> D
```

---

#### C4

```mermaid
C4Context
    title System Context
    Person(user, "User", "End user")
    System(app, "Application", "Main system")
    System_Ext(ext, "External API", "Third-party")
    Rel(user, app, "Uses")
    Rel(app, ext, "Calls")
```

---

#### Gantt

```mermaid
gantt
    title Project Timeline
    dateFormat YYYY-MM-DD
    section Phase 1
    Design     :a1, 2024-01-01, 7d
    Dev        :a2, after a1, 14d
    section Phase 2
    Testing    :2024-01-25, 7d
    Deploy     :2024-02-01, 3d
```

---

#### Git

```mermaid
gitGraph
    commit id: "init"
    branch feature
    checkout feature
    commit id: "feat: login"
    commit id: "feat: logout"
    checkout main
    merge feature
    commit id: "v1.0"
```

---

#### Kanban

```mermaid
kanban
    todo[To Do]
        t1[Design mockups]
        t2[Write specs]
    doing[In Progress]
        t3[Implement auth]
    done[Done]
        t4[Setup project]
```

---

#### Packet

```mermaid
packet-beta
    0-7: "Source Port"
    8-15: "Dest Port"
    16-31: "Sequence Number"
    32-63: "Acknowledgment Number"
    64-67: "Data Offset"
    68-71: "Reserved"
```

---

#### Pie

```mermaid
pie title Browser Market Share
    "Chrome"  : 65
    "Safari"  : 19
    "Firefox" : 4
    "Edge"    : 4
    "Other"   : 8
```

---

#### Quadrant

```mermaid
quadrantChart
    title Feature Priority Matrix
    x-axis Low Effort --> High Effort
    y-axis Low Impact --> High Impact
    Auth: [0.25, 0.80]
    Search: [0.60, 0.90]
    Dark mode: [0.15, 0.40]
    Export: [0.70, 0.55]
    Notifications: [0.50, 0.70]
```

---

#### Radar

```mermaid
radar-beta
    title Team Skills Assessment
    axis Speed, Quality, Cost, Delivery, Innovation
    "Team A": [85, 90, 60, 75, 80]
    "Team B": [70, 75, 85, 88, 65]
```

---

#### Requirement

```mermaid
requirementDiagram
    requirement perf_req {
        id: 1
        text: Response time under 200ms
        risk: high
        verifymethod: test
    }
    element api_service {
        type: service
    }
    api_service - satisfies -> perf_req
```

---

#### Sankey

```mermaid
sankey-beta
    Revenue,Product A,400
    Revenue,Product B,300
    Revenue,Product C,200
    Product A,EU,250
    Product A,US,150
    Product B,EU,180
    Product B,US,120
```

---

#### Timeline

```mermaid
timeline
    title Product History
    2021 : v1.0 Public launch
         : v1.1 Bug fixes
    2022 : v2.0 Major redesign
         : v2.1 Performance
    2023 : v3.0 New features
    2024 : v4.0 Full rewrite
```

---

#### Treemap

```mermaid
treemap-beta
    title Company Budget
    "Engineering": 500
    "Marketing": 200
    "Sales": 150
    "Operations": 100
    "HR": 50
```

---

#### User Journey

```mermaid
journey
    title User Onboarding
    section Discovery
        Visit site: 5: User
        Read docs: 4: User
    section Registration
        Sign up: 3: User
        Verify email: 2: User
    section First Use
        Create project: 5: User
        Invite team: 4: User
```

---

#### XY Chart

```mermaid
xychart-beta
    title "Monthly Revenue ($K)"
    x-axis [Jan, Feb, Mar, Apr, May, Jun]
    y-axis "Revenue" 0 --> 120
    bar [40, 55, 70, 65, 80, 95]
    line [35, 50, 65, 60, 75, 90]
```

### Scroll sync

The **Sync** button (enabled by default) keeps both panes scrolled to the same relative position. Scrolling either the Markdown textarea or the HTML preview will mirror the position on the other side.

Click **Sync** to toggle it off — each pane then scrolls independently.

### Task lists (GFM)

Task list syntax follows the [GitHub Flavored Markdown spec](https://github.github.com/gfm/#task-list-items-extension-):

```markdown
- [ ] Unchecked task
- [x] Checked task
- [X] Also accepted (case-insensitive)
```

Renders as native `<input type="checkbox" disabled>` elements in the preview. Checkboxes are non-interactive (read-only) as the source of truth stays in the Markdown text.

---

## License

MIT © [SynapxLab](https://github.com/synapxlab)
