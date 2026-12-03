import assert from 'node:assert/strict';

export const publishingWorkflow = '.github/workflows/release.yml';
export const publishingRef = 'refs/heads/main';
export const publishingEvent = 'workflow_run';
const testsWorkflow = '.github/workflows/tests.yml';
const publisher = 'Skulldorom/MUI-universal-table';
const shaPattern = /^[a-f0-9]{40}$/;
const positiveInteger = value => Number.isSafeInteger(value) && value > 0;

export function releaseSkipReason({ repository, ref, event, workflowRef, sha, checkout, payload }) {
  if (repository !== publisher || ref !== publishingRef || event !== publishingEvent ||
    workflowRef !== `${repository}/${publishingWorkflow}@${publishingRef}` || !shaPattern.test(sha) || checkout !== sha) {
    return 'Release requires the native Release workflow checkout on main in the publishing repository.';
  }
  const run = payload?.workflow_run;
  if (payload?.action !== 'completed' || payload.repository?.full_name !== repository ||
    !positiveInteger(run?.id) || !positiveInteger(run?.run_attempt)) {
    return 'No completed Tests attempt was supplied by GitHub.';
  }
  if (!isMainPush(run, repository)) {
    return 'Only a same-repository Tests push on main can trigger a release.';
  }
  if (run.status !== 'completed' || run.conclusion !== 'success') {
    return 'The triggering Tests push did not complete successfully.';
  }
  if (run.head_sha !== sha) {
    return 'Release SHA does not match the tested SHA. Use the current main push’s own Tests and Release runs.';
  }
}

function isMainPush(run, repository) {
  return run?.event === 'push' && run.head_branch === 'main' &&
    run.repository?.full_name === repository && run.head_repository?.full_name === repository;
}

export async function verifyReleaseEnvironment(api, pages) {
  const path = 'environments/npm-release';
  const environment = await api(path);
  assert(environment?.deployment_branch_policy?.custom_branch_policies === true &&
    environment.deployment_branch_policy.protected_branches === false,
  'Configure npm-release with selected branches and tags restricted to branch main only.');
  const rules = await pages(`${path}/deployment-branch-policies`, 'branch_policies');
  assert(rules.length === 1 && rules[0].type === 'branch' && rules[0].name === 'main',
    'npm-release must allow exactly branch main, with no tag or other branch rules.');
}

export async function verifyTests(context, { api, pages }) {
  const reason = releaseSkipReason(context);
  assert(!reason, reason);
  const triggered = context.payload.workflow_run;
  const attempt = `actions/runs/${triggered.id}/attempts/${triggered.run_attempt}`;
  const [branch, workflow, run, jobs] = await Promise.all([
    api('branches/main'), api('actions/workflows/tests.yml'), api(attempt), pages(`${attempt}/jobs`, 'jobs'),
  ]);
  assert(branch?.name === 'main' && branch.protected === true, 'Release requires protected main');
  assert(workflow?.path === testsWorkflow && positiveInteger(workflow.id) &&
    isMainPush(run, context.repository) && run.status === 'completed' && run.conclusion === 'success' && run.path === testsWorkflow &&
    run.workflow_id === workflow.id && triggered.workflow_id === workflow.id &&
    run.id === triggered.id && run.run_attempt === triggered.run_attempt && run.head_sha === context.sha,
  'Could not verify the exact successful Tests push attempt');
  for (const name of ['General tests', 'Smoke tests', 'Compatibility tests']) {
    const matching = jobs.filter(job => job.name === name);
    assert(matching.length === 1 && matching.every(job => job.status === 'completed' && job.conclusion === 'success' &&
      job.run_id === run.id && job.run_attempt === triggered.run_attempt && job.head_sha === context.sha),
    `Missing successful ${name} on the exact Tests push attempt; rerun all Tests jobs`);
  }
}
