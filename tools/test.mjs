import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const root = resolve(new URL('..', import.meta.url).pathname);
const kit = resolve(root, '../diff-speed-01-run-20261126-kit');
const refPath = join(kit, 'baselines/makefun-diff/vendor/makefun-diff/index.js');
const { diffPatch } = await import(pathToFileURL(refPath));
const temp = mkdtempSync(join(tmpdir(), 'diff-speed-test-'));
const node = process.execPath;
let fuzzCount = 0;
let drawnSets = 0;

function call(args, env = {}) {
  const r = spawnSync(node, args, { cwd: root, env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${args.join(' ')} failed (${r.status}):\n${r.stderr}`);
  return r.stdout;
}
function runMain(inDir, outDir) {
  mkdirSync(outDir, { recursive: true });
  call([join(root, 'main.ts')], { MAKEFUN_INPUT_DIR: inDir, MAKEFUN_OUTPUT_DIR: outDir });
  return JSON.parse(readFileSync(join(outDir, 'answers.json'), 'utf8'));
}
function assertAnswers(inputs, outputs, label) {
  if (inputs.length !== outputs.length) throw new Error(`${label}: answer count mismatch`);
  for (let i = 0; i < inputs.length; i++) {
    const expected = diffPatch(inputs[i].input);
    if (outputs[i] !== expected) throw new Error(`${label}: mismatch at case ${i}`);
  }
}

try {
  const practiceIn = join(kit, 'practice/input');
  const practiceCases = JSON.parse(readFileSync(join(practiceIn, 'cases.json'), 'utf8'));
  const practice = runMain(practiceIn, join(temp, 'practice-out'));
  assertAnswers(practiceCases, practice, 'practice');
  const expectedPractice = JSON.parse(readFileSync(join(kit, 'practice/reference/expected.json'), 'utf8'));
  for (let i = 0; i < practice.length; i++) {
    if (practice[i] !== expectedPractice.cases[i].output) throw new Error(`practice: stored expected mismatch at case ${i}`);
  }

  const draw = join(kit, 'program/generator/draw.ts');
  for (let i = 0; i < 20; i++) {
    const base = join(temp, `draw-${i}`), inDir = join(base, 'input'), genOut = join(base, 'gen-out'), answerOut = join(base, 'answer-out');
    mkdirSync(inDir, { recursive: true }); mkdirSync(genOut, { recursive: true });
    const seed = randomBytes(32).toString('hex');
    writeFileSync(join(inDir, 'seed.json'), JSON.stringify({ schema: 'agent-fun/instance-seed/v1', seed }));
    call([draw], { MAKEFUN_INPUT_DIR: inDir, MAKEFUN_OUTPUT_DIR: genOut });
    const generatedIn = join(genOut, 'input');
    const generated = JSON.parse(readFileSync(join(generatedIn, 'cases.json'), 'utf8'));
    const expected = JSON.parse(readFileSync(join(genOut, 'reference/expected.json'), 'utf8'));
    const answers = runMain(generatedIn, answerOut);
    for (let j = 0; j < answers.length; j++) if (answers[j] !== expected.cases[j].output) throw new Error(`draw set ${i + 1}: mismatch at ${generated[j].id}`);
    drawnSets++;
  }

  // Deterministic small-text fuzzing, weighted toward the edge cases in the specification.
  let state = 0x2f6e2b1;
  const rnd = n => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state % n; };
  const atoms = ['', 'a', 'b', 'c', 'same', '}', '\r', 'x\r', '  ', 'λ', '🙂'];
  for (let i = 0; i < 5000; i++) {
    let old, newer;
    switch (i % 12) {
      case 0: old = newer = ''; break;
      case 1: old = newer = 'same\n'; break;
      case 2: old = `${atoms[rnd(atoms.length)]}\n`.repeat(rnd(8)); newer = ''; break;
      case 3: old = ''; newer = `${atoms[rnd(atoms.length)]}\n`.repeat(rnd(8)); break;
      default: {
        const make = () => {
          const len = rnd(14); let s = '';
          for (let j = 0; j < len; j++) s += atoms[rnd(atoms.length)] + (rnd(5) === 0 ? '' : '\n');
          return s;
        };
        old = make(); newer = make();
      }
    }
    const input = { old, new: newer };
    const expected = diffPatch(input);
    const actual = (await import(pathToFileURL(join(root, 'solve.js')))).run(input);
    if (actual !== expected) throw new Error(`fuzz mismatch #${i}\nold=${JSON.stringify(old)}\nnew=${JSON.stringify(newer)}\nexpected=${JSON.stringify(expected)}\nactual=${JSON.stringify(actual)}`);
    fuzzCount++;
  }
  console.log(`PASS: practice ${practice.length}/${practice.length}; drawn sets ${drawnSets} (80 cases); fuzz ${fuzzCount}/5000`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
