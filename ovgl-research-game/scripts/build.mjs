import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const packageRoot = fileURLToPath(new URL('../', import.meta.url));

function readMarkdown(root, relativePath) {
  return readFileSync(join(root, relativePath), 'utf8')
    .replace(/\r\n?/g, '\n')
    .trim();
}

function compile(root = packageRoot) {
  const metadata = readMarkdown(root, 'CITATION.cff');
  const version = metadata
    .match(/^version:\s*["']?([^"'\n]+)["']?$/m)?.[1]
    .trim();
  if (!version) throw new Error('CITATION.cff に版番号がありません。');

  const paths = readdirSync(join(root, 'requirements'))
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => `requirements/${name}`);
  const selection = JSON.parse(
    readMarkdown(root, 'requirements/selection.json'),
  );
  const ids = selection.adopted;
  if (
    !ids.length ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !/^R\d{2}$/.test(id) || id in selection.excluded)
  ) {
    throw new Error('採用ID一覧が不正です。');
  }

  const entries = new Map();
  const requirements = paths.map((path) => {
    const content = readMarkdown(root, path);
    const headings = content
      .split('\n')
      .filter((line) => /^##(?!#)/.test(line));
    if (!headings.length) throw new Error('要件見出しなし: ' + path);
    for (const heading of headings) {
      const match = /^## (R\d{2}) — (\S.*)$/.exec(heading);
      if (!match) throw new Error('要件見出しが不正: ' + heading);
      const [, id, title] = match;
      if (!ids.includes(id)) throw new Error('想定外の要件ID: ' + id);
      if (entries.has(id)) throw new Error('重複要件ID: ' + id);
      entries.set(id, title);
    }
    return content;
  });
  const missing = ids.filter((id) => !entries.has(id));
  if (missing.length) throw new Error('要件ID欠落: ' + missing.join(', '));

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
  const evidence = [...outputs[0].matchAll(/^## (R\d{2})　(.+)$/gm)];
  if (
    evidence.length !== ids.length ||
    new Set(evidence.map((m) => m[1])).size !== ids.length ||
    evidence.some(([, id, title]) => entries.get(id) !== title)
  ) {
    throw new Error('根拠文献と要件のID・名称が一致しません。');
  }
  const index = [
    '# 設計要件一覧',
    '',
    ...ids.map((id) => '- ' + id + ' — ' + entries.get(id)),
  ].join('\n');
  const content =
    [
      '# OVGL研究用ビデオゲーム生成支援パッケージ\n\n版 ' + version,
      ...source,
      index,
      '# 設計要件本文\n\n' + requirements.join('\n\n'),
      ...outputs,
    ].join('\n\n---\n\n') + '\n';
  return { version, selection, content };
}

export function renderDistribution(root = packageRoot) {
  return compile(root).content;
}

export function sha256(content) {
  return createHash('sha256').update(content).digest('hex');
}

function artifacts(root) {
  const { version, selection, content } = compile(root);
  const adapters = {};
  for (const name of ['agent', 'opengame']) {
    const folder = join(root, 'adapters', name);
    const files = readdirSync(folder)
      .filter((f) => /\.(md|mjs)$/.test(f) && f !== 'README.md')
      .sort();
    adapters[name] = {
      version,
      sha256: Object.fromEntries(
        files.map((file) => [file, sha256(readFileSync(join(folder, file)))]),
      ),
    };
  }
  const manifest = { version, selection, sha256: sha256(content), adapters };
  return {
    'ovgl-instructions.md': content,
    'manifest.json': JSON.stringify(manifest, null, 2) + '\n',
  };
}

export function writeDistribution(root = packageRoot) {
  const files = artifacts(root);
  const dir = join(root, 'dist');
  mkdirSync(dir, { recursive: true });
  for (const [file, content] of Object.entries(files))
    writeFileSync(join(dir, file), content);
  return join(dir, 'ovgl-instructions.md');
}

export function checkDistribution(root = packageRoot) {
  const files = artifacts(root);
  for (const [file, expected] of Object.entries(files)) {
    const bytes = readFileSync(join(root, 'dist', file));
    if (!bytes.equals(Buffer.from(expected)))
      throw new Error(
        file + ' が古いか不一致です。build.mjs を実行してください。',
      );
  }
  return {
    instructions: files['ovgl-instructions.md'],
    manifest: JSON.parse(files['manifest.json']),
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    if (!process.argv.includes('--check')) console.log(writeDistribution());
    const { manifest } = checkDistribution();
    console.log('OVGL ' + manifest.version + ' SHA-256 ' + manifest.sha256);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
