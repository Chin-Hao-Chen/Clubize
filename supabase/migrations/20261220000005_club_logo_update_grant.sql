-- clubs 的更新權限是逐欄授權（原本只有 name），所以管理員寫入 logo_path 會被拒絕。
-- 補上 logo_path 欄位的更新權限；誰能改仍由 clubs_update（只限管理員）決定。
grant update (logo_path) on public.clubs to authenticated;
