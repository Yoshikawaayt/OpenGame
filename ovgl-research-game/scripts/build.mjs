import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../', import.meta.url));

function readMarkdown(root, relativePath) {
  return readFileSync(join(root, relativePath), 'utf8').replace(/\r\n/g, '\n').trim();
}

export function renderDistribution(root = packageRoot) {
  const metadata = readMarkdown(root, 'CITATION.cff');
  const version = metadata.match(/^version:\s*["']?([^"'\n]+)["']?$/m)?.[1].trim();
  if (!version) throw new Error('CITATION.cff に版番号がありません。');

  const paths = readdirSync(join(root, 'requirements'))
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => `requirements/${name}`);
  const entries = new Map();
  const requirements = paths.map((path) => {
    const content = readMarkdown(root, path);
    const headings = [...content.matchAll(/^## ([A-Z0-9]+(?:-[A-Z0-9]+)+) — (.+)$/gm)];
    if (headings.length === 0) {
      throw new Error(`要件見出し（## ID — 名称）がありません: ${path}`);
    }
    for (const [, id, title] of headings) {
      if (entries.has(id)) throw new Error(`重複要件ID: ${id} (${path})`);
      entries.set(id, title.trim());
    }
    return content;
  });
  if (entries.size === 0) throw new Error('要件がありません。');

  const source = [
    'core/instructions.md',
    'core/review.md',
    'core/interview.md',
  ].map((path) => readMarkdown(root, path));
  const outputs = [
    'references/evidence.md',
    'templates/research-specification.md',
    'templates/requirements-review.md',
    'templates/verification.md',
  ].map((path) => readMarkdown(root, path));
  const index = ['# 設計要件一覧', ...[...entries].map(([id, title]) => `- ${id} — ${title}`)].join('\n');

  return [
    `# OVGL研究用ゲーム生成支援パッケージ\n\n版 ${version}\n\nこの文書は共通指示、設計要件、根拠文献、出力様式から生成されています。以下の情報を参照して研究仕様を検討してください。`,
    ...source,
    index,
    '# 設計要件本文\n\n' + requirements.join('\n\n'),
    ...outputs,
  ].join('\n\n---\n\n') + '\n';
}

export function writeDistribution(root = packageRoot) {
  const output = join(root, 'dist', 'ovgl-instructions.md');
  const content = renderDistribution(root);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, content, 'utf8');
  return output;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.includes('--check')) {
      const expected = renderDistribution();
      const actual = readFileSync(join(packageRoot, 'dist', 'ovgl-instructions.md'), 'utf8').replace(/\r\n/g, '\n');
      if (expected !== actual) throw new Error('配布物が古くなっています。build.mjs を実行してください。');
      console.log('共通指示の配布物を確認しました。');
    } else {
      console.log(writeDistribution());
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
