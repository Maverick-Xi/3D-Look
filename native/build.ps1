param([string]$WebViewSDK = $env:WEBVIEW2_SDK)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
if (!(Test-Path 'build\desktop.html')) { throw 'Run npm run build before the Windows build.' }
$version = '1.0.3650.58'
if (!$WebViewSDK) {
    $WebViewSDK = Join-Path $PWD "build\WebView2-$version"
    if (!(Test-Path -LiteralPath "$WebViewSDK\build\native\include\WebView2.h")) {
        $zip = Join-Path $PWD "build\WebView2-$version.zip"
        Invoke-WebRequest -UseBasicParsing -Uri "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $zip
        $sha256 = [Security.Cryptography.SHA256]::Create()
        $stream = [IO.File]::OpenRead($zip)
        try { $digest = [BitConverter]::ToString($sha256.ComputeHash($stream)).Replace('-','') }
        finally { $stream.Dispose(); $sha256.Dispose() }
        if ($digest -ne '911A472128C82AC8BAA0C486C23342CC9DD6E7DC50D754E676726642CA065C60') {
            throw 'Unexpected WebView2 SDK payload.'
        }
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [IO.Compression.ZipFile]::ExtractToDirectory($zip, $WebViewSDK)
    }
}
$path = (Resolve-Path -LiteralPath "$WebViewSDK\build\native").Path
$vswhere = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Microsoft Visual Studio\Installer\vswhere.exe'
$vs = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (!$vs) { throw 'Visual Studio C++ desktop tools are required.' }
& node native\icon.mjs
if ($LASTEXITCODE -ne 0) { throw 'Icon generation failed.' }
Import-Module (Join-Path $vs 'Common7\Tools\Microsoft.VisualStudio.DevShell.dll')
$projectPath=$PWD.Path
Enter-VsDevShell -VsInstallPath $vs -SkipAutomaticLocation -DevCmdArguments '-arch=x64 -host_arch=x64' | Out-Null
Set-Location -LiteralPath $projectPath
& rc.exe /nologo /fo build\Look.res native\Look.rc
if ($LASTEXITCODE -ne 0) { throw 'Resource compilation failed.' }
& cl.exe /nologo /std:c++17 /EHsc /utf-8 /O2 /MT /W3 /permissive- /D_WIN32_WINNT=0x0A00 /DNDEBUG "/I$path\include" /Fobuild\Look.obj /Fedist\3D-Look.exe native\Look.cpp build\Look.res /link /SUBSYSTEM:WINDOWS /OPT:REF /OPT:ICF /DYNAMICBASE /NXCOMPAT /MANIFEST:EMBED /BREPRO "$path\x64\WebView2LoaderStatic.lib" user32.lib shell32.lib ole32.lib shlwapi.lib advapi32.lib gdi32.lib version.lib uuid.lib
if ($LASTEXITCODE -ne 0) { throw 'Native build failed.' }
Get-Item -LiteralPath dist\3D-Look.exe | Select-Object Name,Length
