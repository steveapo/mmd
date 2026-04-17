/* global monaco */

// Diagram type keywords
const DIAGRAM_TYPES = [
  { label: 'flowchart', detail: 'Flowchart diagram', insertText: 'flowchart TD\n    ' },
  { label: 'flowchart LR', detail: 'Left-to-right flowchart', insertText: 'flowchart LR\n    ' },
  { label: 'flowchart TD', detail: 'Top-down flowchart', insertText: 'flowchart TD\n    ' },
  { label: 'sequenceDiagram', detail: 'Sequence diagram', insertText: 'sequenceDiagram\n    ' },
  { label: 'classDiagram', detail: 'Class diagram', insertText: 'classDiagram\n    ' },
  { label: 'stateDiagram-v2', detail: 'State diagram', insertText: 'stateDiagram-v2\n    ' },
  { label: 'erDiagram', detail: 'Entity relationship diagram', insertText: 'erDiagram\n    ' },
  { label: 'gantt', detail: 'Gantt chart', insertText: 'gantt\n    ' },
  { label: 'pie', detail: 'Pie chart', insertText: 'pie\n    ' },
  { label: 'mindmap', detail: 'Mindmap diagram', insertText: 'mindmap\n    ' },
  { label: 'timeline', detail: 'Timeline diagram', insertText: 'timeline\n    ' },
  { label: 'gitGraph', detail: 'Git graph', insertText: 'gitGraph\n    ' },
  { label: 'journey', detail: 'User journey', insertText: 'journey\n    ' },
];

// Context-aware keywords per diagram type
const DIAGRAM_KEYWORDS = {
  flowchart: [
    { label: 'subgraph', detail: 'Start a subgraph', insertText: 'subgraph ${1:title}\n        $0\n    end', insertTextRules: 4 },
    { label: 'end', detail: 'End a subgraph/block' },
    { label: 'direction', detail: 'Set direction (TB, LR, etc.)', insertText: 'direction ${1:LR}', insertTextRules: 4 },
    { label: 'classDef', detail: 'Define a CSS class', insertText: 'classDef ${1:className} fill:#${2:f9f},stroke:#${3:333}', insertTextRules: 4 },
    { label: 'class', detail: 'Apply CSS class to node', insertText: 'class ${1:nodeId} ${2:className}', insertTextRules: 4 },
    { label: 'click', detail: 'Add click event to node', insertText: 'click ${1:nodeId} "${2:url}"', insertTextRules: 4 },
    { label: 'style', detail: 'Inline style a node', insertText: 'style ${1:nodeId} fill:#${2:f9f}', insertTextRules: 4 },
    { label: 'linkStyle', detail: 'Style a link by index', insertText: 'linkStyle ${1:0} stroke:#${2:ff3}', insertTextRules: 4 },
    { label: '-->', detail: 'Arrow link', insertText: '-->|${1:text}| ', insertTextRules: 4 },
    { label: '---', detail: 'Open link (no arrow)' },
    { label: '-.->',  detail: 'Dotted arrow link' },
    { label: '==>', detail: 'Thick arrow link' },
    { label: '[text]', detail: 'Rectangle node', insertText: '[${1:text}]', insertTextRules: 4 },
    { label: '(text)', detail: 'Rounded node', insertText: '(${1:text})', insertTextRules: 4 },
    { label: '{text}', detail: 'Diamond/rhombus node', insertText: '{${1:text}}', insertTextRules: 4 },
    { label: '([text])', detail: 'Stadium node', insertText: '([${1:text}])', insertTextRules: 4 },
    { label: '((text))', detail: 'Double circle node', insertText: '((${1:text}))', insertTextRules: 4 },
    { label: '[[text]]', detail: 'Subroutine node', insertText: '[[${1:text}]]', insertTextRules: 4 },
    { label: '>text]', detail: 'Asymmetric node', insertText: '>${1:text}]', insertTextRules: 4 },
    { label: '{{text}}', detail: 'Hexagon node', insertText: '{{${1:text}}}', insertTextRules: 4 },
  ],

  sequence: [
    { label: 'participant', detail: 'Declare a participant', insertText: 'participant ${1:Name}', insertTextRules: 4 },
    { label: 'actor', detail: 'Declare an actor', insertText: 'actor ${1:Name}', insertTextRules: 4 },
    { label: 'activate', detail: 'Activate a participant', insertText: 'activate ${1:Name}', insertTextRules: 4 },
    { label: 'deactivate', detail: 'Deactivate a participant', insertText: 'deactivate ${1:Name}', insertTextRules: 4 },
    { label: 'destroy', detail: 'Destroy a participant', insertText: 'destroy ${1:Name}', insertTextRules: 4 },
    { label: 'loop', detail: 'Loop block', insertText: 'loop ${1:description}\n        $0\n    end', insertTextRules: 4 },
    { label: 'alt', detail: 'Alternative paths', insertText: 'alt ${1:description}\n        $0\n    else ${2:other}\n        \n    end', insertTextRules: 4 },
    { label: 'opt', detail: 'Optional block', insertText: 'opt ${1:description}\n        $0\n    end', insertTextRules: 4 },
    { label: 'par', detail: 'Parallel block', insertText: 'par ${1:description}\n        $0\n    and ${2:other}\n        \n    end', insertTextRules: 4 },
    { label: 'critical', detail: 'Critical region', insertText: 'critical ${1:description}\n        $0\n    option ${2:other}\n        \n    end', insertTextRules: 4 },
    { label: 'break', detail: 'Break block', insertText: 'break ${1:description}\n        $0\n    end', insertTextRules: 4 },
    { label: 'rect', detail: 'Background highlight', insertText: 'rect rgb(${1:200}, ${2:150}, ${3:255})\n        $0\n    end', insertTextRules: 4 },
    { label: 'Note right of', detail: 'Note to the right', insertText: 'Note right of ${1:Name}: ${2:text}', insertTextRules: 4 },
    { label: 'Note left of', detail: 'Note to the left', insertText: 'Note left of ${1:Name}: ${2:text}', insertTextRules: 4 },
    { label: 'Note over', detail: 'Note over participants', insertText: 'Note over ${1:Name}: ${2:text}', insertTextRules: 4 },
    { label: 'autonumber', detail: 'Auto-number messages' },
    { label: 'box', detail: 'Group participants in a box', insertText: 'box ${1:title}\n        $0\n    end', insertTextRules: 4 },
    { label: '->>', detail: 'Solid arrow with head' },
    { label: '-->>', detail: 'Dotted arrow with head' },
    { label: '->', detail: 'Solid arrow no head' },
    { label: '-->', detail: 'Dotted arrow no head' },
    { label: '-x', detail: 'Solid arrow with cross' },
    { label: '--x', detail: 'Dotted arrow with cross' },
    { label: '-)', detail: 'Solid arrow (async)' },
    { label: '--)', detail: 'Dotted arrow (async)' },
  ],

  class: [
    { label: 'class', detail: 'Define a class', insertText: 'class ${1:ClassName} {\n        $0\n    }', insertTextRules: 4 },
    { label: 'namespace', detail: 'Define a namespace', insertText: 'namespace ${1:Name} {\n        $0\n    }', insertTextRules: 4 },
    { label: '<<interface>>', detail: 'Interface stereotype', insertText: '<<interface>>' },
    { label: '<<abstract>>', detail: 'Abstract stereotype', insertText: '<<abstract>>' },
    { label: '<<enumeration>>', detail: 'Enum stereotype', insertText: '<<enumeration>>' },
    { label: '<<service>>', detail: 'Service stereotype', insertText: '<<service>>' },
    { label: '<|--', detail: 'Inheritance (extends)', insertText: '<|-- ' },
    { label: '*--', detail: 'Composition', insertText: '*-- ' },
    { label: 'o--', detail: 'Aggregation', insertText: 'o-- ' },
    { label: '-->', detail: 'Association', insertText: '--> ' },
    { label: '..>', detail: 'Dependency', insertText: '..> ' },
    { label: '..|>', detail: 'Realization (implements)', insertText: '..|> ' },
    { label: 'note', detail: 'Add a note', insertText: 'note "${1:text}"', insertTextRules: 4 },
    { label: '+', detail: 'Public member', insertText: '+${1:method}()', insertTextRules: 4 },
    { label: '-', detail: 'Private member', insertText: '-${1:method}()', insertTextRules: 4 },
    { label: '#', detail: 'Protected member', insertText: '#${1:method}()', insertTextRules: 4 },
    { label: '~', detail: 'Package/Internal member', insertText: '~${1:method}()', insertTextRules: 4 },
  ],

  er: [
    { label: '||--o{', detail: 'One to many (optional)', insertText: '||--o{ ' },
    { label: '}o--||', detail: 'Many to one', insertText: '}o--|| ' },
    { label: '||--|{', detail: 'One to many (required)', insertText: '||--|{ ' },
    { label: '}|--||', detail: 'Many (req.) to one', insertText: '}|--|| ' },
    { label: '||--||', detail: 'One to one', insertText: '||--|| ' },
    { label: '}o--o{', detail: 'Many to many', insertText: '}o--o{ ' },
    { label: 'string', detail: 'String attribute type' },
    { label: 'int', detail: 'Integer attribute type' },
    { label: 'float', detail: 'Float attribute type' },
    { label: 'boolean', detail: 'Boolean attribute type' },
    { label: 'date', detail: 'Date attribute type' },
    { label: 'PK', detail: 'Primary key' },
    { label: 'FK', detail: 'Foreign key' },
    { label: 'UK', detail: 'Unique key' },
  ],

  gantt: [
    { label: 'dateFormat', detail: 'Set date format', insertText: 'dateFormat ${1:YYYY-MM-DD}', insertTextRules: 4 },
    { label: 'axisFormat', detail: 'Set axis date format', insertText: 'axisFormat ${1:%Y-%m-%d}', insertTextRules: 4 },
    { label: 'todayMarker', detail: 'Toggle today marker', insertText: 'todayMarker ${1:on}', insertTextRules: 4 },
    { label: 'title', detail: 'Set chart title', insertText: 'title ${1:My Project}', insertTextRules: 4 },
    { label: 'excludes', detail: 'Exclude days', insertText: 'excludes ${1:weekends}', insertTextRules: 4 },
    { label: 'section', detail: 'Start a section', insertText: 'section ${1:Section Name}', insertTextRules: 4 },
    { label: 'done', detail: 'Mark task as done' },
    { label: 'active', detail: 'Mark task as active' },
    { label: 'crit', detail: 'Mark task as critical' },
    { label: 'milestone', detail: 'Add a milestone' },
    { label: 'after', detail: 'Task dependency', insertText: 'after ${1:taskId}', insertTextRules: 4 },
  ],

  state: [
    { label: 'state', detail: 'Define a state', insertText: 'state "${1:State Name}" as ${2:s1}', insertTextRules: 4 },
    { label: '[*]', detail: 'Start/end state', insertText: '[*]' },
    { label: '-->', detail: 'State transition', insertText: '--> ' },
    { label: 'note right of', detail: 'Note to the right', insertText: 'note right of ${1:State}\n        ${2:text}\n    end note', insertTextRules: 4 },
    { label: 'note left of', detail: 'Note to the left', insertText: 'note left of ${1:State}\n        ${2:text}\n    end note', insertTextRules: 4 },
    { label: 'direction', detail: 'Set direction', insertText: 'direction ${1:LR}', insertTextRules: 4 },
    { label: 'state fork', detail: 'Fork state', insertText: 'state ${1:fork_state} <<fork>>', insertTextRules: 4 },
    { label: 'state join', detail: 'Join state', insertText: 'state ${1:join_state} <<join>>', insertTextRules: 4 },
    { label: 'state choice', detail: 'Choice state', insertText: 'state ${1:choice_state} <<choice>>', insertTextRules: 4 },
  ],

  pie: [
    { label: 'title', detail: 'Set pie chart title', insertText: 'title ${1:My Pie Chart}', insertTextRules: 4 },
  ],

  mindmap: [
    { label: 'root', detail: 'Root node', insertText: 'root((${1:Central Topic}))', insertTextRules: 4 },
  ],

  timeline: [
    { label: 'title', detail: 'Timeline title', insertText: 'title ${1:My Timeline}', insertTextRules: 4 },
    { label: 'section', detail: 'Timeline section', insertText: 'section ${1:Period}', insertTextRules: 4 },
  ],

  gitGraph: [
    { label: 'commit', detail: 'Add a commit', insertText: 'commit id: "${1:message}"', insertTextRules: 4 },
    { label: 'branch', detail: 'Create a branch', insertText: 'branch ${1:feature}', insertTextRules: 4 },
    { label: 'checkout', detail: 'Checkout a branch', insertText: 'checkout ${1:main}', insertTextRules: 4 },
    { label: 'merge', detail: 'Merge a branch', insertText: 'merge ${1:feature}', insertTextRules: 4 },
    { label: 'cherry-pick', detail: 'Cherry-pick a commit', insertText: 'cherry-pick id: "${1:commitId}"', insertTextRules: 4 },
  ],

  journey: [
    { label: 'title', detail: 'Journey title', insertText: 'title ${1:My Journey}', insertTextRules: 4 },
    { label: 'section', detail: 'Journey section', insertText: 'section ${1:Phase}', insertTextRules: 4 },
  ],
};

// Map from detection names to keyword keys
const TYPE_TO_KEYWORDS = {
  'flowchart': 'flowchart',
  'sequence': 'sequence',
  'class': 'class',
  'state': 'state',
  'er': 'er',
  'gantt': 'gantt',
  'pie': 'pie',
  'mindmap': 'mindmap',
  'timeline': 'timeline',
  'gitGraph': 'gitGraph',
  'journey': 'journey',
};

function detectDiagramType(model) {
  const lineCount = Math.min(model.getLineCount(), 10);
  for (let i = 1; i <= lineCount; i++) {
    const line = model.getLineContent(i).trim();
    if (!line || line.startsWith('%%')) continue;

    const typeMap = {
      'flowchart': 'flowchart',
      'graph': 'flowchart',
      'sequenceDiagram': 'sequence',
      'classDiagram': 'class',
      'stateDiagram': 'state',
      'erDiagram': 'er',
      'gantt': 'gantt',
      'pie': 'pie',
      'mindmap': 'mindmap',
      'timeline': 'timeline',
      'gitGraph': 'gitGraph',
      'journey': 'journey',
    };

    for (const [prefix, type] of Object.entries(typeMap)) {
      if (line.startsWith(prefix)) return type;
    }
    break;
  }
  return null;
}

export function initAutocomplete() {
  monaco.languages.registerCompletionItemProvider('mermaid', {
    triggerCharacters: ['-', '=', '.', '<', '>', '|', '{', '[', '(', ' ', '\n'],

    provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };

      const suggestions = [];
      const diagramType = detectDiagramType(model);
      const lineContent = model.getLineContent(position.lineNumber).trim();

      // If we're on the first non-comment line and no diagram type detected, suggest diagram types
      if (!diagramType || position.lineNumber === 1) {
        for (const dt of DIAGRAM_TYPES) {
          suggestions.push({
            label: dt.label,
            kind: monaco.languages.CompletionItemKind.Keyword,
            detail: dt.detail,
            insertText: dt.insertText || dt.label,
            insertTextRules: dt.insertText ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
            range,
            sortText: '0' + dt.label,
          });
        }
      }

      // Add context-aware keywords for detected diagram type
      if (diagramType && DIAGRAM_KEYWORDS[diagramType]) {
        const keywords = DIAGRAM_KEYWORDS[diagramType];
        for (const kw of keywords) {
          suggestions.push({
            label: kw.label,
            kind: kw.label.includes('--') || kw.label.includes('->') || kw.label.includes('==')
              ? monaco.languages.CompletionItemKind.Operator
              : monaco.languages.CompletionItemKind.Keyword,
            detail: kw.detail,
            insertText: kw.insertText || kw.label,
            insertTextRules: kw.insertTextRules
              ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
              : undefined,
            range,
            sortText: '1' + kw.label,
          });
        }
      }

      return { suggestions };
    },
  });
}
