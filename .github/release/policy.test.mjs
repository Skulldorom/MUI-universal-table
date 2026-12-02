import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  assertTrustedPublish, bootstrap, bootstrapIntegrity, classify, completeRelease, decodeProvenance, dispatchPart,
  exactRevision, increment, isReleasePR, plan, publishable, verifyBootstrap, verifyPackage, verifyTag,
} from './policy.mjs';

const a = 'a'.repeat(40);
const b = 'b'.repeat(40);
const c = 'c'.repeat(40);
const previous = { sha: a, version: '2.1.29' };
const change = (...labels) => ({ labels });

for (const [labels, part, version] of [
  [[], 'patch', '2.1.30'],
  [['dependencies'], 'patch', '2.1.30'],
  [['version:minor'], 'minor', '2.2.0'],
  [['version:minor', 'version:major'], 'major', '3.0.0'],
]) {
  test(`classifies ${labels.join(', ') || 'no labels'} as ${part}`, () => {
    assert.equal(classify(labels), part);
    assert.equal(increment(previous.version, part), version);
  });
}

test('uses one version per release train and preserves the highest increment as main advances', () => {
  const minor = plan({ previous, base: b, changes: [change('version:minor')] });
  const major = plan({ previous, base: c, changes: [change('version:minor'), change('version:major')], pending: minor });
  const later = plan({ previous, base: 'd'.repeat(40), changes: [change()], pending: major });
  assert.equal(minor.version, '2.2.0');
  assert.equal(major.version, '3.0.0');
  assert.deepEqual(later, { ...major, base: 'd'.repeat(40) });
});

test('release PR identity requires the same-repo branch and configured App', () => {
  const identity = { bot: 'releases[bot]', branch: 'main', repository: 'owner/repo' };
  const pr = { user: { login: identity.bot }, head: { ref: 'automation/release', repo: { full_name: identity.repository } }, base: { ref: 'main' } };
  assert(isReleasePR(pr, identity));
  assert(!isReleasePR({ ...pr, user: { login: 'maintainer' } }, identity));
  assert(!isReleasePR({ ...pr, head: { ...pr.head, repo: { full_name: 'fork/repo' } } }, identity));
  const deleted = { ...pr, merged_at: '2026-12-02T00:00:00Z', head: { ...pr.head, repo: null, label: 'owner:automation/release' } };
  assert(isReleasePR(deleted, identity));
  assert(!isReleasePR({ ...deleted, merged_at: null }, identity));
  assert(!isReleasePR({ ...deleted, head: { ...deleted.head, label: 'elsewhere:automation/release' } }, identity));
  assert.equal(plan({ previous: { version: '2.2.0', sha: b }, base: b, changes: [] }), null);
});

test('manual dispatch can create a release without changes and cannot downgrade or repeat an already-consumed request', () => {
  const isAncestor = (x, y) => [a, b, c].indexOf(x) <= [a, b, c].indexOf(y);
  const input = { anchor: b, previous, base: c, isAncestor };
  const manual = dispatchPart({ ...input, part: 'minor' });
  const pending = plan({ previous, base: b, changes: [], manual });
  assert.equal(pending.version, '2.2.0');
  assert.equal(plan({ previous, base: c, changes: [change()], pending, manual: 'patch' }).version, '2.2.0');
  assert.equal(dispatchPart({ ...input, part: 'reconcile' }), undefined);
  assert.equal(dispatchPart({ ...input, part: 'minor', previous: { sha: c, version: '2.2.0' } }), undefined);
  assert.equal(dispatchPart({ ...input, part: 'major', anchor: c, previous: { sha: c, version: '2.2.0' } }), 'major');
});

test('stale merges do not publish and reconciliation preserves their increment', () => {
  const stale = plan({ previous, base: a, changes: [], manual: 'minor' });
  assert(exactRevision(stale, b, [a]));
  assert(!exactRevision(stale, c, [b]));
  assert(!exactRevision(stale, c, [a, b]));
  assert.equal(plan({ previous, base: c, changes: [change()], stale }).version, '2.2.0');
  assert.equal(plan({ previous, base: c, changes: [change('version:major')], stale }).version, '3.0.0');
});

test('a newer main commit does not invalidate a correctly based release or get consumed by it', () => {
  const intent = plan({ previous, base: a, changes: [], manual: 'minor' });
  const merged = { intent, sha: b, parents: [a], onMain: true };
  assert(publishable(merged));
  assert(!publishable({ ...merged, onMain: false }));
  assert(!publishable({ ...merged, parents: [c] }));
  assert.equal(plan({ previous: { sha: b, version: intent.version }, base: c, changes: [change()] }).version, '2.2.1');
});

test('publish input must be a native main push and the checkout must match the event SHA', () => {
  const repository = 'Skulldorom/MUI-universal-table';
  const event = { repository, ref: 'refs/heads/main', event: 'push',
    workflowRef: `${repository}/.github/workflows/tests.yml@refs/heads/main`, sha: b, checkout: b };
  assertTrustedPublish(event);
  for (const override of [{ ref: 'refs/tags/v2.2.0' }, { event: 'workflow_dispatch' }, { event: 'pull_request' },
    { workflowRef: `${repository}/.github/workflows/release.yml@refs/heads/main` }, { checkout: c }]) {
    assert.throws(() => assertTrustedPublish({ ...event, ...override }), /exact Tests push/);
  }
});

test('standard label aggregation includes the pending minor from #98', () => {
  const next = plan({ previous: bootstrap, base: b, changes: [change(), change('version:minor')], manual: 'patch' });
  assert.equal(next.version, '2.2.0');
  assert.equal(plan({ previous: { version: next.version, sha: b }, base: b, changes: [] }), null);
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
  const data = { attestations: [{ predicateType: 'https://github.com/npm/attestation/tree/main/specs/publish/v0.1' },
    { predicateType: attestation.predicateType, bundle: { dsseEnvelope: envelope } }] };
  verifyPackage({ ...expected, attestation: decodeProvenance(data) });
  assert.throws(() => decodeProvenance({ attestations: [data.attestations[0]] }), /Expected one/);
  assert.throws(() => decodeProvenance({ attestations: [data.attestations[1], data.attestations[1]] }), /Expected one/);
  assert.throws(() => verifyPackage({ ...expected, attestation: null }), /does not match/);
  assert.throws(() => verifyPackage({ ...expected, sha: c }), /does not match/);
  assert.throws(() => verifyPackage({ ...expected, version: '2.1.30' }), /does not match/);
  assert.throws(() => verifyPackage({ ...expected, metadata: { ...metadata, dist: {} } }), /does not match/);
  assert.throws(() => verifyPackage({ ...expected, repository: 'https://github.com/other/repo' }), /does not match/);
});

test('legacy bootstrap requires matching registry name, version, gitHead and integrity', () => {
  const metadata = { name: 'mui-universal-table', version: bootstrap.version, gitHead: bootstrap.sha, dist: { integrity: bootstrapIntegrity } };
  verifyBootstrap(metadata);
  assert.throws(() => verifyBootstrap({ ...metadata, version: '2.2.0' }), /bootstrap baseline/);
  assert.throws(() => verifyBootstrap({ ...metadata, gitHead: b }), /bootstrap baseline/);
  assert.throws(() => verifyBootstrap({ ...metadata, dist: { integrity: 'sha512-wrong' } }), /bootstrap baseline/);
});

function registry({ tag, published = false, released = false, failure } = {}) {
  const writes = [];
  const io = {
    checkTag: () => verifyTag(tag, b),
    checkPackage: () => published,
    checkRelease: () => released,
    createTag: () => { writes.push('tag'); tag = b; },
    publish: () => {
      writes.push('npm');
      if (failure !== 'before') published = true;
      if (failure) throw new Error('publish network error');
    },
    createRelease: () => { writes.push('release'); released = true; },
  };
  return { io, writes, recover: () => { failure = undefined; } };
}

test('tag collision and unverified existing npm version are rejected before writes', async () => {
  const wrongTag = registry({ tag: c });
  await assert.rejects(completeRelease(wrongTag.io), /Tag points to/);
  assert.deepEqual(wrongTag.writes, []);
  const wrongPackage = registry();
  wrongPackage.io.checkPackage = () => { throw new Error('npm integrity mismatch'); };
  await assert.rejects(completeRelease(wrongPackage.io), /integrity mismatch/);
  assert.deepEqual(wrongPackage.writes, []);
});

test('failed publish leaves only the correct tag, retry fills in npm and release; later retries do nothing', async () => {
  const { io, writes, recover } = registry({ failure: 'before' });
  await assert.rejects(completeRelease(io), /publish network error/);
  assert.deepEqual(writes, ['tag', 'npm']);
  recover();
  await completeRelease(io);
  await completeRelease(io);
  assert.deepEqual(writes, ['tag', 'npm', 'npm', 'release']);
});

test('already-published npm version and ambiguously successful publish both recover', async () => {
  const published = registry({ tag: b, published: true });
  await completeRelease(published.io);
  assert.deepEqual(published.writes, ['release']);
  const accepted = registry({ failure: 'after' });
  await completeRelease(accepted.io);
  assert.deepEqual(accepted.writes, ['tag', 'npm', 'release']);
});

test('an invalid existing GitHub release blocks writes', async () => {
  const { io, writes } = registry({ tag: b, released: true });
  await assert.rejects(completeRelease(io), /missing its tag or verified npm package/);
  assert.deepEqual(writes, []);
});
