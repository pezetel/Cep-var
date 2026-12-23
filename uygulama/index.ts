import { registerRootComponent } from 'expo';

// Önce motor ve arka plan konum görevi: uygulama arka planda uyandığında da hazır olmalı
import './src/baslangic';
import App from './App';

registerRootComponent(App);
