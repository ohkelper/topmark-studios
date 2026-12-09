# Desktop shortcuts for the two TopMark Studios apps. Each starts its app with no Command Prompt window
# (through its .vbs launcher) and opens it in its own app window.
param([string]$root = (Split-Path -Parent $MyInvocation.MyCommand.Path))
$desk = [Environment]::GetFolderPath('Desktop')
$sh = New-Object -ComObject WScript.Shell
foreach ($app in 'FlatReels', 'BlockReels') {
  $dir = if (Test-Path (Join-Path $root $app)) { Join-Path $root $app } else { "C:\$app" }
  $lnk = $sh.CreateShortcut((Join-Path $desk "$app.lnk"))
  $lnk.TargetPath = "$env:WINDIR\System32\wscript.exe"
  $lnk.Arguments = "`"$dir\$app.vbs`""
  $lnk.WorkingDirectory = $dir
  $lnk.IconLocation = Join-Path $dir 'ui\app.ico'
  $lnk.Description = "$app by TopMark Studios"
  $lnk.Save()
}
