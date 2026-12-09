"use strict";

// ======================================
// Atelier Note
// 基本データ
// ======================================

const STORAGE_KEY = "_v2";
const PRINTER_STORAGE_KEY = "atelierNote_printers";

const defaultStages = ["ネーム", "下書き", "ペン入れ", "着色"];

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
let archiveNewBook = false;
let currentCategory = "";
let printerFormInline = false;

let calendarDate = new Date();
calendarDate.setDate(1);

// ======================================
// 旧工程名「トーン」を「着色」に移行（既存の進捗は保持）
function migrateToneStage() {
  function renameList(list) {
    if (!Array.isArray(list)) return [];
    return Array.from(new Set(list.map(function (name) {
      return name === "トーン" ? "着色" : name;
    })));
  }
  stages = renameList(stages);
  books.forEach(function (book) {
    book.stages = renameList(book.stages);
    (book.pages || []).forEach(function (page) {
      page.done = renameList(page.done);
    });
    if (book.cover) book.cover.done = renameList(book.cover.done);
  });
}

function coverStagesFor(book) {
  const source = Array.isArray(book.stages) && book.stages.length ? book.stages : stages;
  return source.filter(function (stage) {
    return stage !== "ネーム" && stage !== "プロット";
  });
}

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

    books.forEach(function (b) {
      b.pages = Array.isArray(b.pages) ? b.pages : [];
      b.stages = Array.isArray(b.stages) ? b.stages : [...stages];
      b.archived = !!b.archived;
      b.priority = b.priority || "中";

      b.pages.forEach(function (p) {
        p.done = Array.isArray(p.done) ? p.done : [];
      });

      if (!b.cover) {
        b.cover = { enabled: false, done: [] };
      }

      b.cover.done = Array.isArray(b.cover.done)
        ? b.cover.done
        : [];

      // 古いデータとの互換性
      b.printerRecordId = b.printerRecordId || "";
      b.printDeadline = b.printDeadline || "";
    });

    migrateToneStage();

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
// 印刷所データ読み込み
// ======================================

function loadPrinterRecords() {
  try {
    const raw = localStorage.getItem(PRINTER_STORAGE_KEY);
    const data = raw ? JSON.parse(raw) : [];

    printerRecords = Array.isArray(data) ? data : [];

    // 以前の作品登録欄に保存されていた
    // 印刷所情報も可能な限り引き継ぐ
    let migrated = false;

    books.forEach(function (book) {
      if (!book.printerName || book.printerRecordId) return;

      let record = printerRecords.find(function (item) {
        return item.shop === book.printerName &&
          item.website === (book.printerUrl || "");
      });

      if (!record) {
        record = {
          id: "printer_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
          shop: book.printerName,
          website: book.printerUrl || "",
          memo: book.printerMemo || "",
          plan: "",
          size: "",
          coverPaper: "",
          coverFinish: "",
          bodyPaper: "",
          flyleaf: "",
          flyleafPosition: "",
          frontispiece: "",
          printPages: "",
          foil: "",
          foilPosition: "",
          otherFinish: "",
          printPrice: "",
          optionPrice: "",
          shippingPrice: "",
          totalPrice: ""
        };

        printerRecords.push(record);
      }

      book.printerRecordId = record.id;
      migrated = true;
    });

    if (migrated) {
      savePrinterRecords();
      persist();
    }

  } catch (error) {
    printerRecords = [];
  }
}

// ======================================
// 画面切り替え
// ======================================
function showCategory(category) {
  currentCategory = category;

  const nav = document.getElementById("mainNav");

  document.querySelectorAll("[data-nav-category]").forEach(function (item) {
    item.style.display =
      item.dataset.navCategory === category ? "" : "none";
  });

  nav.style.display = "flex";

  if (category === "progress") {
    show("home");
  } else if (category === "history") {
    show("archive");
  }
}

function backToCategories() {
  currentCategory = "";

  document.querySelectorAll(".page").forEach(function (page) {
    page.classList.remove("active");
  });

  document.getElementById("categoryPage").classList.add("active");
  document.getElementById("mainNav").style.display = "none";

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function show(id) {
  const historyPages = ["archive"];
  const progressPages = [
    "home",
    "works",
    "schedule",
    "settings",
    "calendarPage"
  ];

  if (
    historyPages.includes(id) &&
    currentCategory !== "history"
  ) {
    return;
  }

  if (
    progressPages.includes(id) &&
    currentCategory !== "progress"
  ) {
    return;
  }

  if (
    id === "printerPage" &&
    currentCategory !== "history" &&
    currentCategory !== "progress"
  ) {
    return;
  }

  document.querySelectorAll(".page").forEach(function (page) {
    page.classList.remove("active");
  });

  const target = document.getElementById(id);

  if (!target) {
    console.error("画面が見つかりません:", id);
    return;
  }

  target.classList.add("active");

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
  return String(value ?? "").replace(/[&<>"']/g, function (c) {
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
  archiveNewBook = false;

  document.getElementById("form").reset();
  document.getElementById("bookId").value = "";
  document.getElementById("modalTitle").textContent = "作品登録";

  document.getElementById("pageCount").value = 24;
  document.getElementById("quantity").value = 1;
  document.getElementById("priority").value = "中";
  document.getElementById("hasCover").checked = true;

  togglePages();
  renderBookPrinterSelect("");

  document.getElementById("modal").style.display = "block";
}

// ======================================
// 完成作品の新規登録
// ======================================

function newArchivedBook() {
  newBook();

  archiveNewBook = true;

  document.getElementById("modalTitle").textContent =
    "完成作品を登録";
}

function restorePrinterFormHome() {
  const area = document.getElementById("printerFormArea");
  const home = document.getElementById("printerFormHome");
  const button = document.getElementById("printerFormToggle");
  if (area && home && area.parentElement !== home) home.appendChild(area);
  if (button) button.style.display = "";
  printerFormInline = false;
}

function closeModal() {
  document.getElementById("modal").style.display = "none";
  restorePrinterFormHome();
  archiveNewBook = false;
}

// ======================================
// ジャンルによる入力欄切り替え
// ======================================

function togglePages() {
  const genre = document.getElementById("genre").value;
  const isGoods = genre === "グッズ";

  document.getElementById("pageField")
    .classList.toggle("hidden", isGoods);

  document.getElementById("coverField")
    .classList.toggle("hidden", isGoods);

  document.getElementById("quantityField")
    .classList.toggle("hidden", !isGoods);
}

// ======================================
// 印刷所選択欄
// ======================================

function renderBookPrinterSelect(selectedId) {
  const container = document.getElementById("bookPrinterArea");
  if (!container) return;

  let selectArea = document.getElementById("bookPrinterSelectArea");
  if (!selectArea) {
    selectArea = document.createElement("div");
    selectArea.id = "bookPrinterSelectArea";
    container.insertBefore(selectArea, container.firstChild);
  }

  selectArea.innerHTML = `
    <div class="card">
      <h3>印刷所・製本情報</h3>
      <label>登録済みの印刷所</label>
      <select id="bookPrinterSelect">
        <option value="">未設定</option>
        ${printerRecords.map(function (record) {
          return `<option value="${esc(record.id)}" ${record.id === selectedId ? "selected" : ""}>${esc(record.shop)}</option>`;
        }).join("")}
      </select>
      <button type="button" class="gray" onclick="openPrinterRegistration()">
        ＋ 印刷所・製本情報を登録する
      </button>
    </div>
  `;
}


// ======================================
// 作品保存
// ======================================

document.getElementById("form").addEventListener("submit", function (e) {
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

  const existing = books.find(function (b) {
    return b.id === id;
  });

  const printerSelect = document.getElementById("bookPrinterSelect");

  const selectedPrinterId = printerSelect
    ? printerSelect.value
    : "";

  const book = {
    id: id || String(Date.now()),

    name: document.getElementById("bookName").value.trim(),
    genre: genre,

    pageCount: genre === "グッズ" ? 0 : pageCount,
    quantity: genre === "グッズ" ? quantity : 0,

    priority: document.getElementById("priority").value,
    event: document.getElementById("eventName").value.trim(),
    deadline: document.getElementById("deadline").value,

    printDeadline: document.getElementById("printDeadline").value,

    printerRecordId: selectedPrinterId,

    memo: document.getElementById("memo").value.trim(),

    stages: existing
      ? [...existing.stages]
      : [...stages],

    pages: existing
      ? existing.pages.slice(0, genre === "グッズ" ? 0 : pageCount)
      : [],

    cover: {
      enabled:
        genre !== "グッズ" &&
        document.getElementById("hasCover").checked,

      done: existing && existing.cover
        ? [...existing.cover.done]
        : []
    },

    archived: existing
      ? !!existing.archived
      : archiveNewBook
  };

  if (genre !== "グッズ") {
    while (book.pages.length < pageCount) {
      book.pages.push({ done: [] });
    }
  }

  if (existing) {
    books = books.map(function (b) {
      return b.id === id ? book : b;
    });
  } else {
    books.push(book);
  }

archiveNewBook = false;

closeModal();

persist();

currentCategory = book.archived ? "history" : "progress";

if (book.archived) {
  show("archive");
} else {
  show("home");
  renderWorks();
  }
});

// ======================================
// 作品編集
// ======================================

function editBook(id) {
  const b = books.find(function (x) {
    return x.id === id;
  });

  if (!b) return;

  currentId = id;
  archiveNewBook = false;

  document.getElementById("bookId").value = b.id;
  document.getElementById("bookName").value = b.name;
  document.getElementById("genre").value = b.genre;
  document.getElementById("pageCount").value = b.pageCount || 1;
  document.getElementById("quantity").value = b.quantity || 1;
  document.getElementById("priority").value = b.priority || "中";
  document.getElementById("eventName").value = b.event || "";
  document.getElementById("deadline").value = b.deadline || "";
  document.getElementById("printDeadline").value = b.printDeadline || "";
  document.getElementById("memo").value = b.memo || "";

  document.getElementById("hasCover").checked =
    !!(b.cover && b.cover.enabled);

  document.getElementById("modalTitle").textContent = "作品編集";

  togglePages();
  renderBookPrinterSelect(b.printerRecordId || "");

  document.getElementById("modal").style.display = "block";
}

// ======================================
// 作品削除
// ======================================

function deleteBook(id) {
  const b = books.find(function (x) {
    return x.id === id;
  });

  if (!b) return;

  if (!confirm("「" + b.name + "」を削除しますか？")) {
    return;
  }

  books = books.filter(function (x) {
    return x.id !== id;
  });

  persist();
}



// ======================================
// 作品カード
// ======================================

function card(b) {
  const percent = completion(b);

  const pageText =
    b.genre === "グッズ"
      ? "数量 " + b.quantity
      : "本文 " + b.pageCount + "ページ";

  const printer = b.printerRecordId
    ? printerRecords.find(function (p) {
        return p.id === b.printerRecordId;
      })
    : null;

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
        <div class="progress-fill"
          style="width:${percent}%">
        </div>
      </div>

      <p class="muted">
        進捗 ${percent}%
        ${b.deadline
          ? " ・ イベント日 " + esc(b.deadline)
          : ""}
        ${b.printDeadline
          ? " ・ 入稿締切 " + esc(b.printDeadline)
          : ""}
      </p>

      ${printer
        ? `<p class="muted">印刷所：${esc(printer.shop)}</p>`
        : ""}

      ${b.memo
        ? `<p class="muted">${esc(b.memo)}</p>`
        : ""}

      <div class="work-actions">
        <button onclick="openDetail('${b.id}')">
          進捗入力
        </button>

        <button class="gray"
          onclick="editBook('${b.id}')">
          編集
        </button>

        <button class="gray"
          onclick="requestArchive('${b.id}')">
          完成・保管
        </button>

        <button class="red"
          onclick="deleteBook('${b.id}')">
          削除
        </button>
      </div>
    </div>
  `;
}

// ======================================
// 進捗表示・入力
// ======================================

function completion(book) {
  if (!book || book.genre === "グッズ") return 0;
  const bookStages = Array.isArray(book.stages) && book.stages.length ? book.stages : stages;
  const stageCount = Math.max(1, bookStages.length);
  let total = 0;
  let done = 0;
  (book.pages || []).forEach(function (page) {
    total += stageCount;
    done += (page.done || []).filter(function (stage) { return bookStages.includes(stage); }).length;
  });
  if (book.cover && book.cover.enabled) {
    const coverStages = coverStagesFor(book);
    total += coverStages.length;
    done += (book.cover.done || []).filter(function (stage) {
      return coverStages.includes(stage);
    }).length;
  }
  return total ? Math.round(done / total * 100) : 0;
}

function priorityLabel(priority) {
  return `<span class="priority-label">${esc(priority || "中")}</span>`;
}

function openDetail(id) {
  const book = books.find(function (item) { return item.id === id; });
  if (!book) return;
  currentId = id;
  document.getElementById("detailTitle").textContent = book.name + " の進捗入力";
  const container = document.getElementById("detailContent");

  if (book.genre === "グッズ") {
    container.innerHTML = '<p class="muted">グッズは制作数量で管理するため、ページごとの進捗入力はありません。</p>';
  } else {
    const bookStages = Array.isArray(book.stages) && book.stages.length ? book.stages : stages;
    const coverStages = coverStagesFor(book);

    function makeChecks(doneList, pageIndex, isCover, stageList) {
      return stageList.map(function (stage) {
        const checked = (doneList || []).includes(stage);
        const stageArgument = JSON.stringify(stage).replace(/"/g, "&quot;");
        return `<label class="check-label"><input type="checkbox" ${checked ? "checked" : ""} onchange="toggleProgress('${esc(book.id)}', ${pageIndex}, ${stageArgument}, ${isCover})"> ${esc(stage)}</label>`;
      }).join("");
    }

    let html = `
      <div class="card" id="bulkProgressTools">
        <h3>一括進捗入力</h3>
        <p class="muted">本文ページの範囲を指定して、工程をまとめて完了・解除できます。</p>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <label>開始 <input id="bulkPageFrom" type="number" min="1" max="${book.pages.length}" value="1" style="width:76px"></label>
          <label>終了 <input id="bulkPageTo" type="number" min="1" max="${book.pages.length}" value="${book.pages.length}" style="width:76px"></label>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px;">
          <select id="bulkStageSelect" style="flex:1;min-width:130px">
            <option value="__all__">すべての工程</option>
            ${bookStages.map(function (stage) {
              return `<option value="${esc(stage)}">${esc(stage)}</option>`;
            }).join("")}
          </select>
          <button type="button" onclick="applyBulkProgress('${esc(book.id)}', true)">完了にする</button>
          <button type="button" class="gray" onclick="applyBulkProgress('${esc(book.id)}', false)">解除する</button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
          <button type="button" class="gray" onclick="applyStageToAllPages('${esc(book.id)}', true)">選択中の工程を全ページ完了</button>
          <button type="button" class="gray" onclick="applyStageToAllPages('${esc(book.id)}', false)">選択中の工程を全ページ解除</button>
        </div>
      </div>
    `;

    if (book.cover && book.cover.enabled) {
      html += `<div class="card"><h3>表紙・裏表紙</h3><p class="muted">ネーム・プロットを除く工程を管理します。</p>${makeChecks(book.cover.done, -1, true, coverStages)}</div>`;
    }
    (book.pages || []).forEach(function (page, index) {
      html += `<div class="card"><h3>本文 ${index + 1}ページ</h3>${makeChecks(page.done, index, false, bookStages)}</div>`;
    });
    container.innerHTML = html || '<p class="muted">進捗を入力できるページがありません。</p>';
  }

  document.getElementById("detailModal").style.display = "block";
  makeDetailHeaderSticky();
}

function applyBulkProgress(id, markDone) {
  const book = books.find(function (item) { return item.id === id; });
  if (!book || book.genre === "グッズ") return;

  const fromInput = document.getElementById("bulkPageFrom");
  const toInput = document.getElementById("bulkPageTo");
  const stageSelect = document.getElementById("bulkStageSelect");
  if (!fromInput || !toInput || !stageSelect) return;

  const from = Number(fromInput.value);
  const to = Number(toInput.value);
  const pageCount = (book.pages || []).length;
  if (!Number.isInteger(from) || !Number.isInteger(to) ||
      from < 1 || to < from || to > pageCount) {
    alert("ページ範囲を正しく入力してください。");
    return;
  }

  const selectedStage = stageSelect.value;
  const targets = selectedStage === "__all__"
    ? (Array.isArray(book.stages) && book.stages.length ? book.stages : stages)
    : [selectedStage];

  for (let i = from - 1; i < to; i++) {
    if (!Array.isArray(book.pages[i].done)) book.pages[i].done = [];
    targets.forEach(function (stage) {
      const has = book.pages[i].done.includes(stage);
      if (markDone && !has) book.pages[i].done.push(stage);
      if (!markDone && has) {
        book.pages[i].done = book.pages[i].done.filter(function (item) { return item !== stage; });
      }
    });
  }
  persist();
  openDetail(id);
}

function applyStageToAllPages(id, markDone) {
  const book = books.find(function (item) { return item.id === id; });
  const select = document.getElementById("bulkStageSelect");
  if (!book || !select) return;
  if (select.value === "__all__") {
    alert("工程ごとの一括操作では、工程を1つ選択してください。");
    return;
  }
  const stage = select.value;
  (book.pages || []).forEach(function (page) {
    if (!Array.isArray(page.done)) page.done = [];
    const has = page.done.includes(stage);
    if (markDone && !has) page.done.push(stage);
    if (!markDone && has) page.done = page.done.filter(function (item) { return item !== stage; });
  });
  persist();
  openDetail(id);
}

function makeDetailHeaderSticky() {
  const modal = document.getElementById("detailModal");
  const box = modal && modal.querySelector(".modal-box");
  const heading = box && box.querySelector(".section-heading");
  if (!box || !heading) return;
  box.style.maxHeight = "90vh";
  box.style.overflowY = "auto";
  heading.style.position = "sticky";
  heading.style.top = "0";
  heading.style.zIndex = "20";
  heading.style.background = "var(--theme-light, #edf2f8)";
  heading.style.padding = "10px 0";
  heading.style.marginTop = "0";
}
function toggleProgress(id, pageIndex, stage, isCover) {
  const book = books.find(function (item) { return item.id === id; });
  if (!book) return;
  let target;
  if (isCover) {
    if (!book.cover) book.cover = { enabled: true, done: [] };
    if (!Array.isArray(book.cover.done)) book.cover.done = [];
    target = book.cover.done;
  } else {
    if (!book.pages || !book.pages[pageIndex]) return;
    if (!Array.isArray(book.pages[pageIndex].done)) book.pages[pageIndex].done = [];
    target = book.pages[pageIndex].done;
  }
  if (target.includes(stage)) target.splice(target.indexOf(stage), 1);
  else target.push(stage);
  persist();
  openDetail(id);
}

function closeDetail() {
  document.getElementById("detailModal").style.display = "none";
  currentId = null;
}

function requestArchive(id) {
  if (!books.some(function (book) { return book.id === id; })) return;
  archiveTargetId = id;
  document.getElementById("archiveModal").style.display = "block";
}

function confirmArchive() {
  const book = books.find(function (item) { return item.id === archiveTargetId; });
  if (!book) { closeArchive(); return; }
  book.archived = true;
  archiveTargetId = null;
  closeArchive();
  persist();
  show("archive");
}

function closeArchive() {
  document.getElementById("archiveModal").style.display = "none";
  archiveTargetId = null;
}

function restoreBook(id) {
  const book = books.find(function (item) { return item.id === id; });
  if (!book) return;
  book.archived = false;
  persist();
  renderArchive();
  renderWorks();
  render();
}

// ======================================
// 作品一覧の並び替えUI
function ensureWorksSortControl() {
  const list = document.getElementById("worksList");
  if (!list || document.getElementById("worksSort")) return;

  const wrapper = document.createElement("div");
  wrapper.id = "worksSortControl";
  wrapper.style.display = "flex";
  wrapper.style.alignItems = "center";
  wrapper.style.gap = "8px";
  wrapper.style.margin = "8px 0";

  const label = document.createElement("span");
  label.textContent = "並び替え";
  label.style.whiteSpace = "nowrap";

  const select = document.createElement("select");
  select.id = "worksSort";
  select.setAttribute("aria-label", "作品一覧の並び順");
  select.innerHTML = `
    <option value="newest">登録が新しい順</option>
    <option value="oldest">登録が古い順</option>
    <option value="priorityHigh">優先度が高い順</option>
    <option value="priorityLow">優先度が低い順</option>
  `;
  select.addEventListener("change", renderWorks);

  wrapper.appendChild(label);
  wrapper.appendChild(select);
  list.parentNode.insertBefore(wrapper, list);
}

function registrationTime(book, index) {
  const idText = String(book.id || "");
  if (/^\d{12,}$/.test(idText)) return Number(idText);
  if (book.createdAt) {
    const time = new Date(book.createdAt).getTime();
    if (Number.isFinite(time)) return time;
  }
  return index;
}

// 作品一覧
// ======================================

function renderWorks() {
  const query = (
    document.getElementById("search")?.value || ""
  ).toLowerCase();

  const genre =
    document.getElementById("genreFilter")?.value || "";

  const priority =
    document.getElementById("priorityFilter")?.value || "";

  const active = books.filter(function (b) {
    return !b.archived;
  });

  const filtered = active.filter(function (b) {
    return (
      b.name.toLowerCase().includes(query) &&
      (!genre || b.genre === genre) &&
      (!priority || b.priority === priority)
    );
  });

  ensureWorksFilterLabel();
  ensureWorksSortControl();
  const sortMode = document.getElementById("worksSort")?.value || "newest";
  const indexed = filtered.map(function (book) {
    return { book: book, originalIndex: books.indexOf(book) };
  });

  if (sortMode === "priorityHigh" || sortMode === "priorityLow") {
    const rank = { "高": 0, "中": 1, "低": 2 };
    indexed.sort(function (a, b) {
      const aRank = rank[a.book.priority || "中"] ?? 1;
      const bRank = rank[b.book.priority || "中"] ?? 1;
      const diff = sortMode === "priorityHigh"
        ? aRank - bRank
        : bRank - aRank;
      return diff || a.originalIndex - b.originalIndex;
    });
  } else {
    indexed.sort(function (a, b) {
      const ta = registrationTime(a.book, a.originalIndex);
      const tb = registrationTime(b.book, b.originalIndex);
      return sortMode === "oldest" ? ta - tb : tb - ta;
    });
  }

  document.getElementById("worksList").innerHTML =
    indexed.length
      ? indexed.map(function (item) { return card(item.book); }).join("")
      : '<p class="muted">作品がありません。</p>';
}

// ======================================
// 完成作品一覧
// ======================================

function renderArchive() {
  const archived = books.filter(function (b) {
    return b.archived;
  });

  document.getElementById("archiveList").innerHTML =
    archived.length
      ? archived.map(function (b) {
          return `
            <div class="work-card">
              <span class="archive-label">完成作品</span>

              <h3>${esc(b.name)}</h3>

              <p class="muted">${esc(b.genre)}</p>

              <div class="work-actions">
                <button onclick="restoreBook('${b.id}')">
                  制作中に戻す
                </button>

                <button class="gray"
                  onclick="editBook('${b.id}')">
                  編集
                </button>
              </div>
            </div>
          `;
        }).join("")
      : '<p class="muted">完成作品はまだありません。</p>';
}

// ======================================
// 締切・作業ペース計算
// ======================================


function calculate(b) {
  let remaining = 0;

  if (b.genre === "グッズ") {
    remaining = b.quantity || 0;
  } else {
    b.pages.forEach(function (page) {
      const done = (page.done || []).filter(function (s) {
        return b.stages.includes(s);
      }).length;

      remaining +=
        1 - done / Math.max(1, b.stages.length);
    });

    if (b.cover && b.cover.enabled) {
      const coverStages = coverStagesFor(b);
      const done = (b.cover.done || []).filter(function (s) {
        return coverStages.includes(s);
      }).length;
      if (coverStages.length) remaining += 1 - done / coverStages.length;
    }
  }

  const remainingHours =
    remaining * settings.hoursPerPage;

  // 進捗計算には入稿締切日を使用
  if (!b.printDeadline) {
    return {
      remaining,
      remainingHours,
      available: 0,
      days: 0,
      workDays: 0,
      requiredPages: 0,
      status: "入稿締切日を設定してください"
    };
  }

  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const end = new Date(b.printDeadline + "T00:00:00");

  let available = 0;
  let workDays = 0;

  for (
    let d = new Date(now);
    d < end;
    d.setDate(d.getDate() + 1)
  ) {
    const key = dateKey(d);

    if (settings.offDates.includes(key)) continue;
    if (settings.restDays.includes(d.getDay())) continue;

    const weekend =
      d.getDay() === 0 || d.getDay() === 6;

    const hours = weekend
      ? Number(settings.holidayHours)
      : Number(settings.weekdayHours);

    if (hours <= 0) continue;

    available += hours;
    workDays++;
  }

  const days = Math.max(
    0,
    Math.ceil((end - now) / 86400000)
  );

  const requiredPages =
    workDays > 0 ? remaining / workDays : 0;

  const status =
    remainingHours <= available
      ? "予定ペースで間に合う見込みです"
      : "現在の作業時間では厳しい可能性があります";

  return {
    remaining,
    remainingHours,
    available,
    days,
    workDays,
    requiredPages,
    status
  };
}


// ======================================
// 日付処理
// ======================================

function dateKey(date) {
  const y = date.getFullYear();

  const m = String(date.getMonth() + 1)
    .padStart(2, "0");

  const d = String(date.getDate())
    .padStart(2, "0");

  return `${y}-${m}-${d}`;
}

// ======================================
// 締切一覧
// ======================================

function renderSchedule() {
  const list =
    document.getElementById("scheduleList");

 
  const targets = books
    .filter(function (b) {
      return !b.archived && b.printDeadline;
    })
    .sort(function (a, b) {
      return a.printDeadline.localeCompare(b.printDeadline);
    });


  if (!targets.length) {
    list.innerHTML =
      '<p class="muted">締切はまだ登録されていません。</p>';

    return;
  }

  list.innerHTML = targets.map(function (b) {
    const result = calculate(b);

    const daily =
      result.requiredPages > 0
        ? result.requiredPages.toFixed(1)
        : "0";

    const isLate =
      result.status !== "予定ペースで間に合う見込みです";

    return `
      <div class="deadline-card">

        <h3>${esc(b.name)}</h3>

  
        <p class="muted">
          入稿締切日：${esc(b.printDeadline)}
        </p>


        <div class="deadline-days">
          ${result.days}日
        </div>

        <p class="muted">締切までの残り日数</p>

        <div class="deadline-grid">

          <div class="deadline-item">
            <small>残り作業量</small>
            <strong>
              ${result.remaining.toFixed(1)}ページ相当
            </strong>
          </div>

          <div class="deadline-item">
            <small>必要な作業時間</small>
            <strong>
              ${result.remainingHours.toFixed(1)}時間
            </strong>
          </div>

          <div class="deadline-item">
            <small>作業可能日数</small>
            <strong>${result.workDays || 0}日</strong>
          </div>

          <div class="deadline-item">
            <small>1日あたりの目標</small>
            <strong>${daily}ページ相当</strong>
          </div>

        </div>

        <div class="deadline-status ${
          isLate ? "warning" : "success"
        }">
          ${esc(result.status)}
        </div>

        <p class="muted">
          作業可能時間：約${result.available.toFixed(1)}時間
        </p>

        <button onclick="openDetail('${b.id}')">
          進捗を入力
        </button>

      </div>
    `;
  }).join("");
}


// ======================================
// カレンダー
// ======================================

function changeMonth(amount) {
  calendarDate.setMonth(calendarDate.getMonth() + amount);
  renderCalendar();
}

function renderCalendar() {
  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();

  const firstDay = new Date(year, month, 1).getDay();
  const lastDate = new Date(year, month + 1, 0).getDate();

  document.getElementById("monthTitle").textContent =
    year + "年 " + (month + 1) + "月";

  let html = "";

  for (let i = 0; i < firstDay; i++) {
    html += '<div class="day blank"></div>';
  }

  const today = dateKey(new Date());

  for (let day = 1; day <= lastDate; day++) {
    const date = new Date(year, month, day);
    const key = dateKey(date);

    const isOff = settings.offDates.includes(key);
    const isToday = key === today;
    const isPast = key < today;

    let classes = "day";

    if (isOff) classes += " off";
    if (isToday) classes += " today";
    if (isPast) classes += " past";

    html += `
      <button
        type="button"
        class="${classes}"
        onclick="toggleOffDate('${key}')"
        title="${isOff ? "作業不可日" : "作業可能日"}"
      >
        ${day}
        ${isOff ? "×" : ""}
      </button>
    `;
  }

  document.getElementById("calendar").innerHTML = html;

  const sortedDates = [...settings.offDates].sort();

  document.getElementById("offDates").innerHTML =
    sortedDates.length
      ? sortedDates.map(function (date) {
          return `
            <div class="section-heading">
              <span>${esc(date)}</span>

              <button type="button" class="gray"
                onclick="toggleOffDate('${date}')">
                解除
              </button>
            </div>
          `;
        }).join("")
      : '<p class="muted">作業不可日は登録されていません。</p>';
}

// ======================================
// 作業不可日の登録・解除
// ======================================

function toggleOffDate(key) {
  if (settings.offDates.includes(key)) {
    settings.offDates = settings.offDates.filter(function (d) {
      return d !== key;
    });
  } else {
    settings.offDates.push(key);
  }

  persist();
}

// ======================================
// 設定画面の作業不可日ボタン
// ======================================

function renderOffDateSettings() {
  const container = document.getElementById("offDateSettings");

  if (!container) return;

  container.innerHTML = `
    <div class="card">
      <h3>個別の作業不可日</h3>

      <p class="muted">
        イベントや予定などで作業できない日を設定できます。
      </p>

      <button type="button"
        onclick="openOffDateCalendar()">
        作業できない日を設定する
      </button>

      <p class="muted">
        登録済み：${settings.offDates.length}日
      </p>
    </div>
  `;
}

function openOffDateCalendar() {
  show("calendarPage");
}

// ======================================
// テーマカラー
// ======================================

function applyTheme(name) {
  const theme = themes.find(function (t) {
    return t.name === name;
  });

  if (!theme) return;

  settings.theme = name;

  document.documentElement.style.setProperty(
    "--theme",
    theme.color
  );

  document.documentElement.style.setProperty(
    "--theme-light",
    theme.light
  );

  document.documentElement.style.setProperty(
    "--theme-dark",
    theme.dark
  );

  renderThemeList();
  persist();
}

function renderThemeList() {
  const container = document.getElementById("themeList");

  if (!container) return;

  container.innerHTML = themes.map(function (theme) {
    const selected = settings.theme === theme.name;

    return `
      <button
        type="button"
        class="theme-option ${selected ? "selected" : ""}"
        onclick="applyTheme('${theme.name}')"
      >
        <div class="theme-swatch"
          style="background:${theme.color}">
        </div>

        ${theme.name}
        ${selected ? " ✓" : ""}
      </button>
    `;
  }).join("");
}

// ======================================
// 設定画面
// ======================================

function renderSettings() {
  document.getElementById("hoursPerPage").value =
    settings.hoursPerPage;

  document.getElementById("weekdayHours").value =
    settings.weekdayHours;

  document.getElementById("holidayHours").value =
    settings.holidayHours;

  const days = [
    "日曜日",
    "月曜日",
    "火曜日",
    "水曜日",
    "木曜日",
    "金曜日",
    "土曜日"
  ];

  document.getElementById("restChecks").innerHTML =
    days.map(function (day, index) {
      return `
        <label>
          <input
            type="checkbox"
            value="${index}"
            ${settings.restDays.includes(index) ? "checked" : ""}
          >
          ${day}
        </label>
      `;
    }).join("");

  renderOffDateSettings();
  renderThemeList();

  document.getElementById("stageList").innerHTML =
    stages.map(function (stage, index) {
      return `
        <div class="section-heading" style="gap:6px;">
          <span>${esc(stage)}</span>
          <div style="display:flex;gap:4px;">
            <button type="button" class="gray" ${index === 0 ? "disabled" : ""}
              onclick="moveStage(${index}, -1)">↑</button>
            <button type="button" class="gray" ${index === stages.length - 1 ? "disabled" : ""}
              onclick="moveStage(${index}, 1)">↓</button>
            <button type="button" class="red" onclick="removeStage(${index})">削除</button>
          </div>
        </div>
      `;
    }).join("");
}

// ======================================
// 設定保存
// ======================================

function saveSettings() {
  const hoursPerPage = Number(
    document.getElementById("hoursPerPage").value
  );

  const weekdayHours = Number(
    document.getElementById("weekdayHours").value
  );

  const holidayHours = Number(
    document.getElementById("holidayHours").value
  );

  if (
    !Number.isFinite(hoursPerPage) ||
    hoursPerPage <= 0 ||
    !Number.isFinite(weekdayHours) ||
    weekdayHours < 0 ||
    !Number.isFinite(holidayHours) ||
    holidayHours < 0
  ) {
    alert("作業時間を正しく入力してください。");
    return;
  }

  settings.hoursPerPage = hoursPerPage;
  settings.weekdayHours = weekdayHours;
  settings.holidayHours = holidayHours;

  settings.restDays = Array.from(
    document.querySelectorAll("#restChecks input:checked")
  ).map(function (input) {
    return Number(input.value);
  });

  persist();

  alert("設定を保存しました。");
}

// ======================================
// 工程カスタマイズ
// ======================================

function addStage() {
  const input = document.getElementById("newStage");
  const name = input.value.trim();

  if (!name) {
    alert("工程名を入力してください。");
    return;
  }

  if (stages.includes(name)) {
    alert("同じ工程名がすでにあります。");
    return;
  }

  stages.push(name);

  books.forEach(function (b) {
    if (!b.stages.includes(name)) {
      b.stages.push(name);
    }
  });

  input.value = "";
  persist();
}

function moveStage(index, direction) {
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= stages.length) return;
  const moved = stages.splice(index, 1)[0];
  stages.splice(nextIndex, 0, moved);
  books.forEach(function (book) {
    if (!Array.isArray(book.stages)) book.stages = [...stages];
    const included = new Set(book.stages);
    const ordered = stages.filter(function (stage) { return included.has(stage); });
    const custom = book.stages.filter(function (stage) { return !stages.includes(stage); });
    book.stages = ordered.concat(custom);
  });
  persist();
}

function removeStage(index) {
  const name = stages[index];

  if (!name) return;

  if (!confirm("「" + name + "」を削除しますか？")) {
    return;
  }

  stages.splice(index, 1);

  books.forEach(function (b) {
    b.stages = b.stages.filter(function (s) {
      return s !== name;
    });

    b.pages.forEach(function (page) {
      page.done = page.done.filter(function (s) {
        return s !== name;
      });
    });

    if (b.cover) {
      b.cover.done = b.cover.done.filter(function (s) {
        return s !== name;
      });
    }
  });

  persist();
}

// ======================================
// バックアップ書き出し
// ======================================

function exportData() {
  const data = {
    books: books,
    stages: stages,
    settings: settings,
    printerRecords: printerRecords
  };

  const blob = new Blob(
    [JSON.stringify(data, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");

  a.href = url;
  a.download = "AtelierNote-backup.json";

  a.click();

  URL.revokeObjectURL(url);
}

// ======================================
// バックアップ復元
// ======================================

function importData() {
  const fileInput = document.getElementById("importFile");
  const file = fileInput.files[0];

  if (!file) {
    alert("バックアップファイルを選択してください。");
    return;
  }

  if (!confirm("現在のデータをバックアップデータで置き換えますか？")) {
    return;
  }

  const reader = new FileReader();

  reader.onload = function (event) {
    try {
      const data = JSON.parse(event.target.result);

      if (!Array.isArray(data.books)) {
        throw new Error("Invalid data");
      }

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

      if (Array.isArray(data.printerRecords)) {
        printerRecords = data.printerRecords;
      }

      books.forEach(function (b) {
        b.pages = Array.isArray(b.pages) ? b.pages : [];
        b.stages = Array.isArray(b.stages) ? b.stages : [...stages];

        b.pages.forEach(function (p) {
          p.done = Array.isArray(p.done) ? p.done : [];
        });

        if (!b.cover) {
          b.cover = { enabled: false, done: [] };
        }

        b.cover.done = Array.isArray(b.cover.done)
          ? b.cover.done
          : [];
      });

      migrateToneStage();

      savePrinterRecords();
      applyTheme(settings.theme);
      persist();

      alert("データを復元しました。");

    } catch (error) {
      alert("ファイルを読み込めませんでした。");
    }
  };

  reader.readAsText(file);
}

// ======================================
// 印刷所・製本情報管理
// ======================================

// 印刷所情報の保存
function savePrinterRecords() {
  try {
    localStorage.setItem(
      PRINTER_STORAGE_KEY,
      JSON.stringify(printerRecords)
    );

    return true;

  } catch (error) {
    alert("印刷所情報を保存できませんでした。");
    return false;
  }
}

// ======================================
// 印刷所登録フォームの開閉
// ======================================

function togglePrinterForm(force) {
  const area = document.getElementById("printerFormArea");
  const button = document.getElementById("printerFormToggle");

  if (!area) return;

  const shouldOpen = typeof force === "boolean"
    ? force
    : area.classList.contains("hidden");

  area.classList.toggle("hidden", !shouldOpen);

  if (button) {
    button.textContent = shouldOpen
      ? "登録フォームを閉じる"
      : "＋ 印刷所・製本情報を登録する";
  }

  if (shouldOpen) {
    area.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }
}



// ======================================
// 印刷所登録フォームを開く
// ======================================
function openPrinterRegistration() {
  const area = document.getElementById("printerFormArea");
  const bookArea = document.getElementById("bookPrinterArea");
  const modal = document.getElementById("modal");
  const button = document.getElementById("printerFormToggle");
  if (!area) return;

  const modalIsOpen = modal && modal.style.display === "block";
  if (modalIsOpen && bookArea) {
    printerFormInline = true;
    bookArea.appendChild(area);
    area.classList.remove("hidden");
    if (button) button.style.display = "none";
    area.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }

  restorePrinterFormHome();
  show("printerPage");
  togglePrinterForm(true);
}

function getPrinterFormData() {
  return {
    shop: document.getElementById("printerShop").value.trim(),

    website: document.getElementById("printerWebsite").value.trim(),

    plan: document.getElementById("printerPlan").value.trim(),

    size: document.getElementById("printerSize").value,

    coverPaper: document.getElementById("coverPaper").value.trim(),

    coverFinish: document.getElementById("coverFinish").value.trim(),

    bodyPaper: document.getElementById("bodyPaper").value.trim(),

    flyleaf: document.getElementById("flyleaf").value.trim(),

    flyleafPosition: document.getElementById("flyleafPosition").value,

    frontispiece: document.getElementById("frontispiece").value.trim(),

    printPages: document.getElementById("printPages").value,

    foil: document.getElementById("foil").value.trim(),

    foilPosition: document.getElementById("foilPosition").value.trim(),

    otherFinish: document.getElementById("otherFinish").value.trim(),

    printPrice: document.getElementById("printPrice").value,

    optionPrice: document.getElementById("optionPrice").value,

    shippingPrice: document.getElementById("shippingPrice").value,

    totalPrice: document.getElementById("totalPrice").value,

    memo: document.getElementById("printerMemoExtra").value.trim()
  };
}

// ======================================
// 印刷料金計算
// ======================================

function calculatePrintPrice() {
  const print =
    Number(document.getElementById("printPrice").value) || 0;

  const option =
    Number(document.getElementById("optionPrice").value) || 0;

  const shipping =
    Number(document.getElementById("shippingPrice").value) || 0;

  document.getElementById("totalPrice").value =
    print + option + shipping;
}

// ======================================
// URLの確認
// ======================================

function validPrinterUrl(value) {
  if (!value) return "";

  try {
    const url = new URL(value);

    if (
      url.protocol !== "https:" &&
      url.protocol !== "http:"
    ) {
      return "";
    }

    return url.href;

  } catch (error) {
    return "";
  }
}

// ======================================
// 印刷所サイトを開く
// ======================================

function openPrinterWebsite() {
  const value =
    document.getElementById("printerWebsite").value.trim();

  const url = validPrinterUrl(value);

  if (!url) {
    alert("有効な公式サイトURLを入力してください。");
    return;
  }

  window.open(url, "_blank", "noopener,noreferrer");
}

// ======================================
// 印刷所フォームをクリア
// ======================================

function clearPrinterForm() {
  const ids = [
    "printerShop",
    "printerWebsite",
    "printerPlan",
    "printerSize",
    "coverPaper",
    "coverFinish",
    "bodyPaper",
    "flyleaf",
    "flyleafPosition",
    "frontispiece",
    "printPages",
    "foil",
    "foilPosition",
    "otherFinish",
    "printPrice",
    "optionPrice",
    "shippingPrice",
    "totalPrice",
    "printerMemoExtra"
  ];

  ids.forEach(function (id) {
    const element = document.getElementById(id);

    if (element) {
      element.value = "";
    }
  });

  editingPrinterId = null;

  const button =
    document.getElementById("printerSaveButton");

  if (button) {
    button.textContent = "印刷所・製本情報を保存";
  }
}

// ======================================
// 印刷所情報の新規登録・更新
// ======================================

function saveOrUpdatePrinterRecord() {
  const data = getPrinterFormData();
  const savedId = editingPrinterId ||
  "printer_" + Date.now();

  if (!data.shop) {
    alert("印刷所名を入力してください。");
    return;
  }

  if (data.website && !validPrinterUrl(data.website)) {
    alert(
      "URLはhttp://またはhttps://から始まる形式で入力してください。"
    );
    return;
  }

  if (editingPrinterId) {
    printerRecords = printerRecords.map(function (record) {
      if (record.id === editingPrinterId) {
        return {
          ...record,
          ...data
        };
      }

      return record;
    });

  } else {
    printerRecords.push({
      id: savedId,
      ...data
    });
  }

  if (!savePrinterRecords()) return;

  const wasEditing = !!editingPrinterId;

clearPrinterForm();
if (printerFormInline) {
  restorePrinterFormHome();
  togglePrinterForm(false);
} else {
  togglePrinterForm(false);
}

renderPrinterRecords();
renderBookPrinterSelect(savedId);

  alert(
    wasEditing
      ? "印刷所・製本情報を更新しました。"
      : "印刷所・製本情報を登録しました。"
  );
}

// 以前の関数名との互換用
function savePrinterRecord() {
  saveOrUpdatePrinterRecord();
}

// ======================================
// 印刷所情報の編集
// ======================================

function editPrinterRecord(id) {
  const record = printerRecords.find(function (item) {
    return item.id === id;
  });

  if (!record) return;

  editingPrinterId = id;

  const fields = {
    printerShop: record.shop,
    printerWebsite: record.website,
    printerPlan: record.plan,
    printerSize: record.size,
    coverPaper: record.coverPaper,
    coverFinish: record.coverFinish,
    bodyPaper: record.bodyPaper,
    flyleaf: record.flyleaf,
    flyleafPosition: record.flyleafPosition,
    frontispiece: record.frontispiece,
    printPages: record.printPages,
    foil: record.foil,
    foilPosition: record.foilPosition,
    otherFinish: record.otherFinish,
    printPrice: record.printPrice,
    optionPrice: record.optionPrice,
    shippingPrice: record.shippingPrice,
    totalPrice: record.totalPrice,
    printerMemoExtra: record.memo
  };

  Object.keys(fields).forEach(function (id) {
    const element = document.getElementById(id);

    if (element) {
      element.value = fields[id] ?? "";
    }
  });

  document.getElementById("printerSaveButton").textContent =
    "変更を保存";

  togglePrinterForm(true);
}

// ======================================
// 印刷所情報の削除
// ======================================

function deletePrinterRecord(id) {
  const record = printerRecords.find(function (item) {
    return item.id === id;
  });

  if (!record) return;

  if (!confirm("「" + record.shop + "」の記録を削除しますか？")) {
    return;
  }

  printerRecords = printerRecords.filter(function (item) {
    return item.id !== id;
  });

  // 削除した印刷所と紐づいていた作品は未設定にする
  books.forEach(function (book) {
    if (book.printerRecordId === id) {
      book.printerRecordId = "";
    }
  });

  savePrinterRecords();

  if (editingPrinterId === id) {
    clearPrinterForm();
    togglePrinterForm(false);
  }

  persist();
  renderPrinterRecords();
}

// ======================================
// 印刷所情報一覧
// ======================================

function renderPrinterRecords() {
  const container =
    document.getElementById("printerRecordsList");

  if (!container) return;

  if (!printerRecords.length) {
    container.innerHTML =
      '<p class="muted">印刷所情報はまだ登録されていません。</p>';

    return;
  }

  container.innerHTML = printerRecords.map(function (record) {
    const price = record.totalPrice !== ""
      && record.totalPrice != null
      ? Number(record.totalPrice).toLocaleString() + "円"
      : "未入力";

    const website = validPrinterUrl(record.website);

    const linkedBooks = books.filter(function (book) {
      return book.printerRecordId === record.id;
    });

    return `
      <div class="work-card printer-record">

        <div class="section-heading">
          <h3>${esc(record.shop)}</h3>
        </div>

        ${record.plan
          ? `<p class="muted">プラン：${esc(record.plan)}</p>`
          : ""}

        ${record.size
          ? `<p class="muted">サイズ：${esc(record.size)}</p>`
          : ""}

        ${record.coverPaper
          ? `<p class="muted">表紙用紙：${esc(record.coverPaper)}</p>`
          : ""}

        ${record.bodyPaper
          ? `<p class="muted">本文用紙：${esc(record.bodyPaper)}</p>`
          : ""}

        ${record.printPages
          ? `<p class="muted">ページ数：${esc(record.printPages)}</p>`
          : ""}

        <p class="muted">合計金額：${price}</p>

        ${website
          ? `<p>
              <a href="${esc(website)}"
                target="_blank"
                rel="noopener noreferrer">
                公式サイトを開く ↗
              </a>
            </p>`
          : ""}

        ${record.memo
          ? `<p class="muted">${esc(record.memo)}</p>`
          : ""}

        <p class="muted">
          紐づいている作品：${linkedBooks.length}件
        </p>

        <div class="work-actions">
          <button class="gray"
            onclick="editPrinterRecord('${record.id}')">
            編集
          </button>

          <button class="red"
            onclick="deletePrinterRecord('${record.id}')">
            削除
          </button>
        </div>

      </div>
    `;
  }).join("");
}

// ======================================
// 印刷料金の自動計算イベント
// ======================================

["printPrice", "optionPrice", "shippingPrice"].forEach(function (id) {
  const element = document.getElementById(id);

  if (element) {
    element.addEventListener("input", calculatePrintPrice);
  }
});

// ======================================
// メイン描画
// ======================================

function render() {
  const active = books.filter(function (b) {
    return !b.archived;
  });

  const totalPages = active.reduce(function (sum, b) {
    return sum + (b.pageCount || 0);
  }, 0);

  const average = active.length
    ? Math.round(
        active.reduce(function (sum, b) {
          return sum + completion(b);
        }, 0) / active.length
      )
    : 0;

  document.getElementById("total").textContent =
    active.length;

  document.getElementById("activeTotal").textContent =
    active.length;

  document.getElementById("pages").textContent =
    totalPages;

  document.getElementById("avg").textContent =
    average + "%";

  document.getElementById("homeList").innerHTML =
    active.length
      ? active.map(card).join("")
      : '<p class="muted">まだ作品がありません。</p>';

  renderWorks();
  renderArchive();
  renderSchedule();
  renderCalendar();
  renderSettings();
  renderPrinterRecords();
}

// ======================================
// 設定ボタンのクリックを確実に処理
// ======================================

function setupSettingsNavigation() {
  const nav = document.getElementById("mainNav");
  if (!nav) return;

  // onclick属性の文字列検索に依存せず、「設定」と表示された
  // 進捗管理用ナビボタンを取得する。
  const settingsButton = Array.from(nav.querySelectorAll("button"))
    .find(function (button) {
      return button.textContent.includes("設定") &&
        button.dataset.navCategory === "progress";
    });

  if (
    !settingsButton ||
    settingsButton.dataset.settingsNavigationReady === "true"
  ) {
    return;
  }

  settingsButton.dataset.settingsNavigationReady = "true";

  settingsButton.addEventListener("click", function (event) {
    // HTML側の onclick="show('settings')" と二重実行させない。
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    // 設定画面は進捗管理カテゴリに属するため、カテゴリ状態を先に確定する。
    currentCategory = "progress";
    document.querySelectorAll("[data-nav-category]").forEach(function (item) {
      item.style.display = item.dataset.navCategory === "progress" ? "" : "none";
    });
    nav.style.display = "flex";

    const settingsPage = document.getElementById("settings");
    const isSettingsOpen =
      settingsPage && settingsPage.classList.contains("active");

    show(isSettingsOpen ? "home" : "settings");
  }, true);
}

// ======================================
// 作品一覧の絞り込みラベル
// ======================================

function ensureWorksFilterLabel() {
  const filterRow = document.querySelector("#works .filter-row");
  if (!filterRow || document.getElementById("worksFilterLabel")) return;

  const label = document.createElement("span");
  label.id = "worksFilterLabel";
  label.textContent = "絞り込み";
  label.style.whiteSpace = "nowrap";
  label.style.fontWeight = "600";

  filterRow.insertBefore(label, filterRow.firstChild);
}

// ======================================
// 起動処理
// ======================================

loadData();
loadPrinterRecords();

applyTheme(settings.theme);
setupSettingsNavigation();

// 最初はカテゴリ選択画面を表示
document.querySelectorAll(".page").forEach(function (page) {
  page.classList.remove("active");
});

document.getElementById("categoryPage").classList.add("active");

document.getElementById("mainNav").style.display = "none";

render();

