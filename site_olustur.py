#!/usr/bin/env python3
"""cepler.json'u sablon.html'e gömer, yayinla/index.html üretir."""
import os
import sys

kok = os.path.dirname(os.path.abspath(__file__))
veri_yolu = sys.argv[1] if len(sys.argv) > 1 else os.path.join(kok, "cepler.json")
sablon = open(os.path.join(kok, "sablon.html"), encoding="utf-8").read()
veri = open(veri_yolu, encoding="utf-8").read().replace("</", "<\\/")
assert "/*VERI*/null/*VERI*/" in sablon
os.makedirs(os.path.join(kok, "yayinla"), exist_ok=True)
hedef = os.path.join(kok, "yayinla", "index.html")
with open(hedef, "w", encoding="utf-8") as f:
    f.write(sablon.replace("/*VERI*/null/*VERI*/", veri))
# ana ekran (PWA) dosyaları: manifest, servis çalışanı, simgeler
import shutil
for ad in sorted(os.listdir(os.path.join(kok, "pwa"))):
    shutil.copy(os.path.join(kok, "pwa", ad), os.path.join(kok, "yayinla", ad))
print(f"Yazıldı: {hedef} ({os.path.getsize(hedef) / 1e6:.1f} MB)")
