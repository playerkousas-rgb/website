// 簡單 offline cache：展示櫃本體可以離線打開（app 本身當然要上網）
// v33：排行榜加入「最新上架」；保留分數達 100 才顯示數字
// v20：升級 cache 版本 → activate 時自動清走舊 cache（scout-tools-v19 等），
//      解決「打開先見舊版殘留、之後先跳新版」嘅問題。
//      以後改咗 core 檔案想令用戶即刻用上新版，就 +1 個數。
//      v19 = 手機版標籤收細（支部一個字／排序得 emoji／分類短名）＋ 今期主打默認收起
//      v20 = 「適用級別」改叫「適用支部」＋支部篩選改做可多選（OR）＋分類 chips 識轉行
//      v21 = 瘦身版：icon PNG 壓縮（612K→172K 視覺不變）＋ Supabase CDN 鎖版本＋SRI
//      v23 = App Store 式 tile 漸變底＋提交按鈕移右上角＋footer 收做一行＋後台可本機上傳 ICON
//      v24 = 刪走商店介紹區（market-intro 太占位置）＋排行榜分數滿 100 先顯示
//      v25 = 全站改名「SCOUT APP STORE」＋副標題改「好工具，讓童軍生活更精彩。」
//      v26 = 排行榜三指標（🔥點擊／⭐收藏／❤️讚好）＋項目加心心＋探索分類走排序列
//            ＋「我的收藏」搬入搜尋行＋分類標籤改純文字＋「提交作品」按鈕改名
//      v28 = 投稿同時登記去 Scout Admin（Google Sheet＋電郵通知）＋表單加選填聯絡電郵／電話
//      v29 = UI重構：APP卡片移除支部標籤、新增心(收藏)星(支持)分享3按鈕、安裝提示收進設置modal、底部Instagram欄改版
//      v30 = 頂部「回報／意見」改為本站表格，並對接 Scout Admin
//      v31 = 回報 payload 對齊 Scout Admin 官方 widget.js（獨立姓名／聯絡欄及完整類型）
//      v32 = 修復「全部 APP 顯示唔到」：boot script 搬到 </body> 之前（#ig-qr-btn 原本喺
//            script 之下 → TypeError 殺死 goRoute()/main()），兼全部按鈕加 null-check
//      v34 = 修「入站閃屏」（主題搶先套用＋manifest 啟動色對齊深色預設）
//            ＋底欄「連結／教學工具」未開放就顯示佔位，唔再兜底曬出商店分類
//      v35 = 後台加入訪客／App 點擊統計，公開版送出匿名入站記錄
//      v36 = 手機版修「有啲掣睇唔到」：header 動作掣識轉行、分頁導覽識轉行、
//            底欄細字行唔再 overflow:hidden 切走 QR／edit、tile 3 粒掣收窄到放得落；
//            支部篩選改成 chip（未揀中性／揀咗 accent＋✓／已揀 N 個＋✕ 清除）；
//            今期主打通知預覽內文改用該項目嘅「介紹」
//      v37 = 圖示統一：⭐ 收藏／❤️ 讚好（底欄「收藏」由 ❤️ 改 ⭐，APP 卡片收藏掣改星星）
//            ＋後台「📊 統計」加 ⭐ 收藏數／❤️ 讚好數（Demo 模式都睇到）
//      v38 = 新增「🌐 網站分享」及「📚 教材分享」獨立入口與表單（支援雲端連結、匿名分享、支部快選）
//      v39 = 修「圖標冇換」：外部 app icon 加 ?v= cache-busting（store.js）、
//            /api/favicon 支援 ?refresh=1/?debug=1、edge 快取由 7 日縮到 1 日；
//            本站圖標補齊 9 個檔（favicon.ico/16/32/apple-touch/maskable/og-image）
//      v40 = 設計統一（readme design-review house rules）：去漸層／去光暈／去英文
//            eyebrow／單一金色 accent（同 9 個圖標一致）＋ DESIGN.md 設計語言
//      v45 = 深層連結（/?app=<slug>）：分享／複製／QR／卡片 href 一律指返 APP STORE，
//            唔再派子站網址；排行榜同「今期主打」改開詳情 sheet（唔再直跳子站）；
//            後台可填 slug（留空 fallback 用 id）
//      v44 = 深色主題再提亮一級（底色 #12141c → #1f2430、卡面 #1d2231 → #2b3141，
//            因為用戶話「深色版太暗」)；theme-color／manifest 底色同 --bg 綁定，lint 驗一致
//      v51 = 成員角色（viewer／editor／analyst）：viewer 登入後睇晒隱藏項目，
//            但改唔到資料、睇唔到統計；角色存喺 Supabase app_metadata
//      v43 = 色版活潑化（對象係青少年）：6 隻分類色（貨架／卡片／chip／底欄）、
//            頂部彩色條、排行榜金銀銅、深色底提亮；預設主題跟系統
//      v42 = 全站圖示去 emoji 化：一套 24px 線稿圖標（store.js ICON_PATHS／svgIcon）
//            ＋ 舊 emoji 自動對應（EMOJI_TO_ICON）＋ 後台圖標選擇器（存 "i:key"）
//      v41 = ROUND 2 App Store 版面：分類貨架（橫滑→2/3 欄）＋大卡＋詳情 sheet
//            ＋統一線稿分類圖標；排行榜改直立列表；今期主打加大的 icon、刪假通知卡
//      v46 = 修 Vercel 建置閘門 + 後台自主管理補齊（每行顯示 ?app= 代號、一撳複製連結、
//            備份還原保留 slug、代號撞名中文提示、URL 漏寫 https:// 自動補齊）
//      v47 = 置頂公告細條（書架位置有限，鼓勵讚好／收藏鍾意嘅 App，ANNOUNCEMENT 控制文案）
//      v48 = 「已下架」專區（管理員後台逐個 SET，必要條件：曾經上過架）＋
//            舊 ?app= 連結自動帶去該說明，唔再淨係「搵唔到呢個 App」
//      v49 = 修「投稿／回報彈窗閂唔到」：✕ 由 absolute 改做 sticky 標題列 44px 圓掣
//            （彈窗高過視窗時舊位置會捲出畫面外，手機完全撳唔到）＋撳背景都可閂
//      v50 = 修 iPhone 上 ✕ 縮入狀態欄（WiFi／電量）撳唔到：彈窗、詳情 sheet、
//            設定／分享 modal 全部扣住 safe-area（dvh + margin），
//            ＋ syncSafeInsets() 實測 env()，量到 0 就補保守值
const CACHE = 'scout-tools-v51';
const ASSETS = ['/', '/index.html', '/manifest.webmanifest', '/store.js', '/admin.js', '/app.js', '/market.js', '/market.css', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  if (e.request.url.endsWith('/apps.json')) return; // 永遠用最新版，唔入 cache
  if (e.request.url.endsWith('/sw.js')) return; // sw 本身要跟網絡，先至有新部署時自動更新
  // 頁面殼（HTML 導覽）行 network-first 並強制 no-cache：
  // 唔好俾瀏覽器 HTTP cache 攞住舊 index.html（「舊版殘留」主因之一）
  let pathname = "";
  try { pathname = new URL(e.request.url).pathname; } catch {}
  if (pathname.startsWith("/api/")) return;
  const isShell = e.request.mode === "navigate" || /\/(index\.html)?\/?$/.test(pathname);
  e.respondWith(
    // 核心 JS 行 network-first：有新部署即刻攞新版本（舊版行 cache-first，
    // 上網正常時永遠唔會更新 store.js/admin.js，導致後台改極都好似冇效）
    fetch(e.request, isShell ? { cache: "no-cache" } : undefined)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
