import type { Tool, ToolListUnion } from '@google/genai';
import { isDeepStrictEqual } from 'node:util';
import type { ContentGeneratorConfig } from '../contentGenerator.js';

export function optimizeOpenAI(config?: ContentGeneratorConfig): boolean {
  const endpoint = config?.baseUrl ?? process.env['OPENAI_BASE_URL'];
  return (
    process.env['OPENGAME_ENABLE_INFRA_OPTIMIZATION'] === 'true' &&
    config?.authType === 'openai' &&
    (!endpoint || /^https:\/\/api\.openai\.com\/v1\/?$/.test(endpoint))
  );
}

export function isOpenRouterEndpoint(endpoint?: string): boolean {
  return (
    !!endpoint &&
    /^https:\/\/(?:(?:eu|us)\.)?openrouter\.ai\/api\/v1\/?$/.test(endpoint)
  );
}

export function optimizeOpenRouter(config?: ContentGeneratorConfig): boolean {
  return (
    process.env['OPENGAME_ENABLE_INFRA_OPTIMIZATION'] === 'true' &&
    config?.authType === 'openai' &&
    isOpenRouterEndpoint(config.baseUrl ?? process.env['OPENAI_BASE_URL'])
  );
}

export function optimizeOpenAICompatible(
  config?: ContentGeneratorConfig,
): boolean {
  return optimizeOpenAI(config) || optimizeOpenRouter(config);
}

// Only stabilize a pure permutation of the current chat's registry group.
// A new declaration, schema edit or ambiguous name must take effect as supplied.
export function stableRegistryTools(
  current: ToolListUnion | undefined,
  next: Tool[],
): Tool[] {
  if (
    current?.length !== 1 ||
    next.length !== 1 ||
    !('functionDeclarations' in current[0]) ||
    Object.keys(current[0]).length !== 1 ||
    Object.keys(next[0]).length !== 1
  )
    return next;

  const before = current[0].functionDeclarations;
  const after = next[0].functionDeclarations;
  if (!before || !after || before.length !== after.length) return next;

  const byName = new Map(after.map((tool) => [tool.name, tool]));
  const ordered = [];
  for (const previous of before) {
    const fresh = byName.get(previous.name);
    if (!previous.name || !fresh || !isDeepStrictEqual(previous, fresh))
      return next;
    byName.delete(previous.name);
    ordered.push(fresh);
  }
  return [{ functionDeclarations: ordered }];
}
