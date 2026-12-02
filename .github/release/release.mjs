import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  bootstrap, completeRelease, dispatchPart, exactRevision, intentPath, isReleasePR, latestPushRun,
  pagination, passed, plan, publishable, releaseBranch, shaPattern, validateIntent, verifyPackage, verifyTag,
} from './policy.mjs';

const env = process.env;
const repository = env.GITHUB_REPOSITORY;
const branch = env.DEFAULT_BRANCH;
const bot = env.RELEASE_APP_BOT;
const identity = { repository, branch, bot };
const source = `${env.GITHUB_SERVER_URL}/${repository}`;
const name = 'mui-universal-table';
const registry = 'https://registry.npmjs.org';
const tests = 'actions/workflows/tests.yml';
const manifestPaths = ['package-lock.json', 'package.json'];
const releasePaths = [...manifestPaths, intentPath].sort();
const title = intent => `chore: release v${intent.version}`;
const body = intent => `Automated ${intent.part} release from \`${intent.base}\`. Merge only after General tests and Smoke tests pass and the planned base still matches main. Do not edit the release branch.`;
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const gitJSON = (sha, file) => JSON.parse(git('show', `${sha}:${file}`));
const parents = sha => git('show', '-s', '--format=%P', sha).split(' ').filter(Boolean);
const revs = (start, end) => git('rev-list', '--first-parent', `${start}..${end}`).split('\n').filter(Boolean);
const output = (key, value) => appendFileSync(env.GITHUB_OUTPUT, `${key}=${value}\n`);

function onHistory(ancestor, head) {
  return git('rev-list', '--first-parent', head).split('\n').includes(ancestor);
}

async function get(url, headers = {}) {
  const response = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(30_000) });
  if (response.status === 404) return null;
  assert(response.ok, `GET ${url}: HTTP ${response.status}`);
  return response.json();
}

function api(path) {
  return get(`${env.GITHUB_API_URL}/repos/${repository}/${path}`, {
    Accept: 'application/vnd.github+json', Authorization: `Bearer ${env.GH_TOKEN}`,
    'X-GitHub-Api-Version': '2022-11-28',
  });
}

async function pages(path, key) {
  const all = [];
  for (let page = 1; ; page++) {
    const data = await api(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    assert(data, `Missing GitHub API resource: ${path}`);
    const items = key ? data[key] : data;
    all.push(...items);
    if (items.length < 100) return all;
  }
}

const pulls = sha => pages(`commits/${sha}/pulls`);
const npmVersion = version => get(`${registry}/${name}/${version}`);
const githubRelease = version => api(`releases/tags/v${version}`);
const allowedRelease = (release, version) => release?.tag_name === `v${version}` && !release.draft && !release.prerelease;
const tagRef = version => `refs/tags/v${version}`;

function remoteRef(ref) {
  const result = git('ls-remote', 'origin', ref, `${ref}^{}`);
  const refs = new Map(result.split('\n').map(line => line.split('\t').reverse()));
  return refs.get(`${ref}^{}`) ?? refs.get(ref);
}

function gh(args, token = env.GH_TOKEN) {
  execFileSync('gh', args, { stdio: 'inherit', env: { ...env, GH_TOKEN: token } });
}

function validateCommit(sha, intent = gitJSON(sha, intentPath)) {
  validateIntent(intent);
  const [parent, ...otherParents] = parents(sha);
  assert(parent && !otherParents.length, 'A release PR must be a single linear commit');
  const paths = git('diff', '--name-only', parent, sha).split('\n');
  assert(paths.includes(intentPath) && paths.every(path => releasePaths.includes(path)), 'Unexpected files in release commit');
  for (const file of manifestPaths) {
    const before = gitJSON(parent, file);
    const after = gitJSON(sha, file);
    assert(after.name === name && after.version === intent.version, `Wrong version in ${file}`);
    before.version = intent.version;
    if (file === 'package-lock.json') {
      assert(after.packages[''].version === intent.version, 'Wrong root lockfile version');
      before.packages[''].version = intent.version;
    }
    assert.deepEqual(after, before, `Non-version changes in ${file}`);
  }
  return intent;
}

async function packageExists(release, integrity) {
  const { version, sha } = release;
  const metadata = await npmVersion(version);
  if (!metadata) return false;
  const data = await get(`${registry}/-/npm/v1/attestations/${name}@${version}`);
  const envelope = data?.attestations?.find(entry => entry.predicateType === 'https://slsa.dev/provenance/v1')?.bundle?.dsseEnvelope;
  const attestation = envelope && JSON.parse(Buffer.from(envelope.payload, 'base64').toString());
  verifyPackage({ metadata, attestation, name, version, sha, integrity: integrity ?? metadata.dist?.integrity, repository: source });
  return true;
}

async function completed(release) {
  const existing = await githubRelease(release.version);
  if (!existing) return false;
  assert(allowedRelease(existing, release.version), 'Unexpected GitHub release metadata');
  assert(verifyTag(remoteRef(`refs/tags/v${release.version}`), release.sha), 'GitHub release has no tag');
  if (release.sha === bootstrap.sha) {
    // Historic workflow attested the pre-bump commit. Pin the known published baseline instead.
    const metadata = await npmVersion(bootstrap.version);
    assert(metadata?.gitHead === bootstrap.sha && metadata.dist?.integrity ===
      'sha512-kIlfWMqAEfrUlyoelrhIG3vkQ5nI4gTGO2YJ1/sbtyssRS2VrfZhJ3xa4n6uAMuHRw7g2iSFB0w6s5Ojoq/LKA==',
    'Unexpected npm bootstrap baseline');
  } else {
    assert(await packageExists(release), 'GitHub release has no verified npm package');
  }
  return true;
}

async function verifiedMerge(sha, main) {
  assert(onHistory(sha, main), 'Release revision is not on default-branch history');
  const intent = validateCommit(sha);
  assert((await pulls(sha)).some(pr => isReleasePR(pr, identity) && pr.merged_at && pr.merge_commit_sha === sha),
    'Release revision is not the merge of the configured release App PR');
  return intent;
}

async function green(sha) {
  const workflow = await api(tests);
  assert(workflow?.path === '.github/workflows/tests.yml', 'Missing Tests workflow');
  const runs = await pages(`${tests}/runs?branch=${encodeURIComponent(branch)}&event=push&head_sha=${sha}`, 'workflow_runs');
  const run = latestPushRun(runs, { sha, branch, repository, workflowId: workflow.id });
  if (run?.conclusion !== 'success') return false;
  // GitHub can reuse successful jobs from a prior attempt when only failed jobs are rerun.
  // Require both gates in a single attempt so a full rerun is the unambiguous recovery.
  const jobs = await pages(`actions/runs/${run.id}/attempts/${run.run_attempt}/jobs`, 'jobs');
  return passed(run, jobs, sha);
}

async function proposal() {
  const ref = `refs/heads/${branch}`;
  git('fetch', '--no-tags', 'origin', ref);
  const base = git('rev-parse', 'FETCH_HEAD');
  const sha = git('log', '-1', '--format=%H', base, '--', intentPath);
  let previous = bootstrap;
  let stale;
  if (sha) {
    const intent = await verifiedMerge(sha, base);
    const release = { sha, version: intent.version };
    assert(gitJSON(base, 'package.json').version === intent.version, 'Unexpected version change on main');
    if (await completed(release)) {
      assert(exactRevision(intent, sha, parents(sha)), 'Completed release has a stale base');
      previous = release;
    } else if (publishable({ intent, sha, parents: parents(sha), base, tag: remoteRef(tagRef(intent.version)) })) {
      // An unpublished (or already tagged) release blocks further bumps, including while its exact CI is pending.
      // A tag makes publication resumable after main advances; without one, a stale PR must be reissued.
      if (env.VERSION_PART && env.VERSION_PART !== 'reconcile') {
        const manual = dispatchPart({ part: env.VERSION_PART, anchor: env.GITHUB_SHA, previous: release, base, isAncestor: onHistory });
        assert(!manual, 'A merged release is awaiting publication; reconcile it, then dispatch a new increment');
      }
      if (await green(sha)) return { mode: 'enqueue', sha };
      console.log(`Waiting for exact push CI on ${sha}. If failed, canceled, or partially rerun, use Re-run all jobs on that Tests run.`);
      return { mode: 'wait' };
    } else {
      // Non-strict rules can allow a merge while main moves. Reissue instead of publishing it.
      assert(!remoteRef(tagRef(intent.version)) && !await npmVersion(intent.version),
        'Stale release already has a tag or npm version; investigate before recovering');
      stale = intent;
      previous = intent.previous;
    }
  } else {
    assert(gitJSON(base, 'package.json').version === bootstrap.version, 'Unexpected bootstrap version');
  }

  assert(onHistory(previous.sha, base) && await completed(previous), 'Missing verified previous release');
  const open = await pages(`pulls?state=open&head=${encodeURIComponent(`${repository.split('/')[0]}:${releaseBranch}`)}`);
  assert(open.length <= 1 && (!open[0] || isReleasePR(open[0], identity)), 'Unexpected PR using the reserved release branch');
  const refName = `refs/heads/${releaseBranch}`;
  const oldHead = remoteRef(refName);
  let pending;
  let branchIntent;
  if (oldHead) {
    git('fetch', '--no-tags', 'origin', refName);
    assert(git('rev-parse', 'FETCH_HEAD') === oldHead && (!open[0] || open[0].head.sha === oldHead), 'Release branch moved, retry');
    branchIntent = validateCommit(oldHead);
    assert(exactRevision(branchIntent, oldHead, parents(oldHead)), 'Unexpected commit on the reserved release branch');
    if (branchIntent.previous.sha === previous.sha) pending = branchIntent;
  } else {
    assert(!open.length, 'Release PR head disappeared, retry');
  }

  const changes = [];
  for (const commit of revs(previous.sha, base)) {
    const merged = (await pulls(commit)).filter(pr => pr.merged_at && pr.base.ref === branch);
    if (merged.some(pr => isReleasePR(pr, identity) && pr.merge_commit_sha === commit)) continue;
    changes.push({ labels: merged.flatMap(pr => pr.labels.map(label => label.name)) });
  }
  const manual = dispatchPart({ part: env.VERSION_PART, anchor: env.GITHUB_SHA, previous, base, isAncestor: onHistory });
  const intent = plan({ previous, base, changes, pending, stale, manual,
    includesPagination: previous.sha === bootstrap.sha && onHistory(pagination, base) });
  if (!intent) return { mode: 'wait' };
  const reuse = oldHead && JSON.stringify(branchIntent) === JSON.stringify(intent);
  if (reuse && open[0]?.title === title(intent) && open[0]?.body === body(intent)) return { mode: 'wait' };
  return { mode: 'prepare', intent, oldHead, pr: open[0], reuse };
}

async function updateBranch({ intent, oldHead, pr, reuse }) {
  const baseRef = `refs/heads/${branch}`;
  assert(remoteRef(baseRef) === intent.base, 'Main moved while planning; retry reconciliation');
  if (pr) {
    // Confirm the old PR did not merge or close while the plan was being calculated.
    const latest = await api(`pulls/${pr.number}`);
    assert(latest?.state === 'open' && latest.head.sha === oldHead, 'Release PR changed; retry reconciliation');
  }
  if (!reuse) writeBranch(intent, oldHead);
  assert(remoteRef(baseRef) === intent.base, 'Main moved during the branch update; retry reconciliation');
  const path = `repos/${repository}/pulls`;
  const fields = ['-f', `title=${title(intent)}`, '-f', `body=${body(intent)}`];
  if (pr) gh(['api', `${path}/${pr.number}`, '-X', 'PATCH', ...fields, '--jq', '.html_url'], env.RELEASE_APP_TOKEN);
  else gh(['api', path, '-f', `base=${branch}`, '-f', `head=${releaseBranch}`, ...fields, '--jq', '.html_url'], env.RELEASE_APP_TOKEN);
}

function writeBranch(intent, oldHead) {
  const baseRef = `refs/heads/${branch}`;
  const ref = `refs/heads/${releaseBranch}`;
  git('switch', '--detach', intent.base);
  execFileSync('npm', ['version', intent.version, '--no-git-tag-version', '--allow-same-version', '--ignore-scripts'], { stdio: 'inherit' });
  writeFileSync(intentPath, `${JSON.stringify(intent, null, 2)}\n`);
  git('add', '--', ...releasePaths);
  git('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com',
    'commit', '-m', `chore: release v${intent.version}`, '-m', `Release base: ${intent.base}`);
  const sha = git('rev-parse', 'HEAD');
  validateCommit(sha);
  assert(remoteRef(baseRef) === intent.base, 'Main moved before updating the release branch; retry reconciliation');
  if (sha !== oldHead) {
    // Pass credentials only to this git invocation; never persist App credentials in .git/config.
    const basic = Buffer.from(`x-access-token:${env.RELEASE_APP_TOKEN}`).toString('base64');
    console.log(`::add-mask::${basic}`);
    execFileSync('git', ['push', `--force-with-lease=${ref}:${oldHead ?? ''}`, 'origin', `HEAD:${ref}`], {
      stdio: 'inherit', env: { ...env, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: `http.${env.GITHUB_SERVER_URL}/.extraheader`,
        GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${basic}` },
    });
  }
}

async function eligible(sha) {
  assert(shaPattern.test(sha), 'Invalid release SHA');
  const main = remoteRef(`refs/heads/${branch}`);
  if (main !== sha) git('fetch', '--no-tags', 'origin', `refs/heads/${branch}`);
  const intent = await verifiedMerge(sha, main);
  assert(exactRevision(intent, sha, parents(sha)), 'Release was merged onto a stale base');
  assert(await completed(intent.previous), 'Previous release is incomplete');
  return intent;
}

async function enqueue(sha) {
  const intent = await eligible(sha);
  if (await completed({ sha, version: intent.version })) return;
  assert(await green(sha), 'Release revision did not pass required Tests jobs');
  const ref = tagRef(intent.version);
  if (!verifyTag(remoteRef(ref), sha)) {
    // Never adopt an orphaned npm version, even if the version number is plausible.
    assert(!await npmVersion(intent.version), 'npm version exists without a verified tag');
    assert(publishable({ intent, sha, parents: parents(sha), base: remoteRef(`refs/heads/${branch}`), tag: null }),
      'Main advanced before tagging; reconcile on main to refresh the release PR');
    gh(['api', `repos/${repository}/git/refs`, '-f', `ref=${ref}`, '-f', `sha=${sha}`, '--silent']);
  }
  assert(verifyTag(remoteRef(ref), sha), 'Release tag disappeared');
  // GITHUB_TOKEN can explicitly dispatch workflows. Running on the tag binds GitHub OIDC
  // and npm provenance to the same SHA without overriding GITHUB_SHA or GITHUB_REF.
  gh(['api', `repos/${repository}/actions/workflows/release.yml/dispatches`, '-f', `ref=v${intent.version}`,
    '-f', 'inputs[version_part]=publish', '--silent']);
}

async function tagged() {
  const sha = env.GITHUB_SHA;
  assert(git('rev-parse', 'HEAD') === sha, 'Wrong release checkout');
  const intent = await eligible(sha);
  assert(env.GITHUB_REF === tagRef(intent.version) && verifyTag(remoteRef(env.GITHUB_REF), sha), 'Wrong or missing release tag');
  const release = { sha, version: intent.version };
  const done = await completed(release);
  if (!done) assert(await green(sha), 'Release revision did not pass required Tests jobs');
  return { release, done };
}

async function publish() {
  const { release, done } = await tagged();
  if (done) return;
  const { sha, version } = release;
  const { integrity, filename } = json(env.PACK_RESULT)[0];
  assert(typeof integrity === 'string' && /^sha512-[A-Za-z0-9+/]{86}==$/.test(integrity) &&
    filename === `${name}-${version}.tgz`, 'Invalid npm pack result');
  const tarball = resolve(env.RUNNER_TEMP, filename);
  assert(`sha512-${createHash('sha512').update(readFileSync(tarball)).digest('base64')}` === integrity, 'Release artifact integrity mismatch');
  await publishPackage(release, integrity, tarball);
}

async function publishPackage(release, integrity, tarball) {
  const tag = `v${release.version}`;
  await completeRelease({
    checkTag: () => verifyTag(remoteRef(tagRef(release.version)), release.sha),
    checkPackage: () => packageExists(release, integrity),
    checkRelease: async () => {
      const existing = await githubRelease(release.version);
      assert(!existing || allowedRelease(existing, release.version), 'Unexpected GitHub release metadata');
      return Boolean(existing);
    },
    createTag: () => assert.fail('Release tag is missing; rerun reconciliation on main'),
    publish: () => {
      assert(tarball, 'No verified package or tarball; run a full release retry');
      execFileSync('npm', ['publish', tarball, '--provenance', '--access', 'public', '--ignore-scripts', `--registry=${registry}`], { stdio: 'inherit' });
    },
    createRelease: () => gh(['release', 'create', tag, '--repo', repository, '--verify-tag', '--title', `Release ${tag}`, '--generate-notes']),
  });
}

assert(repository && branch && env.GH_TOKEN, 'Missing release environment');
assert(bot && /^[a-z0-9-]+\[bot\]$/.test(bot), 'Set RELEASE_APP_BOT to the installed release App bot login');
switch (process.argv[2]) {
  case 'plan': {
    const next = await proposal();
    output('mode', next.mode);
    if (next.sha) output('sha', next.sha);
    break;
  }
  case 'prepare': {
    assert(env.RELEASE_APP_TOKEN, 'Missing release App token');
    const next = await proposal();
    if (next.mode === 'prepare') await updateBranch(next);
    break;
  }
  case 'enqueue':
    await enqueue(env.RELEASE_SHA);
    break;
  case 'inspect-tag': {
    const { release, done } = await tagged();
    output('mode', done ? 'wait' : await packageExists(release) ? 'finalize' : 'pack');
    break;
  }
  case 'publish':
    await publish();
    break;
  case 'finalize': {
    const { release, done } = await tagged();
    if (!done) await publishPackage(release);
    break;
  }
  default:
    throw new Error('Unknown release command');
}
