import { readFileSync } from 'node:fs';
import { highlightCode, codeHighlighterScript } from '../chatCodeHighlight.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { isUnifiedDiff, pastedDiff, parseUnifiedDiff, diffLinesHtml } from '../unifiedDiff.mjs';
import { renderStreamingMarkdown } from '../streamingMarkdown.ts';

const patch = [
  'diff --git a/task.js b/task.js', '--- a/task.js', '+++ b/task.js', '@@ -1,3 +1,3 @@',
  ' const value = 1;', '-  value--;', '+  value++;', ' return value;',
  '--- a/main.js', '+++ b/main.js', '@@ -1 +1 @@', '---input;', '+++output;',
].join('\n');

test('unified diffs preserve signed lines, whitespace, headers, and hunks', () => {
  const lines = parseUnifiedDiff(patch);
  assert.deepEqual(lines.map(line => line.kind), [
    'header', 'header', 'header', 'hunk', 'context', 'remove', 'add', 'context',
    'header', 'header', 'hunk', 'remove', 'add',
  ]);
  assert.equal(lines.map(line => line.text).join('\n'), patch);
  assert.equal(isUnifiedDiff('', patch), true);
  assert.equal(isUnifiedDiff('udiff', '+value'), true);
  assert.equal(isUnifiedDiff('javascript', '+++output;'), false);
});

test('live diff HTML escapes code and leaves normal fences in the normal renderer', () => {
  assert.match(diffLinesHtml('+<script>&</script>'), /diff-add">\+&lt;script&gt;&amp;&lt;\/script&gt;/);
  const fence = String.fromCharCode(96).repeat(3);
  assert.match(renderStreamingMarkdown(fence + 'diff\n' + patch), /diff-remove/);
  assert.doesNotMatch(renderStreamingMarkdown(fence + 'javascript\n+++value;\n' + fence), /streaming-diff/);
});

test('overlay paste preview recognizes fenced and raw patches and preserves indentation', () => {
  const patch = '--- a/example.py\n+++ b/example.py\n@@ -1 +1 @@\n-    old()\n+    new()';
  assert.equal(pastedDiff(patch), patch);
  assert.equal(pastedDiff('```diff\n' + patch + '\n```'), patch);
  assert.equal(pastedDiff('Please change this'), null);
  assert.deepEqual(parseUnifiedDiff(patch).slice(-2).map(line => line.kind), ['remove', 'add']);
});

test('one patch can highlight different file types while keeping both kinds of change visible', () => {
  const multi = [
    '--- a/example.py', '+++ b/example.py', '@@ -1 +1 @@', '-return 0', '+return 42',
    'diff --git a/site.js b/site.js', '--- a/site.js', '+++ b/site.js', '@@ -1 +1 @@',
    '-const example = 0', '+const example = "<script>"',
  ].join('\n');
  const html = diffLinesHtml(multi, highlightCode);
  assert.match(html, /diff-remove">-<span class="hl-k">return<\/span>/);
  assert.match(html, /diff-add">\+<span class="hl-k">return<\/span> <span class="hl-n">42/);
  assert.match(html, /diff-add">\+<span class="hl-k">const<\/span>/);
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>'));
  const companionHighlight = new Function(codeHighlighterScript + '\nreturn highlightCode;')();
  assert.equal(diffLinesHtml(multi, companionHighlight), html);
  assert.match(renderStreamingMarkdown('```diff\n' + multi + '\n```'), /hl-k">const<\/span>/);
});

test('plain code and diffs use the full overlay message column and code always exposes Copy', () => {
  const overlay = readFileSync(new URL('../../components/NativelyInterface.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');
  const header = overlay.slice(overlay.indexOf('const CodeBlockChrome'), overlay.indexOf('import React,'));
  assert.match(header, /justify-between/);
  assert.match(header, /copyText\(code\)/);
  assert.match(header, /aria-label=\{copied \? t\('Copied'\) : t\('Copy code'\)\}/);
  assert.doesNotMatch(header, /opacity-0|group-hover/);
  assert.equal(overlay.match(/<CodeBlockChrome\b/g)?.length, 2);
  assert.equal(overlay.match(/data-renderer="highlighted-code"/g)?.length, 2);
  assert.match(css, /overlay-message-body:has\([^\n]*unified-diff[^\n]*highlighted-code[^\n]*\) \{\s*width: 100%;\s*max-width: 100%/);
});
