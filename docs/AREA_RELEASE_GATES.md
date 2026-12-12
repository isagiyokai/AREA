# AREA regression checks

Run `npm run test:contracts` before every deployment. These dependency-free contract tests protect the most important database invariants while full browser and live-database integration coverage is being added.

## Required release gates

- [ ] Contract tests pass.
- [ ] Typecheck passes.
- [ ] Production build passes.
- [ ] Signup succeeds with a normal citizen username.
- [ ] Reserved owner signup succeeds only with valid proof; invalid proof never creates an auth user/profile/wallet/admin.
- [ ] Email confirmation works from a different browser/device.
- [ ] Refresh after awakening resumes at the ability reveal.
- [ ] Refresh after class roll resumes at the class reveal without another grant.
- [ ] Repeated roll returns the same class and does not add AC.
- [ ] Slums encounter reward is credited exactly once.
- [ ] No active territory does not strand a citizen.
- [ ] Waitlist race: capacity reached between preflight and auth insert is handled as waitlist, not generic failure.
- [ ] Existing citizen sessions and sign-in remain valid.
- [ ] Mobile smoke test at 360px width.

## Counterexample policy

For each critical RPC, test unauthenticated, wrong-owner, missing-row, duplicate, concurrent, stale-session, malformed-input and retry-after-timeout cases. Never infer end-to-end success from a green deployment alone.
