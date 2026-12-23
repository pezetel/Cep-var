// Cep Uyarı: tek ekran. Üstte büyük mesafe göstergesi, altında Başlat, simülasyon ve ayarlar.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useColorScheme,
  type ScrollViewInstance,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { guncelListe, veri as ilkVeri } from './src/baslangic';
import { guzergahCepleri, yerBul, yerOner, type Cep, type CepVerisi } from './src/motor';
import { ayarSes, sesHazirla, soyle } from './src/ses';
import {
  abone,
  durumAl,
  durumuEsitle,
  gpsBaslat,
  gpsDurdur,
  kaydet,
  motorAl,
  simBaslat,
  simDurdur,
  type Durum,
} from './src/takip';

const ACIK = {
  zemin: '#f3f5f4', panel: '#ffffff', yazi: '#14201c', soluk: '#5d6b66', cizgi: '#d6dedb',
  vurgu: '#0b7a55', vurguYazi: '#ffffff', uyari: '#b85c00', dur: '#a3262a',
};
const KOYU = {
  zemin: '#11181d', panel: '#1a242a', yazi: '#eef3f1', soluk: '#93a39d', cizgi: '#2b3a40',
  vurgu: '#2fc38a', vurguYazi: '#06140e', uyari: '#f2a33a', dur: '#ef6b6f',
};
type Renk = typeof ACIK;

export default function App() {
  return (
    <SafeAreaProvider>
      <Ekran />
    </SafeAreaProvider>
  );
}

function Ekran() {
  const r = useColorScheme() === 'dark' ? KOYU : ACIK;
  const s = useMemo(() => stiller(r), [r]);
  const [d, setD] = useState<Durum>(durumAl());
  const [veri, setVeri] = useState<CepVerisi>(ilkVeri);
  const [kapalilar, setKapalilar] = useState(false);
  const [bip, setBip] = useState(true);
  const [not, setNot] = useState<string | null>(null);
  const kaydir = useRef<ScrollViewInstance>(null);

  useEffect(() => abone(setD), []);
  useEffect(() => {
    void durumuEsitle();
    void guncelListe(false).then((j) => {
      if (j) {
        setVeri(j);
        kaydet(`Cep listesi güncellendi (${j.olusturma}).`);
      }
    });
  }, []);
  useEffect(() => {
    const m = motorAl();
    if (m) m.kapalilar = kapalilar;
  }, [kapalilar, veri]);
  useEffect(() => {
    ayarSes.bip = bip;
  }, [bip]);

  const calisiyor = d.mod === 'gps' || d.mod === 'gps-on';
  const aktifSayi = useMemo(() => veri.cepler.filter((c) => c.aktif).length, [veri]);
  const buyukRenk = d.ekran.faz === 'yaklasma' ? r.uyari : d.ekran.faz === 'icinde' ? r.vurgu : r.yazi;

  async function basDur() {
    setNot(null);
    if (calisiyor) {
      await gpsDurdur();
      return;
    }
    try {
      setNot(await gpsBaslat());
    } catch (e) {
      setNot(`Konum başlatılamadı: ${(e as Error).message}`);
    }
  }

  return (
    <SafeAreaView style={s.kok} edges={['top', 'left', 'right']}>
      <StatusBar style={r === KOYU ? 'light' : 'dark'} />
      <ScrollView ref={kaydir} contentContainerStyle={s.icerik} keyboardShouldPersistTaps="handled">
        <View style={s.baslik}>
          <Text style={s.h1}>CEP UYARI</Text>
          <Text style={s.soluk}>
            {veri.cepler.length.toLocaleString('tr-TR')} cep · {aktifSayi.toLocaleString('tr-TR')} aktif
          </Text>
        </View>

        <View style={s.gosterge} accessibilityLiveRegion="polite">
          <Text style={s.etiket}>{d.ekran.etiket.toLocaleUpperCase('tr-TR')}</Text>
          <Text style={[s.buyuk, { color: buyukRenk }]} adjustsFontSizeToFit numberOfLines={1}>
            {d.ekran.buyuk}
          </Text>
          <Text style={s.alt}>{d.ekran.alt}</Text>
        </View>

        <View style={s.olcumler}>
          <Olcum s={s} ad="Hız" deger={d.hiz != null && d.hiz >= 0 ? `${Math.round(d.hiz * 3.6)} km/sa` : '–'} />
          <Olcum s={s} ad="GPS" deger={d.dogruluk != null ? `±${Math.round(d.dogruluk)} m` : '–'} />
          <Olcum s={s} ad="Yön" deger={d.yon != null ? `${Math.round(d.yon)}°` : '–'} />
        </View>

        <Pressable
          style={[s.ana, calisiyor && { backgroundColor: r.dur }]}
          onPress={basDur}
          accessibilityRole="button">
          <Text style={[s.anaYazi, calisiyor && { color: '#fff' }]}>{calisiyor ? 'DURDUR' : 'BAŞLAT'}</Text>
        </Pressable>
        {not ? (
          <Pressable onPress={() => void Linking.openSettings()}>
            <Text style={[s.not, { color: r.uyari }]}>{not} (Ayarları aç)</Text>
          </Pressable>
        ) : (
          <Text style={s.not}>
            {d.mod === 'gps'
              ? 'Ekranı kapatabilir, navigasyonu açabilirsin; uyarılar sesli gelir.'
              : 'Başlat\'a bas; ekran kapalıyken ve navigasyon açıkken de sesli uyarır.'}
          </Text>
        )}

        <Simulasyon
          s={s}
          r={r}
          veri={veri}
          kapalilar={kapalilar}
          simde={d.mod === 'sim'}
          basladi={() => kaydir.current?.scrollTo({ y: 0, animated: true })}
        />

        <Bolum s={s} baslik="Ayarlar">
          <Satir s={s} metin="Şehir / kasaba içi (kapalı) cepleri de uyar">
            <Switch value={kapalilar} onValueChange={setKapalilar} />
          </Satir>
          <Satir s={s} metin="Konuşmadan önce kısa bip">
            <Switch value={bip} onValueChange={setBip} />
          </Satir>
          <Pressable
            style={s.ikincil}
            onPress={async () => {
              await sesHazirla();
              soyle('1 kilometre sonra sollama cebi. Uzunluğu 600 metre.');
            }}>
            <Text style={s.ikincilYazi}>Sesi dene</Text>
          </Pressable>
          <Text style={s.not}>Cep listesi: {veri.olusturma ?? '?'} · internet olduğunda kendini günceller.</Text>
        </Bolum>

        <Text style={s.etiket}>SON UYARILAR</Text>
        {d.kayit.length === 0 ? (
          <Text style={s.soluk}>Henüz uyarı yok.</Text>
        ) : (
          d.kayit.map((k, i) => (
            <View key={`${k.saat}-${i}`} style={s.kayit}>
              <Text style={s.kayitSaat}>{k.saat}</Text>
              <Text style={s.kayitMetin}>{k.metin}</Text>
            </View>
          ))
        )}

        <Text style={[s.not, { marginTop: 18 }]}>
          Harita verisi © OpenStreetMap katkıcıları (ODbL). Uyarılar yardımcıdır; sollama kararı her zaman sürücünündür.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Simulasyon({
  s, r, veri, kapalilar, simde, basladi,
}: { s: S; r: Renk; veri: CepVerisi; kapalilar: boolean; simde: boolean; basladi: () => void }) {
  const [acik, setAcik] = useState(false);
  const [nereden, setNereden] = useState('Antalya');
  const [nereye, setNereye] = useState('Konya');
  const [odak, setOdak] = useState<'nereden' | 'nereye' | null>(null);
  const [secili, setSecili] = useState<string | null>(null);
  const [hizli, setHizli] = useState(true);
  const yerler = veri.yerler ?? [];

  const sonuc = useMemo(() => {
    const m = motorAl();
    const A = yerBul(yerler, nereden);
    const B = yerBul(yerler, nereye);
    if (!m || !A || !B) return { A, B, liste: [] as { cep: Cep; km: number }[], ab: 0 };
    return { A, B, ...guzergahCepleri(m.cepler, A, B, kapalilar) };
  }, [yerler, nereden, nereye, kapalilar, veri]);

  const oneri = odak ? yerOner(yerler, odak === 'nereden' ? nereden : nereye) : [];
  const secilenCep = sonuc.liste.find((x) => x.cep.id === secili)?.cep ?? sonuc.liste[0]?.cep;

  return (
    <Bolum s={s} baslik="Evde dene (simülasyon)" acik={acik} setAcik={setAcik}>
      <Text style={s.not}>
        Nereden nereye gideceğini yaz; o yöndeki cepler gidiş sırasıyla listelenir. Birini seç, cebin 2 km öncesinden 80 km/sa
        ile geçilir ve uyarıları yolda olduğu gibi duyarsın.
      </Text>
      <View style={s.ikili}>
        <TextInput
          style={s.giris}
          value={nereden}
          onChangeText={setNereden}
          onFocus={() => setOdak('nereden')}
          onBlur={() => setOdak(null)}
          placeholder="Nereden"
          placeholderTextColor={r.soluk}
          autoCorrect={false}
        />
        <TextInput
          style={s.giris}
          value={nereye}
          onChangeText={setNereye}
          onFocus={() => setOdak('nereye')}
          onBlur={() => setOdak(null)}
          placeholder="Nereye"
          placeholderTextColor={r.soluk}
          autoCorrect={false}
        />
      </View>
      {oneri.length > 0 && (
        <View style={s.oneriler}>
          {oneri.map((o) => (
            <Pressable
              key={o}
              style={s.oneri}
              onPress={() => (odak === 'nereden' ? setNereden(o) : setNereye(o))}>
              <Text style={s.oneriYazi}>{o}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Text style={s.not}>
        {!sonuc.A || !sonuc.B
          ? 'Bir şehir ya da ilçe adı yaz.'
          : sonuc.liste.length
            ? `${sonuc.A[0]} → ${sonuc.B[0]} yönünde ${sonuc.liste.length} cep.`
            : `${sonuc.A[0]} → ${sonuc.B[0]} arasında bilinen cep yok.`}
      </Text>
      <ScrollView style={s.liste} nestedScrollEnabled>
        {sonuc.liste.map(({ cep, km }) => {
          const sec = cep.id === secilenCep?.id;
          return (
            <Pressable key={cep.id} onPress={() => setSecili(cep.id)} style={[s.listeSatir, sec && { backgroundColor: r.cizgi }]}>
              <Text style={s.listeYazi}>
                ~{Math.round(km)} km · {cep.yol} · {cep.uzunluk_m} m{cep.aktif ? '' : ' (kapalı)'}
                {cep.not ? ` · ${cep.not}` : ''}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Satir s={s} metin="4 kat hızlı">
        <Switch value={hizli} onValueChange={setHizli} />
      </Satir>
      <Pressable
        style={[s.ikincil, !secilenCep && !simde && { opacity: 0.5 }]}
        disabled={!secilenCep && !simde}
        onPress={() => {
          if (simde) void simDurdur();
          else if (secilenCep) {
            void simBaslat(secilenCep, hizli);
            basladi();
          }
        }}>
        <Text style={s.ikincilYazi}>{simde ? 'Simülasyonu durdur' : 'Sürüşü başlat'}</Text>
      </Pressable>
    </Bolum>
  );
}

function Olcum({ s, ad, deger }: { s: S; ad: string; deger: string }) {
  return (
    <View style={s.olcum}>
      <Text style={s.olcumAd}>{ad.toLocaleUpperCase('tr-TR')}</Text>
      <Text style={s.olcumDeger}>{deger}</Text>
    </View>
  );
}

function Bolum({
  s, baslik, children, acik, setAcik,
}: { s: S; baslik: string; children: React.ReactNode; acik?: boolean; setAcik?: (a: boolean) => void }) {
  const [ic, setIc] = useState(false);
  const a = acik ?? ic;
  const sa = setAcik ?? setIc;
  return (
    <View style={s.bolum}>
      <Pressable onPress={() => sa(!a)} accessibilityRole="button" accessibilityState={{ expanded: a }}>
        <Text style={s.bolumBaslik}>
          {a ? '▾' : '▸'} {baslik}
        </Text>
      </Pressable>
      {a && <View style={s.bolumIc}>{children}</View>}
    </View>
  );
}

function Satir({ s, metin, children }: { s: S; metin: string; children: React.ReactNode }) {
  return (
    <View style={s.satir}>
      <Text style={s.satirYazi}>{metin}</Text>
      {children}
    </View>
  );
}

type S = ReturnType<typeof stiller>;
function stiller(r: Renk) {
  return StyleSheet.create({
    kok: { flex: 1, backgroundColor: r.zemin },
    icerik: { padding: 16, gap: 14, paddingBottom: 40 },
    baslik: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    h1: { fontSize: 22, fontWeight: '800', letterSpacing: 1, color: r.yazi },
    soluk: { fontSize: 13, color: r.soluk },
    gosterge: { backgroundColor: r.panel, borderColor: r.cizgi, borderWidth: 1, borderRadius: 14, padding: 18, gap: 4 },
    etiket: { fontSize: 12, letterSpacing: 1, color: r.soluk },
    buyuk: { fontSize: 84, fontWeight: '800', fontVariant: ['tabular-nums'] },
    alt: { fontSize: 16, color: r.soluk },
    olcumler: { flexDirection: 'row', gap: 8 },
    olcum: { flex: 1, backgroundColor: r.panel, borderColor: r.cizgi, borderWidth: 1, borderRadius: 10, padding: 10 },
    olcumAd: { fontSize: 11, color: r.soluk, letterSpacing: 0.6 },
    olcumDeger: { fontSize: 20, fontWeight: '700', color: r.yazi, fontVariant: ['tabular-nums'] },
    ana: { backgroundColor: r.vurgu, borderRadius: 12, paddingVertical: 18, alignItems: 'center' },
    anaYazi: { color: r.vurguYazi, fontSize: 20, fontWeight: '800', letterSpacing: 1 },
    not: { fontSize: 13, color: r.soluk, lineHeight: 18 },
    bolum: { backgroundColor: r.panel, borderColor: r.cizgi, borderWidth: 1, borderRadius: 12, padding: 14 },
    bolumBaslik: { fontSize: 16, fontWeight: '700', color: r.yazi },
    bolumIc: { gap: 10, marginTop: 12 },
    ikili: { flexDirection: 'row', gap: 8 },
    giris: {
      flex: 1, minWidth: 0, borderColor: r.cizgi, borderWidth: 1, borderRadius: 10, padding: 10, fontSize: 16, color: r.yazi,
      backgroundColor: r.zemin,
    },
    oneriler: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    oneri: { borderColor: r.vurgu, borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
    oneriYazi: { color: r.yazi, fontSize: 14 },
    liste: { maxHeight: 260, borderColor: r.cizgi, borderWidth: 1, borderRadius: 10 },
    listeSatir: { paddingHorizontal: 10, paddingVertical: 10, borderBottomColor: r.cizgi, borderBottomWidth: StyleSheet.hairlineWidth },
    listeYazi: { color: r.yazi, fontSize: 14 },
    satir: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    satirYazi: { flex: 1, color: r.yazi, fontSize: 15 },
    ikincil: { borderColor: r.cizgi, borderWidth: 1, borderRadius: 10, paddingVertical: 12, alignItems: 'center', backgroundColor: r.zemin },
    ikincilYazi: { color: r.yazi, fontSize: 16, fontWeight: '600' },
    kayit: { flexDirection: 'row', gap: 10 },
    kayitSaat: { color: r.soluk, fontVariant: ['tabular-nums'], fontSize: 14 },
    kayitMetin: { color: r.yazi, flex: 1, fontSize: 14 },
  });
}
