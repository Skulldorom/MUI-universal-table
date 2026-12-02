import assert from 'node:assert/strict';

export const releaseBranch = 'automation/release';
export const intentPath = '.github/release/intent.json';
export const bootstrap = { version: '2.1.29', sha: 'f1a4989d111cb3af6cfb53f56fd9929d049b3647' };
export const bootstrapIntegrity = 'sha512-kIlfWMqAEfrUlyoelrhIG3vkQ5nI4gTGO2YJ1/sbtyssRS2VrfZhJ3xa4n6uAMuHRw7g2iSFB0w6s5Ojoq/LKA==';
export const publishingWorkflow = '.github/workflows/tests.yml';
export const publishingRef = 'refs/heads/main';
export const parts = ['patch', 'minor', 'major'];
export const shaPattern = /^[a-f0-9]{40}$/;
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function highest(...values) {
  for (const value of values) assert(value == null || parts.includes(value), 'Invalid version increment');
  return parts.findLast(part => values.includes(part));
}

export function classify(labels = []) {
  return highest('patch', ...parts.filter(part => part !== 'patch' && labels.includes(`version:${part}`)));
}

export function increment(version, part) {
  assert(versionPattern.test(version) && parts.includes(part), 'Invalid release version or increment');
  const numbers = version.split('.').map(BigInt);
  const index = 2 - parts.indexOf(part);
  return numbers.map((n, i) => i < index ? n : i === index ? n + 1n : 0n).join('.');
}

export function validateIntent(intent) {
  assert(shaPattern.test(intent.base) && shaPattern.test(intent.previous?.sha), 'Invalid release base');
  assert(intent.version === increment(intent.previous.version, intent.part), 'Invalid intent version');
  assert(highest(intent.part, intent.manual) === intent.part, 'Invalid manual increment');
  return intent;
}

export function plan({ previous, base, changes, pending, stale, manual }) {
  const manualPart = highest(pending?.manual, stale?.manual, manual);
  const part = highest(pending?.part, stale?.part, manualPart, ...changes.map(change => classify(change.labels)));
  return part ? { previous, base, part, version: increment(previous.version, part), manual: manualPart ?? null } : null;
}

export function dispatchPart({ part, anchor, previous, base, isAncestor }) {
  if (!part || part === 'reconcile') return;
  assert(parts.includes(part) && shaPattern.test(anchor), 'Invalid manual dispatch');
  // A retry anchored before a completed release cannot request a second bump.
  if (isAncestor(previous.sha, anchor) && isAncestor(anchor, base)) return part;
}

export function isReleasePR(pr, { repository, branch, bot }) {
  return Boolean(bot && pr.user?.login === bot && pr.head?.ref === releaseBranch && pr.base?.ref === branch &&
    (pr.head?.repo?.full_name === repository ||
      // A merged PR can outlive its deleted head. GitHub preserves the owner-qualified label.
      (pr.merged_at && !pr.head?.repo && pr.head?.label === `${repository.split('/')[0]}:${releaseBranch}`)));
}

export function exactRevision(intent, sha, parents) {
  return sha !== intent.base && parents[0] === intent.base && parents.length === 1;
}

export function publishable({ intent, sha, parents, onMain }) {
  // A later merge does not invalidate CI for an immutable, correctly based release.
  return onMain && exactRevision(intent, sha, parents);
}

export function assertTrustedPublish({ repository, ref, event, workflowRef, sha, checkout }) {
  assert(repository === 'Skulldorom/MUI-universal-table' && ref === publishingRef && event === 'push' &&
    workflowRef === `${repository}/${publishingWorkflow}@${publishingRef}` && shaPattern.test(sha) && checkout === sha,
  'Publishing requires the exact Tests push revision on protected main');
}

export function decodeProvenance(data) {
  const entries = data?.attestations?.filter(entry => entry.predicateType === 'https://slsa.dev/provenance/v1');
  assert(entries?.length === 1, 'Expected one npm SLSA v1 provenance attestation');
  const envelope = entries[0].bundle?.dsseEnvelope;
  assert(envelope?.payloadType === 'application/vnd.in-toto+json' && typeof envelope.payload === 'string',
    'Invalid npm provenance envelope');
  return JSON.parse(Buffer.from(envelope.payload, 'base64').toString('utf8'));
}

export function verifyBootstrap(metadata) {
  assert(metadata?.name === 'mui-universal-table' && metadata.version === bootstrap.version &&
    metadata.gitHead === bootstrap.sha && metadata.dist?.integrity === bootstrapIntegrity, 'Unexpected npm bootstrap baseline');
}

export function releaseBranchPushArgs(prior) {
  const ref = `refs/heads/${releaseBranch}`;
  return ['push', `--force-with-lease=${ref}:${prior ?? ''}`, 'origin', `HEAD:${ref}`];
}

export function verifyTag(actual, expected) {
  assert(!actual || actual === expected, `Tag points to ${actual}, expected ${expected}`);
  return Boolean(actual);
}

export function verifyPackage({ metadata, attestation, name, version, integrity, sha, repository }) {
  const subject = attestation?.subject;
  const build = attestation?.predicate?.buildDefinition;
  assert(typeof integrity === 'string' && /^sha512-[A-Za-z0-9+/]{86}==$/.test(integrity), 'Invalid npm integrity');
  assert(metadata.name === name && metadata.version === version && metadata.dist?.integrity === integrity &&
    (!metadata.gitHead || metadata.gitHead === sha) &&
    attestation?._type === 'https://in-toto.io/Statement/v1' &&
    attestation.predicateType === 'https://slsa.dev/provenance/v1' &&
    subject?.length === 1 && subject[0].name === `pkg:npm/${name}@${version}` &&
    subject[0].digest?.sha512 === Buffer.from(integrity.slice('sha512-'.length), 'base64').toString('hex') &&
    build?.externalParameters?.workflow?.repository === repository &&
    build.externalParameters.workflow.path === publishingWorkflow &&
    build.externalParameters.workflow.ref === publishingRef && build.internalParameters?.github?.event_name === 'push' &&
    build.resolvedDependencies?.some(dependency => dependency.digest?.gitCommit === sha &&
      dependency.uri === `git+${repository}@${publishingRef}`),
  `Existing npm version ${name}@${version} does not match the release tarball and source provenance`);
}

export async function completeRelease(io) {
  // Check for collisions before making any mutations, then re-read remote state after publishing.
  const tagged = await io.checkTag();
  const published = await io.checkPackage();
  const released = await io.checkRelease();
  assert(!released || (tagged && published), 'Existing GitHub release is missing its tag or verified npm package');
  if (!tagged) await io.createTag();
  if (!published) {
    try {
      await io.publish();
    } catch (error) {
      // A transport failure can occur after npm has accepted the tarball.
      if (!await io.checkPackage()) throw error;
    }
    assert(await io.checkPackage(), 'Published version is not visible yet; retry the release');
  }
  assert(await io.checkTag(), 'Release tag disappeared');
  if (!released) await io.createRelease();
}
