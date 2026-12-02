import assert from 'node:assert/strict';

export const bootstrap = { version: '2.1.29', sha: 'f1a4989d111cb3af6cfb53f56fd9929d049b3647' };
export const bootstrapIntegrity = 'sha512-kIlfWMqAEfrUlyoelrhIG3vkQ5nI4gTGO2YJ1/sbtyssRS2VrfZhJ3xa4n6uAMuHRw7g2iSFB0w6s5Ojoq/LKA==';
export const publishingWorkflow = '.github/workflows/tests.yml';
export const publishingRef = 'refs/heads/main';
export const shaPattern = /^[a-f0-9]{40}$/;
export const integrityPattern = /^sha512-[A-Za-z0-9+/]{86}==$/;
const parts = ['patch', 'minor', 'major'];
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
export const stableVersion = tag => /^v/.test(tag) && versionPattern.test(tag.slice(1)) ? tag.slice(1) : null;

export function compareVersions(a, b) {
  const right = b.split('.').map(BigInt);
  for (const [i, n] of a.split('.').map(BigInt).entries()) {
    if (n !== right[i]) return n > right[i] ? 1 : -1;
  }
  return 0;
}

export function classify(labels) {
  return parts.findLast(part => labels.includes(`version:${part}`)) ?? 'patch';
}

export function increment(version, part) {
  assert(versionPattern.test(version) && parts.includes(part), 'Invalid release version or increment');
  const index = 2 - parts.indexOf(part);
  return version.split('.').map((value, i) => i < index ? value : i === index ? BigInt(value) + 1n : 0n).join('.');
}

export function releaseState({ releases, tags, history }) {
  const stable = releases.flatMap(release => {
    const version = stableVersion(release.tag_name);
    return version && !release.prerelease ? [{ ...release, version }] : [];
  });
  const latest = stable.filter(release => !release.draft).sort((a, b) => compareVersions(b.version, a.version))[0];
  assert(latest && compareVersions(latest.version, bootstrap.version) >= 0, 'Missing completed release baseline');
  const sha = tags.get(latest.tag_name);
  assert(history.includes(sha), 'Latest stable release tag is missing or not on main history');
  assert(latest.version !== bootstrap.version || sha === bootstrap.sha, 'Legacy baseline tag moved');
  const previous = { version: latest.version, sha };
  const drafts = stable.filter(release => release.draft && compareVersions(release.version, latest.version) > 0);
  assert(drafts.length <= 1, 'Multiple pending release drafts above the completed baseline');
  const draft = drafts[0];
  if (draft) {
    assert(history.indexOf(draft.target_commitish) >= 0 && history.indexOf(draft.target_commitish) < history.indexOf(sha),
      'Draft must target a full commit SHA after the baseline on main history');
    assert(parts.some(part => increment(previous.version, part) === draft.version), 'Draft is not a single semantic increment');
  }
  for (const [tag, target] of tags) {
    const version = stableVersion(tag);
    if (version && compareVersions(version, latest.version) > 0) {
      assert(tag === draft?.tag_name && target === draft.target_commitish, `Unexpected pending tag ${tag}`);
    }
  }
  return { previous, pending: draft && { version: draft.version, sha: draft.target_commitish, id: draft.id,
    tag: draft.tag_name, automatic: draft.author?.login === 'github-actions[bot]' } };
}

export function selectRelease({ previous, pending, history, sha }) {
  const position = history.indexOf(sha);
  assert(position >= 0, 'Push revision is not on main history');
  if (position >= history.indexOf(previous.sha)) return null;
  if (pending) {
    assert(pending.sha === sha, `Release ${pending.tag} is reserved for ${pending.sha}; rerun that Tests push first`);
    return pending;
  }
  return position === 0 ? { sha } : null;
}

export function planVersion(previous, changes, pending) {
  assert(changes.length > 0, 'No unreleased changes');
  const part = parts.findLast(candidate => changes.some(labels => classify(labels) === candidate));
  const minimum = increment(previous.version, part);
  if (!pending) return minimum;
  assert(compareVersions(pending.version, minimum) >= 0, `Manual selection cannot be lower than v${minimum}`);
  return pending.version;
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

export function verifyTag(actual, expected) {
  assert(!actual || actual === expected, `Tag points to ${actual}, expected ${expected}`);
  return Boolean(actual);
}

export function verifyPackage({ metadata, attestation, name, version, integrity, sha, repository }) {
  const subject = attestation?.subject;
  const build = attestation?.predicate?.buildDefinition;
  assert(typeof integrity === 'string' && integrityPattern.test(integrity), 'Invalid npm integrity');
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
  const tagged = await io.checkTag();
  const published = await io.checkPackage();
  assert(tagged || !published, 'npm version already exists without its verified tag');
  if (!tagged) await io.createTag();
  assert(await io.checkTag(), 'Release tag disappeared');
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
  await io.publishDraft();
}
