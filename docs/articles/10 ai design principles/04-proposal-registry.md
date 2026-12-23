# Part 4 — A suggestion that lives in a chat transcript is not a proposal

*Series: designing agent integrations for unreliable actors. Each post stands alone.*

---

An agent reviews a test suite and proposes nine improvements. The user says "looks good, apply the third one." Later, in a new session, someone asks "did we ever apply that assertion fix?" Nobody knows. It was in a conversation that got compacted, archived, or lost. Another agent re-proposes a different version of the same change. Review becomes guesswork.

Chat is not storage. If a proposed change matters past the current turn, it needs a durable record with a lifecycle.

## Model proposals as first-class records

A proposal is a small structured object persisted outside the conversation:

```
id            — stable identifier
kind          — e.g. assertion_repair, structural_improvement
state         — draft | reviewed | applied | rejected
target        — what resource it changes
diff          — exact proposed change
provenance    — which surface/agent created it, from what evidence
contentHash   — hash of the proposed content
createdAt / updatedAt
```

Two operations govern it: **apply** and **reject**. Both are explicit, both are audited, and apply must match the recorded `contentHash`.

## Why the state machine matters

The states force a decision. A `draft` is not something that silently becomes real. Moving to `applied` or `rejected` is an event you can query. This lets you answer questions that otherwise stay folklore:

- How many proposals did agents create this month?
- Of the ones humans reviewed, what fraction were accepted?
- After an assertion repair was applied, did the test become more reliable or just pass?

The last question only works if applied proposals retain provenance back to the run or failure that motivated them.

## One registry, many surfaces

The real payoff is cross-surface consistency. A CLI command can list pending proposals. An editor panel can show the diff and reject. An agent can only create proposals and read them. All three operate on the same records, so "pending" means the same thing everywhere, and there is no second source of truth hidden in a tool-specific log.

This also creates a clean capability split: some actors can propose; some can approve; none can silently apply.

## Ties to preview hashes

If proposals can be applied, they should reuse the preview/apply machinery from Part 3: the proposal stores the hash of the proposed content, and apply verifies the target hasn't drifted. A proposal created against an old version of a file should not apply cleanly over a newer one; it should fail as stale and ask for regeneration.

## What you give up

- **Persistence cost.** Tiny, but real: a file or table and a retention policy.
- **Some ephemeral convenience.** "Just do it in this turn" flows now need a proposal record if they should be auditable. That's the trade you want.
- **Schema evolution.** Proposal kinds will grow; version the record.

## The principle

**Anything an agent proposes that might be accepted later belongs in a durable registry with explicit states, content hashes, and provenance.**

If it isn't recorded, it isn't reviewable. If it isn't reviewable, it isn't a proposal — it's just noise in a transcript.

---

*Next: an LLM will call a test flaky after one failure. — Part 5 on evidence thresholds.*

**Discussion:** Do you persist agent suggestions outside chat? What's your retention policy for accepted vs rejected proposals?
