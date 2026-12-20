import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  cpSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  checkDistribution,
  sha256,
  renderDistribution,
  writeDistribution,
} from '../scripts/build.mjs';
import { prepareAgent } from '../adapters/agent/install.mjs';
import {
  buildSystemPrompt,
  planLaunch,
  prepareProject,
} from '../adapters/opengame/launch.mjs';
import { scaffold } from '../adapters/opengame/scaffold.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'ovgl-prototype-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const repo = process.env.OPENGAME_ROOT || join(root, '..');
const integration = existsSync(join(repo, 'agent-test/prompts/custom.md'))
  ? test
  : test.skip;
const ids =
  'R01 R02 R03 R04 R05 R06 R08 R09 R10 R11 R12 R13 R14 R15 R16 R17 R18 R20 R21'.split(
    ' ',
  );
const common = 'ovgl-instructions.md';

test('B has exactly the adopted index, body and evidence, in UTF-8 LF', () => {
  const { instructions, manifest } = checkDistribution();
  assert.deepEqual(manifest.selection.adopted, ids);
  for (const syntax of [
    /^- (R\d+) — /gm,
    /^## (R\d+) — /gm,
    /^## (R\d+)　/gm,
  ]) {
    assert.deepEqual(
      [...instructions.matchAll(syntax)].map((m) => m[1]).sort(),
      ids,
    );
  }
  assert.doesNotMatch(
    instructions,
    /\r|\uFFFD|TEMP-|OpenGame|\.qwen|generate_gdd|Phase 2\.5|R07|R19/,
  );
  assert.equal(
    sha256(readFileSync(join(root, 'dist', common))),
    manifest.sha256,
  );
  for (const item of instructions.split(/^## R\d+ — /m).slice(1)) {
    for (const label of [
      '主目的',
      '副目的',
      '意図',
      '適用条件',
      '例外',
      '生成指示',
      '質問例',
      '確認方法',
      '出典',
    ]) {
      assert.ok(item.includes(label));
    }
  }
});

test('changing a requirement needs a rebuild, including exact line endings', (t) => {
  const copy = join(tempDir(t), 'copy');
  cpSync(root, copy, { recursive: true });
  const file = join(copy, 'requirements/reproducibility.md');
  writeFileSync(file, readFileSync(file, 'utf8') + '\n追加の確認手順\n');
  assert.throws(() => checkDistribution(copy), /不一致/);
  const output = writeDistribution(copy);
  assert.match(checkDistribution(copy).instructions, /追加の確認手順/);
  writeFileSync(output, renderDistribution(copy).replaceAll('\n', '\r\n'));
  assert.throws(() => checkDistribution(copy), /不一致/);
});

test('reject missing, duplicate, malformed, candidate, retired and unknown IDs', (t) => {
  const copy = join(tempDir(t), 'copy');
  cpSync(root, copy, { recursive: true });
  const file = join(copy, 'requirements/reproducibility.md');
  const original = readFileSync(file, 'utf8');
  for (const [replacement, error] of [
    ['### R12', /欠落/],
    ['## R10', /重複/],
    ['## R-12', /不正/],
    ['## R07', /想定外/],
    ['## R19', /想定外/],
    ['## R99', /想定外/],
  ]) {
    writeFileSync(file, original.replace('## R12', replacement));
    assert.throws(() => renderDistribution(copy), error);
  }
});

test('C installs only the project-local skill and byte-identical reference', (t) => {
  const base = tempDir(t);
  for (const name of ['A', 'B', 'D']) mkdirSync(join(base, name));
  const project = join(base, 'C');
  const { skill, sha256: hash } = prepareAgent(project);
  assert.equal(skill, join(project, '.agents/skills/ovgl-research-game'));
  assert.match(
    readFileSync(join(project, 'AGENTS.md'), 'utf8'),
    /ovgl-research-game/,
  );
  assert.match(
    readFileSync(join(skill, 'SKILL.md'), 'utf8'),
    /references\/ovgl-instructions.md/,
  );
  assert.equal(sha256(readFileSync(join(skill, 'references', common))), hash);
  assert.equal(hash, checkDistribution().manifest.sha256);
  assert.doesNotThrow(() => prepareAgent(project));
  for (const dir of ['', 'A', 'B', 'D']) {
    for (const file of ['AGENTS.md', '.agents', '.qwen'])
      assert.ok(!existsSync(join(base, dir, file)));
  }
});

test('C does not overwrite user instructions or partially install on conflicts', (t) => {
  for (const name of [
    'AGENTS.md',
    '.agents/skills/ovgl-research-game/SKILL.md',
    '.agents/skills/ovgl-research-game/references/' + common,
  ]) {
    const project = tempDir(t);
    const file = join(project, name);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, 'custom');
    assert.throws(() => prepareAgent(project), /Existing file differs/);
    assert.equal(readFileSync(file, 'utf8'), 'custom');
    if (name !== 'AGENTS.md')
      assert.ok(!existsSync(join(project, 'AGENTS.md')));
    else assert.ok(!existsSync(join(project, '.agents')));
  }
});

integration(
  'E passes the original request literally and requires explicit resume',
  (t) => {
    const project = tempDir(t);
    assert.throws(() => planLaunch({ project }), /Initial launch/);
    assert.throws(() => planLaunch({ project, resume: true }), /Cannot resume/);
    const request = '実験条件を保持\r\n入力原文\n';
    const file = join(tempDir(t), '共通依頼.md');
    writeFileSync(file, request);
    const old = process.env.OPENGAME_OVGL_RESEARCH_MODE;
    const plan = planLaunch({ project, 'prompt-file': file });
    assert.deepEqual(plan.args.slice(1), [
      '--experimental-skills',
      '-i',
      request,
    ]);
    assert.equal(plan.env.OPENGAME_OVGL_RESEARCH_MODE, '1');
    assert.equal(process.env.OPENGAME_OVGL_RESEARCH_MODE, old);
    assert.equal(plan.record.sha256, checkDistribution().manifest.sha256);
    assert.equal(
      plan.record.systemSha256,
      sha256(readFileSync(plan.env.QWEN_SYSTEM_MD)),
    );
    assert.throws(
      () => planLaunch({ project, prompt: '別の依頼' }),
      /Existing file differs/,
    );
    assert.throws(
      () => planLaunch({ project, prompt: request, resume: true }),
      /Choose one/,
    );
    assert.match(planLaunch({ project, resume: true }).args.at(-1), /再開/);
    assert.equal(
      readFileSync(join(project, 'research/input.md'), 'utf8'),
      request,
    );
  },
);

integration(
  'integration prompt retains original phases and inserts review between draft and assets',
  () => {
    const prompt = buildSystemPrompt();
    const upstream = readFileSync(
      join(repo, 'agent-test/prompts/custom.md'),
      'utf8',
    );
    assert.doesNotMatch(upstream, /Phase 2\.5|OVGL/);
    assert.match(prompt, /research conditions explicitly provided/);
    const draft = prompt.indexOf('4. **Read GAME_DESIGN_DRAFT.md**');
    const review = prompt.indexOf('### Phase 2.5:');
    const assets = prompt.indexOf('### Phase 3: Assets');
    const verify = prompt.indexOf('### Phase 6: Verify');
    assert.ok(
      draft > 0 && draft < review && review < assets && assets < verify,
    );
    assert.ok(prompt.includes('GAME_DESIGN_DRAFT.md'));
    assert.match(prompt, /First action\*\*: Call `skill`/);
    assert.doesNotMatch(
      prompt,
      /Expand todos NOW|\{TEMPLATES_DIR\}|\{DOCS_DIR\}/,
    );
  },
);

integration(
  'preparing a project uses the identical shared document and preserves existing settings',
  (t) => {
    const project = tempDir(t);
    const { skill, systemPrompt } = prepareProject(project);
    assert.equal(
      readFileSync(join(skill, 'ovgl-instructions.md'), 'utf8'),
      renderDistribution(),
    );
    assert.equal(readFileSync(systemPrompt, 'utf8'), buildSystemPrompt());
    assert.doesNotThrow(() => prepareProject(project));
    writeFileSync(systemPrompt, '# custom configuration\n');
    assert.throws(() => prepareProject(project), /Existing file differs/);
    assert.equal(
      readFileSync(systemPrompt, 'utf8'),
      '# custom configuration\n',
    );
  },
);

for (const archetype of [
  'platformer',
  'top_down',
  'grid_logic',
  'tower_defense',
  'ui_heavy',
]) {
  integration(
    `scaffold creates upstream core, module config and docs for ${archetype}`,
    (t) => {
      const project = tempDir(t);
      prepareProject(project);
      scaffold(project, archetype);
      const expectedConfig = join(
        repo,
        'agent-test/templates/modules',
        archetype,
        'src/gameConfig.json',
      );
      assert.deepEqual(
        readFileSync(join(project, 'src', 'gameConfig.json')),
        readFileSync(expectedConfig),
      );
      assert.ok(
        readFileSync(join(project, 'docs', 'gdd', 'core.md'), 'utf8').includes(
          'GDD Core Rules',
        ),
      );
      assert.ok(
        readFileSync(
          join(project, 'docs', 'modules', archetype, 'template_api.md'),
          'utf8',
        ).length > 0,
      );
      assert.throws(
        () => scaffold(project, archetype),
        /overwrite existing project files/,
      );
    },
  );
}
