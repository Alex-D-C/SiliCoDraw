# Update SiliCoDraw to the latest version from GitHub (Windows twin of update.py, used when Python is not installed).
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File update.ps1           # update (asks first)
#   ... update.ps1 -Check                                                    # only show what would change
#   ... update.ps1 -Yes                                                      # do not ask (for scripts and AI assistants)
#   ... update.ps1 -Pause                                                    # wait for Enter at the end (the .bat launcher)
#
# What it does, in this order (only step 1 before you confirm):
#   1. downloads the current main branch of https://github.com/Alex-D-C/SiliCoDraw as a ZIP and checks it,
#   2. puts a copy of your figures (*.json here, assets\, archive\, data\; of the figures folder chosen in the editor, when it is
#      elsewhere, its *.json, archive\*.json and data\*.csv, not the pictures in its assets\) in updates\figures-backup-<date>.zip,
#   3. writes every changed software file to a staging folder first, then keeps the old version of each in
#      updates\backup-<date>\ and swaps the new files in; if anything goes wrong (or you press Ctrl+C) the
#      files already swapped are put back, so the folder is never left half-updated,
#   4. removes the program files that an earlier update installed and that are no longer part of SiliCoDraw (only files on
#      its list updates\installed-files.txt, only when unchanged since; a copy goes to updates\backup-<date>\, and a failed
#      update puts them back), then empty program folders they leave, and keeps the newest 5 copies of your figures.
# Before it asks, it says how many files it will change, add and remove, and names the files it removes.
# What it never touches: your figures, history\, exports\, assets\, archive\, trash\, data\ (your data sets), updates\ (but its own files there), .git\ and any other name
# starting with a dot (.silicodraw-folder). It runs only in a SiliCoDraw folder, never in a git clone or a folder inside one.
# (The icon packs in icon-expansions\ are software and are replaced like the rest; which packs you imported is in assets\icon-packs.json and stays.)
# The newest 5 software backups and the newest 5 figure backups are kept.
param(
  [switch]$Check,
  [switch]$Yes,
  [switch]$Pause,
  [switch]$Force,
  [string]$Repo = 'Alex-D-C/SiliCoDraw',
  [string]$Branch = 'main'
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # the progress bar makes Invoke-WebRequest many times slower in Windows PowerShell
$sep = [IO.Path]::DirectorySeparatorChar
function Get-RealPath([string]$path, [int]$depth = 0) {   # the path with every symbolic link and junction on the way resolved (realpath in update.py)
  $full = [IO.Path]::GetFullPath($path)
  $drive = [IO.Path]::GetPathRoot($full)
  $cur = $drive
  foreach ($part in $full.Substring($drive.Length).Split([char[]]@('\', '/'), [StringSplitOptions]::RemoveEmptyEntries)) {
    $next = [IO.Path]::Combine($cur, $part)
    $it = $null; try { $it = Get-Item -LiteralPath $next -Force -ErrorAction Stop } catch {}
    $t = $null
    if ($it -and ($it.Attributes -band [IO.FileAttributes]::ReparsePoint) -and $depth -lt 40) { try { $t = @($it.Target) | Where-Object { $_ } | Select-Object -First 1 } catch {} }   # a OneDrive file has no Target: it is no link
    if ($t) { $cur = Get-RealPath ([IO.Path]::Combine($cur, [string]$t)) ($depth + 1) } else { $cur = $next }
  }
  return $cur.TrimEnd('\', '/') + $(if ($cur.Length -eq $drive.Length) { $sep } else { '' })
}
$root = Get-RealPath $PSScriptRoot   # real: every check below compares real paths
$upd = Join-Path $root 'updates'
$journalPath = Join-Path $upd 'in-progress.json'
$protectedDirs = @('history', 'exports', 'assets', 'archive', 'trash', 'data', 'lab', 'tables', 'documents', 'updates', '.git')   # and every root name starting with a dot (lab, tables, documents: the files of Home's parts, item 36; as update.py)
$keepBackups = 5
$keepFigBackups = 5   # updates\figures-backup-*.zip: the newest 5 (the one this run made among them), older ones go after a successful update
$installedPath = Join-Path $upd 'installed-files.txt'   # (round 4, C9) the program files the last update installed, with their SHA-256 (update.py INSTALLED)
$listHead = 'SiliCoDraw installed files 1'   # its first line; then "<sha256>  <path>" per file, sorted, LF (update.py and install.sh write the same)
$figBackupRe = '^figures-backup-[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{2}-[0-9]{2}-[0-9]{2}(-[0-9]+)?\.zip\z'
$showFirst = 10   # names shown before asking; -Check lists them all
$backupRe = '^backup-[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{2}-[0-9]{2}-[0-9]{2}\z'   # the names this updater gives its folders
$stagingRe = '^staging-[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{2}-[0-9]{2}-[0-9]{2}\z'
$maxDownload = 512MB   # a release is about 50 MB (2026-11); anything far larger is no release (and would fill the memory)
$maxFile = 100MB       # one file unpacked (the largest is a few MB)
$maxTotal = 1GB        # everything unpacked (about 165 MB)
$issues = "https://github.com/$Repo/issues"
$notice = @"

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
    $issues
"@
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
# CRC-32 of each file, as update.py checks with testzip(): .NET Framework's ZipArchive checks none. Compiled once; where that is not
# allowed the check is left out (the download came over https).
$crcOk = [bool]('SiliCoDrawCrc' -as [type])
if (-not $crcOk) {
  try {
    Add-Type -ErrorAction Stop -TypeDefinition @'
public static class SiliCoDrawCrc {
  static uint[] t;
  public static uint Of(byte[] b) {
    if (t == null) { t = new uint[256]; for (uint i = 0; i < 256; i++) { uint c = i; for (int k = 0; k < 8; k++) c = (c & 1) != 0 ? 0xEDB88320u ^ (c >> 1) : c >> 1; t[i] = c; } }
    uint r = 0xFFFFFFFFu; foreach (byte x in b) r = t[(r ^ x) & 0xFF] ^ (r >> 8); return r ^ 0xFFFFFFFFu;
  }
}
'@
    $crcOk = $true
  } catch {}
}

function Stop-Update([string]$msg) { throw "STOP:$msg" }   # an expected problem: shown as it is
function Stop-TooBig { Stop-Update "The download is larger than $($maxDownload / 1MB) MB, far more than a SiliCoDraw release. Nothing was changed." }
function Test-Interactive { try { return [Environment]::UserInteractive -and -not [Console]::IsInputRedirected } catch { return $false } }
function Ask([string]$prompt) { try { return [string](Read-Host $prompt) } catch { return '' } }
function Test-Protected([string]$rel) {   # $rel uses / separators; case-insensitive like the Windows file system (invariant: no Turkish dotless i)
  $low = $rel.ToLowerInvariant()
  $top = $low.Split('/')[0]
  if ($protectedDirs -contains $top -or $top.StartsWith('.')) { return $true }
  return ($low -notmatch '/' -and $low.EndsWith('.json'))   # a figure in the root folder
}
# The path parts of a ZIP entry, or $null if it could write outside this folder or land on another name than it shows. Only plain
# ASCII names, none ending in a dot or space (Windows drops them: "figure.json." is figure.json) and no "~" (8.3 short names such
# as ASSETS~1): the user-file filter then sees the name the file system will use. -cmatch and \z: exactly these characters.
function Get-SafeParts([string]$rel) {
  if (-not $rel -or $rel.StartsWith('/')) { return $null }
  $parts = $rel.Split('/')
  foreach ($p in $parts) { if ($p -cnotmatch '^[A-Za-z0-9._ +-]+\z' -or $p.EndsWith('.') -or $p.EndsWith(' ')) { return $null } }
  return ,$parts
}
function Join-Parts([string]$base, $parts) { $p = $base; foreach ($x in $parts) { $p = Join-Path $p $x }; return $p }
function Test-Inside([string]$path, [string]$folder) { $f = $folder.TrimEnd('\', '/'); return ($path -eq $f -or $path.StartsWith($f + $sep, [StringComparison]::OrdinalIgnoreCase)) }
function Get-FiguresFolder {   # the figures folder the editor chose (.silicodraw-folder, one line, as serve.ps1 reads it: a relative path from the current folder, which the launcher makes this one), as a real path; $root if none
  $cfg = Join-Path $root '.silicodraw-folder'
  try { $chosen = ([IO.File]::ReadAllText($cfg)).Trim() } catch { return $root }
  if (-not $chosen) { return $root }
  try { return (Get-RealPath $chosen) } catch { return $root }
}
# Where $root\<parts> really is once links and the file system's name rules are applied: 'figures' (the user's files of the figures folder
# chosen in the editor, when that is not $root: anything in it when it lies inside $root, else its figures and data folders, see Test-Protected),
# 'user' (a protected path of $root, e.g. a software folder linked into assets\), else $null. A figures folder that holds this folder (Documents,
# with SiliCoDraw in Documents\SiliCoDraw) is no reason to refuse: the software files lie in $root, not among its figures (security round 3; update.py lands_on)
function Get-Landing($parts, [string]$figs) {
  $real = Get-RealPath (Join-Parts $root $parts)
  if ($figs -ne $root -and (Test-Inside $real $figs) -and -not ((Test-Inside $root $figs) -and (Test-Inside $real $root))) {
    if ((Test-Inside $figs $root) -or (Test-Protected $(if ($real.Length -gt $figs.TrimEnd('\', '/').Length) { $real.Substring($figs.TrimEnd('\', '/').Length + 1).Replace('\', '/') } else { '' }))) { return 'figures' }
  }
  if ($real -ne $root -and (Test-Inside $real $root) -and (Test-Protected $real.Substring($root.TrimEnd('\', '/').Length + 1).Replace('\', '/'))) { return 'user' }
  return $null
}
function Get-GitClone {   # the folder holding a .git (a clone, or a worktree's .git file) at this folder or above it; the home folder and above are not looked at
  $home0 = try { Get-RealPath ([Environment]::GetFolderPath('UserProfile')) } catch { '' }
  $d = $root
  while ($d) {
    if (Test-Path -LiteralPath (Join-Path $d '.git')) { return $d }
    $up = Split-Path $d -Parent
    if (-not $up -or $up -eq $d -or $up -eq $home0) { return $null }
    $d = $up
  }
  return $null
}
function Remove-Tree([string]$path) {   # a folder of the updater's own: a link or junction inside is removed itself, never what it leads to (Remove-Item -Recurse in Windows PowerShell 5.1 follows junctions)
  $i = $null; try { $i = Get-Item -LiteralPath $path -Force -ErrorAction Stop } catch { return }
  if (@('SymbolicLink', 'Junction') -contains "$($i.LinkType)") { if ($i.PSIsContainer) { [IO.Directory]::Delete($i.FullName) } else { [IO.File]::Delete($i.FullName) }; return }   # (review 8) a link by its LinkType, as Test-LinkItem: every item OneDrive synced carries the ReparsePoint attribute (its cloud tag) and is no link
  if ($i.PSIsContainer) { foreach ($c in @(Get-ChildItem -LiteralPath $i.FullName -Force)) { Remove-Tree $c.FullName }; [IO.Directory]::Delete($i.FullName) }
  else { $i.Attributes = 'Normal'; [IO.File]::Delete($i.FullName) }
}
function Save-Journal($j) { $t = "$journalPath.tmp"; [IO.File]::WriteAllText($t, ($j | ConvertTo-Json -Depth 4)); Move-Item -LiteralPath $t -Destination $journalPath -Force }
function Get-JournalParts($rel, [string]$figs) {   # the journal is a file in updates\: what it names is checked like a ZIP entry first
  if (-not ($rel -is [string])) { return $null }
  $parts = Get-SafeParts $rel
  if ($null -eq $parts -or (Test-Protected $rel) -or (Get-Landing $parts $figs)) { return $null }
  return ,$parts
}
# undo a partly applied update: put back every replaced file, remove new ones (a new file only once it was swapped in: its staging copy is gone)
function Restore-Journal($j, [string]$figs) {
  $bdir = Join-Path $upd $j.backup
  $sd = Join-Path $upd ('staging-' + ([string]$j.backup).Substring(7))
  $newOnes = @(@($j.new) | Where-Object { $_ -is [string] })
  foreach ($rel in @($j.applied)) {
    if ($null -eq $rel) { continue }
    $parts = Get-JournalParts $rel $figs
    if ($null -eq $parts) { Write-Host "  skipped '$rel': not a software file of this folder"; continue }
    $dst = Join-Parts $root $parts; $bak = Join-Parts $bdir $parts
    # a link at either end: a copy would be written where it leads, or bring what it leads to into the program (security round 3; update.py restore)
    if ((Test-LinkItem $dst) -or (Test-LinkItem $bak) -or -not (Test-Inside (Get-RealPath $dst) $root) -or -not (Test-Inside (Get-RealPath $bak) (Get-RealPath $upd))) { Write-Host "  skipped '$rel': a link is on the way"; continue }
    try {
      if (Test-Path -LiteralPath $bak -PathType Leaf) { Copy-Item -LiteralPath $bak -Destination $dst -Force }
      elseif ($newOnes -contains $rel -and (Test-Path -LiteralPath $dst -PathType Leaf) -and -not (Test-Path -LiteralPath (Join-Parts $sd $parts))) { Remove-Item -LiteralPath $dst -Force }
    } catch { Write-Host "  could not restore ${rel}: $($_.Exception.Message)" }
  }
  foreach ($rel in @($j.removed)) {   # program files this update removed: back from the backup, where nothing is now
    if ($null -eq $rel) { continue }
    $parts = Get-JournalParts $rel $figs
    if ($null -eq $parts) { Write-Host "  skipped '$rel': not a software file of this folder"; continue }
    $dst = Join-Parts $root $parts; $bak = Join-Parts $bdir $parts
    if ((Test-Path -LiteralPath $dst) -or (Test-LinkItem $dst)) { continue }
    if ((Test-LinkOnWay $parts) -or (Test-LinkItem $bak) -or -not (Test-Inside (Get-RealPath (Split-Path $dst -Parent)) $root) -or -not (Test-Inside (Get-RealPath $bak) (Get-RealPath $upd))) { Write-Host "  skipped '$rel': a link is on the way"; continue }
    try {
      if (Test-Path -LiteralPath $bak -PathType Leaf) { New-Item -ItemType Directory -Force -Path (Split-Path $dst -Parent) | Out-Null; Copy-Item -LiteralPath $bak -Destination $dst -Force }
    } catch { Write-Host "  could not restore ${rel}: $($_.Exception.Message)" }
  }
}
function Test-LinkOnWay($parts) {   # $root\<parts>, or a folder on the way to it, is a symbolic link or a junction (update.py link_on_way)
  $p = $root
  foreach ($x in $parts) { $p = Join-Path $p $x; if (Test-LinkItem $p) { return $true } }
  return $false
}
$sha = [Security.Cryptography.SHA256]::Create()
function Get-Hex([byte[]]$h) { return [BitConverter]::ToString($h).Replace('-', '').ToLowerInvariant() }
function Get-FileHex([string]$p) { $fs = [IO.File]::OpenRead($p); try { return (Get-Hex $sha.ComputeHash($fs)) } finally { $fs.Dispose() } }
# updates\installed-files.txt, the program files the last update installed (update.py read_list): state 'none' (no list yet: the first update
# after this version, or a copy installed from a ZIP), 'bad' (cannot be read, or not in its format: then nothing is removed), 'ok'
function Read-InstalledList {
  $r = @{ state = 'bad'; files = (New-Object Collections.Hashtable ([StringComparer]::Ordinal)) }
  $i = $null; try { $i = Get-Item -LiteralPath $installedPath -Force -ErrorAction Stop } catch {}
  if (-not $i) { if (-not (Test-Path -LiteralPath $installedPath)) { $r.state = 'none' }; return $r }
  if ((Test-LinkItem $installedPath) -or $i.PSIsContainer -or $i.Length -gt 64MB) { return $r }
  $ascii = [Text.Encoding]::GetEncoding('us-ascii', [Text.EncoderFallback]::ExceptionFallback, [Text.DecoderFallback]::ExceptionFallback)
  try { $text = $ascii.GetString([IO.File]::ReadAllBytes($installedPath)) } catch { return $r }
  $lines = @($text.Split("`n"))
  if ($lines.Count -and $lines[-1] -eq '') { $lines = @($lines | Select-Object -First ($lines.Count - 1)) }
  if (-not $lines.Count -or $lines[0].TrimEnd("`r") -cne $listHead) { return $r }
  foreach ($ln in @($lines | Select-Object -Skip 1)) {
    $m = [regex]::Match($ln.TrimEnd("`r"), '^([0-9a-f]{64})  (.+)\z')
    if (-not $m.Success -or $null -eq (Get-SafeParts $m.Groups[2].Value)) { $r.files.Clear(); return $r }
    $r.files[$m.Groups[2].Value] = $m.Groups[1].Value
  }
  $r.state = 'ok'; return $r
}
function Write-InstalledList($release) {
  $keys = [string[]]@($release.Keys); [Array]::Sort($keys, [StringComparer]::Ordinal)
  $sb = New-Object Text.StringBuilder; [void]$sb.Append("$listHead`n"); foreach ($k in $keys) { [void]$sb.Append("$($release[$k])  $k`n") }
  $t = "$installedPath.tmp"; if ((Test-Path -LiteralPath $t) -or (Test-LinkItem $t)) { [IO.File]::Delete($t) }   # (a link there is removed, never written through)
  [IO.File]::WriteAllText($t, $sb.ToString(), (New-Object Text.ASCIIEncoding))
  Move-Item -LiteralPath $t -Destination $installedPath -Force
}
# what this update removes (round 4, C9; update.py plan_removals): a file on the last update's list that this release no longer has (in no letter
# case), that is a program file of this folder by the rules every ZIP entry passes, nothing through a link or junction, and still the file that
# was installed (its SHA-256); changed ones stay and are named, ones that cannot be checked stay
function Get-Removals($names, [string]$figs) {
  $l = Read-InstalledList
  $r = @{ state = $l.state; files = $l.files; remove = @(); changed = @(); unchecked = @() }
  if ($l.state -ne 'ok') { return $r }
  $have = New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
  foreach ($n in $names) { [void]$have.Add($n) }
  $keys = [string[]]@($l.files.Keys); [Array]::Sort($keys, [StringComparer]::Ordinal)
  foreach ($rel in $keys) {
    if ($have.Contains($rel)) { continue }
    $parts = Get-JournalParts $rel $figs
    if ($null -eq $parts) { continue }
    $dst = Join-Parts $root $parts
    if (-not (Test-Path -LiteralPath $dst)) { continue }   # (gone already, or a link that leads nowhere: nothing to remove)
    if ((Test-LinkOnWay $parts) -or -not (Test-Path -LiteralPath $dst -PathType Leaf) -or -not (Test-Inside (Get-RealPath $dst) $root)) { $r.unchecked += $rel; continue }
    $h = $null; try { $h = Get-FileHex $dst } catch { $r.unchecked += $rel; continue }
    if ($h -eq $l.files[$rel]) { $r.remove += ,@{ rel = $rel; parts = $parts } } else { $r.changed += $rel }
  }
  return $r
}
function Write-Names([string]$head, $names, [bool]$every) {
  Write-Host $head
  $n = @($names)
  foreach ($x in $(if ($every) { $n } else { @($n | Select-Object -First $showFirst) })) { Write-Host "    $x" }
  if (-not $every -and $n.Count -gt $showFirst) { Write-Host "    ... and $($n.Count - $showFirst) more (update.ps1 -Check lists them all)" }
}
function Write-Removals($rm, [bool]$withRemove, [bool]$every) {
  if ($rm.state -eq 'none') { Write-Host "  This update removes no program files: there is no list yet of the files an earlier update installed.`n  It writes one (updates\installed-files.txt), so the next update can remove files that are no longer part of SiliCoDraw." }
  elseif ($rm.state -eq 'bad') { Write-Host "  updates\installed-files.txt (the list of the files the last update installed) cannot be read, so this update`n  removes no program files. It writes a new list." }
  if ($withRemove -and $rm.remove.Count) { Write-Names "  This update removes $($rm.remove.Count) program file(s) that are no longer part of SiliCoDraw (a copy is kept in updates\backup-<date>\):" @($rm.remove | ForEach-Object { $_.rel }) $every }
  if ($rm.changed.Count) { Write-Names "  $($rm.changed.Count) file(s) that are no longer part of SiliCoDraw stay, because they were changed since they were installed (delete them yourself if you do not need them):" $rm.changed $every }
  if ($rm.unchecked.Count) { Write-Names "  $($rm.unchecked.Count) file(s) that are no longer part of SiliCoDraw stay, because they could not be checked:" $rm.unchecked $every }
}
function Get-FigureBackups {   # the updater's copies of the figures in updates\ (its own names only); none when updates\ is a link
  if (Test-LinkItem $upd) { return @() }
  return @(Get-ChildItem -LiteralPath $upd -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -cmatch $figBackupRe -and (-not $_.PSIsContainer -or (@('SymbolicLink', 'Junction') -contains "$($_.LinkType)")) })
}
function Remove-OldFigureBackups([string]$keep) {   # the newest $keepFigBackups (by date written), the one this run made among them; a link in such a name: the link goes
  $gone = 0
  $olds = @(Get-FigureBackups | Where-Object { $_.FullName -ne $keep } | Sort-Object LastWriteTime)
  foreach ($o in @($olds | Select-Object -First ([Math]::Max(0, $olds.Count - ($keepFigBackups - 1))))) { try { Remove-Tree $o.FullName; $gone++ } catch {} }
  return $gone
}
function Remove-EmptyDirs($rels) {   # the program folders the removed files leave empty (never through a link, never the SiliCoDraw folder itself)
  foreach ($rel in $rels) {
    $parts = @(([string]$rel).Split('/')); $k = $parts.Count - 1
    while ($k -gt 0) {
      $pp = @($parts[0..($k - 1)])
      if (Test-LinkOnWay $pp) { break }
      try { [IO.Directory]::Delete((Join-Parts $root $pp)) } catch { break }   # not empty (or cannot): it stays, and so do the folders above it
      $k--
    }
  }
}
# a symbolic link or a junction (never followed while the figures are copied); a OneDrive online-only file is a reparse point too, but no link: it is copied
function Test-LinkItem([string]$p) { $i = $null; try { $i = Get-Item -LiteralPath $p -Force -ErrorAction Stop } catch { return $false }; return (@('SymbolicLink', 'Junction') -contains "$($i.LinkType)") }
function Get-JsonFiles([string]$base) { @(Get-ChildItem -LiteralPath $base -File -Force -ErrorAction Stop | Where-Object { $_.Name.ToLowerInvariant().EndsWith('.json') -and -not (@('SymbolicLink', 'Junction') -contains "$($_.LinkType)") }) }   # (an error when $base cannot be listed)
function Get-AllFiles([string]$base) {   # every file under $base, never through a link or junction (Get-ChildItem -Recurse in Windows PowerShell 5.1 follows junctions); a folder that cannot be listed is left out
  $out = @()
  if ((Test-LinkItem $base) -or -not [IO.Directory]::Exists($base)) { return ,$out }
  foreach ($c in @(Get-ChildItem -LiteralPath $base -Force -ErrorAction SilentlyContinue)) {
    if (@('SymbolicLink', 'Junction') -contains "$($c.LinkType)") { continue }
    if ($c.PSIsContainer) { $out += Get-AllFiles $c.FullName } else { $out += $c }
  }
  return ,$out
}
# see backup_figures in update.py: this folder's figures, assets\ and archive\; of the figures folder kept elsewhere its figures and archive\*.json under
# figures-folder/, not its assets\ (pictures can be large, and OneDrive may keep them online only: reading them would download the whole folder)
function New-FiguresBackup([string]$stamp, [string]$figs) {
  $fb = Join-Path $upd "figures-backup-$stamp.zip"; $k = 2; $n = 0; $nf = 0; $gone = $false; $unread = 0
  while (Test-Path -LiteralPath $fb) { $fb = Join-Path $upd "figures-backup-$stamp-$k.zip"; $k++ }   # one made a moment ago (before recovering an interrupted update) stays
  $base = $root.TrimEnd('\', '/')
  $files = @(Get-JsonFiles $base); $files += Get-AllFiles (Join-Path $base 'assets'); $files += Get-AllFiles (Join-Path $base 'archive'); $files += Get-AllFiles (Join-Path $base 'data')   # (+=: Get-AllFiles hands back one list; data\: the data sets, item 17)
  foreach ($d in @('lab', 'tables', 'documents')) { $files += Get-AllFiles (Join-Path $base $d) }   # (item 36: Home's files)
  $fz = [IO.Compression.ZipFile]::Open($fb, 'Create')
  try {
    foreach ($f in $files) {   # this folder: as before, a file that cannot be read stops the update before changing anything
      [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($fz, $f.FullName, $f.FullName.Substring($base.Length + 1).Replace('\', '/')); $n++
    }
    if ($figs -ne $root) {
      $fbase = $figs.TrimEnd('\', '/'); $ff = $null
      try { if ([IO.Directory]::Exists($fbase)) { $ff = @(Get-JsonFiles $fbase) } } catch { $ff = $null }   # cannot be listed (no permission, a drive away): said, never fatal
      if ($null -eq $ff) { $gone = $true }
      else {
        $arch = Join-Path $fbase 'archive'
        if ([IO.Directory]::Exists($arch) -and -not (Test-LinkItem $arch)) { try { $ff += @(Get-JsonFiles $arch) } catch { $unread++ } }
        $dsd = Join-Path $fbase 'data'   # the data sets (item 17): small text files, so they come along
        if ([IO.Directory]::Exists($dsd) -and -not (Test-LinkItem $dsd)) { try { $ff += @(Get-ChildItem -LiteralPath $dsd -File -Force -ErrorAction Stop | Where-Object { $n0 = $_.Name.ToLowerInvariant(); ($n0.EndsWith('.csv') -or $n0.EndsWith('.json') -or $n0.EndsWith('.kept')) -and -not (@('SymbolicLink', 'Junction') -contains "$($_.LinkType)") }) } catch { $unread++ } }   # (.json, .kept: an analysis log, test copies, kept versions; item 36)
        foreach ($d in @('lab', 'tables', 'documents')) { $ff += @(Get-AllFiles (Join-Path $fbase $d) | ForEach-Object { $_ } | Where-Object { $_ -and $_.Name -and ($_.Name.ToLowerInvariant().EndsWith('.json') -or $_.Name.ToLowerInvariant().EndsWith('.txt')) }) }   # (item 36) Home's files: their text files, not the notebook's pictures
        foreach ($f in $ff) {
          try { [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($fz, $f.FullName, 'figures-folder/' + $f.FullName.Substring($fbase.Length + 1).Replace('\', '/')); $n++; $nf++ }
          catch { $unread++ }   # a sync folder may hold files not on this computer
        }
      }
    }
  } finally { $fz.Dispose() }
  Write-Host "A copy of your figures ($n files) is in updates\$(Split-Path $fb -Leaf)"
  if ($gone) { Write-Host "  Your figures folder $figs cannot be reached now, so the copy holds only the figures in this folder." }
  elseif ($figs -ne $root) { Write-Host "  It includes $nf figure(s) of your figures folder $figs; the pictures in its assets folder are not in the copy." }
  if ($unread) { Write-Host "  $unread file(s) of the figures folder could not be read and are not in the copy." }
  return $fb
}
function Move-WithRetry([string]$src, [string]$dst) {   # antivirus or a sync tool may hold a file for a moment; no $dst: a removal, with the same patience
  for ($i = 0; $i -lt 6; $i++) {
    try {
      if (-not $dst) { [IO.File]::Delete($src) }
      elseif ([IO.File]::Exists($dst)) { [IO.File]::Replace($src, $dst, [NullString]::Value) } else { [IO.File]::Move($src, $dst) }
      return
    } catch { if ($i -eq 5) { throw }; Start-Sleep -Milliseconds 500 }
  }
}
function Get-WebError($e) { while ($e -and -not ($e -is [Net.WebException])) { $e = $e.InnerException }; return $e }
function Get-Download([string]$url, [string]$out) {
  if ($url -match '^file://') {   # the test hook: a local file
    $lp = ([Uri]$url).LocalPath
    if (-not (Test-Path -LiteralPath $lp -PathType Leaf)) { Stop-Update "Could not download the latest version: there is no file $lp`nNothing was changed." }
    if ((Get-Item -LiteralPath $lp -Force).Length -gt $maxDownload) { Stop-TooBig }
    Copy-Item -LiteralPath $lp -Destination $out; return
  }
  $first = $null
  try {   # redirects followed here, only to https (GitHub sends the archive from codeload.github.com); at most $maxDownload bytes
    $u = $url
    for ($hop = 0; ; $hop++) {
      $rq = [Net.HttpWebRequest]::Create($u); $rq.AllowAutoRedirect = $false; $rq.UserAgent = 'SiliCoDraw-updater'; $rq.Timeout = 180000; $rq.ReadWriteTimeout = 180000
      $rs = $null
      try { $rs = $rq.GetResponse() } catch { $we = Get-WebError $_.Exception; if ($we -and $we.Response) { $rs = $we.Response } else { throw } }
      $sc = [int]$rs.StatusCode
      if ($sc -ge 300 -and $sc -lt 400) {
        $loc = $rs.Headers['Location']; $rs.Close()
        $next = New-Object Uri ((New-Object Uri $u), $loc)
        if ($next.Scheme -ne 'https') { throw "refused a redirect to $next (only https is followed)" }
        if ($hop -ge 9) { throw 'too many redirects' }
        $u = $next.AbsoluteUri; continue
      }
      if ($sc -ne 200) { $rs.Close(); throw "HTTP $sc" }
      if ($rs.ContentLength -gt $maxDownload) { $rs.Close(); Stop-TooBig }
      $in = $rs.GetResponseStream(); $fs = [IO.File]::Create($out); $buf = New-Object byte[] 1048576; $total = 0
      try {
        while (($k = $in.Read($buf, 0, $buf.Length)) -gt 0) { $total += $k; if ($total -gt $maxDownload) { Stop-TooBig }; $fs.Write($buf, 0, $k) }
      } finally { $fs.Dispose(); $in.Dispose(); $rs.Close() }
      return
    }
  } catch { if ("$($_.Exception.Message)".StartsWith('STOP:')) { throw }; $first = $_.Exception.Message }
  $curl = Get-Command curl.exe -ErrorAction SilentlyContinue   # ships with Windows 10 1803 and later
  if ($curl) {
    try { & $curl.Source -fsSL --proto '=https' --proto-redir '=https' --max-filesize $maxDownload --retry 2 --connect-timeout 30 --speed-limit 1024 --speed-time 60 -A 'SiliCoDraw-updater' -o $out $url 2>$null } catch {}   # stderr must not end the script: the friendly message follows
    if ($LASTEXITCODE -eq 63) { Stop-TooBig }   # larger than --max-filesize
    if ($LASTEXITCODE -eq 0 -and (Test-Path -LiteralPath $out)) { if ((Get-Item -LiteralPath $out).Length -gt $maxDownload) { Stop-TooBig }; return }
    $first = "$first; curl exit $LASTEXITCODE"
  }
  Stop-Update "Could not download the latest version: $first`nCheck your internet connection and try again.`nNothing was changed."
}
function Get-ZipInfo([string]$path) {   # GitHub puts the commit id in the ZIP comment, and each file's CRC-32 is in the central directory; .NET Framework exposes neither
  $r = @{ comment = ''; crc = (New-Object Collections.Hashtable ([StringComparer]::Ordinal)) }   # names as they are: README.md and readme.md are two
  try {
    $b = [IO.File]::ReadAllBytes($path)
    for ($i = $b.Length - 22; $i -ge [Math]::Max(0, $b.Length - 65557); $i--) {
      if ($b[$i] -eq 0x50 -and $b[$i + 1] -eq 0x4b -and $b[$i + 2] -eq 0x05 -and $b[$i + 3] -eq 0x06) {
        $n = $b[$i + 20] + 256 * $b[$i + 21]
        if ($n -gt 0 -and $i + 22 + $n -le $b.Length) { $r.comment = ([Text.Encoding]::ASCII.GetString($b, $i + 22, $n)).Trim() }
        $count = [BitConverter]::ToUInt16($b, $i + 10); $at = [BitConverter]::ToUInt32($b, $i + 16)
        for ($k = 0; $k -lt $count -and $at + 46 -le $b.Length; $k++) {
          if ([BitConverter]::ToUInt32($b, $at) -ne 0x02014b50) { break }
          $nl = [BitConverter]::ToUInt16($b, $at + 28); $xl = [BitConverter]::ToUInt16($b, $at + 30); $cl = [BitConverter]::ToUInt16($b, $at + 32)
          $enc = if ([BitConverter]::ToUInt16($b, $at + 8) -band 0x800) { [Text.Encoding]::UTF8 } else { [Text.Encoding]::GetEncoding(437) }
          $r.crc[$enc.GetString($b, $at + 46, $nl)] = [BitConverter]::ToUInt32($b, $at + 16)
          $at += 46 + $nl + $xl + $cl
        }
        break
      }
    }
  } catch {}
  return $r
}
function Read-Entry($e, [string]$rel) {   # an entry's bytes, never more than it declares (a ZIP that says one size and unpacks to more is damaged)
  $ms = New-Object IO.MemoryStream; $buf = New-Object byte[] 65536; $total = 0
  try {
    $s = $e.Open()
    try { while (($k = $s.Read($buf, 0, $buf.Length)) -gt 0) { $total += $k; if ($total -gt $e.Length) { throw 'longer than declared' }; $ms.Write($buf, 0, $k) } } finally { $s.Close() }
  } catch { Stop-Update "The download is damaged ($rel). Try again later. Nothing was changed." }
  return ,$ms.ToArray()
}
function Get-InstalledCommit {
  try { foreach ($l in [IO.File]::ReadAllLines((Join-Path $upd 'installed.txt'))) { if ($l.StartsWith('source:')) { return ($l -split 'commit', 2)[1].Trim().Split(' ')[0] } } } catch {}
  return 'unknown'
}
function Get-OsName { "Windows $([Environment]::OSVersion.Version) ($env:PROCESSOR_ARCHITECTURE)" }
# (privacy, round 5, F5) what the report link may not carry: a path quoted in an error (with doubled backslashes: 'C:\\Users\\Alex Smith\\x.json'),
# the program and home folders however they are spelled (plain, backslashes doubled, / for \, any letter case: Windows ignores it), the user name,
# and any home folder (an 8.3 name such as X:\Users\ALEXSM~1, another user's). The same as update.py's sanitize (QUOTED_PATH, HOME_DIR, UNQUOTED_PATH).
# (Round 5, last red team, S-R5) also an account name with a space (Bob Jones gave "~ Jones"), and any other path that is not quoted, from a drive letter
# or a \\server\share up to the next quote or the end of the line (D:\Lab Share\figures\grant-renewal.json): $unquotedPathRe, after the home folders
$quotedPathRe = @'
(['"])(?:[A-Za-z]:[\\/]|\\\\|/|~[\\/])(?:(?!\1).)*\1
'@
$homeDirRe = @'
(?i)\b[a-z]:(?:\\{1,2}|/)(?:users|documents and settings)(?:\\{1,2}|/)[^\\/'"\r\n]+|(?<![\w.])/(?:users|home)/[^/'"\r\n]+
'@
$unquotedPathRe = @'
(?<![A-Za-z0-9])[A-Za-z]:[\\/][^'"\r\n]*|(?<![\\\w])\\\\[^\\/\s'"]+[\\/][^'"\r\n]*
'@
function Get-Sanitized([string]$s) {
  $s = [regex]::Replace($s, $quotedPathRe, [Text.RegularExpressions.MatchEvaluator] { param($m) $m.Groups[1].Value + '<path>' + $m.Groups[1].Value })
  foreach ($x in @(@($root, '<folder>'), @($HOME, '~'))) {
    if ($x[0] -and $x[0].Length -gt 2) {
      $forms = @(@($x[0], $x[0].Replace('\', '\\'), $x[0].Replace('\', '/'), $x[0].Replace('/', '\')) | Select-Object -Unique | Sort-Object Length -Descending)
      foreach ($f in $forms) { $s = [regex]::Replace($s, [regex]::Escape($f), $x[1], [Text.RegularExpressions.RegexOptions]::IgnoreCase) }
    }
  }
  $s = [regex]::Replace($s, $homeDirRe, '~')
  $s = [regex]::Replace($s, $unquotedPathRe, '<path>')
  if ($env:USERNAME -and $env:USERNAME.Length -gt 2) { $s = [regex]::Replace($s, [regex]::Escape($env:USERNAME), '<user>', [Text.RegularExpressions.RegexOptions]::IgnoreCase) }
  return $s
}
function Get-ReportUrl($st) {
  $res = if ($st.result) { $st.result } else { 'failed' }
  $title = "Update report: $res (Windows, update.ps1)"
  $lines = @("Result: $res", "OS: $(Get-OsName)", "Method: update.ps1$(if ($Pause) { ' (double-click launcher)' })",
             "PowerShell: $($PSVersionTable.PSVersion)", "Files: $($st.changed) updated, $($st.new) new, $($st.removed) removed", "Version: $($st.old) -> $($st.commit)")
  if ($st.error) { $e = Get-Sanitized $st.error; $lines += 'Error: ' + $e.Substring(0, [Math]::Min(300, $e.Length)) }
  $lines += @('', 'What happened (optional):', '')
  return "$issues/new?title=$([uri]::EscapeDataString($title))&body=$([uri]::EscapeDataString($lines -join "`n"))"
}

$st = @{ result = $null; changed = 0; new = 0; removed = 0; old = 'unknown'; commit = 'unknown'; error = $null }
$code = 0; $tmp = $null; $journal = $null; $done = $false; $sdir = $null; $z = $null
try {
  try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch {}
  $hook = $env:SILICODRAW_ZIP_URL   # for tests
  $url = if ($hook) { $hook } else { "https://github.com/$Repo/archive/refs/heads/$Branch.zip" }
  Write-Host 'SiliCoDraw updater'
  Write-Host "  folder: $root"
  if ($hook) { Write-Host "  source: $hook (SILICODRAW_ZIP_URL)" } else { Write-Host "  source: https://github.com/$Repo ($Branch)" }
  if ($hook -and $hook -notmatch '^(https|file)://') { $st.result = 'not started'; Stop-Update 'SILICODRAW_ZIP_URL must be an https:// or file:// address. Nothing was changed.' }
  $isInstall = (Test-Path -LiteralPath (Join-Path $root 'figure-editor.html') -PathType Leaf) -and (Test-Path -LiteralPath (Join-Path $root 'serve.py') -PathType Leaf) -and
               ((Test-Path -LiteralPath (Join-Path $root 'start.sh') -PathType Leaf) -or (Test-Path -LiteralPath (Join-Path $root 'Start SiliCoDraw.bat') -PathType Leaf))
  if (-not $isInstall) {   # e.g. update.ps1 copied into Downloads: it would fill that folder with SiliCoDraw's files
    $st.result = 'not started'
    Stop-Update "This folder is not a SiliCoDraw folder (figure-editor.html, serve.py and start.sh or `"Start SiliCoDraw.bat`" are missing),`nso nothing was changed. Run the updater that is inside your SiliCoDraw folder."
  }
  $clone = Get-GitClone
  if ($clone -and -not $Force) {
    $st.result = 'not started'
    if ($clone -eq $root) { Stop-Update 'This folder is a git clone: update it with "git pull" instead (or run again with -Force).' }
    Stop-Update "This folder is inside a git clone ($clone): update that with `"git pull`" instead (or run again with -Force)."
  }
  $figs = Get-FiguresFolder
  if (-not $Check -and -not $Yes -and -not (Test-Interactive)) { $st.result = 'not started'; Stop-Update 'Not running in a window you can type in, so nothing was changed. Run again with -Yes to update without asking.' }
  $st.old = Get-InstalledCommit
  Write-Host 'Downloading...'   # first: the question below says what will be changed, added and removed
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('silicodraw-update-' + [IO.Path]::GetRandomFileName())
  New-Item -ItemType Directory -Force -Path $tmp | Out-Null
  $zipPath = Join-Path $tmp 'src.zip'
  Get-Download $url $zipPath
  try { $z = [IO.Compression.ZipFile]::OpenRead($zipPath) } catch { Stop-Update 'The download is not a valid ZIP file. Try again later. Nothing was changed.' }
  $zi = Get-ZipInfo $zipPath
  $c = $zi.comment
  $st.commit = if ($c) { $c.Substring(0, [Math]::Min(10, $c.Length)) } else { 'unknown' }
  $sizes = @($z.Entries | ForEach-Object { $_.Length })   # as the archive declares them; Read-Entry never reads past them
  if ($sizes.Count -and ((($sizes | Measure-Object -Maximum).Maximum -gt $maxFile) -or (($sizes | Measure-Object -Sum).Sum -gt $maxTotal))) {
    Stop-Update "The download unpacks to more than a SiliCoDraw release can ($($maxFile / 1MB) MB in one file, $($maxTotal / 1MB) MB in all). Nothing was changed."
  }
  $entries = @($z.Entries | Where-Object { -not $_.FullName.EndsWith('/') })
  if (-not $entries.Count) { Stop-Update 'The download was empty. Nothing was changed.' }
  # (round 5, last red team, S-R9) a list of CRC-32s shorter than the archive's files (a ZIP64 archive, whose list Get-ZipInfo cannot read; a release
  # of SiliCoDraw never is one) left the check silently off: refused instead, as update.py's testzip() checks every file
  if ($crcOk -and $zi.crc.Count -lt $entries.Count) { Stop-Update 'The download''s list of files could not be read in full, so its files cannot be checked. Try again later. Nothing was changed.' }
  $top = $entries[0].FullName.Split('/')[0]   # GitHub puts everything in <repo>-<branch>/
  $ed = $entries | Where-Object { $_.FullName -eq "$top/figure-editor.html" } | Select-Object -First 1
  if (-not $ed -or $ed.Length -lt 100000) { Stop-Update 'The download does not contain the editor; it may be incomplete. Try again later. Nothing was changed.' }
  for ($attempt = 1; ; $attempt++) {   # a second time after an interrupted update was put back: the folder changed
    $plan = New-Object System.Collections.ArrayList; $skipped = 0; $inFigs = @(); $names = New-Object Collections.ArrayList
    $release = New-Object Collections.Hashtable ([StringComparer]::Ordinal)   # every program file of the release as it is installed here, with its SHA-256 (the new list)
    foreach ($e in $entries) {
      if (-not $e.FullName.StartsWith("$top/")) { continue }
      $rel = $e.FullName.Substring($top.Length + 1)
      [void]$names.Add($rel)
      $parts = Get-SafeParts $rel
      if ($null -eq $parts) { continue }
      try { if ((($e.ExternalAttributes -shr 16) -band 0xF000) -eq 0xA000) { continue } } catch {}   # a symlink
      if ($parts[0].StartsWith('.')) { continue }   # .github, .gitignore: the repository's, not the program's (and never .silicodraw-folder)
      if (Test-Protected $rel) { $skipped++; continue }
      $where = Get-Landing $parts $figs   # the name is plain, but a link or the chosen figures folder may be on the way
      if ($where -eq 'user') { $skipped++; continue }
      $body = Read-Entry $e $rel
      if ($crcOk -and $zi.crc.Count) {
        $want = $zi.crc[$e.FullName]
        if ($null -eq $want -or [SiliCoDrawCrc]::Of($body) -ne $want) { Stop-Update "The download is damaged ($rel). Try again later. Nothing was changed." }
      }
      $release[$rel] = Get-Hex $sha.ComputeHash($body)
      $dst = Join-Parts $root $parts
      $existed = Test-Path -LiteralPath $dst -PathType Leaf
      if ($existed) {
        $cur = [IO.File]::ReadAllBytes($dst)
        if ($cur.Length -eq $body.Length -and [Convert]::ToBase64String($cur) -eq [Convert]::ToBase64String($body)) { continue }
      }
      if ($where -eq 'figures') { $inFigs += $rel; continue }
      [void]$plan.Add(@{ rel = $rel; parts = $parts; body = $body; existed = $existed })
    }
    if ($inFigs.Count) {
      $st.result = 'not started'
      Stop-Update "Your figures folder ($figs) is inside a folder of the SiliCoDraw software, where the update would`noverwrite files ($($inFigs[0])). Choose another figures folder first (in the editor: File > Where figures are kept...),`nthen run the update again. Nothing was changed."
    }
    $rm = Get-Removals $names $figs
    $changed = @($plan | Where-Object { $_.existed } | ForEach-Object { $_.rel })
    $new = @($plan | Where-Object { -not $_.existed } | ForEach-Object { $_.rel })
    $st.changed = $changed.Count; $st.new = $new.Count; $st.removed = $rm.remove.Count
    if ($Check) {
      $st.result = 'checked'
      if (-not $plan.Count -and -not $rm.remove.Count) { Write-Host 'SiliCoDraw is up to date.' }
      else {
        Write-Host "$($plan.Count) file(s) would be updated, $($rm.remove.Count) removed:"
        foreach ($r in $changed) { Write-Host "  updated  $r" }
        foreach ($r in $new) { Write-Host "  new      $r" }
        foreach ($r in $rm.remove) { Write-Host "  removed  $($r.rel)" }
      }
      Write-Removals $rm $false $true
      throw 'DONE'
    }
    if (-not $plan.Count -and -not $rm.remove.Count) {
      $st.result = 'already up to date'; Write-Host 'SiliCoDraw is already up to date. Nothing was changed.'
      $same = $rm.state -eq 'ok' -and $rm.files.Count -eq $release.Count
      if ($same) { foreach ($k in $release.Keys) { if ($rm.files[$k] -cne $release[$k]) { $same = $false; break } } }
      if (-not $same) { try { New-Item -ItemType Directory -Force -Path $upd | Out-Null; Write-InstalledList $release } catch {} }   # the list for the next update (the updater's own file in updates\, no program file)
      throw 'DONE'
    }
    if ($attempt -ge 2) { break }
    Write-Host $notice
    Write-Host "  This update changes $($changed.Count) program file(s) and adds $($new.Count)."
    Write-Removals $rm $true $false
    $drop = [Math]::Max(0, @(Get-FigureBackups).Count + 1 - $keepFigBackups)
    if ($drop) { Write-Host "  It removes the $drop oldest cop$(if ($drop -eq 1) { 'y' } else { 'ies' }) of your figures in the updates folder (the newest $keepFigBackups stay)." }
    Write-Host ''
    if (-not $Yes) {
      $a = (Ask '  Type Y and press Enter to continue (just Enter cancels)').Trim().ToLower()
      if ($a -ne 'y' -and $a -ne 'yes') { $st.result = 'cancelled'; Write-Host 'Cancelled. Nothing was changed.'; throw 'DONE' }
    }
    try {   # can we write here at all? (read-only folder, still inside the ZIP, OneDrive files on demand)
      New-Item -ItemType Directory -Force -Path $upd | Out-Null
      [IO.File]::WriteAllText((Join-Path $upd '.write-test'), 'ok'); Remove-Item -LiteralPath (Join-Path $upd '.write-test') -Force
    } catch { Stop-Update "This folder cannot be written ($($_.Exception.Message)).`nMove the SiliCoDraw folder to your Documents folder (not inside the ZIP, not a read-only drive) and try again.`nNothing was changed." }
    $recovered = $false
    if (Test-Path -LiteralPath $journalPath) {   # a previous run stopped in the middle of swapping files (power cut, crash); see recover_interrupted in update.py
      $j = $null; $why = $null
      try { $j = [IO.File]::ReadAllText($journalPath) | ConvertFrom-Json } catch { $why = "it cannot be read: $($_.Exception.Message)" }
      if (-not $why -and -not ($j -and $j.backup -is [string] -and $j.backup -match $backupRe -and ($null -eq $j.applied -or $j.applied -is [array]) -and ($null -eq $j.new -or $j.new -is [array]) -and ($null -eq $j.removed -or $j.removed -is [array]))) { $why = 'it does not look like one this updater writes' }
      if ($why) { Stop-Update "updates\in-progress.json (the record of an interrupted update) was left as it is: $why.`nIf you did not put it there, delete it and run the update again. Nothing was changed." }
      Write-Host "A previous update was interrupted. Restoring the previous version from updates\$($j.backup) ..."
      [void](New-FiguresBackup (Get-Date -Format 'yyyy-MM-dd_HH-mm-ss') $figs)
      Restore-Journal $j $figs; Remove-Item -LiteralPath $journalPath -Force; Write-Host "Restored. Now updating again.`n"
      $recovered = $true
    }
    foreach ($d in @(Get-ChildItem -LiteralPath $upd -Directory -Force | Where-Object { $_.Name -match $stagingRe })) { try { Remove-Tree $d.FullName } catch {} }   # left by a run that stopped before swapping anything in
    if (-not $recovered) { break }
  }
  $z.Dispose(); $z = $null

  $stamp = Get-Date -Format 'yyyy-MM-dd_HH-mm-ss'
  # 1) a copy of the figures
  $fb = New-FiguresBackup $stamp $figs
  # 2) stage every new file and keep the current version of each one to be replaced or removed
  $sdir = Join-Path $upd "staging-$stamp"; $bname = "backup-$stamp"; $bdir = Join-Path $upd $bname
  foreach ($p in $plan) {
    $s = Join-Parts $sdir $p.parts; New-Item -ItemType Directory -Force -Path (Split-Path $s -Parent) | Out-Null; [IO.File]::WriteAllBytes($s, $p.body)
    if ($p.existed) { $b = Join-Parts $bdir $p.parts; New-Item -ItemType Directory -Force -Path (Split-Path $b -Parent) | Out-Null; Copy-Item -LiteralPath (Join-Parts $root $p.parts) -Destination $b -Force }
  }
  foreach ($r in $rm.remove) { $b = Join-Parts $bdir $r.parts; New-Item -ItemType Directory -Force -Path (Split-Path $b -Parent) | Out-Null; Copy-Item -LiteralPath (Join-Parts $root $r.parts) -Destination $b -Force }
  # 3) swap them in, then remove the old ones, remembering each one (the finally block below puts everything back if this does not finish)
  $journal = [ordered]@{ backup = $bname; new = $new; applied = @(); removed = @() }
  Save-Journal $journal
  foreach ($p in $plan) {
    $dst = Join-Parts $root $p.parts
    New-Item -ItemType Directory -Force -Path (Split-Path $dst -Parent) | Out-Null
    $journal.applied += $p.rel; Save-Journal $journal
    Move-WithRetry (Join-Parts $sdir $p.parts) $dst
  }
  foreach ($r in $rm.remove) {
    $journal.removed += $r.rel; Save-Journal $journal
    Move-WithRetry (Join-Parts $root $r.parts) ''
  }
  Remove-Item -LiteralPath $journalPath -Force; $journal = $null
  try { Remove-Tree $sdir } catch {}
  Remove-EmptyDirs @($rm.remove | ForEach-Object { $_.rel })
  $listed = $true; try { Write-InstalledList $release } catch { $listed = $false }
  [IO.File]::WriteAllText((Join-Path $upd 'installed.txt'), "updated: $(Get-Date -Format 'yyyy-MM-dd HH:mm')`r`nsource: https://github.com/$Repo commit $($st.commit)`r`n")
  $st.result = 'success'
  Write-Host "Updated $($changed.Count) file(s), added $($new.Count)$(if ($rm.remove.Count) { ", removed $($rm.remove.Count)" }):"
  foreach ($r in $changed) { Write-Host "  updated  $r" }
  foreach ($r in $new) { Write-Host "  new      $r" }
  foreach ($r in $rm.remove) { Write-Host "  removed  $($r.rel)" }
  if ($changed.Count -or $rm.remove.Count) { Write-Host "The previous versions are kept in updates\$bname\" }
  if ($rm.changed.Count) { Write-Names "$($rm.changed.Count) file(s) that are no longer part of SiliCoDraw were left, because they were changed since they were installed:" $rm.changed $true }
  if ($rm.unchecked.Count) { Write-Names "$($rm.unchecked.Count) file(s) that are no longer part of SiliCoDraw were left, because they could not be checked:" $rm.unchecked $true }
  if (-not $listed) { Write-Host 'The list of installed files (updates\installed-files.txt) could not be written, so the next update removes no files.' }
  Write-Host 'Your figures, history, exports and assets were not touched.'
  Write-Host 'If SiliCoDraw is open: choose File > Quit SiliCoDraw in the editor (or close the server window), start it again and reload the browser page.'
  # a Start-menu / Desktop shortcut made by "Add SiliCoDraw to the Start menu.bat": pointed at this folder again when the one it named is gone, current icon; none is made here
  # (Windows PowerShell by its full path, as update.py runs it). (Security round 4, C2) the new shortcut.ps1 runs only when such a shortcut
  # exists (SiliCoDraw.lnk in the Start menu's Programs folder or on the Desktop, where shortcut.ps1 puts it), as update.py does
  $scp = Join-Path $root 'shortcut.ps1'
  $lnkThere = $false
  foreach ($sf in @('Programs', 'Desktop')) { try { $sd = [Environment]::GetFolderPath($sf); if ($sd -and (Test-Path -LiteralPath (Join-Path $sd 'SiliCoDraw.lnk') -PathType Leaf)) { $lnkThere = $true } } catch {} }
  if ($lnkThere -and $env:SystemRoot -and (Test-Path -LiteralPath $scp)) { $psx = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'; if (Test-Path -LiteralPath $psx) { try { & $psx -NoProfile -ExecutionPolicy Bypass -File $scp -Update } catch {} } }
  if ($skipped) { Write-Host "($skipped file(s) in the download were skipped because they would overwrite your data.)" }
  $goneFigs = Remove-OldFigureBackups $fb
  if ($goneFigs) { Write-Host "Removed the $goneFigs oldest cop$(if ($goneFigs -eq 1) { 'y' } else { 'ies' }) of your figures from the updates folder (the newest $keepFigBackups stay)." }
  try {   # keep the newest software backups (by date written, not by name); never the one just made
    Get-ChildItem -LiteralPath $upd -Directory -Force | Where-Object { $_.Name -match $backupRe -and $_.Name -ne $bname } | Sort-Object LastWriteTime -Descending |
      Select-Object -Skip ($keepBackups - 1) | ForEach-Object { try { Remove-Tree $_.FullName } catch {} }
  } catch {}
  $done = $true
} catch {
  $m = $_.Exception.Message
  if ($m -eq 'DONE') { $done = $true }
  elseif ($m.StartsWith('STOP:')) { Write-Host "`n$($m.Substring(5))"; if (-not $st.result) { $st.result = 'failed' }; if (-not $st.error) { $st.error = ($m.Substring(5) -split "`n")[0] }; $code = 1 }
  else { Write-Host "`nUpdate failed: $m"; $st.result = 'failed'; $st.error = $m; $code = 1 }
} finally {
  if ($journal) {   # the swap did not finish (an error, or Ctrl+C): put the previous files back
    Write-Host "`nThe update stopped part-way. Putting the previous files back..."
    Restore-Journal $journal $figs
    Remove-Item -LiteralPath $journalPath -Force -ErrorAction SilentlyContinue
    if ($sdir) { try { Remove-Tree $sdir } catch {} }
    Write-Host 'The previous version was restored; your figures were not touched.'
    $st.result = 'failed, previous version restored'; if (-not $st.error) { $st.error = 'interrupted' }; $code = 1
  }
  elseif (-not $done -and $sdir) { try { Remove-Tree $sdir } catch {} }   # stopped while staging: nothing was swapped
  if ($z) { try { $z.Dispose() } catch {} }
  if ($tmp -and (Test-Path -LiteralPath $tmp)) { try { Remove-Tree $tmp } catch {} }
}
$asked = $false
if (@('cancelled', 'checked', 'not started', 'already up to date') -notcontains $st.result -and $st.result) {
  $report = Get-ReportUrl $st
  Write-Host "`nPlease tell me how the update went, even if it worked (needs a free GitHub account):"
  Write-Host "  $report"
  if (Test-Interactive) {
    $asked = $true
    if ((Ask 'Type O and press Enter to open this page in your browser, or just press Enter to close').Trim().ToLower() -eq 'o') { Start-Process $report }
  }
}
if ($Pause -and -not $asked -and (Test-Interactive)) { Ask "`nPress Enter to close" | Out-Null }
exit $code
