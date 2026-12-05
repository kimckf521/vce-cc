# Build final/<PAPER>.json = out/<PAPER>.json + reviewed fixes.
# DECISIONS: per paper, a list of {key, field, value} or {key, useVerifierFix: True}.
# key = (section, questionNumber, part). Run: python3 -I reconcile.py <vcaa2026 dir> <final dir>
import json, sys, os

src, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)

DECISIONS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "decisions.json")))

def key(d):
    return (d.get("section"), d["questionNumber"], d.get("part"))

for paper in sorted(f[:-5] for f in os.listdir(os.path.join(src, "out")) if f.endswith(".json")):
    items = json.load(open(os.path.join(src, "out", paper + ".json")))
    vpath = os.path.join(src, "verify", paper + ".json")
    issues = json.load(open(vpath))["issues"] if os.path.exists(vpath) else []
    by_key = {key(i): i for i in items}
    applied = []
    for d in DECISIONS.get(paper, []):
        k = (d.get("section"), d["questionNumber"], d.get("part"))
        if k not in by_key:
            sys.exit(f"{paper}: no item {k}")
        it = by_key[k]
        if d.get("useVerifierFix"):
            fix = [i for i in issues if key(i) == k and i.get("fixedSolution")]
            if len(fix) != 1:
                sys.exit(f"{paper} {k}: expected 1 verifier fix, found {len(fix)}")
            it["solution"] = fix[0]["fixedSolution"]
            if d.get("answer"):
                it["answer"] = d["answer"]
            applied.append(f"{k} solution<-verifier")
        for field in ("topicSlug", "answer", "solution", "difficulty"):
            if field in d:
                it[field] = d[field]
                applied.append(f"{k} {field}")
    for it in items:  # internal fields never go to the DB, but keep the file clean
        it.pop("confidence", None)
    json.dump(items, open(os.path.join(dst, paper + ".json"), "w"), indent=1, ensure_ascii=False)
    print(f"{paper}: {len(items)} items, verify={'yes' if os.path.exists(vpath) else 'NO'}, applied {len(applied)}: {applied}")
