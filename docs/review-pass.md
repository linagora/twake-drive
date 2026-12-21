# Review passes

The `review-pass` skill (`.claude/skills/review-pass`) reviews the pull requests
of this repository and follows them until they are approved: a first review,
then, after each change, a check of its open threads and a review of what
changed. It runs on a machine where Claude Code is logged in with the company
account, so no API key is needed and nothing is stored in GitHub.

## Use

Request a review from the GitHub account of the machine. The next round picks
the pull request up, and goes on until it is approved, merged or closed. A fork
pull request is never picked up this way: follow it by hand, once read.

A pass publishes its remarks, replies to its threads and resolves them, and
reminds an author who stays silent for 24 working hours. It approves a pull
request when a later pass leaves nothing open and the required checks are green,
or on the first pass when only documentation or CI files change. It never
approves a change of the review automation or of its rules (`.claude/`,
`.mcp.json`, any `CLAUDE.md`, `AGENTS.md` or `REVIEW.md`), which the machine would
run or obey once merged, nor one of `docs/decisions.md` on the first pass.

A first pass on code that finds nothing says so in a review, and a human approves
that commit. What a pass leaves to a human (a disagreement with the author, rules
that conflict) goes in a comment on the pull request, titled "For a human
reviewer". To get a new review after an approval, request it
again.

On the machine, from the checkout:

- `claude "/review-pass <PR> <note>"`: a pass now, with an instruction;
- `claude "/review-pass --drop <PR>"`: stop following a pull request.

## Set up the machine

It needs `git`, `gh`, Python 3 and Claude Code.

1. `claude`, then `/login` with the company account.
2. `gh auth login` with a GitHub account dedicated to the reviews. It needs write
   access to the repository for its approvals to count and to resolve threads. It
   must have no access to a private repository: the agent could be led to publish
   what it reads there.
   Keep it out of `CODEOWNERS`, which would request it on every pull request:
   passes run on demand. A developer's own account would also review every pull
   request already waiting for them.
3. Install the shared guidelines, which the passes load:

   ```bash
   claude plugin marketplace add linagora/twake-guidelines
   claude plugin install twake-guidelines@twake-guidelines
   ```

4. Clone this repository, keep it on `master`, and use it for nothing else.
5. Run `.claude/skills/review-pass/run.sh --check`: it tests the approval rules,
   then Claude and a subagent try what they must not do. It fails when a forbidden
   action goes through. Check in its table that every action was tried. Run it
   again after an upgrade of Claude Code.
6. Run `.claude/skills/review-pass/run.sh` once by hand, then from cron:

   ```
   */15 8-19 * * 1-5 bash -lc '~/twake-drive/.claude/skills/review-pass/run.sh' >> ~/review-pass.log 2>&1
   ```

The agent reads text anyone can write on a public repository. `run.sh` therefore
limits it to the commands of `review_pass.py`, `gh pr view` and `gh pr diff`, to
the files of the checkout, and to `~/.cache/review-pass` for writing. Do not widen
this list with `git` or `gh api`.

A round does not call Claude when no pull request needs a pass. The followed
pull requests and what the last pass saw of each stay on the machine, in the
skill's folder.

## Use it in another repository

Copy `.claude/skills/review-pass` and this page, adapt step 1.5 of `SKILL.md`
(the rule files to read and the point settled for this repository), then set
up a clone and a cron line for it on the machine.
