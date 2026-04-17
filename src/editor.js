/* global monaco */
// monaco is loaded via AMD loader in index.html before this bundle runs

let editorInstance = null;

const DEFAULT_CONTENT = `flowchart TD
    A[Start] --> B{Decision}
    B -->|Yes| C[Action 1]
    B -->|No| D[Action 2]
    C --> E[End]
    D --> E
`;

// Register Mermaid language
monaco.languages.register({ id: 'mermaid' });

// Monarch tokenizer for Mermaid syntax highlighting
monaco.languages.setMonarchTokensProvider('mermaid', {
  keywords: [
    'flowchart', 'graph', 'sequenceDiagram', 'classDiagram', 'stateDiagram',
    'stateDiagram-v2', 'erDiagram', 'gantt', 'pie', 'mindmap', 'timeline',
    'gitGraph', 'journey', 'quadrantChart', 'requirementDiagram',
    'sankey', 'xychart-beta', 'block-beta',
  ],
  directions: ['TB', 'TD', 'BT', 'LR', 'RL'],
  flowKeywords: [
    'subgraph', 'end', 'direction', 'click', 'style', 'classDef', 'class', 'linkStyle',
  ],
  seqKeywords: [
    'participant', 'actor', 'activate', 'deactivate',
    'loop', 'alt', 'else', 'opt', 'par', 'and', 'critical', 'break',
    'rect', 'note', 'Note', 'end', 'over', 'right of', 'left of',
    'autonumber', 'title', 'destroy', 'box',
  ],
  classKeywords: [
    'class', 'namespace', 'note', 'direction',
  ],
  ganttKeywords: [
    'dateFormat', 'axisFormat', 'todayMarker', 'title', 'excludes',
    'inclusiveEndDates', 'section', 'done', 'active', 'crit', 'milestone',
    'after', 'tickInterval', 'weekday',
  ],
  erKeywords: [
    'title',
  ],
  stateKeywords: [
    'state', 'note', 'direction', 'end',
  ],

  tokenizer: {
    root: [
      // Comments
      [/%%.*$/, 'comment'],

      // Diagram type declarations
      [/(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram-v2|stateDiagram|erDiagram|gantt|pie|mindmap|timeline|gitGraph|journey|quadrantChart|requirementDiagram|sankey|xychart-beta|block-beta)\b/, 'keyword.diagram'],

      // Direction keywords
      [/\b(TB|TD|BT|LR|RL)\b/, 'keyword.direction'],

      // Flow/control keywords
      [/\b(subgraph|end|participant|actor|activate|deactivate|loop|alt|else|opt|par|and|critical|break|rect|note|Note|over|autonumber|title|section|dateFormat|axisFormat|todayMarker|excludes|inclusiveEndDates|done|active|crit|milestone|after|state|direction|class|namespace|classDef|linkStyle|style|click|destroy|box)\b/, 'keyword'],

      // Arrows — thick
      [/==>/, 'operator.arrow'],
      [/===>/, 'operator.arrow'],
      // Arrows — dotted
      [/-\.->/, 'operator.arrow'],
      [/-\.-/, 'operator.arrow'],
      // Arrows — sequence diagram
      [/-->>/, 'operator.arrow'],
      [/->>/, 'operator.arrow'],
      [/--x/, 'operator.arrow'],
      [/-x/, 'operator.arrow'],
      [/-->/, 'operator.arrow'],
      [/---/, 'operator.arrow'],
      [/-->/, 'operator.arrow'],
      // ER arrows
      [/\|\|--o\{/, 'operator.arrow'],
      [/\}o--\|\|/, 'operator.arrow'],
      [/\|\|--\|\{/, 'operator.arrow'],
      [/\}o--o\{/, 'operator.arrow'],

      // Strings
      [/"[^"]*"/, 'string'],
      [/'[^']*'/, 'string'],

      // Labels on arrows |text|
      [/\|[^|]*\|/, 'string.label'],

      // Node shapes: round, stadium, etc.
      [/\([^)]*\)/, 'variable.shape'],
      [/\{[^}]*\}/, 'variable.shape'],
      [/\[[^\]]*\]/, 'variable.shape'],
      [/>\s*[^\]]*\]/, 'variable.shape'],

      // Numbers
      [/\b\d+\b/, 'number'],

      // Identifiers
      [/[a-zA-Z_]\w*/, 'identifier'],

      // Whitespace
      [/\s+/, 'white'],

      // Colon (used in many diagram types)
      [/:/, 'delimiter'],

      // Semicolons
      [/;/, 'delimiter'],
    ],
  },
});

// Define dark theme for Mermaid
monaco.editor.defineTheme('mermaid-dark', {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: 'keyword.diagram', foreground: 'C586C0', fontStyle: 'bold' },
    { token: 'keyword.direction', foreground: '4EC9B0' },
    { token: 'keyword', foreground: '569CD6' },
    { token: 'operator.arrow', foreground: 'D7BA7D' },
    { token: 'string', foreground: 'CE9178' },
    { token: 'string.label', foreground: 'DCDCAA' },
    { token: 'comment', foreground: '6A9955' },
    { token: 'variable.shape', foreground: '9CDCFE' },
    { token: 'number', foreground: 'B5CEA8' },
    { token: 'identifier', foreground: 'D4D4D4' },
    { token: 'delimiter', foreground: '808080' },
  ],
  colors: {
    'editor.background': '#1e1e1e',
    'editor.foreground': '#d4d4d4',
    'editorCursor.foreground': '#AEAFAD',
    'editor.lineHighlightBackground': '#2a2a2a',
    'editorLineNumber.foreground': '#5a5a5a',
    'editor.selectionBackground': '#264f78',
    'editorIndentGuide.background': '#404040',
  },
});

export function initEditor(container) {
  editorInstance = monaco.editor.create(container, {
    value: DEFAULT_CONTENT,
    language: 'mermaid',
    theme: 'mermaid-dark',
    fontSize: 14,
    fontFamily: "'SF Mono', 'Fira Code', 'Cascadia Code', 'Consolas', monospace",
    minimap: { enabled: false },
    wordWrap: 'on',
    lineNumbers: 'on',
    scrollBeyondLastLine: true,
    automaticLayout: true,
    tabSize: 4,
    renderLineHighlight: 'line',
    occurrencesHighlight: 'off',
    padding: { top: 12, bottom: 12 },
    suggestOnTriggerCharacters: true,
    quickSuggestions: {
      other: true,
      comments: false,
      strings: false,
    },
  });

  return editorInstance;
}

export function getEditor() {
  return editorInstance;
}

