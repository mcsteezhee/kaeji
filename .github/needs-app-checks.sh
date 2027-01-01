#!/bin/bash
# Prints false when only notes changed since the commit given (.md files at the top of the project, and docs/), true otherwise.
# When in doubt it prints true, so the screen tests and the Android build run. A moved file counts as both its old and new place.
base=$1
files=$(git diff --name-only --no-renames "$base" HEAD --) || { echo true; exit 0; }
[ -n "$base" ] && [ -n "$files" ] || { echo true; exit 0; }
if grep -qvE '^([^/]+\.md|docs/.+)$' <<< "$files"; then echo true; else echo false; fi
