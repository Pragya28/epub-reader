#!/usr/bin/env bash
# Creates the Backblaze B2 bucket that holds sync archives, and a key limited to
# it. See docs/infra-migration/blob-storage.md.
#
# Sign in first with `b2 account authorize` (your master key), then:
#   scripts/setup-b2.sh <bucket-name> <app-origin>
#   scripts/setup-b2.sh my-librune https://my-librune.vercel.app
set -euo pipefail

if [ $# -ne 2 ]; then
  echo "usage: $0 <bucket-name> <app-origin, such as https://example.com>" >&2
  exit 1
fi
bucket=$1
origin=${2%/}

# cors.json names this project's own site; swap in yours.
cors=$(sed "s#https://librune.vercel.app#$origin#" \
  "$(dirname "$0")/../docs/infra-migration/cors.json")

# Read first, so a missing sign-in stops the script before it creates anything.
# The output also holds the signed-in key, so only the endpoint is kept.
account=$(b2 account get)
endpoint=$(node -pe \
  'JSON.parse(require("fs").readFileSync(0)).s3endpoint.replace("https://", "")' \
  <<<"$account")

# Private, encrypted at rest, and only the last version of each archive: every
# sync overwrites it, and deleting an account must not leave old copies behind.
b2 bucket create \
  --cors-rules "$cors" \
  --lifecycle-rule '{"daysFromHidingToDeleting": 1, "fileNamePrefix": ""}' \
  --default-server-side-encryption SSE-B2 \
  "$bucket" allPrivate >/dev/null

# Upload, download and HEAD, and delete. Nothing that can change the bucket.
key=$(b2 key create --bucket "$bucket" "$bucket" readFiles,writeFiles,deleteFiles)
read -r key_id secret <<<"$key"

echo "Bucket $bucket is ready. Set these where the functions run."
echo "The secret is not shown again."
echo
echo "BLOB_ENDPOINT=$endpoint"
echo "BLOB_BUCKET=$bucket"
echo "BLOB_KEY_ID=$key_id"
echo "BLOB_SECRET=$secret"
