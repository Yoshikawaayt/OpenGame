import type OpenAI from 'openai';

// Only named OpenAI families with explicit breakpoint support. In particular,
// router aliases, provider-specific variants and unknown models pass through.
const supportsBreakpoints =
  /^openai\/gpt-(?:5\.6|6(?:\.[123])?)-(?:sol|astra|luna|terra)(?:-\d{8})?$/;

type ChatRequest = OpenAI.Chat.ChatCompletionCreateParams;

export function withOpenRouterCache(
  request: ChatRequest,
  kind: 'agent' | 'auxiliary',
): ChatRequest {
  if (
    process.env['OPENGAME_ENABLE_INFRA_OPTIMIZATION'] !== 'true' ||
    process.env['OPENGAME_ENABLE_OPENROUTER_EXPLICIT_CACHE'] !== 'true' ||
    !supportsBreakpoints.test(request.model) ||
    'prompt_cache_options' in request ||
    'cache_control' in request ||
    'models' in request ||
    request.messages.some(
      (message) =>
        Array.isArray(message.content) &&
        message.content.some(
          (part) =>
            'prompt_cache_breakpoint' in part || 'cache_control' in part,
        ),
    )
  ) {
    return request;
  }

  const [system, ...rest] = request.messages;
  if (
    system?.role !== 'system' ||
    typeof system.content !== 'string' ||
    !system.content
  ) {
    return request;
  }

  // A single text part keeps the exact system text and role. Leave automatic
  // checkpoints enabled for the growing tool history of a multi-turn agent.
  const part = {
    type: 'text' as const,
    text: system.content,
    prompt_cache_breakpoint: { mode: 'explicit' },
  };
  const result = {
    ...request,
    messages: [{ ...system, content: [part] }, ...rest],
    // The three auxiliary chats end after one response. Only the system
    // instructions can be shared with other calls, not the game-specific input.
    ...(kind === 'auxiliary' && { prompt_cache_options: { mode: 'explicit' } }),
  };
  return result;
}
