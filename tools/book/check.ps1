# book フォルダの全ページを検査する
# 使い方：powershell -NoProfile -ExecutionPolicy Bypass -File tools\book\check.ps1
# 結果：tools\book\check-result.txt（1行目に pages=… errors=…、2行目以降にエラー、その後にページごとの問題数）
# 検査内容：タグの開閉の数、ページ内外のリンク先とアンカー、id の重複、理解度テストの整合性
$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$dir = Join-Path $root 'book'
$enc = New-Object System.Text.UTF8Encoding($false)
$errors = New-Object System.Collections.Generic.List[string]
$counts = New-Object System.Collections.Generic.List[string]

# 公開している章の画像フォルダを用意する
foreach ($f in Get-ChildItem $dir -Filter 'ch??-index.html') {
  New-Item -ItemType Directory -Force (Join-Path $dir ('images\' + $f.Name.Substring(0, 4))) | Out-Null
}

$pages = Get-ChildItem $dir -Filter *.html | Sort-Object Name
$ids = @{}
foreach ($f in $pages) {
  $t = [IO.File]::ReadAllText($f.FullName, $enc)
  $ids[$f.Name] = @([regex]::Matches($t, 'id="([^"]+)"') | ForEach-Object { $_.Groups[1].Value })
}
foreach ($f in $pages) {
  $t = [IO.File]::ReadAllText($f.FullName, $enc)
  foreach ($tag in @('p', 'div', 'section', 'span', 'ul', 'ol', 'li', 'a', 'table', 'nav', 'figure', 'header', 'main', 'aside', 'dl', 'details', 'label', 'pre', 'code')) {
    $open = [regex]::Matches($t, "<$tag(\s|>)").Count
    $close = [regex]::Matches($t, "</$tag>").Count
    if ($open -ne $close) { $errors.Add("$($f.Name): <$tag> open=$open close=$close") }
  }
  foreach ($m in [regex]::Matches($t, 'href="([^"#:]+\.html)(#([^"]+))?"')) {
    $file = $m.Groups[1].Value; $anchor = $m.Groups[3].Value
    if (-not (Test-Path (Join-Path $dir $file))) { $errors.Add("$($f.Name): missing file $file") }
    elseif ($anchor -and $anchor -notlike 'part-*' -and -not ($ids[$file] -contains $anchor)) { $errors.Add("$($f.Name): missing anchor $file#$anchor") }
  }
  foreach ($m in [regex]::Matches($t, 'href="#([^"]+)"')) {
    $id = $m.Groups[1].Value
    if ($id -notin @('main', 'toc-root') -and -not ($ids[$f.Name] -contains $id)) { $errors.Add("$($f.Name): missing anchor #$id") }
  }
  foreach ($d in ($ids[$f.Name] | Group-Object | Where-Object { $_.Count -gt 1 })) { $errors.Add("$($f.Name): duplicate id $($d.Name)") }

  $items = [regex]::Matches($t, '<li class="quiz-item" data-answer="([a-z])">([\s\S]*?)</details>')
  $n = 0
  foreach ($it in $items) {
    $n++
    $ans = $it.Groups[1].Value; $body = $it.Groups[2].Value
    $opts = [regex]::Matches($body, 'name="(q\d+)" value="([a-z])"><span class="quiz-opt__key">([A-Z])</span>')
    $names = $opts | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique
    if (@($names).Count -ne 1) { $errors.Add("$($f.Name): Q$n radio names $($names -join ',')") }
    foreach ($o in $opts) { if ($o.Groups[2].Value.ToUpper() -ne $o.Groups[3].Value) { $errors.Add("$($f.Name): Q$n key mismatch") } }
    if (-not ($opts | Where-Object { $_.Groups[2].Value -eq $ans })) { $errors.Add("$($f.Name): Q$n answer $ans not found") }
    $keys = ($opts | ForEach-Object { $_.Groups[3].Value }) -join ''
    if ('ABCDEFG'.IndexOf($keys) -ne 0) { $errors.Add("$($f.Name): Q$n keys not sequential ($keys)") }
    foreach ($x in [regex]::Matches($body, '<span class="quiz-opt__key">([A-Z])</span><span>(正しい|誤り)</span>')) {
      if ($x.Groups[2].Value -eq '正しい' -and $x.Groups[1].Value -ne 'A') { $errors.Add("$($f.Name): Q$n true/false order") }
    }
    $exp = [regex]::Match($body, '正解：([A-Z])')
    if ($exp.Success -and $exp.Groups[1].Value -ne $ans.ToUpper()) { $errors.Add("$($f.Name): Q$n explanation says $($exp.Groups[1].Value) but answer is $ans") }
    if ($body -notmatch '<details class="quiz-exp">[\s\S]*href=') { $errors.Add("$($f.Name): Q$n explanation has no review link") }
  }
  $counts.Add("$($f.Name): quiz=$n")
}
$out = New-Object System.Collections.Generic.List[string]
$out.Add("pages=$($pages.Count) errors=$($errors.Count) checked=$((Get-Date).ToString('yyyy-MM-dd HH:mm:ss'))")
foreach ($e in $errors) { $out.Add($e) }
$out.Add('---')
foreach ($c in $counts) { $out.Add($c) }
[IO.File]::WriteAllLines((Join-Path $PSScriptRoot 'check-result.txt'), $out, $enc)
