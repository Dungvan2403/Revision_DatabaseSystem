# -*- coding: utf-8 -*-
"""Kiểm chứng toàn vẹn toàn bộ ngân hàng câu hỏi trong quiz-bank/."""
import json
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VALID_TYPES = {"single_choice", "multi_select", "true_false", "matching", "short_answer"}
VALID_CATS = {"theory", "exercise"}
VALID_DIFFS = {"easy", "medium", "hard"}
REQUIRED_FIELDS = {
    "id", "chapter", "section", "topic", "category",
    "type", "difficulty", "prompt", "answer", "explanation"
}


def validate_chapter(ch_entry: dict) -> tuple[list[str], dict]:
    errors = []
    file_path = ROOT / ch_entry["file"]
    if not file_path.exists():
        return [f"Missing chapter file: {file_path}"], {}

    data = json.loads(file_path.read_text(encoding="utf-8"))
    for k in ("chapter", "title", "sourceSummary", "sourceSlides", "questions"):
        if k not in data:
            errors.append(f"{ch_entry['id']}: missing top-level field '{k}'")

    questions = data.get("questions", [])
    if ch_entry.get("questionCount") != len(questions):
        errors.append(
            f"{ch_entry['id']}: index questionCount={ch_entry.get('questionCount')} != actual={len(questions)}"
        )

    ids = set()
    types = Counter()
    cats = Counter()
    prompt_imgs = 0
    opt_imgs = 0

    for q in questions:
        qid = q.get("id", "<missing>")
        missing = REQUIRED_FIELDS - set(q.keys())
        if missing:
            errors.append(f"{qid}: missing fields {sorted(missing)}")
            continue
        if qid in ids:
            errors.append(f"{qid}: duplicate id")
        ids.add(qid)
        if q["chapter"] != ch_entry["id"]:
            errors.append(f"{qid}: chapter '{q['chapter']}' != '{ch_entry['id']}'")
        if q["category"] not in VALID_CATS:
            errors.append(f"{qid}: invalid category '{q['category']}'")
        if q["difficulty"] not in VALID_DIFFS:
            errors.append(f"{qid}: invalid difficulty '{q['difficulty']}'")
        t = q["type"]
        if t not in VALID_TYPES:
            errors.append(f"{qid}: invalid type '{t}'")
            continue

        types[t] += 1
        cats[q["category"]] += 1

        exp = q.get("explanation", {})
        if not exp.get("text") or not exp.get("slideRef"):
            errors.append(f"{qid}: explanation missing text or slideRef")

        pimgs = q.get("prompt", {}).get("images") or []
        if pimgs:
            prompt_imgs += 1
            for img in pimgs:
                src = img.get("src", "")
                if not src or not (ROOT / src).exists():
                    errors.append(f"{qid}: missing prompt image '{src}'")

        ans = q["answer"]
        if t == "single_choice":
            opt_ids = [o["id"] for o in q.get("options", [])]
            if len(opt_ids) != len(set(opt_ids)) or ans not in opt_ids:
                errors.append(f"{qid}: invalid single_choice answer {ans!r} for options {opt_ids}")
        elif t == "multi_select":
            opt_ids = {o["id"] for o in q.get("options", [])}
            if not isinstance(ans, list) or not ans or not set(ans).issubset(opt_ids):
                errors.append(f"{qid}: invalid multi_select answer {ans!r}")
        elif t == "true_false":
            if not isinstance(ans, bool):
                errors.append(f"{qid}: true_false answer must be bool, got {type(ans).__name__}")
        elif t == "matching":
            l_ids = {i["id"] for i in q.get("leftItems", [])}
            r_ids = {i["id"] for i in q.get("rightItems", [])}
            if (
                not isinstance(ans, dict)
                or set(ans.keys()) != l_ids
                or not set(ans.values()).issubset(r_ids)
                or len(set(ans.values())) != len(ans.values())
            ):
                errors.append(f"{qid}: invalid matching answer {ans!r}")
        elif t == "short_answer":
            if not isinstance(ans, dict) or not ans.get("accepted"):
                errors.append(f"{qid}: short_answer missing accepted list")

        has_opt_img = False
        for o in q.get("options", []) + q.get("leftItems", []) + q.get("rightItems", []):
            if o.get("image"):
                has_opt_img = True
                src = o["image"].get("src", "")
                if not src or not (ROOT / src).exists():
                    errors.append(f"{qid}: missing option image '{src}'")
        if has_opt_img:
            opt_imgs += 1

    stats = {
        "total": len(questions),
        "cats": dict(cats),
        "types": dict(types),
        "prompt_imgs": prompt_imgs,
        "opt_imgs": opt_imgs,
    }
    return errors, stats


def main():
    index_data = json.loads((ROOT / "index.json").read_text(encoding="utf-8"))
    json.loads((ROOT / "schema.json").read_text(encoding="utf-8"))
    all_errors = []
    grand_total = 0

    for ch in index_data.get("chapters", []):
        if ch.get("status") != "ready":
            continue
        errs, stats = validate_chapter(ch)
        all_errors.extend(errs)
        grand_total += stats.get("total", 0)
        print(f"[{ch['id']}] total={stats.get('total',0)} cats={stats.get('cats')} types={stats.get('types')} p_imgs={stats.get('prompt_imgs')} o_imgs={stats.get('opt_imgs')}")

    print(f"GRAND TOTAL READY QUESTIONS: {grand_total}")
    if all_errors:
        print("ERRORS:")
        for e in all_errors:
            print("  -", e)
        sys.exit(1)
    print("ALL BANK VALIDATIONS PASSED!")


if __name__ == "__main__":
    main()
