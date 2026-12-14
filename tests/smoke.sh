#!/bin/sh
# Smoke test for macOS / Linux, run by .github/workflows/test.yml on every push (and by hand: sh tests/smoke.sh).
# It checks what a new user depends on: the installer, the first-start setup, the server (page, save, history,
# file list, refusal of writes from other websites) and the updater's dry run. Exit code 0 = everything passed.
# Its servers keep their figures in folders of their own in a temporary folder (never this folder's figures, history,
# assets or exports), removed at the end.
#
#   SILICODRAW_TEST_ZIP=<url or file://...>   install from this ZIP instead of GitHub (for testing before upload)
#   SILICODRAW_TEST_ONLINE=0                  skip the steps that need the internet (installer download, updater check, the CDN copies of lib/)
set -u
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PORT=8799
NM="zz-smoke-$$"   # the run's id: its figure's name
FAIL=0
TMP=$(mktemp -d 2>/dev/null || mktemp -d -t silicodraw)
# (2026-11-20) a figures folder of the run's own, removed with $TMP at the end (also on failure), as browser.sh has: the checks never write
# into this folder's figures, history, assets or exports (they did with --data set to this folder). The program files still come from $ROOT
DATA="$TMP/data-$NM"
mkdir -p "$DATA/assets" "$DATA/exports"   # an empty figures folder, as a new installation has
# (security round 3) a home of the run's own: its servers keep this user's server id in ~/.config/SiliCoDraw/server-id, which a run wrote into the real home
HOME="$TMP/home"; XDG_CONFIG_HOME="$TMP/home/.config"; export HOME XDG_CONFIG_HOME; mkdir -p "$HOME"
SRV=''

ok()   { printf '  ok    %s\n' "$1"; }
bad()  { printf '  FAIL  %s\n' "$1"; FAIL=1; }
cleanup() { [ -n "$SRV" ] && kill "$SRV" 2>/dev/null; rm -rf "$TMP"; }
# (2026-12-04) nothing here may wait for good: on GitHub's macOS runner this script ran for 90+ minutes (Linux: 80 s). Every curl gets a time limit
# (one given on the line comes later and wins), and a server start that must END by itself (a refusal) runs through bounded (macOS has no timeout(1);
# 150 s: a start there took about 70 s, so a refusal comes late but must still be told from a server that started)
curl() { command curl --connect-timeout 10 --max-time 120 "$@"; }
# bounded <seconds> <command...>: runs it, stops it after <seconds>; its exit code, or 124 when it was still running (a server that started)
bounded() { _bs=$1; shift; "$@" & _bp=$!; _bi=0; while kill -0 $_bp 2>/dev/null && [ $_bi -lt $((_bs * 4)) ]; do sleep 0.25; _bi=$((_bi + 1)); done
  if kill -0 $_bp 2>/dev/null; then kill $_bp 2>/dev/null; wait $_bp 2>/dev/null; return 124; fi; wait $_bp; }
# listening <addr> <port>: waits (at most 15 s) until something listens there: a program started to hold a port must hold it before the server
# under test starts (a fixed half second was not enough on GitHub's macOS runner, where a server start took about 70 s)
listening() { _li=0; until "$PY" -c 'import socket, sys; socket.create_connection((sys.argv[1], int(sys.argv[2])), timeout=2).close()' "$1" "$2" 2>/dev/null; do _li=$((_li + 1)); [ $_li -gt 60 ] && return 1; sleep 0.25; done; }
trap cleanup EXIT INT TERM

echo "SiliCoDraw smoke test ($(uname -s) $(uname -r)), folder: $ROOT"
echo "  figures: $DATA (removed at the end)"
PY=$(command -v python3 || true)
[ -n "$PY" ] || { echo "python3 not found"; exit 1; }
"$PY" --version

# 1. shell syntax of every script a user runs
for f in "$ROOT"/*.sh "$ROOT"/*.command; do
  [ -f "$f" ] || continue
  if sh -n "$f"; then ok "syntax $(basename "$f")"; else bad "syntax $(basename "$f")"; fi
  if grep -q "$(printf '\r')" "$f"; then bad "$(basename "$f") has Windows line endings"; fi
done
# (2026-11-20) compiled in memory: py_compile wrote __pycache__/ into this folder
"$PY" -c 'import sys
for f in sys.argv[1:]: compile(open(f, encoding="utf-8").read(), f, "exec")' "$ROOT/serve.py" "$ROOT/update.py" && ok "python syntax serve.py update.py" || bad "python syntax"

# 2. first-start setup (permissions, quarantine flag, macOS app shortcut) without starting the server
chmod -x "$ROOT"/*.command "$ROOT"/*.sh 2>/dev/null   # as after a GitHub "Download ZIP" of web-uploaded files
if HOME="$TMP/home" sh "$ROOT/start.sh" --setup-only; then ok "start.sh --setup-only"; else bad "start.sh --setup-only"; fi
for f in "$ROOT"/*.command; do [ -x "$f" ] && ok "executable $(basename "$f")" || bad "not executable $(basename "$f")"; done
if [ "$(uname -s)" = Darwin ]; then
  APP="$TMP/home/Applications/SiliCoDraw.app"
  [ -d "$APP" ] && ok "app shortcut created" || bad "app shortcut missing: $APP"
  [ -x "$APP/Contents/MacOS/applet" ] && ok "app shortcut has an executable" || bad "app shortcut not runnable"
else
  # Linux: on a desktop session start.sh adds SiliCoDraw to the applications menu (a .desktop file naming this folder's start.sh and icon)
  if HOME="$TMP/home" XDG_DATA_HOME="$TMP/home/.local/share" DISPLAY=:0 sh "$ROOT/start.sh" --setup-only; then
    DE="$TMP/home/.local/share/applications/SiliCoDraw.desktop"
    if [ -f "$DE" ] && grep -q '^Exec=sh ".*/start.sh"$' "$DE" && grep -q '^Icon=.*/brand/icon-256.png$' "$DE"; then ok "applications-menu entry (SiliCoDraw.desktop)"; else bad "applications-menu entry missing or wrong: $(cat "$DE" 2>/dev/null)"; fi
  else bad "start.sh --setup-only on a desktop"; fi
fi

# 3. the server (free ports: never a SiliCoDraw you are using)
free_port() { "$PY" -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()'; }
PORT=$(free_port)
"$PY" "$ROOT/serve.py" --no-browser --port $PORT --data "$DATA" >"$TMP/server.log" 2>&1 &
SRV=$!
i=0; until curl -fs "http://localhost:$PORT/api/files" >/dev/null 2>&1; do i=$((i+1)); [ $i -gt 40 ] && break; sleep 0.25; done
if curl -fs "http://localhost:$PORT/" | grep -q '<title>SiliCoDraw</title>'; then ok "editor page served"; else bad "editor page not served"; cat "$TMP/server.log"; fi
FIG='{"version":4,"w":400,"h":300,"bg":"#ffffff","objects":[{"id":"t","type":"text","x":20,"y":40,"text":"smoke"}]}'
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST --data "$FIG" "http://localhost:$PORT/$NM.json")
[ "$code" = 204 ] && ok "save a figure" || bad "save a figure (HTTP $code)"
curl -fs "http://localhost:$PORT/$NM.json" | grep -q '"smoke"' && ok "read it back" || bad "read it back"
TAG=$(curl -fsI "http://localhost:$PORT/$NM.json" | tr -d '\r' | sed -n 's/^[Ee][Tt][Aa][Gg]: *//p')
code=$(curl -s -o /dev/null -w '%{http_code}' -H "If-None-Match: $TAG" "http://localhost:$PORT/$NM.json")
[ -n "$TAG" ] && [ "$code" = 304 ] && ok "unchanged figure: 304" || bad "unchanged figure with If-None-Match (HTTP $code)"
curl -s -o /dev/null -X POST --data "$FIG" "http://localhost:$PORT/$NM.json"
ls "$DATA/history/$NM/"*.json >/dev/null 2>&1 && ok "history snapshot" || bad "no history snapshot"
# (round corrupt) a save that says it goes over a text the editor could not read (?keep=unreadable): that text is kept, though the last snapshot is seconds old; another word keeps nothing extra
printf '{"version":4,"objects":[{"id":"cut' >"$DATA/$NM.json"
curl -s -o /dev/null -X POST --data "$FIG" "http://localhost:$PORT/$NM.json?keep=unreadable"
curl -s -o /dev/null -X POST --data "$FIG" "http://localhost:$PORT/$NM.json?keep=whatever"
K1=$(ls "$DATA/history/$NM/" | grep -c -- '-unreadable\.json$'); K2=$(ls "$DATA/history/$NM/" | grep -c -- 'whatever')
[ "$K1" = 1 ] && [ "$K2" = 0 ] && grep -q '"id":"cut$' "$DATA/history/$NM/"*-unreadable.json && ok "a text that could not be read is kept in the history before a save goes over it" || bad "keep=unreadable: $K1 kept, $K2 other"
curl -fs "http://localhost:$PORT/api/files" | grep -q "$NM.json" && ok "file list" || bad "file list"
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Origin: https://evil.example' --data "$FIG" "http://localhost:$PORT/$NM-evil.json")
[ "$code" = 403 ] && ok "refuses writes from other websites" || bad "accepted a cross-site write (HTTP $code)"
# writes only from the editor's own origin (scheme, name and this port); a tool without Origin as before (the saves above); a foreign Host never
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "Origin: http://localhost:$PORT" -H 'Sec-Fetch-Site: same-origin' --data "$FIG" "http://localhost:$PORT/$NM.json")
[ "$code" = 204 ] && ok "accepts writes from the editor's own page (same port)" || bad "refused a write from its own page (HTTP $code)"
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "Origin: http://localhost:$((PORT + 1))" --data "$FIG" "http://localhost:$PORT/$NM-evil.json")
[ "$code" = 403 ] && ok "refuses writes from another port of this computer" || bad "accepted a write from another localhost port (HTTP $code)"
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Origin: http://127.0.0.1:1234' "http://localhost:$PORT/api/move?file=$NM.json&from=&to=trash")
[ "$code" = 403 ] && ok "refuses moving a figure from another local page" || bad "moved a figure for another local page (HTTP $code)"
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Sec-Fetch-Site: same-site' --data "$FIG" "http://localhost:$PORT/$NM-evil.json")
[ "$code" = 403 ] && ok "refuses a browser write marked same-site (another port)" || bad "accepted a same-site write (HTTP $code)"
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "Origin: http://localhost:$((PORT + 1))" "http://localhost:$PORT/api/quit")
if [ "$code" = 403 ] && curl -fs -o /dev/null "http://localhost:$PORT/api/storage?brief=1"; then ok "another local page cannot quit it"; else bad "quit from another local page (HTTP $code)"; fi
code=$(curl -s -o /dev/null -w '%{http_code}' -H "Host: evil.example:$PORT" "http://localhost:$PORT/api/storage?brief=1")
[ "$code" -ge 400 ] 2>/dev/null && ok "refuses a foreign Host ($code)" || bad "answered a foreign Host (HTTP $code)"
code=$(curl -s -o /dev/null -w '%{http_code}' -X PUT --data "$FIG" "http://localhost:$PORT/$NM.json")
[ "$code" = 405 ] && ok "PUT is refused (405)" || bad "PUT answered $code"
{ [ -f "$DATA/$NM-evil.json" ] || [ -f "$ROOT/$NM-evil.json" ]; } && bad "a refused write left a file"
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST --data x "http://localhost:$PORT/figure-editor.html")
[ "$code" != 204 ] && [ ! -f "$DATA/figure-editor.html" ] && ok "cannot overwrite the editor ($code)" || bad "editor file was writable ($code)"
# (privacy, round 5, F6) Delete for good with its leftovers: api/delete-plan says what goes, api/delete?with=leftovers removes the pictures no other
# figure names and the exports named after it; a shared picture, one behind a link and another figure's export stay; another page cannot ask
mkdir -p "$DATA/trash" "$DATA/history/$NM-del"; printf '{"version":4,"objects":[{"id":"a","type":"image","src":"assets/%s-only.png"},{"id":"b","type":"image","src":"assets/%s-shared.png"},{"id":"c","type":"image","src":"assets/%s-lnk.png"}]}' "$NM" "$NM" "$NM" > "$DATA/trash/$NM-del.json"
printf '{"version":4,"objects":[{"id":"a","type":"image","src":"assets/%s-hist.png"}]}' "$NM" > "$DATA/history/$NM-del/1.json"
printf '{"version":4,"objects":[{"id":"b","type":"image","src":"assets/%s-shared.png"}]}' "$NM" > "$DATA/$NM-keep.json"
for f in only shared hist; do printf x > "$DATA/assets/$NM-$f.png"; done; printf x > "$TMP/lnk-target.png"; ln -s "$TMP/lnk-target.png" "$DATA/assets/$NM-lnk.png" 2>/dev/null
printf x > "$DATA/exports/$NM-del.png"; printf x > "$DATA/exports/$NM-del-slide-2.pdf"; printf x > "$DATA/exports/$NM-keep.png"
PLAN=$(curl -s -X POST "http://localhost:$PORT/api/delete-plan?file=$NM-del.json")
case "$PLAN" in "{\"assets\": [[\"$NM-hist.png\", 1], [\"$NM-only.png\", 1]], \"exports\": [[\"$NM-del-slide-2.pdf\", 1], [\"$NM-del.png\", 1]], \"doubt\": []}") ok "delete for good: the plan names its own pictures and exports only" ;; *) bad "delete for good: plan $PLAN" ;; esac
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Origin: https://evil.example' "http://localhost:$PORT/api/delete-plan?file=$NM-del.json")
[ "$code" = 403 ] && ok "delete for good: another page cannot ask for the plan" || bad "delete-plan for another page (HTTP $code)"
ANS=$(curl -s -X POST "http://localhost:$PORT/api/delete?file=$NM-del.json&with=leftovers")
if [ "$ANS" = '{"assets": 2, "exports": 2, "bytes": 4, "doubt": []}' ] && [ ! -e "$DATA/trash/$NM-del.json" ] && [ ! -e "$DATA/assets/$NM-only.png" ] && [ ! -e "$DATA/assets/$NM-hist.png" ] && [ ! -e "$DATA/exports/$NM-del.png" ] \
   && [ -f "$DATA/assets/$NM-shared.png" ] && [ -f "$DATA/exports/$NM-keep.png" ] && [ -f "$TMP/lnk-target.png" ]; then ok "delete for good: its pictures and exports go, a shared one, a link and another figure's export stay"; else bad "delete for good with leftovers: $ANS"; fi
mkdir -p "$DATA/archive"; printf '{"version":4,"objects":[{"id":"a","type":"image","src":"assets/%s-shared.png"}]}' "$NM" > "$DATA/trash/$NM-d2.json"; printf '\377\376' > "$DATA/archive/$NM-bad.json"; rm -f "$DATA/$NM-keep.json"
ANS=$(curl -s -X POST "http://localhost:$PORT/api/delete?file=$NM-d2.json&with=leftovers"); rm -f "$DATA/archive/$NM-bad.json"
case "$ANS" in '{"assets": 0, "exports": 0, "bytes": 0, "doubt": ["archive/'"$NM"'-bad.json cannot be read"]}') [ -f "$DATA/assets/$NM-shared.png" ] && ok "delete for good: in doubt (a figure that cannot be read) no picture goes" || bad "in doubt a picture went" ;; *) bad "delete for good in doubt: $ANS" ;; esac
# files of the figures folder are served sandboxed (an SVG with a script that came in with a .zip must not run as the editor's page); the editor itself is not: it has a policy of its own (only its own scripts)
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST --data '<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>' "http://localhost:$PORT/assets/$NM.svg")
HS=$(curl -fsI "http://localhost:$PORT/assets/$NM.svg" | tr -d '\r'); HF=$(curl -fsI "http://localhost:$PORT/$NM.json" | tr -d '\r'); HE=$(curl -fsI "http://localhost:$PORT/" | tr -d '\r')
if [ "$code" = 204 ] && printf '%s\n' "$HS" | grep -qi '^content-security-policy: sandbox;' && printf '%s\n' "$HS" | grep -qi '^x-content-type-options: nosniff' \
  && printf '%s\n' "$HF" | grep -qi '^content-security-policy: sandbox;' && [ -n "$HE" ] && printf '%s\n' "$HE" | grep -qi "^content-security-policy: default-src 'self'; script-src 'self' 'sha256-"; then
  ok "files of the figures folder are served sandboxed (nosniff); the editor is not, it has its own policy (its scripts by hash)"
else bad "sandbox headers (HTTP $code): $HS"; fi
printf '%s\n' "$HE" | grep -qi '^cross-origin-opener-policy: same-origin' && ok "the editor's page keeps no opener from another site (Cross-Origin-Opener-Policy)" || bad "no Cross-Origin-Opener-Policy on the editor's page: $HE"
# round 5, S-R7: the standard library's own error answers (an unknown method, a request with too many header lines) carry the same headers, as plain text, and no Python version
H7=$(curl -s -i -X PROPFIND "http://localhost:$PORT/" | tr -d '\r'); H8=$("$PY" -c 'import socket, sys; s = socket.create_connection(("127.0.0.1", int(sys.argv[1]))); s.sendall(b"GET / HTTP/1.1\r\nHost: localhost\r\n" + b"X-Many: 1\r\n" * 120 + b"\r\n"); s.settimeout(5); b = b""
while True:
    try: c = s.recv(65536)
    except OSError: break
    if not c: break
    b += c
sys.stdout.write(b.decode("latin-1"))' $PORT </dev/null | tr -d '\r')
errh() { for h in "$H7" "$H8"; do printf '%s\n' "$h" | grep -qi '^x-content-type-options: nosniff' && printf '%s\n' "$h" | grep -qi '^cross-origin-resource-policy: same-origin' && printf '%s\n' "$h" | grep -qi '^content-type: text/plain' && ! printf '%s\n' "$h" | grep -qi '^server:.*python' || return 1; done; }
if printf '%s\n' "$H7" | head -1 | grep -q ' 405' && printf '%s\n' "$H8" | head -1 | grep -q '^HTTP/1\.[01] [45]' && errh; then
  ok "error answers of the server (an unknown method: 405, a bad request) carry every header, as plain text, without the Python version"
else bad "error answers: $H7 /// $H8"; fi
# (a name starting with a dot in the program folder: checked on the copy below, which has a program folder of its own)
# icon packs (icon-expansions/): the index and, for every pack, its names, license and attribution are served
PACKIDS=$(curl -fs "http://localhost:$PORT/icon-expansions/index.json" | "$PY" -c 'import json, sys; print(" ".join(p["id"] for p in json.load(sys.stdin)["packs"]))' 2>/dev/null)
if [ -n "$PACKIDS" ]; then
  LOST=""; for id in $PACKIDS; do for f in pack.json names.json preview.json LICENSE.txt ATTRIBUTION.md; do curl -fs -o /dev/null "http://localhost:$PORT/icon-expansions/$id/$f" || LOST="$LOST $id/$f"; done; done
  [ -z "$LOST" ] && ok "icon packs served: $PACKIDS, each with its license and attribution" || bad "icon pack file missing:$LOST"
else bad "icon-expansions/index.json not served"; fi
# the app icon (brand/): served with the content type each kind needs
WRONG=""; for p in icon.svg:image/svg+xml icon-small.svg:image/svg+xml lockup.svg:image/svg+xml icon-180.png:image/png social-preview.png:image/png icon.ico:image/x-icon SiliCoDraw.icns:image/icns; do
  f=${p%%:*}; t=${p#*:}; ct=$(curl -fs -o /dev/null -w '%{content_type}' "http://localhost:$PORT/brand/$f") || ct=""
  case "$ct" in "$t"*) ;; *) WRONG="$WRONG $f";; esac
done
[ -z "$WRONG" ] && ok "app icon served: the files of brand/ with their content types" || bad "brand/ files missing or with a wrong content type:$WRONG"
# in a git checkout: the software JSON files are not ignored (*.json in .gitignore is for the user's figures), so they reach GitHub, the updater and CI
if [ -d "$ROOT/.git" ] && command -v git >/dev/null 2>&1; then IGN=$(git -C "$ROOT" check-ignore notices/notices.json examples/pathway.json icon-expansions/index.json 2>/dev/null || true); if [ -n "$IGN" ]; then bad "ignored by .gitignore, so never committed: $IGN"; else ok "software JSON files are not ignored by git"; fi; fi
# the notice board on Home (notices/): its list as JSON with tips and news, its pictures as SVG
NB=$(curl -fs "http://localhost:$PORT/notices/notices.json" || true); NCT=$(curl -fs -o /dev/null -w '%{content_type}' "http://localhost:$PORT/notices/home.svg" || true)
case "$NB" in *'"tips"'*'"news"'*) case "$NCT" in image/svg+xml*) ok "notice board served: notices/notices.json and its pictures";; *) bad "notices/home.svg missing or not image/svg+xml ($NCT)";; esac;; *) bad "notices/notices.json not served";; esac
# a second start on the same port must not crash: it reports the running editor and exits 0
if bounded 150 "$PY" "$ROOT/serve.py" --no-browser --port $PORT --data "$DATA" >"$TMP/second.log" 2>&1; then ok "second start reports the running editor"; else bad "second start failed: $(cat "$TMP/second.log")"; fi
kill "$SRV" 2>/dev/null; SRV=''

# the figures folder: in a copy of the server of its own, so a folder you chose is left alone
APP="$TMP/app"; CLOUD="$TMP/Sync folder/SiliCoDraw"; P2=$(free_port); B2="http://localhost:$P2"; mkdir -p "$APP"; cp "$ROOT/serve.py" "$APP/"
SYNC="$TMP/OneDrive - Test"; mkdir -p "$SYNC"   # a sync app's folder it must find
start_copy() { OneDrive="$SYNC" "$PY" "$APP/serve.py" --no-browser --port $P2 >"$TMP/server2.log" 2>&1 & SRV=$!; i=0; until curl -fs --max-time 5 "$B2/api/storage?brief=1" >/dev/null 2>&1; do i=$((i+1)); [ $i -gt 40 ] && return 1; sleep 0.25; done; }
stop_copy() { kill "$SRV" 2>/dev/null; wait "$SRV" 2>/dev/null; SRV=''; }
post() { curl -s -o /dev/null -w '%{http_code}' -X POST "$@"; }
ENC=$("$PY" -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "$CLOUD")
start_copy && ok "figures folder: a server of its own" || { bad "figures folder: server did not start"; cat "$TMP/server2.log"; }
# what a page is never given though it lies in the program folder: names starting with a dot (.git, .silicodraw-folder), dev/ (but dev/web/), updates/
# (2026-11-20) tried in this copy's program folder, so nothing is written into the SiliCoDraw folder itself
printf 'withheld' > "$APP/.zz-smoke-$NM.txt"
code=$(curl -s -o /dev/null -w '%{http_code}' "$B2/.zz-smoke-$NM.txt"); rm -f "$APP/.zz-smoke-$NM.txt"
[ "$code" = 404 ] && ok "a file under a name starting with a dot is withheld (404)" || bad "a file under a name starting with a dot was served ($code)"
# (round 4, C9) the updater's list of the program files it installed: never given to a page
mkdir -p "$APP/updates"; [ -e "$APP/updates/installed-files.txt" ] && had=1 || { had=0; printf 'SiliCoDraw installed files 1\n' > "$APP/updates/installed-files.txt"; }
code="$(curl -s -o /dev/null -w '%{http_code}' "$B2/updates/installed-files.txt") $(curl -s -o /dev/null -w '%{http_code}' "$B2/UPDATES/Installed-Files.txt")"; [ "$had" = 0 ] && rm -f "$APP/updates/installed-files.txt" && rmdir "$APP/updates" 2>/dev/null
[ "$code" = '404 404' ] && ok "the updater's list of installed files is withheld (404)" || bad "the updater's list of installed files was served ($code)"
curl -fs "$B2/api/storage" | grep -q '"isDefault": true' && ok "figures folder: this folder by default" || bad "figures folder: api/storage"
curl -fs "$B2/api/storage" | "$PY" -c 'import json, sys; o = json.load(sys.stdin)["options"]; sys.exit(0 if any(x["name"] == "OneDrive" and x["path"] == sys.argv[1] for x in o) else 1)' "$SYNC" && ok "figures folder: a sync app's folder is found, as a name and a path" || bad "figures folder: the sync folders"
post --data "$FIG" "$B2/before.json" >/dev/null; post --data "$FIG" "$B2/before.json" >/dev/null
[ "$(post -H 'Origin: https://evil.example' "$B2/api/storage?dir=$ENC&copy=1")" = 403 ] && ok "figures folder: another website cannot change it" || bad "figures folder: changed from another website"
[ "$(post "$B2/api/storage?dir=relative/path")" = 400 ] && ok "figures folder: a partial path is refused" || bad "figures folder: partial path"
[ "$(post "$B2/api/storage?dir=$ENC&copy=1")" = 200 ] && [ -f "$CLOUD/before.json" ] && ok "figures folder: set, and the figures copied" || bad "figures folder: set and copy"
[ -f "$APP/before.json" ] && ok "figures folder: the old copy stays" || bad "figures folder: the old copy went"
post --data "$FIG" "$B2/after.json" >/dev/null
[ -f "$CLOUD/after.json" ] && [ ! -f "$APP/after.json" ] && ok "figures folder: saves go there" || bad "figures folder: saved in the wrong place"
post --data '{}' "$B2/assets/a.json" >/dev/null; [ -f "$CLOUD/assets/a.json" ] && ok "figures folder: its assets go there too" || bad "figures folder: assets in the wrong place"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$B2/serve.py")" = 200 ] && ok "figures folder: program files stay served from the program folder" || bad "figures folder: program file"
stop_copy; start_copy; curl -fs "$B2/api/files" | grep -q 'after.json' && ok "figures folder: remembered after a restart" || bad "figures folder: forgotten after a restart"
[ "$(post -H 'Origin: http://localhost:1234' "$B2/api/storage?dir=$ENC")" = 403 ] && ok "figures folder: another page on this computer cannot change it" || bad "figures folder: changed from another local page"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$B2/not-there.json")" = 404 ] && ok "figures folder: a figure not there: 404" || bad "figures folder: not there"
stop_copy; mv "$CLOUD" "$CLOUD-moved"; start_copy; curl -fs "$B2/api/storage" | grep -q '"missing": "/' && [ ! -d "$CLOUD" ] && ok "figures folder: gone at the start: says so, and no empty folder appears" || bad "figures folder: gone: not reported"
c1=$(curl -s -o /dev/null -w '%{http_code}' "$B2/before.json"); c2=$(post --data "$FIG" "$B2/before.json"); c3=$(post --data x "$B2/exports/a.png")
[ "$c1$c2$c3" = 503503503 ] && [ ! -d "$CLOUD" ] && ok "figures folder: while gone: figures wait (503), nothing goes elsewhere" || bad "figures folder: while gone: read $c1, save $c2, export $c3"
mv "$CLOUD-moved" "$CLOUD"; [ "$(curl -s -o /dev/null -w '%{http_code}' "$B2/before.json")" = 200 ] && ok "figures folder: back by itself, no restart" || bad "figures folder: not back"
: > "$CLOUD/.moved.json.icloud"; [ "$(curl -s -o /dev/null -w '%{http_code}' "$B2/moved.json")" = 503 ] && [ "$(post --data "$FIG" "$B2/moved.json")" = 503 ] && [ ! -f "$CLOUD/moved.json" ] && ok "figures folder: an iCloud figure away from this Mac is not treated as new" || bad "figures folder: an iCloud figure away"; rm -f "$CLOUD/.moved.json.icloud"
echo '{"objects":[]}' > "$CLOUD/my figure (conflicted copy).json"; OTHER="$TMP/Other [2026]"; ENC2=$("$PY" -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "$OTHER")
curl -s -X POST "$B2/api/storage?dir=$ENC2&copy=1" | grep -q 'my figure (conflicted copy).json' && ok "figures folder: a file with no figure's name is reported as left behind" || bad "figures folder: left behind without a word"
curl -fs "$B2/api/files" | grep -q 'before.json' && ok "figures folder: a path with [ ] works" || bad "figures folder: a path with [ ] looks empty"
post --data "$FIG" "$B2/snap.json" >/dev/null; post --data "$FIG" "$B2/snap.json" >/dev/null; curl -fs "$B2/api/history?file=snap.json" | grep -q 'json' && ok "figures folder: its history is listed with [ ] in the path" || bad "figures folder: history with [ ] in the path"
[ "$(post --data "$FIG" "$B2/...json")" != 204 ] && ok "a name that is only dots is no figure" || bad "a name that is only dots was saved"
stop_copy; start_copy
[ "$(post "$B2/api/storage?dir=")" = 200 ] && curl -fs "$B2/api/storage" | grep -q '"isDefault": true' && [ ! -f "$APP/.silicodraw-folder" ] && ok "figures folder: back to the program folder" || bad "figures folder: back"
# File > Quit SiliCoDraw: POST api/quit from the editor's own page answers 204, then the server ends
code=$(post -H "Origin: http://localhost:$P2" -H 'Sec-Fetch-Site: same-origin' "$B2/api/quit"); i=0; up=1
while [ $i -lt 40 ]; do curl -fs -o /dev/null --max-time 2 "$B2/api/storage?brief=1" || { up=0; break; }; i=$((i+1)); sleep 0.25; done
if [ "$code" = 204 ] && [ $up = 0 ]; then ok "quit: api/quit stops the server"; else bad "quit: HTTP $code, still answering: $up"; fi
grep -q 'has stopped' "$TMP/server2.log" 2>/dev/null || { sleep 1; grep -q 'has stopped' "$TMP/server2.log" 2>/dev/null; } && ok "quit: the server says it has stopped" || bad "quit: no word in the server window: $(tail -3 "$TMP/server2.log")"
stop_copy

# 3b. the server against attacks (2026-11-24, security round 3): each check tries one and looks at the refusal, the headers and what must
# stay as it was. Servers of their own on free ports, figures in $TMP
get() { curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$@"; }
raw() { "$PY" - "$@" <<'EOF'   # raw <port> <request text with \r\n>: sends it as is (a length that lies, a path curl would tidy up), prints the status
import socket, sys
s = socket.create_connection(('127.0.0.1', int(sys.argv[1])), timeout=10)
s.sendall(sys.argv[2].replace('\\r\\n', '\r\n').encode('latin-1')); s.shutdown(socket.SHUT_WR)
a = b''
try:
    while len(a) < 64:
        d = s.recv(64)
        if not d:
            break
        a += d
except OSError:
    pass
print(a.split(b' ')[1].decode() if a.count(b' ') else 'none')
EOF
}
wait_up() { i=0; until curl -fs --max-time 5 "$1/api/storage?brief=1" >/dev/null 2>&1; do i=$((i+1)); [ $i -gt 40 ] && return 1; sleep 0.25; done; }
P4=$(free_port); B4="http://localhost:$P4"; D4="$TMP/data-attacks"; mkdir -p "$D4/assets"
"$PY" "$ROOT/serve.py" --no-browser --port $P4 --data "$D4" >"$TMP/server4.log" 2>&1 & SRV=$!
wait_up "$B4" || { bad "attacks: the server did not start"; cat "$TMP/server4.log"; }
SVG='<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'
post --data "$SVG" "$B4/assets/e.svg" >/dev/null
# security round 4, C7: the test suite (tests/, whose page runs the whole suite against the figures folder served) only from a server started with --test
r="$(get "$B4/tests/run.html") $(get "$B4/tests/editor-tests.js") $(get "$B4/tests/peek.js") $(get "$B4/release/tests/run.html")"
P9=$(free_port); "$PY" "$ROOT/serve.py" --test --no-browser --port $P9 --data "$D4" >"$TMP/server9.log" 2>&1 & S9=$!
if wait_up "http://localhost:$P9"; then r9="$(get "http://localhost:$P9/tests/run.html") $(get "http://localhost:$P9/tests/peek.js")"; else r9='no server'; fi; kill $S9 2>/dev/null; wait $S9 2>/dev/null
[ "$r" = '404 404 404 404' ] && [ "$r9" = '200 200' ] && ok "attacks: tests/ is served only by a server started with --test ($r; with --test: $r9)" || bad "attacks: tests/ without --test: $r; with --test: $r9"
# round 4 red team, R5: a script or style in the figures folder (it came in with a zip or a sync folder) is served as text with nosniff, so the
# editor's page cannot run it ('self'); the program's own scripts stay scripts
printf 'document.title="ran"' > "$D4/assets/e.js"; printf 'export {}' > "$D4/assets/e.mjs"; printf 'body{}' > "$D4/assets/e.css"
r=''; for f in e.js e.mjs e.css; do H=$(curl -sI --max-time 10 "$B4/assets/$f" | tr -d '\r'); case "$H" in *'HTTP/1.0 200'*) printf '%s\n' "$H" | grep -qi '^content-type: text/plain' && printf '%s\n' "$H" | grep -qi '^x-content-type-options: nosniff' && r="$r ok" || r="$r $f:$(printf '%s\n' "$H" | grep -i '^content-type')";; *) r="$r $f:$(printf '%s' "$H" | head -1)";; esac; done
H=$(curl -sI --max-time 10 "$B4/lib/qrcode-generator/qrcode.min.js" | tr -d '\r' | grep -i '^content-type')
[ "$r" = ' ok ok ok' ] && case "$H" in *text/javascript*) true;; *) false;; esac && ok "attacks: .js, .mjs and .css of the figures folder are served as text (nosniff), the program's scripts as scripts" || bad "attacks: scripts of the figures folder:$r; program script: $H"
# privacy, round 5, N2: a GET from another site's page (Sec-Fetch-Site cross-site or same-site) gets the same 403 for every address, whether there or
# not, so no page can test which figures, pictures or exports exist; a link from another site that opens the editor in a tab still works, and
# so do tools (no header), an address typed (none) and the editor's own requests (same-origin)
printf '%s' "$FIG" > "$D4/there.json"
xs() { curl -s -o /dev/null -w '%{http_code}' --max-time 10 -H "Sec-Fetch-Site: $1" -H "Sec-Fetch-Mode: $2" -H "Sec-Fetch-Dest: $3" "$B4/$4"; }
r="$(xs cross-site no-cors image there.json) $(xs cross-site no-cors image missing.json) $(xs same-site no-cors image assets/e.svg) $(xs cross-site no-cors script brand/icon-small.svg) $(xs cross-site cors empty api/files) $(xs cross-site cors empty 'api/history?file=there.json') $(xs cross-site navigate document assets/e.svg) $(xs cross-site navigate iframe '') $(curl -sI -o /dev/null -w '%{http_code}' --max-time 10 -H 'Sec-Fetch-Site: cross-site' "$B4/there.json")"
r2="$(xs cross-site navigate document '') $(xs cross-site navigate document '?file=there.json') $(xs same-site navigate document 'figure-editor.html?file=x.json') $(xs none navigate document there.json) $(xs same-origin cors empty there.json) $(get "$B4/there.json") $(get "$B4/api/files")"
b1=$(curl -s --max-time 10 -H 'Sec-Fetch-Site: cross-site' "$B4/there.json"); b2=$(curl -s --max-time 10 -H 'Sec-Fetch-Site: cross-site' "$B4/missing.json")
[ "$r" = '403 403 403 403 403 403 403 403 403' ] && [ "$r2" = '200 200 200 200 200 200 200' ] && [ "$b1" = "$b2" ] && ok "privacy: another site's page cannot test what exists (403 alike: $r); opening the editor from a link, tools, typed addresses and the editor itself still work ($r2)" || bad "privacy: cross-site probe: $r (expected 403 x9); allowed: $r2 (expected 200 x7); bodies '$b1' / '$b2'"
# privacy, round 5, N2 / N5: every answer (a page, a figure, a listing, a 404, a refusal) says nosniff, Cross-Origin-Resource-Policy same-origin and
# Referrer-Policy same-origin (no Referer to other sites; not no-referrer, which may turn the editor's own saves into "Origin: null")
r=''; for u in '' there.json api/files 'api/storage?brief=1' missing.json assets/e.svg lib/qrcode-generator/qrcode.min.js; do H=$(curl -s -D - -o /dev/null --max-time 10 "$B4/$u" | tr -d '\r')
  printf '%s\n' "$H" | grep -qi '^x-content-type-options: nosniff$' && printf '%s\n' "$H" | grep -qi '^cross-origin-resource-policy: same-origin$' && printf '%s\n' "$H" | grep -qi '^referrer-policy: same-origin$' && [ "$(printf '%s\n' "$H" | grep -ci '^x-content-type-options:')" = 1 ] && r="$r ok" || r="$r /$u"; done
H=$(curl -s -D - -o /dev/null --max-time 10 -H 'Sec-Fetch-Site: cross-site' "$B4/there.json" | tr -d '\r')
printf '%s\n' "$H" | grep -qi '^cross-origin-resource-policy: same-origin$' && r="$r ok" || r="$r 403"
[ "$r" = ' ok ok ok ok ok ok ok ok' ] && ok "privacy: every answer carries nosniff (once), CORP same-origin and Referrer-Policy same-origin" || bad "privacy: headers missing on:$r"
# item 17: the data sets in data/ (.csv only) are written, served as the user's files (text/csv, sandbox, nosniff), listed by api/files?scope=data and
# deleted for good by api/delete?scope=data; another type there is no file (404); never written, listed or deleted through a link to elsewhere
r=''; r="$r $(curl -s -o /dev/null -w '%{http_code}' -X POST --data-binary "$(printf 'g,v\na,1')" "$B4/data/t.csv") $(curl -s -o /dev/null -w '%{http_code}' -X POST --data '{}' "$B4/data/t.json")"
H=$(curl -s -D - -o /dev/null --max-time 10 "$B4/data/t.csv" | tr -d '\r'); printf '%s\n' "$H" | grep -qi '^content-type: text/csv' && printf '%s\n' "$H" | grep -qi '^content-security-policy: sandbox' && printf '%s\n' "$H" | grep -qi '^x-content-type-options: nosniff' && r="$r served" || r="$r not-served"
case "$(curl -s "$B4/api/files?scope=data")" in *'"t.csv"'*) r="$r listed";; *) r="$r not-listed";; esac
r="$r $(curl -s -o /dev/null -w '%{http_code}' -X POST -d '' "$B4/api/delete?scope=data&file=t.csv") $(curl -s -o /dev/null -w '%{http_code}' -X POST -d '' "$B4/api/delete?scope=data&file=t.csv")"
mkdir -p "$TMP/elsewhere-data"; printf 'x\n' > "$TMP/elsewhere-data/far.csv"; rm -rf "$D4/data"; if ln -s "$TMP/elsewhere-data" "$D4/data" 2>/dev/null; then
  r="$r $(curl -s -o /dev/null -w '%{http_code}' -X POST --data 'y' "$B4/data/n.csv") $(curl -s "$B4/api/files?scope=data") $(curl -s -o /dev/null -w '%{http_code}' -X POST -d '' "$B4/api/delete?scope=data&file=far.csv")"
  [ -f "$TMP/elsewhere-data/far.csv" ] && [ ! -e "$TMP/elsewhere-data/n.csv" ] || r="$r written-through"; rm -f "$D4/data"; else r="$r 403 [] 403"; fi
[ "$r" = ' 204 404 served listed 204 409 403 [] 403' ] && ok "data sets (item 17): data/<name>.csv written, served as the user's file, listed, deleted for good; no other type; never through a link" || bad "data sets: $r"
# items 11/12, phase 3: a video in assets/ is answered in parts (Range): 206 with Content-Range, at most 4 MB per answer, 416 past the end and for
# several ranges at once (never accepted); the headers of a user file stay (sandbox, nosniff, CORP); no Range anywhere else (a figure, the editor, lib/);
# another site's page still gets 403; a video upload is taken (mp4, webm) and served with its type
"$PY" -c 'import sys; open(sys.argv[1], "wb").write(bytes(range(256)) * 19532 + b"end")' "$D4/assets/v.webm"   # 5,000,195 bytes
rh() { curl -s -o /dev/null -D - --max-time 10 -H "Range: $2" "$B4/$1" | tr -d '\r'; }
hv() { printf '%s\n' "$1" | grep -i "^$2:" | head -1 | sed 's/^[^:]*: *//'; }
st() { printf '%s\n' "$1" | head -1 | cut -d' ' -f2; }
r=''; H=$(rh assets/v.webm 'bytes=0-99'); [ "$(st "$H")" = 206 ] && [ "$(hv "$H" content-range)" = 'bytes 0-99/5000195' ] && [ "$(hv "$H" content-length)" = 100 ] && [ "$(hv "$H" content-type)" = video/webm ] && [ "$(hv "$H" accept-ranges)" = bytes ] \
  && hv "$H" content-security-policy | grep -q '^sandbox;' && [ "$(hv "$H" x-content-type-options)" = nosniff ] && [ "$(hv "$H" cross-origin-resource-policy)" = same-origin ] && r="$r ok" || r="$r 0-99"
H=$(rh assets/v.webm 'bytes=0-'); [ "$(st "$H")" = 206 ] && [ "$(hv "$H" content-range)" = 'bytes 0-4194303/5000195' ] && [ "$(hv "$H" content-length)" = 4194304 ] && r="$r ok" || r="$r 0-"
H=$(rh assets/v.webm 'bytes=-3'); [ "$(hv "$H" content-range)" = 'bytes 5000192-5000194/5000195' ] && [ "$(curl -s --max-time 10 -H 'Range: bytes=-3' "$B4/assets/v.webm")" = end ] && r="$r ok" || r="$r -3"
b=$(curl -s --max-time 10 -H 'Range: bytes=65-70' "$B4/assets/v.webm"); [ "$b" = ABCDEF ] && r="$r ok" || r="$r bytes:$b"
H=$(rh assets/v.webm 'bytes=5000195-'); [ "$(st "$H")" = 416 ] && [ "$(hv "$H" content-range)" = 'bytes */5000195' ] && [ "$(hv "$H" x-content-type-options)" = nosniff ] && r="$r ok" || r="$r past-end:$(st "$H")"
H=$(rh assets/v.webm 'bytes=0-1,5-6'); [ "$(st "$H")" = 416 ] && r="$r ok" || r="$r two:$(st "$H")"
H=$(rh assets/v.webm 'bytes=x-y'); [ "$(st "$H")" = 200 ] && [ "$(hv "$H" content-length)" = 5000195 ] && [ -z "$(hv "$H" content-range)" ] && r="$r ok" || r="$r junk:$(st "$H")"
[ "$r" = ' ok ok ok ok ok ok ok' ] && ok "videos: Range on assets/ (206, 4 MB at most, the last bytes, 416 past the end and for two ranges, junk ignored; sandbox and nosniff kept)" || bad "videos: Range on assets/:$r"
r=''; for u in there.json '' lib/qrcode-generator/qrcode.min.js 'api/files'; do H=$(rh "$u" 'bytes=0-9'); [ "$(st "$H")" = 200 ] && [ -z "$(hv "$H" content-range)" ] && [ -z "$(hv "$H" accept-ranges)" ] && r="$r ok" || r="$r /$u:$(st "$H")"; done
x=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -H 'Range: bytes=0-9' -H 'Sec-Fetch-Site: cross-site' -H 'Sec-Fetch-Mode: no-cors' -H 'Sec-Fetch-Dest: video' "$B4/assets/v.webm")
[ "$r" = ' ok ok ok ok' ] && [ "$x" = 403 ] && ok "videos: no Range outside assets/ (a figure, the editor, lib/, a listing: 200 whole); another site's page gets 403 for a video too" || bad "videos: Range outside assets/:$r; cross-site: $x"
printf 'mp4' > "$TMP/v.mp4"; c1=$(post -H 'Content-Type: application/octet-stream' --data-binary @"$TMP/v.mp4" "$B4/assets/clip.mp4"); c2=$(post --data-binary @"$TMP/v.mp4" "$B4/assets/clip.mov")
H=$(rh assets/clip.mp4 'bytes=0-'); [ "$c1" = 204 ] && [ "$c2" = 404 ] && [ "$(st "$H")" = 206 ] && [ "$(hv "$H" content-type)" = video/mp4 ] && ok "videos: an MP4 upload is taken and served as video/mp4 (a .mov is not: $c2)" || bad "videos: upload mp4 $c1, mov $c2, served: $(st "$H") $(hv "$H" content-type)"
if command -v pwsh >/dev/null 2>&1 && [ -f "$ROOT/serve.ps1" ]; then
  RL='bytes=0-99 bytes=0- bytes=-100 bytes=9999990-20000000 bytes=10000000- bytes=0-1,5-6 bytes=abc bytes=-0 none bytes=9-5 bytes=10-'
  printf '%s\n' 'import importlib.util, sys' 'sys.dont_write_bytecode = True' "s = importlib.util.spec_from_file_location('srv', sys.argv[1]); m = importlib.util.module_from_spec(s); a = sys.argv[2:]; sys.argv = ['serve.py']; s.loader.exec_module(m)" \
    "print(' '.join((lambda x: 'none' if x is None else x if x == 'bad' else '%d-%d' % x)(m.byte_range('' if h == 'none' else h, 10000000)) for h in a))" > "$TMP/rg.py"
  rp=$("$PY" "$TMP/rg.py" "$ROOT/serve.py" $RL)
  cat > "$TMP/rg.ps1" <<'EOF'
$t = [IO.File]::ReadAllText($args[0]); $i = $t.IndexOf('$rangeMax = 4MB'); $j = $t.IndexOf("`n}", $t.IndexOf('function Get-ByteRange', $i)) + 2
. ([ScriptBlock]::Create($t.Substring($i, $j - $i)))
(@($args | Select-Object -Skip 1) | ForEach-Object { $x = Get-ByteRange $(if ($_ -eq 'none') { '' } else { $_ }) 10000000; if ($null -eq $x) { 'none' } elseif ($x -is [string]) { $x } else { "$($x[0])-$($x[1])" } }) -join ' '
EOF
  rs=$(bounded 300 pwsh -NoProfile -File "$TMP/rg.ps1" "$ROOT/serve.ps1" $RL 2>&1 | tr -d '\r')
  [ -n "$rp" ] && [ "$rp" = "$rs" ] && ok "videos: serve.ps1's Range rules are serve.py's ($rp)" || bad "videos: Range rules differ: serve.py '$rp', serve.ps1 '$rs'"
else echo "  skip  videos: serve.ps1's Range rules (no pwsh here)"; fi
# item 14: the 3D viewer's sealed frame. Its page and two scripts are served to the opaque-origin frame (Sec-Fetch-Site: cross-site) only under the
# secret folder api/storage names (mol-<32 hex>), with CORP cross-origin there (and CORS for the scripts, read by their hash); every fixed address
# and a wrong secret get the very 403 any read from another site gets (status, body, headers); the frame page carries FRAME_CSP wherever it is asked
# for, never PAGE_CSP. The secret is never printed (only whether each answer was right)
# (independent review, frame-1) the policy expected, written out here: a test that read it from serve.py compared the value with itself
FCSP="default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'none'; img-src data:; connect-src 'none'; worker-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'; sandbox allow-scripts"
MK=$(curl -s --max-time 10 "$B4/api/storage?brief=1" | "$PY" -c 'import json, re, sys; m = json.load(sys.stdin).get("mol", ""); print(m if re.fullmatch(r"mol-[0-9a-f]{32}", m) else "none")')
if [ "$MK" != none ] && [ -n "$MK" ]; then
  xh() { curl -s -D - -o /dev/null --max-time 10 -H "Sec-Fetch-Site: $1" -H "Sec-Fetch-Mode: $2" -H "Sec-Fetch-Dest: $3" "$B4/$4" | tr -d '\r'; }
  xb() { curl -s --max-time 10 -H "Sec-Fetch-Site: $1" -H "Sec-Fetch-Mode: $2" -H "Sec-Fetch-Dest: $3" "$B4/$4"; }
  r=''
  H=$(xh cross-site no-cors script "$MK/molstar/molstar.js"); [ "$(st "$H")" = 200 ] && [ "$(hv "$H" cross-origin-resource-policy)" = cross-origin ] && [ "$(hv "$H" content-type)" = text/javascript ] && [ "$(hv "$H" x-content-type-options)" = nosniff ] && r="$r ok" || r="$r viewer:$(st "$H")"
  H=$(xh cross-site cors script "$MK/silicodraw/mol-frame.js"); [ "$(st "$H")" = 200 ] && [ "$(hv "$H" access-control-allow-origin)" = '*' ] && [ "$(hv "$H" cross-origin-resource-policy)" = cross-origin ] && r="$r ok" || r="$r frame-js:$(st "$H")"
  H=$(xh same-origin navigate iframe "$MK/silicodraw/mol-frame.html"); [ "$(st "$H")" = 200 ] && [ "$(hv "$H" content-security-policy)" = "$FCSP" ] && [ -z "$(hv "$H" access-control-allow-origin)" ] && r="$r ok" || r="$r frame-page:$(st "$H")"
  H=$(xh same-origin navigate iframe lib/silicodraw/mol-frame.html); [ "$(st "$H")" = 200 ] && [ "$(hv "$H" content-security-policy)" = "$FCSP" ] && [ "$(hv "$H" cross-origin-resource-policy)" = same-origin ] && r="$r ok" || r="$r fixed-page:$(st "$H")"
  # the frame page's own <meta> policy: the same directives but sandbox and frame-ancestors (a <meta> cannot carry them), a second seal (servers-1)
  MC=$(sed -n 's/.*<meta http-equiv="Content-Security-Policy" content="\([^"]*\)".*/\1/p' "$ROOT/lib/silicodraw/mol-frame.html"); [ "$MC; frame-ancestors 'self'; sandbox allow-scripts" = "$FCSP" ] && r="$r ok" || r="$r meta-policy"
  H=$(curl -s -D - -o /dev/null --max-time 10 "$B4/" | tr -d '\r'); case "$(hv "$H" content-security-policy)" in *unsafe-eval*) r="$r page-eval";; *) r="$r ok";; esac
  # (servers-2) the frame page asked for in other letters: on a disk that folds case it is the same file and gets the frame's policy, elsewhere it is no file
  H=$(xh same-origin navigate iframe lib/silicodraw/MOL-FRAME.html); case "$(st "$H")" in 404) r="$r ok";; 200) [ "$(hv "$H" content-security-policy)" = "$FCSP" ] && r="$r ok" || r="$r case-page";; *) r="$r case:$(st "$H")";; esac
  [ "$r" = ' ok ok ok ok ok ok ok' ] && ok "3D frame (item 14): served at the secret folder to the sandboxed frame (CORP cross-origin, CORS for its scripts), its page with exactly the frame's policy ('unsafe-eval' and sandbox there only, no network; the page's own <meta> the same, also in other letters), never 'unsafe-eval' in the editor's own policy" || bad "3D frame: the secret folder:$r"
  # every other way in: the fixed addresses, a wrong secret, another file under the secret, a file of the figures folder through it: refused as any read
  WK="mol-$(printf '%032d' 0)"; [ "$WK" = "$MK" ] && WK="mol-$(printf '%032d' 1)"
  hd() { printf '%s\n' "$1" | grep -iv '^date:' | sed 1d | grep -v '^$' | sort; }   # the headers but the date, in order
  REF=$(hd "$(xh cross-site no-cors script missing.json)"); RB=$(xb cross-site no-cors script missing.json)
  r=''; for u in lib/molstar/molstar.js lib/silicodraw/mol-frame.js lib/silicodraw/mol-frame.html "$WK/molstar/molstar.js" "$WK/silicodraw/mol-frame.js" "$WK/silicodraw/mol-frame.html" "$MK/qrcode-generator/qrcode.min.js" "$MK/../assets/e.svg" "$MK/silicodraw/anim-worker.js" "$(printf '%s' "$MK" | tr a-f A-F)/molstar/molstar.js"; do
    H=$(xh cross-site no-cors script "$u"); B=$(xb cross-site no-cors script "$u")
    [ "$(st "$H")" = 403 ] && [ "$B" = "$RB" ] && [ "$(hd "$H")" = "$REF" ] && r="$r ok" || r="$r $(printf '%s' "$u" | tr A-F a-f | sed "s/${MK#mol-}/SECRET/"):$(st "$H")"; done   # (servers-3: the secret masked in any letter case)
  H=$(curl -s -D - -o /dev/null --max-time 10 -H 'Sec-Fetch-Site: cross-site' -H 'Sec-Fetch-Mode: navigate' -H 'Sec-Fetch-Dest: iframe' "$B4/$WK/silicodraw/mol-frame.html" | tr -d '\r'); [ "$(st "$H")" = 403 ] && r="$r ok" || r="$r wrong-nav:$(st "$H")"
  r="$r $(get "$B4/$WK/molstar/molstar.js") $(get "$B4/$MK/qrcode-generator/qrcode.min.js")"
  # no answer names the secret but api/storage (this server's own pages only: another site's page gets 403 there, see above)
  n=0; for u in '' missing.json lib/silicodraw/mol-frame.html "$MK/silicodraw/mol-frame.html" 'api/files'; do curl -s -D - --max-time 10 "$B4/$u" | grep -q "${MK#mol-}" && n=$((n+1)); done
  x=$(xb cross-site cors empty 'api/storage?brief=1'); case "$x" in *"${MK#mol-}"*) n=$((n+10));; esac
  [ "$r" = ' ok ok ok ok ok ok ok ok ok ok ok 404 404' ] && [ "$n" = 0 ] && ok "3D frame: its fixed addresses, a wrong secret (also in capitals), another file under the secret and a path out of it get the same 403 as any read from another site (status, body, headers); same-origin a wrong secret is 404; no answer names the secret but api/storage, which another site's page cannot read" || bad "3D frame: other ways in:$r; secret seen in $n answers"
  # (independent review, servers-5) the secret follows this user's server id: a server started again with the same id names the same folder, one with another
  # id file another (a key made at random for each run would pass every check above, each of which reads it fresh)
  mol_of() { curl -s --max-time 10 "$1/api/storage?brief=1" | "$PY" -c 'import json, sys; print(json.load(sys.stdin).get("mol", ""))' 2>/dev/null; }
  P12=$(free_port); "$PY" "$ROOT/serve.py" --no-browser --port $P12 --data "$D4" >"$TMP/server12.log" 2>&1 & S12=$!
  if wait_up "http://localhost:$P12"; then m1=$(mol_of "http://localhost:$P12"); else m1=''; fi; kill $S12 2>/dev/null; wait $S12 2>/dev/null
  mkdir -p "$TMP/home2/.config"; P13=$(free_port); XDG_CONFIG_HOME="$TMP/home2/.config" HOME="$TMP/home2" "$PY" "$ROOT/serve.py" --no-browser --port $P13 --data "$D4" >"$TMP/server13.log" 2>&1 & S13=$!
  if wait_up "http://localhost:$P13"; then m2=$(mol_of "http://localhost:$P13"); else m2=''; fi; kill $S13 2>/dev/null; wait $S13 2>/dev/null
  if [ "$m1" = "$MK" ]; then a1=same; else a1=other; fi; case "$m2" in mol-????????????????????????????????) [ "$m2" != "$MK" ] && a2=other || a2=same;; *) a2=none;; esac
  [ "$a1 $a2" = 'same other' ] && ok "3D frame: the secret folder stays the same when the server starts again with this user's id, and differs with another id" || bad "3D frame: a restart with the same id gives the $a1 folder, another id the $a2 one"
else bad "3D frame: api/storage names no secret folder (mol)"; fi
# item 14: 3D structure files (.cif, .pdb, .bcif) are taken into assets/ and served as the user's files (plain text or bytes, sandbox, nosniff); not elsewhere as structures
c1=$(post --data-binary 'data_x' "$B4/assets/s.cif"); c2=$(post --data-binary 'HEADER' "$B4/assets/s.pdb"); c3=$(post -H 'Content-Type: application/octet-stream' --data-binary 'x' "$B4/assets/s.bcif"); c4=$(post --data-binary 'x' "$B4/assets/s.ent")
H=$(curl -s -D - -o /dev/null --max-time 10 "$B4/assets/s.cif" | tr -d '\r'); H2=$(curl -s -D - -o /dev/null --max-time 10 "$B4/assets/s.bcif" | tr -d '\r')
[ "$c1 $c2 $c3 $c4" = '204 204 204 404' ] && [ "$(hv "$H" content-type)" = 'text/plain; charset=utf-8' ] && hv "$H" content-security-policy | grep -q '^sandbox;' && [ "$(hv "$H2" content-type)" = application/octet-stream ] && [ "$(hv "$H" cross-origin-resource-policy)" = same-origin ] \
  && ok "3D structures (item 14): .cif, .pdb and .bcif taken into assets/ and served as the user's files (text or bytes, sandboxed, same-origin only); .ent is not ($c4)" || bad "3D structures: uploads $c1 $c2 $c3 $c4; served $(hv "$H" content-type) / $(hv "$H2" content-type)"
# item 14: serve.ps1's secret folder and its rules are serve.py's (the key from a made-up server id, and the files it names)
if command -v pwsh >/dev/null 2>&1 && [ -f "$ROOT/serve.ps1" ]; then
  SID=$(printf 'ab%.0s' $(seq 32)); KEY=$("$PY" -c 'import hashlib, hmac, sys; print(hmac.new(sys.argv[1].encode(), b"SiliCoDraw mol-frame address", hashlib.sha256).hexdigest()[:32])' "$SID")
  ML="/mol-$KEY/molstar/molstar.js /mol-$KEY/silicodraw/mol-frame.js /mol-$KEY/silicodraw/mol-frame.html /mol-$KEY/silicodraw/anim-worker.js /mol-$(printf '%032d' 0)/molstar/molstar.js /lib/molstar/molstar.js /mol-$KEY/molstar/molstar.js/x /mol-$(printf '%s' "$KEY" | tr a-f A-F)/molstar/molstar.js /mol-$KEY/../molstar/molstar.js"
  printf '%s\n' 'import importlib.util, sys' 'sys.dont_write_bytecode = True' "s = importlib.util.spec_from_file_location('srv', sys.argv[1]); m = importlib.util.module_from_spec(s); a = sys.argv[2:]; sys.argv = ['serve.py']; s.loader.exec_module(m)" \
    "k = m.mol_key(a[0]); print(k == a[1], ' '.join(str(m.mol_rel(p, k)) for p in a[2:]), len(m.mol_key('')))" > "$TMP/mk.py"
  rp=$("$PY" "$TMP/mk.py" "$ROOT/serve.py" "$SID" "$KEY" $ML)
  cat > "$TMP/mk.ps1" <<'EOF'
$t = [IO.File]::ReadAllText($args[0]); $i = $t.IndexOf('$frameCsp = '); $j = $t.IndexOf("`n}", $t.IndexOf('function Get-MolRel', $i)) + 2
function New-Hex($n) { $b = New-Object byte[] $n; (New-Object Security.Cryptography.RNGCryptoServiceProvider).GetBytes($b); ([BitConverter]::ToString($b) -replace '-', '').ToLower() }
. ([ScriptBlock]::Create($t.Substring($i, $j - $i)))
$k = Get-MolKey $args[1]; $r = @($args | Select-Object -Skip 3 | ForEach-Object { $x = Get-MolRel $_ $k; if ($null -eq $x) { 'None' } else { $x } })
"$(if ($k -eq $args[2]) { 'True' } else { 'False' }) $($r -join ' ') $((Get-MolKey '').Length)"
EOF
  rs=$(bounded 300 pwsh -NoProfile -File "$TMP/mk.ps1" "$ROOT/serve.ps1" "$SID" "$KEY" $ML 2>&1 | tr -d '\r')
  PC=$("$PY" -c 'import importlib.util, sys; sys.dont_write_bytecode = True; s = importlib.util.spec_from_file_location("srv", sys.argv[1]); m = importlib.util.module_from_spec(s); sys.argv = ["serve.py"]; s.loader.exec_module(m); print(m.FRAME_CSP)' "$ROOT/serve.py")
  SC=$(grep '^\$frameCsp = ' "$ROOT/serve.ps1" | tr -d '\r' | sed 's/^\$frameCsp = "//; s/"$//')
  [ -n "$rp" ] && [ "$rp" = "$rs" ] && [ "$PC" = "$SC" ] && case "$rp" in 'True molstar/molstar.js silicodraw/mol-frame.js silicodraw/mol-frame.html None None None None None None 32') true;; *) false;; esac \
    && ok "3D frame: serve.ps1's secret folder (Get-MolKey, Get-MolRel) and frame policy are serve.py's" || bad "3D frame: serve.ps1 differs: serve.py '$rp', serve.ps1 '$rs'; policies $( [ "$PC" = "$SC" ] && echo same || echo differ)"
else echo "  skip  3D frame: serve.ps1's secret folder (no pwsh here)"; fi
# privacy, round 5, F4: with --host, another device of the network gets the folders' names only and no list of sync folders; this computer the whole paths
r=$("$PY" - "$ROOT/serve.py" "$D4" <<'EOF'
import importlib.util, os, sys
sys.dont_write_bytecode = True
s = importlib.util.spec_from_file_location('srv', sys.argv[1]); m = importlib.util.module_from_spec(s); d = sys.argv[2]; sys.argv = ['serve.py']; s.loader.exec_module(m)
m.DATA, m.ANY_HOST = os.path.realpath(d), True
m.cloud_folders = lambda: [{'name': 'Google Drive', 'path': '/Users/a/Library/CloudStorage/GoogleDrive-someone@example.org'}]
far, near = m.storage_answer({}, False), m.storage_answer({}, True)
h = m.Handler.__new__(m.Handler); h.client_address = ('192.168.1.5', 50000); h2 = m.Handler.__new__(m.Handler); h2.client_address = ('::ffff:127.0.0.1', 50000)
good = (far['dir'] == os.path.basename(m.DATA) and far['program'] == os.path.basename(m.ROOT) and far['options'] == [] and os.sep not in far['dir'] + far['program']
        and near['dir'] == m.DATA and near['program'] == m.ROOT and near['options'] and not h._local() and h2._local())
print('ok' if good else 'bad %s / %s' % (far, near))
EOF
)
[ "$r" = ok ] && ok "privacy: --host: another device gets folder names only and no sync folders; this computer the whole paths" || bad "privacy: --host api/storage: $r"
# privacy, round 5, F9: a server removes, at start, the temporary files of a save that a crash left (its own names only, older than a day, at the top,
# in archive/, trash/ and history/<name>/, never through a link); a fresh one, another name and one behind a link stay
D9="$TMP/data-tmp"; mkdir -p "$D9/history/f" "$D9/archive" "$D9/assets" "$TMP/linked/x"; L9="$TMP/linked/x"
for f in "$D9/f.json.abc12_xy.tmp" "$D9/f.json.0123456789ab.tmp" "$D9/archive/g.json.zz99zz99.tmp" "$D9/history/f/2026-01-01_00-00-00.json.q1w2e3r4.tmp" "$D9/assets/IMG_1.JPG.k3j4h5g6.tmp" "$D9/assets/p.png.0123456789ab.tmp" "$D9/f.json.new12345.tmp" "$D9/notes.tmp" "$D9/f.json.abc.tmp" "$L9/h.json.abcdefgh.tmp" "$D9/assets/p.png" "$L9/q.png.abcdefgh.tmp"; do printf x > "$f"; done
ln -s "$L9" "$D9/history/lnk"; ln -s "$L9/q.png.abcdefgh.tmp" "$D9/assets/r.png.abcdefgh.tmp"; ln -s "$L9" "$D9/trash"
touch -t 202001010000 "$D9/f.json.abc12_xy.tmp" "$D9/f.json.0123456789ab.tmp" "$D9/archive/g.json.zz99zz99.tmp" "$D9/history/f/2026-01-01_00-00-00.json.q1w2e3r4.tmp" "$D9/assets/IMG_1.JPG.k3j4h5g6.tmp" "$D9/assets/p.png.0123456789ab.tmp" "$D9/notes.tmp" "$D9/f.json.abc.tmp" "$L9/h.json.abcdefgh.tmp" "$D9/assets/p.png" "$L9/q.png.abcdefgh.tmp"
P10=$(free_port); "$PY" "$ROOT/serve.py" --no-browser --port $P10 --data "$D9" >"$TMP/server10.log" 2>&1 & S10=$!
wait_up "http://localhost:$P10"; kill $S10 2>/dev/null; wait $S10 2>/dev/null
r=''; for f in "$D9/f.json.abc12_xy.tmp" "$D9/f.json.0123456789ab.tmp" "$D9/archive/g.json.zz99zz99.tmp" "$D9/history/f/2026-01-01_00-00-00.json.q1w2e3r4.tmp" "$D9/assets/IMG_1.JPG.k3j4h5g6.tmp" "$D9/assets/p.png.0123456789ab.tmp"; do [ -e "$f" ] && r="$r kept:$(basename "$f")"; done
for f in "$D9/f.json.new12345.tmp" "$D9/notes.tmp" "$D9/f.json.abc.tmp" "$L9/h.json.abcdefgh.tmp" "$D9/assets/p.png" "$L9/q.png.abcdefgh.tmp"; do [ -e "$f" ] || r="$r gone:$(basename "$f")"; done
[ -L "$D9/assets/r.png.abcdefgh.tmp" ] || r="$r gone:the link r.png.abcdefgh.tmp"
[ -z "$r" ] && ok "privacy: stale temporary files of a save or a broken copy (assets/) are removed at start (only its own, old, never through a link)" || bad "privacy: stale temporary files:$r"
# round 4 red team, R4: a program path with a letter outside ASCII is withheld whole (a disk that folds case may read release/te\u017fts, a
# long s, as release/tests), also by a --test server; plain program paths are not. Checked on serve.py's own rule (Linux has no such disk)
r=$("$PY" - "$ROOT/serve.py" <<'EOF'
import importlib.util, sys
sys.dont_write_bytecode = True   # (no __pycache__ left in the folder tested)
s = importlib.util.spec_from_file_location('srv', sys.argv[1]); m = importlib.util.module_from_spec(s); sys.argv = ['serve.py']; s.loader.exec_module(m)
out = []
for test in (False, True):
    m.TEST = test
    out += [m.withheld(p) for p in ('release/te\u017fts/run.html', 'te\u017fts/run.html', 'lib/m\u00e1thjax/x.js', 'examples/caf\u00e9.json')]
    out += [not m.withheld(p) for p in ('lib/mathjax/tex-svg.js', 'figure-editor.html', 'examples/signalling-example.json')]
print('ok' if all(out) else 'bad %s' % out)
EOF
)
[ "$r" = ok ] && ok "attacks: a program path with a letter outside ASCII (te\u017fts for tests) is withheld, with and without --test" || bad "attacks: non-ASCII program paths: $r"
# security round 4, E2 / E4: the editor's policy has no 'unsafe-eval', no blob: frames or workers, no CDN in connect-src, and the CDN libraries by their exact files
CSPP=$(curl -sI --max-time 10 "$B4/" | tr -d '\r' | sed -n 's/^[Cc]ontent-[Ss]ecurity-[Pp]olicy: //p'); DIRS=$(printf '%s\n' "$CSPP" | tr ';' '\n' | sed 's/^ *//')
if [ -n "$CSPP" ] && ! printf '%s' "$CSPP" | grep -q 'unsafe-eval' && ! printf '%s\n' "$DIRS" | grep -E '^(frame|worker)-src ' | grep -q 'blob:' \
  && ! printf '%s\n' "$DIRS" | grep '^connect-src ' | grep -qE 'cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com' \
  && printf '%s\n' "$DIRS" | grep '^script-src ' | grep -q 'pptxgenjs@3.12.0/dist/pptxgen.bundle.js .*qrcode-generator/1.4.4/qrcode.min.js'; then
  ok "attacks: the editor's policy: no 'unsafe-eval', no blob: frames or workers, no CDN for fetches, the CDN libraries by their files"
else bad "attacks: the editor's policy: $CSPP"; fi
# round 4 red team, R8: script-src holds nothing beside 'self', the inline scripts' hashes and the four exact library files (a broad entry such as
# https://cdn.jsdelivr.net/npm/ fails), connect-src nothing beside the look-up services (references; 3D structures, item 14)
LIBS="https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/input/tex/extensions/ https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"
SS=$(printf '%s\n' "$DIRS" | sed -n 's/^script-src //p' | tr ' ' '\n' | grep -v "^'self'\$" | grep -vE "^'sha256-[A-Za-z0-9+/]+=*'\$" | grep -v '^$' | sort | tr '\n' ' ')
CS=$(printf '%s\n' "$DIRS" | sed -n 's/^connect-src //p' | tr ' ' '\n' | grep -v '^$' | sort | tr '\n' ' ')
[ "$SS" = "$(printf '%s\n' $LIBS | sort | tr '\n' ' ')" ] && [ "$CS" = "$(printf '%s\n' "'self'" https://api.crossref.org https://api.datacite.org https://eutils.ncbi.nlm.nih.gov https://export.arxiv.org https://files.rcsb.org https://alphafold.ebi.ac.uk | sort | tr '\n' ' ')" ] \
  && ok "attacks: the editor's policy lists exactly the four library files in script-src and the look-up services (references, 3D structures) in connect-src" || bad "attacks: the editor's policy, script-src beside self and hashes: $SS; connect-src: $CS"
# security round 4, C11: every file under lib/mathjax/input/ is a TeX extension in the editor's MJ_EXT with its SHA-384, and the table names no missing file
X=$("$PY" - "$ROOT" <<'EOF'
import base64, hashlib, os, re, sys
root = sys.argv[1]; inp = os.path.join(root, 'lib', 'mathjax', 'input'); ext = os.path.join(inp, 'tex', 'extensions')
m = re.search(r"const MJ_EXT=\{([^}]*)\}", open(os.path.join(root, 'figure-editor.html'), encoding='utf-8').read())
tab = dict(re.findall(r"(\w+):'(sha384-[A-Za-z0-9+/=]+)'", m.group(1))) if m else {}
found, bad = [], []
for d, _, fs in os.walk(inp):
    for f in fs:
        p = os.path.join(d, f); n = f[:-3]
        if os.path.dirname(p) != ext or not f.endswith('.js'): bad.append(os.path.relpath(p, root) + ' (not an extension)'); continue
        found.append(n)
        if tab.get(n) != 'sha384-' + base64.b64encode(hashlib.sha384(open(p, 'rb').read()).digest()).decode(): bad.append(n + ' (hash)')
bad += [k + ' (no file)' for k in tab if k not in found]
print('ok %d' % len(found) if tab and not bad else 'bad %d in the table: %s' % (len(tab), ', '.join(bad[:8])))
EOF
)
[ "$X" = 'ok 34' ] && ok "lib: the 34 MathJax TeX extensions match MJ_EXT in the editor (SHA-384)" || bad "lib: MathJax extensions and MJ_EXT: $X"
# items 11/12, phase 5: every script in lib/ is a file the editor pins by its SHA-384 (LIB_QR, LIB_PPTX, MJ_LOCAL / MJ_SRI, MJ_EXT, LIB_ANIM for the GIF export's worker,
# GIF_LIB once its library is there), offline; and every file a pin names is there. (item 106) The fonts the PDF export embeds (lib/fonts/, PDF_EMB) too
X=$("$PY" - "$ROOT" <<'EOF'
import base64, hashlib, os, re, sys
root = sys.argv[1]; h = open(os.path.join(root, 'figure-editor.html'), encoding='utf-8').read()
pins = dict(re.findall(r"local:'(lib/[^']+)'[^}]*?sri:'(sha384-[A-Za-z0-9+/=]+)'", h))
m = re.search(r"MJ_LOCAL='(lib/[^']+)'.*?MJ_SRI='(sha384-[A-Za-z0-9+/=]+)'", h); pins[m.group(1)] = m.group(2)
e = re.search(r"const MJ_EXT=\{([^}]*)\}", h).group(1); pins.update({'lib/mathjax/input/tex/extensions/%s.js' % n: v for n, v in re.findall(r"(\w+):'(sha384-[A-Za-z0-9+/=]+)'", e)})
bad, n = [], 0
for d, _, fs in os.walk(os.path.join(root, 'lib')):
    for f in fs:
        if not f.endswith(('.js', '.ttf')): continue
        rel = os.path.relpath(os.path.join(d, f), root).replace(os.sep, '/'); n += 1
        if pins.get(rel) != 'sha384-' + base64.b64encode(hashlib.sha384(open(os.path.join(d, f), 'rb').read()).digest()).decode(): bad.append(rel + (' (hash)' if rel in pins else ' (not pinned)'))
bad += [p + ' (no file)' for p in pins if not os.path.isfile(os.path.join(root, p))]
print('ok %d' % n if 'lib/silicodraw/anim-worker.js' in pins and not bad else 'bad %d pins: %s' % (len(pins), ', '.join(bad[:8])))
EOF
)
case "$X" in 'ok '*) ok "lib: every script and font in lib/ is pinned by its SHA-384 in the editor, the GIF export's worker included (${X#ok } files)";; *) bad "lib: pins: $X";; esac
# 
# S1: an encoded slash or dot, a backslash, a short name, a stream, a trailing dot: the path decided the folder and the headers
r=''; for p in '.%2fassets/e.svg' 'x/..%2fassets/e.svg' 'x/%2e%2e/assets/e.svg' 'assets%5Ce.svg' 'ASSETS~1/e.svg' 'assets::$INDEX_ALLOCATION/e.svg' 'assets/e.svg.' 'assets/e.svg%20' 'assets//e.svg'; do r="$r $(raw $P4 "GET /$p HTTP/1.0\r\nHost: localhost:$P4\r\n\r\n")"; done
[ "$r" = ' 404 404 404 404 404 404 404 404 404' ] && ok "attacks: encoded slash and dots, backslash, ~, :, trailing dot or space, empty part: 404" || bad "attacks: odd paths answered:$r"
# the case variant: ASSETS/e.svg is not there (Linux) or is served sandboxed (macOS, Windows), never as a program file
H=$(curl -sI --max-time 10 "$B4/ASSETS/e.svg" | tr -d '\r'); case "$H" in 'HTTP/1.0 404'*) ok "attacks: ASSETS/e.svg: not there (a disk that minds case)";; *) printf '%s\n' "$H" | grep -qi '^content-security-policy: sandbox;' && printf '%s\n' "$H" | grep -qi '^x-content-type-options: nosniff' && ok "attacks: ASSETS/e.svg is served sandboxed" || bad "attacks: ASSETS/e.svg without the sandbox: $H";; esac
# S2: a file of a chosen folder that is no figure and not in its folders is never served, also through a link that stays inside
printf secret > "$D4/secret.txt"; ln -s ../secret.txt "$D4/assets/lnk.svg" 2>/dev/null
r="$(raw $P4 "GET /assets/..%2fsecret.txt HTTP/1.0\r\nHost: localhost:$P4\r\n\r\n") $(get "$B4/secret.txt") $(get "$B4/assets/lnk.svg")"
[ "$r" = '404 404 404' ] && ok "attacks: a file outside the figures and their folders under --data: 404 (also through a link)" || bad "attacks: a file outside the figures was served: $r"
# S7: a stem ending in a dot, a name with a line break
c1=$(post --data "$FIG" "$B4/a..json"); c2=$(post --data "$FIG" "$B4/nl.json%0A")
[ "$c1" != 204 ] && [ "$c2" != 204 ] && [ ! -e "$D4/a..json" ] && [ -z "$(ls "$D4" | grep '^nl\.json')" ] && ok "attacks: a..json and a name with a line break are no figures ($c1 $c2)" || bad "attacks: a..json ($c1) or a line break ($c2) was saved"
# S6: a negative length (read to the end), one over the limit, none (chunked), a body that breaks off
c1=$(raw $P4 "POST /neg.json HTTP/1.0\r\nHost: localhost:$P4\r\nContent-Length: -1\r\n\r\n{}"); c2=$(raw $P4 "POST /big.json HTTP/1.0\r\nHost: localhost:$P4\r\nContent-Length: 99999999999\r\n\r\n{}")
c3=$(post -H 'Transfer-Encoding: chunked' --data x "$B4/assets/ch.png"); c4=$(raw $P4 "POST /assets/half.png HTTP/1.0\r\nHost: localhost:$P4\r\nContent-Length: 100\r\n\r\nabc")
[ "$c1$c2$c3$c4" = 400413411400 ] && [ ! -e "$D4/neg.json" ] && [ ! -e "$D4/big.json" ] && [ ! -e "$D4/assets/ch.png" ] && [ ! -e "$D4/assets/half.png" ] && ok "attacks: Content-Length negative 400, too large 413, none 411, a body that breaks off 400; nothing written" || bad "attacks: lengths: $c1 $c2 $c3 $c4"
# S4: a link put at the old temporary name, and at the name of the next snapshot: the file where it leads stays as it was
printf mine > "$TMP/victim.txt"; touch -t 202001010000 "$TMP/victim.txt"; ln -s "$TMP/victim.txt" "$D4/t.json.tmp"
c1=$(post --data "$FIG" "$B4/t.json")
post --data "$FIG" "$B4/s.json" >/dev/null; rm -rf "$D4/history/s"; mkdir -p "$D4/history/s"
ST=$("$PY" -c 'import os, sys, datetime; print(datetime.datetime.fromtimestamp(os.path.getmtime(sys.argv[1])).strftime("%Y-%m-%d_%H-%M-%S"))' "$D4/s.json")
ln -s "$TMP/victim.txt" "$D4/history/s/$ST.json"; c2=$(post --data "$FIG" "$B4/s.json")
[ "$c1$c2" = 204204 ] && [ "$(cat "$TMP/victim.txt")" = mine ] && [ ! -L "$D4/t.json" ] && grep -q smoke "$D4/t.json" && [ ! -L "$D4/history/s/$ST.json" ] && grep -q smoke "$D4/history/s/$ST.json" && ok "attacks: a link at figure.json.tmp or at a snapshot's name is replaced, never written through" || bad "attacks: links at the temporary or snapshot name: $c1 $c2, victim: $(cat "$TMP/victim.txt")"
# L1: a second start proves the running server is SiliCoDraw (the check above); another program on [::1] or 127.0.0.1 is not taken for it
cat > "$TMP/standin.py" <<'EOF'
import http.server, socket, socketserver, sys
class H(http.server.BaseHTTPRequestHandler):   # answers everything with 200 and what api/storage says, as a program that took the port could
    def do_GET(self):
        b = b'{"dir": "/x", "isDefault": true, "missing": "", "proof": "00"}'
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
class S(http.server.HTTPServer):
    address_family = socket.AF_INET6 if ':' in sys.argv[1] else socket.AF_INET
    def server_bind(self):   # (2026-12-04) without http.server's reverse lookup (socket.getfqdn), slow on GitHub's macOS runner: it listens at once, as serve.py
        socketserver.TCPServer.server_bind(self)
S((sys.argv[1], int(sys.argv[2])), H).serve_forever()
EOF
standin() { P6=$(free_port); "$PY" "$TMP/standin.py" "$1" $P6 & HOLD=$!; listening "$1" $P6
  bounded 150 "$PY" "$ROOT/serve.py" --no-browser --port $P6 --data "$D4" >"$TMP/l1.log" 2>&1; rc=$?; up=$(curl -s --max-time 3 "http://127.0.0.1:$P6/api/files" | head -c 1); kill $HOLD 2>/dev/null; wait $HOLD 2>/dev/null
  [ $rc = 1 ] && grep -q 'Another program uses this port' "$TMP/l1.log" && [ "$up" != '[' ]; }   # (no SiliCoDraw file list there: it did not start)
if "$PY" -c 'import socket; socket.socket(socket.AF_INET6).bind(("::1", 0))' 2>/dev/null; then
  standin '::1' && ok "attacks: a stand-in server on [::1] at the port: not taken for SiliCoDraw, no start (1)" || bad "attacks: stand-in on [::1]: exit $rc, a file list on 127.0.0.1: $up: $(cat "$TMP/l1.log")"
  P6=$(free_port); "$PY" -c 'import socket, sys, time; s = socket.socket(socket.AF_INET6); s.bind(("::1", int(sys.argv[1]))); s.listen(); time.sleep(600)' $P6 & HOLD=$!; listening ::1 $P6
  bounded 150 "$PY" "$ROOT/serve.py" --no-browser --port $P6 --data "$D4" >"$TMP/l1.log" 2>&1; rc=$?; kill $HOLD 2>/dev/null; wait $HOLD 2>/dev/null
  [ $rc = 1 ] && ok "attacks: the port taken on [::1] only: no start (1)" || bad "attacks: started beside a program on [::1]: exit $rc"
  [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "http://[::1]:$P4/api/files")" = 200 ] && ok "attacks: the server listens on [::1] too" || bad "attacks: nothing on [::1]"
  # round 5, S-R2: with --host 0.0.0.0 the server holds [::1] as well (where a browser asks localhost first), and does not start beside a program there
  P6=$(free_port); "$PY" -c 'import socket, sys, time; s = socket.socket(socket.AF_INET6); s.bind(("::1", int(sys.argv[1]))); s.listen(); time.sleep(600)' $P6 & HOLD=$!; listening ::1 $P6
  "$PY" "$ROOT/serve.py" --no-browser --host 0.0.0.0 --port $P6 --data "$D4" >"$TMP/l1.log" 2>&1 & SH=$!; i=0; while kill -0 $SH 2>/dev/null && [ $i -lt 600 ]; do sleep 0.25; i=$((i+1)); done
  if kill -0 $SH 2>/dev/null; then kill $SH 2>/dev/null; wait $SH 2>/dev/null; rc=started; else wait $SH; rc=$?; fi; kill $HOLD 2>/dev/null; wait $HOLD 2>/dev/null   # (a server that started beside it would run for good)
  [ $rc = 1 ] && grep -q 'Another program uses this port' "$TMP/l1.log" && ok "attacks: --host 0.0.0.0 with the port taken on [::1]: no start (1)" || bad "attacks: --host 0.0.0.0 started beside a program on [::1]: exit $rc: $(cat "$TMP/l1.log")"
  P6=$(free_port); "$PY" "$ROOT/serve.py" --no-browser --host 0.0.0.0 --port $P6 --data "$D4" >"$TMP/l11.log" 2>&1 & S11=$!
  if wait_up "http://127.0.0.1:$P6"; then c6=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "http://[::1]:$P6/api/files")
    bounded 150 "$PY" "$ROOT/serve.py" --no-browser --host 0.0.0.0 --port $P6 --data "$D4" >"$TMP/l12.log" 2>&1; rc=$?
    [ "$c6" = 200 ] && [ $rc = 0 ] && grep -q 'already running' "$TMP/l12.log" && ok "attacks: --host 0.0.0.0 also listens on [::1]; a second start finds it at both addresses" || bad "attacks: --host 0.0.0.0: [::1] HTTP $c6, second start exit $rc: $(cat "$TMP/l12.log")"
  else bad "attacks: --host 0.0.0.0 did not start: $(cat "$TMP/l11.log")"; fi; kill $S11 2>/dev/null; wait $S11 2>/dev/null
else echo "  skip  [::1] stand-ins (no IPv6 here)"; fi
standin '127.0.0.1' && ok "attacks: a stand-in server on 127.0.0.1 answering api/storage is not taken for SiliCoDraw (1)" || bad "attacks: stand-in on 127.0.0.1: exit $rc: $(cat "$TMP/l1.log")"
# a program that passes every request on to the real SiliCoDraw (on another port) gets its proof, but one for that port: not taken for it
cat > "$TMP/relay.py" <<'EOF'
import socket, sys, threading
L = socket.socket(); L.bind(('127.0.0.1', int(sys.argv[1]))); L.listen()
def pipe(a, b):
    try:
        while True:
            d = a.recv(65536)
            if not d:
                break
            b.sendall(d)
    except OSError:
        pass
    try:
        b.shutdown(socket.SHUT_WR)
    except OSError:
        pass
while True:
    c, _ = L.accept(); u = socket.create_connection(('127.0.0.1', int(sys.argv[2])))
    threading.Thread(target=pipe, args=(c, u), daemon=True).start(); threading.Thread(target=pipe, args=(u, c), daemon=True).start()
EOF
P6=$(free_port); "$PY" "$TMP/relay.py" $P6 $P4 & HOLD=$!; listening 127.0.0.1 $P6
bounded 150 "$PY" "$ROOT/serve.py" --no-browser --port $P6 --data "$D4" >"$TMP/l1.log" 2>&1; rc=$?; kill $HOLD 2>/dev/null; wait $HOLD 2>/dev/null
[ $rc = 1 ] && grep -q 'Another program uses this port' "$TMP/l1.log" && ok "attacks: a program relaying to the real SiliCoDraw is not taken for it (1)" || bad "attacks: a relay to the real server: exit $rc: $(cat "$TMP/l1.log")"
kill "$SRV" 2>/dev/null; wait "$SRV" 2>/dev/null; SRV=''
# S3 and S1 with the figures folder = the program folder (the default), in a copy of the server; L6: SILICODRAW_NO_CONFIRM alone switches nothing off
A3="$TMP/app3"; mkdir -p "$A3"; cp "$ROOT/serve.py" "$A3/"; P5=$(free_port); B5="http://localhost:$P5"
env -u DISPLAY -u WAYLAND_DISPLAY SILICODRAW_NO_CONFIRM=1 "$PY" "$A3/serve.py" --no-browser --port $P5 >"$TMP/server5.log" 2>&1 & SRV=$!
wait_up "$B5" || bad "attacks: the copy did not start"
enc() { "$PY" -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "$1"; }
post --data "$SVG" "$B5/assets/e.svg" >/dev/null
r="$(raw $P5 "GET /.%2fassets/e.svg HTTP/1.0\r\nHost: localhost:$P5\r\n\r\n") $(raw $P5 "GET /x/..%2fassets/e.svg HTTP/1.0\r\nHost: localhost:$P5\r\n\r\n")"
[ "$r" = '404 404' ] && ok "attacks: figures folder = program folder: .%2fassets/ and x/..%2fassets/: 404" || bad "attacks: default layout, encoded paths: $r"
c1=$(post "$B5/api/storage?dir=$(enc "$A3/notices")"); c2=$(post "$B5/api/storage?dir=$(enc "$A3/Brand/x")"); c3=$(post "$B5/api/storage?dir=$(enc "$A3/.git")")
[ "$c1$c2$c3" = 400400400 ] && curl -fs "$B5/api/storage" | grep -q '"isDefault": true' && curl -s -X POST "$B5/api/storage?dir=$(enc "$A3/notices")" | grep -q 'inside the SiliCoDraw program' && ok "attacks: a figures folder inside a program folder is refused, with a word why" || bad "attacks: figures folder in the program: $c1 $c2 $c3"
c1=$(post "$B5/api/storage?dir=$(enc "$A3/my figures")"); post --data "$SVG" "$B5/assets/e2.svg" >/dev/null
H=$(curl -sI --max-time 10 "$B5/my%20figures/assets/e2.svg" | tr -d '\r')
if [ "$c1" = 200 ] && printf '%s\n' "$H" | grep -qi '^content-security-policy: sandbox;'; then ok "attacks: a folder of the user's own inside it works, and its pictures are sandboxed under any address"; else bad "attacks: own folder inside the program ($c1): $H"; fi
post "$B5/api/storage?dir=" >/dev/null
if [ "$(uname -s)" != Darwin ]; then   # (macOS would show its dialog; here no display, so nobody can say Yes)
  c1=$(post -H "Origin: $B5" -H 'Sec-Fetch-Site: same-origin' "$B5/api/storage?dir=$(enc "$TMP/elsewhere")")
  [ "$c1" = 400 ] && curl -fs "$B5/api/storage" | grep -q '"isDefault": true' && ok "attacks: SILICODRAW_NO_CONFIRM without --test: the folder is still confirmed (refused here)" || bad "attacks: SILICODRAW_NO_CONFIRM switched the confirmation off ($c1)"
fi
kill "$SRV" 2>/dev/null; wait "$SRV" 2>/dev/null; SRV=''
bounded 150 "$PY" "$A3/serve.py" --no-browser --port $P5 --data "$A3/notices" >"$TMP/server5.log" 2>&1; rc=$?
[ $rc = 1 ] && grep -q 'inside the SiliCoDraw program' "$TMP/server5.log" && [ ! -d "$A3/notices" ] && ok "attacks: --data inside a program folder: refused at the start, with a word why" || bad "attacks: --data in the program folder: exit $rc: $(cat "$TMP/server5.log")"
# R2 (red team): no file under the figures folder is served as a program file, whatever the address and wherever the folder is; R3: a first part
# of the address outside ASCII is refused (a look-alike such as "a\305\277\305\277ets", long s, may open assets/ on macOS)
PAGE='<html><body><script>1</script></body></html>'; LS=$(printf 'a\305\277\305\277ets')
mkdir -p "$A3/lib" "$A3/assets" "$A3/$LS"; printf '%s' "$PAGE" > "$A3/assets/ev.html"; ln -s ../assets/ev.html "$A3/lib/ev.html" 2>/dev/null; printf '%s' "$PAGE" > "$A3/page.html"
printf odd > "$A3/odd..json"; printf '%s' "$SVG" > "$A3/$LS/e.svg"
"$PY" "$A3/serve.py" --no-browser --port $P5 >"$TMP/server5.log" 2>&1 & SRV=$!; wait_up "$B5" || bad "attacks: the copy did not start again"
HL=$(curl -sI --max-time 10 "$B5/lib/ev.html" | tr -d '\r'); HP=$(curl -sI --max-time 10 "$B5/page.html" | tr -d '\r')
r="$(get "$B5/odd..json") $(raw $P5 "GET /a%C5%BF%C5%BFets/e.svg HTTP/1.0\r\nHost: localhost:$P5\r\n\r\n")"
if printf '%s\n' "$HL" | grep -qi '^content-security-policy: sandbox;' && ! printf '%s\n' "$HL" | grep -qi 'script-src' && [ "$r" = '404 404' ] && printf '%s\n' "$HP" | grep -qi "^content-security-policy: default-src 'self'; script-src 'self' 'sha256-"; then
  ok "attacks: figures folder = program folder: a page of assets/ reached through a program address is sandboxed, a .json that is no figure and a look-alike first part are 404, a program page keeps its policy"
else bad "attacks: default layout: lib/ev.html: $(printf '%s\n' "$HL" | grep -i '^content-security'), odd..json and look-alike: $r, page: $(printf '%s\n' "$HP" | grep -i '^content-security' | cut -c1-60)"; fi
c1=$(post "$B5/api/storage?dir=$(enc "$A3/my figures")"); mkdir -p "$A3/my figures/sub"; printf secret > "$A3/my figures/Taxes.txt"; printf '%s' "$PAGE" > "$A3/my figures/evil.html"; printf '%s' "$SVG" > "$A3/my figures/sub/e.svg"
r="$(get "$B5/my%20figures/Taxes.txt") $(get "$B5/my%20figures/evil.html") $(get "$B5/my%20figures/sub/e.svg") $(get "$B5/MY%20FIGURES/Taxes.txt")"
case "$r" in '404 404 404 '*) [ "$c1" = 200 ] && [ "${r##* }" = 404 ] && ok "attacks: a figures folder inside the program folder: its other files are never served as program files ($r)" || bad "attacks: own folder inside the program ($c1): $r";; *) bad "attacks: a figures folder inside the program folder served: $r";; esac
post "$B5/api/storage?dir=" >/dev/null; kill "$SRV" 2>/dev/null; wait "$SRV" 2>/dev/null; SRV=''
# the program inside the figures folder (figures in ~/Documents, SiliCoDraw in ~/Documents/SiliCoDraw): its pages stay program pages
DOCS="$TMP/docs"; mkdir -p "$DOCS/app"; cp "$ROOT/serve.py" "$A3/page.html" "$DOCS/app/"; printf '%s' "$FIG" > "$DOCS/k.json"; P8=$(free_port)
"$PY" "$DOCS/app/serve.py" --no-browser --port $P8 --data "$DOCS" >"$TMP/server8.log" 2>&1 & SRV=$!; wait_up "http://localhost:$P8" || bad "attacks: the copy inside a figures folder did not start"
HP=$(curl -sI --max-time 10 "http://localhost:$P8/page.html" | tr -d '\r'); HK=$(curl -sI --max-time 10 "http://localhost:$P8/k.json" | tr -d '\r')
if printf '%s\n' "$HP" | grep -qi "^content-security-policy: default-src 'self'; script-src 'self' 'sha256-" && printf '%s\n' "$HK" | grep -qi '^content-security-policy: sandbox;' && [ "$(get "http://localhost:$P8/serve.py")" = 200 ]; then ok "attacks: the program inside the figures folder: its pages and files stay the program's, the figures are sandboxed"; else bad "attacks: program inside the figures folder: page $(printf '%s\n' "$HP" | head -1), figure $(printf '%s\n' "$HK" | grep -i '^content-security' | cut -c1-40)"; fi
kill "$SRV" 2>/dev/null; wait "$SRV" 2>/dev/null; SRV=''
# S5: --host says at the start what it opens
P7=$(free_port); "$PY" "$ROOT/serve.py" --no-browser --host 0.0.0.0 --port $P7 --data "$D4" >"$TMP/host.log" 2>&1 & SRV=$!; sleep 1.5
grep -q 'WARNING: --host 0.0.0.0 makes SiliCoDraw reachable' "$TMP/host.log" && ok "attacks: --host warns at the start" || bad "attacks: --host gave no warning: $(cat "$TMP/host.log")"
# S5 (my choice, 2026-11-24): with --host a tool without Origin writes only from this computer; from another address 403, reading and the
# editor's own page still work. Tried through this computer's own network address, when it has one (not in a sandbox without a network)
LAN=$("$PY" -c "import socket;s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM);s.connect(('192.0.2.1',9));print(s.getsockname()[0])" 2>/dev/null || true)
case "$LAN" in ''|127.*) echo "  skip  attacks: --host from another address (this computer has no network address now)";;
  *) curl -s -o /dev/null --max-time 10 -X POST --data "$FIG" "http://localhost:$P7/lan.json"
     r="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -X POST --data "$FIG" "http://localhost:$P7/lan.json") $(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -X POST --data "$FIG" "http://$LAN:$P7/lan.json") $(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -X POST -d '' "http://$LAN:$P7/api/quit") $(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://$LAN:$P7/lan.json") $(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -X POST -H "Origin: http://$LAN:$P7" --data "$FIG" "http://$LAN:$P7/lan.json")"
     [ "$r" = '204 403 403 200 204' ] && ok "attacks: --host: a tool without Origin writes only from this computer ($r)" || bad "attacks: --host from another address: $r (expected 204 403 403 200 204)";;
esac
kill "$SRV" 2>/dev/null; wait "$SRV" 2>/dev/null; SRV=''

# 3c. Home's files at their own paths (item 36, step 5): lab/, tables/, documents/ and the extra files beside the data sets in data/, each
# written, read, listed (api/files?scope=tabs) and deleted (api/delete?scope=tabs) by its exact path, and every way around the rule refused
P10=$(free_port); B10="http://localhost:$P10"; D10="$TMP/data-tabfiles"; mkdir -p "$D10/assets" "$D10/data"
"$PY" "$ROOT/serve.py" --no-browser --port $P10 --data "$D10" >"$TMP/server10.log" 2>&1 & SRV=$!
wait_up "$B10" || { bad "Home's files: the server did not start"; cat "$TMP/server10.log"; }
r=''; for p in lab/notebook/2026/2026-11-27.json lab/registry.json lab/pictures/ab12cd34-picture.jpg lab/trash/20261127T101010-ab12cd/data--x.csv tables/t1.json documents/journals/custom.json data/set.analysis.json data/set.test-2.json data/set.import-1.kept data/set.labels.json; do r="$r $(post --data "{\"p\":\"$p\"}" "$B10/$p")"; done
c=$(post --data 'BEGIN:VCALENDAR' "$B10/exports/sched.ics"); CT=$(curl -fsI "$B10/exports/sched.ics" | tr -d '\r' | grep -i '^content-type:')
[ "$r" = ' 204 204 204 204 204 204 204 204 204 204' ] && [ "$(cat "$D10/lab/notebook/2026/2026-11-27.json")" = '{"p":"lab/notebook/2026/2026-11-27.json"}' ] && [ "$(cat "$D10/data/set.import-1.kept")" = '{"p":"data/set.import-1.kept"}' ] \
  && [ "$c" = 204 ] && printf '%s' "$CT" | grep -qi 'text/calendar' && ok "Home's files: lab/ (4 parts deep), tables/, documents/, data/ extras and exports/*.ics are written at their own paths, folders made" || bad "Home's files: writes:$r ics $c $CT"
H=$(curl -s -D - "$B10/lab/registry.json" | tr -d '\r')
printf '%s\n' "$H" | grep -q '^{"p":"lab/registry.json"}$' && printf '%s\n' "$H" | grep -qi '^content-security-policy: sandbox;' && printf '%s\n' "$H" | grep -qi '^x-content-type-options: nosniff' && printf '%s\n' "$H" | grep -qi '^content-type: application/json' \
  && ok "Home's files: read back, served sandboxed with nosniff like every file of the figures folder" || bad "Home's files: read back: $H"
printf x > "$D10/assets/tabs__lab__old.json"; printf '{}' > "$D10/assets/tabs__index.json"; printf '{"v":1,"links":[]}' > "$D10/assets/tabs__links.json"; printf x > "$D10/lab/registry.json.ab12cd34.tmp"; printf x > "$D10/data/set.csv"; printf x > "$D10/lab/.hidden.json"
L=$(curl -s "$B10/api/files?scope=tabs" | "$PY" -c 'import json, sys; print(" ".join(e["name"] for e in json.load(sys.stdin)))')
[ "$L" = 'assets/tabs__lab__old.json data/set.analysis.json data/set.import-1.kept data/set.labels.json data/set.test-2.json documents/journals/custom.json lab/notebook/2026/2026-11-27.json lab/pictures/ab12cd34-picture.jpg lab/registry.json lab/trash/20261127T101010-ab12cd/data--x.csv tables/t1.json' ] \
  && ok "Home's files: listed by path, sorted (the old flat ones too; not the store's index, the record of placements, a temporary file, a data set or a hidden file)" || bad "Home's files: list: $L"
curl -s "$B10/api/files?scope=data" | grep -q '"set.csv"' && ! curl -s "$B10/api/files?scope=data" | grep -q 'analysis' && ok "Home's files: the data sets' list still shows data sets only" || bad "Home's files: the data sets' list: $(curl -s "$B10/api/files?scope=data")"
r="$(post "$B10/api/delete?scope=tabs&file=lab/trash/20261127T101010-ab12cd/data--x.csv") $(post "$B10/api/delete?scope=tabs&file=lab/trash/20261127T101010-ab12cd/data--x.csv") $(post "$B10/api/delete?scope=tabs&file=assets/tabs__lab__old.json")"
r="$r $(post "$B10/api/delete?scope=tabs&file=assets/tabs__index.json") $(post "$B10/api/delete?scope=tabs&file=assets/tabs__INDEX.json") $(post "$B10/api/delete?scope=tabs&file=data/set.csv") $(post "$B10/api/delete?scope=tabs&file=$NM.json")"
r="$r $(post "$B10/api/delete?scope=tabs&file=assets/tabs__links.json") $(post "$B10/api/delete?scope=tabs&file=assets/tabs__LINKS.json")"
[ "$r" = '204 409 204 409 409 409 409 409 409' ] && [ ! -e "$D10/lab/trash/20261127T101010-ab12cd" ] && [ -d "$D10/lab/trash" ] && [ ! -e "$D10/assets/tabs__lab__old.json" ] && [ -f "$D10/assets/tabs__index.json" ] && [ -f "$D10/assets/tabs__links.json" ] && [ -f "$D10/data/set.csv" ] \
  && ok "Home's files: deleted for good by path (its emptied folder goes), the old flat one too; not the store's index or the record of placements (any case), a data set or a figure" || bad "Home's files: delete: $r"
LF="assets/tabs__lab__trash__20261127T101010-ab12cd__lab--scoring--$(printf 'e%.0s' $(seq 40))--2026-11-27-ab12cd34-added-2.json"; printf x > "$D10/$LF"
r="$(curl -s "$B10/api/files?scope=tabs" | grep -c "$LF") $(post "$B10/api/delete?scope=tabs&file=$LF")"; [ "$r" = '1 204' ] && [ ! -e "$D10/$LF" ] && ok "Home's files: an old flat name longer than 80 characters is listed and deleted (its move can finish)" || bad "Home's files: a long flat name: $r"
# refused: traversal (.., encoded, backslash, absolute), a leading dot, another type or case, too deep, too long, a Windows device name; nothing written
r=''; for p in 'lab/../x.json' 'lab/%2e%2e/x.json' 'lab%2f..%2fx.json' 'lab%5cx.json' 'lab/a..b.json' '%2Flab/x.json' 'lab/.x.json' 'lab/x/.y.json' 'lab/x.js' 'lab/x.html' 'tables/x.txt' 'lab/x.JSON' 'LAB/x.json' 'lab/x_y.json' 'lab/a/b/c/d.json' 'tables/a/b.json' "lab/$(printf 'a%.0s' $(seq 81)).json" "lab/$(printf 'a%.0s' $(seq 70))/$(printf 'b%.0s' $(seq 70))/$(printf 'c%.0s' $(seq 70)).json" 'lab/con.json' 'lab/nul/x.json' 'data/x.json' 'docs/x.json' 'lib/x.json' 'trash/x.json/y.json'; do r="$r $(raw $P10 "POST /$p HTTP/1.0\r\nHost: localhost:$P10\r\nContent-Length: 2\r\n\r\n{}")"; done
[ "$r" = "$(printf ' 404%.0s' $(seq 24))" ] && [ ! -e "$TMP/x.json" ] && [ ! -e "$D10/x.json" ] && [ -z "$(find "$D10" "$ROOT/docs" "$ROOT/lib" -name 'x.json' -o -name 'x.js' -o -name '.x.json' -o -name 'con.json' -o -name 'd.json' | head -1)" ] \
  && ok "Home's files: .., encoded and backslash forms, absolute, leading dot, another type or case, too deep or long, device names, program folders: 404, nothing written" || bad "Home's files: odd paths answered:$r"
r=''; for f in '../x.json' 'lab/../../x.json' 'lab%2F..%2F..%2Fx.json' 'lab\x.json' '/etc/hostname' 'lab/.x.json' "$NM.json" 'assets/my-icons.json'; do r="$r $(post "$B10/api/delete?scope=tabs&file=$f")"; done
[ "$r" = ' 409 409 409 409 409 409 409 409' ] && ok "Home's files: delete refuses any path outside the rule (409)" || bad "Home's files: delete of odd paths:$r"
# sizes: over the limit (64 MB) 413 before it is read, none 411, a negative one 400, a body that breaks off 400 and the file stays
printf keep > "$D10/tables/t2.json"
r="$(raw $P10 "POST /tables/big.json HTTP/1.0\r\nHost: localhost:$P10\r\nContent-Length: 67108865\r\n\r\n{}") $(post -H 'Transfer-Encoding: chunked' --data x "$B10/tables/ch.json") $(raw $P10 "POST /tables/neg.json HTTP/1.0\r\nHost: localhost:$P10\r\nContent-Length: -1\r\n\r\n{}") $(raw $P10 "POST /tables/t2.json HTTP/1.0\r\nHost: localhost:$P10\r\nContent-Length: 100\r\n\r\nabc")"
[ "$r" = '413 411 400 400' ] && [ ! -e "$D10/tables/big.json" ] && [ ! -e "$D10/tables/ch.json" ] && [ "$(cat "$D10/tables/t2.json")" = keep ] && ok "Home's files: too large 413, no length 411, negative 400, broken off 400; the file stays" || bad "Home's files: sizes: $r"
# (review B6, 2026-11-27) an empty body is refused (400) as a figure save refuses one, and the file stays (one request with no Origin wiped a notebook)
printf keep > "$D10/tables/t3.json"
r="$(post --data '' "$B10/tables/t3.json") $(raw $P10 "POST /tables/t3.json HTTP/1.0\r\nHost: localhost:$P10\r\nContent-Length: 0\r\n\r\n") $(post --data '' "$B10/lab/new-empty.json")"
[ "$r" = '400 400 400' ] && [ "$(cat "$D10/tables/t3.json")" = keep ] && [ ! -e "$D10/lab/new-empty.json" ] && ok "Home's files: an empty body is refused (400), the file stays, nothing new is written" || bad "Home's files: empty body: $r"
# (review B8) a ';' in the address before the query, on the routes of Home's files: 404 (urlparse would drop ';params' from the last part); nothing written or deleted
r="$(raw $P10 "POST /lab/semi.json;x HTTP/1.0\r\nHost: localhost:$P10\r\nContent-Length: 2\r\n\r\n{}") $(raw $P10 "GET /tables/t3.json;x HTTP/1.0\r\nHost: localhost:$P10\r\n\r\n") $(raw $P10 "POST /api/delete;x?scope=tabs&file=tables/t3.json HTTP/1.0\r\nHost: localhost:$P10\r\nContent-Length: 0\r\n\r\n") $(raw $P10 "GET /api/files;x?scope=tabs HTTP/1.0\r\nHost: localhost:$P10\r\n\r\n") $(raw $P10 "GET /tables/t3.json?a=;b HTTP/1.0\r\nHost: localhost:$P10\r\n\r\n")"
[ "$r" = '404 404 404 404 200' ] && [ ! -e "$D10/lab/semi.json" ] && [ "$(cat "$D10/tables/t3.json")" = keep ] && ok "Home's files: a ';' in the path is 404 on their routes (write, read, delete, list; a ';' in the query is fine)" || bad "Home's files: ';' in the path: $r"
# (review B10) a folder named like a file of these types is no tab path (lab/Foo.json/x.json beside lab/Foo.json), and a name that differs only in letter case from what
# is there already is refused with 409 on every system (on Windows and macOS they are one file); the same name in its own case is written as before
r="$(post --data '{}' "$B10/lab/Foo.json") $(post --data '{}' "$B10/lab/Foo.json/x.json") $(post --data '{}' "$B10/lab/a.png/x.json") $(post --data '{}' "$B10/documents/j.json/x.json") $(post --data '{}' "$B10/lab/trash/x.csv/y.kept")"
[ "$r" = '204 404 404 404 404' ] && [ -f "$D10/lab/Foo.json" ] && [ ! -e "$D10/lab/a.png" ] && [ ! -e "$D10/documents/j.json" ] && ok "Home's files: a folder named like a file (lab/Foo.json/x.json, a.png/, j.json/, x.csv/) is refused (404), nothing made" || bad "Home's files: folder named like a file: $r"
M=$(curl -s -X POST --data '{"v":2}' "$B10/lab/foo.json"); r="$(post --data '{"v":2}' "$B10/lab/foo.json") $(post --data '{}' "$B10/lab/NOTEBOOK/2026/x.json") $(post --data '{}' "$B10/TABLES/x.json") $(post --data '{"v":3}' "$B10/lab/Foo.json") $(post --data '{}' "$B10/lab/notebook/2026/2026-11-27.JSON")"
[ "$r" = '409 409 404 204 404' ] && [ "$(cat "$D10/lab/Foo.json")" = '{"v":3}' ] && ! ls "$D10/lab" | grep -qx -e foo.json -e NOTEBOOK && printf '%s' "$M" | grep -q 'another letter case' \
  && ok "Home's files: a name that differs only in letter case from one there (file or folder) is refused with 409 and a plain message; its own case is written" || bad "Home's files: letter case: $r / $M"
# (reviews B10, B11) serve.py's tab_put: a failed write takes away the folders it made (not those that were there); a folder pruned between being made and the write is
# made again and the write goes through (once)
mkdir -p "$TMP/tp/lab"
cat > "$TMP/tp.py" <<'EOF'
import importlib.util, os, sys
sys.dont_write_bytecode = True
s = importlib.util.spec_from_file_location('srv', sys.argv[1]); m = importlib.util.module_from_spec(s); d = sys.argv[2]; sys.argv = ['serve.py']; s.loader.exec_module(m)
m.DATA = d; real = m.write_atomic; out = []
def boom(full, body): raise OSError('disk full (made up)')
m.write_atomic = boom
try:
    m.tab_put('lab/n1/n2/x.json', b'{}'); out.append('no-error')
except OSError:
    out.append('error')
out.append('gone' if not os.path.exists(os.path.join(d, 'lab', 'n1')) and os.path.isdir(os.path.join(d, 'lab')) else 'left')
calls = []
def pruned(full, body):
    calls.append(1)
    if len(calls) == 1:
        os.rmdir(os.path.dirname(full)); os.rmdir(os.path.dirname(os.path.dirname(full)))
        raise FileNotFoundError(full)
    real(full, body)
m.write_atomic = pruned
try:
    m.tab_put('lab/p1/p2/y.json', b'{"y":1}'); out.append(open(os.path.join(d, 'lab', 'p1', 'p2', 'y.json')).read())
except OSError as e:
    out.append('error:' + type(e).__name__)
print(' '.join(out), len(calls))
EOF
r=$("$PY" "$TMP/tp.py" "$ROOT/serve.py" "$TMP/tp" 2>&1)
[ "$r" = 'error gone {"y":1} 2' ] && ok "Home's files: a failed write leaves no folder it made; a folder pruned under a write is made again and the write goes through" || bad "Home's files: tab_put: $r"
# (review B10) the tab path rule is the same in serve.py (tab_file), serve.ps1 (Test-TabFile, with pwsh) and, while it is in this copy, the store's (with node)
TP='lab/x.json lab/notebook/2026/2026-11-27.json lab/a/b/c/d.json lab/Foo.json/x.json lab/a.png/b.json lab/a.jsonx/b.json lab/x.JSON/y.json lab/trash/x.csv/y.kept lab/trash/20261127T101010-ab12cd/data--x.csv documents/j.json/x.json documents/journals/custom.json tables/t1.json tables/a/b.json data/s.analysis.json data/s.csv lab/con.json lab/x_y.json lab/..x.json LAB/x.json assets/tabs__lab__x.json assets/tabs__index.json assets/TABS__links.json lab/.x.json'
rp=$("$PY" -c 'import importlib.util, sys
sys.dont_write_bytecode = True
s = importlib.util.spec_from_file_location("srv", sys.argv[1]); m = importlib.util.module_from_spec(s); a = sys.argv[2:]; sys.argv = ["serve.py"]; s.loader.exec_module(m)
print(" ".join(m.tab_file(p) or "-" for p in a))' "$ROOT/serve.py" $TP)
if command -v pwsh >/dev/null 2>&1 && [ -f "$ROOT/serve.ps1" ]; then
  cat > "$TMP/tf.ps1" <<'EOF'
$ast = [Management.Automation.Language.Parser]::ParseFile($args[0], [ref]$null, [ref]$null); $want = @('tSeg', 'tName', 'tabRe', 'tabFlatRe', 'tabIndex', 'tabLinks', 'winDeviceRe')
$code = @($ast.EndBlock.Statements | Where-Object { $_ -is [Management.Automation.Language.AssignmentStatementAst] -and $want -contains $_.Left.VariablePath.UserPath } | ForEach-Object { $_.Extent.Text })
$code += @($ast.FindAll({ param($x) $x -is [Management.Automation.Language.FunctionDefinitionAst] -and $x.Name -eq 'Test-TabFile' }, $false) | ForEach-Object { $_.Extent.Text })
. ([ScriptBlock]::Create($code -join "`n"))
(@($args | Select-Object -Skip 1) | ForEach-Object { $k = Test-TabFile $_; if ($k) { $k } else { '-' } }) -join ' '
EOF
  rs=$(bounded 300 pwsh -NoProfile -File "$TMP/tf.ps1" "$ROOT/serve.ps1" $TP 2>&1 | tr -d '\r')
else rs="$rp"; echo "  skip  the tab path rule in serve.ps1 (no pwsh here)"; fi
rj=x; rq=x
# 
if command -v node >/dev/null 2>&1 && [ -f "$ROOT/lib/silicodraw/tabs.js" ]; then
  rj=$(node -e 'const t = require("fs").readFileSync(process.argv[1], "utf8"), g = n => { const m = t.match(new RegExp("\\n\\s*const " + n + " = [\\s\\S]*?;\\n")); if (!m) throw new Error("no " + n); return m[0]; };
eval(g("T_SEG") + g("SRV_TAB") + g("WIN_DEV") + g("finalOk") + ";globalThis.ok = finalOk"); console.log(process.argv.slice(2).map(p => ok(p) ? "tab" : "-").join(" "))' "$ROOT/lib/silicodraw/tabs.js" $TP 2>&1)
  rq=$(printf '%s' "$rp" | sed 's/flat/-/g')
else echo "  skip  the tab path rule in lib/silicodraw/tabs.js (no node here, or the file is not in this copy)"; fi
# 
[ "$rp" = 'tab tab - - - tab tab - tab - tab tab - tab - - - - - flat - - -' ] && [ "$rs" = "$rp" ] && [ "$rj" = "$rq" ] && ok "Home's files: the path rule is the same in serve.py, serve.ps1 and the store (a folder named like a file refused in all three)" || bad "Home's files: path rule: py $rp / ps1 $rs / js $rj"
# (reviews B6-B11) serve.ps1's own decisions for Home's files, taken out of it and run on made-up folders with pwsh: the length an upload announces (B7: none
# 411 as serve.py, read from the header), a ';' in the path (B8), another letter case (B10), the folders a failed write made (B10) and a pruned one made again
# (B11), and the walk keeping a hard-linked file (B9). On Windows smoke.ps1 runs the same and the routes themselves
if command -v pwsh >/dev/null 2>&1 && [ -f "$ROOT/serve.ps1" ]; then
  cat > "$TMP/units.ps1" <<'EOF'
# serve.ps1's decisions for Home's files, taken out of serve.ps1 itself (its parse tree) and run on made-up folders: reviews B6-B11 (2026-11-27)
$src = $args[0]; $tmp = $args[1]; $res = New-Object Collections.Generic.List[string]
$ast = [Management.Automation.Language.Parser]::ParseFile($src, [ref]$null, [ref]$null); $want = @('tSeg', 'tName', 'tabRe', 'tabFlatRe', 'tabIndex', 'tabLinks', 'winDeviceRe')
$code = @($ast.EndBlock.Statements | Where-Object { $_ -is [Management.Automation.Language.AssignmentStatementAst] -and $want -contains $_.Left.VariablePath.UserPath } | ForEach-Object { $_.Extent.Text })
$fns = @('Test-TabFile', 'Get-BodyVerdict', 'Test-TabSemi', 'Get-TabCase', 'Write-TabFile', 'Test-Reparse', 'Write-Atomic', 'New-Hex')
$code += @($ast.FindAll({ param($x) $x -is [Management.Automation.Language.FunctionDefinitionAst] -and $fns -contains $x.Name }, $false) | ForEach-Object { $_.Extent.Text })
. ([ScriptBlock]::Create($code -join "`n"))
# B7: the length an upload announces, read from the header (none 411, no number 400, too large 413, else 0)
$res.Add('len:' + ((@($null, '', ' ', 'abc', '-1', '1e3', '101', '0', '5', ' 7 ') | ForEach-Object { Get-BodyVerdict $_ 100 }) -join ','))
# B8: a ';' before the query on the routes of Home's files (not on a figure's, not in the query)
$res.Add('semi:' + ((@(@('/lab/x.json;foo', 'lab/x.json;foo', ''), @('/api/delete;x?scope=tabs', 'api/delete;x', 'tabs'), @('/api/files;x?scope=tabs', 'api/files;x', 'tabs'), @('/figure.json;x', 'figure.json;x', ''), @('/tables/t.json?a=;b', 'tables/t.json', ''), @('/api/files;x', 'api/files;x', '')) | ForEach-Object { [int](Test-TabSemi $_[0] $_[1] $_[2]) }) -join ','))
# B10: another letter case beside it (a file, a folder, the top folder)
$b = Join-Path $tmp 'case'; [void][IO.Directory]::CreateDirectory((Join-Path (Join-Path $b 'lab') 'notebook')); [IO.File]::WriteAllText((Join-Path (Join-Path $b 'lab') 'Notes.json'), '{}')
$res.Add('case:' + ((@('lab/notes.json', 'lab/Notes.json', 'lab/NOTEBOOK/x.json', 'lab/notebook/x.json', 'Lab/x.json', 'tables/x.json') | ForEach-Object { $c = Get-TabCase $b $_; if ($c) { $c } else { '-' } }) -join ','))
# B10, B11: a write makes its folders; a failed one takes away those it made (not lab, which was there); a folder pruned under it is made again, once
$w = Join-Path $tmp 'write'; [void][IO.Directory]::CreateDirectory((Join-Path $w 'lab'))
Write-TabFile $w 'lab/a1/a2/x.json' ([byte[]](123, 125)); $ok1 = [IO.File]::ReadAllText([IO.Path]::Combine($w, 'lab', 'a1', 'a2', 'x.json')) -eq '{}'
$orig = ${function:Write-Atomic}
function Write-Atomic($path, $bytes) { throw (New-Object IO.IOException 'disk full (made up)') }
$e1 = 'no-error'; try { Write-TabFile $w 'lab/n1/n2/x.json' ([byte[]](123, 125)) } catch { $e1 = 'error' }
$gone = -not [IO.Directory]::Exists((Join-Path (Join-Path $w 'lab') 'n1')) -and [IO.Directory]::Exists((Join-Path $w 'lab'))
$script:calls = 0
function Write-Atomic($path, $bytes) { $script:calls++; if ($script:calls -eq 1) { [IO.Directory]::Delete((Split-Path $path -Parent)); throw (New-Object IO.DirectoryNotFoundException 'pruned (made up)') }; & $orig $path $bytes }
$e2 = 'ok'; try { Write-TabFile $w 'lab/p1/y.json' ([byte[]](123, 125)) } catch { $e2 = "error $($_.Exception.Message)" }
$ok2 = [IO.File]::Exists([IO.Path]::Combine($w, 'lab', 'p1', 'y.json'))
$res.Add("write:$ok1,$e1,$gone,$e2,$ok2,$($script:calls)")
# B9: the tab walk skips links and other reparse points, not a hard-linked file (which says LinkType HardLink)
$h = Join-Path $tmp 'links'; [void][IO.Directory]::CreateDirectory($h); [IO.File]::WriteAllText((Join-Path $h 'a.json'), '{}')
$hl = 'no-hardlink'; try { New-Item -ItemType HardLink -Path (Join-Path $h 'b.json') -Target (Join-Path $h 'a.json') -ErrorAction Stop | Out-Null; $hl = "$(Test-Reparse (Get-Item -LiteralPath (Join-Path $h 'b.json') -Force))/$((Get-Item -LiteralPath (Join-Path $h 'b.json') -Force).LinkType)" } catch {}
$sl = 'no-symlink'; try { New-Item -ItemType SymbolicLink -Path (Join-Path $h 'c.json') -Target (Join-Path $h 'a.json') -ErrorAction Stop | Out-Null; $sl = "$(Test-Reparse (Get-Item -LiteralPath (Join-Path $h 'c.json') -Force))" } catch {}
$res.Add("reparse:$(Test-Reparse (Get-Item -LiteralPath (Join-Path $h 'a.json') -Force)),$hl,$sl")
$res -join ' '
EOF
  mkdir -p "$TMP/psu"; ru=$(bounded 300 pwsh -NoProfile -File "$TMP/units.ps1" "$ROOT/serve.ps1" "$TMP/psu" 2>&1 | tr -d '\r')
  [ "$ru" = 'len:411,411,411,400,400,400,413,0,0,0 semi:1,1,1,0,0,0 case:notes.json,-,NOTEBOOK,-,Lab,- write:True,error,True,ok,True,2 reparse:False,False/HardLink,True' ] && ok "Home's files: serve.ps1's decisions (length 411/400/413, ';', letter case, folders of a failed write, a pruned folder, hard links) as serve.py's" || bad "Home's files: serve.ps1's decisions: $ru"
else echo "  skip  serve.ps1's decisions for Home's files (no pwsh here)"; fi
# links: a write never goes through a symbolic link (a folder or the file itself), a delete neither; a read or the list never shows what it leads to
mkdir -p "$TMP/far-lab"; printf mine > "$TMP/far-lab/x.json"; printf mine > "$TMP/far-t.json"; mkdir -p "$D10/lab"; ln -s "$TMP/far-lab" "$D10/lab/linked" 2>/dev/null; ln -s "$TMP/far-t.json" "$D10/tables/lnk.json" 2>/dev/null
r="$(post --data evil "$B10/lab/linked/x.json") $(post --data evil "$B10/lab/linked/new.json") $(post --data evil "$B10/tables/lnk.json") $(post "$B10/api/delete?scope=tabs&file=lab/linked/x.json") $(post "$B10/api/delete?scope=tabs&file=tables/lnk.json") $(get "$B10/lab/linked/x.json") $(get "$B10/tables/lnk.json")"
L=$(curl -s "$B10/api/files?scope=tabs")
[ "$r" = '403 403 403 403 403 404 404' ] && [ "$(cat "$TMP/far-lab/x.json")" = mine ] && [ ! -e "$TMP/far-lab/new.json" ] && [ "$(cat "$TMP/far-t.json")" = mine ] && ! printf '%s' "$L" | grep -q 'linked\|lnk' \
  && ok "Home's files: no write, delete or read through a linked folder or file (403 / 404), nor in the list" || bad "Home's files: links: $r / $L"
rm -f "$D10/lab/linked" "$D10/tables/lnk.json"; mkdir -p "$TMP/far-tables"; printf mine > "$TMP/far-tables/y.json"; rm -rf "$D10/tables"; ln -s "$TMP/far-tables" "$D10/tables"
r="$(post --data evil "$B10/tables/x.json") $(post "$B10/api/delete?scope=tabs&file=tables/y.json") $(get "$B10/tables/y.json")"; L=$(curl -s "$B10/api/files?scope=tabs")
[ "$r" = '403 403 404' ] && [ ! -e "$TMP/far-tables/x.json" ] && [ -f "$TMP/far-tables/y.json" ] && ! printf '%s' "$L" | grep -q 'tables/y' && ok "Home's files: a whole folder (tables/) that is a link: no write or delete (403), no read, not listed" || bad "Home's files: tables/ a link: $r / $L"; rm -f "$D10/tables"
# the editor's page only: another site, another port of this computer, same-site, a foreign Host: refused, nothing written or deleted
r="$(post -H 'Origin: https://evil.example' --data x "$B10/lab/o.json") $(post -H "Origin: http://localhost:$((P10 + 1))" --data x "$B10/lab/o.json") $(post -H 'Sec-Fetch-Site: same-site' --data x "$B10/lab/o.json") $(post -H 'Sec-Fetch-Site: cross-site' "$B10/api/delete?scope=tabs&file=lab/registry.json") $(post -H "Host: evil.example:$P10" --data x "$B10/lab/o.json")"
r2="$(post -H "Origin: http://localhost:$P10" -H 'Sec-Fetch-Site: same-origin' --data '{}' "$B10/lab/own.json") $(get -H 'Sec-Fetch-Site: cross-site' -H 'Sec-Fetch-Mode: no-cors' -H 'Sec-Fetch-Dest: image' "$B10/lab/registry.json") $(get -H 'Sec-Fetch-Site: cross-site' "$B10/api/files?scope=tabs")"
[ "$r" = '403 403 403 403 403' ] && [ "$r2" = '204 403 403' ] && [ ! -e "$D10/lab/o.json" ] && [ -f "$D10/lab/registry.json" ] && ok "Home's files: only from the editor's own page or a tool (another site, port, same-site, foreign Host: 403; another site cannot read or list)" || bad "Home's files: origin: $r / $r2"
# Delete for good of a figure keeps a picture that a document still names (documents/ is searched like the figures)
mkdir -p "$D10/trash" "$D10/documents"; printf '{"version":4,"objects":[{"id":"a","type":"image","src":"assets/%s-docpic.png"},{"id":"b","type":"image","src":"assets/%s-own.png"}]}' "$NM" "$NM" > "$D10/trash/$NM-d.json"
printf x > "$D10/assets/$NM-docpic.png"; printf x > "$D10/assets/$NM-own.png"; printf '{"blocks":[{"t":"pic","src":"assets/%s-docpic.png"}]}' "$NM" > "$D10/documents/paper.json"
ANS=$(curl -s -X POST "$B10/api/delete?file=$NM-d.json&with=leftovers")
[ "$ANS" = '{"assets": 1, "exports": 0, "bytes": 1, "doubt": []}' ] && [ -f "$D10/assets/$NM-docpic.png" ] && [ ! -e "$D10/assets/$NM-own.png" ] && ok "Home's files: Delete for good keeps a picture a document names" || bad "Home's files: leftovers with a document: $ANS"
curl -s "$B10/api/storage?brief=1" | grep -q '"tabFiles": 1' && ok "Home's files: api/storage says the server takes them (tabFiles)" || bad "Home's files: no tabFiles in api/storage"
kill "$SRV" 2>/dev/null; wait "$SRV" 2>/dev/null; SRV=''

# (item 42) the record of placements (the Home tabs' trust rule, assets/tabs__links.json to the editor) is kept in this user's settings folder, one file
# per figures folder (placements/<sha256 of the folder's real path>.json beside the server id), never in the figures folder: a folder copied from someone
# else brings no placements that count as this user's. The one-time move takes an earlier record out of the folder a server starts with from its own
# setting, once per user; never from a --data folder or from a folder chosen later. serve.ps1 the same: with pwsh on Linux below, on Windows smoke.ps1
REC='{"v":1,"links":[{"t":"Ab12Cd34Ef56Gh78","tab":"tables","src":"tables/t.json","file":"f.json","el":"e1","at":""}]}'
FOREIGN='{"v":1,"links":[{"t":"Zz99Yy88Xx77Ww66","tab":"tables","src":"tables/t.json","file":"f.json","el":"e1","at":""}]}'
lkey() { "$PY" -c 'import hashlib, os, sys; print(hashlib.sha256(os.path.realpath(sys.argv[1]).encode("utf-8")).hexdigest())' "$1"; }
perm() { stat -c %a "$1" 2>/dev/null || stat -f %Lp "$1"; }
up42() { i=0; until curl -fs --max-time 5 "$1/api/storage?brief=1" >/dev/null 2>&1; do i=$((i+1)); [ $i -gt 120 ] && return 1; sleep 0.5; done; }
stop42() { kill "$SRV" 2>/dev/null; wait "$SRV" 2>/dev/null; SRV=''; }
H42="$TMP/home42"; D42="$TMP/figs42"; mkdir -p "$H42/.config" "$D42/assets"; P42=$(free_port); B42="http://localhost:$P42"; PL42="$H42/.config/SiliCoDraw/placements"
XDG_CONFIG_HOME="$H42/.config" HOME="$H42" "$PY" "$ROOT/serve.py" --no-browser --port $P42 --data "$D42" >"$TMP/server42.log" 2>&1 & SRV=$!
up42 "$B42" || { bad "record of placements: the server did not start"; cat "$TMP/server42.log"; }
LF="$PL42/$(lkey "$D42").json"
r="$(get "$B42/assets/tabs__links.json") $(post --data "$REC" "$B42/assets/tabs__links.json") $(post --data '' "$B42/assets/tabs__links.json") $(post -H 'Origin: https://evil.example' --data x "$B42/assets/tabs__links.json")"
g1=$(curl -s "$B42/assets/tabs__links.json"); g2=$(curl -s "$B42/assets/TABS__Links.json"); H=$(curl -s -D - -o /dev/null "$B42/assets/tabs__links.json" | tr -d '\r')
[ "$r" = '404 204 400 403' ] && [ "$g1" = "$REC" ] && [ "$g2" = "$REC" ] && [ "$(cat "$LF" 2>/dev/null)" = "$REC" ] && [ "$(perm "$LF")" = 600 ] && [ "$(perm "$PL42")" = 700 ] && [ -z "$(ls -A "$D42/assets")" ] \
  && printf '%s\n' "$H" | grep -qi '^content-security-policy: sandbox;' && printf '%s\n' "$H" | grep -qi '^content-type: application/json' && [ ! -e "$PL42/moved-from-folder" ] \
  && ok "record of placements: kept in the settings folder (placements/<folder key>.json, this user only), never in the figures folder; read back at its old address in any case" || bad "record of placements: where it lives: $r / $g1 / $(ls -la "$PL42" "$D42/assets" 2>&1 | tr '\n' ' ')"
# (bug round 11) a look-alike of its address (a long s, a dotless i, the Kelvin sign), which a disk that folds case by Unicode rules may take for the
# folder's old record, is refused both ways (404) and nothing is written
r="$(get "$B42/assets/tabs__link%C5%BF.json") $(post --data "$FOREIGN" "$B42/assets/tabs__link%C5%BF.json") $(post --data "$FOREIGN" "$B42/assets/tabs__l%C4%B1nks.json") $(post --data "$FOREIGN" "$B42/assets/tabs__lin%E2%84%AAs.json")"
[ "$r" = '404 404 404 404' ] && [ -z "$(ls -A "$D42/assets")" ] && [ "$(cat "$LF" 2>/dev/null)" = "$REC" ] \
  && ok "record of placements: Unicode look-alikes of its address are refused, read and write (bug round 11)" || bad "record of placements: look-alikes: $r / $(ls -A "$D42/assets" | tr '\n' ' ')"
# (bug round 11) names Windows keeps for devices (con, prn, aux, nul, com1-9, lpt1-9, with a type, any case, a superscript digit): a new figure, picture,
# export or data set of that name is refused with a reason (400), and a rename to one; a figure already there of that name is still saved, and names that
# only start like one are fine
printf '{}' > "$D42/lpt1.json"
r="$(post --data '{"a":1}' "$B42/con.json") $(post --data '{"a":1}' "$B42/Nul.v2.json") $(post --data '{"a":1}' "$B42/COM%C2%B9.json") $(post --data x "$B42/assets/aux.png") $(post --data x "$B42/exports/prn.pdf") $(post --data 'a,b' "$B42/data/lpt9.csv")"
r="$r $(post --data '{"a":2}' "$B42/lpt1.json") $(post --data '{"a":1}' "$B42/concert.json") $(post "$B42/api/rename?from=concert.json&to=con.json") $(post "$B42/api/rename?from=concert.json&to=console.json")"
why=$(curl -s -X POST --data '{"a":1}' "$B42/aux.json")
[ "$r" = '400 400 400 400 400 400 204 204 400 204' ] && [ "$(cat "$D42/lpt1.json")" = '{"a":2}' ] && [ -f "$D42/console.json" ] && [ ! -e "$D42/con.json" ] && [ ! -e "$D42/assets/aux.png" ] && printf '%s' "$why" | grep -q 'Windows keeps this name for a device' \
  && ok "names Windows keeps for devices: a new figure, picture, export or data set and a rename to one refused with a reason; one already there still saved (bug round 11)" || bad "Windows device names: $r / $why"
rm -f "$D42/lpt1.json" "$D42/console.json"; rm -rf "$D42/history" "$D42/exports" "$D42/data"
# a copy of that folder (as given to someone else, or taken over from them) and a folder that brings a record of its own: neither counts as this user's
stop42; cp -R "$D42" "$TMP/copy42"; mkdir -p "$TMP/theirs42/assets"; printf '%s' "$FOREIGN" > "$TMP/theirs42/assets/tabs__links.json"
XDG_CONFIG_HOME="$H42/.config" HOME="$H42" "$PY" "$ROOT/serve.py" --no-browser --port $P42 --data "$TMP/theirs42" >"$TMP/server42.log" 2>&1 & SRV=$!
up42 "$B42"; r="$(get "$B42/assets/tabs__links.json")"; stop42
XDG_CONFIG_HOME="$H42/.config" HOME="$H42" "$PY" "$ROOT/serve.py" --no-browser --port $P42 --data "$TMP/copy42" >"$TMP/server42.log" 2>&1 & SRV=$!
up42 "$B42"; r="$r $(get "$B42/assets/tabs__links.json") $(post --data "$FOREIGN" "$B42/assets/tabs__links.json")"; stop42
[ "$r" = '404 404 204' ] && [ "$(cat "$TMP/theirs42/assets/tabs__links.json")" = "$FOREIGN" ] && [ "$(cat "$LF")" = "$REC" ] && [ "$(cat "$PL42/$(lkey "$TMP/copy42").json")" = "$FOREIGN" ] && [ ! -e "$PL42/moved-from-folder" ] && [ ! -e "$TMP/copy42/assets/tabs__links.json" ] \
  && ok "record of placements: a copied folder brings no placements, a folder's own record is never read or moved (--data), each folder has its own" || bad "record of placements: copied folder: $r"
# the one-time move: a program folder whose chosen figures folder holds an earlier record; a fresh home (no move made yet)
A42="$TMP/app42"; M42="$TMP/mine42"; T42="$TMP/taken42"; H43="$TMP/home43"; mkdir -p "$A42" "$M42/assets" "$T42/assets" "$H43/.config"; cp "$ROOT/serve.py" "$A42/"
printf '%s' "$REC" > "$M42/assets/tabs__links.json"; printf '%s' "$FOREIGN" > "$T42/assets/tabs__links.json"; printf '%s' "$M42" > "$A42/.silicodraw-folder"; PL43="$H43/.config/SiliCoDraw/placements"
XDG_CONFIG_HOME="$H43/.config" HOME="$H43" "$PY" "$A42/serve.py" --no-browser --port $P42 >"$TMP/server43.log" 2>&1 & SRV=$!
up42 "$B42"; g1=$(curl -s "$B42/assets/tabs__links.json")
[ "$g1" = "$REC" ] && [ ! -e "$M42/assets/tabs__links.json" ] && [ "$(cat "$PL43/$(lkey "$M42").json" 2>/dev/null)" = "$REC" ] && [ -f "$PL43/moved-from-folder" ] && grep -q 'record of where the Home tabs placed things.*moved' "$TMP/server43.log" \
  && ok "record of placements: the one-time move takes an earlier record out of the chosen figures folder into the settings folder, and says so" || bad "record of placements: one-time move: $g1 / $(ls -A "$M42/assets" "$PL43" 2>&1 | tr '\n' ' ') / $(cat "$TMP/server43.log")"
ENC42=$("$PY" -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "$T42")
r="$(post "$B42/api/storage?dir=$ENC42") $(get "$B42/assets/tabs__links.json")"; stop42
XDG_CONFIG_HOME="$H43/.config" HOME="$H43" "$PY" "$A42/serve.py" --no-browser --port $P42 >"$TMP/server43.log" 2>&1 & SRV=$!
up42 "$B42"; r="$r $(get "$B42/assets/tabs__links.json")"; stop42
[ "$r" = '200 404 404' ] && [ "$(cat "$T42/assets/tabs__links.json")" = "$FOREIGN" ] && [ ! -e "$PL43/$(lkey "$T42").json" ] && [ "$(cat "$A42/.silicodraw-folder")" = "$(cd "$T42" && pwd -P)" ] \
  && ok "record of placements: a folder chosen later keeps its own record out, also when the server starts with it (the move is made once per user)" || bad "record of placements: later folder: $r / $(ls -A "$PL43" | tr '\n' ' ')"
# serve.ps1 (pwsh on Linux answers these routes; its files are 404 here, so only the record's routes and the start are checked): the same place, the same key,
# the same one-time move. LOCALAPPDATA is the settings folder serve.ps1 reads first
if command -v pwsh >/dev/null 2>&1 && [ -f "$ROOT/serve.ps1" ] && [ "$(uname -s)" = Linux ]; then
  L44="$TMP/la44"; D44="$TMP/figs44"; mkdir -p "$L44" "$D44/assets"; printf '%s' "$FOREIGN" > "$D44/assets/tabs__links.json"
  HOME="$H42" LOCALAPPDATA="$L44" pwsh -NoProfile -File "$ROOT/serve.ps1" -port $P42 -data "$D44" >"$TMP/server44.log" 2>&1 & SRV=$!
  if up42 "$B42"; then
    r="$(get "$B42/assets/tabs__links.json") $(post --data "$REC" "$B42/assets/tabs__links.json") $(post -H 'Content-Length: 0' "$B42/assets/tabs__links.json")"; g1=$(curl -s "$B42/assets/TABS__links.json")
    r44="$(get "$B42/assets/tabs__link%C5%BF.json") $(post --data "$FOREIGN" "$B42/assets/tabs__l%C4%B1nks.json") $(post --data "$FOREIGN" "$B42/assets/tabs__lin%E2%84%AAs.json") $(post --data '{"a":1}' "$B42/con.json") $(post --data '{"a":1}' "$B42/COM%C2%B9.json") $(post --data x "$B42/assets/aux.png")"
    printf '{}' > "$D44/lpt1.json"; r44="$r44 $(post --data '{"a":2}' "$B42/lpt1.json") $(post --data '{"a":1}' "$B42/concert.json") $(post --data '' "$B42/api/rename?from=concert.json&to=nul.json")"; why=$(curl -s -X POST --data '{"a":1}' "$B42/aux.json"); stop42
    [ "$r44" = '404 404 404 400 404 400 204 204 400' ] && [ "$(cat "$D44/lpt1.json")" = '{"a":2}' ] && [ ! -e "$D44/con.json" ] && [ "$(ls -A "$D44/assets")" = tabs__links.json ] && printf '%s' "$why" | grep -q 'Windows keeps this name for a device' \
      && ok "serve.ps1: look-alikes of the record of placements refused; Windows device names refused for new files and renames, one already there still saved (bug round 11; COM + a superscript one is no figure name there at all: .NET's \\w has no superscripts, 404)" || bad "serve.ps1: look-alikes and device names: $r44 / $why"
    [ "$r" = '404 204 400' ] && [ "$g1" = "$REC" ] && [ "$(cat "$L44/SiliCoDraw/placements/$(lkey "$D44").json" 2>/dev/null)" = "$REC" ] && [ "$(cat "$D44/assets/tabs__links.json")" = "$FOREIGN" ] && [ ! -e "$L44/SiliCoDraw/placements/moved-from-folder" ] \
      && ok "record of placements: serve.ps1 keeps it in the settings folder under the same key as serve.py; a folder's own record is not read or moved (-data)" || bad "record of placements: serve.ps1: $r / $g1 / $(ls -A "$L44/SiliCoDraw/placements" 2>&1 | tr '\n' ' ')"
    A44="$TMP/app44"; M44="$TMP/mine44"; L45="$TMP/la45"; mkdir -p "$A44" "$M44/assets" "$L45"; cp "$ROOT/serve.ps1" "$A44/"; printf '%s' "$REC" > "$M44/assets/tabs__links.json"; printf '%s' "$M44" > "$A44/.silicodraw-folder"
    HOME="$H42" LOCALAPPDATA="$L45" pwsh -NoProfile -File "$A44/serve.ps1" -port $P42 >"$TMP/server45.log" 2>&1 & SRV=$!
    up42 "$B42"; g1=$(curl -s "$B42/assets/tabs__links.json"); stop42
    printf '%s' "$FOREIGN" > "$T42/assets/tabs__links.json"; printf '%s' "$T42" > "$A44/.silicodraw-folder"
    HOME="$H42" LOCALAPPDATA="$L45" pwsh -NoProfile -File "$A44/serve.ps1" -port $P42 >"$TMP/server46.log" 2>&1 & SRV=$!
    up42 "$B42"; r="$(get "$B42/assets/tabs__links.json")"; stop42
    [ "$g1" = "$REC" ] && [ ! -e "$M44/assets/tabs__links.json" ] && [ "$(cat "$L45/SiliCoDraw/placements/$(lkey "$M44").json" 2>/dev/null)" = "$REC" ] && grep -q 'record of where the Home tabs placed things.*moved' "$TMP/server45.log" \
      && [ "$r" = 404 ] && [ "$(cat "$T42/assets/tabs__links.json")" = "$FOREIGN" ] && ok "record of placements: serve.ps1's one-time move, once per user (a folder chosen later keeps its record out)" || bad "record of placements: serve.ps1's move: $g1 / $r / $(cat "$TMP/server45.log")"
  else bad "record of placements: serve.ps1 did not start under pwsh"; cat "$TMP/server44.log"; stop42; fi
else echo "  skip  record of placements: serve.ps1's routes (pwsh on Linux only; on Windows smoke.ps1 checks them)"; fi
# (item 109) every name api/files lists opens: a figure file whose name the servers' name rule refuses (a Dropbox conflict copy "fig (Ann's conflicted copy
# 2026-12-10).json", "fig (1).json", "fig copy.json") was listed and answered 404. Only api/files?scope=unopenable lists it, with where it is ('', archive, trash),
# and Home names it in a note; the rule itself is not widened (the Dropbox name still answers 404). OneDrive's and Syncthing's conflict names are figure names
# and open. No folder named x.json, no name starting with a dot (macOS's ._fig.json) in either list. serve.ps1 the same (pwsh on Linux answers the lists)
D109="$TMP/figs109"; H109="$TMP/home109"; mkdir -p "$D109/archive" "$D109/trash" "$D109/dir.json" "$H109/.config"; P109=$(free_port); B109="http://localhost:$P109"
for n in fig.json "fig (Ann's conflicted copy 2026-12-10).json" fig-DESKTOP-AB12CD.json fig.sync-conflict-20261210-123456-ABCDEFG.json "fig (1).json" "fig copy.json" ._fig.json archive/ok.json "archive/a (Ann's conflicted copy 2026-12-10).json" trash/t.json; do
  printf '{"version":4,"objects":[]}' > "$D109/$n"; done
lists109() { for q in '' '?scope=archive' '?scope=trash' '?scope=unopenable'; do curl -s --max-time 10 "$1/api/files$q" | tr -d '\r\n'; echo; done | "$PY" -c 'import json, sys
print(" | ".join(",".join(e["name"] + ("@" + e["where"] if "where" in e else "") for e in json.loads(l)) for l in sys.stdin))' 2>&1; }
X109="fig-DESKTOP-AB12CD.json,fig.json,fig.sync-conflict-20261210-123456-ABCDEFG.json | ok.json | t.json | fig (1).json@,fig (Ann's conflicted copy 2026-12-10).json@,fig copy.json@,a (Ann's conflicted copy 2026-12-10).json@archive"
XDG_CONFIG_HOME="$H109/.config" HOME="$H109" "$PY" "$ROOT/serve.py" --no-browser --port $P109 --data "$D109" >"$TMP/server109.log" 2>&1 & SRV=$!
if wait_up "$B109"; then
  r109=$(lists109 "$B109")
  o109=''; for n in $(curl -s "$B109/api/files" | "$PY" -c 'import json, sys, urllib.parse; print(" ".join(urllib.parse.quote(e["name"], safe="") for e in json.load(sys.stdin)))'); do o109="$o109 $(get "$B109/$n")"; done
  o109="$o109 / $(get "$B109/$(enc "fig (Ann's conflicted copy 2026-12-10).json")")"; stop42
  [ "$r109" = "$X109" ] && [ "$o109" = ' 200 200 200 / 404' ] && ok "a sync program's conflict copy: every name api/files lists opens; a name the rule refuses (Dropbox's) is listed only by scope=unopenable, for Home's note; OneDrive's and Syncthing's open (item 109)" || bad "conflict copies (item 109): $r109 / opens:$o109"
  if command -v pwsh >/dev/null 2>&1 && [ -f "$ROOT/serve.ps1" ] && [ "$(uname -s)" = Linux ]; then
    mkdir -p "$TMP/la109"; HOME="$H109" LOCALAPPDATA="$TMP/la109" pwsh -NoProfile -File "$ROOT/serve.ps1" -port $P109 -data "$D109" >"$TMP/server109ps.log" 2>&1 & SRV=$!
    if up42 "$B109"; then s109=$(lists109 "$B109"); stop42
      [ "$s109" = "$X109" ] && ok "a sync program's conflict copy: serve.ps1 lists the same as serve.py, in api/files and in scope=unopenable (item 109)" || bad "conflict copies (item 109): serve.ps1 lists $s109"
    else bad "conflict copies (item 109): serve.ps1 did not start under pwsh"; cat "$TMP/server109ps.log"; stop42; fi
  else echo "  skip  conflict copies (item 109): serve.ps1's lists (pwsh on Linux only; on Windows smoke.ps1 checks them)"; fi
else bad "conflict copies (item 109): the server did not start"; cat "$TMP/server109.log"; stop42; fi

# 4. installer (into a temporary home) and the updater's dry run
if [ "${SILICODRAW_TEST_ONLINE:-1}" != 0 ] || [ -n "${SILICODRAW_TEST_ZIP:-}" ]; then
  if SILICODRAW_DIR="$TMP/inst/SiliCoDraw" SILICODRAW_ZIP_URL="${SILICODRAW_TEST_ZIP:-}" SILICODRAW_NO_START=1 HOME="$TMP/home" sh "$ROOT/install.sh" </dev/null; then
    [ -f "$TMP/inst/SiliCoDraw/figure-editor.html" ] && ok "installer: files in place" || bad "installer: editor missing"
    [ -x "$TMP/inst/SiliCoDraw/Start SiliCoDraw.command" ] && ok "installer: launcher executable" || bad "installer: launcher not executable"
    if [ "$(uname -s)" = Darwin ]; then xattr -p com.apple.quarantine "$TMP/inst/SiliCoDraw/start.sh" >/dev/null 2>&1 && bad "installer: files quarantined" || ok "installer: no quarantine flag"; fi
    echo '{"version":4,"objects":[]}' > "$TMP/inst/SiliCoDraw/my-figure.json"
    SILICODRAW_DIR="$TMP/inst/SiliCoDraw" SILICODRAW_ZIP_URL="${SILICODRAW_TEST_ZIP:-}" SILICODRAW_NO_START=1 HOME="$TMP/home" sh "$ROOT/install.sh" </dev/null >/dev/null 2>&1
    [ -f "$TMP/inst/SiliCoDraw/my-figure.json" ] && ok "installer: second run keeps the user's figures" || bad "installer: second run lost a figure"
  else bad "installer failed"; fi
fi
if [ "${SILICODRAW_TEST_ONLINE:-1}" != 0 ]; then
  if "$PY" "$ROOT/update.py" --check --yes --force </dev/null >"$TMP/upd.log" 2>&1; then ok "updater --check"; else bad "updater --check: $(tail -5 "$TMP/upd.log")"; fi
  # round 4 red team, R11: the CDN copies the editor falls back to are the bytes it pins (MJ_SRI, the 34 MJ_EXT, LIB_QR, LIB_PPTX); the hashes
  # were made from lib/, which CI has, so the CDN path never runs there. Online only (the same switch as the updater check above)
  X=$("$PY" - "$ROOT/figure-editor.html" <<'EOF'
import base64, hashlib, re, sys, time, urllib.request
h = open(sys.argv[1], encoding='utf-8').read()
cdn = re.search(r"MJ_CDN='(https://[^']+)'", h).group(1); want = {cdn: re.search(r"MJ_SRI='(sha384-[^']+)'", h).group(1)}
ext = dict(re.findall(r"(\w+):'(sha384-[A-Za-z0-9+/=]+)'", re.search(r"const MJ_EXT=\{([^}]*)\}", h).group(1)))
want.update({cdn.rsplit('/', 1)[0] + '/input/tex/extensions/%s.js' % n: v for n, v in ext.items()})
want.update({u: s for u, s in re.findall(r"cdn:'(https://[^']+)',sri:'(sha384-[^']+)'", h)})
bad = []
for u, s in sorted(want.items()):
    for k in range(3):
        try:
            b = urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'SiliCoDraw-tests'}), timeout=30).read(); break
        except Exception as e:
            b = None; err = str(e); time.sleep(2)
    if b is None: bad.append('%s (%s); not tried further' % (u, err)); break   # (no connection: one address says it)
    if 'sha384-' + base64.b64encode(hashlib.sha384(b).digest()).decode() != s: bad.append(u + ' (other bytes)')
print('ok %d' % len(want) if len(ext) == 34 and len(want) == 37 and not bad else 'bad %d urls, %d extensions: %s' % (len(want), len(ext), '; '.join(bad[:6])))
EOF
)
  case "$X" in 'ok 37') ok "CDN: MathJax, its 34 TeX extensions, PptxGenJS and qrcode-generator on the CDNs are the bytes the editor pins (SHA-384)";; *) bad "CDN copies and the editor's hashes: $X";; esac
fi

# 5. the updater, the installer and the launcher against attacks (2026-11-24, security round 3), offline: small scratch installs in
# $TMP, fake releases through the test hook (file://); each check also looks at what must stay as it was (the figures, files outside)
U="$TMP/attack"; mkdir -p "$U/home"
# privacy, round 5, F5: the report link's text hides paths however an error spells them (quoted with doubled backslashes, another letter case, / for \,
# an 8.3 home), the user name in any case, and keeps the rest (a web address). The same strings as smoke.ps1 tries on update.ps1's Get-Sanitized
r=$("$PY" - "$ROOT/update.py" <<'EOF'
import importlib.util, getpass, os, sys
sys.dont_write_bytecode = True
s = importlib.util.spec_from_file_location('upd', sys.argv[1]); m = importlib.util.module_from_spec(s); sys.argv = ['update.py']; s.loader.exec_module(m)
m.ROOT = 'X:\\Users\\Alex Smith\\SiliCoDraw'; os.path.expanduser = lambda p: 'X:\\Users\\Alex Smith'; getpass.getuser = lambda: 'asmith'
cases = [("FileNotFoundError(2, 'No such file or directory') 'X:\\\\Users\\\\Alex Smith\\\\SiliCoDraw\\\\thesis-reviewer-2-reply.json'", "FileNotFoundError(2, 'No such file or directory') '<path>'"),
         ("[Errno 13] Permission denied: x:\\users\\alex smith\\siliCoDraw\\x.json", "[Errno 13] Permission denied: <folder>\\x.json"),
         ("copy failed at X:\\Users\\ALEXSM~1\\AppData\\Local\\Temp\\x and X:\\\\Users\\\\Other\\\\y and user ASMITH", "copy failed at ~\\AppData\\Local\\Temp\\x and ~\\\\y and user <user>"),
         ("unquoted X:/Users/Alex Smith/SiliCoDraw/figure.json done; url https://github.com/Alex-D-C/SiliCoDraw kept", "unquoted <folder>/figure.json done; url https://github.com/Alex-D-C/SiliCoDraw kept"),
         ("locked: X:\\Users\\Bob Jones\\Documents\\talk.json", "locked: ~\\Documents\\talk.json"),
         ("copy failed: D:\\Lab Share\\figures\\grant-renewal.json", "copy failed: <path>"),
         ("in E:\\Dropbox (Smith Lab)\\figures\\thesis.json; ok 'x'", "in <path>'x'"),
         ("gone: \\\\server\\share\\alex\\fig.json", "gone: <path>")]
bad = [(a, m.sanitize(a, fold=True)) for a, want in cases if m.sanitize(a, fold=True) != want]
m.ROOT = '/home/alex/SiliCoDraw'; os.path.expanduser = lambda p: '/home/alex'; getpass.getuser = lambda: 'alex'
t = m.sanitize("OSError: [Errno 28] No space left on device: '/home/alex/SiliCoDraw/grant-draft.json' in /home/alex/SiliCoDraw/x", fold=False)
if t != "OSError: [Errno 28] No space left on device: '<path>' in <folder>/x": bad.append(('linux', t))
print('ok' if not bad else 'bad %r' % bad)
EOF
)
[ "$r" = ok ] && ok "privacy: the updater's report link hides quoted, doubled, other-case and 8.3 paths and the user name" || bad "privacy: updater report sanitizer: $r"
mkrel() { "$PY" -c 'import sys, zipfile   # mkrel <zip> [<name> <content>]...: a fake release in SiliCoDraw-main/, as GitHub makes it
z = zipfile.ZipFile(sys.argv[1], "w", zipfile.ZIP_DEFLATED); t = "SiliCoDraw-main/"
z.writestr(t + "figure-editor.html", "x" * 120000); z.writestr(t + "serve.py", "# new server\n"); z.writestr(t + "README.md", "new readme\n")
a = sys.argv[2:]
for n, c in zip(a[0::2], a[1::2]): z.writestr(t + n, c)
z.close()' "$@"; }
mkinst() { mkdir -p "$1/assets" "$1/notices"; printf 'old editor' > "$1/figure-editor.html"; printf '# old server\n' > "$1/serve.py"; printf '#!/bin/sh\n' > "$1/start.sh"
  cp "$ROOT/update.py" "$1/"; printf '{"mine": 1}' > "$1/figure.json"; printf '{"mine": 2}' > "$1/assets/my-icons.json"; }
figs_ok() { [ "$(cat "$1/figure.json")" = '{"mine": 1}' ] && [ "$(cat "$1/assets/my-icons.json")" = '{"mine": 2}' ]; }
upd() { d=$1; shift; SILICODRAW_ZIP_URL="file://$Z" HOME="$U/home" "$PY" "$d/update.py" --yes "$@" </dev/null >"$U/log" 2>&1; }
said() { grep -q "$1" "$U/log"; }
Z="$U/rel.zip"; mkrel "$Z"
# a planted rollback journal: "..", an absolute path, a figure and assets/ are neither put back nor removed
I="$U/journal"; mkinst "$I"; mkdir -p "$I/updates" "$U/outside"; printf victim > "$U/outside/victim.txt"; printf victim > "$U/outside/victim2.txt"
printf '{"backup": "backup-2026-01-01_00-00-00", "new": ["../outside/victim.txt", "%s", "figure.json", "assets/my-icons.json"], "applied": ["../outside/victim.txt", "%s", "figure.json", "assets/my-icons.json"]}' "$U/outside/victim2.txt" "$U/outside/victim2.txt" > "$I/updates/in-progress.json"
if upd "$I" && [ -f "$U/outside/victim.txt" ] && [ -f "$U/outside/victim2.txt" ] && figs_ok "$I" && said 'skipped' && [ ! -e "$I/updates/in-progress.json" ] && grep -q 'new server' "$I/serve.py"; then ok "updater: a planted rollback journal touches nothing outside the software files (.., absolute path, figure, assets)"; else bad "updater: planted journal: $(tail -4 "$U/log")"; fi
I="$U/journal2"; mkinst "$I"; mkdir -p "$I/updates"; printf '{"backup": "../../outside", "new": ["serve.py"], "applied": ["serve.py"]}' > "$I/updates/in-progress.json"
if ! upd "$I" && said 'was left as it is' && [ -f "$I/updates/in-progress.json" ] && grep -q 'old server' "$I/serve.py" && figs_ok "$I"; then ok "updater: a journal with a backup name it never writes is not used, nothing changes"; else bad "updater: journal with a bad backup name: $(tail -4 "$U/log")"; fi
# only in a SiliCoDraw folder, never in a git clone, a worktree (a .git file) or a folder inside a clone
D="$U/Downloads"; mkdir -p "$D"; cp "$ROOT/update.py" "$D/"; printf mine > "$D/README.md"; printf 'echo hi\n' > "$D/script.sh"
if ! upd "$D" && said 'not a SiliCoDraw folder' && [ "$(cat "$D/README.md")" = mine ] && [ ! -e "$D/figure-editor.html" ] && [ ! -x "$D/script.sh" ]; then ok "updater: refuses a folder that is no SiliCoDraw install"; else bad "updater: ran in a folder that is no install: $(tail -3 "$U/log")"; fi
I="$U/worktree"; mkinst "$I"; printf 'gitdir: /elsewhere/.git/worktrees/x\n' > "$I/.git"
if ! upd "$I" && said 'is a git clone' && grep -q 'old server' "$I/serve.py"; then ok "updater: refuses a git worktree (.git file)"; else bad "updater: ran in a worktree: $(tail -3 "$U/log")"; fi
I="$U/clone/sub/SiliCoDraw"; mkdir -p "$U/clone/.git"; mkinst "$I"
if ! upd "$I" && said 'inside a git clone' && grep -q 'old server' "$I/serve.py"; then ok "updater: refuses a folder inside a git clone"; else bad "updater: ran inside a clone: $(tail -3 "$U/log")"; fi
# names that land on the user's files elsewhere (Windows drops a trailing dot or space, 8.3 short names, a look-alike letter, letter case)
# and a release that ships .silicodraw-folder; the figures folder kept elsewhere is in the figures backup
I="$U/names"; mkinst "$I"; mkdir -p "$U/keep/assets" "$U/keep/archive"; printf '{"kept": 1}' > "$U/keep/k.json"; printf '%s' "$U/keep" > "$I/.silicodraw-folder"
printf '{}' > "$U/keep/archive/old.json"; printf '%s' "$SVG" > "$U/keep/assets/pic.svg"
Z="$U/names.zip"; mkrel "$Z" .silicodraw-folder "$U/evil" .github/workflows/x.yml evil 'figure.json.' evil 'figure.json ' evil 'assets./my-icons.json' evil 'FIGURE~1.JSO' evil "$(printf 'hi\305\277tory/x.json')" evil 'HISTORY/y.json' evil
if upd "$I" && [ "$(cat "$I/.silicodraw-folder")" = "$U/keep" ] && figs_ok "$I" && grep -q 'new server' "$I/serve.py" \
  && [ ! -e "$I/figure.json." ] && [ ! -e "$I/figure.json " ] && [ ! -e "$I/assets." ] && [ ! -e "$I/FIGURE~1.JSO" ] && [ ! -e "$I/HISTORY" ] && [ ! -e "$I/.github" ] && [ -z "$(ls "$I" | grep -v -e '^[A-Za-z. -]*$' -e '^updates$')" ]; then ok "updater: .silicodraw-folder, trailing dots and spaces, ~ names, look-alike letters and letter case never reach the user's files"; else bad "updater: names: $(ls -a "$I" | tr '\n' ' ') $(tail -3 "$U/log")"; fi
zhas() { "$PY" -c 'import glob, sys, zipfile   # zhas <install> <name>...: the newest figures backup holds each name (a name starting with ! : does not hold it)
p = sorted(glob.glob(sys.argv[1] + "/updates/figures-backup-*.zip"), key=lambda x: __import__("os").path.getmtime(x))
n = zipfile.ZipFile(p[-1]).namelist() if p else []
sys.exit(0 if p and all((a[1:] not in n) if a.startswith("!") else (a in n) for a in sys.argv[2:]) else 1)' "$@"; }
# (R5, red team) of a figures folder kept elsewhere its figures and archive/*.json, not its assets/ (pictures, possibly online only: reading them downloads them)
zhas "$I" figures-folder/k.json figures-folder/archive/old.json '!figures-folder/assets/pic.svg' && said '2 figure(s) of your figures folder' && said 'the pictures in its assets folder are not in the copy' && ok "updater: the figures backup holds the figures of the folder kept elsewhere, not the pictures in its assets/" || bad "updater: the figures folder elsewhere in the backup: $(grep -A2 'A copy of your figures' "$U/log" | tr '\n' ' ')"
# item 17: data/ (the data sets) is never touched by an update and is in the figures backup, of this folder and of a figures folder kept elsewhere
I="$U/datasets"; mkinst "$I"; mkdir -p "$I/data" "$U/dkeep/data"; printf 'g,v\na,1\n' > "$I/data/mine.csv"; printf 'x,y\n' > "$U/dkeep/data/far.csv"; printf '{}' > "$U/dkeep/f.json"; printf '%s' "$U/dkeep" > "$I/.silicodraw-folder"
Z="$U/ds.zip"; mkrel "$Z" data/mine.csv 'evil' data/new.csv 'evil'
if upd "$I" && [ "$(cat "$I/data/mine.csv")" = "$(printf 'g,v\na,1')" ] && [ ! -e "$I/data/new.csv" ] && grep -q 'new server' "$I/serve.py" && zhas "$I" data/mine.csv figures-folder/data/far.csv figures-folder/f.json; then ok "updater: data/ (the data sets) is left alone and is in the figures backup, also of a figures folder kept elsewhere"; else bad "updater: data sets: $(tail -3 "$U/log")"; fi
# item 36: lab/, tables/, documents/ (Home's files) are never touched by an update and are in the figures backup; of a figures folder kept elsewhere their
# text files and data/'s extra files (an analysis log, a kept version), not the notebook's pictures
I="$U/tabfiles"; mkinst "$I"; mkdir -p "$I/lab/notebook/2026" "$I/tables" "$I/documents" "$U/tkeep/lab/pictures" "$U/tkeep/data" "$U/tkeep/tables"; printf '{"mine": 4}' > "$I/lab/registry.json"; printf '{"d": 1}' > "$I/lab/notebook/2026/2026-11-27.json"
printf '{"t": 1}' > "$I/tables/t.json"; printf '{"doc": 1}' > "$I/documents/d.json"; printf '{"far": 1}' > "$U/tkeep/lab/registry.json"; printf x > "$U/tkeep/lab/pictures/ab12cd34-picture.png"; printf '{}' > "$U/tkeep/data/s.analysis.json"; printf 'a\n' > "$U/tkeep/data/s.import-1.kept"; printf '{}' > "$U/tkeep/tables/far.json"; printf '{}' > "$U/tkeep/f.json"; printf '%s' "$U/tkeep" > "$I/.silicodraw-folder"
Z="$U/tf.zip"; mkrel "$Z" lab/registry.json 'evil' tables/new.json 'evil' documents/d.json 'evil'
if upd "$I" && [ "$(cat "$I/lab/registry.json")" = '{"mine": 4}' ] && [ "$(cat "$I/documents/d.json")" = '{"doc": 1}' ] && [ ! -e "$I/tables/new.json" ] && grep -q 'new server' "$I/serve.py" \
  && zhas "$I" lab/registry.json lab/notebook/2026/2026-11-27.json tables/t.json documents/d.json figures-folder/lab/registry.json figures-folder/tables/far.json figures-folder/data/s.analysis.json figures-folder/data/s.import-1.kept '!figures-folder/lab/pictures/ab12cd34-picture.png'; then ok "updater: lab/, tables/, documents/ (Home's files) are left alone and in the figures backup (elsewhere: their text files, not pictures)"; else bad "updater: Home's files: $(tail -3 "$U/log")"; fi
Z="$U/rel.zip"
# a figures folder inside a software folder: refused, nothing changed
I="$U/inside"; mkinst "$I"; printf '{"mine": 3}' > "$I/notices/fig.json"; printf '%s' "$I/notices" > "$I/.silicodraw-folder"
Z="$U/notices.zip"; mkrel "$Z" notices/fig.json '{"new": 1}' notices/notices.json '{}'
if ! upd "$I" && said 'inside a folder of the SiliCoDraw software' && [ "$(cat "$I/notices/fig.json")" = '{"mine": 3}' ] && grep -q 'old server' "$I/serve.py"; then ok "updater: refuses to update over a figures folder inside a software folder"; else bad "updater: figures folder inside a software folder: $(tail -3 "$U/log")"; fi
# R1 (red team): a figures folder that holds the SiliCoDraw folder (~/Documents, SiliCoDraw in ~/Documents/SiliCoDraw) does not stop the update
I="$U/docs/SiliCoDraw"; mkinst "$I"; printf '{"doc": 1}' > "$U/docs/k.json"; printf '%s' "$U/docs" > "$I/.silicodraw-folder"; Z="$U/rel.zip"
if upd "$I" && grep -q 'new server' "$I/serve.py" && figs_ok "$I" && [ "$(cat "$U/docs/k.json")" = '{"doc": 1}' ]; then ok "updater: a figures folder that holds the SiliCoDraw folder does not stop the update"; else bad "updater: figures folder around the install: $(tail -3 "$U/log")"; fi
# R4 (red team): a planted journal never writes through a link (a program file that is a link to outside) nor copies one in (a backup file that is a link)
I="$U/journal3"; mkinst "$I"; B="$I/updates/backup-2026-01-02_00-00-00"; mkdir -p "$I/lib" "$B/lib"; printf victim > "$U/outside/v3.js"; printf secret > "$U/outside/secret.txt"
ln -s "$U/outside/v3.js" "$I/lib/evil.js"; printf planted > "$B/lib/evil.js"; ln -s "$U/outside/secret.txt" "$B/lib/b.js"
printf '{"backup": "backup-2026-01-02_00-00-00", "new": [], "applied": ["lib/evil.js", "lib/b.js"]}' > "$I/updates/in-progress.json"
if upd "$I" && [ "$(cat "$U/outside/v3.js")" = victim ] && [ ! -e "$I/lib/b.js" ] && said 'a link is on the way' && figs_ok "$I"; then ok "updater: a planted journal never writes through a link, nor copies in what a link in the backup leads to"; else bad "updater: journal with links: v3.js $(cat "$U/outside/v3.js"), lib/b.js $(cat "$I/lib/b.js" 2>/dev/null): $(tail -4 "$U/log")"; fi
# R5 (red team): a figures folder elsewhere that cannot be read (no permission; macOS without access to Documents) is said, and the update goes on
I="$U/locked"; mkinst "$I"; mkdir -p "$U/lockedfigs"; printf '{}' > "$U/lockedfigs/k.json"; printf '%s' "$U/lockedfigs" > "$I/.silicodraw-folder"; chmod 000 "$U/lockedfigs"
if ls "$U/lockedfigs" >/dev/null 2>&1; then echo "  skip  an unreadable figures folder (this account reads it anyway)"
elif upd "$I" && grep -q 'new server' "$I/serve.py" && said 'cannot be reached now' && figs_ok "$I"; then ok "updater: a figures folder elsewhere that cannot be read is said, the update goes on"; else bad "updater: unreadable figures folder: $(tail -3 "$U/log")"; fi
chmod 755 "$U/lockedfigs"
# R10 (red team): a relative .silicodraw-folder is read as the server reads it (from the current folder, which the launchers make the SiliCoDraw folder)
I="$U/relative"; mkinst "$I"; mkdir -p "$U/rcwd/keepr"; printf '{}' > "$U/rcwd/keepr/r.json"; printf 'keepr' > "$I/.silicodraw-folder"
if (cd "$U/rcwd" && upd "$I") && zhas "$I" figures-folder/r.json; then ok "updater: a relative figures folder is the one the server uses"; else bad "updater: relative figures folder: $(grep -A1 'A copy of your figures' "$U/log" | tr '\n' ' ')"; fi
# the download: only https:// or file:// in the hook (and the banner names it), redirects only to https, no oversized download, no damaged one
I="$U/dl"; mkinst "$I"
if ! SILICODRAW_ZIP_URL="http://127.0.0.1:9/x.zip" HOME="$U/home" "$PY" "$I/update.py" --yes </dev/null >"$U/log" 2>&1 && said 'must be an https:// or file://' && said 'source: http://127.0.0.1:9/x.zip (SILICODRAW_ZIP_URL)'; then ok "updater: a plain http:// test hook is refused, and the banner shows it"; else bad "updater: http hook: $(tail -3 "$U/log")"; fi
if "$PY" - "$I/update.py" <<'EOF'
import http.server, importlib.util, sys, threading
hits = []
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        hits.append(self.path)
        self.send_response(302 if self.path == '/a' else 200)
        if self.path == '/a':
            self.send_header('Location', 'http://127.0.0.1:%d/b' % srv.server_port)
        self.send_header('Content-Length', '0'); self.end_headers()
    def log_message(self, *a): pass
srv = http.server.HTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
spec = importlib.util.spec_from_file_location('upd', sys.argv[1]); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
try:
    m.fetch('http://127.0.0.1:%d/a' % srv.server_port, timeout=10)
except m.Stop:
    sys.exit(0 if '/b' not in hits else 1)
sys.exit(1)
EOF
then ok "updater: a redirect to plain http is not followed"; else bad "updater: followed a redirect to http"; fi
Z="$U/bomb.zip"; "$PY" -c 'import sys, zipfile
with zipfile.ZipFile(sys.argv[1], "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("SiliCoDraw-main/figure-editor.html", "x" * 120000)
    with z.open("SiliCoDraw-main/lib/big.bin", "w") as f:
        for _ in range(101): f.write(bytes(1 << 20))' "$Z"
if ! upd "$I" && said 'unpacks to more than' && grep -q 'old server' "$I/serve.py"; then ok "updater: refuses a download that unpacks to an oversized file"; else bad "updater: oversized file: $(tail -3 "$U/log")"; fi
Z="$U/huge.zip"; "$PY" -c 'import sys; f = open(sys.argv[1], "wb"); f.truncate((512 << 20) + 1); f.close()' "$Z"   # sparse: takes no room
if ! upd "$I" && said 'larger than 512 MB'; then ok "updater: refuses an oversized download"; else bad "updater: oversized download: $(tail -3 "$U/log")"; fi; rm -f "$Z"
Z="$U/crc.zip"; "$PY" -c 'import sys, zipfile
with zipfile.ZipFile(sys.argv[1], "w", zipfile.ZIP_STORED) as z:
    z.writestr("SiliCoDraw-main/figure-editor.html", "x" * 120000); z.writestr("SiliCoDraw-main/serve.py", "# new server, damaged on the way\n")
b = open(sys.argv[1], "rb").read().replace(b"damaged on the way", b"DAMAGED on the way"); open(sys.argv[1], "wb").write(b)' "$Z"
if ! upd "$I" && said 'damaged' && grep -q 'old server' "$I/serve.py"; then ok "updater: refuses a damaged download (CRC)"; else bad "updater: damaged download: $(tail -3 "$U/log")"; fi
# staging folders left by a run that stopped early are cleaned up (only the updater's own names)
mkdir -p "$I/updates/staging-2026-01-01_00-00-00/lib" "$I/updates/staging-mine"; Z="$U/rel.zip"
if upd "$I" && [ ! -e "$I/updates/staging-2026-01-01_00-00-00" ] && [ -d "$I/updates/staging-mine" ]; then ok "updater: cleans up its own staging folders left behind, only those"; else bad "updater: staging folders: $(ls "$I/updates" | tr '\n' ' ')"; fi
# (round 4, C9) the updater removes program files that left the release: only those on the list it wrote at the last update
# (updates/installed-files.txt, a SHA-256 per file), only when unchanged since, with a copy in the backup and a rollback on failure;
# no list: nothing removed, the list written. And it keeps the newest 5 copies of the figures (round 5, F6)
sha() { "$PY" -c 'import hashlib, sys; print(hashlib.sha256(open(sys.argv[1], "rb").read()).hexdigest())' "$1"; }
lhas() { grep -q "^[0-9a-f]\{64\}  $2\$" "$1/updates/installed-files.txt"; }
I="$U/rm"; mkinst "$I"; mkdir -p "$I/lib"; printf 'stray\n' > "$I/lib/old.js"
Z="$U/rm1.zip"; mkrel "$Z" lib/keep.js 'keep 1' lib/mod.js 'mod 1' pack/a/x.json '{}' pack/b.txt b
if upd "$I" && [ -f "$I/lib/old.js" ] && said 'no list yet' && [ "$(head -n 1 "$I/updates/installed-files.txt")" = 'SiliCoDraw installed files 1' ] \
  && lhas "$I" lib/keep.js && lhas "$I" pack/a/x.json && lhas "$I" serve.py && ! lhas "$I" figure.json && ! grep -q 'assets/\|lib/old.js\|updates/' "$I/updates/installed-files.txt"; then
  ok "updater: without a list of installed files it removes nothing and writes the list (program files only)"; else bad "updater: first list: $(tail -4 "$U/log")"; fi
printf 'mine\n' > "$I/lib/mod.js"; mkdir -p "$I/docs"; printf 'big D' > "$I/docs/D.md"; echo "$(sha "$I/docs/D.md")  docs/D.md" >> "$I/updates/installed-files.txt"   # the release has docs/d.md: another letter case is never removed
Z="$U/rm2.zip"; mkrel "$Z" aa/x.js x zz/y.js y docs/d.md d
SILICODRAW_ZIP_URL="file://$Z" HOME="$U/home" "$PY" "$I/update.py" --check </dev/null >"$U/log" 2>&1
if said 'removed  lib/keep.js' && said 'removed  pack/a/x.json' && said 'lib/mod.js' && ! said 'removed  lib/mod.js' && ! said 'removed  docs/D.md' && [ -f "$I/lib/keep.js" ] && [ ! -e "$I/aa" ]; then
  ok "updater --check: lists the files it would remove and the changed ones it would keep, removes nothing"; else bad "updater --check removals: $(tail -8 "$U/log")"; fi
if upd "$I" && said 'This update removes 3 program file' && [ ! -e "$I/lib/keep.js" ] && [ ! -e "$I/pack" ] && [ "$(cat "$I/lib/mod.js")" = mine ] && [ -f "$I/lib/old.js" ] \
  && [ -e "$I/docs/D.md" ] && said 'changed since they were installed' && [ "$(cat "$I"/updates/backup-*/lib/keep.js)" = 'keep 1' ] && [ -f "$I/docs/d.md" ] \
  && figs_ok "$I" && ! lhas "$I" lib/keep.js && lhas "$I" aa/x.js && ! lhas "$I" lib/mod.js; then
  ok "updater: removes the files on its list that left the release (and empty folders), keeps changed ones and names them, keeps a copy"; else bad "updater: removal: $(ls "$I" "$I/lib" | tr '\n' ' ') $(tail -6 "$U/log")"; fi
# a removal that fails puts everything back: the file removed before it and the files swapped in
Z="$U/rm3.zip"
"$PY" -c 'import sys, zipfile
z = zipfile.ZipFile(sys.argv[1], "w"); t = "SiliCoDraw-main/"
for n, c in (("figure-editor.html", "x" * 120000), ("serve.py", "# newer server\n"), ("README.md", "new readme\n"), ("docs/d.md", "d2")): z.writestr(t + n, c)
z.close()' "$Z"
chmod 555 "$I/zz"
if [ -w "$I/zz" ] || ( : > "$I/zz/probe" ) 2>/dev/null; then rm -f "$I/zz/probe"; echo "  skip  a removal that fails (this account writes a read-only folder)"
elif ! upd "$I" && said 'previous version was restored' && [ "$(cat "$I/aa/x.js")" = x ] && [ "$(cat "$I/zz/y.js")" = y ] && grep -q '# new server' "$I/serve.py" && [ "$(cat "$I/docs/d.md")" = d ] \
  && [ ! -e "$I/updates/in-progress.json" ] && lhas "$I" aa/x.js && figs_ok "$I"; then ok "updater: a removal that fails puts back the removed files and the swapped ones"; else bad "updater: failed removal: $(tail -6 "$U/log")"; fi
chmod 755 "$I/zz"
# a list planted or damaged: never a figure, assets/, a path outside, through a link, or a name in another letter case; a damaged list removes nothing
I="$U/rmplant"; mkinst "$I"; mkdir -p "$I/updates" "$I/lib" "$I/history/f"; printf h > "$I/history/f/1.json"; printf o > "$U/outside/o.txt"; ln -s "$U/outside/o.txt" "$I/lib/ln.js"
{ echo 'SiliCoDraw installed files 1'; for f in figure.json assets/my-icons.json history/f/1.json lib/ln.js; do echo "$(sha "$I/$f")  $f"; done; echo "$(sha "$U/outside/o.txt")  ../outside/o.txt"; } > "$I/updates/installed-files.txt"
Z="$U/rel.zip"
if upd "$I" && figs_ok "$I" && [ -f "$I/history/f/1.json" ] && [ -f "$U/outside/o.txt" ] && [ -L "$I/lib/ln.js" ]; then ok "updater: a planted list of installed files never removes a figure, assets/, history/, a link or a file outside"; else bad "updater: planted list: $(tail -4 "$U/log")"; fi
I="$U/rmbad"; mkinst "$I"; mkdir -p "$I/updates" "$I/lib"; printf s > "$I/lib/s.js"; printf 'SiliCoDraw installed files 1\n%s  lib/s.js\nnonsense\n' "$(sha "$I/lib/s.js")" > "$I/updates/installed-files.txt"
if upd "$I" && [ -f "$I/lib/s.js" ] && said 'cannot be read' && [ "$(sed -n 2p "$I/updates/installed-files.txt" | cut -c67-)" = README.md ]; then ok "updater: a damaged list removes nothing and is written again"; else bad "updater: damaged list: $(tail -4 "$U/log")"; fi
# an interrupted update's journal puts removed files back (never over something there, never outside)
I="$U/rmjournal"; mkinst "$I"; B="$I/updates/backup-2026-01-03_00-00-00"; mkdir -p "$B/lib/deep" "$B/x"; printf gone > "$B/lib/deep/gone.js"; printf evil > "$B/x/figure.json"
printf '{"backup": "backup-2026-01-03_00-00-00", "new": [], "applied": [], "removed": ["lib/deep/gone.js", "figure.json", "../outside/r.txt"]}' > "$I/updates/in-progress.json"
if upd "$I" && [ "$(cat "$I/lib/deep/gone.js")" = gone ] && figs_ok "$I" && [ ! -e "$U/outside/r.txt" ] && [ ! -e "$I/updates/in-progress.json" ]; then ok "updater: an interrupted update's removals are put back from its backup, only program files"; else bad "updater: journal removals: $(tail -4 "$U/log")"; fi
# the figure backups: the newest 5 stay (the new one among them), only the updater's own names, only after a successful update
I="$U/figbak"; mkinst "$I"; mkdir -p "$I/updates"; for d in 01 02 03 04 05 06 07; do printf z > "$I/updates/figures-backup-2026-01-${d}_00-00-00.zip"; touch -t "202601${d}0000" "$I/updates/figures-backup-2026-01-${d}_00-00-00.zip"; done
printf z > "$I/updates/figures-backup-mine.zip"; touch -t 202501010000 "$I/updates/figures-backup-mine.zip"
if upd "$I" && said 'removes the 3 oldest copies' && said 'Removed the 3 oldest copies' && [ "$(ls "$I/updates" | grep -c '^figures-backup-[0-9]')" = 5 ] && [ ! -e "$I/updates/figures-backup-2026-01-03_00-00-00.zip" ] \
  && [ -f "$I/updates/figures-backup-2026-01-04_00-00-00.zip" ] && [ -f "$I/updates/figures-backup-mine.zip" ] && zhas "$I" figure.json; then ok "updater: keeps the newest 5 copies of the figures, says so first, removes only its own older ones"; else bad "updater: figure backups: $(ls "$I/updates" | tr '\n' ' ') $(tail -4 "$U/log")"; fi
# the installer writes the list, so the first update already removes a file that left the release
Z="$U/inst.zip"; mkrel "$Z" start.sh '#!/bin/sh' lib/gone.js g 'with space.txt' s; rm -rf "$U/instrm"
if SILICODRAW_DIR="$U/instrm" SILICODRAW_ZIP_URL="file://$Z" SILICODRAW_NO_START=1 HOME="$U/home" sh "$ROOT/install.sh" </dev/null >"$U/log" 2>&1 \
  && [ "$(head -n 1 "$U/instrm/updates/installed-files.txt")" = 'SiliCoDraw installed files 1' ] && lhas "$U/instrm" lib/gone.js && lhas "$U/instrm" 'with space.txt' \
  && [ "$(grep "  lib/gone.js\$" "$U/instrm/updates/installed-files.txt" | cut -c1-64)" = "$(sha "$U/instrm/lib/gone.js")" ]; then
  cp "$ROOT/update.py" "$U/instrm/"; printf '{"mine": 1}' > "$U/instrm/figure.json"; Z="$U/rel.zip"
  if upd "$U/instrm" && [ ! -e "$U/instrm/lib/gone.js" ] && [ ! -e "$U/instrm/with space.txt" ] && [ -f "$U/instrm/figure.json" ]; then ok "installer: writes the list of installed files; the first update removes what left the release"; else bad "installer list, then update: $(tail -4 "$U/log")"; fi
else bad "installer: list of installed files: $(tail -3 "$U/log") $(cat "$U/instrm/updates/installed-files.txt" 2>/dev/null | head -3)"; fi
# (security round 4, C2) Windows: the downloaded shortcut.ps1 runs only when a SiliCoDraw.lnk exists in the Start menu or on the Desktop
# (played here with os.name 'nt' and the two places in $U/sc; nothing is run, the call is only recorded); update.ps1 has the same rule
mkdir -p "$U/sc/root" "$U/sc/Programs" "$U/sc/Desktop"; printf '# new shortcut.ps1\n' > "$U/sc/root/shortcut.ps1"
if "$PY" - "$I/update.py" "$U/sc" <<'EOF'
import importlib.util, os, sys
spec = importlib.util.spec_from_file_location('upd', sys.argv[1]); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
d = sys.argv[2]; ran = []
if m.shortcut_places() != []: sys.exit('shortcut_places() off Windows: %r' % m.shortcut_places())
m.ROOT = os.path.join(d, 'root'); m.shortcut_places = lambda: [os.path.join(d, 'Programs', 'SiliCoDraw.lnk'), os.path.join(d, 'Desktop', 'SiliCoDraw.lnk')]
m.subprocess.run = lambda cmd, **k: ran.append(cmd)
os.name = 'nt'
m.refresh_shortcuts(); none = len(ran)
open(os.path.join(d, 'Desktop', 'SiliCoDraw.lnk'), 'w').close(); m.refresh_shortcuts(); desk = len(ran)
os.remove(os.path.join(d, 'Desktop', 'SiliCoDraw.lnk')); open(os.path.join(d, 'Programs', 'SiliCoDraw.lnk'), 'w').close(); m.refresh_shortcuts(); start = len(ran)
sys.exit(0 if (none, desk, start) == (0, 1, 2) and ran[0][-2:] == [os.path.join(d, 'root', 'shortcut.ps1'), '-Update'] else 'runs: %r %r' % ((none, desk, start), ran))
EOF
then ok "updater: runs the new shortcut.ps1 only when a SiliCoDraw shortcut exists (Start menu or Desktop)"; else bad "updater: shortcut.ps1 without a shortcut"; fi
# the installer: the same rule for the test hook
if ! SILICODRAW_DIR="$U/inst" SILICODRAW_ZIP_URL="http://127.0.0.1:9/x.zip" SILICODRAW_NO_START=1 HOME="$U/home" sh "$ROOT/install.sh" </dev/null >"$U/log" 2>&1 && said 'must be an https:// or file://' && [ ! -e "$U/inst" ]; then ok "installer: a plain http:// test hook is refused"; else bad "installer: http hook: $(tail -3 "$U/log")"; fi
if [ "$(uname -s)" = Darwin ]; then
  # the quarantine flag is taken off the launchers only: a picture or script that came from the web keeps its warning
  I="$U/quarantine"; mkinst "$I"; cp "$ROOT/start.sh" "$I/"; xattr -w com.apple.quarantine '0081;00000000;Safari;' "$I/figure.json"; xattr -w com.apple.quarantine '0081;00000000;Safari;' "$I/start.sh"
  HOME="$U/home" sh "$I/start.sh" --setup-only >/dev/null 2>&1
  if xattr -p com.apple.quarantine "$I/figure.json" >/dev/null 2>&1 && ! xattr -p com.apple.quarantine "$I/start.sh" >/dev/null 2>&1; then ok "start.sh: quarantine off the launchers only"; else bad "start.sh: quarantine flags (figure kept: no, or launcher still flagged)"; fi
  Z="$U/rel.zip"; upd "$I"; xattr -p com.apple.quarantine "$I/figure.json" >/dev/null 2>&1 && ok "updater: a figure keeps its quarantine flag" || bad "updater: took the quarantine flag off a figure"
else
  # a folder path with a line break: no applications-menu entry (it would add lines of its own to it)
  NLD="$U/new
line"; mkdir -p "$NLD"; cp "$ROOT/start.sh" "$NLD/"
  HOME="$U/h4" XDG_DATA_HOME="$U/h4/share" DISPLAY=:0 sh "$NLD/start.sh" --setup-only >/dev/null 2>&1
  [ ! -e "$U/h4/share/applications/SiliCoDraw.desktop" ] && ok "start.sh: no menu entry for a folder path with a line break" || bad "start.sh: menu entry written for a path with a line break: $(cat "$U/h4/share/applications/SiliCoDraw.desktop")"
fi

# 6. CI (security round 4, C3, C4; red team R3): every workflow pins each action to a full commit id (a tag can be moved) and says what its
# token may do (top-level permissions:, and every permissions: anywhere only read or none). Every `uses` key counts however it is written
# (quoted, in flow style, a reusable workflow at job level); its value must follow on the same line, so the forms this text check cannot
# read fail instead of passing. Tried first on made-up bad workflows (one per trick) and a good one, so the check itself is known to work
wfcheck() { "$PY" - "$1" <<'EOF'   # wfcheck <folder>: prints "ok <n files>" or what is wrong
import glob, os, re, sys
PIN = re.compile(r'[\w.-]+/[\w./-]+@[0-9a-f]{40}')
KEY = r'(?:^|(?<=[\s{,?-]))(["\']?)%s\1\s*:(.*)'
ENTRY = r'\s*(["\']?)[\w-]+\1\s*:\s*\S+\s*'
def code(line):   # the line without its comment: a # outside quotes, at the start or after a space (a quote miscounted only keeps more text)
    q = ''
    for i, ch in enumerate(line):
        if q:
            if ch == q: q = ''
        elif ch in '"\'': q = ch
        elif ch == '#' and (i == 0 or line[i - 1] in ' \t'): return line[:i]
    return line
def ro(v): return v.strip().strip('\'"') in ('read', 'none')
bad, files = [], sorted(glob.glob(os.path.join(sys.argv[1], '*.yml')) + glob.glob(os.path.join(sys.argv[1], '*.yaml')))
for f in files:
    n = os.path.basename(f); lines = [code(l) for l in open(f, encoding='utf-8').read().splitlines()]; t = '\n'.join(lines)
    at = lambda m: '%s:%d' % (n, t.count('\n', 0, m.start()) + 1)
    if not re.search(r'(?m)^(["\']?)permissions\1\s*:', t): bad.append(n + ': no top-level permissions:')
    for m in re.finditer(r'(?m)(?:^|(?<=[\s{,?-]))(["\'])(?:(?!\1).)*\\(?:(?!\1).)*\1\s*:', t): bad.append(at(m) + ': a quoted key with a backslash')
    if re.search(r'(?i)write-all', t): bad.append(n + ': write-all')
    for m in re.finditer(KEY % 'uses', t, re.M | re.I):
        v = re.match(r'\s*(["\']?)([^\s"\',{}\[\]]+)\1\s*(?:$|[,}\]])', m.group(2)); u = v.group(2) if v else ''
        if not (u.startswith('./') or PIN.fullmatch(u)): bad.append('%s: uses %s (not a 40-hex commit id on the same line)' % (at(m), u or m.group(2).strip() or '(the value on another line)'))
    for m in re.finditer(KEY % 'permissions', t, re.M | re.I):
        rest = m.group(2).strip()
        if rest.startswith('{'):
            body = rest[1:rest.index('}')] if '}' in rest else None
            ok = body is not None and all(re.fullmatch(ENTRY, kv) and ro(kv.split(':', 1)[1]) for kv in body.split(',') if kv.strip())
        elif rest:
            ok = re.match(r'(["\']?)read-all\1\s*(?:$|[,}\]])', rest) is not None
        else:   # a block: the lines below it, indented further than the key
            row = t.count('\n', 0, m.start()); col = m.start() - (t.rfind('\n', 0, m.start()) + 1); kids = []
            for l in lines[row + 1:]:
                if not l.strip(): continue
                if len(l) - len(l.lstrip()) <= col: break
                kids.append(l)
            ok = bool(kids) and all(re.fullmatch(ENTRY, l) and ro(l.split(':', 1)[1]) for l in kids)
        if not ok: bad.append(at(m) + ': permissions other than read / none')
print('; '.join(bad) if bad else 'ok %d' % len(files))
EOF
}
P='permissions:\n  contents: read\n'; H='      - uses: actions/checkout@0123456789abcdef0123456789abcdef01234567\n'; J='on: push\njobs:\n  a:\n'
wfbad() { mkdir -p "$TMP/wf-$1"; printf "$2" > "$TMP/wf-$1/x.yml"; }   # one made-up bad workflow per trick
wfbad tag         "${J}    steps:\n      - uses: actions/checkout@v5\n"
wfbad noperm      "${J}    steps:\n${H}"
wfbad nextline    "${P}${J}    steps:\n      - uses:\n          actions/checkout@v5\n"
wfbad flowsteps   "${P}${J}    steps: [{uses: actions/checkout@v5}]\n"
wfbad flowstep    "${P}${J}    steps:\n      - {name: x, uses: evil/act@main}\n"
wfbad quotedkey   "${P}${J}    steps:\n      - \"uses\": actions/checkout@v5\n"
wfbad escapedkey  "${P}${J}    steps:\n      - \"u\\\\u0073es\": actions/checkout@v5\n"
wfbad docker      "${P}${J}    steps:\n      - uses: docker://alpine:3\n"
wfbad reusable    "${P}jobs:\n  a:\n    uses: o/r/.github/workflows/x.yml@v1\n"
wfbad writeall    "permissions: write-all\n${J}    steps:\n${H}"
wfbad jobwriteall "${P}${J}    permissions: write-all\n    steps:\n${H}"
wfbad jobwrite    "${P}${J}    permissions:\n      contents: write\n    steps:\n${H}"
wfbad flowwrite   "${P}${J}    permissions: {contents: read, issues: write}\n    steps:\n${H}"
wfbad quotedperm  "${P}${J}    \"permissions\":\n      'contents': 'write'\n    steps:\n${H}"
missed=''; nb=0
for d in "$TMP"/wf-*; do nb=$((nb + 1)); case "$(wfcheck "$d")" in ok*) missed="$missed ${d##*/wf-}";; esac; done
[ -z "$missed" ] && ok "CI check: catches each of $nb kinds of bad workflow (tag, next-line and flow-style uses, quoted keys, write permissions)" || bad "CI check missed bad workflows:$missed"
mkdir -p "$TMP/wfgood"; printf "# uses: actions/checkout@v5 in a comment\n${P}${J}    permissions: {}\n    steps:\n${H}      - uses: ./local-action   # uses: x@v1\n      - {name: y, uses: \"actions/setup-python@0123456789abcdef0123456789abcdef01234567\"}\n  b:\n    permissions:\n      contents: read\n      issues: none\n    uses: o/r/.github/workflows/x.yml@0123456789abcdef0123456789abcdef01234567\n" > "$TMP/wfgood/x.yml"
r=$(wfcheck "$TMP/wfgood"); case "$r" in ok*) ok "CI check: passes a pinned, read-only workflow (comments, flow style, job-level permissions)";; *) bad "CI check: false alarm on a good workflow: $r";; esac
if [ -d "$ROOT/.github/workflows" ]; then
  r=$(wfcheck "$ROOT/.github/workflows")
  case "$r" in 'ok 0') bad "CI: no workflow in .github/workflows";; ok*) ok "CI: every workflow pins its actions to a commit id and has permissions: (${r#ok } file(s))";; *) bad "CI: $r";; esac
else echo "  skip  CI workflows (no .github/workflows in this folder)"; fi

## (end of the private copy's own checks)

[ $FAIL = 0 ] && echo "All checks passed." || echo "Some checks FAILED."
exit $FAIL
