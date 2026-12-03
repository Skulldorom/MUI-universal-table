import assert from 'node:assert/strict';
import { test } from 'node:test';
import { releaseSkipReason, verifyReleaseEnvironment, verifyTests } from './authorization.mjs';

const repository = 'Skulldorom/MUI-universal-table';
const sha = 'a'.repeat(40);
const newer = 'b'.repeat(40);
const path = '.github/workflows/tests.yml';
const sameRepo = { full_name: repository };
const run = { id: 42, workflow_id: 7, path, event: 'push', head_branch: 'main', repository: sameRepo,
  head_repository: sameRepo, status: 'completed', conclusion: 'success', head_sha: sha, run_attempt: 3 };
const triggered = { ...run };
const context = { repository, ref: 'refs/heads/main', event: 'workflow_run', sha, checkout: sha,
  workflowRef: `${repository}/.github/workflows/release.yml@refs/heads/main`,
  payload: { action: 'completed', repository: sameRepo, workflow_run: triggered } };
const required = ['General tests', 'Smoke tests', 'Compatibility tests'].map(name => ({ name, run_id: 42, run_attempt: 3, head_sha: sha,
  status: 'completed', conclusion: 'success' }));

function service({ attempt = run, jobs = required, protectedBranch = true, workflow = { id: 7, path } } = {}) {
  return {
    api: async resource => {
      if (resource === 'branches/main') return { name: 'main', protected: protectedBranch, commit: { sha: newer } };
      if (resource === 'actions/workflows/tests.yml') return workflow;
      assert.equal(resource, 'actions/runs/42/attempts/3');
      return attempt;
    },
    pages: async (resource, key) => {
      assert.equal(resource, 'actions/runs/42/attempts/3/jobs');
      assert.equal(key, 'jobs');
      return jobs;
    },
  };
}

test('verifies the triggering Tests attempt; later main movement does not change its SHA', async () => {
  await verifyTests(context, service());
});

test('refuses to attest an upstream checkout using an unrelated native workflow SHA', async () => {
  for (const checkout of [sha, newer]) {
    await assert.rejects(verifyTests({ ...context, sha: newer, checkout }, {}), /native Release workflow|does not match the tested SHA/);
  }
});

test('rejects non-main refs, unintended workflows and alternate triggers', async () => {
  for (const override of [{ repository: 'fork/repo' }, { ref: 'refs/tags/v2.2.0' }, { ref: 'refs/heads/topic' },
    { event: 'workflow_dispatch' }, { event: 'push' }, { workflowRef: `${repository}/${path}@refs/heads/main` }]) {
    await assert.rejects(verifyTests({ ...context, ...override }, {}), /native Release workflow/);
  }
});

test('rejects non-push CI, forks, failed or incomplete triggers, and invalid attempt IDs', async () => {
  for (const [override, message] of [[{ event: 'pull_request' }, /same-repository Tests push/],
    [{ head_branch: 'topic' }, /same-repository Tests push/], [{ status: 'in_progress' }, /did not complete successfully/],
    [{ conclusion: 'failure' }, /did not complete successfully/], [{ head_repository: { full_name: 'fork/repo' } }, /same-repository Tests push/],
    [{ run_attempt: 0 }, /No completed Tests attempt/], [{ id: '42' }, /No completed Tests attempt/]]) {
    const payload = { ...context.payload, workflow_run: { ...triggered, ...override } };
    const rejected = { ...context, payload };
    assert.match(releaseSkipReason(rejected), message);
    await assert.rejects(verifyTests(rejected, {}), message);
  }
});

test('requires an explicit main-only deployment branch rule, not a tag or protected-branches wildcard', async () => {
  const custom = { deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } };
  const main = { type: 'branch', name: 'main' };
  const verify = (environment, rules) => verifyReleaseEnvironment(async path => {
    assert.equal(path, 'environments/npm-release');
    return environment;
  }, async (path, key) => {
    assert.equal(path, 'environments/npm-release/deployment-branch-policies');
    assert.equal(key, 'branch_policies');
    return rules;
  });
  await verify(custom, [main]);
  for (const environment of [null, { deployment_branch_policy: null },
    { deployment_branch_policy: { protected_branches: true, custom_branch_policies: false } }]) {
    await assert.rejects(verify(environment, [main]), /Configure npm-release/);
  }
  for (const rules of [[], [{ type: 'tag', name: 'main' }], [{ type: 'branch', name: 'main*' }],
    [main, { type: 'tag', name: 'v*' }]]) {
    await assert.rejects(verify(custom, rules), /must allow exactly branch main/);
  }
});

test('requires protected main and the canonical Tests workflow and API attempt', async () => {
  await assert.rejects(verifyTests(context, service({ protectedBranch: false })), /protected main/);
  for (const override of [{ head_sha: newer }, { conclusion: 'failure' }, { workflow_id: 8 }, { path: 'other.yml' },
    { id: 43 }, { run_attempt: 2 }, { event: 'pull_request' }]) {
    await assert.rejects(verifyTests(context, service({ attempt: { ...run, ...override } })), /verify the exact successful/);
  }
  await assert.rejects(verifyTests(context, service({ workflow: { id: 8, path } })), /verify the exact successful/);
});

test('rejects missing, duplicate, skipped, or differently scoped required jobs', async () => {
  const [general, smoke, compatibility] = required;
  for (const jobs of [[general], [general, smoke], [general, smoke, compatibility, compatibility],
    [general, { ...smoke, conclusion: 'skipped' }, compatibility],
    [general, { ...smoke, head_sha: newer }, compatibility],
    [general, { ...smoke, run_attempt: 2 }, compatibility],
    [general, { ...smoke, run_id: 43 }, compatibility]]) {
    await assert.rejects(verifyTests(context, service({ jobs })), /Missing successful (Smoke|Compatibility) tests/);
  }
  for (const jobs of [[general, smoke, { ...compatibility, conclusion: 'skipped' }],
    [general, smoke, { ...compatibility, conclusion: 'cancelled' }],
    [general, smoke, { ...compatibility, head_sha: newer }]]) {
    await assert.rejects(verifyTests(context, service({ jobs })), /Missing successful Compatibility tests/);
  }
});
