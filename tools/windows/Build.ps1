# Run with PowerShell 7 on Windows after creating the allowlisted dist/stage.
# The installation test runs only in a disposable GitHub Actions job.
$ErrorActionPreference = 'Stop'
$dist = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\dist'))
$stage = Join-Path $dist 'stage'
foreach ($name in 'node.exe','ITRSnap.html','portal\start.cjs','portal\node_modules\playwright-core\index.js') {
    if (-not (Test-Path -LiteralPath (Join-Path $stage $name) -PathType Leaf)) {
        throw "Missing installer input $name"
    }
}
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$iscc = Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'
if (-not (Test-Path -LiteralPath $iscc)) {
    $iscc = (Get-Command ISCC.exe -CommandType Application -ErrorAction Stop).Source
}

# Draw the compass at build time. No icon downloads or private artwork.
Add-Type -AssemblyName System.Drawing
$iconPath = Join-Path $dist 'ITRSnap.ico'
$bitmap = [System.Drawing.Bitmap]::new(32, 32)
$canvas = [System.Drawing.Graphics]::FromImage($bitmap)
$canvas.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$canvas.FillEllipse([System.Drawing.Brushes]::Teal, 0, 0, 31, 31)
$canvas.FillEllipse([System.Drawing.Brushes]::Ivory, 4, 4, 23, 23)
$canvas.FillPolygon([System.Drawing.Brushes]::DarkCyan, [System.Drawing.Point[]]@(
    [System.Drawing.Point]::new(9, 23), [System.Drawing.Point]::new(13, 13), [System.Drawing.Point]::new(18, 18)))
$canvas.FillPolygon([System.Drawing.Brushes]::DarkOrange, [System.Drawing.Point[]]@(
    [System.Drawing.Point]::new(22, 8), [System.Drawing.Point]::new(13, 13), [System.Drawing.Point]::new(18, 18)))
$canvas.Dispose()
$icon = [System.Drawing.Icon]::FromHandle($bitmap.GetHicon())
$output = [IO.File]::Create($iconPath)
try { $icon.Save($output) } finally { $output.Dispose(); $icon.Dispose(); $bitmap.Dispose() }

$launcher = Join-Path $dist 'ITRSnap.exe'
& $csc /nologo /target:winexe /platform:x64 /optimize+ /debug- /reference:System.Windows.Forms.dll "/win32icon:$iconPath" "/out:$launcher" (Join-Path $PSScriptRoot 'Launcher.cs')
if ($LASTEXITCODE -ne 0) { throw 'Could not compile Windows launcher.' }
& $iscc /Q (Join-Path $PSScriptRoot 'ITRSnap.iss')
if ($LASTEXITCODE -ne 0) { throw 'Could not compile Windows setup.' }
$setup = Join-Path $dist 'ITRSnap-Windows-x64-Setup.exe'
if (-not (Test-Path -LiteralPath $setup)) { throw 'Missing setup executable.' }
# Check the actual PE resources before an artifact can be uploaded for signing.
# Inno Setup can pad text fields with spaces. The visible release version has
# three components, while both Windows binaries use a four-component version.
$versionLine = Select-String -LiteralPath (Join-Path $PSScriptRoot 'ITRSnap.iss') -Pattern '^AppVersion=(\d+\.\d+\.\d+)$'
if (@($versionLine).Count -ne 1) { throw 'Expected one Windows release version.' }
$expectedVersion = $versionLine.Matches[0].Groups[1].Value + '.0'
foreach ($binary in $launcher, $setup) {
    $info = [Diagnostics.FileVersionInfo]::GetVersionInfo($binary)
    $numeric = @($info.ProductMajorPart, $info.ProductMinorPart, $info.ProductBuildPart, $info.ProductPrivatePart) -join '.'
    if (([string]$info.ProductName).Trim() -cne 'ITRSnap' -or
        ([string]$info.ProductVersion).Trim() -cne $expectedVersion -or
        $numeric -cne $expectedVersion) {
        throw "Unexpected product name or version in $([IO.Path]::GetFileName($binary))."
    }
    Write-Output "PASS $([IO.Path]::GetFileName($binary)) product ITRSnap $expectedVersion."
}
if ($env:GITHUB_ACTIONS -ne 'true') { return }

function Invoke-CheckedProgram([string]$Program, [string]$Options) {
    $process = Start-Process -FilePath $Program -ArgumentList $Options -PassThru
    if (-not $process.WaitForExit(120000)) { throw 'Installer or launch check timed out.' }
    if ($process.ExitCode -ne 0) { throw "Windows check failed with code $($process.ExitCode)." }
}

$app = Join-Path $env:LOCALAPPDATA 'Programs\ITRSnap'
$link = Join-Path ([Environment]::GetFolderPath('Programs')) 'ITRSnap.lnk'
if ((Test-Path -LiteralPath $app) -or (Test-Path -LiteralPath $link)) {
    throw 'The smoke test needs a clean Windows runner.'
}
$silent = '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART'
Invoke-CheckedProgram $setup "$silent /SP-"
$oldPath = $env:PATH
try {
    $exe = Join-Path $app 'ITRSnap.exe'
    if (-not (Test-Path -LiteralPath $link)) { throw 'Missing Start menu shortcut.' }
    $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
    if ($shortcut.TargetPath -ne $exe) { throw 'Invalid Start menu shortcut target.' }
    $expected = (Get-FileHash -LiteralPath (Join-Path $stage 'node.exe')).Hash
    if ((Get-FileHash -LiteralPath (Join-Path $app 'node.exe')).Hash -ne $expected) {
        throw 'Installed runtime differs from the staged copy.'
    }
    foreach ($policy in 'PRIVACY.md','CODE_SIGNING.md','SECURITY.md') {
        $original = (Get-FileHash -LiteralPath (Join-Path $stage $policy)).Hash
        if ((Get-FileHash -LiteralPath (Join-Path $app $policy)).Hash -ne $original) {
            throw "Installed copy of $policy differs from the source."
        }
    }
    Write-Output 'PASS installed privacy, signing and security policies.'
    & python (Join-Path $PSScriptRoot '..\test_desktop.py') $app
    if ($LASTEXITCODE -ne 0) { throw 'Installed desktop extension checks failed.' }
    $env:PATH = "$env:WINDIR\System32;$env:WINDIR"
    if (Get-Command node.exe -ErrorAction SilentlyContinue) { throw 'System Node still on PATH.' }
    Invoke-CheckedProgram $exe '--self-test'
    Write-Output 'PASS installed Windows app starts offline with no system Node on PATH.'
} finally {
    $env:PATH = $oldPath
    Invoke-CheckedProgram (Join-Path $app 'unins000.exe') $silent
}
foreach ($name in $link,$exe,(Join-Path $app 'node.exe')) {
    if (Test-Path -LiteralPath $name) { throw 'Uninstall left an installed app file behind.' }
}
Write-Output 'PASS installer, Start menu shortcut and uninstall.'
