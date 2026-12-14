---------------------------- MODULE TransferRace ----------------------------
\* 2 つの送金が、残高の読み取りと書き込みのあいだに交わる。
\* 各送金は a から b へ 6 を動かす。開始時の残高はどちらも 10。

EXTENDS Integers

VARIABLES a, b, snap1, snap2, pc1, pc2

vars == <<a, b, snap1, snap2, pc1, pc2>>

Init ==
  /\ a = 10
  /\ b = 10
  /\ snap1 = 0
  /\ snap2 = 0
  /\ pc1 = "read"
  /\ pc2 = "read"

Read1 ==
  /\ pc1 = "read"
  /\ snap1' = a
  /\ pc1' = "write"
  /\ UNCHANGED <<a, b, snap2, pc2>>

Write1 ==
  /\ pc1 = "write"
  /\ IF snap1 >= 6 THEN
       /\ a' = snap1 - 6
       /\ b' = b + 6
     ELSE
       UNCHANGED <<a, b>>
  /\ pc1' = "done"
  /\ UNCHANGED <<snap1, snap2, pc2>>

Read2 ==
  /\ pc2 = "read"
  /\ snap2' = a
  /\ pc2' = "write"
  /\ UNCHANGED <<a, b, snap1, pc1>>

Write2 ==
  /\ pc2 = "write"
  /\ IF snap2 >= 6 THEN
       /\ a' = snap2 - 6
       /\ b' = b + 6
     ELSE
       UNCHANGED <<a, b>>
  /\ pc2' = "done"
  /\ UNCHANGED <<snap1, snap2, pc1>>

Stall ==
  /\ pc1 = "done"
  /\ pc2 = "done"
  /\ UNCHANGED vars

Next == Read1 \/ Write1 \/ Read2 \/ Write2 \/ Stall

Spec == Init /\ [][Next]_vars

SumOk == a + b = 20
NonNeg == a >= 0 /\ b >= 0

=============================================================================
