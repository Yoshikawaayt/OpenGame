import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDistribution } from '../../scripts/build.mjs';
import { install } from '../../scripts/install.mjs';

const skill = '.agents/skills/ovgl-research-game';

export function prepareAgent(project) {
  const { instructions, manifest } = checkDistribution();
  install(project, {
    'AGENTS.md': readFileSync(new URL('./AGENTS.md', import.meta.url)),
    [skill + '/SKILL.md']: readFileSync(new URL('./SKILL.md', import.meta.url)),
    [skill + '/references/ovgl-instructions.md']: instructions,
  });
  return { skill: join(project, skill), sha256: manifest.sha256 };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    if (
      process.argv.length !== 4 ||
      process.argv[2] !== '--project' ||
      !process.argv[3].trim()
    ) {
      throw new Error(
        'Usage: node install.mjs --project <C-only project directory>',
      );
    }
    console.log(prepareAgent(resolve(process.argv[3])));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
