import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

export const compatibilityJobs = [
  'Compatibility (MUI ^5.0.0, React ^17.0.0)',
  'Compatibility (MUI ^6.0.0, React ^18.0.0)',
  'Compatibility (MUI ^7.0.0, React ^19.0.0)',
  'Compatibility (MUI ^9.0.0, React ^19.0.0)',
];

export function verifyCompatibilityMatrix({ needs, jobs, sha }) {
  const matrix = needs?.['compatibility-matrix'];
  assert(matrix, 'Compatibility aggregate received no matrix results.');
  assert.equal(matrix.result, 'success', `Compatibility matrix did not succeed: compatibility-matrix=${matrix.result}`);

  const reported = jobs.filter(job => job.name?.startsWith('Compatibility ('));
  for (const name of compatibilityJobs) {
    const matching = reported.filter(job => job.name === name);
    assert.equal(matching.length, 1, `Missing or duplicate compatibility job: ${name}`);
    const [job] = matching;
    assert.equal(job.status, 'completed', `${name} did not complete: ${job.status}`);
    assert.equal(job.conclusion, 'success', `${name} concluded ${job.conclusion}`);
    assert.equal(job.head_sha, sha, `${name} does not belong to the tested SHA`);
  }

  const unexpected = reported.filter(job => !compatibilityJobs.includes(job.name));
  assert.equal(unexpected.length, 0, `Unexpected compatibility jobs: ${unexpected.map(job => job.name).join(', ')}`);
  return compatibilityJobs;
}

export function verifyRun({ needs, run, jobs }) {
  assert(run?.head_sha, 'Compatibility aggregate received no run metadata.');
  return verifyCompatibilityMatrix({ needs, jobs, sha: run.head_sha });
}

async function fetchAttemptJson({ apiUrl, repository, runId, attempt, token }, resource) {
  const response = await fetch(
    `${apiUrl}/repos/${repository}/actions/runs/${runId}/attempts/${attempt}${resource}`,
    {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
      },
    },
  );
  if (!response.ok) {
    throw new Error(`Could not read Actions ${resource ? 'jobs' : 'run'}: ${response.status} ${response.statusText}`);
  }
  return response.json();
}

export async function fetchRunJobs(options) {
  const result = await fetchAttemptJson(options, '/jobs?per_page=100');
  return result.jobs;
}

export async function fetchRunAttempt(options) {
  return fetchAttemptJson(options, '');
}

async function main() {
  const options = {
    apiUrl: process.env.GITHUB_API_URL,
    repository: process.env.GITHUB_REPOSITORY,
    runId: process.env.GITHUB_RUN_ID,
    attempt: process.env.GITHUB_RUN_ATTEMPT,
    token: process.env.GH_TOKEN,
  };
  const [run, jobs] = await Promise.all([fetchRunAttempt(options), fetchRunJobs(options)]);
  // On pull_request events GITHUB_SHA is the merge commit, while matrix jobs
  // report the PR head SHA. The run attempt is the canonical head for both.
  const verified = verifyRun({
    needs: JSON.parse(process.env.NEEDS ?? '{}'),
    run,
    jobs,
  });
  console.log(`All compatibility matrix jobs succeeded: ${verified.join(', ')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message);
    process.exit(1);
  });
}
