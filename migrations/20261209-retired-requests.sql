-- 「要求重新上架」統計。先執行 20261119-retired-apps.sql。
-- Supabase SQL Editor 跑一次；原有已下架記錄計數初始為 0。
-- 按鈕只限改明確列入 retired_apps 嘅項目；唔公開 apps 隱藏資料。
-- 跟現有讚好一樣，選擇記於本機瀏覽器，唔係已驗證身份，數字可被重複操作。
-- 每次重新上架會刪除 retired_apps 紀錄，將來再次下架由 0 開始。
begin;
alter table public.retired_apps
  add column if not exists request_count integer not null default 0;

create or replace function public.vote_retired_request(p_retired_id uuid, p_delta integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare result integer;
begin
  if p_delta is null or p_delta not in (-1, 1) then
    raise exception 'Invalid vote delta';
  end if;
  update public.retired_apps
    set request_count = greatest(0, request_count + p_delta)
    where id = p_retired_id
    returning request_count into result;
  if not found then
    raise exception 'Retired item not found';
  end if;
  return result;
end;
$$;
revoke all on function public.vote_retired_request(uuid, integer) from public;
grant execute on function public.vote_retired_request(uuid, integer) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
