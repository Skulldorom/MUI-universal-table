# npm releases

`Tests` runs CI. `Release` automatically publishes after a successful `main` push passes **General tests** and **Smoke tests**. `Deploy Docs` is independent. To pause releases, disable **Release** in the GitHub Actions UI. Cancel any in-progress release runs if needed, then check for a draft or partial npm publication before resuming.

## Required setup

- In GitHub, restrict `npm-release` to **Selected branches and tags** with one **Branch** rule named `main` and no tag rules. Release checks this policy before entering the protected jobs and again before writes. Naming an environment in YAML does not restrict it.
- On npm, keep the existing trusted publisher for `Skulldorom/MUI-universal-table` and **`release.yml`**. Confirm it requires `npm-release` and allows `npm publish`. A filename-only binding is not enough. Revoke the legacy repository-scoped `NPM_TOKEN`; Release uses OIDC and no npm secret.

## How a release is chosen

1. Release verifies the canonical Tests push attempt and both required jobs. The Tests SHA must equal the Release run's native SHA and its checkout, because npm signs the native SHA. If `main` advanced before GitHub started Release, the run explains the mismatch and waits for the newer commit's own successful Tests run. No upstream artifacts or caches are used.
2. The highest stable published GitHub release and its verified tag and npm artifact establish the baseline. The next release takes the highest bump across all unreleased first-parent commits: `version:major`, then `version:minor`, then `version:patch` (also the default for unlabeled commits). Set the appropriate PR label before merge. The v2.1.29 legacy baseline is pinned because its provenance was signed before the version commit. From that baseline, [PR #98](https://github.com/Skulldorom/MUI-universal-table/pull/98)'s `version:minor` selects v2.2.0 and includes controlled pagination. Verify #98 is in the release tag before updating [TEC Portal #800](https://github.com/Technology-Today-Ltd/TEC-Portal-Frontend/issues/800).
3. A GitHub draft reserves the version and exact SHA before the package is built. The pack job changes both manifests only in CI and validates the actual versioned tarball in a consumer. The protected publisher verifies the same-run artifact's digest, creates or reuses the exact tag, publishes via npm trusted publishing with provenance, then verifies registry bytes, provenance and `latest` before finalizing the draft. The workflow never writes a version commit to `main` or moves a tag.

## Retries

- Check the Release run summary for eligibility, stale SHA, already-released source, a blocked environment, or a failed pack. If no draft exists, use the current `main` push's matching Release run, or rerun all jobs of that push's Tests to trigger it again. Do not rerun a Release run that predates the current workflow to pick up a fix.
- If a draft exists, rerun **all jobs of the original matching Release run**. Its SHA stays fixed even if `main` advances; newer runs cannot take over its draft. If npm already accepted the package, Release verifies it and finalizes the draft without publishing or bumping again. After recovery, use the newer commit's matched Release run for remaining changes. The workflow queues releases rather than canceling them.
- If GitHub rejects tag creation after workflow files on `main` changed, an authorized maintainer can verify the reservation, successful original Tests jobs and npm absence, create the missing tag at the reserved SHA without force, and rerun Release. Never replace a conflicting tag.
- If the reserved run cannot be rerun, pause Release and investigate. If npm never accepted the version and no attempt can still publish it, a maintainer can clear the draft and matching orphan tag, then reserve a version on the current tested head that preserves at least the abandoned bump. If npm accepted it, keep the exact version and tag. Verify the original Tests jobs, npm `latest`, the tarball SHA-512, and signed `release.yml` provenance for that SHA before finalizing the existing draft. Never republish or retarget an accepted version.
