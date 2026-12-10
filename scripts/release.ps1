# Publishes a GitHub release that Zotero picks up as an automatic update.
# Usage: bump "version" in manifest.json and package.json, commit, then run  pwsh scripts/release.ps1
# It builds the .xpi (tests must pass), writes build/update.json, tags v<version>, pushes, and
# creates the release with both files. manifest.json's update_url points to the update.json of
# the latest release, so every installed copy sees the new version.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$repo = "Davtax/zotero-preprint-updater"

Push-Location $root
try {
    $manifest = Get-Content manifest.json -Raw | ConvertFrom-Json
    $version = $manifest.version
    $zotero = $manifest.applications.zotero
    $pkgVersion = (Get-Content package.json -Raw | ConvertFrom-Json).version
    if ($pkgVersion -ne $version) { throw "manifest.json ($version) and package.json ($pkgVersion) versions differ." }
    $tag = "v$version"

    if (git status --porcelain) { throw "Uncommitted changes - commit them first." }
    if (git tag --list $tag) { throw "Tag $tag already exists - bump the version first." }

    & (Join-Path $PSScriptRoot "build.ps1")
    $xpi = Join-Path $root "build/preprint-updater.xpi"
    $hash = (Get-FileHash $xpi -Algorithm SHA256).Hash.ToLower()

    $update = [ordered]@{
        addons = [ordered]@{
            $zotero.id = [ordered]@{
                updates = @(
                    [ordered]@{
                        version      = $version
                        update_link  = "https://github.com/$repo/releases/download/$tag/preprint-updater.xpi"
                        update_hash  = "sha256:$hash"
                        applications = [ordered]@{
                            zotero = [ordered]@{
                                strict_min_version = $zotero.strict_min_version
                                strict_max_version = $zotero.strict_max_version
                            }
                        }
                    }
                )
            }
        }
    }
    $updateJson = Join-Path $root "build/update.json"
    $update | ConvertTo-Json -Depth 10 | Set-Content $updateJson -Encoding utf8NoBOM

    git tag $tag
    if ($LASTEXITCODE -ne 0) { throw "git tag failed." }
    git push origin HEAD $tag
    if ($LASTEXITCODE -ne 0) { throw "git push failed." }
    gh release create $tag $xpi $updateJson --repo $repo --title "Preprint Updater $version" --generate-notes
    if ($LASTEXITCODE -ne 0) { throw "gh release create failed." }
    Write-Host "Released $tag"
} finally { Pop-Location }
