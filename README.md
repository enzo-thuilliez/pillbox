<div align="center">

# pillbox

**AI-assisted staff scheduling for pharmacies. A CP-SAT solver builds the schedule; an LLM
copilot turns "Sam is sick until Thursday" into feasible options you pick with one click.**

[![CI](https://github.com/enzo-thuilliez/pillbox/actions/workflows/ci.yml/badge.svg)](https://github.com/enzo-thuilliez/pillbox/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-111?style=flat-square)](LICENSE)
![Solver: OR-Tools CP-SAT](https://img.shields.io/badge/solver-OR--Tools%20CP--SAT-111?style=flat-square)
![Runs on: Cloudflare free tier](https://img.shields.io/badge/runs%20on-Cloudflare%20free%20tier-111?style=flat-square)

[Why](#why) · [How it fits together](#how-it-fits-together) · [How it works](#how-it-works) · [Stack](#stack) · [Privacy](#privacy-by-design) · [Roadmap](https://github.com/enzo-thuilliez/pillbox/milestones)

</div>

![Elsa is away for two days: three schedules are proposed, and one is applied](docs/demo.webp)

*An invented team. Someone is away for two days: the solver proposes, you pick. The wait for the
solver is cut.*

<p align="center">
  <img src="docs/week-dark.webp" width="70%" alt="The week in dark mode: one row per person, one capsule per shift">
  <img src="docs/week-phone.webp" width="22%" alt="The same week on a phone, one day at a time">
</p>

A half-day is a compartment of the pill box, a shift is a capsule in the colour of the role, and
pink always means "this would change"
([ADR-019](DECISIONS.md#adr-019-the-interface-borrows-from-the-pharmacy-in-plain-css)).

> **Status: M1, not deployed yet.** Rewrite of a production prototype used daily by an independent
> pharmacy in France. Everything runs locally and the deployment is ready to be turned on
> ([#8](https://github.com/enzo-thuilliez/pillbox/issues/8)). See the [roadmap](https://github.com/enzo-thuilliez/pillbox/milestones).

## Why

A pharmacy can never be left without a pharmacist, never with a single person on site, and
every employee must hit their exact contract hours on a two-week A/B cycle. Re-planning by hand
when someone calls in sick takes an hour. pillbox does it in seconds and never breaks a hard
rule.

## How it fits together

```mermaid
flowchart LR
    user["Pharmacist<br/>browser"] --> access["Cloudflare Access"]
    access --> web["Web app<br/>React · Vite"]
    web -- "/api" --> api["API<br/>Cloudflare Worker<br/>no public address"]
    api <--> d1[("D1 · EU<br/>names stay here")]
    api -- "pseudonymous request" --> llm["Workers AI<br/>copilot"]
    llm -- "typed event" --> api
    api -- "pseudonymous problem" --> solver["CP-SAT solver<br/>FastAPI · HF Space"]
    solver -- "up to 3 schedules,<br/>or what blocks them" --> api
```

The public demo and the previews of pull requests use a second API and database, with an
invented team only ([ADR-015](DECISIONS.md#adr-015-the-demo-and-the-previews-share-an-invented-team)).

The API is the only component that knows real names. The copilot and the solver only ever see
IDs like `E3` ([ADR-007](DECISIONS.md#adr-007-pseudonymize-before-any-call-that-leaves-the-api)).

## How it works

1. Describe what happened, in plain French.
2. The copilot asks only for what is missing (until when? for what reason?), and you confirm.
3. The solver produces up to three schedules with different trade-offs: fewest changes, changes
   shared between people, shorter days.
4. You pick one; it is applied, and can be undone.

It handles absences, busy times that need more people, and two people swapping days. When no
schedule is possible, the app says what blocks it, such as the hours without a pharmacist.

The LLM never writes a schedule. It extracts structured events. Every
schedule comes from the solver
([ADR-003](DECISIONS.md#adr-003-the-llm-is-an-interface-never-the-optimizer)).

### Does the copilot understand?

[`evals/`](evals) holds 35 requests in French with the expected event, run against the real model.
No score yet: it needs the Cloudflare account that comes with
[#8](https://github.com/enzo-thuilliez/pillbox/issues/8).

## Stack

| Layer | Tech | Hosting (free tier) |
| --- | --- | --- |
| Web | React, TypeScript, Vite | Cloudflare Pages |
| API | Cloudflare Worker, D1 (SQLite) | Cloudflare Workers |
| LLM | Workers AI (open-weight models), AI Gateway | Cloudflare |
| Solver | Python, FastAPI, Google OR-Tools CP-SAT | Hugging Face Space |
| Auth | Cloudflare Access | Cloudflare Zero Trust |

Everything runs on free tiers ([ADR-009](DECISIONS.md#adr-009-free-tiers-only)).

## Privacy by design

Real staff data never enters this repository, the LLM or the solver. Names stay in D1 behind
Cloudflare Access; everything else sees pseudonymous IDs. CI fails if a real name or the
pharmacy's identity appears anywhere in the code or commit messages. Details in
[DECISIONS.md](DECISIONS.md) (ADR-005 to ADR-008).

## Development

Needs Node.js 22.19 or later, npm and [uv](https://docs.astral.sh/uv/). First setup, with an invented team:

```sh
npm ci
cp apps/api/.dev.vars.example apps/api/.dev.vars
npm run migrate -w @pillbox/api
npm run seed -w @pillbox/api
```

Then, each in its own terminal:

```sh
npm run dev:solver
npm run dev:api
npm run dev:web
```

The copilot needs a Cloudflare login: replace `npm run dev:api` with
`npm run dev:ai -w @pillbox/api`. Everything else works without an account.

Humans and coding agents follow the same rules: [AGENTS.md](AGENTS.md) for the workflow and
hard rules, [DECISIONS.md](DECISIONS.md) for the ADRs, [CONTRIBUTING.md](CONTRIBUTING.md) for
the issue → PR flow.

## License

[MIT](LICENSE)
