# 每隊負責教練（只作顯示）：管理員與教練職員設定，對象必須是教練職員或管理員；成員看得到
source "$(dirname "$0")/lib.sh"

t a3 1 "select set_team_staff('$T3','$S3',true); select count(*) from team_staff where team_id='$T3'"
t a3 0 "select set_team_staff('$T3','$S3',true); select set_team_staff('$T3','$S3',false); select count(*) from team_staff where team_id='$T3'"
t a3 1 "select set_team_staff('$T3','$S3',true); select set_team_staff('$T3','$S3',true); select count(*) from team_staff where team_id='$T3'"
t a3 ok "select set_team_staff('$T3','$A3',true)"
# 教練職員也能設定；成員、外人、別俱樂部的管理員不行
t s3 1 "select set_team_staff('$T3','$S3',true); select count(*) from team_staff where team_id='$T3'"
t s3 0 "select set_team_staff('$T3','$S3',true); select set_team_staff('$T3','$S3',false); select count(*) from team_staff where team_id='$T3'"
t s3 fail "select set_team_staff('$T3','$G3',true)"
t g3 fail "select set_team_staff('$T3','$S3',true)"
t x fail "select set_team_staff('$T3','$S3',true)"
t a1 fail "select set_team_staff('$T3','$A1',true)"
# 只能指定這個俱樂部的教練職員或管理員
t a3 fail "select set_team_staff('$T3','$G3',true)"
t a3 fail "select set_team_staff('$T3','$X',true)"
# 不能直接寫入
t a3 fail "insert into team_staff (team_id,user_id) values ('$T3','$S3')"
# 成員看得到，外人看不到
SET="$(as a3); select set_team_staff('$T3','$S3',true)"
t g3 1 "$SET; $(as g3); select count(*) from team_staff where team_id='$T3'"
t x 0 "$SET; $(as x); select count(*) from team_staff where team_id='$T3'"
# 移除成員後不再是負責教練
t a3 0 "$SET; select remove_member('$C3','$S3'); select count(*) from team_staff where team_id='$T3'"
# 降為一般成員後也不再是負責教練
t a3 0 "$SET; select set_member_role('$C3','$S3','member'); select count(*) from team_staff where team_id='$T3'"

echo "team staff: $pass passed, $fail failed"; [[ $fail == 0 ]]
