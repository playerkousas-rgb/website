-- migrations/20261203-store-roles.sql
-- 2026-12-03：成員角色（admin／editor／analyst／viewer）
--
-- 目的：喺同一個後台／同一個網站加「部分權限」帳戶。最常用嘅係 viewer：
--   可以睇晒所有項目（包括 visible = false 嘅隱藏列），
--   但改唔到任何資料、睇唔到統計。
--
-- 角色放喺 Supabase Auth 嘅 app_metadata（Dashboard 叫 Raw App Meta Data）：
--   { "role": "viewer" }
-- 只有 service role／Dashboard 改到；用戶自己改唔到。
-- ⚠️ 唔可以用 user_metadata 做權限：嗰個用戶自己改得。
--
-- 角色一覽：
--   admin   = 全部（包括統計、備份／還原／重設）
--   editor  = 改目錄（加／改／刪項目、分類、分頁）＋審核投稿；冇統計
--   analyst = 只睇統計；冇目錄寫入、睇唔到隱藏列
--   viewer  = 睇晒目錄（含隱藏）；冇寫入、冇統計
--
-- 另外支援「成員 PIN」帳戶（最容易設定，唔使入 Dashboard 改 metadata）：
--   固定帳戶 viewer@skwscout.org.hk，角色由 email 判斷。
--   Vercel env VIEWER_PW 只係「登入密碼」，由 /api/admin-login 喺伺服器驗證；
--   前端永遠唔會見到 Supabase 密碼。
--
-- 前置（按次序跑咗先）：
--   20260924-market.sql、20261004-analytics.sql、
--   20261022-share-modes.sql、20261119-retired-apps.sql
-- 可重跑：全部 create or replace／drop policy if exists。
-- 跑完之後（viewer 最簡單，唔使改 metadata）：
--   ① Authentication → Users → Add user：viewer@skwscout.org.hk（勾 Auto-confirm）
--   ② 唔使加 Vercel env：上面個 Supabase 密碼就係「成員密碼」
--      （想分開就加 VIEWER_PW ＋ VIEWER_AUTH_PASSWORD；詳見 README）
--   ③ 成員去 https://<站>/#member 打成員密碼
--   ④ （建議）Authentication → Providers → Email → 關閉公開註冊
--   ⑤ 改 VIEWER_PW／角色之後要重新登入（JWT cache，最多 1 小時）
-- 進階 editor／analyst：Users → Raw App Meta Data { "role": "editor" }，
--   再用 /#member 嘅「用電郵登入」。
--
-- 常見問題：
--   「更新完之後管理系統少咗一批 APP」→ 幾乎一定係 admin 帳戶冇 app_metadata.role，
--   而 RLS 只認 role。本檔案嘅 can_edit_catalogue()／can_view_hidden() 已經同時
--   接受 email 白名單（is_store_admin()），所以照跑一次就復原；另外建議喺
--   Users → ai@skwscout.org.hk → Raw App Meta Data 設 { "role": "admin" }。

begin;

-- ════════════════════════════════════════════════════════════
-- 1) 角色 helpers（純讀 JWT；唔查表，RLS 用都唔會慢）
-- ════════════════════════════════════════════════════════════
create or replace function public.store_role()
returns text
language sql
stable
as $$
  select lower(coalesce(auth.jwt()->'app_metadata'->>'role', ''))
$$;

-- 成員 PIN 帳戶（email 同 /api/admin-login.js 嘅 VIEWER_EMAIL 一致）
create or replace function public.is_store_viewer()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt()->>'email' = 'viewer@skwscout.org.hk', false)
$$;

-- 有任何一個已知角色 = 團隊成員（匿名同「登入咗但冇角色」都唔算）
create or replace function public.is_store_member()
returns boolean
language sql
stable
as $$
  select public.store_role() in ('admin', 'editor', 'analyst', 'viewer')
      or public.is_store_viewer()
$$;

-- 保留原本 email 白名單：舊 admin 帳戶未設 role 都照入得，唔會鎖死自己
create or replace function public.is_store_admin()
returns boolean
language sql
stable
as $$
  select public.store_role() = 'admin'
      or coalesce(auth.jwt()->>'email' = 'ai@skwscout.org.hk', false)
$$;

-- ⚠️ 一定要包埋 is_store_admin()（email 白名單）：
--    否則未設 app_metadata.role 嘅舊 admin 會突然寫唔到、亦睇唔到隱藏列。
create or replace function public.can_edit_catalogue()
returns boolean
language sql
stable
as $$
  select public.store_role() in ('admin', 'editor')
      or public.is_store_admin()
$$;

create or replace function public.can_view_stats()
returns boolean
language sql
stable
as $$
  select public.store_role() in ('admin', 'analyst')
$$;

-- 只有 admin／editor／viewer 睇到隱藏列；analyst 只做統計，唔會順便睇晒目錄
-- 同樣要包 is_store_admin()：admin 一定要見到 visible = false 嘅列，
-- 否則管理系統會「唔見咗」一大批隱藏項目。
create or replace function public.can_view_hidden()
returns boolean
language sql
stable
as $$
  select public.store_role() in ('admin', 'editor', 'viewer')
      or public.is_store_admin()
      or public.is_store_viewer()
$$;

-- 前端問「我而家係咩角色？」：唔信 localStorage，角色由 DB 按 JWT 決定。
-- viewer PIN 帳戶冇 app_metadata.role，就係靠呢個 function 認出嚟。
create or replace function public.store_me()
returns text
language sql
stable
as $$
  select case
    when public.store_role() in ('admin', 'editor', 'analyst', 'viewer') then public.store_role()
    when public.is_store_admin() then 'admin'
    when public.is_store_viewer() then 'viewer'
    else ''
  end
$$;

revoke all on function public.store_me() from public;
grant execute on function public.store_me() to anon, authenticated;

-- ════════════════════════════════════════════════════════════
-- 2) 目錄讀取
--    匿名：只可讀 visible = true（同原本一樣，隱藏資料唔會變公開）
--    成員：連 visible = false 都讀到（viewer 就係靠呢一條）
-- ════════════════════════════════════════════════════════════
drop policy if exists "public catalogue" on public.apps;
create policy "public catalogue" on public.apps
  for select
  using (visible = true or public.can_view_hidden());

-- pages／categories 本身冇「隱藏」概念，維持公開可讀
drop policy if exists "public catalogue" on public.pages;
create policy "public catalogue" on public.pages
  for select using (true);

drop policy if exists "public catalogue" on public.categories;
create policy "public catalogue" on public.categories
  for select using (true);

-- ════════════════════════════════════════════════════════════
-- 3) 目錄寫入：admin／editor（viewer、analyst、匿名一律寫唔到）
-- ════════════════════════════════════════════════════════════
do $$
declare t text;
begin
  foreach t in array array['apps', 'categories', 'pages'] loop
    execute format('drop policy if exists "admin manage" on public.%I', t);
    execute format(
      'create policy "admin manage" on public.%I for all to authenticated '
      'using (public.can_edit_catalogue()) with check (public.can_edit_catalogue())',
      t
    );
  end loop;
end $$;

-- ════════════════════════════════════════════════════════════
-- 4) 投稿：只有 admin／editor 睇到同審核
-- ════════════════════════════════════════════════════════════
drop policy if exists "admin reviews" on public.submissions;
create policy "admin reviews" on public.submissions
  for select to authenticated
  using (public.can_edit_catalogue());

-- ════════════════════════════════════════════════════════════
-- 5) 統計：只有 admin／analyst 讀得到（viewer 硬 call 都會被拒）
-- ════════════════════════════════════════════════════════════
drop policy if exists "admin read site visits" on public.site_visits;
create policy "admin read site visits" on public.site_visits
  for select to authenticated
  using (public.can_view_stats());

create or replace function public.get_site_analytics()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  hk_today date := (now() at time zone 'Asia/Hong_Kong')::date;
begin
  if not public.can_view_stats() then raise exception '未獲授權'; end if;
  return jsonb_build_object(
    'totalVisitors', (select count(distinct visitor_id) from public.site_visits),
    'todayVisitors', (select count(*) from public.site_visits where visit_date = hk_today),
    'last7Visitors', (select count(distinct visitor_id) from public.site_visits where visit_date >= hk_today - 6),
    'last30Visitors', (select count(distinct visitor_id) from public.site_visits where visit_date >= hk_today - 29),
    'visitorDays', (select count(*) from public.site_visits),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('date', d.visit_date, 'visitors', d.visitors) order by d.visit_date)
      from (
        select days.visit_date::date as visit_date, count(s.visitor_id) as visitors
        from generate_series(hk_today - 29, hk_today, interval '1 day') as days(visit_date)
        left join public.site_visits s on s.visit_date = days.visit_date::date
        group by days.visit_date::date
      ) d
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_site_analytics() from public;
grant execute on function public.get_site_analytics() to authenticated;

-- ════════════════════════════════════════════════════════════
-- 6) 已下架名單：admin／editor 寫入；公開讀取維持不變
-- ════════════════════════════════════════════════════════════
drop policy if exists "admin manage retired" on public.retired_apps;
create policy "admin manage retired" on public.retired_apps
  for all to authenticated
  using (public.can_edit_catalogue())
  with check (public.can_edit_catalogue());

-- ════════════════════════════════════════════════════════════
-- 7) review_work：改為 admin／editor（最新版本 = 20261022 嘅內容，
--    批准時仍會自動補分類／開放分頁，並寫入聯絡方式）
-- ════════════════════════════════════════════════════════════
create or replace function public.review_work(submission_id uuid, approve boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare s submissions; aid uuid; contact_line text := '';
begin
  if not public.can_edit_catalogue() then raise exception '未獲授權'; end if;
  select * into s from submissions where id=submission_id for update;
  if not found or s.status <> 'pending' then raise exception '此投稿已處理或不存在'; end if;
  if approve then
    if not exists(select 1 from pages p where p.id=s.page) then raise exception '原分類已關閉或刪除，請先恢復分類'; end if;
    update pages set enabled = true where id = s.page and enabled = false;
    insert into categories(name, icon, page, sort_order)
    values (s.category, '', s.page, 99)
    on conflict (page, name) do nothing;
    if nullif(btrim(coalesce(s.contact,'')),'') is not null then contact_line := contact_line || ' · 電郵：' || btrim(s.contact); end if;
    if nullif(btrim(coalesce(s.phone,'')),'') is not null then contact_line := contact_line || ' · 電話：' || btrim(s.phone); end if;
    insert into apps(name,url,description,note,page,category,tags,visible)
    values(s.name,s.url,s.description,'作者：' || s.author || contact_line,s.page,s.category,s.tags,true) returning id into aid;
  end if;
  update submissions set status=case when approve then 'approved' else 'rejected' end, reviewed_at=now(),app_id=aid where id=s.id;
end;
$$;

revoke all on function public.review_work(uuid,boolean) from public;
grant execute on function public.review_work(uuid,boolean) to authenticated;

-- PostgREST 即刻用新 policy／function（唔使等 schema cache）
notify pgrst, 'reload schema';

commit;

-- ── 驗收（另開 query 跑，可選）──────────────────────────────
-- 角色查詢：select id, email, raw_app_meta_data->>'role' as role from auth.users order by created_at;
-- 隱藏列數量：select count(*) from public.apps where visible = false;
-- 用 viewer 帳戶登入後，apps 查詢應該見到上面嗰個數目；
-- 用匿名（anon key）查，只會見到 visible = true 嘅列 —— 呢個就係「登入先睇到」嘅保證。
-- 統計：用 viewer 帳戶 call public.get_site_analytics() 應該 raise '未獲授權'。
-- 角色：select public.store_me();  -- 登入後應該回 viewer／admin／editor／analyst
