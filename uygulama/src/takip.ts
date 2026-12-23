// Konum takibi: GPS (arka planda da) ya da simülasyon, motoru besler; ekranı ve sesi günceller.
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

import { BOS_EKRAN, Motor, noktaBoyunca, simRotasi, type Cep, type Ekran } from './motor';
import { sesHazirla, soyle } from './ses';

export const GOREV = 'cep-uyari-konum';

export type Mod = 'kapali' | 'gps' | 'gps-on' | 'sim';
export interface Durum {
  mod: Mod;
  ekran: Ekran;
  hiz: number | null;
  dogruluk: number | null;
  yon: number | null;
  kayit: { saat: string; metin: string }[];
}

let durum: Durum = { mod: 'kapali', ekran: BOS_EKRAN, hiz: null, dogruluk: null, yon: null, kayit: [] };
const dinleyiciler = new Set<(d: Durum) => void>();
let motor: Motor | null = null;
let onPlanAbonelik: Location.LocationSubscription | null = null;
let simZamanlayici: ReturnType<typeof setInterval> | null = null;
let ekranKilidi = false;

export const durumAl = () => durum;
export function abone(f: (d: Durum) => void): () => void {
  dinleyiciler.add(f);
  return () => {
    dinleyiciler.delete(f);
  };
}
function guncelle(p: Partial<Durum>) {
  durum = { ...durum, ...p };
  dinleyiciler.forEach((f) => f(durum));
}

export function kaydet(metin: string) {
  const saat = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  guncelle({ kayit: [{ saat, metin }, ...durum.kayit].slice(0, 15) });
}

export function motoruKur(m: Motor) {
  motor = m;
}
export const motorAl = () => motor;

function duyur(metin: string) {
  kaydet(metin);
  soyle(metin);
}

function konumIsle(lat: number, lon: number, hiz: number | null, yon: number | null, dogruluk: number | null) {
  if (!motor) return;
  const s = motor.konum(lat, lon, hiz, yon);
  s.duyurular.forEach(duyur);
  guncelle({ ekran: s.ekran, hiz, dogruluk, yon: motor.sonYon });
}

// Arka plan görevi modül seviyesinde tanımlanmalı (uygulama açılırken kayıtlı olsun).
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(GOREV, async ({ data, error }) => {
  if (error || !data) return;
  for (const l of data.locations ?? []) {
    const c = l.coords;
    konumIsle(c.latitude, c.longitude, c.speed, c.heading, c.accuracy);
  }
});

/** GPS takibini başlatır. Hata ya da uyarı metni döndürür (yoksa null). */
export async function gpsBaslat(): Promise<string | null> {
  await simDurdur();
  await sesHazirla();
  const on = await Location.requestForegroundPermissionsAsync();
  if (on.status !== 'granted') return 'Konum izni verilmedi. Ayarlar → Cep Uyarı → Konum bölümünden izin ver.';
  motor?.sifirla();
  let arka = false;
  try {
    arka = (await Location.requestBackgroundPermissionsAsync()).status === 'granted';
  } catch {
    arka = false;
  }
  if (arka) {
    await Location.startLocationUpdatesAsync(GOREV, {
      accuracy: Location.Accuracy.BestForNavigation,
      distanceInterval: 5,
      timeInterval: 1000,
      activityType: Location.ActivityType.AutomotiveNavigation,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'Cep Uyarı açık',
        notificationBody: 'Sollama ceplerini sesli haber veriyor.',
        killServiceOnDestroy: true,
      },
    });
    guncelle({ mod: 'gps', ekran: { ...BOS_EKRAN, alt: 'Konum bekleniyor…' } });
    duyur('Cep uyarısı açık.');
    return null;
  }
  // "Her zaman" izni yoksa: yalnızca uygulama açıkken çalışır, ekranı açık tut
  await activateKeepAwakeAsync('cep-uyari');
  ekranKilidi = true;
  onPlanAbonelik = await Location.watchPositionAsync(
    { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 5, timeInterval: 1000 },
    (l) => konumIsle(l.coords.latitude, l.coords.longitude, l.coords.speed, l.coords.heading, l.coords.accuracy),
  );
  guncelle({ mod: 'gps-on', ekran: { ...BOS_EKRAN, alt: 'Konum bekleniyor…' } });
  duyur('Cep uyarısı açık.');
  return 'Arka plan konum izni yok: uyarılar yalnızca uygulama ekranda açıkken gelir. Ayarlar → Cep Uyarı → Konum → "Her Zaman" seçersen ekran kapalıyken de çalışır.';
}

export async function gpsDurdur(): Promise<void> {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(GOREV)) await Location.stopLocationUpdatesAsync(GOREV);
  } catch {
    // zaten durmuş
  }
  onPlanAbonelik?.remove();
  onPlanAbonelik = null;
  if (ekranKilidi) {
    ekranKilidi = false;
    void deactivateKeepAwake('cep-uyari');
  }
  if (durum.mod === 'gps' || durum.mod === 'gps-on')
    guncelle({ mod: 'kapali', ekran: { ...BOS_EKRAN, alt: 'Durduruldu.' }, hiz: null, dogruluk: null, yon: null });
}

/** Seçilen cebin 2 km öncesinden 80 km/sa (ya da 4 kat hızlı) sahte sürüş. */
export async function simBaslat(cep: Cep, hizli: boolean): Promise<void> {
  await gpsDurdur();
  await simDurdur();
  await sesHazirla();
  if (!motor) return;
  motor.sifirla();
  const nok = simRotasi(cep);
  const hiz = 80 / 3.6;
  let s = 0;
  guncelle({ mod: 'sim' });
  kaydet(`Simülasyon: ${cep.yol}, ${cep.uzunluk_m} m${cep.not ? ' · ' + cep.not : ''}`);
  simZamanlayici = setInterval(
    () => {
      const p = noktaBoyunca(nok, s);
      if (!p) {
        void simDurdur();
        kaydet('Simülasyon bitti.');
        return;
      }
      konumIsle(p[0], p[1], hiz, null, 5);
      s += hiz;
    },
    hizli ? 250 : 1000,
  );
}

export async function simDurdur(): Promise<void> {
  if (simZamanlayici) clearInterval(simZamanlayici);
  simZamanlayici = null;
  if (durum.mod === 'sim') guncelle({ mod: 'kapali' });
}

/** Uygulama yeniden açıldığında arka plan takibi hâlâ sürüyorsa durumu ona göre ayarla. */
export async function durumuEsitle(): Promise<void> {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(GOREV)) guncelle({ mod: 'gps' });
  } catch {
    // görev yok
  }
}
