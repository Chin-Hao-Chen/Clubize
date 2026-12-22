# 邀請一律以「成員」加入；教練/職員只能在成員與教練/職員之間調整
source "$(dirname "$0")/lib.sh"

# 新邀請：不用給身分；舊版 App 送其他身分也只會是成員
t a1 member "select (create_invite('$C1')).role"
t a1 member "select (create_invite('$C1','member')).role"
t a1 member "select (create_invite('$C1','staff')).role"
t a1 member "select (create_invite('$C1','admin')).role"
t s3 fail "select create_invite('$C3')"
t g3 fail "select create_invite('$C3')"
# 用舊版 App 的「管理員」邀請加入，仍然是成員
t a1 member "create temp table i on commit drop as select (create_invite('$C1','admin')).code c; $(as x); select join_club((select c from i)); select role from club_members where user_id='$X'"
# 種子裡遷移前就發出的管理員、教練邀請：照樣能用，但加入後是成員
t x member "select join_club('ADMN22'); select role from club_members where user_id=auth.uid()"
t x member "select join_club('STFF22'); select role from club_members where user_id=auth.uid()"
# 資料表本身也不接受其他身分
t a1 fail "$(su_ "insert into invites (code,club_id,role,created_by) values ('ZZZZZ2','$C1','admin','$A1')")"

# 教練/職員：成員與教練/職員之間可以來回
t s3 staff "select set_member_role('$C3','$G3','staff'); select role from club_members where user_id='$G3' and club_id='$C3'"
t s3 member "select set_member_role('$C3','$G3','staff'); select set_member_role('$C3','$G3','member'); select role from club_members where user_id='$G3' and club_id='$C3'"
# 不能指派管理員（包含自己），也不能動管理員
t s3 fail "select set_member_role('$C3','$G3','admin')"
t s3 fail "select set_member_role('$C3','$S3','admin')"
t s3 fail "select set_member_role('$C3','$A3','member')"
t s3 fail "$(su_ "update club_members set role='admin' where club_id='$C3' and user_id='$G3'"); select set_member_role('$C3','$A3','staff')"
t s3 fail "select set_member_role('$C3','$G3',null)"
# 一般成員、別俱樂部的教練、外人都不行
t g3 fail "select set_member_role('$C3','$G3','staff')"
t s3 fail "select set_member_role('$C1','$P1','staff')"
t x fail "select set_member_role('$C3','$G3','staff')"
# 移除成員、改職稱仍只有管理員
t s3 fail "select remove_member('$C3','$G3')"
t s3 fail "select set_member_title('$C3','$G3','Boss')"
# 管理員不變
t a3 admin "select set_member_role('$C3','$G3','admin'); select role from club_members where user_id='$G3' and club_id='$C3'"

# 完整流程：加入 → 教練升為教練/職員 → 指派球隊 → 降回成員後自動不再負責
JOIN="select join_club('ADMN22')"
t a1 "staff|1" "$(as x); $JOIN; $(as a1); select set_member_role('$C1','$X','staff'); select set_team_staff('$T1','$X',true); select (select role from club_members where user_id='$X' and club_id='$C1')||'|'||(select count(*) from team_staff where user_id='$X')"
t a1 0 "$(as x); $JOIN; $(as a1); select set_member_role('$C1','$X','staff'); select set_team_staff('$T1','$X',true); select set_member_role('$C1','$X','member'); select count(*) from team_staff where user_id='$X'"

echo "join as member: $pass passed, $fail failed"; [[ $fail == 0 ]]
