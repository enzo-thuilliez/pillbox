# Decisions

Short architecture decision records. Add new entries at the bottom; never rewrite accepted
ones, supersede them instead.

## ADR-001: Monorepo, npm workspaces for TypeScript, uv for Python

- **Status:** accepted (2026-11-05)
- **Context:** Three deployables (web, API, solver) share one domain model and must evolve
  together. Two languages are involved.
- **Decision:** One repo. TypeScript packages under `apps/` and `packages/` as npm workspaces.
  The Python solver under `services/solver/`, managed with `uv`.
- **Consequences:** One PR can change the schema, the API and the solver together. CI runs
  both toolchains.

## ADR-002: The solver stays Python and is a stateless HTTP service

- **Status:** accepted (2026-11-05)
- **Context:** The prototype's CP-SAT model is validated: with no change in input, it
  reproduces the pharmacy's real schedule exactly. OR-Tools has no first-class JS binding that
  runs in a Worker.
- **Decision:** Port the model as is to a FastAPI service on a free Hugging Face Space. It
  receives a full problem (pseudonymous employees, rules, events) and returns schedules. It
  stores nothing.
- **Consequences:** Cold starts on the free tier; the UI must show progress. The API owns all
  state. A golden test guards the "same input, same schedule" property.

## ADR-003: The LLM is an interface, never the optimizer

- **Status:** accepted (2026-11-05)
- **Context:** LLMs produce plausible but infeasible schedules and cannot guarantee hard
  constraints (pharmacist always present, contract hours).
- **Decision:** The LLM only (1) classifies a request into a typed event and asks for missing
  fields, and (2) summarizes solver results in plain French. Every schedule comes from the
  solver, run once per objective to produce 2–3 options.
- **Consequences:** Hard constraints cannot be lifted from the chat. LLM quality is measured on
  extraction (evals), not on schedule quality.

## ADR-004: One schema package is the source of truth

- **Status:** accepted (2026-11-05)
- **Context:** Event types (absence, peak, swap…) and their required fields drive the copilot's
  questions, the API validation and the solver input.
- **Decision:** Define them with Zod in `packages/schema`. Export JSON Schema for the LLM tool
  definitions and for the solver's Pydantic models (checked in CI for drift).
- **Consequences:** Adding an event type is one schema change plus a solver handler.

## ADR-005: Cloudflare D1 for persistence, EU jurisdiction

- **Status:** accepted (2026-11-05)
- **Context:** The prototype wrote JSON files to disk. Pages and HF Space have no persistent
  disk, and the pharmacist must find her data from any device.
- **Decision:** D1, created with EU jurisdiction. The Worker is the only reader and writer.
- **Consequences:** Migrations live in `apps/api/migrations`. A JSON export/backup is offered
  in the UI.

## ADR-006: Cloudflare Access for authentication

- **Status:** accepted (2026-11-05)
- **Context:** A handful of known users, staff data, no budget, no wish to maintain auth code.
- **Decision:** Put Cloudflare Access (email one-time code) in front of the web app and API.
  The API also verifies the Access JWT.
- **Consequences:** No login code in the app. The public demo is a separate deployment with
  fictitious data and no Access.

## ADR-007: Pseudonymize before any call that leaves the API

- **Status:** accepted (2026-11-05)
- **Context:** Free LLM tiers and the public HF Space give no confidentiality guarantee.
- **Decision:** The API replaces employee names with stable IDs (`E1`, `E2`…) before calling the
  LLM or the solver, and maps them back on return. Free-text notes are never sent.
- **Consequences:** The LLM resolves names through a tool that maps "Sam" to `E3` inside the
  API; it never sees the roster.

## ADR-008: No real data in the repository

- **Status:** accepted (2026-11-05)
- **Context:** The repo is public. The prototype's history contains real names and the
  pharmacy's identity, so it is not reused.
- **Decision:** Fresh history. Fixtures and the golden test use fictitious names. CI runs
  gitleaks. A custom denylist check (real names, pharmacy name) was dropped on 2026-11-16: it
  needed a secret that Dependabot PRs cannot read, so they always failed.
- **Consequences:** Keeping real data out relies on review and on gitleaks.

## ADR-009: Free tiers only

- **Status:** accepted (2026-11-05)
- **Context:** Built for a small independent pharmacy; running cost must be zero.
- **Decision:** Cloudflare Pages, Workers, D1, Workers AI, AI Gateway, Access; Hugging Face
  CPU Space. No dependency that requires a paid plan.
- **Consequences:** Model choice is limited to Workers AI's catalog and its daily free
  allocation. Usage is low (one user, a few requests a day).

## ADR-010: English codebase, French product

- **Status:** accepted (2026-11-05)
- **Decision:** Code, docs, issues and commits in English. UI, prompts and LLM replies in
  French. Domain terms keep their French name where they have no exact equivalent (documented
  in the glossary in AGENTS.md).

## ADR-011: Names are masked before the LLM reads the request

- **Status:** accepted (2026-12-23), refines ADR-007
- **Context:** ADR-007 has the LLM resolve names through a tool. To call it, the LLM must first
  read "Sam is sick", so the name has already left the API.
- **Decision:** The API replaces every known name in the text with its ID before the call, and
  the LLM has no name tool. A name that fits several people, or someone who left, becomes
  "quelqu'un", and the copilot asks who is meant. An ID the user did not name is dropped.
- **Consequences:** The LLM never reads a known name, nor one with a typo or two (amended
  2026-12-24): a word close to a name of the team is read as that name, unless it is a common
  French word. The user sees who was understood before confirming. A name of three letters or less
  that is misspelled, one with more typos, or that of someone outside the team, does reach Workers
  AI. The model is
  `gemma-4-26b-a4b-it`: function calling, no data retention, within the free allocation.

## ADR-012: Options apply to dated weeks, never to the reference schedule

- **Status:** accepted (2026-12-23)
- **Context:** An absence has dates; the reference schedule is a two-week pattern. Contract hours
  are a hard constraint, so no schedule ever contains overtime and a "no overtime" objective
  would change nothing.
- **Decision:** A date maps to week A or B through one known week A. Applying an option stores a
  new version of that dated week, and undo deletes the latest version. The three objectives are
  fewest changes, changes shared between people, and shorter longest days. The API applies only
  what the solver proposed, by objective: the client cannot send a schedule.
- **Consequences:** The pattern stays intact when the absence ends. After an option is applied,
  the solver stays close to the applied schedule but still counts hours from the reference.

## ADR-013: The solver finds what blocks a week, and fixed sentences say it

- **Status:** accepted (2026-12-24), narrows ADR-003 for this case
- **Context:** When a week has no schedule, the user needs to know why. #12 planned a text written
  by the LLM. An LLM may name the wrong cause, and only IDs could be sent to it.
- **Decision:** `POST /explain` solves the same model with every hard constraint breakable at a
  price: mandatory rules give first, then contract hours, then minimum staff. The web app turns
  the result into fixed French sentences with the real names. No LLM call.
- **Consequences:** The cause comes from the model, and works without Workers AI. It is one way to
  unblock the week, not the only one. Hard constraints stay on in `/solve`: the user changes a
  rule or an absence, then asks again.

## ADR-014: The web app is the only public entrance

- **Status:** accepted (2026-12-24), completes ADR-006
- **Context:** The web app calls `/api` on its own address, and Access protects one address at a
  time. The solver runs on a public Hugging Face address. Preview deployments run code nobody has
  reviewed yet.
- **Decision:** The API Worker has no public address: a Pages Function hands `/api` over to it
  through a service binding, with the Access token, which the API still checks. The solver
  requires a token shared with the API. Previews get no API at all.
- **Consequences:** One Access application to set up, and no CORS. A preview shows the screens
  but no data. Everything deploys from `main` with one workflow, off until the accounts exist.

## ADR-015: The demo and the previews share an invented team

- **Status:** accepted (2026-12-24), completes ADR-006, replaces "no API for previews" in ADR-014
- **Context:** The public demo needs its own deployment, and previews are of little use without
  data. A demo open to anyone shares the daily free allowances of the account.
- **Decision:** A second API Worker, `pillbox-api-demo`, has its own database and no Access. The
  Pages preview environment talks to it: the demo is the `demo` branch of the same project. A
  nightly job erases it and puts the invented team back. It has no LLM, so visitors use the forms.
- **Consequences:** Real data is never one setting away from the public: another Worker and
  another database hold it. Visitors see each other's changes until the reset. The demo shares the
  solver, so heavy use would slow the pharmacy down.

## ADR-016: Extra hours are the user's decision, for one week

- **Status:** accepted (2026-12-24), completes ADR-012 and ADR-013
- **Context:** A week may have no schedule within the contracts. The app says how many more hours
  would unblock it, but there was no way to grant them short of changing the contract.
- **Decision:** The user accepts the hours the app names, in one click. They are stored for that
  dated week and sent to the solver as a separate field. Contract hours stay a hard constraint:
  the solver works exactly the contract plus the accepted hours, and never adds any by itself.
  Neither the suggestion nor the API goes over 48 hours in a week, the legal limit in France.
- **Consequences:** Overtime only exists where someone accepted it, and shows on the week. The
  other legal limits, such as 10 hours a day and 44 on average over 12 weeks, are not checked.

## ADR-017: Public holidays are closed unless the user opens them

- **Status:** accepted (2026-12-24)
- **Context:** The cycle has no dates, so 25 December was planned like any other day.
- **Decision:** `packages/schema` computes the 11 French public holidays, with no outside service.
  They are closed by default. Only the exceptions are stored: a holiday opened, or another day
  closed. On a closed day the solver treats everyone as away and drops the minimum staff, so the
  hours planned that day come off the week and are not made up.
- **Consequences:** Nothing to enter for a usual year. The two extra holidays of Alsace-Moselle and
  a closure of a few hours are not covered; a full day can be closed by hand. On-call duty is not
  planned.

## ADR-018: The browser warns about contradictory rules, the solver decides

- **Status:** accepted (2026-12-25)
- **Context:** Rules that contradict each other only showed when a week had no schedule, after a
  long computation. Asking the solver at each entry would be slow, and slower when it is asleep.
- **Decision:** `packages/schema` works out what the mandatory rules make impossible in an ordinary
  week: a day someone must be present but cannot work, hours that do not fit the contract, a time
  with too few people left. It only reports what is certain. The user may save the rule anyway.
- **Consequences:** The warning is instant and needs no service, but opening hours and shift limits
  now exist in two places. `conflicts.json` is checked by the tests of both sides, so they cannot
  drift unnoticed on those cases. No warning does not mean that a schedule exists.

## ADR-019: The interface borrows from the pharmacy, in plain CSS

- **Status:** accepted (2026-12-30)
- **Context:** The interface looked like any admin page. Component libraries (HeroUI, shadcn/ui)
  bring a finished look, which many products share, along with Tailwind and a layer of behaviour
  the app does not need: it has four screens and a few forms, and native `<dialog>` already works.
- **Decision:** The identity comes from the trade and from the name. A pill box holds days split
  into morning and afternoon, which is what a schedule is: a half-day is a compartment, a shift is
  a capsule. Waiting is the green cross of LEDs that every French pharmacy has over its door.
  Colours are those of the dispensary: cross green, methylene blue, iodine and gentian violet for
  the roles, and eosin, a stain that reveals, for what changes. They are tokens in
  `styles/tokens.css`. Animations use CSS and view transitions, and the background is one canvas at
  30 images per second at most. The only new dependencies are three fonts, served by the app.
- **Consequences:** The app keeps a small bundle and a look of its own, and we write our own
  components. Nothing moves when the system asks for less motion, and the background stops when the
  tab is hidden.
