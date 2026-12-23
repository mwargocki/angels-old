// Dependency-free quality gate: every .js file parses, and the basic formatting rules hold
// (no tabs, no trailing whitespace, one final newline).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['node_modules', '.git', '.idea', 'data']);
const TEXT = new Set(['.js', '.css', '.html', '.md', '.json', '.yml']);

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

const problems = [];
for (const file of walk(root)) {
  const ext = path.extname(file);
  if (!TEXT.has(ext)) continue;
  const rel = path.relative(root, file);
  const text = fs.readFileSync(file, 'utf8');
  if (!text.endsWith('\n') || text.endsWith('\n\n')) problems.push(`${rel}: must end with exactly one newline`);
  text.split('\n').forEach((line, i) => {
    if (/\t/.test(line)) problems.push(`${rel}:${i + 1}: tab character`);
    if (/\s+$/.test(line)) problems.push(`${rel}:${i + 1}: trailing whitespace`);
  });
  if (ext === '.js') {
    const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    if (result.status !== 0) problems.push(`${rel}: ${result.stderr.trim()}`);
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('check: ok');
