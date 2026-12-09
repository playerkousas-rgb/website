/* ════════════════════════════════════════════════════════════════
   管理面板 admin.js（SCOUT APP STORE · 多分頁）
   隱藏入口：你嘅網址 + #admin
   兩個版面：
   ① 管理 — 分頁開/關、每頁加分類、改/刪分類、每頁加/改/刪項目、
            童軍支部標籤、排序、公開顯示(逐個開/關)、改密碼
   ② 總覽 — 同公開版面一樣嘅預覽（🔒 = 隱藏緊）
   額外：
   ♻️ 一鍵重設 —— 清空 DB/local 再建立「預設模板」（4分頁 + 三分類）
   📤 備份｜♻️ 還原（完整覆蓋）
   Supabase 模式：登入；未配置自動入 demo 模式（存本瀏覽器）
   ════════════════════════════════════════════════════════════════ */

function isAdminRoute() {
  return location.hash.toLowerCase() === "#admin";
}
function isMemberRoute() {
  return location.hash.toLowerCase() === "#member";
}
const val = (id) => {
  const el = document.getElementById(id);
  return el ? el.value.trim() : "";
};

const ADMIN = {
  authed: false,
  denied: false,     // 有登入但角色只可以睇公開目錄（例如 viewer）
  role: "",
  canEdit: false,
  canStats: false,
  tab: "manage", // "manage" | "all" | "analytics"
  editId: null,
  form: {},
  sites: null,
  retired: [],       // 管理員標記過「已下架」嘅名單（public.retired_apps）
  analytics: null,
  _listener: false,

  async init() {
    document.getElementById("admin-panel").hidden = false;
    const sb = getSB();
    this.role = "";
    this.canEdit = false;
    this.canStats = false;
    this.denied = false;
    if (sb) {
      try {
        const role = (typeof loadStoreRole === "function") ? await loadStoreRole(true) : "";
        this.role = role;
        this.canEdit = role === "admin" || role === "editor";
        this.canStats = role === "admin" || role === "analyst";
        this.authed = this.canEdit || this.canStats;
        // viewer（或任何有登入但冇後台權限嘅角色）唔好彈登入框，直接講清楚
        this.denied = !!role && !this.authed;
      } catch { this.authed = false; }
    } else {
      this.authed = false;
    }
    if (!this.canEdit && this.canStats) this.tab = "analytics";
    else if (!this.canEdit) this.tab = "all";
    if (!this._listener) {
      this._listener = true;
      const root = document.getElementById("admin-content");
      root.addEventListener("click", (e) => ADMIN.onAction(e));
      // 勾選狀態即時反映喺 UI（支部標籤／分頁開關／公開顯示）
      root.addEventListener("change", (e) => {
        const tc = e.target.closest(".tag-check");
        if (tc) tc.classList.toggle("on", e.target.checked);
        const po = e.target.closest(".page-on");
        if (po) {
          po.classList.toggle("on", e.target.checked);
          const txt = po.querySelector(".page-on-txt");
          if (txt) txt.textContent = e.target.checked ? "開放中" : "已關閉";
        }
        const vl = e.target.closest(".vis-lbl");
        if (vl) {
          vl.classList.toggle("on", e.target.checked);
          const txt = vl.querySelector(".vis-txt");
          if (txt) txt.textContent = e.target.checked ? "公開顯示中" : "已隱藏";
        }
      });
    }
    await this.refresh();
  },

  async refresh() {
    const r = await loadSites();
    this.sites = r.sites;
    // 未跑 migration 都唔好炸後台：讀唔到就當空名單
    try { this.retired = (typeof loadRetired === "function") ? await loadRetired() : []; }
    catch { this.retired = []; }
    renderAdmin();
  },

  setTab(t) {
    if (t === "manage" && !this.canEdit) return;
    if (t === "analytics" && !this.canStats) return;
    this.tab = t;
    renderAdmin();
  },

  /* 🔄 重新抓取圖標 —— 外部 app 換咗 logo 但商店仲顯示舊圖時用。
     做法：把 icon 網址嘅 `?v=` 換成時間戳（新 URL = 所有快取層當新資源），
     再重新 render。唔會改 DB，唔會影響任何人嘅資料。 */
  refreshIcons() {
    const v = typeof refreshAppIcons === "function" ? refreshAppIcons() : null;
    if (v) {
      alert("已重新抓取圖標（版本 " + v + "）。\n\n如果仲係舊圖，即係對方個站自己未換／仲喺佢自己嘅快取：\n· 開 https://<app 網域>/icons/icon-192.png?v=" + v + " 睇下係唔係新圖\n· app 站嘅 /icons/* 通常 immutable 一年 → 要改檔名（icon-192-v2.png）先算真正換咗");
    }
  },

  async loadAnalytics() {
    const panel = document.getElementById("analytics-panel");
    // viewer / editor 冇統計權限：唔好載入，亦唔好 call RPC（RLS 都會拒絕）
    if (!panel || !this.authed || !this.canStats) return;
    if (!getSB()) {
      // Demo 模式：冇訪客統計，但 🔥 點擊／⭐ 收藏／❤️ 讚好照樣有數，唔好淨係話「讀唔到」
      panel.innerHTML = analyticsHTML(null, { demo: true });
      return;
    }
    panel.innerHTML = '<div class="analytics-loading">正在讀取訪客統計…</div>';
    try {
      const { data, error } = await getSB().rpc("get_site_analytics");
      if (error) throw error;
      const parsed = typeof data === "string" ? JSON.parse(data) : (data || {});
      this.analytics = parsed;
      if (panel.isConnected) panel.innerHTML = analyticsHTML(parsed);
    } catch (error) {
      if (panel.isConnected) panel.innerHTML = analyticsUnavailableHTML(
        "未能載入訪客統計。請先執行 migrations/20261004-analytics.sql，再重新整理。",
        error.message
      );
    }
  },

  async login() {
    if (this.loggingIn) return;
    this.loggingIn = true;
    try {
      const sb = getSB();
      if (!sb) throw new Error("登入服務未能載入，請連線後重試。");
      const response = await fetch('/api/admin-login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: val("l-pass") })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "登入失敗");
      const { error } = await sb.auth.setSession(data);
      if (error) throw error;
      const role = (typeof loadStoreRole === "function") ? await loadStoreRole(true) : "";
      this.role = role;
      this.canEdit = role === "admin" || role === "editor";
      this.canStats = role === "admin" || role === "analyst";
      this.authed = this.canEdit || this.canStats;
      this.denied = !!role && !this.authed;
      if (this.canEdit) this.tab = "manage";
      else if (this.canStats) this.tab = "analytics";
      if (this.authed) await this.refresh(); else renderAdmin();
    } catch (error) {
      const el = document.getElementById("l-err");
      if (el) el.textContent = error.message;
    } finally { this.loggingIn = false; }
  },
  async logout() {
    try { await getSB().auth.signOut(); } catch {}
    this.authed = false;
    this.denied = false;
    this.role = "";
    this.canEdit = false;
    this.canStats = false;
    if (typeof resetStoreRole === "function") resetStoreRole();
    this.close();
  },
  async changePassword() {
    alert("後台登入密碼由伺服器管理。請在 Vercel 環境變數修改 ADMIN_PIN 並重新部署；請勿在此修改 Supabase 帳戶密碼。");
  },

  // ── 資料輔助 ─────────────────────────────
  findApp(id) {
    for (const p of this.sites.pages) for (const c of p.categories) {
      const a = c.apps.find((x) => x._id === id);
      if (a) return { ...a, category: c.name, page: p.id };
    }
    return null;
  },
  catsOfPage(pageId) {
    const p = this.sites.pages.find((x) => x.id === pageId);
    return p ? p.categories : [];
  },

  edit(id) {
    const a = this.findApp(id);
    if (a) { this.editId = id; this.form = a; this.tab = "manage"; renderAdmin(); window.scrollTo({ top: 0 }); }
  },
  cancelEdit() { this.editId = null; this.form = {}; renderAdmin(); },

  // 新增/儲存項目（含分頁 + 分類 + 標籤）
  submit() {
    const pageSel = document.getElementById("f-page");
    const page = pageSel ? pageSel.value : this.form.page || "apps";
    const catSel = document.getElementById("f-cat");
    const category = catSel && catSel.value === "__new__"
      ? val("f-cat-new") : (catSel ? catSel.value : this.form.category);
    const name = val("f-name");
    let url = val("f-url");
    if (!name || !url || !category || !page) { alert("名稱、URL、分頁、分類都係必填"); return; }
    // 漏寫 https://（例如直接貼 xxx.vercel.app）自動補上，避免撳「開啟」變站內 404
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = "https://" + url;
    try {
      const u = new URL(url);
      if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("bad protocol");
    } catch { alert("連結 URL 格式唔啱，請輸入完整 https:// 網址"); return; }
    // 深層連結代號（可選）：有填就一定要合格式 —— 唔可以靜靜幫用戶改咗佢
    const slugRaw = val("f-slug").toLowerCase();
    if (slugRaw && typeof isValidSlug === "function" && !isValidSlug(slugRaw)) {
      alert("深層連結代號只准細楷 a–z、0–9、-（2–40 字），而且唔可以 - 開頭／結尾");
      return;
    }
    const tags = SCOUT_TAGS.filter((t) => {
      const el = document.getElementById("tag-" + t);
      return el && el.checked;
    });
    tags.push(...val("f-custom-tags").split(/[,，、]/).map(t => t.trim()).filter(t => t && !tags.includes(t)));
    if (tags.length > 8 || tags.some(t => t.length > 20)) { alert("最多 8 個標籤，每個最多 20 字"); return; }
    const visEl = document.getElementById("f-visible");
    const willBeVisible = visEl ? visEl.checked : true;
    // 已下架嘅項目喺編輯表單改返「公開顯示」= 重新上架：一定要同步清走
    // retired_apps 紀錄，唔好留低「書架見到、已下架專區又話已下架」嘅矛盾狀態。
    // （同一件事喺項目列撳「顯示」已經由 toggleVisible() 處理，呢度補埋表單入口。）
    const editId = this.editId;
    const oldApp = editId ? this.findApp(editId) : null;
    const reListFromRetired = !!(editId && oldApp && willBeVisible && this.isRetired(oldApp));
    // 圖示來源：radio 值優先；冇 radio 嘅就睇舊 icon 內容猜
    const srcRadio = document.querySelector('input[name="f-iconSource"]:checked');
    const iconSource = srcRadio ? srcRadio.value : iconSourceOf(this.form);
    // emoji 從 #f-icon 拎，upload 從 #f-icon-url 拎（兩個 input 唔同 id）
    const rawIcon = iconSource === "emoji" ? val("f-icon")
                   : iconSource === "upload" ? val("f-icon-url")
                   : "";
    // 「favicon」/「none」會忽略 icon 欄位（避免舊 emoji/URL 殘留）
    const icon = (iconSource === "emoji" || iconSource === "upload") ? rawIcon : "";
    try {
      adminSaveApp({
        name, url, page, category, tags,
        slug: slugRaw || null,
        description: val("f-desc"), icon, iconSource,
        github: val("f-gh"), note: val("f-note"),
        visible: visEl ? visEl.checked : true,
        // 保留現有嘅「今期推廣」狀態 —— 唔帶呢個欄嘅話，編輯一下就會靜靜地清走佢
        featured: editId ? this.form.featured === true : false
      }, editId).then(async () => {
        if (reListFromRetired && typeof adminSetRetired === "function") {
          try { await adminSetRetired(oldApp, false); }
          catch (e) {
            alert("已重新上架，但清走「已下架」紀錄失敗，請喺項目列撳多次「重新上架」：" +
              (e && e.message ? e.message : e));
          }
        }
        this.editId = null; this.form = {};
        return this.refresh();
      }).catch((e) => {
        const msg = String((e && e.message) || e || "");
        if (/duplicate key|unique constraint|apps_slug_key/i.test(msg)) {
          alert(`保存失敗：代號「${slugRaw}」已經有另一個項目用緊，請換過第二個（或先編輯／刪除重複項目）。`);
        } else if (/apps_slug_fmt/i.test(msg)) {
          alert("保存失敗：深層連結代號只准細楷 a–z、0–9、-（2–40 字），唔可以 - 開頭／結尾。");
        } else {
          alert("保存失敗：" + msg);
        }
      });
    } catch (e) { alert("保存失敗：" + e.message); }
  },

  async removeItem(id) {
    const a = this.findApp(id);
    if (!a || !confirm(`確定刪除「${a.name}」？呢個操作不可逆。`)) return;
    try {
      await adminDeleteApp(id);
      if (this.editId === id) { this.editId = null; this.form = {}; }
      await this.refresh();
    } catch (e) { alert("刪除失敗：" + e.message); }
  },
  // 「已下架」只認管理員明確標記過嘅項目，唔認 apps.visible=false
  isRetired(a) {
    if (!a || !Array.isArray(this.retired)) return false;
    const key = String(a.slug || a._id || "").toLowerCase();
    return this.retired.some((r) => r.appId === a._id || r.deepKey === key);
  },
  async toggleVisible(id) {
    const a = this.findApp(id);
    if (!a) return;
    // 已下架嘅項目撳「顯示」= 重新上架：連已下架紀錄一齊清走，
    // 唔好出現「書架見到、舊連結又話已下架」嘅矛盾狀態。
    if (a.visible === false && this.isRetired(a)) return this.toggleRetired(id, false);
    try {
      await adminSaveApp({ ...a, visible: a.visible === false }, id);
      if (this.editId === id) { this.editId = null; this.form = {}; }
      await this.refresh();
    } catch (e) { alert("操作失敗：" + e.message); }
  },
  /* 管理員 SET「已下架」。
     首要條件 = 曾經上過架：而家仲喺書架（visible=true）就直接確認；
     已經隱藏嘅要管理員明確確認「佢係曾經上架，唔係從未公開」先准標記，
     避免將從未上架嘅隱藏項目錯誤列入公開版「已下架」。 */
  async toggleRetired(id, forceOn) {
    const a = this.findApp(id);
    if (!a) return;
    const on = forceOn === undefined ? !this.isRetired(a) : !!forceOn;
    if (on) {
      if (a.visible === false) {
        if (!confirm(`「${a.name}」而家係隱藏。\n\n「已下架」只適用於曾經上架嘅項目，唔係單單隱藏中嘅項目。\n確定呢個項目曾經喺公開版上架（唔係從未公開）？`)) return;
      } else if (!confirm(`標記「${a.name}」為已下架？\n\n會由書架收起，並喺公開版「已下架」列出；舊連結會自動帶去該說明。`)) return;
    }
    try {
      await adminSetRetired(a, on);
      if (this.editId === id) { this.editId = null; this.form = {}; }
      await this.refresh();
    } catch (e) {
      alert(/retired_apps|permission|policy/i.test(String(e && e.message))
        ? "操作失敗：請先執行 migrations/20261119-retired-apps.sql，並確認已經登入管理員帳號。"
        : "操作失敗：" + (e && e.message ? e.message : e));
    }
  },
  // ── 直連（後台專用）─────────────────────────────
  // 不管項目係咪「已隱藏」／分頁係咪關閉，都直接開該 App 的原始連結 ——
  // 專供管理員喺 APP 未上架期間自行更新／檢測用；公開版面不會露出此掣。
  openApp(id) {
    const a = this.findApp(id);
    if (!a || !a.url) return;
    try {
      window.open(a.url, "_blank");
    } catch {
      // 瀏覽器攔截彈出視窗時備援：同樣係用手勢（撳掣）觸發，改在本頁開啟
      window.location.href = a.url;
    }
  },
  async moveApp(id, dir) {
    try { await adminMoveApp(id, dir); await this.refresh(); }
    catch (e) { alert("排序失敗：" + e.message); }
  },

  /* 今期推廣：全站得一個。撳第二個會自動搶走。 */
  async setFeatured(id, on) {
    try {
      await adminSetFeatured(id, on);
      await this.refresh();
    } catch (e) {
      alert("設「今期推廣」失敗：" + e.message +
        "\n\n如果提到 featured 欄，即係 Supabase 仲未加呢個欄位。" +
        "\n去 Supabase → SQL Editor 貼呢句 → Run：\n" +
        "alter table apps add column if not exists featured boolean not null default false;");
    }
  },

  // ── 分類動作 ─────────────────────────────
  addCatFlow(page) {
    const name = prompt("新分類名稱：");
    if (!name || !name.trim()) return;
    openEmojiPicker((emoji) => {
      adminAddCategory(page, name.trim(), emoji || "")
        .then(() => this.refresh())
        .catch((e) => alert("新增分類失敗：" + e.message));
    });
  },
  async renameCat(page, name) {
    const nn = prompt("改名做（重新輸入）：", name);
    if (!nn || !nn.trim() || nn.trim() === name) return;
    try { await adminRenameCategory(page, name, nn.trim()); await this.refresh(); }
    catch (e) { alert("改名失敗：" + e.message); }
  },
  async setCatIcon(page, name) {
    openEmojiPicker(async (emoji) => {
      try { await adminSetCategoryIcon(page, name, emoji || ""); await this.refresh(); }
      catch (e) { alert("改 icon 失敗：" + e.message); }
    });
  },
  async deleteCat(page, name) {
    const pg = this.sites.pages.find((p) => p.id === page);
    const c = pg && pg.categories.find((x) => x.name === name);
    const n = c ? c.apps.length : 0;
    if (!confirm(`確定刪除分類「${name}」？\n${n ? "連帶佢入面 " + n + " 個項目一齊刪。\n" : ""}呢個操作不可逆。`)) return;
    try { await adminDeleteCategory(page, name); await this.refresh(); }
    catch (e) { alert("刪除失敗：" + e.message); }
  },
  async moveCat(page, name, dir) {
    try { await adminMoveCategory(page, name, dir); await this.refresh(); }
    catch (e) { alert("分類排序失敗：" + e.message); }
  },

  // ── 分頁開關 ─────────────────────────────
  async togglePage(id) {
    const pg = this.sites.pages.find((p) => p.id === id);
    if (!pg) return;
    try { await adminSetPageEnabled(id, !pg.enabled); await this.refresh(); }
    catch (e) { alert("開關分頁失敗：" + e.message); }
  },

  // ── 一鍵重設 ─────────────────────────────
  async resetAll() {
    const msg = "一鍵重設會：\n\n" +
      "1) 刪走現時 DB / 本機 嘅所有項目同分類\n" +
      "2) 建立「預設模板」：\n" +
      "   · 小工具 Apps 分頁（開放）＋ 三分類：電子進度紀錄 / 小工具 / 小遊戲\n" +
      "   · 學習圖卡、PPT 簡報、有用連結 三分頁（暫關閉，之後逐個開）\n\n" +
      "不可逆，會完整覆蓋而家所有資料。確定要繼續？";
    if (!confirm(msg)) return;
    if (!confirm("再確認一次：真係要清空全部資料並重設？")) return;
    try {
      const r = await resetToDefault();
      alert(`重設完成\n${r.pages} 個分頁 · ${r.categories} 個分類（已清空，可以開始加內容）`);
      this.editId = null; this.form = {};
      await this.refresh();
    } catch (e) { alert("重設失敗：" + e.message + "\n（可能需要先去 Supabase 執行 README 嘅 migration SQL）"); }
  },

  // ── 備份 / 還原 ─────────────────────────
  doExport() { if (this.sites) exportSites(this.sites); },
  doRestore() {
    let input = document.getElementById("restore-file");
    if (!input) {
      input = document.createElement("input");
      input.type = "file";
      input.accept = "application/json,.json";
      input.id = "restore-file";
      input.hidden = true;
      document.body.appendChild(input);
      input.addEventListener("change", () => this._onRestoreFile(input));
    }
    input.value = "";
    input.click();
  },
  async _onRestoreFile(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    let backup;
    try { backup = JSON.parse(await file.text()); }
    catch { alert("讀唔到呢個檔案 — 請揀「備份」下載嘅 .json 檔"); return; }
    if (!backup || !(Array.isArray(backup.pages) || Array.isArray(backup.categories))) {
      alert("備份檔格式唔啱 — 需要 pages/categories 陣列（同「備份」下載嘅格式）");
      return;
    }
    let cN = 0, iN = 0;
    const pages = backup.pages || [{ categories: backup.categories }];
    pages.forEach((p) => (p.categories || []).forEach((c) => { cN++; iN += (c.apps || []).length; }));
    if (!confirm(`確定用「${file.name}」還原？\n會有 ${pages.length} 個分頁、${cN} 個分類、${iN} 個項目。\n注意：現有資料會被完整覆蓋（唔係合併），不可逆。`)) return;
    if (!confirm("再確認一次：真係要覆蓋而家全部資料？")) return;
    try {
      const r = await restoreFromBackup(backup);
      alert(`還原完成\n${r.pages} 個分頁 · ${r.categories} 個分類 · ${r.items} 個項目`);
      this.editId = null; this.form = {};
      await this.refresh();
    } catch (e) { alert("還原失敗：" + e.message); }
  },

  doQR() {
    const target = location.origin + location.pathname;
    window.open("https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=" + encodeURIComponent(target), "_blank");
  },
  copyLink(id) {
    const a = this.findApp(id);
    if (!a) return;
    const link = (typeof appShareLink === "function")
      ? appShareLink(a)
      : "https://scoutappstore.vercel.app/?app=" + encodeURIComponent(a.slug || a._id || "");
    if (!link) { alert("連結網址無效，請先編輯並填上完整的 HTTP / HTTPS 網址。"); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(() => {
        if (typeof showToast === "function") showToast("已複製：" + link);
        else alert("已複製連結：\n" + link);
      }).catch(() => prompt("複製呢條連結：", link));
    } else {
      prompt("複製呢條連結：", link);
    }
  },
  close() { history.replaceState(null, "", location.pathname + location.search); location.reload(); },

  // ── 委派動作 ─────────────────────────────
  onAction(e) {
    if (!this.authed) return;
    const t = e.target.closest("[data-act]");
    if (!t) return;
    const act = t.dataset.act;
    const p = t.dataset.page, n = t.dataset.name, d = t.dataset.dir, id = t.dataset.id;
    if (act === "page-toggle") { this.togglePage(p); }
    else if (act === "page-addcat") { this.addCatFlow(p); }
    else if (act === "cat-rename") { this.renameCat(p, n); }
    else if (act === "cat-icon") { this.setCatIcon(p, n); }
    else if (act === "cat-del") { this.deleteCat(p, n); }
    else if (act === "cat-move") { this.moveCat(p, n, Number(d)); }
    else if (act === "item-copy") { this.copyLink(id); }
    else if (act === "item-open") { this.openApp(id); }
    else if (act === "item-edit") { this.edit(id); }
    else if (act === "item-hide") { this.toggleVisible(id); }
    else if (act === "item-retire") { this.toggleRetired(id); }
    else if (act === "item-feature") { this.setFeatured(id, d !== "0"); }
    else if (act === "item-del") { this.removeItem(id); }
    else if (act === "item-move") { this.moveApp(id, Number(d)); }
    else if (act === "reset") { this.resetAll(); }
  }
};

/* ── 成員登入（#member）────────────────────────────────────
   viewer：輸入「成員密碼」→ /api/admin-login 喺伺服器驗證 VIEWER_PW，
   再用固定 viewer 帳戶換 session。前端永遠見唔到 Supabase 密碼，
   亦唔需要入 Supabase Dashboard 改 metadata。
   editor／analyst 可以撳「用電郵登入」用 Supabase Auth（角色 app_metadata）。
   角色由 migrations/20261203-store-roles.sql 定義。
   ⚠️ 前端只負責顯示；真正嘅權限由 RLS 鎖死。 */
const MEMBER = {
  mode: "pin", // "pin" = viewer 成員密碼；"email" = editor／analyst 電郵登入
  async render() {
    const el = document.getElementById("admin-content");
    if (!el) return;
    const sb = getSB();
    if (!sb) {
      el.innerHTML = `<div class="login-wrap"><div class="admin-card">
        <div class="admin-head">
          <img class="admin-logo" src="/icons/icon-192.png" alt="" />
          <h2>${svgIcon("lock")} 成員登入</h2>
        </div>
        <p style="font-size:13px;color:var(--muted);margin:4px 0 12px;line-height:1.5">此站未連接 Supabase，成員登入只喺正式站可用。</p>
        <div class="admin-actions"><button class="mini-btn full" onclick="MEMBER.back()">返回展示櫃</button></div>
      </div></div>`;
      return;
    }
    const role = (typeof loadStoreRole === "function") ? await loadStoreRole(true) : "";
    if (role) {
      el.innerHTML = this.statusHTML(role);
      return;
    }
    this.mode = "pin";
    this.renderLogin();
  },

  renderLogin() {
    const el = document.getElementById("admin-content");
    if (!el) return;
    el.innerHTML = this.mode === "email" ? this.emailLoginHTML() : this.pinLoginHTML();
    const input = document.getElementById(this.mode === "email" ? "m-email" : "m-pin");
    if (input) input.focus();
    const pass = document.getElementById("m-pass") || document.getElementById("m-pin");
    if (pass) pass.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      if (MEMBER.mode === "email") MEMBER.loginEmail(); else MEMBER.loginPin();
    });
  },

  switchTo(mode) {
    this.mode = mode === "email" ? "email" : "pin";
    this.renderLogin();
  },

  pinLoginHTML() {
    return `
    <div class="login-wrap">
    <div class="admin-card">
      <div class="admin-head">
        <img class="admin-logo" src="/icons/icon-192.png" alt="" />
        <h2>${svgIcon("lock")} 成員登入</h2>
      </div>
      <p style="font-size:13px;color:var(--muted);margin:4px 0 12px;line-height:1.5">
        輸入管理員提供嘅成員密碼，就可以睇到全部分頁同未公開項目；
        但唔可以修改資料，亦冇統計。
      </p>
      <div class="admin-lbl">成員密碼</div>
      <input id="m-pin" type="password" style="width:100%" placeholder="••••••••" autocomplete="current-password" />
      <div class="admin-actions" style="margin-top:16px">
        <button class="mini-btn primary full" id="m-login-pin" onclick="MEMBER.loginPin()">${svgIcon("lock")} 登入</button>
        <button class="mini-btn full" onclick="MEMBER.back()">返回展示櫃</button>
      </div>
      <div id="m-err" style="color:var(--danger);font-size:13px;margin-top:10px;min-height:1.2em"></div>
      <div style="text-align:center;margin-top:10px">
        <button type="button" class="mini-btn" onclick="MEMBER.switchTo('email')">用電郵登入（編輯／統計帳戶）</button>
      </div>
    </div>
    </div>`;
  },

  emailLoginHTML() {
    return `
    <div class="login-wrap">
    <div class="admin-card">
      <div class="admin-head">
        <img class="admin-logo" src="/icons/icon-192.png" alt="" />
        <h2>${svgIcon("users")} 電郵登入</h2>
      </div>
      <p style="font-size:13px;color:var(--muted);margin:4px 0 12px;line-height:1.5">
        呢個係 editor／analyst 帳戶用嘅登入。一般成員請用「成員密碼」。
      </p>
      <div class="admin-lbl">Email / 電郵</div>
      <input id="m-email" type="email" style="width:100%" placeholder="you@example.com" autocomplete="username" />
      <div class="admin-lbl" style="margin-top:10px">Password / 密碼</div>
      <input id="m-pass" type="password" style="width:100%" placeholder="••••••••" autocomplete="current-password" />
      <div class="admin-actions" style="margin-top:16px">
        <button class="mini-btn primary full" id="m-login-email" onclick="MEMBER.loginEmail()">${svgIcon("lock")} 登入</button>
        <button class="mini-btn full" onclick="MEMBER.back()">返回展示櫃</button>
      </div>
      <div id="m-err" style="color:var(--danger);font-size:13px;margin-top:10px;min-height:1.2em"></div>
      <div style="text-align:center;margin-top:10px">
        <button type="button" class="mini-btn" onclick="MEMBER.switchTo('pin')">用成員密碼登入</button>
      </div>
    </div>
    </div>`;
  },

  statusHTML(role) {
    const label = (typeof STORE_ROLE_LABELS === "object" && STORE_ROLE_LABELS[role]) || role;
    const panel = role === "admin" || role === "editor" || role === "analyst";
    const msg = role === "viewer"
      ? "你可以睇晒全部分頁同未公開項目；但唔可以修改任何資料，亦睇唔到統計。"
      : panel
        ? "你嘅帳戶有後台權限，可以進入管理面板。"
        : "你嘅帳戶已登入。";
    return `
    <div class="login-wrap">
    <div class="admin-card">
      <div class="admin-head">
        <img class="admin-logo" src="/icons/icon-192.png" alt="" />
        <div>
          <h2>${svgIcon("users")} ${esc(label)}</h2>
          <div style="font-size:12px;color:var(--muted);margin-top:-2px">已登入 · 角色 ${esc(role)}</div>
        </div>
      </div>
      <div class="banner ok">${esc(msg)}</div>
      <div class="admin-actions" style="margin-top:16px">
        ${panel ? `<button class="mini-btn primary full" onclick="location.hash='admin'">${svgIcon("gear")} 進入管理面板</button>` : ""}
        <button class="mini-btn full" onclick="MEMBER.back()">${svgIcon("eye")} 返回展示櫃</button>
        <button class="mini-btn danger full" onclick="MEMBER.logout()">登出</button>
      </div>
    </div>
    </div>`;
  },

  /* viewer 成員密碼：POST /api/admin-login。
     有設 VIEWER_PW 就由伺服器驗 PIN；冇設就直接用輸入嘅密碼換 viewer session。
     真實 Supabase 密碼永遠唔會落前端。 */
  async loginPin() {
    const err = document.getElementById("m-err");
    const btn = document.getElementById("m-login-pin");
    const password = (document.getElementById("m-pin")?.value || "");
    if (!password) {
      if (err) err.textContent = "請輸入成員密碼";
      return;
    }
    if (btn) btn.disabled = true;
    try {
      const res = await fetch("/api/admin-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account: "viewer", password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "登入失敗");
      const sb = getSB();
      if (!sb) throw new Error("登入服務未能載入，請連線後重試。");
      const { error } = await sb.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
      if (error) throw error;
      const role = (typeof loadStoreRole === "function") ? await loadStoreRole(true) : "";
      if (!role) {
        await sb.auth.signOut();
        if (typeof resetStoreRole === "function") resetStoreRole();
        throw new Error("登入成功但角色未生效：請確認已執行 migrations/20261203-store-roles.sql。");
      }
      this.reloadHome();
    } catch (e) {
      if (err) err.textContent = e.message || "登入失敗";
      if (btn) btn.disabled = false;
    }
  },

  /* editor／analyst 用 Supabase Auth 電郵＋密碼；角色由 app_metadata.role 決定。 */
  async loginEmail() {
    const err = document.getElementById("m-err");
    const btn = document.getElementById("m-login-email");
    const email = (document.getElementById("m-email")?.value || "").trim();
    const password = document.getElementById("m-pass")?.value || "";
    if (!email || !password) {
      if (err) err.textContent = "請輸入電郵同密碼";
      return;
    }
    if (btn) btn.disabled = true;
    try {
      const sb = getSB();
      if (!sb) throw new Error("登入服務未能載入，請連線後重試。");
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(/invalid/i.test(error.message) ? "電郵或密碼不正確" : error.message);
      const role = (typeof loadStoreRole === "function") ? await loadStoreRole(true) : "";
      if (!role) {
        await sb.auth.signOut();
        if (typeof resetStoreRole === "function") resetStoreRole();
        throw new Error("此帳戶未獲授權。請聯絡管理員開通角色（app_metadata.role）。");
      }
      const panel = role === "admin" || role === "editor" || role === "analyst";
      // 重新載入：用新 JWT 重新 fetch
      history.replaceState(null, "", location.pathname + location.search + (panel ? "#admin" : ""));
      location.reload();
    } catch (e) {
      if (err) err.textContent = e.message || "登入失敗";
      if (btn) btn.disabled = false;
    }
  },

  reloadHome() {
    history.replaceState(null, "", location.pathname + location.search);
    location.reload();
  },

  async logout() {
    try { const sb = getSB(); if (sb) await sb.auth.signOut(); } catch {}
    if (typeof resetStoreRole === "function") resetStoreRole();
    this.back();
  },

  back() {
    history.replaceState(null, "", location.pathname + location.search);
    location.reload();
  }
};

/* ── Emoji 揀選 ───────────────────────────────────────────
   WhatsApp 式：分「種類」tag ＋ 搜尋 ＋ 最近用過 ＋ 常用。 */
let EMOJI_CB = null;
let _emojiCtx = null;   // { recent, tab, query } 開picker 嗰下嘅狀態
function buildEmojiGrid(emojiArr) {
  return emojiArr.map((x) => `<button type="button" class="emoji-cell" data-emoji="${esc(x)}">${x}</button>`).join("");
}
/* 線稿圖標格：值寫成 "i:compass"（公開版 svgIcon() 認得）。
   同 emoji 用同一個 panel，唔使開兩個 picker。 */
function buildIconGrid(keys) {
  return keys.map((k) => `<button type="button" class="emoji-cell icon-cell" data-icon-key="${esc(k)}" title="${esc((typeof ICON_LABELS !== "undefined" && ICON_LABELS[k]) || k)}">${svgIcon(k)}</button>`).join("");
}
function refreshEmojiPanel() {
  const grid = document.querySelector("#emoji-panel .emoji-grid");
  if (!grid) return;
  const ctx = _emojiCtx || { tab: "recent", query: "" };
  const q = (ctx.query || "").trim().toLowerCase();
  let html = "";
  if (ctx.tab === "icons") {
    const q2 = q;
    const keys = (typeof ICON_CHOICES !== "undefined" ? ICON_CHOICES : [])
      .filter((k) => !q2 || k.includes(q2) || String((typeof ICON_LABELS !== "undefined" && ICON_LABELS[k]) || "").includes(q2));
    html = buildIconGrid(keys) || `<div class="emoji-none-hint">搵唔到「${esc(q2)}」相關圖標</div>`;
  } else if (q) {
    const res = emojiSearch(q);
    const hits = res.hits.slice(0, 40);
    if (hits.length) {
      html = buildEmojiGrid(hits.map((h) => h.e)) +
        `<div class="emoji-none-hint">結果唔啱？可以喺下面每個分類入面直接揀，或者自己打喺輸入框</div>`;
    } else {
      html = `<div class="emoji-none-hint">搵唔到「${esc(q)}」相關嘅 emoji，可以喺分類度直接揀</div>`;
    }
  } else if (ctx.tab === "recent") {
    const rec = (ctx.recent || []).slice(0, 40);
    html = rec.length ? buildEmojiGrid(rec) : `<div class="emoji-none-hint">未用過 emoji — 揀咗一個之後會喺度記住，方便下次快揀</div>`;
  } else if (ctx.tab === "all") {
    html = buildEmojiGrid(EMOJI_ALL);
  } else {
    const g = EMOJI_GROUPS.find((x) => x.key === ctx.tab);
    html = g ? buildEmojiGrid(g.emojis) : "";
  }
  grid.innerHTML = html;
}
function openEmojiPicker(cb) {
  EMOJI_CB = cb;
  // 上一格揀咗／而家開嗰刻：記住最近用過同個 tab
  // 默認開「線稿圖標」：公開版而家全部用線稿，emoji 只係舊資料嘅後備
  _emojiCtx = { recent: emojiRecentGet(), tab: (_emojiCtx && _emojiCtx.tab) || "icons", query: "" };
  let panel = document.getElementById("emoji-panel");
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "emoji-panel";
    panel.className = "emoji-panel";
    panel.innerHTML = `
      <div class="emoji-panel-inner">
        <div class="emoji-panel-head">揀圖標 <span class="spacer"></span><button type="button" class="mini-btn iconish" data-emoji-close="1">${svgIcon("close")}</button></div>
        <input id="emoji-search" class="emoji-search" type="search" placeholder="搜尋圖標／emoji（例如：露營、地圖、獎…）" autocomplete="off" enterkeyhint="done" />
        <div class="emoji-tabs">
          <button type="button" class="emoji-tab on" data-emoji-tab="icons">線稿圖標（24px）</button>
        </div>
        <div class="emoji-grid"></div>
        <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="mini-btn" data-emoji-none="1">${svgIcon("close")} 唔用圖標（預設用我哋 Logo）</button>
          <span class="emoji-total">共 ${EMOJI_ALL.length} 個</span>
        </div>
      </div>`;
    const syncTabs = () => {
      panel.querySelectorAll(".emoji-tab").forEach((b) => {
        const on = _emojiCtx && (_emojiCtx.query ? false : b.dataset.emojiTab === _emojiCtx.tab);
        b.classList.toggle("on", !!on);
      });
    };
    const setTab = (k) => { if (_emojiCtx) { _emojiCtx.tab = k; _emojiCtx.query = ""; const s = document.getElementById("emoji-search"); if (s) s.value = ""; } refreshEmojiPanel(); syncTabs(); };
    panel.addEventListener("click", (e) => {
      const iconCell = e.target.closest("[data-icon-key]");
      const cell = e.target.closest("[data-emoji]");
      const tab = e.target.closest("[data-emoji-tab]");
      const none = e.target.closest("[data-emoji-none]");
      const close = e.target.closest("[data-emoji-close]");
      if (iconCell && EMOJI_CB) { const cb = EMOJI_CB; EMOJI_CB = null; panel.hidden = true; cb("i:" + iconCell.dataset.iconKey); }
      else if (cell && EMOJI_CB) { const cb = EMOJI_CB; EMOJI_CB = null; emojiRecentPush(cell.dataset.emoji); panel.hidden = true; cb(cell.dataset.emoji); }
      else if (tab) setTab(tab.dataset.emojiTab);
      else if (none && EMOJI_CB) { const cb = EMOJI_CB; EMOJI_CB = null; panel.hidden = true; cb(""); }
      else if (close) { EMOJI_CB = null; panel.hidden = true; }
    });
    const search = panel.querySelector("#emoji-search");
    if (search) {
      search.addEventListener("input", () => { if (_emojiCtx) _emojiCtx.query = search.value; refreshEmojiPanel(); syncTabs(); });
      search.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") e.preventDefault(); // 唔好捲頁
      });
    }
    document.body.appendChild(panel);
  }
  panel.hidden = false;
  refreshEmojiPanel();
  const tabsBar = panel.querySelectorAll(".emoji-tab");
  tabsBar.forEach((b) => {
    const on = _emojiCtx && (_emojiCtx.query ? false : b.dataset.emojiTab === _emojiCtx.tab);
    b.classList.toggle("on", !!on);
  });
  const qb = document.getElementById("emoji-search");
  if (qb) { qb.value = ""; requestAnimationFrame(() => qb.focus()); }
}
function pickIntoInput(inputId) {
  openEmojiPicker((emoji) => {
    const el = document.getElementById(inputId);
    if (el) el.value = emoji;
    const src = document.querySelector('input[name="f-iconSource"]');
    if (src) onIconSourceChange("emoji");
  });
}

/* ── 登入頁 ─────────────────────────────────────────────── */
function deniedHTML() {
  const label = (typeof STORE_ROLE_LABELS === "object" && STORE_ROLE_LABELS[ADMIN.role]) || ADMIN.role || "";
  return `
  <div class="login-wrap">
  <div class="admin-card">
    <div class="admin-head">
      <img class="admin-logo" src="/icons/icon-192.png" alt="" />
      <div>
        <h2>${svgIcon("lock")} 呢個帳戶只可以睇公開目錄</h2>
        <div style="font-size:12px;color:var(--muted);margin-top:-2px">已登入${label ? "：" + esc(label) : ""}</div>
      </div>
    </div>
    <div class="banner warn">你可以睇晒全部分頁同未公開項目；但唔可以修改任何資料，亦睇唔到統計。</div>
    <div class="admin-actions" style="margin-top:16px">
      <button class="mini-btn primary full" onclick="ADMIN.close()">${svgIcon("eye")} 返回展示櫃</button>
      <button class="mini-btn danger full" onclick="ADMIN.logout()">登出</button>
    </div>
  </div>
  </div>`;
}

function loginHTML() {
  return `
  <div class="login-wrap">
  <div class="admin-card">
    <div class="admin-head">
      <img class="admin-logo" src="/icons/icon-192.png" alt="" />
      <h2>${svgIcon("lock")} 管理員登入</h2>
    </div>
    <p style="font-size:13px;color:var(--muted);margin:4px 0 12px;line-height:1.5">請輸入管理員密碼以進入後台。</p>
    <div class="admin-lbl">Password / 密碼</div>
    <input id="l-pass" type="password" style="width:100%" placeholder="••••••••" autocomplete="current-password" />
    <div class="admin-actions" style="margin-top:16px">
      <button class="mini-btn primary full" onclick="ADMIN.login()">登入</button>
      <button class="mini-btn full" onclick="ADMIN.close()">返回展示櫃</button>
    </div>
    <div id="l-err" style="color:var(--danger);font-size:13px;margin-top:10px;min-height:1.2em"></div>
  </div>
  </div>`;
}

/* ── 新增/編輯項目 表單 ─────────────────────────────────── */
function tagCheckHTML(checkedTags) {
  return `<div class="tag-check-wrap">` +
    SCOUT_TAGS.map((t) => {
      const on = Array.isArray(checkedTags) && checkedTags.includes(t);
      return `<label class="tag-check ${on ? "on" : ""}">
        <input type="checkbox" id="tag-${esc(t)}" ${on ? "checked" : ""} />
        <span class="tc-box" aria-hidden="true"></span>${esc(t)}</label>`;
    }).join("") + `</div>`;
}

function formHTML() {
  const f = ADMIN.form;
  const edit = !!ADMIN.editId;
  const pages = ADMIN.sites.pages;
  // 編輯時用 item 本身分頁；新增用第一個開放/Apps 分頁
  const selPage = f.page || (pages.find((p) => p.id === "apps") ? "apps" : pages[0].id);
  const cats = ADMIN.catsOfPage(selPage);
  const catInList = cats.some((c) => c.name === f.category);
  return `
  <div class="admin-card">
    <div class="admin-lbl">${edit ? svgIcon("pencil") + " 編輯項目" : svgIcon("plus") + " 新增項目"}</div>
    <div class="admin-row">
      <input id="f-name" placeholder="名稱 *" value="${esc(f.name || "")}" autocomplete="off" />
      <input id="f-url" placeholder="連結 URL *（https://…）" value="${esc(f.url || "")}" inputmode="url" autocomplete="off" />
    </div>
    <div class="admin-lbl">深層連結代號（slug，可選）</div>
    <input id="f-slug" placeholder="例如 hm20c（細楷 a-z、0-9、-）" value="${esc(f.slug || "")}" autocomplete="off" spellcheck="false" />
    <div class="admin-hint">${svgIcon("info")} 分享／複製／QR 會用
      <b>https://scoutappstore.vercel.app/?app=</b>＋呢個代號。細楷 a–z、0–9、-（2–40 字，唔可以 - 開頭／結尾）。
      <b>上架後唔好改</b>（改咗，之前派出去嘅 QR／連結就開唔到）；留空會用系統 id（一樣得，只係 QR 密啲）。</div>
    <div class="admin-row">
      <select id="f-page">
        ${pages.map((p) => `<option value="${esc(p.id)}" ${p.id === selPage ? "selected" : ""}>${esc(p.label)}${p.enabled ? "" : "（關閉中）"}</option>`).join("")}
      </select>
      <select id="f-cat">
        ${cats.map((c) => `<option value="${esc(c.name)}" ${(!edit && f.category === c.name) || (edit && c.name === f.category) ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
        <option value="__new__" ${f.category === "__new__" ? "selected" : ""}>＋ 呢頁新分類…</option>
      </select>
    </div>
    <input id="f-cat-new" placeholder="新分類名稱（喺揀定嘅分頁開新分類）" style="display:${f.category === "__new__" ? "" : "none"};margin-top:8px;min-height:44px;padding:10px 12px;border-radius:12px;border:1px solid var(--border);background:var(--bg);color:var(--text);width:100%" value="${esc(edit && !catInList ? f.category : "")}" />
    <div class="admin-lbl">適用支部（呢個內容係邊個支部用？可剔幾個）</div>
    ${tagCheckHTML(f.tags)}
    <label class="admin-lbl" for="f-custom-tags">自訂標籤（逗號分隔）</label>
    <input id="f-custom-tags" value="${esc((f.tags || []).filter(t => !SCOUT_TAGS.includes(t)).join('、'))}" placeholder="露營、實用工具" />
    <div class="admin-hint">${svgIcon("info")} 公開版一個字就夠：<b>小／幼／童／深／樂</b>（領隊一眼就識），用家可以<b>同時揀幾個支部</b>。
      冇「領袖」呢個選項係刻意嘅 —— 呢度所有工具本身就係畀領隊用，所以「小童軍集會助手」剔<b>小童軍</b>就得；
      剔埋「領袖」只會搞亂篩選（樂行領隊篩「領袖」竟然見到小童軍嘢）。想有領隊專用區，直接把分類改名做「領袖用」。</div>
    <div class="admin-lbl">介紹（公開版面顯示，可選）</div>
    <input id="f-desc" placeholder="介紹…" value="${esc(f.description || "")}" />
    <div class="admin-lbl">圖示來源</div>
    ${iconSourceHTML(f)}
    <div id="f-icon-wrap">
      <div class="admin-row" id="f-emoji-row" style="${iconSourceOf(f) === "emoji" ? "" : "display:none"}">
        <input id="f-icon" placeholder="emoji" value="${esc(f.icon || "")}" style="flex:2" />
        <button class="mini-btn" onclick="pickIntoInput('f-icon')">${svgIcon("art")} 揀圖標</button>
      </div>
      <div class="admin-row" id="f-upload-row" style="${iconSourceOf(f) === "upload" ? "" : "display:none"}">
        <input id="f-icon-url" placeholder="圖片網址 https://… 或上傳後自動填入" value="${esc(f.icon || "")}" style="flex:2" inputmode="url" />
        <label class="mini-btn" style="cursor:pointer;margin:0">${svgIcon("upload")} 上傳圖片<input type="file" accept="image/*" hidden onchange="onIconFilePick(this)" /></label>
      </div>
      <div class="admin-hint" id="f-upload-hint" style="${iconSourceOf(f) === "upload" ? "" : "display:none"}">貼 https 圖片連結，或者撳「上傳圖片」由本機揀一張（自動縮到 192px 內、轉做 data URL，唔使開 storage bucket）。</div>
    </div>
    <div class="admin-row">
      <input id="f-gh" placeholder="GitHub repo（可選）" value="${esc(f.github || "")}" inputmode="url" />
      <input id="f-note" placeholder="內部備註（只有管理見到）" value="${esc(f.note || "")}" />
    </div>
    <label class="vis-lbl ${f.visible !== false ? "on" : ""}">
      <input id="f-visible" type="checkbox" ${f.visible !== false ? "checked" : ""} />
      <span class="switch" aria-hidden="true"></span>
      <span class="vis-txt">${f.visible !== false ? "公開顯示中" : "已隱藏"}</span>
      <span style="font-size:12px;color:var(--muted);font-weight:600">（關 = 收埋呢個項目）</span>
    </label>
    <div class="admin-actions" style="margin-top:12px">
      <button class="mini-btn primary" onclick="ADMIN.submit()">${svgIcon("save")} ${edit ? "儲存" : "加入"}</button>
      ${edit ? '<button class="mini-btn" onclick="ADMIN.cancelEdit()">取消</button>' : ""}
    </div>
  </div>`;
}

/* ── 分頁 + 分類 + 項目 管理列 ──────────────────────────── */

// 表單：揀「圖示來源」後即時切換顯示嘅輸入框
function iconSourceOf(f) {
  if (f.iconSource === "favicon" || f.iconSource === "emoji" ||
      f.iconSource === "upload" || f.iconSource === "none") return f.iconSource;
  if (f.icon && (/^https?:\/\//i.test(f.icon) || /^data:image\//i.test(f.icon))) return "upload";
  if (f.icon && f.icon.length) return "emoji";
  return "favicon";
}
function iconSourceHTML(f) {
  const cur = iconSourceOf(f);
  const opt = (v, label, hint) => `
    <label class="icon-src-opt ${cur === v ? "on" : ""}">
      <input type="radio" name="f-iconSource" value="${v}" ${cur === v ? "checked" : ""} onchange="onIconSourceChange(this.value)" />
      <span class="iso-dot" aria-hidden="true"></span>
      <span class="iso-lbl">${label}</span>
      <span class="iso-hint">${hint}</span>
    </label>`;
  return `<div class="icon-src-row">
    ${opt("favicon", "App 自帶 Logo", "有 GitHub repo 用 repo 頭像，否則用該網站 favicon")}
    ${opt("emoji", "線稿圖標", "由我哋一套 24px 線稿圖標揀（舊 emoji 會自動對應）")}
    ${opt("upload", "上傳圖片／網址", "本機上傳一張圖，或者貼 https 圖片 URL")}
    ${opt("none", "唔用圖標", "直接用我哋全站 Logo")}
  </div>`;
}
function onIconSourceChange(v) {
  document.querySelectorAll(".icon-src-opt").forEach((el) => {
    const inp = el.querySelector("input");
    const on = inp.value === v;
    el.classList.toggle("on", on);
    if (on) inp.checked = true; // 撳咗 picker 揀完都同步返 radio
  });
  const er = document.getElementById("f-emoji-row");
  const ur = document.getElementById("f-upload-row");
  const uh = document.getElementById("f-upload-hint");
  if (er) er.style.display = v === "emoji" ? "" : "none";
  if (ur) ur.style.display = v === "upload" ? "" : "none";
  if (uh) uh.style.display = v === "upload" ? "" : "none";
}

/* 後台上傳 ICON：本機圖片 → canvas 縮到 ≤192px → data URL 填入 #f-icon-url。
   唔使 Supabase storage bucket；store.js resolveIconSource 已識 data:image/ 做 "upload"。
   動態 GIF 會變第一格靜態圖（圖示位細，可接受）。 */
function onIconFilePick(input) {
  const file = input.files && input.files[0];
  input.value = ""; // 同一隻檔重揀都會照觸發 change
  if (!file) return;
  if (!/^image\//.test(file.type)) { alert("請揀圖片檔（PNG／JPG／WebP…）"); return; }
  if (file.size > 5 * 1024 * 1024) { alert("圖片太大（超過 5MB），請先縮細再上傳"); return; }
  const fr = new FileReader();
  fr.onerror = () => alert("讀唔到呢個檔案，再試一次");
  fr.onload = () => {
    const img = new Image();
    img.onerror = () => alert("讀唔到圖片內容，試下換一張 PNG／JPG");
    img.onload = () => {
      const MAX = 192;
      const scale = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const cv = document.createElement("canvas");
      cv.width = w; cv.height = h;
      const ctx = cv.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      let dataUrl = "";
      try { dataUrl = cv.toDataURL("image/webp", 0.85); } catch {}
      if (!dataUrl || !dataUrl.startsWith("data:image/webp")) {
        dataUrl = cv.toDataURL("image/png"); // 舊 browser 唔支援 webp 編碼 → PNG 備援
      }
      if (dataUrl.length > 200 * 1024) {
        alert("縮完都仲太大（>200KB base64），換張細啲／簡單啲嘅圖再試");
        return;
      }
      const el = document.getElementById("f-icon-url");
      if (el) el.value = dataUrl;
      // 同步 radio 去「上傳圖片／網址」並顯示個輸入框
      const radio = document.querySelector('input[name="f-iconSource"][value="upload"]');
      if (radio) { radio.checked = true; onIconSourceChange("upload"); }
      const hint = document.getElementById("f-upload-hint");
      if (hint) hint.textContent = `已上傳：${file.name}（縮到 ${w}×${h}，${Math.round(dataUrl.length / 1024)}KB）。記得撳「儲存」先生效。`;
    };
    img.src = fr.result;
  };
  fr.readAsDataURL(file);
}
// 公開版「已下架」名單只認管理員明確標記（ADMIN.retired），唔認「隱藏」
function isRetiredRow(a) {
  return typeof ADMIN !== "undefined" && ADMIN && typeof ADMIN.isRetired === "function" && ADMIN.isRetired(a);
}
function itemRowHTML(a) {
  // 同公開版一樣：一個字代表一個支部（tooltip 留全名）
  const retired = isRetiredRow(a);
  const tags = a.tags && a.tags.length ? a.tags.map((t) => `<span class="mini-tag" title="${esc(t)}">${esc(scoutTagShort(t))}</span>`).join("") : "";
  const slugBadge = a.slug
    ? `<span class="mini-tag" title="深層連結：https://scoutappstore.vercel.app/?app=${esc(a.slug)}">?app=${esc(a.slug)}</span>`
    : "";
  const icon = appIconHTML(a, "row");
  return `
  <div class="admin-app-row${a.featured ? " featured" : ""}">
    <span style="font-size:18px;line-height:1">${icon}</span>
    <b>${esc(a.name)}</b>
    ${a.featured ? `<span class="feat-tag">${svgIcon("sparkle")} 今期推廣中</span>` : ""}
    ${a.visible === false ? `<span class="lock-tag">${svgIcon("lock")} 隱藏</span>` : ""}
    ${retired ? `<span class="retired-tag">${svgIcon("folder")} 已下架</span>` : ""}
    ${slugBadge}
    ${tags ? `<span class="mini-tag-row">${tags}</span>` : ""}
    <span class="u" title="${esc(a.note || "")}">${esc(a.url)}${!a.slug ? " · 未設代號" : ""}${a.note ? " · " + svgIcon("pin") : ""}${a.clicks ? ` · ${svgIcon("flame")} ${a.clicks} 次` : ""}${a.stars ? ` · ${svgIcon("star")} ${a.stars}` : ""}${a.hearts ? ` · ${svgIcon("heart")} ${a.hearts}` : ""}</span>
    <div class="admin-app-actions">
      <button class="mini-btn primary" data-act="item-open" data-id="${a._id}" title="直連開啟這個 App（不受「隱藏」／分頁開關影響，只係後台見到）">${svgIcon("external")} 直連</button>
      <button class="mini-btn" data-act="item-copy" data-id="${a._id}" title="${a.page === "links" || /^\[網站分享｜/.test(a.description || "") ? "複製原網站連結" : a.visible === false ? "複製深層連結（注意：目前隱藏中，公開後先開到）" : "複製呢個項目嘅 APP STORE 分享連結"}">${svgIcon("link")} 連結</button>
      <button class="mini-btn${a.featured ? " primary" : ""}" data-act="item-feature" data-id="${a._id}" data-dir="${a.featured ? 0 : 1}" title="${a.featured ? "取消今期推廣" : "設為今期推廣（會喺公開版頂部做大圖推薦）"}">${a.featured ? svgIcon("check") + " 推廣中" : svgIcon("sparkle") + " 今期推廣"}</button>
      <button class="mini-btn iconish" data-act="item-move" data-id="${a._id}" data-dir="-1" title="上移">▲</button>
      <button class="mini-btn iconish" data-act="item-move" data-id="${a._id}" data-dir="1" title="下移">▼</button>
      <button class="mini-btn" data-act="item-edit" data-id="${a._id}">編輯</button>
      <button class="mini-btn" data-act="item-hide" data-id="${a._id}">${a.visible === false ? "顯示" : "隱藏"}</button>
      <button class="mini-btn${retired ? " primary" : ""}" data-act="item-retire" data-id="${a._id}" title="${retired ? "清走已下架紀錄並重新公開顯示" : "標記做已下架（只適用於曾經上架嘅項目）；會由書架收起，舊連結會帶去公開版說明"}">${retired ? svgIcon("upload") + " 重新上架" : svgIcon("folder") + " 標記已下架"}</button>
      <button class="mini-btn danger" data-act="item-del" data-id="${a._id}">刪除</button>
    </div>
  </div>`;
}

function pageGroupHTML(p) {
  const cats = p.categories;
  const itemCount = cats.reduce((n, c) => n + c.apps.length, 0);
  const hidden = cats.reduce((n, c) => n + c.apps.filter((a) => a.visible === false).length, 0);
  const catHTML = cats.map((c) => `
    <div class="admin-cat-head">
      <span><span class="cat-ico" style="margin-right:5px">${svgIcon(c.icon)}</span>${esc(c.name)}</span>
      <span class="num-badge">${c.apps.length}</span>
      <span style="flex:1"></span>
      <button class="mini-btn iconish" data-act="cat-move" data-page="${esc(p.id)}" data-name="${esc(c.name)}" data-dir="-1" title="分類上移">▲</button>
      <button class="mini-btn iconish" data-act="cat-move" data-page="${esc(p.id)}" data-name="${esc(c.name)}" data-dir="1" title="分類下移">▼</button>
      <button class="mini-btn" data-act="cat-rename" data-page="${esc(p.id)}" data-name="${esc(c.name)}">改名</button>
      <button class="mini-btn" data-act="cat-icon" data-page="${esc(p.id)}" data-name="${esc(c.name)}">${svgIcon("art")} 圖標</button>
      <button class="mini-btn danger" data-act="cat-del" data-page="${esc(p.id)}" data-name="${esc(c.name)}">刪分類</button>
    </div>
    ${c.apps.map(itemRowHTML).join("") || '<div style="color:var(--muted);font-size:12.5px;padding:6px 12px">（呢個分類仲未有任何項目）</div>'}
  `).join("");

  return `
  <div class="page-block">
    <div class="page-block-head">
      <span class="page-ico">${svgIcon(p.icon)}</span>
      <div class="page-meta">
        <div class="page-title">${esc(p.label)} <span class="num-badge">${cats.length} 分類 · ${itemCount} 項${hidden ? ` · ${svgIcon("lock")}${hidden}` : ""}</span></div>
        <div style="font-size:11.5px;color:var(--muted)">id: ${esc(p.id)}</div>
      </div>
      <span style="flex:1"></span>
      <label class="page-on ${p.enabled ? "on" : ""}">
        <input type="checkbox" ${p.enabled ? "checked" : ""} onchange="ADMIN.togglePage('${esc(p.id)}')" />
        <span class="switch" aria-hidden="true"></span>
        <span class="page-on-txt">${p.enabled ? "開放中" : "已關閉"}</span>
      </label>
    </div>
    ${catHTML}
    <button class="mini-btn" style="margin-top:10px" data-act="page-addcat" data-page="${esc(p.id)}">＋ 呢頁加分類</button>
  </div>`;
}

/* 已下架一覽：管理員一眼睇晒自己標記過嘅項目、一撳還原，唔使逐個分類搵。
   只列 ADMIN.retired（明確 SET 過），唔會列「隱藏中」嘅項目。 */
function retiredPanelHTML() {
  const list = Array.isArray(ADMIN.retired) ? ADMIN.retired : [];
  if (!list.length) return "";
  return `
  <div class="admin-card" style="margin-bottom:12px">
    <div class="admin-lbl">已下架 · ${list.length} 個（曾經上架、由你標記）</div>
    <div class="banner" style="background:var(--accent-soft);color:var(--accent-text);border:1px solid color-mix(in srgb,var(--accent) 30%,transparent)">
      公開版「已下架」專區同舊連結解釋都係跟呢份名單；隱藏中嘅項目唔會自動入嚟。想復活就撳「重新上架」。
    </div>
    ${list.map((r) => {
      const a = (ADMIN.sites && typeof ADMIN.findApp === "function") ? ADMIN.findApp(r.appId) : null;
      return `<div class="admin-app-row">
        <span style="font-size:18px;line-height:1">${svgIcon("folder")}</span>
        <b>${esc(r.name)}</b>
        <span class="retired-tag">已下架</span>
        <span class="retired-tag">要求重新上架：${r.requestCount == null ? "未啟用" : Number(r.requestCount).toLocaleString()} 人次</span>
        ${r.date ? `<span style="font-size:11px;color:var(--muted)">${esc(r.date)}</span>` : ""}
        <div class="admin-app-actions">
          ${a ? `<button class="mini-btn primary" data-act="item-retire" data-id="${esc(a._id)}" title="清走已下架紀錄並重新公開顯示">${svgIcon("upload")} 重新上架</button>` : ""}
        </div>
      </div>`;
    }).join("")}
  </div>`;
}

function manageHTML() {
  // 後台顯示用：連隱藏咗嘅都要報出嚟（公開版就會自動跳過隱藏項目）
  let feat = null;
  for (const p of ADMIN.sites.pages) for (const c of p.categories) {
    const a = c.apps.find((x) => x.featured === true);
    if (a) { feat = { app: a, page: p, cat: c }; break; }
    }
  return `
  ${formHTML()}
  <div class="admin-card">
    <div class="admin-lbl">分頁 ＋ 分類 ＋ 項目 管理</div>
    <div class="banner feat-banner">
      ${feat
        ? `${svgIcon("sparkle")} <b>今期推廣：</b>${esc(feat.app.name)}（${esc(feat.page.label)} › ${esc(feat.cat.name)}）` +
          `—— 會喺公開版頂部做大圖推薦位。${feat.app.visible === false ? "<b>但呢個項目而家係「隱藏」，公開版唔會顯示推薦位。</b>" : ""}` +
          `<br/>想換另一個：撳下面該項目嘅「今期推廣」（全站只有一個，會自動搶走）。`
        : `${svgIcon("sparkle")} <b>今期推廣：</b>未設定 —— 公開版頂部暫時唔會顯示推薦位。撳下面任何項目嘅「今期推廣」即可。`}
    </div>
    <div class="banner" style="background:var(--accent-soft);color:var(--accent-text);border:1px solid color-mix(in srgb,var(--accent) 30%,transparent)">
      每頁可獨立「開放 / 關閉」（開放先至會喺公開版出現）。關閉咗嘅分頁內容仍然保留，隨時可以開返。<br/>
      分類只屬某一個分頁 —— 改/刪分類、加項目都要先揀啱分頁。項目可揀童軍支部標籤（小／幼／童／深／樂），公開版畀用戶多選篩選。<br/>
      ${svgIcon("flame")} 點擊數／${svgIcon("star")} 收藏數／${svgIcon("heart")} 讚好數都係全站累計（公開版每次打開／收藏／讚好會更新），「排行榜」可按呢三項排名（「探索分類」永遠用下面 ▲▼ 排好嘅預設順序）。
    </div>
    ${retiredPanelHTML()}
    ${ADMIN.sites.pages.map(pageGroupHTML).join("")}
  </div>`;
}

/* ── 總覽 ───────────────────────────────────────────────── */
function tilesForCat(cat) {
  return cat.apps.map((a) => {
    const inner = appIconHTML(a, "tile");
    return `
    <a class="tile" href="${esc(a.url)}" title="${esc((a.description || "") + (a.visible === false ? "（隱藏中）" : ""))}" target="_blank" rel="noopener">
      ${a.visible === false ? `<span class="lock-tag" style="position:absolute;top:2px;right:2px;z-index:2">${svgIcon("lock")}</span>` : ""}
      <div class="tile-icon">${inner}</div>
      <div class="tile-name">${esc(a.name)}</div>
      ${(a.tags && a.tags.length) ? `<div class="tile-tags">${a.tags.map((t) => `<span title="${esc(t)}">${esc(scoutTagShort(t))}</span>`).join("")}</div>` : ""}
      ${a.description ? `<div class="tile-desc">${esc(a.description)}</div>` : ""}
    </a>`;
  }).join("");
}

function allViewHTML() {
  let total = 0, pub = 0, hidden = 0;
  const enabled = ADMIN.sites.pages.filter((p) => p.enabled);
  const html = enabled.map((p) => {
    const catsHtml = p.categories.map((c) => {
      const shown = c.apps.filter((a) => a.visible !== false);
      total += shown.length; hidden += c.apps.length - shown.length; pub += shown.length;
      return shown.length ? `
      <div class="sec-head" style="margin-top:14px">
        <span class="cat-ico">${svgIcon(c.icon)}</span>
        <h2>${esc(c.name)}</h2><span class="num">${shown.length}</span>
      </div>
      <div class="grid">${tilesForCat({ ...c, apps: shown })}</div>` : "";
    }).join("");
    return catsHtml
      ? `<div class="page-sublabel">${esc(p.label)}</div>${catsHtml}`
      : `<div class="page-sublabel">${esc(p.label)} <span style="color:var(--muted)">（未有內容）</span></div>`;
  }).join("");

  return `
  <div class="admin-card">
    <div class="banner ok">公眾版面預覽：${pub} 公開 · ${hidden} 隱藏（${svgIcon("lock")}）· ${ADMIN.sites.pages.filter((p) => p.enabled).length} 個開放分頁。</div>
    <div style="font-size:12.5px;color:var(--muted);margin-bottom:4px">關閉咗嘅分頁唔會顯示喺下面。</div>
    ${html || '<p style="color:var(--muted);font-size:13px;padding:12px 0">所有分頁都未開放／未有內容</p>'}
  </div>`;
}

/* ── 統計 ───────────────────────────────────────────────── */
function analyticsUnavailableHTML(message, detail) {
  return `<div class="analytics-empty"><div class="analytics-empty-ico">${svgIcon("chart")}</div><b>${esc(message)}</b>${detail ? `<small>${esc(detail)}</small>` : ""}</div>`;
}

function analyticsAppRows() {
  const rows = [];
  for (const p of (ADMIN.sites?.pages || [])) for (const c of (p.categories || [])) {
    for (const a of (c.apps || [])) rows.push({ ...a, pageLabel: p.label, categoryLabel: c.name });
  }
  return rows.sort((a, b) => Number(b.clicks || 0) - Number(a.clicks || 0) || String(a.name || "").localeCompare(String(b.name || ""), "zh-HK"));
}

function analyticsDateLabel(date) {
  const m = String(date || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${Number(m[2])}/${Number(m[3])}` : String(date || "—");
}

function analyticsHTML(data, opts) {
  const d = data || {};
  const demo = !!(opts && opts.demo);   // Demo 模式冇訪客統計，但 ⭐／❤️／🔥 照計
  const apps = analyticsAppRows();
  const totalClicks = apps.reduce((n, a) => n + Number(a.clicks || 0), 0);
  const totalStars = apps.reduce((n, a) => n + Number(a.stars || 0), 0);
  const totalHearts = apps.reduce((n, a) => n + Number(a.hearts || 0), 0);
  const daily = Array.isArray(d.daily) ? d.daily : [];
  const maxDaily = Math.max(1, ...daily.map((x) => Number(x.visitors || 0)));
  const maxClicks = Math.max(0, ...apps.map((a) => Number(a.clicks || 0)));
  const dailyHTML = daily.length
    ? `<div class="analytics-bars" aria-label="近 30 日每日獨立訪客">${daily.map((x) => {
        const visitors = Number(x.visitors || 0);
        const height = visitors ? Math.max(8, Math.round(visitors / maxDaily * 100)) : 3;
        return `<div class="analytics-bar-col" title="${esc(analyticsDateLabel(x.date))}：${visitors.toLocaleString()} 人"><span class="analytics-bar-value">${visitors || ""}</span><div class="analytics-bar" style="height:${height}%"></div><small>${esc(analyticsDateLabel(x.date))}</small></div>`;
      }).join("")}</div>`
    : '<div class="analytics-no-data">近 30 日暫時未有入站記錄。</div>';
  const appHTML = apps.length
    ? `<div class="analytics-app-list">${apps.map((a, i) => {
        const clicks = Number(a.clicks || 0);
        const width = maxClicks ? Math.max(clicks ? 4 : 0, Math.round(clicks / maxClicks * 100)) : 0;
        return `<div class="analytics-app-row">
          <span class="analytics-app-rank">${String(i + 1).padStart(2, "0")}</span>
          ${appIconHTML(a, "row")}
          <div class="analytics-app-copy"><b>${esc(a.name || "未命名項目")}</b><small>${esc(a.pageLabel)} · ${esc(a.categoryLabel)}${a.visible === false ? " · 已隱藏" : ""}</small><span class="analytics-click-track"><i style="width:${width}%"></i></span></div>
          <strong>${clicks.toLocaleString()}<small> 次</small></strong>
        </div>`;
      }).join("")}</div>`
    : '<div class="analytics-no-data">暫時未有任何 App 項目。</div>';
  // ⭐ 收藏 ＋ ❤️ 讚好：逐個 App 排（收藏多行先，收藏一樣就比讚好）
  const favRows = [...apps].sort((a, b) =>
    Number(b.stars || 0) - Number(a.stars || 0) ||
    Number(b.hearts || 0) - Number(a.hearts || 0) ||
    String(a.name || "").localeCompare(String(b.name || ""), "zh-HK"));
  const maxStars = Math.max(0, ...favRows.map((a) => Number(a.stars || 0)));
  const maxHearts = Math.max(0, ...favRows.map((a) => Number(a.hearts || 0)));
  const favHTML = favRows.length
    ? `<div class="analytics-app-list">${favRows.map((a, i) => {
        const st = Number(a.stars || 0);
        const ht = Number(a.hearts || 0);
        const wStar = maxStars ? Math.max(st ? 4 : 0, Math.round(st / maxStars * 100)) : 0;
        const wHeart = maxHearts ? Math.max(ht ? 4 : 0, Math.round(ht / maxHearts * 100)) : 0;
        return `<div class="analytics-app-row">
          <span class="analytics-app-rank">${String(i + 1).padStart(2, "0")}</span>
          ${appIconHTML(a, "row")}
          <div class="analytics-app-copy"><b>${esc(a.name || "未命名項目")}</b><small>${esc(a.pageLabel)} · ${esc(a.categoryLabel)}${a.visible === false ? " · 已隱藏" : ""}</small><span class="analytics-fav-track"><i class="trk-star" style="width:${wStar}%"></i><i class="trk-heart" style="width:${wHeart}%"></i></span></div>
          <div class="analytics-fav-nums"><span class="num-star">${svgIcon("star")} ${st.toLocaleString()}</span><span class="num-heart">${svgIcon("heart")} ${ht.toLocaleString()}</span></div>
        </div>`;
      }).join("")}</div>`
    : '<div class="analytics-no-data">暫時未有任何 App 項目。</div>';

  return `<div class="analytics-wrap">
    <div class="analytics-toolbar"><div><h3>${svgIcon("chart")} 訪客、點擊、收藏同讚好統計</h3><p>公開版每次入站會以隨機匿名識別碼去重；唔會記錄 IP 或個人資料。</p></div><button type="button" class="mini-btn" onclick="ADMIN.loadAnalytics()">${svgIcon("refresh")} 更新</button></div>
    ${demo ? `<div class="banner warn">${svgIcon("warning")} Demo 模式：訪客統計只會喺 Supabase 模式記錄；下面嘅點擊／收藏／讚好係本機累積數。</div>` : ""}
    <div class="analytics-kpis">
      ${demo ? "" : `
      <div class="analytics-kpi"><span>${svgIcon("users")} 累計獨立訪客</span><b>${Number(d.totalVisitors || 0).toLocaleString()}</b><small>跨日期去重</small></div>
      <div class="analytics-kpi"><span>${svgIcon("calendar")} 今日訪客</span><b>${Number(d.todayVisitors || 0).toLocaleString()}</b><small>香港時間</small></div>
      <div class="analytics-kpi"><span>${svgIcon("calendar")} 近 7 日訪客</span><b>${Number(d.last7Visitors || 0).toLocaleString()}</b><small>跨日期去重</small></div>`}
      <div class="analytics-kpi"><span>${svgIcon("flame")} App 總點擊</span><b>${totalClicks.toLocaleString()}</b><small>${apps.length} 個項目累計</small></div>
      <div class="analytics-kpi"><span>${svgIcon("star")} 全站收藏</span><b>${totalStars.toLocaleString()}</b><small>全站累計收藏</small></div>
      <div class="analytics-kpi"><span>${svgIcon("heart")} 全站讚好</span><b>${totalHearts.toLocaleString()}</b><small>全站累計讚好</small></div>
    </div>
    ${demo ? "" : `<section class="analytics-section"><div class="analytics-section-head"><h4>近 30 日入站趨勢</h4><span>每日獨立訪客</span></div>${dailyHTML}</section>`}
    <section class="analytics-section"><div class="analytics-section-head"><h4>每個 App 點擊數</h4><span>由高至低 · ${apps.length} 個</span></div>${appHTML}</section>
    <section class="analytics-section"><div class="analytics-section-head"><h4>${svgIcon("star")} 收藏 ＋ ${svgIcon("heart")} 讚好</h4><span>每個 App · 收藏排先</span></div>${favHTML}</section>
    <p class="analytics-note">${demo ? "" : `統計由 ${Number(d.visitorDays || 0).toLocaleString()} 個「訪客日」組成；同一人換裝置／清除瀏覽器資料會被當作新訪客。`}App 點擊數、收藏數、讚好數都係全站累計（公開版每次打開／收藏／讚好就 ±1），沿用現有數字，唔會因加上統計功能而歸零。</p>
  </div>`;
}

/* ── 主渲染 ─────────────────────────────────────────────── */
function renderAdmin() {
  const el = document.getElementById("admin-content");
  const sb = getSB();

  if (ADMIN.denied) {
    el.innerHTML = deniedHTML();
    return;
  }
  if (!ADMIN.authed) {
    el.innerHTML = loginHTML();
    const pass = document.getElementById("l-pass");
    if (pass) { pass.focus(); pass.addEventListener("keydown", (e) => { if (e.key === "Enter") ADMIN.login(); }); }
    return;
  }
  if (!ADMIN.sites) {
    el.innerHTML = '<div class="admin-card" style="text-align:center;color:var(--muted)">載入中…</div>';
    return;
  }

  el.innerHTML = `
  <div class="admin-card">
    <div class="admin-head">
      <img class="admin-logo" src="/icons/icon-192.png" alt="" onclick="goldfingerClick()" />
      <div>
        <h2>${svgIcon("gear")} 管理面板</h2>
        <div style="font-size:12px;color:var(--muted);margin-top:-2px">分頁／分類／項目管理 · SCOUT APP STORE</div>
      </div>
    </div>
    ${sb
      ? '<div class="banner ok">已連接 Supabase — 改動即時生效，所有人都見到</div>'
      : `<div class="banner warn">${svgIcon("warning")} Demo 模式：改動只存喺呢部裝置。配置方法見 README.md</div>`}
    <div id="review-panel"></div>
    <div class="tab-bar">
      ${ADMIN.canEdit ? `<button type="button" class="tab-btn ${ADMIN.tab === "manage" ? "on" : ""}" onclick="ADMIN.setTab('manage')">${svgIcon("tools")} 管理</button>` : ""}
      <button type="button" class="tab-btn ${ADMIN.tab === "all" ? "on" : ""}" onclick="ADMIN.setTab('all')">${svgIcon("eye")} 總覽</button>
      ${ADMIN.canStats ? `<button type="button" class="tab-btn ${ADMIN.tab === "analytics" ? "on" : ""}" onclick="ADMIN.setTab('analytics')">${svgIcon("chart")} 統計</button>` : ""}
    </div>
    ${ADMIN.tab === "manage" && ADMIN.canEdit ? manageHTML()
      : ADMIN.tab === "analytics" && ADMIN.canStats ? '<div class="admin-card" id="analytics-panel"></div>'
      : allViewHTML()}
    <div class="admin-actions">
      ${ADMIN.canEdit ? `
      <button type="button" class="mini-btn" onclick="ADMIN.doExport()">${svgIcon("upload")} 備份</button>
      <button type="button" class="mini-btn" onclick="ADMIN.doRestore()" title="上傳 backup 完整覆蓋">${svgIcon("refresh")} 還原</button>
      <button type="button" class="mini-btn" onclick="ADMIN.doQR()">${svgIcon("qr")} QR</button>
      <button type="button" class="mini-btn" onclick="ADMIN.refreshIcons()" title="外部 app 換咗 logo 但商店仲顯示舊圖？撳呢個即刻重新抓（會繞過 CDN／Google／瀏覽器快取）">${svgIcon("refresh")} 重新抓取圖標</button>
      <button type="button" class="mini-btn danger" onclick="ADMIN.resetAll()" title="清空所有並建立預設模板">${svgIcon("warning")} 一鍵重設</button>
      ` : ""}
      <span class="spacer"></span>
      <button type="button" class="mini-btn primary full" onclick="ADMIN.close()">${svgIcon("check")} 完成</button>
      ${sb && ADMIN.authed ? '<button type="button" class="mini-btn danger" onclick="ADMIN.logout()">登出</button>' : ""}
    </div>
  </div>`;

  if (ADMIN.canEdit && typeof loadReviews === "function") loadReviews();
  if (ADMIN.tab === "analytics" && ADMIN.canStats) ADMIN.loadAnalytics();

  // 新增/編輯項目：分頁 → 分類 連動
  const pageSel = document.getElementById("f-page");
  const catSel = document.getElementById("f-cat");
  if (pageSel) {
    pageSel.onchange = () => {
      const page = pageSel.value;
      const cats = ADMIN.catsOfPage(page);
      catSel.innerHTML = cats.map((c) => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join("") +
        '<option value="__new__">＋ 呢頁新分類…</option>';
      catSel.onchange();
    };
  }
  if (catSel) {
    catSel.onchange = () => {
      const nc = document.getElementById("f-cat-new");
      if (nc) nc.style.display = catSel.value === "__new__" ? "" : "none";
    };
  }
}
