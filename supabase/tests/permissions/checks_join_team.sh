# 連結球員 → 申請加入球隊；練習開放給有連結球員的人回覆
source "$(dirname "$0")/lib.sh"

member() { su_ "insert into public.club_members (club_id, user_id, role) values ('$C3','$1','member')"; }
O1M="$(member "$O1")"
SELF="select create_my_player('$C3','阿德','林','self')"
KID="select create_my_player('$C3','小華','林','guardian')"
P_SELF="(select id from players where first_name='阿德')"
P_KID="(select id from players where first_name='小華')"
JOIN_SELF="select request_team_join('$T3',$P_SELF)"
JID="(select id from team_join_requests where status='pending')"

# ---------- 自己新建球員：不用核准，沒有球隊 ----------
t o1 "$O1|0|$C3" "$O1M; $SELF; select user_id||'|'||(select count(*) from roster_memberships r where r.player_id=p.id)||'|'||created_by_club from players p where first_name='阿德'"
t o1 '0|1' "$O1M; $KID; select (select count(*) from players where first_name='小華' and user_id is not null)||'|'||(select count(*) from player_guardians where player_id=$P_KID and user_id='$O1')"
t o1 fail "$SELF"
t o1 fail "$O1M; select create_my_player('$C3','  ','林','self')"
t o1 fail "$O1M; select create_my_player('$C3','阿德','林','coach')"
t o1 fail "$O1M; select create_my_player('$C3','阿德','林',null)"
# 一個俱樂部只有一位本人；有待核准的本人請求時也不能新建
t o1 fail "$O1M; $SELF; select create_my_player('$C3','阿德二','林','self')"
t o1 fail "$O1M; select request_player_link('$C3','$PM','self'); $SELF"
# 連按兩次新增同名小孩：同一位
t o1 1 "$O1M; $KID; $KID; select count(*) from players where first_name='小華'"

# ---------- 教練新增沒有球隊的球員 ----------
ADD="select add_club_player('$C3','新人','王','R','L')"
t s3 "$C3|R|L" "$ADD; select created_by_club||'|'||bats||'|'||throws from players where first_name='新人'"
t g3 fail "$ADD"
t a1 fail "$ADD"
# 沒有球隊的球員：成員查得到；外人不行；在球隊上、別的俱樂部的不列
t g3 新人 "$(as s3); $ADD; $(as g3); select first_name from club_teamless_players('$C3')"
t x 0 "$(as s3); $ADD; $(as x); select count(*) from club_teamless_players('$C3')"
t a1 "$PF" "select id from club_teamless_players('$C1')"
t s3 0 "$ADD; select add_existing_player('$T3',(select id from players where first_name='新人'),1); select count(*) from club_teamless_players('$C3')"

# ---------- 連結已有的球員（可以沒有球隊）：要核准 ----------
NEWP="(select id from players where first_name='新人')"
LINK="select request_player_link('$C3',$NEWP,'self')"
LID="(select id from child_link_requests where status='pending')"
t g3 'pending|none' "$(as s3); $ADD; $(as g3); $LINK; select status||'|'||coalesce((select user_id::text from players where first_name='新人'),'none') from child_link_requests"
t s3 "$G3" "$ADD; $(as g3); $LINK; $(as s3); select decide_child_link($LID,true,null); select user_id from players where first_name='新人'"
t x fail "$(as s3); $ADD; $(as x); $LINK"
t g3 fail "select request_player_link('$C3','$PB','self')"
t g3 fail "select request_player_link('$C3','$PK','guardian')"
# 送出後球員轉到別的俱樂部：不能核准
t s3 fail "$ADD; $(as g3); $LINK; $(su_ "insert into public.roster_memberships (player_id,team_id) values ($NEWP,'$T2')"); $(as s3); select decide_child_link($LID,true,null)"

# ---------- 申請加入球隊 ----------
t o1 pending "$O1M; $SELF; $JOIN_SELF; select status from team_join_requests"
t o1 0 "$O1M; $SELF; $JOIN_SELF; select count(*) from roster_memberships where player_id=$P_SELF"
t o1 1 "$O1M; $SELF; $JOIN_SELF; $JOIN_SELF; select count(*) from team_join_requests"
# 沒連結的球員、已在這隊、別的俱樂部的球隊、封存的球隊
t o1 fail "$O1M; select request_team_join('$T3','$PM')"
t g3 fail "select request_team_join('$T3','$PK')"
t o1 fail "$O1M; $SELF; select request_team_join('$T1',$P_SELF)"
t o1 fail "$O1M; $SELF; $(su_ "update public.teams set archived_at=now() where id='$T3'"); $JOIN_SELF"
t o1 fail "$O1M; $SELF; insert into team_join_requests (club_id,team_id,player_id,requested_by) values ('$C3','$T3',$P_SELF,'$O1')"
# 讀取：自己和教練看得到，其他成員看不到
t s3 1 "$O1M; $(as o1); $SELF; $JOIN_SELF; $(as s3); select count(*) from team_join_requests"
t g3 0 "$O1M; $(as o1); $SELF; $JOIN_SELF; $(as g3); select count(*) from team_join_requests"
# 核准：成員和別的俱樂部不行；教練核准 → 進名單並有背號
READY="$O1M; $(as o1); $SELF; $JOIN_SELF"
t o1 fail "$READY; select decide_team_join($JID,true,18)"
t a1 fail "$READY; $(as a1); select decide_team_join((select id from team_join_requests),true,18)"
t s3 '18|approved' "$READY; $(as s3); select decide_team_join($JID,true,18); select jersey_number||'|'||(select status from team_join_requests) from roster_memberships where player_id=$P_SELF and team_id='$T3' and end_date is null"
t s3 '0|declined' "$READY; $(as s3); select decide_team_join($JID,false,null); select (select count(*) from roster_memberships where player_id=$P_SELF)||'|'||status from team_join_requests"
t s3 fail "$READY; $(as s3); select decide_team_join($JID,true,18); select decide_team_join((select id from team_join_requests),true,18)"
t o1 cancelled "$READY; select cancel_team_join($JID); select status from team_join_requests"
t g3 fail "$READY; $(as g3); select cancel_team_join((select id from team_join_requests))"
# 離開俱樂部、解除連結、球隊封存：不能核准，但可以拒絕
t s3 fail "$READY; $(su_ "delete from public.club_members where club_id='$C3' and user_id='$O1'"); $(as s3); select decide_team_join($JID,true,null)"
t s3 fail "$READY; select unlink_me($P_SELF); $(as s3); select decide_team_join($JID,true,null)"
t s3 fail "$READY; $(su_ "update public.teams set archived_at=now() where id='$T3'"); $(as s3); select decide_team_join($JID,true,null)"
t s3 declined "$READY; select unlink_me($P_SELF); $(as s3); select decide_team_join($JID,false,null); select status from team_join_requests"

# ---------- 練習：有連結球員的人都能回覆 ----------
rsvp() { echo "select set_rsvp('$E3',$P_SELF,'$1',null)"; }
ROW="from attendance where event_id='$E3' and player_id=$P_SELF"
RATE="select coalesce((select expected||'|'||present from player_attendance where player_id=$P_SELF),'none')"
t o1 yes "$O1M; $SELF; $(rsvp yes); select rsvp $ROW"
t o1 fail "$O1M; select set_rsvp('$E3','$PM','yes',null)"
# 比賽和其他活動只有球隊上的人；別的俱樂部的練習不行
t o1 fail "$O1M; $SELF; $(su_ "update public.events set kind='game' where id='$E3'"); $(rsvp yes)"
t o1 fail "$O1M; $SELF; $(su_ "update public.events set kind='other' where id='$E3'"); $(rsvp yes)"
t o1 fail "$O1M; $SELF; select set_rsvp('$E1',$P_SELF,'yes',null)"
# 全俱樂部的練習（沒有指定球隊）也能回覆
t o1 yes "$O1M; $SELF; $(su_ "delete from public.event_teams where event_id='$E3'"); $(rsvp yes); select rsvp $ROW"
# 點名：說會來的外隊球員在名單上；沒到算缺席，有到算出席
t s3 '1|0' "$O1M; $(as o1); $SELF; $(rsvp yes); $(as s3); select save_roll('$E3','{}'); $RATE"
t s3 '1|1' "$O1M; $(as o1); $SELF; $(rsvp yes); $(as s3); select save_roll('$E3',array[$P_SELF]); $RATE"
# 說不來、不確定、沒回覆：不算缺席，也不能點名
t s3 none "$O1M; $(as o1); $SELF; $(rsvp no); $(as s3); select save_roll('$E3','{}'); $RATE"
t s3 none "$O1M; $(as o1); $SELF; $(rsvp maybe); $(as s3); select save_roll('$E3','{}'); $RATE"
t s3 none "$O1M; $(as o1); $SELF; $(as s3); select save_roll('$E3','{}'); $RATE"
t s3 fail "$O1M; $(as o1); $SELF; $(rsvp no); $(as s3); select save_roll('$E3',array[$P_SELF])"
t s3 fail "$O1M; $(as o1); $SELF; $(as s3); select set_check_in('$E3',$P_SELF,true)"
# 點名後才改口：不來就移出名單，改成會來就算在內；已經點到的人不受影響
t o1 none "$O1M; $(as o1); $SELF; $(rsvp yes); $(as s3); select save_roll('$E3','{}'); $(as o1); $(rsvp no); $RATE"
t o1 '1|0' "$O1M; $(as s3); select save_roll('$E3','{}'); $(as o1); $SELF; $(rsvp yes); $RATE"
t o1 '1|1' "$O1M; $(as o1); $SELF; $(rsvp yes); $(as s3); select save_roll('$E3',array[$P_SELF]); $(as o1); $(rsvp no); $RATE"
t s3 '1|1' "$O1M; $(as o1); $SELF; $(rsvp yes); $(as s3); select save_roll('$E3',array[$P_SELF]); $(as o1); $(rsvp no); $(as s3); select save_roll('$E3',array[$P_SELF]); $RATE"
# 球隊上的人不受影響：說不來仍在點名名單上
t s3 '1|0' "$(as g3); select set_rsvp('$E3','$PK','no','sick'); $(as s3); select save_roll('$E3','{}'); select expected||'|'||present from player_attendance where player_id='$PK'"

echo "join team: $pass passed, $fail failed"; [[ $fail == 0 ]]
