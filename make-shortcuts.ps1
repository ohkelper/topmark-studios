# Desktop shortcuts for the two TopMark Studios apps (each opens its own window program and website).
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$desk = [Environment]::GetFolderPath('Desktop')
$sh = New-Object -ComObject WScript.Shell
foreach ($app in 'FlatReels', 'BlockReels') {
  $lnk = $sh.CreateShortcut((Join-Path $desk "$app.lnk"))
  $lnk.TargetPath = Join-Path $root "$app\Start $app.bat"
  $lnk.WorkingDirectory = Join-Path $root $app
  $lnk.IconLocation = Join-Path $root "$app\ui\app.ico"
  $lnk.Description = "$app by TopMark Studios"
  $lnk.WindowStyle = 7
  $lnk.Save()
}
