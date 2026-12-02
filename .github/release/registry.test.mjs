import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const releaseScript = fileURLToPath(new URL('./release.mjs', import.meta.url));
const repository = 'Skulldorom/MUI-universal-table';
const older = 'a'.repeat(40);
const sha = 'b'.repeat(40);
const newer = 'c'.repeat(40);
const pagination = '99b9f02ff08ac82d7b9dfa810912ee8f7cb62311';
const name = 'mui-universal-table';
const version = '2.2.0';
const filename = `${name}-${version}.tgz`;
const bytes = 'fixture tarball';
const hash = createHash('sha512').update(bytes).digest('base64');

// Exercise the production CLI and command arguments without calling GitHub or npm.
const preload = `
import { readFileSync } from 'node:fs';
const root = 'https://github.com/${repository}';
const path = '/repos/${repository}/';
const version = '${version}';
const name = '${name}';
const integrity = 'sha512-${hash}';
const workflow = { repository: root, path: '.github/workflows/release.yml', ref: 'refs/heads/main' };
const run = { id: 12, workflow_id: 34, path: '.github/workflows/tests.yml', event: 'push', head_branch: 'main',
  repository: { full_name: '${repository}' }, head_repository: { full_name: '${repository}' },
  status: 'completed', conclusion: 'success', head_sha: '${sha}', run_attempt: 2 };
const attestation = sha => ({ _type: 'https://in-toto.io/Statement/v1', predicateType: 'https://slsa.dev/provenance/v1',
  subject: [{ name: 'pkg:npm/' + name + '@' + version, digest: { sha512: Buffer.from('${hash}', 'base64').toString('hex') } }],
  predicate: { buildDefinition: { externalParameters: { workflow }, internalParameters: { github: { event_name: 'workflow_run' } },
    resolvedDependencies: [{ uri: 'git+' + root + '@refs/heads/main', digest: { gitCommit: sha } }] } } });
globalThis.fetch = async url => {
  const data = JSON.parse(readFileSync(process.env.STATE));
  const release = data.releases[0];
  const { pathname, origin } = new URL(url);
  if (origin === 'https://api.github.com') {
    if (pathname === path + 'branches/main') return Response.json({ name: 'main', protected: true });
    if (pathname === path + 'environments/npm-release') return Response.json({ deployment_branch_policy:
      data.unrestricted ? null : { custom_branch_policies: true, protected_branches: false } });
    if (pathname === path + 'environments/npm-release/deployment-branch-policies')
      return Response.json({ branch_policies: [{ type: 'branch', name: 'main' }] });
    if (pathname === path + 'actions/workflows/tests.yml') return Response.json({ id: 34, path: run.path });
    if (pathname === path + 'actions/runs/12/attempts/2') return Response.json({ ...run, head_sha: data.testedSha ?? run.head_sha });
    if (pathname === path + 'actions/runs/12/attempts/2/jobs') return Response.json({ jobs:
      ['General tests', 'Smoke tests'].map(name => ({ name, run_id: run.id, run_attempt: 2,
        head_sha: data.testedSha ?? run.head_sha, status: 'completed', conclusion: data.failedJob === name ? 'failure' : 'success' })) });
    if (pathname === path + 'releases') return Response.json(data.releases);
    if (pathname === path + 'releases/42') return Response.json(release);
    if (pathname.endsWith('/pulls')) {
      const commit = pathname.split('/').at(-2);
      const labels = data.labels[commit] ?? [];
      return Response.json([{ merged_at: 'now', merge_commit_sha: commit, base: { ref: 'main' },
        labels: labels.map(name => ({ name })) }]);
    }
  }
  if (origin === 'https://registry.npmjs.org') {
    if (pathname.endsWith('/dist-tags')) return Response.json({ latest: data.published ? version : '2.1.99' });
    const baseline = pathname.includes('2.1.99');
    if (!baseline && !data.published) return new Response(null, { status: 404 });
    const v = baseline ? '2.1.99' : version;
    if (pathname.includes('/attestations/')) {
      const statement = attestation(baseline ? '${older}' : '${sha}');
      statement.subject[0].name = 'pkg:npm/' + name + '@' + v;
      return Response.json({ attestations: [{ predicateType: statement.predicateType, bundle: { dsseEnvelope: {
        payloadType: 'application/vnd.in-toto+json', payload: Buffer.from(JSON.stringify(statement)).toString('base64'),
      } } }] });
    }
    if (pathname.endsWith('.tgz')) return new Response(!baseline && data.corrupt ? 'corrupt' : '${bytes}');
    return Response.json({ name, version: v, dist: { integrity, tarball: 'https://registry.npmjs.org/' + name + '/-/' + name + '-' + v + '.tgz' } });
  }
  throw new Error('Unexpected request: ' + url);
};
`;

const fakeCommand = `#!${process.execPath}
const fs = require('node:fs');
const { basename } = require('node:path');
const args = process.argv.slice(2);
const data = JSON.parse(fs.readFileSync(process.env.STATE));
function save(write) {
  data.writes.push(write);
  fs.writeFileSync(process.env.STATE, JSON.stringify(data));
}
switch (basename(process.argv[1])) {
case 'git':
  if (args[0] === 'rev-parse') console.log(process.env.GITHUB_SHA);
  else if (args[0] === 'rev-list') console.log(data.history.join('\\n'));
  else if (args[0] === 'ls-remote') {
    if (args.includes('refs/heads/main')) console.log(data.history[0] + '\\trefs/heads/main');
    if (args.includes('refs/tags/v*')) console.log('${older}\\trefs/tags/v2.1.99');
    if (data.tag && (args.includes('refs/tags/v*') || args.includes('refs/tags/v${version}')))
      console.log(data.tag + '\\trefs/tags/v${version}');
  } else if (args[0] !== 'fetch') process.exit(1);
  break;
case 'gh':
  if (args.includes('tag_name=v${version}') && args.includes('draft=true') && args.includes('target_commitish=${sha}')) {
    data.releases.unshift({ id: 42, tag_name: 'v${version}', draft: true, target_commitish: '${sha}', author: { login: 'github-actions[bot]' } });
    save('draft');
    console.log(JSON.stringify(data.releases[0]));
  } else if (args.includes('ref=refs/tags/v${version}') && args.includes('sha=${sha}')) {
    if (data.tag) process.exit(1);
    data.tag = '${sha}';
    save('tag');
    console.log(JSON.stringify({ ref: 'refs/tags/v${version}', object: { sha: data.tag } }));
  } else if (args.includes('repos/${repository}/releases/42') && args.includes('draft=false') && args.includes('target_commitish=main')) {
    data.releases[0].draft = false;
    save('release');
    console.log(JSON.stringify(data.releases[0]));
  } else process.exit(1);
  break;
case 'npm':
  if (args[0] !== 'publish' || !args[1].endsWith('/${filename}') || !args.includes('--provenance') || !args.includes('--ignore-scripts')) process.exit(1);
  if (data.published || data.tag !== '${sha}') process.exit(1);
  data.published = !data.failBeforeAccept;
  save('npm');
  if (data.failBeforeAccept || data.failAfterAccept) process.exit(1);
  break;
}
`;

async function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'mui-release-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'bin'));
  for (const command of ['git', 'gh', 'npm']) writeFileSync(join(dir, 'bin', command), fakeCommand, { mode: 0o755 });
  writeFileSync(join(dir, 'preload.mjs'), preload);
  writeFileSync(join(dir, filename), bytes);
  const pack = join(dir, 'pack.json');
  writeFileSync(pack, JSON.stringify({ [filename]: { filename, integrity: `sha512-${hash}` } }));
  const file = join(dir, 'state.json');
  const state = () => JSON.parse(readFileSync(file));
  const update = data => writeFileSync(file, JSON.stringify(data));
  update({ history: [sha, pagination, older], labels: { [sha]: [], [pagination]: ['version:minor'] },
    releases: [{ tag_name: 'v2.1.99' }], writes: [] });
  const run = (step, env = {}) => {
    const out = join(dir, 'output');
    writeFileSync(out, '');
    const event = join(dir, 'event.json');
    writeFileSync(event, JSON.stringify({ action: 'completed', repository: { full_name: repository }, workflow_run: {
      id: 12, workflow_id: 34, run_attempt: 2, head_sha: state().testedSha ?? sha, event: 'push', head_branch: 'main',
      repository: { full_name: repository }, head_repository: { full_name: repository }, status: 'completed', conclusion: 'success',
    } }));
    const summary = join(dir, 'summary');
    writeFileSync(summary, '');
    execFileSync(process.execPath, ['--import', join(dir, 'preload.mjs'), releaseScript, step], { stdio: 'pipe', env: {
      ...process.env, GITHUB_REPOSITORY: repository, GITHUB_SERVER_URL: 'https://github.com', GITHUB_API_URL: 'https://api.github.com',
      GITHUB_WORKFLOW_REF: `${repository}/.github/workflows/release.yml@refs/heads/main`, GITHUB_REF: 'refs/heads/main',
      GITHUB_SHA: sha, GITHUB_EVENT_NAME: 'workflow_run', GITHUB_EVENT_PATH: event,
      GH_TOKEN: 'fixture', GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: summary, RUNNER_TEMP: dir,
      RELEASE_VERSION: version, RELEASE_ID: '42', PACK_RESULT: step === 'publish' ? pack : '', STATE: file,
      PATH: `${join(dir, 'bin')}:${process.env.PATH}`, ...env,
    } });
    return readFileSync(out, 'utf8');
  };
  return { run, state, update, summary: () => readFileSync(join(dir, 'summary'), 'utf8'),
    replaceTarball: () => writeFileSync(join(dir, filename), 'corrupt') };
}

test('reserves the pending pagination minor and publishes only once across retries', async t => {
  const { run, state, update, summary } = await setup(t);
  assert.equal(run('check'), 'eligible=true\n');
  assert.match(run('prepare'), /id=42\nversion=2\.2\.0\nmode=pack/);
  assert.throws(() => run('publish', { RELEASE_ID: '43' }), /Release reservation changed/);
  assert.deepEqual(state().writes, ['draft']);
  update({ ...state(), history: [newer, sha, pagination, older], failBeforeAccept: true, testedSha: newer });
  assert.throws(() => run('prepare', { GITHUB_SHA: newer }), /rerun the matching Release run first/);
  assert.match(summary(), /Release blocked: Release v2\.2\.0 is reserved for/);
  update({ ...state(), testedSha: sha });
  assert.throws(() => run('prepare', { GITHUB_SHA: newer }), /does not match the tested SHA/);
  assert.throws(() => run('publish', { GITHUB_SHA: newer }), /does not match the tested SHA/);
  update({ ...state(), failedJob: 'Smoke tests' });
  assert.throws(() => run('publish'), /Missing successful Smoke tests/);
  assert.deepEqual(state().writes, ['draft']);
  update({ ...state(), failedJob: null });
  assert.throws(() => run('publish'), /Command failed: npm publish/);
  assert.deepEqual(state().writes, ['draft', 'tag', 'npm']);
  assert.match(run('prepare'), /mode=pack/);
  update({ ...state(), failBeforeAccept: false, failAfterAccept: true });
  run('publish');
  assert.equal(run('prepare'), '');
  assert.match(summary(), /No unreleased changes.*v2\.2\.0 already covers it/);
  assert.equal(run('publish'), '');
  assert.deepEqual(state().writes, ['draft', 'tag', 'npm', 'npm', 'release']);
});

test('refuses to tag or publish when the tested artifact digest changes', async t => {
  const { run, state, replaceTarball } = await setup(t);
  run('prepare');
  replaceTarball();
  assert.throws(() => run('publish'), /Release artifact integrity mismatch/);
  assert.deepEqual(state().writes, ['draft']);
});

test('finalizes without a rebuild only after verifying the exact registry bytes', async t => {
  const { run, state, update } = await setup(t);
  run('prepare');
  update({ ...state(), tag: sha, published: true, corrupt: true });
  assert.throws(() => run('prepare'), /Registry tarball integrity mismatch/);
  assert.throws(() => run('publish', { PACK_RESULT: '' }), /Registry tarball integrity mismatch/);
  update({ ...state(), corrupt: false });
  assert.match(run('prepare'), /mode=finalize/);
  run('publish', { PACK_RESULT: '' });
  assert.deepEqual(state().writes, ['draft', 'release']);
});

test('reports ineligible or stale runs without creating a reservation', async t => {
  const { run, state, update, summary } = await setup(t);
  assert.equal(run('check', { GITHUB_SHA: newer }), '');
  assert.match(summary(), /Release skipped: Release SHA does not match the tested SHA/);
  assert.equal(run('check', { GITHUB_EVENT_NAME: 'workflow_dispatch' }), '');
  assert.match(summary(), /Release skipped: Release requires the native Release workflow checkout on main/);
  assert.throws(() => run('prepare', { GITHUB_REF: 'refs/tags/v2.2.0' }), /native Release workflow checkout on main/);
  update({ ...state(), history: [newer, sha, pagination, older] });
  assert.equal(run('prepare'), '');
  assert.match(summary(), /Release skipped: Main advanced/);
  assert.deepEqual(state().writes, []);
});

test('blocks release mutations when npm-release has no branch restriction', async t => {
  const { run, state, update, summary } = await setup(t);
  assert.equal(run('check'), 'eligible=true\n');
  update({ ...state(), unrestricted: true });
  for (const step of ['prepare', 'publish', 'check']) {
    assert.throws(() => run(step), /Configure npm-release/);
    assert.match(summary(), /Release blocked: Configure npm-release/);
  }
  assert.deepEqual(state().writes, []);
});

test('resumes a maintainer draft without recomputing an already published version', async t => {
  const { run, state, update } = await setup(t);
  assert.deepEqual(state().writes, []);
  update({ ...state(), releases: [{ id: 42, tag_name: 'v2.2.0', target_commitish: sha, draft: true,
    author: { login: 'maintainer' } }, ...state().releases] });
  assert.match(run('prepare'), /version=2\.2\.0\nmode=pack/);
  update({ ...state(), labels: { [sha]: ['version:major'] } });
  assert.throws(() => run('prepare'), /Manual selection cannot be lower/);
  update({ ...state(), tag: sha, published: true });
  assert.match(run('prepare'), /mode=finalize/);
  run('publish', { PACK_RESULT: '' });
  assert.deepEqual(state().writes, ['release']);
});
