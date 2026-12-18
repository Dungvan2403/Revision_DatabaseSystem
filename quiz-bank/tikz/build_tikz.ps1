param(
    [string]$Chapter = "4A_SQL",
    [int]$Dpi = 220
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir   = Split-Path -Parent $ScriptDir
$SrcDir    = Join-Path $ScriptDir $Chapter
$OutDir    = Join-Path (Join-Path $RootDir "assets") $Chapter
$BuildDir  = Join-Path $ScriptDir "_build"

if (-not (Test-Path $SrcDir)) {
    throw "Khong tim thay thu muc TikZ: $SrcDir"
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
New-Item -ItemType Directory -Force -Path $BuildDir | Out-Null

$texFiles = Get-ChildItem -Path $SrcDir -Filter "*.tex" | Sort-Object Name
foreach ($f in $texFiles) {
    $base = $f.BaseName
    Write-Host "Building $base.tex ..."
    & xelatex -interaction=nonstopmode -halt-on-error -output-directory="$BuildDir" "$($f.FullName)" | Out-Null
    if ($LASTEXITCODE -ne 0) {
        throw "XeLaTeX failed for $($f.Name)"
    }
    $pdfPath = Join-Path $BuildDir "$base.pdf"
    $pngPrefix = Join-Path $OutDir $base
    & pdftoppm -png -r $Dpi -singlefile "$pdfPath" "$pngPrefix"
    if ($LASTEXITCODE -ne 0) {
        throw "pdftoppm failed for $base.pdf"
    }
}

Remove-Item -Recurse -Force $BuildDir -ErrorAction SilentlyContinue
Write-Host "Done! Built $($texFiles.Count) PNG images into $OutDir"
