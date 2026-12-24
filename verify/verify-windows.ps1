# Builds, installs and tests SONORA on this PC. Nothing is uploaded.
param([string[]]$Songs = @())
Set-Location (Split-Path $PSScriptRoot)
Remove-Item verify-report.txt -ErrorAction SilentlyContinue
function Fail($what) { "FAIL  $what`nRESULT: NOT VERIFIED" | Tee-Object verify-report.txt; exit 1 }
function Stop-IfFailed($what) { if ($LASTEXITCODE -ne 0) { Fail $what } }
if (Test-Path release) { Remove-Item release -Recurse -Force }
Remove-Item verify-features-*.txt -ErrorAction SilentlyContinue
npm ci; Stop-IfFailed "npm ci"
npm test; Stop-IfFailed "storage and import tests"
npm run dist -- --publish never; Stop-IfFailed "installer build"
$setup = Get-ChildItem release -Filter "*Setup*.exe" | Sort-Object LastWriteTime | Select-Object -Last 1
$p = Start-Process $setup.FullName -ArgumentList "/S" -Wait -PassThru
if ($p.ExitCode -ne 0) { Fail "installer exit code $($p.ExitCode)" }
$entry = Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*" | Where-Object DisplayName -like "SONORA*" | Select-Object -First 1
if (-not $entry) { Fail "SONORA is not listed as installed" }
$exe = Join-Path (Split-Path ($entry.UninstallString -split '"')[1]) "SONORA.exe"
if (-not (Test-Path $exe)) { Fail "installed app not found at $exe" }
npm install --no-save playwright-core@1; Stop-IfFailed "test tool install"
$portable = Get-ChildItem release -Filter "*Portable*.exe" | Select-Object -First 1
if (-not $portable) { Fail "portable EXE not built" }
node verify\features.js $exe installed; Stop-IfFailed "installed app feature check"
node verify\features.js $portable.FullName portable; Stop-IfFailed "portable feature check"
Get-FileHash $setup.FullName, $portable.FullName -Algorithm SHA256 | Format-List Path, Hash | Out-String | Set-Content verify-hashes.txt
node verify\storage-check.js $exe; Stop-IfFailed "installed app storage check"
node verify\verify.js $exe @Songs
exit $LASTEXITCODE
