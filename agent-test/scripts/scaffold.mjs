import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = fileURLToPath(new URL('../', import.meta.url));
const archetypes = [
  'platformer',
  'top_down',
  'grid_logic',
  'tower_defense',
  'ui_heavy',
];

export function scaffold(project, archetype) {
  if (!archetypes.includes(archetype))
    throw new Error(`Unknown game archetype: ${archetype}`);
  const templates = process.env.GAME_TEMPLATES_DIR || join(base, 'templates');
  const docs = process.env.GAME_DOCS_DIR || join(base, 'docs');
  const core = join(templates, 'core');
  const moduleCode = join(templates, 'modules', archetype, 'src');
  const moduleDocs = join(docs, 'modules', archetype);
  for (const path of [
    core,
    moduleCode,
    moduleDocs,
    join(docs, 'gdd', 'core.md'),
    join(docs, 'asset_protocol.md'),
    join(docs, 'debug_protocol.md'),
    join(moduleDocs, 'template_api.md'),
    join(moduleDocs, 'design_rules.md'),
  ]) {
    if (!existsSync(path))
      throw new Error(`Missing upstream template: ${path}`);
  }
  const coreFiles = readdirSync(core).filter((name) => !name.startsWith('.'));
  const targets = [...coreFiles, 'public', 'docs'];
  const conflicts = targets.filter((name) => existsSync(join(project, name)));
  if (conflicts.length > 0) {
    throw new Error(
      `Scaffolding would overwrite existing project files: ${conflicts.join(', ')}. Use a fresh game project or resume its existing scaffold.`,
    );
  }
  mkdirSync(project, { recursive: true });
  for (const name of coreFiles) {
    cpSync(join(core, name), join(project, name), { recursive: true });
  }
  // Upstream intentionally overlays module implementations and config on the core.
  cpSync(moduleCode, join(project, 'src'), { recursive: true });
  mkdirSync(join(project, 'public', 'assets'), { recursive: true });
  mkdirSync(join(project, 'docs', 'gdd'), { recursive: true });
  cpSync(join(docs, 'gdd', 'core.md'), join(project, 'docs', 'gdd', 'core.md'));
  for (const name of ['asset_protocol.md', 'debug_protocol.md']) {
    cpSync(join(docs, name), join(project, 'docs', name));
  }
  cpSync(moduleDocs, join(project, 'docs', 'modules', archetype), {
    recursive: true,
  });
}

export function installDependencies(project) {
  // npm.cmd is a shell entry point on Windows. All arguments are fixed, and
  // the project directory is passed separately instead of interpolated.
  const isWindows = process.platform === 'win32';
  const result = spawnSync(
    isWindows ? 'npm.cmd' : 'npm',
    ['install', '--no-audit', '--no-fund'],
    { cwd: project, stdio: 'inherit', shell: isWindows },
  );
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(
      `npm install failed (exit ${result.status ?? result.signal})`,
    );
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    scaffold(process.cwd(), process.argv[2]);
    console.log(`Scaffolded ${process.argv[2]} in ${process.cwd()}`);
    installDependencies(process.cwd());
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
