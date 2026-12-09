import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const repoRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..', '..');
const read = (relativePath) => fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
const workflow = read('.github/workflows/build-smoke.yml');
const releaseWorkflow = read('.github/workflows/build-dmg-free.yml');
const buildScript = read('scripts/build-electron.js');
const packageJson = JSON.parse(read('package.json'));

test('free GitHub CI and packaging build without submodule credentials', () => {
  for (const source of [workflow, releaseWorkflow]) {
    assert.doesNotMatch(source, /pull_request_target|submodule update|SUBMODULE_TOKEN|GH_APP_TOKEN/);
  }
  assert.match(workflow, /Run extension unit tests/);
  assert.match(releaseWorkflow, /runs-on: windows-latest/);
  assert.match(releaseWorkflow, /runs-on: macos-26/);
  assert.match(releaseWorkflow, /run: npm run build:electron/);
  assert.equal(fs.existsSync(path.join(repoRoot, '.gitmodules')), false);
});

test('the normal Electron build uses free mode when optional premium sources are absent', () => {
  assert.equal(packageJson.scripts['build:electron'], 'node scripts/build-electron.js');
  assert.match(packageJson.scripts['build:electron:core-smoke'], /NATIVELY_CORE_SMOKE=1/);
  assert.match(buildScript, /const CORE_SMOKE = process\.env\.NATIVELY_CORE_SMOKE === '1' \|\| !hasPremiumSources;/);
  assert.match(buildScript, /if \(hasPremiumSources && !CORE_SMOKE\)/);
  assert.match(buildScript, /plugins: CORE_SMOKE \? \[coreSmokePremiumExternalPlugin\] : \[\]/);
});

test('core type contracts do not import the private repository', () => {
  const intelligenceEngine = read('electron/IntelligenceEngine.ts');
  const resolver = read('electron/services/resolveCompanySearchProvider.ts');
  const contracts = read('electron/premium/contracts.ts');

  assert.doesNotMatch(intelligenceEngine, /import type .*premium\/electron/);
  assert.doesNotMatch(resolver, /import type .*premium\/electron/);
  assert.match(intelligenceEngine, /from '\.\/premium\/contracts'/);
  assert.match(resolver, /from '\.\.\/premium\/contracts'/);
  assert.match(contracts, /export interface PromptAssemblyResult/);
  assert.match(contracts, /export interface SearchProvider/);
});
