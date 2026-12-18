import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GenerateContentConfig } from '@google/genai';
import type OpenAI from 'openai';
import type { Config } from '../../config/config.js';
import { AuthType, type ContentGeneratorConfig } from '../contentGenerator.js';
import { GeminiChat } from '../geminiChat.js';
import { DefaultOpenAICompatibleProvider } from './provider/default.js';
import { OpenRouterOpenAICompatibleProvider } from './provider/openrouter.js';

describe('OpenGame infrastructure opt-in', () => {
  let config: ContentGeneratorConfig;
  let cli: Config;
  let provider: DefaultOpenAICompatibleProvider;
  const flag = 'OPENGAME_ENABLE_INFRA_OPTIMIZATION';
  const stickyFlag = 'OPENGAME_ENABLE_OPENROUTER_STICKY_ROUTING';
  const request: OpenAI.Chat.ChatCompletionCreateParams = {
    model: 'gpt-5.5',
    messages: [
      { role: 'system', content: 'rules' },
      { role: 'user', content: 'game' },
    ],
    stream: true,
    stream_options: { include_usage: true },
    temperature: 0.7,
    tools: [{ type: 'function', function: { name: 'edit' } }],
  };
  const a = { name: 'z', description: 'edit' };
  const b = { name: 'a', description: 'test' };

  beforeEach(() => {
    vi.stubEnv(flag, 'true');
    vi.stubEnv(stickyFlag, 'false');
    vi.stubEnv('OPENGAME_ENABLE_OPENROUTER_EXPLICIT_CACHE', 'false');
    config = {
      authType: AuthType.USE_OPENAI,
      model: request.model,
      apiKey: 'test',
      baseUrl: 'https://api.openai.com/v1',
    };
    cli = {
      getContentGeneratorConfig: () => config,
      getCliVersion: () => 'test',
      getSessionId: () => 'session-one',
    } as Config;
    provider = new DefaultOpenAICompatibleProvider(config, cli);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function refresh() {
    const generation: GenerateContentConfig = {
      tools: [{ functionDeclarations: [a, b] }],
    };
    new GeminiChat(cli, generation).setTools([
      { functionDeclarations: [b, a] },
    ]);
    return generation.tools;
  }

  it.each([undefined, 'false', '1'])('preserves defaults for %s', (value) => {
    vi.stubEnv(flag, value);
    expect(provider.buildRequest(request, 'id')).toStrictEqual(request);
    expect(provider.buildClient().fetchOptions).toBeUndefined();
    expect(refresh()).toEqual([{ functionDeclarations: [b, a] }]);
  });

  it('leaves compatible third-party endpoints alone', () => {
    config.baseUrl = 'https://api.openai.com.example.org/v1';
    expect(provider.buildRequest(request, 'id')).toStrictEqual(request);
    expect(provider.buildClient().fetchOptions).toBeUndefined();
    expect(refresh()).toEqual([{ functionDeclarations: [b, a] }]);
  });

  it('adds only a stable cache key despite a new prompt ID and longer history', () => {
    const first = provider.buildRequest(request, 'one');
    expect(first).toStrictEqual({
      ...request,
      prompt_cache_key: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    const more: OpenAI.Chat.ChatCompletionCreateParams = {
      ...request,
      messages: [...request.messages, { role: 'assistant', content: 'ok' }],
    };
    expect(provider.buildRequest(more, 'two')).toStrictEqual({
      ...more,
      prompt_cache_key: first.prompt_cache_key,
    });
    expect(request.prompt_cache_key).toBeUndefined();
  });

  it('respects automatic routing, explicit keys and disabled cache control', () => {
    const sol = { ...request, model: 'gpt-6.2-sol' };
    expect(provider.buildRequest(sol, 'id')).toStrictEqual(sol);
    const keyed = { ...request, prompt_cache_key: 'existing' };
    expect(provider.buildRequest(keyed, 'id')).toStrictEqual(keyed);
    config.disableCacheControl = true;
    expect(provider.buildRequest(request, 'id')).toStrictEqual(request);
  });

  it('preserves order only for identical declarations in one chat', () => {
    expect(refresh()).toEqual([{ functionDeclarations: [a, b] }]);
    const generation: GenerateContentConfig = {
      tools: [{ functionDeclarations: [a, b] }],
    };
    const chat = new GeminiChat(cli, generation);
    for (const declarations of [
      [b, { ...a, description: 'changed' }],
      [a],
      [b, b],
      [a, b],
    ]) {
      const next = [{ functionDeclarations: declarations }];
      chat.setTools(next);
      expect(generation.tools).toBe(next);
    }
  });

  it('shares the direct pool and leaves proxy configuration intact', () => {
    for (const key of ['HTTPS_PROXY', 'HTTP_PROXY', 'ALL_PROXY']) {
      vi.stubEnv(key, undefined);
      vi.stubEnv(key.toLowerCase(), undefined);
    }
    const pool = provider.buildClient().fetchOptions;
    expect(pool).toHaveProperty('dispatcher');
    expect(provider.buildClient().fetchOptions).toStrictEqual(pool);
    config.proxy = 'http://localhost:8080';
    expect(provider.buildClient().fetchOptions).toBeUndefined();
    config.proxy = undefined;
    vi.stubEnv('HTTPS_PROXY', 'http://localhost:8080');
    expect(provider.buildClient().fetchOptions).toBeUndefined();
  });

  describe('OpenRouter', () => {
    const routerRequest = { ...request, model: 'openai/gpt-6.2-sol' };

    beforeEach(() => {
      config.baseUrl = 'https://openrouter.ai/api/v1';
      config.model = routerRequest.model;
    });

    it('uses the existing OpenRouter payload and stable tool order with the main flag', () => {
      const router = new OpenRouterOpenAICompatibleProvider(config, cli);
      expect(router.buildRequest(routerRequest, 'id')).toStrictEqual(
        routerRequest,
      );
      expect(refresh()).toEqual([{ functionDeclarations: [a, b] }]);
      vi.stubEnv(flag, 'false');
      vi.stubEnv(stickyFlag, 'true');
      expect(router.buildRequest(routerRequest, 'id')).toStrictEqual(
        routerRequest,
      );
      expect(router.buildClient().fetchOptions).toBeUndefined();
      expect(refresh()).toEqual([{ functionDeclarations: [b, a] }]);
    });

    it('reuses direct connections at the official endpoint only', () => {
      for (const key of ['HTTPS_PROXY', 'HTTP_PROXY', 'ALL_PROXY']) {
        vi.stubEnv(key, undefined);
        vi.stubEnv(key.toLowerCase(), undefined);
      }
      const router = new OpenRouterOpenAICompatibleProvider(config, cli);
      const pool = router.buildClient().fetchOptions;
      expect(pool).toHaveProperty('dispatcher');
      expect(router.buildClient().fetchOptions).toStrictEqual(pool);
      config.proxy = 'http://localhost:8080';
      expect(router.buildClient().fetchOptions).toBeUndefined();
      config.proxy = undefined;
      config.baseUrl = 'https://openrouter.ai.example.org/api/v1';
      expect(router.buildClient().fetchOptions).toBeUndefined();
      expect(refresh()).toEqual([{ functionDeclarations: [b, a] }]);
      vi.stubEnv(stickyFlag, 'true');
      expect(router.buildRequest(routerRequest, 'id')).toStrictEqual(
        routerRequest,
      );
    });

    it('adds only a session key when sticky routing is separately enabled', () => {
      vi.stubEnv(stickyFlag, 'true');
      const router = new OpenRouterOpenAICompatibleProvider(config, cli);
      const first = router.buildRequest(routerRequest, 'prompt-one');
      expect(first).toStrictEqual({
        ...routerRequest,
        session_id: expect.stringMatching(/^[0-9a-f]{64}$/),
      });
      const more = {
        ...routerRequest,
        messages: [
          ...routerRequest.messages,
          { role: 'assistant' as const, content: 'ok' },
        ],
      };
      expect(router.buildRequest(more, 'prompt-two')).toStrictEqual({
        ...more,
        session_id: first.session_id,
      });
      cli.getSessionId = () => 'session-two';
      expect(router.buildRequest(more, 'prompt-two').session_id).not.toBe(
        first.session_id,
      );
      expect(routerRequest).not.toHaveProperty('session_id');
    });

    it('preserves caller routing keys and excludes router-selected models', () => {
      vi.stubEnv(stickyFlag, 'true');
      const router = new OpenRouterOpenAICompatibleProvider(config, cli);
      for (const original of [
        { ...routerRequest, session_id: 'caller-session' },
        { ...routerRequest, prompt_cache_key: 'caller-key' },
        { ...routerRequest, model: 'openrouter/auto' },
      ]) {
        expect(router.buildRequest(original, 'id')).toStrictEqual(original);
      }
      config.disableCacheControl = true;
      expect(router.buildRequest(routerRequest, 'id')).toStrictEqual(
        routerRequest,
      );
    });
  });
});
