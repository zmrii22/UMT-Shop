$ErrorActionPreference = "Stop"

Set-Location -Path (Join-Path $PSScriptRoot "..")

$metroConfig = "metro.config.js"
$metroBackup = "metro.config.bak.js"
$didRenameMetro = $false

try {
  if (Test-Path $metroConfig) {
    Rename-Item $metroConfig $metroBackup -Force
    $didRenameMetro = $true
  }

  Write-Host "Exporting Expo web build..."
  npx expo export -p web

  if (-not (Test-Path "dist")) {
    throw "dist folder was not generated."
  }

  @'
RewriteEngine On
RewriteBase /
RewriteCond %{REQUEST_FILENAME} -f [OR]
RewriteCond %{REQUEST_FILENAME} -d
RewriteRule ^ - [L]
RewriteRule ^ index.html [L]
'@ | Set-Content -Path "dist/.htaccess" -Encoding ASCII

  $zipPath = "umtshop-cursor-deploy.zip"
  if (Test-Path $zipPath) {
    Remove-Item $zipPath -Force
  }

  Write-Host "Creating deploy package: $zipPath"
  Compress-Archive -Path "dist\*" -DestinationPath $zipPath -Force

  Write-Host "Done. Upload dist contents (or the zip contents) to CURSOR hosting public folder."
}
finally {
  if ($didRenameMetro -and (Test-Path $metroBackup)) {
    Rename-Item $metroBackup $metroConfig -Force
  }
}
