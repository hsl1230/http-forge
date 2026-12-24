# Part 10 — If you measure the AI loop, don't turn telemetry into surveillance

*Series: designing agent integrations for unreliable actors. Each post stands alone.*

---

You add AI features and someone asks the obvious question: is this actually helping? Do agents propose changes humans accept? Do repaired tests stay green? Are we wasting tokens on truncated or retried calls?

The default answer is telemetry: send events to a backend, aggregate, build a dashboard. And with that, the prompts, code snippets, API responses, and occasionally tokens start flowing to infrastructure nobody on the team reviewed. For developer tooling, that's not a metrics feature. It's a trust incident waiting for a procurement review.

## Collect counts, locally, behind an opt-in flag

The useful signals are mostly counts and outcomes, not content:

- proposals created / applied / rejected,
- whether a repaired assertion's test stayed green on subsequent runs (retention),
- output truncations and follow-up detail calls,
- tool call failures by category.

These can be written to local files, disabled by default, and enabled with an explicit environment flag or setting. No prompts, no bodies, no secrets, no network upload path.

Two design rules make this credible:

1. **Opt-in, not opt-out.** If a user has to discover and disable telemetry, you've already lost their trust.
2. **Counts only.** If a field could contain user content, it doesn't belong in the metrics schema. No free-form "message" fields; use enumerated result codes.

## Why local-only is enough

Most of the value of loop metrics is for the person using the tool and for the people building it during development. Retention ("of the repairs we applied, how many held?") can be computed locally from run history that already exists. Aggregate product decisions can be made from opt-in user reports or anonymized, explicitly consented summaries — but the default must not require exfiltration.

If your business truly needs aggregate telemetry, make it a separate, clearly disclosed, content-free pipeline, and let local metrics remain fully functional without it.

## Retention is the metric that matters

"Did the AI repair help?" is the only question that justifies the feature. A proposal accepted is not success if the test fails again next run. Track attempts and their later outcomes, and compare like with like (same environment, comparable runs — the Part 5 rule). Otherwise you'll conclude repairs work because people only apply them when the test was already about to pass.

## Privacy is a feature of the architecture

The same boundary from Part 2 applies to metrics: if content never leaves the engine for the model, it shouldn't leave for telemetry either. Keeping metrics local is consistent with the rest of the design rather than a special exception.

## What you give up

- **Easy centrality.** You can't see all users' data in one dashboard. You need users to share reports when they want to, and you rely on issue reports more than graphs.
- **Some experimentation speed.** Feature decisions with local-only data are slower. That's a reasonable price for developer trust.
- **Discipline in schemas.** Enumerated fields only; no catch-all strings.

## The principle

**Local, opt-in, count-only metrics with no content and no upload path. Measure whether the loop helps without surveilling the people in it.**

Trust is the feature. Telemetry that undermines it is a bug.

> **In HTTP Forge.** AI-loop metrics are off unless the environment variable `HTTP_FORGE_AI_METRICS=1` is set. When on, counts are written to `.http-forge/metrics/ai-loop.json` in the workspace and nowhere else: no prompts, bodies, variable values or file contents, and no upload path.

---

*End of the 10-part series. Each post is designed to stand alone; the through-line is the same: compute facts deterministically, bound and redact what crosses to the model, and keep writes behind explicit review.*

**Discussion:** Have you shipped AI features that needed telemetry to justify themselves? Could you have answered the question with local counts and run history?
