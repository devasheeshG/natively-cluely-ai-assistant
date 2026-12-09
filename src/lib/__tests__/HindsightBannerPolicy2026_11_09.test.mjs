import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));

test('the free app mounts no Hindsight UI and registers no Hindsight server handlers', () => {
  const app = fs.readFileSync(path.resolve(here, '../../App.tsx'), 'utf8');
  const ipc = fs.readFileSync(path.resolve(here, '../../../electron/ipcHandlers.ts'), 'utf8');
  const main = fs.readFileSync(path.resolve(here, '../../../electron/main.ts'), 'utf8');
  assert.doesNotMatch(app, /HindsightStatusBanner/);
  assert.doesNotMatch(ipc, /safeHandle\('(?:hindsight|search:memories)/);
  assert.doesNotMatch(main, /HindsightManager/);
});

test('the Hindsight sidecar, bridge and packaged dependency are gone', () => {
  const root = path.resolve(here, '../../..');
  const preload = fs.readFileSync(path.join(root, 'electron/preload.ts'), 'utf8');
  assert.doesNotMatch(preload, /hindsight:get-status|hindsight-config:|search:memories/);
  assert.equal(fs.existsSync(path.join(root, 'electron/services/HindsightManager.ts')), false);
  assert.equal(fs.existsSync(path.join(root, 'electron/intelligence/memory/LongTermMemoryService.ts')), false);
});
