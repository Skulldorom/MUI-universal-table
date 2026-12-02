import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { completeRelease, plan, publishable, releaseBranch, releaseBranchPushArgs } from './policy.mjs';

// Exercise actual Git ref/lease behavior against a disposable bare remote, never GitHub.
test('recreates an auto-deleted release branch, replaces a stale head and keeps publication pinned as main advances', async t => {
  const root = mkdtempSync(join(tmpdir(), 'release-refs-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const run = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const remote = join(root, 'remote.git');
  const work = join(root, 'work');
  run(root, 'init', '--bare', remote);
  run(root, 'init', '-b', 'main', work);
  const git = (...args) => run(work, ...args);
  const commit = message => git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '--allow-empty', '-m', message);
  const ref = `refs/heads/${releaseBranch}`;
  const remoteHead = () => run(remote, 'rev-parse', ref);
  const push = prior => git(...releaseBranchPushArgs(prior));

  git('remote', 'add', 'origin', remote);
  commit('main');
  git('push', 'origin', 'main');
  const base = git('rev-parse', 'HEAD');
  const intent = plan({ previous: { sha: base, version: '2.1.29' }, base, changes: [], manual: 'minor' });
  git('switch', '--detach', 'main');
  commit('release');
  push();
  const oldHead = remoteHead();
  git('push', 'origin', 'HEAD:main');
  git('push', 'origin', '--delete', releaseBranch);

  let tagged, published, released;
  await completeRelease({
    checkTag: () => tagged === oldHead,
    checkPackage: () => published === oldHead,
    checkRelease: () => released === oldHead,
    createTag: () => { tagged = oldHead; },
    publish: () => {
      commit('next change before publication completes');
      git('push', 'origin', 'HEAD:main');
      const history = run(remote, 'rev-list', '--first-parent', 'main').split('\n');
      assert.notEqual(history[0], oldHead);
      assert(publishable({ intent, sha: oldHead, parents: [base], onMain: history.includes(oldHead) }));
      published = oldHead;
    },
    createRelease: () => { released = oldHead; },
  });
  assert.equal(released, oldHead);
  const nextBase = run(remote, 'rev-parse', 'main');
  assert.equal(plan({ previous: { sha: oldHead, version: intent.version }, base: nextBase, changes: [{ labels: [] }] }).version, '2.2.1');
  commit('next proposal');
  // A deletion after the initial read invalidates the old lease. A fresh absence snapshot succeeds.
  assert.notEqual(spawnSync('git', releaseBranchPushArgs(oldHead), { cwd: work }).status, 0);
  push();
  const proposal = remoteHead();
  git('switch', '--detach', 'main');
  commit('replacement based on main');
  assert.notEqual(spawnSync('git', releaseBranchPushArgs(), { cwd: work }).status, 0);
  assert.equal(remoteHead(), proposal);
  push(proposal);
  assert.equal(remoteHead(), git('rev-parse', 'HEAD'));
});
