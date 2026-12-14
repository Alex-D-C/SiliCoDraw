#!/usr/bin/env python3
"""SiliCoDraw server (cross-platform twin of serve.ps1).

    python3 serve.py              -> http://localhost:8770/
    python3 serve.py --port 9000
    python3 serve.py --host 0.0.0.0   (reachable on your network; see README "Privacy")
    python3 serve.py --data <folder>  (keep the figures in that folder for this run; File -> Where figures are kept... sets it for good)

What it does:
  * serves figure-editor.html and the files in this folder
  * saves figures   (POST <name>.json), keeping a snapshot in history/<name>/ at most every 5 minutes
  * sends a figure with its version (ETag); a save made from an older version (If-Match) is refused with 409 and
    the current file, so the editor merges; a read that sends the version it has (If-None-Match) gets 304 when unchanged
  * writes exports  (POST exports/<name>.png|svg|pdf|tif|pptx) and inserted images (POST assets/<name>.png|jpg|svg|...)
  * api/files, api/history?file=..., api/rename, api/move, api/delete   for the editor's File menu
  * the files of Home's parts (item 36): POST lab/..., tables/..., documents/... and data/<name>.analysis.json and the like (TAB_RE),
    api/files?scope=tabs (their list), api/delete?scope=tabs&file=<path> (one of them, for good)
  * the record of placements of Home's parts (item 42): GET and POST assets/tabs__links.json are answered from this user's settings folder
    (beside the server id: placements/<the figures folder's key>.json), never from the figures folder (see links_file, links_move_once)
  * api/storage: the figures folder (figures, archive/, trash/, history/, assets/, exports/), this folder by default, or any other
    folder such as one synced by Dropbox, OneDrive, Google Drive, iCloud Drive or Box; the program itself stays here
  * api/quit (POST): stops the server (File -> Quit SiliCoDraw in the editor)
  * writes (every POST) are accepted only from the editor's own page (Origin = this server's exact address and port) or from
    a tool that sends no Origin (curl, scripts, the tests; with --host only from this computer itself); never from another site or
    another port of this computer
  * reads from another site's page (Sec-Fetch-Site cross-site or same-site: an <img>, a prefetch, a script) get one 403 for every
    address, except opening the editor itself in a tab; a page can still tell that something listens on the port, not what (see _cross_site)
  * listens on 127.0.0.1 and [::1] (a browser asks localhost at either; with --host also on that address, see listen_addrs); a second
    start shows the running server only when it proves to be this user's SiliCoDraw (see ours), else it says that another program has the port
No dependencies beyond the Python 3 standard library.
"""
import sys
if sys.version_info < (3, 7):
    sys.exit('SiliCoDraw needs Python 3.7 or newer (this is %d.%d). Get it from https://www.python.org/downloads/' % sys.version_info[:2])
# on Windows 3.8: before it, a junction could not be told from a folder (no st_reparse_tag), so writes could go through one (security round 2)
if sys.platform == 'win32' and sys.version_info < (3, 8):
    sys.exit('On Windows this server needs Python 3.8 or newer (this is %d.%d); Start SiliCoDraw.bat needs no Python at all.' % sys.version_info[:2])
import argparse, errno, glob, hashlib, hmac, ipaddress, json, os, re, secrets, shutil, socket, stat, subprocess, tempfile, threading, time, unicodedata, urllib.parse, urllib.request, webbrowser
from datetime import datetime
import socketserver
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.realpath(os.path.dirname(os.path.abspath(__file__)))   # realpath: a folder reached through a symlink still works
# (no name starting with a dot: ...json had no name of its own for its history folder; none whose stem ends in a dot: on Windows figure..json
# has history/figure. = history/figure, another figure's; \Z, not $: $ let "a.json" + a line break through. Any case, as serve.ps1's -match; security round 3)
NAME_RE = re.compile(r'^[\w\-](?:[\w.\-]*[\w\-])?\.json\Z', re.I)
FILE_RE = re.compile(r'^(?:(?a:exports|assets)/[\w.\-]+\.(?a:png|svg|jpg|jpeg|gif|webp|mp4|m4v|webm|pptx|pdf|tif|tiff|json|cif|pdb|bcif)|(?a:exports)/[\w.\-]+\.(?a:ics|txt)|(?a:data/[\w\-][\w.\-]*\.csv))\Z', re.I)   # exports, inserted images and videos (items 11/12), the user's icon library, the list of imported icon packs (assets/icon-packs.json; the packs, icon-expansions/, are program files), 3D structure files (item 14: .cif, .pdb, .bcif).
# (?a:...): the folder and the type in ASCII letters of any case only; with re.I alone "aſſets" (a long s) matched too (security round 3)
# data/<name>.csv (item 17): the user's data sets, tables the editor reads as text and never runs; .csv only
DATA_SET_RE = re.compile(r'^[\w\-][\w.\-]*\.csv\Z', re.I | re.A)
# exports/<name>.ics and .txt (item 29: a schedule's calendar file and its text) are in FILE_RE above, in exports/ only.
# (item 36, step 5) The files of Home's parts at their own paths: lab/ (protocols, runs, the notebook, its pictures, layouts, scoring sessions,
# plans, schedules, blinding keys, the lab trash), tables/, documents/, and beside the data sets in data/ an analysis log, test copies and kept
# versions. Exact names only, in ASCII letters, digits, '.' and '-' of this case (no '_', no letter of another alphabet, no other case of a folder
# or a type): each part starts with a letter or digit, a folder ends with one or '-', no '..', at most 80 characters a part and 200 in all, at
# most 4 parts in lab/ (lab/notebook/2026/2026-11-27.json), 3 in documents/ (documents/journals/x.json), 2 in tables/ and data/; no part named
# as a Windows device (con, nul, com1...). Each folder takes its own types only. The same rule as serve.ps1's $tabRe and Test-TabFile.
# a folder; never one named like a file of these types (lab/Foo.json/x.json could stand beside lab/Foo.json: review B10, 2026-11-27)
_TSEG = r'(?![A-Za-z0-9.\-]*\.(?:json|txt|png|jpg|jpeg|gif|webp|svg|pdf|csv|kept)/)[A-Za-z0-9](?:[A-Za-z0-9.\-]*[A-Za-z0-9\-])?'
_TNAME = r'[A-Za-z0-9][A-Za-z0-9.\-]*'                    # a file's name before its type
TAB_RE = re.compile(r'^(?!.*\.\.)(?:lab/(?:%s/){0,2}%s\.(?:json|txt|png|jpg|jpeg|gif|webp)'
                    r'|lab/trash/%s/%s\.(?:svg|pdf|csv|kept)'   # (the lab trash also keeps a removed picture, data set or kept version)
                    r'|tables/%s\.json|documents/(?:%s/)?%s\.json'
                    r'|data/%s\.(?:analysis\.json|labels\.json|test\.json|test-[0-9]{1,6}\.json|import-[0-9]{1,6}\.kept))\Z'
                    % (_TSEG, _TNAME, _TSEG, _TNAME, _TNAME, _TSEG, _TNAME, _TNAME))
TAB_FLAT_RE = re.compile(r'^assets/tabs__[A-Za-z0-9][A-Za-z0-9_.\-]*\.(?:json|png|svg|jpg|jpeg|gif|webp|pdf)\Z')   # where the store kept them before
TAB_INDEX = 'assets/tabs__index.json'   # the store's own list: listed and deleted never
TAB_LINKS = 'assets/tabs__links.json'   # the record of placements (the Home tabs' trust rule): written by the loader only, listed and deleted never (serve.ps1 $tabLinks); since item 42 this address is answered from the settings folder (see links_file), never from the figures folder
TAB_DIRS = ('lab', 'tables', 'documents')
TAB_LOCK = threading.Lock()   # (review B11) a write of Home's files and a delete that prunes folders, one at a time
TAB_MAX = 64 * 1024 ** 2   # bytes: a bigger file of these is refused (413) before it is read (a notebook picture is at most 25 MB)
WIN_DEVICE_RE = re.compile(r'^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|\Z)', re.I)


def win_device(rel):
    """(Bug round 11) A part of rel that Windows keeps for a device: con, prn, aux, nul, com0-9, lpt0-9, also with a type (nul.json, con.png) and
    with a superscript digit (COM¹: NFKC makes it 1). Writing there fails on Windows or reaches the device, so a NEW file of that name is refused
    on every system (a folder made on Linux stays usable on Windows). Files already there are still read, listed and moved (never locked out).
    The same rule as serve.ps1's Test-WinDevice."""
    return isinstance(rel, str) and any(WIN_DEVICE_RE.match(unicodedata.normalize('NFKC', s)) for s in rel.split('/'))


WIN_DEVICE_MSG = 'Windows keeps this name for a device (con, prn, aux, nul, com1 to com9, lpt1 to lpt9): choose another name.'


def name_fold(s):
    """(Bug round 11) A name as a disk that ignores letter case or Unicode form may take it: NFKC (the Kelvin sign is K), then upper and lower
    case (the long s is S, the dotless i is I). Used to refuse a look-alike of the record of placements. serve.ps1's Get-NameFold."""
    return unicodedata.normalize('NFKC', s).upper().lower()


def tab_file(rel):
    """A path of the figures folder that Home's parts write (see TAB_RE), or one the store kept flat in assets/ before (TAB_FLAT_RE; listed and
    deleted, so its one-time move can finish, never written through this rule: it is an assets/ file of FILE_RE). -> 'tab', 'flat' or ''."""
    if not isinstance(rel, str) or len(rel) > 200 or any(WIN_DEVICE_RE.match(s) for s in rel.split('/')):
        return ''
    if TAB_RE.match(rel) and all(len(s) <= 80 for s in rel.split('/')):   # (a flat name is one part of up to 200 characters, as the store made them)
        return 'tab'
    return 'flat' if TAB_FLAT_RE.match(rel) and rel.lower() not in (TAB_INDEX, TAB_LINKS) else ''   # (lower: on a disk that ignores case, assets/tabs__INDEX.json is the index; the same for the record of placements)


def tab_walk(doubt=None):
    """Every file of tab_file's rule in the figures folder, as (rel, full), sorted by rel: lab/, tables/ and documents/ to 3 folders deep, the
    files directly in data/ and assets/. Never through a link or junction (a folder that is one is not looked into, a file that is one is left
    out). A folder that cannot be listed (not one that is not there) is named in doubt when given."""
    out = []

    def walk(rel, deep):
        if linked(DATA, rel):
            return
        try:
            names = os.listdir(os.path.join(DATA, *rel.split('/')))
        except (FileNotFoundError, NotADirectoryError):   # (not there, or a file of that name: nothing to list, as serve.ps1)
            return
        except OSError:
            if doubt is not None:
                doubt.append(rel + '/ cannot be listed')
            return
        for n in names:
            r = rel + '/' + n
            try:
                st = os.lstat(os.path.join(DATA, *r.split('/')))
            except OSError:
                continue
            if stat.S_ISDIR(st.st_mode) and deep < 3 and not linked(DATA, r):
                walk(r, deep + 1)
            elif stat.S_ISREG(st.st_mode) and tab_file(r) and not linked(DATA, r):
                out.append((r, os.path.join(DATA, *r.split('/'))))
    for d in TAB_DIRS:
        walk(d, 1)
    for d in ('data', 'assets'):
        walk(d, 3)
    return sorted(out)


def tab_case(rel):
    """(Review B10, 2026-11-27) The part of rel that another entry beside it names in another letter case ('' when none): on Windows and macOS
    lab/Notes.json and lab/notes.json are one file, so a write there answers 409 on every system, and a folder moved between them behaves the same.
    Every part is checked against its folder's entries, from the figures folder down (as serve.ps1 Get-TabCase)."""
    d = DATA
    for seg in rel.split('/'):
        try:
            names = os.listdir(d)
        except OSError:
            return ''   # (not there yet: nothing beside it below)
        low = seg.lower()
        if any(n != seg and n.lower() == low for n in names):
            return seg
        if seg not in names:
            return ''
        d = os.path.join(d, seg)
    return ''


def tab_dirs(rel, made):
    """Make the folders of a tab path that are missing, each one added to made as it is made (deepest last; tab_undo takes them away again)."""
    d = DATA
    for seg in rel.split('/')[:-1]:
        d = os.path.join(d, seg)
        if not os.path.isdir(d):
            os.mkdir(d)
            made.append(d)


def tab_undo(made):
    """The folders a failed write made, removed again (only while empty; never one it did not make)."""
    for d in reversed(made):
        try:
            os.rmdir(d)
        except OSError:
            return


def tab_put(rel, body):
    """Write one of Home's files whole (write_atomic), its missing folders made. A folder that vanished between being made and the write (a
    delete's tab_prune of the same folder at that moment; review B11) is made again and the write tried once more. When the write fails, the
    folders it made go again (review B10) and the error goes on."""
    full = os.path.join(DATA, *rel.split('/'))
    made = []
    try:
        for attempt in (1, 2):
            tab_dirs(rel, made)
            try:
                write_atomic(full, body)
                return
            except FileNotFoundError:
                if attempt == 2 or os.path.isdir(os.path.dirname(full)):
                    raise
    except BaseException:
        tab_undo(made)
        raise


def tab_prune(rel):
    """After a delete: the folders it leaves empty below the second level (lab/trash/<id>/, lab/notebook/2026/), never one through a link."""
    segs = rel.split('/')
    for k in range(len(segs) - 1, 2, -1):
        sub = '/'.join(segs[:k])
        if linked(DATA, sub):
            return
        try:
            os.rmdir(os.path.join(DATA, *segs[:k]))
        except OSError:
            return
TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
         '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml; charset=utf-8', '.png': 'image/png',
         '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
         '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
         '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
         '.pdf': 'application/pdf', '.tif': 'image/tiff', '.tiff': 'image/tiff',
         '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm',   # videos the user inserted (items 11/12, phase 3)
         '.csv': 'text/csv; charset=utf-8',   # data sets (item 17), served from data/ under the rules of the user's files
         '.ics': 'text/calendar; charset=utf-8',   # a schedule's calendar file (item 29), exports/ only
         '.cif': 'text/plain; charset=utf-8', '.pdb': 'text/plain; charset=utf-8', '.bcif': 'application/octet-stream',   # 3D structure files (item 14), assets/ only: data the frame reads, never a page
         '.ico': 'image/x-icon', '.icns': 'image/icns',   # the app icons in brand/
         '.ttf': 'font/ttf'}   # (item 106) the fonts a vector PDF embeds (lib/fonts/), read by the editor's fetch
SNAPSHOT_EVERY = 300   # seconds
ANY_HOST = False       # True when started with --host other than 127.0.0.1 (reachable from the network on purpose)
PORT = 8770            # this server's port: a write's Origin must name it (see Handler._origin_ok)
KEEP_SNAPSHOTS = 60
SAVE_LOCK = threading.Lock()   # a version check and the write after it are one step (requests run in threads)
CONFIG = os.path.join(ROOT, '.silicodraw-folder')   # the figures folder chosen in the editor (one line); never replaced by the updater
DATA = ROOT            # where the figures are kept (DATA_DIRS below them too); the program's own files are always in ROOT
DATA_DIRS = ('archive', 'trash', 'history', 'assets', 'exports', 'data', 'lab', 'tables', 'documents')   # data/: the data sets (item 17), CSV files the editor reads; lab/, tables/, documents/: Home's parts (item 36, see TAB_RE)
DATA_FIXED = False     # started with --data: for this run only, not changed from the editor
# folders of the program (and the figures folder's own folders): a figures folder inside one is refused (security round 3: figure saves
# overwrote program files there, notices/notices.json, a pack's names.json). A folder of the user's own beside them stays fine
PROGRAM_DIRS = ('brand', 'docs', 'examples', 'icon-expansions', 'lib', 'notices', 'tests', 'dev', 'outreach', 'release', 'updates') + tuple(d for d in DATA_DIRS if d != 'data')   # (data/ holds only .csv files: a figures folder chosen there, as before item 17, stays fine. lab/, tables/ and documents/ hold .json files a figure saved there would overwrite, lab/registry.json: refused, item 36; a folder chosen there before stays, as every chosen folder is not checked again at start)
RANGE_MAX = 4 * 1024 ** 2   # bytes: the most one answer to a Range request sends (the browser asks again for the rest; see byte_range)
MAX_BODY = 2 * 1024 ** 3   # bytes: a bigger upload is refused (413) before it is read; the largest export a browser makes stays below it
NO_CONFIRM = False     # --test together with SILICODRAW_NO_CONFIRM (the browser suite's servers; see confirm_folder)
TEST = False           # --test: the browser suite's servers, the only ones that serve tests/ (see withheld)
REQUEST_LOG = ''       # --test --request-log <file>: one line per request this server is sent (item 40's permanent test; see log_request_line)
REQUEST_LOG_LOCK = threading.Lock()
SERVER_ID = ''         # this user's id of SiliCoDraw servers (see server_id)
SERVERS = []           # on 127.0.0.1 and [::1]: api/quit stops both
UMASK = 0o022          # read at the start (main): a file written through a temporary one gets the permissions a plain write gave it


def first_dir(path):
    """The first part of a path, without regard to case, as the disks of Windows and macOS read it: ASSETS/x.svg is assets/x.svg there, and
    it was served from the program folder without the sandbox (security round 3). casefold, not lower: "aſſets" (a long s) is assets too."""
    return path.split('/', 1)[0].casefold()


def bad_path(path):
    """A path of the address that names a file in any but the plain way (security round 3): a backslash, a part that is empty, . or .. (sent
    as %2f, %2e: .%2fassets/x.svg and x/..%2fassets/x.svg were read as program files, without the sandbox), a part ending in a dot or a space
    (Windows drops them), a ~ (a Windows short name, UPDATE~1) or : (a stream, assets::$INDEX_ALLOCATION), a control character, and a first part
    with a letter outside ASCII before a / (no folder of the program or of the figures has one, and a disk that ignores case may read "aſſets" as
    assets: security round 3). 404, as serve.ps1."""
    return ('\\' in path or any(ord(c) < 32 for c in path) or ('/' in path and any(ord(c) > 127 for c in path.split('/', 1)[0]))
            or any(s in ('', '.', '..') or s[-1] in '. ' or '~' in s or ':' in s for s in path.split('/'))
            or (not path.isascii() and name_fold(path) == TAB_LINKS))   # (bug round 11) a look-alike of the record of placements (assets/tabs__linkſ.json): a disk that folds case by Unicode rules may take it for the figures folder's old record


def below(full, folder, st):
    """Where full lies inside folder ('/' between the parts, '' for the folder itself), None when it lies elsewhere. By the spelling first, then
    by the file system (the same device and file number as st, folder's os.stat): on macOS and Windows a name in another letter case or Unicode
    form is the same folder, and ~/SiliCoDraw/Figures/x.html was served as a program file beside a figures folder ~/SiliCoDraw/figures
    (security round 3). A file system that gives no file numbers (st_ino 0) is judged by the spelling alone."""
    if os.path.normcase(full) == os.path.normcase(folder):
        return ''
    if os.path.normcase(full).startswith(os.path.normcase(folder.rstrip(os.sep)) + os.sep):
        return full[len(folder.rstrip(os.sep)) + 1:].replace(os.sep, '/')
    if st is None or not st.st_ino:
        return None
    p, rest = full, []
    while True:
        try:
            if os.path.samestat(os.stat(p), st):
                return '/'.join(reversed(rest))
        except OSError:
            pass
        up = os.path.dirname(p)
        if up == p:
            return None
        rest.append(os.path.basename(p))
        p = up


def stat_of(p):
    try:
        return os.stat(p)
    except OSError:
        return None


def data_zone(rel):
    """Where a figures folder keeps the user's files: a .json at its top (the figures) and its folders (archive, trash, history, assets, exports)."""
    return ('/' not in rel and rel.lower().endswith('.json')) or first_dir(rel) in DATA_DIRS


def owner(full):
    """Whose file full (a real path) is: ('data', rel in the figures folder), ('program', rel in the program folder), or (None, None): not to
    be served (outside both, or a figure or data folder left in the program folder while the figures are kept elsewhere). By where the file
    lies, never by the address (security round 3: with the figures in ~/SiliCoDraw/figures, figures/x.html was served as a program page and
    figures/Taxes.txt was served at all). Of two folders inside each other the inner one decides: with the figures folder the program folder
    (the default) only the figures and their folders are the user's; with the program inside the figures folder (~/Documents/SiliCoDraw) the
    program's own files stay the program's."""
    rst = stat_of(ROOT)
    r = below(full, ROOT, rst)
    inner = '' if DATA == ROOT else below(DATA, ROOT, rst)   # where the figures folder lies in the program folder
    if inner == '':
        if r is None:
            return None, None
        return ('data', r) if data_zone(r) else ('program', r)
    d = below(full, DATA, stat_of(DATA))
    if d is not None and (r is None or inner is not None):
        return 'data', d
    if r is not None and not data_zone(r):
        return 'program', r
    return None, None


def data_file(rel):
    """A file the figures folder serves: a figure at its top or a file inside one of its folders (security round 3: assets/..%2fTaxes/2025.txt
    read any file of a chosen folder)."""
    return rel is not None and (bool(NAME_RE.match(rel)) or ('/' in rel and first_dir(rel) in DATA_DIRS))


def in_program(folder):
    """The program's folder a figures folder would lie in (brand, notices, ...; see PROGRAM_DIRS), '' when it is not inside one."""
    real = os.path.realpath(folder)
    if not os.path.normcase(real).startswith(os.path.normcase(ROOT) + os.sep):
        return ''
    first = real[len(ROOT) + 1:].split(os.sep)[0]
    return first if first.casefold() in PROGRAM_DIRS or first.startswith('.') else ''


def program_msg(folder, part):
    return '%s is inside the SiliCoDraw program (its folder "%s"), where updates replace files: choose a folder of your own outside it.' % (folder, part)   # (the same words as serve.ps1)


def id_file():
    """Where this user's server id is kept: %LOCALAPPDATA%\\SiliCoDraw\\server-id on Windows (the same file as serve.ps1), else ~/.config/SiliCoDraw/server-id."""
    base = os.environ.get('LOCALAPPDATA') if os.name == 'nt' else (os.environ.get('XDG_CONFIG_HOME') or os.path.join(os.path.expanduser('~'), '.config'))
    return os.path.join(base, 'SiliCoDraw', 'server-id') if base else ''


def server_id(create):
    """This user's id of SiliCoDraw servers: 64 hex digits in a file only this user can read (security round 3). A server proves with it that it
    is SiliCoDraw (see proof), so a second start never opens the browser on another program that took the port, at the editor's own address
    (its figures in localStorage). create: make it when missing, or replace one that others can read or that is damaged."""
    p = id_file()
    if not p:
        return ''
    try:
        st = os.stat(p)
        trusted = os.name == 'nt' or (st.st_uid == os.getuid() and not st.st_mode & 0o077)
        if not trusted and st.st_uid == os.getuid():
            # others may read it: narrowed, and not used (it may have been read; create replaces it below). A file system that shows every file
            # as open to all and cannot narrow one (WSL's /mnt/c, some network homes) keeps it as it is: a new one would be no safer there, and
            # it was replaced at every start, so "already running" never worked (security round 3)
            os.chmod(p, 0o600)
            trusted = bool(os.stat(p).st_mode & 0o077)
        if trusted:
            with open(p, encoding='ascii') as f:
                v = f.read().strip()
            if re.fullmatch(r'[0-9a-f]{64}', v):
                return v
    except (OSError, ValueError):
        pass
    if not create:
        return ''
    v = secrets.token_hex(32)
    try:
        os.makedirs(os.path.dirname(p), mode=0o700, exist_ok=True)
        if os.path.lexists(p):   # there, but not to be trusted: a new one in its place (a temporary file of this user's only, then swapped in)
            fd, tmp = tempfile.mkstemp(prefix='server-id.', suffix='.tmp', dir=os.path.dirname(p))
            with os.fdopen(fd, 'w') as f:
                f.write(v)
            os.replace(tmp, p)
        else:
            fd = os.open(p, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, 'O_NOFOLLOW', 0), 0o600)
            with os.fdopen(fd, 'w') as f:
                f.write(v)
        return v
    except FileExistsError:   # another server made it just now
        return server_id(False)
    except OSError:
        return ''


# (item 42, D42) the record of placements (the Home tabs' trust rule) is the user's side, so it is kept beside this user's server id
# (%LOCALAPPDATA%\SiliCoDraw\placements\ on Windows, ~/.config/SiliCoDraw/placements/ elsewhere), one file per figures folder, never in the figures folder:
# a folder taken over from someone else (copied by hand, a shared drive) brings no placements that count as this user's. The editor still reads and
# writes it at assets/tabs__links.json; this server answers that address from here. The same in serve.ps1 (Get-FolderKey, Get-LinksFile, Move-LinksOnce)
LINKS_LOCK = threading.Lock()   # a read, a write or the one-time move of the record, one at a time
LINKS_MOVED = 'moved-from-folder'   # the mark that the one-time move was made (or found nothing to move): never again for this user


def folder_key(folder):
    """The figures folder's key in the settings folder: sha256 of its real path, on Windows in lower case with backslashes (as serve.ps1
    Get-FolderKey). A folder renamed or moved outside SiliCoDraw is another folder: its placements ask once before following the user's files again."""
    p = os.path.realpath(folder)
    if os.name == 'nt':
        p = p.replace('/', '\\').lower()
    if len(p) > 1 and p[-1] in '\\/' and not re.fullmatch(r'[A-Za-z]:\\', p):
        p = p.rstrip('\\/')
    return hashlib.sha256(p.encode('utf-8')).hexdigest()


def links_dir():
    """This user's folder of records of placements, '' when there is no settings folder (no home, no LOCALAPPDATA)."""
    p = id_file()
    return os.path.join(os.path.dirname(p), 'placements') if p else ''


def links_file(folder):
    """Where the record of placements of this figures folder is kept ('' when nowhere: see links_dir)."""
    d = links_dir()
    return os.path.join(d, folder_key(folder) + '.json') if d else ''


def links_write(full, body):
    """A record written whole (write_atomic), its folder made for this user only, the file readable by this user only (as the server id)."""
    os.makedirs(os.path.dirname(full), mode=0o700, exist_ok=True)
    write_atomic(full, body)
    if os.name != 'nt':
        os.chmod(full, 0o600)


def links_move_once(folder):
    """(item 42) The one-time move: the record an earlier SiliCoDraw kept inside the figures folder (assets/tabs__links.json) goes to the settings folder,
    once per user, and only from the folder this server was started with from its own setting (the chosen folder, else the program folder; never a
    --data folder, which the tests use). A folder chosen or copied in later never brings its own record in: after that first start the mark is there.
    Nothing in the settings folder is replaced (a folder's record left beside one that is there already stays in the folder, unread). Returns what it did."""
    d = links_dir()
    if not d or os.path.exists(os.path.join(d, LINKS_MOVED)) or data_gone():
        return ''
    src = os.path.join(folder, *TAB_LINKS.split('/'))
    dst = links_file(folder)
    said = ''
    with LINKS_LOCK:
        try:
            if os.path.isfile(src) and not linked(folder, TAB_LINKS) and not os.path.exists(dst):
                with open(src, 'rb') as f:
                    body = f.read()
                links_write(dst, body)
                os.remove(src)   # (moved: a copy of the folder made later carries no record)
                said = 'moved'
            os.makedirs(d, mode=0o700, exist_ok=True)
            write_atomic(os.path.join(d, LINKS_MOVED), ('%s\n%s\n' % (datetime.now().isoformat(timespec='seconds'), os.path.realpath(folder))).encode('utf-8'))
        except OSError as e:   # tried again at the next start
            return 'not moved (%s)' % e
    return said


def proof(key, nonce, addr, port):
    """What a SiliCoDraw server answers to api/storage?nonce=...: bound to the question (nonce), to the address it was asked at (127.0.0.1 or
    ::1, so a program on [::1] that passes the question on to the real server on 127.0.0.1 gets an answer that fails) and to its port.
    The same in serve.ps1 (Get-Proof)."""
    return hmac.new(key.encode('ascii'), ('SiliCoDraw %s %s %d' % (nonce, addr, port)).encode('ascii'), hashlib.sha256).hexdigest()


def ours(addr, port):
    """True: this user's SiliCoDraw answers at addr:port (it knows the id), False: another program answers there, None: nothing listens."""
    try:
        socket.create_connection((addr, port), timeout=3).close()
    except OSError:
        return None
    key, nonce = server_id(False), secrets.token_hex(16)
    url = 'http://%s:%d/api/storage?brief=1&nonce=%s' % ('[%s]' % addr if ':' in addr else addr, port, nonce)
    try:   # Host: localhost, which serve.ps1 (HttpListener) wants; no proxy
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(urllib.request.Request(url, headers={'Host': 'localhost:%d' % port}), timeout=3) as r:
            got = json.loads(r.read(65536).decode('utf-8')).get('proof')
    except Exception:
        return False
    return bool(key) and isinstance(got, str) and hmac.compare_digest(got, proof(key, nonce, addr, port))


def data_gone():
    """A chosen folder that cannot be reached at the moment (an unplugged drive, a sync app stopped). Figures are then refused with 503, and never
    read from or written to anywhere else: a figure is not "new" because its folder is away, and it comes back by itself."""
    return DATA != ROOT and not os.path.isdir(DATA)


def is_data_request(path, q):
    return bool(NAME_RE.match(path)) or first_dir(path) in DATA_DIRS or path in ('api/move', 'api/delete', 'api/delete-plan', 'api/rename', 'api/history') or (path == 'api/files' and q.get('scope', [''])[0] != 'examples')


def icloud_away(full):
    """iCloud Drive on older macOS keeps a figure it has moved off this Mac as .<name>.icloud: the figure exists, so it is fetched, not treated as new."""
    mark = os.path.join(os.path.dirname(full), '.%s.icloud' % os.path.basename(full))
    if os.path.exists(full) or not os.path.exists(mark):
        return False
    try:
        subprocess.Popen(['brctl', 'download', full], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except OSError:
        pass
    return True


def locate(path):
    """Where a path of the address lives: a figure and its data in the figures folder, everything else with the program."""
    return DATA if NAME_RE.match(path) or first_dir(path) in DATA_DIRS else ROOT


# Files of the figures folder (figures, archive/, trash/, history/, assets/, exports/) are the user's data, not the program: a picture
# that came in with a .zip or through a sync folder may be an SVG or HTML with a script, and opened as a page it would run as the
# editor's own origin (and pass the write rule). They are served sandboxed (no scripts, a unique origin), never sniffed; a PDF is
# left out of the sandbox (browsers refuse to show a PDF in one) and runs no page script anyway. <img> / <image> use is unaffected.
# The same headers as serve.ps1 ($userCsp).
USER_CSP = "sandbox; default-src 'none'; img-src data: 'self'; style-src 'unsafe-inline'; font-src data:"
# The editor's own pages (the program's .html files) carry a Content-Security-Policy, the same as serve.ps1 ($pageCsp): only the page's own
# scripts run (its inline scripts by their hash, worked out from the file as it is served, and lib/), so markup that a figure smuggled in can run
# nothing (no handler attribute, no javascript: link), and nothing is sent anywhere but this server and the look-up services: references (2026-11-17), 3D structures (RCSB PDB, AlphaFold DB; item 14).
# No 'unsafe-eval' (security round 4): neither the editor nor its libraries turn text into code in a browser (MathJax's and core-js's
# Function / eval calls run only in Node or old browsers), so a string that reaches eval, Function or a string setTimeout never runs. The CDN
# fallbacks are allowed by their exact files (MathJax: tex-svg.js and its TeX extensions' folder, see MJ_EXT in the editor); no fetch goes
# to a CDN, and the editor makes no frame or worker from a blob. The editor opened from disk puts the same policy in itself (FILE_CSP, without the
# hashes and frame-ancestors; a browser test compares the two): a change here goes there too.
PAGE_CSP = ("default-src 'self'; script-src 'self' __HASHES__ https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/input/tex/extensions/ "
            "https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js; "
            "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; "
            "connect-src 'self' https://api.crossref.org https://api.datacite.org https://eutils.ncbi.nlm.nih.gov https://export.arxiv.org https://files.rcsb.org https://alphafold.ebi.ac.uk; "
            "frame-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'")
# (item 14) The 3D viewer (Mol*, lib/molstar/molstar.js) runs only in a sealed frame: the editor opens lib/silicodraw/mol-frame.html in an
# <iframe sandbox="allow-scripts"> (an opaque origin: no storage, no cookies, no access to the editor's page, its figures or this server's API), and
# this policy, sent with that page wherever it is asked for, seals it a second time (sandbox allow-scripts: also when it is opened on its own, in a
# tab). Mol* needs 'unsafe-eval' (its bundled H.264 encoder's glue calls new Function when the bundle is evaluated); it has it here only, never in
# PAGE_CSP. Nothing goes out of the frame but messages to the editor: no fetch, XMLHttpRequest or WebSocket (connect-src), no picture but data:
# (img-src), no style, worker, frame, plugin, form or <base>. The same in serve.ps1 ($frameCsp) and dev/make-site.ps1 (_headers).
FRAME_CSP = ("default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'none'; img-src data:; connect-src 'none'; worker-src 'none'; "
             "frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'; sandbox allow-scripts")
FRAME_PAGE = 'lib/silicodraw/mol-frame.html'
# (item 14) The frame's scripts are asked for by an opaque origin, so as reads from another site (Sec-Fetch-Site: cross-site), which every
# address refuses (see Handler._cross_site). They are served to it only under an address with a secret of this installation in it,
# /mol-<MOL_KEY>/<one of MOL_FILES> (the same files as /lib/<file>), with Cross-Origin-Resource-Policy: cross-origin there. A page of another
# site cannot guess that address, so it cannot tell that SiliCoDraw runs here; at every other address, and with a wrong secret, it gets the
# same 403 as for any read. The editor learns the address from api/storage (this server's own pages only). MOL_KEY is worked out from this
# user's server id (an HMAC: the id itself, which proves this server to the launcher, never shows), and is random for this run when there is
# none. The same in serve.ps1 (Get-MolKey, Get-MolRel).
MOL_FILES = ('silicodraw/mol-frame.html', 'silicodraw/mol-frame.js', 'molstar/molstar.js')
MOL_RE = re.compile(r'/mol-([0-9a-f]{32})/([a-z]+/[a-z\-]+\.[a-z]+)\Z')
MOL_KEY = ''
# (item 73, --test only) A website build in dev/web/ (the suite's --editor dev/web/editor.html) loads the frame from dev/web/lib/, as silicodraw.com
# does from /silicodraw/lib/, not from the secret address. The host's _headers (dev/make-site.ps1) give the frame page FRAME_CSP and its two scripts
# Access-Control-Allow-Origin: *, which the frame's opaque origin needs to read them. So a test server gives the same to these paths (exactly these
# addresses, the files at them), and lets the frame's cross-site reads of the two scripts through; nothing else gets that header, and a server
# started without --test answers them as any other file (serve.ps1 the same: $webMolJs, $webFrame). Before, a structure on the website build
# could never get its picture from a test server (found 2026-12-03 by the release gate on Windows, where the test runs online with WebGL).
WEB_MOL_JS = ('dev/web/lib/silicodraw/mol-frame.js', 'dev/web/lib/molstar/molstar.js')
WEB_FRAME_PAGE = 'dev/web/' + FRAME_PAGE


def mol_key(sid):
    """The secret part of the frame's address: 32 hex digits, an HMAC of this user's server id (never the id itself), else random (this run)."""
    if not sid:
        return secrets.token_hex(16)
    return hmac.new(sid.encode('ascii'), b'SiliCoDraw mol-frame address', hashlib.sha256).hexdigest()[:32]


def mol_rel(path, key):
    """The file of lib/ that path (the address's path, decoded, with its leading /) names under the frame's secret address, or None: a wrong
    secret, another file, or no key (compared in constant time)."""
    m = MOL_RE.match(path or '')
    if not m or not key or m.group(2) not in MOL_FILES:
        return None
    return m.group(2) if hmac.compare_digest(m.group(1), key) else None


SCRIPT_RE = re.compile(r'<script(?![^>]*\bsrc\s*=)[^>]*>(.*?)</script\s*>', re.I | re.S)
_CSP_MEMO = {}


def page_csp(full, data):
    """PAGE_CSP with the SHA-256 of each inline <script> of this page, as the browser reads it (line ends as \\n)."""
    key = (full, len(data), os.path.getmtime(full))
    if key not in _CSP_MEMO:
        import base64
        text = data.decode('utf-8', 'replace')
        if text.startswith('﻿'):
            text = text[1:]
        hs = ["'sha256-%s'" % base64.b64encode(hashlib.sha256(m.group(1).replace('\r\n', '\n').replace('\r', '\n').encode('utf-8')).digest()).decode('ascii') for m in SCRIPT_RE.finditer(text)]
        if len(_CSP_MEMO) > 20:
            _CSP_MEMO.clear()
        _CSP_MEMO[key] = PAGE_CSP.replace('__HASHES__', ' '.join(hs))
    return _CSP_MEMO[key]


def confirm_folder(folder):
    """A page that asks to keep the figures in another folder (File > Where figures are kept...) is confirmed by the person at this
    computer, in a window of this server that no page can answer (as serve.ps1's Confirm-Folder): code smuggled into the page could
    otherwise point the figures folder at any folder and read its files (2026-11-17). A tool (no Origin: curl, a script, an agent) is not
    asked, as for every write. SILICODRAW_NO_CONFIRM counts only for a server started with --test (the browser suite's, browser.sh /
    browser.ps1), never for one started as usual (security round 3). No is the default answer.
    None = no way to ask here (Linux without zenity or kdialog): the folder is then chosen with --data."""
    if NO_CONFIRM:
        return True
    text = 'Keep your SiliCoDraw figures in this folder?\n\n%s\n\nSay Yes only if you chose this folder yourself, just now, in SiliCoDraw (File > Where figures are kept...).' % folder
    title = 'SiliCoDraw: where figures are kept'
    try:
        if os.name == 'nt':
            import ctypes
            return ctypes.windll.user32.MessageBoxW(None, text, title, 0x4 | 0x20 | 0x100 | 0x1000 | 0x40000) == 6   # Yes/No, question, No first, system modal, topmost; 6 = Yes
        if sys.platform == 'darwin':   # the folder goes in as an argument, never as script text
            r = subprocess.run(['osascript', '-e', 'on run argv', '-e', 'display dialog (item 1 of argv) buttons {"No", "Yes"} default button "No" with title "%s" with icon caution' % title, '-e', 'end run', text],
                               capture_output=True, text=True, timeout=600)
            return r.returncode == 0 and 'Yes' in r.stdout
        for cmd in (['zenity', '--question', '--no-markup', '--title', title, '--text', text], ['kdialog', '--title', title, '--yesno', text]):
            if shutil.which(cmd[0]):
                return subprocess.run(cmd, timeout=600).returncode == 0
        return None
    except Exception:
        return False
    return None


def withheld(rel):
    """What a page is never given, though it lies in the program folder (as serve.ps1's Test-Withheld): anything under a name starting
    with a dot (.git, .silicodraw-folder), the private development material (dev/ except the website build dev/web/, outreach/), the
    updater's figure backups (updates/) and, unless started with --test, the test suite (tests/, release/tests/ in the source folder): its page
    runs the whole suite against the figures folder of whoever opens it (security round 4, C7). Links are resolved before this (realpath), and
    what lies outside the folder is refused. No program file has a letter outside ASCII in its path, so such a path is withheld whole: a disk
    that folds case may read release/te\u017fts (a long s) as release/tests (round 4 red team, R4)."""
    segs = [s for s in re.split(r'[\\/]', rel) if s]
    if any(s.startswith('.') for s in segs) or any(ord(c) > 127 for c in rel):
        return True
    first = segs[0].lower() if segs else ''
    if not TEST and (first == 'tests' or first == 'release' and len(segs) > 1 and segs[1].lower() == 'tests'):
        return True
    return first in ('dev', 'outreach', 'updates') and not (first == 'dev' and len(segs) > 2 and segs[1].lower() == 'web')


def linked(base, rel):
    """True when a part of rel below base is a symbolic link or a junction (as serve.ps1's Test-Linked): a write never goes through one (2026-11-20).
    With assets/ a junction, a read was refused (realpath leads outside the folder), the editor took the picture for missing, and its write
    overwrote the user's own picture of that name where the link leads."""
    p = base
    for s in [x for x in re.split(r'[\\/]', rel) if x]:
        p = os.path.join(p, s)
        try:
            st = os.lstat(p)
        except OSError:
            return False
        if stat.S_ISLNK(st.st_mode) or getattr(st, 'st_reparse_tag', 0) == getattr(stat, 'IO_REPARSE_TAG_MOUNT_POINT', 0xA0000003):
            return True
    return False


def host_name_ok(name):
    """With --host: the names a page on the network may address this server by. An IP address (v4, or v6 in brackets),
    localhost, or this computer's own name (also with .local or its full domain name); any other name is a site that pointed
    its own domain name at this computer (DNS rebinding) and is refused, so it can neither read nor write figures."""
    n = name.lower().rstrip('.') if name else ''
    if not n:
        return False
    if re.match(r'^\d{1,3}(\.\d{1,3}){3}$', n) or re.match(r'^\[[0-9a-f:.]+(%[\w.\-]+)?\]$', n):
        return True
    if n == 'localhost' or n.endswith('.localhost'):
        return True
    if not OWN_NAMES:   # worked out once (getfqdn may ask the DNS)
        own = set()
        try:
            own.add(socket.gethostname().lower())
            own.add(socket.getfqdn().lower())
        except OSError:
            pass
        own |= {o.split('.')[0] for o in own if o}
        own |= {o + '.local' for o in list(own) if o and '.' not in o}
        OWN_NAMES.update(o for o in own if o)
        OWN_NAMES.add('')
    return n in OWN_NAMES


OWN_NAMES = set()   # (host_name_ok)


# (privacy, round 5) on every answer: no other site's page may use one as a picture, script, style or frame of its own (CORP; an existence test by
# load or error, N2), no type is guessed (N2: until then only the figures folder's files had nosniff), and a link or library fetched from the
# editor carries no Referer to another site (N5; same-origin, not no-referrer: a browser may then send "Origin: null" with the editor's own saves,
# which the write check refuses). The same as serve.ps1. (Round 5, last red team, S-R4) Cross-Origin-Opener-Policy: another site that opened the editor
# (window.open of http://localhost:8770/?file=x.json, which the read rule lets through as a navigation) keeps no handle on its window: it could send it to
# another ?file= again and again, see when it closes and count its frames. The presenter view is opened by the editor itself (same origin) and keeps working
EVERY_HEADERS = {'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Referrer-Policy': 'same-origin', 'Cross-Origin-Opener-Policy': 'same-origin'}


def user_file_headers(full):
    """The headers of a file served from the figures folder (see USER_CSP). Given to every file of it, by where it lies (see owner) or by the
    address (security round 3): a figures folder inside the program folder (ROOT/x) has its pictures at x/assets/..., a program address."""
    h = {'X-Content-Type-Options': 'nosniff'}
    if os.path.splitext(full)[1].lower() != '.pdf':
        h['Content-Security-Policy'] = USER_CSP
    return h


def byte_range(h, size):
    """(items 11/12, phase 3) The part of a file of the figures folder's assets/ a Range header asks for (a video is read in parts: Safari asks so,
    and seeking needs it): (start, end), inclusive, at most RANGE_MAX long; 'bad' for one past the end, an empty one or several ranges at once
    (416; several are never accepted); None when there is no Range, or one that is no plain "bytes=a-b", "bytes=a-" or "bytes=-n" (ignored:
    the whole file, as HTTP says). The same as serve.ps1's Get-ByteRange."""
    h = (h or '').strip()
    if not h[:6].lower() == 'bytes=':
        return None
    h = h[6:].strip()
    if ',' in h:
        return 'bad'
    m = re.fullmatch(r'([0-9]{0,15})\s*-\s*([0-9]{0,15})', h)
    if not m or not (m.group(1) or m.group(2)):
        return None
    if not m.group(1):   # the last n bytes
        n = int(m.group(2))
        if n == 0 or size == 0:
            return 'bad'
        start, end = max(0, size - n), size - 1
    else:
        start = int(m.group(1))
        if start >= size:
            return 'bad'
        end = size - 1 if not m.group(2) else int(m.group(2))
        if end < start:
            return None
        end = min(end, size - 1)
    return start, min(end, start + RANGE_MAX - 1)


def storage_answer(q, local):
    """GET api/storage. brief: no looking around the computer's drives. From another device of the network (--host, local False): the folders'
    names only, never their whole paths (the account name) nor the sync apps found here, whose names hold an e-mail address or an organization
    (privacy, round 5, F4). serve.ps1 answers only this computer."""
    ans = {'dir': DATA, 'isDefault': DATA == ROOT, 'missing': DATA if data_gone() else '', 'canChange': not (ANY_HOST or DATA_FIXED), 'program': ROOT,
           'options': [] if q.get('brief') or not local else cloud_folders(), 'mol': 'mol-' + MOL_KEY, 'tabFiles': 1}   # mol: the 3D frame's folder (see MOL_KEY); another device of --host gets it too, as it gets the editor. tabFiles: this server keeps Home's files at their own paths (TAB_RE; the version of that rule)
    if not local:
        ans.update(dir=os.path.basename(DATA), program=os.path.basename(ROOT), missing=os.path.basename(DATA) if ans['missing'] else '')
    return ans


def cloud_folders():
    """The folders of sync apps found on this computer, as [{name, path}]. Dropbox says where it is in its info.json."""
    home = os.path.expanduser('~')
    found = []

    def add(name, p):
        if p and os.path.isdir(p) and not any(os.path.realpath(p) == os.path.realpath(f['path']) for f in found):
            found.append({'name': name, 'path': p})
    for base in (os.environ.get('APPDATA'), os.environ.get('LOCALAPPDATA'), os.path.join(home, '.dropbox')):
        for info in ([os.path.join(base, 'Dropbox', 'info.json'), os.path.join(base, 'info.json')] if base else []):
            try:
                with open(info, encoding='utf-8') as f:
                    for acc in json.load(f).values():
                        add('Dropbox', acc.get('path'))
            except (OSError, ValueError, AttributeError):
                pass
    cs = os.path.join(home, 'Library', 'CloudStorage')   # macOS keeps the sync apps here
    for pat, name, sub in (('Dropbox*', 'Dropbox', ''), ('OneDrive*', 'OneDrive', ''), ('GoogleDrive-*', 'Google Drive', 'My Drive'), ('Box*', 'Box', '')):
        for p in sorted(glob.glob(os.path.join(glob.escape(cs), pat))):
            add(name, os.path.join(p, sub) if sub else p)
    add('iCloud Drive', os.path.join(home, 'Library', 'Mobile Documents', 'com~apple~CloudDocs'))
    add('iCloud Drive', os.path.join(home, 'iCloudDrive'))
    for var in ('OneDrive', 'OneDriveConsumer', 'OneDriveCommercial'):
        add('OneDrive', os.environ.get(var))
    for p in sorted(glob.glob(os.path.join(glob.escape(home), 'OneDrive*'))):
        add('OneDrive', p)
    for p in sorted(glob.glob(os.path.join(glob.escape(home), 'Dropbox*'))):
        add('Dropbox', p)
    for rel in ('Google Drive', 'GoogleDrive', os.path.join('Google Drive', 'My Drive')):
        add('Google Drive', os.path.join(home, rel))
    if os.name == 'nt':
        for c in 'DEFGHIJKLMNOPQRSTUVWXYZ':
            add('Google Drive', c + ':\\My Drive')
    for rel in ('Box', 'Box Sync'):
        add('Box', os.path.join(home, rel))
    return found


def copy_missing(src, dst):
    """Copies the figures to a new folder without replacing anything there. Returns (copied, names that differ there, .json files left behind: no figure's name)."""
    copied, differ = 0, []
    roots = [n for n in os.listdir(src) if n.lower().endswith('.json') and os.path.isfile(os.path.join(src, n))]
    items = [n for n in roots if NAME_RE.match(n)]
    skipped = [n for n in roots if not NAME_RE.match(n)]
    for d in DATA_DIRS:
        for base, _, files in os.walk(os.path.join(src, d)):
            if d == 'exports':
                continue
            items += [os.path.relpath(os.path.join(base, f), src) for f in files]
    for rel in items:
        a, b = os.path.join(src, rel), os.path.join(dst, rel)
        if os.path.exists(b):
            with open(a, 'rb') as f1, open(b, 'rb') as f2:
                if f1.read() != f2.read():
                    differ.append(rel.replace(os.sep, '/'))
            continue
        os.makedirs(os.path.dirname(b), exist_ok=True)
        # a temporary name: a copy that fails leaves no half figure, which a second try would count as already there. Its own new file (mkstemp),
        # never a file or link someone put at <name>.tmp (security round 3)
        fd, tmp = tempfile.mkstemp(prefix=os.path.basename(b) + '.', suffix='.tmp', dir=os.path.dirname(b))
        try:
            with os.fdopen(fd, 'wb') as f, open(a, 'rb') as f1:
                shutil.copyfileobj(f1, f)
            shutil.copystat(a, tmp)
            os.replace(tmp, b)
        except OSError:
            if os.path.lexists(tmp):
                os.remove(tmp)
            raise
        copied += 1
    return copied, differ, skipped


def try_folder(folder):
    """The folder, real path, ready to be written. Raises OSError with a message for the editor when it cannot be used."""
    if os.path.realpath(folder) != ROOT:
        os.makedirs(folder, exist_ok=True)
        probe = os.path.join(folder, '.silicodraw-write-test')
        with open(probe, 'w') as f:
            f.write('ok')
        os.remove(probe)
    return os.path.realpath(folder)


def etag(data):
    """A figure's version: a hash of its content, sent as ETag with the figure (the same as serve.ps1). A save carries it
    back (If-Match, or ?base= from a page that is closing) and is refused with 409 and the file as it is now when the file
    changed since (another window or a tool wrote it): the editor then merges instead of overwriting."""
    return '"%s"' % hashlib.sha256(data).hexdigest()


def entries(paths):
    out = []
    for p in paths:
        try:
            out.append({'name': os.path.basename(p), 'size': os.path.getsize(p),
                        'modified': datetime.fromtimestamp(os.path.getmtime(p)).strftime('%Y-%m-%d %H:%M')})
        except OSError:   # moved or removed just now by another request (the whole list answered 500)
            pass
    return out


def figure_names(d, ok=True):
    """(Item 109) The figures in folder d, as paths sorted by name: the files whose name NAME_RE takes, so every name api/files lists opens (a
    Dropbox conflict copy, "fig (Ann's conflicted copy 2026-12-10).json", was listed and answered 404). ok=False: the other .json files there,
    neither a folder nor a name starting with a dot (macOS's ._fig.json), which Home names in a note (api/files?scope=unopenable). NAME_RE
    itself is not widened (it keeps out path tricks, a stem ending in a dot, a line break). The same rule as serve.ps1's Get-FigureFiles."""
    out = []
    for p in sorted(glob.glob(os.path.join(glob.escape(d), '*.json'))):
        n = os.path.basename(p)
        if bool(NAME_RE.match(n)) == ok and not n.startswith('.') and n.lower().endswith('.json') and os.path.isfile(p):
            out.append(p)
    return out


def mtime(p):
    try:
        return os.path.getmtime(p)
    except OSError:
        return 0


def stamped(e):
    """A snapshot's time is the version's own time (in its name), as serve.ps1 lists it, not the time it was copied."""
    m = re.match(r'^(\d{4}-\d\d-\d\d)_(\d\d)-(\d\d)', e['name'])
    if m:
        e['modified'] = '%s %s:%s' % m.groups()
    return e


def write_atomic(full, body):
    """Write a temporary file and swap it in: a full disk, a crash or a poll mid-write never sees a truncated figure. The temporary file is new
    and has a name of its own (mkstemp), and the swap replaces the name, never writes where a link there leads: a link put at figure.json.tmp
    took the figure, and figure.json became the link (security round 3). Also for snapshots and a closed window's kept change."""
    fd, tmp = tempfile.mkstemp(prefix=os.path.basename(full) + '.', suffix='.tmp', dir=os.path.dirname(full))
    try:
        with os.fdopen(fd, 'wb') as f:
            f.write(body)
        if os.name != 'nt':
            os.chmod(tmp, 0o666 & ~UMASK)   # as open() made it (mkstemp: 0600)
        try:
            os.replace(tmp, full)
        except OSError:   # Windows: the figure is open in another program without delete sharing
            shutil.copyfile(tmp, full)
            os.remove(tmp)
    except BaseException:
        if os.path.lexists(tmp):
            os.remove(tmp)
        raise


# a temporary file of a save (write_atomic: <name>.<8 of [a-z0-9_]>.tmp; serve.ps1's Write-Atomic: <name>.<12 hex>.tmp) that a crash or a power cut
# left behind (privacy, round 5, F9: it holds a whole figure, and a sync app uploads it). TMP_PIC_RE (round 5, last red team, S-R6): the same for a
# picture or library that copy_missing / Copy-Missing was copying into a new figures folder's assets/ when it broke off
TMP_RE = re.compile(r'^[\w\-][\w.\-]*\.json\.(?:[a-z0-9_]{8}|[0-9a-f]{12})\.tmp\Z')
TMP_PIC_RE = re.compile(r'^[\w\-][\w.\-]*\.(?i:png|svg|jpe?g|gif|webp|tiff?|pdf|pptx|json)\.(?:[a-z0-9_]{8}|[0-9a-f]{12})\.tmp\Z')
TMP_AGE = 86400   # seconds: only older than a day (a save of another server running now is never touched)


def clean_stale_tmp(base=None):
    """At start: removes the servers' own stale temporary files at the top of the figures folder, in archive/, trash/, history/<name>/ and assets/.
    Only names of their own pattern, only plain files, never through a link (a folder that is a link is not looked into). Errors are ignored.
    (Round 5, S-R6) Where the system can (not Windows), each folder is opened without following a link, relative to the folder it is in, and the
    files are listed and removed through that open folder: a folder swapped for a link between the check and the removal (by anyone who can
    write the figures folder, such as a sync collaborator) is not followed. Elsewhere the link check is made again right before each removal."""
    base = base or DATA
    now = time.time()
    if os.name != 'nt' and hasattr(os, 'O_NOFOLLOW') and hasattr(os, 'O_DIRECTORY') and os.open in os.supports_dir_fd and os.unlink in os.supports_dir_fd \
            and os.stat in os.supports_dir_fd and os.scandir in os.supports_fd:   # (os.remove is listed as os.unlink there)
        return _clean_tmp_fd(base, now)
    return _clean_tmp_paths(base, now)


def _clean_tmp_fd(base, now):
    flags, gone = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, 0

    def sub(fd, name):
        try:
            return os.open(name, flags, dir_fd=fd)
        except OSError:
            return None

    def sweep(fd, rx):
        nonlocal gone
        try:
            with os.scandir(fd) as it:
                found = [e for e in it if rx.match(e.name)]
            for e in found:
                st = os.stat(e.name, dir_fd=fd, follow_symlinks=False)
                if stat.S_ISREG(st.st_mode) and now - st.st_mtime > TMP_AGE:
                    try:
                        os.unlink(e.name, dir_fd=fd)
                        gone += 1
                    except OSError:
                        pass
        except OSError:
            pass

    try:
        b = os.open(base, flags)
    except OSError:
        return 0
    try:
        sweep(b, TMP_RE)
        for n, rx in (('archive', TMP_RE), ('trash', TMP_RE), ('assets', TMP_PIC_RE)):
            f = sub(b, n)
            if f is not None:
                try:
                    sweep(f, rx)
                finally:
                    os.close(f)
        h = sub(b, 'history')
        if h is not None:
            try:
                with os.scandir(h) as it:
                    names = [e.name for e in it if e.is_dir(follow_symlinks=False)]
                for n in names:
                    f = sub(h, n)
                    if f is not None:
                        try:
                            sweep(f, TMP_RE)
                        finally:
                            os.close(f)
            except OSError:
                pass
            finally:
                os.close(h)
    finally:
        os.close(b)
    return gone


def _clean_tmp_paths(base, now):
    dirs = [(base, TMP_RE), (os.path.join(base, 'archive'), TMP_RE), (os.path.join(base, 'trash'), TMP_RE), (os.path.join(base, 'assets'), TMP_PIC_RE)]
    hist = os.path.join(base, 'history')
    try:
        if os.path.isdir(hist) and not linked(base, 'history'):
            dirs += [(os.path.join(hist, d), TMP_RE) for d in os.listdir(hist) if not linked(base, 'history/' + d)]
    except OSError:
        pass
    gone = 0
    for d, rx in dirs:
        rel = os.path.relpath(d, base).replace(os.sep, '/')
        try:
            if d != base and linked(base, rel):
                continue
            for n in os.listdir(d):
                if not rx.match(n):
                    continue
                p = os.path.join(d, n)
                st = os.lstat(p)
                if stat.S_ISREG(st.st_mode) and now - st.st_mtime > TMP_AGE and not (d != base and linked(base, rel)) and not linked(base, rel + '/' + n if d != base else n):
                    os.remove(p)   # (the link checks again, right before: a folder swapped meanwhile is not followed)
                    gone += 1
        except OSError:
            pass
    return gone


def linked_any(*rels):
    """linked for several paths of the figures folder (archive/, trash/, history/<name>/: a save, move, rename or delete never acts where a link leads)."""
    return any(r and linked(DATA, r) for r in rels)


def scope_rel(scope, name):
    return scope + '/' + name if scope in ('archive', 'trash') else name


def history_rel(name):
    return 'history/' + os.path.splitext(name)[0]


def history_dir(name):
    return os.path.join(DATA, 'history', os.path.splitext(name)[0])


ASSET_REF_RE = re.compile(r'assets(?:/|\\/)([\w.\-]+)', re.I)   # a picture or video a figure names: assets/<name> (also written assets\/<name>)
KEEP_ASSETS = ('my-icons.json', 'icon-packs.json')


def _read_text(path):
    """A figure folder's text file as text, or None when it cannot be read whole as UTF-8 (then nothing is decided by it)."""
    try:
        with open(path, 'rb') as f:
            data = f.read()
        text = data.decode('utf-8')
        return text[1:] if text.startswith('\ufeff') else text
    except (OSError, UnicodeDecodeError):
        return None


JSON_ESC_RE = re.compile(r'\\(\\|u([0-9a-fA-F]{4}))')


def _decoded(text):
    """The text with JSON's \\uXXXX escapes undone (a name could hide behind them; an escaped backslash stays), so a name is found whether
    the file is valid JSON or not: any mention of a picture keeps it."""
    return JSON_ESC_RE.sub(lambda m: '\\\\' if m.group(1) == '\\' else chr(int(m.group(2), 16)), text) if '\\' in text else text


def leftovers(names):
    """"Delete for good" (privacy, round 5, F6; my answer 2026-11-25): what goes with the figures trash/<names> besides them and
    their history. The pictures and videos in assets/ that only they name (in their file or their history snapshots, when that history goes
    with them), checked against every other figure (active, archive, trash), every history snapshot that stays, the json files in assets/
    (my-icons.json: My icons) and exports/; and their exports, the files in exports/ named after them (name.ext or name-….ext, unless another
    figure's longer name owns it, or an active or archived figure has the same name). Texts are searched for each picture's file name, with
    JSON's escapes undone, so a file that is no valid JSON still keeps every picture it mentions. When in doubt a file stays: a text that cannot
    be read whole as UTF-8 or a folder that cannot be listed keeps every picture and export, and nothing goes but the figures
    (doubt names why). No link or junction is followed for a removal. -> {'assets': [[name, bytes]], 'exports': [[name, bytes]], 'doubt': [..]}
    The same rules as serve.ps1 (Get-Leftovers) and the website's storage script."""
    out = {'assets': [], 'exports': [], 'doubt': []}
    targets = set(names)
    def listing(d):
        try:
            return sorted(f for f in os.listdir(d) if f.lower().endswith('.json') and os.path.isfile(os.path.join(d, f)))
        except FileNotFoundError:
            return []
        except OSError:
            out['doubt'].append(os.path.relpath(d, DATA).replace(os.sep, '/') + '/ cannot be listed')
            return None
    active, archive, trash = listing(DATA), listing(os.path.join(DATA, 'archive')), listing(os.path.join(DATA, 'trash'))
    if active is None or archive is None or trash is None:
        return out
    going_hist = {os.path.splitext(n)[0] for n in targets if n not in active and n not in archive}
    mine, others = [os.path.join(DATA, 'trash', n) for n in targets], []
    others += [os.path.join(DATA, n) for n in active] + [os.path.join(DATA, 'archive', n) for n in archive]
    others += [os.path.join(DATA, 'trash', n) for n in trash if n not in targets]
    hroot = os.path.join(DATA, 'history')
    try:
        hdirs = sorted(d for d in os.listdir(hroot) if os.path.isdir(os.path.join(hroot, d)))
    except FileNotFoundError:
        hdirs = []
    except OSError:
        out['doubt'].append('history/ cannot be listed')
        return out
    for d in hdirs:
        snaps = listing(os.path.join(hroot, d))
        if snaps is None:
            return out
        (mine if d in going_hist else others).extend(os.path.join(hroot, d, f) for f in snaps)
    for sub in ('assets', 'exports'):
        lst = listing(os.path.join(DATA, sub))
        if lst is None:
            return out
        others += [os.path.join(DATA, sub, f) for f in lst]
    tdoubt = []   # (item 36) the text files of Home's parts: a document names its pictures in assets/ (assets/doc-...png), so they keep them too
    others += [p for r, p in tab_walk(tdoubt) if tab_file(r) == 'tab' and r.endswith(('.json', '.txt'))]
    if tdoubt:
        out['doubt'] += tdoubt
        return out
    # the pictures they name
    cand = set()
    for p in mine:
        t = _read_text(p)
        if t is None:
            continue   # (what cannot be read names nothing: its pictures stay)
        for t2 in (t, _decoded(t)):
            cand.update(m.group(1) for m in ASSET_REF_RE.finditer(t2))
    adir = os.path.join(DATA, 'assets')
    cand = {c for c in cand if not c.startswith('.') and c.lower() not in KEEP_ASSETS and FILE_RE.match('assets/' + c)
            and os.path.isfile(os.path.join(adir, c)) and not linked(DATA, 'assets/' + c)}
    for p in others:
        if not cand:
            break
        t = _read_text(p)
        if t is None:
            out['doubt'].append(os.path.relpath(p, DATA).replace(os.sep, '/') + ' cannot be read')
            return out
        low = _decoded(t).lower()
        cand = {c for c in cand if c.lower() not in low}
    out['assets'] = [[c, os.path.getsize(os.path.join(adir, c))] for c in sorted(cand)]
    # their exports, by name
    edir = os.path.join(DATA, 'exports')
    try:
        exps = sorted(f for f in os.listdir(edir) if os.path.isfile(os.path.join(edir, f)))
    except FileNotFoundError:
        exps = []
    except OSError:
        out['doubt'].append('exports/ cannot be listed')
        out['assets'] = []
        return out
    bases = {os.path.splitext(n)[0].lower(): n for n in active + archive + trash}
    held = {os.path.splitext(n)[0].lower() for n in active + archive}   # a figure of the same name that stays owns them
    for e in exps:
        el = e.lower()
        own = max((b for b in bases if el.startswith(b + '.') or el.startswith(b + '-')), key=len, default=None)
        if own is None or bases[own] not in targets or own in held or el.endswith('.json'):
            continue
        if FILE_RE.match('exports/' + e) and not linked(DATA, 'exports/' + e):
            out['exports'].append([e, os.path.getsize(os.path.join(edir, e))])
    return out


def remove_leftovers(plan):
    """Removes what leftovers() planned, each file again checked right before (still there, a plain file, no link on the way). -> counts"""
    done = {'assets': 0, 'exports': 0, 'bytes': 0}
    for sub in ('assets', 'exports'):
        for name, size in plan[sub]:
            p = os.path.join(DATA, sub, name)
            if linked(DATA, sub + '/' + name) or not os.path.isfile(p):
                continue
            try:
                os.remove(p)
                done[sub] += 1
                done['bytes'] += size
            except OSError:
                pass
    return done


KEEP_WHY = ('unreadable', 'repaired')   # (round corrupt) a save's ?keep=: the editor writes over a text it could not read, or one whose read repaired values


def snapshot(full, name, why=''):
    """Before a figure file is overwritten, keep a copy (at most one per 5 minutes, newest 60). why (one of KEEP_WHY): the editor is saving over
    a text it could not read, or whose read repaired values; that text is kept always, as <stamp>-<why>.json, whenever the last snapshot was
    (round corrupt, 2026-12-09: a figure file broken by hand or by a sync was written over and lost when a snapshot had been made in the 5 minutes before)."""
    hdir = history_dir(name)
    os.makedirs(hdir, exist_ok=True)
    snaps = sorted(glob.glob(os.path.join(glob.escape(hdir), '*.json')), key=os.path.getmtime, reverse=True)
    regular = [s for s in snaps if not re.search(r'-(closed-window|unreadable|repaired)\.json$', s)]   # a closed window's kept change, or a kept text, is no snapshot: it must not hold back the next one
    if why not in KEEP_WHY and regular and time.time() - os.path.getmtime(regular[0]) < SNAPSHOT_EVERY:
        return
    stamp = datetime.fromtimestamp(os.path.getmtime(full)).strftime('%Y-%m-%d_%H-%M-%S')
    with open(full, 'rb') as f:   # a new file (its own mtime = now), swapped in: never written where a link at that name leads
        write_atomic(os.path.join(hdir, stamp + ('-' + why if why in KEEP_WHY else '') + '.json'), f.read())
    for old in snaps[KEEP_SNAPSHOTS - 1:]:
        os.remove(old)


def log_request_line(h):
    """(item 40, test servers only) one JSON line per request as it arrived, before anything is answered: the method, the request target as sent
    (path and query), the Referer and the Sec-Fetch-* headers. The website build's suite reads it (browser.sh / browser.ps1, and its test "privacy:
    no file name reaches the host") to prove that no request of the website editor named a user's file. Only with --test and --request-log:
    a server of a user never writes it. serve.ps1 writes the same lines (Write-RequestLog)."""
    rec = {'m': h.command, 'p': h.path, 'ref': h.headers.get('Referer') or '', 'dest': h.headers.get('Sec-Fetch-Dest') or '',
           'mode': h.headers.get('Sec-Fetch-Mode') or '', 'site': h.headers.get('Sec-Fetch-Site') or ''}
    try:
        with REQUEST_LOG_LOCK, open(REQUEST_LOG, 'a', encoding='utf-8') as f:
            f.write(json.dumps(rec, ensure_ascii=False, sort_keys=True) + '\n')
    except OSError:
        pass


class Handler(BaseHTTPRequestHandler):
    timeout = 30   # seconds a connection may stay silent (a request that never ends held a thread for good; security round 3)
    server_version, sys_version = 'SiliCoDraw', ''   # (round 5, S-R7) the Server header named the exact Python version ("BaseHTTP/0.6 Python/3.x.y")

    def log_message(self, *args):   # keep the console quiet
        pass

    def parse_request(self):
        ok = super().parse_request()
        if ok and REQUEST_LOG:
            log_request_line(self)
        return ok

    def send_error(self, code, message=None, explain=None):
        """(Round 5, last red team, S-R7) The standard library's own answers (a request line it cannot read: 400, 414, 505; a method this server has no
        do_ for: 501) were its HTML error page without the headers of every other answer. Now plain text through _send, with every header, and an
        unknown method answers 405 as in serve.ps1. The text never repeats the request. Two differences that stay, by design: serve.py reads a request
        target //x/y as host x and path /y (urlparse), where serve.ps1 sees an empty part (404); and serve.ps1 sees a path after .NET has resolved
        its dot segments (/a/../f.json is /f.json), where serve.py answers 404. Each judges the path it ends up with, so neither gets around a rule."""
        if code == 501:
            code = 405
        self.close_connection = True
        try:
            self._send(code, ('%d %s' % (code, self.responses.get(code, ('error',))[0])).encode('ascii', 'replace'))
        except Exception:
            pass

    # --- helpers ---
    def _tab_semi(self, path, q):
        """(Review B8) A request for one of Home's files (a tab path, api/files or api/delete with scope=tabs) whose address holds a ';' before its
        query: urlparse would drop ';params' from the last part and act on the rest, where serve.ps1 sees them; both answer 404. The figure routes
        keep their behavior."""
        return ';' in self.path.split('?', 1)[0] and (tab_file(path) != '' or (path in ('api/files', 'api/delete') and q.get('scope', [''])[0] == 'tabs'))

    def _parts(self):
        u = urllib.parse.urlparse(self.path)
        path = urllib.parse.unquote(u.path.lstrip('/')) or 'figure-editor.html'
        return path, urllib.parse.parse_qs(u.query)

    def _send(self, code, body=b'', ctype='text/plain; charset=utf-8', headers=None):
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Cache-Control', 'no-store')
        hdrs = dict(EVERY_HEADERS)
        hdrs.update(headers or {})
        for k, v in hdrs.items():
            self.send_header(k, v)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if body and self.command != 'HEAD':   # a HEAD probe gets headers only, as in serve.ps1
            self.wfile.write(body)

    def _send_part(self, code, full, start, n, ctype, headers):
        """(items 11/12, phase 3) n bytes of a file from start, read from disk in pieces (a video is never read whole into memory)."""
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Cache-Control', 'no-store')
        hdrs = dict(EVERY_HEADERS)
        hdrs.update(headers or {})
        for k, v in hdrs.items():
            self.send_header(k, v)
        self.send_header('Content-Length', str(n))
        self.end_headers()
        if self.command == 'HEAD':
            return
        with open(full, 'rb') as f:
            f.seek(start)
            while n > 0:
                b = f.read(min(n, 1024 * 1024))
                if not b:
                    break
                self.wfile.write(b)
                n -= len(b)

    def _guard(self, fn):
        """A failed request (file locked by a sync tool, disk full) answers 500 like serve.ps1; it used to drop the
        connection, which the editor reads as "server offline" instead of "not saved"."""
        try:
            fn()
        except Exception as e:
            print('Request failed: %s' % e, flush=True)
            try:
                self._send(500, b'request failed')
            except Exception:
                pass

    def do_GET(self):
        self._guard(self._get)

    def do_HEAD(self):
        self._guard(self._get)

    def do_POST(self):
        self._guard(self._post)

    def _json(self, obj):
        self._send(200, json.dumps(obj).encode('utf-8'), 'application/json; charset=utf-8')

    def _length(self):
        """The length a body announces: None when there is none (also a chunked upload, which this server never read), -1 when it is no
        plain number (a negative one read until the connection ended; security round 3)."""
        v = (self.headers.get('Content-Length') or '').strip()
        if not v:
            return None
        return int(v) if re.fullmatch(r'[0-9]{1,15}', v) else -1

    def _length_bad(self):
        """An upload (a figure, assets/, exports/) without a plain length, or over MAX_BODY, is refused before it is read (as serve.ps1)."""
        n = self._length()
        if n is None:
            return self._send(411, b'a Content-Length is needed') or True
        if n < 0:
            return self._send(400, b'bad Content-Length') or True
        if n > MAX_BODY:
            return self._send(413, b'too large') or True
        return False

    def _body(self):
        return self.rfile.read(max(0, self._length() or 0))

    def _refuse(self):   # PUT, DELETE, OPTIONS...: nothing is changed in any other way (as serve.ps1)
        self._send(405, b'method not allowed')

    do_PUT = do_DELETE = do_PATCH = do_OPTIONS = _refuse

    def _origin_ok(self):
        """Writes are accepted from the editor's own page and from local tools, never from another web page (the same rule as
        serve.ps1): a browser names the page that sends a request in Origin, and it must be this server's exact address: http,
        this computer's name (with --host: an IP address or its own name, host_name_ok) and this port (a page on another port of this computer, such as a dev server
        or another app, is another site's page, though the browser calls it "same-site"); Sec-Fetch-Site, when sent, must say
        same-origin. A request with neither header comes from a tool (curl, a script, an agent, the tests): accepted as before,
        but with --host only from this computer (my choice, 2026-11-24: a tool on another device of the network must
        not change or delete figures; the editor's page there names itself in Origin and works)."""
        origin, site = self.headers.get('Origin') or '', (self.headers.get('Sec-Fetch-Site') or '').lower()   # (without regard to case, as serve.ps1's -notcontains)
        host = (self.headers.get('Host') or '').strip()
        if site and site not in ('same-origin', 'none'):
            return False
        if not origin:
            return not ANY_HOST or self._local()
        name = host.split(']')[0] + ']' if host.startswith('[') else host.rsplit(':', 1)[0]
        port = host[len(name) + 1:] if host[len(name):len(name) + 1] == ':' else ('80' if host else '')
        own = (host_name_ok(name) if ANY_HOST else name.lower() in ('localhost', '127.0.0.1', '[::1]')) and port == str(PORT)
        return own and origin.lower() == 'http://' + host.lower()

    def _cross_site(self):
        """A GET from another site's page (Sec-Fetch-Site cross-site, or same-site: another port of this computer) is refused, with the same 403 for
        every address, so no page can test whether a figure, a picture or an export exists (privacy, round 5, N2). It can still tell that some
        program listens on the port (a no-cors fetch settles on the 403 and fails when nothing listens; the connection itself is the signal, which
        no server can hide), but not which program or what it holds (round 5, last red team, S-R3). Before:
        an <img>, <link rel=prefetch> or <script> told it by load or error. Allowed: opening the editor itself in a tab (a link from another site to
        http://localhost:8770/?file=x.json), and every request without the header (a tool: curl, a script, an assistant; an address typed or a
        bookmark says none; the editor's own requests say same-origin). The same as serve.ps1."""
        site = (self.headers.get('Sec-Fetch-Site') or '').strip().lower()
        if site not in ('cross-site', 'same-site'):
            return False
        mode = (self.headers.get('Sec-Fetch-Mode') or '').strip().lower()
        dest = (self.headers.get('Sec-Fetch-Dest') or '').strip().lower()
        path = urllib.parse.unquote(urllib.parse.urlparse(self.path).path)
        if self.command in ('GET', 'HEAD') and mol_rel(path, MOL_KEY):   # (item 14) the 3D frame's files at its secret address only (see MOL_KEY)
            return False
        if TEST and self.command in ('GET', 'HEAD') and path[1:] in WEB_MOL_JS:   # (item 73, --test only) a website build's frame scripts (see WEB_MOL_JS)
            return False
        return not (mode == 'navigate' and dest in ('document', '') and path in ('/', '/figure-editor.html'))

    def _peer_ok(self):
        """Without --host only this computer talks to the server (it listens on 127.0.0.1 and ::1 alone; as serve.ps1, where http.sys may listen
        on every address: security round 3)."""
        return ANY_HOST or self._local()

    def _local(self):
        """The request comes from this computer itself (a loopback address)."""
        try:
            a = ipaddress.ip_address(self.client_address[0].split('%')[0])
            return a.is_loopback or bool(getattr(a, 'ipv4_mapped', None) and a.ipv4_mapped.is_loopback)
        except ValueError:
            return False

    def _host_ok(self):
        """Only requests addressed to this computer by name: a page on another site that points its own domain name at
        127.0.0.1 (DNS rebinding) sends its own name in Host and is refused, so it can neither read nor write figures.
        With --host (reachable from the network): an IP address, localhost or this computer's own name (see host_name_ok)."""
        h = (self.headers.get('Host') or '').strip().lower()
        name = h.split(']')[0] + ']' if h.startswith('[') else h.rsplit(':', 1)[0]
        if ANY_HOST:
            return name == '' or host_name_ok(name)
        return name in ('', 'localhost', '127.0.0.1', '[::1]')

    # --- GET: editor, figure files, api ---
    def _get(self):
        if not self._peer_ok():
            return self._send(403, b'forbidden: only this computer')
        if not self._host_ok():
            return self._send(403, b'forbidden: unknown host name')
        if self._cross_site():   # (see _cross_site; before anything that depends on the address)
            return self._send(403, b'forbidden: not from another site')
        if TEST and self.command == 'GET' and urllib.parse.urlparse(self.path).path in ('/dev/web', '/dev/web/') and os.path.isfile(os.path.join(ROOT, 'dev', 'web', 'editor.html')):
            # (review B1, --test only) a website build's folder answers as silicodraw.com's does (dev/make-site.ps1 _redirects: /silicodraw/ -> editor.html, 301,
            # and Cloudflare Pages keeps the query), so the suite can prove that the worker never sends a folder address's query on (serve.ps1 the same)
            u = urllib.parse.urlparse(self.path)
            return self._send(301, headers={'Location': '/dev/web/editor.html' + ('?' + u.query if u.query else '')})
        path, q = self._parts()
        if bad_path(path) or self._tab_semi(path, q):   # (see bad_path, _tab_semi)
            return self._send(404, b'not found')
        molx = mol_rel('/' + path, MOL_KEY)   # (item 14) the 3D frame's files at their secret address: the files of lib/ (see MOL_KEY)
        if molx:
            path = 'lib/' + molx
        if data_gone() and is_data_request(path, q):
            return self._send(503, 'The figures folder cannot be reached.'.encode('utf-8'))
        if path.lower() == TAB_LINKS:   # (item 42) the record of placements: this user's, from the settings folder (see links_file), never the folder's own file
            return self._links_get()
        if path == 'api/files':   # ?scope=active (root, default) | archive | trash | examples | data (the data sets, data/*.csv) | unopenable (item 109)
            scope = q.get('scope', [''])[0]
            if scope == 'data':
                d = os.path.join(DATA, 'data')
                if linked(DATA, 'data/x.csv'):   # (no listing through a link that leads elsewhere, as no read)
                    return self._json([])
                return self._json(entries(p for p in sorted(glob.glob(os.path.join(glob.escape(d), '*.csv'))) if DATA_SET_RE.match(os.path.basename(p)) and os.path.isfile(p)))
            if scope == 'tabs':   # (item 36) Home's files (see tab_file), each named by its path: lab/notebook/2026/2026-11-27.json
                return self._json([dict(e, name=r) for r, p in tab_walk() for e in entries([p])])
            if scope == 'unopenable':   # (item 109) the .json files of the figures folder, archive/ and trash/ that no list shows, see figure_names
                return self._json([dict(e, where=sc) for sc in ('', 'archive', 'trash') for e in entries(figure_names(os.path.join(DATA, sc) if sc else DATA, False))])
            d = os.path.join(ROOT, 'examples') if scope == 'examples' else os.path.join(DATA, scope) if scope in ('archive', 'trash') else DATA
            return self._json(entries(figure_names(d)))
        if path == 'api/storage':
            ans = storage_answer(q, self._local())
            nonce = q.get('nonce', [''])[0]
            if SERVER_ID and re.fullmatch(r'[0-9a-f]{16,64}', nonce):   # a second start asks whether this is SiliCoDraw (see proof)
                ans['proof'] = proof(SERVER_ID, nonce, re.sub(r'^::ffff:(?=\d+\.)', '', self.connection.getsockname()[0].split('%')[0], flags=re.I), PORT)   # (an IPv4 question to a dual-stack socket, --host ::)
            return self._json(ans)
        if path == 'api/history':
            name = q.get('file', [''])[0]
            d = history_dir(name)
            if NAME_RE.match(name) and os.path.isdir(d):
                return self._json([stamped(e) for e in entries(sorted(glob.glob(os.path.join(glob.escape(d), '*.json')), key=mtime, reverse=True))])
            return self._json([])
        home = locate(path)
        full = os.path.realpath(os.path.join(home, path))
        mine = NAME_RE.match(path) or first_dir(path) in DATA_DIRS   # an address of the figures folder
        kind, rel = owner(full) if full.startswith(home + os.sep) else (None, None)   # whose file it is, by where it lies (see owner)
        # a file of the figures folder is served only when it is a figure or a file in its folders (see data_file), whatever the address; a program
        # file only at a program address and when not withheld (on the path as resolved: dev/web/../queue is dev/queue)
        if os.path.isfile(full) and (kind == 'data' and data_file(rel) or kind == 'program' and not mine and not withheld(rel)):
            if kind == 'data' and first_dir(rel.replace(os.sep, '/')) == 'assets':   # (items 11/12, phase 3) a picture or video the user inserted: Range is answered (see byte_range), only here
                size = os.path.getsize(full)
                ctype = TYPES.get(os.path.splitext(full)[1].lower(), 'application/octet-stream')
                hdrs = user_file_headers(full)
                if os.path.splitext(full)[1].lower() in ('.js', '.mjs', '.cjs', '.css'):   # (as below, round 4 red team, R5)
                    ctype = 'text/plain; charset=utf-8'
                hdrs['Accept-Ranges'] = 'bytes'
                r = byte_range(self.headers.get('Range'), size)
                if r == 'bad':
                    hdrs['Content-Range'] = 'bytes */%d' % size
                    return self._send(416, b'range not satisfiable', headers=hdrs)
                if r is None:
                    return self._send_part(200, full, 0, size, ctype, hdrs)
                hdrs['Content-Range'] = 'bytes %d-%d/%d' % (r[0], r[1], size)
                return self._send_part(206, full, r[0], r[1] - r[0] + 1, ctype, hdrs)
            if NAME_RE.match(path):   # a figure: never read during a save (on Windows an open file made the save's os.replace fail, and its fallback rewrites the file in place: a poll could read half a figure)
                with SAVE_LOCK:
                    with open(full, 'rb') as f:
                        data = f.read()
            else:
                with open(full, 'rb') as f:
                    data = f.read()
            ctype = TYPES.get(os.path.splitext(full)[1].lower(), 'application/octet-stream')
            hdrs = user_file_headers(full) if kind == 'data' or mine else {}
            if hdrs and os.path.splitext(full)[1].lower() in ('.js', '.mjs', '.cjs', '.css'):   # (round 4 red team, R5) a script or style that came in with a
                ctype = 'text/plain; charset=utf-8'   # zip or a sync folder is no source for the editor's page ('self'): as text, with nosniff, it is still a download
            if not hdrs and kind == 'program' and (rel.replace(os.sep, '/').casefold() == FRAME_PAGE or TEST and rel.replace(os.sep, '/').casefold() == WEB_FRAME_PAGE):   # (item 14) the 3D viewer's sealed frame: its own policy (see FRAME_CSP), in any letter case (a disk that folds case serves the page at /LIB/silicodraw/Mol-Frame.html too; serve.ps1's -eq ignores case)
                hdrs['Content-Security-Policy'] = FRAME_CSP
            elif not hdrs and full.lower().endswith('.html'):   # one of the program's pages (see PAGE_CSP)
                hdrs['Content-Security-Policy'] = page_csp(full, data)
            if molx and kind == 'program':   # (item 14) read by the opaque-origin frame: its scripts by their hash (integrity, a CORS read)
                hdrs['Cross-Origin-Resource-Policy'] = 'cross-origin'
                if molx.endswith('.js'):
                    hdrs['Access-Control-Allow-Origin'] = '*'
            elif TEST and kind == 'program' and not hdrs and path in WEB_MOL_JS and rel.replace(os.sep, '/') == path:   # (item 73, --test only) as the host's _headers (see WEB_MOL_JS)
                hdrs['Cross-Origin-Resource-Policy'] = 'cross-origin'
                hdrs['Access-Control-Allow-Origin'] = '*'
            if NAME_RE.match(path):   # a figure: its version (see etag)
                tag = etag(data)
                hdrs['ETag'] = tag
                # the editor's poll sends the version it has (If-None-Match): unchanged = 304 without the file (as serve.ps1)
                seen = [re.sub(r'^W/', '', t.strip()) for t in (self.headers.get('If-None-Match') or '').split(',') if t.strip()]
                if tag in seen or '*' in seen:
                    return self._send(304, b'', ctype, hdrs)
            return self._send(200, data, ctype, hdrs)
        if NAME_RE.match(path) and icloud_away(full):
            return self._send(503, 'iCloud Drive is bringing this figure to this Mac.'.encode('utf-8'))
        # a figure not in a chosen folder: the editor does not put this browser's copy there by itself
        self._send(404, b'not found', headers={'X-SiliCoDraw-Chosen': '1'} if NAME_RE.match(path) and DATA != ROOT else None)

    # --- the record of placements (item 42; serve.ps1 the same) ---
    def _links_get(self):
        full = links_file(DATA)
        body = None
        if full:
            with LINKS_LOCK:
                try:
                    with open(full, 'rb') as f:
                        body = f.read()
                except OSError:   # none yet (a folder never placed into on this computer): as a file that is not there
                    body = None
        if body is None:
            return self._send(404, b'not found')
        return self._send(200, body, TYPES['.json'], user_file_headers(full))

    def _links_post(self):
        n = self._length()
        if n is None:
            return self._send(411, b'a Content-Length is needed')
        if n < 0:
            return self._send(400, b'bad Content-Length')
        if n > TAB_MAX:
            return self._send(413, b'too large')
        if n == 0:   # (as Home's files) an empty body would wipe the record
            return self._send(400, b'an empty body: nothing written')
        body = self._body()
        if len(body) < n:   # the upload broke off: the record stays as it was
            return self._send(400, b'incomplete upload')
        full = links_file(DATA)
        if not full:
            return self._send(503, 'SiliCoDraw has no settings folder for this user here (no home folder), so the record of placements cannot be kept.'.encode('utf-8'))
        with LINKS_LOCK:
            try:
                links_write(full, body)
            except OSError as e:
                return self._send(500, ('The record of placements was not written: %s' % e).encode('utf-8'))
        return self._send(204)

    # --- POST: save figure, rename, exports / assets ---
    def _post(self):
        global DATA
        if not self._peer_ok():
            return self._send(403, b'forbidden: only this computer')
        if not self._host_ok():
            return self._send(403, b'forbidden: unknown host name')
        path, q = self._parts()
        if bad_path(path) or self._tab_semi(path, q):   # (see bad_path, _tab_semi; before the origin check, as serve.ps1)
            return self._send(404, b'not found')
        if not self._origin_ok():   # (see _origin_ok)
            return self._send(403, b'forbidden: writes from another page are not accepted')
        if path == 'api/quit':   # File > Quit SiliCoDraw: the editor saved first; answered, then the server stops (never on its own: no idle timeout)
            self._send(204)
            self.wfile.flush()
            for srv in SERVERS:   # 127.0.0.1 and [::1]; shutdown() waits for serve_forever, so not from this request's own thread
                threading.Thread(target=srv.shutdown, daemon=True).start()
            return
        if data_gone() and is_data_request(path, q):
            return self._send(503, 'The figures folder cannot be reached.'.encode('utf-8'))
        if path.lower() == TAB_LINKS:   # (item 42) the record of placements: into the settings folder (see links_file), never into the figures folder
            return self._links_post()
        if path == 'api/move':   # between active (root), archive/ and trash/
            name, frm, to = q.get('file', [''])[0], q.get('from', [''])[0], q.get('to', [''])[0]
            d_from = os.path.join(DATA, frm) if frm in ('archive', 'trash') else DATA
            d_to = os.path.join(DATA, to) if to in ('archive', 'trash') else DATA
            src, dst = os.path.join(d_from, name), os.path.join(d_to, name)
            if NAME_RE.match(name) and linked_any(scope_rel(frm, name), scope_rel(to, name)):
                return self._send(403, b'forbidden: not through a link')
            if NAME_RE.match(name) and d_from != d_to and os.path.isfile(src) and not os.path.exists(dst):
                os.makedirs(d_to, exist_ok=True)
                os.rename(src, dst)
                return self._send(204)
            return self._send(409, b'cannot move')
        if path == 'api/delete-plan':   # what "Delete for good" of these trashed figures would also remove (see leftovers); nothing is changed
            names = q.get('file', [])
            if not names or len(names) > 10000 or not all(NAME_RE.match(n) and os.path.isfile(os.path.join(DATA, 'trash', n)) for n in names):
                return self._send(409, b'not in the trash')
            return self._json(leftovers(names))
        if path == 'api/delete' and q.get('scope', [''])[0] == 'data':   # a data set, for good (item 17: plots keep their own copy of the values)
            name = q.get('file', [''])[0]
            if DATA_SET_RE.match(name) and linked(DATA, 'data/' + name):
                return self._send(403, b'forbidden: not through a link')
            p = os.path.join(DATA, 'data', name)
            if DATA_SET_RE.match(name) and os.path.isfile(p):
                os.remove(p)
                return self._send(204)
            return self._send(409, b'cannot delete')
        if path == 'api/delete' and q.get('scope', [''])[0] == 'tabs':   # (item 36) one of Home's files, for good (the store keeps its own trash, lab/trash/, first)
            rel = q.get('file', [''])[0]
            if tab_file(rel) and linked(DATA, rel):
                return self._send(403, b'forbidden: not through a link')
            p = os.path.join(DATA, *rel.split('/'))
            if tab_file(rel) and os.path.isfile(p):
                with TAB_LOCK:   # (review B11: a write into the folder the prune would take waits; another program's write is what tab_put's retry is for)
                    os.remove(p)
                    tab_prune(rel)
                return self._send(204)
            return self._send(409, b'cannot delete')
        if path == 'api/delete':   # permanent, only from trash/ (history goes too, unless an active or archived figure has that name: history is kept by name, so it is theirs)
            name = q.get('file', [''])[0]
            p = os.path.join(DATA, 'trash', name)
            if NAME_RE.match(name) and linked_any('trash/' + name, history_rel(name)):
                return self._send(403, b'forbidden: not through a link')
            if NAME_RE.match(name) and os.path.isfile(p):
                plan = leftovers([name]) if q.get('with', [''])[0] == 'leftovers' else None   # (with=leftovers: also its pictures no other figure uses and its exports; worked out before it goes)
                os.remove(p)
                if not os.path.isfile(os.path.join(DATA, name)) and not os.path.isfile(os.path.join(DATA, 'archive', name)):
                    shutil.rmtree(history_dir(name), ignore_errors=True)
                if plan is None:
                    return self._send(204)
                done = remove_leftovers(plan)
                done['doubt'] = plan['doubt']
                return self._json(done)
            return self._send(409, b'cannot delete')
        if path == 'api/rename':
            src_name, dst_name = q.get('from', [''])[0], q.get('to', [''])[0]
            if NAME_RE.match(dst_name) and win_device(dst_name):   # (bug round 11, see win_device)
                return self._send(400, WIN_DEVICE_MSG.encode('utf-8'))
            src, dst = os.path.join(DATA, src_name), os.path.join(DATA, dst_name)
            if NAME_RE.match(src_name) and NAME_RE.match(dst_name) and linked_any(src_name, dst_name, history_rel(src_name), history_rel(dst_name)):
                return self._send(403, b'forbidden: not through a link')
            if (NAME_RE.match(src_name) and NAME_RE.match(dst_name)
                    and os.path.isfile(src) and not os.path.exists(dst)):
                os.rename(src, dst)
                hs, hd = history_dir(src_name), history_dir(dst_name)
                if os.path.isdir(hs) and not os.path.exists(hd):
                    os.rename(hs, hd)
                return self._send(204)
            return self._send(409, b'cannot rename')
        if path == 'api/storage':   # ?dir=<folder> (empty: back to this folder) &copy=1: the figures come along, nothing there is replaced
            if ANY_HOST or DATA_FIXED:
                return self._send(403, b'not changed from here')
            # only the editor's own page: another page on this computer (any localhost port) could send every figure to a folder of its choice
            # (checked above for every write by _origin_ok: the exact origin; kept here word for word as in serve.ps1)
            origin, site, host = self.headers.get('Origin') or '', (self.headers.get('Sec-Fetch-Site') or '').lower(), self.headers.get('Host') or ''
            if (origin and origin != 'http://' + host) or site not in ('', 'same-origin', 'none'):
                return self._send(403, b'forbidden: only the editor can do this')
            want = q.get('dir', [''])[0].strip().strip('"')
            folder = ROOT if not want else os.path.abspath(os.path.expanduser(want))
            if want and not os.path.isabs(os.path.expanduser(want)):
                return self._send(400, 'Give the whole path of the folder.'.encode('utf-8'))
            if os.path.dirname(folder) == folder:
                return self._send(400, 'Choose a folder, not a whole drive.'.encode('utf-8'))
            if in_program(folder):   # (see PROGRAM_DIRS)
                return self._send(400, program_msg(folder, in_program(folder)).encode('utf-8'))
            ok_ = True if os.path.realpath(folder) in (ROOT, DATA) or not (origin or site) else confirm_folder(folder)   # see confirm_folder
            if ok_ is None:
                return self._send(400, ('Not changed: SiliCoDraw cannot ask you to confirm a folder on this computer (it needs zenity or kdialog). Start it with --data "%s" instead.' % folder).encode('utf-8'))
            if not ok_:
                return self._send(400, 'Not changed: the folder was not confirmed. SiliCoDraw asks in a window of its own (it may be behind the browser); say Yes there to use this folder.'.encode('utf-8'))
            with SAVE_LOCK:
                try:
                    new = try_folder(folder)
                    copied, differ, skipped = copy_missing(DATA, new) if q.get('copy', [''])[0] == '1' and new != DATA and not data_gone() else (0, [], [])
                    if new == ROOT:
                        if os.path.exists(CONFIG):
                            os.remove(CONFIG)
                    else:
                        write_atomic(CONFIG, new.encode('utf-8'))   # (never through a link at that name)
                except OSError as e:
                    return self._send(400, ('This folder cannot be used: %s' % e).encode('utf-8'))
                DATA = new   # last: until here every request still has the old folder, and a failure changes nothing
            return self._json({'dir': DATA, 'isDefault': DATA == ROOT, 'copied': copied, 'differ': differ, 'skipped': skipped})
        if (NAME_RE.match(path) or FILE_RE.match(path)) and (linked(DATA, path) or NAME_RE.match(path) and linked(DATA, history_rel(path))):   # (see linked: as serve.ps1)
            return self._send(403, b'forbidden: not through a link')
        if (NAME_RE.match(path) or FILE_RE.match(path)) and win_device(path) and not os.path.isfile(os.path.join(DATA, *path.split('/'))):   # (bug round 11) a new file named as a Windows device (see win_device); one already there is still saved
            return self._send(400, WIN_DEVICE_MSG.encode('utf-8'))
        if (NAME_RE.match(path) or FILE_RE.match(path)) and self._length_bad():   # (see _length_bad)
            return
        if NAME_RE.match(path):
            body = self._body()
            if not body.strip() or len(body) < self._length():   # empty, or the upload broke off: keep the figure
                return self._send(400, b'empty or incomplete figure')
            base = re.sub(r'^W/', '', (self.headers.get('If-Match') or q.get('base', [''])[0]).strip()).strip('"')
            if base == '*':   # If-Match: * = "any version" (HTTP): no check
                base = ''
            cur = None
            with SAVE_LOCK:
                full = os.path.join(DATA, path)   # in the lock: not the folder of before a switch
                if icloud_away(full):
                    return self._send(503, 'iCloud Drive is bringing this figure to this Mac.'.encode('utf-8'))
                if base and os.path.isfile(full):   # made from an older version than the one there now: refused (see etag)
                    with open(full, 'rb') as f:
                        cur = f.read()
                    if hashlib.sha256(cur).hexdigest() == base:
                        cur = None
                if cur is None:
                    if os.path.isfile(full):
                        snapshot(full, path, q.get('keep', [''])[0])
                    write_atomic(full, body)
            if cur is not None:
                if not self.headers.get('If-Match'):   # sent by a page that was closing (?base=): it cannot merge any more, so its last change is kept in the version history
                    hdir = history_dir(path)
                    os.makedirs(hdir, exist_ok=True)
                    write_atomic(os.path.join(hdir, datetime.now().strftime('%Y-%m-%d_%H-%M-%S') + '-closed-window.json'), body)   # (never through a link at that name)
                return self._send(409, cur, 'application/json; charset=utf-8', {'ETag': etag(cur)})
            return self._send(204, headers={'ETag': etag(body)})   # the new version, for the editor's next save
        if FILE_RE.match(path):
            body = self._body()
            if len(body) < self._length():   # the upload broke off: the file there stays as it was (as a figure; security round 3)
                return self._send(400, b'incomplete upload')
            full = os.path.join(DATA, path)
            os.makedirs(os.path.dirname(full), exist_ok=True)
            with open(full, 'wb') as f:
                f.write(body)
            return self._send(204)
        if tab_file(path) == 'tab':   # (item 36) one of Home's files (see TAB_RE): never through a link, at most TAB_MAX, swapped in whole, its folders made
            if linked(DATA, path):
                return self._send(403, b'forbidden: not through a link')
            n = self._length()
            if n is None:
                return self._send(411, b'a Content-Length is needed')
            if n < 0:
                return self._send(400, b'bad Content-Length')
            if n > TAB_MAX:
                return self._send(413, b'too large')
            if n == 0:   # (review B6) an empty body would wipe the file (a notebook, a table), as a figure save refuses one; the store deletes through api/delete?scope=tabs
                return self._send(400, b'an empty body: nothing written')
            body = self._body()
            if len(body) < n:   # the upload broke off: the file there stays as it was
                return self._send(400, b'incomplete upload')
            with TAB_LOCK:   # (review B11) one write or delete of these at a time in this server
                clash = tab_case(path)
                if clash:   # (review B10) another entry differs from this path only in letter case: one file on Windows and macOS, so refused everywhere
                    return self._send(409, ('"%s" is there already in another letter case; use that name or another one' % clash).encode('utf-8'))
                tab_put(path, body)
            return self._send(204)
        self._send(404, b'not found')


class Server(ThreadingHTTPServer):
    """SO_REUSEADDR is off on Windows (security round 3): there it lets another program listen on the very port this server listens on, beside
    it, and take its requests. With it off, Windows shares the port only with a program of the same user that asks for it (one of another user
    cannot take it); a program of the same user could do worse anyway, which is no boundary. SO_EXCLUSIVEADDRUSE is not set: a port it held may stay closed to a new server for a while after Quit (Microsoft:
    it "cannot necessarily be reused immediately after socket closure"), so File > Quit and Start again within seconds could fail. Elsewhere
    SO_REUSEADDR only lets a restart reuse the port at once, as before."""
    allow_reuse_address = os.name != 'nt'

    def server_bind(self):
        """As http.server's, without its socket.getfqdn(): a reverse lookup of 127.0.0.1 / ::1 that nobody reads (server_name is only for CGI). On
        GitHub's macOS runner a start took about 70 s, the time such a lookup can wait (2026-12-04, likely; not measured on a Mac yet)."""
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = str(self.server_address[0]), self.server_address[1]


class Server6(Server):
    address_family = socket.AF_INET6


class ServerDual(Server6):
    """--host :: : one socket for IPv6 and IPv4 alike (IPV6_V6ONLY off, set explicitly: its default differs between systems), so 127.0.0.1 is held too."""
    def server_bind(self):
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        super().server_bind()


def listen_addrs(host):
    """The addresses to listen on (security round 5, S-R2). This computer only: 127.0.0.1 and ::1. With --host: that address and every loopback address
    it does not cover itself, since a browser asks localhost (the address the server prints and opens) at [::1] first, and another program holding
    [::1] beside a server on 0.0.0.0 got the editor's address (round 3's impostor, again). 0.0.0.0 covers 127.0.0.1, :: (dual stack) covers both."""
    if not ANY_HOST:
        return ['127.0.0.1', '::1']
    if host == '0.0.0.0':
        return ['0.0.0.0', '::1']
    if host == '::':
        return ['::']
    return [host] + [x for x in ('127.0.0.1', '::1') if x != host]


NO_IPV6 = {errno.EADDRNOTAVAIL, errno.EAFNOSUPPORT, getattr(errno, 'EPROTONOSUPPORT', -1), 10047, 10049}   # (the last two: Winsock's)


def main():
    ap = argparse.ArgumentParser(description='Run the Figure Editor')
    ap.add_argument('--port', type=int, default=8770)
    ap.add_argument('--host', default='127.0.0.1', help='127.0.0.1 (this computer only, default) or 0.0.0.0 (your whole network)')
    ap.add_argument('--no-browser', action='store_true', help='do not open the editor in a browser')
    ap.add_argument('--data', default='', help='keep the figures in this folder for this run (default: the one chosen in the editor, else this folder)')
    ap.add_argument('--test', action='store_true', help=argparse.SUPPRESS)   # the browser suite's servers: SILICODRAW_NO_CONFIRM counts (see confirm_folder), tests/ is served (see withheld)
    ap.add_argument('--request-log', default='', help=argparse.SUPPRESS)   # (item 40) with --test only: every request as one JSON line in this file (see log_request_line)
    a = ap.parse_args()
    global ANY_HOST, DATA, DATA_FIXED, PORT, NO_CONFIRM, SERVER_ID, TEST, UMASK, MOL_KEY, REQUEST_LOG
    ANY_HOST = a.host not in ('127.0.0.1', 'localhost', '::1')
    PORT = a.port
    NO_CONFIRM = a.test and bool(os.environ.get('SILICODRAW_NO_CONFIRM'))
    TEST = a.test
    REQUEST_LOG = os.path.abspath(a.request_log) if a.test and a.request_log else ''   # (a server without --test never logs)
    UMASK = os.umask(0o022)
    os.umask(UMASK)
    if a.data and in_program(a.data):   # (see PROGRAM_DIRS)
        print(program_msg(os.path.abspath(a.data), in_program(a.data)), flush=True)
        sys.exit(1)
    if a.data:
        os.makedirs(a.data, exist_ok=True)
        DATA, DATA_FIXED = os.path.realpath(a.data), True
    elif os.path.isfile(CONFIG):
        with open(CONFIG, encoding='utf-8') as f:
            chosen = f.read().strip()
        if chosen:
            DATA = os.path.realpath(chosen)
            if not os.path.isdir(DATA):   # never a new empty folder in its place: figures wait for it, and the editor says so
                print('The figures folder cannot be reached at the moment: %s' % chosen, flush=True)
    url = f'http://localhost:{a.port}/'
    # this computer only: 127.0.0.1 and [::1], since a browser asks localhost at [::1] first and a program listening there alone got the editor's
    # address (and its figures kept in the browser) while this server ran on 127.0.0.1 (security round 3). Either taken = not started
    # (with --host: see listen_addrs)
    addrs = listen_addrs(a.host)
    taken, err = [], None
    for addr in addrs:
        try:
            SERVERS.append((ServerDual if addr == '::' else Server6 if ':' in addr else Server)((addr, a.port), Handler))
        except OSError as e:
            if addr == '::1' and (e.errno in NO_IPV6 or not socket.has_ipv6):   # no IPv6 on this computer: localhost is 127.0.0.1 alone
                continue
            taken.append(addr)
            err = e
    if taken:
        for srv in SERVERS:
            srv.server_close()
        # started twice (e.g. the launcher double-clicked again): if this user's SiliCoDraw answers there, just show it. Any answer was taken for
        # it, so another program on the port got the browser at the editor's address: now it must prove it (see proof), at both addresses
        # (every loopback address, also with --host: the browser goes to localhost, at either; 127.0.0.1 must answer, ::1 answer or have nothing)
        here = ['127.0.0.1', '::1']
        seen = [ours(x, a.port) for x in here]
        if seen[0] is True and all(x in (True, None) for x in seen[1:]):
            print(f'SiliCoDraw is already running at {url}' + ('' if a.no_browser else ' (opening it in your browser)'))
            if not a.no_browser:
                webbrowser.open(url)
            sys.exit(0)
        print(f'Could not start on port {a.port} at {", ".join(taken)}: {err}\nAnother program uses this port (or a SiliCoDraw from before an update: quit it with File > Quit SiliCoDraw).'
              f' Close it, or start SiliCoDraw on another port:\n  python3 serve.py --port {a.port + 1}')
        sys.exit(1)
    SERVER_ID = server_id(True)
    MOL_KEY = mol_key(SERVER_ID)   # (item 14; see MOL_KEY)
    if not data_gone():
        clean_stale_tmp()   # (see clean_stale_tmp)
    if not DATA_FIXED:   # (item 42) the record of placements leaves the figures folder, once (see links_move_once)
        moved = links_move_once(DATA)
        if moved:
            print(('The record of where the Home tabs placed things in your figures moved from the figures folder to %s' % links_dir()) if moved == 'moved'
                  else 'The record of where the Home tabs placed things in your figures stays in the figures folder for now, %s; it is tried again at the next start' % moved, flush=True)
    if ANY_HOST:   # (README, "Privacy and network")
        print(f'WARNING: --host {a.host} makes SiliCoDraw reachable from other devices on your network. There is no password: any device there can\n'
              '  read your figures, and the editor opened on such a device can change and delete them. Use it only on a network you trust, and stop it when you are done.', flush=True)
    print(f'SiliCoDraw is running at {url}\n'
          'Leave this window open while you work (you can minimize it). To quit SiliCoDraw: File > Quit SiliCoDraw in the editor, or close this window.', flush=True)
    if not a.no_browser:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    for srv in SERVERS[1:]:
        threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        SERVERS[0].serve_forever()   # until File > Quit SiliCoDraw (api/quit) or Ctrl+C
        for srv in SERVERS:
            srv.server_close()
        print('SiliCoDraw has stopped (File > Quit SiliCoDraw).', flush=True)
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
