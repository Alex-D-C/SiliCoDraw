#!/usr/bin/env python3
"""Update SiliCoDraw to the latest version from GitHub (Windows, macOS, Linux).

    python3 update.py            # download the latest version and replace the software files (asks first)
    python3 update.py --check    # only show what would change
    python3 update.py --yes      # do not ask (for scripts and AI assistants)
    python3 update.py --pause    # wait for Enter at the end (used by the double-click launchers)

What it does, in this order (only step 1 before you confirm):
  1. downloads the current main branch of https://github.com/Alex-D-C/SiliCoDraw as a ZIP and checks it,
  2. puts a copy of your figures (*.json here, assets/, archive/, data/; of the figures folder chosen in the editor, when it is
     elsewhere, its *.json, archive/*.json and data/*.csv, not the pictures in its assets/) in updates/figures-backup-<date>.zip,
  3. writes every changed software file to a staging folder first, then keeps the old version of each in
     updates/backup-<date>/ and swaps the new files in; if anything goes wrong (or you press Ctrl+C) the
     files already swapped are put back, so the folder is never left half-updated,
  4. removes the program files that an earlier update installed and that are no longer part of SiliCoDraw (only files on
     its list updates/installed-files.txt, only when unchanged since; a copy goes to updates/backup-<date>/, and a failed
     update puts them back), then empty program folders they leave, and keeps the newest 5 copies of your figures.
Before it asks, it says how many files it will change, add and remove, and names the files it removes.
What it never touches: your figures, history/, exports/, assets/, archive/, trash/, data/ (your data sets), updates/ (but its own files there), .git/ and any other name
starting with a dot (.silicodraw-folder). It runs only in a SiliCoDraw folder, never in a git clone or a folder inside one.
(The icon packs in icon-expansions/ are software and are replaced like the rest; which packs you imported is in assets/icon-packs.json and stays.)
Needs only Python 3 and an internet connection. Windows without Python: "Update SiliCoDraw.bat" runs
update.ps1 instead, which does the same.
"""
import sys
if sys.version_info < (3, 6):
    sys.exit('The updater needs Python 3.6 or newer. Get it from https://www.python.org/downloads/')
import argparse, getpass, hashlib, io, json, os, platform, re, shutil, stat, subprocess, time, traceback
import urllib.error, urllib.parse, urllib.request, webbrowser, zipfile
from datetime import datetime

REPO = 'Alex-D-C/SiliCoDraw'
BRANCH = 'main'
ROOT = os.path.dirname(os.path.realpath(__file__))   # real: every check below compares real paths
UPD = os.path.join(ROOT, 'updates')
JOURNAL = os.path.join(UPD, 'in-progress.json')
PROTECTED_DIRS = ('history', 'exports', 'assets', 'archive', 'trash', 'data', 'lab', 'tables', 'documents', 'updates', '.git')   # and every root name starting with a dot (lab, tables, documents: the files of Home's parts, item 36)
KEEP_SOFTWARE_BACKUPS = 5          # the backup made by the current run is never removed
KEEP_FIGURE_BACKUPS = 5            # updates/figures-backup-*.zip: the newest 5 (the one this run made among them), older ones go after a successful update
INSTALLED = os.path.join(UPD, 'installed-files.txt')   # (round 4, C9) the program files the last update installed, with their SHA-256
LIST_HEAD = 'SiliCoDraw installed files 1'          # its first line; then "<sha256>  <path>" per file, sorted, LF (update.ps1 and install.sh write the same)
LIST_LINE = re.compile(r'([0-9a-f]{64})  (.+)\Z')
FIG_BACKUP_RE = re.compile(r'figures-backup-[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{2}-[0-9]{2}-[0-9]{2}(-[0-9]+)?\.zip\Z')
SHOW_FIRST = 10                    # names shown before asking; --check lists them all
# made executable (and, on a Mac, taken out of quarantine) on macOS / Linux: a fixed list, never a script that came in another way
EXEC_FILES = ('start.sh', 'update.sh', 'install.sh', 'Start SiliCoDraw.command', 'Update SiliCoDraw.command', 'serve.py', 'update.py')
BACKUP_RE = re.compile(r'backup-[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{2}-[0-9]{2}-[0-9]{2}\Z')   # the names this updater gives its folders
STAGING_RE = re.compile(r'staging-[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{2}-[0-9]{2}-[0-9]{2}\Z')
NAME_RE = re.compile(r'[A-Za-z0-9._ +-]+\Z')   # a path part of a software file: plain ASCII (see safe_parts)
MAX_DOWNLOAD = 512 << 20           # a release is about 50 MB (2026-11); anything far larger is no release (and would fill the memory)
MAX_FILE = 100 << 20               # one file unpacked (the largest is a few MB)
MAX_TOTAL = 1 << 30                # everything unpacked (about 165 MB)
ISSUES = 'https://github.com/%s/issues' % REPO

NOTICE = """
  PLEASE READ: this updater is new and has not been tested by its author yet.
  If something goes wrong, files in this folder could be damaged.
  Before you continue:
    1. Save your work and close SiliCoDraw (the browser tab and the server window).
    2. Copy your figures (the .json files in this folder, and the assets folder)
       to a separate place, such as another folder or a USB stick.
  The updater also puts a copy of your figures in the "updates" folder first
  (of a figures folder kept elsewhere: its figures, not the pictures in its assets folder);
  it keeps the newest 5 such copies and removes older ones.
  Afterwards, please tell me whether it worked:
    %s
""" % ISSUES


class Stop(Exception):
    """An expected problem: the message is shown as it is, without a traceback."""


def say(s=''):
    try:
        print(s)
    except UnicodeEncodeError:                     # e.g. a Windows console or a pipe with a narrow code page
        print(s.encode('ascii', 'replace').decode('ascii'))
    sys.stdout.flush()


def interactive():
    try:
        return sys.stdin is not None and sys.stdin.isatty()
    except Exception:
        return False


def ask(prompt):
    try:
        return input(prompt)
    except (EOFError, KeyboardInterrupt):
        return ''


def protected(rel):
    """True for paths (with / separators) that belong to the user, not to the software: the user's folders, figures in the
    root, and every root name starting with a dot (.git, .silicodraw-folder). Case-insensitive, because macOS and Windows file
    systems are (casefold: no letter of another alphabet folds onto a protected name)."""
    low = rel.casefold()
    top = low.split('/', 1)[0]
    return top in PROTECTED_DIRS or top.startswith('.') or ('/' not in low and low.endswith('.json'))


def safe_parts(rel):
    """The path parts of a ZIP entry, or None if it could write outside this folder or land on another name than it shows.
    Only plain ASCII names, none ending in a dot or space (Windows drops them: "figure.json." is figure.json) and no "~"
    (Windows 8.3 short names such as ASSETS~1): the user-file filter then sees the name the file system will use."""
    if not rel or rel.startswith('/'):
        return None
    parts = rel.split('/')
    for p in parts:
        if not NAME_RE.match(p) or p.endswith(('.', ' ')):   # also '', '.' and '..'
            return None
    return parts


def figures_folder():
    """The figures folder the editor chose (.silicodraw-folder, one line, as serve.py reads it: a relative path from the current folder, which
    the launchers make this one), as a real path; ROOT if none."""
    try:
        with open(os.path.join(ROOT, '.silicodraw-folder'), encoding='utf-8-sig') as f:
            chosen = f.read().strip()
    except (OSError, UnicodeDecodeError):
        return ROOT
    return os.path.realpath(chosen) if chosen else ROOT


def inside(path, folder):
    if os.name == 'nt' or sys.platform == 'darwin':   # file systems that ignore letter case (realpath may not give the case on disk)
        path, folder = path.casefold(), folder.casefold()
    return path == folder or path.startswith(folder.rstrip(os.sep) + os.sep)


def lands_on(parts, figs):
    """Where ROOT/<parts> really is once links and the file system's name rules are applied: 'figures' (the user's files of the figures
    folder chosen in the editor, when that is not ROOT: anything in it when it lies inside ROOT, else its figures and data folders, see
    protected), 'user' (a protected path of ROOT, e.g. a software folder linked into assets/), else None. A figures folder that holds
    this folder (~/Documents, with SiliCoDraw in ~/Documents/SiliCoDraw) is no reason to refuse: the software files lie in ROOT, not
    among its figures (security round 3: every update was refused there)."""
    real = os.path.realpath(os.path.join(ROOT, *parts))
    if figs != ROOT and inside(real, figs) and not (inside(ROOT, figs) and inside(real, ROOT)):
        if inside(figs, ROOT) or protected(os.path.relpath(real, figs).replace(os.sep, '/')):
            return 'figures'
    if inside(real, ROOT) and real != ROOT and protected(os.path.relpath(real, ROOT).replace(os.sep, '/')):
        return 'user'
    return None


def git_clone():
    """The folder holding a .git (a clone, or a worktree's .git file) at this folder or above it, else None. The home folder
    and those above it are not looked at (a home folder kept in git is no clone of SiliCoDraw)."""
    home = os.path.realpath(os.path.expanduser('~'))
    d = ROOT
    while True:
        if os.path.lexists(os.path.join(d, '.git')):
            return d
        up = os.path.dirname(d)
        if up == d or up == home:
            return None
        d = up


class TooBig(Stop):
    pass


def too_big():
    return TooBig('The download is larger than %d MB, far more than a SiliCoDraw release. Nothing was changed.' % (MAX_DOWNLOAD >> 20))


class HttpsOnly(urllib.request.HTTPRedirectHandler):
    """Follow a redirect only to https (GitHub sends the archive from codeload.github.com)."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if urllib.parse.urlsplit(newurl).scheme.lower() != 'https':
            raise urllib.error.URLError('refused a redirect to %s (only https is followed)' % newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url, timeout=120):
    """Download url. Python's own HTTPS first; if that fails (python.org Python on a Mac often has no root
    certificates until 'Install Certificates.command' is run), the system's curl, which uses the computer's own
    certificate store and ships with macOS, Windows 10+ and most Linux systems. Redirects only to https; at most
    MAX_DOWNLOAD bytes."""
    first = None
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'SiliCoDraw-updater'})
        with urllib.request.build_opener(HttpsOnly).open(req, timeout=timeout) as r:
            n = r.headers.get('Content-Length')
            if n and n.strip().isdigit() and int(n) > MAX_DOWNLOAD:
                raise too_big()
            buf = io.BytesIO()
            while True:
                b = r.read(1 << 20)
                if not b:
                    break
                buf.write(b)
                if buf.tell() > MAX_DOWNLOAD:
                    raise too_big()
            return buf.getvalue()
    except Stop:
        raise
    except Exception as e:
        first = e
    curl = shutil.which('curl') or shutil.which('curl.exe')
    if curl:
        proto = '=file' if urllib.parse.urlsplit(url).scheme.lower() == 'file' else '=https'   # file: the test hook only
        try:
            p = subprocess.run([curl, '-fsSL', '--proto', proto, '--proto-redir', '=https', '--max-filesize', str(MAX_DOWNLOAD),
                                '--retry', '2', '--connect-timeout', '30', '--speed-limit', '1024', '--speed-time', '60', '-A', 'SiliCoDraw-updater', url],
                               stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=3600)   # no fixed total time: a slow line still gets the whole archive; a stalled one stops (under 1 KB/s for 60 s)
            if p.returncode == 63 or len(p.stdout) > MAX_DOWNLOAD:   # 63: larger than --max-filesize
                raise too_big()
            if p.returncode == 0 and p.stdout:
                return p.stdout
            first = '%s; curl: %s' % (first, p.stderr.decode('utf-8', 'replace').strip() or 'exit %d' % p.returncode)
        except Stop:
            raise
        except Exception as e:
            first = '%s; curl: %s' % (first, e)
    msg = 'Could not download the latest version: %s' % first
    if 'CERTIFICATE_VERIFY_FAILED' in str(first):
        msg += ('\nYour Python cannot check web certificates. On a Mac: open the Applications folder, then the Python 3.x'
                ' folder, double-click "Install Certificates.command", and run the update again.')
    else:
        msg += '\nCheck your internet connection and try again.'
    raise Stop(msg + '\nNothing was changed.')


def shortcut_places():
    """Windows: where 'Add SiliCoDraw to the Start menu.bat' puts SiliCoDraw.lnk, as shortcut.ps1 finds them
    ([Environment]::GetFolderPath('Programs') and ('Desktop'), which are these two shell folders; a folder that cannot be
    found is left out, as GetFolderPath then gives an empty path)."""
    out = []
    for csidl in (0x02, 0x10):   # CSIDL_PROGRAMS (the Start menu's Programs), CSIDL_DESKTOPDIRECTORY
        d = ''
        try:
            import ctypes
            buf = ctypes.create_unicode_buffer(260)
            if ctypes.windll.shell32.SHGetFolderPathW(None, csidl, None, 0, buf) == 0:
                d = buf.value
        except Exception:
            d = ''
        if d:
            out.append(os.path.join(d, 'SiliCoDraw.lnk'))
    return out


def refresh_shortcuts():
    """Windows: a Start-menu or Desktop shortcut made by 'Add SiliCoDraw to the Start menu.bat' is pointed at this folder again
    when the folder it named is gone (moved or replaced) and gets the current icon; one that does not exist is never made here.
    (Security round 4, C2) the freshly downloaded shortcut.ps1 runs only when such a shortcut exists, so most users run nothing
    of the download during the update itself; update.ps1 does the same.
    macOS / Linux: start.sh refreshes the Mac app and the Linux menu entry at the next start."""
    sc = os.path.join(ROOT, 'shortcut.ps1')
    if os.name != 'nt' or not os.path.isfile(sc):
        return
    if not any(os.path.isfile(p) for p in shortcut_places()):
        return
    # by its full path: a bare 'powershell' is looked for in the current folder (this one) first
    ps = os.path.join(os.environ.get('SystemRoot') or r'C:\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    try:
        subprocess.run([ps, '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', sc, '-Update'], timeout=60)
    except (OSError, subprocess.SubprocessError):
        pass


def make_exec_and_unquarantine():
    """Launchers must be executable (a GitHub ZIP of web-uploaded files has no executable bits) and, on a Mac,
    not quarantined, or a double-click is refused."""
    if os.name == 'nt':
        return
    for n in EXEC_FILES:
        p = os.path.join(ROOT, n)
        if os.path.isfile(p):
            try:
                os.chmod(p, os.stat(p).st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
            except OSError:
                pass
            if sys.platform == 'darwin' and shutil.which('xattr'):   # these files only: a picture or script that came from the web keeps its warning
                subprocess.run(['xattr', '-d', 'com.apple.quarantine', p], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def is_link(p):
    """A symbolic link or a junction (never followed while the figures are copied). A sync app's online-only file is a reparse point too, but
    no link: it is copied. Python before 3.8 on Windows cannot tell a junction (st_reparse_tag): there only symbolic links are seen."""
    try:
        st = os.lstat(p)
    except OSError:
        return False
    return stat.S_ISLNK(st.st_mode) or getattr(st, 'st_reparse_tag', 0) in (0xA0000003, 0xA000000C)   # IO_REPARSE_TAG_MOUNT_POINT, _SYMLINK


def json_files(base):
    """The .json files at the top of base, no link among them (OSError when base cannot be listed)."""
    return [os.path.join(base, x) for x in sorted(os.listdir(base))
            if x.lower().endswith('.json') and not is_link(os.path.join(base, x)) and os.path.isfile(os.path.join(base, x))]


def all_files(base):
    """Every file under base, never through a link or junction (a folder that cannot be listed is left out, as os.walk does)."""
    out = []
    if is_link(base) or not os.path.isdir(base):
        return out
    try:
        names = sorted(os.listdir(base))
    except OSError:
        return out
    for x in names:
        p = os.path.join(base, x)
        if is_link(p):
            continue
        if os.path.isdir(p):
            out += all_files(p)
        elif os.path.isfile(p):
            out.append(p)
    return out


def backup_figures(stamp, figs):
    """Zip the user's figures into updates/figures-backup-<stamp>.zip: of this folder the figures (*.json at the top), assets/ and archive/;
    of the figures folder chosen in the editor, when it is elsewhere (.silicodraw-folder), its figures and archive/*.json (under figures-folder/),
    but not its assets/: pictures can be large, and a sync app may keep them online only, so reading them would download the whole folder.
    No link or junction is followed. A figures folder that cannot be read (unplugged, no permission, macOS privacy) is said, never fatal.
    Returns (path, files, figures of that folder, that folder not reachable, files of it that could not be read)."""
    path, k = os.path.join(UPD, 'figures-backup-%s.zip' % stamp), 2
    while os.path.lexists(path):                           # one made a moment ago (before recovering an interrupted update) stays
        path, k = os.path.join(UPD, 'figures-backup-%s-%d.zip' % (stamp, k)), k + 1
    n, nf, gone, unread = 0, 0, False, 0
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        files = json_files(ROOT) + all_files(os.path.join(ROOT, 'assets')) + all_files(os.path.join(ROOT, 'archive')) + all_files(os.path.join(ROOT, 'data'))   # (data/: the data sets, item 17)
        files += all_files(os.path.join(ROOT, 'lab')) + all_files(os.path.join(ROOT, 'tables')) + all_files(os.path.join(ROOT, 'documents'))   # (item 36: Home's files)
        for p in files:                                    # this folder: as before, a file that cannot be read stops the update before changing anything
            z.write(p, os.path.relpath(p, ROOT).replace(os.sep, '/'))
            n += 1
        if figs != ROOT:
            try:
                files = json_files(figs) if os.path.isdir(figs) else None
            except OSError:
                files = None
            if files is None:
                gone = True
            else:
                arch = os.path.join(figs, 'archive')
                if os.path.isdir(arch) and not is_link(arch):
                    try:
                        files += json_files(arch)
                    except OSError:
                        unread += 1
                dsd = os.path.join(figs, 'data')   # the data sets (item 17): small text files, so they come along
                if os.path.isdir(dsd) and not is_link(dsd):
                    try:
                        files += [os.path.join(dsd, x) for x in sorted(os.listdir(dsd)) if x.lower().endswith(('.csv', '.json', '.kept')) and not is_link(os.path.join(dsd, x)) and os.path.isfile(os.path.join(dsd, x))]   # (.json, .kept: an analysis log, test copies, kept versions; item 36)
                    except OSError:
                        unread += 1
                for d in ('lab', 'tables', 'documents'):   # (item 36) Home's files: their text files, not the notebook's pictures
                    files += [p for p in all_files(os.path.join(figs, d)) if p.lower().endswith(('.json', '.txt'))]
                for p in files:
                    try:
                        z.write(p, 'figures-folder/' + os.path.relpath(p, figs).replace(os.sep, '/'))
                        n += 1
                        nf += 1
                    except OSError:
                        unread += 1                        # a figures folder kept by a sync app may hold files not on this computer
    return path, n, nf, gone, unread


def say_backup(fb, n, nf, figs, gone, unread):
    say('A copy of your figures (%d files) is in updates/%s' % (n, os.path.basename(fb)))
    if gone:
        say('  Your figures folder %s cannot be reached now, so the copy holds only the figures in this folder.' % figs)
    elif figs != ROOT:
        say('  It includes %d figure(s) of your figures folder %s; the pictures in its assets folder are not in the copy.' % (nf, figs))
    if unread:
        say('  %d file(s) of the figures folder could not be read and are not in the copy.' % unread)


def journal_parts(rel, figs):
    """The parts of a path named in the journal when it is a software file of this folder, else None: the journal is a file
    in updates/, so it is checked like a ZIP entry before anything it names is put back or removed."""
    if not isinstance(rel, str):
        return None
    parts = safe_parts(rel)
    if parts is None or protected(rel) or lands_on(parts, figs):
        return None
    return parts


def restore(journal, figs, quiet=False):
    """Undo a partly applied update described by the journal: put back every replaced file, remove new ones. A new file is
    removed only once it was swapped in (its staging copy is gone): else what is there is not the updater's."""
    bdir = os.path.join(UPD, journal['backup'])
    sdir = os.path.join(UPD, 'staging-' + journal['backup'][len('backup-'):])
    new = [r for r in journal.get('new') or [] if isinstance(r, str)]
    for rel in journal.get('applied') or []:
        parts = journal_parts(rel, figs)
        if parts is None:
            if not quiet:
                say('  skipped %r: not a software file of this folder' % (rel,))
            continue
        dst = os.path.join(ROOT, *parts)
        bak = os.path.join(bdir, *parts)
        if os.path.islink(dst) or os.path.islink(bak) or not inside(os.path.realpath(dst), ROOT) or not inside(os.path.realpath(bak), os.path.realpath(UPD)):
            if not quiet:   # a link at either end: a copy would be written where it leads, or bring what it leads to into the program (security round 3)
                say('  skipped %r: a link is on the way' % (rel,))
            continue
        try:
            if os.path.isfile(bak):
                shutil.copy2(bak, dst)
            elif rel in new and os.path.isfile(dst) and not os.path.lexists(os.path.join(sdir, *parts)):
                os.remove(dst)
        except OSError as e:
            if not quiet:
                say('  could not restore %s: %s' % (rel, e))
    for rel in journal.get('removed') or []:              # program files this update removed: back from the backup, where nothing is now
        parts = journal_parts(rel, figs)
        if parts is None:
            if not quiet:
                say('  skipped %r: not a software file of this folder' % (rel,))
            continue
        dst = os.path.join(ROOT, *parts)
        bak = os.path.join(bdir, *parts)
        if os.path.lexists(dst):
            continue
        if link_on_way(parts) or os.path.islink(bak) or not inside(os.path.realpath(os.path.dirname(dst)), ROOT) or not inside(os.path.realpath(bak), os.path.realpath(UPD)):
            if not quiet:
                say('  skipped %r: a link is on the way' % (rel,))
            continue
        try:
            if os.path.isfile(bak):
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copy2(bak, dst)
        except OSError as e:
            if not quiet:
                say('  could not restore %s: %s' % (rel, e))


def link_on_way(parts):
    """True when ROOT/<parts>, or a folder on the way to it, is a symbolic link or a junction."""
    p = ROOT
    for x in parts:
        p = os.path.join(p, x)
        if is_link(p):
            return True
    return False


def sha256_file(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def read_list():
    """(state, {path: sha256}) of updates/installed-files.txt, the program files the last update installed: 'none' (no list yet: the
    first update after this version, or a copy installed from a ZIP), 'bad' (cannot be read, or not in its format: then nothing is
    removed), 'ok'."""
    if not os.path.lexists(INSTALLED):
        return 'none', {}
    if is_link(INSTALLED) or not os.path.isfile(INSTALLED):
        return 'bad', {}
    try:
        with open(INSTALLED, 'rb') as f:
            data = f.read((64 << 20) + 1)
        if len(data) > 64 << 20:
            return 'bad', {}
        text = data.decode('ascii')
    except (OSError, UnicodeDecodeError):
        return 'bad', {}
    lines = text.split('\n')
    if lines and lines[-1] == '':
        lines.pop()
    if not lines or lines[0].rstrip('\r') != LIST_HEAD:
        return 'bad', {}
    out = {}
    for ln in lines[1:]:
        m = LIST_LINE.match(ln.rstrip('\r'))
        if not m or safe_parts(m.group(2)) is None:
            return 'bad', {}
        out[m.group(2)] = m.group(1)
    return 'ok', out


def write_list(release):
    tmp = INSTALLED + '.tmp'
    if os.path.lexists(tmp):
        os.remove(tmp)                                     # (a link there is removed, never written through)
    with open(tmp, 'w', encoding='ascii', newline='\n') as f:
        f.write('\n'.join([LIST_HEAD] + ['%s  %s' % (release[r], r) for r in sorted(release)]) + '\n')
    os.replace(tmp, INSTALLED)


def plan_removals(names, figs):
    """What this update removes (round 4, C9): a file on the last update's list that this release no longer has (in no letter case), that is
    a program file of this folder by the rules every ZIP entry passes (never a figure, history/, exports/, assets/, archive/, trash/,
    updates/, a dot name, the figures folder, nothing through a link or junction) and that is still the file that was installed (its
    SHA-256). Returns (state of the list, the list, [(path, parts)] to remove, [paths] changed since (they stay, and are named),
    [paths] that could not be checked (they stay))."""
    state, listed = read_list()
    remove, changed, unchecked = [], [], []
    if state != 'ok':
        return state, listed, remove, changed, unchecked
    have = {n.casefold() for n in names}
    for rel in sorted(listed):
        if rel.casefold() in have:
            continue
        parts = journal_parts(rel, figs)
        if parts is None:
            continue
        dst = os.path.join(ROOT, *parts)
        if not os.path.exists(dst):                       # (gone already, or a link that leads nowhere: nothing to remove)
            continue
        if link_on_way(parts) or not os.path.isfile(dst) or not inside(os.path.realpath(dst), ROOT):
            unchecked.append(rel)
            continue
        try:
            h = sha256_file(dst)
        except OSError:
            unchecked.append(rel)
            continue
        if h == listed[rel]:
            remove.append((rel, parts))
        else:
            changed.append(rel)
    return state, listed, remove, changed, unchecked


def say_names(head, names, every=False):
    say(head)
    for r in (names if every else names[:SHOW_FIRST]):
        say('    ' + r)
    if not every and len(names) > SHOW_FIRST:
        say('    ... and %d more (python3 update.py --check lists them all)' % (len(names) - SHOW_FIRST))


def say_removals(state, remove, changed, unchecked, every=False):
    if state == 'none':
        say('  This update removes no program files: there is no list yet of the files an earlier update installed.\n'
            '  It writes one (updates/installed-files.txt), so the next update can remove files that are no longer part of SiliCoDraw.')
    elif state == 'bad':
        say('  updates/installed-files.txt (the list of the files the last update installed) cannot be read, so this update\n'
            '  removes no program files. It writes a new list.')
    if remove:
        say_names('  This update removes %d program file(s) that are no longer part of SiliCoDraw (a copy is kept in updates/backup-<date>/):'
                  % len(remove), [r for r, _ in remove], every)
    if changed:
        say_names('  %d file(s) that are no longer part of SiliCoDraw stay, because they were changed since they were installed'
                  ' (delete them yourself if you do not need them):' % len(changed), changed, every)
    if unchecked:
        say_names('  %d file(s) that are no longer part of SiliCoDraw stay, because they could not be checked:' % len(unchecked), unchecked, every)


def figure_backups():
    """The updater's copies of the figures in updates/ (its own names only); none when updates/ is a link."""
    if is_link(UPD):
        return []
    try:
        names = os.listdir(UPD)
    except OSError:
        return []
    return [n for n in names if FIG_BACKUP_RE.match(n) and (os.path.islink(os.path.join(UPD, n)) or os.path.isfile(os.path.join(UPD, n)))]


def prune_figure_backups(keep):
    """Keep the newest KEEP_FIGURE_BACKUPS copies of the figures (by date written), the one this run made (keep) always among them.
    Returns how many were removed (a link in such a name: the link goes, never what it leads to)."""
    olds = [n for n in figure_backups() if os.path.join(UPD, n) != keep]
    olds.sort(key=lambda n: os.lstat(os.path.join(UPD, n)).st_mtime)
    gone = 0
    for n in olds[:max(0, len(olds) - (KEEP_FIGURE_BACKUPS - 1))]:
        try:
            os.remove(os.path.join(UPD, n))
            gone += 1
        except OSError:
            pass
    return gone


def remove_empty_dirs(rels):
    """The program folders the removed files leave empty (never through a link, never the SiliCoDraw folder itself)."""
    for rel in rels:
        parts = rel.split('/')[:-1]
        while parts:
            if link_on_way(parts):
                break
            try:
                os.rmdir(os.path.join(ROOT, *parts))
            except OSError:
                break                                      # not empty (or cannot): it stays, and so do the folders above it
            parts = parts[:-1]


def write_journal(j):
    tmp = JOURNAL + '.tmp'
    with open(tmp, 'w') as f:
        json.dump(j, f)
    os.replace(tmp, JOURNAL)


def replace_with_retry(src, dst):
    for i in range(6):                               # Windows: antivirus or a sync tool may hold the file for a moment
        try:
            if dst is None:
                os.remove(src)                       # (a removal: the same patience)
            else:
                os.replace(src, dst)
            return
        except PermissionError:
            if i == 5:
                raise
            time.sleep(0.5)


def installed_commit():
    try:
        with open(os.path.join(UPD, 'installed.txt')) as f:
            for line in f:
                if line.startswith('source:'):
                    return line.split('commit', 1)[1].split()[0]
    except Exception:
        pass
    return 'unknown'


def os_name():
    s = platform.system()
    if s == 'Darwin':
        return 'macOS %s (%s)' % (platform.mac_ver()[0] or '?', platform.machine())
    if s == 'Windows':
        return 'Windows %s (%s)' % (platform.version(), platform.machine())
    return '%s %s (%s)' % (s, platform.release(), platform.machine())


# (privacy, round 5, F5) what the report link may not carry: a path quoted in an error (OSError and repr() quote it, with doubled backslashes on
# Windows: 'C:\\Users\\Alex Smith\\SiliCoDraw\\thesis-reply.json'), the program and home folders however they are spelled (plain, backslashes
# doubled, / for \\, and in any letter case where the disk ignores case: Windows and macOS), the user name, and any home folder (an 8.3 name such
# as C:\\Users\\ALEXSM~1, another user's). The same as update.ps1's Get-Sanitized. (Round 5, last red team, S-R5) also an account name with a space
# (C:\\Users\\Bob Jones\\... gave "~ Jones\\..."), and any other path that is not quoted, from a drive letter or a \\\\server\\share up to the next quote or the
# end of the line (D:\\Lab Share\\figures\\grant-renewal.json, E:\\Dropbox (Smith Lab)\\...): UNQUOTED_PATH, after the home folders
QUOTED_PATH = re.compile(r"""(['"])(?:[A-Za-z]:[\\/]|\\\\|/|~[\\/])(?:(?!\1).)*\1""")
HOME_DIR = re.compile(r"""(?i)\b[a-z]:(?:\\{1,2}|/)(?:users|documents and settings)(?:\\{1,2}|/)[^\\/'"\r\n]+|(?<![\w.])/(?:users|home)/[^/'"\r\n]+""")
UNQUOTED_PATH = re.compile(r"""(?<![A-Za-z0-9])[A-Za-z]:[\\/][^'"\r\n]*|(?<![\\\w])\\\\[^\\/\s'"]+[\\/][^'"\r\n]*""")


def sanitize(s, fold=None):
    s = str(s)
    if fold is None:
        fold = os.name == 'nt' or sys.platform == 'darwin'
    s = QUOTED_PATH.sub(lambda m: m.group(1) + '<path>' + m.group(1), s)
    for secret, label in ((ROOT, '<folder>'), (os.path.expanduser('~'), '~')):
        if secret and len(secret) > 2:
            for form in sorted({secret, secret.replace('\\', '\\\\'), secret.replace('\\', '/'), secret.replace('/', '\\')}, key=len, reverse=True):
                s = re.sub(re.escape(form), lambda m: label, s, flags=re.I if fold else 0)
    s = HOME_DIR.sub('~', s)
    s = UNQUOTED_PATH.sub('<path>', s)
    try:
        u = getpass.getuser()
        if u and len(u) > 2:
            s = re.sub(re.escape(u), lambda m: '<user>', s, flags=re.I if fold else 0)
    except Exception:
        pass
    return s


def report_url(st):
    res = st.get('result', 'failed')
    title = 'Update report: %s (%s, update.py)' % (res, os_name().split(' (')[0])
    lines = ['Result: ' + res,
             'OS: ' + os_name(),
             'Method: update.py' + (' (double-click launcher)' if st.get('pause') else ''),
             'Python: ' + platform.python_version(),
             'Files: %d updated, %d new, %d removed' % (st.get('changed', 0), st.get('new', 0), st.get('removed', 0)),
             'Version: %s -> %s' % (st.get('old', 'unknown'), st.get('commit', 'unknown'))]
    if st.get('error'):
        lines.append('Error: ' + sanitize(st['error'])[:300])
    lines += ['', 'What happened (optional):', '']
    return '%s/new?title=%s&body=%s' % (ISSUES, urllib.parse.quote(title, safe=''), urllib.parse.quote('\n'.join(lines), safe=''))


def recover_interrupted(figs):
    """A previous run stopped in the middle of swapping files (power cut, crash): put the old files back, after a copy of the
    figures. The journal is written whole or not at all (write_journal), so one that cannot be read or does not look like
    ours was not written by this updater: nothing is done with it."""
    if not os.path.lexists(JOURNAL):
        return False
    why = None
    try:
        with open(JOURNAL, encoding='utf-8') as f:
            j = json.load(f)
    except Exception as e:
        j, why = None, 'it cannot be read: %s' % e
    if why is None and not (isinstance(j, dict) and isinstance(j.get('backup'), str) and BACKUP_RE.match(j['backup'])
                            and all(j.get(k) is None or isinstance(j[k], list) for k in ('applied', 'new', 'removed'))):
        why = 'it does not look like one this updater writes'
    if why:
        raise Stop('updates/in-progress.json (the record of an interrupted update) was left as it is: %s.\n'
                   'If you did not put it there, delete it and run the update again. Nothing was changed.' % why)
    say('A previous update was interrupted. Restoring the previous version from updates/%s ...' % j['backup'])
    fb, n, nf, gone, unread = backup_figures(datetime.now().strftime('%Y-%m-%d_%H-%M-%S'), figs)
    say_backup(fb, n, nf, figs, gone, unread)
    restore(j, figs)
    os.remove(JOURNAL)
    say('Restored. Now updating again.\n')
    return True


def clean_staging():
    """Staging folders left by a run that stopped before swapping anything in (the journal, if any, was handled first)."""
    for d in os.listdir(UPD):
        p = os.path.join(UPD, d)
        if STAGING_RE.match(d) and os.path.isdir(p) and not os.path.islink(p):
            shutil.rmtree(p, ignore_errors=True)


def plan_files(z, infos, top, figs):
    """What the release changes here: (plan [(rel, parts, body, existed)], files skipped as the user's, files that land in the figures folder,
    {rel: sha256} of every program file of the release as it is installed here (the new list), the release's names)."""
    plan, skipped, in_figs, release, names = [], 0, [], {}, []
    for info in infos:
        if not info.filename.startswith(top + '/'):
            continue
        rel = info.filename[len(top) + 1:]
        names.append(rel)
        parts = safe_parts(rel)
        if parts is None or ((info.external_attr >> 16) & 0o170000) == 0o120000:   # unsafe name or a symlink
            continue
        if parts[0].startswith('.'):                     # .github, .gitignore: the repository's, not the program's (and never .silicodraw-folder)
            continue
        if protected(rel):
            skipped += 1
            continue
        where = lands_on(parts, figs)                    # the name is plain, but a link or the chosen figures folder may be on the way
        if where == 'user':
            skipped += 1
            continue
        body = z.read(info)
        release[rel] = hashlib.sha256(body).hexdigest()
        dst = os.path.join(ROOT, *parts)
        if os.path.isfile(dst):
            with open(dst, 'rb') as f:
                if f.read() == body:
                    continue
            existed = True
        else:
            existed = False
        if where == 'figures':
            in_figs.append(rel)
            continue
        plan.append((rel, parts, body, existed))
    return plan, skipped, in_figs, release, names


def run(a, st):
    hook = os.environ.get('SILICODRAW_ZIP_URL')    # for tests
    url = hook or 'https://github.com/%s/archive/refs/heads/%s.zip' % (a.repo, a.branch)
    say('SiliCoDraw updater')
    say('  folder: %s' % ROOT)
    say('  source: %s (SILICODRAW_ZIP_URL)' % hook if hook else '  source: https://github.com/%s (%s)' % (a.repo, a.branch))
    if hook and urllib.parse.urlsplit(hook).scheme.lower() not in ('https', 'file'):
        st['result'] = 'not started'
        raise Stop('SILICODRAW_ZIP_URL must be an https:// or file:// address. Nothing was changed.')
    if not (all(os.path.isfile(os.path.join(ROOT, n)) for n in ('figure-editor.html', 'serve.py'))
            and any(os.path.isfile(os.path.join(ROOT, n)) for n in ('start.sh', 'Start SiliCoDraw.bat'))):
        st['result'] = 'not started'   # e.g. update.py copied into Downloads: it would fill that folder with SiliCoDraw's files
        raise Stop('This folder is not a SiliCoDraw folder (figure-editor.html, serve.py and start.sh or "Start SiliCoDraw.bat" are missing),\n'
                   'so nothing was changed. Run the updater that is inside your SiliCoDraw folder.')
    clone = git_clone()
    if clone and not a.force:
        st['result'] = 'not started'
        if clone == ROOT:
            raise Stop('This folder is a git clone: update it with "git pull" instead (or run again with --force).')
        raise Stop('This folder is inside a git clone (%s): update that with "git pull" instead (or run again with --force).' % clone)
    figs = figures_folder()
    if not a.check and not a.yes and not interactive():
        st['result'] = 'not started'
        raise Stop('Not running in a terminal window, so nothing was changed. Run again with --yes to update without asking.')
    st['old'] = installed_commit()
    say('Downloading...')                               # first: the question below says what will be changed, added and removed
    data = fetch(url)
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
        sizes = [i.file_size for i in z.infolist()]          # as the archive declares them; zipfile never reads past them
        if sizes and (max(sizes) > MAX_FILE or sum(sizes) > MAX_TOTAL):
            raise Stop('The download unpacks to more than a SiliCoDraw release can (%d MB in one file, %d MB in all). Nothing was changed.'
                       % (MAX_FILE >> 20, MAX_TOTAL >> 20))
        broken = z.testzip()
    except zipfile.BadZipFile:
        raise Stop('The download is not a valid ZIP file. Try again later. Nothing was changed.')
    if broken:
        raise Stop('The download is damaged (%s). Try again later. Nothing was changed.' % broken)
    st['commit'] = (z.comment or b'').decode('ascii', 'ignore').strip()[:10] or 'unknown'   # GitHub puts the commit id there
    infos = [i for i in z.infolist() if not i.filename.endswith('/')]
    if not infos:
        raise Stop('The download was empty. Nothing was changed.')
    top = infos[0].filename.split('/', 1)[0]           # GitHub puts everything in <repo>-<branch>/
    editor = next((i for i in infos if i.filename == top + '/figure-editor.html'), None)
    if not editor or editor.file_size < 100000:
        raise Stop('The download does not contain the editor; it may be incomplete. Try again later. Nothing was changed.')
    for attempt in (1, 2):                             # a second time after an interrupted update was put back: the folder changed
        plan, skipped, in_figs, release, names = plan_files(z, infos, top, figs)
        if in_figs:
            st['result'] = 'not started'
            raise Stop('Your figures folder (%s) is inside a folder of the SiliCoDraw software, where the update would\n'
                       'overwrite files (%s). Choose another figures folder first (in the editor: File > Where figures are kept...),\n'
                       'then run the update again. Nothing was changed.' % (figs, in_figs[0]))
        lstate, listed, remove, kept, unchecked = plan_removals(names, figs)
        changed = [p[0] for p in plan if p[3]]
        new = [p[0] for p in plan if not p[3]]
        st['changed'], st['new'], st['removed'] = len(changed), len(new), len(remove)
        if a.check:
            st['result'] = 'checked'
            if not plan and not remove:
                say('SiliCoDraw is up to date.')
            else:
                say('%d file(s) would be updated, %d removed:' % (len(plan), len(remove)))
                for r in changed:
                    say('  updated  ' + r)
                for r in new:
                    say('  new      ' + r)
                for r, _ in remove:
                    say('  removed  ' + r)
            say_removals(lstate, [], kept, unchecked, every=True)
            return 0
        if not plan and not remove:
            make_exec_and_unquarantine()
            st['result'] = 'already up to date'
            say('SiliCoDraw is already up to date. Nothing was changed.')
            if lstate != 'ok' or listed != release:     # the list for the next update (the updater's own file in updates/, no program file)
                try:
                    os.makedirs(UPD, exist_ok=True)
                    write_list(release)
                except OSError:
                    pass
            return 0
        if attempt == 2:
            break
        say(NOTICE)
        say('  This update changes %d program file(s) and adds %d.' % (len(changed), len(new)))
        say_removals(lstate, remove, kept, unchecked)
        drop = max(0, len(figure_backups()) + 1 - KEEP_FIGURE_BACKUPS)
        if drop:
            say('  It removes the %d oldest cop%s of your figures in the updates folder (the newest %d stay).'
                % (drop, 'y' if drop == 1 else 'ies', KEEP_FIGURE_BACKUPS))
        say()
        if not a.yes:
            if ask('  Type Y and press Enter to continue (just Enter cancels): ').strip().lower() not in ('y', 'yes'):
                st['result'] = 'cancelled'
                say('Cancelled. Nothing was changed.')
                return 0
        try:                                            # can we write here at all? (read-only folder, macOS privacy block)
            os.makedirs(UPD, exist_ok=True)
            with open(os.path.join(UPD, '.write-test'), 'w') as f:
                f.write('ok')
            os.remove(os.path.join(UPD, '.write-test'))
        except OSError as e:
            hint = ('\nmacOS may be blocking Terminal from this folder: System Settings > Privacy & Security > Files and Folders'
                    ' > Terminal, allow access, then try again. Or move the SiliCoDraw folder into your home folder.'
                    if sys.platform == 'darwin' else '\nMove the SiliCoDraw folder to your Documents folder (not inside the ZIP, not a read-only drive) and try again.')
            raise Stop('This folder cannot be written (%s).%s\nNothing was changed.' % (e, hint))
        recovered = recover_interrupted(figs)
        clean_staging()
        if not recovered:
            break

    stamp = datetime.now().strftime('%Y-%m-%d_%H-%M-%S')
    fb, n, nf, gone, unread = backup_figures(stamp, figs)
    say_backup(fb, n, nf, figs, gone, unread)
    sdir = os.path.join(UPD, 'staging-' + stamp)
    bdir_name = 'backup-' + stamp
    bdir = os.path.join(UPD, bdir_name)
    try:
        for rel, parts, body, existed in plan:             # phase 1: write everything next to the folder first
            p = os.path.join(sdir, *parts)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, 'wb') as f:
                f.write(body)
            if existed:                                    # and keep the current version of every file to be replaced
                b = os.path.join(bdir, *parts)
                os.makedirs(os.path.dirname(b), exist_ok=True)
                shutil.copy2(os.path.join(ROOT, *parts), b)
        for rel, parts in remove:                          # and of every file to be removed
            b = os.path.join(bdir, *parts)
            os.makedirs(os.path.dirname(b), exist_ok=True)
            shutil.copy2(os.path.join(ROOT, *parts), b)
    except BaseException:
        shutil.rmtree(sdir, ignore_errors=True)            # nothing was swapped in: only the staging copy goes
        raise
    journal = {'backup': bdir_name, 'new': new, 'applied': [], 'removed': []}
    write_journal(journal)
    try:                                                   # phase 2: swap the files in, then remove the old ones, remembering each one
        for rel, parts, body, existed in plan:
            dst = os.path.join(ROOT, *parts)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            journal['applied'].append(rel)
            write_journal(journal)
            replace_with_retry(os.path.join(sdir, *parts), dst)
        for rel, parts in remove:
            journal['removed'].append(rel)
            write_journal(journal)
            replace_with_retry(os.path.join(ROOT, *parts), None)
    except BaseException as e:
        say('\nThe update stopped part-way (%s). Putting the previous files back...' % (e.__class__.__name__ if isinstance(e, KeyboardInterrupt) else e))
        restore(journal, figs)
        os.remove(JOURNAL)
        shutil.rmtree(sdir, ignore_errors=True)
        st['result'] = 'failed, previous version restored'
        st['error'] = 'interrupted' if isinstance(e, KeyboardInterrupt) else repr(e)
        raise Stop('The previous version was restored; your figures were not touched.')
    os.remove(JOURNAL)
    shutil.rmtree(sdir, ignore_errors=True)
    remove_empty_dirs([r for r, _ in remove])
    listed_ok = True
    try:
        write_list(release)
    except OSError:
        listed_ok = False
    make_exec_and_unquarantine()
    refresh_shortcuts()
    with open(os.path.join(UPD, 'installed.txt'), 'w') as f:
        f.write('updated: %s\nsource: https://github.com/%s commit %s\n' % (datetime.now().strftime('%Y-%m-%d %H:%M'), a.repo, st['commit']))
    st['result'] = 'success'
    say('Updated %d file(s), added %d%s:' % (len(changed), len(new), ', removed %d' % len(remove) if remove else ''))
    for r in changed:
        say('  updated  ' + r)
    for r in new:
        say('  new      ' + r)
    for r, _ in remove:
        say('  removed  ' + r)
    if changed or remove:
        say('The previous versions are kept in updates/%s/' % bdir_name)
    if kept:
        say_names('%d file(s) that are no longer part of SiliCoDraw were left, because they were changed since they were installed:' % len(kept), kept, True)
    if unchecked:
        say_names('%d file(s) that are no longer part of SiliCoDraw were left, because they could not be checked:' % len(unchecked), unchecked, True)
    if not listed_ok:
        say('The list of installed files (updates/installed-files.txt) could not be written, so the next update removes no files.')
    say('Your figures, history, exports and assets were not touched.')
    say('If SiliCoDraw is open: choose File > Quit SiliCoDraw in the editor (or close the server window), start it again and reload the browser page.')
    if skipped:
        say('(%d file(s) in the download were skipped because they would overwrite your data.)' % skipped)
    gone_figs = prune_figure_backups(fb)
    if gone_figs:
        say('Removed the %d oldest cop%s of your figures from the updates folder (the newest %d stay).' % (gone_figs, 'y' if gone_figs == 1 else 'ies', KEEP_FIGURE_BACKUPS))
    try:                                                   # keep the newest software backups (by date written, not by name)
        olds = [d for d in os.listdir(UPD) if BACKUP_RE.match(d) and d != bdir_name and os.path.isdir(os.path.join(UPD, d))]
        olds.sort(key=lambda d: os.path.getmtime(os.path.join(UPD, d)))
        for d in olds[:max(0, len(olds) - (KEEP_SOFTWARE_BACKUPS - 1))]:
            p = os.path.join(UPD, d)
            if os.path.islink(p):                          # a link in its place: the link goes, never what it leads to
                os.remove(p)
            else:
                shutil.rmtree(p, ignore_errors=True)       # does not follow links inside (nor junctions, from Python 3.8)
    except OSError:
        pass
    return 0


def main():
    ap = argparse.ArgumentParser(description='Update SiliCoDraw from GitHub')
    ap.add_argument('--check', action='store_true', help='only show what would change')
    ap.add_argument('--yes', action='store_true', help='do not ask for confirmation')
    ap.add_argument('--pause', action='store_true', help='wait for Enter before closing')
    ap.add_argument('--force', action='store_true', help='update even if this folder is a git clone')
    ap.add_argument('--repo', default=REPO, help='GitHub repository (default %s)' % REPO)
    ap.add_argument('--branch', default=BRANCH, help='branch (default %s)' % BRANCH)
    a = ap.parse_args()
    st = {'pause': a.pause}
    try:
        code = run(a, st)
    except Stop as e:
        say('\n' + str(e))
        st.setdefault('result', 'failed')
        st.setdefault('error', str(e).splitlines()[0])
        code = 1
    except KeyboardInterrupt:
        say('\nCancelled. Nothing was changed.')
        st['result'] = 'cancelled'
        code = 1
    except Exception as e:
        say('\nUpdate failed: %r' % e)
        st['result'] = 'failed'
        st['error'] = '%r | %s' % (e, traceback.format_exc().strip().splitlines()[-2:])
        code = 1
    asked = False
    if st.get('result') not in ('cancelled', 'checked', 'not started', 'already up to date', None):
        url = report_url(st)
        say('\nPlease tell me how the update went, even if it worked (needs a free GitHub account):')
        say('  ' + url)
        if interactive():
            asked = True
            if ask('Type O and press Enter to open this page in your browser, or just press Enter to close: ').strip().lower() == 'o':
                webbrowser.open(url)
    if a.pause and not asked and interactive():
        ask('\nPress Enter to close.')
    sys.exit(code)


if __name__ == '__main__':
    main()
