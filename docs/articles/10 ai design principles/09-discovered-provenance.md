# Part 9 — Inference without confidence is just a guess in a nice format

*Series: designing agent integrations for unreliable actors. Each post stands alone.*

---

Point an agent at a backend repository and let it discover endpoints. It will find routes, infer request bodies, guess auth requirements, and emit something that looks authoritative. Some of it is right. The parts that are wrong tend to look exactly like the parts that are right: same JSON shape, same confidence in tone. A downstream agent then "uses" an endpoint that doesn't exist, or sends the wrong auth header, and the failure is blamed on the model.

The root cause is not the model. It's an inference system that emits findings without saying how firm they are or where they came from.

## Every finding carries provenance and confidence

If a tool derives an endpoint from source, each result should include:

- **framework** — express, fastify, nest, spring, fastapi, etc.
- **source file** (and ideally location) — where the evidence lives.
- **confidence** — high/medium/low, with a rule for when each applies.
- **derivation method** — regex fallback vs AST parse matters.

Unknown or dynamic patterns (generated paths, mounted routers in variables, expression paths) should yield **low confidence**, not silence and not fabricated certainty. Low confidence is a useful answer: it tells the agent to verify with a human or to inspect the source more closely.

## Determinism is part of the contract

Same repository state, same output:

- stable ordering (e.g. method ascending, path ascending, file ascending),
- no timestamps, no random ids, no incidental map ordering in the output,
- a content fingerprint over the discovered set so drift can be detected later.

This makes automated checks possible. You can't lock what changes between runs.

## Trust floor: false positives are worse than gaps

A discovery tool that reports 80% of endpoints accurately is usable. One that reports those plus 15 hallucinated endpoints that break execution is not. Set the bar explicitly:

> False positives that break execution are unacceptable; incomplete coverage is fine.

That principle drives design choices: prefer conservative parsing, mark uncertain patterns low-confidence, skip constructs you can't resolve rather than emitting a guess.

## Lock it with golden fixtures

For each supported framework, maintain a small fixture app and a **golden output** file containing the exact discovered endpoints. CI compares against the golden file. Any parser change that alters output must be a deliberate, reviewed update to the golden file.

This turns "did we regress discovery?" from a vibe into a diff. It also documents the intended granularity of detection for each framework.

## Drift is measurable once provenance exists

If generated artifacts record which endpoint/source they were derived from (e.g. `derived_from: endpointId`), you can later compare the current fingerprint against the recorded one and know which generated artifacts are stale. That's the foundation for Part 7's report-only maintenance: detect, propose, don't overwrite.

## What you give up

- **Coverage.** Conservative parsers miss dynamic routing. A human or a deeper analysis pass can fill gaps.
- **Fixture maintenance.** Adding a framework means adding a fixture and golden file.
- **More verbose output.** Provenance takes bytes. That's a good trade against silent hallucination; apply the Part 1 budget so provenance doesn't crowd out the payload.

## The principle

**Label every inference with provenance and confidence, keep output deterministic, prefer gaps over false positives, and lock behavior with golden files.**

An agent can work with "I'm not sure about this endpoint." It can't work with a confident lie.

> **In HTTP Forge.** Each endpoint discovered from backend source (by `generate_test_suite`, `generate_workflow` or `qa_api`) carries its `framework`, a `source` location, `confidence` (`high`, `medium` or `low`) and, when it was merged from several inputs, every contributing `sourceRefs` entry. Generated suites record the endpoint ids they came from (`derived_from`) along with the project's git hash and latest source modification time, which is what `check_drift` compares later. Express, Fastify, NestJS, Spring, FastAPI and Lambda each have a fixture app with an `expected.endpoints.golden.json` that the test suite compares against.

---

*Next: if you measure the AI loop, don't turn telemetry into surveillance. — Part 10 on local-only metrics.*

**Discussion:** Do you require confidence scores on AI-generated artifacts? How do you test parser/discovery changes today — snapshot tests, golden files, or manual inspection?
