#!/usr/bin/env python3
"""Build data-payments.json: 341 real payments for the migrate project.
Source: rebuild/backup-2026-11-24/payments.json (322 rows) + update-plan-2026-11-25.md
Cross-checks: rebuild/s13_data.json (Data tab 2026-12-01), rebuild/s12_list.json (list tab),
rebuild/kiem-tra-he-thong-2026-12-02.md (live verification 02/12).

ID NOTE: the backup export uses its own id space (1..336). The live website ids
(347, 393, 402, 490, 626, 627, 660-680) differ. Where a live<->backup mapping is
verified by content (name+class+date+amount), the LIVE id is used as origId:
  347 <-> backup 10  (Chau Anh Khoi V9(2) 26/04 3tr->900k)
  402 <-> backup 336 (Chau Anh Khoi V9(1) 04/07 2.1tr transfer)
  393 <-> backup 287 (Hoang Mac Nguyen AV9C 23/10 1.5tr, reattributed, see below)
  626 <-> backup 300 (Tong An Nhien 01/11 1.8tr TM)
  490 <-> backup 215 (Manh Huy AV9B, deleted); 627 <-> backup 163 (Tong An Nhien 5.7tr, deleted)
All other rows keep their backup id as origId; their live ids are NOT in any
source file given, so they are NOT invented.

REATTRIBUTION (5 rows): backup lists 5 payments as Do Hoang Chieu Anh / AV9B
(ids 84, 146, 205, 287, 299; 16/06, 22/07, 26/08, 23/10, 30/10; all 1.5tr).
Both Sheet tabs say otherwise: Data has ZERO rows for Chieu Anh and FIVE rows
for Hoang Mac Nguyen / AV9C on the same dates/amounts (16/06, 22/07, 26/08,
30/09-nominal/23/10-actual, 30/10; all CK); the list tab row for Chieu Anh is
entirely blank (no start date, no money) while Hoang Mac Nguyen's AV9C row has
all five month entries incl. T9 23/10 'Dong tre' 1.5tr. The live roster
(live_roster_2026_11_25.json) has Hoang Mac Nguyen in AV9C (enrollment 410).
So all five rows are reattributed to Hoang Mac Nguyen (HS-0125) / Anh van 9
chuyen C. Live ids for 84/146/205/299 are unknown -> backup ids kept.

'DONG TRE' RESOLUTION (17 rows): the website recorded 17 payments with method
'Dong tre'. Their real method is proven by BOTH Data (Hinh thuc) and the list
tab HT-tr cells (revised 18/11 rule: HT-tr records the real form), which agree
in every case:
  -> Chuyen khoan: 268, 265, 175, 136, 132 (3tr each) + 393 (1.5tr, step 5)
  -> Tien mat: 271, 240, 235, 231, 194, 168, 162, 158, 157, 156, 155
EXTRA FIX (required by the money milestones): backup 195 Pham Ngoc Quang Minh
Toan 12 24/08 3tr was recorded 'Chuyen khoan' but Data says 24/08 'Tien mat'
AND the list tab T9 HT-tr is 'Tien mat' (2.4tr carried) -> corrected to Tien mat.
Without this fix CK would be 516,950,000 / TM 332,225,000 (off by 3tr each).
"""
import json, os, collections

BASE = os.path.expanduser('~/workspace/hethongcongty/rebuild')
OUTDIR = os.path.expanduser('~/workspace/hethongcongty/web/prisma/data')
OUT = os.path.join(OUTDIR, 'data-payments.json')

pay = json.load(open(f'{BASE}/backup-2026-11-24/payments.json'))['data']
rows = pay['rows']
students = json.load(open(f'{BASE}/backup-2026-11-24/students.json'))['data']['students']
by_id = {s['id']: s for s in students}
by_name = {}
for s in students:
    by_name.setdefault(s['name'], []).append(s)

CLASSES_18 = {c['name'] for c in pay['classes']}
assert len(CLASSES_18) == 18, CLASSES_18
# backup className values use full names; plan short names map here
CLASS_MAP = {'AV9C': 'Anh văn 9 chuyên C', 'AV9B': 'Anh văn 9 chuyên B',
             'AV9A': 'Anh văn 9 chuyên A', 'AV8C': 'Anh văn 8 chuyên'}

def code_for(student_id):
    return by_id[student_id]['code']

def code_by_name(name):
    m = by_name.get(name)
    assert m and len(m) == 1, f'name not unique/found: {name} -> {m}'
    return m[0]['code']

# working dict: key = backup id (int) for originals; value = output dict
work = {}
for r in rows:
    assert r['studentId'] in by_id, f"studentId {r['studentId']} not in students.json"
    assert r['className'] in CLASSES_18, f"class not in 18: {r['className']}"
    work[r['id']] = {'origId': r['id'], 'studentCode': code_for(r['studentId']),
                     'className': r['className'], 'amount': r['amount'],
                     'date': r['date'], 'method': r['method'], 'note': r.get('note') or ''}
    work[r['id']]['_name'] = r['studentName']  # internal, stripped before write

def check(tag, expect_n, expect_total):
    n = len(work)
    tot = sum(v['amount'] for v in work.values())
    print(f'{tag}: {n} rows / {tot:,}d')
    assert n == expect_n, f'{tag}: count {n} != {expect_n}'
    assert tot == expect_total, f'{tag}: total {tot} != {expect_total}'

check('START backup', 322, 838300000)

# ---- Step 1: +16 payments ids 660-675 (plan 25/11, all Tien mat, note empty) ----
NEW16 = [
    (660, 'Trần Thế Vinh', 'Toán 9', 3000000, '2026-11-19'),
    (661, 'Lê Nguyễn Hà My', 'Anh văn 12', 600000, '2026-11-19'),
    (662, 'Trần Lê Yến Nhi', 'Anh văn 12', 600000, '2026-11-20'),
    (663, 'Trần Mẫn Nhi', 'AV9C', 1125000, '2026-11-20'),
    (664, 'Nguyễn Ngọc Anh', 'Anh văn 9', 300000, '2026-11-20'),
    (665, 'Nguyễn Minh Vũ', 'Anh văn 9', 300000, '2026-11-20'),
    (666, 'Tống Anh Quân', 'AV9C', 1500000, '2026-11-20'),
    (667, 'Nguyễn Ngọc Diệp', 'AV9C', 1125000, '2026-11-20'),
    (668, 'Đặng Thái Bảo Khanh', 'Anh văn 12', 600000, '2026-11-20'),
    (669, 'Võ Ngọc Huy', 'Anh văn 12', 600000, '2026-11-20'),
    (670, 'Trần Phong Gia Nhi', 'AV9C', 1500000, '2026-11-20'),
    (671, 'Dương Đỗ Mỹ Linh', 'AV9C', 1125000, '2026-11-22'),
    (672, 'Nguyễn Ngọc Khánh Linh', 'Anh văn 12', 600000, '2026-11-23'),
    (673, 'Võ Thu Trang', 'AV9C', 1125000, '2026-11-23'),
    (674, 'Lê Huỳnh Bảo Châu', 'AV9C', 1125000, '2026-11-23'),
    (675, 'Võ Ngọc Thủy Tiên', 'AV9C', 750000, '2026-11-25'),
]
for oid, name, cls, amt, dt in NEW16:
    assert oid not in work
    work[oid] = {'origId': oid, 'studentCode': code_by_name(name),
                 'className': CLASS_MAP.get(cls, cls), 'amount': amt,
                 'date': dt, 'method': 'Tiền mặt', 'note': '', '_name': name}
check('STEP 1 +16', 338, 854275000)

# ---- Step 2: delete id 490 = backup 215 (Manh Huy AV9B 28/08 3tr CK) ----
r = work[215]
assert (r['_name'], r['className'], r['amount'], r['date'], r['method']) == \
    ('Nguyễn Mạnh Huy', 'Anh văn 9 chuyên B', 3000000, '2026-08-28', 'Chuyển khoản'), r
del work[215]
check('STEP 2 -490', 337, 851275000)

# ---- Step 3: backup 10 (Chau Anh Khoi V9(2)) 3tr -> 900k; origId -> live 347 ----
r = work[10]
assert (r['_name'], r['className'], r['amount'], r['date'], r['method'], r['note']) == \
    ('Châu Anh Khôi', 'Văn 9 (2)', 3000000, '2026-04-26', 'Chuyển khoản', 'Đóng từ tháng 4'), r
r['amount'] = 900000
r['origId'] = 347
work[347] = work.pop(10)
check('STEP 3 347->900k', 337, 849175000)

# ---- Step 4: +3 Toan 11B ids 676-678, all Tien mat ----
for oid, name, dt in [(676, 'Nguyễn Phạm Anh Thy', '2026-11-19'),
                      (677, 'Trần Thuận Thiên', '2026-11-23'),
                      (678, 'Ngô Huỳnh Khánh Thy', '2026-11-27')]:
    assert oid not in work
    work[oid] = {'origId': oid, 'studentCode': code_by_name(name),
                 'className': 'Toán 11B', 'amount': 3000000,
                 'date': dt, 'method': 'Tiền mặt', 'note': '', '_name': name}
check('STEP 4 +3', 340, 858175000)

# ---- Step 5 + reattribution: backup 287 = Hoang Mac Nguyen AV9C 23/10 1.5tr ----
# The other four sibling rows (84/146/205/299) are reattributed too (same evidence).
for bid in (84, 146, 205, 299):
    r = work[bid]
    assert (r['_name'], r['className'], r['amount'], r['method']) == \
        ('Đỗ Hoàng Chiêu Anh', 'Anh văn 9 chuyên B', 1500000, 'Chuyển khoản'), r
    r['studentCode'] = code_by_name('Hoàng Mạc Nguyên')
    r['className'] = 'Anh văn 9 chuyên C'
    r['_name'] = 'Hoàng Mạc Nguyên'
r = work[287]
assert (r['_name'], r['className'], r['amount'], r['date'], r['method']) == \
    ('Đỗ Hoàng Chiêu Anh', 'Anh văn 9 chuyên B', 1500000, '2026-10-23', 'Đóng trễ'), r
r['studentCode'] = code_by_name('Hoàng Mạc Nguyên')
r['className'] = 'Anh văn 9 chuyên C'
r['method'] = 'Chuyển khoản'
r['note'] = '23/10 mới đóng do PH quên bấm xác nhận chuyển khoản'
r['_name'] = 'Hoàng Mạc Nguyên'
r['origId'] = 393
work[393] = work.pop(287)
check('STEP 5 393->CK (count/total unchanged)', 340, 858175000)

# ---- Step 6: delete backup 163 (Tong An Nhien 5.7tr TM); add 679 + 680 ----
r = work[163]
assert (r['_name'], r['className'], r['amount'], r['date'], r['method']) == \
    ('Tống An Nhiên', 'Toán 6 nâng cao', 5700000, '2026-08-09', 'Tiền mặt'), r
del work[163]
code_tan = code_by_name('Tống An Nhiên')
# 680 note is the Data tab note for that payment ('Được Tống Tuấn Kiệt chuyển 2tr7')
work[679] = {'origId': 679, 'studentCode': code_tan, 'className': 'Toán 6 nâng cao',
             'amount': 3000000, 'date': '2026-08-09', 'method': 'Tiền mặt', 'note': '',
             '_name': 'Tống An Nhiên'}
work[680] = {'origId': 680, 'studentCode': code_tan, 'className': 'Toán 6 nâng cao',
             'amount': 2700000, 'date': '2026-08-12', 'method': 'Chuyển khoản',
             'note': 'Được Tống Tuấn Kiệt chuyển 2tr7', '_name': 'Tống An Nhiên'}
check('STEP 6 -627 +679+680', 341, 858175000)

# ---- Extra (milestone-required): resolve remaining 'Dong tre' + fix row 195 ----
DONG_TRE_CK = {268, 265, 175, 136, 132}   # Data + list HT-tr: Chuyen khoan
DONG_TRE_TM = {271, 240, 235, 231, 194, 168, 162, 158, 157, 156, 155}  # Data + HT-tr: Tien mat
for bid, method in [(b, 'Chuyển khoản') for b in DONG_TRE_CK] + [(b, 'Tiền mặt') for b in DONG_TRE_TM]:
    r = work[bid]
    assert r['method'] == 'Đóng trễ', (bid, r)
    r['method'] = method
assert not any(v['method'] == 'Đóng trễ' for v in work.values()), 'Dong tre left!'
r = work[195]
assert (r['_name'], r['className'], r['amount'], r['date'], r['method']) == \
    ('Phạm Ngọc Quang Minh', 'Toán 12', 3000000, '2026-08-24', 'Chuyển khoản'), r
r['method'] = 'Tiền mặt'  # Data 24/08 TM + list T9 HT-tr TM
# live ids verified by content for two more rows
assert work[336]['_name'] == 'Châu Anh Khôi' and work[336]['amount'] == 2100000
work[336]['origId'] = 402
work[402] = work.pop(336)
assert work[300]['_name'] == 'Tống An Nhiên' and work[300]['amount'] == 1800000
work[300]['origId'] = 626
work[626] = work.pop(300)

# ---- Final verification ----
out = []
for v in sorted(work.values(), key=lambda x: x['origId']):
    assert v['amount'] > 0, v
    assert '2026-04-01' <= v['date'] <= '2026-11-30', v
    assert v['method'] in ('Tiền mặt', 'Chuyển khoản', 'Thầy/Cô'), v
    assert v['className'] in CLASSES_18, v
    assert v['studentCode'] in {s['code'] for s in students}, v
    out.append({k: v[k] for k in ('origId', 'studentCode', 'className', 'amount', 'date', 'method', 'note')})
assert len({o['origId'] for o in out}) == 341, 'duplicate origId!'
tot = sum(o['amount'] for o in out)
by_method = collections.Counter(o['method'] for o in out)
amt_method = {m: sum(o['amount'] for o in out if o['method'] == m) for m in by_method}
print('FINAL:', len(out), 'rows /', f'{tot:,}d')
print('  by method:', dict(by_method))
print('  amounts  :', {m: f'{a:,}d' for m, a in amt_method.items()})
assert len(out) == 341 and tot == 858175000
assert amt_method == {'Chuyển khoản': 513950000, 'Tiền mặt': 335225000, 'Thầy/Cô': 9000000}, amt_method
assert by_method == {'Chuyển khoản': 210, 'Tiền mặt': 128, 'Thầy/Cô': 3}, by_method
# sample checks required by the task
by_oid = {o['origId']: o for o in out}
assert (by_oid[347]['amount'], by_oid[347]['studentCode'], by_oid[347]['className']) == (900000, 'HS-0053', 'Văn 9 (2)')
assert (by_oid[402]['amount'], by_oid[402]['date']) == (2100000, '2026-07-04')
assert (by_oid[679]['amount'], by_oid[679]['method']) == (3000000, 'Tiền mặt')
assert (by_oid[680]['amount'], by_oid[680]['method']) == (2700000, 'Chuyển khoản')
assert by_oid[393]['studentCode'] == 'HS-0125' and by_oid[393]['className'] == 'Anh văn 9 chuyên C'
print('sample checks OK: 347=900k V9(2); 402=2.1tr 04/07; 679=3tr TM; 680=2.7tr CK; 393=HMN AV9C CK')
# duplicate (student,class,date,amount) sanity
dup = [k for k, c in collections.Counter((o['studentCode'], o['className'], o['date'], o['amount']) for o in out).items() if c > 1]
print('duplicate (student,class,date,amount) groups:', dup)
assert not dup

os.makedirs(OUTDIR, exist_ok=True)
with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
    f.write('\n')
print('WROTE', OUT)
