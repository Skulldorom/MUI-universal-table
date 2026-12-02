import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { bootstrap, bootstrapIntegrity, decodeProvenance, verifyBootstrap, verifyMetadata, verifyProvenance } from './policy.mjs';

export const registry = 'https://registry.npmjs.org';
export const digest = bytes => `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
const transientStatuses = new Set([408, 429, 500, 502, 503, 504]);
const transientCodes = new Set(['EAI_AGAIN', 'ECONNRESET', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET']);
export class RegistryPending extends Error {}

export async function registryGet(path, { signal, binary = false } = {}) {
  const url = `${registry}/${path}`;
  const timeout = AbortSignal.timeout(30_000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    const response = await fetch(url, { redirect: 'error', headers: { 'Cache-Control': 'no-cache' }, signal: requestSignal });
    if (response.status === 404) return null;
    const message = `GET ${url}: HTTP ${response.status}`;
    if (transientStatuses.has(response.status)) throw new RegistryPending(message);
    assert(response.ok, message);
    if (binary) return Buffer.from(await response.arrayBuffer());
    const value = await response.json();
    assert(value && typeof value === 'object' && !Array.isArray(value), `GET ${url}: invalid registry response`);
    return value;
  } catch (error) {
    if ((requestSignal.aborted && (error === requestSignal.reason || error.name === 'AbortError')) ||
      transientCodes.has(error.cause?.code)) {
      throw new RegistryPending(`GET ${url}: ${signal?.aborted ? 'poll deadline reached' : timeout.aborted ? 'request timed out' : error.cause.code}`);
    }
    throw error;
  }
}

export async function verifyRegistryPackage({ name, version, sha, repository, integrity, metadata, signal }) {
  if (metadata === null) throw new RegistryPending('version metadata returned HTTP 404');
  integrity ??= metadata?.dist?.integrity;
  const expected = { metadata, name, version, sha, repository, integrity };
  if (version === bootstrap.version) {
    verifyBootstrap(metadata);
    assert(integrity === bootstrapIntegrity, 'Unexpected bootstrap integrity');
  } else {
    verifyMetadata(expected);
  }
  const path = `${name}/-/${name}-${version}.tgz`;
  assert(metadata.dist.tarball === `${registry}/${path}`, 'Unexpected npm tarball URL');

  // Check independent resources together. A confirmed mismatch must not be masked by another pending resource.
  const pending = async (check) => {
    try { await check(); } catch (error) {
      if (!(error instanceof RegistryPending)) throw error;
      return error.message;
    }
  };
  const [tarball, provenance] = await Promise.all([
    pending(async () => {
      const bytes = await registryGet(path, { signal, binary: true });
      if (bytes === null) throw new RegistryPending('tarball returned HTTP 404');
      assert(digest(bytes) === integrity, 'Registry tarball integrity mismatch');
    }),
    version === bootstrap.version ? undefined : pending(async () => {
      const data = await registryGet(`-/npm/v1/attestations/${name}@${version}`, { signal });
      if (data === null || (Array.isArray(data.attestations) && data.attestations.length === 0)) {
        throw new RegistryPending('provenance is not visible yet');
      }
      verifyProvenance({ ...expected, attestation: decodeProvenance(data) });
    }),
  ]);
  if (tarball || provenance) throw new RegistryPending([tarball, provenance].filter(Boolean).join('; '));
}

export async function pollRegistry({ label, check, report, publishError, now = () => performance.now(), wait = sleep }) {
  const window = 300_000;
  const start = now();
  const signal = AbortSignal.timeout(window);
  let backoff = 2_000;
  let attempt = 0;
  let last = 'no registry response';
  const elapsed = () => Math.floor((now() - start) / 1000);
  report(`Verifying npm ${label} (up to ${window / 1000}s); no publish attempts during verification.`);
  if (publishError) report(`npm publish exited unsuccessfully; checking whether npm accepted ${label}: ${publishError.message.split('\n')[0]}`);
  while (!signal.aborted && now() - start < window) {
    attempt++;
    try {
      await check(signal);
      report(`Verified npm ${label} after ${attempt} attempt(s) in ${elapsed()}s.`);
      return;
    } catch (error) {
      if (!(error instanceof RegistryPending)) throw error;
      last = error.message;
    }
    const delay = Math.min(backoff, window - (now() - start));
    if (signal.aborted || delay <= 0) break;
    report(`npm ${label} verification attempt ${attempt} (${elapsed()}s): ${last}; retrying in ${Math.ceil(delay / 1000)}s.`);
    await wait(delay);
    backoff = Math.min(backoff * 2, 30_000);
  }
  throw new Error(`npm ${label} verification timed out after ${elapsed()}s (${attempt} attempt(s)): ${last}. Draft remains reserved; rerun all jobs of the matching Release run.`,
    { cause: publishError });
}
