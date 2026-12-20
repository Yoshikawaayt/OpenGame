import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { install } from '../../scripts/install.mjs';
import { checkDistribution, sha256 } from '../../scripts/build.mjs';

const adapter = fileURLToPath(new URL('./', import.meta.url));
const repo = process.env.OPENGAME_ROOT
  ? resolve(process.env.OPENGAME_ROOT)
  : fileURLToPath(new URL('../../../', import.meta.url));

function read(path) {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function replaceRequired(text, needle, replacement) {
  if (!text.includes(needle))
    throw new Error(`Upstream prompt changed: ${needle}`);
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
  prompt =
    prompt.slice(0, scaffoldStart) +
    `2. **Scaffold**: From the game project directory, use run_shell_command to run node "${scaffoldScript}" <archetype> with the classified archetype. This copies the upstream core, module and docs in order. If resuming an existing scaffold, reuse its files. Proceed to Phase 2.\n\n` +
    prompt.slice(phase2Start);
  prompt = replaceRequired(
    prompt,
    "- `raw_user_requirement`: User's game idea",
    '- `raw_user_requirement`: Game idea and research conditions explicitly provided by the researcher',
  );
  prompt = replaceRequired(
    prompt,
    '4. **Save GDD** to `GAME_DESIGN.md` using `write_file` tool\n\n5. **Expand todos NOW**: GDD exists — replace the IMPLEMENT placeholder with **specific per-file todos** from GDD Section 5 (each todo = `COPY`/`UPDATE`/`CREATE`/`MERGE` + GDD section reference). Ensure READ and VERIFY phases are still present.',
    `4. **Read GAME_DESIGN_DRAFT.md** saved by generate_gdd. Preserve the original text.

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
    .replaceAll('classify-game-type', 'classify_game_type')
    .replaceAll('generate-game-assets', 'generate_game_assets')
    .replaceAll('generate-tilemap', 'generate_tilemap')
    .replaceAll(
      '{TEMPLATES_DIR}',
      join(repo, 'agent-test', 'templates').replaceAll('\\', '/'),
    )
    .replaceAll(
      '{DOCS_DIR}',
      join(repo, 'agent-test', 'docs').replaceAll('\\', '/'),
    );
  return (
    read(join(adapter, 'system-prompt.md')) +
    '\n\n---\n\n' +
    prompt.trim() +
    '\n'
  );
}

const skillDir = '.qwen/skills/ovgl-research-game';
const inputFile = 'research/input.md';
const resumeText =
  '保存した初期入力と研究記録を読み、未解決事項と直前の工程から再開してください。';

export function prepareProject(project, prompt) {
  const { instructions, manifest } = checkDistribution();
  const system = buildSystemPrompt();
  const files = {
    '.qwen/system.md': system,
    [skillDir + '/SKILL.md']: read(join(adapter, 'SKILL.md')),
    [skillDir + '/integration.md']: read(join(adapter, 'integration.md')),
    [skillDir + '/ovgl-instructions.md']: instructions,
  };
  const version = JSON.parse(
    readFileSync(join(repo, 'package.json'), 'utf8'),
  ).version;
  const record = {
    opengame: version,
    ovgl: manifest.version,
    sha256: manifest.sha256,
    adapter: manifest.adapters.opengame,
    systemSha256: sha256(system),
  };
  files['research/distribution.json'] = JSON.stringify(record, null, 2) + '\n';
  if (prompt !== undefined) {
    if (!prompt.trim()) throw new Error('Empty initial prompt.');
    files[inputFile] = prompt;
  }
  install(project, files);
  return {
    systemPrompt: join(project, '.qwen/system.md'),
    skill: join(project, skillDir),
    record,
  };
}

export function planLaunch(values) {
  const project = resolve(values.project);
  const only = values['prepare-only'];
  const fromFile = values['prompt-file'];
  if (
    [values.prompt, fromFile, values.resume].filter(
      (v) => v !== undefined && v !== false,
    ).length > 1
  ) {
    throw new Error('Choose one: --prompt, --prompt-file, --resume.');
  }
  const prompt =
    fromFile === undefined
      ? values.prompt
      : readFileSync(resolve(fromFile), 'utf8');
  if (values.resume) {
    if (
      !existsSync(join(project, inputFile)) ||
      !readFileSync(join(project, inputFile), 'utf8').trim()
    ) {
      throw new Error('Cannot resume without research/input.md.');
    }
  } else if (!only && prompt === undefined) {
    throw new Error(
      'Initial launch requires --prompt or --prompt-file. Use --resume only for existing runs.',
    );
  }
  const { systemPrompt, record } = prepareProject(project, prompt);
  const cli = join(repo, 'dist', 'cli.js');
  return {
    project,
    record,
    cli,
    args: [
      cli,
      '--experimental-skills',
      '-i',
      values.resume ? resumeText : prompt,
    ],
    env: {
      ...process.env,
      OPENGAME_ROOT: repo,
      QWEN_SYSTEM_MD: systemPrompt,
      OPENGAME_OVGL_RESEARCH_MODE: '1',
      GAME_TEMPLATES_DIR: join(repo, 'agent-test', 'templates'),
      GAME_DOCS_DIR: join(repo, 'agent-test', 'docs'),
    },
  };
}

function main() {
  const { values } = parseArgs({
    options: {
      project: { type: 'string' },
      prompt: { type: 'string' },
      'prompt-file': { type: 'string' },
      'prepare-only': { type: 'boolean' },
      resume: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help || !values.project?.trim()) {
    console.log(
      'Usage: node launch.mjs --project <dir> [--prepare-only] (--prompt <text> | --prompt-file <path> | --resume)',
    );
    if (!values.help) process.exitCode = 1;
    return;
  }
  const { project, record, cli, args, env } = planLaunch(values);
  console.log('OVGL research mode prepared:', project, record.sha256);
  if (values['prepare-only']) return;
  if (!existsSync(cli))
    throw new Error('Local CLI is not built. Run npm run bundle in OpenGame.');
  const result = spawnSync(process.execPath, args, {
    cwd: project,
    env,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
