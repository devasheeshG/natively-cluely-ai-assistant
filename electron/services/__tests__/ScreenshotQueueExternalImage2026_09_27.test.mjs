import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import Module from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../');
const bundlePath = process.env.SCREENSHOT_HELPER_BUNDLE
  ? path.resolve(process.env.SCREENSHOT_HELPER_BUNDLE)
  : path.resolve(repoRoot, 'dist-electron/electron/ScreenshotHelper.js');

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'natively-shot-queue-'));
const electronStub = {
  app: { getPath: () => userDataDir, isReady: () => true, on: () => {} },
  desktopCapturer: { getSources: async () => [] },
  screen: { getPrimaryDisplay: () => ({}), getAllDisplays: () => [] },
  systemPreferences: { getMediaAccessStatus: () => 'granted' },
};
const originalLoad = Module._load;
let ScreenshotHelper;

before(async () => {
  Module._load = function (request, parent, isMain) {
    if (request === 'electron') return electronStub;
    return originalLoad.call(this, request, parent, isMain);
  };
  ({ ScreenshotHelper } = await import(pathToFileURL(bundlePath).href));
});

after(() => {
  Module._load = originalLoad;
  fs.rmSync(userDataDir, { recursive: true, force: true });
});

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 3), Buffer.from([0xff, 0xd9])]);

describe('external images join the screenshot queue', () => {
  test('saved under chat-screenshots/pending with our name and extension, bytes intact', async () => {
    const helper = new ScreenshotHelper();
    const p = await helper.addExternalImage(JPEG, 'jpg');
    assert.equal(path.dirname(p), path.join(userDataDir, 'chat-screenshots', 'pending'));
    assert.match(path.basename(p), /^[0-9a-f-]{36}\.jpg$/);
    assert.ok(fs.readFileSync(p).equals(JPEG));
    assert.deepEqual(helper.getScreenshotQueue(), [p]);
    const png = await helper.addExternalImage(JPEG, 'png');
    assert.ok(png.endsWith('.png'));
    helper.clearQueues();
  });

  test('one tray retains all drafts until they are removed', async () => {
    const helper = new ScreenshotHelper();
    const paths = [];
    for (let i = 0; i < 25; i++) paths.push(await helper.addExternalImage(JPEG, 'jpg'));
    assert.deepEqual(helper.getScreenshotQueue(), paths);
    for (const file of paths) assert.ok(fs.existsSync(file));
    helper.clearQueues();
  });

  test('a no-save image stays available after send, but cannot be removed from the tray', async () => {
    const helper = new ScreenshotHelper();
    const file = await helper.addExternalImage(JPEG, 'jpg');
    assert.equal(helper.markSent(file), false, 'no persistent archive for this image');
    assert.deepEqual(helper.getScreenshotQueue(), []);
    assert.equal((await helper.deleteScreenshot(file)).success, false);
    assert.ok(fs.existsSync(file));
    assert.equal((await helper.deleteScreenshot(path.join(userDataDir, 'natively.db'))).success, false);
    helper.clearQueues();
  });

  test('a name prefix marks where the image came from; anything path-like is refused', async () => {
    const helper = new ScreenshotHelper();
    const p = await helper.addExternalImage(JPEG, 'jpg', { namePrefix: 'phone-' });
    assert.match(path.basename(p), /^phone-[0-9a-f-]{36}\.jpg$/);
    assert.equal(path.dirname(p), path.join(userDataDir, 'chat-screenshots', 'pending'));
    for (const bad of ['../', 'a/b', 'x\\y', 'phone .']) {
      await assert.rejects(helper.addExternalImage(JPEG, 'jpg', { namePrefix: bad }), /Invalid image name prefix/);
    }
    assert.deepEqual(helper.getScreenshotQueue(), [p]);
    helper.clearQueues();
  });

  test('deleting one leaves the rest of the queue in order', async () => {
    const helper = new ScreenshotHelper();
    const a = await helper.addExternalImage(JPEG, 'jpg');
    const b = await helper.addExternalImage(JPEG, 'jpg');
    const c = await helper.addExternalImage(JPEG, 'jpg');
    assert.deepEqual(await helper.deleteScreenshot(b), { success: true });
    assert.deepEqual(helper.getScreenshotQueue(), [a, c]);
    helper.clearQueues();
  });
});
