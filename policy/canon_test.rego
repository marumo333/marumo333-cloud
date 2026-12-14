package harness.canon_test

import rego.v1

import data.harness.canon

test_scripts_and_hooks_are_canon if {
	canon.canon_path("scripts/feature-gate.mjs")
	canon.canon_path(".cursor/hooks/block-secret-write.mjs")
	canon.canon_path("AGENTS.md")
	canon.canon_path("package.json")
	canon.canon_path("pnpm-lock.yaml")
	canon.canon_path("README.md")
	canon.canon_path("TEMPLATE.md")
	canon.canon_path(".cursor/hooks.json")
	canon.canon_path(".cursor/hooks/block-env-read.mjs")
	canon.canon_path("cycle/required-cycle.json")
	canon.canon_path("cycle/model-routing.yaml")
	canon.canon_path(".github/workflows/feature-gate.yml")
	canon.canon_path("formal/store.mjs")
}

test_learnings_and_benchmarks_are_not_canon if {
	not canon.canon_path("knowledge/learnings.md")
	not canon.canon_path("knowledge/features/F-0001.yaml")
	not canon.canon_path("docs/learnings.md")
	not canon.canon_path("cycle/events.jsonl")
	not canon.canon_path("cycle/code-quality.yaml")
	not canon.canon_path(".claude/AGENTS.md")
	not canon.canon_path(".codex/hooks.json")
	not canon.canon_path(".agents/skills")
}

test_living_decisions_are_canon if {
	canon.canon_path("docs/decisions/0016-definition-of-done.md")
}

test_scratch_logger_is_not_canon if {
	not canon.canon_path(".cursor/log_subagent_model.mjs")
}

test_product_paths_are_outside_canon if {
	not canon.canon_path("features/demo/requirements.md")
	not canon.canon_path("src/main.ts")
	not canon.canon_path("app/page.tsx")
	canon.product_path("features/demo/requirements.md")
	canon.product_path("src/main.ts")
	canon.product_path("app/page.tsx")
	canon.product_path("apps/web/page.tsx")
	canon.product_path("crates/core/src/lib.rs")
	not canon.product_path("scripts/feature-gate.mjs")
	not canon.product_path("docs/learnings.md")
}

test_diff_keeps_product_paths if {
	got := canon.product_paths with input as {"diff_paths": ["src/a.ts", "scripts/feature-gate.mjs", "features/x/requirements.md"]}
	got == {"src/a.ts", "features/x/requirements.md"}
}
