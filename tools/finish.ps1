# 仕上げ（setup.ps1 と update.ps1 の さいごに 動く）
# ・デスクトップの アイコンを 作りなおす（名前・絵・前の版の いらない アイコン）
# ・スタートアップの 自動更新を 新しくする
# ここを 直して GitHub に 送れば、次の 更新で PC にも 反映される
param(
  [Parameter(Mandatory = $true)][string]$Dest,
  [Parameter(Mandatory = $true)][string]$Desktop,
  [Parameter(Mandatory = $true)][string]$Startup
)
$ErrorActionPreference = 'Stop'
$play = Join-Path $Dest 'play'

# アイコンの 絵（play の 外に おく。更新で play を 入れかえても 消えない）
$ico = Join-Path $Dest 'icon.ico'
$newIco = Join-Path $play 'icon.ico'
if (Test-Path $newIco) { Copy-Item $newIco $ico -Force }

# 前の版の いらない アイコン
foreach ($n in @('ベノムモンスター', 'しんかんせん うんてんし')) {
  $old = Join-Path $Desktop ($n + '.lnk')
  if (Test-Path $old) { Remove-Item $old -Force }
}

# デスクトップの アイコン（入口ページ 1つ）
$shell = New-Object -ComObject WScript.Shell
$links = @(
  @{ Name = '甥っ子ゲーム（ぜんぶ）'; File = 'index.html' }
)
foreach ($l in $links) {
  $lnk = $shell.CreateShortcut((Join-Path $Desktop ($l.Name + '.lnk')))
  $lnk.TargetPath = Join-Path $play $l.File
  $lnk.WorkingDirectory = $play
  if (Test-Path $ico) { $lnk.IconLocation = "$ico,0" }
  $lnk.Description = '甥っ子ゲーム'
  $lnk.Save()
}

# サインインしたときの 自動更新（見えない ところで 動く）
$auto = Join-Path $Dest 'update-auto.bat'
if (Test-Path $auto) { Copy-Item $auto (Join-Path $Startup 'NephewGamesUpdate.bat') -Force }
