# 俱樂部簡介與一人多守位
source "$(dirname "$0")/lib.sh"
SETD="with x as (update clubs set description='第一行'||chr(10)||'第二行' where id='$C3' returning 1) select count(*) from x"
t a3 1 "$SETD"
t s3 0 "$SETD"
t g3 0 "$SETD"
t a1 0 "$SETD"
t a3 fail "update clubs set description=repeat('字',501) where id='$C3'"
t a3 500 "update clubs set description=repeat('字',500) where id='$C3'; select char_length(description) from clubs where id='$C3'"
t g3 '第一' "$(as a3); update clubs set description='第一' where id='$C3'; $(as g3); select description from clubs where id='$C3'"

POS="select position from effective_rosters where team_id='$T3' and player_id='$PM'"
t s3 'P,SS,CF,UT' "select update_roster_entry('$T3','$PM',7,'P,SS,CF,UT'); $POS"
t s3 '1B,2B,3B,SS' "select update_roster_entry('$T3','$PM',7,'1B,2B,3B,SS'); $POS"
t s3 'P' "select update_roster_entry('$T3','$PM',7,'P'); $POS"
t s3 fail "select update_roster_entry('$T3','$PM',7,'P,C,1B,2B,3B')"
t g3 fail "select update_roster_entry('$T3','$PM',7,'P,SS')"

echo "positions and description: $pass passed, $fail failed"; [[ $fail == 0 ]]
