# 由 run.sh 呼叫：每一項在交易裡以某個角色執行後回滾
P="psql -d ${TEST_DB:-perm_test} -qAt"
declare -A U=([a1]=a1 [p1]=b1 [a2]=a2 [x]=c1)
pass=0; fail=0
t() { # who expect(ok|fail|value) sql
  local who=$1 exp=$2 sql=$3
  local id="00000000-0000-0000-0000-0000000000${U[$who]}"
  out=$($P -v ON_ERROR_STOP=1 -c "begin; set local role authenticated; select set_config('request.jwt.claim.sub','$id',true); $sql; rollback;" 2>&1)
  err=$(echo "$out" | grep -c ERROR); [[ $err == 0 ]] && out=$(echo "$out" | tail -1)
  if [[ $exp == ok && $err == 0 ]] || [[ $exp == fail && $err != 0 ]] || [[ $exp != ok && $exp != fail && "$out" == "$exp" ]]; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL [$who expect $exp] $sql => $out"; fi
}
C1=20000000-0000-0000-0000-000000000001; C2=20000000-0000-0000-0000-000000000002
A1=00000000-0000-0000-0000-0000000000a1; P1=00000000-0000-0000-0000-0000000000b1; A2=00000000-0000-0000-0000-0000000000a2; X=00000000-0000-0000-0000-0000000000c1

# 讀取範圍
t x  0 "select count(*) from clubs"
t p1 1 "select count(*) from clubs"
t p1 2 "select count(*) from club_members"
t x  0 "select count(*) from club_members"
t p1 2 "select count(*) from profiles"          # 自己＋同俱樂部的 a1
t x  1 "select count(*) from profiles"          # 只有自己
t p1 0 "select count(*) from invites"
t a1 3 "select count(*) from invites"
t a2 1 "select count(*) from invites"
# 直接寫入一律被擋
t a1 fail "insert into club_members values ('$C1','$X','admin')"
t x  fail "insert into clubs (name, created_by) values ('Z','$X')"
t a1 fail "insert into invites (code, club_id, role, created_by) values ('ZZZZZ2','$C1','admin','$A1')"
t p1 0 "with u as (update clubs set name='hack' where id='$C1' returning 1) select count(*) from u"
t a1 1 "with u as (update clubs set name='New name' where id='$C1' returning 1) select count(*) from u"
t p1 0 "with u as (update club_members set role='admin' where user_id=auth.uid() returning 1) select count(*) from u"
# 個人名稱
t x  ok "insert into profiles (user_id, display_name) values (auth.uid(), 'Me') on conflict (user_id) do update set display_name = excluded.display_name"
t x  fail "insert into profiles (user_id, display_name) values ('$A2', 'Hack')"
t p1 0 "with u as (update profiles set display_name='Hack' where user_id='$A1' returning 1) select count(*) from u"
t p1 fail "update profiles set display_name='' where user_id=auth.uid()"
# 建立俱樂部
t x  admin "select create_club('New club'); select role from club_members where user_id=auth.uid()"
t x  fail "select create_club('')"
t x  fail "select create_club(repeat('a', 61))"
# 邀請
t p1 fail "select create_invite('$C1','player')"
t a2 fail "select create_invite('$C1','player')"
t a1 6 "select char_length((create_invite('$C1','parent')).code)"
t a1 0 "select count(*) from (select (create_invite('$C1','player')).code c) s where c !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$'"
t a1 fail "select create_invite('$C1','coach')"
t a1 t "select (create_invite('$C1','player')).expires_at between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour'"
t a1 ok "select revoke_invite('GKKD22')"
t a1 none "select revoke_invite('GKKD22'); select coalesce(join_club('GKKD22')::text,'none')"
t p1 fail "select revoke_invite('GKKD22')"
t a2 fail "select revoke_invite('GKKD22')"
# 加入
t x  $C1 "select join_club('GKKD22')"
t x  player "select join_club('GKKD22'); select role from club_members where user_id=auth.uid()"
t x  $C1 "select join_club('gkkd 22')"
t x  none "select coalesce(join_club('LATE22')::text,'none')"
t x  none "select coalesce(join_club('DEAD22')::text,'none')"
t x  none "select coalesce(join_club('NPPE22')::text,'none')"
t x  0 "select join_club('LATE22'); select count(*) from club_members where user_id=auth.uid()"
# 猜邀請碼：一小時內失敗 10 次後，連正確的邀請碼也暫時不能用
t x  fail "select count(join_club('NPPE22')) from generate_series(1,10); select join_club('GKKD22')"
t x  $C1 "select count(join_club('NPPE22')) from generate_series(1,9); select join_club('GKKD22')"
t x  0 "select count(*) from join_attempts"     # 不能直接讀取紀錄
t p1 player "select join_club('GKKD22'); select role from club_members where user_id=auth.uid() and club_id='$C1'"
t a1 admin "select join_club('GKKD22'); select role from club_members where user_id=auth.uid() and club_id='$C1'"
t x  parent "select join_club('C2NVT2'); select role from club_members where user_id=auth.uid()"
# 身分與成員
t a1 fail "select set_member_role('$C1',auth.uid(),'player')"
t a1 fail "select remove_member('$C1',auth.uid())"
t a1 ok "select set_member_role('$C1','$P1','admin'); select set_member_role('$C1',auth.uid(),'player')"
t a1 fail "select set_member_role('$C1','$P1','coach')"
t p1 fail "select set_member_role('$C1','$P1','admin')"
t a2 fail "select set_member_role('$C1','$P1','admin')"
t p1 ok "select remove_member('$C1',auth.uid())"
t p1 fail "select remove_member('$C1','$A1')"
t a1 1 "select remove_member('$C1','$P1'); select count(*) from club_members where club_id='$C1'"
t a2 fail "select remove_member('$C1','$P1')"
# 未登入
t x  ok "select 1"
# 兩位管理員同時把自己降級：至少要留下一位管理員
$P -c "update club_members set role='admin' where user_id='$P1'" >/dev/null
for who in $A1 $P1; do
  $P -c "begin; set local role authenticated; select set_config('request.jwt.claim.sub','$who',true); select set_member_role('$C1','$who','player'); select pg_sleep(1); commit;" >/dev/null 2>&1 &
done
wait
admins=$($P -c "select count(*) from club_members where club_id='$C1' and role='admin'")
if [[ $admins -ge 1 ]]; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL race: club left with $admins admins"; fi

echo "pass=$pass fail=$fail"; [[ $fail == 0 ]]
