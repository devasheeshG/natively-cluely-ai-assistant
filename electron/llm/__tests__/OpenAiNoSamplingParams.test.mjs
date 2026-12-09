// electron/llm/__tests__/OpenAiNoSamplingParams.test.mjs
//
// Regression guard for the OpenAI `temperature` 400 bug (users reported OpenAI
// failing even with a correct API key).
//
// OpenAI reasoning models — the gpt-5 family (incl. the DEFAULT model gpt-5.4)
// and the o-series (o1/o3/o4) — accept ONLY the default temperature (1) and
// reject custom temperature/seed/top_p/penalties with a 400:
//   "Unsupported value: 'temperature' does not support 0.2 with this model.
//    Only the default (1) value is supported."
// (OpenAI docs, verified 2026-06 via developers.openai.com — reasoning models
// are steered by reasoning_effort, not sampling params.)
//
// The streaming path used to send `temperature: 0.2, seed: 7` to every OpenAI
// model, so the default gpt-5.4 400'd on the first prompt. The product decision
// is to use the API default temperature for ALL OpenAI models (don't send
// temperature/seed at all). This test captures the EXACT request body sent to
// openaiClient.chat.completions.create at all three OpenAI call sites and asserts
// no sampling param is present — so a future edit that copies the Groq/DeepSeek
// (temperature+seed) block onto the OpenAI call fails HERE in CI instead of in
// production. See the OPENAI_NO_SAMPLING_PARAMS markers in LLMHelper.ts.
//
// Note: imports the compiled class from dist-electron (run `npm run build:electron`
// first, as the other __tests__ do). `private` is TS-only and erased in the
// emitted JS, so we can call the methods directly. We build the instance via
// Object.create(prototype) rather than `new LLMHelper(...)`: the real constructor
// pulls in ModelVersionManager → Electron's `app.getPath`, which is absent under
// the plain `node --test` runner this suite uses. The three OpenAI methods only
// touch openaiClient, isLocalOnlyMode, rateLimiters, and a few pure prototype
// helpers (assertOutboundScopes/scopesForPayload/getOpenAiPromptCacheKey), so a
// minimal hand-built instance exercises the exact request body they emit.

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import OpenAI from 'openai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const modPath = path.resolve(__dirname, '../../../dist-electron/electron/LLMHelper.js');
const { LLMHelper } = await import(pathToFileURL(modPath).href);

// Params a reasoning model rejects with a 400 — none may appear on an OpenAI body.
const FORBIDDEN_SAMPLING_PARAMS = [
  'temperature',
  'seed',
  'top_p',
  'presence_penalty',
  'frequency_penalty',
  'logprobs',
  'top_logprobs',
];

// A stub OpenAI client that records every chat.completions.create body and
// returns a shape valid for both streaming and non-streaming callers.
function makeCapturingOpenAiClient(captured) {
  return {
    chat: {
      completions: {
        create: async (body) => {
          captured.push(body);
          if (body.stream) {
            return (async function* () { /* empty stream */ })();
          }
          return { choices: [{ message: { content: '' } }] };
        },
      },
    },
  };
}

async function drain(asyncGen) {
  for await (const _ of asyncGen) { /* consume */ }
}

// Build a minimal LLMHelper with the prototype methods but without running the
// Electron-dependent constructor. Only the fields the OpenAI paths read are set.
function makeHelperWithStub(captured) {
  const helper = Object.create(LLMHelper.prototype);
  helper.isLocalOnlyMode = false;
  // openai rate limiter: acquire() must resolve immediately and not need real timers.
  helper.rateLimiters = { openai: { acquire: async () => {} } };
  helper.openaiClient = makeCapturingOpenAiClient(captured);
  return helper;
}

describe('OpenAI requests omit ALL sampling params (default temperature for all models)', () => {
  test('streamWithOpenai / streamWithOpenaiMultimodal / generateWithOpenai send no temperature/seed/top_p', async () => {
    const captured = [];
    const helper = makeHelperWithStub(captured);

    // Drive all three OpenAI call sites with the DEFAULT reasoning model id.
    await drain(helper.streamWithOpenai('hi', 'sys', 'gpt-5.4'));
    await drain(helper.streamWithOpenaiMultimodal('hi', [], 'sys', 'gpt-5.4'));
    await helper.generateWithOpenai('hi', 'sys', undefined, 'gpt-5.4');

    assert.equal(captured.length, 3, 'all three OpenAI call sites were exercised');

    for (const body of captured) {
      assert.equal(body.model, 'gpt-5.4', 'request used the model under test');
      for (const key of FORBIDDEN_SAMPLING_PARAMS) {
        assert.ok(
          !(key in body),
          `OpenAI request must NOT send '${key}' — reasoning models 400 on non-default sampling. ` +
          `Body keys: [${Object.keys(body).join(', ')}]`,
        );
      }
      // The legitimate params we DO expect must still be there.
      assert.ok('max_completion_tokens' in body, 'output cap must still be sent');
      assert.ok('messages' in body, 'messages must still be sent');
    }
  });

  test('same holds for o-series and original gpt-5 reasoning models', async () => {
    for (const model of ['o3', 'o1-mini', 'gpt-5', 'gpt-5.5']) {
      const captured = [];
      const helper = makeHelperWithStub(captured);

      await drain(helper.streamWithOpenai('hi', 'sys', model));

      assert.equal(captured.length, 1);
      for (const key of FORBIDDEN_SAMPLING_PARAMS) {
        assert.ok(!(key in captured[0]), `${model}: must not send '${key}'`);
      }
    }
  });
});

test('OpenAI sends the configured service tier for text and multimodal answers', async () => {
  const key = '__nativelySettingsManagerV1__';
  const previous = globalThis[key];
  try {
    const captured = [];
    const helper = makeHelperWithStub(captured);
    globalThis[key] = { get: name => name === 'openaiResponseTier' ? 'priority' : undefined };
    await drain(helper.streamWithOpenai('question', 'sys', 'gpt-5.4'));
    await drain(helper.streamWithOpenaiMultimodal('question', [], 'sys', 'gpt-5.4'));
    assert.deepEqual(captured.map(body => body.service_tier), ['priority', 'priority']);
  } finally {
    if (previous) globalThis[key] = previous;
    else delete globalThis[key];
  }
});

function openAiSse(...events) {
  const body = events.map(event => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join('');
  return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
}

function makeUltrafastHelper(fetch) {
  const helper = makeHelperWithStub([]);
  helper.openaiClient = new OpenAI({ apiKey: 'fixture', baseURL: 'https://api.openai.com/v1', maxRetries: 0, fetch });
  helper.getOpenAiResponseTier = () => 'ultrafast';
  return helper;
}

const ULTRAFAST_MODEL = 'gpt-6.2-sol';
const OPENAI_RESPONSE_DONE = { type: 'response.completed', response: { status: 'completed' } };

async function readStream(stream) {
  let text = '';
  for await (const delta of stream) text += delta;
  return text;
}

test('Ultrafast uses the Responses endpoint in all three OpenAI answer paths and sends screenshot bytes', async t => {
  const temp = await mkdtemp(path.join(tmpdir(), 'natively-ultrafast-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const imagePaths = [path.join(temp, 'first.png'), path.join(temp, 'second.png')];
  await Promise.all(imagePaths.map((file, i) => writeFile(file, `screenshot ${i}`)));

  const requests = [];
  const helper = makeUltrafastHelper(async (url, init) => {
    const body = JSON.parse(init.body);
    requests.push({ url: String(url), body });
    if (body.stream) {
      return openAiSse(
        { type: 'response.reasoning_text.delta', delta: 'private' },
        { type: 'response.output_text.delta', delta: 'stream' },
        { type: 'response.output_text.delta', delta: 'ed' },
        OPENAI_RESPONSE_DONE,
      );
    }
    return Response.json({ object: 'response', status: 'completed', output: [
      { type: 'message', content: [{ type: 'output_text', text: 'complete' }] },
    ] });
  });
  // Use the same image bytes and MIME type contract as the image processor without loading native modules.
  helper.processImage = async file => ({ mimeType: 'image/png', data: await readFile(file, 'base64') });

  const question = 'Question with prior conversation';
  assert.equal(await readStream(helper.streamWithOpenai(question, 'instructions', ULTRAFAST_MODEL)), 'streamed');
  assert.equal(await readStream(helper.streamWithOpenaiMultimodal(question, imagePaths, 'instructions', ULTRAFAST_MODEL)), 'streamed');
  assert.equal(await helper.generateWithOpenai(question, 'instructions', imagePaths, ULTRAFAST_MODEL), 'complete');

  const imageParts = imagePaths.map((_, i) => ({
    type: 'input_image', detail: 'high', image_url: `data:image/png;base64,${Buffer.from(`screenshot ${i}`).toString('base64')}`,
  }));
  assert.equal(requests.length, 3);
  for (const [i, { url, body }] of requests.entries()) {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(body.service_tier, 'ultrafast');
    assert.equal(body.store, false);
    assert.equal(body.model, ULTRAFAST_MODEL);
    assert.equal(body.instructions, 'instructions');
    assert.equal(body.stream === true, i < 2);
    assert.ok(body.max_output_tokens > 0);
    assert.ok(body.prompt_cache_key);
    assert.deepEqual(body.input, [{ role: 'user', content: [{ type: 'input_text', text: question }, ...(i ? imageParts : [])] }]);
    for (const key of [...FORBIDDEN_SAMPLING_PARAMS, 'messages', 'max_completion_tokens']) assert.ok(!(key in body));
  }
});

test('Ultrafast reports provider failure, incomplete output and early EOF', async () => {
  const cases = [
    [openAiSse({ type: 'response.failed', response: { status: 'failed', error: { message: 'Tier unavailable' } } }), /Tier unavailable/],
    [openAiSse({ type: 'response.incomplete', response: { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } } }), /max_output_tokens/],
    [openAiSse({ type: 'response.output_text.delta', delta: 'partial' }), /ended before completion/],
    [openAiSse({ type: 'error', message: 'Stream rejected' }), /Stream rejected/],
  ];
  for (const [response, error] of cases) {
    const helper = makeUltrafastHelper(async () => response);
    await assert.rejects(drain(helper.streamWithOpenai('question', undefined, ULTRAFAST_MODEL)), error);
  }
});

test('Ultrafast stops consuming tokens after cancellation and skips a pre-cancelled request', async () => {
  const controller = new AbortController();
  let requests = 0;
  const helper = makeUltrafastHelper(async (_url, init) => {
    requests++;
    assert.ok(init.signal);
    return openAiSse({ type: 'response.output_text.delta', delta: 'one' }, { type: 'response.output_text.delta', delta: 'two' }, OPENAI_RESPONSE_DONE);
  });
  const stream = helper.streamWithOpenai('question', undefined, ULTRAFAST_MODEL, controller.signal);
  assert.deepEqual(await stream.next(), { done: false, value: 'one' });
  controller.abort();
  assert.deepEqual(await stream.next(), { done: true, value: undefined });
  await drain(helper.streamWithOpenai('question', undefined, ULTRAFAST_MODEL, controller.signal));
  assert.equal(requests, 1);
});

test('custom Responses providers extract JSON answers and only stream user-visible deltas', () => {
  const helper = makeHelperWithStub([]);
  const output = { type: 'message', content: [{ type: 'output_text', text: 'answer' }] };
  assert.equal(helper.extractFromCommonFormats({ object: 'response', output: [{ type: 'reasoning' }, output] }), 'answer');
  assert.equal(helper.parseStreamLine('data: {"type":"response.output_text.delta","delta":"answer"}'), 'answer');
  assert.equal(helper.parseStreamLine('data: {"type":"response.reasoning_text.delta","delta":"private"}'), '');
  assert.equal(helper.parseStreamLine('data: {"type":"response.completed","response":{"output":[]}}'), '');
  assert.throws(() => helper.parseStreamLine('data: {"type":"response.failed","response":{"error":{"message":"Tier unavailable"}}}'), /Tier unavailable/);
});

test('OpenAI Completions and Ultrafast reject a missing screenshot before sending a request', async t => {
  const temp = await mkdtemp(path.join(tmpdir(), 'natively-openai-missing-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  let requests = 0;
  const helper = makeUltrafastHelper(async () => {
    requests++;
    throw new Error('Provider must not be called with a missing attachment');
  });
  helper.imageProfileFor = () => 'balanced';
  const missing = path.join(temp, 'missing.png');
  for (const tier of ['default', 'ultrafast']) {
    helper.getOpenAiResponseTier = () => tier;
    await assert.rejects(readStream(helper.streamWithOpenaiMultimodal('check it', [missing], undefined, ULTRAFAST_MODEL)),
      /image attachment could not be read or resized/);
  }
  assert.equal(requests, 0);
});

test('OpenAI refuses more than its supported number of screenshots without reading files', async () => {
  const helper = makeHelperWithStub([]);
  helper.processImage = () => { throw new Error('Do not read any file'); };
  await assert.rejects(helper.buildOpenAiRequestImages(Array(1501).fill('shot.png'), ULTRAFAST_MODEL, 'question'), /1,500 images per request/);
});

test('OpenAI accounts for image tokens together with the full transcript', async () => {
  const helper = makeHelperWithStub([]);
  helper.processImage = async () => ({ mimeType: 'image/jpeg', data: 'YQ==', width: 1536, height: 1536 });
  const parts = await helper.buildOpenAiRequestImages(['shot.png'], 'gpt-4o-mini', 'Question');
  assert.equal(parts[0].image_url.detail, 'high');
  await assert.rejects(
    helper.buildOpenAiRequestImages(Array(40).fill('shot.png'), 'gpt-4o-mini', 'Transcript. '.repeat(1000)),
    /text and screenshots are estimated to exceed/,
  );
});
