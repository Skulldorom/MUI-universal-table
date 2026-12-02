import assert from 'node:assert/strict';

export const releaseBranch = 'automation/release';
export const intentPath = '.github/release/intent.json';
export const workflowPath = '.github/workflows/release.yml';
export const bootstrap = { version: '2.1.29', sha: 'f1a4989d111cb3af6cfb53f56fd9929d049b3647' };
// #98 was merged before this workflow existed. Its failed release did not consume the minor.
export const pagination = '99b9f02ff08ac82d7b9dfa810912ee8f7cb62311';
export const requiredJobs = ['General tests', 'Smoke tests'];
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

export function plan({ previous, base, changes, pending, stale, manual, includesPagination }) {
  const manualPart = highest(pending?.manual, stale?.manual, manual);
  const part = highest(pending?.part, stale?.part, manualPart, includesPagination ? 'minor' : undefined,
    ...changes.map(change => classify(change.labels)));
  return part ? { previous, base, part, version: increment(previous.version, part), manual: manualPart ?? null } : null;
}

export function dispatchPart({ part, anchor, previous, base, isAncestor }) {
  if (!part || part === 'reconcile') return;
  assert(parts.includes(part) && shaPattern.test(anchor), 'Invalid manual dispatch');
  // A retry anchored before a completed release cannot request a second bump.
  if (isAncestor(previous.sha, anchor) && isAncestor(anchor, base)) return part;
}

export function isReleasePR(pr, { repository, branch, bot }) {
  return Boolean(bot && pr.user?.login === bot && pr.head?.ref === releaseBranch &&
    pr.head?.repo?.full_name === repository && pr.base?.ref === branch);
}

export function exactRevision(intent, sha, parents) {
  return sha !== intent.base && parents[0] === intent.base && parents.length === 1;
}

export function publishable({ intent, sha, parents, base, tag }) {
  // base is the current main tip. A merged release PR is publishable while its commit is
  // still that tip, or after its verified tag exists (publication can resume after main moves).
  return exactRevision(intent, sha, parents) && (sha === base || tag === sha);
}

export function latestPushRun(runs, { sha, branch, repository, workflowId }) {
  return runs.filter(run => run.event === 'push' && run.head_sha === sha &&
    run.head_branch === branch && run.head_repository?.full_name === repository && run.workflow_id === workflowId)
    .sort((a, b) => b.id - a.id)[0];
}

export function passed(run, jobs, sha) {
  return run?.status === 'completed' && run.conclusion === 'success' && run.head_sha === sha &&
    requiredJobs.every(name => {
      const matches = jobs.filter(job => job.name === name);
      return matches.length === 1 && matches[0].head_sha === sha && matches[0].status === 'completed' &&
        matches[0].conclusion === 'success' && matches[0].run_attempt === run.run_attempt;
    });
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
    attestation?.predicateType === 'https://slsa.dev/provenance/v1' &&
    subject?.length === 1 && subject[0].name === `pkg:npm/${name}@${version}` &&
    subject[0].digest?.sha512 === Buffer.from(integrity.slice('sha512-'.length), 'base64').toString('hex') &&
    build?.externalParameters?.workflow?.repository === repository &&
    build.externalParameters.workflow.path === workflowPath &&
    build.externalParameters.workflow.ref === `refs/tags/v${version}` &&
    build.resolvedDependencies?.some(dependency => dependency.digest?.gitCommit === sha &&
      dependency.uri === `git+${repository}@refs/tags/v${version}`),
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
