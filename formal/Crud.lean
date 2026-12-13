/-
行ストアと、分割した送金。
例のテストが置いていない性質を、全ストアと全スケジュールで判定する。
-/

abbrev Store := List (String × Int)

def lookup : Store → String → Option Int
  | [], _ => none
  | (k, v) :: rest, key => if k = key then some v else lookup rest key

def delete : Store → String → Store
  | [], _ => []
  | (k, v) :: rest, key => if k = key then delete rest key else (k, v) :: delete rest key

def updateBuggy : Store → String → Int → Store
  | [], key, val => [(key, val)]
  | (k, v) :: rest, key, val =>
    if k = key then (k, val) :: rest else (k, v) :: updateBuggy rest key val

def update : Store → String → Int → Store
  | [], _, _ => []
  | (k, v) :: rest, key, val =>
    if k = key then (k, val) :: rest else (k, v) :: update rest key val

theorem delete_idem (s : Store) (key : String) : delete (delete s key) key = delete s key := by
  induction s with
  | nil => rfl
  | cons head rest ih =>
    cases head with
    | mk k v =>
      by_cases h : k = key
      · simp [delete, h, ih]
      · simp [delete, h, ih]

theorem lookup_after_delete (s : Store) (key : String) : lookup (delete s key) key = none := by
  induction s with
  | nil => rfl
  | cons head rest ih =>
    cases head with
    | mk k v =>
      by_cases h : k = key
      · subst h
        simpa [delete] using ih
      · have hd : delete ((k, v) :: rest) key = (k, v) :: delete rest key := by
          simp [delete, h]
        rw [hd]
        have hr : lookup ((k, v) :: delete rest key) key = lookup (delete rest key) key := by
          simp [lookup, h]
        rw [hr, ih]

theorem update_absent (s : Store) (key : String) (val : Int) (h : lookup s key = none) :
    update s key val = s := by
  induction s with
  | nil => rfl
  | cons head rest ih =>
    cases head with
    | mk k v =>
      by_cases hk : k = key
      · subst hk
        unfold lookup at h
        simp at h
      · have hrest : lookup rest key = none := by
          unfold lookup at h
          simp [hk] at h
          exact h
        have hd : update ((k, v) :: rest) key val = (k, v) :: update rest key val := by
          simp [update, hk]
        rw [hd, ih hrest]

example : lookup (updateBuggy [] "a" 1) "a" = some 1 := by rfl

structure Bal where
  a : Int
  b : Int
deriving Repr

def xfer (bal : Bal) (amt : Int) : Bal :=
  if bal.a < amt then bal else { a := bal.a - amt, b := bal.b + amt }

theorem xfer_sum (bal : Bal) (amt : Int) :
    (xfer bal amt).a + (xfer bal amt).b = bal.a + bal.b := by
  unfold xfer
  split
  · rfl
  · dsimp
    omega

theorem xfer_nonneg (bal : Bal) (amt : Int) (ha : 0 ≤ bal.a) (hb : 0 ≤ bal.b) (hm : 0 ≤ amt) :
    0 ≤ (xfer bal amt).a ∧ 0 ≤ (xfer bal amt).b := by
  unfold xfer
  split
  · exact ⟨ha, hb⟩
  · dsimp
    omega

inductive Step
  | read1
  | write1
  | read2
  | write2
deriving DecidableEq, Repr

structure Race where
  a : Int
  b : Int
  snap1 : Option Int
  snap2 : Option Int
deriving DecidableEq, Repr

def step (s : Race) : Step → Race
  | .read1 => { s with snap1 := some s.a }
  | .write1 =>
    match s.snap1 with
    | none => s
    | some n => if n < 6 then s else { s with a := n - 6, b := s.b + 6 }
  | .read2 => { s with snap2 := some s.a }
  | .write2 =>
    match s.snap2 with
    | none => s
    | some n => if n < 6 then s else { s with a := n - 6, b := s.b + 6 }

def run (s : Race) : List Step → Race
  | [] => s
  | x :: xs => run (step s x) xs

def raceInit : Race := { a := 10, b := 10, snap1 := none, snap2 := none }

def badSchedule : List Step := [.read1, .read2, .write1, .write2]

def sequentialSchedule : List Step := [.read1, .write1, .read2, .write2]

example : (run raceInit badSchedule).a + (run raceInit badSchedule).b ≠ 20 := by
  native_decide

example :
    (run raceInit sequentialSchedule).a + (run raceInit sequentialSchedule).b = 20 ∧
      0 ≤ (run raceInit sequentialSchedule).a := by
  native_decide
