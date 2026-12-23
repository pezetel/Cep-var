// Sesli uyarı: kısa bip + telefonun Türkçe konuşma motoru.
// Ses oturumu arka planda da açık kalır; müzik/navigasyon sesi konuşma sırasında kısılır.
import { AppState } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';

let hazir = false;
let bip: AudioPlayer | null = null;
export const ayarSes = { bip: true };

export async function sesHazirla(): Promise<void> {
  if (hazir) return;
  try {
    await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'duckOthers' });
  } catch {
    // ses modu ayarlanamazsa da konuşma çalışır
  }
  try {
    bip = createAudioPlayer(require('../assets/bip.wav'));
  } catch {
    bip = null;
  }
  hazir = true;
}

export function soyle(metin: string): void {
  const konus = () => Speech.speak(metin, { language: 'tr-TR', rate: 1.0 });
  Speech.stop();
  // arka planda zamanlayıcılar gecikebilir: orada bip çalmadan doğrudan konuş
  if (ayarSes.bip && bip && AppState.currentState === 'active') {
    try {
      bip.seekTo(0);
      bip.play();
    } catch {
      // bip çalmazsa yalnızca konuş
    }
    setTimeout(konus, 250);
  } else {
    konus();
  }
}
