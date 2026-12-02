#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [tag, artifactsArgument, outputArgument = 'dist/aur'] = process.argv.slice(2);
if (!tag || !/^v?\d+\.\d+\.\d+$/.test(tag) || !artifactsArgument) {
  throw new Error('Usage: node scripts/prepare-aur.js <vX.Y.Z|X.Y.Z> <artifacts-directory> [output-directory]');
}
const manifest = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
const version = tag.replace(/^v/, '');
if (manifest.version !== version) throw new Error('Release tag must match package.json version.');
if (!manifest.license || !/^[A-Za-z0-9.-]+$/.test(manifest.license)) {
  throw new Error('Set a single SPDX license identifier in package.json before preparing AUR metadata.');
}
const artifacts = resolve(artifactsArgument);
const hash = (content) => createHash('sha256').update(content).digest('hex');
const substitutions = {
  VERSION: version,
  TAG: tag,
  LICENSE: manifest.license,
  LICENSE_SHA256: hash(await readFile(resolve(root, 'LICENSE'))),
};
for (const arch of ['x64', 'arm64']) {
  const name = `sysnow-linux-${arch}-glibc`;
  const archivePath = resolve(artifacts, name, `${name}.tar.gz`);
  const binary = execFileSync('tar', ['-xOzf', archivePath, 'sysnow'], { maxBuffer: 512 * 1024 * 1024 });
  const expectedMachine = arch === 'x64' ? 62 : 183;
  if (binary.length < 20 || binary.subarray(0, 4).toString('hex') !== '7f454c46'
      || binary[4] !== 2 || binary[5] !== 1 || binary.readUInt16LE(18) !== expectedMachine) {
    throw new Error(`Expected a Linux ${arch} ELF executable.`);
  }
  substitutions[`${arch.toUpperCase()}_SHA256`] = hash(await readFile(archivePath));
}
const template = await readFile(resolve(root, 'packaging/aur/PKGBUILD.in'), 'utf8');
const recipe = template.replace(/@([A-Z0-9_]+)@/g, (_match, key) => {
  if (!(key in substitutions)) throw new Error(`Unknown placeholder: ${key}`);
  return substitutions[key];
});
const output = resolve(outputArgument);
await mkdir(output, { recursive: true });
await writeFile(resolve(output, 'PKGBUILD'), recipe);
console.log(`Prepared ${resolve(output, 'PKGBUILD')}`);
