# FairGarden Procedure

<!-- fg:version -->

Version **0.1.0-alpha.12**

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
with an S3 of its own beside it for compiled policies. Who is an officer is the
members service's to say: an `officers` role, or a position the documents in
force have.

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

<!-- fg:releasing -->

## Releasing

This module releases on its own. `0.1.0-alpha.12` is what main is working towards,
not what is published — the version here is always the next one. Its release
notes are the top section of `CHANGELOG.md`, where every pull request adds a
line linking itself.

1. **Publish it.** Run the *Publish* workflow from the Actions tab, picking the
   dist tag. It refuses if that version is already on npm. Once it is out, open
   pull requests are held — their changelog check fails — so nothing is noted
   under a version that has already shipped.
2. **Start the next version.** `pnpm next-version` opens a pull request moving
   main to `0.1.0-alpha.13` and starting its section of the
   changelog, or `pnpm next-version --id rc` to change identifier. Merging it
   lifts the hold. A prerelease gets no maintenance branch; there is no
   released line behind it yet.

A held pull request goes on once it is brought up to date with main and its
line is moved into the new version's section.

Every push to main publishes `@fairgarden/procedure@canary`. A canary is not a release and
carries no promise; it is there so main can be tried without a checkout.

<!-- /fg:releasing -->
