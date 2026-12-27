# 帳號姓名分成名字與姓氏；教練與管理員可以修改球員姓名
source "$(dirname "$0")/lib.sh"
N="select first_name||'|'||last_name||'|'||display_name from profiles where user_id="
# 現有帳號：全名先放在名字
t a1 'Admin One||Admin One' "$N'$A1'"
# 新版 App 只寫兩格，顯示名稱自動合成；第一次登入與之後修改都一樣
UP() { echo "insert into profiles (user_id, first_name, last_name) values ('$1','$2','$3') on conflict (user_id) do update set user_id=excluded.user_id, first_name=excluded.first_name, last_name=excluded.last_name"; }
t a1 '小明|王|小明 王' "$(UP $A1 ' 小明 ' ' 王 '); $N'$A1'"
t a1 '小明||小明' "$(UP $A1 小明 王); $(UP $A1 小明 ''); $N'$A1'"
t x 'New|Person|New Person' "$(su_ "delete from public.profiles where user_id='$X'"); $(UP $X New Person); $N'$X'"
t a1 81 "$(UP $A1 "$(printf 'a%.0s' {1..40})" "$(printf 'b%.0s' {1..40})"); select char_length(display_name) from profiles where user_id='$A1'"
t a1 fail "$(UP $A1 '  ' 王)"
t a1 fail "$(UP $A1 "$(printf 'a%.0s' {1..41})" '')"
t a1 fail "$(UP $A1 小明 "$(printf 'b%.0s' {1..41})")"
# 舊版 App 只寫顯示名稱：放進名字、清掉舊的姓氏；沒改就保留兩格
OLD() { echo "insert into profiles (user_id, display_name) values ('$1','$2') on conflict (user_id) do update set user_id=excluded.user_id, display_name=excluded.display_name"; }
t a1 '大華 陳||大華 陳' "$(UP $A1 小明 王); $(OLD $A1 '大華 陳'); $N'$A1'"
t a1 '小明|王|小明 王' "$(UP $A1 小明 王); $(OLD $A1 '小明 王'); $N'$A1'"
t x 'Old App||Old App' "$(su_ "delete from public.profiles where user_id='$X'"); $(OLD $X 'Old App'); $N'$X'"
# 不能改別人的
t p1 0 "with u as (update profiles set first_name='壞' where user_id='$A1' returning 1) select count(*) from u"
t p1 fail "$(UP $A1 壞 人)"

# 球員姓名：教練與管理員可以改；家長、別的俱樂部不行
RN="with u as (update players set first_name='新名', last_name='新姓' where id='$PM' returning 1) select count(*) from u"
t s3 1 "$RN"
t a3 1 "$RN"
t g3 0 "$RN"
t a1 0 "$RN"
t s3 fail "update players set first_name='  ' where id='$PM'"

echo "names: $pass passed, $fail failed"; [[ $fail == 0 ]]
