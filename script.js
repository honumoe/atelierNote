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
        <div class="progress-fill" style="width:${percent}%"></div>
      </div>

      <p class="muted">
        進捗 ${percent}%
        ${b.deadline ? " ・ 締切 " + esc(b.deadline) : ""}
      </p>

      ${printer}

      ${b.memo ? `<p class="muted">${esc(b.memo)}</p>` : ""}

      <div class="work-actions">
        <button onclick="openDetail('${b.id}')">進捗入力</button>
        <button class="gray" onclick="editBook('${b.id}')">編集</button>
        <button class="gray" onclick="requestArchive('${b.id}')">完成・保管</button>
        <button class="red" onclick="deleteBook('${b.id}')">削除</button>
      </div>
    </div>
  `;
}


// ======================================
// 個別工程チェック
// ======================================

function toggleStage(pageIndex, stageIndex, checked) {
  const b = books.find(function(x) {
    return x.id === currentId;
  });

  if (!b || !b.pages[pageIndex]) return;

  const stage = b.stages[stageIndex];

  if (checked) {
    if (!b.pages[pageIndex].done.includes(stage)) {
      b.pages[pageIndex].done.push(stage);
    }
  } else {
    b.pages[pageIndex].done =
      b.pages[pageIndex].done.filter(function(s) {
        return s !== stage;
      });
  }

  persist();
  openDetail(currentId);
}


// ======================================
// 表紙・裏表紙の工程チェック
// ======================================

function toggleCoverStage(stageIndex, checked) {
  const b = books.find(function(x) {
    return x.id === currentId;
  });

  if (!b || !b.cover) return;

  const stage = b.stages[stageIndex];

  if (checked) {
    if (!b.cover.done.includes(stage)) {
      b.cover.done.push(stage);
    }
  } else {
    b.cover.done = b.cover.done.filter(function(s) {
      return s !== stage;
    });
  }

  persist();
  openDetail(currentId);
}


// ======================================
// 進捗詳細画面
// ======================================

function closeDetail() {
  document.getElementById("detailModal").style.display = "none";
}


function openDetail(id) {
  currentId = id;

  const b = books.find(function(x) {
    return x.id === id;
  });

  if (!b) return;

  const title = document.getElementById("detailTitle");
  const content = document.getElementById("detailContent");

  title.textContent = b.name + "：進捗入力";

  if (b.genre === "グッズ") {
    content.innerHTML = `
      <div class="card">
        <h3>グッズの進捗</h3>
        <p>現在の制作数量：${b.quantity}</p>
        <p class="muted">
          グッズの工程管理は今後の拡張に備えて保留しています。
        </p>
      </div>
    `;

    document.getElementById("detailModal").style.display = "block";
    return;
  }

  let html = `
    <p class="muted">
      チェックを入れると、その工程が完了したことになります。
    </p>

    <div class="bulk-panel">
      <h3>工程ごとの一括操作</h3>
      <p class="muted">
        選択した工程を全ページまとめて完了・未完了にできます。
      </p>
  `;

  b.stages.forEach(function(stage, index) {
    html += `
      <div class="bulk-row">
        <strong>${esc(stage)}</strong>
        <button onclick="bulkStage(${index},true)">全ページ完了</button>
        <button class="gray" onclick="bulkStage(${index},false)">全ページ解除</button>
      </div>
    `;
  });

  html += `
    </div>

    <div class="bulk-panel">
      <h3>ページごとの一括操作</h3>

      <p class="muted">
        例：3～4ページだけまとめて完了にできます。
      </p>

      <label>開始ページ</label>
      <select id="bulkStart">
        ${Array.from({length:b.pages.length},(_,i)=>
          `<option value="${i}">${i+1}ページ</option>`
        ).join("")}
      </select>

      <label>終了ページ</label>
      <select id="bulkEnd">
        ${Array.from({length:b.pages.length},(_,i)=>
          `<option value="${i}" ${i===Math.min(3,b.pages.length-1)?"selected":""}>${i+1}ページ</option>`
        ).join("")}
      </select>

      <label>対象の工程</label>
      <select id="bulkStageSelect">
        <option value="all">すべての工程</option>
        ${b.stages.map((s,i)=>
          `<option value="${i}">${esc(s)}</option>`
        ).join("")}
      </select>

      <div class="bulk-row">
        <button onclick="bulkPages(true)">選択範囲を完了</button>
        <button class="gray" onclick="bulkPages(false)">選択範囲を解除</button>
      </div>
    </div>
  `;

  if (b.cover && b.cover.enabled) {
    html += `
      <div class="cover-section">
        <h3>表紙・裏表紙</h3>
        <p class="muted">表紙と裏表紙の進捗をまとめて管理します。</p>

        <div class="stage-checks">
    `;

    b.stages.forEach(function(stage,index) {
      const checked = b.cover.done.includes(stage);

      html += `
        <label class="stage-check">
          <input
            type="checkbox"
            ${checked?"checked":""}
            onchange="toggleCoverStage(${index},this.checked)"
          >
          ${esc(stage)}
        </label>
      `;
    });

    html += `
        </div>
      </div>
    `;
  }

  html += `<h3>ページごとの進捗</h3>`;

  b.pages.forEach(function(page,index) {
    const doneCount = page.done.filter(function(s) {
      return b.stages.includes(s);
    }).length;

    html += `
      <div class="page-progress">

        <div class="page-progress-header">
          <strong>P${String(index+1).padStart(2,"0")}</strong>

          <span class="muted">
            ${doneCount}/${b.stages.length} 完了
          </span>
        </div>

        <div class="stage-checks">
    `;

    b.stages.forEach(function(stage,stageIndex) {
      const checked = page.done.includes(stage);

      html += `
        <label class="stage-check">
          <input
            type="checkbox"
            ${checked?"checked":""}
            onchange="toggleStage(${index},${stageIndex},this.checked)"
          >
          ${esc(stage)}
        </label>
      `;
    });

    html += `
        </div>
      </div>
    `;
  });

  content.innerHTML = html;

  document.getElementById("detailModal").style.display = "block";
}


// ======================================
// 工程ごとの一括操作
// ======================================

function bulkStage(stageIndex, checked) {
  const b = books.find(function(x) {
    return x.id === currentId;
  });

  if (!b) return;

  const stage = b.stages[stageIndex];

  if (!stage) return;

  b.pages.forEach(function(page) {
    if (checked) {
      if (!page.done.includes(stage)) {
        page.done.push(stage);
      }
    } else {
      page.done = page.done.filter(function(s) {
        return s !== stage;
      });
    }
  });

  persist();
  openDetail(currentId);
}


// ======================================
// ページ範囲の一括操作
// ======================================

function bulkPages(checked) {
  const b = books.find(function(x) {
    return x.id === currentId;
  });

  if (!b) return;

  let start = Number(
    document.getElementById("bulkStart").value
  );

  let end = Number(
    document.getElementById("bulkEnd").value
  );

  const selectedStage =
    document.getElementById("bulkStageSelect").value;

  if (start > end) {
    const temp = start;
    start = end;
    end = temp;
  }

  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end >= b.pages.length
  ) {
    alert("ページ範囲を確認してください。");
    return;
  }

  const targetStages = selectedStage === "all"
    ? b.stages
    : [b.stages[Number(selectedStage)]];

  for (let i = start; i <= end; i++) {
    targetStages.forEach(function(stage) {
      if (!stage) return;

      if (checked) {
        if (!b.pages[i].done.includes(stage)) {
          b.pages[i].done.push(stage);
        }
      } else {
        b.pages[i].done = b.pages[i].done.filter(function(s) {
          return s !== stage;
        });
      }
    });
  }

  persist();
  openDetail(currentId);
}


// ======================================
// アーカイブ
// ======================================

function requestArchive(id) {
  archiveTargetId = id;

  document.getElementById("archiveModal").style.display = "block";
}


function closeArchive() {
  document.getElementById("archiveModal").style.display = "none";
}


function confirmArchive() {
  const b = books.find(function(x) {
    return x.id === archiveTargetId;
  });

  if (!b) {
    closeArchive();
    return;
  }

  b.archived = true;

  closeArchive();
  persist();
}


// ======================================
// アーカイブから戻す
// ======================================

function restoreBook(id) {
  const b = books.find(function(x) {
    return x.id === id;
  });

  if (!b) return;

  b.archived = false;

  persist();
}


// ======================================
// 作品カードの表示
// ======================================

function renderWorks() {
  const query = (
    document.getElementById("search")?.value || ""
  ).toLowerCase();

  const genre = (
    document.getElementById("genreFilter")?.value || ""
  );

  const priority = (
    document.getElementById("priorityFilter")?.value || ""
  );

  const active = books.filter(function(b) {
    return !b.archived;
  });

  const filtered = active.filter(function(b) {
    return (
      b.name.toLowerCase().includes(query) &&
      (!genre || b.genre === genre) &&
      (!priority || b.priority === priority)
    );
  });

  document.getElementById("worksList").innerHTML =
    filtered.length
      ? filtered.map(card).join("")
      : '<p class="muted">作品がありません。</p>';
}


// ======================================
// アーカイブ一覧
// ======================================

function renderArchive() {
  const archived = books.filter(function(b) {
    return b.archived;
  });

  document.getElementById("archiveList").innerHTML =
    archived.length
      ? archived.map(function(b) {
          return `
            <div class="work-card">
              <span class="archive-label">完成作品</span>
              <h3>${esc(b.name)}</h3>
              <p class="muted">${esc(b.genre)}</p>

              <div class="work-actions">
                <button onclick="restoreBook('${b.id}')">
                  制作中に戻す
                </button>

                <button class="gray" onclick="editBook('${b.id}')">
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
    b.pages.forEach(function(page) {
      const done = (page.done || []).filter(function(s) {
        return b.stages.includes(s);
      }).length;

      remaining += 1 - done / Math.max(1, b.stages.length);
    });

    if (b.cover && b.cover.enabled) {
      const done = b.cover.done.filter(function(s) {
        return b.stages.includes(s);
      }).length;

      remaining += 1 - done / Math.max(1, b.stages.length);
    }
  }

  const remainingHours = remaining * settings.hoursPerPage;

  if (!b.deadline) {
    return {
      remaining: remaining,
      remainingHours: remainingHours,
      available: 0,
      days: 0,
      requiredPages: 0,
      status: "締切を設定してください"
    };
  }

  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const end = new Date(b.deadline + "T00:00:00");

  let available = 0;
  let workDays = 0;

  for (let d = new Date(now); d < end; d.setDate(d.getDate() + 1)) {
    const key = dateKey(d);

    if (settings.offDates.includes(key)) continue;
    if (settings.restDays.includes(d.getDay())) continue;

    const weekend = d.getDay() === 0 || d.getDay() === 6;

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

  const requiredPages = workDays > 0
    ? remaining / workDays
    : 0;

  const status = remainingHours <= available
    ? "予定ペースで間に合う見込みです"
    : "現在の作業時間では厳しい可能性があります";

  return {
    remaining: remaining,
    remainingHours: remainingHours,
    available: available,
    days: days,
    workDays: workDays,
    requiredPages: requiredPages,
    status: status
  };
}


// ======================================
// 日付処理
// ======================================

function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");

  return `${y}-${m}-${d}`;
}


// ======================================
// 締切一覧
// ======================================

function renderSchedule() {
  const list = document.getElementById("scheduleList");

  const targets = books.filter(function(b) {
    return !b.archived && b.deadline;
  }).sort(function(a, b) {
    return a.deadline.localeCompare(b.deadline);
  });

  if (!targets.length) {
    list.innerHTML = '<p class="muted">締切はまだ登録されていません。</p>';
    return;
  }

  list.innerHTML = targets.map(function(b) {
    const result = calculate(b);

    const daily = result.requiredPages > 0
      ? result.requiredPages.toFixed(1)
      : "0";

    const daysLeft = result.days;

    const isLate = result.status !== "予定ペースで間に合う見込みです";

    return `
      <div class="deadline-card">
        <h3>${esc(b.name)}</h3>

        <p class="muted">
          締切：${esc(b.deadline)}
        </p>

        <div class="deadline-days">
          ${daysLeft}日
        </div>

        <p class="muted">締切までの残り日数</p>

        <div class="deadline-grid">

          <div class="deadline-item">
            <small>残り作業量</small>
            <strong>${result.remaining.toFixed(1)}ページ相当</strong>
          </div>

          <div class="deadline-item">
            <small>必要な作業時間</small>
            <strong>${result.remainingHours.toFixed(1)}時間</strong>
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

        <div class="deadline-status ${isLate ? "warning" : "success"}">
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

  document.getElementById("offDates").innerHTML =
    settings.offDates.length
      ? [...settings.offDates].sort().map(function(date) {
          return `
            <div class="section-heading">
              <span>${esc(date)}</span>
              <button class="gray" onclick="toggleOffDate('${date}')">
                解除
              </button>
            </div>
          `;
        }).join("")
      : '<p class="muted">作業不可日は登録されていません。</p>';
}


function toggleOffDate(key) {
  if (settings.offDates.includes(key)) {
    settings.offDates = settings.offDates.filter(function(d) {
      return d !== key;
    });
  } else {
    settings.offDates.push(key);
  }

  persist();
}


// ======================================
// テーマカラー
// ======================================

function applyTheme(name) {
  const theme = themes.find(function(t) {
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

  container.innerHTML = themes.map(function(theme) {
    const selected = settings.theme === theme.name;

    return `
      <button
        class="theme-option ${selected ? "selected" : ""}"
        onclick="applyTheme('${theme.name}')"
      >
        <div
          class="theme-swatch"
          style="background:${theme.color}"
        ></div>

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
    days.map(function(day, index) {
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

  renderThemeList();

  document.getElementById("stageList").innerHTML =
    stages.map(function(stage, index) {
      return `
        <div class="section-heading">
          <span>${esc(stage)}</span>
          <button
            class="red"
            onclick="removeStage(${index})"
          >
            削除
          </button>
        </div>
      `;
    }).join("");
}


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
  ).map(function(input) {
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

  books.forEach(function(b) {
    if (!b.stages.includes(name)) {
      b.stages.push(name);
    }
  });

  input.value = "";

  persist();
}


function removeStage(index) {
  const name = stages[index];

  if (!name) return;

  if (!confirm("「" + name + "」を削除しますか？")) {
    return;
  }

  stages.splice(index, 1);

  books.forEach(function(b) {
    b.stages = b.stages.filter(function(s) {
      return s !== name;
    });

    b.pages.forEach(function(page) {
      page.done = page.done.filter(function(s) {
        return s !== name;
      });
    });

    if (b.cover) {
      b.cover.done = b.cover.done.filter(function(s) {
        return s !== name;
      });
    }
  });

  persist();
}


// ======================================
// バックアップ
// ======================================

function exportData() {
  const data = {
    books: books,
    stages: stages,
    settings: settings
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

  reader.onload = function(event) {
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

      persist();

      alert("データを復元しました。");

    } catch (error) {
      alert("ファイルを読み込めませんでした。");
    }
  };

  reader.readAsText(file);
}


// ======================================
// メイン描画
// ======================================

function render() {
  const active = books.filter(function(b) {
    return !b.archived;
  });

  const totalPages = active.reduce(function(sum, b) {
    return sum + (b.pageCount || 0);
  }, 0);

  const average = active.length
    ? Math.round(
        active.reduce(function(sum, b) {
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
// 印刷所情報管理
// ======================================

// 印刷所情報の読み込み
function loadPrinterRecords() {
  try {
    const raw = localStorage.getItem(PRINTER_STORAGE_KEY);

    if (!raw) {
      printerRecords = [];
      return;
    }

    const data = JSON.parse(raw);

    printerRecords = Array.isArray(data) ? data : [];

  } catch (error) {
    printerRecords = [];
  }
}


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
// 印刷所情報の取得
// ======================================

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
// URLを安全に確認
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
// 印刷所フォームを空にする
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

  ids.forEach(function(id) {
    const element = document.getElementById(id);

    if (element) {
      element.value = "";
    }
  });

  editingPrinterId = null;

  const button = document.getElementById("printerSaveButton");

  if (button) {
    button.textContent = "印刷所情報を保存";
  }
}


// ======================================
// 印刷所情報の保存・更新
// ======================================

function saveOrUpdatePrinterRecord() {
  const data = getPrinterFormData();

  if (!data.shop) {
    alert("印刷所名を入力してください。");
    return;
  }

  if (data.website && !validPrinterUrl(data.website)) {
    alert("URLはhttp://またはhttps://から始まる形式で入力してください。");
    return;
  }

  if (editingPrinterId) {
    printerRecords = printerRecords.map(function(record) {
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
      id: "printer_" + Date.now(),
      ...data
    });
  }

  if (!savePrinterRecords()) {
    return;
  }

  alert(
    editingPrinterId
      ? "印刷所情報を更新しました。"
      : "印刷所情報を保存しました。"
  );

  clearPrinterForm();
  renderPrinterRecords();
}


// 以前の関数名との互換用
function savePrinterRecord() {
  saveOrUpdatePrinterRecord();
}


// ======================================
// 印刷所情報の編集
// ======================================

function editPrinterRecord(id) {
  const record = printerRecords.find(function(item) {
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

  Object.keys(fields).forEach(function(id) {
    const element = document.getElementById(id);

    if (element) {
      element.value = fields[id] ?? "";
    }
  });

  const button = document.getElementById("printerSaveButton");

  if (button) {
    button.textContent = "変更を保存";
  }

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}


// ======================================
// 印刷所情報の削除
// ======================================

function deletePrinterRecord(id) {
  const record = printerRecords.find(function(item) {
    return item.id === id;
  });

  if (!record) return;

  if (!confirm("「" + record.shop + "」の記録を削除しますか？")) {
    return;
  }

  printerRecords = printerRecords.filter(function(item) {
    return item.id !== id;
  });

  savePrinterRecords();

  if (editingPrinterId === id) {
    clearPrinterForm();
  }

  renderPrinterRecords();
}


// ======================================
// 印刷所情報一覧の表示
// ======================================

function renderPrinterRecords() {
  const container = document.getElementById("printerRecordsList");

  if (!container) return;

  if (!printerRecords.length) {
    container.innerHTML =
      '<p class="muted">印刷所情報はまだ登録されていません。</p>';

    return;
  }

  container.innerHTML = printerRecords.map(function(record) {
    const price = record.totalPrice
      ? Number(record.totalPrice).toLocaleString() + "円"
      : "未入力";

    const website = validPrinterUrl(record.website);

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

        ${record.printPages
          ? `<p class="muted">ページ数：${esc(record.printPages)}</p>`
          : ""}

        <p class="muted">合計金額：${price}</p>

        ${website
          ? `<p><a href="${esc(website)}" target="_blank" rel="noopener noreferrer">公式サイトを開く</a></p>`
          : ""}

        ${record.memo
          ? `<p class="muted">${esc(record.memo)}</p>`
          : ""}

        <div class="work-actions">
          <button class="gray" onclick="editPrinterRecord('${record.id}')">
            編集
          </button>

          <button class="red" onclick="deletePrinterRecord('${record.id}')">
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

["printPrice", "optionPrice", "shippingPrice"].forEach(function(id) {
  const element = document.getElementById(id);

  if (element) {
    element.addEventListener("input", calculatePrintPrice);
  }
});


// ======================================
// 起動処理
// ======================================

loadData();
loadPrinterRecords();

applyTheme(settings.theme);

render();
