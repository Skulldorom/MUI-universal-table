import assert from 'node:assert/strict';

export const publishingWorkflow = '.github/workflows/release.yml';
export const publishingRef = 'refs/heads/main';
export const publishingEvent = 'workflow_run';
const testsWorkflow = '.github/workflows/tests.yml';
const publisher = 'Skulldorom/MUI-universal-table';
const shaPattern = /^[a-f0-9]{40}$/;
const positiveInteger = value => Number.isSafeInteger(value) && value > 0;

function assertReleaseContext({ repository, ref, event, workflowRef, sha, checkout, payload }) {
  assert(repository === publisher && ref === publishingRef && event === publishingEvent &&
    workflowRef === `${repository}/${publishingWorkflow}@${publishingRef}` && shaPattern.test(sha) && checkout === sha,
  'Publishing requires the native Release workflow revision on main');
  const run = payload?.workflow_run;
  assert(payload?.action === 'completed' && payload.repository?.full_name === repository &&
    positiveInteger(run?.id) && positiveInteger(run?.run_attempt) &&
    isTestsPush(run, repository) && run.head_sha === sha,
  'Release workflow SHA must match the successful Tests main push SHA');
  return run;
}

function isTestsPush(run, repository) {
  return run?.event === 'push' && run.head_branch === 'main' &&
    run.repository?.full_name === repository && run.head_repository?.full_name === repository &&
    run.status === 'completed' && run.conclusion === 'success';
}

export async function verifyTests(context, { api, pages }) {
  const triggered = assertReleaseContext(context);
  const attempt = `actions/runs/${triggered.id}/attempts/${triggered.run_attempt}`;
  const [branch, workflow, run, jobs] = await Promise.all([
    api('branches/main'), api('actions/workflows/tests.yml'), api(attempt), pages(`${attempt}/jobs`, 'jobs'),
  ]);
  assert(branch?.name === 'main' && branch.protected === true, 'Release requires protected main');
  assert(workflow?.path === testsWorkflow && positiveInteger(workflow.id) &&
    isTestsPush(run, context.repository) && run.path === testsWorkflow &&
    run.workflow_id === workflow.id && triggered.workflow_id === workflow.id &&
    run.id === triggered.id && run.run_attempt === triggered.run_attempt && run.head_sha === context.sha,
  'Could not verify the exact successful Tests push attempt');
  for (const name of ['General tests', 'Smoke tests']) {
    const matching = jobs.filter(job => job.name === name);
    assert(matching.length === 1 && matching.every(job => job.status === 'completed' && job.conclusion === 'success' &&
      job.run_id === run.id && job.run_attempt === triggered.run_attempt && job.head_sha === context.sha),
    `Missing successful ${name} on the exact Tests push attempt; rerun all Tests jobs`);
  }
}
