# App 已不使用的舊函式：確認都移除了，現用的 save_announcement 只剩一個版本
source "$(dirname "$0")/lib.sh"

t s3 0 "select count(*) from pg_proc where pronamespace='public'::regnamespace and proname in ('set_check_in','mark_announcements_seen','request_child_link')"
t s3 8 "select string_agg(pronargs::text, ',') from pg_proc where pronamespace='public'::regnamespace and proname='save_announcement'"

echo "removed functions: $pass passed, $fail failed"; [[ $fail == 0 ]]
