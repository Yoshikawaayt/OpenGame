import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type OpenAI from 'openai';
import type { Config } from '../../config/config.js';
import { isOpenRouterEndpoint } from './infra.js';

export type ChatSource =
  | 'agent'
  | 'classify-game-type'
  | 'generate-gdd'
  | 'generate-abc';
type Status = 'completed' | 'error' | 'cancelled';

type RouterResponse = {
  id?: string;
  provider?: string;
  model?: string;
  error?: unknown;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    cost?: number;
    cached_tokens?: number;
    cache_write_tokens?: number;
    prompt_tokens_details?: {
      cached_tokens?: number;
      cache_write_tokens?: number;
    };
    completion_tokens_details?: { reasoning_tokens?: number };
  };
};

let warned = false;
function warnOnce() {
  if (!warned) {
    warned = true;
    console.warn(
      'Could not save OpenRouter usage. Check project storage permissions.',
    );
  }
}

function metric(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

// One recorder per logical call. Keep only billing fields, never the request,
// generated text, credentials, reasoning content or error bodies.
export function startOpenRouterUsage(
  config: Config | undefined,
  endpoint: string | undefined,
  source: ChatSource,
  request: OpenAI.Chat.ChatCompletionCreateParams,
) {
  if (
    process.env['OPENGAME_ENABLE_OPENROUTER_USAGE_LOG'] !== 'true' ||
    !isOpenRouterEndpoint(endpoint) ||
    !config
  ) {
    return undefined;
  }

  const start = Date.now();
  const first = request.messages[0]?.content;
  const systemBreakpoint =
    request.messages[0]?.role === 'system' &&
    Array.isArray(first) &&
    first.some((part) => 'prompt_cache_breakpoint' in part);
  let directory: string;
  let filename: string;
  try {
    const id = config.getSessionId();
    const safeId = /^[a-zA-Z0-9_-]{1,100}$/.test(id)
      ? id
      : createHash('sha256').update(id).digest('hex');
    directory = join(config.storage.getProjectDir(), 'usage');
    filename = join(directory, `openrouter-${safeId}.jsonl`);
  } catch {
    warnOnce();
    return undefined;
  }

  let usage: RouterResponse['usage'];
  let responseId: string | undefined;
  let provider: string | undefined;
  let model: string | undefined;
  let error = false;
  let finished = false;

  return {
    observe(value: unknown) {
      if (!value || typeof value !== 'object') return;
      const response = value as RouterResponse;
      if (typeof response.id === 'string') responseId = response.id;
      if (typeof response.provider === 'string') provider = response.provider;
      if (typeof response.model === 'string') model = response.model;
      if (response.error) error = true;
      // Streaming usage snapshots are cumulative, not token deltas.
      if (response.usage) {
        usage = {
          ...usage,
          ...response.usage,
          prompt_tokens_details: {
            ...usage?.prompt_tokens_details,
            ...response.usage.prompt_tokens_details,
          },
        };
      }
    },
    finish(status: Status) {
      if (finished) return;
      finished = true;
      try {
        const input = metric(usage?.prompt_tokens);
        const cached = metric(
          usage?.prompt_tokens_details?.cached_tokens ?? usage?.cached_tokens,
        );
        const record = {
          started_at: new Date(start).toISOString(),
          duration_ms: Date.now() - start,
          source,
          status: error ? 'error' : status,
          streaming: request.stream === true,
          system_breakpoint: systemBreakpoint,
          session_routing: 'session_id' in request,
          requested_model: request.model,
          model: model ?? null,
          provider: provider ?? null,
          response_id: responseId ?? null,
          prompt_tokens: input,
          completion_tokens: metric(usage?.completion_tokens),
          total_tokens: metric(usage?.total_tokens),
          reasoning_tokens: metric(
            usage?.completion_tokens_details?.reasoning_tokens,
          ),
          cached_tokens: cached,
          cache_write_tokens: metric(
            usage?.prompt_tokens_details?.cache_write_tokens ??
              usage?.cache_write_tokens,
          ),
          cache_hit_rate:
            input && input > 0 && cached !== null ? cached / input : null,
          cost_credits: metric(usage?.cost),
        };
        // The CLI may exit immediately after the last completion.
        mkdirSync(directory, { recursive: true, mode: 0o700 });
        appendFileSync(filename, JSON.stringify(record) + '\n', {
          mode: 0o600,
        });
      } catch {
        warnOnce();
      }
    },
  };
}
