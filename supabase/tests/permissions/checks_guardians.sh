# 一人多角色與家長小孩：身分搬遷、綁定本人、家長綁定
source "$(dirname "$0")/lib.sh"

# 搬遷：舊的「球員」「家長」都變成「成員」，管理員、教練不變
t a3 member "select role from club_members where user_id='$G3'"
t p1 member "select role from club_members where user_id='$P1'"
t a3 admin  "select role from club_members where user_id='$A3'"
t s3 staff  "select role from club_members where user_id='$S3'"
t a1 member "select role from invites where code='GKKD22'"
t a2 member "select role from invites where code='C2NVT2'"
# 身分只剩三種（舊版 App 送舊身分會被擋下）
t a1 fail "select create_invite('$C1','player')"
t a1 fail "select create_invite('$C1','parent')"
t a1 ok   "select create_invite('$C1','member')"
t a1 fail "select set_member_role('$C1','$P1','parent')"
t a1 member "select set_member_role('$C1','$P1','staff'); select set_member_role('$C1','$P1','member'); select role from club_members where user_id='$P1'"
t a1 fail "$(su_ "insert into club_members (club_id,user_id,role) values ('$C1','$X','player')")"

# 新增家長：教練可以，重複加不報錯也不重複
t s3 2 "select add_guardian('$PK','$A3'); select count(*) from player_guardians where player_id='$PK'"
t s3 2 "select add_guardian('$PK','$A3'); select add_guardian('$PK','$A3'); select count(*) from player_guardians where player_id='$PK'"
t a3 ok "select add_guardian('$PM','$S3')"
# 成員、別俱樂部、外人都不能加；不能把非成員綁成家長
t g3 fail "select add_guardian('$PK','$A3')"
t a2 fail "select add_guardian('$PK','$A2')"
t x  fail "select add_guardian('$PK','$X')"
t s3 fail "select add_guardian('$PK','$X')"
t s3 fail "select add_guardian('$PK','$A2')"
# 不能直接寫家長表
t a3 fail "insert into player_guardians (player_id,user_id) values ('$PK','$A3')"
t a3 fail "with d as (delete from player_guardians where player_id='$PK' returning 1) select count(*) from d"

# 移除家長：教練可以；本人可以移除自己；成員不能移除別人
t s3 0 "select remove_guardian('$PK','$G3'); select count(*) from player_guardians where player_id='$PK'"
t g3 0 "select remove_guardian('$PK','$G3'); select count(*) from player_guardians where user_id='$G3'"
t g3 fail "$(su_ "insert into player_guardians values ('$PK','$A3')"); select remove_guardian('$PK','$A3')"
t a2 fail "select remove_guardian('$PK','$G3')"

# 綁定本人帳號
t s3 "$S3" "select link_player_user('$PK','$S3'); select user_id from players where id='$PK'"
t s3 "$A3" "select link_player_user('$PK','$S3'); select link_player_user('$PK','$A3'); select user_id from players where id='$PK'"
t s3 none "select link_player_user('$PK','$S3'); select link_player_user('$PK',null); select coalesce(user_id::text,'none') from players where id='$PK'"
t s3 fail "select link_player_user('$PK','$A3'); select link_player_user('$PM','$A3')"
t s3 fail "select link_player_user('$PK','$X')"
t g3 fail "select link_player_user('$PK','$G3')"
t a2 fail "select link_player_user('$PK','$A2')"
# 不能直接改 user_id
t a3 fail "update players set user_id='$A3' where id='$PK'"

# 自己解除綁定：本人與家長都清掉
t g3 0 "select unlink_me('$PK'); select count(*) from player_guardians where user_id='$G3'"
t s3 none "select link_player_user('$PK','$G3'); $(as g3); select unlink_me('$PK'); select coalesce(user_id::text,'none') from players where id='$PK'"

# 綁定後立刻能替小孩回覆出席；解除後就不能
t s3 ok "select add_guardian('$PM','$G3'); $(as g3); select set_rsvp('$E3','$PM','yes',null)"
t g3 fail "select unlink_me('$PK'); select set_rsvp('$E3','$PK','yes',null)"

# 名單上的關係：同俱樂部成員看得到，外人看不到
t g3 "$G3|$PK|guardian" "select user_id||'|'||player_id||'|'||kind from club_member_links('$C3')"
t s3 2 "select link_player_user('$PM','$A3'); select count(*) from club_member_links('$C3')"
t x  0 "select count(*) from club_member_links('$C3')"
t a2 0 "select count(*) from club_member_links('$C3')"

# 成員名單只給管理員與教練；家長、球員只看得到自己那一筆
t g3 1 "select count(*) from club_members where club_id='$C3'"
t g3 "$G3" "select user_id from club_members where club_id='$C3'"
t s3 3 "select count(*) from club_members where club_id='$C3'"
t a3 3 "select count(*) from club_members where club_id='$C3'"
t s3 2 "select add_guardian('$PM','$G3'); $(as g3); select count(*) from club_member_links('$C3')"
t s3 0 "select link_player_user('$PM','$A3'); $(as g3); select count(*) from club_member_links('$C3') where user_id <> auth.uid()"
t s3 1 "select link_player_user('$PM','$A3'); select count(*) from club_member_links('$C3') where kind='self'"

echo "guardians: pass=$pass fail=$fail"; [[ $fail == 0 ]]
