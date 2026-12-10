$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

# Unit tests must pass before building
Push-Location $root
try {
    node --test tests/
    if ($LASTEXITCODE -ne 0) { throw "Unit tests failed - not building." }
} finally { Pop-Location }

# Write the .xpi (a zip file) directly, with forward-slash paths as Zotero expects
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$build = Join-Path $root "build"
New-Item -ItemType Directory -Force $build | Out-Null
$xpi = Join-Path $build "preprint-updater.xpi"
if (Test-Path $xpi) { Remove-Item $xpi -Force }

$include = @("manifest.json", "bootstrap.js", "prefs.js", "preferences.xhtml", "src", "content", "icons", "locale")
$zip = [System.IO.Compression.ZipFile]::Open($xpi, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($entry in $include) {
        $path = Join-Path $root $entry
        $files = if (Test-Path $path -PathType Container) { Get-ChildItem $path -Recurse -File } else { Get-Item $path }
        foreach ($f in $files) {
            $rel = $f.FullName.Substring($root.Length + 1).Replace("\", "/")
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $rel) | Out-Null
        }
    }
} finally { $zip.Dispose() }

if (-not (Test-Path $xpi)) { throw "Build failed: $xpi was not created." }
$size = (Get-Item $xpi).Length
Write-Host "Built $xpi ($size bytes)"
