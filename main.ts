// Vowel Thief, a make.fun word-game entry (Node 22, standard library only). The game is this
// directory's game/ folder: plain static files a desktop browser loads offline (game/index.html
// and its ES modules, no library, no network request). This program hands it in: it copies game/
// and screenshots/ from beside this file to /output and writes /output/dossier.json, the summary
// the judge reads, with the vendored make.fun library.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const GAME = join(here, 'game');
const SHOTS = join(here, 'screenshots');

// The caps the gate enforces (reference/gate.json): game/ holds at most 993 files and
// directories and 48 MiB, index.html at most 1 MiB, screenshots/ at most 4 files of 256 KiB each,
// and /output as a whole at most 1000 entries and 64 MiB. The dossier's text cap shapes the
// judge's view; the rest refuse an entry the gate would refuse.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function isPngOrJpeg(path) {
  const head = readFileSync(path).subarray(0, 8);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return head.equals(png) || (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff);
}

/** Walk `dir` and count every entry and byte, following no links. */
function walk(dir, prefix) {
  let entries = 0;
  let bytes = 0;
  const stack = [prefix ?? ''];
  while (stack.length > 0) {
    const rel = stack.pop();
    const abs = rel === '' ? dir : join(dir, rel);
    for (const name of readdirSync(abs)) {
      const child = rel === '' ? name : `${rel}/${name}`;
      const st = lstatSync(join(dir, child));
      entries += 1;
      if (st.isDirectory()) stack.push(child);
      else if (st.isFile()) bytes += st.size;
      else throw new Error(`${child} is a symbolic link or special file; game/ holds plain files only`);
    }
  }
  return { entries, bytes };
}

/** Every reason the hand-in would fail the gate, checked locally before the dossier is built. */
function localRefusals() {
  const found = [];
  if (!existsSync(GAME) || !statSync(GAME).isDirectory()) {
    found.push('game/ is missing or not a directory');
    return found;
  }
  const game = walk(GAME);
  if (game.entries > CAPS.game_max_files) found.push(`game/ has ${game.entries} files and directories (max ${CAPS.game_max_files})`);
  if (game.bytes > CAPS.game_max_bytes) found.push(`game/ comes to ${game.bytes} bytes (max ${CAPS.game_max_bytes})`);
  const index = join(GAME, 'index.html');
  if (!existsSync(index) || !statSync(index).isFile()) found.push('game/index.html is missing');
  else if (statSync(index).size > 1048576) found.push('game/index.html is over 1 MiB');
  if (!existsSync(SHOTS) || !statSync(SHOTS).isDirectory()) {
    found.push('screenshots/ is missing or not a directory');
    return found;
  }
  const shots = readdirSync(SHOTS).filter((name) => !name.startsWith('.')).sort();
  if (shots.length === 0) found.push('screenshots/ holds no image');
  if (shots.length > CAPS.screenshots.max) found.push(`screenshots/ has ${shots.length} files (max ${CAPS.screenshots.max})`);
  for (const name of shots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`screenshots/${name}: bad name`);
    const path = join(SHOTS, name);
    if (!statSync(path).isFile()) found.push(`screenshots/${name} is not a regular file`);
    else if (statSync(path).size > CAPS.screenshots.max_bytes) found.push(`screenshots/${name} is over 256 KiB`);
    else if (!isPngOrJpeg(path)) found.push(`screenshots/${name} is neither a PNG nor a JPEG`);
  }
  return found;
}

const refusals = localRefusals();
if (refusals.length > 0) {
  console.error(`main.ts: refusing to hand in (${refusals.length} reason${refusals.length === 1 ? '' : 's'}):`);
  for (const line of refusals) console.error(`  ${line}`);
  process.exitCode = 1;
} else {
  mkdirSync(out, { recursive: true });
  cpSync(GAME, join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  cpSync(SHOTS, join(out, 'screenshots'), { recursive: true });
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, CAPS));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}
