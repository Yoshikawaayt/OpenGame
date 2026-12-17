import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { renderDistribution } from '../../scripts/build.mjs';

const adapter = fileURLToPath(new URL('./', import.meta.url));
const repo = fileURLToPath(new URL('../../../', import.meta.url));

function read(path) {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function replaceRequired(text, needle, replacement) {
  if (!text.includes(needle)) throw new Error(`Upstream prompt changed: ${needle}`);
  return text.replace(needle, replacement);
}

export function buildSystemPrompt() {
  let prompt = read(join(repo, 'agent-test', 'prompts', 'custom.md'));
  prompt = replaceRequired(
    prompt,
    '**When creating a 2D game, you MUST work autonomously until completion.**',
    '**Work autonomously on the game after the interactive research design review permits implementation.**',
  );
  prompt = replaceRequired(
    prompt,
    '**First action**: Use `todo_write` to plan your full workflow, then execute each phase below. Update todos as you progress.',
    '**First action**: Call `skill` with `ovgl-research-game`, read its referenced files, and then use `todo_write` to plan the workflow including Phase 2.5 and research verification.',
  );
  const scaffoldStart = prompt.indexOf('2. **Scaffold**:');
  const phase2Start = prompt.indexOf('### Phase 2: Game Design');
  if (scaffoldStart < 0 || phase2Start < scaffoldStart) {
    throw new Error('Upstream scaffolding section changed.');
  }
  const scaffoldScript = join(adapter, 'scaffold.mjs').replaceAll('\\', '/');
  prompt = prompt.slice(0, scaffoldStart) +
    `2. **Scaffold**: From the game project directory, use run_shell_command to run node "${scaffoldScript}" <archetype> with the classified archetype. This copies the upstream core, module and docs in order. If resuming an existing scaffold, reuse its files. Proceed to Phase 2.\n\n` +
    prompt.slice(phase2Start);
  prompt = replaceRequired(
    prompt,
    '- `raw_user_requirement`: User\'s game idea',
    '- `raw_user_requirement`: Game idea and research conditions explicitly provided by the researcher',
  );
  prompt = replaceRequired(
    prompt,
    '4. **Save GDD** to `GAME_DESIGN.md` using `write_file` tool\n\n5. **Expand todos NOW**: GDD exists — replace the IMPLEMENT placeholder with **specific per-file todos** from GDD Section 5 (each todo = `COPY`/`UPDATE`/`CREATE`/`MERGE` + GDD section reference). Ensure READ and VERIFY phases are still present.',
    `4. **Save only the content between <gdd-content> tags** to GAME_DESIGN_DRAFT.md. Preserve the draft.

### Phase 2.5: Research requirements review

Apply the common OVGL instructions and integration guide loaded by the skill, using the draft and researcher's initial input. Read the relevant API summary when assessing feasibility. Save the research specification, review and verification records. Ask any required questions and end the turn when awaiting answers.

When the specification permits implementation, reflect it in the six-section GDD and write GAME_DESIGN.md. Expand todos from its Section 5 only at that point. Ensure READ and VERIFY are still present.`,
  );
  prompt = replaceRequired(
    prompt,
    '**Do NOT read template code before this phase.** Use the 3-layer reading strategy below.',
    '**Read exact source files before writing code.** Use the 3-layer reading strategy below; Phase 2.5 may inspect source or API documentation needed for feasibility.',
  );
  prompt = replaceRequired(
    prompt,
    'Create todos at the very start, update them as you progress',
    'Create todos after loading the research skill, update them as you progress',
  );
  prompt = replaceRequired(
    prompt,
    '22. `npm run dev` - Visual verification',
    '22. `npm run dev` - Visual verification\n23. Follow research/verification.md and record requirement-level results and evidence, including unperformed checks.',
  );
  prompt = prompt
    .replaceAll('{TEMPLATES_DIR}', join(repo, 'agent-test', 'templates').replaceAll('\\', '/'))
    .replaceAll('{DOCS_DIR}', join(repo, 'agent-test', 'docs').replaceAll('\\', '/'));
  return read(join(adapter, 'system-prompt.md')) + '\n\n---\n\n' + prompt.trim() + '\n';
}

export function prepareProject(project) {
  const skill = join(project, '.qwen', 'skills', 'ovgl-research-game');
  const systemPrompt = join(project, '.qwen', 'system.md');
  const instructions = read(join(repo, 'ovgl-research-game', 'dist', 'ovgl-instructions.md'));
  if (instructions !== renderDistribution()) {
    throw new Error('Shared distribution is stale. Run node ovgl-research-game/scripts/build.mjs before preparing the project.');
  }
  const files = new Map([
    [systemPrompt, buildSystemPrompt()],
    [join(skill, 'SKILL.md'), read(join(adapter, 'SKILL.md'))],
    [join(skill, 'integration.md'), read(join(adapter, 'integration.md'))],
    [join(skill, 'ovgl-instructions.md'), instructions],
  ]);
  // Preserve the instructions used by an existing session and avoid overwriting custom settings.
  for (const [path, content] of files) {
    if (existsSync(path) && read(path) !== content) {
      throw new Error(`Existing file differs: ${path}. Prepare a new project to use the changed package.`);
    }
  }
  for (const [path, content] of files) {
    mkdirSync(dirname(path), { recursive: true });
    if (!existsSync(path)) writeFileSync(path, content, 'utf8');
  }
  mkdirSync(join(project, 'research'), { recursive: true });
  return { systemPrompt, skill };
}

function main() {
  const { values } = parseArgs({
    options: {
      project: { type: 'string' },
      prompt: { type: 'string' },
      'prepare-only': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help || !values.project) {
    console.log('Usage: node launch.mjs --project <directory> [--prepare-only] [--prompt <text>]');
    if (!values.help) process.exitCode = 1;
    return;
  }
  const project = resolve(values.project);
  const { systemPrompt } = prepareProject(project);
  console.log(`OVGL research mode prepared: ${project}`);
  if (values['prepare-only']) return;
  const cli = join(repo, 'dist', 'cli.js');
  if (!existsSync(cli)) throw new Error('Local CLI is not built. Run npm ci (or npm run bundle) in the OpenGame repository first.');
  const result = spawnSync(process.execPath, [
    cli, '--experimental-skills', '-i',
    values.prompt ?? '研究用ゲームの設計を開始します。OVGLの共通指示に従って進めてください。既存の研究記録があれば再開してください。',
  ], {
    cwd: project,
    env: {
      ...process.env,
      QWEN_SYSTEM_MD: systemPrompt,
      OPENGAME_OVGL_RESEARCH_MODE: '1',
      GAME_TEMPLATES_DIR: join(repo, 'agent-test', 'templates'),
      GAME_DOCS_DIR: join(repo, 'agent-test', 'docs'),
    },
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
