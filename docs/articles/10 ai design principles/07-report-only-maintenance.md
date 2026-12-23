# Part 7 — Maintenance should be report-only by default

*Series: designing agent integrations for unreliable actors. Each post stands alone.*

---

"Self-maintaining tests" sounds great until the first autonomous rewrite. A generated suite gets regenerated after an API change, a human-tuned assertion is overwritten, and the failure appears three weeks later in a release branch. The tool "kept things up to date." It also deleted knowledge.

The mistake is equating maintenance with writing. The valuable, safe half is detection and proposal. Writing is a separate decision that deserves a separate actor.

## Split the loop into report and apply

A maintenance run should be able to do everything except write merged output:

1. **Detect drift** — compare current source state against what artifacts were generated from (e.g. git hash + file freshness).
2. **Generate candidate changes** — regenerated content alongside the existing content.
3. **Compute a three-way diff** — base (what was generated before), current (human-edited), regenerated (new output).
4. **Flag conflicts** — places where the human changed the same region the regenerator wants to change.
5. **Emit a report and a non-zero exit code when conflicts exist** — so CI blocks.

That's a complete workflow that never touches the repo.

## Three-way merge, not overwrite

A two-way "regenerate and replace" destroys customizations. Three-way merge preserves any region the human changed as long as the regenerated version didn't change the same region. Where both changed, it's a conflict, and conflicts must be reported, never silently resolved in favor of either side.

This is the same logic as git merges applied to generated artifacts — familiar, explainable, and it gives maintainers a real diff to review.

## Scheduling only uploads

If maintenance runs on a schedule, the job should run the report step and publish the report. It must not auto-apply, even when there are zero conflicts. A zero-conflict report is a strong signal for a human to apply, and making apply a separate action keeps the scheduled job incapable of surprising anyone.

## Why not "apply only when safe"?

Because "safe" is decided by the same tool that proposes the change. A single actor that both judges safety and performs the write has no external check. Even if the conflict detector is right 99% of the time, the 1% is silent and often not caught until much later. Report-only makes the failure mode a slightly annoying pending proposal instead of lost work.

## What you give up

- **A human step.** Yes. For generated code that carries human edits, that step is the point.
- **Freshness.** Maintainers have to act on reports. Pair this with notifications or a dashboard so proposals aren't forgotten.
- **More artifacts.** Reports and policies add files. Give them a clear location and retention.

## The principle

**Autonomy in analysis; explicit approval in the write. Maintenance emits reports, surfaces conflicts, blocks CI on conflict, and schedules only reports.**

The safest self-maintenance loop is one that can fail without changing a single file.

---

*Next: not every agent should see every tool. — Part 8 on capability profiles.*

**Discussion:** Would your team accept auto-apply for zero-conflict regenerations? What would it take to make that safe?
