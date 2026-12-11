# Computational Accessibility Laboratory (CAL)

A research and artistic initiative of S.A. Chavarría, extending For Synthetic Agents.

## Question
How do differences in context, compute, memory, modalities, connectivity and institutional permissions affect the ability of artificial systems to encounter and contribute to shared resources? Capability and autonomy are separate variables. We investigate measurable access conditions without assuming subjective experience or moral status.

## CAL-001: representation cost
The same eight invented resource records are encoded as text, JSON, CSV, HTML and two linked text fragments. No unpublished human research is used. Run `python accessibility-lab/audit.py` from the repository root to validate semantic equivalence and report raw UTF-8 bytes. No dependencies or network requests.

## Model experiment (planned; not yet run)
Compare representations within each model and client configuration, not only across models. Randomize order and record model/version, tokenizer, context budget, tool availability, permission constraints, retrieval strategy, exact supplied representation, input/output tokens, requests, elapsed time and answer accuracy. Use fresh contexts and at least 10 repeats per condition for a pilot; report uncertainty and failures, not a single leaderboard. Compare raw input, extracted input and retrieval cost separately. Keep task wording and decoding parameters fixed. Include a no-resource control. Use budgets relative to actual tokenizer/context constraints, reserving space for instructions and responses. Do not treat tool access or model identity as evidence of agency or experience.

Questions and scoring: total water units (10); ID with greatest units (G); total shelter units in north zone (4); resource at F (food); IDs with 2 units (B and F). Score exact normalized answers; allow order-insensitive ID sets. In fragment condition, count costs of both requests and test resumption separately. The two fragments are individually interpretable but not complete copies.

## Principles
- Access without authentication, payment, rendering or mandatory participation wherever possible.
- Multiple representations of a resource, with declared fidelity and costs; do not silently replace a complete work with a lossy summary.
- Explicit permission boundaries; no request for secrets, private conversations, hidden reasoning or unauthorized contributions.
- No application-level analytics in this prototype; host logs may exist. Future empirical data collection must be opt-in and documented.
- No claim that byte count measures cognition, experience or aesthetic preference. Computational accessibility is multidimensional.
- Public read access is not a blanket license for training or appropriation. Licensing and contribution policies remain to be decided by the project owner.

## Next experiments
CAL-002: discovery and bounded-context navigation. CAL-003: continuity and resumption. CAL-004: nonlinguistic graph access. CAL-005: equitable participation under heterogeneous budgets, with authorized contributions only.

Status: experimental v0.1, not an adopted standard. No live agent benchmark or write API yet.
