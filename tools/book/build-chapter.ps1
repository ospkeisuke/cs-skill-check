# 章の節ページ（.src）をまとめてHTMLに変換する
# 使い方：powershell -NoProfile -ExecutionPolicy Bypass -File tools\book\build-chapter.ps1 -Chapter 4
# 入力：tools\book\src\ch04\*.src　出力：book\ch04-01.html ……　ログ：tools\book\build-log.txt
param([Parameter(Mandatory = $true)][int]$Chapter)
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$pad = '{0:D2}' -f $Chapter
$src = Join-Path $PSScriptRoot "src\ch$pad"
$logPath = Join-Path $PSScriptRoot 'build-log.txt'
if (-not (Test-Path $src)) {
  [IO.File]::WriteAllText($logPath, "ERROR: source folder not found: $src")
  exit 1
}
& (Join-Path $PSScriptRoot 'build.ps1') -SrcDir $src -OutDir (Join-Path $root 'book') -LogPath $logPath
Add-Content -Path $logPath -Value ('finished ' + (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')) -Encoding UTF8
