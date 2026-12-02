// Cross-platform, local acceptance checks. No API calls or dataset edits.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const crash = join(root, 'plan_crash', 'crash_repro');
const perf = join(root, 'plan_efficency', 'gofl-run', 'src');
const extension = join(root, 'extension');
const sample = join(crash, 'testdata', 'goflsample');
const tmp = mkdtempSync(join(tmpdir(), 'gofl-verify-'));
const suffix = process.platform === 'win32' ? '.exe' : '';
const crashBin = join(tmp, 'gofl-crash' + suffix);
const perfBin = join(tmp, 'gofl-perf' + suffix);
const crashOnly = process.argv.includes('--crash-only');
const skipInstall = process.argv.includes('--skip-install');

function run(cmd, args, cwd, capture = false) {
  console.log(`\n> ${cmd} ${args.join(' ')}\n  cwd: ${cwd}`);
  const result = spawnSync(cmd, args, { cwd, encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    maxBuffer: 32 * 1024 * 1024,
    // npm is a .cmd shim on Windows; only constant npm commands use a shell.
    shell: process.platform === 'win32' && cmd === 'npm' });
  if (result.error || result.status !== 0) {
    if (capture) console.error(result.stderr, result.stdout);
    throw new Error(`${cmd} failed: ${result.error?.message ?? result.status}`);
  }
  return result.stdout;
}

try {
  run('go', ['version'], root);
  run('go', ['vet', './...'], crash);
  run('go', ['test', '-count=1', './...'], crash);
  run('go', ['build', '-trimpath', '-o', crashBin, './cmd/gofl'], crash);
  assert.ok(!existsSync(join(sample, 'gofl-localize.json')), 'Remove stale Agent answer from the seeded dataset before verification');
  for (const mode of ['e0', 'e1']) {
    const output = JSON.parse(run(crashBin, ['crash', '-dir', sample, '-test', './crash', '-run', '^TestLoginAnon$', '-agent-prompt', '-agent-mode', mode, '-format', 'json'], crash, true));
    assert.equal(output.mode, mode.toUpperCase());
    assert.ok(output.events >= 1, 'C9 must still panic');
    assert.equal(output.files[0]?.file, 'crash/hard.go');
    assert.ok(output.prompt.includes('gofl-localize.json'));
    assert.equal(output.prompt.includes('Where gofl ranks the suspicion'), mode === 'e1');
  }
  console.log('PASS: Crash CLI C9 + E0/E1 smoke test');
  const c9Log = join(tmp, 'c9.log');
  const traces = [];
  for (const name of ['TestLoginAnon', 'TestLogoutAnon', 'TestRefreshAnon']) {
    const r = spawnSync('go', ['test', './crash', '-run', `^${name}$`, '-count=1'], {
      cwd: sample, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
    });
    assert.ok(!r.error && r.status !== null && r.status !== 0, `${name}: expected intentional failure`);
    const trace = r.stdout + '\n' + r.stderr;
    assert.ok(trace.includes('nil pointer dereference'), `${name}: expected C9 panic`);
    traces.push(trace);
  }
  writeFileSync(c9Log, traces.join('\n'));
  const grouped = JSON.parse(run(crashBin, ['crash', '-dir', sample, '-log', c9Log, '-agent-prompt', '-agent-mode', 'e1', '-format', 'json'], crash, true));
  assert.equal(grouped.events, 3);
  assert.equal(grouped.groups, 1);
  assert.ok(grouped.prompt.includes('grouping level 4 of 4'));
  console.log('PASS: C9 three real crashes merged at level 4');
  if (crashOnly) {
    console.log('NOT VERIFIED: Performance and Extension (requested --crash-only)');
  } else {
    run('go', ['vet', './...'], perf);
    run('go', ['test', '-count=1', './...'], perf);
    run('go', ['build', '-trimpath', '-o', perfBin, './cmd/gofl'], perf);
    const profiles = join(perf, 'testdata', 'profiles');
    const out = join(tmp, 'profiles-out');
    run(perfBin, ['perf', '-base', join(profiles, 'dedup_base.pprof'), '-scaled', join(profiles, 'dedup_scaled.pprof'), '-out', out], perf);
    const diag = JSON.parse(readFileSync(join(out, 'diagnostics.json'), 'utf8'));
    const hotspots = JSON.parse(readFileSync(join(out, 'hotspots.json'), 'utf8'));
    assert.equal(diag.status, 'ok');
    assert.ok(Array.isArray(hotspots) && hotspots.length > 0);
    console.log('PASS: Performance CLI saved-profile smoke test');
    if (!skipInstall) run('npm', ['ci'], extension);
    run('npm', ['test'], extension);
    run('npm', ['run', 'package'], extension);
    console.log('PASS: Extension tests and packaging');
  }
  console.log('\nAutomated checks finished. Manual VS Code UI, real Agent, B1 and research evidence are not certified by this script. See docs/ACCEPTANCE.md.');
} catch (e) {
  console.error(`\nFAIL: ${e.message}`);
  process.exitCode = 1;
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
