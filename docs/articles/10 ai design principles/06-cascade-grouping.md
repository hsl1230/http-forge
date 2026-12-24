# Part 6 — Ten failures are often one root cause wearing a disguise

*Series: designing agent integrations for unreliable actors. Each post stands alone.*

---

A suite runs 40 requests. Twelve fail. The dashboard shows twelve red rows, an agent writes twelve bug summaries, and someone spends a day triaging. Then it turns out the login request failed first, nothing downstream ever got a token, and all twelve failures are one incident.

Flat failure lists scale poorly with dependency-heavy flows (auth → setup → CRUD → teardown). Worse, an AI assistant handed a flat list will happily invent a distinct cause for every row, because each row looks like independent evidence.

## Group by dependency, not by guesswork

If the suite definition or request metadata tells you the order of execution and which variables flow from one request to the next, you can identify likely cascades deterministically:

- A request fails at position N.
- Later requests read a variable that request produces.
- Mark the later failures as **likely cascades** under that parent, with evidence pointing to the upstream failure and the dependency.

Order alone is not a dependency. "Ran after the failure" is true of every later request, including the ones that failed for their own reasons; grouping on order would hide real bugs under the first failure. Use order only to decide which producer came first, and require a data link for the edge.

When two earlier failed requests both produce the variable a failing request reads, you can't tell which failure it inherited. Leave that failure ungrouped rather than picking one.

The parent remains a normal failure. The children remain failures; they're just annotated with a probable cause. Crucially, **the flat list is never replaced** — grouping is an interpretation layer on top of raw results.

## Why not let the model cluster?

You can, and it will sometimes find patterns the rule-based grouping misses (e.g. two independent requests failing for the same external reason). But as a *primary* mechanism it has two problems:

1. **Non-determinism.** Different runs, models, or prompts produce different clusterings for the same data.
2. **Unfalsifiable grouping.** "These failures are related" with no link back to evidence is hard to review and easy to trust.

Use deterministic clustering to establish the baseline interpretation, then optionally let a model add hypotheses as explicitly labeled, evidence-linked commentary.

## Keep the evidence linkable

Every group should cite:

- the parent failure (request id, attempt, error),
- the dependency edge (the variable, its producer, and the order that makes the producer upstream),
- the member failures.

In a UI, children link to the parent; in a CLI or JSON output, the group includes IDs. This matters for debugging: when the upstream fix lands, a reader can check whether each child actually disappears. If it doesn't, the "cascade" hypothesis was wrong and that's useful information.

## What about suites without declared dependencies?

Variable references (`{{token}}` in a URL, header or body, a script that sets `token`) are present in most formats even without declared dependencies. If you have none, don't fabricate dependencies: fall back to the flat list and say so. A confident wrong grouping is worse than no grouping.

## What you give up

- **Some nuance.** A child failure can coincidentally look like a cascade while also having its own bug. Grouping as "likely" rather than "definitely" keeps that honest.
- **Parsing effort.** You need enough structure from the suite/runner to infer dependency edges. Existing variable references (`{{token}}` style) are usually enough.
- **UI complexity.** Expandable groups and "show all failures" need care so nothing looks hidden.

## The principle

**Cluster failures deterministically along data dependencies, label members as likely cascades with evidence, leave ambiguous cases ungrouped, and never remove the flat view.**

Fewer red rows isn't the goal. Fewer *wrong* conclusions is.

> **In HTTP Forge.** Cascade groups link a failing request to an earlier failed request that sets a `{{variable}}` it reads. Each edge cites the variable, the producer and the execution order, with `high` confidence when both requests come from the suite definition and `medium` otherwise. A failure with more than one failed upstream producer of the same variable stays ungrouped. Suites saved on disk hold only request references, so each request is looked up in its collection to find the variables it sets and reads. The Test Suite diagnosis panel shows the groups as expandable rows next to the unchanged flat failure list, and `diagnose_run` and `http-forge check diagnose` return them as `cascadeGroups` beside the full `diagnoses`.

---

*Next: autonomy in analysis, explicit approval in the write. — Part 7 on report-only maintenance.*

**Discussion:** How do you currently distinguish a root-cause failure from its downstream noise? Would you trust an LLM-authored cascade grouping more or less than an order-and-variable rule?
