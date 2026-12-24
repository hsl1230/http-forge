# Part 1 — Your agent can drown in a single API response

*Series: designing agent integrations for unreliable actors. Each post stands alone.*

---

The first time you wire an LLM to an API tool, everything looks fine. Then one endpoint returns a 200 KB JSON body, and your agent's context window becomes 80% one request. The agent forgets the task, invents field names, or simply stops mid-plan. It wasn't the model's fault: you handed it a firehose and called it capability.

Token limits are the obvious problem. The subtler one is **reasoning quality**. Every irrelevant byte competes for attention. Raw responses also vary wildly between tools: one returns `{ data, meta }`, another returns a bare array, another throws a string. The agent has to reverse-engineer a different shape on every call, and models are bad at that when they're also supposed to be planning.

## The common fix is not a fix

The usual response is "add a truncate helper to each tool." This works until it doesn't:

- Every handler implements its own limit, or forgets to.
- Truncation cuts in the middle of JSON, leaving malformed output.
- Some tools return giant objects under innocent names (`headers`, `rawResponse`, `timings`).
- Error cases bypass the limit because the error path wasn't updated.
- The agent has no idea something was omitted, so it confidently reasons about incomplete data.

Per-tool limits are policy scattered across N places. They drift. They leak.

## Put the budget in the gateway

The pattern that holds up: **one envelope for every tool result, enforced at the dispatch boundary.**

Every tool returns the same top-level shape:

```
status      — success | running | error
summary     — one-line human/agent-readable outcome
data        — the tool-specific payload
artifacts   — references (ids, paths, uris) that are cheap to pass around
warnings    — non-fatal caveats
truncated   — boolean
nextActions — suggested follow-up call when more detail is needed
```

Keep each field to one job. `status` says whether the operation worked; `truncated` says whether the agent is seeing all of the result. A truncated result is still a success, so don't make "truncated" a status value. Likewise "needs approval" is a refusal the agent must act on, so model it as an error with a specific code, not a fourth status.

The dispatcher, not the individual handler, computes the serialized size against a single budget. If a result exceeds it, the dispatcher:

1. Trims the heaviest fields first,
2. Replaces them with explicit omission markers (e.g. `headers: { omitted: true, count: 12 }`),
3. Sets `truncated: true`,
4. Adds a `nextActions` entry telling the agent how to fetch the summary view or a specific slice.

The handler never needs to know the budget exists. New tools inherit the guarantee for free.

## Detail levels should preserve shape

Agents handle missing data much better than cleverly renamed data. A `detail: "summary"` mode should not return a different schema; it should return the same schema with heavy leaves marked omitted and counts preserved. The agent learns the shape once and knows exactly what it isn't seeing.

This matters for error recovery. If truncation silently drops the field the agent needs, it will guess. If the summary says `body: { omitted: true, bytes: 184320 }`, the agent can decide to fetch a field or a page instead of hallucinating.

## Two implementation details worth copying

**Budget the serialized form, not the in-memory object.** Byte size or token estimate of `JSON.stringify(result)` catches nested bloat that field-length checks miss.

**Make truncation a signal, not an exception.** A truncated result is still a successful tool call. Modeling it as an error makes agents retry the same oversized call in a loop. Modeling it as metadata lets them adapt.

## What you give up

- **A little per-tool tuning.** Sometimes the "right" thing to drop is domain-specific. You can allow handlers to declare a priority order of fields to shed, while the dispatcher enforces the cap.
- **Some detail on the first call.** That's the point. The agent pays a second round-trip only when it actually needs more.
- **A harder debugging story.** If you log only trimmed results, you can't explain what the agent saw. Keep a private, local full copy outside the model boundary if you need to debug.

## The principle

**Bound output in the gateway, keep the shape stable, and tell the actor what it can't see.**

An untrusted or merely confused actor can't flood itself, can't silently lose structure, and always has a documented path to the detail it actually needs.

> **In HTTP Forge.** Every MCP tool result, including the per-request `request__…` and per-run `collection__…` / `folder__…` / `suite__…` tools, passes through one boundary (`finalizeMcpResult`): redaction, then `detail: "summary"` projection, then a byte budget of `mcp.maxOutputBytes` (64 KiB by default, 4 KiB–1 MiB). An over-budget result comes back with `truncated: true` and a `nextActions` entry suggesting `detail: "summary"`. Response bodies over 4,096 characters are cut to a plain-text excerpt with `_truncated: true` and `totalLength`; pass `include: ["fullBody"]` to get them whole.

---

*Next: the execution layer needs real credentials. The model never does. — Part 2 on boundary redaction.*

**Discussion:** Do you enforce output limits per tool or centrally? Have you seen a model make worse decisions because of silent truncation rather than large inputs?
