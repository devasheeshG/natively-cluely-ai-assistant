import test from 'node:test';
import assert from 'node:assert/strict';
import { isUnifiedDiff, parseUnifiedDiff, diffLinesHtml } from '../unifiedDiff.mjs';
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
