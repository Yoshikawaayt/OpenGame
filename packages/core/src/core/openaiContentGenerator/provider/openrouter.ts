import type OpenAI from 'openai';
import { createHash } from 'node:crypto';
import type { Config } from '../../../config/config.js';
import type { ContentGeneratorConfig } from '../../contentGenerator.js';
import { optimizeOpenRouter } from '../infra.js';
import { withOpenRouterCache } from '../openRouterCache.js';
import { DefaultOpenAICompatibleProvider } from './default.js';

type OpenRouterChatRequest = OpenAI.Chat.ChatCompletionCreateParams & {
  session_id?: string;
};

export class OpenRouterOpenAICompatibleProvider extends DefaultOpenAICompatibleProvider {
  constructor(
    contentGeneratorConfig: ContentGeneratorConfig,
    cliConfig: Config,
  ) {
    super(contentGeneratorConfig, cliConfig);
  }

  static isOpenRouterProvider(
    contentGeneratorConfig: ContentGeneratorConfig,
  ): boolean {
    const baseURL = contentGeneratorConfig.baseUrl || '';
    return baseURL.includes('openrouter.ai');
  }

  override buildHeaders(): Record<string, string | undefined> {
    // Get base headers from parent class
    const baseHeaders = super.buildHeaders();

    // Add OpenRouter-specific headers
    return {
      ...baseHeaders,
      'HTTP-Referer': 'https://github.com/leigest519/OpenGame.git',
      'X-Title': 'OpenGame',
    };
  }

  override buildRequest(
    request: OpenRouterChatRequest,
    userPromptId: string,
  ): OpenRouterChatRequest {
    const base = super.buildRequest(request, userPromptId);
    if (
      !optimizeOpenRouter(this.contentGeneratorConfig) ||
      this.contentGeneratorConfig.disableCacheControl
    ) {
      return base;
    }
    const result: OpenRouterChatRequest = withOpenRouterCache(base, 'agent');
    // OpenRouter caches OpenAI prompts automatically. Sticky routing is a
    // separate opt-in because it can affect which provider serves a request.
    if (
      process.env['OPENGAME_ENABLE_OPENROUTER_STICKY_ROUTING'] !== 'true' ||
      result.session_id !== undefined ||
      result.prompt_cache_key !== undefined ||
      !/^openai\/gpt-/.test(result.model)
    ) {
      return result;
    }

    const sessionId = this.cliConfig.getSessionId();
    if (sessionId) {
      result.session_id = createHash('sha256')
        .update(JSON.stringify([sessionId, result.model]))
        .digest('hex');
    }
    return result;
  }
}
