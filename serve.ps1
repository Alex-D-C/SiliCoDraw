# SiliCoDraw server: http://localhost:<port>/
#  - serves the editor and the figure files in this folder
#  - saves figures (POST <name>.json); before overwriting, keeps a snapshot in history\<name>\ (at most every 5 minutes)
#  - sends a figure with its version (ETag); a save made from an older version (If-Match) is refused with 409 and the current file, so the editor merges;
#    a read that sends the version it has (If-None-Match) gets 304 when unchanged
#  - writes exports (POST exports/<name>.png|svg|pdf|tif|pptx)
#  - api/files, api/history?file=..., api/rename, api/move, api/delete for the editor's file menu
#  - api/storage: the figures folder (figures, archive\, trash\, history\, assets\, exports\), this folder by default, or any other folder such as
#    one synced by Dropbox, OneDrive, Google Drive, iCloud Drive or Box; the program itself stays here. -data <folder> sets it for this run only
#  - the record of placements of Home's parts (item 42): GET and POST assets/tabs__links.json are answered from this user's settings folder
#    (%LOCALAPPDATA%\SiliCoDraw\placements\<the figures folder's key>.json), never from the figures folder (see Get-LinksFile, Move-LinksOnce)
#  - api/quit (POST): stops the server (File > Quit SiliCoDraw in the editor)
#  - writes (every POST) are accepted only from the editor's own page (Origin = this server's exact address and port) or from a
#    tool that sends no Origin (curl, scripts, the tests); never from another site or another port of this computer
#  - answers this computer only; a second start shows the running server only when it proves to be this user's SiliCoDraw (Test-Ours),
#    else it says that another program has the port
# -test: the browser suite's servers (SILICODRAW_NO_CONFIRM counts only then, see Confirm-Folder; tests\ is served only then, see Test-Withheld)
# -requestLog <file> (with -test only): one JSON line per request in that file (item 40's permanent test; see Write-RequestLog; serve.py --request-log)
param([int]$port = 8770, [string]$data = '', [switch]$test, [string]$requestLog = '')
# a PC where IT policy restricts PowerShell (ConstrainedLanguage: AppLocker, WDAC) cannot run this server: say so instead of failing on the first .NET call
if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') {
  Write-Host 'Your IT policy blocks the local SiliCoDraw server on this computer (PowerShell runs in restricted mode).'
  Write-Host 'Use SiliCoDraw in your browser instead: https://silicodraw.com'
  Start-Sleep -Seconds 15; exit 1
}
try { $Host.UI.RawUI.WindowTitle = "SiliCoDraw server (port $port)" } catch {}   # the name the launcher's messages give (the taskbar button)
$root = $PSScriptRoot
$config = Join-Path $root '.silicodraw-folder'   # the figures folder chosen in the editor (one line); never replaced by the updater
$dataFixed = [bool]$data
# folders of the program (and the figures folder's own folders): a figures folder inside one is refused (security round 3: figure saves overwrote
# program files there, notices\notices.json, a pack's names.json). A folder of the user's own beside them stays fine. The same as serve.py (PROGRAM_DIRS)
$programDirs = @('brand', 'docs', 'examples', 'icon-expansions', 'lib', 'notices', 'tests', 'dev', 'outreach', 'release', 'updates', 'archive', 'trash', 'history', 'assets', 'exports', 'lab', 'tables', 'documents')   # (lab, tables, documents: item 36, as serve.py)
# the path with every symbolic link and junction on the way resolved, and every 8.3 short name (PROGRA~1) in its long form: a junction to a program
# folder or a short spelling of it passed Get-InProgram (security round 3; update.ps1's Get-RealPath, serve.py's realpath)
function Get-RealPath([string]$path, [int]$depth = 0) {
  $full = [IO.Path]::GetFullPath($path)
  $drive = [IO.Path]::GetPathRoot($full)
  $cur = $drive
  foreach ($part in $full.Substring($drive.Length).Split([char[]]@('\', '/'), [StringSplitOptions]::RemoveEmptyEntries)) {
    if ($part.Contains('~')) { try { $m = @([IO.Directory]::GetFileSystemEntries($cur, $part)); if ($m.Count -eq 1) { $part = [IO.Path]::GetFileName($m[0]) } } catch {} }   # Windows finds a short name as a pattern and gives the long one
    $next = [IO.Path]::Combine($cur, $part)
    $it = $null; try { $it = Get-Item -LiteralPath $next -Force -ErrorAction Stop } catch {}
    $t = $null
    if ($it -and ($it.Attributes -band [IO.FileAttributes]::ReparsePoint) -and $depth -lt 40) { try { $t = @($it.Target) | Where-Object { $_ } | Select-Object -First 1 } catch {} }   # a OneDrive file has no Target: it is no link
    if ($t) { $cur = Get-RealPath ([IO.Path]::Combine($cur, [string]$t)) ($depth + 1) } else { $cur = $next }
  }
  return $cur.TrimEnd('\', '/') + $(if ($cur.Length -eq $drive.Length) { [IO.Path]::DirectorySeparatorChar } else { '' })
}
function Get-InProgram($folder) {
  $real = "$folder"; $rr = $root
  try { $real = Get-RealPath $folder; $rr = Get-RealPath $root } catch {}
  $r = $rr.TrimEnd('\') + '\'
  if (-not $real.StartsWith($r, [StringComparison]::OrdinalIgnoreCase)) { return '' }
  $first = $real.Substring($r.Length).Split('\')[0]
  if (($programDirs -contains $first) -or $first.StartsWith('.')) { $first } else { '' }
}
function Get-ProgramMsg($folder, $part) { "$folder is inside the SiliCoDraw program (its folder `"$part`"), where updates replace files: choose a folder of your own outside it." }   # (the same words as serve.py)
if ($data) { $f0 = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($data).TrimEnd('\'); $p0 = Get-InProgram $f0; if ($p0) { Write-Host (Get-ProgramMsg $f0 $p0); Start-Sleep -Seconds 8; exit 1 } }
if ($data) { New-Item -ItemType Directory -Force $data | Out-Null; $data = (Resolve-Path -LiteralPath $data).ProviderPath.TrimEnd('\') }
else {
  $data = $root
  if (Test-Path -LiteralPath $config) {
    $chosen = ([IO.File]::ReadAllText($config)).Trim()
    if ($chosen) { $data = $chosen.TrimEnd('\'); if (-not (Test-Path -LiteralPath $chosen -PathType Container)) { Write-Host "The figures folder cannot be reached at the moment: $chosen" } }   # never a new empty folder in its place: figures wait for it, and the editor says so
  }
}
# (no name starting with a dot: ...json made the figures folder its own history folder, and deleting it emptied the folder; none whose stem ends in a dot:
# figure..json had history\figure. = history\figure, another figure's; \z, not $: $ let "a.json" + a line break through; security round 3. As serve.py)
$nameRe = '^[\w\-]([\w.\-]*[\w\-])?\.json\z'
$fileRe = '^((exports|assets)/[\w.\-]+\.(png|svg|jpg|jpeg|gif|webp|mp4|m4v|webm|pptx|pdf|tif|tiff|json|cif|pdb|bcif)|exports/[\w.\-]+\.(ics|txt)|data/[A-Za-z0-9_\-][A-Za-z0-9_.\-]*\.csv)\z'   # (items 11/12, phase 3: videos too; item 17: data sets, data/<name>.csv; item 14: 3D structure files .cif, .pdb, .bcif; item 29: a schedule's .ics and .txt, exports/ only)
# (item 36, step 5) the files of Home's parts at their own paths: lab/, tables/, documents/ and beside the data sets in data/ an analysis log, test
# copies and kept versions. Exact names only, of this case (-cmatch): the same rule as serve.py's TAB_RE and tab_file (see there)
# a folder never named like a file of these types (lab/Foo.json/x.json beside lab/Foo.json; review B10, 2026-11-27): serve.py _TSEG
$tSeg = '(?![A-Za-z0-9.\-]*\.(?:json|txt|png|jpg|jpeg|gif|webp|svg|pdf|csv|kept)/)[A-Za-z0-9](?:[A-Za-z0-9.\-]*[A-Za-z0-9\-])?'; $tName = '[A-Za-z0-9][A-Za-z0-9.\-]*'
$tabRe = "^(?!.*\.\.)(?:lab/(?:$tSeg/){0,2}$tName\.(?:json|txt|png|jpg|jpeg|gif|webp)|lab/trash/$tSeg/$tName\.(?:svg|pdf|csv|kept)|tables/$tName\.json|documents/(?:$tSeg/)?$tName\.json|data/$tName\.(?:analysis\.json|labels\.json|test\.json|test-[0-9]{1,6}\.json|import-[0-9]{1,6}\.kept))\z"
$tabFlatRe = '^assets/tabs__[A-Za-z0-9][A-Za-z0-9_.\-]*\.(?:json|png|svg|jpg|jpeg|gif|webp|pdf)\z'   # where the store kept them before
$tabIndex = 'assets/tabs__index.json'   # the store's own list: listed and deleted never
$tabLinks = 'assets/tabs__links.json'   # the record of placements (the Home tabs' trust rule): written by the loader only, listed and deleted never (serve.py TAB_LINKS); since item 42 this address is answered from the settings folder (see Get-LinksFile), never from the figures folder
$tabMax = 64MB   # bytes (serve.py TAB_MAX)
$winDeviceRe = '^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|\z)'
function Test-TabFile($rel) {   # 'tab', 'flat' or '' (serve.py tab_file)
  if ($rel -isnot [string] -or $rel.Length -gt 200 -or @($rel.Split('/') | Where-Object { $_ -match $winDeviceRe }).Count) { return '' }
  if ($rel -cmatch $tabRe -and -not @($rel.Split('/') | Where-Object { $_.Length -gt 80 }).Count) { return 'tab' }   # (a flat name is one part of up to 200 characters, as the store made them)
  if ($rel -cmatch $tabFlatRe -and $rel -ne $tabIndex -and $rel -ne $tabLinks) { return 'flat' }   # (-ne ignores case: on a disk that ignores case, assets/tabs__INDEX.json is the index; the same for the record of placements)
  ''
}
# (bug round 11) a part of the path that Windows keeps for a device: con, prn, aux, nul, com0-9, lpt0-9, also with a type (nul.json) and with a superscript
# digit (COM plus a superscript one: NFKC makes it 1). A NEW file of that name is refused (400) on every system; files already there are still read, listed and moved (serve.py win_device)
function Test-WinDevice([string]$rel) { [bool]@($rel.Split('/') | Where-Object { $_.Normalize([Text.NormalizationForm]::FormKC) -match $winDeviceRe }).Count }
$winDeviceMsg = 'Windows keeps this name for a device (con, prn, aux, nul, com1 to com9, lpt1 to lpt9): choose another name.'
# (bug round 11) a name as a disk that ignores letter case or Unicode form may take it: NFKC (the Kelvin sign is K), then upper and lower case (the long s is S,
# the dotless i is I; -cmatch for the test of a letter outside ASCII: -match ignores case, and the Kelvin sign then counts as k); used to refuse a look-alike of the record of placements (serve.py name_fold)
function Get-NameFold([string]$s) { $s.Normalize([Text.NormalizationForm]::FormKC).Replace([string][char]0x131, 'i').ToUpperInvariant().ToLowerInvariant() }   # (.NET's invariant case leaves the dotless i as it is; Python's upper() makes it I)
function Send-Why($ctx, [int]$code, [string]$why) { $ctx.Response.StatusCode = $code; $wb = [Text.Encoding]::UTF8.GetBytes($why); $ctx.Response.ContentType = 'text/plain; charset=utf-8'; $ctx.Response.ContentLength64 = $wb.Length; $ctx.Response.OutputStream.Write($wb, 0, $wb.Length) }
# (review B7, 2026-11-27) whether an upload's announced length lets it be read: 0 = yes; 411 none (also a chunked upload, which sends none), 400 no plain
# number, 413 over $max (serve.py _length / _length_bad). The header itself is read: HttpListenerRequest.ContentLength64 says 0 for no header (and for one that is
# no number), the same as for "Content-Length: 0", and -1 only for a chunked upload
function Get-BodyVerdict($cl, $max) {
  $v = "$cl".Trim()
  if (-not $v) { return 411 }
  if ($v -notmatch '^[0-9]{1,15}\z') { return 400 }
  if ([long]$v -gt $max) { return 413 }
  0
}
# (review B8) a request for one of Home's files (a tab path, api/files or api/delete with scope=tabs) whose address holds a ';' before its query: 404 in both
# servers (serve.py _tab_semi; there urlparse would drop ';params' from the last part). The figure routes keep their behavior
function Test-TabSemi($rawUrl, $path, $scope) {
  if (-not "$rawUrl".Split('?')[0].Contains(';')) { return $false }
  $p = $path -replace ';.*$', ''
  ((Test-TabFile $path) -ne '') -or ((Test-TabFile $p) -ne '') -or ((@('api/files', 'api/delete') -ccontains $p) -and $scope -eq 'tabs')
}
# (review B10) the part of a tab path that another entry beside it names in another letter case ('' when none), from the figures folder down: on Windows and
# macOS lab/Notes.json and lab/notes.json are one file, so a write there answers 409 on every system (serve.py tab_case)
function Get-TabCase($base, $rel) {
  $d = $base
  foreach ($seg in $rel.Split('/')) {
    try { $names = @([IO.Directory]::GetFileSystemEntries($d) | ForEach-Object { [IO.Path]::GetFileName($_) }) } catch { return '' }
    if (@($names | Where-Object { $_ -cne $seg -and $_ -ieq $seg }).Count) { return $seg }
    if ($names -cnotcontains $seg) { return '' }
    $d = Join-Path $d $seg
  }
  ''
}
# (reviews B10, B11) one of Home's files written whole (Write-Atomic), its missing folders made; a folder that vanished before the write (a delete's prune at that
# moment) is made again and the write tried once more; when the write fails the folders it made go again (only while empty) and the error goes on (serve.py tab_put)
function Write-TabFile($base, $rel, $bytes) {
  $segs = $rel.Split('/'); $full = $base; foreach ($s in $segs) { $full = Join-Path $full $s }
  $made = New-Object Collections.Generic.List[string]
  try {
    for ($try = 1; $try -le 2; $try++) {
      $d = $base; foreach ($s in $segs[0..($segs.Count - 2)]) { $d = Join-Path $d $s; if (-not [IO.Directory]::Exists($d)) { [void][IO.Directory]::CreateDirectory($d); $made.Add($d) } }
      try { Write-Atomic $full $bytes; return }
      catch { $e = $_.Exception; while ($e -and $e -isnot [IO.DirectoryNotFoundException]) { $e = $e.InnerException }; if (-not $e -or $try -ge 2 -or [IO.Directory]::Exists((Split-Path $full -Parent))) { throw } }
    }
  } catch { for ($i = $made.Count - 1; $i -ge 0; $i--) { try { [IO.Directory]::Delete($made[$i]) } catch { break } }; throw }
}
# (review B9) an entry the tab walk leaves out: a symbolic link, a junction or any other reparse point that leads elsewhere; a hard-linked file is a plain file and is listed (serve.py: S_ISREG)
# (item 49) NOT the ReparsePoint attribute alone: every file and folder OneDrive has synced carries it (its cloud tag, no Target), so every tab file in a
# OneDrive figures folder was left out of api/files?scope=tabs and vanished at the next reload. Python's lstat counts only name-surrogate tags (links) too.
function Test-Reparse($it) {
  if (-not ($it.Attributes -band [IO.FileAttributes]::ReparsePoint)) { return $false }
  if (@('SymbolicLink', 'Junction') -contains "$($it.LinkType)") { return $true }
  try { [bool](@($it.Target) | Where-Object { $_ } | Select-Object -First 1) } catch { $true }   # (as Get-RealPath: a OneDrive file has no Target: it is no link)
}
$dataSetRe = '^[A-Za-z0-9_\-][A-Za-z0-9_.\-]*\.csv\z'   # a data set's name (item 17), as serve.py's DATA_SET_RE
$maxBody = 2GB   # bytes: a bigger upload is refused (413) before it is read (serve.py MAX_BODY)
function New-Hex($n) { $b = New-Object byte[] $n; (New-Object Security.Cryptography.RNGCryptoServiceProvider).GetBytes($b); ([BitConverter]::ToString($b) -replace '-', '').ToLower() }
# write a temporary file and swap it in: a full disk or a crash mid-write never leaves a truncated file. The temporary file is new (CreateNew) under a
# name of its own, and a link at the name is replaced, never written through: a link put at figure.json.tmp took the figure (security round 3; serve.py write_atomic).
# [NullString]::Value, not $null: PowerShell passes $null to a string parameter as "", which Replace refuses, so every save went to the fallback, in place
# A write that fails (a full disk, a swap refused) removes its own temporary file, as serve.py's write_atomic (privacy, round 5, F9: it held the whole
# figure, in the figures folder, where a sync app uploads it)
function Write-Atomic($path, $bytes) {
  $tmp = "$path." + (New-Hex 6) + '.tmp'
  $fs = New-Object IO.FileStream($tmp, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
  try {
    try { $fs.Write($bytes, 0, $bytes.Length) } finally { $fs.Close() }
    $it = Get-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue
    if ($it -and $it.LinkType) { [IO.File]::Delete($path); $it = $null }   # the link itself, never what it leads to
    if ($it) { try { [IO.File]::Replace($tmp, $path, [NullString]::Value) } catch { [IO.File]::Copy($tmp, $path, $true); [IO.File]::Delete($tmp) } }
    else { [IO.File]::Move($tmp, $path) }
  } catch { try { if ([IO.File]::Exists($tmp)) { [IO.File]::Delete($tmp) } } catch {}; throw }
}
# a temporary file of a save that a crash or a power cut left behind (serve.py write_atomic: <name>.<8 of [a-z0-9_]>.tmp; Write-Atomic: <name>.<12 hex>.tmp):
# at start, only those names, only plain files older than a day, at the top of the figures folder, in archive\ and trash\ and in history\<name>\,
# never through a link (serve.py clean_stale_tmp; privacy, round 5, F9). $tmpPicRe (round 5, last red team, S-R6): a picture or library that Copy-Missing
# was copying into a new figures folder's assets\ when it broke off. The link check is made again right before each removal (a folder swapped for a
# junction meanwhile is not followed; serve.py opens each folder without following links where the system can, which .NET cannot here)
$tmpRe = '^[\w\-][\w.\-]*\.json\.([a-z0-9_]{8}|[0-9a-f]{12})\.tmp\z'
$tmpPicRe = '^[\w\-][\w.\-]*\.(?i:png|svg|jpe?g|gif|webp|tiff?|pdf|pptx|json)\.([a-z0-9_]{8}|[0-9a-f]{12})\.tmp\z'
function Clear-StaleTmp($base) {
  $dirs = @($base, (Join-Path $base 'archive'), (Join-Path $base 'trash'), (Join-Path $base 'assets')); $gone = 0
  try { $h = Join-Path $base 'history'; if ((Test-Path -LiteralPath $h -PathType Container) -and -not (Test-Linked $base 'history')) { $dirs += @(Get-ChildItem -LiteralPath $h -Directory -Force -ErrorAction Stop | Where-Object { -not $_.LinkType } | ForEach-Object { $_.FullName }) } } catch {}
  foreach ($d in $dirs) {
    try {
      $rel = if ($d -ne $base) { $d.Substring($base.TrimEnd('\').Length + 1) } else { '' }
      if ($rel -and (Test-Linked $base $rel)) { continue }
      if (-not (Test-Path -LiteralPath $d -PathType Container)) { continue }
      $rx = if ($rel -eq 'assets') { $tmpPicRe } else { $tmpRe }
      foreach ($f in @(Get-ChildItem -LiteralPath $d -File -Force -ErrorAction Stop)) {
        if ($f.Name -cmatch $rx -and -not $f.LinkType -and ((Get-Date) - $f.LastWriteTime).TotalSeconds -gt 86400 -and -not ($rel -and (Test-Linked $base $rel))) { try { [IO.File]::Delete($f.FullName); $gone++ } catch {} }
      }
    } catch {}
  }
  $gone
}
# this user's id of SiliCoDraw servers: 64 hex digits in %LOCALAPPDATA%\SiliCoDraw\server-id (the same file as serve.py's). A server proves with it that it is
# SiliCoDraw (Get-Proof), so a second start never opens the browser on another program that took the port at the editor's own address (security round 3)
function Get-IdFile { $b = $env:LOCALAPPDATA; if (-not $b) { $b = [Environment]::GetFolderPath('LocalApplicationData') }; if ($b) { Join-Path $b 'SiliCoDraw\server-id' } else { '' } }
function Get-ServerId($create) {
  $p = Get-IdFile; if (-not $p) { return '' }
  try { if (Test-Path -LiteralPath $p -PathType Leaf) { $v = ([IO.File]::ReadAllText($p)).Trim(); if ($v -cmatch '^[0-9a-f]{64}\z') { return $v } } } catch {}
  if (-not $create) { return '' }
  try {
    $v = New-Hex 32; $vb = [Text.Encoding]::ASCII.GetBytes($v)
    New-Item -ItemType Directory -Force (Split-Path $p -Parent) -ErrorAction Stop | Out-Null
    if (Test-Path -LiteralPath $p) { Write-Atomic $p $vb }   # there, but damaged: a new one in its place
    else { $fs = New-Object IO.FileStream($p, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write); try { $fs.Write($vb, 0, $vb.Length) } finally { $fs.Close() } }
    return $v
  } catch { return (Get-ServerId $false) }   # (another server made it just now)
}
# (item 42, D42) the record of placements (the Home tabs' trust rule) is the user's side, so it is kept beside this user's server id
# (%LOCALAPPDATA%\SiliCoDraw\placements\), one file per figures folder, never in the figures folder: a folder taken over from someone else (copied by hand, a
# shared drive) brings no placements that count as this user's. The editor still reads and writes assets/tabs__links.json; this server answers that address
# from here. The same in serve.py (folder_key, links_file, links_move_once)
$linksMoved = 'moved-from-folder'   # the mark that the one-time move was made (or found nothing to move): never again for this user
# the figures folder's key: sha256 of its real path (Get-RealPath), on Windows in lower case with backslashes (serve.py folder_key)
function Get-FolderKey($folder) {
  $p = "$folder"; try { $p = Get-RealPath $folder } catch {}
  if ([IO.Path]::DirectorySeparatorChar -eq '\') { $p = $p.Replace('/', '\').ToLowerInvariant() }
  if ($p.Length -gt 1 -and ($p.EndsWith('\') -or $p.EndsWith('/')) -and $p -notmatch '^[A-Za-z]:\\\z') { $p = $p.TrimEnd('\', '/') }
  $h = [Security.Cryptography.SHA256]::Create()
  try { ([BitConverter]::ToString($h.ComputeHash([Text.Encoding]::UTF8.GetBytes($p))) -replace '-', '').ToLower() } finally { $h.Dispose() }
}
function Get-LinksDir { $p = Get-IdFile; if ($p) { Join-Path (Split-Path $p -Parent) 'placements' } else { '' } }
$linksKeyOf = $null; $linksKey = ''
function Get-LinksFile($folder) {   # where this figures folder's record is kept ('' when nowhere: no settings folder). The key is worked out again when the folder changes
  $d = Get-LinksDir; if (-not $d) { return '' }
  if ($script:linksKeyOf -ne $folder) { $script:linksKey = Get-FolderKey $folder; $script:linksKeyOf = $folder }
  Join-Path $d ($script:linksKey + '.json')
}
function Write-Links($full, $bytes) { New-Item -ItemType Directory -Force (Split-Path $full -Parent) -ErrorAction Stop | Out-Null; Write-Atomic $full $bytes }
# the one-time move: the record an earlier SiliCoDraw kept inside the figures folder (assets\tabs__links.json) goes to the settings folder, once per user, and
# only from the folder this server was started with from its own setting (the chosen folder, else the program folder; never a -data folder, which the tests
# use). A folder chosen or copied in later never brings its own record in. Nothing in the settings folder is replaced. Returns what it did (serve.py links_move_once)
function Move-LinksOnce($folder) {
  $d = Get-LinksDir
  if (-not $d -or (Test-Path -LiteralPath (Join-Path $d $linksMoved)) -or (Test-DataGone)) { return '' }
  $src = Join-Path (Join-Path $folder 'assets') 'tabs__links.json'; $said = ''
  try {
    $dst = Get-LinksFile $folder
    if ((Test-Path -LiteralPath $src -PathType Leaf) -and -not (Test-Linked $folder $tabLinks) -and -not (Test-Path -LiteralPath $dst)) {
      Write-Links $dst ([IO.File]::ReadAllBytes($src)); [IO.File]::Delete($src); $said = 'moved'   # (moved: a copy of the folder made later carries no record)
    }
    New-Item -ItemType Directory -Force $d -ErrorAction Stop | Out-Null
    Write-Atomic (Join-Path $d $linksMoved) ([Text.Encoding]::UTF8.GetBytes("$((Get-Date).ToString('s'))`n$folder`n"))
  } catch { return "not moved ($($_.Exception.Message))" }   # (tried again at the next start)
  $said
}
# what a SiliCoDraw server answers to api/storage?nonce=...: bound to the question (nonce), to the address it was asked at (127.0.0.1 or ::1: a program on [::1]
# that passes the question on to the real server gets an answer that fails) and to its port. The same as serve.py (proof)
function Get-Proof($key, $nonce, $addr, $p) {
  $h = [Security.Cryptography.HMACSHA256]::new([Text.Encoding]::ASCII.GetBytes($key))
  ([BitConverter]::ToString($h.ComputeHash([Text.Encoding]::ASCII.GetBytes("SiliCoDraw $nonce $addr $p"))) -replace '-', '').ToLower()
}
# (item 14) the 3D viewer's sealed frame (serve.py FRAME_CSP, MOL_KEY, mol_rel: the same rules). lib/silicodraw/mol-frame.html gets this policy wherever it
# is asked for: 'unsafe-eval' only here (Mol* needs it), never in $pageCsp; sandbox allow-scripts seals it also when opened on its own. Its scripts are asked
# for by an opaque origin (Sec-Fetch-Site: cross-site), so they are served to it only at /mol-<secret>/<file>, the secret an HMAC of this user's server id
# (never the id itself; random for this run without one), with Cross-Origin-Resource-Policy: cross-origin; every other address and a wrong secret get the
# same 403 as any read from another site, so no page of another site can tell that SiliCoDraw runs here. The editor learns it from api/storage
$frameCsp = "default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'none'; img-src data:; connect-src 'none'; worker-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'; sandbox allow-scripts"
$molFiles = @('silicodraw/mol-frame.html', 'silicodraw/mol-frame.js', 'molstar/molstar.js')
# (item 73, -test only) a website build in dev/web/ (the suite's -editor dev/web/editor.html) loads the frame from dev/web/lib/, as silicodraw.com does from
# /silicodraw/lib/: the host's _headers (dev/make-site.ps1) give the frame page $frameCsp and its two scripts Access-Control-Allow-Origin: *, so a test server
# gives the same to exactly these addresses and lets the frame's cross-site reads of the two scripts through; nothing else gets that header, and a server
# started without -test answers them as any other file (serve.py WEB_MOL_JS, WEB_FRAME_PAGE)
$webMolJs = @('dev/web/lib/silicodraw/mol-frame.js', 'dev/web/lib/molstar/molstar.js')
$webFrame = 'dev/web/lib/silicodraw/mol-frame.html'
# $true when an address's path (decoded, with its leading /) is one of those two scripts, exactly, on a server started with -test
function Test-WebMolJs([string]$p, [bool]$t) { $t -and $p.StartsWith('/') -and ($webMolJs -ccontains $p.Substring(1)) }
function Get-MolKey([string]$sid) {
  if (-not $sid) { return (New-Hex 16) }
  $h = [Security.Cryptography.HMACSHA256]::new([Text.Encoding]::ASCII.GetBytes($sid))
  ([BitConverter]::ToString($h.ComputeHash([Text.Encoding]::ASCII.GetBytes('SiliCoDraw mol-frame address'))) -replace '-', '').ToLower().Substring(0, 32)
}
# the file of lib/ that an address's path (decoded, with its leading /) names at the frame's secret address, or $null (a wrong secret, another file, no key;
# compared in constant time, as serve.py's hmac.compare_digest)
# the address as the client sent it (HttpListenerRequest.RawUrl: path and query, or the whole address) names its file in a way other than the plain one:
# an encoded / \ or . (%2f %5c %2e), a backslash, a part that is empty, . or .., or a part ending in a dot or a space. One slash at the end is left to the rules below
function Test-RawBad([string]$raw) {
  $p = "$raw"; $q = $p.IndexOf('?'); if ($q -ge 0) { $p = $p.Substring(0, $q) }
  if ($p -match '^[A-Za-z][A-Za-z0-9+.\-]*://[^/]*') { $p = $p.Substring($Matches[0].Length) }
  if (-not $p.StartsWith('/')) { return $true }
  if ($p.Contains('\') -or $p -match '(?i)%2f|%5c|%2e|%00') { return $true }
  $d = $null; try { $d = [Uri]::UnescapeDataString($p.Substring(1)) } catch { return $true }
  if ($d.EndsWith('/')) { $d = $d.Substring(0, $d.Length - 1) }
  if ($d -eq '') { return $false }
  foreach ($part in $d.Split('/')) { if ($part -eq '' -or $part -eq '.' -or $part -eq '..' -or $part -match '[. ]$' -or $part.Contains('\')) { return $true } }
  return $false
}
function Get-MolRel([string]$p, [string]$key) {
  if (-not $key -or $key.Length -ne 32 -or $p -cnotmatch '^/mol-([0-9a-f]{32})/([a-z]+/[a-z\-]+\.[a-z]+)\z') { return $null }
  $k = $Matches[1]; $f = $Matches[2]
  if ($molFiles -cnotcontains $f) { return $null }
  $d = 0; for ($i = 0; $i -lt 32; $i++) { $d = $d -bor ([int][char]$k[$i] -bxor [int][char]$key[$i]) }
  if ($d -eq 0) { $f } else { $null }
}
# $true: this user's SiliCoDraw answers at that address (it knows the id), $false: another program answers there, $null: nothing listens (serve.py ours)
function Test-Ours($ip) {
  $a = [Net.IPAddress]::Parse($ip); $tc = $null
  try { $tc = New-Object Net.Sockets.TcpClient($a.AddressFamily); $tc.Connect($a, $port) } catch { return $null } finally { if ($tc) { $tc.Close() } }   # (no IPv6 here: nothing listens)
  try {
    $key = Get-ServerId $false; $nonce = New-Hex 16
    $u = if ($ip.Contains(':')) { "http://[$ip]:$port/" } else { "http://${ip}:$port/" }
    $wr = [Net.HttpWebRequest]::Create($u + "api/storage?brief=1&nonce=$nonce"); $wr.Host = "localhost:$port"; $wr.Proxy = $null; $wr.Timeout = 3000; $wr.ReadWriteTimeout = 3000   # Host: localhost, which HttpListener wants
    $resp = $wr.GetResponse(); try { $txt = (New-Object IO.StreamReader($resp.GetResponseStream())).ReadToEnd() } finally { $resp.Close() }
    $got = "$(($txt | ConvertFrom-Json).proof)"
    return [bool]($key -and $got -and ($got -ceq (Get-Proof $key $nonce $ip $port)))
  } catch { return $false }
}
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$port/")
# a program listening on 127.0.0.1 or [::1] alone at this port (not http.sys, which listens on every address) would get the browser at the editor's
# address beside this server: the port counts as taken then (security round 3)
$busy = $false
try { $busy = @([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object { $_.Port -eq $port -and [Net.IPAddress]::IsLoopback($_.Address) }).Count -gt 0 } catch {}
try { if ($busy) { throw 'taken' }; $l.Start() } catch {
  # started twice (the launcher double-clicked again): if this user's SiliCoDraw already answers there, that is fine. Any answer was taken for it, so
  # another program on the port got the browser at the editor's address: now it must prove it (Get-Proof), at both addresses
  $s4 = Test-Ours '127.0.0.1'; $s6 = Test-Ours '::1'
  if (($s4 -eq $true) -and ($s6 -ne $false)) { Write-Host "SiliCoDraw is already running at http://localhost:$port/"; Start-Sleep -Seconds 3; exit 0 }
  Write-Host "Could not start on port ${port}: another program uses it (or a SiliCoDraw from before an update: quit it with File > Quit SiliCoDraw). Close that program and try again."
  Start-Sleep -Seconds 8; exit 1
}
$serverId = Get-ServerId $true
$molKey = Get-MolKey $serverId   # (item 14; see Get-MolKey)
$rootCmp = $root; try { $rootCmp = Get-RealPath $root } catch {}; $dataCmp = $data; $dataCmpOf = $null   # the two folders as Get-Owner compares them
Write-Host "SiliCoDraw is running at http://localhost:$port/  (to stop it: File > Quit SiliCoDraw in the editor, or close this window)"
$quit = $false   # set by POST api/quit: the loop ends after that answer
# one request at a time: a tab that stops reading must not hold up the others for hours (the default minimum is 150 bytes/s)
try { $l.TimeoutManager.MinSendBytesPerSecond = 10000 } catch {}
# and a request that stops sending (its headers or its body) for 30 s is dropped, as serve.py's timeout (it held up every other request; security round 3)
try { $l.TimeoutManager.HeaderWait = [TimeSpan]::FromSeconds(30); $l.TimeoutManager.EntityBody = [TimeSpan]::FromSeconds(30) } catch {}
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript'; '.css'='text/css'; '.json'='application/json; charset=utf-8'; '.svg'='image/svg+xml; charset=utf-8'; '.png'='image/png'; '.jpg'='image/jpeg'; '.jpeg'='image/jpeg'; '.gif'='image/gif'; '.webp'='image/webp'; '.md'='text/markdown; charset=utf-8'; '.txt'='text/plain; charset=utf-8'; '.pptx'='application/vnd.openxmlformats-officedocument.presentationml.presentation'; '.pdf'='application/pdf'; '.tif'='image/tiff'; '.tiff'='image/tiff'; '.mp4'='video/mp4'; '.m4v'='video/mp4'; '.webm'='video/webm'; '.csv'='text/csv; charset=utf-8'; '.ics'='text/calendar; charset=utf-8'; '.cif'='text/plain; charset=utf-8'; '.pdb'='text/plain; charset=utf-8'; '.bcif'='application/octet-stream'; '.ico'='image/x-icon'; '.icns'='image/icns'; '.ttf'='font/ttf' }
# a figure's version is a hash of its content, sent as ETag with the figure (the same as serve.py). A save carries it back (If-Match, or ?base= from a
# page that is closing) and is refused with 409 and the file as it is now when the file changed since (another window or a tool wrote it): the editor merges instead of overwriting
$sha = [Security.Cryptography.SHA256]::Create()
function Get-ETag($bytes) { '"' + ([BitConverter]::ToString($sha.ComputeHash($bytes)) -replace '-', '').ToLower() + '"' }
# (items 11/12, phase 3) the part of a file of the figures folder's assets/ a Range header asks for (serve.py byte_range, the same rules): @(start, end),
# inclusive, at most $rangeMax long; 'bad' for one past the end, an empty one or several ranges at once (416); $null when there is no Range, or one that
# is no plain "bytes=a-b", "bytes=a-" or "bytes=-n" (ignored: the whole file)
$rangeMax = 4MB
function Get-ByteRange([string]$h, [long]$size) {
  $h = "$h".Trim()
  if ($h.Length -lt 6 -or $h.Substring(0, 6).ToLower() -ne 'bytes=') { return $null }
  $h = $h.Substring(6).Trim()
  if ($h.Contains(',')) { return 'bad' }
  if ($h -notmatch '^([0-9]{0,15})\s*-\s*([0-9]{0,15})$' -or ($Matches[1] -eq '' -and $Matches[2] -eq '')) { return $null }
  $a = $Matches[1]; $b = $Matches[2]
  if ($a -eq '') { $n = [long]$b; if ($n -eq 0 -or $size -eq 0) { return 'bad' }; $start = [Math]::Max([long]0, $size - $n); $end = $size - 1 }
  else {
    $start = [long]$a; if ($start -ge $size) { return 'bad' }
    $end = if ($b -eq '') { $size - 1 } else { [long]$b }
    if ($end -lt $start) { return $null }
    $end = [Math]::Min($end, $size - 1)
  }
  return @($start, [Math]::Min($end, $start + $rangeMax - 1))
}

# query parameters decoded as UTF-8 (HttpListener's QueryString uses the ANSI code page, which garbles names like non-ASCII names)
function Get-Q($req, $name) {
  foreach ($pair in $req.Url.Query.TrimStart('?').Split('&')) {
    $kv = $pair.Split([char[]]'=', 2)
    if ([Uri]::UnescapeDataString($kv[0].Replace('+', ' ')) -eq $name) { if ($kv.Count -gt 1) { return [Uri]::UnescapeDataString($kv[1].Replace('+', ' ')) } else { return '' } }
  }
  return $null
}
function Get-QAll($req, $name) {   # every value of a name in the query (api/delete-plan?file=a&file=b)
  foreach ($pair in $req.Url.Query.TrimStart('?').Split('&')) { $kv = $pair.Split([char[]]'=', 2); if ($kv.Count -gt 1 -and [Uri]::UnescapeDataString($kv[0].Replace('+', ' ')) -eq $name) { [Uri]::UnescapeDataString($kv[1].Replace('+', ' ')) } }
}
function Send-Raw($ctx, $json) {
  $b = [Text.Encoding]::UTF8.GetBytes($json)
  $ctx.Response.ContentType = 'application/json; charset=utf-8'
  $ctx.Response.Headers.Add('Cache-Control','no-store')
  $ctx.Response.ContentLength64 = $b.Length
  if ($ctx.Request.HttpMethod -ne 'HEAD') { $ctx.Response.OutputStream.Write($b, 0, $b.Length) }   # a HEAD probe (e.g. from a launcher) gets headers only
}
function Send-Json($ctx, $obj) {
  # an empty list must become "[]" (ConvertTo-Json gives nothing for an empty array in PowerShell 5.1)
  Send-Raw $ctx $(if ($null -eq $obj -or @($obj).Count -eq 0) { '[]' } else { ConvertTo-Json -InputObject @($obj) -Depth 4 -Compress })
}
function Get-HistoryDir($name) { Join-Path $data ('history\' + [IO.Path]::GetFileNameWithoutExtension($name)) }
$dataDirs = @('archive', 'trash', 'history', 'assets', 'exports', 'data', 'lab', 'tables', 'documents')   # data\: the data sets (item 17), CSV files the editor reads; not in $programDirs (as serve.py); lab\, tables\, documents\: Home's parts (item 36, see $tabRe)
# files of the figures folder (figures, archive/, trash/, history/, assets/, exports/) are the user's data, not the program: a picture that came in
# with a .zip or through a sync folder may be an SVG or HTML with a script, and opened as a page it would run as the editor's own origin (and
# pass the write rule). They are served sandboxed (no scripts, a unique origin), never sniffed; a PDF is left out of the sandbox (browsers
# refuse to show a PDF in one) and runs no page script anyway. <img> / <image> use is unaffected. The same headers as serve.py (USER_CSP).
$userCsp = "sandbox; default-src 'none'; img-src data: 'self'; style-src 'unsafe-inline'; font-src data:"
# the editor's own pages (the program's .html files) carry a Content-Security-Policy, the same as serve.py (PAGE_CSP): only the page's own scripts
# run (its inline scripts by their hash, worked out from the file as it is served, and lib/), so markup that a figure smuggled in can run nothing
# (no handler attribute, no javascript: link), and nothing is sent anywhere but this server and the look-up services: references (2026-11-17), 3D structures (RCSB PDB, AlphaFold DB; item 14).
# No 'unsafe-eval' (security round 4): neither the editor nor its libraries turn text into code in a browser (MathJax's and core-js's Function /
# eval calls run only in Node or old browsers), so a string that reaches eval, Function or a string setTimeout never runs. The CDN fallbacks are
# allowed by their exact files (MathJax: tex-svg.js and its TeX extensions' folder, see MJ_EXT in the editor); no fetch goes to a CDN, and the
# editor makes no frame or worker from a blob.
# (the editor opened from disk puts the same policy in itself, FILE_CSP, without the hashes and frame-ancestors: a change here goes there too)
$pageCsp = "default-src 'self'; script-src 'self' __HASHES__ https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/input/tex/extensions/ https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self' https://api.crossref.org https://api.datacite.org https://eutils.ncbi.nlm.nih.gov https://export.arxiv.org https://files.rcsb.org https://alphafold.ebi.ac.uk; frame-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"
$cspMemo = @{}
function Get-PageCsp($full, $bytes) {
  $key = "$full|$($bytes.Length)|$([IO.File]::GetLastWriteTimeUtc($full).Ticks)"
  if (-not $cspMemo.ContainsKey($key)) {
    $text = [Text.Encoding]::UTF8.GetString($bytes); if ($text.Length -and $text[0] -eq [char]0xFEFF) { $text = $text.Substring(1) }
    # each inline <script> as the browser reads it (line ends as \n): its SHA-256
    $hashes = @(foreach ($m in [regex]::Matches($text, '(?is)<script(?![^>]*\bsrc\s*=)[^>]*>(.*?)</script\s*>')) { $body = $m.Groups[1].Value.Replace("`r`n", "`n").Replace("`r", "`n"); "'sha256-" + [Convert]::ToBase64String($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($body))) + "'" })
    if ($cspMemo.Count -gt 20) { $cspMemo.Clear() }
    $cspMemo[$key] = $pageCsp.Replace('__HASHES__', ($hashes -join ' '))
  }
  $cspMemo[$key]
}
# what a page is never given, even though it lies in the program folder: anything under a name starting with a dot (.git, .silicodraw-folder),
# the private development material (dev/ except the website build dev/web/, outreach/), the updater's figure backups (updates/) and, unless
# started with -test, the test suite (tests/, release/tests/ in the source folder: its page runs the whole suite against the figures folder of
# whoever opens it; security round 4, C7); and nothing reached through a link (a symbolic link or junction could lead out of the folder:
# serve.py resolves links and refuses what lies outside)
function Test-Withheld($rel) {
  $segs = @($rel -split '[\\/]' | Where-Object { $_ })
  if (@($segs | Where-Object { $_.StartsWith('.') }).Count) { return $true }
  if ($rel -match '[^\x00-\x7f]') { return $true }   # (round 4 red team, R4) no program file has a letter outside ASCII in its path: a disk that folds case may read release\te(long s)ts as release\tests
  if (-not $test -and $segs.Count -and ($segs[0] -eq 'tests' -or ($segs.Count -gt 1 -and $segs[0] -eq 'release' -and $segs[1] -eq 'tests'))) { return $true }
  ($segs.Count -and @('dev', 'outreach', 'updates') -contains $segs[0] -and -not ($segs.Count -gt 2 -and $segs[0] -eq 'dev' -and $segs[1] -eq 'web'))
}
# a page that asks to keep the figures in another folder (File > Where figures are kept...) is confirmed by the person at this computer, in a
# window of this server that no page can answer (as serve.py's confirm_folder): code smuggled into the page could otherwise point the figures
# folder at any folder and read its files (2026-11-17). A tool (no Origin: curl, a script, an agent) is not asked, as for every write; the test
# servers of browser.ps1 / browser.sh set SILICODRAW_NO_CONFIRM, which counts only with -test, never for a server started as usual (security round 3).
# No is the default button.
function Confirm-Folder($dir) {
  if ($test -and $env:SILICODRAW_NO_CONFIRM) { return $true }
  try {
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $f = New-Object Windows.Forms.Form; $f.TopMost = $true; $f.ShowInTaskbar = $false; $f.StartPosition = 'Manual'; $f.Location = New-Object Drawing.Point(-3000, -3000); $f.Size = New-Object Drawing.Size(1, 1); $f.Show(); $f.Activate()
    $r = [Windows.Forms.MessageBox]::Show($f, "Keep your SiliCoDraw figures in this folder?`n`n$dir`n`nSay Yes only if you chose this folder yourself, just now, in SiliCoDraw (File > Where figures are kept...).", 'SiliCoDraw: where figures are kept', [Windows.Forms.MessageBoxButtons]::YesNo, [Windows.Forms.MessageBoxIcon]::Question, [Windows.Forms.MessageBoxDefaultButton]::Button2)
    $f.Close(); $f.Dispose()
    return ($r -eq [Windows.Forms.DialogResult]::Yes)
  } catch { return $false }
}
# (2026-11-20) the same for several paths of the figures folder at once (archive\, trash\, history\<name>\: a save, a move, a rename or a delete there never acts where a link leads)
function Test-LinkedAny($rels) { foreach ($r in $rels) { if ($r -and (Test-Linked $data $r)) { return $true } }; $false }
function Get-ScopeRel($scope, $f) { if ($scope -eq 'archive' -or $scope -eq 'trash') { "$scope/$f" } else { $f } }
function Get-HistoryRel($name) { 'history/' + [IO.Path]::GetFileNameWithoutExtension($name) }
function Test-Linked($base, $rel) {
  $p = $base.TrimEnd('\')
  foreach ($s in @($rel -split '[\\/]' | Where-Object { $_ })) { $p = Join-Path $p $s; try { $it = Get-Item -LiteralPath $p -Force -ErrorAction Stop; if (@('SymbolicLink', 'Junction') -contains "$($it.LinkType)") { return $true } } catch { return $false } }
  $false
}
# where a path of the address lives: a figure and its data in the figures folder, everything else with the program
# a chosen folder that cannot be reached at the moment (an unplugged drive, a sync app stopped): figures are then refused with 503, and never read from or written to anywhere else
function Test-DataGone { ($data -ne $root.TrimEnd('\')) -and -not (Test-Path -LiteralPath $data -PathType Container) }
# whose file a path (as Get-RealPath gives it) is: 'data' and where it lies in the figures folder, 'program' and where it lies in the program folder,
# or $null: not to be served (outside both, or a figure or data folder left in the program folder while the figures are kept elsewhere). By where the
# file lies, never by the address (security round 3: with the figures in SiliCoDraw\figures, figures/x.html was served as a program page and
# figures/Taxes.txt was served at all). Of two folders inside each other the inner one decides: with the figures folder the program folder (the
# default) only the figures and their folders are the user's; with the program inside the figures folder (Documents\SiliCoDraw) the program's own
# files stay the program's. As serve.py's owner
function Get-Below($p, $folder) { $f = "$folder".TrimEnd('\'); if ($p -eq $f) { return '' }; if ($p.StartsWith($f + '\', [StringComparison]::OrdinalIgnoreCase)) { return $p.Substring($f.Length + 1) }; return $null }
function Test-DataZone($rel) { ((-not $rel.Contains('\')) -and $rel.ToLowerInvariant().EndsWith('.json')) -or ($dataDirs -contains $rel.Split('\')[0]) }   # the figures at the top and their folders
function Test-DataFile($rel) { ($rel -match $nameRe) -or ($rel.Contains('\') -and ($dataDirs -contains $rel.Split('\')[0])) }   # what the figures folder serves: a figure at its top or a file in one of its folders
function Get-Owner($p) {
  $r = Get-Below $p $rootCmp; $dInR = Get-Below $dataCmp $rootCmp
  if ($null -ne $dInR -and $dInR -eq '') { if ($null -eq $r) { return @($null, $null) }; if (Test-DataZone $r) { return @('data', $r) }; return @('program', $r) }
  $d = Get-Below $p $dataCmp
  if ($null -ne $d -and ($null -eq $r -or $null -ne $dInR)) { return @('data', $d) }
  if ($null -ne $r -and -not (Test-DataZone $r)) { return @('program', $r) }
  return @($null, $null)
}
function Get-Home($path) { if ($path -match $nameRe -or $dataDirs -contains ($path -split '/')[0]) { $data } else { $root } }
# the folders of sync apps found on this computer. Dropbox says where it is in its info.json
function Get-CloudFolders {
  $found = New-Object Collections.ArrayList; $me = [Environment]::GetFolderPath('UserProfile')
  $add = { param($name, $p) if ($p -and (Test-Path -LiteralPath $p -PathType Container)) { $full = (Resolve-Path -LiteralPath $p).ProviderPath.TrimEnd('\'); if (-not (@($found | Where-Object { $_.path -eq $full }).Count)) { [void]$found.Add([ordered]@{ name = $name; path = $full }) } } }
  foreach ($info in @((Join-Path "$env:APPDATA" 'Dropbox\info.json'), (Join-Path "$env:LOCALAPPDATA" 'Dropbox\info.json'))) {
    try { if (Test-Path -LiteralPath $info) { $j = [IO.File]::ReadAllText($info) | ConvertFrom-Json; foreach ($acc in $j.PSObject.Properties) { & $add 'Dropbox' $acc.Value.path } } } catch {}
  }
  & $add 'iCloud Drive' (Join-Path $me 'iCloudDrive')
  foreach ($v in @($env:OneDrive, $env:OneDriveConsumer, $env:OneDriveCommercial)) { & $add 'OneDrive' $v }
  foreach ($d in @(Get-ChildItem -LiteralPath $me -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -like 'OneDrive*' })) { & $add 'OneDrive' $d.FullName }
  foreach ($d in @(Get-ChildItem -LiteralPath $me -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -like 'Dropbox*' })) { & $add 'Dropbox' $d.FullName }
  foreach ($rel in @('Google Drive\My Drive', 'Google Drive', 'GoogleDrive')) { & $add 'Google Drive' (Join-Path $me $rel) }
  foreach ($c in @(Get-PSDrive -PSProvider FileSystem -ErrorAction SilentlyContinue)) { if ($c.Root -notlike 'C:*') { & $add 'Google Drive' (Join-Path $c.Root 'My Drive') } }
  foreach ($rel in @('Box', 'Box Sync')) { & $add 'Box' (Join-Path $me $rel) }
  $found.ToArray()
}
# copies the figures to a new folder without replacing anything there: the number copied, and the names that differ there
function Copy-Missing($src, $dst) {
  $copied = 0; $differ = @(); $skipped = @()
  $roots = @(Get-ChildItem -LiteralPath $src -Filter *.json -File -ErrorAction Stop)
  $items = @($roots | Where-Object { $_.Name -match $nameRe }); $skipped = @($roots | Where-Object { $_.Name -notmatch $nameRe } | ForEach-Object { $_.Name })
  foreach ($d in @('archive', 'trash', 'history', 'assets', 'data', 'lab', 'tables', 'documents')) { $p = Join-Path $src $d; if (Test-Path -LiteralPath $p) { $items += @(Get-ChildItem -LiteralPath $p -File -Recurse -ErrorAction Stop) } }
  foreach ($it in $items) {
    $rel = $it.FullName.Substring($src.TrimEnd('\').Length + 1); $b = Join-Path $dst $rel
    if (Test-Path -LiteralPath $b) { if ((Get-ETag ([IO.File]::ReadAllBytes($it.FullName))) -ne (Get-ETag ([IO.File]::ReadAllBytes($b)))) { $differ += $rel.Replace('\', '/') }; continue }
    New-Item -ItemType Directory -Force (Split-Path $b -Parent) -ErrorAction Stop | Out-Null; $tmpB = "$b." + (New-Hex 6) + '.tmp'; try { [IO.File]::Copy($it.FullName, $tmpB, $false); [IO.File]::Move($tmpB, $b) } catch { if (Test-Path -LiteralPath $tmpB) { [IO.File]::Delete($tmpB) }; throw }; $copied++   # (a failure refuses the switch; it was counted as copied. A temporary name: no half figure, which a second try would count as already there; a new file of its own, never one or a link put at <name>.tmp: security round 3)
  }
  @{ copied = $copied; differ = @($differ); skipped = @($skipped) }
}
# a folder's whole content, one by one: a link inside it is removed itself, never what it leads to (Remove-Item -Recurse in PowerShell 5.1 went into a
# junction and deleted the files where it leads; security round 3). As serve.py's shutil.rmtree
function Remove-Tree($dir) {
  foreach ($it in @(Get-ChildItem -LiteralPath $dir -Force)) {
    if ($it.LinkType) { if ($it.PSIsContainer) { [IO.Directory]::Delete($it.FullName) } else { [IO.File]::Delete($it.FullName) } }
    elseif ($it.PSIsContainer) { Remove-Tree $it.FullName }
    else { [IO.File]::Delete($it.FullName) }
  }
  [IO.Directory]::Delete($dir)
}
# "Delete for good" (privacy, round 5, F6; my answer 2026-11-25): what goes with the figures trash\<names> besides them and their history.
# The same rules as serve.py (leftovers, remove_leftovers): the pictures and videos in assets\ that only they name (in their file or their history
# snapshots, when that history goes with them), checked against every other figure (active, archive, trash), every history snapshot that stays, the
# .json files in assets\ (my-icons.json) and exports\; and their exports, the files in exports\ named after them (name.ext or name-....ext, unless another
# figure's longer name owns it, or an active or archived figure has the same name). Texts are searched for each picture's file name with JSON's \uXXXX
# escapes undone, so a file that is no valid JSON still keeps every picture it mentions. When in doubt a file stays: a text that cannot be read whole
# as UTF-8, or a folder that cannot be listed, keeps every picture and export (doubt says why). No link or junction is followed for a removal.
# (2026-12-03, found by smoke.ps1 on Windows) names in the order serve.py's sorted() gives: by character code, letter case counting (Ordinal). Sort-Object
# sorts by culture and ignores '-', so x-del.png came before x-del-slide-2.pdf. Takes the pipeline; -by Name sorts files by their Name
function Sort-Ordinal([string]$by = '') {
  $all = @($input); $keys = New-Object string[] $all.Count
  for ($i = 0; $i -lt $all.Count; $i++) { $keys[$i] = $(if ($by) { [string]$all[$i].$by } else { [string]$all[$i] }) }
  [Array]::Sort([Array]$keys, [Array]$all, [Collections.IComparer][StringComparer]::Ordinal)
  $all
}
$assetRefRe = 'assets(?:/|\\/)([\w.\-]+)'
$keepAssets = @('my-icons.json', 'icon-packs.json')
$utf8Strict = New-Object Text.UTF8Encoding($false, $true)
function Read-TextStrict($path) {
  try { $t = $utf8Strict.GetString([IO.File]::ReadAllBytes($path)); if ($t.StartsWith([string][char]0xFEFF)) { $t = $t.Substring(1) }; return $t } catch { return $null }
}
function Get-Decoded([string]$text) {
  if (-not $text.Contains('\')) { return $text }
  [regex]::Replace($text, '\\(\\|u([0-9a-fA-F]{4}))', { param($m) if ($m.Groups[1].Value -eq '\') { '\\' } else { [string][char][Convert]::ToInt32($m.Groups[2].Value, 16) } })
}
function Get-JsonNames($dir, $plan) {
  # the .json files of a folder by name, @() when it does not exist, $null (and a doubt) when it cannot be listed
  if (-not (Test-Path -LiteralPath $dir -PathType Container)) { return ,@() }
  try { return ,@([IO.Directory]::GetFiles($dir) | Where-Object { $_.ToLowerInvariant().EndsWith('.json') } | ForEach-Object { [IO.Path]::GetFileName($_) } | Sort-Ordinal) }   # (Sort-Ordinal: as serve.py's sorted)
  catch { $plan.doubt += ($dir.Substring($data.Length).TrimStart('\', '/').Replace('\', '/') + '/ cannot be listed'); return $null }
}
function Get-Leftovers($names) {
  $plan = @{ assets = @(); exports = @(); doubt = @() }
  $targets = @($names)
  $active = Get-JsonNames $data $plan; $archive = Get-JsonNames (Join-Path $data 'archive') $plan; $trash = Get-JsonNames (Join-Path $data 'trash') $plan
  if ($null -eq $active -or $null -eq $archive -or $null -eq $trash) { return $plan }
  $goingHist = @($targets | Where-Object { $active -notcontains $_ -and $archive -notcontains $_ } | ForEach-Object { [IO.Path]::GetFileNameWithoutExtension($_) })
  $mine = New-Object Collections.Generic.List[string]; $others = New-Object Collections.Generic.List[string]
  foreach ($n in $targets) { $mine.Add((Join-Path (Join-Path $data 'trash') $n)) }
  foreach ($n in $active) { $others.Add((Join-Path $data $n)) }
  foreach ($n in $archive) { $others.Add((Join-Path (Join-Path $data 'archive') $n)) }
  foreach ($n in $trash) { if ($targets -notcontains $n) { $others.Add((Join-Path (Join-Path $data 'trash') $n)) } }
  $hroot = Join-Path $data 'history'; $hdirs = @()
  if (Test-Path -LiteralPath $hroot -PathType Container) { try { $hdirs = @([IO.Directory]::GetDirectories($hroot) | ForEach-Object { [IO.Path]::GetFileName($_) } | Sort-Ordinal) } catch { $plan.doubt += 'history/ cannot be listed'; return $plan } }
  foreach ($d in $hdirs) {
    $snaps = Get-JsonNames (Join-Path $hroot $d) $plan; if ($null -eq $snaps) { return $plan }
    foreach ($f in $snaps) { $p = Join-Path (Join-Path $hroot $d) $f; if ($goingHist -contains $d) { $mine.Add($p) } else { $others.Add($p) } }
  }
  foreach ($sub in @('assets', 'exports')) { $lst = Get-JsonNames (Join-Path $data $sub) $plan; if ($null -eq $lst) { return $plan }; foreach ($f in $lst) { $others.Add((Join-Path (Join-Path $data $sub) $f)) } }
  # (item 36) the text files of Home's parts: a document names its pictures in assets\ (assets/doc-...png), so they keep them too (serve.py leftovers)
  $tdoubt = New-Object Collections.Generic.List[string]
  $tw = Get-TabWalk $tdoubt
  foreach ($e in $tw) { if ((Test-TabFile $e[0]) -eq 'tab' -and ($e[0].EndsWith('.json') -or $e[0].EndsWith('.txt'))) { $others.Add($e[1].FullName) } }
  if ($tdoubt.Count) { $plan.doubt += @($tdoubt); return $plan }
  # the pictures they name
  $cand = New-Object Collections.Generic.HashSet[string]
  foreach ($p in $mine) { $t = Read-TextStrict $p; if ($null -eq $t) { continue }; foreach ($t2 in @($t, (Get-Decoded $t))) { foreach ($m in [regex]::Matches($t2, $assetRefRe, 'IgnoreCase')) { [void]$cand.Add($m.Groups[1].Value) } } }
  $adir = Join-Path $data 'assets'
  $left = @($cand | Where-Object { -not $_.StartsWith('.') -and $keepAssets -notcontains $_.ToLowerInvariant() -and ("assets/$_" -match $fileRe) -and (Test-Path -LiteralPath (Join-Path $adir $_) -PathType Leaf) -and -not (Test-Linked $data "assets/$_") })
  foreach ($p in $others) {
    if (-not $left.Count) { break }
    $t = Read-TextStrict $p
    if ($null -eq $t) { $plan.doubt += ($p.Substring($data.Length).TrimStart('\', '/').Replace('\', '/') + ' cannot be read'); return $plan }
    $low = (Get-Decoded $t).ToLowerInvariant()
    $left = @($left | Where-Object { -not $low.Contains($_.ToLowerInvariant()) })
  }
  $plan.assets = @($left | Sort-Ordinal | ForEach-Object { ,@($_, (Get-Item -LiteralPath (Join-Path $adir $_)).Length) })
  # their exports, by name
  $edir = Join-Path $data 'exports'; $exps = @()
  if (Test-Path -LiteralPath $edir -PathType Container) { try { $exps = @([IO.Directory]::GetFiles($edir) | ForEach-Object { [IO.Path]::GetFileName($_) } | Sort-Ordinal) } catch { $plan.doubt += 'exports/ cannot be listed'; $plan.assets = @(); return $plan } }
  $bases = @{}; foreach ($n in @($active) + @($archive) + @($trash)) { $bases[[IO.Path]::GetFileNameWithoutExtension($n).ToLowerInvariant()] = $n }
  $held = @(@($active) + @($archive) | ForEach-Object { [IO.Path]::GetFileNameWithoutExtension($_).ToLowerInvariant() })
  foreach ($e in $exps) {
    $el = $e.ToLowerInvariant(); $own = $null
    foreach ($b in $bases.Keys) { if (($el.StartsWith($b + '.') -or $el.StartsWith($b + '-')) -and ($null -eq $own -or $b.Length -gt $own.Length)) { $own = $b } }
    if ($null -eq $own -or $targets -notcontains $bases[$own] -or $held -contains $own -or $el.EndsWith('.json')) { continue }
    if (("exports/$e" -match $fileRe) -and -not (Test-Linked $data "exports/$e")) { $plan.exports += ,@($e, (Get-Item -LiteralPath (Join-Path $edir $e)).Length) }
  }
  $plan
}
function Remove-Leftovers($plan) {
  $done = @{ assets = 0; exports = 0; bytes = 0 }
  foreach ($sub in @('assets', 'exports')) {
    foreach ($it in @($plan[$sub])) {
      $p = Join-Path (Join-Path $data $sub) $it[0]
      if ((Test-Linked $data "$sub/$($it[0])") -or -not (Test-Path -LiteralPath $p -PathType Leaf)) { continue }
      try { [IO.File]::Delete($p); $done[$sub]++; $done.bytes += [long]$it[1] } catch {}
    }
  }
  $done
}
function ConvertTo-PlanJson($plan, $done) {
  # by hand: ConvertTo-Json in PowerShell 5.1 flattens a list of one pair and writes an empty list as nothing (serve.py's json.dumps gives the same shape)
  $q = { param($s) ConvertTo-Json -InputObject ([string]$s) -Compress }
  $pairs = { param($l) '[' + ((@($l) | ForEach-Object { '[' + (& $q $_[0]) + ', ' + [long]$_[1] + ']' }) -join ', ') + ']' }
  $doubt = '[' + ((@($plan.doubt) | ForEach-Object { & $q $_ }) -join ', ') + ']'
  if ($done) { return '{"assets": ' + $done.assets + ', "exports": ' + $done.exports + ', "bytes": ' + $done.bytes + ', "doubt": ' + $doubt + '}' }
  '{"assets": ' + (& $pairs $plan.assets) + ', "exports": ' + (& $pairs $plan.exports) + ', "doubt": ' + $doubt + '}'
}
# (item 36) every file of Test-TabFile's rule in the figures folder, as @(rel, full), sorted by rel (ordinal): lab\, tables\ and documents\ to 3 folders deep,
# the files directly in data\ and assets\. Never through a link or junction; a folder that cannot be listed (not one that is not there) is named in $doubt.
# The same as serve.py's tab_walk
function Add-TabFiles($rel, $deep, $out, $doubt) {
  if (Test-Linked $data $rel) { return }
  $dir = Join-Path $data $rel.Replace('/', '\')
  if (-not (Test-Path -LiteralPath $dir -PathType Container)) { return }
  try { $items = @(Get-ChildItem -LiteralPath $dir -Force -ErrorAction Stop) } catch { if ($null -ne $doubt) { $doubt.Add("$rel/ cannot be listed") }; return }
  foreach ($it in $items) {
    $r = "$rel/$($it.Name)"
    if ($it.PSIsContainer) { if ($deep -lt 3 -and -not (Test-Reparse $it) -and -not (Test-Linked $data $r)) { Add-TabFiles $r ($deep + 1) $out $doubt } }
    elseif (-not (Test-Reparse $it) -and (Test-TabFile $r) -and -not (Test-Linked $data $r)) { $out.Add(@($r, $it)) }   # (not LinkType: a hard-linked file says HardLink there)
  }
}
function Get-TabWalk($doubt) {
  $out = New-Object Collections.Generic.List[object]
  foreach ($d in @('lab', 'tables', 'documents')) { Add-TabFiles $d 1 $out $doubt }
  foreach ($d in @('data', 'assets')) { Add-TabFiles $d 3 $out $doubt }
  $out.Sort([Comparison[object]]{ param($x, $y) [string]::CompareOrdinal([string]$x[0], [string]$y[0]) })   # (by code point, as Python sorts; not by culture)
  ,$out.ToArray()   # (the comma: one pair alone stays a list of one pair; callers take it whole, $w = Get-TabWalk, then foreach)
}
# after a delete: the folders it leaves empty below the second level (lab\trash\<id>\, lab\notebook\2026\), never one through a link (serve.py tab_prune)
function Remove-TabEmpty($rel) {
  $segs = $rel.Split('/')
  for ($k = $segs.Count - 1; $k -gt 2; $k--) {
    $sub = ($segs[0..($k - 1)] -join '/')
    if (Test-Linked $data $sub) { return }
    try { [IO.Directory]::Delete((Join-Path $data $sub.Replace('/', '\'))) } catch { return }
  }
}
# (item 109) the figures in folder $dir, sorted by name as serve.py sorts (Sort-Ordinal): the files whose name $nameRe takes, so every name api/files lists
# opens (a Dropbox conflict copy, "fig (Ann's conflicted copy 2026-12-10).json", was listed and answered 404). $ok = $false: the other .json files there,
# no name starting with a dot (macOS's ._fig.json), which Home names in a note (api/files?scope=unopenable). $nameRe itself is not widened. serve.py figure_names
function Get-FigureFiles($dir, $ok = $true) {
  if (-not (Test-Path -LiteralPath $dir -PathType Container)) { return @() }
  @(Get-ChildItem -LiteralPath $dir -Filter *.json -File | Where-Object { (($_.Name -match $nameRe) -eq $ok) -and -not $_.Name.StartsWith('.') -and $_.Name -match '\.json\z' } | Sort-Ordinal Name)
}
function Get-Entries($files) {
  @($files | Where-Object { $_ } | ForEach-Object { [ordered]@{ name = $_.Name; size = $_.Length; modified = $_.LastWriteTime.ToString('yyyy-MM-dd HH:mm') } })
}

# (item 40, test servers only) one JSON line per request as it arrived, before anything is answered: the method, the request target as sent (path and
# query), the Referer and the Sec-Fetch-* headers; the website build's suite reads it (browser.ps1 / browser.sh). Only with -test and -requestLog: a
# server of a user never writes it. serve.py log_request_line writes the same fields
$reqLog = if ($test -and $requestLog) { [IO.Path]::GetFullPath($requestLog) } else { '' }
function Write-RequestLog($req) {
  if (-not $reqLog) { return }
  $h = { param($n) "$($req.Headers[$n])" }
  $rec = [ordered]@{ dest = (& $h 'Sec-Fetch-Dest'); m = $req.HttpMethod; mode = (& $h 'Sec-Fetch-Mode'); p = $req.RawUrl; ref = (& $h 'Referer'); site = (& $h 'Sec-Fetch-Site') }
  try { [IO.File]::AppendAllText($reqLog, (ConvertTo-Json $rec -Compress) + "`n", (New-Object Text.UTF8Encoding $false)) } catch {}
}
if (-not (Test-DataGone)) { [void](Clear-StaleTmp $data) }   # (see Clear-StaleTmp; here, once every function it uses is defined)
if (-not $dataFixed) {   # (item 42) the record of placements leaves the figures folder, once (see Move-LinksOnce)
  $mv = Move-LinksOnce $data
  if ($mv -eq 'moved') { Write-Host "The record of where the Home tabs placed things in your figures moved from the figures folder to $(Get-LinksDir)" }
  elseif ($mv) { Write-Host "The record of where the Home tabs placed things in your figures stays in the figures folder for now, $mv; it is tried again at the next start" }
}
while ($l.IsListening) {
  $ctx = $l.GetContext()
  try {
    $req = $ctx.Request
    Write-RequestLog $req   # (-test -requestLog only)
    # (privacy, round 5) on every answer: no other site's page may use one as its picture, script, style or frame (CORP; an existence test by load or
    # error, N2), no type is guessed (N2), and a link or library fetched from the editor carries no Referer to another site (N5; same-origin, not
    # no-referrer: a browser may then send "Origin: null" with the editor's own saves, which the write check refuses). serve.py EVERY_HEADERS
    $ctx.Response.Headers.Add('X-Content-Type-Options', 'nosniff'); $ctx.Response.Headers.Add('Cross-Origin-Resource-Policy', 'same-origin'); $ctx.Response.Headers.Add('Referrer-Policy', 'same-origin')
    $ctx.Response.Headers.Add('Cross-Origin-Opener-Policy', 'same-origin')   # (round 5, S-R4) another site that opened the editor keeps no handle on its window (serve.py EVERY_HEADERS)
    # this computer only: http.sys may listen on every address and pick this server by the Host it is sent (security round 3; serve.py _peer_ok)
    $ra = $null; try { $ra = $req.RemoteEndPoint.Address; if ($ra.IsIPv4MappedToIPv6) { $ra = $ra.MapToIPv4() } } catch {}
    if (-not $ra -or -not [Net.IPAddress]::IsLoopback($ra)) { $ctx.Response.StatusCode = 403; $ctx.Response.Close(); continue }
    # a GET from another site's page (Sec-Fetch-Site cross-site, or same-site: another port of this computer) is refused, with the same 403 for every
    # address, so no page can test whether a figure, a picture or an export exists (that something listens on the port it can still tell, not what); opening the editor itself in a tab
    # (a link from another site) stays, and so does every request without the header (a tool, an address typed, a bookmark). serve.py _cross_site
    $sfs = "$($req.Headers['Sec-Fetch-Site'])".Trim().ToLower(); $sfm = "$($req.Headers['Sec-Fetch-Mode'])".Trim().ToLower(); $sfd = "$($req.Headers['Sec-Fetch-Dest'])".Trim().ToLower()
    $molRel = Get-MolRel ([Uri]::UnescapeDataString($req.Url.AbsolutePath)) $molKey   # (item 14) the 3D frame's files at their secret address (see Get-MolRel)
    if (@('GET', 'HEAD') -contains $req.HttpMethod -and @('cross-site', 'same-site') -contains $sfs -and -not $molRel -and -not (Test-WebMolJs ([Uri]::UnescapeDataString($req.Url.AbsolutePath)) $test) -and -not ($sfm -eq 'navigate' -and @('document', '') -contains $sfd -and @('/', '/figure-editor.html') -ccontains [Uri]::UnescapeDataString($req.Url.AbsolutePath))) {
      $ctx.Response.StatusCode = 403; $fb = [Text.Encoding]::UTF8.GetBytes('forbidden: not from another site'); $ctx.Response.ContentType = 'text/plain; charset=utf-8'; $ctx.Response.ContentLength64 = $fb.Length
      if ($req.HttpMethod -ne 'HEAD') { $ctx.Response.OutputStream.Write($fb, 0, $fb.Length) }; $ctx.Response.Close(); continue
    }
    # (review B1, -test only) a website build's folder answers as silicodraw.com's does (dev/make-site.ps1 _redirects: /silicodraw/ -> editor.html, 301, the
    # query kept), so the suite can prove that the worker never sends a folder address's query on (serve.py the same)
    if ($test -and $req.HttpMethod -eq 'GET' -and @('/dev/web', '/dev/web/') -ccontains $req.Url.AbsolutePath -and (Test-Path -LiteralPath (Join-Path $root 'dev/web/editor.html') -PathType Leaf)) {
      $ctx.Response.StatusCode = 301; $ctx.Response.Headers.Add('Location', '/dev/web/editor.html' + $req.Url.Query); $ctx.Response.Headers.Add('Cache-Control', 'no-store'); $ctx.Response.ContentLength64 = 0; $ctx.Response.Close(); continue
    }
    # (2026-12-03, found by smoke.ps1 on Windows) http.sys and .NET's Uri tidy the address before this script sees it: /lab/../x.json and /lab/%2e%2e/x.json arrive as
    # /x.json, /lab%5cx.json as /lab/x.json, assets//e.svg, assets/e.svg. and assets/e.svg%20 as assets/e.svg. So the address AS IT WAS SENT is judged first (Test-RawBad),
    # by the rule the tidied path is judged by below (serve.py reads the raw path and needs no second look)
    if (Test-RawBad $req.RawUrl) { $ctx.Response.StatusCode = 404; $ctx.Response.Close(); continue }
    $path = [Uri]::UnescapeDataString($req.Url.AbsolutePath.TrimStart('/'))
    if ($path -eq '') { $path = 'figure-editor.html' }
    # a path that names a file in any but the plain way is refused (as serve.py bad_path): a backslash, a part that is empty, . or .. (also sent as %2f, %2e),
    # a part ending in a dot or a space (2026-11-20: Windows drops them, so assets/my-icons.json. read the icon library under another name), a ~ (a short
    # name: UPDATE~1, HISTOR~1 passed Test-Withheld and the figures folder's checks), a : (a stream, assets::$INDEX_ALLOCATION), a control character, a first part
    # with a letter outside ASCII before a / (no folder of the program or of the figures has one, and NTFS may read a look-alike as assets) (security round 3)
    if ($path.Contains('\') -or $path -match '[\x00-\x1f]' -or ($path.Contains('/') -and $path.Split('/')[0] -match '[^\x00-\x7f]') -or @($path.Split('/') | Where-Object { $_ -eq '' -or $_ -eq '.' -or $_ -eq '..' -or $_ -match '[. ]$' -or $_.Contains('~') -or $_.Contains(':') }).Count) { $ctx.Response.StatusCode = 404; $ctx.Response.Close(); continue }
    if ($path -cmatch '[^\x00-\x7f]' -and (Get-NameFold $path) -ceq $tabLinks) { $ctx.Response.StatusCode = 404; $ctx.Response.Close(); continue }   # (bug round 11) a look-alike of the record of placements (assets/tabs__link + a long s + .json): a disk that folds case by Unicode rules may take it for the figures folder's old record (serve.py bad_path)
    if ($molRel) { $path = 'lib/' + $molRel }   # (item 14) the files of lib/ (see Get-MolRel)
    $scopeQ = Get-Q $req 'scope'
    if (Test-TabSemi $req.RawUrl $path $scopeQ) { $ctx.Response.StatusCode = 404; $ctx.Response.Close(); continue }   # (review B8, see Test-TabSemi)
    $isData = ($path -match $nameRe) -or ($dataDirs -contains ($path -split '/')[0]) -or (@('api/move', 'api/delete', 'api/delete-plan', 'api/rename', 'api/history') -contains $path) -or ($path -eq 'api/files' -and $scopeQ -ne 'examples')
    $homeDir = Get-Home $path
    $full = [IO.Path]::GetFullPath((Join-Path $homeDir $path))
    # whose file it is, by where it lies (see Get-Owner): only a figure at its top or a file in its folders is served from the figures folder, and every file
    # there gets the figures folder's headers, whatever the address (a figures folder inside the program folder, x\: x/assets/... is a program address)
    if ($dataCmpOf -ne $data) { $dataCmp = $data; try { $dataCmp = Get-RealPath $data } catch {}; $dataCmpOf = $data }   # (worked out again when the folder changes)
    $hd = $homeDir.TrimEnd('\'); $fullCmp = $null
    if ($full.StartsWith($hd + '\', [StringComparison]::OrdinalIgnoreCase)) { $fullCmp = $(if ($homeDir -eq $data) { $dataCmp } else { $rootCmp }).TrimEnd('\') + $full.Substring($hd.Length) }
    $own, $ownRel = $(if ($fullCmp) { Get-Owner $fullCmp } else { @($null, $null) })
    $mine = ($path -match $nameRe) -or ($dataDirs -contains ($path -split '/')[0])   # an address of the figures folder
    # writes are accepted from the editor's own page and from local tools, never from another web page (the same rule as serve.py):
    # a browser names the page that sends a request in Origin, and it must be this server's exact address: http, a local name and
    # this port (a page on another port of this computer, such as a dev server or another app, is another site's page, though the
    # browser calls it "same-site"); Sec-Fetch-Site, when sent, must say same-origin. A request with neither header comes from a tool
    # (curl, a script, an agent, the tests) and is accepted as before. The Host check (a name other than this computer's) is HttpListener's own: 400
    $origin = $req.Headers['Origin']; $site = $req.Headers['Sec-Fetch-Site']; $hostH = "$($req.Headers['Host'])"
    $ownHost = $hostH -match ('^(localhost|127\.0\.0\.1|\[::1\])' + $(if ($port -eq 80) { '(:80)?' } else { ":$port" }) + '$')
    $foreign = ($site -and @('same-origin', 'none') -notcontains $site) -or ($origin -and -not ($ownHost -and $origin -eq ('http://' + $hostH)))
    if (@('GET', 'HEAD', 'POST') -notcontains $req.HttpMethod) { $ctx.Response.StatusCode = 405; $ctx.Response.Close(); continue }   # PUT, DELETE, OPTIONS...: nothing is changed in any other way
    if ($req.HttpMethod -eq 'POST' -and $foreign) { $ctx.Response.StatusCode = 403; $ctx.Response.Close(); continue }

    if ($req.HttpMethod -eq 'POST' -and $path -eq 'api/quit') {
      # File > Quit SiliCoDraw: the editor saved first; answered, then the server stops (never on its own: no idle timeout)
      $quit = $true; $ctx.Response.StatusCode = 204; $ctx.Response.Close(); break
    }
    if ($isData -and (Test-DataGone)) { $ctx.Response.StatusCode = 503; $ctx.Response.Close(); continue }   # (after the origin check, as in serve.py)

    if ($path -eq $tabLinks) {
      # (item 42) the record of placements (-eq: any letter case): this user's, in the settings folder (see Get-LinksFile), never the figures folder's own file. As serve.py
      if ($req.HttpMethod -eq 'POST') {
        if ($bv = Get-BodyVerdict $req.Headers['Content-Length'] $tabMax) { $ctx.Response.StatusCode = $bv }   # (as Home's files)
        elseif ($req.ContentLength64 -eq 0) { $ctx.Response.StatusCode = 400 }   # an empty body would wipe the record
        else {
          $ms = New-Object IO.MemoryStream; $req.InputStream.CopyTo($ms); $lf = Get-LinksFile $data
          if ($ms.Length -lt $req.ContentLength64) { $ctx.Response.StatusCode = 400 }   # the upload broke off: the record stays as it was
          elseif (-not $lf) { $ctx.Response.StatusCode = 503 }   # no settings folder for this user here
          else { Write-Links $lf $ms.ToArray(); $ctx.Response.StatusCode = 204 }
        }
      } else {
        $lf = Get-LinksFile $data; $lb = $null
        if ($lf -and (Test-Path -LiteralPath $lf -PathType Leaf)) { try { $lb = [IO.File]::ReadAllBytes($lf) } catch {} }
        if ($null -eq $lb) { $ctx.Response.StatusCode = 404 }   # none yet (a folder never placed into on this computer): as a file that is not there
        else {
          $ctx.Response.ContentType = $types['.json']; $ctx.Response.Headers.Add('Cache-Control', 'no-store'); $ctx.Response.Headers.Add('Content-Security-Policy', $userCsp)
          $ctx.Response.ContentLength64 = $lb.Length; if ($req.HttpMethod -ne 'HEAD') { $ctx.Response.OutputStream.Write($lb, 0, $lb.Length) }
        }
      }
    } elseif ($path -eq 'api/files' -and (Get-Q $req 'scope') -eq 'data') {
      # the data sets (item 17): data\*.csv, never listed through a link that leads elsewhere
      $dir = Join-Path $data 'data'
      $list = if ((Test-Path -LiteralPath $dir -PathType Container) -and -not (Test-Linked $data 'data/x.csv')) { @(Get-ChildItem -LiteralPath $dir -Filter *.csv -File | Where-Object { $_.Name -match $dataSetRe } | Sort-Ordinal Name) } else { @() }   # (by name as serve.py sorts: Sort-Ordinal)
      Send-Json $ctx (Get-Entries $list)
    } elseif ($path -eq 'api/files' -and (Get-Q $req 'scope') -eq 'tabs') {
      # (item 36) Home's files (see Test-TabFile), each named by its path: lab/notebook/2026/2026-11-27.json (serve.py)
      $tw = Get-TabWalk $null
      Send-Json $ctx @(foreach ($e in $tw) { [ordered]@{ name = $e[0]; size = $e[1].Length; modified = $e[1].LastWriteTime.ToString('yyyy-MM-dd HH:mm') } })
    } elseif ($path -eq 'api/files' -and (Get-Q $req 'scope') -eq 'unopenable') {
      # (item 109) the .json files of the figures folder, archive\ and trash\ that no list shows (see Get-FigureFiles), each with where it is: '', archive or trash
      Send-Json $ctx @(foreach ($sc in @('', 'archive', 'trash')) { foreach ($e in (Get-Entries (Get-FigureFiles $(if ($sc) { Join-Path $data $sc } else { $data }) $false))) { $e['where'] = $sc; $e } })
    } elseif ($path -eq 'api/files') {
      # ?scope=active (root, default) | archive | trash | examples | data (above) | unopenable (above)
      $scope = (Get-Q $req 'scope')
      $dir = if ($scope -eq 'examples') { Join-Path $root 'examples' } elseif ($scope -eq 'archive' -or $scope -eq 'trash') { Join-Path $data $scope } else { $data }
      Send-Json $ctx (Get-Entries (Get-FigureFiles $dir))   # (by name as serve.py sorts: Sort-Ordinal, in Get-FigureFiles)
    } elseif ($path -eq 'api/storage' -and $req.HttpMethod -ne 'POST') {
      $opts = @(); if ($null -eq (Get-Q $req 'brief')) { $opts = @(Get-CloudFolders) }   # brief: no looking around the computer's drives (this server answers one request at a time, and a dead network drive can take long)
      $ans = [ordered]@{ dir = $data; isDefault = ($data -eq $root.TrimEnd('\')); missing = $(if (Test-DataGone) { $data } else { '' }); canChange = (-not $dataFixed); program = $root; options = $opts; mol = "mol-$molKey"; tabFiles = 1 }   # mol: the 3D frame's folder (see Get-MolKey); tabFiles: Home's files at their own paths ($tabRe; the version of that rule)
      $nonce = "$(Get-Q $req 'nonce')"
      if ($serverId -and $nonce -cmatch '^[0-9a-f]{16,64}\z') {   # a second start asks whether this is SiliCoDraw (see Get-Proof)
        $la = $req.LocalEndPoint.Address; if ($la.IsIPv4MappedToIPv6) { $la = $la.MapToIPv4() }
        $ans['proof'] = Get-Proof $serverId $nonce $la.ToString() $port
      }
      Send-Raw $ctx (ConvertTo-Json -InputObject $ans -Depth 4 -Compress)
    } elseif ($req.HttpMethod -eq 'POST' -and $path -eq 'api/storage') {
      # ?dir=<folder> (empty: back to this folder) &copy=1: the figures come along, nothing there is replaced
      $why = ''
      # only the editor's own page: another page on this computer (any localhost port) could send every figure to a folder of its choice
      if ($dataFixed -or ($origin -and $origin -ne ('http://' + $req.Headers['Host'])) -or ($site -and @('same-origin', 'none') -notcontains $site)) { $ctx.Response.StatusCode = 403 }
      else {
        try {
          $want = "$(Get-Q $req 'dir')".Trim().Trim('"'); $folder = $root.TrimEnd('\')
          if ($want) {
            if ($want.StartsWith('~')) { $want = [Environment]::GetFolderPath('UserProfile') + $want.Substring(1) }
            if (-not [IO.Path]::IsPathRooted($want)) { $why = 'Give the whole path of the folder.' }
            else { $folder = [IO.Path]::GetFullPath($want).TrimEnd('\'); if ($folder -match '^[A-Za-z]:$' -or $folder -eq '') { $why = 'Choose a folder, not a whole drive.' } }
          }
          if (-not $why -and (Get-InProgram $folder)) { $why = Get-ProgramMsg $folder (Get-InProgram $folder) }   # (see $programDirs)
          if (-not $why -and $folder -ne $root.TrimEnd('\') -and $folder -ne $data -and ($origin -or $site) -and -not (Confirm-Folder $folder)) { $why = 'Not changed: the folder was not confirmed. SiliCoDraw asks in a window of its own (it may be behind the browser); say Yes there to use this folder.' }   # see Confirm-Folder
          if (-not $why) {
            if ($folder -ne $root.TrimEnd('\')) { New-Item -ItemType Directory -Force $folder -ErrorAction Stop | Out-Null; $probe = Join-Path $folder '.silicodraw-write-test'; [IO.File]::WriteAllText($probe, 'ok'); Remove-Item -LiteralPath $probe -ErrorAction Stop; $folder = (Resolve-Path -LiteralPath $folder).ProviderPath.TrimEnd('\') }
            $res = @{ copied = 0; differ = @(); skipped = @() }
            if ((Get-Q $req 'copy') -eq '1' -and $folder -ne $data -and -not (Test-DataGone)) { $res = Copy-Missing $data $folder }
            if ($folder -eq $root.TrimEnd('\')) { if (Test-Path -LiteralPath $config) { Remove-Item -LiteralPath $config -ErrorAction Stop } } else { Write-Atomic $config ((New-Object Text.UTF8Encoding $false).GetBytes($folder)) }   # (never through a link at that name)
            $data = $folder   # last: a failure changes nothing
            Send-Raw $ctx (ConvertTo-Json -InputObject ([ordered]@{ dir = $data; isDefault = ($data -eq $root.TrimEnd('\')); copied = $res.copied; differ = @($res.differ); skipped = @($res.skipped) }) -Depth 4 -Compress)
          }
        } catch { $why = "This folder cannot be used: $($_.Exception.Message)" }
        if ($why) { $ctx.Response.StatusCode = 400; $wb = [Text.Encoding]::UTF8.GetBytes($why); $ctx.Response.ContentType = 'text/plain; charset=utf-8'; $ctx.Response.ContentLength64 = $wb.Length; $ctx.Response.OutputStream.Write($wb, 0, $wb.Length) }
      }
    } elseif ($req.HttpMethod -eq 'POST' -and $path -eq 'api/move') {
      # move a figure between active (root), archive\ and trash\
      $f = (Get-Q $req 'file'); $from = (Get-Q $req 'from'); $to = (Get-Q $req 'to')
      $fromDir = if ($from -eq 'archive' -or $from -eq 'trash') { Join-Path $data $from } else { $data }
      $toDir = if ($to -eq 'archive' -or $to -eq 'trash') { Join-Path $data $to } else { $data }
      $srcP = Join-Path $fromDir $f; $dstP = Join-Path $toDir $f
      if ($f -match $nameRe -and (Test-LinkedAny @((Get-ScopeRel $from $f), (Get-ScopeRel $to $f)))) { $ctx.Response.StatusCode = 403 }
      elseif ($f -match $nameRe -and $fromDir -ne $toDir -and (Test-Path -LiteralPath $srcP -PathType Leaf) -and -not (Test-Path -LiteralPath $dstP)) {   # Leaf: a folder x.json made Move-Item ask, and the server waited (security round 3)
        New-Item -ItemType Directory -Force $toDir | Out-Null; Move-Item -LiteralPath $srcP -Destination $dstP; $ctx.Response.StatusCode = 204
      } else { $ctx.Response.StatusCode = 409 }
    } elseif ($req.HttpMethod -eq 'POST' -and $path -eq 'api/delete-plan') {
      # what "Delete for good" of these trashed figures would also remove (see Get-Leftovers); nothing is changed. As serve.py
      $fs = @(Get-QAll $req 'file')
      if ($fs.Count -and $fs.Count -le 10000 -and -not @($fs | Where-Object { -not ($_ -match $nameRe) -or -not (Test-Path -LiteralPath (Join-Path (Join-Path $data 'trash') $_) -PathType Leaf) }).Count) { Send-Raw $ctx (ConvertTo-PlanJson (Get-Leftovers $fs) $null) }
      else { $ctx.Response.StatusCode = 409 }
    } elseif ($req.HttpMethod -eq 'POST' -and $path -eq 'api/delete' -and (Get-Q $req 'scope') -eq 'data') {
      # a data set, for good (item 17: plots keep their own copy of the values)
      $f = (Get-Q $req 'file'); $p = Join-Path (Join-Path $data 'data') $f
      if ($f -match $dataSetRe -and (Test-Linked $data "data/$f")) { $ctx.Response.StatusCode = 403 }
      elseif ($f -match $dataSetRe -and (Test-Path -LiteralPath $p -PathType Leaf)) { Remove-Item -LiteralPath $p; $ctx.Response.StatusCode = 204 }
      else { $ctx.Response.StatusCode = 409 }
    } elseif ($req.HttpMethod -eq 'POST' -and $path -eq 'api/delete' -and (Get-Q $req 'scope') -eq 'tabs') {
      # (item 36) one of Home's files, for good (the store keeps its own trash, lab\trash\, first). As serve.py
      $f = (Get-Q $req 'file'); $kind = Test-TabFile $f
      if ($kind -and (Test-Linked $data $f)) { $ctx.Response.StatusCode = 403 }
      elseif ($kind -and (Test-Path -LiteralPath (Join-Path $data $f.Replace('/', '\')) -PathType Leaf)) { [IO.File]::Delete((Join-Path $data $f.Replace('/', '\'))); Remove-TabEmpty $f; $ctx.Response.StatusCode = 204 }
      else { $ctx.Response.StatusCode = 409 }
    } elseif ($req.HttpMethod -eq 'POST' -and $path -eq 'api/delete') {
      # permanent delete: only possible from trash\ (the figure's history goes with it, unless an active or archived figure has that name: the history is kept by name, so it is theirs)
      $f = (Get-Q $req 'file'); $p = Join-Path (Join-Path $data 'trash') $f
      if ($f -match $nameRe -and (Test-LinkedAny @("trash/$f", (Get-HistoryRel $f)))) { $ctx.Response.StatusCode = 403 }
      elseif ($f -match $nameRe -and (Test-Path -LiteralPath $p -PathType Leaf)) {   # Leaf: a folder x.json in trash made Remove-Item ask, and the server waited (security round 3)
        $plan = $null; if ((Get-Q $req 'with') -eq 'leftovers') { $plan = Get-Leftovers @($f) }   # (with=leftovers: also its pictures no other figure uses and its exports; worked out before it goes)
        Remove-Item -LiteralPath $p
        if (-not (Test-Path -LiteralPath (Join-Path $data $f) -PathType Leaf) -and -not (Test-Path -LiteralPath (Join-Path (Join-Path $data 'archive') $f) -PathType Leaf)) { $h = Get-HistoryDir $f; if (Test-Path -LiteralPath $h -PathType Container) { try { Remove-Tree $h } catch {} } }   # (see Remove-Tree; what cannot be deleted stays, as serve.py's ignore_errors)
        if ($null -eq $plan) { $ctx.Response.StatusCode = 204 } else { Send-Raw $ctx (ConvertTo-PlanJson $plan (Remove-Leftovers $plan)) }
      } else { $ctx.Response.StatusCode = 409 }
    } elseif ($path -eq 'api/history') {
      $f = (Get-Q $req 'file'); $dir = Get-HistoryDir $f
      if ($f -match $nameRe -and (Test-Path -LiteralPath $dir)) { Send-Json $ctx (Get-Entries (Get-ChildItem -LiteralPath $dir -Filter *.json -File | Sort-Object LastWriteTime -Descending)) }
      else { Send-Json $ctx @() }
    } elseif ($req.HttpMethod -eq 'POST' -and $path -eq 'api/rename') {
      $from = (Get-Q $req 'from'); $to = (Get-Q $req 'to')
      $src = Join-Path $data $from; $dst = Join-Path $data $to
      if ($to -match $nameRe -and (Test-WinDevice $to)) { Send-Why $ctx 400 $winDeviceMsg }   # (bug round 11, see Test-WinDevice)
      elseif ($from -match $nameRe -and $to -match $nameRe -and (Test-LinkedAny @($from, $to, (Get-HistoryRel $from), (Get-HistoryRel $to)))) { $ctx.Response.StatusCode = 403 }
      elseif ($from -match $nameRe -and $to -match $nameRe -and (Test-Path -LiteralPath $src -PathType Leaf) -and -not (Test-Path -LiteralPath $dst)) {   # (Leaf: as api/move)
        Move-Item -LiteralPath $src -Destination $dst
        $hs = Get-HistoryDir $from; $hd = Get-HistoryDir $to
        if ((Test-Path -LiteralPath $hs) -and -not (Test-Path -LiteralPath $hd)) { Move-Item -LiteralPath $hs -Destination $hd }
        $ctx.Response.StatusCode = 204
      } else { $ctx.Response.StatusCode = 409 }
    } elseif ($req.HttpMethod -eq 'POST' -and ($path -match $nameRe -or $path -match $fileRe) -and ((Test-Linked $data $path) -or ($path -match $nameRe -and (Test-Linked $data (Get-HistoryRel $path))))) {
      # (2026-11-20) a write never goes through a symbolic link or junction, as a read never does (the GET rule below): with assets\ a junction, a
      # GET answered 404, the editor took the picture for missing and its POST overwrote the user's own picture of that name where the link leads
      $ctx.Response.StatusCode = 403
    } elseif ($req.HttpMethod -eq 'POST' -and ($path -match $nameRe -or $path -match $fileRe) -and (Test-WinDevice $path) -and -not (Test-Path -LiteralPath (Join-Path $data $path) -PathType Leaf)) {
      # (bug round 11) a new file named as a Windows device (see Test-WinDevice); one already there is still saved (serve.py the same)
      Send-Why $ctx 400 $winDeviceMsg
    } elseif ($req.HttpMethod -eq 'POST' -and ($path -match $nameRe -or $path -match $fileRe) -and ($bv = Get-BodyVerdict $req.Headers['Content-Length'] $maxBody)) {
      # an upload without a length (none, or chunked: 411), with one that is no number (400) or over $maxBody (413) is refused before it is read (security round 3,
      # review B7; serve.py _length_bad)
      $ctx.Response.StatusCode = $bv
    } elseif ($req.HttpMethod -eq 'POST' -and $path -match $nameRe) {
      $ms = New-Object IO.MemoryStream; $req.InputStream.CopyTo($ms)
      if ($ms.Length -lt $req.ContentLength64) { $ctx.Response.StatusCode = 400; $ctx.Response.Close(); continue }   # the upload broke off: keep the figure (as serve.py; security round 3)
      # (2026-12-03, found by the browser suite on Windows) the body is written as it came, byte for byte, as serve.py writes it: a StreamReader read FF FE as
      # UTF-16 and wrote the figure again as valid UTF-8, so a file that cannot be read never reached the disk and Delete for good had no doubt to name
      $raw = $ms.ToArray()
      $blank = $true; foreach ($rb in $raw) { if (@(9, 10, 11, 12, 13, 32) -notcontains $rb) { $blank = $false; break } }   # (Python's bytes.strip())
      if ($blank) { $ctx.Response.StatusCode = 400; $ctx.Response.Close(); continue }   # an empty body (a broken tool or upload) would wipe the figure
      # made from an older version of the file than the one there now: refused, with the current file (see Get-ETag)
      $base = $req.Headers['If-Match']; if (-not $base) { $base = Get-Q $req 'base' }
      if ($base -and $base.Trim() -eq '*') { $base = $null }   # If-Match: * = "any version" (HTTP): no check
      if ($base -and (Test-Path -LiteralPath $full)) {
        $cur = [IO.File]::ReadAllBytes($full); $tag = Get-ETag $cur
        if ((($base.Trim() -replace '^W/', '').Trim('"')) -ne $tag.Trim('"')) {
          if (-not $req.Headers['If-Match']) {   # sent by a page that was closing (?base=): it cannot merge any more, so its last change is kept in the version history
            $hdir = Get-HistoryDir $path; New-Item -ItemType Directory -Force $hdir | Out-Null
            Write-Atomic (Join-Path $hdir ((Get-Date).ToString('yyyy-MM-dd_HH-mm-ss') + '-closed-window.json')) $raw   # (never through a link at that name)
          }
          $ctx.Response.StatusCode = 409; $ctx.Response.ContentType = 'application/json; charset=utf-8'
          $ctx.Response.Headers.Add('ETag', $tag); $ctx.Response.Headers.Add('Cache-Control', 'no-store')
          $ctx.Response.ContentLength64 = $cur.Length; $ctx.Response.OutputStream.Write($cur, 0, $cur.Length); $ctx.Response.Close(); continue
        }
      }
      # snapshot the previous version first (at most one snapshot every 5 minutes per figure), keep the newest 60
      if (Test-Path -LiteralPath $full) {
        $hdir = Get-HistoryDir $path
        New-Item -ItemType Directory -Force $hdir | Out-Null
        # (round corrupt) ?keep=unreadable|repaired: the editor saves over a text it could not read, or whose read repaired values: that text is kept always (as serve.py)
        $why = Get-Q $req 'keep'; if ($why -cne 'unreadable' -and $why -cne 'repaired') { $why = '' }
        $last = Get-ChildItem -LiteralPath $hdir -Filter *.json -File | Where-Object { $_.Name -notmatch '-(closed-window|unreadable|repaired)\.json$' } | Sort-Object CreationTime -Descending | Select-Object -First 1   # a closed window's kept change, or a kept text, is no snapshot: it must not hold back the next one
        if ($why -or -not $last -or ((Get-Date) - $last.CreationTime).TotalMinutes -ge 5) {
          # a new file swapped in (Write-Atomic: never through a link at that name; security round 3), with the version's own time, as Copy-Item gave it. A failure
          # stops the save: without its copy in the history a figure is not overwritten
          $was = (Get-Item -LiteralPath $full).LastWriteTime; $snap = Join-Path $hdir ($was.ToString('yyyy-MM-dd_HH-mm-ss') + $(if ($why) { '-' + $why } else { '' }) + '.json')
          Write-Atomic $snap ([IO.File]::ReadAllBytes($full)); [IO.File]::SetLastWriteTime($snap, $was)
          Get-ChildItem -LiteralPath $hdir -Filter *.json -File | Sort-Object LastWriteTime -Descending | Select-Object -Skip 60 | Remove-Item
        }
      }
      # write a temporary file and swap it in (see Write-Atomic)
      $bytes = $raw
      Write-Atomic $full $bytes
      $ctx.Response.Headers.Add('ETag', (Get-ETag $bytes))   # the new version, for the editor's next save
      $ctx.Response.StatusCode = 204
    } elseif ($req.HttpMethod -eq 'POST' -and $path -match $fileRe) {
      # exports (PNG/SVG/PDF/TIFF/PPTX), inserted images, the user's own icon library (assets/my-icons.json) and the list of imported icon packs
      # (assets/icon-packs.json; the packs themselves, icon-expansions/, are program files and only read) are written as files into their folder
      $sub = ($path -split '/')[0]; $ms = New-Object IO.MemoryStream   # (the folder: exports, assets or data)
      $req.InputStream.CopyTo($ms)
      if ($ms.Length -lt $req.ContentLength64) { $ctx.Response.StatusCode = 400 }   # the upload broke off: the file there stays as it was (as serve.py; security round 3)
      else {
        New-Item -ItemType Directory -Force (Join-Path $data $sub) | Out-Null
        [IO.File]::WriteAllBytes($full, $ms.ToArray())
        $ctx.Response.StatusCode = 204
      }
    } elseif ($req.HttpMethod -eq 'POST' -and (Test-TabFile $path) -eq 'tab') {
      # (item 36) one of Home's files (see $tabRe): never through a link, at most $tabMax, swapped in whole (Write-Atomic), its folders made. As serve.py
      if (Test-Linked $data $path) { $ctx.Response.StatusCode = 403 }
      elseif ($bv = Get-BodyVerdict $req.Headers['Content-Length'] $tabMax) { $ctx.Response.StatusCode = $bv }   # (review B7, see Get-BodyVerdict)
      elseif ($req.ContentLength64 -eq 0) { $ctx.Response.StatusCode = 400 }   # (review B6) an empty body would wipe the file, as a figure save refuses one; the store deletes through api/delete?scope=tabs
      else {
        $ms = New-Object IO.MemoryStream; $req.InputStream.CopyTo($ms)
        if ($ms.Length -lt $req.ContentLength64) { $ctx.Response.StatusCode = 400 }   # the upload broke off: the file there stays as it was
        elseif ($clash = Get-TabCase $data $path) {   # (review B10, see Get-TabCase)
          $ctx.Response.StatusCode = 409; $cb = [Text.Encoding]::UTF8.GetBytes("`"$clash`" is there already in another letter case; use that name or another one"); $ctx.Response.ContentType = 'text/plain; charset=utf-8'; $ctx.Response.ContentLength64 = $cb.Length; $ctx.Response.OutputStream.Write($cb, 0, $cb.Length)
        }
        else { Write-TabFile $data $path $ms.ToArray(); $ctx.Response.StatusCode = 204 }   # (reviews B10, B11, see Write-TabFile)
      }
    } elseif ($req.HttpMethod -eq 'POST') {
      $ctx.Response.StatusCode = 404   # nothing else can be written to (404, as serve.py answers a POST to no route; 405 stays for PUT, DELETE and other methods)
    } elseif ($full.StartsWith($homeDir.TrimEnd('\') + '\') -and (Test-Path -LiteralPath $full -PathType Leaf) -and (($own -eq 'data' -and (Test-DataFile $ownRel)) -or ($own -eq 'program' -and -not $mine -and -not (Test-Withheld $ownRel))) -and -not (Test-Linked $homeDir $full.Substring($homeDir.TrimEnd('\').Length + 1))) {   # -LiteralPath: [ ] in a folder name are not wildcards; Test-Withheld on the path as resolved (dev/web/../queue is dev/queue); a program file only at a program address
      $ext = [IO.Path]::GetExtension($full).ToLower()
      if ($own -eq 'data' -and $ownRel.Split('\')[0] -eq 'assets') {   # (items 11/12, phase 3) a picture or video the user inserted: Range is answered (see Get-ByteRange), only here; read from disk in pieces, never whole
        $ctx.Response.ContentType = if (@('.js', '.mjs', '.cjs', '.css') -contains $ext) { 'text/plain; charset=utf-8' } elseif ($types[$ext]) { $types[$ext] } else { 'application/octet-stream' }
        $ctx.Response.Headers.Add('Cache-Control','no-store'); if ($ext -ne '.pdf') { $ctx.Response.Headers.Add('Content-Security-Policy', $userCsp) }
        $ctx.Response.Headers.Add('Accept-Ranges', 'bytes')
        $fs = [IO.File]::Open($full, 'Open', 'Read', 'ReadWrite')
        try {
          $size = $fs.Length; $rg = Get-ByteRange $req.Headers['Range'] $size
          if ($rg -eq 'bad') {
            $ctx.Response.StatusCode = 416; $ctx.Response.Headers.Add('Content-Range', "bytes */$size"); $fb = [Text.Encoding]::UTF8.GetBytes('range not satisfiable'); $ctx.Response.ContentType = 'text/plain; charset=utf-8'; $ctx.Response.ContentLength64 = $fb.Length
            if ($req.HttpMethod -ne 'HEAD') { $ctx.Response.OutputStream.Write($fb, 0, $fb.Length) }
          } else {
            if ($null -eq $rg) { $start = [long]0; $n = $size } else { $start = $rg[0]; $n = $rg[1] - $rg[0] + 1; $ctx.Response.StatusCode = 206; $ctx.Response.Headers.Add('Content-Range', "bytes $($rg[0])-$($rg[1])/$size") }
            $ctx.Response.ContentLength64 = $n
            if ($req.HttpMethod -ne 'HEAD') { [void]$fs.Seek($start, 'Begin'); $buf = New-Object byte[] 1048576; while ($n -gt 0) { $k = $fs.Read($buf, 0, [int][Math]::Min([long]$buf.Length, $n)); if ($k -le 0) { break }; $ctx.Response.OutputStream.Write($buf, 0, $k); $n -= $k } }
          }
        } finally { $fs.Dispose() }
        try { $ctx.Response.Close() } catch {}; continue
      }
      $bytes = [IO.File]::ReadAllBytes($full)
      $ctx.Response.ContentType = if ($types[$ext]) { $types[$ext] } else { 'application/octet-stream' }
      $ctx.Response.Headers.Add('Cache-Control','no-store')
      if ($mine -or $own -eq 'data') {   # a file of the figures folder (see $userCsp; by the address and by where it lies)
        # (nosniff: on every answer, at the top of the loop)
        if (@('.js', '.mjs', '.cjs', '.css') -contains $ext) { $ctx.Response.ContentType = 'text/plain; charset=utf-8' }   # (round 4 red team, R5) a script or style that came in with a zip or a sync folder is no source for the editor's page ('self'): as text, with nosniff, it is still a download
        if ($ext -ne '.pdf') { $ctx.Response.Headers.Add('Content-Security-Policy', $userCsp) }
      } elseif ($own -eq 'program' -and (($ownRel -replace '\\', '/') -eq 'lib/silicodraw/mol-frame.html' -or ($test -and ($ownRel -replace '\\', '/') -eq $webFrame))) { $ctx.Response.Headers.Add('Content-Security-Policy', $frameCsp) }   # (item 14) the 3D viewer's sealed frame: its own policy (see $frameCsp)
      elseif ($ext -eq '.html') { $ctx.Response.Headers.Add('Content-Security-Policy', (Get-PageCsp $full $bytes)) }   # one of the program's pages (see $pageCsp)
      if ($molRel -and $own -eq 'program') { $ctx.Response.Headers.Set('Cross-Origin-Resource-Policy', 'cross-origin'); if ($ext -eq '.js') { $ctx.Response.Headers.Add('Access-Control-Allow-Origin', '*') } }   # (item 14) read by the opaque-origin frame, its scripts by their hash (a CORS read)
      elseif ($own -eq 'program' -and -not $mine -and (Test-WebMolJs "/$path" $test) -and ($ownRel -replace '\\', '/') -ceq $path) { $ctx.Response.Headers.Set('Cross-Origin-Resource-Policy', 'cross-origin'); $ctx.Response.Headers.Add('Access-Control-Allow-Origin', '*') }   # (item 73, -test only) as the host's _headers (see $webMolJs)
      $same = $false
      if ($path -match $nameRe) {   # a figure: its version (see Get-ETag)
        $etg = Get-ETag $bytes; $ctx.Response.Headers.Add('ETag', $etg)
        # the editor's poll sends the version it has (If-None-Match): unchanged = 304 without the file (as serve.py)
        $inm = $req.Headers['If-None-Match']
        if ($inm) { $seen = @($inm.Split(',') | ForEach-Object { $_.Trim() -replace '^W/', '' } | Where-Object { $_ }); $same = ($seen -contains $etg) -or ($seen -contains '*') }
      }
      if ($same) { $ctx.Response.StatusCode = 304 }
      else {
        $ctx.Response.ContentLength64 = $bytes.Length
        if ($req.HttpMethod -ne 'HEAD') { $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length) }
      }
    } else {
      $ctx.Response.StatusCode = 404
      if ($path -match $nameRe -and $data -ne $root.TrimEnd('\')) { $ctx.Response.Headers.Add('X-SiliCoDraw-Chosen', '1') }   # a figure not in a chosen folder: the editor does not put this browser's copy there by itself
    }
  } catch {
    # a tab reloaded or closed during an answer is routine and not printed: printing waits while text is selected in this window (a console's QuickEdit), and every other request waited with it
    $ex = $_.Exception; if ($ex.InnerException) { $ex = $ex.InnerException }
    if ($ex -isnot [Net.HttpListenerException]) { Write-Host "Request failed: $($_.Exception.Message)" }
    try { $ctx.Response.StatusCode = 500 } catch {}
  }
  try { $ctx.Response.Close() } catch {}
}
if ($quit) { try { $l.Stop(); $l.Close() } catch {}; Write-Host 'SiliCoDraw has stopped (File > Quit SiliCoDraw).' }
