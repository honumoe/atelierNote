"use strict";

// ======================================
// Atelier Note - Supabase連携
// ======================================

const SUPABASE_URL =
  "https://hqycicuagrzyuirmofza.supabase.co";

const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhxeWNpY3VhZ3J6eXVpcm1vZnphIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3MTkzODUsImV4cCI6MjExMjI5NTM4NX0.FeJfJqd07M3ZR_xjtcW97OiqE-zb_atSWDaLhQnRC68";
const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);

let cloudUser = null;
let cloudReady = false;
let cloudSaveTimer = null;
let cloudLoading = false;


// ======================================
// ログイン画面
// ======================================

function createAuthPanel() {
  const settingsPage = document.getElementById("settings");
  if (!settingsPage) return;

  const panel = document.createElement("div");
  panel.className = "card";
  panel.id = "authPanel";
  panel.innerHTML = `
    <h3>アカウント・データ同期</h3>
    <p class="muted" id="authStatus">
      ログインすると、データを別の端末と共有できます。
    </p>

    <div id="authForm">
      <label>メールアドレス</label>
      <input id="authEmail" type="email"
        autocomplete="email" placeholder="メールアドレス">

      <label>パスワード</label>
      <input id="authPassword" type="password"
        autocomplete="current-password" placeholder="パスワード">
      <div class="form-buttons">
        <button type="button" id="loginButton">ログイン</button>
        <button type="button" class="gray" id="signupButton">
          新規登録
        </button>
      </div>
    </div>

    <button type="button" class="gray hidden"
      id="logoutButton">ログアウト</button>
  `;

  // 設定の見出しの直下に配置する
  const heading = settingsPage.querySelector(".section-heading");
  if (heading) {
    heading.insertAdjacentElement("afterend", panel);
  } else {
    settingsPage.insertBefore(panel, settingsPage.firstChild);
  }

  document.getElementById("loginButton")
    .addEventListener("click", login);
  document.getElementById("signupButton")
    .addEventListener("click", signup);

  document.getElementById("logoutButton")
    .addEventListener("click", logout);
}


// ======================================
// 状態表示
// ======================================

function setAuthStatus(message) {
  const status = document.getElementById("authStatus");
  if (status) status.textContent = message;
}

function updateAuthDisplay() {
  const loggedIn = !!cloudUser;
  document.getElementById("authForm").classList.toggle(
    "hidden", loggedIn
  );

  document.getElementById("logoutButton").classList.toggle(
    "hidden", !loggedIn
  );

  if (loggedIn) {
    setAuthStatus(
      cloudUser.email + " でログイン中です"
    );
  } else {
    setAuthStatus(
      "ログインすると、データを別の端末と共有できます。"
    );
  }
}


// ======================================
// 新規登録
// ======================================
async function signup() {
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;

  if (!email || !password) {
    alert("メールアドレスとパスワードを入力してください。");
    return;
  }

  if (password.length < 6) {
    alert("パスワードは6文字以上にしてください。");
    return;
  }

  setAuthStatus("アカウントを作成しています。");

  const { data, error } = await supabaseClient.auth.signUp({
    email,
    password
  });
  if (error) {
    alert("登録できませんでした。\n" + error.message);
    updateAuthDisplay();
    return;
  }

  if (data.session) {
    cloudUser = data.user;
    updateAuthDisplay();
    await loadCloudData();
    updateAuthDisplay();
  } else {
    setAuthStatus(
      "登録を受け付けました。メール確認が必要な場合は、届いたメールを確認してください。"
    );
  }
}


// ======================================
// ログイン
// ======================================
async function login() {
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;

  if (!email || !password) {
    alert("メールアドレスとパスワードを入力してください。");
    return;
  }

  setAuthStatus("ログインしています。");

  const { data, error } =
    await supabaseClient.auth.signInWithPassword({
      email,
      password
    });

  if (error) {
    alert("ログインできませんでした。\n" + error.message);
    updateAuthDisplay();
    return;
  }
  cloudUser = data.user;
  updateAuthDisplay();
  await loadCloudData();
  updateAuthDisplay();
}


// ======================================
// ログアウト
// ======================================

async function logout() {
  if (!confirm("ログアウトしますか？")) return;

  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    alert("ログアウトできませんでした。");
    return;
  }

  cloudUser = null;
  cloudReady = false;
  updateAuthDisplay();

  alert("ログアウトしました。");
}

// ======================================
// 保存データの取得
// ======================================

function getAllAppData() {
  return {
    books: books,
    stages: stages,
    settings: settings,
    printerRecords: printerRecords
  };
}


// ======================================
// クラウド保存
// ======================================

async function saveCloudData() {
  if (!cloudUser || !cloudReady || cloudLoading) return;

  const data = getAllAppData();
  const { error } = await supabaseClient
    .from("user_data")
    .upsert({
      user_id: cloudUser.id,
      data: data,
      updated_at: new Date().toISOString()
    });

  if (error) {
    setAuthStatus("クラウド保存に失敗しました。通信を確認してください。");
    console.error(error);
    return;
  }

  setAuthStatus(cloudUser.email + " でログイン中です");
}


// ======================================
// 自動保存（連続操作をまとめて保存）
// ======================================
function scheduleCloudSave() {
  if (!cloudUser || !cloudReady || cloudLoading) return;

  clearTimeout(cloudSaveTimer);

  cloudSaveTimer = setTimeout(function() {
    saveCloudData();
  }, 1000);
}


// ======================================
// クラウドから読み込み
// ======================================

async function loadCloudData() {
  if (!cloudUser) return;

  cloudLoading = true;
  cloudReady = false;

  // 同期中もステータスはログイン中の表示のままにする
  setAuthStatus(cloudUser.email + " でログイン中です");
  const { data, error } = await supabaseClient
    .from("user_data")
    .select("data")
    .eq("user_id", cloudUser.id)
    .maybeSingle();

  if (error) {
    console.error(error);
    cloudLoading = false;
    setAuthStatus("データを読み込めませんでした。");
    return;
  }

  if (data && data.data) {
    const saved = data.data;

    books = Array.isArray(saved.books) ? saved.books : [];
    stages = Array.isArray(saved.stages) ? saved.stages : [...defaultStages];
    settings = {
      ...settings,
      ...(saved.settings || {})
    };

    printerRecords = Array.isArray(saved.printerRecords)
      ? saved.printerRecords
      : [];

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        books,
        stages,
        settings
      })
    );

    localStorage.setItem(
      PRINTER_STORAGE_KEY,
      JSON.stringify(printerRecords)
    );

    applyTheme(settings.theme);
    render();
    renderPrinterRecords();
  } else {
    // 初回ログイン：端末内のデータをクラウドへ移行
    await saveCloudData();
  }

  cloudLoading = false;
  cloudReady = true;

  setAuthStatus(cloudUser.email + " でログイン中です");
}


// ======================================
// 既存の保存処理と連携
// ======================================

const originalPersist = window.persist;

window.persist = function() {
  originalPersist();
  scheduleCloudSave();
};

const originalSavePrinterRecords = window.savePrinterRecords;
window.savePrinterRecords = function() {
  const result = originalSavePrinterRecords();

  if (result) {
    scheduleCloudSave();
  }

  return result;
};


// 設定画面の開閉は index.html の onclick に任せる。
// auth.js 側でクリックを横取りすると openSettings() が実行されないため、
// ここではイベントリスナーを追加しない。



// ======================================
// 設定画面の開閉
// ======================================
function setupSettingsToggle() {
  // 設定画面内の「閉じる」ボタンを削除する
  const closeButton = document.querySelector(
    '#settings .section-heading button[onclick*="closeSettings"]'
  );
  if (closeButton) closeButton.remove();

  // ヘッダーの設定ボタンで、設定画面を開く／閉じる
  const settingsButton = document.querySelector(".header-settings");
  if (!settingsButton) return;

  settingsButton.addEventListener("click", function(event) {
    event.preventDefault();
    event.stopImmediatePropagation();

    const settingsPage = document.getElementById("settings");
    const isSettingsOpen = settingsPage &&
      settingsPage.classList.contains("active");

    if (isSettingsOpen) {
      closeSettings();
    } else {
      openSettings();
    }
  }, true);
}

// ======================================
// 起動
// ======================================

async function initializeCloud() {
  createAuthPanel();
  setupSettingsToggle();

  // テーマカラーをバックアップの直前に移動
  const settingsPage = document.getElementById("settings");
  const backupCard = settingsPage.querySelector(
    "h3"
  );
  const cards = [...settingsPage.querySelectorAll(".card")];

  const themeCard = cards.find(card =>
    card.querySelector("#themeList")
  );

  const backup = cards.find(card =>
    card.textContent.includes("データのバックアップ")
  );

  if (themeCard && backup) {
    settingsPage.insertBefore(themeCard, backup);
  }

  const { data } = await supabaseClient.auth.getSession();

  if (data.session) {
    cloudUser = data.session.user;
    updateAuthDisplay();
    await loadCloudData();
  }

  updateAuthDisplay();
  supabaseClient.auth.onAuthStateChange(
    async function(event, session) {
      if (event === "SIGNED_IN" && session) {
        cloudUser = session.user;

        if (!cloudReady) {
          updateAuthDisplay();
          await loadCloudData();
        }

        updateAuthDisplay();
      }

      if (event === "SIGNED_OUT") {
        cloudUser = null;
        cloudReady = false;
        updateAuthDisplay();
      }
    }
  );
}

initializeCloud();
