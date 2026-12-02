import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const checkTags = () => {
  const updates = readFileSync(0, 'utf8').trim();
  if (!updates) return;

  for (const line of updates.split('\n')) {
    const fields = line.trim().split(/\s+/);
    if (fields.length !== 4) throw new Error('Invalid pre-push input.');
    const [, localObject, remoteRef] = fields;
    if (!remoteRef.startsWith('refs/tags/v') || /^0+$/.test(localObject)) continue;
    if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(localObject)) {
      throw new Error('Invalid Git object ID.');
    }

    const tag = remoteRef.slice('refs/tags/'.length);
    let manifest;
    try {
      // Peel annotated tags and read the committed file, not the working tree.
      manifest = JSON.parse(execFileSync('git', ['show', `${localObject}^{commit}:package.json`], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }));
    } catch {
      throw new Error(`Cannot read package.json from the commit referenced by ${tag}.`);
    }
    if (typeof manifest.version !== 'string' || !manifest.version) {
      throw new Error(`Missing package.json version in the commit referenced by ${tag}.`);
    }
    const expected = `v${manifest.version}`;
    if (tag !== expected) {
      throw new Error(`Cannot push ${tag}: package.json at this tag has version ${manifest.version}. Expected ${expected}. Commit the intended version before creating its tag.`);
    }
  }
};

try {
  checkTags();
} catch (error) {
  console.error(`Tag check failed: ${error.message}`);
  process.exitCode = 1;
}
