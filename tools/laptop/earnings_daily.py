"""The laptop half of the earnings robot: once a day it reads what only this computer can read and writes it down.

Juwen, 9 Dec 2026: "yeah do it automation man stop stopping n saying next".

It reads (it changes nothing on GitHub and sends nothing):
  - visitors of every public repo of juw12 (GitHub keeps 14 days; this keeps every day in visits.json),
  - the ASUS outbox: which mails were planned for today, which left, who answered (state.json + queue.json),
  - GitHub Sponsors as the hourly task last read it (sponsors.json),
  - the check GitHub runs twice a day (https://juw12.github.io/pro/status.json),
  - whether the scheduled tasks the earnings stand on ended well.

It writes:
  - one row a day in the brain:  Documents/Obsidian Vault/Earnings/robot-log.md
  - today.json beside this file: the lines the 17:00 money mail adds (juw12/job-digest, outbox/send_due.py)
  - when something stopped: one todo in the brain's Queue tagged #queue #auto, once, so Cairn's Autopilot or
    the next chat picks it up without Juwen having to ask.

The task "Earnings robot" starts run.pyw at 16:40 every day, and again at 17:40 to see that the 17:00 mail
left and carried these lines; run.pyw starts this file with no window.
A copy of this file is kept in juw12/juw12.github.io, tools/laptop/earnings_daily.py.

    python earnings_daily.py            the real thing
    python earnings_daily.py --print    read and print, write nothing
"""
from __future__ import annotations

import concurrent.futures
import datetime
import json
import os
import socket
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
LOCAL = Path(os.environ.get("LOCALAPPDATA", str(HERE.parent)))
EARNINGS = Path.home() / "Documents" / "Obsidian Vault" / "Earnings"
LOG_PAGE = EARNINGS / "robot-log.md"
LEDGER = EARNINGS / "ledger.md"
OUTBOX_STATE = LOCAL / "job-digest-outbox" / "state.json"
SPONSORS = LOCAL / "cairn-pro-sponsors" / "sponsors.json"
REMEMBER = Path.home() / ".vector" / "skills" / "cairn-memory" / "remember.py"
GH = Path.home() / "AppData" / "Local" / "Programs" / "gh" / "bin" / "gh.exe"
TODAY_FILE = HERE / "today.json"
VISITS_FILE = HERE / "visits.json"
STATE_FILE = HERE / "state.json"
OWNER = "juw12"
OUTBOX_REPO = "juw12/job-digest"
SITE_STATUS = "https://juw12.github.io/pro/status.json"
PROXY = ("127.0.0.1", 3128)
WIB = datetime.timezone(datetime.timedelta(hours=7))
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
TASKS = (
    "Outbox trigger",
    "GitHub runner job-digest",
    "Cairn Pro sponsors",
    "hone-launch-continue",
    "hone-status-push",
    "Goalie release follow-ups",
    "Stackup course access",
)
FINE_RESULTS = {"0", "267009", "267011", "267045", "2147946720", "running", "unknown"}  # ended well, running now, never ran yet, queued, was already running
MAIL_BY = (17, 40)  # the outbox sends the daily money mail at its first run from 17:00; by now it has left
LATE = datetime.timedelta(hours=2)  # the outbox sends one mail a run, 20 minutes apart: later than this is stuck
OLD_CHECK = datetime.timedelta(hours=26)
OLD_SPONSORS = datetime.timedelta(hours=3)
KEEP_DAYS = 800
LOG_HEAD = (
    "# Earnings robot log\n\n"
    "One row a day, written at 16:40 and again at 17:40 by the task \"Earnings robot\" on the ASUS (nobody has to ask for it).\n"
    "Money is what the ledger says has arrived. People are visitors of the public GitHub repos on the newest day\n"
    "GitHub has counted, each repo counted by itself. Checks: the Pro pass check GitHub runs, and the scheduled tasks.\n\n"
    "| Day | Money received | Sponsors | People on the repos (newest day counted) | Mails left / planned | Answers so far | Checks |\n"
    "|---|---|---|---|---|---|---|\n"
)


def read_json(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def write_json(path: Path, data) -> None:
    scratch = path.with_suffix(".tmp")
    scratch.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    scratch.replace(path)


def opener():
    """Through the office proxy when it is there (the ASUS at work), else straight."""
    try:
        socket.create_connection(PROXY, timeout=2).close()
        address = f"http://{PROXY[0]}:{PROXY[1]}"
        return urllib.request.build_opener(urllib.request.ProxyHandler({"http": address, "https": address}))
    except OSError:
        return urllib.request.build_opener()


def token() -> str:
    try:
        done = subprocess.run([str(GH), "auth", "token"], capture_output=True, text=True, timeout=30, creationflags=NO_WINDOW)
        return done.stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return ""


class GitHub:
    def __init__(self):
        self.open = opener().open
        self.token = token()

    def get(self, url: str, accept: str = "application/vnd.github+json", body: dict | None = None):
        """The answer read as JSON (or text for a raw file), None when it failed."""
        if url.startswith("/"):
            url = "https://api.github.com" + url
        headers = {"Accept": accept, "User-Agent": "juw12 earnings robot"}
        if "api.github.com" in url and self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        data = json.dumps(body).encode("utf-8") if body is not None else None
        for _ in range(2):
            try:
                with self.open(urllib.request.Request(url, data=data, headers=headers), timeout=40) as answer:
                    text = answer.read().decode("utf-8", "replace")
                    return text if "raw" in accept else json.loads(text)
            except urllib.error.HTTPError as error:
                if error.code in (401, 403, 404):
                    return None
            except (urllib.error.URLError, TimeoutError, OSError, ValueError):
                pass
        return None


# ------------------------------------------------------------------ visitors

def public_repos(hub: GitHub) -> list[str]:
    names, cursor = [], None
    for _ in range(10):
        after = f', after: "{cursor}"' if cursor else ""
        query = (
            '{ user(login: "%s") { repositories(first: 100%s, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) '
            "{ pageInfo { hasNextPage endCursor } nodes { name } } } }" % (OWNER, after)
        )
        answer = hub.get("/graphql", body={"query": query})
        try:
            page = answer["data"]["user"]["repositories"]
        except (KeyError, TypeError):
            break
        names += [node["name"] for node in page["nodes"]]
        if not page["pageInfo"]["hasNextPage"]:
            break
        cursor = page["pageInfo"]["endCursor"]
    return names


def read_visits(hub: GitHub, names: list[str]) -> dict[str, dict[str, list[int]]]:
    """{day: {repo: [views, people]}} for the 14 days GitHub keeps."""
    days: dict[str, dict[str, list[int]]] = {}

    def one(name):
        return name, hub.get(f"/repos/{OWNER}/{name}/traffic/views")

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for name, answer in pool.map(one, names):
            for row in (answer or {}).get("views", []):
                days.setdefault(row["timestamp"][:10], {})[name] = [int(row["count"]), int(row["uniques"])]
    return days


def merge_visits(kept: dict, fresh: dict, today: datetime.date) -> dict:
    """Fresh days replace what was kept for the same day and repo; days older than KEEP_DAYS go."""
    for day, repos in fresh.items():
        kept.setdefault(day, {}).update(repos)
    oldest = (today - datetime.timedelta(days=KEEP_DAYS)).isoformat()
    return {day: repos for day, repos in sorted(kept.items()) if day >= oldest}


def people_on(kept: dict, day: datetime.date) -> tuple[int, list[tuple[str, int]]]:
    repos = kept.get(day.isoformat(), {})
    ranked = sorted(((name, numbers[1]) for name, numbers in repos.items() if numbers[1]), key=lambda item: (-item[1], item[0]))
    return sum(people for _, people in ranked), ranked


def week(kept: dict, last_day: datetime.date) -> int:
    return sum(people_on(kept, last_day - datetime.timedelta(days=back))[0] for back in range(7))


def last_counted_day(kept: dict, today: datetime.date) -> datetime.date:
    """The newest day before today that GitHub has numbers for (it is a day or two behind), else yesterday."""
    for back in range(1, 5):
        day = today - datetime.timedelta(days=back)
        if people_on(kept, day)[0]:
            return day
    return today - datetime.timedelta(days=1)


# ------------------------------------------------------------------ the outbox

def outbox_counts(queue: dict | None, state: dict, now: datetime.datetime) -> dict:
    today = now.strftime("%Y-%m-%d")
    mails = {item["id"]: item for item in (queue or {}).get("items", []) if item.get("kind") != "report"}
    sent = {name: one for name, one in state.items() if isinstance(one, dict) and one.get("state") == "sent"}
    planned = [item for item in mails.values() if item["not_before"][:10] == today]
    late = [
        item["id"] for item in planned
        if item["id"] not in state and datetime.datetime.fromisoformat(item["not_before"]) + LATE < now and 9 <= now.hour < 20
    ]
    return {
        "queue_read": queue is not None,
        "planned_today": len(planned),
        "left_today": sum(one.get("at", "")[:10] == today for one in sent.values()),
        "settled_without_sending": sum(1 for item in planned if item["id"] in state and item["id"] not in sent),
        "late": late,
        "sent_in_all": len(sent),
        "answered": sorted(name for name, one in sent.items() if one.get("came_back") == "answered"),
        "bounced": sum(one.get("came_back") == "bounced" for one in sent.values()),
    }


def daily_mail_problems(queue: dict | None, state: dict, now: datetime.datetime, ran_yesterday: bool) -> list[str]:
    """The 17:00 money mail: did it leave, and did it carry this robot's lines? Today is looked at once the mail's
    time has passed; yesterday when this robot ran yesterday (so the computer was on). A day on which a full
    count went instead is fine: one mail about the money a day."""
    daily = (queue or {}).get("daily")
    if not daily:
        return []
    days = [now.date()] if (now.hour, now.minute) >= MAIL_BY else []
    if ran_yesterday:
        days.append(now.date() - datetime.timedelta(days=1))
    found = []
    for day in days:
        name = day.isoformat()
        if name < str(daily.get("from", "")):
            continue
        mail = state.get(f"daily-{name}")
        if isinstance(mail, dict) and mail.get("state") == "reported":
            if mail.get("robot_lines") == 0:
                found.append(f"the daily money mail of {day:%d %b} left without the robot's lines")
            continue
        if any(isinstance(one, dict) and one.get("state") == "reported" and str(one.get("at", ""))[:10] == name for one in state.values()):
            continue
        found.append(f"the daily money mail of {day:%d %b} did not leave")
    return found


def has_row(day: datetime.date) -> bool:
    try:
        return any(line.startswith(f"| {day.isoformat()} |") for line in LOG_PAGE.read_text(encoding="utf-8").splitlines())
    except OSError:
        return False


# ------------------------------------------------------------------ the checks

def task_results(names=TASKS) -> dict[str, str]:
    """{task: its last result}. "running" while it runs, "missing" when it is not there, "unknown" when Windows
    did not answer in time. PowerShell, not schtasks /v: that one took more than a minute on this computer."""
    wanted = ",".join("'%s'" % name.replace("'", "''") for name in names)
    script = (
        "Get-ScheduledTask -TaskPath '\\' | Where-Object { @(%s) -contains $_.TaskName } | ForEach-Object { "
        "$info = $_ | Get-ScheduledTaskInfo; '{0}|{1}|{2}' -f $_.TaskName, $info.LastTaskResult, $_.State }" % wanted
    )
    try:
        done = subprocess.run(["powershell", "-NoProfile", "-Command", script], capture_output=True, text=True, timeout=120, creationflags=NO_WINDOW)
    except (OSError, subprocess.SubprocessError):
        return {name: "unknown" for name in names}
    if done.returncode != 0:
        return {name: "unknown" for name in names}
    results = {name: "missing" for name in names}
    for line in done.stdout.splitlines():
        parts = line.strip().split("|")
        if len(parts) == 3 and parts[0] in results:
            results[parts[0]] = "running" if parts[2] == "Running" else parts[1]
    return results


def problems_of(counts: dict, sponsors: dict | None, check: dict | None, tasks: dict, now: datetime.datetime) -> list[str]:
    found = []
    if counts["late"]:
        found.append(f"{len(counts['late'])} mail(s) planned for today have not left two hours after their time: {', '.join(counts['late'])}")
    if not counts["queue_read"]:
        found.append("the outbox list (juw12/job-digest, outbox/queue.json) could not be read")
    if sponsors is None:
        found.append("the GitHub Sponsors reading (sponsors.json) is missing")
    else:
        try:
            if now - datetime.datetime.fromisoformat(sponsors["at"]) > OLD_SPONSORS:
                found.append(f"GitHub Sponsors was last read {sponsors['at'][:16].replace('T', ' ')}: the hourly task has stopped")
        except (KeyError, ValueError, TypeError):
            found.append("the GitHub Sponsors reading has no time on it")
    if check is None:
        found.append("the Pro pass check (pro/status.json) could not be read")
    else:
        if not check.get("ok"):
            found += [f"Pro pass check: {problem}" for problem in check.get("problems") or ["it says not ok"]]
        try:
            if now - datetime.datetime.fromisoformat(check["checked_at"]) > OLD_CHECK:
                found.append(f"the Pro pass check last ran {check['checked_at'][:16].replace('T', ' ')}: GitHub has stopped running it")
        except (KeyError, ValueError, TypeError):
            found.append("the Pro pass check has no time on it")
    for name, result in tasks.items():
        if result not in FINE_RESULTS:
            found.append(f"the task '{name}' ended with {result}")
    return found


def ledger_total() -> str:
    try:
        for line in LEDGER.read_text(encoding="utf-8").splitlines():
            if line.startswith("**Total received"):
                return line.strip("* .").split(":", 1)[-1].strip()
    except OSError:
        pass
    return "not read"


def queue_new_problems(problems: list[str], state: dict, now: datetime.datetime, add=None) -> list[str]:
    """Each problem goes to the brain's Queue once. One that is gone is forgotten, so it is queued again if it returns."""
    def default_add(line):
        python = Path(sys.executable).with_name("python.exe")
        done = subprocess.run([str(python), str(REMEMBER), "add", line], capture_output=True, text=True, timeout=240, creationflags=NO_WINDOW, cwd=str(REMEMBER.parent))
        return done.returncode == 0

    add = add or default_add
    known = {problem: when for problem, when in (state.get("queued") or {}).items() if problem in problems}
    queued = []
    for problem in problems:
        if problem in known:
            continue
        line = f"todo: Earnings robot, {now:%d %b}: {problem}. Find why and fix it; nothing that sends, pays or posts. #earnings #queue #auto"
        try:
            went = add(line)
        except (OSError, subprocess.SubprocessError):
            went = False
        if went:
            known[problem] = now.isoformat(timespec="seconds")
            queued.append(problem)
    state["queued"] = known
    return queued


# ------------------------------------------------------------------ what is written

def lines_for_mail(day, people, ranked, this_week, week_before, check, problems) -> list[str]:
    top = ", ".join(f"{name} {count}" for name, count in ranked[:3])
    lines = [f"  People on the GitHub repos on {day:%a %d %b}: {people}" + (f" ({top})" if top else "")]
    if week_before:
        lines.append(f"  The 7 days to then: {this_week} people, the 7 days before: {week_before}")
    else:
        lines.append(f"  The 7 days to then: {this_week} people")
    if check and check.get("ok"):
        apps = check.get("apps") or {}
        lines.append(f"  Pro pass check: fine, {apps.get('named_on_the_pass_page', '?')} apps carry it (checked {check.get('checked_at', '')[11:16]})")
    if problems:
        lines.append(f"  Stopped or broken ({len(problems)}), each is in the brain's Queue to be fixed:")
        lines += [f"    - {problem}" for problem in problems]
    else:
        lines.append("  Everything the earnings stand on ran today.")
    return lines


def log_row(today, money, sponsors, day, people, ranked, counts, problems) -> str:
    top = ", ".join(f"{name} {count}" for name, count in ranked[:3])
    paying = "not read" if sponsors is None else f"{sponsors.get('monthly_sponsors', 0)} monthly, {sponsors.get('one_time_payments', 0)} one-time"
    checks = "all fine" if not problems else "; ".join(problems).replace("|", "/")
    return (
        f"| {today} | {money} | {paying} | {day:%d %b}: {people}{f' ({top})' if top else ''} | "
        f"{counts['left_today']} / {counts['planned_today']} | {len(counts['answered'])} | {checks} |"
    )


def write_log(row: str, day: str) -> None:
    text = LOG_PAGE.read_text(encoding="utf-8") if LOG_PAGE.exists() else LOG_HEAD
    lines = [line for line in text.rstrip("\n").split("\n") if not line.startswith(f"| {day} |")]
    LOG_PAGE.parent.mkdir(parents=True, exist_ok=True)
    LOG_PAGE.write_text("\n".join(lines + [row]) + "\n", encoding="utf-8", newline="\n")


def main(print_only: bool) -> int:
    now = datetime.datetime.now(WIB)
    today = datetime.datetime.now(datetime.timezone.utc).date()
    hub = GitHub()

    kept = merge_visits(read_json(VISITS_FILE, {}), read_visits(hub, public_repos(hub)), today)
    day = last_counted_day(kept, today)
    people, ranked = people_on(kept, day)
    this_week, week_before = week(kept, day), week(kept, day - datetime.timedelta(days=7))

    queue_text = hub.get(f"/repos/{OUTBOX_REPO}/contents/outbox/queue.json", accept="application/vnd.github.raw+json")
    try:
        queue = json.loads(queue_text) if queue_text else None
    except ValueError:
        queue = None
    outbox_state = read_json(OUTBOX_STATE, {})
    counts = outbox_counts(queue, outbox_state, now)
    sponsors = read_json(SPONSORS, None)
    check = hub.get(SITE_STATUS, accept="application/json")
    tasks = task_results()
    problems = problems_of(counts, sponsors, check if isinstance(check, dict) else None, tasks, now)
    problems += daily_mail_problems(queue, outbox_state, now, has_row(now.date() - datetime.timedelta(days=1)))
    money = ledger_total()

    mail_lines = lines_for_mail(day, people, ranked, this_week, week_before, check if isinstance(check, dict) else None, problems)
    row = log_row(f"{now:%Y-%m-%d}", money, sponsors, day, people, ranked, counts, problems)
    result = {"date": f"{now:%Y-%m-%d}", "at": now.isoformat(timespec="seconds"), "lines": mail_lines, "problems": problems,
              "outbox": counts, "tasks": tasks, "row": row, "daily_mail": outbox_state.get(f"daily-{now:%Y-%m-%d}")}
    if print_only:
        print(json.dumps(result, indent=1, ensure_ascii=False))
        return 0
    state = read_json(STATE_FILE, {})
    result["queued_now"] = queue_new_problems(problems, state, now)
    write_json(STATE_FILE, state)
    write_json(VISITS_FILE, kept)
    write_json(TODAY_FILE, result)
    write_log(row, f"{now:%Y-%m-%d}")
    print(json.dumps(result, indent=1, ensure_ascii=False))
    return 0


def normal_priority() -> bool:
    """Start at normal priority even when the task is registered without <Priority>4</Priority>.

    On 9 Dec 2026 the PC was at 100 % and the status bot got 0.2 s of processor time in 15 minutes at low
    priority. The low priority came from CPU Eco Toggle's guard; run.pyw of this robot is on its
    $fullSpeedJobs list since then. Keep it there: the guard would lower the priority again."""
    try:
        import ctypes
        kernel = ctypes.windll.kernel32
        kernel.GetCurrentProcess.restype = ctypes.c_void_p
        kernel.SetPriorityClass.argtypes = (ctypes.c_void_p, ctypes.c_ulong)
        return bool(kernel.SetPriorityClass(kernel.GetCurrentProcess(), 0x00000020))  # NORMAL_PRIORITY_CLASS
    except (AttributeError, OSError):  # not Windows: nothing to do
        return False


if __name__ == "__main__":
    normal_priority()
    sys.exit(main(print_only="--print" in sys.argv[1:]))
