import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = resolve(new URL('..', import.meta.url).pathname);
const kit = resolve(root, '../diff-speed-01-run-20261126-kit');
const practice = join(kit, 'practice/input');
const baseline = join(kit, 'baselines/makefun-diff/main.ts');
const temp = mkdtempSync(join(tmpdir(), 'diff-speed-bench-'));
const node = process.execPath;
const reps = Number(process.env.BENCH_N ?? 7);

function cpuRun(args, inDir, outDir) {
  mkdirSync(outDir, { recursive: true });
  const r = spawnSync('bash', ['-c', 'TIMEFORMAT="%U %S"; time "$@"', 'bench', node, ...args], { cwd: root, env: { ...process.env, MAKEFUN_INPUT_DIR: inDir, MAKEFUN_OUTPUT_DIR: outDir }, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const match = r.stderr.match(/(?:^|\n)(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)\s*$/);
  if (r.status !== 0 || !match) throw new Error(`${args.join(' ')} failed: ${r.stderr}`);
  return (Number(match[1]) + Number(match[2])) * 1e6;
}
function median(xs) { const a = [...xs].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; }

try {
  const control = [];
  for (let i = 0; i < reps; i++) control.push(cpuRun(['-e', ''], practice, join(temp, `null-${i}`)));
  const ours = [], house = [];
  for (let i = 0; i < reps + 1; i++) {
    const o = cpuRun([join(root, 'main.ts')], practice, join(temp, `ours-${i}`));
    const b = cpuRun([baseline], practice, join(temp, `base-${i}`));
    if (i) { ours.push(o); house.push(b); }
  }
  const ctl = median(control);
  console.log(`practice, ${reps} timed runs after one warm-up; raw child user+sys CPU, median null control=${ctl} us`);
  console.log(`ours: ${Math.max(0, median(ours) - ctl)} us net (raw ${median(ours)} us)`);
  console.log(`baseline: ${Math.max(0, median(house) - ctl)} us net (raw ${median(house)} us)`);
  console.log(`raw ours runs: ${ours.join(', ')}`);
  console.log(`raw baseline runs: ${house.join(', ')}`);
} finally { rmSync(temp, { recursive: true, force: true }); }
