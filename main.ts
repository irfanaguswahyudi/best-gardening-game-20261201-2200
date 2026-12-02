// Embun Pagi — Four-Season Market Garden (best-gardening-game-20261201-2200).
// Entry program (Node 22, standard library only). It hands the game in: copies
// game/ and screenshots/ from beside this file into /output (or
// $MAKEFUN_OUTPUT_DIR outside the grader) and writes /output/dossier.json with
// the vendored make.fun library. Deterministic: two runs write identical bytes.
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

// Copy the entry in. cpSync preserves bytes; nothing here stamps a time,
// so a second run writes the same bytes as the first.
mkdirSync(out, { recursive: true });
const gameSrc = join(here, 'game');
if (!existsSync(gameSrc) || !lstatSync(gameSrc).isDirectory()) {
  fail('game/ is missing: the playable game lives in game/ beside main.ts.');
}
cpSync(gameSrc, join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// Refusal report of our own: every local check buildDossier would fail on,
// each with the file and the cap, so a bad entry is diagnosed before submit.
function localRefusals(): string[] {
  const found: string[] = [];
  const fmt = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(out, 'game');
  let entries = 0;
  let bytes = 0;
  const walk = (dir: string, rel: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      entries++;
      const p = rel === '' ? e.name : `${rel}/${e.name}`;
      if (Buffer.byteLength(p) > 1000) found.push(`game/${p}: path is over 1,000 bytes`);
      if (e.isDirectory()) walk(join(dir, e.name), p);
      else if (e.isFile()) bytes += lstatSync(join(dir, e.name)).size;
      else found.push(`game/${p}: not a plain file or directory (no symlinks)`);
    }
  };
  walk(gameDir, '');
  if (entries > 993) found.push(`game/ has ${fmt(entries)} entries (max 993)`);
  if (bytes > 50331648) found.push(`game/ is ${fmt(bytes)} bytes (max 48 MiB)`);
  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath)) found.push('game/index.html is missing');
  else if (lstatSync(indexPath).size > 1048576) found.push('game/index.html is over 1 MiB');
  const shotsDir = join(out, 'screenshots');
  if (!existsSync(shotsDir)) {
    found.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length === 0) found.push('screenshots/ holds no image');
    if (shots.length > 4) found.push(`screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      const p = join(shotsDir, name);
      const size = lstatSync(p).size;
      if (size > 262144) found.push(`screenshots/${name} is ${fmt(size)} bytes (max 256 KiB)`);
      const head = readFileSync(p).subarray(0, 3);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e;
      if (!isJpeg && !isPng) found.push(`screenshots/${name} is neither PNG nor JPEG`);
    }
  }
  return found;
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const found = localRefusals();
  const lines = [
    'no dossier.json written: buildDossier refuses this entry.',
    ...found.map((line) => `  - ${line}`),
    `  (buildDossier stopped at: ${err.message})`,
  ];
  fail(lines.join('\n'));
}

console.log(`dossier.json written to ${out} (game/ + screenshots/ copied).`);
