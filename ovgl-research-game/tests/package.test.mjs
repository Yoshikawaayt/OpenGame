import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { renderDistribution, writeDistribution } from '../scripts/build.mjs';
import { buildSystemPrompt, prepareProject } from '../adapters/opengame/launch.mjs';
import { scaffold } from '../adapters/opengame/scaffold.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'ovgl-prototype-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('distribution is deterministic, includes requirements and stays independent of OpenGame', () => {
  const content = renderDistribution();
  const committed = readFileSync(join(root, 'dist', 'ovgl-instructions.md'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(content, committed);
  for (const id of ['TEMP-CTRL-01', 'TEMP-DATA-01', 'TEMP-RNG-01', 'TEMP-PROC-01', 'TEMP-LEARN-01', 'TEMP-CUSTOM-01']) {
    assert.ok(content.includes(`- ${id} — `));
    assert.ok(content.includes(`## ${id} — `));
  }
  assert.doesNotMatch(content, /OpenGame|\.qwen|generate_gdd|Phase 2\.5/);
});

test('replacing a requirement changes the generated index and body; duplicate IDs fail', (t) => {
  const copy = join(tempDir(t), 'package');
  cpSync(root, copy, { recursive: true });
  const file = join(copy, 'requirements', 'reproducibility.md');
  writeFileSync(file, '## RNG-REVISED-01 — 新しい要件\n\n差し替えテスト\n');
  const revised = renderDistribution(copy);
  assert.ok(revised.includes('- RNG-REVISED-01 — 新しい要件'));
  assert.ok(revised.includes('## RNG-REVISED-01 — 新しい要件'));
  assert.ok(!revised.includes('TEMP-RNG-01'));
  const output = writeDistribution(copy);
  assert.equal(readFileSync(output, 'utf8'), revised);
  writeFileSync(join(copy, 'requirements', 'duplicate.md'), '## RNG-REVISED-01 — 重複\n\nテスト\n');
  assert.throws(() => renderDistribution(copy), /重複要件ID/);
});

test('integration prompt retains original phases and inserts review between draft and assets', () => {
  const prompt = buildSystemPrompt();
  const draft = prompt.indexOf('4. **Save only the content');
  const review = prompt.indexOf('### Phase 2.5:');
  const assets = prompt.indexOf('### Phase 3: Assets');
  const verify = prompt.indexOf('### Phase 6: Verify');
  assert.ok(draft > 0 && draft < review && review < assets && assets < verify);
  assert.ok(prompt.includes('GAME_DESIGN_DRAFT.md'));
  assert.match(prompt, /First action\*\*: Call `skill`/);
  assert.doesNotMatch(prompt, /Expand todos NOW|\{TEMPLATES_DIR\}|\{DOCS_DIR\}/);
});

test('preparing a project uses the identical shared document and preserves existing settings', (t) => {
  const project = tempDir(t);
  const { skill, systemPrompt } = prepareProject(project);
  assert.equal(readFileSync(join(skill, 'ovgl-instructions.md'), 'utf8'), renderDistribution());
  assert.equal(readFileSync(systemPrompt, 'utf8'), buildSystemPrompt());
  assert.doesNotThrow(() => prepareProject(project));
  writeFileSync(systemPrompt, '# custom configuration\n');
  assert.throws(() => prepareProject(project), /Existing file differs/);
  assert.equal(readFileSync(systemPrompt, 'utf8'), '# custom configuration\n');
});

for (const archetype of ['platformer', 'top_down', 'grid_logic', 'tower_defense', 'ui_heavy']) {
  test(`scaffold creates upstream core, module config and docs for ${archetype}`, (t) => {
    const project = tempDir(t);
    prepareProject(project);
    scaffold(project, archetype);
    const expectedConfig = fileURLToPath(new URL(`../../agent-test/templates/modules/${archetype}/src/gameConfig.json`, import.meta.url));
    assert.deepEqual(readFileSync(join(project, 'src', 'gameConfig.json')), readFileSync(expectedConfig));
    assert.ok(readFileSync(join(project, 'docs', 'gdd', 'core.md'), 'utf8').includes('GDD Core Rules'));
    assert.ok(readFileSync(join(project, 'docs', 'modules', archetype, 'template_api.md'), 'utf8').length > 0);
    assert.throws(() => scaffold(project, archetype), /overwrite existing project files/);
  });
}
