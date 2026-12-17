# FairGarden Procedure

<!-- fg:version -->

Version **0.1.0-alpha.0**

<!-- /fg:version -->

Where an organization writes down how it does things: its bylaws, and its
policies and procedures. People say what happens, step by step; where a step
needs something decided, they write a policy for it, in plain English. Each is
tried on situations its authors made up, reviewed by whoever looks after it,
and compiled to [Open Policy Agent](https://www.openpolicyagent.org) policy
that another service can ask.

## Running it

```bash
pnpm dev            # http://localhost:3040, with apps/id on 3010
```

`.env.development` points at the id service, and says how to enrol this one
there. Without a database URL an embedded Postgres starts in `.data/procedure`,
with an S3 of its own beside it for compiled policies. Everyone who signs in is
an officer, on localhost only.

## Documentation

```bash
pnpm --filter @fairgarden/procedure-docs dev   # http://localhost:3039
```

## Testing

```bash
pnpm test                               # unit tests (vitest)
pnpm exec playwright install chromium   # once
pnpm test:e2e                           # browser tests (Playwright)
```

Nothing outside this repository is needed, not even the id service. The first
run fetches the opa CLI, and checks it.

## Words

Everything the pages say is in `.ftl` files, in the `_locales/` folder beside
the pages that say it, through
[`@fairgarden/localization`](https://github.com/fairgarden/localization). It is
in English only for now: what an organization writes becomes sentences made in
English, by `lib/handbook/english.ts`, and the same ones are in the Rego.

```bash
pnpm locales         # writes each _locales/index.ts and .ftl.d.ts, as next dev does
pnpm locales:check   # fails on a missing message, or one kept too far from where it is used
```
