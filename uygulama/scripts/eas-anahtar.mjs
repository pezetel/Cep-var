// CI'da çalışır: GitHub sırlarından gelen App Store Connect bilgilerini eas.json'un submit bölümüne yazar.
// Anahtarın kendisi depoya girmez; yalnızca CI makinesinde geçici bir dosyadadır.
import { readFileSync, writeFileSync } from 'node:fs';

const { ASC_APP_ID, ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH } = process.env;
const eas = JSON.parse(readFileSync('eas.json', 'utf8'));
eas.submit.production.ios = {
  ascAppId: ASC_APP_ID,
  ascApiKeyPath: ASC_KEY_PATH,
  ascApiKeyId: ASC_KEY_ID,
  ascApiKeyIssuerId: ASC_ISSUER_ID,
};
writeFileSync('eas.json', JSON.stringify(eas, null, 2) + '\n');
console.log('eas.json submit ayarı yazıldı (ascAppId:', ASC_APP_ID, ')');
