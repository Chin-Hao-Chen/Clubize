# 家長新增小孩：先送請求（選名單上的球員或輸入新名字），教練或管理員核准後才綁定
source "$(dirname "$0")/lib.sh"

O1M="$(su_ "insert into public.club_members (club_id, user_id, role) values ('$C3','$O1','member')")"
REQ_PM="select request_child_link('$T3','$PM',null,null)"
REQ_NEW="select request_child_link('$T3',null,'小明','王')"
ID_PM="(select id from child_link_requests where player_id='$PM' and status='pending')"
ID_NEW="(select id from child_link_requests where first_name='小明' and status='pending')"

# 成員送出：選名單上的球員、或輸入新名字
t g3 1 "$REQ_PM; select count(*) from child_link_requests where requested_by='$G3' and status='pending'"
t g3 '小明|王' "$REQ_NEW; select first_name||'|'||last_name from child_link_requests where requested_by='$G3'"
# 重複送同一位：回傳同一筆，不重複
t g3 t "select (select request_child_link('$T3','$PM',null,null)) = (select request_child_link('$T3','$PM',null,null))"
t g3 t "select (select request_child_link('$T3',null,'小強','李')) = (select request_child_link('$T3',null,' 小強 ','李 '))"
t g3 1 "$REQ_PM; $REQ_PM; select count(*) from child_link_requests where player_id='$PM'"
# 已經是家長、不是成員、球員不在這隊、兩種都沒填或都填：拒絕
t g3 fail "select request_child_link('$T3','$PK',null,null)"
t x fail "select request_child_link('$T3','$PM',null,null)"
t a1 fail "select request_child_link('$T3','$PM',null,null)"
t g3 fail "select request_child_link('$T3','$PB',null,null)"
t g3 fail "select request_child_link('$T3',null,null,null)"
t g3 fail "select request_child_link('$T3',null,'  ',null)"
t g3 fail "select request_child_link('$T3','$PM','小明',null)"
# 不能直接寫入
t g3 fail "insert into child_link_requests (club_id,team_id,requested_by,player_id) values ('$C3','$T3','$G3','$PM')"

# 讀取：請求者看自己的、別的家長看不到、教練與管理員看全部、外人看不到
t o1 0 "$O1M; $(as g3); $REQ_PM; $(as o1); select count(*) from child_link_requests"
t s3 1 "$(as g3); $REQ_PM; $(as s3); select count(*) from child_link_requests"
t a3 1 "$(as g3); $REQ_PM; $(as a3); select count(*) from child_link_requests"
t x 0 "$(as g3); $REQ_PM; $(as x); select count(*) from child_link_requests"

# 取消：只有請求者、只限待核准
t g3 cancelled "$REQ_PM; select cancel_child_link($ID_PM); select status from child_link_requests where player_id='$PM'"
t s3 fail "$(as g3); $REQ_PM; $(as s3); select cancel_child_link($ID_PM)"

# 核准：成員不行；教練核准既有球員 → 成為家長
t g3 fail "$REQ_PM; select decide_child_link($ID_PM, true, null)"
t s3 1 "$(as g3); $REQ_PM; $(as s3); select decide_child_link($ID_PM, true, null); select count(*) from player_guardians where player_id='$PM' and user_id='$G3'"
t s3 approved "$(as g3); $REQ_PM; $(as s3); select decide_child_link($ID_PM, true, null); select status from child_link_requests where player_id='$PM'"
# 核准新小孩 → 建立球員、加入這隊名單、成為家長
t a3 '1|1|12' "$(as g3); $REQ_NEW; $(as a3); select decide_child_link($ID_NEW, true, 12); select (select count(*) from players where first_name='小明')||'|'||(select count(*) from player_guardians g join players p on p.id=g.player_id where p.first_name='小明' and g.user_id='$G3')||'|'||(select jersey_number from roster_memberships r join players p on p.id=r.player_id where p.first_name='小明' and r.team_id='$T3')"
# 拒絕：不建立任何綁定
t s3 '0|declined' "$(as g3); $REQ_NEW; $(as s3); select decide_child_link($ID_NEW, false, null); select (select count(*) from players where first_name='小明')||'|'||(select status from child_link_requests where first_name='小明')"
# 已處理過的不能再處理
t s3 fail "$(as g3); $REQ_PM; $(as s3); select decide_child_link($ID_PM, true, null); select decide_child_link((select id from child_link_requests where player_id='$PM'), true, null)"
# 請求者已離開俱樂部、球隊已封存：核准失敗
t s3 fail "$(as g3); $REQ_PM; $(as s3); $(su_ "delete from public.club_members where club_id='$C3' and user_id='$G3'"); select decide_child_link($ID_PM, true, null)"
t s3 fail "$(as g3); $REQ_NEW; $(as s3); $(su_ "update public.teams set archived_at=now() where id='$T3'"); select decide_child_link($ID_NEW, true, null)"
# 別的俱樂部的教練不能核准
t a1 fail "$(as g3); $REQ_PM; $(as a1); select decide_child_link($ID_PM, true, null)"

echo "child requests: $pass passed, $fail failed"; [[ $fail == 0 ]]
