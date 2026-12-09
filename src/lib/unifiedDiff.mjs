/** Recognize explicit patch blocks, or unlabelled blocks with unified headers. */
export function isUnifiedDiff(language, text) {
  const lang = String(language || '').trim().split(/\s+/)[0].toLowerCase();
  return /^(?:diff|patch|udiff)$/.test(lang)
    || (!lang && (/^diff --git /m.test(text) || /^--- [^\r\n]+\r?\n\+\+\+ [^\r\n]+\r?\n@@ /m.test(text)));
}

export function parseUnifiedDiff(text) {
  let oldLines = 0;
  let newLines = 0;
  return text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').map(line => {
    const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunk) {
      oldLines = Number(hunk[2] ?? 1);
      newLines = Number(hunk[4] ?? 1);
      return { kind: 'hunk', text: line };
    }
    if (oldLines || newLines) {
      if (line.startsWith('+') && newLines) { newLines--; return { kind: 'add', text: line }; }
      if (line.startsWith('-') && oldLines) { oldLines--; return { kind: 'remove', text: line }; }
      if (line.startsWith(' ')) { oldLines = Math.max(0, oldLines - 1); newLines = Math.max(0, newLines - 1); }
      return { kind: 'context', text: line };
    }
    if (/^(?:diff --git |Index: |index |--- |\+\+\+ |(?:new|deleted) file mode |(?:old|new) mode |rename (?:from|to) )/.test(line)) {
      return { kind: 'header', text: line };
    }
    return { kind: line.startsWith('+') ? 'add' : line.startsWith('-') ? 'remove' : 'context', text: line };
  });
}

// Git may quote paths with spaces. Unified headers also permit a tab-delimited timestamp.
export function diffFileLanguage(header) {
  const file = /^"([^"]+)"|^([^\t]+)/.exec(header)?.slice(1).find(Boolean);
  return file?.match(/\.([a-z0-9+]+)$/i)?.[1]?.toLowerCase();
}

export function diffLinesHtml(text, highlight) {
  let oldLanguage;
  let newLanguage;
  const escape = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return parseUnifiedDiff(text).map(line => {
    if (line.kind === 'header') {
      if (line.text.startsWith('diff --git ') || line.text.startsWith('Index: ')) {
        oldLanguage = undefined;
        newLanguage = undefined;
      } else if (line.text.startsWith('--- ')) {
        oldLanguage = diffFileLanguage(line.text.slice(4));
        newLanguage = undefined;
      } else if (line.text.startsWith('+++ ')) {
        newLanguage = diffFileLanguage(line.text.slice(4));
      }
    }
    const language = line.kind === 'remove' ? oldLanguage : newLanguage || oldLanguage;
    const prefix = line.text[0];
    const canHighlight = highlight && language && line.text.length <= 4096
      && (line.kind === 'add' || line.kind === 'remove' || (line.kind === 'context' && prefix === ' '));
    const html = canHighlight ? escape(prefix) + highlight(line.text.slice(1), language) : escape(line.text);
    return '<span class="diff-line diff-' + line.kind + '">' + html + '</span>';
  }).join('\n');
}

/** Recognize an ordinary pasted patch or one wrapped in a Markdown fence. */
export function pastedDiff(text) {
  const fence = /^[ \t]*(`{3,}|~{3,})(diff|patch|udiff)[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*\1[ \t]*$/im.exec(text);
  if (fence) return fence[3];
  return !/^[ \t]*(?:`{3,}|~{3,})/m.test(text) && isUnifiedDiff('', text) ? text : null;
}
