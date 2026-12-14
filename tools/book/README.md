# 書籍ページの制作ツール

『ITセキュリティ完全ロードマップ』のHTMLページ（`book/`）を作るためのツールです。
全体の執筆ルールは `資料/ITセキュリティ知識習得資料の制作.md` にあります。このファイルは、ページの作り方とツールの使い方だけを説明します。

## ページの作り方

| ページ | ファイル | 作り方 | 見本 |
|---|---|---|---|
| 章トップ | `book/chNN-index.html` | HTMLを直接書く | `book/ch03-index.html` |
| 節ページ | `book/chNN-01.html` …… | `.src` を書いて `build-chapter.ps1` で変換する | `tools/book/src/ch03/*.src` と `book/ch03-*.html` |
| 章末 | `book/chNN-summary.html` | HTMLを直接書く | `book/ch03-summary.html` |

節ページのHTMLは直接編集しないでください。直すときは `.src` を直して変換し直します。

## コマンド

ワークスペースのルートで実行します。

```powershell
# 節ページを変換する（例：第4章）。結果は tools\book\build-log.txt
powershell -NoProfile -ExecutionPolicy Bypass -File tools\book\build-chapter.ps1 -Chapter 4

# book フォルダの全ページを検査する。結果は tools\book\check-result.txt
powershell -NoProfile -ExecutionPolicy Bypass -File tools\book\check.ps1
```

`check-result.txt` の1行目が `errors=0` になるまで直します。検査する内容は次のとおりです。

- タグの開閉の数
- ページ内外のリンク先とアンカー
- id の重複
- 理解度テストの整合性：ラジオボタンの name、記号と value の一致、記号の連番、正解の有無、正誤問題の順番、解説の正解記号、解説の復習リンク

`check.ps1` は、章トップページがある章の画像フォルダ（`book/images/chNN/`）も作ります。

## .src の書き方

1ファイルが1つの節ページです。`tools/book/src/chNN/chNN-01.src` のように置きます。UTF-8で保存します。

```text
@chapter 4|Webとクラウドの基礎|1|第1部 ITとセキュリティの基礎
@no 4.1
@file ch04-01.html
@title 節のタイトル
@desc 検索結果に表示される120字程度の説明
@lead タイトルの下に表示する導入文（HTML可）
@prev ch04-index.html|第4章 Webとクラウドの基礎
@next ch04-02.html|4.2 次の節のタイトル
@checked 2026年12月4日

== whatis | 小見出し1のタイトル
<p>本文のHTML。1行に1要素を目安に書く。</p>
<h3 class="article-h3">h3の見出し</h3>

== second | 小見出し2のタイトル
<p>……</p>

@summary
- この節のまとめ（3〜5項目）

@keywords
語句|英語の正式名称など（なければ空）|短い説明。|→ 第15章で詳しく（なければ空）

@quiz
Q 選択 b | 問題文
- 選択肢A
- 選択肢B
- 選択肢C
E #second|Section 02|解説文。
Q 正誤 a | 問題文
- 正しい
- 誤り
E #whatis|Section 01|解説文。

@nextbox
- 関連する内容：第15章「ネットワークセキュリティ」
次の節へのつながりを書いた段落（箇条書き以外の行は段落になる）

@sources
- 資料名（発行元、版、URL）
```

- `@chapter` は「章番号|章名|部番号|部名」です。部番号は `body` の `data-part` に使われます。
- `@next` で次のページがまだないときは、`-|第5章 パスワードと認証（準備中）` のように `-` を書くと、リンクなしで表示されます。節の最後のページの `@next` は、その章の章末ページ（`chNN-summary.html|第N章 章末：まとめ・確認問題・実践課題`）にします。
- `@checked` は情報の確認日です。省略すると「2026年12月4日」になります。
- `== id | タイトル` が小見出し（h2）になり、`Section 01`、`02`…… と番号が振られます。id は半角英小文字で、ページの中で重ならないようにします（`summary`、`keywords`、`check` は使えません）。
- `@quiz` の `Q 種別 正解 | 問題文` の種別には、正誤、選択、用語、組み合わせ、並べ替え、状況判断、ケースなどを使います。選択肢の記号（A、B、C）と value は、選択肢の順番で自動的に付きます。正誤問題は必ず「正しい」「誤り」の順に書きます。
- `E #アンカー|Section 0N|解説` の解説の最後に、「→ Section 0N」の復習リンクが自動で付きます。
- 本文で使えるHTMLの部品（囲み枠、表、手順、画像の差し込み枠など）は、見本の `.src` を参照してください。
- `<pre>` の中の行は、空白を含めてそのまま出力されます。

## 作業環境での注意

- 日本語を含む `.ps1` は、BOM付きのUTF-8で保存しないと、Windows PowerShell 5 で正しく動きません。
- ターミナルの出力が空になることがあります。結果はファイルに書き出して読んでください。
- 表示の確認には、Edge のヘッドレスモードでスクリーンショットを撮ります。同時に2つ実行すると、画像が白くなります。

```powershell
& 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe' --headless=new --disable-gpu --hide-scrollbars --window-size=1280,5000 --virtual-time-budget=5000 "--screenshot=$env:TEMP\shot.png" "file:///$((Resolve-Path book\ch04-01.html).Path.Replace('\','/'))"
```
