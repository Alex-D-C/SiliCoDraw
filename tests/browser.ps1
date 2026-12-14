# Browser test suite for Windows (PowerShell 5.1 or 7): runs tests/run.html (tests/editor-tests.js inside the editor) in a
# headless Edge, Chrome or Firefox against a server of its own on a free port, with an empty figures folder of its own in the
# temporary folder (never this folder's figures), prints the results, exit code 0 = all passed.
#   powershell -NoProfile -ExecutionPolicy Bypass -File tests\browser.ps1
#   powershell -NoProfile -ExecutionPolicy Bypass -File tests\browser.ps1 -Browser firefox
# Options:
#   -Only icons,examples       only the tests whose names start with these (icons, types, type <name>, examples, undo/redo, connectors, ...)
#   -Editor dev/web/editor.html  another editor page in the folder (default: figure-editor.html)
#   -Browser edge | chrome | firefox | <path to msedge.exe, chrome.exe or firefox.exe>   (or set SILICODRAW_BROWSER);
#                              default: Edge, then Chrome, then Firefox
#   -Root <folder>             the SiliCoDraw folder to test (default: the nearest folder above this script with serve.ps1)
#   -Staging                   a website build for the test site (make-web.ps1 -Staging; with -Editor dev/web/editor.html): its page must say noindex
#   -Show                      a visible browser window instead of headless;  -Timeout <seconds> (default 1800)
param([string]$Root = '', [int]$Port = 0, [string]$Browser = $env:SILICODRAW_BROWSER, [string]$Editor = '', [string]$Only = '', [int]$Timeout = 1800, [switch]$Show, [switch]$Staging)
try { [Console]::OutputEncoding = New-Object Text.UTF8Encoding $false } catch {}
# A hand-typed Windows path (dev\web\editor.html) works too: run.html takes the page's address with forward slashes only.
if ($Editor) { $Editor = $Editor.Replace('\', '/') }
if (-not $Root) { $d = Split-Path $PSScriptRoot -Parent; while ($d -and -not (Test-Path (Join-Path $d 'serve.ps1'))) { $d = Split-Path $d -Parent }; $Root = $d }
if (-not $Root -or -not (Test-Path (Join-Path $Root 'serve.ps1'))) { Write-Host 'FAIL  no SiliCoDraw folder (serve.ps1) found; pass -Root'; exit 1 }
$Root = (Resolve-Path $Root).Path.TrimEnd('\')
$here = (Resolve-Path $PSScriptRoot).Path
if (-not $here.StartsWith($Root + '\', [StringComparison]::OrdinalIgnoreCase)) {   # Windows paths: any letter case
  Write-Host "FAIL  this script must live inside $Root"; exit 1 }
$runPath = $here.Substring($Root.Length + 1).Replace('\', '/') + '/run.html'

# the browser: a path, or a name (edge / chrome / firefox) that picks the first one of that kind found
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe")
# newer Edge builds keep msedge.exe in EdgeCore\<version>\ (the Application folder may hold only a version folder)
foreach ($pf in @(${env:ProgramFiles(x86)}, $env:ProgramFiles)) { if ($pf) { $edge += @(Get-ChildItem -Path (Join-Path $pf 'Microsoft\EdgeCore\*\msedge.exe'), (Join-Path $pf 'Microsoft\Edge\Application\*\msedge.exe') -ErrorAction SilentlyContinue | Sort-Object { try { [version]$_.Directory.Name } catch { [version]'0.0' } } -Descending | ForEach-Object { $_.FullName }) } }
$chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Chromium\Application\chrome.exe")
$firefox = @("$env:ProgramFiles\Mozilla Firefox\firefox.exe", "${env:ProgramFiles(x86)}\Mozilla Firefox\firefox.exe", "$env:LOCALAPPDATA\Mozilla Firefox\firefox.exe",
  "$env:ProgramFiles\Firefox Developer Edition\firefox.exe", "$env:ProgramFiles\Firefox Nightly\firefox.exe")
$cands = switch -Regex ($Browser) { '^\s*$' { $edge + $chrome + $firefox } '^(ms)?edge$' { $edge } '^(google-)?chrom(e|ium)$' { $chrome } '^(mozilla-)?firefox$' { $firefox } default { @($Browser) } }
$exe = $cands | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
if (-not $exe) { Write-Host "FAIL  no $(if ($Browser) { $Browser } else { 'Edge, Chrome or Firefox' }) found (pass -Browser <path> or set SILICODRAW_BROWSER)"; exit 1 }
$isFirefox = [IO.Path]::GetFileName($exe) -match '^firefox'

# a free port and a server of our own (never the one you work with)
if ($Port -le 0) { $t = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), 0; $t.Start(); $Port = $t.LocalEndpoint.Port; $t.Stop() }
$id = 'zz-tests-' + [DateTime]::Now.ToString('yyyyMMddHHmmss') + '-' + (Get-Random -Maximum 99999)
$figName = $id -replace '^zz-tests-', 'zz-test-'   # the scratch figure's name (run.html)
# (2026-11-20) a figures folder of the run's own, removed at the end: the tests never write into the folder's own figures, history,
# trash, exports or assets\my-icons.json / icon-packs.json (they did with -data set to this folder). The program files still come from $Root
$data = Join-Path ([IO.Path]::GetTempPath()) "silicodraw-data-$id"
$reportFile = Join-Path $data "exports\$id.json"
$progFile = Join-Path $data "exports\$id-progress.json"   # how far the page is (run.html)
$reqLog = Join-Path $data "exports\$id-requests.log"   # (item 40) every request the server is sent (serve.ps1 -test -requestLog); checked below for a website build
# (item 40) a website build (its folder has silicodraw-web.js with the build's list of program files): every request the server was sent must be for a
# program file of the editor's folder (no query but t=<digits>; the editor's page itself may carry the old ?file= of the run's own links, the known
# first-visit exception), or one of this runner's own (run.html and the suite's files, the report, the server check), and the marker the suite's test
# "privacy: no file name reaches the host" puts in every kind of file name (zq40mk) must be in no path, query or Referer. browser.sh has the same check
# (item 58, as browser.sh --staging) a website build for the test site (make-web.ps1 -Staging, -Staging here) says noindex, nofollow exactly once
# and its policy names no silicodraw.com address; any other website build has no robots line at all (so a test-site build is never taken for the
# real one). Prints one line; returns $true when that check failed
function Test-StagingPage {
  $web = $false; $edf = ''
  if ($Editor) {
    $edf = Join-Path $Root $Editor; $wj = Join-Path (Split-Path $edf -Parent) 'silicodraw-web.js'
    $web = (Test-Path -LiteralPath $wj) -and [IO.File]::ReadAllText($wj).Contains('var PROGRAM_FILES = [') -and (Test-Path -LiteralPath $edf)
  }
  if (-not $web) {
    if ($Staging) { Write-Host '  FAIL  -Staging needs a website build (-Editor dev/web/editor.html, built by make-web.ps1 -Staging)'; return $true }
    return $false
  }
  $lines = [IO.File]::ReadAllLines($edf)
  $nr = @($lines | Where-Object { $_ -match '(?i)<meta[^>]*name="?robots' }).Count
  $ns = @($lines | Where-Object { $_.Contains('<meta name="robots" content="noindex, nofollow">') }).Count
  if ($Staging) {
    $csp = [regex]::Matches(($lines -join "`n"), '<meta http-equiv="Content-Security-Policy" content="[^"]*"')
    $named = @($csp | Where-Object { $_.Value -match '(?i)//([a-z0-9-]*\.)*silicodraw\.com' }).Count
    if ($nr -eq 1 -and $ns -eq 1 -and $named -eq 0) { Write-Host '  ok    test site: the page says noindex, nofollow once and its policy names no silicodraw.com address'; return $false }
    Write-Host "  FAIL  test site: $nr robots line(s), $ns of them noindex, nofollow, or the policy names silicodraw.com ($Editor)"; return $true
  }
  if ($nr -eq 0) { Write-Host '  ok    website build: no robots line (only a test-site build has one)'; return $false }
  Write-Host '  FAIL  website build: the page has a robots line, as only a test-site build has (run with -Staging for one)'; return $true
}
function Test-RequestLog([string]$log, [string]$webJs, [string]$folder, [string]$rid, [string]$rel) {
  $m = [regex]::Match([IO.File]::ReadAllText($webJs), 'var PROGRAM_FILES = (\[.*?\]);')
  $prog = @{}; foreach ($f in ($m.Groups[1].Value | ConvertFrom-Json)) { $prog[[string]$f] = $true }
  if (-not (Test-Path -LiteralPath $log)) { Write-Host '  FAIL  privacy (item 40): the server wrote no request log'; return $false }
  $lines = @([IO.File]::ReadAllLines($log, [Text.Encoding]::UTF8) | Where-Object { $_.Trim() } | ForEach-Object { $_ | ConvertFrom-Json })
  $bad = @(); $own = 0; $pageQ = 0
  foreach ($r in $lines) {
    $raw = [string]$r.p; $ref = [string]$r.ref; $q = ''; $pathRaw = $raw
    $qi = $raw.IndexOf('?'); if ($qi -ge 0) { $pathRaw = $raw.Substring(0, $qi); $q = $raw.Substring($qi + 1) }
    $path = try { [Uri]::UnescapeDataString($pathRaw) } catch { $pathRaw }
    $why = ''
    $all = ($raw + ' ' + $ref); try { $all += ' ' + [Uri]::UnescapeDataString($raw) + ' ' + [Uri]::UnescapeDataString($ref) } catch {}
    if ($all.ToLowerInvariant().Contains('zq40mk')) { $why = 'the marker of a file name' }
    elseif ($path.StartsWith($folder, [StringComparison]::Ordinal)) {
      $p = $path.Substring($folder.Length)
      $nav = @('', 'editor.html') -ccontains $p -and $r.m -eq 'GET' -and $r.mode -eq 'navigate'
      # a Referer only as a worker's own script address (a worker takes its policy from its script's headers: the test server sends same-origin, the
      # site no-referrer), or run.html opening the editor; never a page's address
      $refOk = $true
      if ($ref) { $refOk = $false; try { $ru = [Uri]$ref; $rpath = [Uri]::UnescapeDataString($ru.AbsolutePath); $refOk = ($rpath.StartsWith($folder, [StringComparison]::Ordinal) -and $prog.ContainsKey($rpath.Substring($folder.Length)) -and $rpath.EndsWith('.js') -and -not $ru.Query) -or ($nav -and $rpath.StartsWith("/$rel/", [StringComparison]::Ordinal)) } catch {} }
      if (-not $refOk) { $why = "a Referer from the editor ($($ref.Substring(0, [Math]::Min(80, $ref.Length))))" }
      elseif ($nav) { if ($q) { $pageQ++ } }
      elseif (@('', 'editor.html', 'editor') -ccontains $p -and $r.m -eq 'GET' -and -not $q) { }   # (review B1) the offline worker asks for the editor's own page by its bare address (no query) when a link with a name in its query opens it
      elseif (-not $prog.ContainsKey($p)) { $why = 'not a program file' }
      elseif (@('GET', 'HEAD') -cnotcontains $r.m) { $why = 'not GET or HEAD' }
      elseif ($q -and $q -cnotmatch '^t=\d{1,20}$') { $why = 'a query on a program file' }
    }
    elseif ($r.m -eq 'GET' -and ($path.StartsWith("/$rel/", [StringComparison]::Ordinal) -or $path -cmatch '^/(brand|dev/icon-import)/' -or $path -eq '/favicon.ico' -or ($path -eq '/api/files' -and -not $r.dest))) { $own++ }   # (what the suite reads of the desktop layout too)
    elseif (($r.m -eq 'POST' -and @("/exports/$rid.json", "/exports/$rid-progress.json") -ccontains $path) -or ($r.m -eq 'GET' -and $path -ceq "/exports/$rid-requests.log")) { $own++ }
    else { $why = "outside the editor's folder" }
    if ($why) { $d = if ($r.dest) { $r.dest } else { '-' }; $bad += "$($r.m) $($raw.Substring(0, [Math]::Min(160, $raw.Length))) ($d, $why)" }
  }
  if ($bad.Count) {
    Write-Host "  FAIL  privacy (item 40): $($bad.Count) of $($lines.Count) requests the server was sent are not the editor's program files or carry a file name:"
    $bad | Select-Object -First 25 | ForEach-Object { Write-Host "          $_" }
    return $false
  }
  Write-Host "  ok    privacy (item 40): all $($lines.Count) requests the server was sent were program files of the editor ($pageQ of them its page with a query: run.html's old ?file= link, a test's own) or the runner's own ($own); no file name marker in any path, query or Referer"
  return $true
}
$logFail = $false
function Get-Progress { try { ([IO.File]::ReadAllText($progFile, [Text.Encoding]::UTF8) | ConvertFrom-Json).state } catch { '' } }
$prof = Join-Path ([IO.Path]::GetTempPath()) "silicodraw-browser-$id"
$srvLa = Join-Path ([IO.Path]::GetTempPath()) "silicodraw-appdata-$id"   # (item 42) the test server's settings folder
$url = "http://localhost:$Port/${runPath}?report=$id&figure=$figName"   # braces: ? is a valid character in a PowerShell variable name
if ($Editor) { $url += '&editor=' + [Uri]::EscapeDataString($Editor) }
if ($Only) { $url += '&only=' + [Uri]::EscapeDataString($Only) }
Write-Host "SiliCoDraw browser tests, folder: $Root"
Write-Host "  figures: $data (removed at the end)"
Write-Host "  browser: $exe"
Write-Host "  page:    $url"
$fail = 1; $srv = $null; $br = $null; $res = $null
try {
  $env:SILICODRAW_NO_CONFIRM = '1'   # a folder change from the test page needs no one to confirm it (serve.ps1, Confirm-Folder)
  foreach ($d in @('assets', 'exports')) { New-Item -ItemType Directory -Force (Join-Path $data $d) | Out-Null }   # an empty figures folder, as a new installation has
  # (item 42) a settings folder of the server's own: it keeps the records of placements there (never in the real %LOCALAPPDATA%\SiliCoDraw); removed at the end
  $la0 = $env:LOCALAPPDATA; $env:LOCALAPPDATA = $srvLa; New-Item -ItemType Directory -Force $srvLa | Out-Null
  try {
    $srv = Start-Process powershell -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$Root\serve.ps1`"", '-port', $Port, '-data', "`"$data`"", '-test', '-requestLog', "`"$reqLog`"" -PassThru -WindowStyle Hidden   # -test: SILICODRAW_NO_CONFIRM counts only then
  } finally { $env:LOCALAPPDATA = $la0 }
  $up = $false
  for ($i = 0; $i -lt 80 -and -not $up; $i++) { Start-Sleep -Milliseconds 250; try { $up = (Invoke-WebRequest "http://localhost:$Port/api/files" -UseBasicParsing -TimeoutSec 5).StatusCode -eq 200 } catch {} }
  if (-not $up) { throw "the server did not start on port $Port" }
  if ($isFirefox) {
    # Firefox: a fresh profile of its own (-no-remote: never hands the page to a Firefox window that is already open), no first-run pages, no throttled background timers
    New-Item -ItemType Directory -Force $prof | Out-Null
    $prefs = @('browser.shell.checkDefaultBrowser', 'false'), @('browser.aboutwelcome.enabled', 'false'), @('datareporting.policy.dataSubmissionEnabled', 'false'),
      @('toolkit.telemetry.reportingpolicy.firstRun', 'false'), @('browser.startup.homepage_override.mstone', '"ignore"'), @('app.update.disabledForTesting', 'true'),
      @('dom.min_background_timeout_value', '4'), @('dom.timeout.enable_budget_timer_throttling', 'false')
    [IO.File]::WriteAllText((Join-Path $prof 'user.js'), (($prefs | ForEach-Object { "user_pref(`"$($_[0])`", $($_[1]));" }) -join "`n"))
    $args0 = @('-no-remote', '-profile', "`"$prof`"", '-width', '1500', '-height', '1100')
    if (-not $Show) { $args0 = @('-headless') + $args0 }
  } else {
    $args0 = @('--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-features=Translate', '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--window-size=1500,1100', "--user-data-dir=`"$prof`"")
    if (-not $Show) { $args0 = @('--headless=new', '--disable-gpu', '--mute-audio') + $args0 }
  }
  $br = Start-Process $exe -ArgumentList ($args0 + "`"$url`"") -PassThru
  $t0 = Get-Date; $next = 30; $gone = 0; $noProgress = 720   # above the longest test's limit (300 s, and 60 s to finish) and the page's start
  while (-not $res) {
    Start-Sleep -Milliseconds 500
    if (Test-Path -LiteralPath $reportFile) { try { $res = [IO.File]::ReadAllText($reportFile, [Text.Encoding]::UTF8) | ConvertFrom-Json } catch { $res = $null } }
    if ($res) { break }
    $s = ((Get-Date) - $t0).TotalSeconds
    if ($s -gt $next) { $next += 30
      Write-Host "  ... still running ($([int]$s) s) $(Get-Progress)"
      # the browser itself (only ours: the profile path carries the run id); gone twice in a row, and a failed query says nothing
      try { if (@(Get-CimInstance Win32_Process -Filter "CommandLine LIKE '%$id%'" -ErrorAction Stop | Where-Object { $_.Name -match '^(msedge|chrome|firefox)' -or $_.ExecutablePath -eq $exe }).Count -eq 0) { $gone++ } else { $gone = 0 } } catch { $gone = 0 }
      if ($gone -ge 2) { throw 'the browser exited' }
      $seen = if (Test-Path -LiteralPath $progFile) { (Get-Item -LiteralPath $progFile).LastWriteTime } else { $t0 }
      if (((Get-Date) - $seen).TotalSeconds -gt $noProgress) { throw "no progress for $noProgress s" }
    }
    if ($s -gt $Timeout) { throw "no results after $Timeout s" }
    if ($srv.HasExited) { throw 'the server stopped' }
  }
  # (item 40) the request log of a website build, read before the run's folder goes
  $webJs = if ($Editor) { Join-Path $Root ((Split-Path $Editor.Replace('/', '\') -Parent) + '\silicodraw-web.js') } else { '' }
  if ($webJs -and (Test-Path -LiteralPath $webJs) -and [IO.File]::ReadAllText($webJs).Contains('var PROGRAM_FILES = [')) {
    $logFail = -not (Test-RequestLog $reqLog $webJs ('/' + (Split-Path $Editor.Replace('\', '/') -Parent).Replace('\', '/') + '/') $id ($runPath -replace '/run\.html$', ''))
  }
} catch { Write-Host "  FAIL  $($_.Exception.Message)"; $where = Get-Progress; if ($where) { Write-Host "  the page was at: $where" } }
finally {
  if ($br) { & taskkill /T /F /PID $br.Id 2>$null | Out-Null }
  try { Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe' OR Name='firefox.exe'" | Where-Object { $_.CommandLine -like "*$id*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } } catch {}   # only ours: the profile path carries the run id
  if ($srv -and -not $srv.HasExited) { Stop-Process -Id $srv.Id -Force -ErrorAction SilentlyContinue }
  # the run's figures folder with everything the tests wrote (also after a timeout or a browser crash), and the browser profile
  foreach ($dir in @($data, $prof, $srvLa)) { for ($i = 0; $i -lt 10 -and (Test-Path -LiteralPath $dir); $i++) { Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue; if (Test-Path -LiteralPath $dir) { Start-Sleep -Milliseconds 500 } } }
}
if ($res) {
  foreach ($t in $res.tests) {
    $tag = if ($t.skip) { 'skip' } elseif ($t.ok) { 'ok  ' } else { 'FAIL' }
    $line = "  $tag  $($t.name)"; if ($t.msg) { $line += " -- $($t.msg)" }; if ($null -ne $t.ms) { $line += " ($($t.ms) ms)" }
    Write-Host $line
  }
  Write-Host ("{0} passed, {1} failed, {2} skipped in {3:N1} s ({4}{5})" -f $res.passed, $res.failed, $res.skipped, ($res.ms / 1000), $res.env.ua, $(if ($res.env.web) { ', web version' } else { '' }))
  if ($res.ok -eq $true) { $fail = 0 }
}
if ($logFail) { Write-Host 'Browser tests FAILED (request log, item 40).'; $fail = 1 }
if (Test-StagingPage) { Write-Host 'Browser tests FAILED (test-site build, item 58).'; $fail = 1 }
if ($fail) { Write-Host 'Browser tests FAILED.' } else { Write-Host 'All browser tests passed.' }
exit $fail
