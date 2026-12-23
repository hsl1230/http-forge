# Part 8 — Not every agent should see every tool

*Series: designing agent integrations for unreliable actors. Each post stands alone.*

---

When you expose an MCP server or a tool API, it's tempting to publish one flat list: read tools, write tools, delete tools, discovery tools, admin tools. Every connected client gets all of them. Then a read-only assistant gets talked into "just deleting that stale request" by a prompt-injected web page, or an exploratory agent starts regenerating suites while someone asked it to look around.

The usual mitigation is prompt text: "don't use write tools unless asked." That's an architectural boundary made of vibes.

## Capability profiles

Define tool profiles as named subsets of the tool list:

- **read-only** — inspection tools only.
- **execution** — run requests/suites, no mutation of definitions.
- **diagnose** — read + run-history/diagnosis tools.
- **maintain** — maintenance reports and proposals, no auto-apply.
- **author** — create/edit tools.
- **full** — everything.

The profile is chosen at server configuration or session setup. Tools outside the profile are not hidden in the prompt; they are **absent from the tool schema list** returned to the client. If the model can't see `delete_request`, no instruction in any fetched document can invoke it, because the call is rejected at dispatch as unknown.

This is the difference between "please don't" and "there is no button."

## Defense in depth, not a silver bullet

Profiles don't replace the other layers; they compose with them:

- Even in `author` or `full`, mutations require preview/apply with hashes (Part 3).
- Even in `maintain`, writes aren't auto-applied (Part 7).
- Even in `read-only`, outputs are still redacted and bounded (Parts 1–2).

Profiles shrink the attack surface; previews and redaction control what remains. If you only implement one defense, make it profiles — it eliminates entire classes of failure before the model sees a single schema.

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

---

*Next: pointing an agent at your backend is useful only if inference is labeled. — Part 9 on provenance and confidence.*

**Discussion:** How do you scope tools for untrusted agents today? Would you default a new integration to read-only, or to full with warnings?
