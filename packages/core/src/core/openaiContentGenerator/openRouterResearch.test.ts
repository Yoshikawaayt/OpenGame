import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Config } from '../../config/config.js';
import { OpenAICompatAudioService } from '../../services/assetAudioService.js';
import { GameTypeClassifierTool } from '../../tools/game-type-classifier.js';
import { GenerateGDDTool } from '../../tools/generate-gdd.js';
import { AuthType } from '../contentGenerator.js';
import { EnhancedErrorHandler } from './errorHandler.js';
import { ContentGenerationPipeline } from './pipeline.js';
import { OpenRouterOpenAICompatibleProvider } from './provider/openrouter.js';
import { sendAuxiliaryChat } from './auxiliaryChat.js';
import { startOpenRouterUsage } from './openRouterUsage.js';

const endpoint = 'https://openrouter.ai/api/v1';
const model = 'openai/gpt-6.2-sol';
const cacheFlag = 'OPENGAME_ENABLE_OPENROUTER_EXPLICIT_CACHE';
const logFlag = 'OPENGAME_ENABLE_OPENROUTER_USAGE_LOG';
const mainFlag = 'OPENGAME_ENABLE_INFRA_OPTIMIZATION';
const usage = {
  prompt_tokens: 2000,
  completion_tokens: 60,
  total_tokens: 2060,
  prompt_tokens_details: { cached_tokens: 1500, cache_write_tokens: 400 },
  completion_tokens_details: { reasoning_tokens: 42 },
  cost: 0.0018,
};
const payload = {
  model,
  messages: [
    { role: 'system' as const, content: 'shared instructions' },
    { role: 'user' as const, content: 'private game idea' },
  ],
};

describe('OpenRouter research controls', () => {
  let dir: string;
  let file: string;
  let cli: Config;
  const readLog = () =>
    readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'opengame-usage-'));
    file = join(dir, 'usage', 'openrouter-session.jsonl');
    cli = {
      getSessionId: () => 'session',
      getProjectRoot: () => dir,
      getCliVersion: () => 'test',
      storage: { getProjectDir: () => dir },
    } as unknown as Config;
    vi.stubEnv(mainFlag, 'true');
    vi.stubEnv(cacheFlag, 'true');
    vi.stubEnv(logFlag, 'true');
    vi.stubEnv('OPENGAME_ENABLE_OPENROUTER_STICKY_ROUTING', 'false');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });

  function pipeline(modelName = model) {
    const config = {
      authType: AuthType.USE_OPENAI,
      baseUrl: endpoint,
      apiKey: 'dummy',
      model: modelName,
    };
    return new ContentGenerationPipeline({
      cliConfig: cli,
      contentGeneratorConfig: config,
      provider: new OpenRouterOpenAICompatibleProvider(config, cli),
      errorHandler: new EnhancedErrorHandler(() => true),
    });
  }

  it('adds a system breakpoint without mutating history, parameters or tools', () => {
    const config = {
      authType: AuthType.USE_OPENAI,
      model,
      baseUrl: endpoint,
      disableCacheControl: false,
    };
    const router = new OpenRouterOpenAICompatibleProvider(config, cli);
    const request = {
      ...payload,
      temperature: 0.7,
      tools: [{ type: 'function' as const, function: { name: 'edit' } }],
    };
    const original = structuredClone(request);
    expect(router.buildRequest(request, 'id')).toStrictEqual({
      ...original,
      messages: [
        {
          role: 'system',
          content: [
            {
              type: 'text',
              text: 'shared instructions',
              prompt_cache_breakpoint: { mode: 'explicit' },
            },
          ],
        },
        original.messages[1],
      ],
    });
    expect(request).toStrictEqual(original);
    const custom = { ...request, prompt_cache_options: { mode: 'explicit' } };
    expect(router.buildRequest(custom, 'id')).toStrictEqual(custom);
    config.disableCacheControl = true;
    expect(router.buildRequest(request, 'id')).toStrictEqual(original);
  });

  it.each([
    'anthropic/claude-sonnet-4.5',
    'google/gemini-3-pro',
    'qwen/qwen3-coder',
    'openrouter/auto',
    'openai/gpt-5.5',
    'other/gpt-6.2-sol',
  ])('passes through %s on both paths', async (name) => {
    const request = { ...payload, model: name };
    const router = new OpenRouterOpenAICompatibleProvider(
      { authType: AuthType.USE_OPENAI, model: name, baseUrl: endpoint },
      cli,
    );
    expect(router.buildRequest(request, 'id')).toStrictEqual(request);
    await sendAuxiliaryChat(
      cli,
      endpoint,
      'generate-gdd',
      request,
      async (body) => {
        expect(body).toBe(JSON.stringify(request));
        return Response.json({ usage: { cost: 0 } });
      },
    );
    expect(readLog()).toMatchObject([
      {
        requested_model: name,
        cost_credits: 0,
        cache_hit_rate: null,
        cache_write_tokens: null,
      },
    ]);
  });

  it('measures the unoptimized non-streaming baseline and omits private data', async () => {
    vi.stubEnv(mainFlag, 'false');
    const fetch = vi.fn().mockResolvedValue(
      Response.json({
        id: 'gen-1',
        model,
        provider: 'test-provider',
        choices: [
          {
            message: { role: 'assistant', content: 'private answer' },
            finish_reason: 'stop',
          },
        ],
        usage,
      }),
    );
    vi.stubGlobal('fetch', fetch);
    const result = await pipeline().execute(
      {
        model,
        contents: 'private game idea',
        config: { systemInstruction: 'shared instructions' },
      },
      'id',
    );
    expect(result.candidates?.[0].content?.parts?.[0].text).toBe(
      'private answer',
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0][1].body).messages[0]).toStrictEqual(
      payload.messages[0],
    );
    expect(readLog()).toMatchObject([
      {
        source: 'agent',
        streaming: false,
        status: 'completed',
        model,
        provider: 'test-provider',
        response_id: 'gen-1',
        prompt_tokens: 2000,
        completion_tokens: 60,
        total_tokens: 2060,
        cached_tokens: 1500,
        cache_write_tokens: 400,
        reasoning_tokens: 42,
        cost_credits: 0.0018,
        cache_hit_rate: 0.75,
      },
    ]);
    expect(readFileSync(file, 'utf8')).not.toMatch(
      /private|dummy|shared instructions/,
    );
  });

  it('records the final cumulative snapshot once per stream, even for non-GPT models', async () => {
    const name = 'qwen/qwen3-coder';
    const events = [
      {
        id: 'gen-stream',
        model: name,
        provider: 'example',
        choices: [{ delta: { content: 'ok' } }],
      },
      {
        choices: [{ delta: {}, finish_reason: 'stop' }],
        usage: { ...usage, completion_tokens: 59 },
      },
      { choices: [], usage },
    ];
    const sse =
      events
        .map((event) => 'data: ' + JSON.stringify(event) + '\n\n')
        .join('') + 'data: [DONE]\n\n';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(sse, {
          headers: { 'content-type': 'text/event-stream' },
        }),
      ),
    );
    const stream = await pipeline(name).executeStream(
      { model: name, contents: 'hello' },
      'one',
    );
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    expect(chunks[0].candidates?.[0].content?.parts?.[0].text).toBe('ok');
    expect(readLog()).toMatchObject([
      {
        status: 'completed',
        streaming: true,
        model: name,
        provider: 'example',
        response_id: 'gen-stream',
        total_tokens: 2060,
        completion_tokens: 60,
        cost_credits: 0.0018,
      },
    ]);
  });

  it('keeps all three auxiliary tool inputs and results identical apart from cache metadata', async () => {
    const abc = 'X:1\nT:test\nM:4/4\nL:1/4\nK:C\nCDEF|';
    const answers = ['{"archetype":"platformer"}', 'game design', abc];
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const override = { apiKey: 'dummy', baseUrl: endpoint, modelName: model };
    const run = async () => {
      for (const content of answers)
        fetch.mockResolvedValueOnce(
          Response.json({ choices: [{ message: { content } }], usage }),
        );
      const signal = new AbortController().signal;
      const classification = await new GameTypeClassifierTool(cli, override)
        .build({ game_description: 'test idea' })
        .execute(signal);
      const design = await new GenerateGDDTool(cli, override)
        .build({ raw_user_requirement: 'test idea', archetype: 'platformer' })
        .execute(signal);
      const audio = await new OpenAICompatAudioService({
        ...override,
        modelNameChat: model,
        modelType: 'openai-compat',
      }).generateABC(
        {
          type: 'audio',
          key: 'song',
          audioType: 'bgm',
          description: 'test idea',
        },
        cli,
      );
      expect(classification.error).toBeUndefined();
      expect(design.error).toBeUndefined();
      expect(audio).toBe(abc);
      return [classification, design, audio];
    };
    vi.stubEnv(cacheFlag, 'false');
    vi.stubEnv(logFlag, 'false');
    const baseline = await run();
    expect(existsSync(file)).toBe(false);
    vi.stubEnv(cacheFlag, 'true');
    vi.stubEnv(logFlag, 'true');
    expect(await run()).toStrictEqual(baseline);
    expect(fetch).toHaveBeenCalledTimes(6);
    for (let i = 0; i < 3; i++) {
      const original = JSON.parse(fetch.mock.calls[i][1].body);
      const changed = JSON.parse(fetch.mock.calls[i + 3][1].body);
      expect(changed).toStrictEqual({
        ...original,
        messages: [
          {
            role: 'system',
            content: [
              {
                type: 'text',
                text: original.messages[0].content,
                prompt_cache_breakpoint: { mode: 'explicit' },
              },
            ],
          },
          original.messages[1],
        ],
        prompt_cache_options: { mode: 'explicit' },
      });
    }
    expect(readLog().map((row) => row.source)).toEqual([
      'classify-game-type',
      'generate-gdd',
      'generate-abc',
    ]);
  });

  it('preserves the complete tool exchange on the SDK wire and tolerates unwritable logs', async () => {
    const fetch = vi.fn().mockImplementation(async () =>
      Response.json({
        id: 'gen-test',
        model,
        choices: [
          {
            message: { role: 'assistant', content: 'done' },
            finish_reason: 'stop',
          },
        ],
        usage,
      }),
    );
    vi.stubGlobal('fetch', fetch);
    const generator = pipeline();
    const input = {
      model,
      config: {
        systemInstruction: 'shared instructions',
        tools: [
          {
            functionDeclarations: [{ name: 'read', description: 'read file' }],
          },
        ],
      },
      contents: [
        { role: 'user', parts: [{ text: 'private game idea' }] },
        {
          role: 'model',
          parts: [
            {
              functionCall: { id: 'call-1', name: 'read', args: { file: 'a' } },
            },
          ],
        },
        {
          role: 'user',
          parts: [
            {
              functionResponse: {
                id: 'call-1',
                name: 'read',
                response: { output: 'file content' },
              },
            },
          ],
        },
      ],
    };
    vi.stubEnv(cacheFlag, 'false');
    await generator.execute(input, 'one');
    vi.stubEnv(cacheFlag, 'true');
    await generator.execute(input, 'two');
    const original = JSON.parse(fetch.mock.calls[0][1].body);
    const changed = JSON.parse(fetch.mock.calls[1][1].body);
    expect(changed.messages[0].content[0].prompt_cache_breakpoint).toEqual({
      mode: 'explicit',
    });
    changed.messages[0].content = changed.messages[0].content[0].text;
    expect(changed).toStrictEqual(original);
    expect(original.messages.at(-1)).toMatchObject({
      role: 'tool',
      tool_call_id: 'call-1',
      content: 'file content',
    });
    expect(readLog().map((row) => row.system_breakpoint)).toEqual([
      false,
      true,
    ]);
    vi.spyOn(cli.storage, 'getProjectDir').mockReturnValue(file);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const result = await generator.execute(input, 'three');
    expect(result.candidates?.[0].content?.parts?.[0].text).toBe('done');
    expect(warn).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('keeps endpoints isolated and preserves failure and cancellation behavior', async () => {
    await sendAuxiliaryChat(
      cli,
      'https://openrouter.ai.example.com/api/v1',
      'generate-gdd',
      payload,
      async (body) => {
        expect(body).toBe(JSON.stringify(payload));
        return Response.json({ usage });
      },
    );
    expect(existsSync(file)).toBe(false);
    await expect(
      sendAuxiliaryChat(
        cli,
        endpoint,
        'generate-gdd',
        payload,
        async () => new Response('private error', { status: 400 }),
      ),
    ).rejects.toThrow('API Request Failed: 400 - private error');
    const stream = startOpenRouterUsage(cli, endpoint, 'agent', payload);
    stream?.finish('cancelled');
    stream?.finish('completed');
    expect(readLog()).toMatchObject([
      { status: 'error', cost_credits: null },
      { status: 'cancelled', total_tokens: null },
    ]);
    expect(readFileSync(file, 'utf8')).not.toContain('private error');
  });
});
