#!/usr/bin/env python3
"""
Türkiye geneli sollama cebi çıkarıcı.

Geofabrik'in turkey-latest.osm.pbf dosyasını okur, tüm trunk / primary /
secondary yollardaki kısa bölünmüş kesimleri "sollama cebi" adayı olarak çıkarır.

Kurallar:
  - Bitişik tek yönlü parçalar (aynı yönde, keskin dönüş olmadan) tek kesim sayılır.
    Kavşaklar kesimi bölmez; kesim ancak tek yönlü devam bittiğinde biter.
  - 250 m - 3,5 km arası ve iki ucu iki yönlü yola bağlıysa: cep.
  - Şehir / kasaba / mahalle içindeyse cep ama "kapalı" (uyarı vermez).

Kullanım:
    pip install osmium
    python3 cep_turkiye.py turkey-latest.osm.pbf
Çıktı: cepler.json, cepler.geojson
"""
import datetime
import json
import math
import re
import sys
from collections import defaultdict

import osmium

CADDE = re.compile(r"cadde|bulvar|sokak|sokağı|meydan", re.IGNORECASE)
YOL_TURLERI = {"trunk", "primary", "secondary"}
MIN_CEP_M = 250
MAX_CEP_M = 3500
YAKLASMA_M = 2000
SONRAKI_MAX_M = 60000
DEVAM_ACI = 70          # tek yönlü parçalar arası en fazla yön farkı
# yerleşim türü -> bu mesafede cep "kapalı" sayılır (m)
KAPALI_ESIK = {"city": 5000, "town": 1500, "suburb": 600, "quarter": 400, "neighbourhood": 300}
NOT_ESIK = {"village": 400}


# ---------------------------------------------------------------- geometri
def mesafe(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    d = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371000.0 * math.asin(math.sqrt(d))


def yon(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    x = math.sin(lo2 - lo1) * math.cos(la2)
    y = math.cos(la1) * math.sin(la2) - math.sin(la1) * math.cos(la2) * math.cos(lo2 - lo1)
    return (math.degrees(math.atan2(x, y)) + 360) % 360


def aci_farki(a, b):
    d = abs(a - b) % 360
    return 360 - d if d > 180 else d


def uzunluk(n):
    return sum(mesafe(n[i], n[i + 1]) for i in range(len(n) - 1))


def seyrelt(n, min_m=15):
    """Yakın noktaları at (dosya küçülsün), uçları koru."""
    if len(n) <= 2:
        return n
    out = [n[0]]
    for p in n[1:-1]:
        if mesafe(out[-1], p) >= min_m:
            out.append(p)
    out.append(n[-1])
    return out


# ---------------------------------------------------------------- okuma
class Okuyucu(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.yollar = []        # (id, tags, [node_id...])
        self.koord = {}         # node_id -> (lat, lon)
        self.yerlesimler = []   # (ad, tur, (lat, lon))

    def node(self, n):
        p = n.tags.get("place")
        if p in KAPALI_ESIK or p in NOT_ESIK:
            self.yerlesimler.append((n.tags.get("name", "?"), p, (n.location.lat, n.location.lon)))

    def way(self, w):
        hw = w.tags.get("highway")
        if hw not in YOL_TURLERI:
            return
        tags = {k: w.tags.get(k) for k in ("highway", "oneway", "junction", "ref", "lanes", "name")
                if w.tags.get(k) is not None}
        ids = []
        for nd in w.nodes:
            if not nd.location.valid():
                continue
            ids.append(nd.ref)
            if nd.ref not in self.koord:
                self.koord[nd.ref] = (nd.location.lat, nd.location.lon)
        if len(ids) >= 2:
            self.yollar.append((w.id, tags, ids))


# ---------------------------------------------------------------- mekânsal ızgara
class Izgara:
    def __init__(self, hucre=0.05):
        self.h = hucre
        self.d = defaultdict(list)

    def ekle(self, p, nesne):
        self.d[(int(p[0] / self.h), int(p[1] / self.h))].append((p, nesne))

    def yakin(self, p, yaricap_m):
        r = int(yaricap_m / (self.h * 111000)) + 1
        i, j = int(p[0] / self.h), int(p[1] / self.h)
        for a in range(i - r, i + r + 1):
            for b in range(j - r, j + r + 1):
                yield from self.d.get((a, b), ())


# ---------------------------------------------------------------- analiz
def analiz(yollar, koord, yerlesimler):
    tek, cift = [], []
    for wid, tags, d in yollar:
        if tags.get("junction") in ("roundabout", "circular"):
            continue
        y = {"id": f"way/{wid}", "tags": tags, "d": d,
             "ref": tags.get("ref", "").replace(" ", "").replace("-", "")}
        ow = tags.get("oneway", "")
        if ow in ("yes", "true", "1"):
            tek.append(y)
        elif ow == "-1":
            y["d"] = list(reversed(d))
            tek.append(y)
        else:
            cift.append(y)
    print(f"  {len(tek)} tek yönlü, {len(cift)} iki yönlü yol parçası", file=sys.stderr)

    ileri, geri = defaultdict(list), defaultdict(list)
    for y in tek:
        d = y["d"]
        for i in range(len(d) - 1):
            ileri[d[i]].append((d[i + 1], y))
            geri[d[i + 1]].append((d[i], y))
    for y in cift:
        d = y["d"]
        for i in range(len(d) - 1):
            ileri[d[i]].append((d[i + 1], y)); geri[d[i + 1]].append((d[i], y))
            ileri[d[i + 1]].append((d[i], y)); geri[d[i]].append((d[i + 1], y))

    cift_dugum = set()
    for y in cift:
        cift_dugum.update(y["d"])

    def ilk_yon(y): return yon(koord[y["d"][0]], koord[y["d"][1]])
    def son_yon(y): return yon(koord[y["d"][-2]], koord[y["d"][-1]])

    cikan = defaultdict(list)
    for y in tek:
        cikan[y["d"][0]].append(y)

    def devam(y, kullanildi=None):
        """y'nin ucundan aynı yönde devam eden tek yönlü parça (yoksa None)."""
        h = son_yon(y)
        aday = [(aci_farki(h, ilk_yon(z)) + (0 if z["ref"] == y["ref"] else 25), z)
                for z in cikan[y["d"][-1]] if z is not y and (kullanildi is None or z["id"] not in kullanildi)]
        aday = [a for a in aday if a[0] <= DEVAM_ACI]
        return min(aday, key=lambda a: a[0])[1] if aday else None

    onculu = set()
    for y in tek:
        z = devam(y)
        if z is not None:
            onculu.add(z["id"])

    # --- zincirler
    kullanildi = set()
    zincirler = []
    for bas in tek:
        if bas["id"] in onculu or bas["id"] in kullanildi:
            continue
        z = [bas]; kullanildi.add(bas["id"])
        while True:
            s = devam(z[-1], kullanildi)
            if s is None:
                break
            z.append(s); kullanildi.add(s["id"])
        d = [z[0]["d"][0]]
        for y in z:
            d.extend(y["d"][1:])
        zincirler.append({"yollar": z, "d": d})
    print(f"  {len(zincirler)} bölünmüş kesim bulundu", file=sys.stderr)

    # --- yerleşim ızgarası
    izg = Izgara()
    for ad, tur, p in yerlesimler:
        izg.ekle(p, (ad, tur))

    def yerlesim_kontrol(noktalar):
        ornek = noktalar[:: max(1, len(noktalar) // 10)] + [noktalar[-1]]
        kapali, notlar = None, []
        for p in ornek:
            for (q, (ad, tur)) in izg.yakin(p, 5000):
                dm = mesafe(p, q)
                if tur in KAPALI_ESIK and dm <= KAPALI_ESIK[tur]:
                    if kapali is None:
                        kapali = f"{ad} yerleşim içi"
                elif tur in NOT_ESIK and dm <= NOT_ESIK[tur] and f"{ad} köyü yakını" not in notlar:
                    notlar.append(f"{ad} köyü yakını")
        return kapali, notlar[:2]

    # --- cepler
    cepler, uzun_sayisi = [], 0
    for z in zincirler:
        d = z["d"]
        if d[0] not in cift_dugum or d[-1] not in cift_dugum:
            continue
        L = uzunluk([koord[k] for k in d])
        if L > MAX_CEP_M:
            uzun_sayisi += 1
            continue
        if L < MIN_CEP_M:
            continue
        noktalar = [koord[k] for k in d]
        kapali, notlar = yerlesim_kontrol(noktalar)
        refs = [y["tags"].get("ref", "") for y in z["yollar"] if y["tags"].get("ref")]
        adlar = [y["tags"].get("name", "") for y in z["yollar"] if y["tags"].get("name")]
        if kapali is None and not refs and any(CADDE.search(a) for a in adlar):
            kapali = "şehir içi cadde"
        seritler = sorted({y["tags"]["lanes"] for y in z["yollar"] if "lanes" in y["tags"]})
        cepler.append({
            "z": z, "noktalar": noktalar, "uzunluk_m": round(L),
            "yol": refs[0] if refs else (adlar[0] if adlar else z["yollar"][0]["tags"]["highway"]),
            "ref": z["yollar"][0]["ref"],
            "serit": "/".join(seritler), "aktif": kapali is None, "neden": kapali or "",
            "not": ", ".join(notlar), "osm": [y["id"] for y in z["yollar"]],
        })
    print(f"  {len(cepler)} cep adayı, {uzun_sayisi} uzun bölünmüş yol elendi", file=sys.stderr)

    # sıralama ve kimlik
    cepler.sort(key=lambda c: (c["yol"], round(c["noktalar"][0][0], 2), c["noktalar"][0][1]))
    for i, c in enumerate(cepler, 1):
        c["id"] = f"C{i:04d}"

    # karşı yön eşleşmesi
    izc = Izgara(0.01)
    for c in cepler:
        izc.ekle(c["noktalar"][0], c)
    for c in cepler:
        c["karsi_yon"] = None
        for (_, d) in izc.yakin(c["noktalar"][-1], 100):
            if d is not c and mesafe(c["noktalar"][-1], d["noktalar"][0]) < 80 \
                    and mesafe(c["noktalar"][0], d["noktalar"][-1]) < 80:
                c["karsi_yon"] = d["id"]

    # yürüyüş
    def yuru(bas_d, bas_h, ref, maks, geriye, dur=None):
        komsu = geri if geriye else ileri
        yol = [bas_d]; onceki, simdi, h, top = None, bas_d, bas_h, 0.0
        gorulen = {bas_d}
        while top < maks:
            en, puan_en, yon_en = None, 999, 0
            for (k, y) in komsu[simdi]:
                if k == onceki or k in gorulen:
                    continue
                ky = yon(koord[k], koord[simdi]) if geriye else yon(koord[simdi], koord[k])
                puan = aci_farki(h, ky) + (0 if (ref and y["ref"] == ref) else 30)
                if puan < puan_en:
                    en, puan_en, yon_en = k, puan, ky
            if en is None or puan_en > 120:
                return yol, top, None
            top += mesafe(koord[simdi], koord[en])
            onceki, simdi, h = simdi, en, yon_en
            gorulen.add(simdi); yol.append(simdi)
            if dur is not None and simdi in dur:
                return yol, top, simdi
        return yol, top, None

    bas_dugum = {c["z"]["d"][0]: c for c in cepler if c["aktif"]}
    for n, c in enumerate(cepler):
        d = c["z"]["d"]
        h0 = yon(koord[d[0]], koord[d[1]])
        g, _, _ = yuru(d[0], h0, c["ref"], YAKLASMA_M, True)
        c["yaklasma"] = [koord[k] for k in reversed(g)]
        h1 = yon(koord[d[-2]], koord[d[-1]])
        _, m, bul = yuru(d[-1], h1, c["ref"], SONRAKI_MAX_M, False, set(bas_dugum) - {d[0]})
        c["sonraki"] = {"id": bas_dugum[bul]["id"], "mesafe_m": round(m)} if bul else None
        if n % 500 == 0:
            print(f"  yaklaşma/sonraki: {n}/{len(cepler)}", file=sys.stderr)
    return cepler


# ---------------------------------------------------------------- çıktı
def yuv(p):
    return [round(p[0], 5), round(p[1], 5)]


def yer_listesi(yerlesimler):
    """Simülasyonda 'Nereden - Nereye' için şehir ve kasaba adları (şehir öncelikli, tekil)."""
    sec = {}
    for ad, tur, p in sorted(yerlesimler, key=lambda y: y[1] != "city"):
        if tur in ("city", "town") and ad and ad != "?" and ad not in sec:
            sec[ad] = [ad, round(p[0], 4), round(p[1], 4)]
    return sorted(sec.values(), key=lambda y: y[0])


def yaz(cepler, kaynak, yerlesimler=()):
    veri = {
        "surum": 2,
        "olusturma": datetime.date.today().isoformat(),
        "kaynak": f"OpenStreetMap katkıcıları (ODbL) - {kaynak}",
        "cepler": [{
            "id": c["id"], "yol": c["yol"], "uzunluk_m": c["uzunluk_m"], "serit": c["serit"],
            "aktif": c["aktif"], "neden": c["neden"], "not": c["not"],
            "karsi_yon": c["karsi_yon"], "sonraki": c["sonraki"], "osm": c["osm"],
            "geometri": [yuv(p) for p in seyrelt(c["noktalar"], 10)],
            "yaklasma": [yuv(p) for p in seyrelt(c["yaklasma"], 20)],
        } for c in cepler],
        "yerler": yer_listesi(yerlesimler),
    }
    with open("cepler.json", "w", encoding="utf-8") as f:
        json.dump(veri, f, ensure_ascii=False, separators=(",", ":"))
    fc = {"type": "FeatureCollection", "features": [{
        "type": "Feature",
        "properties": {"id": c["id"], "yol": c["yol"], "uzunluk_m": c["uzunluk_m"], "aktif": c["aktif"],
                       "neden": c["neden"], "not": c["not"],
                       "stroke": "#d62728" if c["aktif"] else "#888888", "stroke-width": 5},
        "geometry": {"type": "LineString", "coordinates": [[p[1], p[0]] for p in c["noktalar"]]},
    } for c in cepler]}
    with open("cepler.geojson", "w", encoding="utf-8") as f:
        json.dump(fc, f, ensure_ascii=False, separators=(",", ":"))


def main():
    if len(sys.argv) < 2:
        sys.exit("Kullanım: python3 cep_turkiye.py turkey-latest.osm.pbf")
    print("OSM dosyası okunuyor (birkaç dakika)...", file=sys.stderr)
    o = Okuyucu()
    o.apply_file(sys.argv[1], locations=True, idx="flex_mem")
    print(f"  {len(o.yollar)} yol parçası, {len(o.yerlesimler)} yerleşim", file=sys.stderr)
    cepler = analiz(o.yollar, o.koord, o.yerlesimler)
    yaz(cepler, f"Geofabrik {datetime.date.today().isoformat()}", o.yerlesimler)
    aktif = sum(c["aktif"] for c in cepler)
    print(f"\n{len(cepler)} cep adayı, {aktif} tanesi uyarı verecek.")
    print("Yazıldı: cepler.json, cepler.geojson")


if __name__ == "__main__":
    main()
