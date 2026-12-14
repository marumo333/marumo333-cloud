--------------------------- MODULE TransferAtomic ---------------------------
\* 送金の読み取りと書き込みを 1 アクションにまとめたもの。

EXTENDS Integers

VARIABLES a, b, pc1, pc2

vars == <<a, b, pc1, pc2>>

Init ==
  /\ a = 10
  /\ b = 10
  /\ pc1 = "go"
  /\ pc2 = "go"

Xfer1 ==
  /\ pc1 = "go"
  /\ IF a >= 6 THEN
       /\ a' = a - 6
       /\ b' = b + 6
     ELSE
       UNCHANGED <<a, b>>
  /\ pc1' = "done"
  /\ UNCHANGED pc2

Xfer2 ==
  /\ pc2 = "go"
  /\ IF a >= 6 THEN
       /\ a' = a - 6
       /\ b' = b + 6
     ELSE
       UNCHANGED <<a, b>>
  /\ pc2' = "done"
  /\ UNCHANGED pc1

Stall ==
  /\ pc1 = "done"
  /\ pc2 = "done"
  /\ UNCHANGED vars

Next == Xfer1 \/ Xfer2 \/ Stall

Spec == Init /\ [][Next]_vars

SumOk == a + b = 20
NonNeg == a >= 0 /\ b >= 0

=============================================================================
