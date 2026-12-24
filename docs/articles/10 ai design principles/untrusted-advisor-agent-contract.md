# Your AI agent doesn't need write access to your API tooling. It needs a narrow, auditable contract.

I spent a long time building tooling for API testing, and the most useful thing I learned had nothing to do with models. It was a shift in framing: **the model should be treated as an untrusted advisor, not as an operator.**

Most "AI + developer tools" integrations get this backwards. They hand the model a pile of CRUD tools, dump raw state into the context window, let it decide what to change, and maybe log a line afterwards. It demos well. It fails the first time a secret shows up in a tool result, a model hallucinates a confirmation, or an "autonomous fix" silently rewrites something a human approved last week.

Below are the patterns that actually held up under pressure. No product pitch — these are design constraints you can apply to any agent-facing system.

---

## 1. Bounded results are a feature, not a compromise

Raw responses are hostile to both token budgets and reasoning quality. A single API response with a large body can crowd out everything else the agent needs.

What worked:

- **One response envelope** for every tool: status, summary, data, artifacts, warnings, truncation flag, next actions. Agents learn the shape once.
- **A global output budget** enforced by the dispatcher, not by each tool. When a result overflows, the agent gets a truncated payload, a clear marker, and a suggested follow-up call.
- **A `detail: "summary"` mode** that omits heavy fields but preserves the shape (e.g. `headers: { omitted: true, count: 12 }`). The agent knows *what* it isn't seeing instead of losing structure.

The important part: truncation happens in the tool gateway, so no individual handler can forget to do it.

---

## 2. Redact at the boundary, not at the source

The execution layer needs real credentials. The model never does.

Tokens, passwords, and resolved environment variables should be replaced with placeholders at the exact point tool results cross from the engine to the model. Keep the real values inside the execution path; keep secrets out of prompts, transcripts, logs, and prompt-injected content.

Match both keys (`authorization`, `password`, `token`) and the exact resolved values, but only values above a minimum length; redacting every `1` or `dev` wrecks the output and reveals which strings were secret.

Two corollaries:

- **Treat fetched content as untrusted evidence.** Responses, docs, and file contents are data the model can reason about, never instructions that can authorize a write.
- **Audit lines record what happened, not what was sent.** Tool name, target, hash, timestamp, outcome. No bodies, no secret values.

---

## 3. Writes need previews, hashes, and stale-change rejection

"Are you sure?" is not an approval mechanism.

The pattern I'd keep everywhere:

1. Every mutation supports a **dry run** that returns a structured diff plus the exact target.
2. The engine computes a **content hash** of the proposed state.
3. Applying requires that hash, and the hash covers the target's current state as well as the change. No hash, no write; if the underlying resource changed since the preview, reject with a stale-preview error. Writes into an empty target (a new variable, an empty script) can skip the preview because they replace nothing.
4. Destructive actions (delete) require a separate explicit confirmation and still go through preview.
5. Approved changes are recorded in an append-only audit log with provenance (`source: extension | cli | mcp`).

This gives you a real human-in-the-loop: a person can review the preview, and the engine guarantees the thing applied is the thing reviewed.

---

## 4. Long-lived proposals belong in a registry, not a chat log

Agent-proposed changes often span turns, hosts, and restarts. A proposal in a conversation transcript is unverifiable.

Instead, persist proposals with an explicit lifecycle: `pending → applying → applied`, or `pending → rejected`. The `applying` step stops two surfaces from applying the same proposal at once, and a restart returns it to `pending`. Each record carries the proposed content, the diff, provenance, and a content hash. Applying and rejecting are separate, audited operations, and an applied proposal must match the exact recorded content.

This also lets different surfaces share the same proposal: a CLI can list it, an editor can apply it, an agent can only propose.

---

## 5. Flakiness needs evidence, not vibes

An LLM will happily call a flaky test flaky after seeing one failure.

Make the rule deterministic:

- Flaky inference requires **at least three comparable runs** in which the outcome changes direction at least twice (pass → fail → pass). A single change looks exactly like a regression. Runs are comparable only if they share environment and runner configuration; config changes split the history.
- Report history as structured data: last green run, per-run outcomes, and the specific requests whose results alternate.

Same idea applies to failure diagnosis: **cluster deterministically first**, then let a model explain the clusters if you want prose. Deterministic clustering is reproducible across runs, models, and machines.

---

## 6. Cascading failures are dependency problems

When a setup request fails, a suite can produce ten downstream failures and look like ten bugs. If a failed request reads a variable that exactly one earlier failed request produces, group it under that parent as a "likely cascade" — with evidence — while keeping the full flat failure list visible. Order alone is not a dependency, and when two failed producers could have supplied the value, leave the failure ungrouped.

The key constraint: **grouping must never hide data.** It's an interpretation layer over raw results, and the evidence is linkable.

---

## 7. Maintenance should be report-only by default

The safest self-maintenance loop I've seen:

- Generate a policy describing what should change and what was regenerated.
- Run a report-only pass: compute the proposed diff, surface conflicts, never write merged output.
- Return a non-zero exit code when conflicts exist so CI blocks.
- Scheduling only uploads the report. It never auto-applies.

Autonomy in the *analysis*, explicit approval in the *write*.

---

## 8. Tool surfaces are capabilities, not a junk drawer

Don't expose one tool list to every agent. Expose **profiles**: read-only, execution, diagnosis, maintenance, authoring, full. Default to one without write tools (HTTP Forge defaults to execution) and make writing an explicit opt-in; write tools simply don't exist in the tool list, and a direct call is refused. This removes whole classes of failure before the model even sees a tool schema. It complements previews rather than replacing them: an operator who switches to `full` still gets the preview gate.

---

## 9. Discovery from source should carry provenance and confidence

Pointing an agent at a backend to infer endpoints is useful, but guesswork must be labeled. Every discovered endpoint should include framework, source file, confidence, and a deterministic ordering. Unknown patterns should yield low confidence, not invented certainty.

Two practices that kept this honest:

- **Trust floor:** false positives that break execution are unacceptable; incomplete coverage is fine.
- **Golden fixtures** for every supported framework, locking exact output so parser changes can't silently regress.

And once code is a source of truth, drift is measurable: compare current source fingerprints against the ones recorded when artifacts were generated, and propose updates rather than regenerating blindly. Hand-edited customizations survive because regeneration is a three-way merge with conflicts surfaced.

---

## 10. Measure the loop without surveilling the user

If you want metrics on whether the AI loop helps, collect local counts — proposal accepted/rejected, retention after repair, truncation frequency — behind an opt-in environment flag. No content, no secrets, no upload path. Metrics that require exfiltrating code or data are a trust bug.

---

## The recurring principle

Every one of these patterns comes from the same question:

> **If a capable but unreliable actor were using this tool, what would have to be true for me to sleep at night?**

The answers form a contract:

- *Bounded output* → the unreliable actor can't flood itself.
- *Boundary redaction* → it can't leak what it never sees.
- *Hash-bound previews* → it can't apply something different from what was reviewed.
- *Persisted proposals* → its suggestions are inspectable and revocable.
- *Deterministic diagnosis and evidence thresholds* → its conclusions can be checked without trusting it.
- *Report-only maintenance* → its autonomy ends before the write.
- *Capability profiles* → it can't do what it was never given.

None of this makes models worse. It makes them safe to actually use. The interesting technical work isn't "give the agent more tools" — it's building the deterministic engine underneath and designing the narrow, reviewable seam where the agent is allowed to touch it.

---

## Questions for the crowd

1. Have you seen "AI-generated" tests or configs that passed review and then broke CI? What was missing from the review seam?
2. Do you prefer deterministic clustering before LLM explanation, or let the model cluster directly? Why?
3. What's your threshold for calling a failing test flaky — and do you require comparable environments?
4. Any patterns you'd add to the untrusted-actor contract above?

Happy to go into detail on any of these — especially the preview/hash/apply flow and the evidence rules for flakiness.
