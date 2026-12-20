/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Config } from '../config/config.js';
import type { ToolResult } from './tools.js';

// Only the review outcome crosses this boundary. The criteria live in the package.
export async function checkResearchReview(
  config: Config,
): Promise<ToolResult | undefined> {
  if (process.env.OPENGAME_OVGL_RESEARCH_MODE !== '1') return;
  const root = config.getProjectRoot();
  try {
    const [spec, draft, final] = await Promise.all(
      [
        'research/specification.md',
        'GAME_DESIGN_DRAFT.md',
        'GAME_DESIGN.md',
      ].map((name) => readFile(join(root, name), 'utf8')),
    );
    const status = spec.split(/\r?\n/, 1)[0].trim();
    if (
      /^状態：(実装可|限定試作可)$/.test(status) &&
      draft.trim() &&
      final.trim()
    ) {
      return;
    }
  } catch {
    // A missing or unreadable record cannot authorize asset generation.
  }
  const message =
    'Phase 2.5 incomplete. Read research/specification.md and the draft. Wait for unresolved research decisions. Save the approved final GAME_DESIGN.md before generating assets.';
  return { llmContent: message, returnDisplay: message, error: { message } };
}
