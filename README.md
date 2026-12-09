# SCOUT APP STORE（前身：童軍小工具）

一個 PWA「分類展示櫃」：將 童軍 Apps／學習圖卡／簡報／有用連結 全部用**分頁**分開，
每個分頁內再按**分類**排列，一個入口打開全部。可以「加入主畫面」裝做手機 App。

每個「項目」基本上都係一個**連結**（App、圖卡、PPT、網站都可以係一條 link），
可以揀 1–5 個 **童軍支部標籤**（小童軍／幼童軍／童軍／深資童軍／樂行童軍）。
公開版嗰列叫 **「適用支部」**：桌面出全名（小童軍），手機冇位就收做**一個字**
（小／幼／童／深／樂；全名仍然係 DB／搜尋／篩選用嘅真相，tooltip 同無障礙讀仲係全名）。
篩選係**多選**：同時揀「小＋幼」= 兩個支部嘅項目一齊顯示（OR），撳多次同一個就取消，
**揀咗嘅支部會變成 accent 漸層＋✓**（未揀係中性外殼），行尾有「已揀 N 個 · ✕ 清除」，
篩選會記住（重開頁面還在，轉分頁即清空）。

冇「領袖」呢個選項係刻意嘅：呢度所有工具本身就係畀領隊用，標籤只回答
「呢個內容係邊個支部用」——「小童軍集會助手」剔 `小童軍` 就得，唔使（亦都唔想）
連帶剔「領袖」，否則樂行領隊篩「領袖」會見到成排唔屬自己支部嘅嘢。
想有領隊專用區？直接把**分類**改名做「領袖用」就正。

## 四個分頁

| 分頁 id | 顯示名 | 預設 | 內容 |
|---|---|---|---|
| `apps` | 小工具 Apps | ✅ 開放 | 童軍 app（含三分類：電子進度紀錄 / 小工具 / 小遊戲） |
| `cards` | 學習圖卡 | 關閉 | 學習圖卡（全部用連結） |
| `ppt` | PPT 簡報 | 關閉 | 簡報（全部用連結） |
| `links` | 有用連結 | 關閉 | 其他有用連結 |

> 分頁同分頁入面嘅**每個項目**都可以獨立開放／關閉：
> 後台「開放分頁」✓ → 該分頁先喺公開版出現；
> 每個項目再各自 ✓「公開顯示」，先至逐個顯示。
> 圖卡／PPT／連結 都係透過後台加一條**連結**上去。

## 🔖 圖標：本站會攞最大嗰張

**APP 端冇額外要求** —— 真理倉 `docs/33` 已經規定所有 APP 有齊 9 檔（包 512），本站一定會攞大圖。

想知詳情（點解以前會「化開」、外部連結點降級）睇 [`ICON-STANDARD.md`](ICON-STANDARD.md)。

自檢工具（喺任何 APP repo 根目錄跑，零依賴）：

```bash
node scripts/check-icon-set.mjs --html
```

會逐項核對 9 個必要檔、尺寸、`<head>` 嘅 link、manifest、maskable 安全區、檔案大小預算。

### 外部連結點算？

第三方網站我哋控制唔到，可能只得 16px favicon。網站依次試
「佢自己最大 favicon → GitHub 頭像 460 → Google s2 256」，
**全部都細過 64px 就顯示字母牌**（分類色底 + 名稱首字），唔會硬放大成一嚿糊。

## 檔案結構

| 檔案 | 用途 |
|---|---|
| `index.html` | 頁面本體（樣式＋啟動 boot；一般唔使改） |
| `apps.json` | 預設模板／備用清單（配置好 Supabase 後以 DB 為準） |
| `store.js` | ⭐ 數據層 — **Supabase 配置填呢度**（`SUPABASE_CONFIG`）；兼預設模板 `makeDefaultSite()` |
| `admin.js` | 管理面板邏輯 |
| `app.js` | 公開版面渲染（分頁＋分類＋支部多選篩選） |
| `api/notify-admin.js` | ⭐ 投稿「多送一份」去 Scout Admin（Google Apps Script：登記 Sheet＋電郵通知管理員）；Vercel serverless |
| `api/favicon.js` | ⭐ 伺服器端 favicon（Vercel serverless）—— 用 Chrome 分頁標籤嗰個原理，自己攞別站 HTML 讀 `<link rel="icon">` |
| `dev-server.mjs` | 本地 dev server（靜態＋`/api/favicon`，同 Vercel 行為一致） |
| `manifest.webmanifest` | PWA 配置 |
| `sw.js` | Service worker（離線可開） |
| `icons/` | 桌面圖標 **9 個檔齊**（favicon.ico／16／32、apple-touch-icon、icon-192／512、maskable 192／512、og-image）—— 規格見 readme `docs/33`，重生用 `bash scripts/make-icons.sh` |
| `package.json` | 極簡腳本：`npm run check`／`build`／`preview` —— **刻意零 dependencies** |
| `vercel.json` | 鎖死部署設定（framework null／build `npm run build`／輸出＝根目錄），唔靠 Vercel 自動偵測 |
| `.vercelignore` / `.gitignore` | 部署／commit 排除清單 —— 防死重上傳 Vercel（**test/、scripts/ 唔准擋**，build 閘門用得到） |
| `migrations/` | 手動執行嘅 SQL 升級（唔會上線，`.vercelignore` 已擋）；投稿相關見 `20260925-submission-contact.sql`；訪客統計見 `20261004-analytics.sql`；已下架名單見 `20261119-retired-apps.sql`；成員角色見 `20261203-store-roles.sql` |
| `scripts/` | `lint.js`（防增肥＋**圖標標準**守護）＋ `verify-assets.js`（部署清單核對）＋ `make-icons.sh`（一次過出 9 個圖標），零依賴 |
| `AUDIT.md` | 對照 readme（真理倉）嘅審閱報告：五大鐵律、G11 圖標標準、差距與優先次序 |
| `DESIGN.md` | ⭐ 設計語言唯一真理（顏色 40/30/20/10、字階 6 級、圓角 2 級、禁止清單）—— 改 UI 之前必讀 |
| `LICENSE` | MIT（2026-11-06 定案） |
| `OPTIMIZATION.md` | ⭐ 瘦身紀錄＋防增肥守則 —— **加套件／加圖片之前必讀** |

## 部署（Vercel）

1. 成個資料夾 push 上 GitHub repo
2. vercel.com → Add New → Project → Import repo → Deploy
3. 完成。之後每次 push 自動重新部署
4. `api/` 內嘅 function 會自動部署做 serverless（`/api/favicon`），唔使特別設定。

> **本地預覽**：`node dev-server.mjs`（預設 http://localhost:8080）。
> 用咗 `/api/favicon`，所以本地同 Vercel 行為一樣。單測：`node test/favicon.test.js`。

## 設計語言（DESIGN.md）

UI 跟 readme `design-review` 19 條 house rules，唯一真理係 [`DESIGN.md`](DESIGN.md)：

- **一隻 accent**：金色（深色 `#e8c87a`／淺色 `#b3821a`），同 9 個圖標（暖黑底 + 金線徽章）一致。
- **冇漸層、冇光暈、冇英文 eyebrow**：層次靠字階同留白；`npm run lint` 第 9 條會攔住退步。
- **顏色配比 40/30/20/10**：底 40／面 30／字＋線 20／金 10。
- **圓角只 2 級**：卡片 16、控制項 10；間距 4 的倍數。

改 UI 之前：讀 `DESIGN.md` → 改 → `npm run build` → 390／768／1440 親眼望一次（本 repo 冇截圖工具，唔准扮望過）。

## 管理員點用（網址尾加 `#admin`）

登入後兩個分頁：

- **🛠 管理**
  - 頂部表單：**＋ 新增項目** —— 揀 **分頁** ＋ **分類**，填 名稱＋連結，
    㨂 **適用支部**（可多選）、介紹、emoji 圖示（有揀選器）、GitHub、內部備註、
    「公開顯示」開關。揀「＋ 呢頁新分類…」可以直接喺該分頁開新分類。
  - 「分頁＋分類＋項目 管理」：
    - 每個分頁一個 block，右上 **開放/關閉** 開關控制成個分頁
    - 分類列有 ▲▼排序、**改名**、**🎨 emoji**、**刪分類**（連帶刪入面所有項目）
    - 每頁可以「＋ 呢頁加分類」（用 emoji 揀選器揀 icon）
    - 每頁嘅項目逐行 **📣 今期推廣**／▲▼／編輯／隱藏／**標記已下架**（或「重新上架」）／刪除
- **👀 總覽** —— 同公開版一樣嘅預覽，檢查公眾見到咩

### 📣 今期推廣（App Store 式推薦位）

公開版頂部有一個「今期主打」推薦位，**默認收起**：淨返一條
「今期主打 · 項目名」細條，唔食手機版面；用家有興趣撳一下先展開大圖
（邊個揀過收埋／展開會記住喺 `localStorage`）。推廣邊個項目**完全由後台控制**：

1. `#admin` → 🛠 管理 → 搵到想推廣嘅項目 → 撳 **「📣 今期推廣」**
2. 該項目即刻變成推薦位；按钮轉做 **「✅ 推廣中」**，撳多次就取消
3. **全站只可以有一個** —— 撳第二個會自動搶走，唔使人手取消舊嗰個
4. 管理頁頂部有 banner 顯示目前推廣緊邊個（連隱藏咗嘅都會報出嚟並警告）

推薦位嘅圖示／標題／介紹／連結全部自動攞該項目嘅資料；
hero 內嗰張「推送通知」預覽卡嘅**內文都係該項目嘅「介紹」**
（`spotlightPreviewMsg()`；只有項目冇填介紹先用 `SPOTLIGHT.preview.msg` 後備句 ——
以前係寫死「📢 有新通告：本週活動安排已更新」，推廣邊個都一樣）；
展開後下面嘅徽章係**真實數據**：`⭐ N 人收藏`、`🎖 支部標籤`（一個字）。
**點擊數 `🔥` 刻意唔顯示** —— 主打多數係啱啱推出嘅新項目，嗰時係 0，晒出嚟難睇。
hero 右上角仲有一粒 **🔗 分享掣**：用 Web Share API 分享該項目，裝置唔支援就自動複製連結。

> 未設定任何今期推廣 → 推薦位自動收埋，下面嘅工具列表亦唔會朦朧。
> 需要 DB 有 `featured` 欄（見下方 SQL）；未加欄位㩒落去會彈出提示同嗰句 SQL。
> 徽章／按鈕嘅**文案**、`collapsedByDefault`（默認收起）、`showStars`（要不要顯示收藏數）
> 都改 `index.html` boot script 入面嘅 `SPOTLIGHT` 物件。

### 已下架（曾經上過架先算）

公開版底部有一條「**已下架**」細條，撳一下展開名單；底欄都有捷徑。
用意係：之前用開某個工具、書籤／QR 仲指住佢嘅用戶，唔好以為網站壞咗 ——
內文只講「**已下架、唔係故障**」，**唔寫原因**（想知多啲可以睇返置頂公告）。

> ⚠️ **首要條件：曾經上過架。** `apps.visible = false`（隱藏中）**唔等於**已下架 ——
> 一大批隱藏列係從未公開嘅內容。所以名單**唔會自動由隱藏列推斷**，
> 只可以由管理員喺後台逐個 SET。每筆紀錄都有 `listed_at`（上架時間）做憑據。

**管理員點 SET**：`#admin` → 🛠 管理 → 項目列 → **「標記已下架」**
（該項目會即刻由書架收起）；想復活就撳同一個位嘅 **「重新上架」**，
或者對住已下架項目撳「顯示」，兩者都會清走紀錄並重新公開。
管理頁頂亦有 **「已下架一覽」**，一眼睇晒自己標記過嘅項目、一撳還原，唔使逐個分類搵。
就算喺**編輯表單**直接剔返「公開顯示」儲存，系統都會自動清走已下架紀錄，
唔會出現「書架見到、專區又話已下架」嘅矛盾狀態。
如果個項目**已經係隱藏**，標記前會多一重確認，要管理員明確確認「佢係曾經上架、
唔係從未公開」先准標記，避免誤列。

> 想保留舊連結嘅解釋，就**用「標記已下架」而唔好撳「刪除」**：
> `retired_apps.app_id` 係 `on delete cascade`，刪走 `apps` 嗰列會連已下架紀錄一齊清走。

**舊連結會自動帶去解釋**：`/?app=<slug>` 對唔到書架、但對到已下架名單 →
清走 query、自動展開專區、highlight 該項目、toast「⋯已下架，唔係故障」；
打錯 slug／現役 App 嘅行為完全不變（見 `DEEPLINK.md` 契約）。

| 位置 | 內容 |
|---|---|
| `migrations/20261119-retired-apps.sql` | 新表 `public.retired_apps`＋RLS（anon 只讀、管理員先寫到）；**只放代號／名／日期**，唔放 url／內部備註，`apps` 原有 RLS 一個字都冇改 |
| `store.js` | `loadRetired()`／`adminSetRetired()`；未跑 migration 會靜靜返 `[]`，唔會白屏 |
| `index.html` | 專區 markup／樣式／`RETIRED_COPY`（改文案只改呢度） |
| `app.js` | `renderRetired()`、`handleDeepLink()` 嘅已下架分支 |
| `admin.js` | 每列「標記已下架／重新上架」掣＋「曾經上架」確認 |
| `test/retired.test.js` | 鎖住「隱藏 ≠ 已下架」、舊連結解釋、後台確認守則、migration RLS |

### 🏆 排行榜（🔥 最多人點擊／⭐ 最多人收藏／❤️ 最受歡迎）

「排行榜」視圖入面有一列指標掣：**🔥 最多人點擊｜⭐ 最多人收藏｜❤️ 最受歡迎**。
「探索分類」**冇排序列** —— 永遠用後台 ▲▼ 排好嘅預設順序（排名嘅嘢全部集中喺排行榜）。
手機版（<560px）只見到三個 emoji **🔥｜⭐｜❤️**（撳住有提示），省返成排位。

- `clicks` —— 每次喺公開版打開項目就 `+1`（`bump_clicks` RPC，舊站已自動累計）
- `stars` —— 每次 ⭐ 收藏 `+1`、取消 `-1`（`bump_stars` RPC）；全站累計，唔係個人
- `hearts` —— 每個項目星星下方仲有粒 ♡（❤️ 讚好），每次讚好 `+1`、取消 `-1`（`bump_hearts` RPC）
- 同分按名稱排序；排行榜分數達 100 才顯示數字；「最新上架」按上架時間由新至舊排列
- 「⭐ 我的收藏」喺搜尋欄嗰行（唔再係分類 chip）：係每個人自己嘅清單（存瀏覽器），同全站 `stars` 並存

> **圖示約定（全站統一，唔好改錯）**：
> **⭐ = 收藏**（APP 卡片嘅收藏掣、底欄「收藏」、「最多人收藏」排行榜、⭐ N 人收藏徽章）
> ｜ **❤️ = 讚好**（APP 卡片嘅讚好掣、「最受歡迎」排行榜、❤️ N 人讚好徽章）
> 之前 APP 卡片用咗 ❤️ 做收藏，但底欄同排行榜用 ⭐，睇落好怪 —— 而家兩邊都係星星。

> `clicks`／`stars`／`hearts` 都**唔使**理會 migration 都會安全（未加欄位就自動甩走再存）；
> 但要「最受歡迎」有真實數據，就要跑 `migrations/20260924-hearts.sql`（`hearts` 欄＋`bump_hearts`）。

### 📊 後台統計（新增）

登入 `#admin` 後撳 **📊 統計**，可以睇：

- **累計獨立訪客／今日訪客／近 7 日訪客**；
- 近 30 日每日入站趨勢；
- **每個 App 的累計點擊數**，包括隱藏中的項目，並按由高至低排列；
- **⭐ 全站收藏數 ＋ ❤️ 全站讚好數**（KPI），同埋逐個 App 嘅收藏／讚好排名
  （金條＝收藏、紅條＝讚好，收藏多行排先，收藏一樣先比讚好）。

> ⭐／❤️ 數字係 `apps.stars`／`apps.hearts` 累計欄位（公開版每次收藏／讚好就 ±1），
> 唔會因升級統計功能而歸零。
> **Demo 模式**（未駁 Supabase）冇訪客統計，但 🔥 點擊／⭐ 收藏／❤️ 讚好照樣顯示。

要啟用入站人數統計，喺 Supabase SQL Editor 執行一次
`migrations/20261004-analytics.sql`（要先執行 `migrations/20260924-market.sql`）。
網站公開版只會呼叫受限 RPC，瀏覽器先產生隨機匿名識別碼；資料庫唔會保存 IP、User-Agent、姓名或其他個人資料。
同一瀏覽器清除資料、換瀏覽器／裝置會被當作新訪客，所以係匿名「獨立訪客」估算，唔係精確真人數。App 點擊數沿用 `apps.clicks` 累計欄位，唔會因升級統計而歸零。

### 📱 手機版：標籤點收細（同一個掣，細屏短、大螢幕全名）

三列 chips（分頁導覽／適用支部／分類）都係「同一個掣、兩套文字」，
由 CSS 切換（`index.html` 最尾嗰個 `@media (max-width: 559.98px)`）：

| 位置 | 手機版（<560px） | 桌面版 |
|---|---|---|
| 分頁導覽 | 🧰 小工具（‹ › 收埋，全部分頁直接睇到） | 🧰 小工具 Apps（另有 ‹ ›） |
| 適用支部（可多選） | 一個字：小／幼／童／深／樂 | 全名：小童軍／幼童軍…（tooltip 同全名） |
| 排行榜指標（只在排行榜） | 🔥／⭐／❤️／🆕 | 🔥 最多人點擊／⭐ 最多人收藏／❤️ 最受歡迎／🆕 最新上架 |
| 分類 chips | 純文字短名（`catShort()`） | 純文字全名 |

**分類 chips 唔會再俾人截**：`flex-wrap: wrap` —— 一行放唔低就轉第二行
（以前得返一行橫捲，「小工具」之後幾個永遠睇唔到）。sticky 高度由 `measurePanes()`
實測，寫入 `--chip-h`，所以 `section` 嘅 `scroll-margin-top` 永遠啱。

**分類 chips 係純文字**：emoji 圖示會阻位，所以抽走咗；「⭐ 我的收藏」都唔再係 chip，
搬咗入搜尋欄嗰行（撳入收藏視圖時粒掣會高亮）。

**未撳 ≠ 已撳**：支部／排行榜 chip 未揀時用**中性外殼**（`--bg-card` + 灰字），
揀咗先變 accent 漸層；支部嗰個再**加一個 ✓**，同埋行尾出「已揀 N 個 · ✕ 清除」，
行頭有 `🔍 適用支部：`／`🏆 排行榜：` 同「可多選」提示，
避免一睇以為已經揀咗、唔知可以撳，亦一睇就知自己揀咗邊個支部（舊版係灰字＋一條幼底線，
手機上根本睇唔出）。

### 📱 手機版：唔會再有掣睇唔到／撳唔到

以前手機有幾個位會「無聲切走」啲掣，全部改咗（回歸鎖喺 `test/labels.test.js`）：

| 位置 | 以前 | 而家 |
|---|---|---|
| header 動作掣（提交作品／回報／安裝／主題） | 標題欄可以縮到 0，掣被擠出螢幕右邊 | 標題欄最窄留 150px，唔夠位**成排掣轉第二行**，一定睇得到撳得到 |
| 分頁導覽（4 個分頁＋‹ ›） | `overflow-x: auto` 橫捲，尾幾個分頁／‹ › 喺螢幕外 | 手機**轉行**顯示＋收埋 ‹ ›（全部分頁一眼睇晒） |
| 底欄細字行（IG／QR／版權／edit） | `flex-wrap: nowrap` ＋ `overflow: hidden` → QR 同 **edit（入後台）** 被切走 | 收走裝飾文字（童軍工具·教學）、版權識縮＋刪節號，**掣永遠留低**，真係放唔晒就轉行 |
| tile 下面 3 粒掣（收藏／讚好／分享） | 3 粒要 ~100px，但手機一格 tile 得 ~76px → 凸出去疊住隔籬 | 收窄 gap／padding（手機 61px、桌面 80px），**永遠喺格仔入面** |

`catShort()`（喺 `store.js`）嘅規則：≤4 字原樣顯示 → 削走括號內容 →
長過 4 字就削冇資訊量嘅修飾詞（電子／系統／平台／管理／Apps…）→ 仲長就截 6 字加「…」。
**想完全控制縮寫？後台將分類改名做你想見嘅短名即可**（≤4 字就原樣顯示，唔會再被削）。


其他按鈕：📤 備份｜♻️ 還原（完整覆蓋）｜🔳 QR｜**⚠️ 一鍵重設**｜登出

### 圖示來源（每個項目有 4 選 1）

新增 / 編輯項目時，揀「圖示來源」：

| 選項 | 行為 | 適用場景 |
|---|---|---|
| 🌐 **App 自帶 Logo**（預設） | 自動攞該 app 自己個站嘅 favicon，順序：① 我哋 `/api/favicon`（同 Chrome 分頁標籤一樣自己讀該站 HTML）→ ② 有 GitHub repo 欄就用 repo 主人頭像（站台冇 icon 時嘅後備）→ ③ Google s2 → ④ 全站 Logo。**每一條 URL 都帶 `?v=` cache-busting**（換咗 logo 即時見新圖） | 對外連結到自己嘅 Vercel/網站，最方便 |
| 😀 **Emoji** | 由你揀一個字符 | 自家內部工具、快速標記 |
| 🖼 **上傳圖片／圖片網址** | 後台直接由本機上傳圖片（自動縮到 192px 內、壓做 data URL），或者貼一張 https 圖片連結 | 想用特定 PNG / 設計過嘅 logo |
| 🚫 **不用** | 直接用我哋全站 Logo | 想統一一個 brand |

> 舊資料冇 `icon_source` 欄位會自動推測：icon 係 https URL 或 `data:image/…`（後台上傳）視為「上傳圖片」；
> 其他非空字串視為「Emoji」；空字串視為「App 自帶 Logo」—— 行為兼容唔使人手改。

### 🌐 自動 favicon 係點做嘅（Chrome 嗰個原理）

Chrome 分頁標籤識顯示 ICON，係因為佢**自己攞咗成頁 HTML**，然後：
讀 `<link rel="icon">` → 揀最啱尺寸 → 冇就試 `/favicon.ico`。

我哋個站係「另一個網站」，瀏覽器受 **CORS** 限制讀唔到別站 HTML，
所以放咗一個 Vercel serverless function（`api/favicon.js`）做同一件事：

1. 伺服器攞該站 HTML（https 唔通轉 http，跟重定向）
2. 搵所有 `<link rel="icon">`（包括 `shortcut icon` / `apple-touch-icon`），
   按「PNG 優先、32–128px 最啱 64px tile」打分揀最佳
3. 冇 link 或圖 404 → 讀該站 PWA manifest 嘅 icon → 再試 `/favicon.ico`
4. 都冇 → 回 404，前端 `<img>` 自動行備援：GitHub 頭像 → Google s2 → 全站 Logo

**快取策略（2026-11-06 收緊）**

| 情況 | 回應 header | 幾時見到新圖 |
|---|---|---|
| 平時 | `max-age=3600, s-maxage=86400, stale-while-revalidate=86400` | 最多 1 日（舊版 7 日） |
| 帶 `?v=…`（前端每次都帶） | `no-store, max-age=0` | **即時**（連上游都 `no-cache`） |
| 失敗（404） | `no-store` | 下次即刻再試，唔會爛足 7 日 |

查「點解仲係舊圖」：開 `https://scoutappstore.vercel.app/api/favicon?host=<app 網域>&debug=1`，
會回 JSON（`via` 話你知係經 `<link rel=icon>`／manifest／favicon.ico 攞到，`checkedAt` 係檢查時間）。

### ⚠️ 一鍵重設（清空 + 建立預設模板）

登入後撳「一鍵重設」會**完整清空** DB／本機嘅所有分類同項目，並建立預設模板：

- 4 個分頁（Apps 開放；圖卡／PPT／連結 關閉，等你之後逐個開）
- `apps` 分頁三分類：**電子進度紀錄 / 小工具 / 小遊戲**（全部空，等你加內容）

> 因為而家後台連「刪分類」都做到，你可以自己逐個刪；
> 但最乾淨係直接「一鍵重設」。會問兩次先執行，不可逆。

### 童軍支部標籤（用戶篩選）

- 固定五個：小童軍、幼童軍、童軍、深資童軍、樂行童軍（**冇「領袖」**，見上文解釋）
- 加項目時可㨂多個；公開版該分頁下方會出現「🔍 適用支部」一排掣，
  桌面顯示全名、手機顯示一個字（小／幼／童／深／樂），**可以同時揀幾個**（OR）
- 揀咗嘅支部變 accent 漸層＋✓（未揀係中性外殼），行尾出現「已揀 N 個 · ✕ 清除」；
  篩選記住喺 `localStorage`
  （`scout-tag-filter`，含所屬分頁，轉分頁會清空），搜尋／分類/排序全部疊加（AND）
- tile 下會顯示一個字嘅支部小標籤（`title` 留全名）
- 搜尋欄（`搜尋支部／分類／項目…`）打全名或者一個字都揾到

### 金手指改密碼（隱藏）

登入後連點 Logo 20 次開改密碼（冇任何按鈕提示）。或去
Supabase Dashboard → Authentication → Users → 重置。

## ⚙️ 首次建表 / 舊站升級（Supabase）

> 未行下面 SQL 前，後台/公開版會自動當「apps 單頁」運作（舊資料會塞入 apps 分頁），
> 唔會整冧個站；行完 SQL 後再入 `#admin` 撳一次「一鍵重設」就有乾淨嘅新版。

Supabase → SQL Editor → 貼以下 SQL → Run（冚辦掂，可直接連跑）：

```sql
-- 0) 先保證三張表存在（全新 / 已存在都唔會整爛）
create table if not exists pages (
  id text primary key,
  label text not null,
  icon text,
  enabled boolean not null default true,
  sort_order int not null default 0
);
create table if not exists categories (
  name text not null,
  icon text,
  page text not null default 'apps',
  sort_order int not null default 0
);
create table if not exists apps (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  url text not null,
  description text,
  icon text,
  icon_source text, -- 'favicon' (預設) / 'emoji' / 'upload' / 'none'
  github text,
  note text,
  category text not null default '其他',
  page text not null default 'apps',
  tags text[],
  visible boolean not null default true,
  clicks int not null default 0,
  stars int not null default 0,
  hearts int not null default 0,
  featured boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- 1) 舊表補新欄位（分頁 + 童軍支部標籤 + 圖示來源 + 今期推廣）
alter table categories add column if not exists page text not null default 'apps';
alter table apps add column if not exists page text not null default 'apps';
alter table apps add column if not exists tags text[];
alter table apps add column if not exists icon_source text;
alter table apps add column if not exists stars int not null default 0;
alter table apps add column if not exists hearts int not null default 0;
alter table apps add column if not exists featured boolean not null default false;

-- 2) 分類改用「(page, name)」組合主鍵，先可以每個分頁獨立用同名分類
alter table categories drop constraint if exists categories_pkey;
alter table categories add primary key (page, name);

-- 3) 開啟 RLS（冚 bar）
alter table pages enable row level security;
alter table categories enable row level security;
alter table apps enable row level security;

-- 4) 讀寫權限：任何人都可讀；只有登入嘅 admin 可寫
drop policy if exists "public read pages" on pages;
create policy "public read pages" on pages for select using (true);
drop policy if exists "public read categories" on categories;
create policy "public read categories" on categories for select using (true);
drop policy if exists "public read apps" on apps;
create policy "public read apps" on apps for select using (true);

drop policy if exists "admin insert pages" on pages;
create policy "admin insert pages" on pages for insert to authenticated with check (true);
drop policy if exists "admin update pages" on pages;
create policy "admin update pages" on pages for update to authenticated using (true);
drop policy if exists "admin delete pages" on pages;
create policy "admin delete pages" on pages for delete to authenticated using (true);

drop policy if exists "admin insert categories" on categories;
create policy "admin insert categories" on categories for insert to authenticated with check (true);
drop policy if exists "admin update categories" on categories;
create policy "admin update categories" on categories for update to authenticated using (true);
drop policy if exists "admin delete categories" on categories;
create policy "admin delete categories" on categories for delete to authenticated using (true);

drop policy if exists "admin insert apps" on apps;
create policy "admin insert apps" on apps for insert to authenticated with check (true);
drop policy if exists "admin update apps" on apps;
create policy "admin update apps" on apps for update to authenticated using (true);
drop policy if exists "admin delete apps" on apps;
create policy "admin delete apps" on apps for delete to authenticated using (true);

-- 5) 點擊數（公開頁每次打開項目會調用）
create or replace function bump_clicks(p_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update apps set clicks = clicks + 1 where id = p_id;
$$;

-- 6) 收藏數（公開頁 ⭐ 收藏／取消會調用；p_delta 传 1 或 -1）
create or replace function bump_stars(p_id uuid, p_delta int default 1)
returns void
language sql
security definer
set search_path = public
as $$
  update apps set stars = greatest(0, stars + p_delta) where id = p_id;
$$;

-- 7) 讚好心數（公開頁 ♡ 讚好／取消會調用；p_delta 传 1 或 -1）
create or replace function bump_hearts(p_id uuid, p_delta int default 1)
returns void
language sql
security definer
set search_path = public
as $$
  update apps set hearts = greatest(0, hearts + p_delta) where id = p_id;
$$;
```

### 建 admin 帳號（如果未建）

Dashboard → Authentication → Users → Add user → 填假 email（例 `ai@skwscout.org.hk`）、
勾 **Auto-confirm user**、設密碼。呢個密碼就係管理面板登入密碼。

### 填配置

將項目資料填入 `store.js` 頂部 `SUPABASE_CONFIG`（現已預填）：

```js
const SUPABASE_CONFIG = {
  url: "https://xxxx.supabase.co",
  anonKey: "eyJhbGci...",
  adminEmail: "ai@skwscout.org.hk"
};
```

部署後入 `#admin` 打密碼登入 → 撳一次「⚠️ 一鍵重設」建立預設模板 → 開始加內容。

安全說明：`anon key` 係公開嘅；真正保護嚟自 Row Level Security ——
未登入只能讀，寫唔到。

## Admin 帳號同密碼備忘

- 密碼**唔喺**靜態代碼入面，喺 Supabase 用戶資料庫，同部署無關。
- 預設共用管理員帳號：`ai@skwscout.org.hk`（`#admin` 打 PIN 登入）。
- 收回權限 = 改密碼（舊 session 約 1 小時內自動到期）。
- 想加「只睇唔改、冇統計」嘅人？見下面「成員角色」。

## 成員角色（viewer／editor／analyst）

同一個網站、同一個 Supabase，可以開**有部分權限**嘅帳戶。
角色嘅真相喺資料庫（RLS），前端只係唔顯示唔應該見嘅掣。

`viewer` 最簡單嘅開法係「**成員密碼**」：
喺 Supabase 開一個固定帳戶 `viewer@skwscout.org.hk`，將佢嘅密碼當成員密碼；
成員喺 `/#member` 打密碼就登入 —— **唔使入 Dashboard 改 metadata，亦唔使加 Vercel env**。
想「成員密碼」同 Supabase 密碼分開，先至加 `VIEWER_PW`／`VIEWER_AUTH_PASSWORD`。
進階角色（editor／analyst）先用 `app_metadata.role`。

| 角色 | 睇目錄 | 睇隱藏項目 | 改目錄／審核投稿 | 睇統計 | 備份／還原／重設 |
|---|---|---|---|---|---|
| `admin` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `editor` | ✅ | ✅ | ✅ | ❌ | ❌ |
| `analyst` | ✅（只已上架） | ❌ | ❌ | ✅ | ❌ |
| `viewer` | ✅ | ✅ | ❌ | ❌ | ❌ |
| 匿名訪客 | ✅（只已上架） | ❌ | ❌ | ❌ | ❌ |

> ⚠️ 三樣嘢分工：**SQL**（角色＋隱藏項目嘅讀取權）、**Supabase viewer 帳戶**（真正出 session）、
> **`VIEWER_PW`**（可選嘅 PIN 閘）。淨係設 `VIEWER_PW` 係唔會 work 嘅；
> SQL 同帳戶兩樣都一定要有，`VIEWER_PW` 反而可以唔設。

`viewer` 就係「**睇晒但唔可以管理、唔可以睇統計**」：登入後公開版面會顯示
全部分頁（包括後台未開放嘅）同所有 `visible = false` 嘅項目；
但 RLS 唔會放行任何寫入，`get_site_analytics()` 亦會直接 `raise '未獲授權'`。

### 一次性設定（viewer，最簡單）

1. 喺 Supabase SQL Editor 執行 `migrations/20261203-store-roles.sql`
   （可重跑；唔會刪資料，亦唔會將隱藏項目變成公開）。
2. Dashboard → **Authentication → Users → Add user**：
   - Email：`viewer@skwscout.org.hk`（固定；同 SQL／`api/admin-login.js` 一致）
   - Password：**你畀成員嘅「成員密碼」**（建議 8+ 字元）
   - 勾 **Auto-confirm user**
3. 完成 —— **唔使加任何 Vercel 環境變數**。
4. 成員去 `https://<你嘅網域>/#member`，只打**成員密碼**就登入
   （底欄亦有一個細小嘅「成員登入」掣）。管理員仍然用 `#admin`＋PIN。
5. （建議）Dashboard → Authentication → Providers → Email → **關閉公開註冊**。
   就算有人自己註冊，冇角色都讀唔到隱藏項目、寫唔到任何嘢。

> 🔐 呢個做法係「Supabase 帳戶密碼 = 成員密碼」：成員只知道共用密碼，
> 但角色永遠係 viewer，寫唔到嘢、睇唔到統計。
> 想 Supabase 密碼保密（成員只知 PIN），就喺 Vercel 加：
>
> | 變數 | 值 |
> | --- | --- |
> | `VIEWER_PW` | 成員打嘅 PIN（建議 8+ 字元） |
> | `VIEWER_AUTH_PASSWORD` | 第 2 步嘅 Supabase 密碼（成員唔會見到） |
>
> 換密碼 = 改 Supabase 用戶密碼（如用 `VIEWER_PW` 就改 env＋redeploy）。
> 想逐個人分開帳戶／審計邊個改過嘢，先用下面嘅進階角色。

### 進階角色（editor／analyst）

1. Dashboard → Authentication → Users → Add user（Auto-confirm）。
2. 該用戶 **Raw App Meta Data** 填：

   ```json
   { "role": "editor" }
   ```

   可用值：`admin`、`editor`、`analyst`、`viewer`。
   角色只可以喺呢度（或 service role）改；`user_metadata` 用戶自己改得，**唔可以**用嚟做權限。
3. 去 `/#member` → 撳「用電郵登入」，輸入電郵＋密碼。
4. 改角色之後要重新登入（JWT cache，最多 1 小時）。

### 行為細節

- **viewer 登入後**：分頁開關當全部開放；`visible = false` 當公開；
  完全冇項目嘅空白分頁會收埋。`?app=<slug>` 亦開得到隱藏項目。
- **admin／editor 登入後**：公開版面維持原狀（唔會因為登入咗就見到未上架項目）；
  隱藏項目照舊喺 `#admin` →「總覽」睇。
- **viewer 撳 `#admin`**：唔會彈登入框，會顯示「呢個帳戶只可以睇公開目錄」，可以登出。
- **成員 PIN 帳戶**：`viewer@skwscout.org.hk` 冇 `app_metadata.role`，前端會 call
  `store_me()` 由資料庫確認角色；唔會信 localStorage 自稱。
- **統計**：任何已登入成員嘅瀏覽**唔會**計入公開訪客數（唔想自己人巡舖溝淡數字）；
  但仍然可以正常收藏／讚好／點擊。
- **改角色／改 `VIEWER_PW` 之後要重新登入**：JWT 會 cache，最多 1 小時後先更新。
- **登入狀態**：session 存喺 `sessionStorage`（同管理員一樣），關閉分頁／PWA 之後要再登入。
  想「記住我」就要另外改 auth storage（未做，避免共用裝置長期留住 session）。
- 直接分享 `https://<你嘅網域>/#member` 就得，唔使經底欄個掣。

### 驗收（Supabase SQL Editor 或 REST）

```sql
-- 睇角色（進階角色用 app_metadata；viewer PIN 帳戶靠 email）
select email, raw_app_meta_data->>'role' as role from auth.users order by created_at;

-- 登入後問自己角色（viewer PIN 帳戶應該回 viewer）
select public.store_me();

-- viewer 登入後，apps 應該見到全部（含 hidden）；
-- 匿名用 anon key 查，只會見到 visible = true：
--   curl "$SUPABASE_URL/rest/v1/apps?select=name,visible" -H "apikey: $ANON_KEY"

-- viewer 帳戶 call 統計應該報「未獲授權」
select public.get_site_analytics();
```

> ⚠️ 前端 gating 只係 UX；唔好為咗「方便」而將 RLS policy 改做 `using (true)`。
> 所有新 policy 都應該用 `can_edit_catalogue()`／`can_view_stats()`／`can_view_hidden()`
> 三個 helper，唔好再直接比對 email。

## 2026-09 商店升級：分類、排行榜、社群投稿

- 公開版新增「探索分類／排行榜」，人氣榜按累計開啟次數、收藏榜按累計收藏數排序；套用目前分頁、分類、搜尋、支部篩選，同分按作品名稱排序，最多 50 個。不是每週榜或防作弊的獨立訪客統計。
- 「提交我的作品」接受名稱、HTTP(S) 連結、作者、簡介、分類及最多 8 個自訂標籤（另有選填嘅聯絡電郵／電話）。不會自動上架，也不會假裝只存本機就是投稿成功。
- 投稿寫入 Supabase 嘅**同時**會多送一份去 Scout Admin（Google Sheet「作品投稿」登記＋電郵通知管理員，佢登記後轉寄負責人）；詳情見下面「📮 投稿 → Scout Admin 登記＋電郵通知」。
- 頂部「回報/意見」會在本站打開表格，不會跳去通告圖書館；表單 payload 對齊 Scout Admin 官方 `widget.js`：問題回報分開送標題／詳情／嚴重度，意見回饋支援建議／讚／批評／其他，來源固定為 `SCOUT APP STORE`；旅團號、姓名、聯絡方式均可選填，並送到官方 Apps Script 接收端。詳細規格見 [Scout Admin 對接說明](https://github.com/playerkousas-rgb/scout-admin/blob/main/SCOUT_ADMIN.md)。
- 後台新增待審核、已上架、已拒絕清單。批准時由資料庫交易一次過建立作品及更新審核狀態，避免重複批准。拒絕的作品不進公開商店。
- `/#admin` 及 `/#ADMIN` 都會進入登入頁。CDN 載入失敗或未設定服務時不會再自動取得管理權限。

### 📮 投稿 → Scout Admin 登記＋電郵通知（2026-09-25）

公開版「＋ 提交作品」而家係**兩步**（第一步完全冇改動）：

1. **寫入 Supabase**（照舊）：瀏覽器直接 call `submit_work` RPC → `submissions` 表，`status=pending`。
2. **多送一份去 Scout Admin**（新增）：入庫成功之後，前端打 `/api/notify-admin`，由 Vercel serverless 轉送同一份資料去
   Scout Admin 嘅 **Google Apps Script**（`type:"appstore"`）。Apps Script 會：
   - **登記**喺 Google Sheet「作品投稿」工作表（提交時間／作品名稱／作品連結／作者名稱／作品類型／分類／作品簡介／標籤／狀態＝待審核／編號）；
   - **發電郵**畀佢自己嘅 `ADMIN_EMAIL`（而家係 `playerkousas@hotmail.com`），信入面照列全部欄位＋原始 JSON。
   管理員喺電郵／Sheet 登記完，再**轉寄**俾負責人（見下面「轉寄」掣）。

我哋额外送嘅欄位會由 Apps Script **自動加欄**收低（唔使人改 Sheet），所以管理員喺一封信／一行就睇齊：
`商店編號`（= Supabase 投稿 id，兩邊對數用）、`聯絡電郵`、`聯絡電話`、`審核頁`（返嚟批准／拒絕嘅連結）、`轉寄給`（負責人信箱）。

**點解要經 `/api/notify-admin`，唔係前端直接寄 Apps Script？**
Apps Script 唔回 CORS 標頭 → 瀏覽器 `no-cors` 直送**讀唔到回應**，送失敗都會當成功（假成功）。
經自己嘅 serverless 先至攞到 Apps Script 嘅 `{status:"success"/"error"}` 回報，用家見到嘅先係真話。
（前端仍然留咗 `no-cors` 後備：如果嗰個環境根本冇 serverless（404／405），先退回直送，並誠實標明「未確認送達」。）

**通知失敗唔會弄壊投稿**：資料已經喺 Supabase，用家會見到「⚠️ 電郵通知未送達…管理員仍可喺後台審核，唔使人手重交」，
管理員喺 `#admin` 嘅「作品審核」一樣見到嗰單。同一個 `商店編號` 5 分鐘內唔會重送（防撳兩下）。

#### 管理員側要做嘅（一次過）

1. Scout Admin 嗰邊已經有接收端（佢哋嘅 📜 Apps Script 分頁，`SHEET_CFG.appstore` ＋ `FIELD_MAP`）；
   **我哋呢邊唔使新裝嘢**。若佢哋日後重新部署換咗 `/exec` 網址，喺 Vercel 加 `SCOUT_APPS_SCRIPT_URL` 覆寫即可。
2. （選填，建議）跑 `migrations/20260925-submission-contact.sql`：俾投稿多存 **聯絡電郵／聯絡電話**（用家喺表單選填），
   批准時會一併寫入項目 `note`（內部備註，公開版唔顯示）。**未跑都唔影響投稿**：
   `submit_work` 係 `security definer` 嘅 jsonb 函數，舊版會自動忽略多出嘅鍵，電郵照樣出現喺通知信＋Sheet。
3. 收到通知信 → 喺 Sheet 登記／備註 → 開 `https://scoutappstore.vercel.app/#admin` 嘅「作品審核」
   撳「批准上架」或「拒絕」；每單都仲有 **📧 轉寄負責人**（預填好全部資料嘅 email，一撳就寄得出）、
   **✉️ 回覆作者**（用家留咗電郵先見到）同事 **📤 補送通知**（用家話收唔到、或者信 Fail 咗，即刻補送一份去
   Scout Admin；5 分鐘內同一單唔會重送）。

#### 環境變數（全部**選填**；Vercel → Settings → Environment Variables）

| 變數 | 用途 | 唔填會點 |
| --- | --- | --- |
| `SCOUT_APPS_SCRIPT_URL` | Scout Admin 嘅 Apps Script `/exec` 接收端 | 用 `api/notify-admin.js` 內嘅預設（即 Scout Admin 說明書嗰條） |
| `ADMIN_FORWARD_EMAIL` | 通知信入面寫明「登記後轉寄俾邊個」 | 預設 `playerkousas@hotmail.com`（＝ Apps Script `ADMIN_EMAIL`，即收件人自己，所以封信本身就係副本） |
| `STORE_REVIEW_URL` | 信入面畀管理員返嚟審核嘅連結 | 用請求嘅 origin ＋ `/#admin` |
| `STORE_NOTIFY_DISABLED` | 設 `1` 即完全唔送通知（測試環境用） | 正常送 |

> ⚠️ **呢個 endpoint 係公開嘅**（同 Scout Admin 所有提交表一樣，任何提交都唔需要 Key）。
> 我哋喺度做咗：來源檢查（origin＝host）、欄位白名單（唔畀人喺管理員張 Sheet 隨意加欄）、
> 每欄長度上限、換行／控制字符清洗（唔畀人喺「簡介」入面偽造電郵欄位）、`type` 由伺服器釘死做 `appstore`、
> `轉寄給`／`審核頁` 由 env／origin 話事（唔信客端值，免成 phishing 連結）、每 IP 15 分鐘 8 次限流、body 上限 16KB。
> 仍然**唔係**完整反垃圾系統（serverless 多執行個體可以各自計數）；正式對外前請喺 Vercel Firewall
> 對 `/api/notify-admin` 加跨執行個體 rate-limit 或 CAPTCHA，同 Scout Admin 嗰邊一樣嘅建議。

#### 驗收（唔使真係寄信俾管理員）

本地行一個假接收端，再將 env 指過去，確認「送達／未送達」兩句話都講得啱：

```bash
# 1) 假 Apps Script（只印出收到嘅 JSON）
node -e 'http=require("node:http");http.createServer((q,s)=>{let b="";q.on("data",c=>b+=c);q.on("end",()=>{console.log("RECEIVED",b);s.end(JSON.stringify({status:"success"}))})}).listen(9099,"0.0.0.0")' &
# 2) dev server 指向假接收端
SCOUT_APPS_SCRIPT_URL=http://127.0.0.1:9099/exec node dev-server.mjs 8080
# 3) 另一邊用 curl 直接打我哋嘅 endpoint（唔經瀏覽器，唔會污染 DB）
curl -s -X POST http://127.0.0.1:8080/api/notify-admin -H 'content-type: application/json' \
  --data '{"name":"測試作品","url":"https://example.org/x","author":"測試","page":"apps","category":"小工具","description":"測試","tags":"童軍","商店編號":"curl-1"}'
# 期望：{"ok":true,"sent":true,...} 而且假接收端印出 type=appstore、冇 apikey／evil 呢類野欄位
```

### 必須完成的一次性部署設定

**只有修改程式碼並不會自動修改遠端 Supabase 或 Vercel 設定。未完成下列步驟時，登入／投稿會清楚顯示尚未設定，不會繞過權限。**

1. 先備份資料庫；在 Supabase SQL Editor 執行 `migrations/20260924-market.sql`（依賴本文原有 pages/categories/apps 基礎結構）。此升級保留作品，但會替換這三張表原有 RLS policies；若有其他服務共用，先審閱其權限需求。不要在升級後重新執行上方舊版寬鬆 policies。
2. Supabase Authentication 保留一個已確認的管理員帳戶 `ai@skwscout.org.hk`，為它設定**高強度的 Supabase 密碼**。建議關閉公開註冊。SQL 的管理員 email、`store.js` 的 adminEmail 和下列 ADMIN_EMAIL 必須相同。一般已登入使用者不會有管理權。
3. 在 Vercel 專案設定新增下列環境變數（Preview / Production 分開設定），然後重新部署：

   | 變數 | 值 |
   | --- | --- |
   | `ADMIN_PIN` | 使用者要求的 `0728`；保留開頭 0 |
   | `SUPABASE_URL` | 與 store.js 相同的 Supabase 專案 URL |
   | `SUPABASE_ANON_KEY` | 與 store.js 相同的公開 anon key |
   | `ADMIN_EMAIL` | `ai@skwscout.org.hk` |
   | `ADMIN_AUTH_PASSWORD` | 第 2 步的真實強密碼，只放伺服器環境變數，切勿提交到 Git |
   | `VIEWER_PW` | （選填）成員 PIN；唔設就將 viewer 帳戶嘅 Supabase 密碼當成員密碼（見「成員角色」） |
   | `VIEWER_AUTH_PASSWORD` | （選填）`viewer@skwscout.org.hk` 嘅 Supabase 密碼；設咗 `VIEWER_PW` 但兩者唔同先用 |

   投稿通知（`/api/notify-admin`）另外有 4 個**選填**變數，見下方「📮 投稿 → Scout Admin 登記＋電郵通知」。

   不需要 service-role key。伺服器驗證 PIN 後才向 Supabase 換取管理員 session；前端只保存 sessionStorage（分頁工作階段），不是保存 PIN 或底層帳戶密碼。變更 PIN 用 ADMIN_PIN，而不是舊的 Supabase 改密碼功能。已有 session 不會因改 PIN 自動撤銷，必要時在 Supabase 撤銷登入工作階段。

4. **四位 PIN 保護有限。** API 有單一執行個體每 IP 15 分鐘 5 次的基本限制，但 serverless 冷啟動／多執行個體可重設；正式對外前請在 Vercel Firewall 對 `/api/admin-login` 加跨執行個體 rate-limit，最好改用更長密碼。匿名投稿亦建議啟用 Supabase 端流量監控及 CAPTCHA／閘道限制，現版本只防重複連結及驗證內容長度，不是完整反垃圾系統。
5. 驗收：無痕視窗錯誤 PIN 應拒絕、正確 PIN 可登入；另一裝置提交作品後公開頁不應見到；後台批准後公開頁重新整理可見；拒絕後仍不可见；匿名直接寫入 apps、非管理員 review_work 應被拒絕。

本機以環境變數啟動 `npm run preview`，同樣走 `/api/admin-login`。`npm run build` 包含登入 API 模擬測試和 JS 語法檢查；真實 RLS／跨裝置審核須在 SQL 升級及遠端設定完成後驗收。
定完成後驗收。

## 2026-09-26 底欄專區歸位＋入站閃屏修復

- **底欄「連結」／「教學工具」唔再兜底曬出商店分類**：兩個專區各自只顯示自己嘅分頁內容（有用連結 `links`；學習圖卡 `cards`＋PPT `ppt`）。專區未開放（分頁關閉或未有公開項目）就顯示「尚未開放」佔位提示，連今期主打都一併收埋——**唔會**再將「分類」頁嘅分類／項目亂曬入去。之後喺後台開放專區內容，佔位會自動消失。底欄著燈邏輯同步修正：商店（apps）內容依家著「分類」燈，唔會再錯誤著「教學工具」。
- **修復入站閃屏**：主題（深色預設）改為喺 `<head>` 搶先套用（第一幀就正確，唔會「白一下」再轉深色）；`<meta name="theme-color">`／PWA manifest 嘅啟動色（`background_color`／`theme_color`）全部對齊深色預設 `#0b0d12`；CSS 加 `color-scheme` 令原生控件同步。PWA cache 升 v34，舊用戶會自動吃到新版。
- 測試：`test/labels.test.js` 新增底欄專區回歸測試（未開放顯示佔位、有內容只顯示專區自己嘅嘢、著燈正確）；`npm run build` 全綠。

## 2026-10-22 新增「🌐 網站分享」及「📚 教材分享」獨立入口（降低分享門檻）

- **頂部三大分享獨立按鈕**：除咗原有嘅「＋ 提交作品」（自製網頁小工具／App）外，新增 **「🌐 網站分享」** 同 **「📚 教材分享」** 兩個獨立按鈕（底欄「🔗 連結」同「🧰 教學工具」未開放佔位頁亦提供直接分享掣）。
- **降低上傳 Link 門檻**：
  - **🌐 網站分享**：無須係網站擁有者或開發者，只要發現對童軍集會、露營、行山、技能教學有用嘅網站即可推薦；分享者名稱改為選填（留空預設為「熱心童軍」），內置「童軍技能及知識／露營及行山資訊／集會及活動資源／官方及總會網站／其他實用網站」分類。
  - **📚 教材分享**：無須自己架設網站，直接貼上 **Google Drive、Canva、Google Slides / PPT、OneDrive、Dropbox、YouTube、Notion** 等雲端／網頁連結即可分享；分享者名稱改為選填（留空預設為「熱心領袖」），支援「🃏 學習圖卡」同「📽️ PPT 簡報」兩大教材類型及預設分類。
  - **適用支部快選掣**：投稿彈窗新增五個支部快選按鈕（小童軍／幼童軍／童軍／深資童軍／樂行童軍），一撳即加入標籤，唔使手打。
- **資料庫與後台兼容**：
  - 提供 `migrations/20261022-share-modes.sql`（為 `links`／`cards`／`ppt` 補齊預設分類，並支援管理員批准上架時自動建立分類及開放對應分頁）。
  - 即使尚未執行新 SQL 升級，前端亦設有無縫後備：自動借用開放中分類入庫並標註目標分類，管理員喺 `#admin` 審核卡可見 `🌐 網站分享`／`📚 教材分享`／`🧰 作品提交` 標籤，批准時自動補建分類及開放分頁。


### 已下架工具：重新上架要求

已下架專區及「我的收藏」可讚好、收藏或按「要求重新上架」；再按一次可取消。
公開清單同管理後台「已下架」一覽顯示每個工具嘅要求數字，數字喺服務器原子更新，
撳掣失敗唔會假裝已投票。工具仍然不能開啟，亦不會自動重新上架。

**上線前必須**喺 Supabase SQL Editor 執行 `migrations/20261209-retired-requests.sql`
（先有 `20261119-retired-apps.sql`）。未升級時，舊名單繼續顯示，但要求按鈕會顯示「未啟用」；
此 migration 唔會自動由 Vercel 執行。投票選擇同讚好一樣只記喺瀏覽器，
唔係身份驗證，清除資料／換瀏覽器可以再投，數字只供參考。
重新上架會刪除該下架紀錄及數字，日後再下架會重新計算。
