#!/usr/bin/env python3
"""Approval gate and relaunch delay of review_pass.py. Run by `run.sh --check`."""
import json
import subprocess
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

import review_pass
from review_pass import find_approval_blocker, has_earlier_review, is_truncated

APPROVABLE = {
    "head": "reviewed",
    "ci": "SUCCESS",
    "threads": [],
    "silently_resolved_threads": [],
    "is_truncated": False,
    "is_first_review": False,
}


def make_pr(*, has_more_threads=False, has_more_checks=False):
    contexts = {"pageInfo": {"hasNextPage": has_more_checks}}
    return {
        "reviewThreads": {"pageInfo": {"hasNextPage": has_more_threads}},
        "commits": {"nodes": [{"commit": {"statusCheckRollup": {"contexts": contexts}}}]},
    }


def git(folder, *args):
    identity = ("-c", "user.name=test", "-c", "user.email=test@example.com")
    return subprocess.run(["git", *identity, *args], cwd=folder, check=True, capture_output=True, text=True).stdout.strip()


def commit_file(folder, path):
    file = folder / path
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(path)
    git(folder, "add", "-A")
    git(folder, "commit", "-qm", path)
    return git(folder, "rev-parse", "HEAD")


def make_review(at, oid, body=""):
    return {"type": "PullRequestReview", "author": "me", "at": at, "oid": oid, "body": body}


def make_date(**ago):
    return (datetime.now(timezone.utc) - timedelta(**ago)).strftime("%Y-%m-%dT%H:%M:%SZ")


def make_comment(login, at):
    return {"__typename": "IssueComment", "author": {"login": login}, "createdAt": at, "body": "", "url": ""}


def make_silent_pr(*pr_comments):
    """A PR whose author never answered the two threads `me` opened 8 days ago."""
    comments = {"nodes": [{**make_comment("me", make_date(days=8)), "reactions": {"nodes": []}}]}
    thread = {"id": "", "isResolved": False, "isOutdated": False, "path": "", "line": 1, "resolvedBy": None}
    threads = {"pageInfo": {"hasNextPage": False}, "nodes": [{**thread, "comments": comments}] * 2}
    return {
        **make_pr(),
        **dict.fromkeys(("url", "title", "state", "baseRefName", "headRefOid"), ""),
        "author": {"login": "author"},
        "reviewThreads": threads,
        "reviewRequests": {"nodes": []},
        "reviews": {"nodes": []},
        "timelineItems": {"nodes": list(pr_comments)},
    }


class RelaunchTest(unittest.TestCase):
    def assert_relaunch_allowed(self, expected, *pr_comments):
        with (
            patch.object(review_pass, "fetch_pr", return_value=("me", make_silent_pr(*pr_comments))),
            patch.object(review_pass, "get_ci", return_value=("SUCCESS", [])),
        ):
            threads = review_pass.make_state("linagora/twake-drive#1")["threads"]
        self.assertEqual([thread["is_relaunch_allowed"] for thread in threads], [expected] * 2)

    def test_waits_after_a_relaunch_on_the_pull_request(self):
        self.assert_relaunch_allowed(True)
        self.assert_relaunch_allowed(False, make_comment("me", make_date(hours=1)))
        self.assert_relaunch_allowed(True, make_comment("me", make_date(days=7)))
        self.assert_relaunch_allowed(True, make_comment("someone else", make_date(hours=1)))

    def test_waits_after_an_activity_of_the_author(self):
        self.assert_relaunch_allowed(False, make_comment("author", make_date(hours=1)))


class ApprovalGateTest(unittest.TestCase):
    def assert_approved(self, paths, **state):
        self.assertIsNone(find_approval_blocker({**APPROVABLE, **state}, "reviewed", paths), paths)

    def assert_refused(self, reason, paths, **state):
        self.assertIn(reason, find_approval_blocker({**APPROVABLE, **state}, "reviewed", paths) or "", paths)

    def test_approves_code_from_the_second_review(self):
        self.assert_approved(["src/a.js", "docs/decisions.md"])
        self.assert_refused("a first review", ["src/a.js", "docs/a.md"], is_first_review=True)

    def test_approves_documentation_and_ci_from_the_first_review(self):
        self.assert_approved(["README.md", "docs/a.png", ".github/workflows/a.yml"], is_first_review=True)
        self.assert_refused("a first review", ["docs/decisions.md"], is_first_review=True)

    def test_never_approves_what_the_machine_runs_or_obeys(self):
        for path in (".claude/skills/review-pass/run.sh", ".mcp.json", "CLAUDE.md", "REVIEW.md", "e2e/AGENTS.md"):
            self.assert_refused("review automation", ["src/a.js", path])

    def test_refuses_a_pull_request_that_is_not_ready(self):
        self.assert_refused("the head is now", ["src/a.js"], head="pushed since")
        self.assert_refused("the CI is", ["src/a.js"], ci="PENDING")
        self.assert_refused("threads are not settled", ["src/a.js"], threads=[{}])
        self.assert_refused("threads are not settled", ["src/a.js"], silently_resolved_threads=[{}])
        self.assert_refused("too many", ["src/a.js"], is_truncated=True)

    def test_checks_the_paths_of_the_reviewed_commit(self):
        with tempfile.TemporaryDirectory() as folder:
            origin, checkout = Path(folder, "origin"), Path(folder, "checkout")
            git(folder, "init", "-q", "-b", "master", str(origin))
            commit_file(origin, "README.md")
            git(folder, "clone", "-q", str(origin), str(checkout))
            git(origin, "checkout", "-q", "-b", "pull-request")
            reviewed = commit_file(origin, ".claude/settings.json")
            git(origin, "reset", "-q", "--hard", "master")
            commit_file(origin, "src/a.js")
            with (
                patch.object(review_pass, "REPO_DIR", checkout),
                patch.object(review_pass, "make_state", return_value={**APPROVABLE, "head": reviewed}),
                patch.object(review_pass, "post") as post,
                self.assertRaisesRegex(SystemExit, "review automation"),
            ):
                review_pass.approve("linagora/twake-drive#1", reviewed)
            post.assert_not_called()

    def test_does_not_count_the_review_of_the_current_pass(self):
        own_review = make_review("2026-01-01T10:05:00Z", "head")
        earlier_review = make_review("2026-01-01T09:00:00Z", "earlier")
        for round_started_at in ("2026-01-01T10:00:00Z", None):
            with patch.object(review_pass, "ROUND_STARTED_AT", round_started_at):
                self.assertFalse(has_earlier_review([own_review], "me", "head"), round_started_at)
                self.assertTrue(has_earlier_review([earlier_review, own_review], "me", "head"), round_started_at)

    def test_leaves_the_commit_of_a_clean_first_review_to_a_human(self):
        clean_review = make_review("2026-01-01T09:00:00Z", "reviewed", body="No remark")
        review_with_remarks = make_review("2026-01-01T09:00:00Z", "reviewed")
        for round_started_at in ("2026-01-01T10:00:00Z", None):
            with patch.object(review_pass, "ROUND_STARTED_AT", round_started_at):
                self.assertFalse(has_earlier_review([clean_review], "me", "reviewed"), round_started_at)
                self.assertTrue(has_earlier_review([clean_review], "me", "pushed since"), round_started_at)
        with patch.object(review_pass, "ROUND_STARTED_AT", "2026-01-01T10:00:00Z"):
            self.assertTrue(has_earlier_review([review_with_remarks], "me", "reviewed"))

    def test_publishes_a_review_when_there_is_no_remark(self):
        remark = {"path": "src/a.js", "line": 1, "side": "RIGHT", "body": "Remark"}
        for comments, has_body in (([], True), ([remark], False)):
            with (
                patch.object(review_pass, "read_body", return_value=json.dumps(comments)),
                patch.object(review_pass, "post") as post,
            ):
                review_pass.publish_review("linagora/twake-drive#1", "reviewed", "review.json")
            self.assertEqual("body" in post.call_args.args[2], has_body)

    def test_detects_what_github_does_not_list(self):
        self.assertFalse(is_truncated(make_pr()))
        self.assertTrue(is_truncated(make_pr(has_more_threads=True)))
        self.assertTrue(is_truncated(make_pr(has_more_checks=True)))


if __name__ == "__main__":
    unittest.main()
