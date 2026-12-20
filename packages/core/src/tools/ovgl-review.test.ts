/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Config } from '../config/config.js';
import { sendAuxiliaryChat } from '../core/openaiContentGenerator/auxiliaryChat.js';
import { GameTypeClassifierTool } from './game-type-classifier.js';
import { GenerateGDDTool } from './generate-gdd.js';
import { GenerateAssetsTool } from './generate-assets.js';
import { GenerateTilemapTool } from './generate-tilemap.js';
import { checkResearchReview } from './ovgl-review.js';

vi.mock('../core/openaiContentGenerator/auxiliaryChat.js', () => ({
  sendAuxiliaryChat: vi.fn(),
}));

let root: string;
const mode = 'OPENGAME_OVGL_RESEARCH_MODE';
const config = {
  getProjectRoot: () => root,
  getWorkspaceContext: () => ({ getDirectories: () => [root] }),
} as unknown as Config;
const model = {
  apiKey: 'fixture',
  baseUrl: 'https://test.invalid',
  modelName: 'fixture',
};
const signal = new AbortController().signal;
const draft = '草案の原文\n\n';
const input = '条件は100msと200ms';
const design = () =>
  new GenerateGDDTool(config, model)
    .build({ raw_user_requirement: input, archetype: 'grid_logic' })
    .execute(signal);
const classify = () =>
  new GameTypeClassifierTool(config, model)
    .build({ game_description: 'fixture' })
    .execute(signal);
const spec = (status: string) =>
  writeFileSync(
    join(root, 'research/specification.md'),
    '状態：' + status + '\n',
  );
const map = () =>
  new GenerateTilemapTool(config)
    .build({ tileset_key: 'fixture' })
    .execute(signal);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'ovgl-review-'));
  mkdirSync(join(root, 'research'));
  vi.stubEnv(mode, '1');
  vi.mocked(sendAuxiliaryChat).mockImplementation(async (_, __, source) => ({
    choices: [
      {
        message: {
          content:
            source === 'classify-game-type'
              ? '{"archetype":"grid_logic"}'
              : draft,
        },
      },
    ],
  }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  rmSync(root, { recursive: true, force: true });
});

it('D keeps normal classification and direct Phase 3, without research files', async () => {
  vi.stubEnv(mode, undefined);
  vi.stubEnv('GAME_TEMPLATES_DIR', 'C:/test folder/agent-test/templates');
  const instructions = (await classify()).llmContent;
  expect(instructions).toContain('Scaffold Templates');
  expect(instructions).toContain(
    'node "C:/test folder/agent-test/templates/../scripts/scaffold.mjs" grid_logic',
  );
  expect(instructions).toContain('npm install');
  expect(instructions).not.toContain('cp -r');
  const result = await design();
  expect(result.llmContent).toContain('CONTINUE TO PHASE 3 NOW');
  expect(result.llmContent).not.toContain('Phase 2.5');
  expect(existsSync(join(root, 'GAME_DESIGN_DRAFT.md'))).toBe(false);
  expect(await checkResearchReview(config)).toBeUndefined();
});

it('fills missing GDD documents without replacing project rules', async () => {
  vi.stubEnv(mode, undefined);
  const fallback = join(root, 'fallback');
  vi.stubEnv('GAME_DOCS_DIR', fallback);
  mkdirSync(join(root, 'docs/gdd'), { recursive: true });
  mkdirSync(join(fallback, 'gdd'), { recursive: true });
  mkdirSync(join(fallback, 'modules/grid_logic'), { recursive: true });
  writeFileSync(join(root, 'docs/gdd/core.md'), 'local-core-only');
  writeFileSync(join(fallback, 'gdd/core.md'), 'fallback-core-only');
  writeFileSync(
    join(fallback, 'modules/grid_logic/template_api.md'),
    'fallback-api-only',
  );
  await design();
  const messages = JSON.stringify(
    vi.mocked(sendAuxiliaryChat).mock.calls[0][3].messages,
  );
  expect(messages).toContain('local-core-only');
  expect(messages).toContain('fallback-api-only');
  expect(messages).not.toContain('fallback-core-only');
});

it('E forwards specified conditions, preserves the exact draft and does not regenerate on resume', async () => {
  expect((await classify()).llmContent).toContain(
    'specified research conditions',
  );
  const result = await design();
  expect(result.llmContent).toContain('Phase 2.5');
  expect(result.llmContent).not.toContain('CONTINUE TO PHASE 3 NOW');
  expect(
    JSON.stringify(vi.mocked(sendAuxiliaryChat).mock.calls[1][3].messages),
  ).toContain(input);
  expect(readFileSync(join(root, 'GAME_DESIGN_DRAFT.md'), 'utf8')).toEqual(
    draft,
  );
  expect(existsSync(join(root, 'GAME_DESIGN.md'))).toBe(false);
  expect((await design()).llmContent).toContain('resume Phase 2.5');
  expect(sendAuxiliaryChat).toHaveBeenCalledTimes(2);
});

it('E blocks asset providers and tilemap writes before approval, including re-review', async () => {
  expect((await map()).error?.message).toContain('Phase 2.5');
  spec('実装可');
  expect(await checkResearchReview(config)).toBeDefined();
  await design();
  expect(await checkResearchReview(config)).toBeDefined();
  writeFileSync(join(root, 'GAME_DESIGN.md'), 'final');
  for (const status of ['実装可', '限定試作可']) {
    spec(status);
    expect(await checkResearchReview(config)).toBeUndefined();
  }
  for (const status of ['回答待ち', '保留', '未実装可', '保留\n状態：実装可']) {
    spec(status);
    const assets = new GenerateAssetsTool(config).build({
      style_anchor: 'fixture',
      assets: [],
    });
    expect((await assets.execute(signal)).error?.message).toContain(
      'Phase 2.5',
    );
    expect((await map()).error?.message).toContain('Phase 2.5');
  }
  expect(existsSync(join(root, 'public'))).toBe(false);
});
