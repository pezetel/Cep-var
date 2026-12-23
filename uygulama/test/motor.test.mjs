// Motor testi: gerçek cep listesinde sahte sürüş yapar, sesli uyarıların sırasını kontrol eder.
// Çalıştırma: npm test  (node --experimental-strip-types --test)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Motor, cepleriHazirla, simRotasi, noktaBoyunca, guzergahCepleri, yerBul } from '../src/motor.ts';

const veri = JSON.parse(readFileSync(new URL('../assets/cepler.json', import.meta.url), 'utf8'));

function sur(motor, cep, hiz = 80 / 3.6) {
  motor.sifirla();
  const nok = simRotasi(cep);
  const duyurular = [];
  for (let s = 0; ; s += hiz) {
    const p = noktaBoyunca(nok, s);
    if (!p) break;
    duyurular.push(...motor.konum(p[0], p[1], hiz, null).duyurular);
  }
  return duyurular;
}

test('veri yüklendi', () => {
  assert.ok(veri.cepler.length > 1000);
  assert.ok(Array.isArray(veri.yerler) && veri.yerler.length > 100);
});

test('Beydiğin cebi (D687, 432 m): yaklaşma → başladı → bitti, sonraki cep', () => {
  const motor = new Motor(cepleriHazirla(veri));
  const cep = motor.cepler.find((c) => c.yol === 'D687' && c.uzunluk_m === 432 && (c.not || '').includes('Beydiğin'));
  assert.ok(cep, 'cep bulunamadı');
  const d = sur(motor, cep);
  assert.equal(d[0], '1 kilometre sonra sollama cebi. Uzunluğu 400 metre.');
  assert.equal(d[1], 'Sollama cebi başladı. 400 metre.');
  assert.match(d[2], /^Cep bitti\. Sonraki cep [\d,]+ kilometre sonra\.$/);
  assert.equal(d.length, 3);
});

test('uzun cepte "Cep bitiyor" uyarısı da gelir', () => {
  const motor = new Motor(cepleriHazirla(veri));
  const cep = motor.cepler.find((c) => c.aktif && c.uzunluk_m > 1500 && c.yaklasma?.length > 5);
  const d = sur(motor, cep);
  assert.ok(d.includes('Cep bitiyor.'), d.join(' | '));
});

test('ters yönde giderken uyarı yok', () => {
  const motor = new Motor(cepleriHazirla(veri));
  const cep = motor.cepler.find((c) => c.yol === 'D687' && c.uzunluk_m === 432);
  const nok = simRotasi(cep).reverse();
  const hiz = 80 / 3.6;
  const d = [];
  // ters yöndeki eşi (karşı yön) hariç, bu cep için uyarı olmamalı: yalnızca bu cebi içeren motor
  const tek = new Motor(cepleriHazirla({ cepler: [veri.cepler.find((c) => c.id === cep.id)] }));
  for (let s = 0; ; s += hiz) { const p = noktaBoyunca(nok, s); if (!p) break; d.push(...tek.konum(p[0], p[1], hiz, null).duyurular); }
  assert.deepEqual(d, []);
});

test('Antalya → Konya güzergâhında cepler A\'dan uzaklığa göre sıralı', () => {
  const cepler = cepleriHazirla(veri);
  const A = yerBul(veri.yerler, 'antalya');
  const B = yerBul(veri.yerler, 'KONYA');
  assert.ok(A && B);
  const { liste } = guzergahCepleri(cepler, A, B, false);
  assert.ok(liste.length > 20);
  for (let i = 1; i < liste.length; i++) assert.ok(liste[i].km >= liste[i - 1].km);
  assert.ok(liste.some((x) => x.cep.yol === 'D687'));
});
