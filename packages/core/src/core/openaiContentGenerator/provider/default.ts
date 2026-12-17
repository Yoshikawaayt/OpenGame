import OpenAI, { type ClientOptions } from 'openai';
import { createHash } from 'node:crypto';
import { Agent, getGlobalDispatcher } from 'undici';
import { optimizeOpenAI, optimizeOpenAICompatible } from '../infra.js';
import type { GenerateContentConfig } from '@google/genai';
import type { Config } from '../../../config/config.js';
import type { ContentGeneratorConfig } from '../../contentGenerator.js';
import { DEFAULT_TIMEOUT, DEFAULT_MAX_RETRIES } from '../constants.js';
import type { OpenAICompatibleProvider } from './types.js';

// Share idle sockets across tool runs without replacing the global dispatcher.
let directAgent: Agent | undefined;

function directConnectionOptions(config: ContentGeneratorConfig) {
  if (
    !optimizeOpenAICompatible(config) ||
    config.proxy ||
    process.env['HTTPS_PROXY'] ||
    process.env['https_proxy'] ||
    process.env['HTTP_PROXY'] ||
    process.env['http_proxy'] ||
    process.env['ALL_PROXY'] ||
    process.env['all_proxy'] ||
    // Node's built-in fetch can load a separate copy of Undici first.
    // Leave ProxyAgent, MockAgent and other dispatchers in place.
    (getGlobalDispatcher().constructor !== Agent &&
      getGlobalDispatcher().constructor.name !== 'Agent')
  ) {
    return {};
  }
  directAgent ??= new Agent({ keepAliveTimeout: 30_000 });
  // Node fetch accepts an Undici dispatcher in addition to DOM RequestInit.
  const fetchOptions: ClientOptions['fetchOptions'] & { dispatcher: Agent } = {
    dispatcher: directAgent,
  };
  return { fetchOptions };
}

/**
 * Default provider for standard OpenAI-compatible APIs
 */
export class DefaultOpenAICompatibleProvider implements OpenAICompatibleProvider {
  protected contentGeneratorConfig: ContentGeneratorConfig;
  protected cliConfig: Config;

  constructor(
    contentGeneratorConfig: ContentGeneratorConfig,
    cliConfig: Config,
  ) {
    this.cliConfig = cliConfig;
    this.contentGeneratorConfig = contentGeneratorConfig;
  }

  buildHeaders(): Record<string, string | undefined> {
    const version = this.cliConfig.getCliVersion() || 'unknown';
    const userAgent = `QwenCode/${version} (${process.platform}; ${process.arch})`;
    return {
      'User-Agent': userAgent,
    };
  }

  buildClient(): OpenAI {
    const {
      apiKey,
      baseUrl,
      timeout = DEFAULT_TIMEOUT,
      maxRetries = DEFAULT_MAX_RETRIES,
    } = this.contentGeneratorConfig;
    const defaultHeaders = this.buildHeaders();
    return new OpenAI({
      apiKey,
      baseURL: baseUrl,
      timeout,
      maxRetries,
      defaultHeaders,
      ...directConnectionOptions(this.contentGeneratorConfig),
    });
  }

  buildRequest(
    request: OpenAI.Chat.ChatCompletionCreateParams,
    _userPromptId: string,
  ): OpenAI.Chat.ChatCompletionCreateParams {
    const result = { ...request };
    const first = request.messages[0];
    // GPT-5.6 and newer route automatically. Never hash user turns or tool output.
    if (
      optimizeOpenAI(this.contentGeneratorConfig) &&
      !this.contentGeneratorConfig.disableCacheControl &&
      request.prompt_cache_key === undefined &&
      /^gpt-(?:4o|4\.1|5(?:\.[1-5])?)(?:-|$)/.test(request.model) &&
      first?.role === 'system' &&
      first.content
    ) {
      result.prompt_cache_key = createHash('sha256')
        .update(JSON.stringify([request.model, first.content]))
        .digest('hex');
    }
    return result;
  }

  getDefaultGenerationConfig(): GenerateContentConfig {
    return {
      topP: 0.95,
    };
  }
}
