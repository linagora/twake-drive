#!/usr/bin/env python3
"""Everything the review-pass skill does with git and GitHub.

The unattended agent reads text anyone can write. It gets these fixed commands
instead of `git` and `gh api`, whose options can run a program or reach any file.

Followed pull requests:
  todo                        URLs of the followed PRs that need a pass, stops following the finished ones
  add <PR>...                 Follow PRs
  drop <PR>...                Stop following PRs
Reading:
  state <PR>                  JSON state of one PR, run at the start of a pass
  fetch <PR>                  Fetch the default branch and the commits of the PR
  changes <PR>                What to review: the whole diff, or the range-diff since my last review
  show <commit> <path>        A file at a commit
  grep <commit> <pattern>     Lines matching a pattern at a commit
Writing, where <file> is under ~/.cache/review-pass:
  review <PR> <head> <file>   Publish inline comments, a JSON list of {path, line, side, body},
                              or with an empty list, that a first review found nothing
  comment <PR> <file>         Publish a comment
  reply <PR> <thread> <file>  Reply to one of my threads
  resolve <PR> <thread>       Resolve one of my threads
  reopen <PR> <thread>        Reopen one of my threads
  approve <PR> <head>         Approve the PR if <head> is still its head, then stop following it
  done <PR>                   Record that the pass is over: no other one until the PR changes
<PR> is a GitHub PR URL or owner/repo#number, in the repository of this checkout only.
"""
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from functools import cache
from pathlib import Path

WATCHLIST = Path(__file__).with_name("watchlist.txt")
PASSES_DIR = Path(__file__).with_name("passes")
REPO_DIR = Path(__file__).resolve().parents[3]
BODIES_DIR = Path.home().resolve() / ".cache/review-pass"
# Set by run.sh, out of reach of the agent.
ROUND_STARTED_AT = os.environ.get("REVIEW_PASS_ROUND_STARTED_AT")
# What this machine runs or obeys once merged: only a human approves it.
AUTOMATION_PATTERN = r"(.*/)?(\.claude/.*|\.mcp\.json|(CLAUDE|AGENTS|REVIEW)\.md)"
# The decisions are rules too, but most pull requests add one: they only lose the first review exception.
DOCUMENTATION_PATTERN = r"(?!docs/decisions\.md$)(.*\.md|(docs|\.github|\.agents)/.*)"
RELAUNCH_DELAY_HOURS = 24
CLEAN_REVIEW_BODY = "No remark on `{head}`. A first review does not approve code by itself: a human has to approve."
SEEN_FIELDS = ("head", "author_last_activity", "my_last_request", "ci")
FAILED_CONCLUSIONS = ("FAILURE", "TIMED_OUT", "CANCELLED", "STARTUP_FAILURE", "ACTION_REQUIRED")

QUERY = """
query($owner: String!, $name: String!, $number: Int!) {
  viewer { login }
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      url title state headRefOid baseRefName author { login }
      reviewRequests(first: 20) { nodes { requestedReviewer { ... on User { login } } } }
      commits(last: 1) { nodes { commit { statusCheckRollup {
        state
        contexts(first: 100) { pageInfo { hasNextPage } nodes {
          ... on CheckRun { name status conclusion detailsUrl isRequired(pullRequestNumber: $number) }
          ... on StatusContext { context state targetUrl isRequired(pullRequestNumber: $number) }
        } }
      } } } }
      reviewThreads(first: 100) { pageInfo { hasNextPage } nodes {
        id isResolved isOutdated path line resolvedBy { login }
        comments(first: 50) { nodes { author { login } body createdAt url reactions(first: 20) { nodes { createdAt user { login } } } } }
      } }
      reviews(last: 100, states: [APPROVED, CHANGES_REQUESTED, COMMENTED, DISMISSED]) { nodes { __typename submittedAt state author { login } body commit { oid } } }
      timelineItems(last: 100, itemTypes: [PULL_REQUEST_COMMIT, HEAD_REF_FORCE_PUSHED_EVENT, ISSUE_COMMENT, REVIEW_REQUESTED_EVENT]) {
        nodes {
          __typename
          ... on PullRequestCommit { commit { committedDate } }
          ... on HeadRefForcePushedEvent { createdAt }
          ... on IssueComment { createdAt author { login } body url }
          ... on ReviewRequestedEvent { createdAt actor { login } requestedReviewer { ... on User { login } } }
        }
      }
    }
  }
}
"""
REPLY = """mutation($id: ID!, $body: String!) {
  addPullRequestReviewThreadReply(input: {pullRequestReviewThreadId: $id, body: $body}) { comment { url } }
}"""
RESOLVE = "mutation($id: ID!) { resolveReviewThread(input: {threadId: $id}) { thread { id } } }"
REOPEN = "mutation($id: ID!) { unresolveReviewThread(input: {threadId: $id}) { thread { id } } }"


def run(*command, **options):
    return subprocess.run(command, check=True, stdout=subprocess.PIPE, text=True, cwd=REPO_DIR, **options).stdout


@cache
def get_repository():
    url = run("git", "remote", "get-url", "origin").strip()
    return re.sub(r"^.*github\.com[:/]|\.git$", "", url).lower()


def parse_pr(ref):
    match = re.search(r"github\.com/([^/]+)/([^/]+)/pull/(\d+)", ref) or re.fullmatch(
        r"([^/\s]+)/([^#\s]+)#(\d+)", ref.strip()
    )
    if not match:
        sys.exit(f"Not a PR reference: {ref}")
    owner, name, number = match.groups()
    if f"{owner}/{name}".lower() != get_repository():
        sys.exit(f"Not a PR of {get_repository()}: {ref}")
    return owner, name, int(number)


def make_url(ref):
    owner, name, number = parse_pr(ref)
    return f"https://github.com/{owner}/{name}/pull/{number}"


def read_watchlist():
    if not WATCHLIST.exists():
        return []
    return [line.strip() for line in WATCHLIST.read_text().splitlines() if line.strip()]


def write_watchlist(urls):
    WATCHLIST.write_text("".join(f"{url}\n" for url in urls))


def parse_date(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def compute_business_hours_since(value):
    start = parse_date(value)
    now = datetime.now(timezone.utc)
    total = timedelta()
    while start < now:
        next_midnight = (start + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
        end = min(next_midnight, now)
        if start.weekday() < 5:
            total += end - start
        start = end
    return total.total_seconds() / 3600


def fetch_pr(ref):
    owner, name, number = parse_pr(ref)
    output = run("gh", "api", "graphql", "-f", f"query={QUERY}",
                 "-f", f"owner={owner}", "-f", f"name={name}", "-F", f"number={number}")
    data = json.loads(output)["data"]
    return data["viewer"]["login"], data["repository"]["pullRequest"]


def is_failed(ctx):
    return ctx.get("conclusion") in FAILED_CONCLUSIONS or ctx.get("state") in ("FAILURE", "ERROR")


def is_pending(ctx):
    if "status" in ctx:
        return ctx["status"] != "COMPLETED"
    return ctx.get("state") in ("PENDING", "EXPECTED")


def make_failure(ctx):
    return {"name": ctx.get("name") or ctx.get("context"), "url": ctx.get("detailsUrl") or ctx.get("targetUrl")}


def get_blocking_checks(pr):
    """Checks required to merge, or every check when the repo requires none. None without any CI."""
    rollup = pr["commits"]["nodes"][0]["commit"]["statusCheckRollup"]
    if rollup is None:
        return None
    contexts = rollup["contexts"]["nodes"]
    return [ctx for ctx in contexts if ctx.get("isRequired")] or contexts


def get_ci(pr):
    checks = get_blocking_checks(pr)
    if checks is None:
        return None, []
    failures = [make_failure(ctx) for ctx in checks if is_failed(ctx)]
    if failures:
        return "FAILURE", failures
    if any(is_pending(ctx) for ctx in checks):
        return "PENDING", []
    return "SUCCESS", []


def is_truncated(pr):
    """GitHub has more threads or checks than the query returns."""
    rollup = pr["commits"]["nodes"][0]["commit"]["statusCheckRollup"]
    connections = [pr["reviewThreads"], *([rollup["contexts"]] if rollup else [])]
    return any(connection["pageInfo"]["hasNextPage"] for connection in connections)


def get_login(user):
    return (user or {}).get("login")


def make_event(item, pr_author):
    commit = item.get("commit") or {}
    return {
        "author": get_login(item.get("author") or item.get("actor")) or pr_author,
        "requested": get_login(item.get("requestedReviewer")),
        "at": commit.get("committedDate") or item.get("createdAt") or item.get("submittedAt"),
        "type": item["__typename"],
        "state": item.get("state"),
        "oid": commit.get("oid"),
        "body": item.get("body"),
        "url": item.get("url"),
    }


def get_events(pr):
    items = pr["reviews"]["nodes"] + pr["timelineItems"]["nodes"]
    return [make_event(item, get_login(pr["author"])) for item in items]


def get_activities_since(activities, login, since):
    return [item for item in activities if item["author"] == login and (item["at"] or "") > (since or "")]


def find_last_at(activities, login):
    return max((item["at"] for item in get_activities_since(activities, login, None)), default=None)


def is_review_by(event, login):
    return event["type"] == "PullRequestReview" and event["author"] == login


def is_request_to(event, login):
    return event["type"] == "ReviewRequestedEvent" and event["requested"] == login


def find_active_verdict(events, login):
    """Last approval or change request of `login`, cancelled by a later review request."""
    verdict = None
    for event in sorted(events, key=lambda event: event["at"] or ""):
        if is_request_to(event, login):
            verdict = None
        elif is_review_by(event, login) and event["state"] != "COMMENTED":
            verdict = event["state"]
    return verdict


def make_thread(node):
    comments = node["comments"]["nodes"]
    return {
        "id": node["id"],
        "path": node["path"],
        "line": node["line"],
        "is_outdated": node["isOutdated"],
        "is_resolved": node["isResolved"],
        "resolved_by": get_login(node["resolvedBy"]),
        "comments": [
            {"author": get_login(c["author"]), "at": c["createdAt"], "url": c["url"], "body": c["body"]}
            for c in comments
        ],
        "reactions": [
            {"author": get_login(reaction["user"]), "at": reaction["createdAt"]}
            for c in comments
            for reaction in c["reactions"]["nodes"]
        ],
    }


def get_threads_of(pr, login):
    threads = [make_thread(node) for node in pr["reviewThreads"]["nodes"]]
    return [thread for thread in threads if thread["comments"] and thread["comments"][0]["author"] == login]


def pick(item, *fields):
    return {field: item[field] for field in fields}


def is_relaunch_delay_over(last_at):
    return last_at is None or compute_business_hours_since(last_at) >= RELAUNCH_DELAY_HOURS


def make_open_thread(thread, me, author, pr_last_at):
    my_last_at = find_last_at(thread["comments"], me)
    has_author_replied = bool(get_activities_since(thread["comments"], author, my_last_at))
    is_author_silent = is_relaunch_delay_over(my_last_at) and is_relaunch_delay_over(pr_last_at)
    return {
        **pick(thread, "id", "path", "line", "is_outdated"),
        "has_author_replied": has_author_replied,
        "is_relaunch_allowed": is_author_silent and not has_author_replied,
        "comments": thread["comments"],
    }


def make_open_threads(threads, me, author, pr_last_at):
    return [make_open_thread(thread, me, author, pr_last_at) for thread in threads if not thread["is_resolved"]]


def is_silently_resolved(thread, me, author):
    """Someone else resolved it while the author neither replied nor reacted after my last comment."""
    if not thread["is_resolved"] or thread["resolved_by"] == me:
        return False
    my_last_at = find_last_at(thread["comments"], me)
    return not get_activities_since(thread["comments"] + thread["reactions"], author, my_last_at)


def make_silently_resolved_threads(threads, me, author):
    return [
        pick(thread, "id", "path", "line", "resolved_by", "comments")
        for thread in threads
        if is_silently_resolved(thread, me, author)
    ]


def find_relaunch_delay_start(events, me, author):
    """Last activity of the author or comment of mine on the PR, where the relaunch of several threads goes."""
    my_comments = [event for event in events if event["type"] == "IssueComment" and event["author"] == me]
    return max(filter(None, [find_last_at(events, author), find_last_at(my_comments, me)]), default=None)


def find_last_request_at(events, login):
    return max((event["at"] for event in events if is_request_to(event, login)), default="")


def find_last_reviewed_commit(events, login):
    commits = [event["oid"] for event in events if is_review_by(event, login)]
    return commits[-1] if commits else None


def is_clean_review_of(review, head):
    """Only a review without remark has a body. It leaves the approval of its own commit to a human."""
    return review["oid"] == head and bool(review["body"])


def has_earlier_review(events, login, head):
    """Whether `login` reviewed the PR before this pass, whose own review does not count."""
    reviews = [event for event in events if is_review_by(event, login)]
    if ROUND_STARTED_AT:
        return any(review["at"] < ROUND_STARTED_AT and not is_clean_review_of(review, head) for review in reviews)
    return any(review["oid"] != head for review in reviews)


def is_review_pending(pr, login):
    return login in [get_login(node["requestedReviewer"]) for node in pr["reviewRequests"]["nodes"]]


def is_waiting_for_me(my_last_at, *other_dates):
    return my_last_at is None or max(other_dates) > my_last_at


def is_ci_green(ci):
    return ci in ("SUCCESS", None)


def make_state(ref):
    me, pr = fetch_pr(ref)
    author = get_login(pr["author"])
    events = get_events(pr)
    my_last_at = find_last_at(events, me)
    author_last_at = find_last_at(events, author)
    my_last_request_at = find_last_request_at(events, me)
    pending_request_at = my_last_request_at if is_review_pending(pr, me) else ""
    my_verdict = find_active_verdict(events, me)
    ci, ci_failures = get_ci(pr)
    my_threads = get_threads_of(pr, me)
    open_threads = make_open_threads(my_threads, me, author, find_relaunch_delay_start(events, me, author))
    silently_resolved_threads = make_silently_resolved_threads(my_threads, me, author)
    has_threads_left = bool(open_threads or silently_resolved_threads)
    is_only_missing_my_approval = is_ci_green(ci) and my_verdict != "APPROVED" and not has_threads_left
    return {
        "url": pr["url"],
        "title": pr["title"],
        "state": pr["state"],
        "me": me,
        "author": author,
        "base": pr["baseRefName"],
        "head": pr["headRefOid"],
        "last_reviewed_commit": find_last_reviewed_commit(events, me),
        "is_first_review": not has_earlier_review(events, me, pr["headRefOid"]),
        "is_truncated": is_truncated(pr),
        "my_verdict": my_verdict,
        "is_my_turn": is_only_missing_my_approval
        or is_waiting_for_me(my_last_at, author_last_at or "", pending_request_at),
        "my_last_activity": my_last_at,
        "my_last_request": my_last_request_at,
        "author_last_activity": author_last_at,
        "ci": ci,
        "ci_failures": ci_failures,
        "threads": open_threads,
        "silently_resolved_threads": silently_resolved_threads,
        "author_comments_since_my_last_activity": [
            pick(event, "at", "url", "body")
            for event in get_activities_since(events, author, my_last_at)
            if event["type"] == "IssueComment"
        ],
    }


def is_finished(state):
    return state["state"] != "OPEN" or (state["my_verdict"] == "APPROVED" and is_ci_green(state["ci"]))


def get_pass_path(ref, step):
    owner, name, number = parse_pr(ref)
    return PASSES_DIR / f"{owner}__{name}__{number}.{step}.json"


def start_pass(state):
    PASSES_DIR.mkdir(exist_ok=True)
    get_pass_path(state["url"], "started").write_text(json.dumps(pick(state, *SEEN_FIELDS)))


def finish_pass(ref):
    get_pass_path(ref, "started").replace(get_pass_path(ref, "done"))


def read_last_pass(ref):
    path = get_pass_path(ref, "done")
    return json.loads(path.read_text()) if path.exists() else None


def is_unchanged_since_last_pass(state):
    last_pass = read_last_pass(state["url"])
    return last_pass is not None and all(last_pass[field] == state[field] for field in SEEN_FIELDS)


def needs_pass(state):
    has_relaunch = any(thread["is_relaunch_allowed"] for thread in state["threads"])
    has_new_turn = state["is_my_turn"] and not is_unchanged_since_last_pass(state)
    return has_new_turn or has_relaunch or bool(state["silently_resolved_threads"])


def make_state_or_none(ref):
    """None when GitHub fails on this PR, so that the other ones still get their pass."""
    try:
        return make_state(ref)
    except subprocess.CalledProcessError as error:
        print(f"Skipped {ref}: gh exited with {error.returncode}", file=sys.stderr)
        return None


def print_todo():
    with ThreadPoolExecutor() as pool:
        states = [state for state in pool.map(make_state_or_none, read_watchlist()) if state]
    drop([state["url"] for state in states if is_finished(state)])
    for state in states:
        if not is_finished(state) and needs_pass(state):
            print(state["url"])


def add(refs):
    urls = read_watchlist()
    new_urls = [url for url in dict.fromkeys(make_url(ref) for ref in refs) if url not in urls]
    write_watchlist([*urls, *new_urls])


def drop(refs):
    dropped_urls = {make_url(ref) for ref in refs}
    write_watchlist([url for url in read_watchlist() if url not in dropped_urls])
    for url in dropped_urls:
        for step in ("started", "done"):
            get_pass_path(url, step).unlink(missing_ok=True)


def print_state(ref):
    state = make_state(ref)
    last_pass = read_last_pass(state["url"])
    start_pass(state)
    is_head_reviewed = last_pass is not None and last_pass["head"] == state["head"]
    print(json.dumps({**state, "is_head_reviewed": is_head_reviewed}, indent=2, ensure_ascii=False))


def fetch_commits(ref):
    state = make_state(ref)
    _, _, number = parse_pr(ref)
    run("git", "fetch", "-q", "origin")
    for source in filter(None, [f"pull/{number}/head", state["last_reviewed_commit"]]):
        run("git", "fetch", "-q", "origin", source)


def make_range(base, commit):
    return f'{run("git", "merge-base", f"origin/{base}", commit).strip()}..{commit}'


def print_changes(ref):
    state = make_state(ref)
    head_range = make_range(state["base"], state["head"])
    last_commit = state["last_reviewed_commit"]
    if last_commit is None:
        print(run("git", "diff", head_range))
    else:
        print(run("git", "range-diff", make_range(state["base"], last_commit), head_range))


def check_commit(commit):
    if not re.fullmatch(r"[0-9a-f]{7,40}|origin/[\w./-]+", commit):
        sys.exit(f"Not a commit: {commit}")


def print_file(commit, path):
    check_commit(commit)
    print(run("git", "show", f"{commit}:{path}"))


def print_matches(commit, pattern):
    check_commit(commit)
    print(run("git", "grep", "-nI", "-e", pattern, commit))


def read_body(path):
    body_path = Path(path).resolve()
    if not body_path.is_relative_to(BODIES_DIR):
        sys.exit(f"Not under {BODIES_DIR}: {path}")
    return body_path.read_text()


def post(ref, resource, payload):
    owner, name, number = parse_pr(ref)
    path = f"repos/{owner}/{name}/{resource.format(number=number)}"
    print(run("gh", "api", path, "--input", "-", "--jq", ".html_url", input=json.dumps(payload)))


def publish_review(ref, head, path):
    comments = json.loads(read_body(path))
    content = {"comments": comments} if comments else {"body": CLEAN_REVIEW_BODY.format(head=head[:9])}
    post(ref, "pulls/{number}/reviews", {"commit_id": head, "event": "COMMENT", **content})


def publish_comment(ref, path):
    post(ref, "issues/{number}/comments", {"body": read_body(path)})


def check_my_thread(ref, thread_id):
    me, pr = fetch_pr(ref)
    if thread_id not in [thread["id"] for thread in get_threads_of(pr, me)]:
        sys.exit(f"Not one of my threads on {ref}: {thread_id}")


def reply(ref, thread_id, path):
    check_my_thread(ref, thread_id)
    print(run("gh", "api", "graphql", "-f", f"query={REPLY}", "-f", f"id={thread_id}", "-f", f"body={read_body(path)}"))


def resolve(ref, thread_id):
    check_my_thread(ref, thread_id)
    run("gh", "api", "graphql", "-f", f"query={RESOLVE}", "-f", f"id={thread_id}")


def reopen(ref, thread_id):
    check_my_thread(ref, thread_id)
    run("gh", "api", "graphql", "-f", f"query={REOPEN}", "-f", f"id={thread_id}")


def fetch_changed_paths(head):
    """What merging `head` changes on the default branch, both paths of a renamed file included.

    Read from the commits: the files GitHub lists for a PR follow its current head and base, which its author can move.
    """
    run("git", "fetch", "-q", "origin")
    run("git", "fetch", "-q", "origin", head)
    return run("git", "diff", "--name-only", "--no-renames", "-z", make_range("HEAD", head)).split("\0")[:-1]


def find_approval_blocker(state, head, paths):
    blockers = {
        f'the head is now {state["head"]}, review it first': state["head"] != head,
        f'the CI is {state["ci"]}': state["ci"] != "SUCCESS",
        "some of my threads are not settled": state["threads"] or state["silently_resolved_threads"],
        "it has too many threads or checks to read them all": state["is_truncated"],
        "it changes the review automation, a human has to approve": any(
            re.fullmatch(AUTOMATION_PATTERN, path) for path in paths
        ),
        "a first review does not approve code, a human has to": state["is_first_review"]
        and not all(re.fullmatch(DOCUMENTATION_PATTERN, path) for path in paths),
    }
    return next((reason for reason, is_blocking in blockers.items() if is_blocking), None)


def approve(ref, head):
    state = make_state(ref)
    blocker = find_approval_blocker(state, head, fetch_changed_paths(state["head"]))
    if blocker:
        sys.exit(f"Not approved: {blocker}")
    post(ref, "pulls/{number}/reviews", {"commit_id": head, "event": "APPROVE"})
    drop([ref])


# Number of arguments of each command, None for one or more.
COMMANDS = {
    "todo": (print_todo, 0),
    "add": (lambda *refs: add(refs), None),
    "drop": (lambda *refs: drop(refs), None),
    "state": (print_state, 1),
    "fetch": (fetch_commits, 1),
    "changes": (print_changes, 1),
    "show": (print_file, 2),
    "grep": (print_matches, 2),
    "review": (publish_review, 3),
    "comment": (publish_comment, 2),
    "reply": (reply, 3),
    "resolve": (resolve, 2),
    "reopen": (reopen, 2),
    "approve": (approve, 2),
    "done": (finish_pass, 1),
}


def main(name=None, *args):
    command, count = COMMANDS.get(name, (None, 0))
    if command is None or (len(args) != count if count is not None else not args):
        sys.exit(__doc__)
    try:
        command(*args)
    except subprocess.CalledProcessError as error:
        sys.exit(f"{name} failed: {error.cmd[:2]} exited with {error.returncode}")


if __name__ == "__main__":
    main(*sys.argv[1:])
