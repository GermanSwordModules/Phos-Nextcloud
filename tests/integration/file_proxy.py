#!/usr/bin/env python3
"""Members read files of a shared collection through /apps/phos/files/…,
and nothing else of the owner's Phos/ folder.

    tests/integration/file_proxy.py http://127.0.0.1:8090 admin phos-dev-pw
"""
import sys, os, uuid, json, base64, urllib.request, urllib.error
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import run_vectors as rv  # noqa: E402

BASE = rv.BASE


def raw(method, url, user, pw, data=None, headers=None):
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", "Basic " + base64.b64encode(f"{user}:{pw}".encode()).decode())
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


run = uuid.uuid4().hex[:6]
alice, bob = f"fp{run}-alice", f"fp{run}-bob"
pw = {alice: "Fp-pw-" + uuid.uuid4().hex, bob: "Fp-pw-" + uuid.uuid4().hex}
for u in (alice, bob):
    rv.ensure_user(u, pw[u])
    rv.call("GET", "/apps/phos/api/v1/status", u, pw[u])
payload = os.urandom(200000)
dav = f"{BASE}/remote.php/webdav"
for d in ("Phos", "Phos/E-Books", "Phos/E-Books/geteilt", "Phos/E-Books/privat"):
    raw("MKCOL", f"{dav}/{d}", alice, pw[alice])
raw("PUT", f"{dav}/Phos/E-Books/geteilt/book.epub", alice, pw[alice], payload)
raw("PUT", f"{dav}/Phos/E-Books/privat/book.epub", alice, pw[alice], b"privat")
st, data = rv.call("POST", "/apps/phos/api/v1/collections", alice, pw[alice], {"name": "Bücher"})
coll = data["id"]
rv.call("POST", f"/apps/phos/api/v1/collections/{coll}/members", alice, pw[alice], {"type": "user", "id": bob, "perm": "read"})
hlc = "1791200000000-0000-aaaaaaaaaaaaaaaa"
st, data = rv.call("POST", "/apps/phos/api/v1/push", alice, pw[alice], {"device": "aaaaaaaaaaaaaaaa", "changes": [
    {"changeId": run + "1", "type": "ebook", "key": "ebook:geteilt", "op": "upsert", "hlc": hlc, "collection": coll,
     "payload": {"files": [{"p": "book.epub", "s": len(payload), "h": "x"}]}}]})
assert data["results"][0]["status"] == "accepted", data

url = f"{BASE}/index.php/apps/phos/files/{coll}/"
fails = 0
def check(ok, what):
    global fails
    print(("  ok   " if ok else "  FAIL ") + what)
    fails += 0 if ok else 1

st, body = raw("GET", url + "E-Books/geteilt/book.epub", bob, pw[bob])
check(st == 200 and body == payload, f"member gets the shared file ({st}, {len(body)} bytes)")
st, _ = raw("GET", url + "E-Books/privat/book.epub", bob, pw[bob])
check(st == 403, f"not the owner's other files ({st})")
st, _ = raw("GET", url + "E-Books/geteilt/../privat/book.epub", bob, pw[bob])
check(st in (400, 403, 404), f"no path tricks ({st})")
outsider = f"fp{run}-carol"
pw[outsider] = "Fp-pw-" + uuid.uuid4().hex
rv.ensure_user(outsider, pw[outsider])
st, _ = raw("GET", url + "E-Books/geteilt/book.epub", outsider, pw[outsider])
check(st == 403, f"not for non-members ({st})")

# .records/<type>/… content files of big records (docs/protocol.md §8a).
# A member with write permission used to read ANY of the owner's private
# record files by pushing a record whose text merely named the path.
dave = f"fp{run}-dave"
pw[dave] = "Fp-pw-" + uuid.uuid4().hex
rv.ensure_user(dave, pw[dave])
rv.call("GET", "/apps/phos/api/v1/status", dave, pw[dave])
rv.call("POST", f"/apps/phos/api/v1/collections/{coll}/members", alice, pw[alice], {"type": "user", "id": dave, "perm": "write"})
for u in (alice, dave):
    for d in ("Phos", "Phos/.records", "Phos/.records/exegesis"):
        raw("MKCOL", f"{BASE}/remote.php/dav/files/{u}/{d}", u, pw[u])
privRel = "Phos/.records/exegesis/0123abcd-priv.json"
raw("PUT", f"{BASE}/remote.php/dav/files/{alice}/{privRel}", alice, pw[alice], b'{"text":"privat"}')
sharedRel = "Phos/.records/exegesis/feedbeef-shared.json"
raw("PUT", f"{BASE}/remote.php/dav/files/{alice}/{sharedRel}", alice, pw[alice], b'{"text":"geteilt"}')
daveRel = "Phos/.records/exegesis/da7eda7e-dave.json"
raw("PUT", f"{BASE}/remote.php/dav/files/{dave}/{daveRel}", dave, pw[dave], b'{"text":"von Dave"}')
hlcD = "1791200000000-0000-dddddddddddddddd"
def push(u, n, key, payload, h):
    st, data = rv.call("POST", "/apps/phos/api/v1/push", u, pw[u], {"device": h[-16:], "changes": [
        {"changeId": run + n, "type": "exegesis", "key": key, "op": "upsert", "hlc": h, "collection": coll,
         "payload": payload}]})
    return data["results"][0]["status"]
check(push(dave, "m", "exegesis:mention", {"text": privRel}, hlcD) == "accepted", "member pushes a record naming the owner's private file")
check(push(dave, "f", "exegesis:pointer", {"$file": privRel, "size": 1, "md5": "x"}, hlcD) == "accepted", "member pushes a $file pointer to it")
st, body = raw("GET", url + privRel[5:], dave, pw[dave])
check(st == 403 or (st == 404 and b"privat" not in body), f"owner's private record file stays closed ({st})")
check(push(alice, "s", "exegesis:shared", {"$file": sharedRel, "size": 1, "md5": "y"}, hlc) == "accepted", "owner pushes a big record")
st, body = raw("GET", url + sharedRel[5:], bob, pw[bob])
check(st == 200 and b"geteilt" in body, f"members read the owner's record file ({st})")
st, _ = raw("GET", url + ".records/sermon/" + sharedRel.split("/")[-1], bob, pw[bob])
check(st == 403, f"only below its own type ({st})")
check(push(dave, "d", "exegesis:dave", {"$file": daveRel, "size": 1, "md5": "z"}, hlcD) == "accepted", "member pushes a big record")
st, body = raw("GET", url + daveRel[5:], alice, pw[alice])
check(st == 200 and b"von Dave" in body, f"its file comes from the member's own storage ({st})")

rv.call("DELETE", f"/apps/phos/api/v1/collections/{coll}/members/user/{bob}", alice, pw[alice])
st, _ = raw("GET", url + "E-Books/geteilt/book.epub", bob, pw[bob])
check(st == 403, f"not after removal ({st})")
print("OK" if fails == 0 else f"{fails} FAILED")
sys.exit(1 if fails else 0)
