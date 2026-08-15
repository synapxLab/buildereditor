// ─── Page styles ─────────────────────────────────────────────────────────────

export interface PageStyles {
  // Layout
  layout: 'centered' | 'full';
  maxWidth: number;        // px, actif quand layout === 'centered'
  background: string;

  // Police globale
  fontFamily: string;

  // Paragraphe
  pSize: number;
  pColor: string;
  pLineHeight: number;

  // Titres
  h1Size: number; h1Color: string; h1Weight: number;
  h2Size: number; h2Color: string; h2Weight: number;
  h3Size: number; h3Color: string; h3Weight: number;

  // Liens
  linkColor: string;
  linkDecoration: string;

  // Labels
  labelSize: number;
  labelColor: string;
  labelWeight: number;
}

export const DEFAULT_PAGE_STYLES: PageStyles = {
  layout: 'centered',
  maxWidth: 1200,
  background: '#ffffff',
  fontFamily: 'system-ui, -apple-system, sans-serif',
  pSize: 16, pColor: '#374151', pLineHeight: 1.6,
  h1Size: 40, h1Color: '#111827', h1Weight: 700,
  h2Size: 32, h2Color: '#111827', h2Weight: 700,
  h3Size: 24, h3Color: '#111827', h3Weight: 600,
  linkColor: '#4f46e5', linkDecoration: 'underline',
  labelSize: 14, labelColor: '#374151', labelWeight: 500,
};

// ─── Document model ──────────────────────────────────────────────────────────

export interface BuilderDocument {
  version: number;
  sections: Section[];
  pageStyles?: Partial<PageStyles>;
  /** CSS personnalisé appliqué à toute la page/canvas */
  customCss?: string;
}

export interface Section {
  id: string;
  props: SectionProps;
  rows: Row[];
}

export interface SectionProps {
  padding?: string;
  background?: string;
  [key: string]: unknown;
}

export interface Row {
  id: string;
  props: RowProps;
  columns: Column[];
}

export interface RowProps {
  gap?: number;
  background?: string;
  padding?: string;
  [key: string]: unknown;
}

export interface Column {
  id: string;
  props: ColumnProps;
  blocks: Block[];
}

export interface ColumnProps {
  width?: number;
  padding?: string;
  verticalAlign?: 'top' | 'middle' | 'bottom';
  [key: string]: unknown;
}

export interface Block {
  id: string;
  type: string;
  props: Record<string, unknown>;
}

// ─── Selection ────────────────────────────────────────────────────────────────

export type NodeType = 'section' | 'row' | 'column' | 'block';

export interface SelectedNode {
  type: NodeType;
  id: string;
  sectionId?: string;
  rowId?: string;
  columnId?: string;
}

// ─── Block definition ─────────────────────────────────────────────────────────

export interface BlockDefinition {
  type: string;
  label: string;
  icon: string;
  defaultProps: Record<string, unknown>;
  render(block: Block, ctx: RenderContext): HTMLElement;
  propertiesSchema: PropertyField[];
}

export interface RenderContext {
  editable: boolean;
  assets?: AssetConfig;
  onUpdate?: (props: Record<string, unknown>) => void;
  /** Permet à un bloc d'afficher des propriétés enfant dans la sidebar */
  onSubSelect?: (
    title: string,
    schema: PropertyField[],
    values: Record<string, unknown>,
    onUpdate: (key: string, value: unknown) => void,
  ) => void;
}

// ─── Properties panel ─────────────────────────────────────────────────────────

export type PropertyFieldType =
  | 'text'
  | 'textarea'
  | 'color'
  | 'number'
  | 'select'
  | 'url'
  | 'range'
  | 'asset'
  | 'html';

export interface PropertyField {
  key: string;
  label: string;
  type: PropertyFieldType;
  options?: { label: string; value: string }[];
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  unit?: string;
}

// ─── Plugin ───────────────────────────────────────────────────────────────────

export interface Plugin {
  name: string;
  install(builder: unknown): void;
}

// ─── Assets ───────────────────────────────────────────────────────────────────

export interface AssetConfig {
  pick: () => Promise<{ url: string; alt?: string }>;
}

// ─── Blocks config ────────────────────────────────────────────────────────────

export interface BlocksConfig {
  /**
   * Liste blanche : seuls ces types de blocs apparaissent dans la palette.
   * L'ordre de la liste est respecté.
   * Ex : ['text', 'image', 'button']
   */
  allow?: string[];
  /**
   * Liste noire : masquer ces types de blocs.
   * Ignoré si `allow` est défini.
   */
  deny?: string[];
}

// ─── Markdown config ──────────────────────────────────────────────────────────

/** Identifiants des boutons de la toolbar Markdown */
export type MarkdownToolbarButton =
  | 'bold' | 'italic' | 'strike'
  | 'h1' | 'h2' | 'h3'
  | 'code' | 'codeblock'
  | 'hr' | 'link'
  | 'list' | 'orderedList' | 'quote' | 'task'
  | 'image' | 'table'
  | 'math' | 'mathblock';

export interface MarkdownConfig {
  /** Rendu des diagrammes Mermaid dans l'aperçu. Défaut : true */
  diagrams?: boolean;
  /** Rendu des formules KaTeX dans l'aperçu. Défaut : true */
  math?: boolean;
  /** Panneau latéral des exemples (diagrammes/formules). Défaut : true */
  samplesPanel?: boolean;
  /** Synchronisation scroll éditeur↔aperçu activée par défaut. Défaut : true */
  scrollSync?: boolean;
  /**
   * Boutons à afficher dans la toolbar.
   * Si absent ou vide → tous les boutons sont affichés.
   */
  toolbarButtons?: MarkdownToolbarButton[];
}

// ─── Editor modes ─────────────────────────────────────────────────────────────

export type EditorMode = 'builder' | 'markdown' | 'wysiwyg';

// ─── Builder options ──────────────────────────────────────────────────────────

export interface BuilderOptions {
  /** Élément DOM dans lequel monter l'éditeur */
  mount: HTMLElement;
  assets?: AssetConfig;
  initialJson?: BuilderDocument;
  theme?: Record<string, string>;
  plugins?: Plugin[];

  // ── Configuration API ──────────────────────────────────────────────────────

  /**
   * Modes éditeur disponibles dans la topbar.
   * Défaut : ['builder', 'markdown', 'wysiwyg'] (tous).
   * Si un seul mode → le sélecteur de mode est masqué automatiquement.
   */
  modes?: EditorMode[];

  /**
   * Mode actif au démarrage.
   * Défaut : premier mode disponible dans `modes` (ou 'builder').
   * Si `replaceTextarea` est fourni et `defaultMode` non spécifié → 'wysiwyg'.
   */
  defaultMode?: EditorMode;

  /**
   * Remplace un <textarea> existant (sélecteur CSS ou référence directe).
   * L'éditeur lit la valeur initiale du textarea et la synchronise à chaque
   * modification, pour une intégration transparente dans les formulaires HTML
   * (WordPress, PrestaShop, etc.).
   */
  replaceTextarea?: HTMLTextAreaElement | string;

  /**
   * Rend les toolbars toujours visibles sans hover/focus.
   * Utile dans les interfaces CMS où les outils doivent être accessibles en permanence.
   */
  permanentToolbar?: boolean;

  /**
   * Appelé au clic sur "Sauvegarder" (remplace le téléchargement JSON par défaut).
   * Reçoit le JSON du document et le HTML généré.
   */
  onSave?: (data: { json: BuilderDocument; html: string; css: string }) => void;

  /**
   * Appelé à chaque modification du contenu (debounce recommandé côté appelant).
   * Reçoit le HTML généré correspondant au mode actif.
   */
  onChange?: (html: string) => void;

  /**
   * Filtrage des blocs disponibles dans la palette Builder.
   */
  blocks?: BlocksConfig;

  /**
   * Configuration de l'éditeur Markdown (fonctionnalités, toolbar, panneau).
   */
  markdown?: MarkdownConfig;

  /**
   * Configuration fine de la barre d'outils (builder bar).
   */
  toolbar?: {
    /** Afficher le bouton Sauvegarder. Défaut : true */
    showSave?: boolean;
    /** Afficher le bouton Code source. Défaut : true */
    showSource?: boolean;
    /** Afficher le bouton Aperçu. Défaut : true */
    showPreview?: boolean;
  };
}

// ─── v2 extension interfaces (not implemented) ───────────────────────────────

export interface EditorPane {
  type: string;
  mount(container: HTMLElement): void;
  getValue(): string;
  setValue(value: string): void;
  destroy(): void;
}

// EditorMarkdown, EditorCode, EditorTwig will implement EditorPane in v2
