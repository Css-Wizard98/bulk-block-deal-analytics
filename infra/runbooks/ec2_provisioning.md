# EC2 Provisioning Runbook

**Owner:** Agent 4 (Infrastructure) — Phase 1
**Implements:** PRD §9 (System Architecture: "both the Node API and
self-hosted Postgres run in Docker containers on a single AWS EC2
instance") and §13 (Infrastructure & Cost).

**Status of this runbook as written:** drafted but **not walked step-by-step
against a real AWS account** — no AWS credentials or `aws` CLI were
available in this build environment (checked: `aws --version` → command not
found; no `AWS_*` env vars set). Per the Execution Plan §5/Agent 4
requirement, this is stated plainly rather than fabricating a walkthrough.
Every AWS Console step below is written from the current AWS EC2 launch
wizard's known structure, but **has not been executed or screenshotted in
this session** — treat step numbering/exact field labels as "best effort,
needs a first real walkthrough" rather than verified fact, per Rule R6. The
part of this runbook that *was* actually run and verified in this session is
everything from Step 6 onward run *locally* against the repo's real
`docker-compose.yml` (see the Agent 4 final report for pasted output) —
those commands are identical whether run on a real EC2 host or locally, so
that portion is verified; only the AWS-console-specific steps (1-5, 11) are
unverified.

---

## Prerequisites

- An AWS account with the "$100–200 new-account credit" mentioned in PRD
  §13. (Not verified in this session — take the credit's existence/amount
  from your own AWS account dashboard, not from this document.)
- An SSH keypair you control (or one generated during instance launch).
- This repo's Git remote URL, and either a Personal Access Token (private
  repo) or nothing extra (if the repo is public) for the `git clone` step.

---

## Step 1 — Launch the EC2 instance (AWS Console)

1. AWS Console → **EC2** → **Launch instance**.
2. **Name:** `bulk-block-deal-analytics` (or similar).
3. **AMI:** Ubuntu Server 24.04 LTS (or the latest Ubuntu LTS available) —
   64-bit (x86). Chosen for the widest first-party Docker install
   documentation; Amazon Linux 2023 is a reasonable alternative but its
   Docker install steps differ from Step 3 below.
4. **Instance type:** `t3.micro` per PRD §13 ("Single EC2 instance
   (t3.micro-class)"). This is within the AWS free-tier instance-type list
   at time of writing, but **verify against your own account's free-tier
   eligibility banner in the console** — free-tier instance-type
   eligibility has changed over time and this document is not a live
   source of truth for it (Rule R6: flagging, not asserting).
5. **Key pair:** create new or select existing; download the `.pem` if
   new. You'll need this to SSH in.
6. **Network settings / Security group:** create a new security group with:
   - SSH (22) — restrict the source to **your own current IP**, not
     `0.0.0.0/0`. (`0.0.0.0/0` is the wizard's default suggestion; change
     it.)
   - Custom TCP 3000 (API) and 5173 (frontend) — per PRD §14's own risk
     framing this is a single-user personal tool with no auth in v1, so
     also restrict these to your own IP rather than the world, unless/
     until PRD §15's deferred auth question is resolved.
   - **Do NOT open 5432 (Postgres)** to any external source — the
     finalized `docker-compose.yml` already binds Postgres to
     `127.0.0.1:5432` on the host, so it isn't reachable externally even
     if you SSH-tunnel; there's no reason to add a security-group rule
     for it at all.
7. **Storage:** the free-tier default (8 GiB gp3) is thin for 10 years of
   deal data + Docker images + Postgres growth over time. Bump to **20-30
   GiB gp3** at launch — resizing later is possible but is an extra step
   this runbook doesn't cover; sizing correctly at launch avoids it.
8. **Launch instance.**

## Step 2 — Note the instance's public IP / DNS

From the EC2 console, copy the instance's **Public IPv4 address** (or
allocate + associate an Elastic IP if you want it to survive a
stop/start — a plain public IP changes on every stop/start, which breaks
any bookmarked URL and the security-group "my IP" rule if your own IP also
changed).

## Step 3 — SSH in and install Docker

```bash
ssh -i /path/to/your-key.pem ubuntu@<PUBLIC_IP>
```

Then, on the instance:

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg

# Add Docker's official apt repo (per Docker's own Ubuntu install docs)
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update

sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

# Let the ubuntu user run docker without sudo
sudo usermod -aG docker ubuntu
# Log out and back in (or `newgrp docker`) for the group change to take effect
```

Verify:

```bash
docker --version
docker compose version
```

**FLAGGED / unverified:** the exact apt-repo-add incantation above is
Docker's documented Ubuntu install method as of this document's authoring
— it was not run against a real Ubuntu 24.04 EC2 instance in this session
(no AWS account available). Re-run and confirm the first time this runbook
is actually walked on real hardware; if `apt-get install docker-ce` fails
because the codename isn't yet in Docker's repo (common right after a new
Ubuntu LTS release), fall back to Docker's official convenience script:
`curl -fsSL https://get.docker.com | sudo sh`.

## Step 4 — Set up a swapfile (PRD §14 risk: 1GB-RAM instance)

PRD §14 explicitly flags "Single EC2 instance (1GB RAM class) runs both API
and Postgres" as a risk, mitigated in part by "swapfile as insurance". A
`t3.micro` has 1 GiB RAM.

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h   # confirm swap is active
```

## Step 5 — Clone the repo

```bash
sudo apt-get install -y git
cd /home/ubuntu
git clone <YOUR_REPO_URL> bulk-block-deal-analytics
cd bulk-block-deal-analytics
```

(If the repo is private, use a PAT in the URL or set up a deploy key first
— not detailed here since it depends on which Git host you're using.)

## Step 6 — Apply the DB migration and bring the stack up

```bash
cd /home/ubuntu/bulk-block-deal-analytics
docker compose up -d postgres
# Wait for the healthcheck to pass:
docker compose ps
# Apply the locked schema (infra/db/migrations/0001_init.sql):
docker compose exec -T postgres psql -U bulkblock -d bulk_block_deals -f - < infra/db/migrations/0001_init.sql
# Bring up the rest of the stack:
docker compose up -d
docker compose ps
```

**This step (`docker compose up`, healthchecks, migration apply) IS the
part of this runbook that was actually run and verified in this session —
see the Agent 4 final report for the real pasted output.** It was run
locally against this repo's real `docker-compose.yml`, not on an EC2
instance (none was available), but the commands themselves are
host-agnostic — running them on a real EC2 Ubuntu host should reproduce the
same result. The one thing genuinely EC2-specific here (as opposed to any
Docker host) is nothing in this step; it's identical either way.

## Step 7 — Confirm the app is reachable

From your own machine:

```bash
curl http://<PUBLIC_IP>:3000/health
```

Expect `{"status":"ok"}` (Track B's placeholder `/health` route — Agent 2's
real endpoints layer on top of this same running container once deployed).

Open `http://<PUBLIC_IP>:5173` in a browser for the frontend placeholder.

## Step 8 — Set the nightly ingestion crontab (PRD §2 G2: ~10pm IST)

The EC2 instance's system clock/timezone is left on the AWS default (UTC)
— this is deliberate (see the reasoning in `docker-compose.yml`'s top
comment): UTC is the standard sysadmin convention for a headless server,
and India has no DST, so the UTC-offset math below is a fixed, one-time
conversion rather than something that drifts across the year.

**IST = UTC + 5:30.** So 22:00 IST = **16:30 UTC**.

```bash
crontab -e
```

Add:

```cron
# Daily NSE bulk/block deal ingestion, ~10pm IST (PRD §2 G2).
# 22:00 IST == 16:30 UTC (IST = UTC+5:30; no DST in India, so this offset
# is fixed year-round — no seasonal adjustment needed).
30 16 * * * cd /home/ubuntu/bulk-block-deal-analytics && /usr/bin/docker compose run --rm ingestion >> /var/log/bulk-block-ingestion.log 2>&1
```

Create the log file with appropriate ownership first so cron's non-interactive
shell can write to it:

```bash
sudo touch /var/log/bulk-block-ingestion.log
sudo chown ubuntu:ubuntu /var/log/bulk-block-ingestion.log
```

**Confirm `/usr/bin/docker` is the real path** on the instance (cron's
`PATH` is minimal, so the absolute path matters):

```bash
which docker
```

If it differs from `/usr/bin/docker`, use the real path in the crontab line
instead.

**Dependency flagged, not silently assumed:** this line runs
`docker compose run --rm ingestion` with no command override, which
executes the ingestion image's default `CMD`. As of Phase 0, that `CMD` is
still Track B's placeholder (prints a version string, does no real
ingestion). This crontab entry is only functionally correct once Agent 1
(ingestion, Phase 1, built in a parallel worktree) replaces that `CMD` with
the real daily-fetch entrypoint. See `docker-compose.yml`'s top comment for
the same flag — this is a genuine Phase 2 integration dependency between
Agent 1's and Agent 4's work, not something invented or guessed around
here.

## Step 9 — Set the nightly backup crontab

See `infra/backup/README.md` for the backup script itself and its own
crontab entry (scheduled ~1 hour after ingestion, so it captures that
night's freshly-ingested data — 23:00 IST == 17:30 UTC).

## Step 10 — (Optional but recommended) Elastic IP

If you didn't already allocate one in Step 2, consider doing so now so the
public IP survives instance stop/start. An Elastic IP is free while
associated with a running instance; AWS charges a small hourly rate only
if it's allocated but *not* attached to a running instance — don't leave
one dangling unattached.

## Step 11 — Cost sanity check

Per PRD §13: expect **≈$9-10/month** (EC2 t3.micro + EBS) once the
account's free credit/free-tier window ends. Set a **AWS Budgets** alert
(Console → Billing → Budgets) at a low threshold (e.g. $5) as an early
warning if something unexpected (e.g. a forgotten Elastic IP, or an
oversized EBS volume from Step 1) is costing more than planned. **Not set
up or verified in this session** (no AWS account available) — flagged as a
step to actually perform on first real walkthrough.

---

## Deviations log (fill in on first real walkthrough)

Per Execution Plan §5's anti-hallucination check: "the runbook must be
executed literally, step by step, by someone other than the agent who
wrote it — any place where a real step deviates from the written
instructions gets logged as a runbook bug, not silently worked around."

This runbook has **not yet had that walkthrough** (no AWS account was
available to this agent). When it is walked for real, log deviations here:

| Step | What the runbook said | What actually happened | Fix needed |
|---|---|---|---|
| _(none yet — first real walkthrough pending)_ | | | |
