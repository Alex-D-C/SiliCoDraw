#!/bin/sh
# Install SiliCoDraw on a Mac (or Linux) with one line in Terminal:
#
#   curl --proto '=https' --proto-redir '=https' -fsSL https://raw.githubusercontent.com/Alex-D-C/SiliCoDraw/main/install.sh | sh
#
# It downloads SiliCoDraw into your home folder (~/SiliCoDraw), adds a "SiliCoDraw" app on a Mac (find it with
# Command+Space) and starts it. Running the line again just starts the installed copy; your figures are never touched.
# To update later, double-click "Update SiliCoDraw.command" in the SiliCoDraw folder.
#
# Options, as environment variables: SILICODRAW_DIR=<folder> (default ~/SiliCoDraw), SILICODRAW_ZIP_URL=<zip to install>,
# SILICODRAW_NO_START=1 (install and prepare, but do not start).
#
# Everything is inside main(), called on the very last line: if the download of this script is cut off, nothing runs.

main() {
  DEST=${SILICODRAW_DIR:-$HOME/SiliCoDraw}
  URL=${SILICODRAW_ZIP_URL:-https://github.com/Alex-D-C/SiliCoDraw/archive/refs/heads/main.zip}
  # (round 4, C9) the list of program files the updater keeps, updates/installed-files.txt (see update.py: "<sha256>  <path>", sorted), of
  # this fresh install by the updater's own rules (no dot name, no figure at the top, never history/ exports/ assets/ archive/ trash/ updates/,
  # only plain names, no links), so the first update can already remove files that leave SiliCoDraw. No hashing tool: no list (the first update writes it)
  listfiles() {
    if command -v sha256sum >/dev/null 2>&1; then H='sha256sum'; elif command -v shasum >/dev/null 2>&1; then H='shasum -a 256'; else return 1; fi
    printf 'SiliCoDraw installed files 1\n'
    (cd "$1" && find . -type f -print0 | xargs -0 $H) 2>/dev/null | awk '
      length($0) > 68 && substr($0, 65, 4) == "  ./" && substr($0, 1, 64) ~ /^[0-9a-f]+$/ {
        rel = substr($0, 69); low = tolower(rel); top = low; sub(/\/.*/, "", top)
        if (rel ~ "[^-A-Za-z0-9._ +/]" || ("/" rel "/") ~ "//|/[.][.]?/|[. ]/") next
        if (top ~ /^[.]/ || top == "history" || top == "exports" || top == "assets" || top == "archive" || top == "trash" || top == "updates") next
        if (low !~ /\// && low ~ /[.]json$/) next
        print rel "\t" substr($0, 1, 64) }' | LC_ALL=C sort | awk -F '\t' '{ print $2 "  " $1 }'
  }
  stop() { printf '\n'; printf '%s\n' "$@"; printf '\nIf this keeps happening, use the "Download ZIP" steps on https://github.com/Alex-D-C/SiliCoDraw\n'; exit 1; }
  # https only, also for every redirect (GitHub sends the ZIP from codeload.github.com); file:// only for the test hook
  PROTO='=https'
  case "$URL" in https://*) ;; file://*) PROTO='=file' ;; *) stop "SILICODRAW_ZIP_URL must be an https:// or file:// address." ;; esac

  if [ -f "$DEST/serve.py" ] && [ -f "$DEST/start.sh" ] && [ -f "$DEST/figure-editor.html" ]; then
    printf 'SiliCoDraw is already installed in %s, starting it.\n' "$DEST"
    printf '(To update it, double-click "Update SiliCoDraw.command" in that folder.)\n'
  else
    if [ -e "$DEST" ]; then                     # an earlier install that did not finish: keep it, never delete
      old="$DEST-incomplete-$(date +%Y%m%d-%H%M%S)"
      mv "$DEST" "$old" || stop "Could not move the unfinished folder $DEST out of the way."
      printf 'An unfinished earlier install was moved to %s\n' "$old"
    fi
    command -v curl >/dev/null 2>&1 || stop "curl is missing on this computer; it is needed to download SiliCoDraw."
    tmp=$(mktemp -d "${TMPDIR:-/tmp}/silicodraw-install.XXXXXX") || stop "Could not create a temporary folder."
    if [ -n "${SILICODRAW_ZIP_URL:-}" ]; then printf 'Downloading SiliCoDraw from %s (SILICODRAW_ZIP_URL)...\n' "$URL"; else printf 'Downloading SiliCoDraw...\n'; fi
    # at most 512 MB: a release is about 50 MB; a stalled download stops (under 1 KB/s for 60 s, as update.py), a slow line still gets it all
    if ! curl -fsSL --proto "$PROTO" --proto-redir '=https' --max-filesize 536870912 --retry 2 --connect-timeout 30 --speed-limit 1024 --speed-time 60 -o "$tmp/silicodraw.zip" "$URL"; then
      rm -rf "$tmp"; stop "Could not download SiliCoDraw (see the message above)." "Check your internet connection and paste the line again."
    fi
    if command -v unzip >/dev/null 2>&1; then unzip -q "$tmp/silicodraw.zip" -d "$tmp/x"
    elif command -v ditto >/dev/null 2>&1; then ditto -x -k "$tmp/silicodraw.zip" "$tmp/x"
    else python3 -m zipfile -e "$tmp/silicodraw.zip" "$tmp/x"; fi
    src=$(find "$tmp/x" -mindepth 1 -maxdepth 1 -type d | head -n 1)
    if [ -z "$src" ] || [ ! -f "$src/figure-editor.html" ] || [ ! -f "$src/serve.py" ] || [ ! -f "$src/start.sh" ]; then
      rm -rf "$tmp"; stop "The download was incomplete. Paste the line again."
    fi
    mkdir -p "$(dirname "$DEST")" && mv "$src" "$DEST" || { rm -rf "$tmp"; stop "Could not create $DEST."; }
    if listfiles "$DEST" > "$tmp/installed-files.txt" && mkdir -p "$DEST/updates"; then mv "$tmp/installed-files.txt" "$DEST/updates/installed-files.txt"; fi
    rm -rf "$tmp"
    printf 'Installed in %s\n' "$DEST"
  fi

  if [ "${SILICODRAW_NO_START:-0}" = 1 ]; then sh "$DEST/start.sh" --setup-only; return; fi
  # this script arrives through a pipe, so questions and Ctrl+C must use the keyboard (/dev/tty), not the pipe
  if (: </dev/tty) 2>/dev/null; then sh "$DEST/start.sh" </dev/tty; else sh "$DEST/start.sh"; fi
}

main "$@"
