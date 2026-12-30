#!/usr/bin/env python3
"""A server brought back from a backup is noticed by its clients (docs/protocol.md §8b).
Copies the dev instance's SQLite database away and back, so it needs the container:

    tests/integration/restore.py http://127.0.0.1:8090 admin phos-dev-pw phos-nc-dev
"""
import sys, os, uuid, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import run_vectors as rv  # noqa: E402

CONTAINER = sys.argv[4] if len(sys.argv) > 4 else "phos-nc-dev"
BACKUP = "/var/www/html/data/phos-restore-test.db"


def occ(*args):
    return subprocess.run(["podman", "exec", "-u", "33", CONTAINER, "php", "occ", *args],
                          check=True, capture_output=True, text=True).stdout


def sh(cmd):
    subprocess.run(["podman", "exec", "-u", "33", CONTAINER, "sh", "-c", cmd], check=True)


def copy_db(src, dst):
    occ("maintenance:mode", "--on")
    try:
        sh(f"cp -p {src} {dst}")
    finally:
        occ("maintenance:mode", "--off")


DB = "/var/www/html/data/" + occ("config:system:get", "dbname").strip() + ".db"
run = uuid.uuid4().hex[:6]
user, pw = f"rs{run}", "Rs-pw-" + uuid.uuid4().hex
rv.ensure_user(user, pw)
DEV = "bbbbbbbbbbbbbbbb"
fails = 0


def check(ok, what):
    global fails
    print(("  ok   " if ok else "  FAIL ") + what)
    fails += 0 if ok else 1


def api(method, path, body=None):
    return rv.call(method, "/apps/phos/api/v1" + path, user, pw, body)


def push(key, epoch=None, cursor=None):
    body = {"device": DEV, "changes": [{"changeId": run + key, "type": "note", "key": key, "op": "upsert",
            "hlc": "1791200000000-0000-" + DEV, "baseRev": 0, "payload": {"title": key}}]}
    if epoch is not None:
        body["epoch"], body["cursor"] = epoch, cursor
    return api("POST", "/push", body)[1]


try:
    e0 = api("GET", "/status")[1]["epoch"]
    check(len(e0) == 16, f"status names the data epoch ({e0})")
    push("a")
    copy_db(DB, BACKUP)                                      # the backup
    push("b")
    push("c")
    cursor = api("GET", "/changes?cursor=0&epoch=" + e0)[1]["cursor"]
    copy_db(BACKUP, DB)                                      # the restore
    st = api("GET", "/status")[1]
    check(st["epoch"] == e0 and st["head"] < cursor, f"restored: same epoch, head {st['head']} < cursor {cursor}")
    r = api("GET", f"/changes?cursor={cursor}&epoch={e0}")[1]
    e1 = r.get("epoch")
    check(r.get("restored") is True and e1 and e1 != e0, f"a client ahead of the journal is told to re-merge ({e1})")
    check(r.get("restoredHead") == st["head"], f"…with where the restored journal ends ({r.get('restoredHead')})")
    r = api("GET", f"/changes?cursor=1&epoch={e0}")[1]
    check(r.get("restored") is True and r.get("epoch") == e1, "a second client on the old epoch: same new epoch")
    r = push("d", e0, cursor)
    check(r.get("restored") is True and r.get("results") == [], "a push on the old epoch writes nothing")
    keys = [c["key"] for c in api("GET", f"/changes?cursor=0&epoch={e1}")[1]["changes"]]
    check(keys == ["a"], f"server holds the backup's data only ({keys})")
    r = push("b", e1, 0)
    check(r["results"][0]["status"] == "accepted" and r.get("epoch") == e1, "the re-merged client pushes again")
    r = api("GET", f"/changes?cursor={cursor}")[1]
    check("restored" not in r, "old clients without an epoch are left alone")
    out = occ("phos:restored")
    e2 = api("GET", "/status")[1]["epoch"]
    check(e2 not in (e0, e1), f"occ phos:restored gives a new epoch ({out.strip().splitlines()[0]})")
    r = api("GET", f"/changes?cursor=0&epoch={e1}")[1]
    check(r.get("restored") is True and r.get("epoch") == e2, "…which every client is told")
finally:
    sh(f"rm -f {BACKUP}")
    occ("user:delete", user)

print("restore:", "all ok" if fails == 0 else f"{fails} FAILED")
sys.exit(1 if fails else 0)
