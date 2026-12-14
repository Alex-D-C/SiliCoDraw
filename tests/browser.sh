#!/bin/sh
# Browser test suite for macOS / Linux: runs tests/run.html (tests/editor-tests.js inside the editor) in a headless
# Chrome, Chromium, Edge or Firefox, or in Safari (macOS, through safaridriver), against a server of its own (serve.py)
# on a free port, with an empty figures folder of its own in the temporary folder (never this folder's figures), prints
# the results, exit code 0 = all passed.
#   sh tests/browser.sh
#   sh tests/browser.sh --browser firefox            Firefox (headless); --browser safari: Safari (a window of its own; macOS only)
#   sh tests/browser.sh --only icons,examples       only the tests whose names start with these (icons, types, type <name>, examples, undo/redo, connectors, ...)
#   sh tests/browser.sh --editor dev/web/editor.html  another editor page in the folder (default: figure-editor.html)
#   sh tests/browser.sh --editor dev/web/editor.html --staging  a website build for the test site (make-web.ps1 -Staging): its page must say noindex
#   sh tests/browser.sh --show                      a visible browser window instead of headless;  --timeout <seconds> (default 1800)
#   SILICODRAW_BROWSER=/path/to/chrome sh tests/browser.sh   use this browser (a path, or chrome / firefox / safari)
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(dirname "$HERE")
while [ "$ROOT" != / ] && [ ! -f "$ROOT/serve.py" ]; do ROOT=$(dirname "$ROOT"); done   # the nearest folder above with serve.py
[ -f "$ROOT/serve.py" ] || { echo "FAIL  no SiliCoDraw folder (serve.py) found above $HERE"; exit 1; }
ONLY=''; EDITOR=''; TIMEOUT=1800; SHOW=0; BR=${SILICODRAW_BROWSER:-}; STAGING=0
while [ $# -gt 0 ]; do
  case "$1" in
    --browser) BR=$2; shift 2 ;;
    --only) ONLY=$2; shift 2 ;;
    --editor) EDITOR=$2; shift 2 ;;
    --timeout) TIMEOUT=$2; shift 2 ;;
    --show) SHOW=1; shift ;;
    --staging) STAGING=1; shift ;;
    *) echo "unknown option: $1"; exit 2 ;;
  esac
done
PY=$(command -v python3 || true)
[ -n "$PY" ] || { echo "FAIL  python3 not found"; exit 1; }
REL=${HERE#"$ROOT"/}

find_br() {   # the first of these names / paths that exists
  for c in "$@"; do
    if [ -x "$c" ]; then echo "$c"; return; fi
    p=$(command -v "$c" 2>/dev/null || true); if [ -n "$p" ]; then echo "$p"; return; fi
  done
}
WANT=$BR
case "$BR" in
  '') BR=$(find_br google-chrome google-chrome-stable chromium chromium-browser microsoft-edge microsoft-edge-stable \
           "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" "/Applications/Chromium.app/Contents/MacOS/Chromium" \
           "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge") ;;
  chrome) BR=$(find_br google-chrome google-chrome-stable "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome") ;;
  chromium) BR=$(find_br chromium chromium-browser "/Applications/Chromium.app/Contents/MacOS/Chromium") ;;
  edge) BR=$(find_br microsoft-edge microsoft-edge-stable "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge") ;;
  firefox) BR=$(find_br firefox firefox-esr "/Applications/Firefox.app/Contents/MacOS/firefox" \
           "/Applications/Firefox Developer Edition.app/Contents/MacOS/firefox" "/Applications/Firefox Nightly.app/Contents/MacOS/firefox") ;;
  safari) BR=$(find_br safaridriver /usr/bin/safaridriver) ;;
esac
[ -n "$BR" ] || { echo "FAIL  no ${WANT:-Chrome, Chromium or Edge} found (--browser chrome / firefox / safari, or SILICODRAW_BROWSER=/path/to/browser)"; exit 1; }
KIND=chrome
case "$(basename "$BR")" in firefox*) KIND=firefox ;; safaridriver) KIND=safari ;; esac

PORT=$("$PY" -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()')
ID="zz-tests-$(date +%Y%m%d%H%M%S)-$$"
FIG="zz-test-${ID#zz-tests-}"   # the scratch figure's name (run.html)
TMP=$(mktemp -d 2>/dev/null || mktemp -d -t silicodraw)
# (2026-11-20) a figures folder of the run's own, removed with $TMP at the end: the tests never write into the folder's own figures,
# history, trash, exports or assets/my-icons.json / icon-packs.json (they did with --data set to this folder). The program files still come from $ROOT
DATA="$TMP/data-$ID"
mkdir -p "$DATA/assets" "$DATA/exports"   # an empty figures folder, as a new installation has
REPORT="$DATA/exports/$ID.json"
PROG="$DATA/exports/$ID-progress.json"   # how far the page is (run.html)
REQLOG="$DATA/exports/$ID-requests.log"   # (item 40) every request the server is sent (serve.py --test --request-log); checked below for a website build
URL="http://localhost:$PORT/$REL/run.html?report=$ID&figure=$FIG"
[ -n "$EDITOR" ] && URL="$URL&editor=$EDITOR"
[ -n "$ONLY" ] && URL="$URL&only=$(printf '%s' "$ONLY" | sed 's/ /%20/g')"
SRV=''; BPID=''; WD=''; SID=''
cleanup() {
  [ -n "$SID" ] && curl -fs --max-time 10 -X DELETE "$WD/session/$SID" >/dev/null 2>&1   # Safari: ends the automation window
  [ -n "$BPID" ] && kill "$BPID" 2>/dev/null
  command -v pkill >/dev/null 2>&1 && pkill -f "$TMP/profile" 2>/dev/null
  [ -n "$SRV" ] && kill "$SRV" 2>/dev/null
  sleep 1; rm -rf "$TMP"   # the profile and the run's figures folder with everything the tests wrote (also after a timeout or a browser crash)
}
trap cleanup EXIT INT TERM

echo "SiliCoDraw browser tests, folder: $ROOT"
echo "  figures: $DATA (removed at the end)"
echo "  browser: $BR"
echo "  page:    $URL"
mkdir -p "$TMP/config"   # (item 42) a settings folder of the run's own: the server keeps the records of placements there (never in the real one)
XDG_CONFIG_HOME="$TMP/config" SILICODRAW_NO_CONFIRM=1 "$PY" "$ROOT/serve.py" --test --no-browser --port "$PORT" --data "$DATA" --request-log "$REQLOG" >"$TMP/server.log" 2>&1 &   # --data: the run's own folder, whatever figures folder is chosen; --test: SILICODRAW_NO_CONFIRM counts only then
SRV=$!
i=0; until curl -fs --max-time 5 "http://localhost:$PORT/api/files" >/dev/null 2>&1; do i=$((i+1)); [ $i -gt 80 ] && { echo "  FAIL  the server did not start"; cat "$TMP/server.log"; exit 1; }; sleep 0.25; done

if [ "$KIND" = safari ]; then
  # Safari has no headless mode: safaridriver opens a separate automation window (needs Safari → Develop → Allow Remote
  # Automation once, or `sudo safaridriver --enable`)
  WPORT=$("$PY" -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()')
  WD="http://localhost:$WPORT"
  "$BR" -p "$WPORT" >"$TMP/browser.log" 2>&1 &
  BPID=$!
  i=0; until curl -fs --max-time 5 "$WD/status" >/dev/null 2>&1; do i=$((i+1)); [ $i -gt 40 ] && { echo "  FAIL  safaridriver did not start"; cat "$TMP/browser.log"; exit 1; }; sleep 0.25; done
  ANS=$(curl -s --max-time 120 -X POST -H 'Content-Type: application/json' -d '{"capabilities":{"alwaysMatch":{"browserName":"safari"}}}' "$WD/session")
  SID=$(printf '%s' "$ANS" | "$PY" -c 'import json, sys; print((json.load(sys.stdin).get("value") or {}).get("sessionId") or "")' 2>/dev/null)
  if [ -z "$SID" ]; then
    echo "  FAIL  Safari refused the automation session: $ANS"
    echo "  Turn it on once: Safari → Settings → Advanced → Show features for web developers, then Develop → Allow Remote Automation"
    echo "  (or run: sudo safaridriver --enable)"; echo 'Browser tests FAILED.'; exit 1
  fi
  curl -fs --max-time 10 -X POST -H 'Content-Type: application/json' -d '{"width":1500,"height":1100}' "$WD/session/$SID/window/rect" >/dev/null 2>&1
  curl -fs -X POST -H 'Content-Type: application/json' -d "{\"url\":\"$URL\"}" "$WD/session/$SID/url" >/dev/null 2>&1 &   # returns when the page has loaded: the polling below starts at once
elif [ "$KIND" = firefox ]; then
  # Firefox: a fresh profile of its own (--no-remote: never hands the page to a Firefox window that is already open), no first-run pages
  mkdir -p "$TMP/profile"
  cat >"$TMP/profile/user.js" <<'EOF'
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.aboutwelcome.enabled", false);
user_pref("datareporting.policy.dataSubmissionEnabled", false);
user_pref("toolkit.telemetry.reportingpolicy.firstRun", false);
user_pref("browser.startup.homepage_override.mstone", "ignore");
user_pref("app.update.disabledForTesting", true);
user_pref("dom.min_background_timeout_value", 4);
user_pref("dom.timeout.enable_budget_timer_throttling", false);
EOF
  set -- --no-remote --profile "$TMP/profile" --width 1500 --height 1100
  [ "$SHOW" = 1 ] || set -- --headless "$@"
  "$BR" "$@" "$URL" >"$TMP/browser.log" 2>&1 &
  BPID=$!
else
  set -- --no-first-run --no-default-browser-check --disable-extensions --disable-sync --disable-features=Translate \
    --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows \
    --window-size=1500,1100 "--user-data-dir=$TMP/profile"
  [ "$SHOW" = 1 ] || set -- --headless=new --disable-gpu --mute-audio "$@"
  [ "$(uname -s)" = Linux ] && set -- --no-sandbox --disable-dev-shm-usage "$@"   # CI containers have no user namespaces for Chrome's sandbox and a small /dev/shm
  "$BR" "$@" "$URL" >"$TMP/browser.log" 2>&1 &
  BPID=$!
fi

progress() { [ -s "$PROG" ] && PYTHONIOENCODING=utf-8 "$PY" -c 'import json, sys; print(json.load(open(sys.argv[1], encoding="utf-8")).get("state", ""))' "$PROG" 2>/dev/null; }
fail_run() { echo "  FAIL  $1"; W=$(progress); [ -n "$W" ] && echo "  the page was at: $W"; tail -20 "$TMP/browser.log" 2>/dev/null; echo 'Browser tests FAILED.'; exit 1; }
browser_alive() {   # the browser itself: a wrapper script may have handed over to another process, so also what runs on our profile (Safari: the driver)
  kill -0 "$BPID" 2>/dev/null && return 0
  [ "$KIND" != safari ] && command -v pgrep >/dev/null 2>&1 && pgrep -f "$TMP/profile" >/dev/null 2>&1
}
T0=$(date +%s); NEXT=30; GONE=0; NOPROG=720; LASTPROG=''; LASTPROGT=$T0   # 720: above the longest test's limit (300 s, and 60 s to finish) and the page's start
while :; do
  sleep 0.5
  if [ -s "$REPORT" ] && "$PY" -c 'import json, sys; json.load(open(sys.argv[1], encoding="utf-8"))' "$REPORT" 2>/dev/null; then break; fi
  S=$(( $(date +%s) - T0 ))
  if [ $S -ge $NEXT ]; then
    NEXT=$((NEXT+30)); W=$(progress); echo "  ... still running ($S s) $W"
    if browser_alive; then GONE=0; else GONE=$((GONE+1)); fi
    [ $GONE -ge 2 ] && fail_run 'the browser exited'
    if [ "$W" != "$LASTPROG" ]; then LASTPROG=$W; LASTPROGT=$(date +%s); fi
    [ $(( $(date +%s) - LASTPROGT )) -gt $NOPROG ] && fail_run "no progress for $NOPROG s"
  fi
  [ $S -gt "$TIMEOUT" ] && fail_run "no results after $TIMEOUT s"
  kill -0 "$SRV" 2>/dev/null || { echo "  FAIL  the server stopped"; cat "$TMP/server.log"; echo 'Browser tests FAILED.'; exit 1; }
done

# (security round 4, E5) the editor opened from disk gives itself a Content-Security-Policy (FILE_CSP): a copy of it in this run's
# temporary folder, with tests/file-probe.js put in, is opened from a file: address with --dump-dom (Chrome, Chromium and Edge only:
# Firefox and Safari have no such mode; their check is a hand test), and the line the probe writes is read
FILECHK=''
if [ "$KIND" = chrome ] && [ -z "$EDITOR" ] && { [ -z "$ONLY" ] || printf '%s' "$ONLY" | grep -q 'file page'; }; then
  FP="$TMP/file-page"; mkdir -p "$FP/lib" && cp -R "$ROOT/lib/qrcode-generator" "$FP/lib/" && cp "$HERE/file-probe.js" "$FP/"
  "$PY" - "$ROOT/figure-editor.html" "$FP/figure-editor.html" <<'PYEOF'
import sys
s = open(sys.argv[1], encoding='utf-8').read()
t = '<title>SiliCoDraw</title>'
assert t in s and '</body>' in s
s = s.replace(t, t + '\n<script src="file-probe.js" data-at="start"></script>', 1)
i = s.rindex('</body>')
s = s[:i] + '<script src="file-probe.js" data-at="end"></script>\n' + s[i:]
open(sys.argv[2], 'w', encoding='utf-8').write(s)
PYEOF
  set -- --headless=new --disable-gpu --mute-audio --no-first-run --no-default-browser-check --disable-extensions --disable-sync \
    "--user-data-dir=$TMP/profile-file" --virtual-time-budget=20000 --dump-dom
  [ "$(uname -s)" = Linux ] && set -- --no-sandbox --disable-dev-shm-usage "$@"
  LINE=$("$BR" "$@" "file://$FP/figure-editor.html" 2>"$TMP/file-page.log" | grep -o 'FILEPROBE [^<]* END' | head -1)
  WANT='editor=started ; policy=in ; editorViolations=0 ; ownFolderScript=ran ; inlineHandler=refused ; inlineScript=refused ; javascriptLink=refused ; otherSiteScript=refused'
  case "$LINE" in
    "FILEPROBE $WANT ; refusedSaid="*) FILECHK=ok; echo "  ok    file page: opened from disk, the editor gives itself its policy (lib/ runs; inline code and other sites' scripts are refused)" ;;
    *) FILECHK=fail; echo "  FAIL  file page: opened from disk -- expected '$WANT', got '${LINE:-nothing (the page did not finish)}'"; tail -5 "$TMP/file-page.log" ;;
  esac
fi

# (item 40) a website build (its folder has silicodraw-web.js with the build's list of program files): every request the server was sent must be
# for a program file of the editor's folder (no query but t=<digits>; the editor's page itself may carry the old ?file= of the run's own links,
# the known first-visit exception), or one of this runner's own (run.html and the suite's files, the report, the server check), and the marker
# the suite's test "privacy: no file name reaches the host" puts in every kind of file name (zq40mk) must be in no path, query or Referer
LOGCHK=0
WEBJS="$ROOT/$(dirname "${EDITOR:-figure-editor.html}")/silicodraw-web.js"
if [ -n "$EDITOR" ] && [ -f "$WEBJS" ] && grep -q 'var PROGRAM_FILES = \[' "$WEBJS"; then
  PYTHONIOENCODING=utf-8 "$PY" - "$REQLOG" "$WEBJS" "/$(dirname "$EDITOR")/" "$ID" "$FIG" "$REL" <<'PYEOF'
import json, re, sys, urllib.parse
log, webjs, folder, rid, fig, rel = sys.argv[1:7]
MARK = 'zq40mk'
prog = set(json.loads(re.search(r'var PROGRAM_FILES = (\[.*?\]);', open(webjs, encoding='utf-8').read()).group(1)))
try:
    lines = [json.loads(l) for l in open(log, encoding='utf-8') if l.strip()]
except OSError:
    print('  FAIL  privacy (item 40): the server wrote no request log'); sys.exit(1)
bad, own, page_q = [], 0, 0
for r in lines:
    m, raw, ref = r.get('m', ''), r.get('p', ''), r.get('ref', '')
    u = urllib.parse.urlsplit(raw)
    try:
        path = urllib.parse.unquote(u.path, errors='strict')
    except UnicodeDecodeError:
        path = u.path
    q = u.query
    why = ''
    if MARK in (raw + ' ' + urllib.parse.unquote(raw) + ' ' + ref + ' ' + urllib.parse.unquote(ref)).lower():
        why = 'the marker of a file name'
    elif path.startswith(folder):
        p = path[len(folder):]
        rp = urllib.parse.urlsplit(ref) if ref else None
        nav = p in ('', 'editor.html') and m == 'GET' and r.get('mode') == 'navigate'
        # a Referer only as a worker's own script address (a worker takes its policy from its script's headers: the test server sends
        # same-origin, the site no-referrer), or run.html opening the editor; never a page's address
        if ref and not (rp.path.startswith(folder) and rp.path[len(folder):] in prog and rp.path[len(folder):].endswith('.js') and not rp.query or nav and rp.path.startswith('/' + rel + '/')):
            why = 'a Referer from the editor (%s)' % ref[:80]
        elif nav:
            if q: page_q += 1   # (the editor's page asked for with a query: the old ?file= link of run.html and of the tests that try one; L1 of the design)
        elif p in ('', 'editor.html', 'editor') and m == 'GET' and not q:
            pass   # (review B1) the offline worker asks for the editor's own page by its bare address (no query) when a link with a name in its query opens it
        elif p not in prog:
            why = 'not a program file'
        elif m not in ('GET', 'HEAD'):
            why = 'not GET or HEAD'
        elif q and not re.fullmatch(r't=\d{1,20}', q):
            why = 'a query on a program file'
    elif m == 'GET' and (path.startswith('/' + rel + '/') or re.match(r'/(brand|dev/icon-import)/', path) or path == '/favicon.ico' or (path == '/api/files' and not r.get('dest'))):
        own += 1   # run.html and the suite's files, what the suite reads of the desktop layout, the browser's own icon request for run.html, the runner's server check
    elif path in ('/exports/%s.json' % rid, '/exports/%s-progress.json' % rid) and m == 'POST' or path == '/exports/%s-requests.log' % rid and m == 'GET':
        own += 1
    else:
        why = 'outside the editor\'s folder'
    if why:
        bad.append('%s %s (%s, %s)' % (m, raw[:160], r.get('dest') or '-', why))
if bad:
    print('  FAIL  privacy (item 40): %d of %d requests the server was sent are not the editor\'s program files or carry a file name:' % (len(bad), len(lines)))
    for b in bad[:25]: print('          ' + b)
    sys.exit(1)
print('  ok    privacy (item 40): all %d requests the server was sent were program files of the editor (%d of them its page with a query: run.html\'s old ?file= link, a test\'s own) or the runner\'s own (%d); no file name marker in any path, query or Referer' % (len(lines), page_q, own))
PYEOF
  [ $? -eq 0 ] || LOGCHK=1
fi

# (item 58) a website build for the test site (make-web.ps1 -Staging, --staging here) says noindex, nofollow exactly once and its policy names no
# silicodraw.com address; any other website build has no robots line at all (so a test-site build is never taken for the real one)
STAGECHK=0
if [ -n "$EDITOR" ] && [ -f "$WEBJS" ] && grep -q 'var PROGRAM_FILES = \[' "$WEBJS"; then
  EDF="$ROOT/$EDITOR"; NR=$(grep -ci '<meta[^>]*name="\{0,1\}robots' "$EDF"); NS=$(grep -c '<meta name="robots" content="noindex, nofollow">' "$EDF")
  if [ "$STAGING" = 1 ]; then
    if [ "$NR" = 1 ] && [ "$NS" = 1 ] && ! grep -o '<meta http-equiv="Content-Security-Policy" content="[^"]*"' "$EDF" | grep -qi '//\([a-z0-9-]*\.\)*silicodraw\.com'; then
      echo "  ok    test site: the page says noindex, nofollow once and its policy names no silicodraw.com address"
    else echo "  FAIL  test site: $NR robots line(s), $NS of them noindex, nofollow, or the policy names silicodraw.com ($EDITOR)"; STAGECHK=1; fi
  elif [ "$NR" = 0 ]; then echo "  ok    website build: no robots line (only a test-site build has one)"
  else echo "  FAIL  website build: the page has a robots line, as only a test-site build has (run with --staging for one)"; STAGECHK=1; fi
elif [ "$STAGING" = 1 ]; then echo "  FAIL  --staging needs a website build (--editor dev/web/editor.html, built by make-web.ps1 -Staging)"; STAGECHK=1
fi

# print the results (the scratch figure, if the page could not remove it, goes in cleanup)
PYTHONIOENCODING=utf-8 "$PY" - "$REPORT" <<'EOF'
import json, sys
r = json.load(open(sys.argv[1], encoding='utf-8'))
for t in r.get('tests', []):
    tag = 'skip' if t.get('skip') else 'ok  ' if t.get('ok') else 'FAIL'
    line = '  %s  %s' % (tag, t.get('name'))
    if t.get('msg'):
        line += ' -- ' + t['msg']
    if t.get('ms') is not None:
        line += ' (%s ms)' % t['ms']
    print(line)
env = r.get('env') or {}
print('%s passed, %s failed, %s skipped in %.1f s (%s%s)' % (r.get('passed'), r.get('failed'), r.get('skipped'), (r.get('ms') or 0) / 1000, env.get('ua'), ', web version' if env.get('web') else ''))
ok = r.get('ok') is True
print('All browser tests passed.' if ok else 'Browser tests FAILED.')
sys.exit(0 if ok else 1)
EOF
RC=$?
[ "$FILECHK" = fail ] && { echo 'Browser tests FAILED (file page).'; RC=1; }
[ "$LOGCHK" = 1 ] && { echo 'Browser tests FAILED (request log, item 40).'; RC=1; }
[ "$STAGECHK" = 1 ] && { echo 'Browser tests FAILED (test-site build, item 58).'; RC=1; }
exit $RC
