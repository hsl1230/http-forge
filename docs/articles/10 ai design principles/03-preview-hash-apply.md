# Part 3 — "Are you sure?" is not an approval mechanism

*Series: designing agent integrations for unreliable actors. Each post stands alone.*

---

Watch an agent modify a config file. It proposes a change, the interface shows a confirm dialog, a human clicks yes, and the tool writes. Everyone feels safe. Now look closer. Between the proposal and the click, the file changed — a teammate pushed, another process edited it, or the agent's own next turn regenerated it. The tool applies the change against the *new* state, not the one the human reviewed. The approval was theater.

There's a second failure mode: the agent describes what it will do in prose, the human approves the prose, and the actual write differs slightly from the description. Prose is not a diff. Models paraphrase.

## What real approval requires

Three properties:

1. **The reviewer sees the exact change.** A structured diff of the target, not a description.
2. **Applying is bound to what was reviewed.** If the target changed after review, the apply fails.
3. **Nothing is implied.** Destructive operations need an explicit confirmation separate from the preview.

The mechanism that delivers all three: **hash-bound previews.**

## The preview → apply flow

Every mutating tool supports a dry run that returns:

- the exact target identifier,
- a structured diff (before/after, or a patch),
- `previewHash` — a hash of the proposed change and the target's current content.

Applying requires:

- the same change parameters,
- the `previewHash` from the preview.

The engine recomputes the hash at apply time from the current target state and the proposed change. If it differs, the call fails with a stale-preview error and **nothing is written**. The audit log records the rejected attempt.

This is optimistic concurrency control applied to human review. The hash is the version token. Approving an action means approving a specific content-addressed change, not a mood.

Three details decide whether this is a control or a decoration:

- **The hash must be required, not optional.** If apply works without a hash and only checks it "when supplied", an agent can skip the preview entirely, and the gate only stops callers who were already careful. Refuse a replacing write that arrives without a hash, with an error that tells the agent how to get one.
- **The hash must cover the target's current state, not just the arguments.** A hash of `{ requestId, newUrl }` doesn't change when someone else edits the request, so a stale preview still matches. Fingerprint the target as it is when previewed and again when applied.
- **Recompute it immediately before the write, in the same code path.** If the check and the write are separate calls, the window between them is a new race. In a file-backed tool a small window remains unless you lock; keep it as short as the storage allows.

## Additive writes are the exception

Not every write replaces something. Creating a new environment, setting a variable that isn't set yet, or writing a script into an empty slot destroys nothing, and making them a two-step call adds friction with no safety gain. A reasonable rule: **writes that overwrite or remove existing content need a preview; writes into an empty target don't.** Decide "empty" from the stored state at apply time, not from what the agent claims.

## Destructive actions get their own gate

Delete is special: it cannot be "reviewed then applied" through the same casual path as an update. A delete preview should:

- return `requiresConfirmation: true` and the exact target,
- refuse to delete on a dry run,
- require `confirm: true` on a separate call, in addition to matching the preview hash.

Two distinct actions — preview, then confirmed apply — prevents an agent from "rolling up" a destructive step into a larger plan and having it pass under a single approval.

## Why audits need provenance

If previews are audited, log the event shape: tool, target, preview hash, outcome (`applied`, `apply_rejected`), reason (`stale-preview`, `preview-required`), timestamp, and the **originating surface** (for example `extension`, `cli`, `mcp`). Provenance matters when you're investigating "who changed this, from where?" and when you want to measure how often agents propose things humans reject.

## What you give up

- **An extra round-trip for every change.** That's inherent to review. Automate the packaging (preview + apply helper), not the gate.
- **Concurrent edits collide more visibly.** That's the feature. The alternative is silent overwrite.
- **Agents must carry the hash between turns.** Keep it in the structured tool response; don't make the agent reconstruct it.

## The principle

**Review a diff, bind apply to a content hash, reject stale previews, and gate destructive actions separately.**

"Are you sure?" asks about intent. A hash asks about content. Only the second one is a control.

> **In HTTP Forge.** Replacing and deleting MCP writes (`update_request`, `delete_request`, `rename_collection`, `set_environment_variable` on a set variable, suite edits, `apply_request_enhancements`, `apply_env_vars` and others) accept `dryRun: true` and return a `diff`, `target` and SHA-256 `previewHash` that covers the arguments and a fingerprint of the target's current state. Repeating the call without `previewHash` fails with `NEEDS_APPROVAL` ("Preview required: call … with the same arguments and dryRun:true …") and logs a `preview-required` event; a hash from an outdated preview fails and logs `stale-preview`. Deletes also need `confirm: true`. Writes into empty targets apply directly. Workspaces that need the old behaviour can set `mcp.mutationPreview: "optional"`, which checks the hash only when one is supplied.

---

*Next: a suggestion that lives only in a chat transcript is not a proposal. — Part 4 on proposal registries.*

**Discussion:** Have you built human-in-the-loop approval that turned out to be cosmetic? Would stale-change rejection break any of your current workflows?
