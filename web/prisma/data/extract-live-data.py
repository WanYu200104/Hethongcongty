#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Re-extract seed data from the LIVE original system database
(workspace/ts-spaces/he-thong-quan-ly-trung-tam-dao-tao/app.db) into
web/prisma/data/data-*.json, preserving the live ids/codes EXACTLY.

Live id ranges (verified 2026-12-04):
  students 326-649 (324, no gaps), enrollments 382-759 (378),
  payments 338-680 (341, total 858.175.000d), attendance 9339-12443 (3.105),
  overrides [1,2,3,4,5,8,9,10,11,13,14,15] (12), expenses 1 (28.354.000d, 2026-11).

Also diffs the new extraction against the PREVIOUS json files (which were
seeded from a different/stale copy: student ids 1-325) and prints the diff,
so the re-seed can be reviewed before it runs.

Usage: python3 extract-live-data.py [--write]   (default: dry-run, only diff)
"""
import json
import sqlite3
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
DB = Path.home() / "workspace/ts-spaces/he-thong-quan-ly-trung-tam-dao-tao/app.db"
WRITE = "--write" in sys.argv


def d(s):
    """Normalize a live date value to 'YYYY-MM-DD' or None."""
    if s is None or s == "":
        return None
    return str(s)[:10]


def s(v):
    """Normalize a text value: None -> ''."""
    return v if v is not None else ""


def load_old(name):
    p = HERE / name
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else None


def main():
    con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row

    # ---------------- live rows ----------------
    students = [dict(r) for r in con.execute("SELECT * FROM students ORDER BY id")]
    enrollments = [dict(r) for r in con.execute("SELECT * FROM enrollments ORDER BY id")]
    payments = [dict(r) for r in con.execute("SELECT * FROM payments ORDER BY id")]
    attendance = [dict(r) for r in con.execute("SELECT * FROM student_attendance ORDER BY id")]
    overrides = [dict(r) for r in con.execute("SELECT * FROM session_overrides ORDER BY id")]
    expenses = [dict(r) for r in con.execute("SELECT * FROM expenses ORDER BY id")]
    classes = [dict(r) for r in con.execute("SELECT * FROM classes ORDER BY id")]

    class_by_id = {c["id"]: c for c in classes}
    student_by_id = {s_["id"]: s_ for s_ in students}
    enr_by_id = {e["id"]: e for e in enrollments}

    # ---------------- build new JSON structures ----------------
    enr_by_student = {}
    for e in enrollments:
        enr_by_student.setdefault(e["student_id"], []).append(e)

    new_students = []
    for st in students:
        enrs = []
        for e in enr_by_student.get(st["id"], []):
            cls = class_by_id[e["class_id"]]
            enrs.append({
                "id": e["id"],
                "classId": e["class_id"],
                "className": cls["name"],
                "startDate": d(e["start_date"]),
                "endDate": d(e["end_date"]),
                "status": e["status"],
                "note": s(e["note"]),
                "reservedFrom": s(e["reserved_from"]),
            })
        new_students.append({
            "origId": st["id"],
            "code": st["code"],
            "name": st["name"],
            "school": s(st["school"]),
            "phone": s(st["phone"]),
            "parentName": s(st["parent_name"]),
            "parentPhone": s(st["parent_phone"]),
            "address": s(st["address"]),
            "status": st["status"],
            "note": s(st["note"]),
            "enrollments": enrs,
        })

    new_payments = []
    for p in payments:
        e = enr_by_id[p["enrollment_id"]]
        st = student_by_id[e["student_id"]]
        new_payments.append({
            "origId": p["id"],
            "enrollmentId": p["enrollment_id"],
            "studentCode": st["code"],
            "className": class_by_id[e["class_id"]]["name"],
            "amount": p["amount"],
            "date": d(p["date"]),
            "method": p["method"],
            "note": s(p["note"]),
            "invoiceIssued": p["invoice_issued"],
        })

    new_attendance = []
    for a in attendance:
        e = enr_by_id[a["enrollment_id"]]
        st = student_by_id[e["student_id"]]
        new_attendance.append({
            "origId": a["id"],
            "enrollmentId": a["enrollment_id"],
            "studentCode": st["code"],
            "className": class_by_id[e["class_id"]]["name"],
            "date": d(a["date"]),
            "status": a["status"],
        })

    new_overrides = []
    for o in overrides:
        new_overrides.append({
            "origId": o["id"],
            "origClassSessionId": o["class_session_id"],
            "className": class_by_id[o["class_id"]]["name"],
            "date": d(o["date"]),
            "kind": o["kind"],
            "teacherId": o["teacher_id"],
            "roomId": o["room_id"],
            "roomPrice": o["room_price"],
            "startTime": o["start_time"],
            "endTime": o["end_time"],
            "note": s(o["note"]),
            "source": s(o["source"]),
        })

    # ---------------- checks against live milestones ----------------
    checks = []
    def check(label, expected, actual):
        ok = expected == actual
        checks.append((label, expected, actual, ok))
        print(f"{'PASS' if ok else 'FAIL'} {label}: expected={expected} actual={actual}")

    check("students", 324, len(new_students))
    check("student id min", 326, min(s_["origId"] for s_ in new_students))
    check("student id max", 649, max(s_["origId"] for s_ in new_students))
    check("student ids contiguous 326-649", 324, len(set(s_["origId"] for s_ in new_students)))
    check("enrollments", 378, sum(len(s_["enrollments"]) for s_ in new_students))
    check("enrollment id min", 382, min(e["id"] for s_ in new_students for e in s_["enrollments"]))
    check("enrollment id max", 759, max(e["id"] for s_ in new_students for e in s_["enrollments"]))
    check("payments", 341, len(new_payments))
    check("payment id min", 338, min(p["origId"] for p in new_payments))
    check("payment id max", 680, max(p["origId"] for p in new_payments))
    check("totalAmount", 858175000, sum(p["amount"] for p in new_payments))
    by_method = Counter()
    for p in new_payments:
        by_method[p["method"]] += p["amount"]
    check("total Chuyển khoản", 513950000, by_method["Chuyển khoản"])
    check("total Tiền mặt", 335225000, by_method["Tiền mặt"])
    check("total Thầy/Cô", 9000000, by_method["Thầy/Cô"])
    check("attendance", 3105, len(new_attendance))
    check("attendance id min", 9339, min(a["origId"] for a in new_attendance))
    check("attendance id max", 12443, max(a["origId"] for a in new_attendance))
    check("overrides", 12, len(new_overrides))
    check("override ids", [1, 2, 3, 4, 5, 8, 9, 10, 11, 13, 14, 15],
          [o["origId"] for o in new_overrides])
    check("expenses", 1, len(expenses))
    check("expense total", 28354000, sum(e["amount"] for e in expenses))
    check("HS-0281 = Võ Ngọc Huy",
          "Võ Ngọc Huy", next(s_["name"] for s_ in new_students if s_["code"] == "HS-0281"))
    check("HS-0258 = Trần Thế Vinh",
          "Trần Thế Vinh", next(s_["name"] for s_ in new_students if s_["code"] == "HS-0258"))
    huy = next(s_ for s_ in new_students if s_["code"] == "HS-0281")
    huy_pay = [p for p in new_payments if p["studentCode"] == "HS-0281"]
    check("Võ Ngọc Huy payments total", 6600000, sum(p["amount"] for p in huy_pay))
    check("Võ Ngọc Huy payment count", 3, len(huy_pay))
    hmn = next(s_ for s_ in new_students if s_["name"] == "Hoàng Mạc Nguyên")
    check("Hoàng Mạc Nguyên code", "HS-0022", hmn["code"])
    hmn_av9c = [p for p in new_payments
                if p["studentCode"] == "HS-0022" and p["className"] == "Anh văn 9 chuyên C"]
    check("Hoàng Mạc Nguyên / AV9C payments", 5, len(hmn_av9c))
    # fields the new Prisma schema has no column for — must all be empty/null
    check("student notes all empty", 0, sum(1 for s_ in new_students if s_["note"]))
    check("enrollment reserved_from all empty", 0,
          sum(1 for s_ in new_students for e in s_["enrollments"] if e["reservedFrom"]))
    check("payment invoice_issued all 0", 0, sum(1 for p in new_payments if p["invoiceIssued"]))
    check("override teacher/room/price/time all null", 0,
          sum(1 for o in new_overrides
              if o["teacherId"] is not None or o["roomId"] is not None
              or o["roomPrice"] is not None or o["startTime"] is not None
              or o["endTime"] is not None))

    # ---------------- diff vs OLD json files ----------------
    print("\n--- DIFF vs old json files (stale copy: student ids 1-325) ---")
    old_students = load_old("data-students.json")
    old_payments = load_old("data-payments.json")
    old_attendance = load_old("data-attendance.json")
    old_overrides = load_old("data-overrides.json")

    def person_key(x):
        return (x["name"], x.get("school") or "", x.get("phone") or "",
                x.get("parentName") or "", x.get("parentPhone") or "")

    old_by_key = {person_key(s_): s_ for s_ in old_students}
    new_by_key = {person_key(s_): s_ for s_ in new_students}
    only_old = set(old_by_key) - set(new_by_key)
    only_new = set(new_by_key) - set(old_by_key)
    print(f"people only in OLD file: {len(only_old)}")
    for k in sorted(only_old):
        print("  OLD-ONLY:", k, "code:", old_by_key[k]["code"])
    print(f"people only in LIVE db: {len(only_new)}")
    for k in sorted(only_new):
        print("  LIVE-ONLY:", k, "code:", new_by_key[k]["code"])

    field_diffs = 0
    code_map = {}  # old code -> new code
    for k in sorted(set(old_by_key) & set(new_by_key)):
        o, n = old_by_key[k], new_by_key[k]
        code_map[o["code"]] = n["code"]
        for f in ("school", "phone", "parentName", "parentPhone", "address", "status"):
            if (o.get(f) or "") != (n.get(f) or ""):
                field_diffs += 1
                print(f"  FIELD DIFF {o['code']}->{n['code']} {o['name']} {f}: old={o.get(f)!r} live={n.get(f)!r}")
        # enrollments: compare multisets keyed by (className, start, end, status, note)
        def enr_sig(e):
            return (e["className"], e.get("startDate"), e.get("endDate"), e["status"], e.get("note") or "")
        if Counter(map(enr_sig, o["enrollments"])) != Counter(map(enr_sig, n["enrollments"])):
            field_diffs += 1
            print(f"  ENROLLMENT DIFF {o['code']}->{n['code']} {o['name']}:")
            print(f"    old: {sorted(Counter(map(enr_sig, o['enrollments'])).items())}")
            print(f"    live:{sorted(Counter(map(enr_sig, n['enrollments'])).items())}")
    print(f"person field/enrollment diffs: {field_diffs}")

    def pay_sig_old(p):
        return (code_map.get(p["studentCode"], p["studentCode"]), p["className"],
                p["date"], p["amount"], p["method"], p.get("note") or "")
    def pay_sig_new(p):
        return (p["studentCode"], p["className"], p["date"], p["amount"], p["method"], p.get("note") or "")
    old_pay = Counter(map(pay_sig_old, old_payments))
    new_pay = Counter(map(pay_sig_new, new_payments))
    print(f"payments: old={len(old_payments)} new={len(new_payments)} "
          f"multiset equal={old_pay == new_pay}")
    if old_pay != new_pay:
        for sig in sorted(set(old_pay) | set(new_pay)):
            if old_pay[sig] != new_pay[sig]:
                print(f"  PAY DIFF {sig}: old={old_pay[sig]} live={new_pay[sig]}")

    def att_sig_old(a):
        return (code_map.get(a["studentCode"], a["studentCode"]), a["className"], a["date"], a["status"])
    def att_sig_new(a):
        return (a["studentCode"], a["className"], a["date"], a["status"])
    old_att = Counter(map(att_sig_old, old_attendance))
    new_att = Counter(map(att_sig_new, new_attendance))
    print(f"attendance: old={len(old_attendance)} new={len(new_attendance)} "
          f"multiset equal={old_att == new_att}")
    if old_att != new_att:
        n = 0
        for sig in sorted(set(old_att) | set(new_att)):
            if old_att[sig] != new_att[sig]:
                print(f"  ATT DIFF {sig}: old={old_att[sig]} live={new_att[sig]}")
                n += 1
                if n >= 20:
                    print("  ... (truncated)")
                    break

    old_ov_sig = {(o["origId"], o["origClassSessionId"], o["className"], o["date"], o["kind"], o.get("note") or "")
                  for o in old_overrides}
    new_ov_sig = {(o["origId"], o["origClassSessionId"], o["className"], o["date"], o["kind"], o.get("note") or "")
                  for o in new_overrides}
    print(f"overrides identical to old file: {old_ov_sig == new_ov_sig}")
    if old_ov_sig != new_ov_sig:
        print("  old-only:", sorted(old_ov_sig - new_ov_sig))
        print("  live-only:", sorted(new_ov_sig - old_ov_sig))

    if not all(ok for *_, ok in checks):
        print("\nCHECKS FAILED — not writing.")
        sys.exit(1)
    if not WRITE:
        print("\nDRY RUN (no files written). Re-run with --write to regenerate the JSON files.")
        return

    # ---------------- write ----------------
    (HERE / "data-students.json").write_text(
        json.dumps(new_students, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (HERE / "data-payments.json").write_text(
        json.dumps(new_payments, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (HERE / "data-attendance.json").write_text(
        json.dumps(new_attendance, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (HERE / "data-overrides.json").write_text(
        json.dumps(new_overrides, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    master = load_old("data-master.json")
    master["source"] = "live app.db"
    master["readAt"] = "2026-12-04"
    master["readMethod"] = ("read-only copy of the live original SQLite DB (app.db) at "
                            "workspace/ts-spaces/he-thong-quan-ly-trung-tam-dao-tao/app.db. "
                            "Student/enrollment/payment/attendance ids are the LIVE ids "
                            "(students 326-649, enrollments 382-759, payments 338-680, "
                            "attendance 9339-12443).")
    master["expenses"] = [{
        "id": e["id"],
        "month": e["month"],
        "amount": e["amount"],
        # live expenses table has no name column; the label lives in `note`.
        "name": s(e["note"]),
        "note": "",
    } for e in expenses]
    (HERE / "data-master.json").write_text(
        json.dumps(master, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("\nWROTE data-students.json, data-payments.json, data-attendance.json, "
          "data-overrides.json, data-master.json (expenses added).")


if __name__ == "__main__":
    main()
