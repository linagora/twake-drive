# Model and depth of a review pass

The conversation that orchestrates decides both, for each PR, before it starts the pass's subagent.

## Decide

Read the PR's title, its changed files (`gh pr diff <PR> --name-only`) and its diff (`review_pass.py changes <PR>`), no more than these two questions need:

1. **Is the PR sensitive?** It is when its diff changes one of these, whatever its size (a mere mention is not enough):
   - authentication, tokens or secrets;
   - permissions or sharing rules;
   - a data migration or deletion;
   - an architecture choice: an ADR, a contract between several apps.
2. **Is this a deep pass?** It is on the first pass, and on a later one when what changed since the last pass alters the logic: a condition, a call, a data flow, a configuration that runs, or, in an ADR or a spec, a decision. A rename, a wording, a comment, a test alone or a reorganization of commits does not. In doubt, it is.

| | Deep pass | Light pass |
|---|---|---|
| Sensitive PR | `model: "fable"`, with `code-review` | `model: "opus"`, without `code-review` |
| Any other PR | `model: "opus"`, with `code-review` | `model: "opus"`, without `code-review` |

A pass with no code to review (an unchanged head, only replies to weigh, not my turn) runs on Opus without `code-review`.

Always `effort: "high"`. `--fable` or `--opus` among the arguments forces the model of every pass of that invocation, never whether `code-review` runs.

## Brief

Add to the subagent's brief:

- `code-review: yes` or `code-review: no`;
- the model it runs on, for the lines it returns.

When a subagent fails on Fable's usage limit (quota, rate limit) or because the account has no access to it, run that pass again once with `model: "opus"`.

## In the pass

- `code-review: yes`: invoke the `code-review` skill with `medium <PR url>`.
- `code-review: no`: review the changes yourself, correctness included: each changed line, then the unchanged code or text that depends on it (callers, other passages that state the same rule). When they turn out to alter the logic after all, run `code-review` as above.

**Discarded findings.** A `code-review` finding of severity `important` that the pass does not publish (an unchanged line, judged wrong or not worth a comment) goes in the lines of step 6, with the reason. Leave out the ones already covered by an open thread. They do not block an approval.
