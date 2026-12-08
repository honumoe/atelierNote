"use strict";

// ======================================
// Atelier Note
// 初期データ・設定
// ======================================

const STORAGE_KEY = "_v2";
const PRINTER_STORAGE_KEY = "atelierNote_printers";

const defaultStages = [
  "ネーム",
  "下書き",
  "ペン入れ",
  "トーン"
];

const themes = [
  { name: "チェリー", color: "#d49baa", light: "#f9eff2", dark: "#986979" },
  { name: "ブルーベリー", color: "#829bbd", light: "#edf2f8", dark: "#536b8b" },
  { name: "ソーダ", color: "#b8d9e8", light: "#eff7fb", dark: "#64899b" },
  { name: "アッシュ", color: "#858b96", light: "#eff0f2", dark: "#555b65" },
  { name: "エスプレッソ", color: "#44464c", light: "#eeeeef", dark: "#292b30" },
  { name: "ローズ", color: "#d98282", light: "#fbefef", dark: "#a34f4f" },
  { name: "ラベンダー", color: "#a394c5", light: "#f1eef8", dark: "#71628f" },
  { name: "ミント", color: "#83aa9b", light: "#edf5f1", dark: "#547a6b" },
  { name: "ミルクティー", color: "#b49a79", light: "#f5f0e9", dark: "#806b50" },
  { name: "レモン", color: "#f0dea0", light: "#fbf7e8", dark: "#958044" },
  { name: "アプリコット", color: "#efc5a9", light: "#fbf1eb", dark: "#a87859" },
  { name: "ライム", color: "#c9ddb5", light: "#f2f7ed", dark: "#748d5d" }
];

let books = [];
let stages = [...defaultStages];
let printerRecords = [];
let editingPrinterId = null;

let settings = {
  hoursPerPage: 3,
  weekdayHours: 2,
  holidayHours: 5,
  restDays: [],
  offDates: [],
  theme: "ブルーベリー"
};

let currentId = null;
let archiveTargetId = null;

let calendarDate = new Date();
calendarDate.setDate(1);


// ======================================
// データ読み込み
// ======================================

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) return;

    const data = JSON.parse(raw);

    if (!Array.isArray(data.books)) return;

    books = data.books;

    stages = Array.isArray(data.stages)
      ? data.stages
      : [...defaultStages];

    settings = {
      ...settings,
      ...(data.settings || {})
    };

    if (!Array.isArray(settings.restDays)) {
      settings.restDays = [];
    }

    if (!Array.isArray(settings.offDates)) {
      settings.offDates = [];
    }

    books.forEach(function(b) {
      b.pages = Array.isArray(b.pages) ? b.pages : [];

      b.stages = Array.isArray(b.stages)
        ? b.stages
        : [...stages];

      b.archived = !!b.archived;
      b.priority = b.priority || "中";

      b.pages.forEach(function(p) {
        p.done = Array.isArray(p.done) ? p.done : [];
      });

      if (!b.cover) {
        b.cover = {
          enabled: false,
          done: []
        };
      }

      if (!Array.isArray(b.cover.done)) {
        b.cover.done = [];
      }
    });

  } catch (error) {
    alert("保存データの読み込みに失敗しました。");
  }
}


// ======================================
// データ保存
// ======================================

function persist() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        books: books,
        stages: stages,
        settings: settings
      })
    );

  } catch (error) {
    alert("データを保存できませんでした。");
  }

  render();
}


// ======================================
// 画面切り替え
// ======================================

function show(id) {
  document.querySelectorAll(".page").forEach(function(page) {
    page.classList.remove("active");
  });

  const target = document.getElementById(id);

  if (target) {
    target.classList.add("active");
  }

  render();

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}


// ======================================
// 文字の安全な表示
// ======================================

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, function(c) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c];
  });
}


// ======================================
// 作品登録
// ======================================

function newBook() {
  currentId = null;

  document.getElementById("form").reset();

  document.getElementById("bookId").value = "";
  document.getElementById("modalTitle").textContent = "作品登録";

  document.getElementById("pageCount").value = 24;
  document.getElementById("quantity").value = 1;
  document.getElementById("priority").value = "中";
  document.getElementById("hasCover").checked = true;

  togglePages();

  document.getElementById("modal").style.display = "block";
}


function closeModal() {
  document.getElementById("modal").style.display = "none";
}


function togglePages() {
  const genre = document.getElementById("genre").value;

  const isGoods = genre === "グッズ";
  const showPages = !isGoods;

  document.getElementById("pageField").classList.toggle(
    "hidden",
    !showPages
  );

  document.getElementById("coverField").classList.toggle(
    "hidden",
    !showPages
  );

  document.getElementById("quantityField").classList.toggle(
    "hidden",
    !isGoods
  );
}


// ======================================
// 作品保存
// ======================================

document.getElementById("form").addEventListener(
  "submit",
  function(e) {
    e.preventDefault();

    const id = document.getElementById("bookId").value;
    const genre = document.getElementById("genre").value;

    const pageCount = Number(
      document.getElementById("pageCount").value
    );

    const quantity = Number(
      document.getElementById("quantity").value
    );

    if (
      genre !== "グッズ" &&
      (!Number.isInteger(pageCount) || pageCount < 1)
    ) {
      alert("ページ数を正しく入力してください。");
      return;
    }

    if (
      genre === "グッズ" &&
      (!Number.isInteger(quantity) || quantity < 1)
    ) {
      alert("制作数量を正しく入力してください。");
      return;
    }

    const existing = books.find(function(b) {
      return b.id === id;
    });

    const book = {
      id: id || String(Date.now()),

      name: document.getElementById("bookName").value.trim(),

      genre: genre,

      pageCount: genre === "グッズ" ? 0 : pageCount,

      quantity: genre === "グッズ" ? quantity : 0,

      priority: document.getElementById("priority").value,

      event: document.getElementById("eventName").value.trim(),

      deadline: document.getElementById("deadline").value,

      printerName: document.getElementById("printerName").value.trim(),

      printDeadline: document.getElementById("printDeadline").value,

      printerUrl: document.getElementById("printerUrl").value.trim(),

      printerMemo: document.getElementById("printerMemo").value.trim(),

      memo: document.getElementById("memo").value.trim(),

      stages: existing
        ? [...existing.stages]
        : [...stages],

      pages: existing
        ? existing.pages.slice(0, genre === "グッズ" ? 0 : pageCount)
        : [],

      cover: {
        enabled: genre !== "グッズ" &&
          document.getElementById("hasCover").checked,

        done: existing && existing.cover
          ? [...existing.cover.done]
          : []
      },

      archived: existing ? !!existing.archived : false
    };

    if (genre !== "グッズ") {
      while (book.pages.length < pageCount) {
        book.pages.push({ done: [] });
      }
    }

    if (existing) {
      books = books.map(function(b) {
        return b.id === id ? book : b;
      });
    } else {
      books.push(book);
    }

    closeModal();
    persist();
  }
);


// ======================================
// 作品編集
// ======================================

function editBook(id) {
  const b = books.find(function(x) {
    return x.id === id;
  });

  if (!b) return;

  document.getElementById("bookId").value = b.id;
  document.getElementById("bookName").value = b.name;
  document.getElementById("genre").value = b.genre;
  document.getElementById("pageCount").value = b.pageCount || 1;
  document.getElementById("quantity").value = b.quantity || 1;
  document.getElementById("priority").value = b.priority || "中";
  document.getElementById("eventName").value = b.event || "";
  document.getElementById("deadline").value = b.deadline || "";
  document.getElementById("printerName").value = b.printerName || "";
  document.getElementById("printDeadline").value = b.printDeadline || "";
  document.getElementById("printerUrl").value = b.printerUrl || "";
  document.getElementById("printerMemo").value = b.printerMemo || "";
  document.getElementById("memo").value = b.memo || "";

  document.getElementById("hasCover").checked =
    !!(b.cover && b.cover.enabled);

  document.getElementById("modalTitle").textContent = "作品編集";

  togglePages();

  document.getElementById("modal").style.display = "block";
}


// ======================================
// 作品削除
// ======================================

function deleteBook(id) {
  const b = books.find(function(x) {
    return x.id === id;
  });

  if (!b) return;

  if (!confirm("「" + b.name + "」を削除しますか？")) {
    return;
  }

  books = books.filter(function(x) {
    return x.id !== id;
  });

  persist();
}


// ======================================
// 優先度表示
// ======================================

function priorityLabel(value) {
  const classes = {
    "高": "priority-high",
    "中": "priority-medium",
    "低": "priority-low"
  };

  return `
    <span class="priority ${classes[value] || "priority-medium"}">
      優先度：${esc(value || "中")}
    </span>
  `;
}


// ======================================
// 進捗率
// ======================================

function completion(b) {
  if (b.genre === "グッズ") {
    return 0;
  }

  let total = 0;
  let done = 0;

  b.pages.forEach(function(p) {
    total += b.stages.length;

    done += (p.done || []).filter(function(s) {
      return b.stages.includes(s);
    }).length;
  });

  if (b.cover && b.cover.enabled) {
    total += b.stages.length;

    done += b.cover.done.filter(function(s) {
      return b.stages.includes(s);
    }).length;
  }

  return total ? Math.round(done / total * 100) : 0;
}


// ======================================
// 作品カード
// ======================================

function card(b) {
  const percent = completion(b);

  const pageText = b.genre === "グッズ"
    ? "数量 " + b.quantity
    : "本文 " + b.pageCount + "ページ";

  const printer = b.printerName
    ? `<p class="muted">印刷所：${esc(b.printerName)}</p>`
    : "";

  return `
    <div class="work-card">
      <div class="section-heading">
        <h3>${esc(b.name)}</h3>
        ${priorityLabel(b.priority)}
      </div>

      <p class="muted">
        ${esc(b.genre)} ・ ${pageText}
      </p>

      <div class="progress-track">
        <div class="progress-fill" style="width:${percent
