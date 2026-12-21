-- 俱樂部簡介：顯示在「球隊」分頁的俱樂部卡片；沿用 clubs 的規則，只有管理員能改
alter table public.clubs add column description text check (char_length(description) <= 500);
grant update (description) on public.clubs to authenticated;
