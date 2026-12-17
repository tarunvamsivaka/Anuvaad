# Release and incident runbook

**Status:** operator procedure documented; no release has been rehearsed against production.  
**Expected topology recorded by the project inventory:** Vercel frontend plus Render FastAPI API. `render.yaml` provisions only the API; it does not provision frontend, database, or cache. Confirm the actual target project, branch, and service settings before each release; this document does not assert that the current deployment is healthy.

## Before release

1. Review the code diff, dependency lockfiles, security findings, and current [archived launch strategy](archive/LAUNCH_STRATEGY.md). Do not enable GitHub writes, SSO, or checkout while their feature gates remain closed.
2. Apply the reviewed Alembic head (currently `021_history_opt_in_default`); it includes `017_privacy_history` and sets `code_history_opt_in` default to `TRUE`. Redis counters still live from the prior release are adopted on each user's first use. Then migrate legacy translation history before representing historical records as encrypted at rest. Set `HISTORY_ENCRYPTION_KEYS`, run `python scripts/backfill_encrypted_history.py --dry-run`, then run the same command without `--dry-run` in bounded batches. Record only aggregate migrated/skipped counts; never export or log source payloads. Investigate skipped rows before any plaintext-retention cleanup.
3. Run the verification commands in the repository README and the CI workflows. Require backend tests/lint and the PostgreSQL migration job to pass; local frontend success alone is not a release gate.
4. Review pending Alembic migrations for expand/contract compatibility and downgrade safety. Follow [the database migration policy](DATABASE_MIGRATION_POLICY.md); reconcile the live revision and historical Supabase migration evidence before applying DDL.
5. Confirm the operator can restore a recent database backup and record the chosen restore point. Never put credentials, SQL dumps, or source code into release logs.
6. Verify required environment-variable presence in the deployment secret store without printing values. Check frontend/API origin, OAuth callback URLs, webhook signature secret (if webhooks are enabled), provider availability, rate limits, and billing feature flags.
7. Confirm privacy notice, support contact, quota/error copy, and rollback owner are current. If provider retention or hosting diagnostics are unverified, do not claim end-to-end zero retention.

## Release sequence

1. Schedule a controlled maintenance window if the migration or rollback plan requires one.
2. Take and verify a database backup using the hosting provider's approved controls.
3. Apply the reviewed migration from a controlled operator environment with the production `DATABASE_URL` supplied through its secret store:

   ```powershell
   alembic upgrade head
   alembic current
   ```

4. Run the reviewed history backfill in bounded batches when the applied head includes `017_privacy_history` (currently the case). Verify aggregate migrated/skipped counts and retain the recovery plan for skipped rows.
5. Deploy the API and frontend from the reviewed commit. The Render Blueprint does not run pre-deploy migrations; do not rely on application startup to alter the schema.
6. Smoke-test health, sign-in, an ephemeral translation, an opted-in history save/delete, share expiry/revocation, and quota/error behavior. Use synthetic non-sensitive input. Confirm logs and analytics contain no source text.
7. Record commit, migration revision, operator, start/end times, smoke-test results, and any issue in the release record. Do not record tokens, prompts, generated code, or provider payloads.

## Rollback

1. Stop rollout and identify whether the failure is application-only or schema-related.
2. For an application-only issue, redeploy the last known-good compatible commit and repeat smoke tests.
3. Do not automatically run `alembic downgrade head`. Downgrade only after reviewing the exact migration's data-loss behavior and confirming compatibility with the prior application version. Prefer a forward fix for additive migrations.
4. If data integrity is at risk, use the verified backup restore procedure and coordinate a maintenance window. Capture only operational metadata in incident notes.
5. Revoke exposed credentials through their provider consoles, rotate dependent secrets, and invalidate affected sessions if needed. Do not paste secrets into tickets or logs.

## Incident response

- Disable the affected feature flag or integration first when that safely limits impact.
- Preserve request IDs, timestamps, route names, deployment revision, and exception classes; exclude request bodies and generated output.
- For suspected account compromise, disable the affected auth integration, revoke sessions/tokens, and investigate authorization events.
- For provider outage or unexpected spend, disable provider routing or lower quotas; never silently serve saved outputs to an ephemeral request.
- Document impact, containment, recovery, and a follow-up owner. Notify affected users and authorities only under the applicable approved response policy.

## Accessibility and release QA

Before public release, complete keyboard-only, screen-reader, contrast, narrow mobile viewport, and slow-network checks on supported real browsers/devices. Track failures with reproducible steps and block release on inaccessible primary translation, error recovery, consent, history deletion, or sharing controls. The current automated frontend checks do not replace this manual gate.

## Disaster Recovery & Restore Playbook

### 1. Weekly Supabase Backup Setup (One-Time)
Automated weekly backups run via `.github/workflows/db-backup.yml` (Sundays at `04:00 UTC` + manual `workflow_dispatch`) and retain encrypted-at-rest GitHub Actions artifacts for 30 days.
1. In Supabase Dashboard → **Connect → Session Pooler**, copy the **Session Pooler** URI (`postgresql://postgres.<ref>:<password>@aws-1-ap-south-1.pooler.supabase.com:5432/postgres` — IPv4-compatible for GitHub Actions runners, unlike the IPv6-only Direct Connection URI).
2. Add it in **GitHub Repository Settings → Secrets and variables → Actions → `SUPABASE_BACKUP_DB_URL`**.
3. Trigger **Weekly Supabase Backup** once via `workflow_dispatch` to verify the `.dump.gz` artifact is created cleanly.

### 2. Restoring a Weekly Supabase Backup
1. Download the desired `anuvaad-supabase-backup-<timestamp>.dump.gz` artifact from the GitHub Actions run.
2. Decompress and restore into the target PostgreSQL database:

   ```bash
   gunzip -c anuvaad-supabase-backup-<timestamp>.dump.gz > restore.dump
   pg_restore --clean --if-exists --no-owner --no-privileges -d "$TARGET_DATABASE_URL" restore.dump
   rm -f restore.dump
   ```

3. Verify `alembic_version` matches the expected head (`021_history_opt_in_default`) via `psql "$TARGET_DATABASE_URL" -c "SELECT version_num FROM alembic_version;"`.

### 3. Rolling Back a Render or Vercel Deploy
- **Render:** Open Render Dashboard → `anuvaad-fb93` → **Events / Deploys** → select the last known-good commit and click **Rollback to this deploy**.
- **Vercel:** Open Vercel Dashboard → **Deployments** → select the prior production deployment and click **Promote to Production**.

### 4. Post-Recovery Health & Keep-Warm Verification
1. Confirm backend readiness returns `200 OK`:
   `curl -i https://anuvaad-fb93.onrender.com/health/ready` (`"database_connected": true`, `"redis_connected": true`).
2. Confirm frontend returns `200 OK`:
   `curl -I https://getanuvaad.vercel.app/`
3. Verify the 10-minute `cron-job.org` keep-warm job targeting `https://anuvaad-fb93.onrender.com/health/live` is enabled and returning `200`.
