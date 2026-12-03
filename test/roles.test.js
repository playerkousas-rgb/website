/* 成員角色（viewer／editor／analyst／admin）回歸測試
   運行：node test/roles.test.js

   鎖住三件事：
   1) 角色由 Supabase app_metadata 讀，admin email 白名單仍然有效（唔會鎖死舊 admin）
   2) viewer 嘅「睇晒」只係前端呈現；SQL 嘅隱藏列讀取只放有角色嘅人，
      匿名／統計／寫入嘅界線冇放鬆
   3) #member 登入入口同角色 gating 唔會被日後改版靜靜移除
*/
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

const storeSrc = read("store.js");
const adminSrc = read("admin.js");
const appSrc = read("app.js");
const html = read("index.html");
const sql = read("migrations/20261203-store-roles.sql");

/* ── 1) SQL：角色 helpers 同 policy 界線 ─────────────────────── */
assert.match(sql, /create or replace function public\.store_role\(\)/i, "要有 store_role()");
assert.match(sql, /create or replace function public\.is_store_member\(\)/i, "要有 is_store_member()");
assert.match(sql, /create or replace function public\.can_edit_catalogue\(\)/i, "要有 can_edit_catalogue()");
assert.match(sql, /create or replace function public\.can_view_stats\(\)/i, "要有 can_view_stats()");
assert.match(sql, /create or replace function public\.can_view_hidden\(\)/i, "要有 can_view_hidden()");
assert.match(sql, /create or replace function public\.is_store_viewer\(\)/i, "要有 is_store_viewer()（成員 PIN 帳戶）");
assert.match(sql, /create or replace function public\.store_me\(\)/i, "要有 store_me()（前端問角色）");
assert.match(sql, /viewer@skwscout\.org\.hk/, "viewer 帳戶 email 要同 api/admin-login.js 一致");
assert.match(sql, /can_view_hidden\(\)[\s\S]{0,260}is_store_viewer\(\)/i, "can_view_hidden() 要認得成員 PIN 帳戶");

// 舊 admin 帳戶唔可以因為加角色而被鎖死
assert.match(sql, /ai@skwscout\.org\.hk/, "is_store_admin() 要保留原本 email 白名單");
assert.match(sql, /'admin'\s*,\s*'editor'/, "editor 角色要計入 can_edit_catalogue");
assert.match(sql, /'admin'\s*,\s*'analyst'/, "analyst 角色要計入 can_view_stats");
assert.match(sql, /'admin'\s*,\s*'editor'\s*,\s*'viewer'/, "viewer 要計入 can_view_hidden");

// 匿名只可以讀 visible = true；有角色先讀到隱藏列
assert.match(
  sql,
  /create policy "public catalogue" on public\.apps\s+for select\s+using \(visible = true or public\.can_view_hidden\(\)\)/i,
  "apps 嘅公開讀取 policy 要係 visible = true OR can_view_hidden()"
);
assert.doesNotMatch(
  sql,
  /create policy "public catalogue" on public\.apps[\s\S]{0,200}using \(true\)/i,
  "apps 唔可以無條件畀匿名讀晒（隱藏資料唔可以變公開）"
);

// 寫入只限 admin／editor
assert.match(sql, /using \(public\.can_edit_catalogue\(\)\) with check \(public\.can_edit_catalogue\(\)\)/i,
  "目錄寫入 policy 要綁 can_edit_catalogue()");

// 統計只限 admin／analyst
assert.match(sql, /create policy "admin read site visits" on public\.site_visits[\s\S]{0,120}can_view_stats\(\)/i,
  "site_visits 讀取要綁 can_view_stats()");
assert.match(sql, /if not public\.can_view_stats\(\) then raise exception '未獲授權'/i,
  "get_site_analytics() 要綁 can_view_stats()");

console.log("✓ SQL：角色 helpers、隱藏列、寫入、統計界線正確");

/* ── 2) store.js：角色解析 ＋ viewer 目錄呈現 ───────────────── */
function fakeEl(id) {
  return {
    id, hidden: true, innerHTML: "", textContent: "", value: "", dataset: {},
    style: { setProperty() {} }, offsetHeight: 40, offsetTop: 0,
    classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
    querySelector() { return null; }, querySelectorAll() { return []; },
    addEventListener() {}, setAttribute() {}, getAttribute() { return null; },
    appendChild() {}, focus() {}, scrollIntoView() {}
  };
}
const els = {};
const ctx = {
  document: {
    documentElement: { dataset: { theme: "dark" }, style: { setProperty() {} } },
    getElementById(id) { return els[id] || (els[id] = fakeEl(id)); },
    querySelector() { return null; }, querySelectorAll() { return []; },
    addEventListener() {}, createElement() { return fakeEl("c"); }
  },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  location: { hash: "", href: "http://x/", pathname: "/", search: "" },
  window: { addEventListener() {}, scrollTo() {}, location: { href: "http://x/" } },
  navigator: {}, console, setTimeout, clearTimeout, fetch: () => Promise.resolve({ ok: true })
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(storeSrc + "\n;this.__store = { roleFromSession, applyMemberCatalogueView, loadStoreRole, resetStoreRole, isMember, canEditCatalogue, canViewStats, canViewHidden };", ctx);
const S = ctx.__store;

assert.equal(S.roleFromSession(null), "", "未登入 → 冇角色");
assert.equal(S.roleFromSession({ user: { app_metadata: { role: "viewer" } } }), "viewer", "app_metadata.role = viewer");
assert.equal(S.roleFromSession({ user: { app_metadata: { role: "VIEWER" } } }), "viewer", "角色大小寫要正規化");
assert.equal(S.roleFromSession({ user: { app_metadata: {}, email: "ai@skwscout.org.hk" } }), "admin", "舊 admin email 要有 fallback");
assert.equal(S.roleFromSession({ user: { app_metadata: { role: "owner" } } }), "", "未知角色一律當冇權限");

function sampleSites() {
  return {
    pages: [
      { id: "apps", enabled: true, categories: [
        { name: "A", apps: [{ name: "公開", visible: true }, { name: "隱藏", visible: false }] }
      ] },
      { id: "cards", enabled: false, categories: [
        { name: "B", apps: [{ name: "圖卡", visible: false }] }
      ] },
      { id: "ppt", enabled: false, categories: [] }
    ]
  };
}

// editor：公開版面保持原狀（隱藏項目仍然靠後台總覽睇）
vm.runInContext('STORE_ROLE = "editor"', ctx);
let s = S.applyMemberCatalogueView(sampleSites());
assert.equal(s.pages.length, 3, "editor 唔應該改動分頁清單");
assert.equal(s.pages[0].categories[0].apps[1].visible, false, "editor 嘅公開版面仍然過濾隱藏項目");

// viewer：全部分頁開放、隱藏項目當公開、空分頁收起
vm.runInContext('STORE_ROLE = "viewer"', ctx);
assert.equal(S.canViewHidden(), true, "viewer 要可以讀 hidden");
assert.equal(S.canEditCatalogue(), false, "viewer 唔可以改目錄");
assert.equal(S.canViewStats(), false, "viewer 唔可以睇統計");
s = S.applyMemberCatalogueView(sampleSites());
assert.equal(s.pages.length, 2, "viewer 唔應該見到完全冇項目嘅空白分頁");
assert.equal(s.pages[0].categories[0].apps[1].visible, true, "viewer 要見到隱藏項目");
assert.equal(s.pages[1].enabled, true, "viewer 要見到未開放分頁");
assert.equal(s.pages[1].categories[0].apps[0].visible, true, "viewer 要見到未開放分頁入面嘅隱藏項目");

// analyst：只統計，唔會順便睇晒目錄
vm.runInContext('STORE_ROLE = "analyst"', ctx);
assert.equal(S.canViewStats(), true, "analyst 要可以睇統計");
assert.equal(S.canEditCatalogue(), false, "analyst 唔可以改目錄");
assert.equal(S.canViewHidden(), false, "analyst 唔應該讀到隱藏項目");

console.log("✓ store.js：角色解析、viewer 睇晒、analyst 只統計");

/* ── 3) admin.js：成員登入＋角色 gating ─────────────────────── */
assert.match(adminSrc, /function isMemberRoute\(\)/, "要有 #member 路由");
assert.match(adminSrc, /const MEMBER = \{/, "要有 MEMBER 登入物件");
assert.match(adminSrc, /signInWithPassword/, "editor／analyst 仍然可以用 Supabase Auth 電郵＋密碼");
assert.match(adminSrc, /app_metadata\.role/, "要把角色來源寫清楚（app_metadata.role）");
assert.match(adminSrc, /account: "viewer"/, "成員 PIN 登入要經 /api/admin-login（唔好將 PIN 寫入前端邏輯）");
assert.match(adminSrc, /MEMBER\.loginPin\(\)/, "要有成員 PIN 登入方法");
assert.match(adminSrc, /VIEWER_PW/, "要講清楚成員 PIN 由 VIEWER_PW 環境變數提供");
assert.match(adminSrc, /this\.canEdit = role === "admin" \|\| role === "editor"/, "後台要分 canEdit");
assert.match(adminSrc, /this\.canStats = role === "admin" \|\| role === "analyst"/, "後台要分 canStats");
assert.match(adminSrc, /if \(ADMIN\.denied\) \{\s*el\.innerHTML = deniedHTML\(\)/, "viewer 入 #admin 要見到「只可以睇」提示，唔好彈登入框");
assert.match(adminSrc, /if \(!panel \|\| !this\.authed \|\| !this\.canStats\) return;/, "冇統計權限唔可以 call analytics RPC");

console.log("✓ admin.js：成員登入、角色 gating、viewer 拒絕提示");

/* ── 4) index.html / app.js：入口同載入次序 ────────────────── */
assert.match(html, /id="foot-member"/, "底欄要有成員入口");
assert.match(html, /if \(isMemberRoute\(\)\) \{[\s\S]{0,240}MEMBER\.render\(\);/, "goRoute 要處理 #member");
assert.match(html, /location\.hash = "member"/, "成員入口要跳去 #member");
assert.match(appSrc, /function syncMemberUI\(\)/, "要有底欄成員狀態同步");
assert.match(appSrc, /await loadStoreRole\(\);[\s\S]{0,200}trackSiteVisit\(\)/, "main() 要先載入角色，再決定記唔記訪客數");

console.log("✓ index.html / app.js：成員入口、路由、角色先於統計載入");

/* ── 5) 成員 PIN 帳戶：store_me() fallback ＋ /api/admin-login ── */
(async () => {
  // store.js：session 冇 app_metadata.role 時，問 store_me() 拎角色
  ctx.getSB = () => ({
    auth: { getSession: async () => ({ data: { session: { user: { email: "viewer@skwscout.org.hk", app_metadata: {} } } } }) },
    rpc: async (name) => { assert.equal(name, "store_me", "角色 fallback 要 call store_me()"); return { data: "viewer" }; }
  });
  assert.equal(await S.loadStoreRole(true), "viewer", "成員 PIN 帳戶要靠 store_me() 認出 viewer");
  assert.equal(S.canViewHidden(), true);
  assert.equal(S.canEditCatalogue(), false);
  assert.equal(S.canViewStats(), false);
  S.resetStoreRole();

  // /api/admin-login：viewer 用 VIEWER_PW，唔使 ADMIN_PIN
  const handler = require("../api/admin-login");
  const originalFetch = global.fetch;
  const mkRes = () => ({ headers: {}, status(c) { this.code = c; return this; }, setHeader(k, v) { this.headers[k] = v; return this; }, send(b) { this.body = JSON.parse(b); } });
  const req = async (body) => {
    const res = mkRes();
    await handler({ method: "POST", headers: { host: "preview.example", origin: "https://preview.example", "x-forwarded-for": "viewer-test" }, body }, res);
    return res;
  };
  const saved = { ...process.env };
  delete process.env.ADMIN_PIN;
  delete process.env.ADMIN_EMAIL;
  delete process.env.ADMIN_AUTH_PASSWORD;
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_ANON_KEY = "test";
  delete process.env.VIEWER_PW;
  delete process.env.VIEWER_AUTH_PASSWORD;
  // 未設 VIEWER_PW：輸入嘅密碼直接當 viewer 帳戶嘅 Supabase 密碼
  let directCalls = 0;
  global.fetch = async (url, options) => {
    directCalls++;
    assert.equal(JSON.parse(options.body).email, "viewer@skwscout.org.hk");
    assert.equal(JSON.parse(options.body).password, "member-password");
    return { ok: false, json: async () => ({}) };
  };
  assert.equal((await req({ account: "viewer", password: "member-password" })).code, 401, "Supabase 拒絕就係 401");
  assert.equal(directCalls, 1, "未設 VIEWER_PW 都要試用輸入密碼換 session");

  process.env.VIEWER_PW = "viewer-pass";
  process.env.VIEWER_AUTH_PASSWORD = "server-only-viewer";
  let calls = 0;
  global.fetch = async (url, options) => {
    calls++;
    const body = JSON.parse(options.body);
    assert.equal(body.email, "viewer@skwscout.org.hk");
    assert.equal(body.password, "server-only-viewer");
    assert.equal(options.headers.apikey, "test");
    return { ok: true, json: async () => ({ access_token: "va", refresh_token: "vr", user: { password: "never" } }) };
  };
  assert.equal((await req({ account: "viewer", password: "wrong" })).code, 401);
  assert.equal(calls, 0, "錯 PIN 唔應該打 Supabase");
  const ok = await req({ account: "viewer", password: "viewer-pass" });
  assert.equal(ok.code, 200);
  assert.deepEqual(ok.body, { access_token: "va", refresh_token: "vr" });
  assert.equal(calls, 1);

  global.fetch = originalFetch;
  for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
  Object.assign(process.env, saved);

  console.log("✓ 成員 PIN：store_me() fallback、免 env 直換 session、VIEWER_PW 驗證");
  console.log("\n✅ roles 測試全部通過");
})().catch((e) => { console.error(e); process.exitCode = 1; });
