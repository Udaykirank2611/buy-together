# Dealationship operational checks

[Marketplace operations](../../.github/workflows/marketplace-operations.yml) runs against the private repository's `main` branch only. Each check stays disabled until its Actions variable is set to `true`. Use trusted maintainers and protected workflow files. Keep every credential in GitHub Actions secrets and private keys offline. None of these settings belong in the browser or Expo build.

Before enabling, check the remaining [GitHub Actions free allowances](https://docs.github.com/en/billing/concepts/product-billing/github-actions) across all repositories and ensure paid overages are blocked. A private runner job and artifact both count against usage. Leave jobs disabled if there is no available allowance. [Vercel's existing email and dashboard notifications](https://vercel.com/docs/plans) cover Hobby limits. Check the account email and team usage dashboard. No paid Vercel spending rules are needed.

## Daily checks

Under **Settings → Secrets and variables → Actions**, choose the checks to enable. Each runs daily at 04:23 UTC or via **Actions → Marketplace operations → Run workflow**. Enable failed workflow notifications for the responsible maintainer, including the person managing the schedule. A threshold breach, unrecognized response, or unavailable measurement fails the corresponding step. Results contain aggregate readings only.

| Variable | Configuration | Warning |
| --- | --- | --- |
| `OPS_PROBES` | Set `OPERATIONS_WEB_URL` to the canonical HTTPS homepage without redirects. Set secret `OPERATIONS_PUBLISHABLE_KEY` to the existing Supabase **publishable** key. | Homepage or public listing API fails, or the median of three requests exceeds 3 seconds. |
| `OPS_QUOTAS` | Configure the database connection below. | Database at 400 MB or Storage object metadata totals at 800 MB. |
| `OPS_EGRESS` | Set `SUPABASE_ORG` to the organization slug and secret `SUPABASE_USAGE_TOKEN` to a restricted usage reader with `analytics_usage_read` for that organization. | Cached or uncached transfer reaches 4 GB over the previous 30 days. |

The homepage and offers API probes measure the runner's connection to services shared by website and app. They do not measure screen rendering, device latency, or signed-in behavior. A successful empty offers response is valid. The 80% quota thresholds use decimal [Free limits](https://supabase.com/pricing). The database and file counters describe this project only. Other projects can consume shared allowances. The [usage meter](https://supabase.com/docs/reference/api/v2-get-organization-usage-meter) is experimental and uses the entire organization here. The rolling period can differ from the billing cycle. Check [bandwidth](https://supabase.com/docs/guides/storage/serving/bandwidth) and the provider dashboard before making decisions. The checks never pause a service or change a plan.

## Private database connection

Use Supabase's [session pooler](https://supabase.com/docs/guides/database/psql) on port 5432 and database `postgres`. Set secrets `OPS_PGHOST`, `OPS_PGUSER`, and `OPS_PGPASSWORD` separately. Supply the dashboard's PEM certificate as `OPS_PG_CA` if the host needs a private root. Hostname verification stays on. Use a dedicated read-only role with the required visibility. The quota query fails if row policies would hide object metadata. Backup additionally requires complete read access to the included schemas. Skip backups if trusted access cannot be provisioned. Do not relax application user policies.

## Encrypted weekly archive

[Supabase Free](https://supabase.com/docs/guides/platform/backups) does not include managed daily recovery. For an independent weekly database copy, add secret `BACKUP_PUBLIC_KEY` containing one verified ASCII-armored OpenPGP public encryption key. Confirm its fingerprint against the offline owner. Then set `OPS_BACKUPS` to `true`. The private key never goes to GitHub. Run once manually with the backup box checked and verify the archive offline before relying on the schedule.

The Sunday 04:53 UTC job exports the public, split_private, room_internal, travel_private, auth and storage schemas to a custom PostgreSQL archive on a temporary runner. It checks essential tables, reads every archive entry, encrypts with GnuPG and retains only the encrypted artifact for 13 days. This normally retains two weekly copies. A failure could leave a single older copy, so investigate failures promptly. The job rejects uploads over 100 MB. Backups consume database egress and GitHub storage. Reassess size and frequency as data grows. The archive contains sensitive user records. Keep a separate protected offline copy and retire it under the project's data retention policy.

The archive excludes role definitions, project settings, provider secrets, Storage file contents and server extensions. Keep a separate protected object copy if files must be recoverable. Track the role and extension configuration independently. A database restore alone will not recover photos.

## Restore rehearsal

1. Run `node --test --test-isolation=none features/operations/operations.test.mjs` on the development machine. This creates an in-memory synthetic PostgreSQL database, takes a compressed snapshot, mutates and closes the original, then opens a fresh database and checks recovered rows, constraints, a row policy and usage counters.
2. For a real archive drill, use a private offline workstation, temporary encrypted storage and a disposable isolated PostgreSQL instance with matching roles and Supabase extensions. Disconnect outbound access to prevent notifications or other integrations. Never connect the rehearsal to production. Check the download against the trusted Actions artifact digest before decryption. Inspect the extracted archive using the offline key.

```sh
umask 077
gpg --output market.dump --decrypt market.dump.gpg
pg_restore --list market.dump > contents.txt
pg_restore --file=/dev/null market.dump
```

3. Verify the archive's origin and review SQL before execution. [PostgreSQL restore](https://www.postgresql.org/docs/current/app-pgrestore.html) can execute code from the source. Use a local disposable cluster with an empty database, matching prerequisites and no conflicting precreated Supabase objects. For a prepared Unix socket at `/tmp/dealationship-drill`, use `pg_restore --host=/tmp/dealationship-drill --dbname=dealationship_drill --exit-on-error --single-transaction market.dump`. A managed project can already contain Auth and Storage objects. Reconcile these with its provider before attempting any import.
4. Compare table counts and the latest timestamps for offers, participants, messages and storage metadata with the backup window. Verify foreign keys, role grants and row visibility with test roles. Treat conflicts and incomplete checks as failed recovery. Record the elapsed time and backup age, close the disposable cluster and securely retire the decrypted copy. No production recovery or automatic failover is included.

## Local concurrency rehearsal

With the existing development dependencies, run `node features/operations/load.mjs`. No target or credentials are accepted. The script creates 45,056 synthetic rows in memory, applies the three [feed and message indexes](../performance/indexes.sql) without concurrent index creation, and checks first-page query plans. Five rounds of 24 simultaneous readers exercise split offers, group discovery and chat history in two orders. Checks include tied microsecond timestamps, expired and full offers, paging beyond 200 offers, missing or repeated rows and message isolation by conversation.

The printed median, 95th percentile and throughput include time queued on one PGlite engine. Setup and query plan inspection are excluded. Use these readings to compare local runs on the same machine. The workload models database reads only. It cannot predict hosted capacity, network overhead, client rendering, authorization or live chat fan-out.
