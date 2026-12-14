----------------------------- MODULE CrudCorrect -----------------------------
\* Update は既存の行だけを変える。

EXTENDS FiniteSets

Keys == {"k1", "k2"}
Values == {0, 1}

VARIABLES present, born, val

vars == <<present, born, val>>

TypeOK ==
  /\ present \subseteq Keys
  /\ born \subseteq Keys
  /\ val \in [Keys -> Values]

Init ==
  /\ present = {}
  /\ born = {}
  /\ val = [k \in Keys |-> 0]

Create(k, v) ==
  /\ k \notin present
  /\ present' = present \cup {k}
  /\ born' = born \cup {k}
  /\ val' = [val EXCEPT ![k] = v]

Update(k, v) ==
  /\ k \in present
  /\ val' = [val EXCEPT ![k] = v]
  /\ UNCHANGED <<present, born>>

Delete(k) ==
  /\ k \in present
  /\ present' = present \ {k}
  /\ born' = born \ {k}
  /\ UNCHANGED val

Next ==
  \E k \in Keys :
    \/ \E v \in Values : Create(k, v) \/ Update(k, v)
    \/ Delete(k)

Spec == Init /\ [][Next]_vars

PresentSubsetBorn == present \subseteq born

=============================================================================
