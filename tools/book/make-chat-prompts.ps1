# 章ごとのチャット用指示プロンプトを作る
# 使い方：powershell -NoProfile -ExecutionPolicy Bypass -File tools\book\make-chat-prompts.ps1
# 入力：資料\chat-prompts\_template.md と book\assets\toc.js
# 出力：資料\chat-prompts\chNN.md（公開済みの章は作らない）
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$dir = Join-Path $root '資料\chat-prompts'
$enc = New-Object System.Text.UTF8Encoding($false)
$template = [IO.File]::ReadAllText((Join-Path $dir '_template.md'), [Text.Encoding]::UTF8)

$js = [IO.File]::ReadAllText((Join-Path $root 'book\assets\toc.js'), [Text.Encoding]::UTF8)
$json = $js.Substring($js.IndexOf('['))
$json = $json.Substring(0, $json.LastIndexOf(']') + 1)
$parts = $json | ConvertFrom-Json

$bookjs = [IO.File]::ReadAllText((Join-Path $root 'book\assets\book.js'), [Text.Encoding]::UTF8)
$published = @([regex]::Matches($bookjs, '"([^"]+)":\s*\{\s*status:\s*"open"') | ForEach-Object { $_.Groups[1].Value })

# 終章は番号がないため、ファイル名は仮に ch45 とする（終章のチャットで確認する）
$finalNo = '終'
$all = New-Object System.Collections.ArrayList
$seq = 0
foreach ($p in $parts) { foreach ($c in $p.chapters) { $seq++; [void]$all.Add([pscustomobject]@{ no = [string]$c.no; pad = ('{0:D2}' -f $seq); title = $c.title; sections = @($c.sections); partNo = [int]$p.no; partTitle = $p.title }) } }
function Label($ch) { if ($ch.no -eq $finalNo) { '終章' } else { "第$($ch.no)章" } }

$finalNote = @'
> **終章について（最初に確認すること）**
> 終章には章番号がないため、ファイル名と節番号の表記がまだ決まっていません。このプロンプトでは、仮にファイル名を `ch45-` としています。
> 書き始める前に、ファイル名（例：`ch45-index.html`）、節番号の表記（例：「終.1」）、`book.js` の `PUBLISHED` のキー（目次データでは `"終"`）の案を示して、私に確認してください。
> 変換ツール `build.ps1` は章番号を数字として扱うため、終章では「終章」と表示されるように直す必要があります。直す前に、変更内容を報告してください。

'@

$log = New-Object System.Collections.Generic.List[string]
for ($i = 0; $i -lt $all.Count; $i++) {
  $c = $all[$i]
  if ($published -contains $c.no) { continue }
  $nn = $c.pad
  $prev = if ($i -gt 0) { $all[$i - 1] } else { $null }
  $next = if ($i -lt $all.Count - 1) { $all[$i + 1] } else { $null }
  $sec = for ($j = 0; $j -lt $c.sections.Count; $j++) { "  {0}. {1}.{0} {2}" -f ($j + 1), $c.no, $c.sections[$j] }
  $t = $template
  if ($c.no -eq $finalNo) {
    $t = $t.Replace('第{{N}}章', '終章').Replace('-Chapter {{N}}', "-Chapter $([int]$c.pad)")
    $t = $t.Replace("、HTMLページとして執筆してください。返答は日本語でお願いします。`n", "、HTMLページとして執筆してください。返答は日本語でお願いします。`n`n$finalNote")
  }
  $t = $t.Replace('{{N}}', [string]$c.no).Replace('{{NN}}', $nn).Replace('{{TITLE}}', $c.title)
  $t = $t.Replace('{{PARTNO}}', [string]$c.partNo).Replace('{{PARTTITLE}}', $c.partTitle)
  $t = $t.Replace('{{COUNT}}', [string]$c.sections.Count).Replace('{{LASTNN}}', ('{0:D2}' -f $c.sections.Count))
  $t = $t.Replace('{{SECTIONS}}', ($sec -join "`n"))
  if ($prev) {
    $pnn = $prev.pad
    $t = $t.Replace('{{PREVINFO}}', "$(Label $prev)「$($prev.title)」（章末：``book/ch$pnn-summary.html``）").Replace('{{PREVNN}}', $pnn)
  } else {
    $t = $t.Replace('{{PREVINFO}}', 'なし（最初の章）')
  }
  if ($next) {
    $xnn = $next.pad
    $t = $t.Replace('{{NEXTINFO}}', "$(Label $next)「$($next.title)」（章トップ：``book/ch$xnn-index.html``）").Replace('{{NEXTNN}}', $xnn)
  } else {
    $t = $t.Replace('{{NEXTINFO}}', 'なし（最終章）')
    $t = [regex]::Replace($t, '(?m)^   - 章末の「NEXT」：.*$', '   - 章末の「NEXT」：最終章のため、`index.html`（目次）へのリンクにする')
  }
  $out = Join-Path $dir "ch$nn.md"
  [IO.File]::WriteAllText($out, $t, $enc)
  $left = [regex]::Matches($t, '\{\{[A-Z]+\}\}').Count
  $log.Add("ch$nn.md sections=$($c.sections.Count) placeholders_left=$left")
}
[IO.File]::WriteAllLines((Join-Path $PSScriptRoot 'make-chat-prompts-log.txt'), $log, $enc)
