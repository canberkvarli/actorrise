"""Section 9 of the conversion brief: what free people use."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from conversion_brief import (  # noqa: E402
    merge_app_walls, posthog_app_events, return_days, upload_funnel_rows, usage_rows,
)


class AppWallsFromPostHog(unittest.TestCase):
    def test_joins_by_account_walls_free_only_asks_any(self):
        rows = [
            ("sb-1", "paywall_shown", "read_limit", 3),
            ("sb-1", "paywall_shown", "welcome", 1),
            ("sb-2", "paywall_shown", None, 2),        # on Plus: a show, not a free wall
            ("sb-2", "purchase_started", None, 1),
            ("anon-uuid", "paywall_shown", "read_limit", 9),  # not an account
        ]
        walls, asked, shows = {7: {"monologue_read"}}, set(), {1: 1}
        matched = merge_app_walls(rows, {"sb-1": 1, "sb-2": 2}, {1, 7}, walls, asked, shows)
        self.assertEqual(matched, {1, 2})
        self.assertEqual(walls, {7: {"monologue_read"}, 1: {"app: read_limit", "app: welcome"}})
        self.assertEqual(asked, {2})
        # The larger count wins, so the user_events mirror is never added on top.
        self.assertEqual(shows, {1: 4, 2: 2})

    def test_no_key_is_unavailable_not_nobody(self):
        import os
        from unittest import mock
        with mock.patch.dict(os.environ, {"POSTHOG_PERSONAL_API_KEY": "", "POSTHOG_PROJECT_ID": ""}):
            self.assertIsNone(posthog_app_events(30))


class UploadFunnel(unittest.TestCase):
    def test_people_in_funnel_order_real_only(self):
        pairs = [
            ("opened", 1), ("opened", 2), ("opened", 3), ("opened", 99),
            ("started", 1), ("started", 2),
            ("dropped: picker, closed", 2),
            ("met the plan limit: picker", 3),
            ("dropped: scan, http_500", 1),
            ("finished (user_scripts)", 1),
        ]
        self.assertEqual(upload_funnel_rows(pairs, real={1, 2, 3}), [
            ("opened", 3), ("started", 2),
            ("dropped: picker, closed", 1), ("dropped: scan, http_500", 1),
            ("met the plan limit: picker", 1),
            ("finished (user_scripts)", 1),
        ])

    def test_nothing_yet(self):
        self.assertEqual(upload_funnel_rows([], {1}), [])


class UsageRows(unittest.TestCase):
    def test_counts_free_people_only_and_walls_among_them(self):
        per = {"search": {1: 2, 2: 8, 3: 4, 9: 50}}
        free = {1, 2, 3}
        rows = usage_rows(per, free, walled={2, 9}, asked={2}, paying={9})
        # 9 is paying, so not in the free counts, but counted as a payer using it.
        self.assertEqual(rows, [("search", 3, 4, 8, 1, 1, 1)])

    def test_feature_nobody_used(self):
        self.assertEqual(usage_rows({"tape": {}}, set(), set(), set(), set()),
                         [("tape", 0, 0, 0, 0, 0, 0)])

    def test_return_days(self):
        self.assertEqual(return_days({1: 1, 2: 1, 3: 2, 4: 5, 5: 9}, {1, 2, 3, 4}),
                         "2 on 1 day only, 1 on 2 days, 1 on 3 or more")


if __name__ == "__main__":
    unittest.main()
