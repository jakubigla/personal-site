#!/usr/bin/env bash
# Behaviour test for restamp-hashed-assets.sh against a local S3 stand-in (moto, pinned): a hashed
# asset uploaded before the immutable header was set gets it, keeps its content type, and nothing
# outside _astro/ is touched.
set -u
here="$(cd "$(dirname "$0")" && pwd)"
script="$here/restamp-hashed-assets.sh"
fails=0
work="$(mktemp -d)"
moto_pid=""
cleanup() { [ -z "$moto_pid" ] || kill "$moto_pid" 2>/dev/null; rm -rf "$work"; }
trap cleanup EXIT

expect() { # name, status (0 = holds)
  if [ "$2" = 0 ]; then echo "ok   $1"; else echo "FAIL $1"; fails=$((fails + 1)); fi
}

for tool in aws uvx python3; do
  command -v "$tool" >/dev/null 2>&1 || { echo "FAIL $tool not found: the re-stamp cannot be tested"; exit 1; }
done

port="$(python3 -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')"
uvx --from 'moto[server]==5.2.6' moto_server -H 127.0.0.1 -p "$port" >"$work/moto.log" 2>&1 &
moto_pid=$!
up=1
for _ in $(seq 1 90); do
  if curl -s "http://127.0.0.1:$port" >/dev/null 2>&1; then up=0; break; fi
  sleep 1
done
expect "the S3 stand-in starts" $up
[ "$up" = 0 ] || { cat "$work/moto.log"; exit 1; }

# Fake credentials and the stand-in endpoint only for this test: nothing here reaches AWS.
export AWS_ENDPOINT_URL="http://127.0.0.1:$port" AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_DEFAULT_REGION=eu-central-1
unset AWS_PROFILE
export AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null
bucket=site-test-bucket
immutable="public, max-age=31536000, immutable"
aws s3 mb "s3://$bucket" >/dev/null 2>&1; expect "the test bucket is created" $?

put() { # key, content type, cache control
  echo "body of $1" >"$work/body"
  aws s3api put-object --bucket "$bucket" --key "$1" --body "$work/body" --content-type "$2" ${3:+--cache-control "$3"} >/dev/null 2>&1
}
head_object() { aws s3api head-object --bucket "$bucket" --key "$1" --query "$2" --output text 2>/dev/null; }

put _astro/old.AAA111.js text/javascript "public, max-age=60"
put _astro/older.BBB222.css text/css ""
put _astro/new.CCC333.js text/javascript "$immutable"
put _astro/deep/font.DDD444.woff2 font/woff2 ""
put index.html text/html "public, max-age=300"

"$script" "$bucket" >"$work/out" 2>&1; expect "the re-stamp runs" $?
for key in _astro/old.AAA111.js _astro/older.BBB222.css _astro/new.CCC333.js _astro/deep/font.DDD444.woff2; do
  [ "$(head_object "$key" CacheControl)" = "$immutable" ]; expect "$key carries the immutable header" $?
done
[ "$(head_object _astro/old.AAA111.js ContentType)" = "text/javascript" ]; expect "a script keeps its content type" $?
[ "$(head_object _astro/older.BBB222.css ContentType)" = "text/css" ]; expect "a stylesheet keeps its content type" $?
[ "$(head_object _astro/deep/font.DDD444.woff2 ContentType)" = "font/woff2" ]; expect "a font under a subfolder keeps its content type" $?
[ "$(head_object index.html CacheControl)" = "public, max-age=300" ]; expect "a page outside _astro/ is left alone" $?
[ "$(aws s3 cp "s3://$bucket/_astro/old.AAA111.js" - 2>/dev/null)" = "body of _astro/old.AAA111.js" ]; expect "the content is unchanged" $?
grep -q "re-stamped 3" "$work/out"; expect "it reports the three it changed" $?
"$script" "$bucket" >"$work/out2" 2>&1; grep -q "re-stamped 0" "$work/out2"; expect "a second run changes nothing" $?
"$script" >/dev/null 2>&1; [ $? -ne 0 ]; expect "no bucket is a usage error" $?

exit "$fails"
