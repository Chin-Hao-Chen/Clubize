# 刪除自己的帳號：唯一管理員不能刪；其他人刪除後會員資格、家長綁定、本人綁定、個人資料與帳號都消失，球員資料留給球隊
source "$(dirname "$0")/lib.sh"

DEL="select delete_my_account()"
t g3 '0|0|0|0' "$DEL; reset role; select (select count(*) from club_members where user_id='$G3')||'|'||(select count(*) from player_guardians where user_id='$G3')||'|'||(select count(*) from profiles where user_id='$G3')||'|'||(select count(*) from auth.users where id='$G3')"
# 球員資料保留
t g3 1 "$DEL; select count(*) from players where id='$PK'"
# 本人綁定的球員：保留球員、解除綁定
t g3 t "$(su_ "update public.players set user_id='$G3' where id='$PM'"); $DEL; reset role; select user_id is null from players where id='$PM'"
# 待核准的連結小孩請求一併取消（請求者帳號刪除後整筆消失）
t g3 0 "select request_player_link('$C3','$PM','guardian'); $DEL; reset role; select count(*) from child_link_requests where player_id='$PM'"
# 負責教練也一併移除
t s3 0 "$(as a3); select set_team_staff('$T3','$S3',true); $(as s3); $DEL; reset role; select count(*) from team_staff where user_id='$S3'"
# 唯一管理員不能刪
t a3 fail "$DEL"
t a1 fail "$DEL"
# 有第二位管理員時可以刪，俱樂部與邀請的建立者轉給另一位管理員
t a1 "$P1|$P1" "select set_member_role('$C1','$P1','admin'); $DEL; reset role; select (select created_by from clubs where id='$C1')||'|'||(select created_by from invites where code='GKKD22')"
# 沒登入不能呼叫
t x fail "select set_config('request.jwt.claim.sub','',true); $DEL"

echo "account: $pass passed, $fail failed"; [[ $fail == 0 ]]
