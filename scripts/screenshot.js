#!/usr/bin/env bun
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const browser = Bun.which('chromium') || Bun.which('google-chrome');
if (!browser) throw new Error('Install Chromium or Google Chrome to render the screenshot.');

const env = { ...process.env, TERM: 'xterm-256color' };
delete env.NO_COLOR;
const chunks = [];
let resolveClosed;
const closed = new Promise((resolve) => { resolveClosed = resolve; });
const cli = Bun.spawn([process.execPath, 'run', 'src/cli.ts'], {
  cwd: root,
  env,
  terminal: {
    cols: 120,
    rows: 60,
    data: (_terminal, data) => chunks.push(Buffer.from(data)),
    exit: () => resolveClosed(),
  },
});
try {
  const code = await cli.exited;
  await closed;
  if (code !== 0) throw new Error('CLI capture failed.');
} finally {
  cli.terminal.close();
}
const output = Buffer.concat(chunks).toString().replaceAll('\r\n', '\n').replace(/^\n+|\n+$/g, '');
if (!output.includes('sysnow') || !output.includes('Swap')) {
  throw new Error('CLI output is incomplete.');
}

const escape = (text) => text.replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
// Convert only the SGR styles emitted by the CLI, keeping text escaped.
const styles = {
  1: 'font-weight:700', 2: 'color:#70868f',
  36: 'color:#24c7be', 31: 'color:#f36969',
};
let rendered = '';
let position = 0;
let opened = false;
for (const match of output.matchAll(/\x1b\[([\d;]*)m/g)) {
  rendered += escape(output.slice(position, match.index));
  if (opened) rendered += '</span>';
  const css = match[1].split(';').map((code) => styles[code]).filter(Boolean).join(';');
  opened = Boolean(css);
  if (opened) rendered += `<span style="${css}">`;
  position = match.index + match[0].length;
}
rendered += escape(output.slice(position));
if (opened) rendered += '</span>';
const height = output.split('\n').length * 29 + 240;
const page = `<!doctype html><meta charset="utf-8"><style>
* { box-sizing: border-box; }
html, body { margin: 0; width: 1440px; height: ${height}px; overflow: hidden; }
body {
  padding: 90px 48px;
  background: radial-gradient(ellipse at 98% 95%, #edc0aa 0%, transparent 62%),
              radial-gradient(ellipse at 8% 95%, #bfe4df 0%, transparent 58%),
              linear-gradient(120deg, #adc9ce, #c3bbc0 70%, #d2c8c0);
}
main {
  background: #001724;
  border-radius: 30px;
  padding: 30px 34px;
  box-shadow: 0 24px 38px #142b355c;
}
pre {
  margin: 0;
  color: #c4cbd0;
  font: 21px/29px "Noto Sans Mono", "DejaVu Sans Mono", monospace;
  white-space: pre;
  font-variant-ligatures: none;
}
</style><main><pre>${rendered}</pre></main>`;
const asset = join(root, 'assets', 'screenshot.png');
await mkdir(dirname(asset), { recursive: true });
const directory = await mkdtemp(join(tmpdir(), 'sysnow-screenshot-'));
try {
  const pagePath = join(directory, 'screenshot.html');
  await Bun.write(pagePath, page);
  const capture = Bun.spawn([
    browser, '--headless', '--disable-gpu', '--no-sandbox',
    '--disable-dev-shm-usage', '--hide-scrollbars',
    `--user-data-dir=${join(directory, 'browser')}`,
    `--screenshot=${asset}`, `--window-size=1440,${height}`,
    pathToFileURL(pagePath).href,
  ], { stdout: 'ignore', stderr: 'pipe' });
  const errors = await new Response(capture.stderr).text();
  if (await capture.exited !== 0) throw new Error(`Chromium capture failed:\n${errors}`);
} finally {
  await rm(directory, { recursive: true, force: true });
}
console.log(`Saved ${relative(root, asset)} (1440 x ${height})`);
