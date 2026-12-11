#!/usr/bin/env bash
# Tell Ed that a data update failed or has not gone live: an issue assigned to him, which
# GitHub emails to him. An open issue with the same title gets a comment instead of a copy.
#   .github/scripts/alert.sh "<title>" <file with the body>
# Needs GH_TOKEN with issues: write, and GITHUB_REPOSITORY (set in every Actions run).
set -u
# Titles start "DATA NOT LIVE:" so they stand apart from routine GitHub run emails.
TITLE="DATA NOT LIVE: $1"
BODY_FILE="$2"
OWNER="edredcook"
{ cat "$BODY_FILE"; echo; echo "@$OWNER"; } > alert-body.md
gh label create data-alert --color B60205 --description "A data update failed or is not live" \
  --repo "$GITHUB_REPOSITORY" 2>/dev/null || true
N=$(gh issue list --repo "$GITHUB_REPOSITORY" --state open --label data-alert --limit 100 \
      --json number,title --jq ".[] | select(.title == \"$TITLE\") | .number" | head -1)
if [ -n "$N" ]; then
  gh issue comment "$N" --repo "$GITHUB_REPOSITORY" --body-file alert-body.md
else
  gh issue create --repo "$GITHUB_REPOSITORY" --title "$TITLE" --body-file alert-body.md \
    --assignee "$OWNER" --label data-alert \
    || gh issue create --repo "$GITHUB_REPOSITORY" --title "$TITLE" --body-file alert-body.md
fi
