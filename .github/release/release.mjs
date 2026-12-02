import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { releaseSkipReason, verifyReleaseEnvironment, verifyTests } from './authorization.mjs';
import { completeRelease, planVersion, releaseState, selectRelease, stableVersion, verifyTag } from './policy.mjs';
import { digest, pollRegistry, registry, registryGet, RegistryPending, verifyRegistryPackage } from './registry.mjs';

const env = process.env;
const repository = env.GITHUB_REPOSITORY;
const source = `${env.GITHUB_SERVER_URL}/${repository}`;
const sha = env.GITHUB_SHA;
const name = 'mui-universal-table';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const output = (key, value) => appendFileSync(env.GITHUB_OUTPUT, `${key}=${value}\n`);
function report(message) {
  console.log(message);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${message}\n`);
}
const tagRef = version => `refs/tags/v${version}`;
const npmVersion = (version, signal) => registryGet(`${name}/${version}`, { signal });
const npmTags = signal => registryGet(`-/package/${name}/dist-tags`, { signal });

async function api(path) {
  const url = `${env.GITHUB_API_URL}/repos/${repository}/${path}`;
  const response = await fetch(url, { headers: {
    Accept: 'application/vnd.github+json', Authorization: `Bearer ${env.GH_TOKEN}`,
    'X-GitHub-Api-Version': '2022-11-28',
  }, redirect: 'error', signal: AbortSignal.timeout(30_000) });
  if (response.status === 404) return null;
  assert(response.ok, `GET ${url}: HTTP ${response.status}`);
  return response.json();
}

async function pages(path, key) {
  const all = [];
  for (let page = 1; ; page++) {
    const data = await api(`${path}?per_page=100&page=${page}`);
    const items = key ? data?.[key] : data;
    assert(Array.isArray(items), `Missing GitHub API resource: ${path}`);
    all.push(...items);
    if (items.length < 100) return all;
  }
}

function remoteRefs(...refs) {
  return new Map(git('ls-remote', 'origin', ...refs).split('\n').filter(Boolean)
    .map(line => line.split('\t').reverse()));
}

function peel(refs, ref) {
  return refs.get(`${ref}^{}`) ?? refs.get(ref);
}

function write(path, method, fields) {
  const args = Object.entries(fields).flatMap(([key, value]) => [typeof value === 'boolean' ? '-F' : '-f', `${key}=${value}`]);
  const result = execFileSync('gh', ['api', `repos/${repository}/${path}`, '-X', method, ...args], { encoding: 'utf8' });
  return JSON.parse(result);
}

const verifyPackage = (release, metadata, integrity, signal) =>
  verifyRegistryPackage({ ...release, metadata, integrity, signal, name, repository: source });

async function packageExists(release) {
  const metadata = await npmVersion(release.version);
  if (metadata === null) return false;
  await verifyPackage(release, metadata);
  return true;
}

// Either version metadata or latest pointing at the reserved version is evidence of publication.
// Never send a visible (even partly propagated) release back through the pack/publish path.
async function packageVisible(version) {
  return await npmVersion(version) !== null || (await npmTags())?.latest === version;
}

function context() {
  // npm CLI signs the native GITHUB_SHA, not the checkout or upstream run SHA.
  return { repository, ref: env.GITHUB_REF, event: env.GITHUB_EVENT_NAME,
    workflowRef: env.GITHUB_WORKFLOW_REF, sha, checkout: git('rev-parse', 'HEAD'),
    payload: JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')) };
}

async function check() {
  const release = context();
  const reason = releaseSkipReason(release);
  if (reason) return report(`Release skipped: ${reason}`);
  await verifyTests(release, { api, pages });
  await verifyReleaseEnvironment(api, pages);
  report(`Verified Tests run ${release.payload.workflow_run.id}, attempt ${release.payload.workflow_run.run_attempt}, for ${sha}.`);
  output('eligible', 'true');
}

async function state() {
  await verifyTests(context(), { api, pages });
  await verifyReleaseEnvironment(api, pages);
  git('fetch', '--no-tags', 'origin', 'refs/heads/main');
  const history = git('rev-list', '--first-parent', 'FETCH_HEAD').split('\n');
  const releases = await pages('releases');
  const refs = remoteRefs('refs/tags/v*');
  const tags = new Map([...refs.keys()].filter(ref => stableVersion(ref.slice('refs/tags/'.length)))
    .map(ref => [ref.slice('refs/tags/'.length), peel(refs, ref)]));
  const { previous, pending } = releaseState({ releases, tags, history });
  assert(await packageExists(previous), 'Completed GitHub release has no verified npm package');
  const candidate = selectRelease({ previous, pending, history, sha });
  if (!candidate) {
    report(`Release skipped: ${history.indexOf(sha) >= history.indexOf(previous.sha)
      ? `No unreleased changes at ${sha}; v${previous.version} already covers it.`
      : `Main advanced beyond ${sha}; its newer push must plan the release.`}`);
  }
  return { previous, pending, candidate, history, tags };
}

async function prepare() {
  const { previous, pending, candidate, history, tags } = await state();
  if (!candidate) return;
  let version = pending?.version;
  const reservedPackage = pending && await packageVisible(pending.version);
  if (!pending || (!pending.automatic && !reservedPackage)) {
    const changes = [];
    for (const commit of history.slice(history.indexOf(sha), history.indexOf(previous.sha))) {
      const pulls = await pages(`commits/${commit}/pulls`);
      changes.push(pulls.filter(pr => pr.merged_at && pr.base.ref === 'main' && pr.merge_commit_sha === commit)
        .flatMap(pr => pr.labels.map(label => label.name)));
    }
    version = planVersion(previous, changes, pending);
  }
  const tag = `v${version}`;
  const published = pending ? reservedPackage : await packageExists({ version, sha });
  let releaseId = pending?.id;
  assert(!published || (pending && tags.get(tag) === sha), 'Unexpected existing npm version without a reserved tag');
  if (!pending) {
    const distTags = await npmTags();
    assert(distTags?.latest === previous.version, 'npm latest does not match the completed release baseline');
    // Never reserve a new release for an older push. Existing reservations keep their original source.
    if (remoteRefs('refs/heads/main').get('refs/heads/main') !== sha) {
      return report(`Release skipped: main advanced while planning ${sha}; its newer push must plan the release.`);
    }
    assert(!peel(remoteRefs(tagRef(version), `${tagRef(version)}^{}`), tagRef(version)), 'Candidate tag already exists');
    const draft = write('releases', 'POST', { tag_name: tag, target_commitish: sha, draft: true, generate_release_notes: true });
    assert(draft.draft && draft.tag_name === tag && draft.target_commitish === sha, 'Unexpected GitHub draft reservation');
    releaseId = draft.id;
  }
  assert(Number.isSafeInteger(releaseId) && releaseId > 0, 'Invalid release reservation ID');
  output('id', releaseId);
  output('version', version);
  output('mode', published ? 'finalize' : 'pack');
  report(published ? `Packing skipped: npm already exposes ${tag}; verifying the registry before finalizing the GitHub draft.`
    : `${pending ? 'Resuming' : 'Reserved'} ${tag} for ${sha}; packing and testing the release tarball.`);
}

async function publish() {
  const { previous, pending, candidate } = await state();
  if (!candidate) return;
  assert(pending && pending.version === env.RELEASE_VERSION && String(pending.id) === env.RELEASE_ID,
    'Release reservation changed; rerun all Release jobs');
  const { version, id } = pending;
  const filename = `${name}-${version}.tgz`;
  const tarball = resolve(env.RUNNER_TEMP, filename);
  let integrity;
  if (env.PACK_RESULT) {
    const result = Object.values(JSON.parse(readFileSync(env.PACK_RESULT, 'utf8')));
    assert(result.length === 1 && result[0].filename === filename, 'Unexpected release artifact');
    integrity = digest(readFileSync(tarball));
    assert(result[0].integrity === integrity, 'Release artifact integrity mismatch');
  }
  const checkDraft = async () => {
    const draft = await api(`releases/${id}`);
    assert(draft?.draft && !draft.prerelease && draft.tag_name === pending.tag && draft.target_commitish === sha,
      'Release reservation changed; rerun all Release jobs');
  };
  const checkTag = () => verifyTag(peel(remoteRefs(tagRef(version), `${tagRef(version)}^{}`), tagRef(version)), sha);
  await checkDraft();
  await completeRelease({
    checkTag,
    // A finalize-only job must never publish, even if the registry view regresses after prepare.
    finalizeOnly: !integrity,
    checkPackage: () => packageVisible(version),
    createTag: () => write('git/refs', 'POST', { ref: tagRef(version), sha }),
    shouldPublish: async () => {
      assert(integrity, 'Missing tested tarball');
      await checkDraft();
      if (await npmVersion(version) !== null) return false;
      const tags = await npmTags();
      if (tags?.latest === version) return false;
      assert(tags?.latest === previous.version, 'npm latest does not match the completed release baseline');
      assert(checkTag(), 'Release tag disappeared before publishing');
      return true;
    },
    publish: () => execFileSync('npm', ['publish', tarball, '--provenance', '--access', 'public', '--tag', 'latest',
      '--ignore-scripts', `--registry=${registry}`], { stdio: 'inherit' }),
    verifyRegistry: publishError => pollRegistry({ label: `${name}@${version}`, report, publishError, check: async signal => {
      await verifyPackage(pending, await npmVersion(version, signal), integrity, signal);
      const latest = (await npmTags(signal))?.latest;
      if (latest == null || latest === previous.version) {
        throw new RegistryPending(`latest dist-tag is ${latest ?? 'not visible'}; expected ${version}`);
      }
      assert(latest === version, `Unexpected npm latest dist-tag: ${JSON.stringify(latest)}; expected ${version}`);
    } }),
    publishDraft: async () => {
      await checkDraft();
      assert(checkTag(), 'Release tag disappeared before publishing the draft');
      // GitHub ignores target_commitish with an existing tag. Use the default branch to avoid
      // the separate Workflows permission check for targets whose workflow files differ from main.
      const release = write(`releases/${id}`, 'PATCH', { draft: false, target_commitish: 'main', make_latest: 'true' });
      assert(!release.draft && !release.prerelease && release.tag_name === pending.tag && checkTag(),
        'Unexpected GitHub release after publishing draft');
    },
  });
}

try {
  assert(repository && env.GH_TOKEN, 'Missing release environment');
  switch (process.argv[2]) {
    case 'check': await check(); break;
    case 'prepare': await prepare(); break;
    case 'publish': await publish(); break;
    default: throw new Error('Unknown release command');
  }
} catch (error) {
  // Command errors can contain multiline output; keep the summary to the actionable first line.
  report(`Release blocked: ${error.message.split('\n')[0]}`);
  throw error;
}
