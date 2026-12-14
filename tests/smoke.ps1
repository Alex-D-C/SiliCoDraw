# Smoke test for Windows (PowerShell 5.1 or 7), run by .github/workflows/test.yml on every push and by hand:
#   powershell -NoProfile -ExecutionPolicy Bypass -File tests\smoke.ps1
# Checks the built-in PowerShell server (page, save, history, file list, refusal of cross-site writes) and the
# updater's dry run. Exit code 0 = everything passed. Its servers keep their figures in folders of their own in the temporary
# folder (never this folder's figures, history, assets or exports), removed at the end.
#   -Root <folder>  the SiliCoDraw folder (default: the nearest folder above this script with serve.ps1)
#   -Port <n>       (default: a free port)   -Offline: skip the updater check (needs github.com)
param([int]$Port = 0, [switch]$Offline, [string]$Root = '')
$root = $Root
if (-not $root) { $root = Split-Path $PSScriptRoot -Parent; while ($root -and -not (Test-Path (Join-Path $root 'serve.ps1'))) { $root = Split-Path $root -Parent } }
if (-not $root -or -not (Test-Path (Join-Path $root 'serve.ps1'))) { Write-Host '  FAIL  no SiliCoDraw folder (serve.ps1) found; pass -Root'; exit 1 }
if ($Port -le 0) { $t = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), 0; $t.Start(); $Port = $t.LocalEndpoint.Port; $t.Stop() }
$nm = 'zz-smoke-' + (Get-Random -Maximum 999999)   # the run's id: its figure's name and its temporary folders
# (2026-11-20) a figures folder of the run's own, removed at the end (also on failure), as browser.ps1 has: the checks never write into
# this folder's figures, history, assets or exports (they did with -data set to this folder). The program files still come from $root
$data = Join-Path ([IO.Path]::GetTempPath()) "silicodraw-data-$nm"
# (item 42) a settings folder of the run's own, as smoke.sh's home: its servers keep this user's server id and the records of placements in
# %LOCALAPPDATA%\SiliCoDraw, and a server started without -data makes the one-time move of the record there, which must never use up the real one's
$laReal = $env:LOCALAPPDATA; $env:LOCALAPPDATA = Join-Path ([IO.Path]::GetTempPath()) "silicodraw-$nm-appdata"; New-Item -ItemType Directory -Force $env:LOCALAPPDATA | Out-Null
$fail = 0
function Ok($m) { Write-Host "  ok    $m" }
function Bad($m) { Write-Host "  FAIL  $m"; $script:fail = 1 }
function Code($method, $url, $body, $headers) {
  try { $r = Invoke-WebRequest -Uri $url -Method $method -Body $body -Headers $headers -UseBasicParsing -TimeoutSec 10; return [int]$r.StatusCode }
  catch { if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode } return -1 }
}
Write-Host "SiliCoDraw smoke test (Windows, PowerShell $($PSVersionTable.PSVersion)), folder: $root"
Write-Host "  figures: $data (removed at the end)"
# a PC whose IT policy restricts PowerShell (ConstrainedLanguage): serve.ps1 says so and stops (it waits 15 s for the reader, so it runs beside the other checks; looked at near the end)
$clmOut = Join-Path ([IO.Path]::GetTempPath()) "silicodraw-$nm-clm.txt"; $clmPort = 0
try { $q0 = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), 0; $q0.Start(); $clmPort = $q0.LocalEndpoint.Port; $q0.Stop() } catch {}
$clm = Start-Process powershell -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', "`"`$ExecutionContext.SessionState.LanguageMode = 'ConstrainedLanguage'; & '$($root.Replace("'", "''"))\serve.ps1' -port $clmPort`"" -PassThru -WindowStyle Hidden -RedirectStandardOutput $clmOut
try { $null = $clm.Handle } catch {}   # (kept, so its exit code can be read once it ended)
$srv = $null
try {
  foreach ($d in @('assets', 'exports')) { New-Item -ItemType Directory -Force (Join-Path $data $d) | Out-Null }   # an empty figures folder, as a new installation has
  $srv = Start-Process powershell -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$root\serve.ps1`"", '-port', $Port, '-data', "`"$data`"" -PassThru -WindowStyle Hidden
  $up = $false
  for ($i = 0; $i -lt 60 -and -not $up; $i++) { Start-Sleep -Milliseconds 250; $up = (Code GET "http://localhost:$Port/api/files") -eq 200 }
  if ($up) { Ok 'server started' } else { Bad 'server did not start' }
  $page = try { (Invoke-WebRequest "http://localhost:$Port/" -UseBasicParsing).Content } catch { '' }
  if ($page -match '<title>SiliCoDraw</title>') { Ok 'editor page served' } else { Bad 'editor page not served' }
  $fig = '{"version":4,"w":400,"h":300,"bg":"#ffffff","objects":[{"id":"t","type":"text","x":20,"y":40,"text":"smoke"}]}'
  $c = Code POST "http://localhost:$Port/$nm.json" $fig; if ($c -eq 204) { Ok 'save a figure' } else { Bad "save a figure (HTTP $c)" }
  $back = try { (Invoke-WebRequest "http://localhost:$Port/$nm.json" -UseBasicParsing).Content } catch { '' }
  if ($back -match '"smoke"') { Ok 'read it back' } else { Bad 'read it back' }
  $tg = try { (Invoke-WebRequest "http://localhost:$Port/$nm.json" -UseBasicParsing).Headers['ETag'] } catch { '' }
  $c = try { (Invoke-WebRequest "http://localhost:$Port/$nm.json" -UseBasicParsing -Headers @{ 'If-None-Match' = $tg }).StatusCode } catch { [int]$_.Exception.Response.StatusCode }
  if ($tg -and $c -eq 304) { Ok 'unchanged figure: 304' } else { Bad "unchanged figure with If-None-Match (HTTP $c)" }
  Code POST "http://localhost:$Port/$nm.json" $fig | Out-Null
  if (Get-ChildItem -LiteralPath "$data\history\$nm" -Filter *.json -ErrorAction SilentlyContinue) { Ok 'history snapshot' } else { Bad 'no history snapshot' }
  $list = try { (Invoke-WebRequest "http://localhost:$Port/api/files" -UseBasicParsing).Content } catch { '' }
  if ($list -match "$nm.json") { Ok 'file list' } else { Bad 'file list' }
  # (item 109) every name api/files lists opens: a figure file whose name the servers' name rule refuses (a Dropbox conflict copy "fig (Ann's conflicted copy
  # 2026-12-10).json", "fig (1).json", "fig copy.json") was listed and answered 404. Only api/files?scope=unopenable lists it, with where it is ('', archive, trash),
  # and Home names it in a note; the rule itself is not widened (the Dropbox name still answers 404). OneDrive's and Syncthing's conflict names are figure names
  # and open. No folder named x.json, no name starting with a dot in either list. smoke.sh checks serve.py and serve.ps1 (pwsh on Linux) the same way
  $ar109 = Join-Path $data 'archive'; $arNew109 = -not (Test-Path -LiteralPath $ar109); $dir109 = Join-Path $data 'zz-c-dir.json'
  New-Item -ItemType Directory -Force $ar109, $dir109 | Out-Null
  $f109 = @("zz-c (Ann's conflicted copy 2026-12-10).json", 'zz-c-DESKTOP-AB12CD.json', 'zz-c.sync-conflict-20261210-123456-ABCDEFG.json', 'zz-c (1).json', 'zz-c copy.json', '._zz-c.json', "archive\zz-a (Ann's conflicted copy 2026-12-10).json")
  foreach ($n in $f109) { [IO.File]::WriteAllText((Join-Path $data $n), '{"version":4,"objects":[]}') }
  function Get-Names109($q) {   # the names of one list that this check made (zz-c..., zz-a..., ._zz-c...), with @where when the list gives it
    $x = $null; try { $x = (Invoke-WebRequest "http://localhost:$Port/api/files$q" -UseBasicParsing -TimeoutSec 10).Content | ConvertFrom-Json } catch {}
    (@(foreach ($e in $x) { if ($null -ne $e -and "$($e.name)" -match '^(zz-c|zz-a|\._zz)') { $w = ''; if ($e.PSObject.Properties['where']) { $w = '@' + $e.where }; "$($e.name)$w" } }) -join ',')
  }
  $r109 = @((Get-Names109 ''), (Get-Names109 '?scope=archive'), (Get-Names109 '?scope=unopenable')) -join ' | '
  $x109 = "zz-c-DESKTOP-AB12CD.json,zz-c.sync-conflict-20261210-123456-ABCDEFG.json |  | zz-c (1).json@,zz-c (Ann's conflicted copy 2026-12-10).json@,zz-c copy.json@,zz-a (Ann's conflicted copy 2026-12-10).json@archive"
  $l109 = $null; try { $l109 = (Invoke-WebRequest "http://localhost:$Port/api/files" -UseBasicParsing -TimeoutSec 10).Content | ConvertFrom-Json } catch {}
  $o109 = @(foreach ($e in $l109) { if ($null -ne $e) { $c = Code GET ("http://localhost:$Port/" + [Uri]::EscapeDataString("$($e.name)")); if ($c -ne 200) { "$($e.name):$c" } } })
  $d109 = Code GET ("http://localhost:$Port/" + [Uri]::EscapeDataString("zz-c (Ann's conflicted copy 2026-12-10).json"))
  if ($r109 -eq $x109 -and @($l109).Count -gt 0 -and $o109.Count -eq 0 -and $d109 -eq 404) { Ok "a sync program's conflict copy: every name api/files lists opens; a name the rule refuses (Dropbox's) is listed only by scope=unopenable, for Home's note; OneDrive's and Syncthing's open (item 109)" }
  else { Bad "conflict copies (item 109): $r109 / not opened: $($o109 -join ' ') / Dropbox's name: $d109" }
  foreach ($n in $f109) { Remove-Item -LiteralPath (Join-Path $data $n) -Force -ErrorAction SilentlyContinue }
  Remove-Item -LiteralPath $dir109 -Force -ErrorAction SilentlyContinue; if ($arNew109) { Remove-Item -LiteralPath $ar109 -Recurse -Force -ErrorAction SilentlyContinue }
  $c = Code POST "http://localhost:$Port/$nm-evil.json" $fig @{ Origin = 'https://evil.example' }; if ($c -eq 403) { Ok 'refuses writes from other websites' } else { Bad "accepted a cross-site write (HTTP $c)" }
  # writes only from the editor's own origin (scheme, name and this port); a tool without Origin as before (the saves above); a foreign Host never
  $c = Code POST "http://localhost:$Port/$nm.json" $fig @{ Origin = "http://localhost:$Port"; 'Sec-Fetch-Site' = 'same-origin' }; if ($c -eq 204) { Ok 'accepts writes from the editor''s own page (same port)' } else { Bad "refused a write from its own page (HTTP $c)" }
  $c = Code POST "http://localhost:$Port/$nm-evil.json" $fig @{ Origin = "http://localhost:$($Port + 1)" }; if ($c -eq 403) { Ok 'refuses writes from another port of this computer' } else { Bad "accepted a write from another localhost port (HTTP $c)" }
  $c = Code POST "http://localhost:$Port/api/move?file=$nm.json&from=&to=trash" '' @{ Origin = 'http://127.0.0.1:1234' }; if ($c -eq 403) { Ok 'refuses moving a figure from another local page' } else { Bad "moved a figure for another local page (HTTP $c)" }
  $c = Code POST "http://localhost:$Port/$nm-evil.json" $fig @{ 'Sec-Fetch-Site' = 'same-site' }; if ($c -eq 403) { Ok 'refuses a browser write marked same-site (another port)' } else { Bad "accepted a same-site write (HTTP $c)" }
  $c = Code POST "http://localhost:$Port/api/quit" '' @{ Origin = "http://localhost:$($Port + 1)" }; $up2 = (Code GET "http://localhost:$Port/api/storage?brief=1") -eq 200; if ($c -eq 403 -and $up2) { Ok 'another local page cannot quit it' } else { Bad "quit from another local page (HTTP $c, still up: $up2)" }
  $c = Code GET "http://localhost:$Port/api/storage?brief=1" $null @{ Host = "evil.example:$Port" }; if ($c -ge 400) { Ok "refuses a foreign Host ($c)" } else { Bad "answered a foreign Host (HTTP $c)" }
  $c = Code PUT "http://localhost:$Port/$nm.json" $fig; if ($c -eq 405) { Ok 'PUT is refused (405)' } else { Bad "PUT answered $c" }
  if ((Test-Path -LiteralPath "$data\$nm-evil.json") -or (Test-Path -LiteralPath "$root\$nm-evil.json")) { Bad 'a refused write left a file' }
  $c = Code POST "http://localhost:$Port/figure-editor.html" 'x'; if ($c -ne 204 -and -not (Test-Path -LiteralPath "$data\figure-editor.html")) { Ok "cannot overwrite the editor ($c)" } else { Bad "editor file was writable ($c)" }
  # (privacy, round 5, F6) Delete for good with its leftovers, as smoke.sh: the plan, the removal, a shared picture and another figure's export stay; in doubt nothing goes
  foreach ($d in @('trash', 'archive', "history\$nm-del")) { New-Item -ItemType Directory -Force (Join-Path $data $d) | Out-Null }
  $u8 = New-Object Text.UTF8Encoding($false); $pf = { param($rel, $txt) [IO.File]::WriteAllText((Join-Path $data $rel), $txt, $u8) }
  & $pf "trash\$nm-del.json" ('{"version":4,"objects":[{"id":"a","type":"image","src":"assets/' + $nm + '-only.png"},{"id":"b","type":"image","src":"assets/' + $nm + '-shared.png"}]}')
  & $pf "history\$nm-del\1.json" ('{"version":4,"objects":[{"id":"a","type":"image","src":"assets/' + $nm + '-hist.png"}]}')
  & $pf "$nm-keep.json" ('{"version":4,"objects":[{"id":"b","type":"image","src":"assets/' + $nm + '-shared.png"}]}')
  foreach ($f in @('only', 'shared', 'hist')) { & $pf "assets\$nm-$f.png" 'x' }; foreach ($f in @("$nm-del.png", "$nm-del-slide-2.pdf", "$nm-keep.png")) { & $pf "exports\$f" 'x' }
  $plan = try { (Invoke-WebRequest "http://localhost:$Port/api/delete-plan?file=$nm-del.json" -Method POST -Body '' -UseBasicParsing -TimeoutSec 20).Content } catch { "$_" }
  if ($plan -eq ('{"assets": [["' + $nm + '-hist.png", 1], ["' + $nm + '-only.png", 1]], "exports": [["' + $nm + '-del-slide-2.pdf", 1], ["' + $nm + '-del.png", 1]], "doubt": []}')) { Ok 'delete for good: the plan names its own pictures and exports only' } else { Bad "delete for good: plan $plan" }
  $c = Code POST "http://localhost:$Port/api/delete-plan?file=$nm-del.json" '' @{ Origin = 'https://evil.example' }; if ($c -eq 403) { Ok 'delete for good: another page cannot ask for the plan' } else { Bad "delete-plan for another page (HTTP $c)" }
  $ans = try { (Invoke-WebRequest "http://localhost:$Port/api/delete?file=$nm-del.json&with=leftovers" -Method POST -Body '' -UseBasicParsing -TimeoutSec 20).Content } catch { "$_" }
  if ($ans -eq '{"assets": 2, "exports": 2, "bytes": 4, "doubt": []}' -and -not (Test-Path -LiteralPath "$data\assets\$nm-only.png") -and -not (Test-Path -LiteralPath "$data\exports\$nm-del.png") -and (Test-Path -LiteralPath "$data\assets\$nm-shared.png") -and (Test-Path -LiteralPath "$data\exports\$nm-keep.png")) { Ok "delete for good: its pictures and exports go, a shared one and another figure's export stay" } else { Bad "delete for good with leftovers: $ans" }
  & $pf "trash\$nm-d2.json" ('{"version":4,"objects":[{"id":"a","type":"image","src":"assets/' + $nm + '-shared.png"}]}'); [IO.File]::WriteAllBytes((Join-Path $data "archive\$nm-bad.json"), [byte[]](255, 254)); Remove-Item -LiteralPath (Join-Path $data "$nm-keep.json")
  $ans = try { (Invoke-WebRequest "http://localhost:$Port/api/delete?file=$nm-d2.json&with=leftovers" -Method POST -Body '' -UseBasicParsing -TimeoutSec 20).Content } catch { "$_" }; Remove-Item -LiteralPath (Join-Path $data "archive\$nm-bad.json")
  if ($ans -eq ('{"assets": 0, "exports": 0, "bytes": 0, "doubt": ["archive/' + $nm + '-bad.json cannot be read"]}') -and (Test-Path -LiteralPath "$data\assets\$nm-shared.png")) { Ok 'delete for good: in doubt (a figure that cannot be read) no picture goes' } else { Bad "delete for good in doubt: $ans" }
  # files of the figures folder are served sandboxed (an SVG with a script that came in with a .zip must not run as the editor's page); the editor itself is not: it has a policy of its own (only its own scripts)
  $svgOk = (Code POST "http://localhost:$Port/assets/$nm.svg" '<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>') -eq 204
  $hs = try { (Invoke-WebRequest "http://localhost:$Port/assets/$nm.svg" -UseBasicParsing -TimeoutSec 10).Headers } catch { $null }
  $hf = try { (Invoke-WebRequest "http://localhost:$Port/$nm.json" -UseBasicParsing -TimeoutSec 10).Headers } catch { $null }
  $he = try { (Invoke-WebRequest "http://localhost:$Port/" -UseBasicParsing -TimeoutSec 10).Headers } catch { $null }
  if ($svgOk -and $hs -and "$($hs['Content-Security-Policy'])" -match '^sandbox;' -and $hs['X-Content-Type-Options'] -eq 'nosniff' -and "$($hf['Content-Security-Policy'])" -match '^sandbox;' -and $he -and "$($he['Content-Security-Policy'])" -match "^default-src 'self'; script-src 'self' 'sha256-") { Ok 'files of the figures folder are served sandboxed (nosniff); the editor is not, it has its own policy (its scripts by hash)' } else { Bad "sandbox headers: svg '$($hs['Content-Security-Policy'])' figure '$($hf['Content-Security-Policy'])' editor '$($he['Content-Security-Policy'])'" }
  # (a name starting with a dot in the program folder: checked on the copy below, which has a program folder of its own)
  # icon packs (icon-expansions\): the index and, for every pack, its names, license and attribution are served
  $ix = try { (Invoke-WebRequest "http://localhost:$Port/icon-expansions/index.json" -UseBasicParsing -TimeoutSec 10).Content | ConvertFrom-Json } catch { $null }
  if ($ix -and @($ix.packs).Count -ge 1) {
    $lost = @($ix.packs | Where-Object { $id = $_.id; @('pack.json', 'names.json', 'preview.json', 'LICENSE.txt', 'ATTRIBUTION.md') | Where-Object { (Code GET "http://localhost:$Port/icon-expansions/$id/$_") -ne 200 } } | ForEach-Object { $_.id })
    if ($lost.Count -eq 0) { Ok "icon packs served: $(@($ix.packs).Count), each with its license and attribution" } else { Bad "icon pack with a file missing: $($lost -join ', ')" }
  } else { Bad 'icon-expansions/index.json not served' }
  # the app icon (brand\): served with the content type each kind needs
  $want = [ordered]@{ 'icon.svg' = 'image/svg+xml'; 'icon-small.svg' = 'image/svg+xml'; 'lockup.svg' = 'image/svg+xml'; 'icon-180.png' = 'image/png'; 'social-preview.png' = 'image/png'; 'icon.ico' = 'image/x-icon'; 'SiliCoDraw.icns' = 'image/icns' }
  $wrong = @($want.Keys | Where-Object { $ct = try { (Invoke-WebRequest "http://localhost:$Port/brand/$_" -UseBasicParsing -TimeoutSec 10).Headers['Content-Type'] } catch { '' }; -not "$ct".StartsWith($want[$_]) })
  if ($wrong.Count -eq 0) { Ok "app icon served: $($want.Count) files of brand/ with their content types" } else { Bad "brand/ files missing or with a wrong content type: $($wrong -join ', ')" }
  # in a git checkout: the software JSON files are not ignored (*.json in .gitignore is for the user's figures), so they reach GitHub, the updater and CI
  if ((Test-Path (Join-Path $root '.git')) -and (Get-Command git -ErrorAction SilentlyContinue)) { $ign = @(git -C $root check-ignore notices/notices.json examples/pathway.json icon-expansions/index.json 2>$null); if ($ign.Count) { Bad "ignored by .gitignore, so never committed: $($ign -join ', ')" } else { Ok 'software JSON files are not ignored by git' } }
  # the notice board on Home (notices\): its list as JSON with tips and news, its pictures as SVG
  $nb = try { [Text.Encoding]::UTF8.GetString((Invoke-WebRequest "http://localhost:$Port/notices/notices.json" -UseBasicParsing -TimeoutSec 10).RawContentStream.ToArray()) | ConvertFrom-Json } catch { $null }
  $nct = try { (Invoke-WebRequest "http://localhost:$Port/notices/home.svg" -UseBasicParsing -TimeoutSec 10).Headers['Content-Type'] } catch { '' }
  if ($nb -and @($nb.tips).Count -gt 0 -and @($nb.news).Count -gt 0 -and "$nct".StartsWith('image/svg+xml')) { Ok "notice board served: notices/notices.json ($(@($nb.tips).Count) tips, $(@($nb.news).Count) news) and its pictures" } else { Bad 'notices/notices.json or its pictures not served' }
} finally {
  if ($srv -and -not $srv.HasExited) { Stop-Process -Id $srv.Id -Force -ErrorAction SilentlyContinue }
  # the run's figures folder with everything the checks wrote (a stopped server may hold a file for a moment)
  for ($i = 0; $i -lt 10 -and (Test-Path -LiteralPath $data); $i++) { Remove-Item -LiteralPath $data -Recurse -Force -ErrorAction SilentlyContinue; if (Test-Path -LiteralPath $data) { Start-Sleep -Milliseconds 500 } }
}
# the figures folder: in a copy of the server of its own, so a folder you chose is left alone
$tmpD = Join-Path ([IO.Path]::GetTempPath()) "silicodraw-$nm"; $app = Join-Path $tmpD 'app'; $cloud = Join-Path $tmpD 'Sync folder\SiliCoDraw'
$srv2 = $null
function Start-Copy { $q = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), 0; $q.Start(); $script:P2 = $q.LocalEndpoint.Port; $q.Stop()
  $script:srv2 = Start-Process powershell -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$app\serve.ps1`"", '-port', $script:P2 -PassThru -WindowStyle Hidden
  $u = $false; for ($i = 0; $i -lt 60 -and -not $u; $i++) { Start-Sleep -Milliseconds 250; $u = (Code GET "http://localhost:$($script:P2)/api/storage?brief=1") -eq 200 }; return $u }
function Stop-Copy { if ($script:srv2 -and -not $script:srv2.HasExited) { Stop-Process -Id $script:srv2.Id -Force -ErrorAction SilentlyContinue; Start-Sleep -Milliseconds 300 } }
function Get-Json($p) { try { (Invoke-WebRequest "http://localhost:$($script:P2)/$p" -UseBasicParsing -TimeoutSec 10).Content | ConvertFrom-Json } catch { $null } }
try {
  New-Item -ItemType Directory -Force $app | Out-Null; Copy-Item (Join-Path $root 'serve.ps1') $app
  $fakeSync = Join-Path $tmpD 'OneDrive - Test'; New-Item -ItemType Directory -Force $fakeSync | Out-Null; $oldOD = $env:OneDrive; $env:OneDrive = $fakeSync   # a sync app's folder it must find
  if (Start-Copy) { Ok 'figures folder: a server of its own' } else { Bad 'figures folder: server did not start' }
  # what a page is never given though it lies in the program folder: names starting with a dot (.git, .silicodraw-folder), dev\ (but dev\web\), updates\
  # (2026-11-20) tried in this copy's program folder, so nothing is written into the SiliCoDraw folder itself
  [IO.File]::WriteAllText((Join-Path $app ".zz-smoke-$nm.txt"), 'withheld')
  $ch = Code GET "http://localhost:$P2/.zz-smoke-$nm.txt"; Remove-Item -LiteralPath (Join-Path $app ".zz-smoke-$nm.txt") -ErrorAction SilentlyContinue
  if ($ch -eq 404) { Ok 'a file under a name starting with a dot is withheld (404)' } else { Bad "a file under a name starting with a dot was served ($ch)" }
  # (round 4, C9) the updater's list of the program files it installed: never given to a page
  $lu = Join-Path $app 'updates'; $lf = Join-Path $lu 'installed-files.txt'; $lhad = Test-Path -LiteralPath $lf
  if (-not $lhad) { New-Item -ItemType Directory -Force $lu | Out-Null; [IO.File]::WriteAllText($lf, "SiliCoDraw installed files 1`n") }
  $ch = "$(Code GET "http://localhost:$P2/updates/installed-files.txt") $(Code GET "http://localhost:$P2/UPDATES/Installed-Files.txt")"
  if (-not $lhad) { Remove-Item -LiteralPath $lu -Recurse -Force -ErrorAction SilentlyContinue }
  if ($ch -eq '404 404') { Ok 'the updater''s list of installed files is withheld (404)' } else { Bad "the updater's list of installed files was served ($ch)" }
  # no write goes through a junction or symbolic link (as no read does): with assets\ a junction, the editor took a picture for missing and overwrote the one where the link leads
  $away = Join-Path $tmpD 'elsewhere'; New-Item -ItemType Directory -Force $away | Out-Null; [IO.File]::WriteAllText((Join-Path $away 'photo.png'), 'mine'); $jn = @()
  try { foreach ($d in 'assets', 'exports') { New-Item -ItemType Junction -Path (Join-Path $app $d) -Target $away -ErrorAction Stop | Out-Null; $jn += (Join-Path $app $d) } } catch {}
  if ($jn.Count -eq 2) {
    $g = Code GET "http://localhost:$P2/assets/photo.png"; $a = Code POST "http://localhost:$P2/assets/photo.png" 'theirs'; $x = Code POST "http://localhost:$P2/exports/new.png" 'x'
    if ($g -eq 404 -and $a -eq 403 -and $x -eq 403 -and [IO.File]::ReadAllText((Join-Path $away 'photo.png')) -eq 'mine' -and -not (Test-Path -LiteralPath (Join-Path $away 'new.png'))) { Ok 'writes never go through a junction (assets, exports: 403, the file there unchanged)' } else { Bad "a write went through a junction (GET $g, POST assets $a, exports $x)" }
  } else { Write-Host '  skip  writes through a junction (no junction could be made here)' }
  foreach ($j in $jn) { [IO.Directory]::Delete($j) }   # the link only, never what it leads to
  $fl = Join-Path $app 'linked.json'; $made = $false; try { New-Item -ItemType SymbolicLink -Path $fl -Target (Join-Path $away 'photo.png') -ErrorAction Stop | Out-Null; $made = $true } catch {}
  if ($made) { $c = Code POST "http://localhost:$P2/linked.json" '{"objects":[]}'; if ($c -eq 403 -and [IO.File]::ReadAllText((Join-Path $away 'photo.png')) -eq 'mine') { Ok 'a figure that is a symbolic link is not written through (403)' } else { Bad "a figure write went through a symbolic link (HTTP $c)" }; Remove-Item -LiteralPath $fl -Force }
  else { Write-Host '  skip  a figure that is a symbolic link (this account cannot make one)' }
  $fig2 = '{"version":4,"w":400,"h":300,"bg":"#ffffff","objects":[{"id":"t","type":"text","x":20,"y":40,"text":"folder"}]}'
  $s = Get-Json 'api/storage'; if ($s -and $s.isDefault -and $s.canChange) { Ok 'figures folder: this folder by default' } else { Bad 'figures folder: api/storage' }
  $o = @($s.options | Where-Object { $_.path -eq $fakeSync.TrimEnd('\') }); if ($o.Count -eq 1 -and $o[0].name -eq 'OneDrive') { Ok 'figures folder: a sync app''s folder is found, as a name and a path' } else { Bad "figures folder: the sync folders: $(ConvertTo-Json -InputObject $s.options -Depth 4 -Compress)" }
  Code POST "http://localhost:$P2/before.json" $fig2 | Out-Null; Code POST "http://localhost:$P2/before.json" $fig2 | Out-Null
  $c = Code GET "http://localhost:$P2/...json"; $d = Code POST "http://localhost:$P2/...json" $fig2; if ($d -ne 204) { Ok 'a name that is only dots is no figure' } else { Bad 'a name that is only dots was saved' }
  $c = Code POST "http://localhost:$P2/api/storage?dir=$([Uri]::EscapeDataString($cloud))&copy=1" '' @{ Origin = 'https://evil.example' }; if ($c -eq 403) { Ok 'figures folder: another website cannot change it' } else { Bad "figures folder: changed from another website (HTTP $c)" }
  $c = Code POST "http://localhost:$P2/api/storage?dir=relative\path" ''; if ($c -eq 400) { Ok 'figures folder: a partial path is refused' } else { Bad "figures folder: partial path (HTTP $c)" }
  $c = Code POST "http://localhost:$P2/api/storage?dir=$([Uri]::EscapeDataString($cloud))&copy=1" ''; if ($c -eq 200 -and (Test-Path -LiteralPath (Join-Path $cloud 'before.json'))) { Ok 'figures folder: set, and the figures copied' } else { Bad "figures folder: set and copy (HTTP $c)" }
  if (Test-Path -LiteralPath (Join-Path $app 'before.json')) { Ok 'figures folder: the old copy stays' } else { Bad 'figures folder: the old copy went' }
  Code POST "http://localhost:$P2/after.json" $fig2 | Out-Null
  if ((Test-Path -LiteralPath (Join-Path $cloud 'after.json')) -and -not (Test-Path -LiteralPath (Join-Path $app 'after.json'))) { Ok 'figures folder: saves go there' } else { Bad 'figures folder: saved in the wrong place' }
  $n = Get-Content -Raw -LiteralPath (Join-Path $cloud 'before.json'); Code POST "http://localhost:$P2/assets/a.json" '{}' | Out-Null; if (Test-Path -LiteralPath (Join-Path $cloud 'assets\a.json')) { Ok 'figures folder: its assets go there too' } else { Bad 'figures folder: assets in the wrong place' }
  $page = Code GET "http://localhost:$P2/serve.ps1"; if ($page -eq 200) { Ok 'figures folder: program files stay served from the program folder' } else { Bad "figures folder: program file (HTTP $page)" }
  New-Item -ItemType Directory -Force (Join-Path $app 'icon-expansions') | Out-Null; '{"packs":[]}' | Set-Content -LiteralPath (Join-Path $app 'icon-expansions\index.json'); Code POST "http://localhost:$P2/assets/icon-packs.json" '{}' | Out-Null
  $page = Code GET "http://localhost:$P2/icon-expansions/index.json"; if ($page -eq 200 -and (Test-Path -LiteralPath (Join-Path $cloud 'assets\icon-packs.json')) -and -not (Test-Path -LiteralPath (Join-Path $app 'assets\icon-packs.json'))) { Ok 'figures folder: icon packs come from the program folder, what was imported is kept with the figures' } else { Bad "figures folder: icon packs (HTTP $page)" }
  Stop-Copy; if (Start-Copy) { $l = (Invoke-WebRequest "http://localhost:$P2/api/files" -UseBasicParsing).Content; if ($l -match 'after\.json') { Ok 'figures folder: remembered after a restart' } else { Bad 'figures folder: forgotten after a restart' } }
  $c = Code POST "http://localhost:$P2/api/storage?dir=$([Uri]::EscapeDataString($cloud))" '' @{ Origin = 'http://localhost:1234' }; if ($c -eq 403) { Ok 'figures folder: another page on this computer cannot change it' } else { Bad "figures folder: changed from another local page (HTTP $c)" }
  $c = Code GET "http://localhost:$P2/not-there.json"; if ($c -eq 404) { Ok 'figures folder: a figure not there: 404' } else { Bad "figures folder: not there (HTTP $c)" }
  Stop-Copy; Rename-Item -LiteralPath $cloud 'moved away'; if (Start-Copy) { $s = Get-Json 'api/storage'; if ($s.missing -and -not (Test-Path -LiteralPath $cloud)) { Ok 'figures folder: gone at the start: says so, and no empty folder appears' } else { Bad 'figures folder: gone: not reported' } }
  $c = Code GET "http://localhost:$P2/before.json"; $d = Code POST "http://localhost:$P2/before.json" $fig2; $e = Code POST "http://localhost:$P2/exports/a.png" 'x'; if ($c -eq 503 -and $d -eq 503 -and $e -eq 503 -and -not (Test-Path -LiteralPath $cloud)) { Ok 'figures folder: while gone: figures wait (503), nothing goes elsewhere' } else { Bad "figures folder: while gone: read $c, save $d, export $e" }
  if ((Get-Content -Raw -LiteralPath (Join-Path $app 'before.json')) -notmatch 'changed') { Ok 'figures folder: while gone: the old copies are not touched' } else { Bad 'figures folder: while gone: an old copy changed' }
  Rename-Item -LiteralPath (Join-Path (Split-Path $cloud -Parent) 'moved away') (Split-Path $cloud -Leaf); $c = Code GET "http://localhost:$P2/before.json"; if ($c -eq 200) { Ok 'figures folder: back by itself, no restart' } else { Bad "figures folder: not back (HTTP $c)" }
  Remove-Item -LiteralPath (Join-Path $cloud 'trash') -Recurse -Force -ErrorAction SilentlyContinue; [IO.File]::WriteAllText((Join-Path $cloud 'my figure (conflicted copy).json'), '{"objects":[]}')
  $other = Join-Path $tmpD 'Other [2026]'; $a = try { (Invoke-WebRequest "http://localhost:$P2/api/storage?dir=$([Uri]::EscapeDataString($other))&copy=1" -Method POST -UseBasicParsing).Content | ConvertFrom-Json } catch { $null }
  if ($a -and @($a.skipped) -contains 'my figure (conflicted copy).json') { Ok 'figures folder: a file with no figure''s name is reported as left behind' } else { Bad 'figures folder: left behind without a word' }
  $l = (Invoke-WebRequest "http://localhost:$P2/api/files" -UseBasicParsing).Content; if ($l -match 'before\.json') { Ok 'figures folder: a path with [ ] works' } else { Bad 'figures folder: a path with [ ] looks empty' }
  $quoted = [string][char]34 + $cloud + [char]34; $c = Code POST "http://localhost:$P2/api/storage?dir=$([Uri]::EscapeDataString($quoted))" ''; if ($c -eq 200) { Ok 'figures folder: a path pasted in quotes works' } else { Bad "figures folder: a path in quotes (HTTP $c)" }
  $c = Code POST "http://localhost:$P2/api/storage?dir=" ''; $s = Get-Json 'api/storage'; if ($c -eq 200 -and $s.isDefault -and -not (Test-Path -LiteralPath (Join-Path $app '.silicodraw-folder'))) { Ok 'figures folder: back to the program folder' } else { Bad "figures folder: back (HTTP $c)" }
  # File > Quit SiliCoDraw: POST api/quit from the editor's own page answers 204, then the server ends
  $c = Code POST "http://localhost:$P2/api/quit" '' @{ Origin = "http://localhost:$P2"; 'Sec-Fetch-Site' = 'same-origin' }
  for ($i = 0; $i -lt 40 -and -not $srv2.HasExited; $i++) { Start-Sleep -Milliseconds 250 }
  if ($c -eq 204 -and $srv2.HasExited -and (Code GET "http://localhost:$P2/api/storage?brief=1") -eq -1) { Ok 'quit: api/quit stops the server' } else { Bad "quit: HTTP $c, ended: $($srv2.HasExited)" }
} finally { $env:OneDrive = $oldOD; Stop-Copy; Remove-Item -LiteralPath $tmpD -Recurse -Force -ErrorAction SilentlyContinue }
# the server against attacks (2026-11-24, security round 3), as smoke.sh 3b: each check tries one and looks at the refusal, the headers and what must
# stay as it was. Servers of their own on free ports, figures in the temporary folder
function Get-FreePort { $q = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), 0; $q.Start(); $p = $q.LocalEndpoint.Port; $q.Stop(); $p }
# sends a request as written (a length that lies, a path Invoke-WebRequest would tidy up) and gives its status, -1 for none
# -Open (2026-12-03): the sending side stays open. A body shorter than its Content-Length followed by the end of the sending side is refused with 400 by
# http.sys itself, before serve.ps1 sees the request; kept open, the request reaches serve.ps1, which must answer from the declared length alone
function Raw($p, $text, [switch]$Open) {
  try {
    $tc = New-Object Net.Sockets.TcpClient('127.0.0.1', $p); $tc.ReceiveTimeout = 15000; $st = $tc.GetStream()
    $b = [Text.Encoding]::GetEncoding(28591).GetBytes($text); $st.Write($b, 0, $b.Length); if (-not $Open) { $tc.Client.Shutdown([Net.Sockets.SocketShutdown]::Send) }
    $buf = New-Object byte[] 64; $n = 0; try { while ($n -lt 64) { $k = $st.Read($buf, $n, 64 - $n); if ($k -le 0) { break }; $n += $k } } catch {}
    $tc.Close(); $a = [Text.Encoding]::ASCII.GetString($buf, 0, $n)
    if ($a -match '^HTTP/1\.\d (\d{3})') { [int]$Matches[1] } else { -1 }
  } catch { -1 }
}
function Get-Raw($p, $path) { Raw $p "GET /$path HTTP/1.1`r`nHost: localhost:$p`r`nConnection: close`r`n`r`n" }
function Wait-Up($p) { for ($i = 0; $i -lt 60; $i++) { Start-Sleep -Milliseconds 250; if ((Code GET "http://localhost:$p/api/storage?brief=1") -eq 200) { return $true } }; $false }
function Start-Srv($dir, $p, $more) { $s = Start-Process powershell -ArgumentList (@('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$dir\serve.ps1`"", '-port', $p) + @($more)) -PassThru -WindowStyle Hidden; try { $null = $s.Handle } catch {}; $s }
function Get-Exit($s) { if ($s.WaitForExit(30000)) { $s.ExitCode } else { Stop-Process -Id $s.Id -Force -ErrorAction SilentlyContinue; 'still running' } }
$aD = Join-Path ([IO.Path]::GetTempPath()) "silicodraw-$nm-attacks"; $d4 = Join-Path $aD 'data'; $a3 = Join-Path $aD 'app'; $s4 = $null; $s5 = $null
try {
  foreach ($d in @("$d4\assets", "$d4\trash", $a3, "$aD\outside")) { New-Item -ItemType Directory -Force $d | Out-Null }; Copy-Item (Join-Path $root 'serve.ps1') $a3
  $P4 = Get-FreePort; $s4 = Start-Srv $root $P4 @('-data', "`"$d4`""); if (-not (Wait-Up $P4)) { Bad 'attacks: the server did not start' }
  $svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'; Code POST "http://localhost:$P4/assets/e.svg" $svg | Out-Null
  # security round 4, C7: the test suite (tests\, whose page runs the whole suite against the figures folder served) only from a server started with -test
  $r = @(@('tests/run.html', 'tests/editor-tests.js', 'tests/peek.js', 'TESTS/run.html', 'release/tests/run.html') | ForEach-Object { Code GET "http://localhost:$P4/$_" })
  $P9 = Get-FreePort; $s9 = Start-Srv $root $P9 @('-data', "`"$d4`"", '-test'); $r9 = 'no server'
  if (Wait-Up $P9) { $r9 = "$(Code GET "http://localhost:$P9/tests/run.html") $(Code GET "http://localhost:$P9/tests/peek.js")" }; if ($s9 -and -not $s9.HasExited) { Stop-Process -Id $s9.Id -Force -ErrorAction SilentlyContinue }
  if (($r -join ' ') -eq '404 404 404 404 404' -and $r9 -eq '200 200') { Ok "attacks: tests\ is served only by a server started with -test ($($r -join ' '); with -test: $r9)" } else { Bad "attacks: tests\ without -test: $($r -join ' '); with -test: $r9" }
  # round 4 red team, R5: a script or style in the figures folder (it came in with a zip or a sync folder) is served as text with nosniff, so the
  # editor's page cannot run it ('self'); the program's own scripts stay scripts
  foreach ($f in @('e.js', 'e.mjs', 'e.css')) { [IO.File]::WriteAllText((Join-Path $d4 "assets\$f"), 'document.title="ran"') }
  $r5 = @(foreach ($f in @('e.js', 'e.mjs', 'e.css')) { try { $w = Invoke-WebRequest "http://localhost:$P4/assets/$f" -UseBasicParsing -TimeoutSec 10; if ("$($w.Headers['Content-Type'])" -like 'text/plain*' -and "$($w.Headers['X-Content-Type-Options'])" -eq 'nosniff') { 'ok' } else { "${f}:$($w.Headers['Content-Type'])" } } catch { "${f}:$($_.Exception.Message)" } })
  $pj = try { "$((Invoke-WebRequest "http://localhost:$P4/lib/qrcode-generator/qrcode.min.js" -UseBasicParsing -TimeoutSec 10).Headers['Content-Type'])" } catch { '' }
  if (($r5 -join ' ') -eq 'ok ok ok' -and $pj -like 'text/javascript*') { Ok "attacks: .js, .mjs and .css of the figures folder are served as text (nosniff), the program's scripts as scripts" } else { Bad "attacks: scripts of the figures folder: $($r5 -join ' '); program script: $pj" }
  # privacy, round 5, N2: a GET from another site's page (Sec-Fetch-Site cross-site or same-site) gets the same 403 for every address, whether there or
  # not; a link from another site that opens the editor in a tab still works, and so do tools (no header), an address typed (none) and the editor itself
  [IO.File]::WriteAllText((Join-Path $d4 'there.json'), $fig)
  function Xs($site, $mode, $dest, $p) { Code GET "http://localhost:$P4/$p" $null @{ 'Sec-Fetch-Site' = $site; 'Sec-Fetch-Mode' = $mode; 'Sec-Fetch-Dest' = $dest } }
  $rx = @((Xs cross-site no-cors image there.json), (Xs cross-site no-cors image missing.json), (Xs same-site no-cors image assets/e.svg), (Xs cross-site no-cors script brand/icon-small.svg), (Xs cross-site cors empty api/files), (Xs cross-site cors empty 'api/history?file=there.json'), (Xs cross-site navigate document assets/e.svg), (Xs cross-site navigate iframe ''), (Code HEAD "http://localhost:$P4/there.json" $null @{ 'Sec-Fetch-Site' = 'cross-site' })) -join ' '
  $rx2 = @((Xs cross-site navigate document ''), (Xs cross-site navigate document '?file=there.json'), (Xs same-site navigate document 'figure-editor.html?file=x.json'), (Xs none navigate document there.json), (Xs same-origin cors empty there.json), (Code GET "http://localhost:$P4/there.json"), (Code GET "http://localhost:$P4/api/files")) -join ' '
  if ($rx -eq '403 403 403 403 403 403 403 403 403' -and $rx2 -eq '200 200 200 200 200 200 200') { Ok "privacy: another site's page cannot test what exists (403 alike: $rx); opening the editor from a link, tools, typed addresses and the editor itself still work ($rx2)" } else { Bad "privacy: cross-site probe: $rx (expected 403 x9); allowed: $rx2 (expected 200 x7)" }
  # privacy, round 5, N2 / N5: every answer says nosniff, Cross-Origin-Resource-Policy same-origin and Referrer-Policy same-origin (a 404 and a refusal too)
  $rh = @(foreach ($u in @('', 'there.json', 'api/files', 'api/storage?brief=1', 'missing.json', 'assets/e.svg', 'lib/qrcode-generator/qrcode.min.js', 'xs')) {
    $hh = $null; try { $hd = @{}; if ($u -eq 'xs') { $hd = @{ 'Sec-Fetch-Site' = 'cross-site' }; $u = 'there.json' }; $hh = (Invoke-WebRequest "http://localhost:$P4/$u" -Headers $hd -UseBasicParsing -TimeoutSec 10).Headers } catch { if ($_.Exception.Response) { $hh = $_.Exception.Response.Headers } }
    if ($hh -and "$($hh['X-Content-Type-Options'])" -eq 'nosniff' -and "$($hh['Cross-Origin-Resource-Policy'])" -eq 'same-origin' -and "$($hh['Referrer-Policy'])" -eq 'same-origin' -and "$($hh['Cross-Origin-Opener-Policy'])" -eq 'same-origin') { 'ok' } else { "/$u" } })
  if (($rh -join ' ') -eq 'ok ok ok ok ok ok ok ok') { Ok 'privacy: every answer carries nosniff (once), CORP same-origin, Referrer-Policy same-origin and COOP same-origin' } else { Bad "privacy: headers missing on: $($rh -join ' ')" }
  # item 17: the data sets in data\ (.csv only) are written, served as the user's files (text/csv, sandbox, nosniff), listed by api/files?scope=data and
  # deleted for good by api/delete?scope=data; another type there is no file (404) (the link case needs a junction: a hand test on Windows)
  $dr = @((Code POST "http://localhost:$P4/data/t.csv" "g,v`na,1"), (Code POST "http://localhost:$P4/data/t.json" '{}'))
  try { $w = Invoke-WebRequest "http://localhost:$P4/data/t.csv" -UseBasicParsing -TimeoutSec 10; $dr += $(if ("$($w.Headers['Content-Type'])" -like 'text/csv*' -and "$($w.Headers['Content-Security-Policy'])" -like 'sandbox*' -and "$($w.Headers['X-Content-Type-Options'])" -eq 'nosniff') { 'served' } else { 'not-served' }) } catch { $dr += 'not-served' }
  try { $l = (Invoke-WebRequest "http://localhost:$P4/api/files?scope=data" -UseBasicParsing -TimeoutSec 10).Content; $dr += $(if ($l -match '"t\.csv"') { 'listed' } else { 'not-listed' }) } catch { $dr += 'not-listed' }
  $dr += @((Code POST "http://localhost:$P4/api/delete?scope=data&file=t.csv" 'x'), (Code POST "http://localhost:$P4/api/delete?scope=data&file=t.csv" 'x'))
  if (($dr -join ' ') -eq '204 404 served listed 204 409') { Ok 'data sets (item 17): data\<name>.csv written, served as the user''s file, listed, deleted for good; no other type' } else { Bad "data sets: $($dr -join ' ')" }
  # item 36, step 5: Home's files at their own paths (lab\, tables\, documents\, data\'s extra files), as smoke.sh's "Home's files" checks
  $tr = @(foreach ($tp in @('lab/notebook/2026/2026-11-27.json', 'lab/pictures/ab12cd34-picture.jpg', 'lab/trash/20261127T101010-ab12cd/data--x.csv', 'tables/t1.json', 'documents/journals/custom.json', 'data/set.analysis.json', 'data/set.test-2.json', 'data/set.import-1.kept', 'exports/sched.ics')) { Code POST "http://localhost:$P4/$tp" "{`"p`":`"$tp`"}" })
  $tr += $(if ([IO.File]::Exists("$d4\lab\notebook\2026\2026-11-27.json") -and [IO.File]::ReadAllText("$d4\lab\notebook\2026\2026-11-27.json") -eq '{"p":"lab/notebook/2026/2026-11-27.json"}') { 'on-disk' } else { 'not-on-disk' })
  try { $w = Invoke-WebRequest "http://localhost:$P4/tables/t1.json" -UseBasicParsing -TimeoutSec 10; $tr += $(if ("$($w.Headers['Content-Security-Policy'])" -like 'sandbox*' -and "$($w.Headers['X-Content-Type-Options'])" -eq 'nosniff' -and "$($w.Headers['Content-Type'])" -like 'application/json*') { 'served' } else { 'not-served' }) } catch { $tr += 'not-served' }
  try { $w = Invoke-WebRequest "http://localhost:$P4/exports/sched.ics" -UseBasicParsing -TimeoutSec 10; $tr += $(if ("$($w.Headers['Content-Type'])" -like 'text/calendar*') { 'ics' } else { 'no-ics' }) } catch { $tr += 'no-ics' }
  [IO.File]::WriteAllText("$d4\assets\tabs__lab__old.json", 'x'); [IO.File]::WriteAllText("$d4\assets\tabs__index.json", '{}'); [IO.File]::WriteAllText("$d4\assets\tabs__links.json", '{"v":1,"links":[]}'); [IO.File]::WriteAllText("$d4\data\set.csv", 'x')
  try { $tl = @((Invoke-WebRequest "http://localhost:$P4/api/files?scope=tabs" -UseBasicParsing -TimeoutSec 10).Content | ConvertFrom-Json | ForEach-Object { $_.name }) -join ' ' } catch { $tl = '' }
  $tr += $(if ($tl -ceq 'assets/tabs__lab__old.json data/set.analysis.json data/set.import-1.kept data/set.test-2.json documents/journals/custom.json lab/notebook/2026/2026-11-27.json lab/pictures/ab12cd34-picture.jpg lab/trash/20261127T101010-ab12cd/data--x.csv tables/t1.json') { 'listed' } else { "list: $tl" })
  $tr += @((Code POST "http://localhost:$P4/api/delete?scope=tabs&file=lab/trash/20261127T101010-ab12cd/data--x.csv" 'x'), (Code POST "http://localhost:$P4/api/delete?scope=tabs&file=lab/trash/20261127T101010-ab12cd/data--x.csv" 'x'), (Code POST "http://localhost:$P4/api/delete?scope=tabs&file=assets/tabs__index.json" 'x'), (Code POST "http://localhost:$P4/api/delete?scope=tabs&file=assets/TABS__index.json" 'x'), (Code POST "http://localhost:$P4/api/delete?scope=tabs&file=data/set.csv" 'x'), (Code POST "http://localhost:$P4/api/delete?scope=tabs&file=../x.json" 'x'), (Code POST "http://localhost:$P4/api/delete?scope=tabs&file=assets/tabs__links.json" 'x'), (Code POST "http://localhost:$P4/api/delete?scope=tabs&file=assets/TABS__links.json" 'x'))
  $tr += $(if (-not (Test-Path -LiteralPath "$d4\lab\trash\20261127T101010-ab12cd") -and (Test-Path -LiteralPath "$d4\lab\trash") -and [IO.File]::Exists("$d4\assets\tabs__index.json") -and [IO.File]::Exists("$d4\assets\tabs__links.json") -and [IO.File]::Exists("$d4\data\set.csv")) { 'pruned' } else { 'not-pruned' })
  if (($tr -join ' ') -eq '204 204 204 204 204 204 204 204 204 on-disk served ics listed 204 409 409 409 409 409 409 409 pruned') { Ok 'Home''s files (item 36): lab\, tables\, documents\, data\ extras and exports\*.ics written at their paths, served sandboxed, listed, deleted for good (not the index, the record of placements, a data set)' } else { Bad "Home's files: $($tr -join ' ')" }
  # (item 42) the record of placements: in the settings folder (%LOCALAPPDATA%\SiliCoDraw\placements\<the folder's key>.json), never the figures folder's own file
  # (d4\assets\tabs__links.json, written above, stands for one that came with the folder); the key is the same in serve.py (as smoke.sh)
  $rec = '{"v":1,"links":[{"t":"Ab12Cd34Ef56Gh78","tab":"tables","src":"tables/t.json","file":"f.json","el":"e1","at":""}]}'; $foreign = '{"v":1,"links":[]}'
  $ast42 = [Management.Automation.Language.Parser]::ParseFile((Join-Path $root 'serve.ps1'), [ref]$null, [ref]$null)
  . ([ScriptBlock]::Create((@($ast42.FindAll({ param($x) $x -is [Management.Automation.Language.FunctionDefinitionAst] -and @('Get-RealPath', 'Get-FolderKey') -contains $x.Name }, $false) | ForEach-Object { $_.Extent.Text }) -join "`n")))
  $pl = Join-Path $env:LOCALAPPDATA 'SiliCoDraw\placements'; $k42 = Get-FolderKey $d4
  $lr = @((Code GET "http://localhost:$P4/assets/tabs__links.json"), (Code POST "http://localhost:$P4/assets/tabs__links.json" $rec), (Code POST "http://localhost:$P4/assets/tabs__links.json" $rec @{ Origin = 'https://evil.example' }))
  $g42 = try { [Text.Encoding]::UTF8.GetString((Invoke-WebRequest "http://localhost:$P4/assets/TABS__links.json" -UseBasicParsing -TimeoutSec 10).RawContentStream.ToArray()) } catch { '' }
  $lr += $(if ($g42 -ceq $rec) { 'read' } else { "read: $g42" })
  $lr += $(if ([IO.File]::Exists("$pl\$k42.json") -and [IO.File]::ReadAllText("$pl\$k42.json") -ceq $rec) { 'kept' } else { "not-kept: $(@(Get-ChildItem -LiteralPath $pl -ErrorAction SilentlyContinue | ForEach-Object { $_.Name }) -join ',')" })
  $lr += $(if ([IO.File]::ReadAllText("$d4\assets\tabs__links.json") -ceq $foreign) { 'folder-untouched' } else { 'folder-changed' })
  $lr += $(if ((Get-FolderKey $d4.ToUpperInvariant()) -ceq $k42 -and (Get-FolderKey "$d4\") -ceq $k42) { 'key-ignores-case' } else { 'key-case' })
  if (($lr -join ' ') -eq '404 204 403 read kept folder-untouched key-ignores-case') { Ok 'record of placements (item 42): kept in the settings folder under the folder''s key (any letter case), never the folder''s own file' } else { Bad "record of placements: $($lr -join ' ')" }
  $pyx = @('python', 'py') | Where-Object { Get-Command $_ -ErrorAction SilentlyContinue } | Select-Object -First 1
  if ($pyx) {
    $kpy = Join-Path $aD 'key42.py'   # (a file: Windows PowerShell 5.1 passes the double quotes of a -c argument to a program broken)
    [IO.File]::WriteAllText($kpy, "import importlib.util, sys`nsys.dont_write_bytecode = True`ns = importlib.util.spec_from_file_location('srv', sys.argv[1]); m = importlib.util.module_from_spec(s); d = sys.argv[2]; sys.argv = ['serve.py']; s.loader.exec_module(m)`nprint(m.folder_key(d))`n")
    $kp = & $pyx $kpy (Join-Path $root 'serve.py') $d4 2>&1; $kpx = $LASTEXITCODE
    # (2026-12-10, laptop gate) Windows' Store stub answers to python without Python installed (exit 9009, "Python was not found ... Microsoft Store"): no Python here
    if ($kpx -eq 9009 -or "$kp" -match 'Microsoft Store|Python was not found') { Write-Host '  skip  record of placements: the key in serve.py (no Python here, only the Store stub)' }
    elseif ("$kp".Trim() -ceq $k42) { Ok 'record of placements: serve.py and serve.ps1 give a folder the same key (the same file)' } else { Bad "record of placements: key serve.py $kp, serve.ps1 $k42" }
  } else { Write-Host '  skip  record of placements: the key in serve.py (no Python here)' }
  # the one-time move, in a settings folder where it was not made yet: from the folder the server starts with by its own setting; a folder chosen later keeps its record out
  $la42 = $env:LOCALAPPDATA; $env:LOCALAPPDATA = Join-Path $aD 'appdata42'; New-Item -ItemType Directory -Force $env:LOCALAPPDATA | Out-Null
  $a42 = Join-Path $aD 'app42'; $m42 = Join-Path $aD 'mine42'; $t42 = Join-Path $aD 'theirs42'; $s42 = $null
  try {
    foreach ($d in @($a42, "$m42\assets", "$t42\assets")) { New-Item -ItemType Directory -Force $d | Out-Null }; Copy-Item (Join-Path $root 'serve.ps1') $a42
    [IO.File]::WriteAllText("$m42\assets\tabs__links.json", $rec); [IO.File]::WriteAllText("$t42\assets\tabs__links.json", $foreign); [IO.File]::WriteAllText("$a42\.silicodraw-folder", $m42)
    $P42 = Get-FreePort; $s42 = Start-Srv $a42 $P42 @(); $mv = @()
    if (Wait-Up $P42) {
      $g42 = try { [Text.Encoding]::UTF8.GetString((Invoke-WebRequest "http://localhost:$P42/assets/tabs__links.json" -UseBasicParsing -TimeoutSec 10).RawContentStream.ToArray()) } catch { '' }
      $pl2 = Join-Path $env:LOCALAPPDATA 'SiliCoDraw\placements'; $k2 = Get-FolderKey $m42
      $mv += $(if ($g42 -ceq $rec -and -not [IO.File]::Exists("$m42\assets\tabs__links.json") -and [IO.File]::Exists("$pl2\$k2.json") -and [IO.File]::Exists("$pl2\moved-from-folder")) { 'moved' } else { "not-moved: $g42" })
      $mv += @((Code POST "http://localhost:$P42/api/storage?dir=$([Uri]::EscapeDataString($t42))" ''), (Code GET "http://localhost:$P42/assets/tabs__links.json"))
      $mv += $(if ([IO.File]::ReadAllText("$t42\assets\tabs__links.json") -ceq $foreign -and -not [IO.File]::Exists("$pl2\$(Get-FolderKey $t42).json")) { 'theirs-kept-out' } else { 'theirs-taken' })
    } else { $mv += 'no server' }
    if ($s42 -and -not $s42.HasExited) { Stop-Process -Id $s42.Id -Force -ErrorAction SilentlyContinue; [void]$s42.WaitForExit(10000) }
    $P43 = Get-FreePort; $s42 = Start-Srv $a42 $P43 @(); $mv += $(if (Wait-Up $P43) { Code GET "http://localhost:$P43/assets/tabs__links.json" } else { 'no server' })
    if (($mv -join ' ') -eq 'moved 200 404 theirs-kept-out 404') { Ok 'record of placements: the one-time move takes an earlier record out of the chosen figures folder, once (a folder chosen later keeps its own out, also at the next start)' } else { Bad "record of placements: one-time move: $($mv -join ' ')" }
  } finally { if ($s42 -and -not $s42.HasExited) { Stop-Process -Id $s42.Id -Force -ErrorAction SilentlyContinue }; $env:LOCALAPPDATA = $la42 }
  $odd = @('lab/../x.json', 'lab/%2e%2e/x.json', 'lab%5cx.json', 'lab/a..b.json', 'lab/.x.json', 'lab/x.js', 'tables/x.txt', 'lab/x.JSON', 'LAB/x.json', 'lab/x_y.json', 'lab/a/b/c/d.json', 'tables/a/b.json', ('lab/' + ('a' * 81) + '.json'), 'lab/con.json', 'data/x.json', 'docs/x.json')
  $or = @(foreach ($o in $odd) { Raw $P4 "POST /$o HTTP/1.1`r`nHost: localhost:$P4`r`nContent-Length: 2`r`nConnection: close`r`n`r`n{}" })
  $left = @(Get-ChildItem -LiteralPath $d4 -Recurse -Force -File -ErrorAction SilentlyContinue | Where-Object { @('x.json', 'x.js', '.x.json', 'con.json', 'd.json', 'b.json', 'x_y.json', 'a..b.json', 'x.txt') -contains $_.Name -or $_.Name -clike 'x.JSON' })
  if (-not @($or | Where-Object { $_ -eq 204 -or $_ -eq -1 }).Count -and -not $left.Count) { Ok "Home's files: .., encoded, backslash, leading dot, another type or case, too deep or long, device names: refused ($($or -join ' ')), nothing written" } else { Bad "Home's files: odd paths: $($or -join ' ') / $($left | ForEach-Object { $_.FullName })" }
  [IO.File]::WriteAllText("$d4\tables\t2.json", 'keep')
  # (2026-12-03) the too-large write with -Open (see Raw): 413 from the declared length alone, before any body is read
  $sz = @((Raw $P4 "POST /tables/big.json HTTP/1.1`r`nHost: localhost:$P4`r`nContent-Length: 67108865`r`nConnection: close`r`n`r`n{}" -Open), (Raw $P4 "POST /tables/ch.json HTTP/1.1`r`nHost: localhost:$P4`r`nTransfer-Encoding: chunked`r`nConnection: close`r`n`r`n1`r`nx`r`n0`r`n`r`n"))
  $c5 = Raw $P4 "POST /tables/t2.json HTTP/1.1`r`nHost: localhost:$P4`r`nContent-Length: 100`r`nConnection: close`r`n`r`nabc"; $up5 = Wait-Up $P4
  if (($sz -join ' ') -eq '413 411' -and $up5 -and -not (Test-Path -LiteralPath "$d4\tables\big.json") -and -not (Test-Path -LiteralPath "$d4\tables\ch.json") -and [IO.File]::ReadAllText("$d4\tables\t2.json") -eq 'keep') { Ok "Home's files: too large 413, no length 411, a body that breaks off leaves the file ($c5)" } else { Bad "Home's files: sizes: $($sz -join ' ') $c5" }
  # (review B6, 2026-11-27) an empty body is refused (400) as a figure save refuses one, and the file stays; (B7) a write with no Content-Length gets 411, as serve.py
  [IO.File]::WriteAllText("$d4\tables\t3.json", 'keep')
  $eb = @((Raw $P4 "POST /tables/t3.json HTTP/1.1`r`nHost: localhost:$P4`r`nContent-Length: 0`r`nConnection: close`r`n`r`n"), (Raw $P4 "POST /lab/new-empty.json HTTP/1.1`r`nHost: localhost:$P4`r`nContent-Length: 0`r`nConnection: close`r`n`r`n"), (Raw $P4 "POST /tables/t3.json HTTP/1.1`r`nHost: localhost:$P4`r`nConnection: close`r`n`r`n"), (Raw $P4 "POST /$nm-nolen.json HTTP/1.1`r`nHost: localhost:$P4`r`nConnection: close`r`n`r`n"))
  if (($eb -join ' ') -eq '400 400 411 411' -and [IO.File]::ReadAllText("$d4\tables\t3.json") -eq 'keep' -and -not (Test-Path -LiteralPath "$d4\lab\new-empty.json")) { Ok "Home's files: an empty body 400 (the file stays), no Content-Length 411 (a tab file and a figure)" } else { Bad "Home's files: empty body / no length: $($eb -join ' ')" }
  # (bug round 11) names Windows keeps for devices: a new figure, picture or export and a rename to one are refused with a reason (400), as serve.py; and a
  # Unicode look-alike of the record of placements (a long s, the Kelvin sign), which NTFS may fold to the folder's old record, is refused (404). Nothing written
  $hd = "Host: localhost:$P4`r`nContent-Length: 2`r`nConnection: close`r`n`r`n{}"
  $dv = @((Raw $P4 "POST /con.json HTTP/1.1`r`n$hd"), (Raw $P4 "POST /Nul.v2.json HTTP/1.1`r`n$hd"), (Raw $P4 "POST /assets/aux.png HTTP/1.1`r`n$hd"), (Raw $P4 "POST /exports/prn.pdf HTTP/1.1`r`n$hd"),
    (Raw $P4 "POST /assets/tabs__link%C5%BF.json HTTP/1.1`r`n$hd"), (Raw $P4 "POST /assets/tabs__lin%E2%84%AAs.json HTTP/1.1`r`n$hd"), (Code POST "http://localhost:$P4/zz-dev-ok.json" '{"a":1}'),
    (Raw $P4 "POST /api/rename?from=zz-dev-ok.json&to=con.json HTTP/1.1`r`nHost: localhost:$P4`r`nContent-Length: 0`r`nConnection: close`r`n`r`n"))
  $dvLeft = @(Get-ChildItem -LiteralPath $d4 -Recurse -Force -ErrorAction SilentlyContinue | Where-Object { ($_.Name -match '^(con|nul|aux|prn)\.') -or (($_.Name -like 'tabs__lin*s.json') -and ($_.Name -cne 'tabs__links.json')) } | ForEach-Object { $_.Name })
  if (($dv -join ' ') -eq '400 400 400 400 404 404 204 400' -and -not $dvLeft.Count -and (Test-Path -LiteralPath "$d4\zz-dev-ok.json" -PathType Leaf)) { Ok 'Windows device names refused for new files and renames (400, with a reason); Unicode look-alikes of the record of placements refused (404); nothing written (bug round 11)' } else { Bad "device names and look-alikes: $($dv -join ' ') / left: $($dvLeft -join ',')" }
  Remove-Item -LiteralPath "$d4\zz-dev-ok.json" -Force -ErrorAction SilentlyContinue; Remove-Item -LiteralPath "$d4\history\zz-dev-ok" -Recurse -Force -ErrorAction SilentlyContinue
  # (review B8) a ';' in the path before the query, on the routes of Home's files: 404, nothing written or deleted
  $sm = @((Raw $P4 "POST /lab/semi.json;x HTTP/1.1`r`nHost: localhost:$P4`r`nContent-Length: 2`r`nConnection: close`r`n`r`n{}"), (Get-Raw $P4 'tables/t3.json;x'), (Raw $P4 "POST /api/delete;x?scope=tabs&file=tables/t3.json HTTP/1.1`r`nHost: localhost:$P4`r`nContent-Length: 0`r`nConnection: close`r`n`r`n"), (Get-Raw $P4 'api/files;x?scope=tabs'), (Get-Raw $P4 'tables/t3.json?a=;b'))
  if (($sm -join ' ') -eq '404 404 404 404 200' -and -not (Test-Path -LiteralPath "$d4\lab\semi.json") -and [IO.File]::ReadAllText("$d4\tables\t3.json") -eq 'keep') { Ok "Home's files: a ';' in the path is 404 on their routes" } else { Bad "Home's files: ';' in the path: $($sm -join ' ')" }
  # (review B10) a folder named like a file is no tab path; another letter case beside what is there: 409 with a plain message; its own case is written
  $fc = @((Code POST "http://localhost:$P4/lab/Foo.json" '{}'), (Code POST "http://localhost:$P4/lab/Foo.json/x.json" '{}'), (Code POST "http://localhost:$P4/lab/a.png/x.json" '{}'), (Code POST "http://localhost:$P4/lab/foo.json" '{"v":2}'), (Code POST "http://localhost:$P4/lab/NOTEBOOK/2026/x.json" '{}'), (Code POST "http://localhost:$P4/lab/Foo.json" '{"v":3}'))
  $cm = ''; try { Invoke-WebRequest "http://localhost:$P4/lab/foo.json" -Method POST -Body '{}' -UseBasicParsing -TimeoutSec 10 | Out-Null } catch { try { $cm = (New-Object IO.StreamReader($_.Exception.Response.GetResponseStream())).ReadToEnd() } catch { $cm = '' }; if (-not $cm) { $cm = "$($_.ErrorDetails.Message)" } }   # (Windows PowerShell 5.1 has read the body into ErrorDetails already: the stream is empty)
  $names = @(Get-ChildItem -LiteralPath "$d4\lab" -Force | ForEach-Object { $_.Name })
  if (($fc -join ' ') -eq '204 404 404 409 409 204' -and $names -ccontains 'Foo.json' -and $names -cnotcontains 'foo.json' -and $names -cnotcontains 'NOTEBOOK' -and [IO.File]::ReadAllText("$d4\lab\Foo.json") -eq '{"v":3}' -and $cm -match 'another letter case') { Ok "Home's files: a folder named like a file 404; another letter case 409 with a plain message; its own case written" } else { Bad "Home's files: letter case: $($fc -join ' ') / $cm / $($names -join ',')" }
  # (review B9) a hard-linked file in lab\ is listed, as serve.py lists it (only links, junctions and other reparse points are left out)
  $hlm = $false; try { New-Item -ItemType HardLink -Path "$d4\lab\hl.json" -Target "$d4\lab\Foo.json" -ErrorAction Stop | Out-Null; $hlm = $true } catch {}
  if ($hlm) { try { $tl3 = (Invoke-WebRequest "http://localhost:$P4/api/files?scope=tabs" -UseBasicParsing -TimeoutSec 10).Content } catch { $tl3 = '' }; if ($tl3 -match '"lab/hl\.json"') { Ok "Home's files: a hard-linked file is listed" } else { Bad "Home's files: a hard-linked file is not listed: $tl3" } } else { Write-Host "  skip  Home's files: a hard link (none could be made here)" }
  # (reviews B6-B11) serve.ps1's decisions, taken out of it: as smoke.sh runs them with pwsh (a symbolic link may need rights Windows does not give: then not checked)
  & {
  # serve.ps1's decisions for Home's files, taken out of serve.ps1 itself (its parse tree) and run on made-up folders: reviews B6-B11 (2026-11-27)
  $src = Join-Path $root 'serve.ps1'; $tmp = Join-Path $aD 'units'; $res = New-Object Collections.Generic.List[string]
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
  } | ForEach-Object { if ($_ -match '^len:411,411,411,400,400,400,413,0,0,0 semi:1,1,1,0,0,0 case:notes\.json,-,NOTEBOOK,-,Lab,- write:True,error,True,ok,True,2 reparse:False,False/HardLink,(True|no-symlink)$') { Ok "Home's files: serve.ps1's decisions (length, ';', letter case, folders of a failed write, a pruned folder, hard links)" } else { Bad "Home's files: serve.ps1's decisions: $_" } }
  $tor = @((Code POST "http://localhost:$P4/lab/o.json" 'x' @{ Origin = 'https://evil.example' }), (Code POST "http://localhost:$P4/lab/o.json" 'x' @{ Origin = "http://localhost:$($P4 + 1)" }), (Code POST "http://localhost:$P4/lab/o.json" 'x' @{ 'Sec-Fetch-Site' = 'same-site' }), (Code POST "http://localhost:$P4/api/delete?scope=tabs&file=tables/t1.json" 'x' @{ 'Sec-Fetch-Site' = 'cross-site' }), (Code GET "http://localhost:$P4/api/files?scope=tabs" $null @{ 'Sec-Fetch-Site' = 'cross-site' }))
  if (($tor -join ' ') -eq '403 403 403 403 403' -and -not (Test-Path -LiteralPath "$d4\lab\o.json") -and [IO.File]::Exists("$d4\tables\t1.json")) { Ok "Home's files: only from the editor's own page or a tool (another site, port, same-site: 403; another site cannot list)" } else { Bad "Home's files: origin: $($tor -join ' ')" }
  $tj = "$d4\lab\j"; $tAway = "$aD\outside\labaway"; New-Item -ItemType Directory -Force $tAway | Out-Null; [IO.File]::WriteAllText("$tAway\x.json", 'mine'); $made = $false
  try { New-Item -ItemType Junction -Path $tj -Target $tAway -ErrorAction Stop | Out-Null; $made = $true } catch {}
  if ($made) {
    $jr = @((Code POST "http://localhost:$P4/lab/j/x.json" 'evil'), (Code POST "http://localhost:$P4/lab/j/new.json" 'evil'), (Code POST "http://localhost:$P4/api/delete?scope=tabs&file=lab/j/x.json" 'x'), (Code GET "http://localhost:$P4/lab/j/x.json"))
    try { $tl2 = (Invoke-WebRequest "http://localhost:$P4/api/files?scope=tabs" -UseBasicParsing -TimeoutSec 10).Content } catch { $tl2 = 'none' }
    if (($jr -join ' ') -eq '403 403 403 404' -and [IO.File]::ReadAllText("$tAway\x.json") -eq 'mine' -and -not (Test-Path -LiteralPath "$tAway\new.json") -and $tl2 -notmatch 'lab/j/') { Ok "Home's files: no write, delete or read through a junction (lab\j), nor in the list" } else { Bad "Home's files: junction: $($jr -join ' ')" }
    [IO.Directory]::Delete($tj)
  } else { Write-Host "  skip  Home's files through a junction (no junction could be made here)" }
  try { $st = (Invoke-WebRequest "http://localhost:$P4/api/storage?brief=1" -UseBasicParsing -TimeoutSec 10).Content } catch { $st = '' }
  if ($st -match '"tabFiles":1') { Ok "Home's files: api/storage says the server takes them (tabFiles)" } else { Bad "Home's files: no tabFiles in api/storage: $st" }
  # items 11/12, phase 3: a video in assets\ is answered in parts (Range): 206 with Content-Range, at most 4 MB per answer, 416 past the end and for
  # several ranges at once (never accepted); the headers of a user file stay (sandbox, nosniff, CORP); no Range anywhere else (a figure, the editor, lib\);
  # another site's page still gets 403; a video upload is taken (mp4, webm) and served with its type (serve.py: the same checks in smoke.sh)
  $vb = New-Object byte[] 5000195; for ($i = 0; $i -lt 5000192; $i++) { $vb[$i] = [byte]($i % 256) }; $vb[5000192] = 101; $vb[5000193] = 110; $vb[5000194] = 100; [IO.File]::WriteAllBytes((Join-Path $d4 'assets\v.webm'), $vb)
  function RangeGet($p, $path, $range, $more) {   # @{code; h = the headers (lower-case names); body = the first bytes as text}, as sent (Invoke-WebRequest in PowerShell 5.1 takes no Range header)
    $o = @{ code = -1; h = @{}; body = '' }
    try {
      $tc = New-Object Net.Sockets.TcpClient('127.0.0.1', $p); $tc.ReceiveTimeout = 15000; $st = $tc.GetStream()
      $t = "GET /$path HTTP/1.1`r`nHost: localhost:$p`r`n$(if ($range) { "Range: $range`r`n" })$more" + "Connection: close`r`n`r`n"; $b = [Text.Encoding]::ASCII.GetBytes($t); $st.Write($b, 0, $b.Length)
      $ms = New-Object IO.MemoryStream; $buf = New-Object byte[] 65536; try { while ($ms.Length -lt 70000) { $k = $st.Read($buf, 0, $buf.Length); if ($k -le 0) { break }; $ms.Write($buf, 0, $k) } } catch {}
      $tc.Close(); $a = [Text.Encoding]::GetEncoding(28591).GetString($ms.ToArray()); $e = $a.IndexOf("`r`n`r`n"); if ($e -lt 0) { return $o }
      $lines = $a.Substring(0, $e) -split "`r`n"; if ($lines[0] -match '^HTTP/1\.\d (\d{3})') { $o.code = [int]$Matches[1] }
      foreach ($l in $lines | Select-Object -Skip 1) { $c = $l.IndexOf(':'); if ($c -gt 0) { $o.h[$l.Substring(0, $c).Trim().ToLower()] = $l.Substring($c + 1).Trim() } }
      $o.body = $a.Substring($e + 4)
    } catch {}
    $o
  }
  $rr = @()
  $x = RangeGet $P4 'assets/v.webm' 'bytes=0-99'; $rr += $(if ($x.code -eq 206 -and $x.h['content-range'] -eq 'bytes 0-99/5000195' -and $x.h['content-length'] -eq '100' -and $x.h['content-type'] -eq 'video/webm' -and $x.h['accept-ranges'] -eq 'bytes' -and "$($x.h['content-security-policy'])" -match '^sandbox;' -and $x.h['x-content-type-options'] -eq 'nosniff' -and $x.h['cross-origin-resource-policy'] -eq 'same-origin') { 'ok' } else { '0-99' })
  $x = RangeGet $P4 'assets/v.webm' 'bytes=0-'; $rr += $(if ($x.code -eq 206 -and $x.h['content-range'] -eq 'bytes 0-4194303/5000195' -and $x.h['content-length'] -eq '4194304') { 'ok' } else { '0-' })
  $x = RangeGet $P4 'assets/v.webm' 'bytes=-3'; $rr += $(if ($x.h['content-range'] -eq 'bytes 5000192-5000194/5000195' -and $x.body -ceq 'end') { 'ok' } else { '-3' })
  $x = RangeGet $P4 'assets/v.webm' 'bytes=65-70'; $rr += $(if ($x.body -ceq 'ABCDEF') { 'ok' } else { "bytes:$($x.body)" })
  $x = RangeGet $P4 'assets/v.webm' 'bytes=5000195-'; $rr += $(if ($x.code -eq 416 -and $x.h['content-range'] -eq 'bytes */5000195' -and $x.h['x-content-type-options'] -eq 'nosniff') { 'ok' } else { "past-end:$($x.code)" })
  $x = RangeGet $P4 'assets/v.webm' 'bytes=0-1,5-6'; $rr += $(if ($x.code -eq 416) { 'ok' } else { "two:$($x.code)" })
  # (2026-12-03) on Windows http.sys refuses this malformed Range with its own 400 before serve.ps1 sees the request: taken only as that exact answer, one
  # without the nosniff header serve.ps1 puts on every answer it gives (so not serve.ps1's) and without Content-Range; nothing of the file is served then
  $x = RangeGet $P4 'assets/v.webm' 'bytes=x-y'; $rr += $(if (($x.code -eq 200 -and $x.h['content-length'] -eq '5000195' -and -not $x.h['content-range']) -or ($x.code -eq 400 -and -not $x.h['x-content-type-options'] -and -not $x.h['content-range'])) { 'ok' } else { "junk:$($x.code)" })
  if (($rr -join ' ') -eq 'ok ok ok ok ok ok ok') { Ok 'videos: Range on assets\ (206, 4 MB at most, the last bytes, 416 past the end and for two ranges, junk ignored; sandbox and nosniff kept)' } else { Bad "videos: Range on assets\: $($rr -join ' ')" }
  $rr = @(foreach ($u in @('there.json', '', 'lib/qrcode-generator/qrcode.min.js', 'api/files')) { $x = RangeGet $P4 $u 'bytes=0-9'; if ($x.code -eq 200 -and -not $x.h['content-range'] -and -not $x.h['accept-ranges']) { 'ok' } else { "/${u}:$($x.code)" } })
  $x = RangeGet $P4 'assets/v.webm' 'bytes=0-9' "Sec-Fetch-Site: cross-site`r`nSec-Fetch-Mode: no-cors`r`nSec-Fetch-Dest: video`r`n"
  if (($rr -join ' ') -eq 'ok ok ok ok' -and $x.code -eq 403) { Ok "videos: no Range outside assets\ (a figure, the editor, lib\, a listing: 200 whole); another site's page gets 403 for a video too" } else { Bad "videos: Range outside assets\: $($rr -join ' '); cross-site: $($x.code)" }
  $c1 = Code POST "http://localhost:$P4/assets/clip.mp4" 'mp4'; $c2 = Code POST "http://localhost:$P4/assets/clip.mov" 'mp4'; $x = RangeGet $P4 'assets/clip.mp4' 'bytes=0-'
  if ($c1 -eq 204 -and ($c2 -eq 405 -or $c2 -eq 404) -and $x.code -eq 206 -and $x.h['content-type'] -eq 'video/mp4') { Ok "videos: an MP4 upload is taken and served as video/mp4 (a .mov is not: $c2)" } else { Bad "videos: upload mp4 $c1, mov $c2, served: $($x.code) $($x.h['content-type'])" }
  # item 14: the 3D viewer's sealed frame (smoke.sh: the same checks on serve.py). Its page and two scripts are served to the opaque-origin frame (Sec-Fetch-Site:
  # cross-site) only under the secret folder api/storage names, with CORP cross-origin there (CORS for the scripts); every fixed address and a wrong secret get the
  # very 403 any read from another site gets; the frame page carries the frame's policy wherever it is asked for. The secret is never printed
  $mk = ''; try { $mk = "$(((Invoke-WebRequest "http://localhost:$P4/api/storage?brief=1" -UseBasicParsing -TimeoutSec 10).Content | ConvertFrom-Json).mol)" } catch {}
  if ($mk -cmatch '^mol-[0-9a-f]{32}\z') {
    # (independent review, frame-1) the policy expected, written out here (smoke.sh has the same line): read from serve.ps1, it was compared with itself
    $fcsp = "default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'none'; img-src data:; connect-src 'none'; worker-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'; sandbox allow-scripts"
    $xsH = { param($site, $mode, $dest) "Sec-Fetch-Site: $site`r`nSec-Fetch-Mode: $mode`r`nSec-Fetch-Dest: $dest`r`n" }
    $m1 = @()
    $x = RangeGet $P4 "$mk/molstar/molstar.js" '' (& $xsH cross-site no-cors script); $m1 += $(if ($x.code -eq 200 -and $x.h['cross-origin-resource-policy'] -eq 'cross-origin' -and $x.h['content-type'] -eq 'text/javascript' -and $x.h['x-content-type-options'] -eq 'nosniff') { 'ok' } else { "viewer:$($x.code)" })
    $x = RangeGet $P4 "$mk/silicodraw/mol-frame.js" '' (& $xsH cross-site cors script); $m1 += $(if ($x.code -eq 200 -and $x.h['access-control-allow-origin'] -eq '*' -and $x.h['cross-origin-resource-policy'] -eq 'cross-origin') { 'ok' } else { "frame-js:$($x.code)" })
    $x = RangeGet $P4 "$mk/silicodraw/mol-frame.html" '' (& $xsH same-origin navigate iframe); $m1 += $(if ($x.code -eq 200 -and $fcsp -and $x.h['content-security-policy'] -eq $fcsp -and -not $x.h['access-control-allow-origin']) { 'ok' } else { "frame-page:$($x.code)" })
    $x = RangeGet $P4 'lib/silicodraw/mol-frame.html' '' (& $xsH same-origin navigate iframe); $m1 += $(if ($x.code -eq 200 -and $x.h['content-security-policy'] -eq $fcsp -and $x.h['cross-origin-resource-policy'] -eq 'same-origin') { 'ok' } else { "fixed-page:$($x.code)" })
    # the frame page's own <meta> policy: the same directives but sandbox and frame-ancestors, a second seal (servers-1)
    $mc = [regex]::Match([IO.File]::ReadAllText((Join-Path $root 'lib\silicodraw\mol-frame.html')), '<meta http-equiv="Content-Security-Policy" content="([^"]*)"'); $m1 += $(if ($mc.Success -and ($mc.Groups[1].Value + "; frame-ancestors 'self'; sandbox allow-scripts") -ceq $fcsp) { 'ok' } else { 'meta-policy' })
    $x = RangeGet $P4 '' ''; $m1 += $(if ("$($x.h['content-security-policy'])" -notmatch 'unsafe-eval') { 'ok' } else { 'page-eval' })
    # (servers-2) the frame page asked for in other letters (Windows folds case): the frame's policy, never the editor's
    $x = RangeGet $P4 'lib/silicodraw/MOL-FRAME.html' '' (& $xsH same-origin navigate iframe); $m1 += $(if ($x.code -eq 404 -or ($x.code -eq 200 -and $x.h['content-security-policy'] -ceq $fcsp)) { 'ok' } else { "case-page:$($x.code)" })
    if (($m1 -join ' ') -eq 'ok ok ok ok ok ok ok') { Ok "3D frame (item 14): served at the secret folder to the sandboxed frame (CORP cross-origin, CORS for its scripts), its page with exactly the frame's policy ('unsafe-eval' and sandbox there only, no network; the page's own <meta> the same, also in other letters), never 'unsafe-eval' in the editor's own policy" } else { Bad "3D frame: the secret folder: $($m1 -join ' ')" }
    $wk = 'mol-' + ('0' * 32); if ($wk -eq $mk) { $wk = 'mol-' + ('1' * 32) }
    $hdr = { param($o) (@($o.h.Keys | Where-Object { $_ -ne 'date' } | Sort-Object | ForEach-Object { "${_}: $($o.h[$_])" }) -join '|') }
    $ref = RangeGet $P4 'missing.json' '' (& $xsH cross-site no-cors script); $refH = & $hdr $ref
    # (2026-12-03) the last address in parentheses of its own: the comma binds before +, so it was two items (mol-<SECRET> and /molstar/molstar.js) and the
    # secret in capitals was never asked for with a file. The expected answer is made from the list's length (smoke.sh: the same ten addresses)
    $m2u = @('lib/molstar/molstar.js', 'lib/silicodraw/mol-frame.js', 'lib/silicodraw/mol-frame.html', "$wk/molstar/molstar.js", "$wk/silicodraw/mol-frame.js", "$wk/silicodraw/mol-frame.html", "$mk/qrcode-generator/qrcode.min.js", "$mk/../assets/e.svg", "$mk/silicodraw/anim-worker.js", (($mk.ToUpperInvariant() -replace '^MOL-', 'mol-') + '/molstar/molstar.js'))
    $m2 = @(foreach ($u in $m2u) {
      $x = RangeGet $P4 $u '' (& $xsH cross-site no-cors script); if ($x.code -eq 403 -and $x.body -ceq $ref.body -and (& $hdr $x) -ceq $refH) { 'ok' } else { "$($u -ireplace [regex]::Escape($mk.Substring(4)), 'SECRET'):$($x.code)" } })   # (servers-3: masked in any letter case)
    $x = RangeGet $P4 "$wk/silicodraw/mol-frame.html" '' (& $xsH cross-site navigate iframe); $m2 += $(if ($x.code -eq 403) { 'ok' } else { "wrong-nav:$($x.code)" })
    $m2 += @((Code GET "http://localhost:$P4/$wk/molstar/molstar.js"), (Code GET "http://localhost:$P4/$mk/qrcode-generator/qrcode.min.js"))
    $seen = 0; foreach ($u in @('', 'missing.json', 'lib/silicodraw/mol-frame.html', "$mk/silicodraw/mol-frame.html", 'api/files')) { $x = RangeGet $P4 $u ''; if (($x.body + ($x.h.Values -join ' ')).Contains($mk.Substring(4))) { $seen++ } }
    $x = RangeGet $P4 'api/storage?brief=1' '' (& $xsH cross-site cors empty); if ($x.body.Contains($mk.Substring(4))) { $seen += 10 }
    if (($m2 -join ' ') -eq ((@('ok') * ($m2u.Count + 1) + @('404', '404')) -join ' ') -and $seen -eq 0) { Ok '3D frame: its fixed addresses, a wrong secret (also in capitals), another file under the secret and a path out of it get the same 403 as any read from another site (status, body, headers); same-origin a wrong secret is 404; no answer names the secret but api/storage' } else { Bad "3D frame: other ways in: $($m2 -join ' '); secret seen in $seen answers" }
    # (independent review, servers-5) the secret follows this user's server id: a server started again names the same folder, one with another id file another
    $molOf = { param($p) try { "$(((Invoke-WebRequest "http://localhost:$p/api/storage?brief=1" -UseBasicParsing -TimeoutSec 10).Content | ConvertFrom-Json).mol)" } catch { '' } }
    $P12 = Get-FreePort; $s12 = Start-Srv $root $P12 @('-data', "`"$d4`""); $k1 = $(if (Wait-Up $P12) { & $molOf $P12 } else { '' }); if ($s12 -and -not $s12.HasExited) { Stop-Process -Id $s12.Id -Force -ErrorAction SilentlyContinue }
    $la = $env:LOCALAPPDATA; $env:LOCALAPPDATA = Join-Path $aD 'appdata2'; New-Item -ItemType Directory -Force $env:LOCALAPPDATA | Out-Null
    try { $P13 = Get-FreePort; $s13 = Start-Srv $root $P13 @('-data', "`"$d4`""); $k2 = $(if (Wait-Up $P13) { & $molOf $P13 } else { '' }); if ($s13 -and -not $s13.HasExited) { Stop-Process -Id $s13.Id -Force -ErrorAction SilentlyContinue } } finally { $env:LOCALAPPDATA = $la }
    $a1 = $(if ($k1 -ceq $mk) { 'same' } else { 'other' }); $a2 = $(if ($k2 -cmatch '^mol-[0-9a-f]{32}\z') { if ($k2 -cne $mk) { 'other' } else { 'same' } } else { 'none' })
    if ("$a1 $a2" -eq 'same other') { Ok "3D frame: the secret folder stays the same when the server starts again with this user's id, and differs with another id" } else { Bad "3D frame: a restart with the same id gives the $a1 folder, another id the $a2 one" }
  } else { Bad '3D frame: api/storage names no secret folder (mol)' }
  # item 14: 3D structure files (.cif, .pdb, .bcif) are taken into assets\ and served as the user's files (text or bytes, sandbox, nosniff); .ent is not
  $mc = @((Code POST "http://localhost:$P4/assets/s.cif" 'data_x'), (Code POST "http://localhost:$P4/assets/s.pdb" 'HEADER'), (Code POST "http://localhost:$P4/assets/s.bcif" 'x'), (Code POST "http://localhost:$P4/assets/s.ent" 'x'))
  $x = RangeGet $P4 'assets/s.cif' ''; $x2 = RangeGet $P4 'assets/s.bcif' ''
  if (($mc[0..2] -join ' ') -eq '204 204 204' -and ($mc[3] -eq 404 -or $mc[3] -eq 405) -and $x.h['content-type'] -eq 'text/plain; charset=utf-8' -and "$($x.h['content-security-policy'])" -like 'sandbox*' -and $x2.h['content-type'] -eq 'application/octet-stream' -and $x.h['cross-origin-resource-policy'] -eq 'same-origin') { Ok "3D structures (item 14): .cif, .pdb and .bcif taken into assets\ and served as the user's files; .ent is not ($($mc[3]))" } else { Bad "3D structures: uploads $($mc -join ' '); served $($x.h['content-type']) / $($x2.h['content-type'])" }
  # privacy, round 5, F9: at start the server removes the temporary files of a save that a crash left (its own names only, older than a day, at the top,
  # in archive\, trash\ and history\<name>\, never through a junction); a fresh one, another name and one behind a junction stay
  $d9 = Join-Path $aD 'data-tmp'; $l9 = Join-Path $aD 'linked'; foreach ($d in @("$d9\history\f", "$d9\archive", "$d9\assets", $l9)) { New-Item -ItemType Directory -Force $d | Out-Null }
  New-Item -ItemType Junction -Path "$d9\history\lnk" -Target $l9 | Out-Null
  $gone9 = @("$d9\f.json.abc12_xy.tmp", "$d9\f.json.0123456789ab.tmp", "$d9\archive\g.json.zz99zz99.tmp", "$d9\history\f\2026-01-01_00-00-00.json.q1w2e3r4.tmp", "$d9\assets\IMG_1.JPG.0123456789ab.tmp")   # (assets\: a broken Copy-Missing, round 5, S-R6)
  $stay9 = @("$d9\f.json.new12345.tmp", "$d9\notes.tmp", "$d9\f.json.abc.tmp", "$l9\h.json.abcdefgh.tmp", "$d9\assets\p.png")
  foreach ($f in $gone9 + $stay9) { [IO.File]::WriteAllText($f, 'x') }
  foreach ($f in $gone9 + @("$d9\notes.tmp", "$d9\f.json.abc.tmp", "$l9\h.json.abcdefgh.tmp", "$d9\assets\p.png")) { [IO.File]::SetLastWriteTime($f, (Get-Date).AddDays(-3)) }
  $P10 = Get-FreePort; $s10 = Start-Srv $root $P10 @('-data', "`"$d9`""); [void](Wait-Up $P10); if ($s10 -and -not $s10.HasExited) { Stop-Process -Id $s10.Id -Force -ErrorAction SilentlyContinue }
  $r9 = @($gone9 | Where-Object { Test-Path -LiteralPath $_ } | ForEach-Object { "kept:$(Split-Path $_ -Leaf)" }) + @($stay9 | Where-Object { -not (Test-Path -LiteralPath $_) } | ForEach-Object { "gone:$(Split-Path $_ -Leaf)" })
  if (-not $r9.Count) { Ok 'privacy: stale temporary files of a save or a broken copy (assets\) are removed at start (only its own, old, never through a junction)' } else { Bad "privacy: stale temporary files: $($r9 -join ' ')" }
  # security round 4, E2 / E4: the editor's policy has no 'unsafe-eval', no blob: frames or workers, no CDN in connect-src, and the CDN libraries by their exact files
  $cspP = try { "$((Invoke-WebRequest "http://localhost:$P4/" -UseBasicParsing -TimeoutSec 10).Headers['Content-Security-Policy'])" } catch { '' }
  $dirs = @($cspP -split ';' | ForEach-Object { $_.Trim() })
  if ($cspP -and $cspP -notmatch 'unsafe-eval' -and -not @($dirs | Where-Object { $_ -match '^(frame|worker)-src ' -and $_ -match 'blob:' }).Count -and -not @($dirs | Where-Object { $_ -match '^connect-src ' -and $_ -match 'cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com' }).Count -and @($dirs | Where-Object { $_ -match '^script-src ' -and $_ -match 'pptxgenjs@3\.12\.0/dist/pptxgen\.bundle\.js .*qrcode-generator/1\.4\.4/qrcode\.min\.js' }).Count) { Ok "attacks: the editor's policy: no 'unsafe-eval', no blob: frames or workers, no CDN for fetches, the CDN libraries by their files" } else { Bad "attacks: the editor's policy: $cspP" }
  # round 4 red team, R8: script-src holds nothing beside 'self', the inline scripts' hashes and the four exact library files, connect-src nothing beside the look-up services (references; 3D structures, item 14)
  $libs = @('https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js', 'https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/input/tex/extensions/', 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js', 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js')
  $apis = @("'self'", 'https://api.crossref.org', 'https://api.datacite.org', 'https://eutils.ncbi.nlm.nih.gov', 'https://export.arxiv.org', 'https://files.rcsb.org', 'https://alphafold.ebi.ac.uk')
  $ss = @(($dirs | Where-Object { $_ -like 'script-src *' } | Select-Object -First 1) -split '\s+' | Select-Object -Skip 1 | Where-Object { $_ -and $_ -cne "'self'" -and $_ -cnotmatch "^'sha256-[A-Za-z0-9+/]+=*'$" })
  $cs = @(($dirs | Where-Object { $_ -like 'connect-src *' } | Select-Object -First 1) -split '\s+' | Select-Object -Skip 1 | Where-Object { $_ })
  if ((($ss | Sort-Object) -join ' ') -ceq (($libs | Sort-Object) -join ' ') -and (($cs | Sort-Object) -join ' ') -ceq (($apis | Sort-Object) -join ' ')) { Ok "attacks: the editor's policy lists exactly the four library files in script-src and the look-up services (references, 3D structures) in connect-src" } else { Bad "attacks: the editor's policy, script-src beside self and hashes: $($ss -join ' '); connect-src: $($cs -join ' ')" }
  # security round 4, C11: every file under lib\mathjax\input\ is a TeX extension in the editor's MJ_EXT with its SHA-384, and the table names no missing file
  $mt = [regex]::Match([IO.File]::ReadAllText((Join-Path $root 'figure-editor.html')), "const MJ_EXT=\{([^}]*)\}"); $tab = @{}
  if ($mt.Success) { foreach ($m in [regex]::Matches($mt.Groups[1].Value, "(\w+):'(sha384-[A-Za-z0-9+/=]+)'")) { $tab[$m.Groups[1].Value] = $m.Groups[2].Value } }
  $inp = Join-Path $root 'lib\mathjax\input'; $ext = Join-Path $inp 'tex\extensions'; $sha3 = [Security.Cryptography.SHA384]::Create(); $found = @(); $bad = @()
  foreach ($f in @(Get-ChildItem -LiteralPath $inp -Recurse -File -ErrorAction SilentlyContinue)) {
    if ($f.DirectoryName -ne $ext -or $f.Extension -ne '.js') { $bad += "$($f.FullName) (not an extension)"; continue }
    $n = $f.BaseName; $found += $n; if ($tab[$n] -cne ('sha384-' + [Convert]::ToBase64String($sha3.ComputeHash([IO.File]::ReadAllBytes($f.FullName))))) { $bad += "$n (hash)" }
  }
  $bad += @($tab.Keys | Where-Object { $found -notcontains $_ } | ForEach-Object { "$_ (no file)" })
  if ($tab.Count -and -not $bad.Count -and $found.Count -eq 34) { Ok 'lib: the 34 MathJax TeX extensions match MJ_EXT in the editor (SHA-384)' } else { Bad "lib: MathJax extensions and MJ_EXT ($($found.Count) files, $($tab.Count) in the table): $(($bad | Select-Object -First 8) -join ', ')" }
  # items 11/12, phase 5: every script in lib\ is a file the editor pins by its SHA-384 (LIB_QR, LIB_PPTX, MJ_LOCAL / MJ_SRI, MJ_EXT, LIB_ANIM for the GIF export's worker,
  # GIF_LIB once its library is there), offline; and every file a pin names is there
  $ht = [IO.File]::ReadAllText((Join-Path $root 'figure-editor.html')); $pins = @{}
  foreach ($m in [regex]::Matches($ht, "local:'(lib/[^']+)'[^}]*?sri:'(sha384-[A-Za-z0-9+/=]+)'")) { $pins[$m.Groups[1].Value] = $m.Groups[2].Value }
  $m = [regex]::Match($ht, "MJ_LOCAL='(lib/[^']+)'.*?MJ_SRI='(sha384-[A-Za-z0-9+/=]+)'"); if ($m.Success) { $pins[$m.Groups[1].Value] = $m.Groups[2].Value }
  foreach ($k in $tab.Keys) { $pins["lib/mathjax/input/tex/extensions/$k.js"] = $tab[$k] }
  $bad = @(); $n = 0; $lr = (Get-Item -LiteralPath (Join-Path $root 'lib')).FullName
  foreach ($f in @(Get-ChildItem -LiteralPath $lr -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in '.js', '.ttf' })) {   # (item 106) the PDF export's fonts (PDF_EMB) too (2026-12-13: the next statements stood inside this comment and nothing was checked)
    $n++; $rel = 'lib/' + $f.FullName.Substring($lr.Length + 1).Replace('\', '/')
    if ($pins[$rel] -cne ('sha384-' + [Convert]::ToBase64String($sha3.ComputeHash([IO.File]::ReadAllBytes($f.FullName))))) { $bad += "$rel $(if ($pins.ContainsKey($rel)) { '(hash)' } else { '(not pinned)' })" } }
  $bad += @($pins.Keys | Where-Object { -not (Test-Path -LiteralPath (Join-Path $root $_) -PathType Leaf) } | ForEach-Object { "$_ (no file)" })
  if ($pins.ContainsKey('lib/silicodraw/anim-worker.js') -and -not $bad.Count) { Ok "lib: every script and font in lib/ is pinned by its SHA-384 in the editor, the GIF export's worker included ($n files)" } else { Bad "lib: pins ($($pins.Count)): $(($bad | Select-Object -First 8) -join ', ')" }
  # S1: an encoded slash or dot, a backslash, a short name, a stream, a trailing dot or space, an empty part (http.sys itself may answer 400 to some)
  $r = @(@('.%2fassets/e.svg', 'x/..%2fassets/e.svg', 'x/%2e%2e/assets/e.svg', 'assets%5Ce.svg', 'ASSETS~1/e.svg', 'assets::$INDEX_ALLOCATION/e.svg', 'assets/e.svg.', 'assets/e.svg%20', 'assets//e.svg') | ForEach-Object { Get-Raw $P4 $_ })
  if (@($r | Where-Object { $_ -ne 404 -and $_ -ne 400 }).Count -eq 0) { Ok "attacks: encoded slash and dots, backslash, ~, :, trailing dot or space, empty part: refused ($($r -join ' '))" } else { Bad "attacks: odd paths answered: $($r -join ' ')" }
  # the case variant: ASSETS/e.svg is the same file on Windows, and it is served sandboxed
  $h = try { (Invoke-WebRequest "http://localhost:$P4/ASSETS/e.svg" -UseBasicParsing -TimeoutSec 10).Headers } catch { $null }
  if ($h -and "$($h['Content-Security-Policy'])" -match '^sandbox;' -and $h['X-Content-Type-Options'] -eq 'nosniff') { Ok 'attacks: ASSETS/e.svg is served sandboxed' } else { Bad "attacks: ASSETS/e.svg: '$(if ($h) { $h['Content-Security-Policy'] })'" }
  # S2: a file of a chosen folder that is no figure and not in its folders is never served
  [IO.File]::WriteAllText("$d4\secret.txt", 'secret'); $r = @((Get-Raw $P4 'assets/..%2fsecret.txt'), (Code GET "http://localhost:$P4/secret.txt"))
  if (@($r | Where-Object { $_ -ne 404 -and $_ -ne 400 }).Count -eq 0) { Ok "attacks: a file outside the figures and their folders under -data: refused ($($r -join ' '))" } else { Bad "attacks: a file outside the figures was served: $($r -join ' ')" }
  # S7: a stem ending in a dot, a name with a line break
  $c1 = Code POST "http://localhost:$P4/a..json" $fig; $c2 = Raw $P4 "POST /nl.json%0A HTTP/1.1`r`nHost: localhost:$P4`r`nContent-Length: 2`r`nConnection: close`r`n`r`n{}"
  if ($c1 -ne 204 -and $c2 -ne 204 -and -not (Test-Path -LiteralPath "$d4\a..json") -and -not @(Get-ChildItem -LiteralPath $d4 -Filter 'nl*').Count) { Ok "attacks: a..json and a name with a line break are no figures ($c1 $c2)" } else { Bad "attacks: a..json ($c1) or a line break ($c2) was saved" }
  # S6: a negative length, one over the limit, none (chunked); a body that breaks off leaves no file and the server answers on
  $c1 = Raw $P4 "POST /neg.json HTTP/1.1`r`nHost: localhost:$P4`r`nContent-Length: -1`r`nConnection: close`r`n`r`n{}"
  $c2 = Raw $P4 "POST /big.json HTTP/1.1`r`nHost: localhost:$P4`r`nContent-Length: 99999999999`r`nConnection: close`r`n`r`n{}" -Open   # (-Open: see Raw; 413 from the length alone, before any body)
  $c3 = Raw $P4 "POST /assets/ch.png HTTP/1.1`r`nHost: localhost:$P4`r`nTransfer-Encoding: chunked`r`nConnection: close`r`n`r`n1`r`nx`r`n0`r`n`r`n"
  $c4 = Raw $P4 "POST /assets/half.png HTTP/1.1`r`nHost: localhost:$P4`r`nContent-Length: 100`r`nConnection: close`r`n`r`nabc"; $up4 = Wait-Up $P4
  if ($c1 -eq 400 -and $c2 -eq 413 -and $c3 -eq 411 -and $up4 -and -not (Test-Path -LiteralPath "$d4\neg.json") -and -not (Test-Path -LiteralPath "$d4\big.json") -and -not (Test-Path -LiteralPath "$d4\assets\ch.png") -and -not (Test-Path -LiteralPath "$d4\assets\half.png")) { Ok "attacks: Content-Length negative 400, too large 413, none 411, a body that breaks off writes nothing ($c4)" } else { Bad "attacks: lengths: $c1 $c2 $c3 $c4, up after: $up4" }
  # S4: a link put at the old temporary name: the file where it leads stays as it was (a symbolic link needs Developer Mode or admin rights)
  [IO.File]::WriteAllText("$aD\victim.txt", 'mine'); $made = $false; try { New-Item -ItemType SymbolicLink -Path "$d4\t.json.tmp" -Target "$aD\victim.txt" -ErrorAction Stop | Out-Null; $made = $true } catch {}
  if ($made) { $c = Code POST "http://localhost:$P4/t.json" $fig; if ($c -eq 204 -and [IO.File]::ReadAllText("$aD\victim.txt") -eq 'mine' -and -not (Get-Item -LiteralPath "$d4\t.json").LinkType) { Ok 'attacks: a link at figure.json.tmp is never written through' } else { Bad "attacks: a link at the temporary name (HTTP $c)" } }
  else { Write-Host '  skip  a link at figure.json.tmp (this account cannot make a symbolic link)' }
  # S8: a junction inside a figure's history (api/delete removes the link, never what it leads to); a folder named like a figure in trash (no prompt that holds the server)
  [IO.File]::WriteAllText("$aD\outside\keep.txt", 'keep'); [IO.File]::WriteAllText("$d4\trash\j.json", '{"objects":[]}'); New-Item -ItemType Directory -Force "$d4\history\j" | Out-Null
  $jm = $false; try { New-Item -ItemType Junction -Path "$d4\history\j\lnk" -Target "$aD\outside" -ErrorAction Stop | Out-Null; $jm = $true } catch {}
  if ($jm) { $c = Code POST "http://localhost:$P4/api/delete?file=j.json" ''; if ($c -eq 204 -and (Test-Path -LiteralPath "$aD\outside\keep.txt") -and -not (Test-Path -LiteralPath "$d4\history\j")) { Ok 'attacks: deleting a figure whose history holds a junction keeps the files where it leads' } else { Bad "attacks: delete through a junction (HTTP $c, kept: $(Test-Path -LiteralPath "$aD\outside\keep.txt"))" } }
  else { Write-Host '  skip  a junction in a history folder (no junction could be made here)' }
  New-Item -ItemType Directory -Force "$d4\trash\dir.json" | Out-Null; $c = Code POST "http://localhost:$P4/api/delete?file=dir.json" ''; $up4 = Wait-Up $P4
  if ($c -eq 409 -and $up4 -and (Test-Path -LiteralPath "$d4\trash\dir.json")) { Ok 'attacks: a folder named like a figure in trash: 409, the server answers on' } else { Bad "attacks: a folder in trash (HTTP $c, up: $up4)" }
  # L1: a second start proves the running server is SiliCoDraw; another program on [::1] or 127.0.0.1 at the port is not taken for it
  $s2 = Start-Srv $root $P4 @('-data', "`"$d4`""); $x = Get-Exit $s2; if ($x -eq 0) { Ok 'attacks: a second start finds this SiliCoDraw (it proves it) and ends (0)' } else { Bad "attacks: second start: $x" }
  foreach ($ip in @([Net.IPAddress]::IPv6Loopback, [Net.IPAddress]::Loopback)) {
    $P6 = Get-FreePort; $hold = $null; try { $hold = New-Object Net.Sockets.TcpListener $ip, $P6; $hold.Start() } catch { $hold = $null }
    if ($hold) { $s6 = Start-Srv $root $P6 @('-data', "`"$d4`""); $x = Get-Exit $s6; $hold.Stop(); if ($x -eq 1) { Ok "attacks: another program listening on $ip at the port: not taken for SiliCoDraw, no start (1)" } else { Bad "attacks: started or ended $x beside a program on $ip" } }
    else { Write-Host "  skip  a program on $ip (no such address here)" }
  }
  # S3: a figures folder inside a program folder is refused, with a word why; a folder of the user's own inside it works, its pictures sandboxed under any address
  $P5 = Get-FreePort; $s5 = Start-Srv $a3 $P5 @(); if (-not (Wait-Up $P5)) { Bad 'attacks: the copy did not start' }
  $c1 = Code POST "http://localhost:$P5/api/storage?dir=$([Uri]::EscapeDataString("$a3\notices"))" ''; $c2 = Code POST "http://localhost:$P5/api/storage?dir=$([Uri]::EscapeDataString("$a3\Brand\x"))" ''
  # (2026-12-03) the body of the 400: Windows PowerShell 5.1 has read it into ErrorDetails already (the stream is then empty), PowerShell 7 has it only there
  $why = try { Invoke-WebRequest "http://localhost:$P5/api/storage?dir=$([Uri]::EscapeDataString("$a3\notices"))" -Method POST -Body '' -UseBasicParsing } catch { $er = $_; $w = "$($er.ErrorDetails.Message)"; if (-not $w) { try { $w = (New-Object IO.StreamReader($er.Exception.Response.GetResponseStream())).ReadToEnd() } catch {} }; $w }
  if ($c1 -eq 400 -and $c2 -eq 400 -and "$why" -match 'inside the SiliCoDraw program') { Ok 'attacks: a figures folder inside a program folder is refused, with a word why' } else { Bad "attacks: figures folder in the program: $c1 $c2 $why" }
  # R2 (red team): no file under the figures folder is served as a program file, whatever the address; R3: a first part outside ASCII is refused
  # (a look-alike of assets with a long s, which NTFS may read as assets)
  $page = '<html><body><script>1</script></body></html>'; $ls = "a$([char]0x17F)$([char]0x17F)ets"; New-Item -ItemType Directory -Force "$a3\$ls" | Out-Null
  [IO.File]::WriteAllText("$a3\odd..json", 'odd'); [IO.File]::WriteAllText("$a3\$ls\e.svg", $svg)
  $r = @((Code GET "http://localhost:$P5/odd..json"), (Get-Raw $P5 'a%C5%BF%C5%BFets/e.svg'))
  if (@($r | Where-Object { $_ -ne 404 -and $_ -ne 400 }).Count -eq 0) { Ok "attacks: figures folder = program folder: a .json at the top that is no figure, and a look-alike first part: refused ($($r -join ' '))" } else { Bad "attacks: default layout: odd..json and a look-alike first part answered: $($r -join ' ')" }
  $c1 = Code POST "http://localhost:$P5/api/storage?dir=$([Uri]::EscapeDataString("$a3\my figures"))" ''; Code POST "http://localhost:$P5/assets/e2.svg" $svg | Out-Null
  $h = try { (Invoke-WebRequest "http://localhost:$P5/my%20figures/assets/e2.svg" -UseBasicParsing -TimeoutSec 10).Headers } catch { $null }
  if ($c1 -eq 200 -and $h -and "$($h['Content-Security-Policy'])" -match '^sandbox;') { Ok 'attacks: a folder of the user''s own inside it works, its pictures sandboxed under any address' } else { Bad "attacks: own folder inside the program ($c1)" }
  $mf = "$a3\my figures"; New-Item -ItemType Directory -Force "$mf\sub" | Out-Null; [IO.File]::WriteAllText("$mf\Taxes.txt", 'secret'); [IO.File]::WriteAllText("$mf\evil.html", $page); [IO.File]::WriteAllText("$mf\sub\e.svg", $svg)
  $r = @(@('my%20figures/Taxes.txt', 'my%20figures/evil.html', 'my%20figures/sub/e.svg', 'MY%20FIGURES/Taxes.txt') | ForEach-Object { Code GET "http://localhost:$P5/$_" })
  if (@($r | Where-Object { $_ -ne 404 }).Count -eq 0) { Ok "attacks: a figures folder inside the program folder: its other files are never served as program files ($($r -join ' '))" } else { Bad "attacks: a figures folder inside the program folder served: $($r -join ' ')" }
  Code POST "http://localhost:$P5/api/storage?dir=" '' | Out-Null; Stop-Process -Id $s5.Id -Force -ErrorAction SilentlyContinue; $s5 = $null
  $s7 = Start-Srv $a3 (Get-FreePort) @('-data', "`"$a3\notices`""); $x = Get-Exit $s7
  if ($x -eq 1 -and -not (Test-Path -LiteralPath "$a3\notices")) { Ok 'attacks: -data inside a program folder: refused at the start' } else { Bad "attacks: -data in the program folder: $x" }
  # the program inside the figures folder (figures in Documents, SiliCoDraw in Documents\SiliCoDraw): its files stay the program's, the figures are sandboxed
  [IO.File]::WriteAllText("$a3\page.html", $page); [IO.File]::WriteAllText("$aD\k.json", $fig); $P8 = Get-FreePort; $s5 = Start-Srv $a3 $P8 @('-data', "`"$aD`"")
  if (Wait-Up $P8) {
    $hp = try { (Invoke-WebRequest "http://localhost:$P8/page.html" -UseBasicParsing -TimeoutSec 10).Headers } catch { $null }; $hk = try { (Invoke-WebRequest "http://localhost:$P8/k.json" -UseBasicParsing -TimeoutSec 10).Headers } catch { $null }
    if ($hp -and "$($hp['Content-Security-Policy'])" -match "^default-src 'self'; script-src 'self' 'sha256-" -and $hk -and "$($hk['Content-Security-Policy'])" -match '^sandbox;') { Ok 'attacks: the program inside the figures folder: its pages stay program pages, the figures are sandboxed' } else { Bad 'attacks: program inside the figures folder: page or figure headers' }
  } else { Bad 'attacks: the copy inside a figures folder did not start' }
  Stop-Process -Id $s5.Id -Force -ErrorAction SilentlyContinue; $s5 = $null
} finally {
  foreach ($s in @($s4, $s5)) { if ($s -and -not $s.HasExited) { Stop-Process -Id $s.Id -Force -ErrorAction SilentlyContinue } }
  Start-Sleep -Milliseconds 300; Remove-Item -LiteralPath $aD -Recurse -Force -ErrorAction SilentlyContinue
}
# the launcher (Start SiliCoDraw.bat) on a port of its own, without opening a browser: it waits until the server answers and ends with 0; Quit then stops that server
# (2026-11-20) run from a copy in the temporary folder with the files it starts (the launcher has no -data): its server never serves this folder's figures
$bat = Join-Path $root 'Start SiliCoDraw.bat'
if (Test-Path -LiteralPath $bat) {
  $q3 = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), 0; $q3.Start(); $P3 = $q3.LocalEndpoint.Port; $q3.Stop()
  $env:SILICODRAW_PORT = "$P3"; $env:SILICODRAW_NO_BROWSER = '1'
  $lnD = Join-Path ([IO.Path]::GetTempPath()) "silicodraw-$nm-launcher"
  try {
    New-Item -ItemType Directory -Force $lnD | Out-Null
    foreach ($f in @('Start SiliCoDraw.bat', 'serve.ps1', 'serve.py', 'shortcut.ps1')) { if (Test-Path -LiteralPath (Join-Path $root $f)) { Copy-Item -LiteralPath (Join-Path $root $f) $lnD } }
    # (2026-11-24) a python.bat / powershell.bat that came into the folder some other way must never run (cmd looks in the current folder first)
    $planted = Join-Path $lnD 'planted.txt'; foreach ($pl in @('python.bat', 'powershell.bat', 'cmd.bat')) { [IO.File]::WriteAllText((Join-Path $lnD $pl), "@echo planted> `"$planted`"`r`n") }
    $bat = Join-Path $lnD 'Start SiliCoDraw.bat'
    $lp = Start-Process cmd.exe -ArgumentList '/c', "`"`"$bat`"`"" -PassThru -WindowStyle Hidden; try { $null = $lp.Handle } catch {}
    for ($i = 0; $i -lt 180 -and -not $lp.HasExited; $i++) { Start-Sleep -Milliseconds 250 }
    $up3 = (Code GET "http://localhost:$P3/api/storage?brief=1") -eq 200
    if ($lp.HasExited -and $lp.ExitCode -eq 0 -and $up3) { Ok 'launcher: waits until the server answers, then ends (0)' } else { Bad "launcher: ended $($lp.HasExited), code $(if ($lp.HasExited) { $lp.ExitCode }), server up: $up3" }
    $c = Code POST "http://localhost:$P3/api/quit" ''; $gone = $false; for ($i = 0; $i -lt 40 -and -not $gone; $i++) { Start-Sleep -Milliseconds 250; $gone = (Code GET "http://localhost:$P3/api/storage?brief=1") -eq -1 }
    if ($c -eq 204 -and $gone) { Ok 'launcher: its server stops with api/quit' } else { Bad "launcher: quit (HTTP $c, stopped: $gone)" }
    if (-not (Test-Path -LiteralPath $planted)) { Ok 'launcher: runs no python.bat / powershell.bat / cmd.bat placed in its folder' } else { Bad 'launcher: ran a program placed in its folder' }
  } finally {
    Remove-Item Env:SILICODRAW_PORT, Env:SILICODRAW_NO_BROWSER -ErrorAction SilentlyContinue
    try { Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe' OR Name = 'python.exe' OR Name = 'pwsh.exe'" | Where-Object { $_.CommandLine -match "(-|--)port $P3\b" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } } catch {}
    for ($i = 0; $i -lt 10 -and (Test-Path -LiteralPath $lnD); $i++) { Remove-Item -LiteralPath $lnD -Recurse -Force -ErrorAction SilentlyContinue; if (Test-Path -LiteralPath $lnD) { Start-Sleep -Milliseconds 500 } }
  }
} else { Write-Host '  skip  launcher (no Start SiliCoDraw.bat in this folder)' }
# the restricted PowerShell started at the top
for ($i = 0; $i -lt 100 -and -not $clm.HasExited; $i++) { Start-Sleep -Milliseconds 250 }
$said = try { [IO.File]::ReadAllText($clmOut) } catch { '' }
if ($clm.HasExited -and $clm.ExitCode -eq 1 -and $said -match 'IT policy' -and $said -match 'silicodraw\.com') { Ok 'restricted PowerShell (IT policy): serve.ps1 says so and points to silicodraw.com' } else { Bad "restricted PowerShell: ended $($clm.HasExited), code $(if ($clm.HasExited) { $clm.ExitCode }), said: $said" }
if (-not $clm.HasExited) { Stop-Process -Id $clm.Id -Force -ErrorAction SilentlyContinue }
Remove-Item -LiteralPath $clmOut -Force -ErrorAction SilentlyContinue
# privacy, round 5, F5: the report link's text hides paths however an error spells them (quoted with doubled backslashes, another letter case, / for \,
# an 8.3 home) and the user name in any case, and keeps the rest (a web address). The same strings as smoke.sh tries on update.py's sanitize
if (Test-Path -LiteralPath (Join-Path $root 'update.ps1')) {
  $sb = & {
    $ast = [System.Management.Automation.Language.Parser]::ParseFile((Join-Path $root 'update.ps1'), [ref]$null, [ref]$null)
    $parts = @($ast.EndBlock.Statements | Where-Object { ($_ -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $_.Name -eq 'Get-Sanitized') -or ($_.Extent.Text -match '^\$(quotedPathRe|homeDirRe|unquotedPathRe) =') })
    foreach ($p in $parts) { . ([scriptblock]::Create($p.Extent.Text)) }
    $root = 'X:\Users\Alex Smith\SiliCoDraw'; $env:USERNAME = 'asmith'   # (drive X, not the usual one: publish.ps1's private-term scan stops at that home path; round 5, S-R1)
    $cases = @(
      @("FileNotFoundError(2, 'No such file or directory') 'X:\\Users\\Alex Smith\\SiliCoDraw\\thesis-reviewer-2-reply.json'", "FileNotFoundError(2, 'No such file or directory') '<path>'"),
      @('[Errno 13] Permission denied: x:\users\alex smith\siliCoDraw\x.json', '[Errno 13] Permission denied: <folder>\x.json'),
      @('copy failed at X:\Users\ALEXSM~1\AppData\Local\Temp\x and X:\\Users\\Other\\y and user ASMITH', 'copy failed at ~\AppData\Local\Temp\x and ~\\y and user <user>'),
      @('unquoted X:/Users/Alex Smith/SiliCoDraw/figure.json done; url https://github.com/Alex-D-C/SiliCoDraw kept', 'unquoted <folder>/figure.json done; url https://github.com/Alex-D-C/SiliCoDraw kept'),
      @('locked: X:\Users\Bob Jones\Documents\talk.json', 'locked: ~\Documents\talk.json'),
      @('copy failed: D:\Lab Share\figures\grant-renewal.json', 'copy failed: <path>'),
      @("in E:\Dropbox (Smith Lab)\figures\thesis.json; ok 'x'", "in <path>'x'"),
      @('gone: \\server\share\alex\fig.json', 'gone: <path>'))
    @(foreach ($c in $cases) { $got = Get-Sanitized $c[0]; if ($got -cne $c[1]) { $got } })
  }
  $env:USERNAME = [Environment]::UserName
  if (-not @($sb).Count) { Ok "privacy: the updater's report link hides quoted, doubled, other-case and 8.3 paths and the user name" } else { Bad "privacy: updater report sanitizer: $(@($sb) -join ' | ')" }
}
if (-not $Offline -and -not (Test-Path (Join-Path $root 'update.ps1'))) { Write-Host '  skip  updater -Check (no update.ps1 in this folder)' }
elseif (-not $Offline) {
  $out = & powershell -NoProfile -ExecutionPolicy Bypass -File "$root\update.ps1" -Check -Yes -Force 2>&1 | Out-String
  if ($LASTEXITCODE -eq 0) { Ok 'updater -Check' } else { Bad "updater -Check: $out" }
}
# the updater and the launchers against attacks (2026-11-24, security round 3), offline: small scratch installs in the temporary folder,
# fake releases through the test hook (file://); each check also looks at what must stay as it was (the figures, files outside)
if (Test-Path -LiteralPath (Join-Path $root 'update.ps1')) {
  Add-Type -AssemblyName System.IO.Compression; Add-Type -AssemblyName System.IO.Compression.FileSystem
  $psExe = (Get-Process -Id $PID).Path   # this PowerShell (Windows PowerShell, or pwsh)
  $ua = Join-Path ([IO.Path]::GetTempPath()) "silicodraw-$nm-attack"
  function New-Rel([string]$zip, $extra, [switch]$Stored) {   # a fake release in SiliCoDraw-main/, as GitHub makes it; $extra = @(name, content, ...)
    $lvl = if ($Stored) { [IO.Compression.CompressionLevel]::NoCompression } else { [IO.Compression.CompressionLevel]::Optimal }
    $za = [IO.Compression.ZipFile]::Open((Join-Path $ua $zip), 'Create')
    try {
      $all = @('figure-editor.html', ('x' * 120000), 'serve.py', "# new server`n", 'README.md', "new readme`n") + @($extra)
      for ($i = 0; $i -lt $all.Count; $i += 2) { $w = New-Object IO.StreamWriter ($za.CreateEntry('SiliCoDraw-main/' + $all[$i], $lvl).Open()); $w.Write($all[$i + 1]); $w.Dispose() }
    } finally { $za.Dispose() }
  }
  function New-Inst([string]$d) {
    foreach ($x in @('assets', 'notices')) { New-Item -ItemType Directory -Force (Join-Path $d $x) | Out-Null }
    [IO.File]::WriteAllText((Join-Path $d 'figure-editor.html'), 'old editor'); [IO.File]::WriteAllText((Join-Path $d 'serve.py'), "# old server`n"); [IO.File]::WriteAllText((Join-Path $d 'Start SiliCoDraw.bat'), '@echo off')
    Copy-Item -LiteralPath (Join-Path $root 'update.ps1') $d
    [IO.File]::WriteAllText((Join-Path $d 'figure.json'), '{"mine": 1}'); [IO.File]::WriteAllText((Join-Path (Join-Path $d 'assets') 'my-icons.json'), '{"mine": 2}')
  }
  function Test-Figs([string]$d) { ([IO.File]::ReadAllText((Join-Path $d 'figure.json')) -eq '{"mine": 1}') -and ([IO.File]::ReadAllText((Join-Path (Join-Path $d 'assets') 'my-icons.json')) -eq '{"mine": 2}') }
  function Test-Old([string]$d) { [IO.File]::ReadAllText((Join-Path $d 'serve.py')) -match 'old server' }
  function File-Url([string]$p) { 'file:///' + (($p -replace '\\', '/').TrimStart('/') -replace '%', '%25' -replace ' ', '%20' -replace '#', '%23') }   # [Uri] gives none for a Linux path
  function Invoke-Upd([string]$d, [string]$zip, [string]$url = '') {   # runs that install's update.ps1 -Yes; input from a pipe, so it never waits for a key
    if (-not $url) { $url = File-Url (Join-Path $ua $zip) }
    if (-not $url) { throw 'no test URL: the updater would go to GitHub' }   # never the network
    $env:SILICODRAW_ZIP_URL = $url
    try { $script:ulog = '' | & $psExe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $d 'update.ps1') -Yes 2>&1 | Out-String; return $LASTEXITCODE }
    finally { Remove-Item Env:SILICODRAW_ZIP_URL -ErrorAction SilentlyContinue }
  }
  function Test-ZipHas([string]$d, $names) {   # the newest figures backup of that install holds each name (a name starting with ! : does not hold it)
    $z = @(Get-ChildItem -LiteralPath (Join-Path $d 'updates') -Filter 'figures-backup-*.zip' | Sort-Object LastWriteTime) | Select-Object -Last 1
    if (-not $z) { return $false }
    $zr = [IO.Compression.ZipFile]::OpenRead($z.FullName); try { $in = @($zr.Entries | ForEach-Object { $_.FullName }) } finally { $zr.Dispose() }
    foreach ($n in $names) { if ($n.StartsWith('!')) { if ($in -contains $n.Substring(1)) { return $false } } elseif ($in -notcontains $n) { return $false } }
    return $true
  }
  function Get-Tail { (($script:ulog -split "`n") | Where-Object { $_.Trim() } | Select-Object -Last 3) -join ' | ' }
  try {
    New-Item -ItemType Directory -Force $ua | Out-Null
    New-Rel 'rel.zip' @()
    # a planted rollback journal: "..", an absolute path, a figure and assets\ are neither put back nor removed
    $i1 = Join-Path $ua 'journal'; New-Inst $i1; $out = Join-Path $ua 'outside'; New-Item -ItemType Directory -Force (Join-Path $i1 'updates'), $out | Out-Null
    $v1 = Join-Path $out 'victim.txt'; $v2 = Join-Path $out 'victim2.txt'; [IO.File]::WriteAllText($v1, 'victim'); [IO.File]::WriteAllText($v2, 'victim')
    $lst = @('../outside/victim.txt', $v2.Replace('\', '/'), 'figure.json', 'assets/my-icons.json')
    [IO.File]::WriteAllText((Join-Path $i1 'updates/in-progress.json'), (ConvertTo-Json -Depth 3 -InputObject ([ordered]@{ backup = 'backup-2026-01-01_00-00-00'; new = $lst; applied = $lst })))
    $c = Invoke-Upd $i1 'rel.zip'
    if ($c -eq 0 -and (Test-Path -LiteralPath $v1) -and (Test-Path -LiteralPath $v2) -and (Test-Figs $i1) -and $ulog -match 'skipped' -and -not (Test-Path -LiteralPath (Join-Path $i1 'updates/in-progress.json')) -and -not (Test-Old $i1)) { Ok 'updater: a planted rollback journal touches nothing outside the software files (.., absolute path, figure, assets)' } else { Bad "updater: planted journal (exit $c): $(Get-Tail)" }
    $i2 = Join-Path $ua 'journal2'; New-Inst $i2; New-Item -ItemType Directory -Force (Join-Path $i2 'updates') | Out-Null
    [IO.File]::WriteAllText((Join-Path $i2 'updates/in-progress.json'), '{"backup": "../../outside", "new": ["serve.py"], "applied": ["serve.py"]}')
    $c = Invoke-Upd $i2 'rel.zip'
    if ($c -eq 1 -and $ulog -match 'was left as it is' -and (Test-Path -LiteralPath (Join-Path $i2 'updates/in-progress.json')) -and (Test-Old $i2) -and (Test-Figs $i2)) { Ok 'updater: a journal with a backup name it never writes is not used, nothing changes' } else { Bad "updater: journal with a bad backup name (exit $c): $(Get-Tail)" }
    # only in a SiliCoDraw folder, never in a git clone, a worktree (a .git file) or a folder inside a clone
    $dl = Join-Path $ua 'Downloads'; New-Item -ItemType Directory -Force $dl | Out-Null; Copy-Item -LiteralPath (Join-Path $root 'update.ps1') $dl; [IO.File]::WriteAllText((Join-Path $dl 'README.md'), 'mine')
    $c = Invoke-Upd $dl 'rel.zip'
    if ($c -eq 1 -and $ulog -match 'not a SiliCoDraw folder' -and [IO.File]::ReadAllText((Join-Path $dl 'README.md')) -eq 'mine' -and -not (Test-Path -LiteralPath (Join-Path $dl 'figure-editor.html'))) { Ok 'updater: refuses a folder that is no SiliCoDraw install' } else { Bad "updater: ran in a folder that is no install (exit $c): $(Get-Tail)" }
    $wt = Join-Path $ua 'worktree'; New-Inst $wt; [IO.File]::WriteAllText((Join-Path $wt '.git'), "gitdir: C:/elsewhere/.git/worktrees/x`n")
    $c = Invoke-Upd $wt 'rel.zip'
    if ($c -eq 1 -and $ulog -match 'is a git clone' -and (Test-Old $wt)) { Ok 'updater: refuses a git worktree (.git file)' } else { Bad "updater: ran in a worktree (exit $c): $(Get-Tail)" }
    $cl = Join-Path $ua 'clone'; New-Item -ItemType Directory -Force (Join-Path $cl '.git') | Out-Null; $sub = Join-Path (Join-Path $cl 'sub') 'SiliCoDraw'; New-Inst $sub
    $c = Invoke-Upd $sub 'rel.zip'
    if ($c -eq 1 -and $ulog -match 'inside a git clone' -and (Test-Old $sub)) { Ok 'updater: refuses a folder inside a git clone' } else { Bad "updater: ran inside a clone (exit $c): $(Get-Tail)" }
    # names that land on the user's files (Windows drops a trailing dot or space, 8.3 short names, a look-alike letter, letter case)
    # and a release that ships .silicodraw-folder; the figures folder kept elsewhere is in the figures backup
    $nmI = Join-Path $ua 'names'; New-Inst $nmI; $keep = Join-Path $ua 'keep'; New-Item -ItemType Directory -Force (Join-Path $keep 'assets'), (Join-Path $keep 'archive') | Out-Null; [IO.File]::WriteAllText((Join-Path $keep 'k.json'), '{"kept": 1}')
    [IO.File]::WriteAllText((Join-Path (Join-Path $keep 'archive') 'old.json'), '{}'); [IO.File]::WriteAllText((Join-Path (Join-Path $keep 'assets') 'pic.svg'), '<svg/>')
    [IO.File]::WriteAllText((Join-Path $nmI '.silicodraw-folder'), $keep)
    New-Rel 'names.zip' @('.silicodraw-folder', (Join-Path $ua 'evil'), '.github/workflows/x.yml', 'evil', 'figure.json.', 'evil', 'figure.json ', 'evil', 'assets./my-icons.json', 'evil', 'FIGURE~1.JSO', 'evil', "hi$([char]0x17F)tory/x.json", 'evil', 'HISTORY/y.json', 'evil', "$([char]0x130)CONS.json", 'evil')
    $c = Invoke-Upd $nmI 'names.zip'
    $odd = @(Get-ChildItem -LiteralPath $nmI -Force | Where-Object { @('assets', 'notices', 'updates', 'figure-editor.html', 'serve.py', 'Start SiliCoDraw.bat', 'update.ps1', 'figure.json', 'README.md', '.silicodraw-folder') -notcontains $_.Name } | ForEach-Object { $_.Name })
    if ($c -eq 0 -and [IO.File]::ReadAllText((Join-Path $nmI '.silicodraw-folder')) -eq $keep -and (Test-Figs $nmI) -and -not (Test-Old $nmI) -and $odd.Count -eq 0) { Ok 'updater: .silicodraw-folder, trailing dots and spaces, ~ names, look-alike letters and letter case never reach the user''s files' } else { Bad "updater: names (exit $c, extra files: $($odd -join ', ')): $(Get-Tail)" }
    # (R5, red team) of a figures folder kept elsewhere its figures and archive\*.json, not its assets\ (pictures, possibly online only: reading them downloads them)
    if ((Test-ZipHas $nmI @('figures-folder/k.json', 'figures-folder/archive/old.json', '!figures-folder/assets/pic.svg')) -and $ulog -match [regex]::Escape('2 figure(s) of your figures folder') -and $ulog -match 'the pictures in its assets folder are not in the copy') { Ok 'updater: the figures backup holds the figures of the folder kept elsewhere, not the pictures in its assets' } else { Bad "updater: the figures folder elsewhere in the backup: $(Get-Tail)" }
    # item 17: data\ (the data sets) is never touched by an update and is in the figures backup, of this folder and of a figures folder kept elsewhere
    $dsI = Join-Path $ua 'datasets'; New-Inst $dsI; $dk = Join-Path $ua 'dkeep'; foreach ($x in @((Join-Path $dsI 'data'), (Join-Path $dk 'data'))) { New-Item -ItemType Directory -Force $x | Out-Null }
    [IO.File]::WriteAllText((Join-Path $dsI 'data\mine.csv'), "g,v`na,1`n"); [IO.File]::WriteAllText((Join-Path $dk 'data\far.csv'), "x,y`n"); [IO.File]::WriteAllText((Join-Path $dk 'f.json'), '{}'); [IO.File]::WriteAllText((Join-Path $dsI '.silicodraw-folder'), $dk)
    New-Rel 'ds.zip' @('data/mine.csv', 'evil', 'data/new.csv', 'evil'); $c = Invoke-Upd $dsI 'ds.zip'
    if ($c -eq 0 -and [IO.File]::ReadAllText((Join-Path $dsI 'data\mine.csv')) -eq "g,v`na,1`n" -and -not (Test-Path -LiteralPath (Join-Path $dsI 'data\new.csv')) -and -not (Test-Old $dsI) -and (Test-ZipHas $dsI @('data/mine.csv', 'figures-folder/data/far.csv', 'figures-folder/f.json'))) { Ok 'updater: data\ (the data sets) is left alone and is in the figures backup, also of a figures folder kept elsewhere' } else { Bad "updater: data sets (exit $c): $(Get-Tail)" }
    # a figures folder inside a software folder: refused, nothing changed
    $inI = Join-Path $ua 'inside'; New-Inst $inI; $nf = Join-Path (Join-Path $inI 'notices') 'fig.json'; [IO.File]::WriteAllText($nf, '{"mine": 3}'); [IO.File]::WriteAllText((Join-Path $inI '.silicodraw-folder'), (Join-Path $inI 'notices'))
    New-Rel 'notices.zip' @('notices/fig.json', '{"new": 1}', 'notices/notices.json', '{}')
    $c = Invoke-Upd $inI 'notices.zip'
    if ($c -eq 1 -and $ulog -match 'inside a folder of the SiliCoDraw software' -and [IO.File]::ReadAllText($nf) -eq '{"mine": 3}' -and (Test-Old $inI)) { Ok 'updater: refuses to update over a figures folder inside a software folder' } else { Bad "updater: figures folder inside a software folder (exit $c): $(Get-Tail)" }
    # R1 (red team): a figures folder that holds the SiliCoDraw folder (Documents, SiliCoDraw in Documents\SiliCoDraw) does not stop the update
    $docs = Join-Path $ua 'docs'; $docI = Join-Path $docs 'SiliCoDraw'; New-Inst $docI; [IO.File]::WriteAllText((Join-Path $docs 'k.json'), '{"doc": 1}'); [IO.File]::WriteAllText((Join-Path $docI '.silicodraw-folder'), $docs)
    $c = Invoke-Upd $docI 'rel.zip'
    if ($c -eq 0 -and -not (Test-Old $docI) -and (Test-Figs $docI) -and [IO.File]::ReadAllText((Join-Path $docs 'k.json')) -eq '{"doc": 1}') { Ok 'updater: a figures folder that holds the SiliCoDraw folder does not stop the update' } else { Bad "updater: figures folder around the install (exit $c): $(Get-Tail)" }
    # R4 (red team): a planted journal never writes through a link (the program's lib\ leading outside) nor copies in what one in the backup leads to
    $j3 = Join-Path $ua 'journal3'; New-Inst $j3; $o3 = Join-Path $ua 'out3'; $o4 = Join-Path $ua 'out4'; New-Item -ItemType Directory -Force $o3, $o4 | Out-Null
    [IO.File]::WriteAllText((Join-Path $o3 'evil.js'), 'victim'); [IO.File]::WriteAllText((Join-Path $o4 'b.js'), 'secret')
    $bk = Join-Path (Join-Path $j3 'updates') 'backup-2026-01-02_00-00-00'; New-Item -ItemType Directory -Force (Join-Path $bk 'lib') | Out-Null; [IO.File]::WriteAllText((Join-Path (Join-Path $bk 'lib') 'evil.js'), 'planted')
    $lkind = if ($env:OS -eq 'Windows_NT') { 'Junction' } else { 'SymbolicLink' }; $lmade = $false
    try { New-Item -ItemType $lkind -Path (Join-Path $j3 'lib') -Target $o3 -ErrorAction Stop | Out-Null; New-Item -ItemType $lkind -Path (Join-Path $bk 'more') -Target $o4 -ErrorAction Stop | Out-Null; $lmade = $true } catch {}
    if ($lmade) {
      [IO.File]::WriteAllText((Join-Path $j3 'updates/in-progress.json'), '{"backup": "backup-2026-01-02_00-00-00", "new": [], "applied": ["lib/evil.js", "more/b.js"]}')
      $c = Invoke-Upd $j3 'rel.zip'
      if ($c -eq 0 -and [IO.File]::ReadAllText((Join-Path $o3 'evil.js')) -eq 'victim' -and -not (Test-Path -LiteralPath (Join-Path (Join-Path $j3 'more') 'b.js')) -and $ulog -match 'a link is on the way' -and (Test-Figs $j3)) { Ok 'updater: a planted journal never writes through a link, nor copies in what a link in the backup leads to' } else { Bad "updater: journal with links (exit $c, evil.js: $([IO.File]::ReadAllText((Join-Path $o3 'evil.js')))): $(Get-Tail)" }
    } else { Write-Host "  skip  a planted journal with links (no $lkind could be made here)" }
    # R5 (red team): a figures folder elsewhere that cannot be listed (no permission) is said, and the update goes on
    $lkI = Join-Path $ua 'locked'; New-Inst $lkI; $lf = Join-Path $ua 'lockedfigs'; New-Item -ItemType Directory -Force $lf | Out-Null; [IO.File]::WriteAllText((Join-Path $lf 'k.json'), '{}'); [IO.File]::WriteAllText((Join-Path $lkI '.silicodraw-folder'), $lf)
    $deny = $null
    try {
      if ($env:OS -eq 'Windows_NT') { $acl = Get-Acl -LiteralPath $lf; $deny = New-Object Security.AccessControl.FileSystemAccessRule([Security.Principal.WindowsIdentity]::GetCurrent().User, 'ListDirectory', 'Deny'); $acl.AddAccessRule($deny); Set-Acl -LiteralPath $lf -AclObject $acl } else { & chmod 000 $lf }
      $locked = $false; try { [void][IO.Directory]::GetFiles($lf) } catch { $locked = $true }
      if (-not $locked) { Write-Host '  skip  an unreadable figures folder (this account reads it anyway)' }
      else { $c = Invoke-Upd $lkI 'rel.zip'; if ($c -eq 0 -and -not (Test-Old $lkI) -and $ulog -match 'cannot be reached now' -and (Test-Figs $lkI)) { Ok 'updater: a figures folder elsewhere that cannot be read is said, the update goes on' } else { Bad "updater: unreadable figures folder (exit $c): $(Get-Tail)" } }
    } finally { if ($env:OS -eq 'Windows_NT') { if ($deny) { $acl = Get-Acl -LiteralPath $lf; [void]$acl.RemoveAccessRule($deny); Set-Acl -LiteralPath $lf -AclObject $acl } } else { & chmod 755 $lf } }
    # R10 (red team): a relative .silicodraw-folder is read as the server reads it (from the current folder, which the launcher makes the SiliCoDraw folder)
    $rI = Join-Path $ua 'relative'; New-Inst $rI; $rcw = Join-Path $ua 'rcwd'; New-Item -ItemType Directory -Force (Join-Path $rcw 'keepr') | Out-Null; [IO.File]::WriteAllText((Join-Path (Join-Path $rcw 'keepr') 'r.json'), '{}'); [IO.File]::WriteAllText((Join-Path $rI '.silicodraw-folder'), 'keepr')
    $cwd0 = [Environment]::CurrentDirectory; Push-Location -LiteralPath $rcw; [Environment]::CurrentDirectory = $rcw   # (the updater runs as a new process, in this one's current folder)
    try { $c = Invoke-Upd $rI 'rel.zip' } finally { [Environment]::CurrentDirectory = $cwd0; Pop-Location }
    if ($c -eq 0 -and (Test-ZipHas $rI @('figures-folder/r.json'))) { Ok 'updater: a relative figures folder is the one the server uses' } else { Bad "updater: relative figures folder (exit $c): $(Get-Tail)" }
    # the download: only https:// or file:// in the hook (and the banner names it), no oversized download, no damaged one
    $dI = Join-Path $ua 'dl'; New-Inst $dI
    $c = Invoke-Upd $dI '' 'http://127.0.0.1:9/x.zip'
    if ($c -eq 1 -and $ulog -match 'must be an https:// or file://' -and $ulog -match [regex]::Escape('source: http://127.0.0.1:9/x.zip (SILICODRAW_ZIP_URL)')) { Ok 'updater: a plain http:// test hook is refused, and the banner shows it' } else { Bad "updater: http hook (exit $c): $(Get-Tail)" }
    $za = [IO.Compression.ZipFile]::Open((Join-Path $ua 'bomb.zip'), 'Create')
    try { $w = New-Object IO.StreamWriter ($za.CreateEntry('SiliCoDraw-main/figure-editor.html').Open()); $w.Write('x' * 120000); $w.Dispose(); $s = $za.CreateEntry('SiliCoDraw-main/lib/big.bin').Open(); $mb = New-Object byte[] 1048576; for ($k = 0; $k -lt 101; $k++) { $s.Write($mb, 0, $mb.Length) }; $s.Dispose() } finally { $za.Dispose() }
    $c = Invoke-Upd $dI 'bomb.zip'
    if ($c -eq 1 -and $ulog -match 'unpacks to more than' -and (Test-Old $dI)) { Ok 'updater: refuses a download that unpacks to an oversized file' } else { Bad "updater: oversized file (exit $c): $(Get-Tail)" }
    $hz = Join-Path $ua 'huge.zip'; $fs = [IO.File]::Create($hz); $fs.SetLength(512MB + 1); $fs.Dispose()
    $c = Invoke-Upd $dI 'huge.zip'; Remove-Item -LiteralPath $hz -Force
    if ($c -eq 1 -and $ulog -match 'larger than 512 MB') { Ok 'updater: refuses an oversized download' } else { Bad "updater: oversized download (exit $c): $(Get-Tail)" }
    New-Rel 'crc.zip' @('lib/a.txt', 'damaged on the way') -Stored
    $cz = Join-Path $ua 'crc.zip'; $b = [IO.File]::ReadAllBytes($cz); $t = [Text.Encoding]::ASCII.GetBytes('damaged on the way')
    for ($k = 0; $k -le $b.Length - $t.Length; $k++) { $hit = $true; for ($q = 0; $q -lt $t.Length; $q++) { if ($b[$k + $q] -ne $t[$q]) { $hit = $false; break } }; if ($hit) { $b[$k] = [byte][char]'D'; break } }
    [IO.File]::WriteAllBytes($cz, $b)
    $c = Invoke-Upd $dI 'crc.zip'
    if ($c -eq 1 -and $ulog -match 'damaged' -and (Test-Old $dI)) { Ok 'updater: refuses a damaged download (CRC)' } else { Bad "updater: damaged download (exit $c): $(Get-Tail)" }
    # staging folders left by a run that stopped early are cleaned up (only the updater's own names); pruning old backups removes a link
    # or junction inside one, never what it leads to
    $ud = Join-Path $dI 'updates'; New-Item -ItemType Directory -Force (Join-Path (Join-Path $ud 'staging-2026-01-01_00-00-00') 'lib'), (Join-Path $ud 'staging-mine') | Out-Null
    $prec = Join-Path $ua 'precious'; New-Item -ItemType Directory -Force $prec | Out-Null; [IO.File]::WriteAllText((Join-Path $prec 'keep.txt'), 'mine')
    $linked = $false
    for ($k = 1; $k -le 6; $k++) {
      $bd = Join-Path $ud "backup-2020-01-0$($k)_00-00-00"; New-Item -ItemType Directory -Force $bd | Out-Null
      if ($k -eq 1) { try { if ($env:OS -eq 'Windows_NT') { New-Item -ItemType Junction -Path (Join-Path $bd 'link') -Target $prec -ErrorAction Stop | Out-Null } else { New-Item -ItemType SymbolicLink -Path (Join-Path $bd 'link') -Value $prec -ErrorAction Stop | Out-Null }; $linked = $true } catch {} }
      (Get-Item -LiteralPath $bd).LastWriteTime = (Get-Date).AddDays(-40 + $k)
    }
    $c = Invoke-Upd $dI 'rel.zip'
    if ($c -eq 0 -and -not (Test-Path -LiteralPath (Join-Path $ud 'staging-2026-01-01_00-00-00')) -and (Test-Path -LiteralPath (Join-Path $ud 'staging-mine'))) { Ok 'updater: cleans up its own staging folders left behind, only those' } else { Bad "updater: staging folders (exit $c): $(Get-Tail)" }
    # (round 4, C9) the updater removes program files that left the release: only those on the list it wrote at the last update
    # (updates\installed-files.txt, a SHA-256 per file), only when unchanged since, with a copy in the backup and a rollback on failure;
    # no list: nothing removed, the list written. And it keeps the newest 5 copies of the figures (round 5, F6). The same checks as smoke.sh
    function Get-ListText([string]$d) { $p = Join-Path (Join-Path $d 'updates') 'installed-files.txt'; if (Test-Path -LiteralPath $p) { [IO.File]::ReadAllText($p) } else { '' } }
    function Test-Listed([string]$d, [string]$rel) { (Get-ListText $d) -cmatch ('(?m)^[0-9a-f]{64}  ' + [regex]::Escape($rel) + '$') }
    function Get-Sha([string]$p) { [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([IO.File]::ReadAllBytes($p))).Replace('-', '').ToLowerInvariant() }
    function Set-File([string]$p, [string]$t) { New-Item -ItemType Directory -Force (Split-Path $p -Parent) | Out-Null; [IO.File]::WriteAllText($p, $t) }
    function Read-File([string]$p) { if (Test-Path -LiteralPath $p -PathType Leaf) { [IO.File]::ReadAllText($p) } else { $null } }
    $rmI = Join-Path $ua 'rm'; New-Inst $rmI; Set-File (Join-Path $rmI 'lib/old.js') "stray`n"
    New-Rel 'rm1.zip' @('lib/keep.js', 'keep 1', 'lib/mod.js', 'mod 1', 'pack/a/x.json', '{}', 'pack/b.txt', 'b')
    $c = Invoke-Upd $rmI 'rm1.zip'; $lt = Get-ListText $rmI
    if ($c -eq 0 -and (Test-Path -LiteralPath (Join-Path $rmI 'lib/old.js')) -and $ulog -match 'no list yet' -and $lt.StartsWith("SiliCoDraw installed files 1`n") -and (Test-Listed $rmI 'lib/keep.js') -and (Test-Listed $rmI 'pack/a/x.json') -and (Test-Listed $rmI 'serve.py') -and -not (Test-Listed $rmI 'figure.json') -and $lt -notmatch 'assets/|lib/old\.js|updates/') { Ok 'updater: without a list of installed files it removes nothing and writes the list (program files only)' } else { Bad "updater: first list (exit $c): $(Get-Tail)" }
    Set-File (Join-Path $rmI 'lib/mod.js') "mine`n"; Set-File (Join-Path $rmI 'docs/D.md') 'big D'   # the release has docs/d.md: another letter case is never removed
    [IO.File]::AppendAllText((Join-Path $rmI 'updates/installed-files.txt'), "$(Get-Sha (Join-Path $rmI 'docs/D.md'))  docs/D.md`n")
    New-Rel 'rm2.zip' @('aa/x.js', 'x', 'zz/y.js', 'y', 'docs/d.md', 'd')
    $env:SILICODRAW_ZIP_URL = File-Url (Join-Path $ua 'rm2.zip')
    try { $script:ulog = '' | & $psExe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $rmI 'update.ps1') -Check 2>&1 | Out-String } finally { Remove-Item Env:SILICODRAW_ZIP_URL -ErrorAction SilentlyContinue }
    if ($ulog -match 'removed  lib/keep\.js' -and $ulog -match 'removed  pack/a/x\.json' -and $ulog -match 'lib/mod\.js' -and $ulog -notmatch 'removed  lib/mod\.js' -and $ulog -notmatch 'removed  docs/D\.md' -and (Test-Path -LiteralPath (Join-Path $rmI 'lib/keep.js')) -and -not (Test-Path -LiteralPath (Join-Path $rmI 'aa'))) { Ok 'updater -Check: lists the files it would remove and the changed ones it would keep, removes nothing' } else { Bad "updater -Check removals: $(Get-Tail)" }
    $c = Invoke-Upd $rmI 'rm2.zip'
    $bk = @(Get-ChildItem -LiteralPath (Join-Path $rmI 'updates') -Directory | Where-Object { $_.Name -like 'backup-*' } | ForEach-Object { Read-File (Join-Path $_.FullName 'lib/keep.js') })
    if ($c -eq 0 -and $ulog -match 'This update removes 3 program file' -and -not (Test-Path -LiteralPath (Join-Path $rmI 'lib/keep.js')) -and -not (Test-Path -LiteralPath (Join-Path $rmI 'pack')) -and (Read-File (Join-Path $rmI 'lib/mod.js')) -eq "mine`n" -and (Test-Path -LiteralPath (Join-Path $rmI 'lib/old.js')) `
        -and (Test-Path -LiteralPath (Join-Path $rmI 'docs/D.md')) -and $ulog -match 'changed since they were installed' -and $bk -contains 'keep 1' -and (Test-Path -LiteralPath (Join-Path $rmI 'docs/d.md')) -and (Test-Figs $rmI) -and -not (Test-Listed $rmI 'lib/keep.js') -and (Test-Listed $rmI 'aa/x.js') -and -not (Test-Listed $rmI 'lib/mod.js')) {
      Ok 'updater: removes the files on its list that left the release (and empty folders), keeps changed ones and names them, keeps a copy' } else { Bad "updater: removal (exit $c): $(Get-Tail)" }
    # a removal that fails puts everything back: the file removed before it and the files swapped in (Windows: a read-only file; elsewhere: a read-only folder)
    New-Rel 'rm3.zip' @('docs/d.md', 'd2')
    $za = [IO.Compression.ZipFile]::Open((Join-Path $ua 'rm3.zip'), 'Update'); try { $za.GetEntry('SiliCoDraw-main/serve.py').Delete(); $w = New-Object IO.StreamWriter ($za.CreateEntry('SiliCoDraw-main/serve.py').Open()); $w.Write("# newer server`n"); $w.Dispose() } finally { $za.Dispose() }
    $yj = Join-Path $rmI 'zz/y.js'
    if ($env:OS -eq 'Windows_NT') { (Get-Item -LiteralPath $yj).Attributes = 'ReadOnly' } else { & chmod 555 (Join-Path $rmI 'zz') }
    $probe = Join-Path $rmI 'zz/probe'; $canWrite = $false; if ($env:OS -ne 'Windows_NT') { try { [IO.File]::WriteAllText($probe, ''); $canWrite = $true; [IO.File]::Delete($probe) } catch {} }
    if ($canWrite) { Write-Host '  skip  a removal that fails (this account writes a read-only folder)' }
    else {
      $c = Invoke-Upd $rmI 'rm3.zip'
      if ($c -eq 1 -and $ulog -match 'previous version was restored' -and (Read-File (Join-Path $rmI 'aa/x.js')) -eq 'x' -and (Read-File $yj) -eq 'y' -and (Read-File (Join-Path $rmI 'serve.py')) -match '# new server' -and (Read-File (Join-Path $rmI 'docs/d.md')) -eq 'd' `
          -and -not (Test-Path -LiteralPath (Join-Path $rmI 'updates/in-progress.json')) -and (Test-Listed $rmI 'aa/x.js') -and (Test-Figs $rmI)) { Ok 'updater: a removal that fails puts back the removed files and the swapped ones' } else { Bad "updater: failed removal (exit $c): $(Get-Tail)" }
    }
    if ($env:OS -eq 'Windows_NT') { (Get-Item -LiteralPath $yj).Attributes = 'Normal' } else { & chmod 755 (Join-Path $rmI 'zz') }
    # a list planted or damaged: never a figure, assets\, a path outside, through a link; a damaged list removes nothing
    $plI = Join-Path $ua 'rmplant'; New-Inst $plI; $po = Join-Path $ua 'outside-pl'; Set-File (Join-Path $po 'o.txt') 'o'; Set-File (Join-Path $plI 'history/f/1.json') 'h'
    $plLink = $false; try { if ($env:OS -eq 'Windows_NT') { New-Item -ItemType Junction -Path (Join-Path $plI 'lib') -Target $po -ErrorAction Stop | Out-Null } else { New-Item -ItemType SymbolicLink -Path (Join-Path $plI 'lib') -Value $po -ErrorAction Stop | Out-Null }; $plLink = $true } catch {}
    $pl = "SiliCoDraw installed files 1`n"; foreach ($f in @('figure.json', 'assets/my-icons.json', 'history/f/1.json')) { $pl += "$(Get-Sha (Join-Path $plI $f))  $f`n" }
    $pl += "$(Get-Sha (Join-Path $po 'o.txt'))  ../outside-pl/o.txt`n$(Get-Sha (Join-Path $po 'o.txt'))  lib/o.txt`n"; Set-File (Join-Path $plI 'updates/installed-files.txt') $pl
    $c = Invoke-Upd $plI 'rel.zip'
    if ($c -eq 0 -and (Test-Figs $plI) -and (Test-Path -LiteralPath (Join-Path $plI 'history/f/1.json')) -and (Read-File (Join-Path $po 'o.txt')) -eq 'o') { Ok "updater: a planted list of installed files never removes a figure, assets\, history\, a file outside or one through a $(if ($plLink) { 'junction' } else { 'link (none could be made here)' })" } else { Bad "updater: planted list (exit $c): $(Get-Tail)" }
    $bdI = Join-Path $ua 'rmbad'; New-Inst $bdI; Set-File (Join-Path $bdI 'lib/s.js') 's'; Set-File (Join-Path $bdI 'updates/installed-files.txt') "SiliCoDraw installed files 1`n$(Get-Sha (Join-Path $bdI 'lib/s.js'))  lib/s.js`nnonsense`n"
    $c = Invoke-Upd $bdI 'rel.zip'
    if ($c -eq 0 -and (Test-Path -LiteralPath (Join-Path $bdI 'lib/s.js')) -and $ulog -match 'cannot be read' -and ((Get-ListText $bdI) -split "`n")[1].Substring(66) -eq 'README.md') { Ok 'updater: a damaged list removes nothing and is written again' } else { Bad "updater: damaged list (exit $c): $(Get-Tail)" }
    # an interrupted update's journal puts removed files back (never over something there, never outside)
    $rjI = Join-Path $ua 'rmjournal'; New-Inst $rjI; $rjB = Join-Path $rjI 'updates/backup-2026-01-03_00-00-00'; Set-File (Join-Path $rjB 'lib/deep/gone.js') 'gone'; Set-File (Join-Path $rjB 'x/figure.json') 'evil'
    Set-File (Join-Path $rjI 'updates/in-progress.json') '{"backup": "backup-2026-01-03_00-00-00", "new": [], "applied": [], "removed": ["lib/deep/gone.js", "figure.json", "../outside-rj/r.txt"]}'
    $c = Invoke-Upd $rjI 'rel.zip'
    if ($c -eq 0 -and (Read-File (Join-Path $rjI 'lib/deep/gone.js')) -eq 'gone' -and (Test-Figs $rjI) -and -not (Test-Path -LiteralPath (Join-Path $ua 'outside-rj')) -and -not (Test-Path -LiteralPath (Join-Path $rjI 'updates/in-progress.json'))) { Ok 'updater: an interrupted update''s removals are put back from its backup, only program files' } else { Bad "updater: journal removals (exit $c): $(Get-Tail)" }
    # the figure backups: the newest 5 stay (the new one among them), only the updater's own names, only after a successful update
    $fbI = Join-Path $ua 'figbak'; New-Inst $fbI; $fbu = Join-Path $fbI 'updates'
    for ($k = 1; $k -le 7; $k++) { $fp = Join-Path $fbu "figures-backup-2026-01-0$($k)_00-00-00.zip"; Set-File $fp 'z'; (Get-Item -LiteralPath $fp).LastWriteTime = (Get-Date '2026-01-01').AddDays($k) }
    $fm = Join-Path $fbu 'figures-backup-mine.zip'; Set-File $fm 'z'; (Get-Item -LiteralPath $fm).LastWriteTime = Get-Date '2025-01-01'
    $c = Invoke-Upd $fbI 'rel.zip'
    $left = @(Get-ChildItem -LiteralPath $fbu -File | Where-Object { $_.Name -match '^figures-backup-[0-9]' })
    if ($c -eq 0 -and $ulog -match 'removes the 3 oldest copies' -and $ulog -match 'Removed the 3 oldest copies' -and $left.Count -eq 5 -and -not (Test-Path -LiteralPath (Join-Path $fbu 'figures-backup-2026-01-03_00-00-00.zip')) `
        -and (Test-Path -LiteralPath (Join-Path $fbu 'figures-backup-2026-01-04_00-00-00.zip')) -and (Test-Path -LiteralPath $fm) -and (Test-ZipHas $fbI @('figure.json'))) { Ok 'updater: keeps the newest 5 copies of the figures, says so first, removes only its own older ones' } else { Bad "updater: figure backups (exit $c, left: $(@($left | ForEach-Object { $_.Name }) -join ' ')): $(Get-Tail)" }
    # (security round 4, C2) the downloaded shortcut.ps1 runs only when a SiliCoDraw.lnk exists in the Start menu or on the Desktop
    # (a release whose shortcut.ps1 would leave a mark; only where this account has no such shortcut, since the test never makes one)
    if ($env:OS -eq 'Windows_NT') {
      $lnkHere = $false; foreach ($sf in @('Programs', 'Desktop')) { $sd = [Environment]::GetFolderPath($sf); if ($sd -and (Test-Path -LiteralPath (Join-Path $sd 'SiliCoDraw.lnk'))) { $lnkHere = $true } }
      if ($lnkHere) { Write-Host '  skip  shortcut.ps1 without a shortcut (this account has a SiliCoDraw shortcut)' }
      else {
        $scI = Join-Path $ua 'sc'; New-Inst $scI; $scMark = Join-Path $ua 'sc-ran.txt'
        New-Rel 'sc.zip' @('shortcut.ps1', "[IO.File]::WriteAllText('$($scMark.Replace("'", "''"))', 'ran')`r`n")
        $c = Invoke-Upd $scI 'sc.zip'
        if ($c -eq 0 -and -not (Test-Old $scI) -and (Test-Path -LiteralPath (Join-Path $scI 'shortcut.ps1')) -and -not (Test-Path -LiteralPath $scMark)) { Ok 'updater: the new shortcut.ps1 does not run when there is no SiliCoDraw shortcut' } else { Bad "updater: shortcut.ps1 ran without a shortcut (exit $c, ran: $(Test-Path -LiteralPath $scMark)): $(Get-Tail)" }
      }
    }
    if (-not $linked) { Write-Host '  skip  pruning old backups with a junction inside (no junction could be made here)' }
    elseif (-not (Test-Path -LiteralPath (Join-Path $ud 'backup-2020-01-01_00-00-00')) -and (Test-Path -LiteralPath (Join-Path $prec 'keep.txt'))) { Ok 'updater: pruning old backups removes a junction inside one, never what it leads to' } else { Bad 'updater: pruning old backups went through a junction (or kept the oldest)' }
    if ($env:OS -eq 'Windows_NT') {
      # the launchers: a python.bat / powershell.bat in the folder never runs, and a folder name with % ^ & ( ) ! stays as it is
      $mk = Join-Path $ua 'planted.txt'
      $bf = Join-Path $ua 'odd %OS% ^ & (copy) !x'; New-Inst $bf; Copy-Item -LiteralPath (Join-Path $root 'update.py') $bf -ErrorAction SilentlyContinue; Copy-Item -LiteralPath (Join-Path $root 'Update SiliCoDraw.bat') $bf
      foreach ($pl in @('python.bat', 'powershell.bat')) { [IO.File]::WriteAllText((Join-Path $bf $pl), "@echo planted> `"$mk`"`r`n") }
      $o = Join-Path $ua 'bat.txt'; $e0 = Join-Path $ua 'empty.txt'; [IO.File]::WriteAllText($e0, '')
      $env:SILICODRAW_ZIP_URL = File-Url (Join-Path $ua 'rel.zip')
      # (2026-12-03) cmd is given the launcher's whole path, as the launcher test above: by its name alone cmd did not find it ('"Update SiliCoDraw.bat"' is not
      # recognized; a cmd started with NoDefaultCurrentDirectoryInExePath set looks in no current folder). Through a variable: on cmd's own line %OS% in the
      # folder's name would be expanded, the value of a variable is not expanded again (and & ^ ( ) ! stay inside the quotes)
      $env:SILICODRAW_TEST_BAT = Join-Path $bf 'Update SiliCoDraw.bat'
      try { $bp = Start-Process cmd.exe -ArgumentList '/c', '""%SILICODRAW_TEST_BAT%""' -WorkingDirectory $bf -PassThru -Wait -WindowStyle Hidden -RedirectStandardOutput $o -RedirectStandardInput $e0 } finally { Remove-Item Env:SILICODRAW_ZIP_URL, Env:SILICODRAW_TEST_BAT -ErrorAction SilentlyContinue }
      $said = try { [IO.File]::ReadAllText($o) } catch { '' }
      if ($said -match [regex]::Escape('odd %OS% ^ & (copy) !x') -and -not (Test-Path -LiteralPath $mk) -and (Test-Figs $bf)) { Ok 'Update SiliCoDraw.bat: finds its folder with % ^ & ( ) ! in the name, runs no python.bat / powershell.bat placed there' } else { Bad "Update SiliCoDraw.bat: planted file ran: $(Test-Path -LiteralPath $mk), said: $said" }
      $sb = Join-Path $ua 'start'; New-Item -ItemType Directory -Force $sb | Out-Null; Copy-Item -LiteralPath (Join-Path $root 'Start SiliCoDraw.bat') $sb; [IO.File]::WriteAllText((Join-Path $sb 'serve.ps1'), '# not started')
      $env:SILICODRAW_PORT = "1`" & echo planted> `"$mk`" & `""; $env:SILICODRAW_NO_BROWSER = '1'
      $sbat = Join-Path $sb 'Start SiliCoDraw.bat'   # (2026-12-03: its whole path, as the launcher test above; see Update SiliCoDraw.bat just before)
      try { $sp = Start-Process cmd.exe -ArgumentList '/c', "`"`"$sbat`"`"" -WorkingDirectory $sb -PassThru -Wait -WindowStyle Hidden -RedirectStandardOutput $o -RedirectStandardInput $e0 } finally { Remove-Item Env:SILICODRAW_PORT, Env:SILICODRAW_NO_BROWSER -ErrorAction SilentlyContinue }
      $said = try { [IO.File]::ReadAllText($o) } catch { '' }
      if ($sp.ExitCode -eq 1 -and $said -match 'must be a port number' -and -not (Test-Path -LiteralPath $mk)) { Ok 'Start SiliCoDraw.bat: SILICODRAW_PORT must be digits (nothing in it runs)' } else { Bad "Start SiliCoDraw.bat: SILICODRAW_PORT (exit $($sp.ExitCode), planted ran: $(Test-Path -LiteralPath $mk)): $said" }
    }
  } finally { Remove-Item Env:SILICODRAW_ZIP_URL -ErrorAction SilentlyContinue; for ($k = 0; $k -lt 10 -and (Test-Path -LiteralPath $ua); $k++) { Remove-Item -LiteralPath $ua -Recurse -Force -ErrorAction SilentlyContinue; if (Test-Path -LiteralPath $ua) { Start-Sleep -Milliseconds 500 } } }
} else { Write-Host '  skip  updater attacks (no update.ps1 in this folder)' }
# CI (security round 4, C3, C4; red team R3): every workflow pins each action to a full commit id (a tag can be moved) and says what its token
# may do (top-level permissions:, and every permissions: anywhere only read or none). Every `uses` key counts however it is written (quoted,
# flow style, a reusable workflow at job level); its value must follow on the same line. Tried first on made-up bad workflows (one per trick)
# and a good one, so the check itself is known to work (as smoke.sh)
function Get-WfCode([string]$line) {   # the line without its comment: a # outside quotes, at the start or after a space
  $q = [char]0
  for ($i = 0; $i -lt $line.Length; $i++) {
    $ch = $line[$i]
    if ($q -ne [char]0) { if ($ch -eq $q) { $q = [char]0 } }
    elseif ($ch -eq '"' -or $ch -eq "'") { $q = $ch }
    elseif ($ch -eq '#' -and ($i -eq 0 -or $line[$i - 1] -eq ' ' -or $line[$i - 1] -eq "`t")) { return $line.Substring(0, $i) }
  }
  return $line
}
function Test-WfRo([string]$v) { $v = $v.Trim().Trim([char[]]"'`""); return ($v -ceq 'read' -or $v -ceq 'none') }
function Test-Workflows([string]$dir) {   # returns @() when all is well, else what is wrong; $script:wfN = how many files
  $bad = @(); $fs = @(Get-ChildItem -LiteralPath $dir -File | Where-Object { $_.Extension -eq '.yml' -or $_.Extension -eq '.yaml' } | Sort-Object Name); $script:wfN = $fs.Count
  $key = '(?:^|(?<=[\s{,?-]))(["'']?)NAME\1\s*:(.*)'; $entry = '^\s*(["'']?)[\w-]+\1\s*:\s*\S+\s*$'
  foreach ($f in $fs) {
    $lines = @([IO.File]::ReadAllText($f.FullName) -split "`r?`n" | ForEach-Object { Get-WfCode $_ }); $t = $lines -join "`n"; $n = $f.Name
    $at = { param($m) "${n}:$(([regex]::Matches($t.Substring(0, $m.Index), "`n")).Count + 1)" }
    if ($t -cnotmatch '(?m)^(["'']?)permissions\1\s*:') { $bad += "${n}: no top-level permissions:" }
    foreach ($m in [regex]::Matches($t, '(?m)(?:^|(?<=[\s{,?-]))(["''])(?:(?!\1).)*\\(?:(?!\1).)*\1\s*:')) { $bad += "$(& $at $m): a quoted key with a backslash" }
    if ($t -match 'write-all') { $bad += "${n}: write-all" }
    foreach ($m in [regex]::Matches($t, $key.Replace('NAME', 'uses'), 'Multiline, IgnoreCase')) {
      $v = [regex]::Match($m.Groups[2].Value, '^\s*(["'']?)([^\s"'',{}\[\]]+)\1\s*(?:$|[,}\]])'); $u = if ($v.Success) { $v.Groups[2].Value } else { '' }
      if (-not ($u.StartsWith('./') -or $u -cmatch '^[\w.-]+/[\w./-]+@[0-9a-f]{40}$')) { $bad += "$(& $at $m): uses $(if ($u) { $u } elseif ($m.Groups[2].Value.Trim()) { $m.Groups[2].Value.Trim() } else { '(the value on another line)' }) (not a 40-hex commit id on the same line)" }
    }
    foreach ($m in [regex]::Matches($t, $key.Replace('NAME', 'permissions'), 'Multiline, IgnoreCase')) {
      $rest = $m.Groups[2].Value.Trim()
      if ($rest.StartsWith('{')) {
        $ok = $rest.Contains('}')
        if ($ok) { foreach ($kv in $rest.Substring(1, $rest.IndexOf('}') - 1).Split(',')) { if ($kv.Trim() -and -not ($kv -match $entry -and (Test-WfRo $kv.Split(':', 2)[1]))) { $ok = $false } } }
      } elseif ($rest) { $ok = $rest -match '^(["'']?)read-all\1\s*(?:$|[,}\]])' }
      else {   # a block: the lines below it, indented further than the key
        $row = ([regex]::Matches($t.Substring(0, $m.Index), "`n")).Count; $col = $m.Index - ($t.LastIndexOf("`n", [Math]::Max(0, $m.Index - 1)) + 1)
        if ($m.Index -eq 0) { $col = 0 }
        $kids = @()
        for ($j = $row + 1; $j -lt $lines.Count; $j++) {
          $l = $lines[$j]; if (-not $l.Trim()) { continue }
          if (($l.Length - $l.TrimStart().Length) -le $col) { break }
          $kids += $l
        }
        $ok = $kids.Count -gt 0
        foreach ($l in $kids) { if (-not ($l -match $entry -and (Test-WfRo $l.Split(':', 2)[1]))) { $ok = $false } }
      }
      if (-not $ok) { $bad += "$(& $at $m): permissions other than read / none" }
    }
  }
  return $bad
}
$wfb = Join-Path ([IO.Path]::GetTempPath()) "silicodraw-$nm-wfbad"
try {
  $P = "permissions:`n  contents: read`n"; $H = "      - uses: actions/checkout@0123456789abcdef0123456789abcdef01234567`n"; $J = "on: push`njobs:`n  a:`n"
  $cases = [ordered]@{
    tag = "$J    steps:`n      - uses: actions/checkout@v5`n"; noperm = "$J    steps:`n$H"
    nextline = "$P$J    steps:`n      - uses:`n          actions/checkout@v5`n"; flowsteps = "$P$J    steps: [{uses: actions/checkout@v5}]`n"
    flowstep = "$P$J    steps:`n      - {name: x, uses: evil/act@main}`n"; quotedkey = "$P$J    steps:`n      - `"uses`": actions/checkout@v5`n"
    escapedkey = "$P$J    steps:`n      - `"uses`": actions/checkout@v5`n"; docker = "$P$J    steps:`n      - uses: docker://alpine:3`n"
    reusable = "${P}jobs:`n  a:`n    uses: o/r/.github/workflows/x.yml@v1`n"; writeall = "permissions: write-all`n$J    steps:`n$H"
    jobwriteall = "$P$J    permissions: write-all`n    steps:`n$H"; jobwrite = "$P$J    permissions:`n      contents: write`n    steps:`n$H"
    flowwrite = "$P$J    permissions: {contents: read, issues: write}`n    steps:`n$H"; quotedperm = "$P$J    `"permissions`":`n      'contents': 'write'`n    steps:`n$H"
  }
  $missed = @()
  foreach ($c in $cases.Keys) {
    $d = Join-Path $wfb $c; New-Item -ItemType Directory -Force $d | Out-Null; [IO.File]::WriteAllText((Join-Path $d 'x.yml'), $cases[$c])
    if (-not @(Test-Workflows $d).Count) { $missed += $c }
  }
  if (-not $missed.Count) { Ok "CI check: catches each of $($cases.Count) kinds of bad workflow (tag, next-line and flow-style uses, quoted keys, write permissions)" } else { Bad "CI check missed bad workflows: $($missed -join ', ')" }
  $d = Join-Path $wfb 'good'; New-Item -ItemType Directory -Force $d | Out-Null
  [IO.File]::WriteAllText((Join-Path $d 'x.yml'), "# uses: actions/checkout@v5 in a comment`n$P$J    permissions: {}`n    steps:`n$H      - uses: ./local-action   # uses: x@v1`n      - {name: y, uses: `"actions/setup-python@0123456789abcdef0123456789abcdef01234567`"}`n  b:`n    permissions:`n      contents: read`n      issues: none`n    uses: o/r/.github/workflows/x.yml@0123456789abcdef0123456789abcdef01234567`n")
  $r = @(Test-Workflows $d)
  if (-not $r.Count) { Ok 'CI check: passes a pinned, read-only workflow (comments, flow style, job-level permissions)' } else { Bad "CI check: false alarm on a good workflow: $($r -join '; ')" }
} finally { Remove-Item -LiteralPath $wfb -Recurse -Force -ErrorAction SilentlyContinue }
$wfd = Join-Path (Join-Path $root '.github') 'workflows'
if (Test-Path -LiteralPath $wfd) {
  $r = @(Test-Workflows $wfd)
  if ($r.Count) { Bad "CI: $($r -join '; ')" } elseif (-not $wfN) { Bad 'CI: no workflow in .github\workflows' } else { Ok "CI: every workflow pins its actions to a commit id and has permissions: ($wfN file(s))" }
} else { Write-Host '  skip  CI workflows (no .github\workflows in this folder)' }
$la42 = $env:LOCALAPPDATA; $env:LOCALAPPDATA = $laReal; Remove-Item -LiteralPath $la42 -Recurse -Force -ErrorAction SilentlyContinue   # (item 42) the run's settings folder (see above)
if ($fail) { Write-Host 'Some checks FAILED.' } else { Write-Host 'All checks passed.' }
exit $fail
