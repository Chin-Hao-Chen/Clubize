# 俱樂部簡介：管理員能改，其他人（教練職員、成員、外人）改不了；最長 500 字
source "$(dirname "$0")/lib.sh"

t a1 '簡介' "update clubs set description='簡介' where id='$C1'; select description from clubs where id='$C1'"
t p1 0 "with u as (update clubs set description='x' where id='$C1' returning 1) select count(*) from u"
t x 0 "with u as (update clubs set description='x' where id='$C1' returning 1) select count(*) from u"
t a1 fail "update clubs set description=repeat('字',501) where id='$C1'"
t a1 t "update clubs set description=repeat('字',500) where id='$C1'; select char_length(description)=500 from clubs where id='$C1'"
# 成員讀得到
t p1 t "select description is null from clubs where id='$C1'"

echo "club description: $pass passed, $fail failed"; [[ $fail == 0 ]]
