import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  assertTrustedPublish, bootstrap, bootstrapIntegrity, classify, completeRelease, decodeProvenance,
  increment, planVersion, releaseState, selectRelease, verifyBootstrap, verifyPackage, verifyTag,
} from './policy.mjs';

const a = bootstrap.sha;
const b = 'b'.repeat(40);
const c = 'c'.repeat(40);
const history = [c, b, a];
const legacy = { tag_name: 'v2.1.29', target_commitish: 'main' };
const draft = { id: 123, tag_name: 'v2.2.0', target_commitish: b, draft: true };

function state(releases = [legacy], tags = [['v2.1.29', a]]) {
  return { ...releaseState({ releases, tags: new Map(tags), history }), history };
}

for (const [labels, part, version] of [
  [[], 'patch', '2.1.30'],
  [['dependencies'], 'patch', '2.1.30'],
  [['version:minor'], 'minor', '2.2.0'],
  [['version:minor', 'version:major'], 'major', '3.0.0'],
]) {
  test(`classifies ${labels.join(', ') || 'no labels'} as ${part}`, () => {
    assert.equal(classify(labels), part);
    assert.equal(increment(bootstrap.version, part), version);
  });
}

test('aggregates the unreleased range, including the pending minor from #98', () => {
  assert.equal(planVersion(bootstrap, [[], ['dependencies'], ['version:minor']]), '2.2.0');
  assert.equal(planVersion(bootstrap, [['version:minor'], [], ['version:major']]), '3.0.0');
  assert.throws(() => planVersion(bootstrap, []), /No unreleased changes/);
});

test('manual selection may raise, but not lower, the release increment', () => {
  assert.equal(planVersion(bootstrap, [[]], { version: '2.2.0' }), '2.2.0');
  assert.throws(() => planVersion(bootstrap, [['version:major']], { version: '2.2.0' }), /cannot be lower than v3.0.0/);
});

test('highest published stable release, not insertion order or drafts, is the baseline', () => {
  const latest = { tag_name: 'v2.1.100' };
  const prerelease = { tag_name: 'v8.0.0-rc.0', prerelease: true };
  const tags = [['v2.1.29', a], ['v2.1.100', b], ['v2.1.99', a]];
  const result = state([latest, prerelease, { tag_name: 'v2.1.99' }, legacy], tags);
  assert.deepEqual(result.previous, { version: '2.1.100', sha: b });
  assert.throws(() => state([legacy, latest]), /tag is missing or not on main/);
  assert.throws(() => state([legacy], [['v2.1.29', b]]), /baseline tag moved/);
});

test('rejects multiple drafts, non-SHA/off-main targets, skipped versions, and unexpected tags', () => {
  assert.throws(() => state([legacy, draft, { ...draft, tag_name: 'v3.0.0' }]), /Multiple pending/);
  for (const target_commitish of ['main', a, 'd'.repeat(40)]) {
    assert.throws(() => state([legacy, { ...draft, target_commitish }]), /Draft must target/);
  }
  assert.throws(() => state([legacy, { ...draft, tag_name: 'v2.2.1' }]), /single semantic increment/);
  assert.throws(() => state([legacy, draft], [['v2.1.29', a], ['v2.2.0', c]]), /Unexpected pending tag/);
  assert.throws(() => state([legacy], [['v2.1.29', a], ['v2.2.0', b]]), /Unexpected pending tag/);
});

test('a new reservation must use current main; an existing reservation keeps its tested source', () => {
  assert.equal(selectRelease({ ...state(), sha: b }), null);
  assert.throws(() => selectRelease({ ...state(), sha: 'd'.repeat(40) }), /not on main/);
  assert.deepEqual(selectRelease({ ...state(), sha: c }), { sha: c });
  const automaticDraft = { ...draft, author: { login: 'github-actions[bot]' } };
  for (const tags of [[['v2.1.29', a]], [['v2.1.29', a], ['v2.2.0', b]]]) {
    const reserved = state([legacy, automaticDraft], tags);
    assert.equal(reserved.previous.version, '2.1.29');
    assert.deepEqual(selectRelease({ ...reserved, sha: b }), { version: '2.2.0', sha: b, id: 123, tag: 'v2.2.0', automatic: true });
    assert.throws(() => selectRelease({ ...reserved, sha: c }), /rerun that Tests push first/);
  }
});

test('completed source cannot bump twice, but newer commits can release', () => {
  const completed = state([legacy, { ...draft, draft: false }], [['v2.1.29', a], ['v2.2.0', b]]);
  assert.equal(selectRelease({ ...completed, sha: a }), null);
  assert.equal(selectRelease({ ...completed, sha: b }), null);
  assert.deepEqual(selectRelease({ ...completed, sha: c }), { sha: c });
  assert.equal(planVersion(completed.previous, [[]]), '2.2.1');
});

test('publishing requires a native main push and exact checkout', () => {
  const repository = 'Skulldorom/MUI-universal-table';
  const event = { repository, ref: 'refs/heads/main', event: 'push',
    workflowRef: `${repository}/.github/workflows/tests.yml@refs/heads/main`, sha: b, checkout: b };
  assertTrustedPublish(event);
  for (const override of [{ repository: 'fork/repo' }, { ref: 'refs/tags/v2.2.0' }, { event: 'workflow_dispatch' },
    { event: 'pull_request' }, { event: 'workflow_run' }, { checkout: c },
    { workflowRef: `${repository}/.github/workflows/release.yml@refs/heads/main` }]) {
    assert.throws(() => assertTrustedPublish({ ...event, ...override }), /exact Tests push/);
  }
});

test('existing npm artifacts must match the tarball, version, commit and release workflow provenance', () => {
  const name = 'mui-universal-table';
  const version = '2.2.0';
  const repository = 'https://github.com/owner/repo';
  const digest = Buffer.alloc(64, 5);
  const integrity = `sha512-${digest.toString('base64')}`;
  const metadata = { name, version, gitHead: b, dist: { integrity } };
  const attestation = { _type: 'https://in-toto.io/Statement/v1', predicateType: 'https://slsa.dev/provenance/v1',
    subject: [{ name: `pkg:npm/${name}@${version}`, digest: { sha512: digest.toString('hex') } }],
    predicate: { buildDefinition: {
      externalParameters: { workflow: { repository, path: '.github/workflows/tests.yml', ref: 'refs/heads/main' } },
      internalParameters: { github: { event_name: 'push' } },
      resolvedDependencies: [{ uri: `git+${repository}@refs/heads/main`, digest: { gitCommit: b } }],
    } } };
  const expected = { metadata, attestation, name, version, integrity, sha: b, repository };
  const envelope = { payloadType: 'application/vnd.in-toto+json', payload: Buffer.from(JSON.stringify(attestation)).toString('base64') };
  const entry = { predicateType: attestation.predicateType, bundle: { dsseEnvelope: envelope } };
  verifyPackage({ ...expected, attestation: decodeProvenance({ attestations: [entry] }) });
  assert.throws(() => decodeProvenance({ attestations: [] }), /Expected one/);
  assert.throws(() => decodeProvenance({ attestations: [entry, entry] }), /Expected one/);
  for (const override of [{ attestation: null }, { sha: c }, { version: '2.1.30' },
    { metadata: { ...metadata, dist: {} } }, { repository: 'https://github.com/other/repo' }]) {
    assert.throws(() => verifyPackage({ ...expected, ...override }), /does not match/);
  }
});

test('legacy baseline requires matching registry name, version, gitHead and integrity', () => {
  const metadata = { name: 'mui-universal-table', version: bootstrap.version, gitHead: a, dist: { integrity: bootstrapIntegrity } };
  verifyBootstrap(metadata);
  for (const override of [{ version: '2.2.0' }, { gitHead: b }, { dist: { integrity: 'sha512-wrong' } }]) {
    assert.throws(() => verifyBootstrap({ ...metadata, ...override }), /bootstrap baseline/);
  }
});

function registry({ tag, published = false, failure } = {}) {
  const writes = [];
  const io = {
    checkTag: () => verifyTag(tag, b),
    checkPackage: () => published,
    createTag: () => { writes.push('tag'); tag = b; },
    publish: () => {
      writes.push('npm');
      if (failure !== 'before') published = true;
      if (failure) throw new Error('publish network error');
    },
    publishDraft: () => writes.push('release'),
  };
  return { io, writes, recover: () => { failure = undefined; } };
}

test('tag collision and npm version without a reservation tag are rejected before writes', async () => {
  const wrongTag = registry({ tag: c });
  await assert.rejects(completeRelease(wrongTag.io), /Tag points to/);
  assert.deepEqual(wrongTag.writes, []);
  const wrongPackage = registry({ published: true });
  await assert.rejects(completeRelease(wrongPackage.io), /without its verified tag/);
  assert.deepEqual(wrongPackage.writes, []);
});

test('failed publish leaves the correct tag; retry reuses it and finishes the draft', async () => {
  const { io, writes, recover } = registry({ failure: 'before' });
  await assert.rejects(completeRelease(io), /publish network error/);
  assert.deepEqual(writes, ['tag', 'npm']);
  recover();
  await completeRelease(io);
  assert.deepEqual(writes, ['tag', 'npm', 'npm', 'release']);
});

test('recovers an already published version and a transport failure after npm accepted it', async () => {
  const published = registry({ tag: b, published: true });
  await completeRelease(published.io);
  assert.deepEqual(published.writes, ['release']);
  const accepted = registry({ failure: 'after' });
  await completeRelease(accepted.io);
  assert.deepEqual(accepted.writes, ['tag', 'npm', 'release']);
});
