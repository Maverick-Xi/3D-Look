param(
    [string]$JavaHome = $env:JAVA_HOME,
    [string]$Platform = "$env:ANDROID_HOME\platforms\android-35",
    [string]$BuildTools = "$env:ANDROID_HOME\build-tools\35.0.0"
)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
if (!(Test-Path 'dist\3D-Look.html')) { throw 'Run npm run build before the Android build.' }
$jar = (Resolve-Path -LiteralPath "$Platform\android.jar").Path
$tools = (Resolve-Path -LiteralPath $BuildTools).Path
$bin = (Resolve-Path -LiteralPath "$JavaHome\bin").Path
$work = Join-Path $PWD 'build\android'
$apk = Join-Path $PWD 'dist\3D-Look-preview.apk'
function Invoke-BuildStep {
    $exe,$params = $args
    & $exe @params
    if ($LASTEXITCODE -ne 0) { throw "$exe failed with exit code $LASTEXITCODE" }
}

foreach ($dir in @('assets','classes','dex')) {
    New-Item -ItemType Directory -Force -Path "$work\$dir" | Out-Null
}
Copy-Item -LiteralPath 'dist\3D-Look.html' -Destination "$work\assets\3D-Look.html" -Force
Invoke-BuildStep "$tools\aapt2.exe" @('compile','--dir','android\res','-o',"$work\res.zip")
Invoke-BuildStep "$tools\aapt2.exe" @('link','--manifest','android\AndroidManifest.xml','-I',$jar,'-A',"$work\assets",'-o',"$work\base.apk","$work\res.zip")
Invoke-BuildStep "$bin\javac.exe" @('-J-Duser.language=en','-encoding','UTF-8','-Xlint:-options','-source','8','-target','8','-bootclasspath',"$tools\core-lambda-stubs.jar;$jar",'-d',"$work\classes",'android\src\MainActivity.java')
Invoke-BuildStep "$bin\jar.exe" @('cf',"$work\classes.jar",'-C',"$work\classes",'.')
Invoke-BuildStep "$bin\java.exe" @('-Xmx256m','-cp',"$tools\lib\d8.jar",'com.android.tools.r8.D8','--min-api','26','--lib',$jar,'--output',"$work\dex","$work\classes.jar")
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip=[IO.Compression.ZipFile]::Open("$work\base.apk",'Update')
try {
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,"$work\dex\classes.dex",'classes.dex') | Out-Null
} finally { $zip.Dispose() }
Invoke-BuildStep "$tools\zipalign.exe" @('-f','4',"$work\base.apk","$work\aligned.apk")
# Local development key only. Each build machine gets a separate certificate.
$key = "$work\local-preview.p12"
if (!(Test-Path -LiteralPath $key)) {
    Invoke-BuildStep "$bin\keytool.exe" @('-genkeypair','-keystore',$key,'-storetype','PKCS12','-storepass','android','-keypass','android','-alias','preview','-keyalg','RSA','-keysize','2048','-validity','3650','-dname','CN=3D Look Preview, O=Local Test')
}
$signer=@('-jar',"$tools\lib\apksigner.jar")
Invoke-BuildStep "$bin\java.exe" ($signer + @('sign','--ks',$key,'--ks-pass','pass:android','--ks-key-alias','preview','--v4-signing-enabled','false','--out',$apk,"$work\aligned.apk"))
Invoke-BuildStep "$bin\java.exe" ($signer + @('verify','--verbose',$apk))
$permissions = Invoke-BuildStep "$tools\aapt.exe" @('dump','permissions',$apk)
if ($permissions -match 'uses-permission') { throw "No permissions expected: $permissions" }
$zip = [IO.Compression.ZipFile]::OpenRead($apk)
try {
    $entry = $zip.GetEntry('assets/3D-Look.html').Open()
    $sha256 = [Security.Cryptography.SHA256]::Create()
    $local = [IO.File]::OpenRead((Join-Path $PWD 'dist\3D-Look.html'))
    try {
        $inApp = [BitConverter]::ToString($sha256.ComputeHash($entry))
        if ($inApp -ne [BitConverter]::ToString($sha256.ComputeHash($local))) { throw 'Unexpected app asset' }
    } finally { $local.Dispose(); $sha256.Dispose(); $entry.Dispose() }
} finally { $zip.Dispose() }
Get-Item -LiteralPath $apk | Select-Object Name,Length
