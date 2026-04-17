/* global monaco */

// All known Mermaid keywords for autocorrect matching
const MERMAID_KEYWORDS = [
  // Diagram types
  'flowchart', 'graph', 'sequenceDiagram', 'classDiagram', 'stateDiagram',
  'stateDiagram-v2', 'erDiagram', 'gantt', 'pie', 'mindmap', 'timeline',
  'gitGraph', 'journey', 'quadrantChart', 'requirementDiagram',
  // Flowchart
  'subgraph', 'direction', 'classDef', 'linkStyle', 'style', 'click',
  // Sequence
  'participant', 'actor', 'activate', 'deactivate', 'destroy',
  'loop', 'alt', 'else', 'opt', 'par', 'and', 'critical', 'break',
  'rect', 'autonumber', 'box',
  // Shared
  'end', 'note', 'Note', 'title', 'section',
  // Class
  'class', 'namespace',
  // Gantt
  'dateFormat', 'axisFormat', 'todayMarker', 'excludes',
  'inclusiveEndDates', 'done', 'active', 'crit', 'milestone', 'after',
  // State
  'state',
  // Git
  'commit', 'branch', 'checkout', 'merge',
  // ER
  'string', 'int', 'float', 'boolean', 'date',
];

/**
 * Compute Levenshtein distance between two strings.
 * Uses dynamic programming matrix approach.
 */
function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: n + 1 }, (_, i) => [i]);

  for (let j = 0; j <= m; j++) dp[0][j] = j;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      if (b[i - 1] === a[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = Math.min(
          dp[i - 1][j - 1] + 1,
          dp[i][j - 1] + 1,
          dp[i - 1][j] + 1
        );
      }
    }
  }

  return dp[n][m];
}

/**
 * Find the closest keyword match within edit distance threshold.
 * Returns null if no close match found or if the word is already correct.
 */
function findClosestKeyword(word, threshold) {
  if (word.length < 3) return null;
  if (MERMAID_KEYWORDS.includes(word)) return null;

  let bestMatch = null;
  let bestDistance = threshold + 1;

  for (const keyword of MERMAID_KEYWORDS) {
    if (Math.abs(keyword.length - word.length) > threshold) continue;

    const distance = levenshtein(word, keyword);
    if (distance <= threshold && distance < bestDistance) {
      bestDistance = distance;
      bestMatch = keyword;
    }
  }

  return bestMatch;
}

/**
 * Extract words from a line that might be Mermaid keywords.
 * Matches alphanumeric identifiers with optional hyphens.
 */
function extractPotentialKeywords(line) {
  const words = [];
  const pattern = /\b([a-zA-Z][a-zA-Z0-9-]*)\b/g;
  let result;
  while ((result = pattern.exec(line)) !== null) {
    words.push({
      word: result[1],
      startIdx: result.index,
      endIdx: result.index + result[1].length,
    });
  }
  return words;
}

let diagnosticTimer = null;
const EDIT_DISTANCE_THRESHOLD = 2;

export function initAutocorrect(editor) {
  const model = editor.getModel();

  // Register code action provider for quick fixes
  monaco.languages.registerCodeActionProvider('mermaid', {
    provideCodeActions(model, range, context) {
      const actions = [];

      for (const marker of context.markers) {
        if (marker.source === 'mermaid-autocorrect' && marker.data) {
          actions.push({
            title: `Change to '${marker.data}'`,
            kind: 'quickfix',
            diagnostics: [marker],
            edit: {
              edits: [{
                resource: model.uri,
                textEdit: {
                  range: {
                    startLineNumber: marker.startLineNumber,
                    startColumn: marker.startColumn,
                    endLineNumber: marker.endLineNumber,
                    endColumn: marker.endColumn,
                  },
                  text: marker.data,
                },
              }],
            },
            isPreferred: true,
          });
        }
      }

      return { actions, dispose() {} };
    },
  });

  // Run diagnostics when content changes
  editor.onDidChangeModelContent(() => {
    clearTimeout(diagnosticTimer);
    diagnosticTimer = setTimeout(() => runDiagnostics(model), 500);
  });

  // Initial diagnostics run
  setTimeout(() => runDiagnostics(model), 1000);
}

function runDiagnostics(model) {
  const markers = [];
  const lineCount = model.getLineCount();

  for (let lineNum = 1; lineNum <= lineCount; lineNum++) {
    const line = model.getLineContent(lineNum);

    if (line.trim().startsWith('%%')) continue;

    const potentialKeywords = extractPotentialKeywords(line);

    for (const { word, startIdx, endIdx } of potentialKeywords) {
      const suggestion = findClosestKeyword(word, EDIT_DISTANCE_THRESHOLD);
      if (suggestion) {
        markers.push({
          severity: monaco.MarkerSeverity.Warning,
          message: `Did you mean '${suggestion}'?`,
          startLineNumber: lineNum,
          startColumn: startIdx + 1,
          endLineNumber: lineNum,
          endColumn: endIdx + 1,
          source: 'mermaid-autocorrect',
          data: suggestion,
        });
      }
    }
  }

  monaco.editor.setModelMarkers(model, 'mermaid-autocorrect', markers);
}
