abbrev Store := List (String × Int)

def updateBuggy : Store → String → Int → Store
  | [], key, val => [(key, val)]
  | (k, v) :: rest, key, val =>
    if k = key then (k, val) :: rest else (k, v) :: updateBuggy rest key val

/-- 空のストアへの update は行を作らない、という主張。 -/
theorem missing_update_inserts_nothing : updateBuggy [] "a" 1 = [] := by
  rfl
