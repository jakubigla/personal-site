#!/usr/bin/env bash
# One-time, attended: give every hashed asset in the site bucket the immutable Cache-Control header.
# A sync sets the header only on the objects it uploads, so assets kept from earlier releases may lack
# it. Each is copied onto itself with its metadata replaced, and its content type is read first and
# set again: a replacing copy drops it, and without it nosniff stops browsers loading the file.
#
# The deploy role cannot read objects, and gains no permission for this (it may only write, prune
# and invalidate), so run it with your own credentials after reviewing the bucket name:
#   scripts/restamp-hashed-assets.sh <bucket>
set -euo pipefail

bucket="${1:?usage: restamp-hashed-assets.sh <bucket>}"
immutable="public, max-age=31536000, immutable"
changed=0

keys="$(aws s3api list-objects-v2 --bucket "$bucket" --prefix _astro/ --query 'Contents[].Key' --output text | tr '\t' '\n')"
[ "$keys" != "None" ] || keys=""

while IFS= read -r key; do
  [ -n "$key" ] || continue
  IFS=$'\t' read -r type encoding disposition language cache < <(
    aws s3api head-object --bucket "$bucket" --key "$key" \
      --query '[ContentType,ContentEncoding,ContentDisposition,ContentLanguage,CacheControl]' --output text
  )
  [ "$cache" != "$immutable" ] || continue
  args=(--bucket "$bucket" --key "$key" --copy-source "$bucket/$key" --metadata-directive REPLACE --cache-control "$immutable" --content-type "$type")
  [ "$encoding" = "None" ] || args+=(--content-encoding "$encoding")
  [ "$disposition" = "None" ] || args+=(--content-disposition "$disposition")
  [ "$language" = "None" ] || args+=(--content-language "$language")
  aws s3api copy-object "${args[@]}" >/dev/null
  changed=$((changed + 1))
done <<<"$keys"

echo "re-stamped $changed hashed assets in s3://$bucket"
