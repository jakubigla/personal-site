# Runbook: applying a merged infrastructure change

A change under `infra/` that is merged to main does not reach the live site by itself: CI holds no
infrastructure credential and never applies (ADR-0010). Until you apply it by hand, live drifts
from main, which is how the 2020 CV path answered 403 after its redirect was merged. A ticket that
carries an infrastructure change is done only once this runbook has run and its live check passed
(NFR-037).

You need the same AWS credentials as the first apply (`hosting-first-apply.md`), Terraform 1.10 or
newer, and a checkout of main at the merged commit.

## 1. Plan

```bash
git switch main && git pull --ff-only
cd infra/environments/prod
terraform init
terraform plan -out=infra-change.tfplan
```

Read the plan. It should hold only what the merged change describes. Stop if it would replace the
distribution or the bucket, or touch the apex or www records when the change did not ask for it.

## 2. Apply

```bash
terraform apply infra-change.tfplan
```

## 3. Check the edge function is live

The router is a CloudFront Function. It has a DEVELOPMENT stage and a LIVE stage, and the
distribution serves LIVE only. The module sets `publish = true`, so the apply publishes a changed
function to LIVE. Check it did: the two stages must hold the same code. A function that changed
only in DEVELOPMENT counts as not applied.

```bash
fn="$(terraform output -raw site_bucket)-router"
aws cloudfront get-function --name "$fn" --stage DEVELOPMENT /tmp/router-dev.js >/dev/null
aws cloudfront get-function --name "$fn" --stage LIVE /tmp/router-live.js >/dev/null
diff /tmp/router-dev.js /tmp/router-live.js && echo "router: LIVE matches DEVELOPMENT"
```

If they differ, publish it and run the diff again:

```bash
etag="$(aws cloudfront describe-function --name "$fn" --stage DEVELOPMENT --query ETag --output text)"
aws cloudfront publish-function --name "$fn" --if-match "$etag"
```

## 4. Plan again: no changes

```bash
terraform plan -detailed-exitcode
```

Exit 0 ("No changes") means live matches main. Exit 2 means something is still pending: read it,
apply it, and plan again. Do not go on until the plan is clean.

## 5. Re-stamp hashed assets kept from earlier releases (once)

Do this the first time you follow this runbook, then never again. A deploy sets the immutable
Cache-Control header only on the files it uploads, so hashed assets kept from releases before that
header was set can still carry an older one. The script copies each `_astro/` object onto itself
with the header replaced and its Content-Type kept. The deploy role cannot read objects, so this
runs with your own credentials:

```bash
scripts/restamp-hashed-assets.sh "$(terraform -chdir=infra/environments/prod output -raw site_bucket)"
```

Run it from the repository root. It prints how many objects it changed. A second run prints 0.

CloudFront keeps serving its edge copies with the old header for up to 24 h, so invalidate them
before the live check (attended, with your own credentials), and wait for it to reach `Completed`:

```bash
aws cloudfront create-invalidation --distribution-id "$(terraform -chdir=infra/environments/prod output -raw distribution_id)" --paths '/_astro/*'
aws cloudfront wait invalidation-completed --distribution-id <same id> --id <invalidation id printed above>
```

## 6. Run the live check

From the repository root:

```bash
mise run live:check
```

It is the same script the deploy job runs after every deploy. It makes plain unauthenticated
requests only: the retired CV paths answer 301 to `https://jacops.pl/cv.pdf` on the apex and on
www, `/cv.pdf` answers 200, www reaches the apex in one hop, the home page revalidates within five
minutes, and every hashed asset the home page references is cached immutably. A failure exits 1
and names the URL and what it answered. CloudFront may serve the old answer for a few minutes after
an apply, so on a redirect or header failure, wait five minutes and run it again before you
investigate.

The ticket is done once step 4 is clean and this check passes.
