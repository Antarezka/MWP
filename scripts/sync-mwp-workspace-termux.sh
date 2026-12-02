#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail

ROOT="${MWP_PARENT:-$HOME}"
OLD_DIR="$ROOT/MWP"
ARCHIVE_DIR="$ROOT/mwp-local"
FRESH_DIR="$ROOT/MWP"
REPOSITORY="https://github.com/Antarezka/MWP.git"
BRANCH="audio/web-audio-migration"

if ! command -v git >/dev/null 2>&1; then
  printf 'Git is not installed. Install it in Termux first with: pkg install git\n' >&2
  exit 1
fi

if [[ -d "$OLD_DIR" ]]; then
  if [[ -e "$ARCHIVE_DIR" ]]; then
    printf 'Refusing to overwrite existing archive: %s\n' "$ARCHIVE_DIR" >&2
    printf 'Nothing was changed. Rename or move that archive yourself, then rerun.\n' >&2
    exit 1
  fi

  printf 'Preserving the existing local folder:\n  %s\n-> %s\n' "$OLD_DIR" "$ARCHIVE_DIR"
  mv -- "$OLD_DIR" "$ARCHIVE_DIR"
elif [[ -e "$OLD_DIR" ]]; then
  printf 'The path exists but is not a directory: %s\n' "$OLD_DIR" >&2
  exit 1
fi

if [[ -e "$FRESH_DIR" ]]; then
  printf 'Refusing to clone over an existing target: %s\n' "$FRESH_DIR" >&2
  printf 'The old folder is preserved as %s if it was just renamed.\n' "$ARCHIVE_DIR" >&2
  exit 1
fi

printf 'Cloning canonical GitHub branch %s into %s\n' "$BRANCH" "$FRESH_DIR"
git clone --single-branch --branch "$BRANCH" "$REPOSITORY" "$FRESH_DIR"

cd "$FRESH_DIR"
printf '\nWorkspace ready. Verify the checkout:\n'
git status -sb
printf 'HEAD: '
git rev-parse --short HEAD
printf 'Remote: '
git remote get-url origin
printf '\nOld local copy (preserved, not active): %s\n' "$ARCHIVE_DIR"
printf 'Active workspace: %s\n' "$FRESH_DIR"
