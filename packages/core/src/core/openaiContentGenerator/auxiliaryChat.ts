import type OpenAI from 'openai';
import type { Config } from '../../config/config.js';
import { isOpenRouterEndpoint } from './infra.js';
import { withOpenRouterCache } from './openRouterCache.js';
import { startOpenRouterUsage, type ChatSource } from './openRouterUsage.js';

interface AuxiliaryResponse {
  choices?: Array<{ message?: { content?: string } }>;
  error?: { message: string };
}

// The auxiliary tools have separate provider settings and transport policies.
// Keep their existing fetch functions, abort signals and retry behavior.
export async function sendAuxiliaryChat(
  config: Config | undefined,
  endpoint: string,
  source: Exclude<ChatSource, 'agent'>,
  payload: OpenAI.Chat.ChatCompletionCreateParams,
  send: (body: string) => Promise<Response>,
): Promise<AuxiliaryResponse> {
  const request = isOpenRouterEndpoint(endpoint)
    ? withOpenRouterCache(payload, 'auxiliary')
    : payload;
  const usage = startOpenRouterUsage(config, endpoint, source, request);
  try {
    const response = await send(JSON.stringify(request));
    if (!response.ok) {
      const errorBody = await response.text();
      if (source === 'generate-abc') {
        throw new Error(
          `OpenAI-compat chat API failed: ${response.status} - ${errorBody}`,
        );
      }
      const statusText =
        source === 'classify-game-type' ? ` ${response.statusText}` : '';
      throw new Error(
        `API Request Failed: ${response.status}${statusText} - ${errorBody}`,
      );
    }
    const data = (await response.json()) as AuxiliaryResponse;
    usage?.observe(data);
    usage?.finish('completed');
    return data;
  } catch (error) {
    usage?.finish(
      error instanceof Error && error.name === 'AbortError'
        ? 'cancelled'
        : 'error',
    );
    throw error;
  }
}
