/* ITセキュリティ完全ロードマップ 共通スクリプト
   1. トップページの目次カードの描画と、部ごとの絞り込み
   2. 理解度テストの採点
   3. 生成画像の差し込み（画像ファイルがあれば、準備中の枠と置き換える） */
(function () {
  "use strict";

  // ---------- 1. 目次 ----------
  // 公開状況。章を公開したら、ここに追加する。status: "open"（公開中）/ "test"（テスト版）
  var PUBLISHED = {
    "1": { status: "open", href: "ch01-index.html" },
    "2": { status: "open", href: "ch02-index.html" },
    "3": { status: "open", href: "ch03-index.html" },
    "4": { status: "open", href: "ch04-index.html" },
    "5": { status: "open", href: "ch05-index.html" },
    "6": { status: "open", href: "ch06-index.html" },
    "7": { status: "open", href: "ch07-index.html" },
    "8": { status: "open", href: "ch08-index.html" },
    "9": { status: "open", href: "ch09-index.html" },
    "10": { status: "open", href: "ch10-index.html" },
    "11": { status: "open", href: "ch11-index.html" },
    "12": { status: "open", href: "ch12-index.html" },
    "13": { status: "open", href: "ch13-index.html" },
    "14": { status: "open", href: "ch14-index.html" },
    "15": { status: "open", href: "ch15-index.html" },
    "16": { status: "open", href: "ch16-index.html" },
    "17": { status: "open", href: "ch17-index.html" },
    "18": { status: "open", href: "ch18-index.html" },
    "19": { status: "open", href: "ch19-index.html" },
    "20": { status: "open", href: "ch20-index.html" },
    "21": { status: "open", href: "ch21-index.html" },
    "22": { status: "open", href: "ch22-index.html" },
    "23": { status: "open", href: "ch23-index.html" },
    "24": { status: "open", href: "ch24-index.html" },
    "25": { status: "open", href: "ch25-index.html" },
    "26": { status: "open", href: "ch26-index.html" },
    "27": { status: "open", href: "ch27-index.html" },
    "28": { status: "open", href: "ch28-index.html" },
    "29": { status: "open", href: "ch29-index.html" },
    "30": { status: "open", href: "ch30-index.html" },
    "31": { status: "open", href: "ch31-index.html" },
    "32": { status: "open", href: "ch32-index.html" },
    "33": { status: "open", href: "ch33-index.html" },
    "34": { status: "open", href: "ch34-index.html" },
    "35": { status: "open", href: "ch35-index.html" },
    "36": { status: "open", href: "ch36-index.html" },
    "37": { status: "open", href: "ch37-index.html" },
    "38": { status: "open", href: "ch38-index.html" },
    "39": { status: "open", href: "ch39-index.html" },
    "40": { status: "open", href: "ch40-index.html" },
    "41": { status: "open", href: "ch41-index.html" },
    "42": { status: "open", href: "ch42-index.html" },
      "43": { status: "open", href: "ch43-index.html" },
    "44": { status: "open", href: "ch44-index.html" },
    "終": { status: "open", href: "ch45-index.html" }
  };
  var STATUS_LABEL = { open: "公開中", test: "テスト版", soon: "準備中" };

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === "text") node.textContent = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    (children || []).forEach(function (child) { if (child) node.appendChild(child); });
    return node;
  }

  function chapterLabel(no) { return no === "終" ? "終章" : "第" + no + "章"; }

  function describe(sections) {
    var head = sections.slice(0, 4).join("、");
    return sections.length > 4 ? head + "など" : head;
  }

  function buildCard(chapter) {
    var pub = PUBLISHED[chapter.no];
    var status = pub ? pub.status : "soon";
    var numText = chapter.no === "終" ? "終" : ("0" + chapter.no).slice(-2);

    var num = el("div", { "class": "ch-card__num" }, [el("small", { text: chapter.no === "終" ? "FINAL" : "CHAPTER" })]);
    num.appendChild(document.createTextNode(numText));

    var panel = el("div", { "class": "ch-card__panel" }, [
      el("span", { "class": "badge badge--" + status, text: STATUS_LABEL[status] }), num
    ]);
    var body = el("div", { "class": "ch-card__body" }, [
      el("h3", { "class": "ch-card__title", text: chapterLabel(chapter.no) + "　" + chapter.title }),
      el("p", { "class": "ch-card__desc", text: describe(chapter.sections) })
    ]);
    var foot = el("div", { "class": "ch-card__foot" }, [
      el("span", { text: chapter.sections.length + "節" }),
      pub ? el("span", { "class": "go", text: "読む →" }) : el("span", { text: "準備中" })
    ]);
    var card = pub
      ? el("a", { "class": "ch-card", href: pub.href }, [panel, body, foot])
      : el("div", { "class": "ch-card", "aria-disabled": "true" }, [panel, body, foot]);
    return el("li", {}, [card]);
  }

  function renderToc() {
    var root = document.getElementById("toc-root");
    var filters = document.getElementById("filter-root");
    if (!root || !filters || !window.BOOK_TOC) return;

    filters.appendChild(el("button", { "class": "filter-pill", type: "button", "aria-pressed": "true", "data-filter": "all", text: "すべて" }));

    window.BOOK_TOC.forEach(function (part) {
      filters.appendChild(el("button", {
        "class": "filter-pill", type: "button", "aria-pressed": "false",
        "data-filter": String(part.no), "data-part": String(part.no),
        text: "第" + part.no + "部 " + part.title
      }));
      var grid = el("ul", { "class": "card-grid" });
      part.chapters.forEach(function (chapter) { grid.appendChild(buildCard(chapter)); });
      root.appendChild(el("section", {
        "class": "part-block", id: "part-" + part.no,
        "data-part": String(part.no), "aria-labelledby": "part-title-" + part.no
      }, [
        el("div", { "class": "container" }, [
          el("div", { "class": "part-block__head" }, [
            el("span", { "class": "part-block__no", text: "PART " + ("0" + part.no).slice(-2) }),
            el("h2", { "class": "part-block__title", id: "part-title-" + part.no, text: "第" + part.no + "部　" + part.title }),
            el("span", { "class": "part-block__count", text: part.chapters.length + "章" })
          ]),
          grid
        ])
      ]));
    });

    filters.addEventListener("click", function (event) {
      var btn = event.target.closest("button[data-filter]");
      if (!btn) return;
      var value = btn.getAttribute("data-filter");
      filters.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
      root.querySelectorAll(".part-block").forEach(function (block) {
        block.hidden = value !== "all" && block.getAttribute("data-part") !== value;
      });
    });
  }

  // ---------- 2. 理解度テスト ----------
  // マークアップ：<li class="quiz-item" data-answer="b"> の中に、name が同じラジオボタンを並べる。
  function initQuiz(quiz) {
    var items = Array.prototype.slice.call(quiz.querySelectorAll(".quiz-item"));
    var score = quiz.querySelector(".quiz__score");
    var reset = quiz.querySelector(".quiz__reset");

    function update() {
      var done = items.filter(function (i) { return i.classList.contains("is-done"); });
      var correct = done.filter(function (i) { return i.getAttribute("data-correct") === "true"; });
      if (score) score.textContent = correct.length + " / " + items.length + " 正解（回答 " + done.length + " 問）";
    }

    items.forEach(function (item) {
      var answer = item.getAttribute("data-answer");
      var result = item.querySelector(".quiz-item__result");
      var exp = item.querySelector(".quiz-exp");
      item.addEventListener("change", function (event) {
        var input = event.target;
        if (input.type !== "radio" || item.classList.contains("is-done")) return;
        var ok = input.value === answer;
        item.classList.add("is-done");
        item.setAttribute("data-correct", ok ? "true" : "false");
        item.querySelectorAll("input").forEach(function (i) {
          i.disabled = true;
          var label = i.closest(".quiz-opt");
          if (i.value === answer) label.classList.add("is-answer");
          else if (i === input) label.classList.add("is-wrong");
        });
        if (result) {
          result.textContent = ok ? "正解です。" : "不正解です。正解は " + answer.toUpperCase() + " です。";
          result.className = "quiz-item__result " + (ok ? "is-correct" : "is-incorrect");
        }
        if (exp) exp.open = true;
        update();
      });
    });

    if (reset) {
      reset.addEventListener("click", function () {
        items.forEach(function (item) {
          item.classList.remove("is-done");
          item.removeAttribute("data-correct");
          item.querySelectorAll("input").forEach(function (i) { i.disabled = false; i.checked = false; });
          item.querySelectorAll(".quiz-opt").forEach(function (l) { l.classList.remove("is-answer", "is-wrong"); });
          var result = item.querySelector(".quiz-item__result");
          if (result) { result.textContent = ""; result.className = "quiz-item__result"; }
          var exp = item.querySelector(".quiz-exp");
          if (exp) exp.open = false;
        });
        update();
      });
    }
    update();
  }

  // ---------- 3. 生成画像の差し込み ----------
  // <figure data-img="images/ch06/xxx.png"> の画像ファイルが存在すれば、準備中の枠を画像に置き換える。
  // 読み込み完了まで画像をDOMに追加しないため、遅延読み込みは指定しない。
  function initImages() {
    document.querySelectorAll("figure[data-img]").forEach(function (fig) {
      var ph = fig.querySelector(".figure__ph");
      var img = new Image();
      img.className = "figure__img";
      img.alt = ph ? (ph.getAttribute("aria-label") || "") : "";
      img.onload = function () { if (ph) ph.replaceWith(img); else fig.appendChild(img); };
      img.src = fig.getAttribute("data-img");
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    renderToc();
    document.querySelectorAll(".quiz").forEach(initQuiz);
    initImages();
  });
})();
