import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compatibilityJobs, fetchRunAttempt, fetchRunJobs, verifyCompatibilityMatrix, verifyRun } from './compatibility.mjs';

const sha = 'a'.repeat(40);
const needs = { 'compatibility-matrix': { result: 'success' } };
const jobs = compatibilityJobs.map(name => ({
  name,
  status: 'completed',
  conclusion: 'success',
  head_sha: sha,
}));
const verify = overrides => verifyCompatibilityMatrix({ needs, jobs, sha, ...overrides });

test('accepts exactly the four successful matrix jobs', () => {
  assert.deepEqual(verify({}), compatibilityJobs);
});

test('rejects a missing, failed, cancelled, or skipped aggregate dependency', () => {
  for (const [result, message] of [
    [undefined, /received no matrix results/],
    ['failure', /did not succeed/],
    ['cancelled', /did not succeed/],
    ['skipped', /did not succeed/],
  ]) {
    const value = result === undefined ? {} : { 'compatibility-matrix': { result } };
    assert.throws(() => verify({ needs: value }), message);
  }
});

test('rejects missing, duplicate, skipped, cancelled, failed, or foreign-SHA legs', () => {
  const [first, ...rest] = jobs;
  for (const [candidate, message] of [
    [rest, /Missing or duplicate compatibility job/],
    [[...jobs, first], /Missing or duplicate compatibility job/],
    [[first, { ...rest[0], status: 'queued' }, ...rest.slice(1)], /did not complete/],
    [[first, { ...rest[0], conclusion: 'skipped' }, ...rest.slice(1)], /concluded skipped/],
    [[first, { ...rest[0], conclusion: 'cancelled' }, ...rest.slice(1)], /concluded cancelled/],
    [[first, { ...rest[0], conclusion: 'failure' }, ...rest.slice(1)], /concluded failure/],
    [[first, { ...rest[0], head_sha: 'b'.repeat(40) }, ...rest.slice(1)], /does not belong to the tested SHA/],
  ]) {
    assert.throws(() => verify({ jobs: candidate }), message);
  }
});

test('rejects unexpected compatibility jobs', () => {
  assert.throws(
    () => verify({ jobs: [...jobs, { ...firstJob(), name: 'Compatibility (MUI ^10.0.0, React ^19.0.0)' }] }),
    /Unexpected compatibility jobs/,
  );
});

test('compares matrix jobs with the run attempt head, not the merge SHA', () => {
  assert.deepEqual(verifyRun({ needs, run: { head_sha: sha }, jobs }), compatibilityJobs);
  assert.throws(
    () => verifyRun({ needs, run: { head_sha: 'c'.repeat(40) }, jobs }),
    /does not belong to the tested SHA/,
  );
  assert.throws(() => verifyRun({ needs, run: {}, jobs }), /received no run metadata/);
});

test('reads the exact Actions attempt with an authenticated request', async () => {
  const original = globalThis.fetch;
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return { ok: true, json: async () => ({ jobs }) };
  };
  try {
    assert.deepEqual(await fetchRunJobs({
      apiUrl: 'https://api.github.com', repository: 'owner/repo', runId: '42', attempt: '3', token: 'token',
    }), jobs);
    assert.equal(request.url,
      'https://api.github.com/repos/owner/repo/actions/runs/42/attempts/3/jobs?per_page=100');
    assert.equal(request.options.headers.Authorization, 'Bearer token');
  } finally {
    globalThis.fetch = original;
  }
});

test('reads the run attempt metadata for the canonical head SHA', async () => {
  const original = globalThis.fetch;
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return { ok: true, json: async () => ({ head_sha: sha, event: 'pull_request' }) };
  };
  try {
    assert.deepEqual(await fetchRunAttempt({
      apiUrl: 'https://api.github.com', repository: 'owner/repo', runId: '42', attempt: '3', token: 'token',
    }), { head_sha: sha, event: 'pull_request' });
    assert.equal(request.url,
      'https://api.github.com/repos/owner/repo/actions/runs/42/attempts/3');
  } finally {
    globalThis.fetch = original;
  }
});

test('surfaces an Actions jobs API failure', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 403, statusText: 'Forbidden' });
  try {
    await assert.rejects(fetchRunJobs({
      apiUrl: 'https://api.github.com', repository: 'owner/repo', runId: '42', attempt: '3', token: 'token',
    }), /Could not read Actions jobs: 403 Forbidden/);
  } finally {
    globalThis.fetch = original;
  }
});

function firstJob() {
  return jobs[0];
}
