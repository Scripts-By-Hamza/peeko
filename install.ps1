# PEEKO installer: downloads the newest release from GitHub and installs it.
# Run in PowerShell:
#   irm https://raw.githubusercontent.com/Scripts-By-Hamza/peeko/main/install.ps1 | iex

$ErrorActionPreference = "Stop"
$repo = "Scripts-By-Hamza/peeko"

Write-Host "PEEKO installer" -ForegroundColor Magenta
Write-Host "Finding the newest version..."

$release = Invoke-RestMethod "https://api.github.com/repos/$repo/releases/latest" -Headers @{ "User-Agent" = "peeko-installer" }
$asset = $release.assets | Where-Object { $_.name -like "*x64-setup.exe" } | Select-Object -First 1
if (-not $asset) { throw "No Windows installer found in release $($release.tag_name)." }

$file = Join-Path $env:TEMP $asset.name
Write-Host "Downloading $($asset.name) ($([math]::Round($asset.size / 1MB, 1)) MB)..."
Invoke-WebRequest $asset.browser_download_url -OutFile $file -UseBasicParsing

# Close a running copy so its files can be replaced. Settings and history are kept.
Get-Process -Name "notch-app" -ErrorAction SilentlyContinue | Stop-Process -Force

Write-Host "Installing $($release.tag_name)..."
Start-Process -FilePath $file -ArgumentList "/S" -Wait
Remove-Item $file -ErrorAction SilentlyContinue

$exe = Join-Path $env:LOCALAPPDATA "PEEKO\notch-app.exe"
if (Test-Path $exe) { Start-Process $exe }

Write-Host "Done. PEEKO is at the top of your screen." -ForegroundColor Green
