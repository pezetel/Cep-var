// Cep uyarı motoru: konum akışını alır, ekranda ne gösterileceğini ve ne söyleneceğini üretir.
// Web sürümündeki (sablon.html) mantığın aynısı; dış bağımlılığı yoktur, testte doğrudan çalışır.

export const ESLESME_M = 35;
export const YON_TOLERANS = 60;
export const YAKLASMA_DUYURU_M = 1000;
export const BITIYOR_M = 200;
export const SIFIRLA_M = 4500;

export type Nokta = [number, number]; // [enlem, boylam]

export interface HamCep {
  id: string;
  yol: string;
  uzunluk_m: number;
  aktif: boolean;
  neden?: string;
  not?: string;
  sonraki?: { id: string; mesafe_m: number } | null;
  geometri: Nokta[];
  yaklasma?: Nokta[];
}

export interface CepVerisi {
  olusturma?: string;
  kaynak?: string;
  cepler: HamCep[];
  yerler?: [string, number, number][];
}

interface Hat {
  xy: [number, number][];
  kum: number[];
  yonler: number[];
  k: number;
  uzunluk: number;
}

interface CepDurum {
  yaklasmaDuyuru: boolean;
  basladi: boolean;
  bitiyor: boolean;
  icindeydi: boolean;
  disariSay: number;
  sonBoy: number;
  bitti: boolean;
}

export interface Cep extends HamCep {
  g: Hat;
  y: Hat | null;
  bas: Nokta;
  son: Nokta;
  durum: CepDurum;
}

export type Faz = 'bos' | 'yaklasma' | 'icinde';
export interface Ekran {
  faz: Faz;
  etiket: string;
  buyuk: string;
  alt: string;
}
export interface Sonuc {
  ekran: Ekran;
  duyurular: string[];
}

const R = 6371000;
const RAD = Math.PI / 180;

export function mesafe(a: Nokta, b: Nokta): number {
  const d1 = (b[0] - a[0]) * RAD;
  const d2 = (b[1] - a[1]) * RAD;
  const h = Math.sin(d1 / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(d2 / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function yonHesap(a: Nokta, b: Nokta): number {
  const y = Math.sin((b[1] - a[1]) * RAD) * Math.cos(b[0] * RAD);
  const x =
    Math.cos(a[0] * RAD) * Math.sin(b[0] * RAD) -
    Math.sin(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.cos((b[1] - a[1]) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

export function aciFarki(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function hazirla(noktalar: Nokta[], lat0: number): Hat {
  const k = Math.cos(lat0 * RAD);
  const xy = noktalar.map((p): [number, number] => [p[1] * RAD * R * k, p[0] * RAD * R]);
  const kum = [0];
  const yonler: number[] = [];
  for (let i = 1; i < xy.length; i++) {
    const dx = xy[i][0] - xy[i - 1][0];
    const dy = xy[i][1] - xy[i - 1][1];
    kum.push(kum[i - 1] + Math.hypot(dx, dy));
    yonler.push((Math.atan2(dx, dy) / RAD + 360) % 360);
  }
  return { xy, kum, yonler, k, uzunluk: kum[kum.length - 1] };
}

function izdus(p: Nokta, c: Hat): { d: number; boy: number; yon: number } {
  const x = p[1] * RAD * R * c.k;
  const y = p[0] * RAD * R;
  let en = { d: Infinity, boy: 0, yon: 0 };
  for (let i = 1; i < c.xy.length; i++) {
    const a = c.xy[i - 1];
    const b = c.xy[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L2 = dx * dx + dy * dy || 1e-9;
    let t = ((x - a[0]) * dx + (y - a[1]) * dy) / L2;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy));
    if (d < en.d) en = { d, boy: c.kum[i - 1] + t * Math.sqrt(L2), yon: c.yonler[i - 1] };
  }
  return en;
}

/** Sesli okunacak mesafe: "600 metre", "1,2 kilometre". */
export function mesafeMetni(m: number): string {
  if (m < 950) return `${Math.max(100, Math.round(m / 100) * 100)} metre`;
  return `${(Math.round(m / 100) / 10).toString().replace('.', ',')} kilometre`;
}

/** Ekranda gösterilecek kısa mesafe: "580 m", "1,2 km". */
export function kisaMesafe(m: number): string {
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toFixed(1).replace('.', ',')} km`;
}

function yeniDurum(): CepDurum {
  return { yaklasmaDuyuru: false, basladi: false, bitiyor: false, icindeydi: false, disariSay: 0, sonBoy: 0, bitti: false };
}

export function cepleriHazirla(veri: CepVerisi): Cep[] {
  return veri.cepler
    .filter((c) => c.geometri && c.geometri.length > 1)
    .map((c) => {
      const lat0 = c.geometri[0][0];
      const yak = c.yaklasma && c.yaklasma.length > 1 ? c.yaklasma : null;
      return {
        ...c,
        g: hazirla(c.geometri, lat0),
        y: yak ? hazirla(yak, lat0) : null,
        bas: c.geometri[0],
        son: c.geometri[c.geometri.length - 1],
        durum: yeniDurum(),
      };
    });
}

export const BOS_EKRAN: Ekran = {
  faz: 'bos',
  etiket: 'Sıradaki sollama cebi',
  buyuk: '–',
  alt: "Başlat'a bas, telefonu tutucuya koy.",
};

export class Motor {
  cepler: Cep[];
  cepById: Record<string, Cep>;
  kapalilar = false;
  sonYon: number | null = null;
  private onceki: Nokta | null = null;
  private sonrakiTakip: { id: string; kalan: number } | null = null;

  constructor(cepler: Cep[]) {
    this.cepler = cepler;
    this.cepById = Object.fromEntries(cepler.map((c) => [c.id, c]));
  }

  sifirla(): void {
    for (const c of this.cepler) c.durum = yeniDurum();
    this.onceki = null;
    this.sonYon = null;
    this.sonrakiTakip = null;
  }

  /** Bir konum ölçümünü işler. hizMs m/s; yonGps derece ya da null. */
  konum(lat: number, lon: number, hizMs: number | null, yonGps: number | null): Sonuc {
    const duyurular: string[] = [];
    const soyle = (m: string) => duyurular.push(m);
    const p: Nokta = [lat, lon];
    let hareket = this.onceki ? mesafe(this.onceki, p) : 0;
    if (yonGps != null && yonGps >= 0 && !Number.isNaN(yonGps) && (hizMs ?? 0) > 2) this.sonYon = yonGps;
    else if (this.onceki && hareket > 8) this.sonYon = yonHesap(this.onceki, p);
    if (!this.onceki || hareket > 8) this.onceki = p;
    else hareket = 0;
    if (this.sonrakiTakip && hareket) this.sonrakiTakip.kalan -= hareket;

    const kaba = (SIFIRLA_M / 111000) * 1.6; // derece cinsinden hızlı ön eleme
    const yonUygun = (yon: number) => this.sonYon != null && aciFarki(this.sonYon, yon) <= YON_TOLERANS;
    let gosterim: Ekran | null = null;

    for (const c of this.cepler) {
      if (!c.aktif && !this.kapalilar) continue;
      const st = c.durum;
      if (Math.abs(c.bas[0] - lat) > kaba || Math.abs(c.bas[1] - lon) > kaba * 1.3) {
        if (st.basladi || st.yaklasmaDuyuru || st.icindeydi) c.durum = yeniDurum();
        continue;
      }
      const uzak = Math.min(mesafe(p, c.bas), mesafe(p, c.son));
      if (uzak > SIFIRLA_M) {
        if (st.basladi || st.yaklasmaDuyuru) c.durum = yeniDurum();
        continue;
      }

      const ic = izdus(p, c.g);
      if (ic.d <= ESLESME_M && yonUygun(ic.yon)) {
        st.icindeydi = true;
        st.disariSay = 0;
        st.sonBoy = ic.boy;
        const kalan = c.g.uzunluk - ic.boy;
        if (!st.basladi) {
          st.basladi = true;
          st.yaklasmaDuyuru = true;
          soyle(`Sollama cebi başladı. ${mesafeMetni(kalan)}.`);
        }
        if (kalan <= BITIYOR_M && !st.bitiyor && c.g.uzunluk >= 450) {
          st.bitiyor = true;
          soyle('Cep bitiyor.');
        }
        gosterim = { faz: 'icinde', etiket: `Cep içindesin · ${c.yol}`, buyuk: kisaMesafe(kalan), alt: 'cep bitimine' };
        continue;
      }
      if (st.icindeydi && !st.bitti) {
        st.disariSay++;
        if (st.sonBoy >= c.g.uzunluk - 80 || st.disariSay >= 4) {
          st.bitti = true;
          const s = c.sonraki ? this.cepById[c.sonraki.id] : undefined;
          if (c.sonraki && s && (s.aktif || this.kapalilar)) {
            soyle(`Cep bitti. Sonraki cep ${mesafeMetni(c.sonraki.mesafe_m)} sonra.`);
            this.sonrakiTakip = { id: s.id, kalan: c.sonraki.mesafe_m };
          } else {
            soyle('Cep bitti. Bu yönde yakında başka cep yok.');
            this.sonrakiTakip = null;
          }
        }
      }
      if (c.y && !st.basladi) {
        const y = izdus(p, c.y);
        if (y.d <= ESLESME_M && yonUygun(y.yon)) {
          const kalan = c.y.uzunluk - y.boy;
          if (!st.yaklasmaDuyuru && kalan <= YAKLASMA_DUYURU_M && kalan >= 60) {
            st.yaklasmaDuyuru = true;
            soyle(`${mesafeMetni(kalan)} sonra sollama cebi. Uzunluğu ${mesafeMetni(c.uzunluk_m)}.`);
          }
          if (!gosterim || gosterim.faz !== 'icinde')
            gosterim = {
              faz: 'yaklasma',
              etiket: `Cep yaklaşıyor · ${c.yol}`,
              buyuk: kisaMesafe(kalan),
              alt: `uzunluğu ${kisaMesafe(c.uzunluk_m)}`,
            };
        }
      }
    }
    if (!gosterim && this.sonrakiTakip) {
      if (this.sonrakiTakip.kalan < -500) this.sonrakiTakip = null;
      else
        gosterim = {
          faz: 'bos',
          etiket: 'Sıradaki sollama cebi',
          buyuk: `~${kisaMesafe(Math.max(0, this.sonrakiTakip.kalan))}`,
          alt: 'yol boyunca tahmini',
        };
    }
    return {
      ekran: gosterim ?? {
        faz: 'bos',
        etiket: 'Sıradaki sollama cebi',
        buyuk: '–',
        alt: this.cepler.length ? 'Bilinen bir cebin 2 km yakınında değilsin.' : 'Cep listesi yüklenemedi.',
      },
      duyurular,
    };
  }
}

// ---------------------------------------------------------------- simülasyon yardımcıları

/** Cebin 2 km öncesinden başlayıp cebin 400 m ötesine uzanan sürüş hattı. */
export function simRotasi(c: HamCep): Nokta[] {
  const nok: Nokta[] = (c.yaklasma && c.yaklasma.length > 1 ? c.yaklasma.slice(0, -1) : []).concat(c.geometri);
  const a = nok[nok.length - 2];
  const b = nok[nok.length - 1];
  const d = mesafe(a, b) || 1;
  nok.push([b[0] + ((b[0] - a[0]) * 400) / d, b[1] + ((b[1] - a[1]) * 400) / d]);
  return nok;
}

export function noktaBoyunca(nok: Nokta[], s: number): Nokta | null {
  for (let i = 1; i < nok.length; i++) {
    const L = mesafe(nok[i - 1], nok[i]);
    if (s <= L) {
      const t = s / L;
      return [nok[i - 1][0] + (nok[i][0] - nok[i - 1][0]) * t, nok[i - 1][1] + (nok[i][1] - nok[i - 1][1]) * t];
    }
    s -= L;
  }
  return null;
}

export const sadeAd = (t: string) =>
  t
    .toLocaleLowerCase('tr-TR')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/[âà]/g, 'a')
    .replace(/[îì]/g, 'i')
    .replace(/[ûù]/g, 'u')
    .trim();

export function yerBul(yerler: [string, number, number][], metin: string) {
  const a = sadeAd(metin);
  if (!a) return null;
  return yerler.find((y) => sadeAd(y[0]) === a) ?? yerler.find((y) => sadeAd(y[0]).startsWith(a)) ?? null;
}

export function yerOner(yerler: [string, number, number][], metin: string, adet = 5): string[] {
  const a = sadeAd(metin);
  if (a.length < 2) return [];
  const bas = yerler.filter((y) => sadeAd(y[0]).startsWith(a));
  return bas.slice(0, adet).map((y) => y[0]);
}

/** İki yer arasındaki, A→B yönünde giden cepler; A'dan uzaklığa göre sıralı. */
export function guzergahCepleri(cepler: Cep[], A: [string, number, number], B: [string, number, number], kapalilar: boolean) {
  const pa: Nokta = [A[1], A[2]];
  const pb: Nokta = [B[1], B[2]];
  const ab = mesafe(pa, pb);
  const liste: { cep: Cep; km: number }[] = [];
  if (ab < 5000) return { ab, liste };
  for (const c of cepler) {
    if (!c.aktif && !kapalilar) continue;
    const da = mesafe(pa, c.bas);
    const db = mesafe(c.bas, pb);
    if (da + db > ab * 1.2 + 5000) continue;
    const ileri = mesafe(pa, c.son) - da + (db - mesafe(c.son, pb));
    if (ileri <= 0) continue;
    liste.push({ cep: c, km: da / 1000 });
  }
  liste.sort((x, y) => x.km - y.km);
  return { ab, liste };
}
