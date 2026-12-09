"""Checks of the earnings robot's own reading, with no network: python3 tools/test_earnings_robot.py"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import earnings_robot as robot

HUB = """<a href="https://juw12.github.io/pro/">Pro</a> <a href="https://juw12.github.io/">home</a>
<a href="https://github.com/sponsors/juw12/sponsorships?tier_id=693431">8</a>
<a href="https://github.com/sponsors/juw12/sponsorships?tier_id=693432">60</a>
<section id="backup"><script src="backup.js"></script></section>
<a href="https://juw12.github.io/cairn/">Cairn</a> <a href="https://juw12.github.io/p/titip/">Titip</a>
<a href="https://juw12.github.io/tolstack/">tolstack</a> <a href="https://juw12.github.io/tolstack/">again</a>
<a href="https://juw12.github.io/tolstack/calc/">the calculator, a page of tolstack and not an app</a>
<a href="https://juw12.github.io/p/cairn/refund/">refund</a> <a href="https://juw12.github.io/p/cairn/pricing/">pricing</a>
"""


class Reading(unittest.TestCase):
    def test_app_links_are_the_apps_only_and_each_once(self):
        self.assertEqual(
            robot.app_links(HUB),
            ["https://juw12.github.io/cairn/", "https://juw12.github.io/p/titip/", "https://juw12.github.io/tolstack/"],
        )

    def test_the_real_pass_page_names_its_apps(self):
        page = (robot.ROOT / "pro" / "index.html").read_text(encoding="utf-8")
        self.assertGreaterEqual(len(robot.app_links(page)), 30)
        self.assertEqual([problem for problem in robot.check_hub(page)], [])

    def test_a_page_that_forwards(self):
        page = '<meta http-equiv="refresh" content="0; url=./NeonCoast.html">'
        self.assertEqual(robot.refresh_target(page, "https://juw12.github.io/neon-coast/"), "https://juw12.github.io/neon-coast/NeonCoast.html")
        self.assertIsNone(robot.refresh_target("<p>no forward</p>", "https://juw12.github.io/x/"))

    def test_how_a_page_carries_the_pass(self):
        self.assertEqual(robot.carries_pass("https://juw12.github.io/kilat/", '<script src="https://juw12.github.io/pro/pro.js">'), "script")
        self.assertEqual(robot.carries_pass("https://juw12.github.io/goalie/", '<a href="https://juw12.github.io/pro/">'), "link")
        self.assertEqual(robot.carries_pass("https://juw12.github.io/cairn/", '<a href="https://juw12.github.io/p/cairn/">'), "own")
        self.assertIsNone(robot.carries_pass("https://juw12.github.io/kilat/", "<h2>Kilat Pro</h2>"))

    def test_a_hub_that_lost_things_is_reported(self):
        broken = HUB.replace("tier_id=693432", "tier_id=1").replace('id="backup"', "")
        problems = robot.check_hub(broken)
        self.assertTrue(any("693432" in problem for problem in problems))
        self.assertTrue(any("backup" in problem for problem in problems))

    def test_an_app_that_does_not_answer_or_lost_the_pass(self):
        how, wrong = robot.check_app("https://juw12.github.io/kilat/", get=lambda url: (404, ""))
        self.assertIsNone(how)
        self.assertIn("404", wrong)
        how, wrong = robot.check_app("https://juw12.github.io/kilat/", get=lambda url: (200, "<p>plain</p>"))
        self.assertIn("no longer carries", wrong)
        pages = {
            "https://juw12.github.io/neon-coast/": (200, '<meta http-equiv="refresh" content="0; url=./NeonCoast.html">'),
            "https://juw12.github.io/neon-coast/NeonCoast.html": (200, '<script src="https://juw12.github.io/pro/pro.js"></script>'),
        }
        self.assertEqual(robot.check_app("https://juw12.github.io/neon-coast/", get=pages.get), ("script", ""))

    def test_a_page_with_its_own_pro_feature(self):
        url = "https://juw12.github.io/tolstack/calc/"
        good = '<script src="stack.js"></script><script src="https://juw12.github.io/pro/pro.js" defer></script>'
        pages = {url: (200, good), url + "stack.js": (200, "js")}
        self.assertEqual(robot.check_extra("tolstack/calc/", ("stack.js",), get=pages.get), "")
        self.assertIn("404", robot.check_extra("tolstack/calc/", ("stack.js",), get=lambda address: (404, "")))
        no_pass = {**pages, url: (200, '<script src="stack.js"></script>')}
        self.assertIn("no longer loads the Pro pass", robot.check_extra("tolstack/calc/", ("stack.js",), get=no_pass.get))
        no_math = {**pages, url + "stack.js": (404, "")}
        self.assertIn("stack.js answers 404", robot.check_extra("tolstack/calc/", ("stack.js",), get=no_math.get))
        unlinked = {**pages, url: (200, '<script src="https://juw12.github.io/pro/pro.js"></script>')}
        self.assertIn("no longer loads stack.js", robot.check_extra("tolstack/calc/", ("stack.js",), get=unlinked.get))

    def test_the_pass_page_names_every_page_with_its_own_pro_feature(self):
        page = (robot.ROOT / "pro" / "index.html").read_text(encoding="utf-8")
        for relative in robot.PRO_EXTRAS:
            self.assertIn(f'href="{robot.SITE}{relative}"', page)
            self.assertNotIn(robot.SITE + relative, robot.app_links(page))

    def test_the_key_list(self):
        self.assertEqual(robot.check_keys(get=lambda url: (200, '{"keys": {}}')), "")
        self.assertIn("not a list", robot.check_keys(get=lambda url: (200, "<html>")))
        self.assertIn("500", robot.check_keys(get=lambda url: (500, "")))

    def test_the_tiers(self):
        self.assertEqual(robot.check_tiers({"tiers": [(8, False), (60, True)], "public_sponsors": 0}), [])
        self.assertEqual(len(robot.check_tiers({"tiers": [(5, False)], "public_sponsors": 0})), 2)
        self.assertEqual(robot.check_tiers(None), [])

    def test_the_tiers_as_the_public_page_shows_them(self):
        pages = {
            robot.SPONSORS_PAGE: (200, "<h3>$3 a month\n   </h3><h3>$8 a month\n </h3>"),
            robot.SPONSORS_PAGE + "?frequency=one-time": (200, "<h3>$60 one time\n </h3><h3>$1,500 one time</h3>"),
        }
        shown = robot.tiers_on_page(get=pages.get)
        self.assertEqual(shown, [(3, False), (8, False), (60, True), (1500, True)])
        self.assertEqual(robot.check_tiers({"tiers": shown, "public_sponsors": None}), [])
        self.assertIsNone(robot.tiers_on_page(get=lambda url: (502, "")))
        self.assertIsNone(robot.tiers_on_page(get=lambda url: (200, "<p>nothing for sale</p>")))

    def test_a_selling_page_missing_from_the_sitemap_gets_two_days(self):
        import datetime
        page, other = "https://juw12.github.io/pro/", "https://juw12.github.io/p/cairn/pricing/"
        day = datetime.date(2026, 12, 9)
        since, late = robot.sitemap_watch({}, {page: False, other: True}, day)
        self.assertEqual((since, late), ({page: "2026-12-09"}, []))
        since, late = robot.sitemap_watch(since, {page: False, other: True}, day + datetime.timedelta(days=1))
        self.assertEqual(late, [])
        since, late = robot.sitemap_watch(since, {page: False, other: True}, day + datetime.timedelta(days=2))
        self.assertEqual(len(late), 1)
        self.assertIn("since 2026-12-09", late[0])
        since, late = robot.sitemap_watch(since, {page: True, other: True}, day + datetime.timedelta(days=3))
        self.assertEqual((since, late), ({}, []))
        since, late = robot.sitemap_watch({page: "not a day"}, {page: False}, day)
        self.assertEqual((since, late), ({page: "2026-12-09"}, []))

    def test_served_file_against_the_repository(self):
        local = (robot.ROOT / "pro" / "pro.js").read_text(encoding="utf-8")
        self.assertEqual(robot.same_as_repo("pro/pro.js", get=lambda url: (200, local.replace("\n", "\r\n"))), "")
        self.assertIn("not the file", robot.same_as_repo("pro/pro.js", get=lambda url: (200, local + "x")))

    def test_selling_pages_and_the_key_file_are_here(self):
        self.assertEqual(len(robot.marks_of_sales_pages()), len(robot.SALES_PAGES))
        self.assertRegex(robot.index_now_key() or "", r"^[0-9a-f]{32}$")


if __name__ == "__main__":
    unittest.main()
