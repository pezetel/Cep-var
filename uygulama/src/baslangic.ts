// Uygulama açılırken (ekran çizilmeden, arka planda uyandırıldığında da) motoru hazırlar.
import { cepleriHazirla, Motor, type CepVerisi } from './motor';
import { motoruKur } from './takip';
import { veriGuncelle, yerelVeri } from './veri';

export let veri: CepVerisi = yerelVeri();
motoruKur(new Motor(cepleriHazirla(veri)));

/** İnternetten yeni liste gelirse motoru yeniler; yeni listeyi döndürür. */
export async function guncelListe(kapalilar: boolean): Promise<CepVerisi | null> {
  const j = await veriGuncelle(veri);
  if (!j) return null;
  veri = j;
  const m = new Motor(cepleriHazirla(j));
  m.kapalilar = kapalilar;
  motoruKur(m);
  return j;
}
