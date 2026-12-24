# Part 8 — Not every agent should see every tool

*Series: designing agent integrations for unreliable actors. Each post stands alone.*

---

When you expose an MCP server or a tool API, it's tempting to publish one flat list: read tools, write tools, delete tools, discovery tools, admin tools. Every connected client gets all of them. Then a read-only assistant gets talked into "just deleting that stale request" by a prompt-injected web page, or an exploratory agent starts regenerating suites while someone asked it to look around.

The usual mitigation is prompt text: "don't use write tools unless asked." That's an architectural boundary made of vibes.

## Capability profiles

Define tool profiles as named subsets of the tool list:

- **read-only** — inspection tools only.
- **execution** — run requests/suites, no mutation of definitions.
- **diagnose** — read + run-history/diagnosis tools, no writes.
- **maintain** — maintenance reports and proposals, no writes at all.
- **author** — create/edit/delete tools and proposal apply.
- **full** — everything.

Check membership against the names, not just the intent. It is easy for an "apply the repair" tool to land in `diagnose` because it's part of the diagnosis flow, or for `delete_*` to land in `maintain` because maintenance "cleans up". Any tool that writes belongs only in profiles whose name says they write.

Run tools need care too. If some tools are generated per resource (one tool per request or suite), a profile defined as a fixed name list silently drops them, and the "execution" profile can't execute anything. Match those by pattern.

The profile is chosen at server configuration or session setup. Tools outside the profile are not hidden in the prompt; they are **absent from the tool schema list** returned to the client. If the model can't see `delete_request`, no instruction in any fetched document can invoke it, because the call is rejected at dispatch as unknown.

This is the difference between "please don't" and "there is no button."

## Defense in depth, not a silver bullet

Profiles don't replace the other layers; they compose with them:

- Even in `author` or `full`, mutations require preview/apply with hashes (Part 3).
- Even in `maintain`, writes aren't auto-applied (Part 7).
- Even in `read-only`, outputs are still redacted and bounded (Parts 1–2).

Profiles shrink the attack surface; previews and redaction control what remains. Neither is enough alone: a profile does nothing for the operator who sets `full` to get work done, and previews do nothing against a tool that shouldn't have been callable. Profiles are the cheapest place to start because they remove whole classes of failure before the model sees a single schema, but plan for all three layers.

## Make the default safe

Defaults matter more than config docs. Default to the narrowest profile that supports the expected use, or require the operator to opt into write capability explicitly. A server that starts in `read-only` and asks to be widened is one where an accidental misconfiguration leaks less.

Also make the active profile visible in status output and in tool results (or at least in a `get_server_info`-style call). When a user wonders why a tool is "missing," the answer should be one call away, not a doc dive.

## What you give up

- **Some setup friction.** Integrations must pick a profile. Provide presets and a clear mapping from use case.
- **Dynamic capability requests.** An agent can't escalate its own profile. Escalation is a human/config action. That's the design.
- **A larger config surface.** Keep profile definitions static and versioned so changes are reviewable.

## The principle

**Expose capabilities, not a junk drawer. Select the tool subset by role; absent tools beat prompt instructions.**

If an untrusted actor cannot invoke a tool because it isn't in the schema, you don't have to rely on the actor's judgment at all.

> **In HTTP Forge.** `mcp.toolProfile` defaults to `execution`: agents can read collections and (redacted) environments, run requests, folders, collections and suites, and diagnose results, but cannot create, edit or delete definitions. Running a request still sends it, so a `POST` or `DELETE` in a collection can change data on the server under test; use `read-only` where that matters. `diagnose` is a narrower run-and-explain set without environment access or `apply_assertion_repair`; `maintain` adds drift, coverage, spec validation and suggestions to it, still with no writes; `author` adds writes, deletes and proposal apply. Per-resource run tools (`request__…`, `collection__…`, `folder__…`, `suite__…`) are included in `execution`, `diagnose` and `maintain`. Hidden tools are absent from `tools/list`, and a direct call fails with `FORBIDDEN` naming the setting to change. The same rule is enforced by the standalone MCP server and the VS Code extension.

---

*Next: pointing an agent at your backend is useful only if inference is labeled. — Part 9 on provenance and confidence.*

**Discussion:** How do you scope tools for untrusted agents today? Would you default a new integration to read-only, or to full with warnings?
