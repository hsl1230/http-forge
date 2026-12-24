# Part 5 — An LLM will call a test flaky after one failure

*Series: designing agent integrations for unreliable actors. Each post stands alone.*

---

Ask a model "is this test flaky?" and it will find a story. It saw one failure and one pass; that's enough for a confident paragraph about timing, network conditions, and shared state. The paragraph is fluent and wrong often enough to be dangerous. Human engineers do a milder version of the same thing: one red build, a shrug, "must be flaky."

Flakiness is an empirical claim. It should require evidence, and the rules for evidence should be code, not prose.

## Make the threshold explicit

A workable rule:

- Flakiness is only inferred from **at least three comparable runs**.
- Within those runs, a request's outcome must **change direction at least twice** (pass → fail → pass, or fail → pass → fail).
- Runs are **comparable** only if they share environment and runner configuration. A change to either splits the history; you don't compare before/after a config change.
- Flakiness is attributed to **specific requests**, not just the suite, whenever per-request outcomes are available.
- The output states the evidence: which runs, what outcomes, and why they're comparable.

The run count alone isn't the point; the transitions are. With two runs, a pass followed by a fail is one change, and one change looks exactly like a regression: something broke and stayed broken. Three runs with only one change (pass, pass, fail) still look like that. Only when the outcome flips and flips back do you have evidence of instability rather than change. Pick your own numbers, but make them constants in code and report them with the verdict.

## Separate two kinds of "flaky"

There's a difference between:

- **Intermittent**: same request passes and fails across comparable runs. This is flakiness.
- **Changed**: a request failed consistently after a deployment. This is a regression or a moved contract, not flakiness.

Only intermittent alternating outcomes across comparable runs should count. A single pass/fail pair around a config change is a signal that something changed, not that something is unstable.

There's also a third case that looks like the first: the test is fine, but **the data behind it moves**. A shared test account gets modified by another suite, a record expires, a rate limit kicks in on busy days, an endpoint returns "today's" items. The outcomes alternate, so the deterministic rule correctly flags the request, but "flaky test" is the wrong diagnosis; the fix belongs in test data or environment isolation. The verdict should say what was observed (alternating outcomes) and leave the cause open, so the model's explanation can consider data as well as timing.

## Don't let the model be the judge

The deterministic layer computes:

```
comparableGroups  — runs grouped by environment + runner fingerprint
outcomes          — per request, ordered P/F/—
lastGreenRunId    — the most recent fully green run
flakyRequests     — requests meeting the threshold
```

The model can *explain* those findings in prose if you want. It should not *produce* them. The benefits are reproducibility (same history, same verdict), auditability (the verdict cites run IDs), and no silent drift as models change.

This is a general pattern: **compute facts deterministically, generate language optionally.** The model is good at the second part. Don't ask it to do the first.

## History is the product

To make any of this possible, runs need to persist structured outcomes: run id, suite, environment, runner fingerprint, per-request pass/fail, timestamps. Not just an HTML report. A UI that shows "flaky" without the underlying run list is asking for trust it hasn't earned.

Baselines fall out of the same data: the last green run on a comparable configuration, used to compare a failing run against what "working" looked like.

## What you give up

- **Sensitivity.** With a three-run floor, a genuinely flaky test might need a few runs before it's flagged. That's acceptable; false positives erode trust faster than delayed detection.
- **Storage.** Run history grows. Retention and summarization are needed, but keep the raw outcomes for the window you use for inference.
- **Cross-environment comparison.** If your environments aren't fingerprintable, you can't compare runs properly. Invest in a runner fingerprint.

## The principle

**Flakiness is a claim backed by comparable-run evidence, computed deterministically, attributable to specific requests.**

If a model can call something flaky from two data points, so can a random number generator. Require the evidence; let the model explain it afterward.

> **In HTTP Forge.** `list_run_history` groups a suite's runs by environment and a runner-config fingerprint (iterations, stop-on-error, delay between requests). A request is listed as flaky only with at least three comparable runs and at least two outcome changes, and each entry carries `transitions`, `comparableRuns` and a reason such as "Outcome alternated 2 times across 3 comparable runs." `get_run_baseline` returns the last green comparable run, or `incomparable` when the configuration changed. `http-forge check diagnose` applies the same rule: matching failures carry `flaky: true` and a warning to re-run before changing assertions, and they stay in the failure list.

---

*Next: ten failures are often one root cause wearing a disguise. — Part 6 on cascade grouping.*

**Discussion:** How many runs does your team require before calling something flaky? Do you compare runs only within identical environment/config fingerprints?
