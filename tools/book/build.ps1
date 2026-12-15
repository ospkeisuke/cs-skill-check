param([string]$SrcDir, [string]$OutDir, [string]$LogPath = (Join-Path $PSScriptRoot 'build-log.txt'))
$enc = New-Object System.Text.UTF8Encoding($false)
function Esc([string]$s) { return [System.Net.WebUtility]::HtmlEncode($s) }

$log = New-Object System.Collections.Generic.List[string]
foreach ($srcFile in Get-ChildItem $SrcDir -Filter *.src | Sort-Object Name) {
  $lines = [IO.File]::ReadAllLines($srcFile.FullName, [Text.Encoding]::UTF8)
  $meta = @{}
  $sections = New-Object System.Collections.ArrayList
  $blocks = @{ summary = @(); keywords = @(); quiz = @(); nextbox = @(); sources = @() }
  $mode = ''
  $cur = $null
  foreach ($line in $lines) {
    if ($line -match '^@(chapter|no|file|title|desc|lead|prev|next|checked)\s+(.*)$') { $meta[$Matches[1]] = $Matches[2].Trim(); $mode = ''; continue }
    if ($line -match '^@(summary|keywords|quiz|nextbox|sources)\s*$') { $mode = $Matches[1]; continue }
    if ($line -match '^==\s*([^|]+)\|\s*(.+)$') {
      $cur = [ordered]@{ id = $Matches[1].Trim(); title = $Matches[2].Trim(); body = New-Object System.Collections.Generic.List[string] }
      [void]$sections.Add($cur); $mode = 'section'; continue
    }
    if ($mode -eq 'section') { $cur.body.Add($line) }
    elseif ($mode -ne '') { $blocks[$mode] += , $line }
  }

  $ch = $meta['chapter'].Split('|')   # 3|ネットワークの基礎|1|第1部 ITとセキュリティの基礎
  $chNo = $ch[0]; $chTitle = $ch[1]; $partNo = $ch[2]; $partTitle = $ch[3]
  $isFinal = ($chNo -eq '終')
  $chPad = if ($isFinal) { '45' } else { $chNo.PadLeft(2, '0') }
  $chShort = if ($isFinal) { '終章' } else { "第${chNo}章" }
  $secNo = $meta['no']; $title = $meta['title']
  $prev = $meta['prev'].Split('|'); $next = $meta['next'].Split('|')

  $sb = New-Object System.Text.StringBuilder
  $k = 0
  function Block([string]$id, [string]$label, [string]$aria, [bool]$isLabelledby) {
    $tint = ($script:k % 2 -eq 0)
    $side = if ($tint) { 'right' } else { 'left' }
    $cls = if ($tint) { 'block block--tint' } else { 'block' }
    $idAttr = if ($id) { " id=""$id""" } else { '' }
    $ariaAttr = if ($isLabelledby) { "aria-labelledby=""$aria""" } else { "aria-label=""$aria""" }
    $script:k++
    return "    <section class=""$cls""$idAttr $ariaAttr>`n      <span class=""block__label block__label--$side"" aria-hidden=""true"">$label</span>`n"
  }

  # Index
  [void]$sb.Append((Block '' 'Index' 'この節の目次' $false))
  [void]$sb.Append("      <div class=""block__inner"">`n        <nav class=""toc"" aria-labelledby=""toc-head"">`n          <p class=""toc__head"" id=""toc-head"">目次</p>`n          <ol>`n")
  foreach ($s in $sections) { [void]$sb.Append("            <li><a href=""#$($s.id)"">$(Esc $s.title)</a></li>`n") }
  [void]$sb.Append("            <li><a href=""#summary"">まとめ・重要語句・理解度テスト</a></li>`n          </ol>`n        </nav>`n      </div>`n    </section>`n`n")

  # Sections
  $i = 0
  foreach ($s in $sections) {
    $i++
    $hid = 'h-' + $s.id
    [void]$sb.Append((Block $s.id ('Section ' + $i.ToString('00')) $hid $true))
    [void]$sb.Append("      <div class=""block__inner article-layout"">`n        <div class=""h2-wrap""><h2 class=""article-h2"" id=""$hid"">$(Esc $s.title)</h2></div>`n        <div class=""article-content"">`n")
    $inPre = $false; foreach ($b in $s.body) { if ($inPre) { [void]$sb.Append($b + "`n"); if ($b -match '</pre>') { $inPre = $false }; continue }; if ($b.Trim() -ne '') { [void]$sb.Append('          ' + $b.Trim() + "`n") }; if ($b -match '<pre' -and $b -notmatch '</pre>') { $inPre = $true } }
    [void]$sb.Append("        </div>`n      </div>`n    </section>`n`n")
  }

  # Summary
  [void]$sb.Append((Block 'summary' 'Summary' 'h-summary' $true))
  [void]$sb.Append("      <div class=""block__inner"">`n        <div class=""summary"">`n          <h2 class=""summary__title"" id=""h-summary"">この節のまとめ</h2>`n          <ul>`n")
  foreach ($l in $blocks.summary) { if ($l -match '^-\s+(.+)$') { [void]$sb.Append("            <li>$($Matches[1])</li>`n") } }
  [void]$sb.Append("          </ul>`n        </div>`n      </div>`n    </section>`n`n")

  # Keywords
  [void]$sb.Append((Block 'keywords' 'Keywords' 'h-keywords' $true))
  [void]$sb.Append("      <div class=""block__inner article-layout"">`n        <div class=""h2-wrap""><h2 class=""article-h2"" id=""h-keywords"">重要語句</h2></div>`n        <div class=""article-content"">`n          <dl class=""terms"">`n")
  foreach ($l in $blocks.keywords) {
    if ($l.Trim() -eq '') { continue }
    $p = $l.Split('|')
    $small = if ($p.Length -gt 1 -and $p[1].Trim()) { "<small>$($p[1].Trim())</small>" } else { '' }
    $ref = if ($p.Length -gt 3 -and $p[3].Trim()) { "<span class=""terms__ref"">$($p[3].Trim())</span>" } else { '' }
    [void]$sb.Append("            <div class=""terms__item""><dt>$($p[0].Trim())$small</dt><dd>$($p[2].Trim())$ref</dd></div>`n")
  }
  [void]$sb.Append("          </dl>`n        </div>`n      </div>`n    </section>`n`n")

  # Check
  [void]$sb.Append((Block 'check' 'Check' 'h-check' $true))
  [void]$sb.Append("      <div class=""block__inner"">`n        <div class=""section-heading""><span class=""en"">CHECK</span><h2 id=""h-check"">理解度テスト</h2></div>`n        <div class=""quiz"">`n          <div class=""quiz__intro""><p>選択肢を選ぶと、すぐに答えと解説が表示されます。</p><span class=""quiz__score"" aria-live=""polite""></span></div>`n          <ol class=""quiz__list"">`n")
  $q = 0; $opts = $null; $qa = ''; $qtype = ''; $qstem = ''
  $flush = {
    param($sbx)
  }
  $quizItems = New-Object System.Collections.ArrayList
  foreach ($l in $blocks.quiz) {
    if ($l -match '^Q\s+(\S+)\s+([a-e])\s*\|\s*(.+)$') {
      $item = [ordered]@{ type = $Matches[1]; ans = $Matches[2]; stem = $Matches[3]; opts = New-Object System.Collections.Generic.List[string]; exp = $null }
      [void]$quizItems.Add($item)
    } elseif ($l -match '^-\s+(.+)$') { $quizItems[$quizItems.Count - 1].opts.Add($Matches[1]) }
    elseif ($l -match '^E\s+([^|\s]+)\s*\|\s*([^|]+)\|\s*(.+)$') { $quizItems[$quizItems.Count - 1].exp = @($Matches[1], $Matches[2].Trim(), $Matches[3].Trim()) }
  }
  $keys = 'ABCDE'
  foreach ($it in $quizItems) {
    $q++
    $name = "q$q"
    [void]$sb.Append("            <li class=""quiz-item"" data-answer=""$($it.ans)"">`n              <span class=""quiz-item__type"">$($it.type)</span>`n              <p class=""quiz-item__stem"">$($it.stem)</p>`n              <ul class=""quiz-item__choices"">`n")
    for ($j = 0; $j -lt $it.opts.Count; $j++) {
      $key = $keys[$j]; $val = $key.ToString().ToLower()
      [void]$sb.Append("                <li><label class=""quiz-opt""><input type=""radio"" name=""$name"" value=""$val""><span class=""quiz-opt__key"">$key</span><span>$($it.opts[$j])</span><span class=""quiz-opt__mark""></span></label></li>`n")
    }
    $ansIdx = $keys.IndexOf($it.ans.ToUpper())
    $ansText = $it.opts[$ansIdx]
    $suffix = if ($ansText -eq '正しい' -or $ansText -eq '誤り') { "（$ansText）" } else { '' }
    $e = $it.exp
    [void]$sb.Append("              </ul>`n              <p class=""quiz-item__result"" aria-live=""polite""></p>`n              <details class=""quiz-exp""><summary>解説を見る</summary><p><b>正解：$($it.ans.ToUpper())$suffix</b>　$($e[2])<a href=""$($e[0])"">→ $($e[1])</a></p></details>`n            </li>`n")
  }
  [void]$sb.Append("          </ol>`n          <button class=""quiz__reset"" type=""button"">もう一度解く</button>`n        </div>`n`n")

  # Next box
  [void]$sb.Append("        <div class=""box box--next"">`n          <div class=""box__tab"">NEXT<span class=""ja"">この先で学ぶこと</span></div>`n          <div class=""box__body"">`n            <ul class=""dot-list"">`n")
  $paras = New-Object System.Collections.Generic.List[string]
  foreach ($l in $blocks.nextbox) {
    if ($l -match '^-\s+(.+)$') { [void]$sb.Append("              <li>$($Matches[1])</li>`n") }
    elseif ($l.Trim()) { $paras.Add($l.Trim()) }
  }
  [void]$sb.Append("            </ul>`n")
  foreach ($pp in $paras) { [void]$sb.Append("            <p>$pp</p>`n") }
  [void]$sb.Append("          </div>`n        </div>`n`n")

  $checked = if ($meta['checked']) { $meta['checked'] } else { '2026年12月4日' }
  # Sources
  [void]$sb.Append("        <aside class=""sources"" aria-labelledby=""h-sources"">`n          <h2 id=""h-sources"">参考資料と情報の確認日</h2>`n          <ul>`n")
  foreach ($l in $blocks.sources) { if ($l -match '^-\s+(.+)$') { [void]$sb.Append("            <li>$($Matches[1])</li>`n") } }
  [void]$sb.Append("            <li>情報の確認日：$checked</li>`n          </ul>`n        </aside>`n`n")

  # Pager
  $nextTag = if ($next[0] -eq '-') { "<span class=""next"" aria-disabled=""true""><small>NEXT</small>$(Esc $next[1])</span>" } else { "<a class=""next"" href=""$($next[0])""><small>NEXT</small>$(Esc $next[1])</a>" }
  [void]$sb.Append("        <nav class=""pager"" aria-label=""前後のページ"">`n          <a href=""$($prev[0])""><small>PREV</small>$(Esc $prev[1])</a>`n          $nextTag`n        </nav>`n      </div>`n    </section>`n")

  $chLabel = "$chShort $chTitle"
  $page = @"
<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>$secNo $(Esc $title) | $(Esc $chLabel) | ITセキュリティ完全ロードマップ</title>
  <meta name="description" content="$(Esc $meta['desc'])">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@600;700;800&family=Noto+Sans+JP:wght@400;500;700;800&display=swap">
  <link rel="stylesheet" href="assets/book.css">
</head>
<body data-part="$partNo">
  <a class="skip-link" href="#main">本文へ移動</a>
  <p class="test-banner">制作中の版です。内容は今後見直す場合があります。</p>

  <header class="site-header">
    <div class="container site-header__inner">
      <a class="logo" href="index.html">
        <span class="logo__mark" aria-hidden="true">IS</span>
        <span>ITセキュリティ完全ロードマップ<span class="logo__sub">初心者からプロフェッショナルまで</span></span>
      </a>
      <nav class="site-nav" aria-label="サイト内">
        <a href="index.html">目次</a>
        <a href="ch$chPad-index.html">$chShort</a>
      </nav>
    </div>
  </header>

  <main id="main">
    <div class="container">
      <nav class="breadcrumb" aria-label="現在位置">
        <ol>
          <li><a href="index.html">トップ</a></li>
          <li><a href="index.html#part-$partNo">$(Esc $partTitle)</a></li>
          <li><a href="ch$chPad-index.html">$(Esc $chLabel)</a></li>
          <li aria-current="page">$secNo $(Esc $title)</li>
        </ol>
      </nav>
    </div>

    <header class="article-hero">
      <div class="article-hero__inner">
        <div class="article-hero__meta">
          <span class="part-label">$(Esc $chLabel)</span>
          <span class="article-hero__no">SECTION $secNo</span>
        </div>
        <h1 class="article-hero__title">$(Esc $title)</h1>
        <p class="article-hero__lead">$($meta['lead'])</p>
      </div>
    </header>

$($sb.ToString())  </main>

  <footer class="site-footer">
    <div class="container site-footer__inner">
      <span>ITセキュリティ完全ロードマップ</span>
      <a href="index.html">目次へ戻る</a>
    </div>
  </footer>
  <script src="assets/book.js"></script>
</body>
</html>
"@
  [IO.File]::WriteAllText((Join-Path $OutDir $meta['file']), $page.Replace("`r`n", "`n"), $enc)
  $log.Add("$($meta['file']) sections=$($sections.Count) quiz=$($quizItems.Count)")
}
[IO.File]::WriteAllLines($LogPath, $log, $enc)
