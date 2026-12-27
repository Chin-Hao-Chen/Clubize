-- 俱樂部簡介：管理員填寫，顯示在「球隊」分頁。誰能改由 clubs_update（只限管理員）決定。
alter table public.clubs add column description text check (char_length(description) <= 500);
grant update (description) on public.clubs to authenticated;
