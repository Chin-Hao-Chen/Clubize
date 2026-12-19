-- private.valid_counts 只用內建函式；固定 search_path（Supabase 安全建議）
alter function private.valid_counts(jsonb) set search_path = '';
