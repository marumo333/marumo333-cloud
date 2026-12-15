package harness.canon

import rego.v1

# ハーネスの正本パス。差分がここを含むと stay を拒否する。被覆率にはしない。
# プロダクト（features/ src/ app/ apps/ crates/）は product_path。feature-gate が振る舞いと型と cargo を見る。

canon_path(p) if startswith(p, ".cursor/skills/")

canon_path(p) if startswith(p, ".cursor/agents/")

canon_path(p) if p == ".cursor/hooks.json"

canon_path(p) if startswith(p, ".cursor/hooks/")

# 周の台帳は置かない。正本は必須集合と席のピンだけ。失敗の記録は docs/learnings.md。
canon_path(p) if p == "cycle/required-cycle.json"

canon_path(p) if p == "cycle/model-routing.yaml"

canon_path(p) if p == "AGENTS.md"

canon_path(p) if startswith(p, "docs/decisions/")

canon_path(p) if startswith(p, "policy/")

canon_path(p) if startswith(p, "scripts/")

canon_path(p) if startswith(p, "formal/")

canon_path(p) if p == "package.json"

canon_path(p) if p == "pnpm-lock.yaml"

canon_path(p) if p == "README.md"

canon_path(p) if p == "TEMPLATE.md"

canon_path(p) if startswith(p, ".github/workflows/")

paths contains p if {
	some p in input.diff_paths
	canon_path(p)
}

product_path(p) if startswith(p, "features/")

product_path(p) if startswith(p, "src/")

product_path(p) if startswith(p, "app/")

product_path(p) if startswith(p, "apps/")

product_path(p) if startswith(p, "crates/")

product_paths contains p if {
	some p in input.diff_paths
	product_path(p)
}
