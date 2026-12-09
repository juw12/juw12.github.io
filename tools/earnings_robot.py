"""The earnings robot: checks every day that the things which can take money still work.

Juwen, 9 Dec 2026: "yeah do it automation man stop stopping n saying next".

What it checks, with nobody at a computer (GitHub runs it: .github/workflows/earnings-robot.yml):
  1. the Pro pass page (pro/) answers and still carries both buy links and the backup section,
  2. pro/pro.js and pro/backup.js are served exactly as they are in this repository (a publish that failed shows here),
  3. the key list the pass reads (cairn/pro-keys.json) answers and is a list of keys,
  4. every app the pass page names answers and still carries the pass (the script, or a plain link for the three
     apps that are not hosted pages; Cairn has its own Pro),
  5. the GitHub Sponsors page answers and still has an 8 dollar monthly tier and a 60 dollar one-time tier,
  6. the pages that sell something are told to the IndexNow search engines when their text changed, and it notes
     whether sitemap.xml names them (ReachPilot writes that file; this only reads it). A selling page that is
     missing there for two days is a problem.

What it writes: pro/status.json. When something is broken it opens one issue here (GitHub then mails Juwen) and
the run turns red; when everything works again it closes that issue by itself. It never sends a mail to anybody
else, posts nowhere and pays nothing.

    python3 tools/earnings_robot.py            the real check
    python3 tools/earnings_robot.py --local    the same, but changes nothing on GitHub (no issue, no IndexNow)
"""
from __future__ import annotations

import concurrent.futures
import datetime
import hashlib
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://juw12.github.io/"
HUB = SITE + "pro/"
KEYS = SITE + "cairn/pro-keys.json"
SPONSORS_PAGE = "https://github.com/sponsors/juw12"
OWNER = "juw12"
TIER_LINKS = ("tier_id=693431", "tier_id=693432")
TIER_PRICES = {"monthly": 8, "one-time": 60}
OWN_PRO = {"cairn"}  # Cairn sells Pro on its own landing and pricing pages; the app page links there
NOT_APPS = re.compile(r"^https://juw12\.github\.io/(?:$|pro/|tolstack/calc/|p/cairn/(?:pricing|refund|terms|privacy)/)")
# A page with a Pro feature of its own: it must answer, load the pass, and every file it needs must answer too.
PRO_EXTRAS = {"tolstack/calc/": ("stack.js",)}
SALES_PAGES = ("pro/", "p/cairn/pricing/", "p/stackup-course/")
STATUS_FILE = ROOT / "pro" / "status.json"
ISSUE_TITLE = "Earnings robot: something that takes money is broken"
AGENT = "juw12 earnings robot (https://juw12.github.io/pro/)"
TRIES = 3
SITEMAP_DAYS = 2  # a selling page missing from sitemap.xml this long is a problem


def fetch(url: str, tries: int = TRIES) -> tuple[int, str]:
    """(status, text). Status 0 means no answer after every try."""
    last = 0
    for attempt in range(tries):
        request = urllib.request.Request(url, headers={"User-Agent": AGENT, "Cache-Control": "no-cache"})
        try:
            with urllib.request.urlopen(request, timeout=30) as answer:
                return answer.status, answer.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as error:
            last = error.code
            if error.code in (404, 410):
                break
        except (urllib.error.URLError, TimeoutError, OSError):
            last = 0
        time.sleep(4 * (attempt + 1))
    return last, ""


def app_links(hub_html: str) -> list[str]:
    """The addresses of the apps the pass page names, each once, in the order of the page."""
    found = []
    for link in re.findall(r'href="(https://juw12\.github\.io/[^"#?]*)"', hub_html):
        if not NOT_APPS.match(link) and link not in found:
            found.append(link)
    return found


def refresh_target(page: str, base: str) -> str | None:
    """Where a page that only forwards its reader sends them, or None."""
    tag = re.search(r'<meta[^>]+http-equiv=["\']refresh["\'][^>]*>', page[:4000], re.I)
    if not tag:
        return None
    target = re.search(r'url=([^"\'>\s]+)', tag[0], re.I)
    return urllib.parse.urljoin(base, html.unescape(target[1])) if target else None


def carries_pass(url: str, page: str) -> str | None:
    """How this app page carries the pass: "script", "link", "own", or None when it does not."""
    name = url.rstrip("/").rsplit("/", 1)[-1]
    if "juw12.github.io/pro/pro.js" in page:
        return "script"
    if "juw12.github.io/pro/" in page:
        return "link"
    if name in OWN_PRO and f"juw12.github.io/p/{name}/" in page:
        return "own"  # its own landing page sells its Pro, and every landing page carries the pass
    return None


def check_app(url: str, get=fetch) -> tuple[str | None, str]:
    """(how it carries the pass, "" or what is wrong)."""
    status, page = get(url)
    if status != 200:
        return None, f"{url} answers {status or 'nothing'}"
    target = refresh_target(page, url)
    if target:
        status, page = get(target)
        if status != 200:
            return None, f"{url} forwards to {target}, which answers {status or 'nothing'}"
    how = carries_pass(url, page)
    return how, "" if how else f"{url} no longer carries the Pro pass"


def check_extra(relative: str, files: tuple[str, ...], get=fetch) -> str:
    """"" or what is wrong with a page that has a Pro feature of its own."""
    url = SITE + relative
    status, page = get(url)
    if status != 200:
        return f"{url} answers {status or 'nothing'}"
    if "juw12.github.io/pro/pro.js" not in page:
        return f"{url} no longer loads the Pro pass, so its Pro feature cannot switch on"
    for name in files:
        if f'src="{name}"' not in page:
            return f"{url} no longer loads {name}"
        status, _ = get(url + name)
        if status != 200:
            return f"{url}{name} answers {status or 'nothing'}"
    return ""


def check_hub(page: str) -> list[str]:
    problems = [f"the pass page lost the buy link with {link}" for link in TIER_LINKS if link not in page]
    if "backup.js" not in page or 'id="backup"' not in page:
        problems.append("the pass page lost its backup section")
    if len(app_links(page)) < 30:
        problems.append(f"the pass page names only {len(app_links(page))} apps")
    return problems


def same_as_repo(relative: str, get=fetch) -> str:
    """"" when the served file is the file of this repository, else what is wrong."""
    status, served = get(SITE + relative)
    if status != 200:
        return f"{SITE}{relative} answers {status or 'nothing'}"
    local = (ROOT / relative).read_text(encoding="utf-8")
    if served.replace("\r\n", "\n").strip() != local.replace("\r\n", "\n").strip():
        return f"{SITE}{relative} is not the file in the repository (the last publish did not arrive)"
    return ""


def check_keys(get=fetch) -> str:
    status, body = get(KEYS)
    if status != 200:
        return f"the key list answers {status or 'nothing'}"
    try:
        keys = json.loads(body)["keys"]
    except (ValueError, KeyError, TypeError):
        return "the key list is not a list of keys any more"
    return "" if isinstance(keys, dict) else "the key list is not a list of keys any more"


def github(path: str, token: str, body: dict | None = None, method: str | None = None):
    """One call to GitHub's API. Returns the answer read as JSON, or None when it failed."""
    data = json.dumps(body).encode("utf-8") if body is not None else None
    request = urllib.request.Request(
        "https://api.github.com" + path,
        data=data,
        method=method or ("POST" if data else "GET"),
        headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json", "User-Agent": AGENT},
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as answer:
            return json.loads(answer.read().decode("utf-8") or "null")
    except (urllib.error.URLError, TimeoutError, OSError, ValueError):
        return None


def sponsors_listing(token: str) -> dict | None:
    """{"tiers": [(dollars, one_time)], "public_sponsors": n or None} as GitHub shows it to everybody, or None
    when the tiers could not be read. The two are asked for apart: one may be closed to this token."""
    def ask(fields):
        answer = github("/graphql", token, {"query": '{ user(login: "%s") { %s } }' % (OWNER, fields)})
        try:
            return answer["data"]["user"]
        except (KeyError, TypeError):
            return None

    listed = ask("sponsorsListing { tiers(first: 30) { nodes { monthlyPriceInDollars isOneTime } } }")
    try:
        tiers = [(node["monthlyPriceInDollars"], bool(node["isOneTime"])) for node in listed["sponsorsListing"]["tiers"]["nodes"]]
    except (KeyError, TypeError):
        return None
    counted = ask("sponsorshipsAsMaintainer(first: 1) { totalCount }")
    try:
        sponsors = int(counted["sponsorshipsAsMaintainer"]["totalCount"])
    except (KeyError, TypeError, ValueError):
        sponsors = None
    return {"tiers": tiers, "public_sponsors": sponsors}


def tiers_on_page(get=None) -> list[tuple[int, bool]] | None:
    """The tiers as the public Sponsors page shows them to a visitor: [(dollars, one_time)], or None when a
    page did not answer. Used when the API is closed to the token (the token of an Action cannot read tiers)."""
    get = get or fetch
    tiers = []
    for address, words, one_time in (
        (SPONSORS_PAGE, r"a\s+month", False),
        (SPONSORS_PAGE + "?frequency=one-time", r"one\s+time", True),
    ):
        status, page = get(address)
        if status != 200:
            return None
        tiers += [(int(found.replace(",", "")), one_time) for found in re.findall(r"\$\s?([\d,]+)\s+" + words, page)]
    return tiers or None


def check_tiers(listing: dict | None) -> list[str]:
    if listing is None:
        return []  # could not be read with this token: not a fault of the page
    problems = []
    if (TIER_PRICES["monthly"], False) not in listing["tiers"]:
        problems.append(f"GitHub Sponsors has no {TIER_PRICES['monthly']} dollar monthly tier any more")
    if (TIER_PRICES["one-time"], True) not in listing["tiers"]:
        problems.append(f"GitHub Sponsors has no {TIER_PRICES['one-time']} dollar one-time tier any more")
    return problems


def sitemap_watch(since: dict[str, str], in_sitemap: dict[str, bool], today: datetime.date) -> tuple[dict[str, str], list[str]]:
    """Remembers the first day a selling page was missing from sitemap.xml and forgets it when the page is in.
    Returns (the days to remember, the problems): a page missing for SITEMAP_DAYS days or more is a problem.
    ReachPilot writes sitemap.xml once a day, so a new page is given that time to get in by itself."""
    kept, late = {}, []
    for url, inside in in_sitemap.items():
        if inside:
            continue
        kept[url] = since.get(url) or today.isoformat()
        try:
            days = (today - datetime.date.fromisoformat(kept[url])).days
        except ValueError:
            kept[url], days = today.isoformat(), 0
        if days >= SITEMAP_DAYS:
            late.append(
                f"{url} is not in sitemap.xml since {kept[url]} (ReachPilot writes that file: "
                "the page belongs in findable.extra_pages of its config.json)"
            )
    return kept, late


def marks_of_sales_pages() -> dict[str, str]:
    """A short mark of what each selling page says now. It changes when the page changes."""
    marks = {}
    for relative in SALES_PAGES:
        file = ROOT / relative / "index.html"
        if file.exists():
            marks[SITE + relative] = hashlib.sha256(file.read_bytes()).hexdigest()[:16]
    return marks


def index_now_key() -> str | None:
    for file in sorted(ROOT.glob("*.txt")):
        if re.fullmatch(r"[0-9a-f]{32}", file.stem) and file.read_text(encoding="utf-8").strip() == file.stem:
            return file.stem
    return None


def tell_search_engines(urls: list[str], key: str) -> int:
    """Tell the IndexNow search engines these pages changed. Returns the status (200 and 202 mean taken)."""
    body = {"host": "juw12.github.io", "key": key, "keyLocation": f"{SITE}{key}.txt", "urlList": urls}
    request = urllib.request.Request(
        "https://api.indexnow.org/indexnow",
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": AGENT},
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as answer:
            return answer.status
    except urllib.error.HTTPError as error:
        return error.code
    except (urllib.error.URLError, TimeoutError, OSError):
        return 0


def sync_issue(token: str, repository: str, problems: list[str], run_url: str) -> str:
    """One open issue while something is broken; closed by itself when it works again. Returns what was done."""
    found = github(f"/repos/{repository}/issues?state=open&creator=github-actions%5Bbot%5D&per_page=50", token) or []
    mine = [issue for issue in found if issue.get("title") == ISSUE_TITLE and "pull_request" not in issue]
    listing = "\n".join(f"- {problem}" for problem in problems)
    if problems and not mine:
        text = f"The daily check found this:\n\n{listing}\n\nRun: {run_url}\n\nThis issue closes by itself when the check passes again."
        made = github(f"/repos/{repository}/issues", token, {"title": ISSUE_TITLE, "body": text})
        return f"opened issue #{made.get('number')}" if made else "could not open an issue"
    if problems:
        number = mine[0]["number"]
        if listing not in (mine[0].get("body") or ""):
            github(f"/repos/{repository}/issues/{number}/comments", token, {"body": f"Still broken, now:\n\n{listing}\n\nRun: {run_url}"})
        return f"issue #{number} is still open"
    for issue in mine:
        github(f"/repos/{repository}/issues/{issue['number']}/comments", token, {"body": f"Everything passes again. Run: {run_url}"})
        github(f"/repos/{repository}/issues/{issue['number']}", token, {"state": "closed"}, method="PATCH")
    return f"closed {len(mine)} issue(s)" if mine else "no issue open"


def run(local: bool) -> int:
    before = {}
    if STATUS_FILE.exists():
        try:
            before = json.loads(STATUS_FILE.read_text(encoding="utf-8"))
        except ValueError:
            before = {}
    problems: list[str] = []
    notes: list[str] = []

    status, hub = fetch(HUB)
    if status != 200:
        problems.append(f"the pass page answers {status or 'nothing'}")
    else:
        problems += check_hub(hub)
    for relative in ("pro/pro.js", "pro/backup.js", "pro/index.html"):
        wrong = same_as_repo(relative)
        if wrong:
            problems.append(wrong)
    wrong = check_keys()
    if wrong:
        problems.append(wrong)

    counted = {"script": 0, "link": 0, "own": 0}
    local_hub = (ROOT / "pro" / "index.html").read_text(encoding="utf-8")
    apps = app_links(local_hub)
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        for how, wrong in pool.map(check_app, apps):
            if wrong:
                problems.append(wrong)
            else:
                counted[how] += 1

    extras = {}
    for relative, files in PRO_EXTRAS.items():
        wrong = check_extra(relative, files)
        extras[SITE + relative] = not wrong
        if wrong:
            problems.append(wrong)

    status, _ = fetch(SPONSORS_PAGE)
    if status != 200:
        problems.append(f"the GitHub Sponsors page answers {status or 'nothing'}")
    token = os.environ.get("GITHUB_TOKEN", "")
    listing = sponsors_listing(token) if token else None
    if listing is None:
        shown = tiers_on_page()
        if shown:
            listing = {"tiers": shown, "public_sponsors": None}
            notes.append("tiers read from the public Sponsors page")
        else:
            notes.append("the tiers could not be read this time")
    problems += check_tiers(listing)

    now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7)))
    status, sitemap = fetch(SITE + "sitemap.xml")
    in_sitemap = {SITE + relative: f"<loc>{SITE}{relative}</loc>" in sitemap for relative in SALES_PAGES}
    missing_since = dict(before.get("not_in_sitemap_since") or {})
    if status == 200:
        missing_since, late = sitemap_watch(missing_since, in_sitemap, now.date())
        problems += late

    told = dict(before.get("told_search_engines") or {})
    marks = marks_of_sales_pages()
    changed = [url for url, mark in marks.items() if told.get(url) != mark]
    key = index_now_key()
    if changed and key and not local:
        answer = tell_search_engines(changed, key)
        if answer in (200, 202):
            told.update({url: marks[url] for url in changed})
            notes.append(f"told the search engines about {len(changed)} changed selling page(s)")
        else:
            notes.append(f"the search engines answered {answer or 'nothing'}; it is tried again at the next check")

    result = {
        "about": "Written by tools/earnings_robot.py at every check. ok = everything that takes money works.",
        "checked_at": now.isoformat(timespec="seconds"),
        "ok": not problems,
        "problems": problems,
        "notes": notes,
        "apps": {"named_on_the_pass_page": len(apps), **counted},
        "pro_extras": extras,
        "public_sponsors": listing["public_sponsors"] if listing else None,
        "in_sitemap": in_sitemap,
        "not_in_sitemap_since": missing_since,
        "told_search_engines": told,
    }
    repository = os.environ.get("GITHUB_REPOSITORY", "")
    if token and repository and not local:
        run_url = f"https://github.com/{repository}/actions/runs/{os.environ.get('GITHUB_RUN_ID', '')}"
        result["issue"] = sync_issue(token, repository, problems, run_url)
    if not local:
        STATUS_FILE.write_text(json.dumps(result, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(result, indent=1, ensure_ascii=False))
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(run(local="--local" in sys.argv[1:]))
