# 公告需確認已讀：收件人自己按才算；只有管理員與教練看得到誰讀了
source "$(dirname "$0")/lib.sh"
post() { echo "select save_announcement(null,'$C3','停練','下雨',false,$1,null,$2)"; }
ALL="'{}'::uuid[]"; TEAM="array['$T3']::uuid[]"
AID="(select id from announcements where title='停練')"
READ="select confirm_announcement_read($AID)"
REPORT="from announcement_read_report($AID)"
MINE="from my_announcement_reads('$C3')"
O1M="$(su_ "insert into public.club_members (club_id, user_id, role) values ('$C3','$O1','member')")"

# ---------- 發公告 ----------
t s3 t "$(post "$ALL" true); select needs_ack from announcements where id=$AID"
t s3 f "$(post "$ALL" null); select needs_ack from announcements where id=$AID"
t g3 fail "$(post "$ALL" true)"
# 舊版 App 發的公告不需確認；舊版 App 編輯時不會把需確認關掉
t s3 f "select save_announcement(null,'$C3','停練','下雨',false,$ALL,null); select needs_ack from announcements where id=$AID"
t s3 t "$(post "$ALL" true); select save_announcement($AID,'$C3','停練','改期',false,$ALL,null); select needs_ack from announcements where id=$AID"
t s3 t "$(post "$ALL" true); select save_announcement($AID,'$C3','停練','改期',false,$ALL); select needs_ack from announcements where id=$AID"

# ---------- 按「我已讀」 ----------
S="$(post "$ALL" true)"
t s3 1 "$S; $(as g3); $READ; select count(*) from announcement_reads where user_id='$G3'"
t s3 1 "$S; $(as g3); $READ; $READ; select count(*) from announcement_reads"
# 發文的人、外人、別的俱樂部、不需確認的公告、不存在的公告
t s3 fail "$S; $READ"
t s3 fail "$S; select set_config('test.id', $AID::text, true); $(as x); select confirm_announcement_read(current_setting('test.id')::uuid)"
t s3 fail "$S; select set_config('test.id', $AID::text, true); $(as a1); select confirm_announcement_read(current_setting('test.id')::uuid)"
t s3 fail "$(post "$ALL" false); $(as g3); $READ"
t g3 fail "select confirm_announcement_read('49999999-0000-0000-0000-000000000000')"
# 指定球隊：家長是收件人；不在那隊的成員不是
t s3 1 "$(post "$TEAM" true); $(as g3); $READ; select count(*) from announcement_reads"
t s3 fail "$O1M; $(post "$TEAM" true); $(as o1); $READ"
# 不能繞過函式直接寫、改、刪
t s3 fail "$S; $(as g3); insert into announcement_reads (announcement_id,user_id) values ($AID,'$G3')"
t s3 fail "$S; $(as g3); $READ; delete from announcement_reads"
t s3 fail "$S; $(as g3); $READ; update announcement_reads set read_at=now()"
# 沒登入
t s3 fail "$S; set local role anon; select confirm_announcement_read('49999999-0000-0000-0000-000000000000')"

# ---------- 統計 ----------
# 收件人：全俱樂部扣掉發文者（a3、g3）
t s3 "$(printf '%s\n%s' "$A3" "$G3" | sort | paste -sd,)" "$S; select string_agg(user_id::text, ',' order by user_id::text) $REPORT"
t s3 '1|2' "$S; $(as g3); $READ; $(as s3); select count(read_at)||'|'||count(*) $REPORT"
t s3 '1|2' "$S; $(as g3); $READ; $(as a3); select count(read_at)||'|'||count(*) $REPORT"
t s3 fail "$S; $(as g3); select * $REPORT"
t s3 fail "$S; select set_config('test.id', $AID::text, true); $(as a1); select * from announcement_read_report(current_setting('test.id')::uuid)"
# 一般成員只看得到自己的已讀
t s3 0 "$S; $(as a3); $READ; $(as g3); select count(*) from announcement_reads"
# 離開俱樂部後不算；公告發布後才加入的人不算，也不能按
t s3 '0|1' "$S; $(as g3); $READ; $(su_ "delete from public.club_members where club_id='$C3' and user_id='$G3'"); $(as s3); select count(read_at)||'|'||count(*) $REPORT"
LATE="$(su_ "insert into public.club_members (club_id, user_id, role, joined_at) values ('$C3','$O1','member', now() + interval '1 day')")"
t s3 2 "$S; $LATE; $(as s3); select count(*) $REPORT"
t s3 fail "$S; $LATE; $(as o1); $READ"
# 名字帶得出來
t s3 0 "$S; select count(*) $REPORT where name is null"

# ---------- 我要確認的公告 ----------
t s3 '停練|未讀' "$S; $(as g3); select title||'|'||coalesce(read_at::text,'未讀') $MINE"
t s3 1 "$S; $(as g3); $READ; select count(read_at) $MINE"
t s3 0 "$S; select count(*) $MINE"
t s3 0 "$(post "$ALL" false); $(as g3); select count(*) $MINE"
t s3 0 "$O1M; $(post "$TEAM" true); $(as o1); select count(*) $MINE"
t s3 0 "$S; $(as x); select count(*) $MINE"
# 刪公告時一起刪掉已讀
t s3 0 "$S; $(as g3); $READ; $(as s3); delete from announcements where id=$AID; $(su_ "select 1"); reset role; select count(*) from public.announcement_reads"

echo "announcement reads: $pass passed, $fail failed"; [[ $fail == 0 ]]
