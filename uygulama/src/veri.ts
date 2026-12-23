// Cep listesi: uygulamaya gömülü kopya + internet varsa GitHub sitesinden güncel liste.
import { File, Paths } from 'expo-file-system';

import type { CepVerisi } from './motor';

const GOMULU = require('../assets/cepler.json') as CepVerisi;
const ADRES = 'https://pezetel.github.io/Cep-var/cepler.json';
const dosya = () => new File(Paths.document, 'cepler.json');

const yeniMi = (a: CepVerisi, b: CepVerisi) => (a.olusturma ?? '') > (b.olusturma ?? '');

/** Telefondaki en güncel liste: daha önce indirilmiş olan ya da uygulamaya gömülü olan. */
export function yerelVeri(): CepVerisi {
  try {
    const f = dosya();
    if (f.exists) {
      const j = JSON.parse(f.textSync()) as CepVerisi;
      if (Array.isArray(j.cepler) && yeniMi(j, GOMULU)) return j;
    }
  } catch {
    // bozuk dosya: gömülü listeyle devam
  }
  return GOMULU;
}

/** İnternetten yeni liste varsa indirir, telefona kaydeder ve döndürür; yoksa null. */
export async function veriGuncelle(mevcut: CepVerisi): Promise<CepVerisi | null> {
  try {
    const yanit = await fetch(ADRES, { cache: 'no-store' });
    if (!yanit.ok) return null;
    const metin = await yanit.text();
    const j = JSON.parse(metin) as CepVerisi;
    if (!Array.isArray(j.cepler) || !yeniMi(j, mevcut)) return null;
    const f = dosya();
    if (!f.exists) f.create();
    f.write(metin);
    return j;
  } catch {
    return null;
  }
}
