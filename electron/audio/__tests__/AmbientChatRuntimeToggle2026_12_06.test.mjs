// Active-meeting Ambient AI Chat transitions. These are source-contract tests
// because AppState owns Electron/native capture handles and cannot be imported
// into the node test runner without booting Electron. The assertions pin the
// ordering and both platform-neutral capture paths used by macOS and Windows.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const main = fs.readFileSync(path.join(root, 'electron/main.ts'), 'utf8');
const overlay = fs.readFileSync(path.join(root, 'src/components/NativelyInterface.tsx'), 'utf8');
const launcher = fs.readFileSync(path.join(root, 'src/components/Launcher.tsx'), 'utf8');
const settings = fs.readFileSync(path.join(root, 'src/components/SettingsOverlay.tsx'), 'utf8');
const popup = fs.readFileSync(path.join(root, 'src/components/SettingsPopup.tsx'), 'utf8');
const resume = fs.readFileSync(path.join(root, 'src/lib/resumedChat.mjs'), 'utf8');
const phone = fs.readFileSync(path.join(root, 'electron/services/PhoneMirrorService.ts'), 'utf8');
const persistence = fs.readFileSync(path.join(root, 'electron/MeetingPersistence.ts'), 'utf8');
const preload = fs.readFileSync(path.join(root, 'electron/preload.ts'), 'utf8');

function methodBody(signature, nextSignature) {
  const start = main.indexOf(signature);
  assert.ok(start >= 0, `${signature} is missing`);
  const end = nextSignature ? main.indexOf(nextSignature, start) : main.length;
  assert.ok(end > start, `${nextSignature ?? 'end of file'} is missing after ${signature}`);
  return main.slice(start, end);
}

test('the active-meeting toggle is serialized and persists the setting', () => {
  const setter = methodBody('public setAmbientChatEnabled(', 'private async startAudioForMeetingWithoutAudio(');
  assert.match(setter, /settings\.set\('ambientChatEnabled', enabled\)/);
  assert.match(setter, /this\.sendToSettingsSurfaces\('ambient-chat-changed', this\._ambientChatEnabled\)/);
  assert.match(setter, /if \(enabled\) \{[\s\S]*stopAudioForMeetingWithAmbientChat\(\)/);
  assert.match(setter, /else \{[\s\S]*startAudioForMeetingWithoutAudio\(\)/);
  assert.match(setter, /this\._inputSwitchChain\.then\(run, run\)/);
  assert.match(setter, /futureOnly/);
  assert.match(setter, /settings\.set\('ambientChatEnabled', previous\)/);
});

test('Ambient Chat off uses the meeting devices and existing permission path', () => {
  const start = methodBody('private async startAudioForMeetingWithoutAudio(', 'private async stopAudioForMeetingWithAmbientChat(');
  assert.match(start, /ensureMacMicrophoneAccess\('ambient chat off'\)/);
  assert.match(start, /const meetingAudio = this\._meetingAudioRequest/);
  assert.match(start, /this\.followedInputDeviceId\(meetingAudio\.inputDeviceId\)/);
  assert.match(start, /meetingAudio\.outputDeviceId/);
  assert.match(start, /\{ start: false \}/);
  assert.ok(start.indexOf('setupSystemAudioPipeline()') < start.indexOf("startCaptureChannels('ambientChatOff')"));
  assert.match(start, /startDesktopCallSpeakers\(this\.intelligenceManager\.liveMeetingMetadata\(\), generation\)/);
  assert.match(start, /startDefaultOutputWatcher\(\)[\s\S]*startSckReprobeWatcher\(\)[\s\S]*startDefaultInputWatcher\(\)[\s\S]*startOutputRouteMismatchWatcher\(\)/);
  assert.match(start, /const channelsStarted = this\.startCaptureChannels\('ambientChatOff'\)/);
  assert.match(start, /!channelsStarted\.mic && !channelsStarted\.system/);
});

test('Ambient Chat on tears down both channels, STT, and route watchers before settling', () => {
  const stop = methodBody('private async stopAudioForMeetingWithAmbientChat(');
  for (const call of [
    'stopDefaultOutputWatcher()',
    'stopSckReprobeWatcher()',
    'stopDefaultInputWatcher()',
    'stopDesktopCallSpeakers()',
    'dyingSystemCapture?.destroy()',
    'dyingMicrophoneCapture?.destroy()',
    'this.googleSTT.stop()',
    'this.googleSTT_User.stop()',
  ]) {
    assert.match(stop, new RegExp(call.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `${call} is missing`);
  }
  assert.match(stop, /this\.systemAudioCapture = null;[\s\S]*this\.microphoneCapture = null;/);
  assert.match(stop, /this\.setMeetingWithoutAudio\(true\)/);
  assert.match(stop, /this\.meetingAutoStop\.start\(\{ ambientChat: true/);
  assert.match(stop, /this\.sttGap\.endMeeting\(\)/);
  assert.match(stop, /this\.googleSTT\?\.finalize\?\.\(\)/);
  assert.match(stop, /this\.googleSTT_User\?\.finalize\?\.\(\)/);
  assert.match(stop, /await new Promise\(resolve => setTimeout\(resolve, 250\)\)/);
  assert.match(stop, /teardownErrors\.length > 0/);
  assert.ok(stop.indexOf('this.setMeetingWithoutAudio(true)') < stop.indexOf('dyingSystemCapture?.destroy()'));
});

test('the quick-settings menu exposes the control and the outer overlay stays unchanged', () => {
  assert.doesNotMatch(overlay, /Ambient Chat controls both microphone|ambientChatTransitioning|data-on=\{String\(ambientChat\.on\)\}/);
  assert.match(popup, /key: 'ambient-chat'/);
  assert.match(popup, /label: 'Ambient Chat'/);
  assert.match(popup, /ambientChatChecked/);
  assert.match(popup, /Controls microphone and system\/interviewer audio/);
  assert.doesNotMatch(launcher, /Ambient Chat Toggle Pill|ambientChatEnabled/);
  assert.match(settings, /ambientChatEnabled/);
  assert.match(settings, /onAmbientChatChanged/);
  assert.match(preload, /onAmbientChatChanged/);
  assert.match(preload, /ambient-chat-changed/);
});

test('resume restores the saved chat text and screenshot previews to both surfaces', () => {
  assert.ok(main.includes('await this.materializeResumedChatImages(resumeBase.meetingId, resumedChatFrom(resumeBase.usage))'));
  assert.match(main, /PhoneMirrorService\.getInstance\(\)\.restoreMeetingChat\(resumedChat/);
  assert.match(main, /restoreMeetingTranscript\(resumeBase\.transcript/);
  assert.match(persistence, /this\.session\.restoreMeetingContext\?\.\(this\.resumeBase\.transcript\)/);
  assert.match(phone, /restoreMeetingChat\(entries/);
  assert.match(phone, /restoreMeetingTranscript\(entries/);
  assert.match(phone, /if \(question \|\| images\.length\)/);
  assert.match(phone, /type: 'transcript-history'/);
  assert.match(resume, /screenshotPreviews: entry\.images/);
});

test('rapid off → on → off runs one transition at a time and keeps the same meeting generation', async () => {
  const { transformSync } = await import('esbuild');
  const setter = methodBody('public setAmbientChatEnabled(', '  /**\n   * Ambient AI Chat turned off');
  const js = transformSync(`class TestApp { ${setter} } globalThis.TestApp = TestApp;`, { loader: 'ts' }).code;
  const { runInNewContext } = await import('node:vm');
  const events = [];
  const globals = {
    console,
    SettingsManager: { getInstance: () => ({ set: (_key, value) => { events.push(['preference', value]); return true; } }) },
  };
  runInNewContext(js, globals);
  const app = Object.assign(new globals.TestApp(), {
    _ambientChatEnabled: true,
    _meetingGeneration: 7,
    _inputSwitchChain: Promise.resolve(),
    isMeetingActive: true,
    async startAudioForMeetingWithoutAudio() {
      events.push(['start', this._meetingGeneration]);
      await Promise.resolve();
      events.push(['started', this._meetingGeneration]);
    },
    async stopAudioForMeetingWithAmbientChat() {
      events.push(['stop', this._meetingGeneration]);
      await Promise.resolve();
      events.push(['stopped', this._meetingGeneration]);
    },
    sendToSettingsSurfaces() {},
  });
  const results = await Promise.all([
    app.setAmbientChatEnabled(false),
    app.setAmbientChatEnabled(true),
    app.setAmbientChatEnabled(false),
  ]);
  assert.ok(results.every(result => result.success));
  assert.deepEqual(events, [
    ['preference', false], ['start', 7], ['started', 7],
    ['preference', true], ['stop', 7], ['stopped', 7],
    ['preference', false], ['start', 7], ['started', 7],
  ]);
  assert.equal(app.isMeetingActive, true);
});
