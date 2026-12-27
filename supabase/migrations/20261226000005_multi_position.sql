-- 一人多守位：position 用逗號分隔（例如 P,SS），第一個是主守位，最多 4 個。現有資料不變。
alter table public.roster_memberships
  drop constraint roster_memberships_position_check,
  add constraint roster_memberships_position_check
    check (char_length(position) <= 20 and cardinality(string_to_array(position, ',')) <= 4);
