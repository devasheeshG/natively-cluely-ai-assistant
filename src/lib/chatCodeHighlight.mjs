// The lightweight code highlighter used by the overlay and companion.
// Pattern definitions travel as source so the companion can work offline.
function escapeCode(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const LANG_ALIAS = {
  js: 'js', javascript: 'js', jsx: 'js',
  ts: 'js', typescript: 'js', tsx: 'js',
  py: 'py', python: 'py',
  sh: 'sh', bash: 'sh', shell: 'sh', zsh: 'sh',
  json: 'json',
  go: 'go', golang: 'go',
  rs: 'rs', rust: 'rs',
  c: 'c', cpp: 'c', 'c++': 'c', cc: 'c', h: 'c', hpp: 'c', java: 'c', cs: 'c', csharp: 'c',
  html: 'html', xml: 'html', svg: 'html',
  css: 'css', scss: 'css', sass: 'css',
  sql: 'sql',
  yaml: 'yaml', yml: 'yaml',
};
const HL_RULES = {
  py: [
    ['c', /^#[^\n]*/],
    ['s', /^(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')/],
    ['k', /^\b(?:def|class|return|if|elif|else|for|while|in|is|not|and|or|import|from|as|with|try|except|finally|raise|lambda|yield|pass|break|continue|global|nonlocal|None|True|False|async|await|del|assert|match|case)\b/],
    ['v', /^\b(?:self|cls)\b/],
    ['n', /^\b(?:0x[0-9a-fA-F]+|0b[01]+|0o[0-7]+|\d+\.?\d*(?:e[+-]?\d+)?[jJ]?)\b/],
    ['f', /^\b[A-Za-z_]\w*(?=\s*\()/],
    ['o', /^[+\-*/%=<>!&|^~?:@]+/],
  ],
  js: [
    ['c', /^(?:\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))/],
    ['s', /^(?:`(?:[^`\\]|\\.)*(?:`|$)|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')/],
    ['k', /^\b(?:const|let|var|function|return|if|else|for|while|do|break|continue|switch|case|default|new|delete|typeof|instanceof|in|of|throw|try|catch|finally|class|extends|super|null|undefined|true|false|async|await|yield|import|export|from|as|static|get|set|public|private|protected|interface|type|enum|namespace|implements|readonly|abstract|declare|void|never|any|unknown|keyof|infer|satisfies)\b/],
    ['v', /^\b(?:this|arguments|console|window|document|globalThis|process|require|module|exports)\b/],
    ['n', /^\b(?:0x[0-9a-fA-F]+|0b[01]+|\d+\.?\d*(?:e[+-]?\d+)?n?|\.\d+(?:e[+-]?\d+)?)\b/],
    ['f', /^\b[A-Za-z_$][\w$]*(?=\s*\()/],
    ['o', /^[+\-*/%=<>!&|^~?:]+/],
  ],
  sh: [
    ['c', /^#[^\n]*/],
    ['s', /^(?:"(?:[^"\\]|\\.)*"|'[^']*')/],
    ['v', /^\$(?:\{[^}]+\}|[A-Za-z_]\w*|[0-9!#?@*$])/],
    ['k', /^\b(?:if|then|else|elif|fi|for|while|until|do|done|case|esac|in|function|return|exit|echo|export|local|set|unset|test|cd|ls|cat|grep|sed|awk|cut|sort|uniq|head|tail|wc|find|chmod|chown|mkdir|rm|cp|mv|ln|ssh|scp|rsync|curl|wget|sudo|read|printf|trap|source|eval)\b/],
    ['n', /^\b\d+\b/],
    ['o', /^[|&;<>=()$]+/],
  ],
  json: [
    ['a', /^"(?:[^"\\]|\\.)*"(?=\s*:)/],
    ['s', /^"(?:[^"\\]|\\.)*"/],
    ['n', /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/],
    ['k', /^\b(?:true|false|null)\b/],
    ['o', /^[{}\[\],:]/],
  ],
  go: [
    ['c', /^(?:\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))/],
    ['s', /^(?:`[^`]*(?:`|$)|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\]|\\.)*')/],
    ['k', /^\b(?:break|case|chan|const|continue|default|defer|else|fallthrough|for|func|go|goto|if|import|interface|map|package|range|return|select|struct|switch|type|var|nil|true|false|iota)\b/],
    ['v', /^\b(?:append|cap|close|complex|copy|delete|imag|len|make|new|panic|print|println|real|recover|string|int|int8|int16|int32|int64|uint|uint8|uint16|uint32|uint64|byte|rune|float32|float64|bool|error)\b/],
    ['n', /^\b(?:0x[0-9a-fA-F]+|0b[01]+|0o[0-7]+|\d+\.?\d*(?:e[+-]?\d+)?)\b/],
    ['f', /^\b[A-Za-z_]\w*(?=\s*\()/],
    ['o', /^[+\-*/%=<>!&|^~?:]+/],
  ],
  rs: [
    ['c', /^(?:\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))/],
    ['s', /^(?:b?"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)')/],
    ['k', /^\b(?:as|async|await|break|const|continue|crate|dyn|else|enum|extern|false|fn|for|if|impl|in|let|loop|match|mod|move|mut|pub|ref|return|self|Self|static|struct|super|trait|true|type|unsafe|use|where|while)\b/],
    ['v', /^\b(?:i8|i16|i32|i64|i128|isize|u8|u16|u32|u64|u128|usize|f32|f64|bool|char|str|String|Vec|Option|Result|Box|Rc|Arc|HashMap|HashSet|None|Some|Ok|Err)\b/],
    ['n', /^\b(?:0x[0-9a-fA-F_]+|0b[01_]+|0o[0-7_]+|\d[\d_]*\.?\d*(?:e[+-]?\d+)?(?:[iuf](?:8|16|32|64|128|size))?)\b/],
    ['f', /^\b[A-Za-z_]\w*(?=\s*[(!])/],
    ['o', /^[+\-*/%=<>!&|^~?:@#]+/],
  ],
  c: [
    ['c', /^(?:\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))/],
    ['s', /^(?:"(?:[^"\\\n]|\\.)*"|'(?:[^'\\]|\\.)*')/],
    ['k', /^\b(?:auto|break|case|char|const|continue|default|do|double|else|enum|extern|float|for|goto|if|inline|int|long|register|restrict|return|short|signed|sizeof|static|struct|switch|typedef|union|unsigned|void|volatile|while|class|public|private|protected|virtual|new|delete|this|nullptr|namespace|using|template|typename|true|false|try|catch|throw|public|private|protected|abstract|interface|implements|extends|package|import|null|var|let|val|fun|fn)\b/],
    ['n', /^\b(?:0x[0-9a-fA-F]+|\d+\.?\d*(?:[eE][+-]?\d+)?[fFlLuU]*)\b/],
    ['f', /^\b[A-Za-z_]\w*(?=\s*\()/],
    ['o', /^[+\-*/%=<>!&|^~?:]+/],
  ],
  html: [
    ['c', /^<!--[\s\S]*?(?:-->|$)/],
    ['t', /^<\/?[A-Za-z][\w-]*/],
    ['a', /^[A-Za-z_][\w-]*(?=\s*=)/],
    ['s', /^(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/],
    ['o', /^[<>=\/]/],
  ],
  css: [
    ['c', /^\/\*[\s\S]*?(?:\*\/|$)/],
    ['s', /^(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/],
    ['a', /^[-A-Za-z]+(?=\s*:)/],
    ['n', /^-?\d+\.?\d*(?:px|em|rem|vw|vh|vmin|vmax|%|s|ms|deg|rad|turn|fr|ch|ex)?\b/],
    ['k', /^@[A-Za-z-]+/],
    ['t', /^[#.][A-Za-z_][\w-]*/],
    ['o', /^[{}();:,>+~]/],
  ],
  sql: [
    ['c', /^(?:--[^\n]*|\/\*[\s\S]*?(?:\*\/|$))/],
    ['s', /^'(?:[^']|'')*'/],
    ['k', /^\b(?:SELECT|FROM|WHERE|JOIN|INNER|LEFT|RIGHT|FULL|OUTER|CROSS|ON|GROUP|BY|HAVING|ORDER|LIMIT|OFFSET|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|DROP|ALTER|TABLE|INDEX|VIEW|AS|AND|OR|NOT|IN|EXISTS|BETWEEN|LIKE|ILIKE|IS|NULL|TRUE|FALSE|UNION|ALL|DISTINCT|CASE|WHEN|THEN|ELSE|END|WITH|RECURSIVE|PRIMARY|FOREIGN|KEY|REFERENCES|CONSTRAINT|UNIQUE|DEFAULT|CHECK|RETURNING|GRANT|REVOKE|BEGIN|COMMIT|ROLLBACK)\b/i],
    ['n', /^\b\d+\.?\d*\b/],
    ['f', /^\b[A-Za-z_]\w*(?=\s*\()/],
    ['o', /^[=<>!()*,;.+\-]/],
  ],
  yaml: [
    ['c', /^#[^\n]*/],
    ['a', /^[A-Za-z_][\w-]*(?=\s*:)/],
    ['s', /^(?:"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|\|[\s\S]*?$|>[\s\S]*?$)/],
    ['k', /^\b(?:true|false|null|yes|no|on|off)\b/i],
    ['n', /^-?\d+\.?\d*\b/],
    ['o', /^[:\-?>|&*!]/],
  ],
  generic: [
    ['c', /^(?:\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|#[^\n]*)/],
    ['s', /^(?:"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*(?:`|$))/],
    ['n', /^\b(?:0x[0-9a-fA-F]+|\d+\.?\d*)\b/],
    ['f', /^\b[A-Za-z_]\w*(?=\s*\()/],
  ],
};

export function highlightCode(code, lang) {
  const alias = (lang || '').toLowerCase();
  const key = Object.hasOwn(LANG_ALIAS, alias) ? LANG_ALIAS[alias] : undefined;
  const rules = (key && HL_RULES[key]) || (lang ? HL_RULES.generic : null);
  if (!rules) return escapeCode(code);
  const out = [];
  let i = 0;
  const n = code.length;
  while (i < n) {
    const ch = code.charCodeAt(i);
    if (ch === 32 || ch === 9 || ch === 10 || ch === 13) {
      const start = i;
      do { i++; } while (i < n && (code.charCodeAt(i) === 32 || code.charCodeAt(i) === 9 || code.charCodeAt(i) === 10 || code.charCodeAt(i) === 13));
      out.push(escapeCode(code.slice(start, i)));
      continue;
    }
    const tail = code.slice(i);
    let consumed = 0;
    for (let r = 0; r < rules.length; r++) {
      const rule = rules[r];
      const m = tail.match(rule[1]);
      if (m && m[0].length > 0) {
        out.push('<span class="hl-' + rule[0] + '">' + escapeCode(m[0]) + '</span>');
        consumed = m[0].length;
        break;
      }
    }
    if (consumed === 0) {
      const idm = tail.match(/^[A-Za-z_$][\w$]*/);
      if (idm) { out.push(escapeCode(idm[0])); consumed = idm[0].length; }
      else { out.push(escapeCode(code[i])); consumed = 1; }
    }
    i += consumed;
  }
  return out.join('');
}


export const codeHighlighterScript = [
  'const LANG_ALIAS = ' + JSON.stringify(LANG_ALIAS),
  'const HL_RULES = {' + Object.entries(HL_RULES).map(([language, rules]) =>
    JSON.stringify(language) + ': [' + rules.map(([token, pattern]) =>
      '[' + JSON.stringify(token) + ', ' + pattern.toString() + ']',
    ).join(', ') + ']').join(', ') + '}',
  escapeCode.toString(),
  highlightCode.toString(),
].join(';\n');
