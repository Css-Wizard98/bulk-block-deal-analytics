# Nightly Postgres Backup → S3

Implements PRD §13: *"Backups: Nightly `pg_dump` pushed to S3 (pennies/
month) so data survives even if the EC2 instance/disk is lost."*

## What it does

`pg_backup_to_s3.sh`:
1. Runs `pg_dump` **inside** the running `postgres` Compose service (via
   `docker compose exec`), so the dump always uses the exact Postgres
   version the DB is actually running, gzips it, and writes it to a local
   directory on the EC2 host (`/home/ubuntu/pg_backups` by default).
2. Uploads the gzipped dump to an S3 bucket via the AWS CLI.
3. Sanity-checks the dump isn't suspiciously tiny before uploading (catches
   a silent `pg_dump` misconfiguration rather than faithfully backing up
   nothing).
4. Prunes local copies older than 30 days (S3 is the durable, long-term
   copy — see the bucket lifecycle rule below for pruning *there*).

Exits non-zero on any failure so cron's own failure signaling (a cron
daemon emails root on non-zero exit + any stderr output, if mail is
configured; regardless, this script's own stderr goes to the log file) is
meaningful. **This is not currently wired to anything more visible than the
log file + exit code** — check `/var/log/bulk-block-backup.log` (or use the
"Infra sanity check" in Execution Plan §6: confirm a real object landed in
S3, don't just trust the script existing on disk).

## One-time setup (on the EC2 host, or from your own machine via AWS Console)

1. **Create the S3 bucket** (name must be globally unique):
   ```bash
   aws s3 mb s3://bulk-block-deal-analytics-backups-<something-unique>
   ```
   **Not run/verified in this session** — no AWS account was available
   (flagged per Rule R6, not guessed at). Bucket name, region, and exact
   `aws s3 mb` output should be confirmed on first real setup.

2. **(Recommended) Add a lifecycle rule** to the bucket to auto-expire old
   backups after e.g. 180 days, so S3 storage cost doesn't grow unbounded
   over 10 years of nightly dumps (a dump of this schema/data size is
   expected to be small — low tens of MB at most even after years of
   deals data — so this is a cost hygiene step, not a hard requirement at
   current data volumes).

3. **IAM**: give the EC2 instance an IAM role (attached to the instance,
   not a long-lived access key file on disk) with a policy scoped to just
   this bucket, e.g.:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": ["s3:PutObject", "s3:GetObject", "s3:ListBucket"],
         "Resource": [
           "arn:aws:s3:::bulk-block-deal-analytics-backups-<something-unique>",
           "arn:aws:s3:::bulk-block-deal-analytics-backups-<something-unique>/*"
         ]
       }
     ]
   }
   ```
   Attaching this as an **instance profile** (EC2 → instance → Actions →
   Security → Modify IAM role) means the `aws` CLI on the host picks up
   credentials automatically with no key file to leak or rotate — this is
   the standard AWS-recommended pattern for "a script on an EC2 instance
   needs to talk to one S3 bucket", not something invented here, but it
   has **not been walked/verified in this session** (no AWS account
   available).

4. **Install the AWS CLI** on the EC2 host (Ubuntu):
   ```bash
   curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
   sudo apt-get install -y unzip
   unzip awscliv2.zip
   sudo ./aws/install
   aws --version   # confirm it installed
   ```
   With the instance-profile role from step 3 attached, no `aws configure`
   / access-key step is needed — `aws s3 cp` will pick up the role's
   temporary credentials automatically.

5. **Make the script executable and set required env vars:**
   ```bash
   chmod +x /home/ubuntu/bulk-block-deal-analytics/infra/backup/pg_backup_to_s3.sh
   ```
   The script reads `S3_BACKUP_BUCKET` (required) and a handful of optional
   overrides (`POSTGRES_USER`, `POSTGRES_DB`, `BACKUP_RETENTION_DAYS`, etc.
   — see the script's own Configuration section for exact names/defaults).
   Put the required one in a small env file so it isn't inline in the
   crontab in plaintext each time:
   ```bash
   echo 'export S3_BACKUP_BUCKET=s3://bulk-block-deal-analytics-backups-<something-unique>' \
     | sudo tee /etc/profile.d/bulk-block-backup-env.sh
   ```
   (Using `/etc/profile.d` here is just a convenient place to source from
   cron below — no secret value lives in it since auth comes from the IAM
   instance role, not an access key, so this file is not sensitive.)

## Crontab entry

Scheduled **after** the nightly ingestion job (Step 8 of
`infra/runbooks/ec2_provisioning.md`, 16:30 UTC = 22:00 IST) so the
backup captures that night's freshly-ingested data. One hour's buffer is a
judgment call, not a measured ingestion duration (no real timing data
exists yet for a single day's NSE fetch) — revisit this gap once real
ingestion-run durations are visible in the `ingestion_runs` table.

```bash
crontab -e
```

Add:

```cron
# Nightly Postgres backup -> S3, ~1h after ingestion (PRD §13).
# 23:00 IST == 17:30 UTC (IST = UTC+5:30, fixed year-round, no DST in India).
30 17 * * * . /etc/profile.d/bulk-block-backup-env.sh && /home/ubuntu/bulk-block-deal-analytics/infra/backup/pg_backup_to_s3.sh >> /var/log/bulk-block-backup.log 2>&1
```

Create the log file first:

```bash
sudo touch /var/log/bulk-block-backup.log
sudo chown ubuntu:ubuntu /var/log/bulk-block-backup.log
```

## Restore (documented for completeness — not exercised in this session)

```bash
gunzip -c bulk_block_deals_<timestamp>.sql.gz | \
  docker compose exec -T postgres psql -U bulkblock -d bulk_block_deals
```

This assumes an empty/fresh target database (a real disaster-recovery drill
— spinning up a fresh EC2 instance, restoring a real S3 backup into it, and
confirming row counts match — is listed as follow-up verification work, not
completed here; PRD §13's portability goal ("restore `pg_dump` → repoint
DNS") depends on this actually being drilled at least once before it's
trusted).

## Testing this script locally (what was actually verified in this session)

The script depends on `docker compose exec` against a running `postgres`
service and the `aws` CLI — the `aws` CLI is not installed in this build
environment (no AWS account available), so the S3-upload half of this
script was **not** executed end-to-end here. The `pg_dump`-via-`docker
compose exec` half was manually exercised (see the Agent 4 final report for
the pasted output) against the actually-running `postgres` container from
this session's `docker compose up` run, confirming the dump command itself
is correct against the real running schema. The `aws s3 cp` call, the IAM
role, and the bucket lifecycle rule are unverified — flagged, not silently
assumed to work.
