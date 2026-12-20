import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { sha256 } from './build.mjs';

// Validate all destinations before adding files. Never replace an existing file.
export function install(project, files) {
  const pending = [];
  for (const [relative, content] of Object.entries(files)) {
    let path = resolve(project);
    for (const part of relative.split('/')) {
      path = join(path, part);
      if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) {
        throw new Error('Refusing linked destination: ' + path);
      }
    }
    if (!existsSync(path)) pending.push([path, content]);
    else if (!readFileSync(path).equals(Buffer.from(content))) {
      throw new Error(
        'Existing file differs: ' + path + '. Use a new project.',
      );
    }
  }
  for (const [path, content] of pending) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content, { flag: 'wx' });
  }
  for (const [relative, content] of Object.entries(files)) {
    if (sha256(readFileSync(join(project, relative))) !== sha256(content)) {
      throw new Error('SHA-256 mismatch: ' + relative);
    }
  }
}
