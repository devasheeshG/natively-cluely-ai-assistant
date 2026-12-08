// L6 (2026-11-09): the long-term memory notice sees a boot-time failure, and
// its ✕ holds.
//
// - The launcher's notice mounts ~3 s after the splash and only subscribed, so
//   a spawn failure broadcast at boot never reached it. It now reads the last
//   status from main (hindsight:get-status) on mount.
// - Every broadcast cleared the ✕, so a server that kept retrying brought the
//   notice straight back. A close now holds until the server recovers
//   ('ready'); a failure after that shows again.
//
// Run: node --test src/lib/__tests__/HindsightBannerPolicy2026_11_09.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  initialHindsightBanner, applyHindsightStatus, dismissHindsightBanner, hindsightBannerDismissed, hindsightStatusKey,
} from '../hindsightBannerPolicy.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const failed = (reason = 'server exited with code 1') => ({ state: 'spawn-failed', reason, at: Date.now() });
const run = (...events) => events.reduce((s, e) => (e === 'X' ? dismissHindsightBanner(s) : applyHindsightStatus(s, e)), initialHindsightBanner());
const shown = (s) => !!s.status && !hindsightBannerDismissed(s);

test('a failure shows; a recovery hides it', () => {
  assert.equal(shown(run(failed())), true);
  assert.equal(shown(run(failed(), { state: 'ready' })), false);
});

test('the same failure broadcast again does not undo the ✕', () => {
  assert.equal(shown(run(failed(), 'X', failed(), failed())), false);
});

test('a retry (spawning) does not undo the ✕, nor does the same failure after it', () => {
  assert.equal(shown(run(failed(), 'X', { state: 'spawning' })), false);
  assert.equal(shown(run(failed(), 'X', { state: 'spawning' }, failed())), false);
});

// Review fix (2026-11-09 b): a crash-looping server flips between states and
// exit codes (auth-failed → unreachable → spawn-failed, code 1, code 137…).
// Each of those reopened the notice. The ✕ now holds until the server
// actually recovers.
test('status flips and new exit codes do not undo the ✕; only a recovery does', () => {
  const flips = [
    failed('server exited with code 1'), 'X',
    { state: 'auth-failed', reason: 'Cloud key rejected' },
    { state: 'unreachable', reason: 'server unreachable' },
    failed('server exited with code 137'),
    { state: 'spawning' },
    failed('spawn exception: EACCES'),
  ];
  assert.equal(shown(run(...flips)), false);
  assert.equal(shown(run({ state: 'spawning' }, 'X', failed())), false, 'closed while starting, then it failed: still closed');
});

test('a recovery, then the same failure, shows again', () => {
  assert.equal(shown(run(failed(), 'X', { state: 'ready' }, failed())), true);
});

test('malformed statuses are ignored', () => {
  const s = run(failed());
  assert.equal(applyHindsightStatus(s, null), s);
  assert.equal(applyHindsightStatus(s, { reason: 'no state' }), s);
  assert.equal(hindsightStatusKey(null), null);
});

test('the free app mounts no Hindsight UI and registers no Hindsight server handlers', () => {
  const app = fs.readFileSync(path.resolve(here, '../../App.tsx'), 'utf8');
  const ipc = fs.readFileSync(path.resolve(here, '../../../electron/ipcHandlers.ts'), 'utf8');
  const main = fs.readFileSync(path.resolve(here, '../../../electron/main.ts'), 'utf8');
  assert.doesNotMatch(app, /HindsightStatusBanner/);
  assert.doesNotMatch(ipc, /safeHandle\('(?:hindsight|search:memories)/);
  assert.doesNotMatch(main, /HindsightManager/);
});
