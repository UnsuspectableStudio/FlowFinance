param(
  [string]$Version = ""
)

$ErrorActionPreference = "Stop"
$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
$ConfigPath = Join-Path $Root "build-config.json"

if (Test-Path $ConfigPath) {
  $cfg = Get-Content $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
  if (-not $Version -and $cfg.version) { $Version = $cfg.version }
  $shortName = if ($cfg.appShortName) { $cfg.appShortName } else { "FlowFinance" }

  Write-Host "==> 0. Applicazione metadati da build-config.json (v$Version)..." -ForegroundColor Cyan
  $esc = { param($s) ($s -replace "\\", "\\\\" -replace "'", "\'" -replace "`r?`n", "\n") }
  $rnPath = Join-Path $Root "RELEASE_NOTES.md"
  $rnText = if (Test-Path $rnPath) { (Get-Content $rnPath -Raw -Encoding UTF8).Trim() } else { "" }
  if ($rnText) {
    Copy-Item $rnPath (Join-Path $Root "docs\RELEASE_NOTES.md") -Force
  }
  $appInfoContent = @"
/**
 * Informazioni di distribuzione compilate nel bundle (sola lettura a runtime).
 * Generato automaticamente da build-config.json e RELEASE_NOTES.md in fase di build.
 */
export const APP_INFO = Object.freeze({
  appName: '$(& $esc $cfg.appName)',
  version: '$(& $esc $Version)',
  releaseDate: '$(& $esc $cfg.releaseDate)',
  developer: '$(& $esc $cfg.developer)',
  contactEmail: '$(& $esc $cfg.contactEmail)',
  websiteUrl: '$(& $esc $cfg.websiteUrl)',
  manualUrl: '$(& $esc $cfg.manualUrl)',
  supportUrl: '$(& $esc $cfg.supportUrl)',
  description:
    '$(& $esc $cfg.description)',
  references:
    '$(& $esc $cfg.references)',
  copyright:
    '$(& $esc $cfg.copyright)',
  license: '$(& $esc $cfg.license)',
  releaseNotes:
    '$(& $esc $rnText)',
});
"@
  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText((Join-Path $Root "src\appInfo.ts"), $appInfoContent, $utf8NoBom)

  $elPkgPath = Join-Path $Root "electron\package.json"
  if (Test-Path $elPkgPath) {
    $elPkg = Get-Content $elPkgPath -Raw -Encoding UTF8 | ConvertFrom-Json
    $elPkg.version = $Version
    if ($cfg.author) { $elPkg | Add-Member -NotePropertyName "author" -NotePropertyValue $cfg.author -Force }
    if ($cfg.license) { $elPkg | Add-Member -NotePropertyName "license" -NotePropertyValue $cfg.license -Force }
    $elPkg.build.productName = $shortName
    if ($cfg.copyright) { $elPkg.build | Add-Member -NotePropertyName "copyright" -NotePropertyValue $cfg.copyright -Force }
    $jsonOut = $elPkg | ConvertTo-Json -Depth 10
    [System.IO.File]::WriteAllText($elPkgPath, $jsonOut, $utf8NoBom)
  }

  $iconIco = Join-Path $Root "assets\icon.ico"
  $csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
  $asmInfo = Join-Path $Root "desktop-launcher\AssemblyInfo.cs"
  if (Test-Path $csc) {
    $csFiles = @("$(Join-Path $Root 'desktop-launcher\FlowLedger.cs')")
    if (Test-Path $asmInfo) { $csFiles += $asmInfo }
    if (Test-Path $iconIco) {
      $elBuildDir = Join-Path $Root "electron\build"
      New-Item -ItemType Directory -Path $elBuildDir -Force | Out-Null
      Copy-Item $iconIco (Join-Path $elBuildDir "icon.ico") -Force
      & $csc /nologo /target:winexe /win32icon:"$iconIco" /out:"$(Join-Path $Root 'FlowLedger.exe')" @csFiles
      Write-Host "    Icona e Copyright applicati a FlowLedger.exe e electron\build\icon.ico" -ForegroundColor Green
    } else {
      & $csc /nologo /target:winexe /out:"$(Join-Path $Root 'FlowLedger.exe')" @csFiles
    }
  }
} else {
  if (-not $Version) { $Version = "1.0.0" }
  $shortName = "FlowFinance"
}

$ReleaseDir = Join-Path $Root "release"
$StageDir = Join-Path $ReleaseDir $shortName
$ZipPath = Join-Path $ReleaseDir "$shortName-$Version-portable.zip"

Write-Host "==> 1. Pulizia staging e build frontend (dist/)..." -ForegroundColor Cyan
if (Test-Path $StageDir) { Remove-Item $StageDir -Recurse -Force }
Push-Location $Root
try {
  npm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw "Build frontend fallita." }

  Write-Host "==> 2. Bundle + Offuscamento backend (server/index.cjs)..." -ForegroundColor Cyan
  New-Item -ItemType Directory -Path (Join-Path $StageDir "server") -Force | Out-Null
  npx.cmd esbuild server/index.js --bundle --minify --platform=node --format=cjs --outfile="release/$shortName/server/index.cjs" --external:node:sqlite
  if ($LASTEXITCODE -ne 0) { throw "Bundle backend fallito." }
  npx.cmd javascript-obfuscator "release/$shortName/server/index.cjs" --output "release/$shortName/server/index.cjs" --target node --compact true --string-array true --string-array-encoding base64 --identifier-names-generator hexadecimal --ignore-imports true --self-defending false
  if ($LASTEXITCODE -ne 0) { throw "Offuscamento backend fallito." }
} finally {
  Pop-Location
}

Write-Host "==> 3. Preparazione cartella standalone ottimizzata in $StageDir..." -ForegroundColor Cyan
New-Item -ItemType Directory -Path (Join-Path $StageDir "data") -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $StageDir "data\backup") -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $StageDir "runtime") -Force | Out-Null

Copy-Item (Join-Path $Root "dist") (Join-Path $StageDir "dist") -Recurse -Force
Copy-Item (Join-Path $Root "docs") (Join-Path $StageDir "docs") -Recurse -Force
Copy-Item (Join-Path $Root "package.json") (Join-Path $StageDir "package.json") -Force
Copy-Item (Join-Path $Root "FlowLedger.exe") (Join-Path $StageDir "$shortName.exe") -Force

$NodeExe = (Get-Command node -ErrorAction SilentlyContinue).Source
if ($NodeExe -and (Test-Path $NodeExe)) {
  Copy-Item $NodeExe (Join-Path $StageDir "runtime\node.exe") -Force
  Write-Host "    Incluso runtime\node.exe ($NodeExe)" -ForegroundColor Green
} else {
  Write-Warning "node.exe non trovato nel PATH."
}

Write-Host "==> 4. Creazione archivio ZIP portabile (senza node_modules e senza build-config.json)..." -ForegroundColor Cyan
if (Test-Path $ZipPath) { Remove-Item $ZipPath -Force }
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($StageDir, $ZipPath, [System.IO.Compression.CompressionLevel]::Optimal, $true)
Write-Host "    Creato: $ZipPath" -ForegroundColor Green

$Iscc = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
if (Test-Path $Iscc) {
  Write-Host "==> 5. Compilazione installer Inno Setup..." -ForegroundColor Cyan
  & $Iscc (Join-Path $PSScriptRoot "FlowFinance.iss")
} else {
  Write-Host "==> 5. Inno Setup 6 non trovato (opzionale): pacchetto .zip pronto." -ForegroundColor Yellow
}

Write-Host "`nCompletato! Pacchetto leggero pronto in: $ZipPath" -ForegroundColor Green
