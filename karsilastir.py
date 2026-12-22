#!/usr/bin/env python3
"""Türkiye geneli sonucu ile Antalya–Konya referans listesini karşılaştırır."""
import json
import math
import sys


def mesafe(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    d = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(d))


ref = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "referans_antalya_konya.json"))["cepler"]
yeni = json.load(open(sys.argv[2] if len(sys.argv) > 2 else "cepler.json"))["cepler"]

print(f"{'Eski':5} {'Yol':5} {'Eski m':>6} | {'Yeni':6} {'Yeni m':>6} {'Fark':>6} {'Kayma':>6}  Durum")
print("-" * 78)
bulunan, eslesen_yeni = 0, set()
for (rid, yol, L, lat, lon, aktif, yer) in ref:
    en, d_en = None, 1e9
    for c in yeni:
        d = mesafe((lat, lon), c["geometri"][0])
        if d < d_en:
            en, d_en = c, d
    if en and d_en <= 150:
        bulunan += 1
        eslesen_yeni.add(en["id"])
        durum = "aynı"
        if abs(en["uzunluk_m"] - L) > 50:
            durum = "uzunluk farklı"
        if en["aktif"] != aktif:
            durum += f" / aktiflik farklı ({'açık' if en['aktif'] else 'kapalı: ' + en['neden']})"
        print(f"{rid:5} {yol:5} {L:>6} | {en['id']:6} {en['uzunluk_m']:>6} {en['uzunluk_m'] - L:>+6} {d_en:>5.0f}m  {durum}")
    else:
        print(f"{rid:5} {yol:5} {L:>6} | {'-':6} {'':>6} {'':>6} {'':>6}  BULUNAMADI")

# aynı bölgede yeni çıkan fazladan cepler (D695/D687/D696 koridoru)
kutu = (36.75, 30.9, 37.95, 32.6)
ekstra = [c for c in yeni if c["id"] not in eslesen_yeni
          and kutu[0] <= c["geometri"][0][0] <= kutu[2] and kutu[1] <= c["geometri"][0][1] <= kutu[3]
          and any(r in c["yol"].replace(" ", "").replace("-", "") for r in ("D695", "D687", "D696"))]
print("-" * 78)
print(f"Referanstaki {len(ref)} cebin {bulunan} tanesi Türkiye geneli sonuçta da var.")
print(f"Aynı yollarda (D695/D687/D696) yeni sonuçta fazladan {len(ekstra)} cep var:")
for c in ekstra:
    p = c["geometri"][0]
    print(f"  {c['id']} {c['yol']} {c['uzunluk_m']} m  {p[0]:.5f},{p[1]:.5f}  "
          f"{'açık' if c['aktif'] else 'kapalı: ' + c['neden']} {c['not']}")
