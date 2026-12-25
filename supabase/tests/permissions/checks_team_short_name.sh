# 球隊縮寫：管理員與該隊負責教練可以改；最多 3 個字、轉大寫、空白等於清空
source "$(dirname "$0")/lib.sh"
READ="select coalesce(short_name,'(none)') from teams where id='$T3'"
HEAD="$(su_ "insert into team_staff (team_id,user_id) values ('$T3','$S3')")"

# 管理員可以改，也可以清空
t a3 NLA "select set_team_short_name('$T3','NLA'); $READ"
t a3 1LG "select set_team_short_name('$T3',' 1lg '); $READ"
t a3 台北鷹 "select set_team_short_name('$T3','台北鷹'); $READ"
t a3 "(none)" "select set_team_short_name('$T3','NLA'); select set_team_short_name('$T3','  '); $READ"
t a3 "(none)" "select set_team_short_name('$T3','NLA'); select set_team_short_name('$T3',null); $READ"
# 超過 3 個字不行
t a3 fail "select set_team_short_name('$T3','NLAB')"
# 負責教練可以改；沒負責這隊的教練不行
t s3 U15 "$HEAD; select set_team_short_name('$T3','u15'); $READ"
t s3 fail "select set_team_short_name('$T3','U15')"
# 負責教練降為成員後不行
t s3 fail "$HEAD; $(as a3); select set_member_role('$C3','$S3','member'); $(as s3); select set_team_short_name('$T3','U15')"
# 家長、別俱樂部的管理員、外人不行；不存在的球隊不行
t g3 fail "$HEAD; select set_team_short_name('$T3','U15')"
t a1 fail "select set_team_short_name('$T3','U15')"
t x fail "select set_team_short_name('$T3','U15')"
t a3 fail "select set_team_short_name('49999999-0000-0000-0000-000000000000','U15')"
# 沒登入的人不能呼叫
t a3 fail "set local role anon; select set_team_short_name('$T3','U15')"
# 不能繞過函式直接改（沒有權限時報錯，或改不到任何一列）
t s3 fail "$HEAD; update teams set short_name='U15' where id='$T3'; select 1/(select count(*) from teams where id='$T3' and short_name='U15')"
# 新增球隊時的縮寫也套用同樣上限
t a3 fail "select create_team('$C3','New','NLAB',null)"

echo "team short name: $pass passed, $fail failed"; [[ $fail == 0 ]]
