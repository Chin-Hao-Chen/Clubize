# 球員本人申請：和新增小孩走同一套請求，核准後綁定成本人（players.user_id），不影響家長
source "$(dirname "$0")/lib.sh"

O1M="$(su_ "insert into public.club_members (club_id, user_id, role) values ('$C3','$O1','member')")"
SELF_PM="select request_child_link('$T3','$PM',null,null,'self')"
SELF_PK="select request_child_link('$T3','$PK',null,null,'self')"
SELF_NEW="select request_child_link('$T3',null,'小明','王','self')"
ID="(select id from child_link_requests where requested_by='$G3' and status='pending')"
OWNER="select coalesce(user_id::text,'none') from players"

# 送出：記下關係；沒有傳關係（舊版 App）就是家長；不認得的關係拒絕
t g3 self "$SELF_PM; select relation from child_link_requests where requested_by='$G3'"
t g3 guardian "select request_child_link('$T3','$PM',null,null); select relation from child_link_requests where requested_by='$G3'"
t g3 fail "select request_child_link('$T3','$PM',null,null,'coach')"
t g3 fail "select request_child_link('$T3','$PM',null,null,null)"
t x fail "$SELF_PM"
# 送出後還沒核准：不會綁定
t g3 none "$SELF_PM; $OWNER where id='$PM'"
# 重複送同一位：同一筆；已經有一筆待核准時不能再申請另一位
t g3 t "select (select request_child_link('$T3','$PM',null,null,'self')) = (select request_child_link('$T3','$PM',null,null,'self'))"
t g3 t "select (select request_child_link('$T3',null,'小明','王','self')) = (select request_child_link('$T3',null,' 小明','王 ','self'))"
t g3 fail "$SELF_PM; $SELF_PK"
t g3 fail "$SELF_PM; $SELF_NEW"
# 本人和小孩是不同的請求，可以同時待核准
t g3 2 "$SELF_PM; select request_child_link('$T3','$PM',null,null); select count(*) from child_link_requests where requested_by='$G3' and status='pending'"
# 取消後可以重新申請
t g3 1 "$SELF_PM; select cancel_child_link($ID); $SELF_PK; select count(*) from child_link_requests where status='pending'"
# 球員已綁定別人、我已經是這個俱樂部的球員本人：拒絕
t g3 fail "$(su_ "update public.players set user_id='$O1' where id='$PM'"); $SELF_PM"
t g3 fail "$(su_ "update public.players set user_id='$G3' where id='$PM'"); $SELF_PK"
t g3 fail "$(su_ "update public.players set user_id='$G3' where id='$PM'"); $SELF_NEW"
# 在別的俱樂部是球員本人，不影響這裡
t p1 self "$(su_ "insert into public.club_members (club_id, user_id, role) values ('$C3','$P1','member')"); $SELF_PM; select relation from child_link_requests where requested_by='$P1'"

# 核准：成員不行、別的俱樂部的教練不行；教練核准 → 綁定成本人，不會變成家長
t g3 fail "$SELF_PM; select decide_child_link($ID, true, null)"
t a1 fail "$(as g3); $SELF_PM; $(as a1); select decide_child_link($ID, true, null)"
t s3 "$G3|0" "$(as g3); $SELF_PM; $(as s3); select decide_child_link($ID, true, null); select user_id||'|'||(select count(*) from player_guardians where player_id='$PM') from players where id='$PM'"
# 已經是家長再成為本人：家長綁定保留
t s3 "$G3|1" "$(as g3); $SELF_PK; $(as s3); select decide_child_link($ID, true, null); select user_id||'|'||(select count(*) from player_guardians where player_id='$PK') from players where id='$PK'"
# 新名字 → 建立球員、加入這隊名單、綁定本人
t a3 "$G3|12|0" "$(as g3); $SELF_NEW; $(as a3); select decide_child_link($ID, true, 12); select p.user_id||'|'||r.jersey_number||'|'||(select count(*) from player_guardians where player_id=p.id) from players p join roster_memberships r on r.player_id=p.id and r.team_id='$T3' where p.first_name='小明'"
# 拒絕：不綁定
t s3 none "$(as g3); $SELF_PM; $(as s3); select decide_child_link($ID, false, null); $OWNER where id='$PM'"
# 送出後球員被別人綁定、或申請人已經成為別的球員本人：核准失敗，不蓋掉原本的綁定；仍可拒絕
t s3 fail "$(as g3); $SELF_PM; $(su_ "update public.players set user_id='$O1' where id='$PM'"); $(as s3); select decide_child_link($ID, true, null)"
t s3 fail "$(as g3); $SELF_PM; $(su_ "update public.players set user_id='$G3' where id='$PK'"); $(as s3); select decide_child_link($ID, true, null)"
t s3 "$O1" "$(as g3); $SELF_PM; $(su_ "update public.players set user_id='$O1' where id='$PM'"); $(as s3); select decide_child_link($ID, false, null); $OWNER where id='$PM'"
# 兩個人都申請同一位：先核准的算，第二筆不能核准
t s3 fail "$O1M; $(as g3); $SELF_PM; $(as o1); $SELF_PM; $(as s3); select decide_child_link($ID, true, null); select decide_child_link((select id from child_link_requests where requested_by='$O1'), true, null)"
# 不能自己改請求的關係
t g3 fail "$SELF_PM; update child_link_requests set relation='guardian'"

echo "self link: $pass passed, $fail failed"; [[ $fail == 0 ]]
