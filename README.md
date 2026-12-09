<p align="center">
  <img src="assets/icon.png" width="96" alt="LogFit logo" />
</p>

<h1 align="center">LogFit</h1>

<p align="center">Kilo, kalori, adım ve sporu günlük takip eden minimalist mobil uygulama.</p>

<p align="center"><a href="https://kaanklcrsln.github.io/LogFit/"><b>Tarayıcıda dene</b></a> · <a href="https://github.com/kaanklcrsln/LogFit/releases/latest"><b>APK indir</b></a></p>

## Özellikler

- **Today:** kilo, kalori, adım ve spor girişi; otomatik kayıt, geçmiş günleri düzenleme ve silme
- **Calendar:** yıllık nokta ızgarası; spor günleri ayrı işaretli
- **Stats:** aylık kilo çizgisi, kalori ve adım çubukları
- Kalori 2,000 üstü ve adım 5,000 altı kırmızı, hedefteyse yeşil
- Light / dark tema, günlük hatırlatma, JSON / CSV yedekleme
- Tamamen çevrimdışı; veriler sadece telefonda

> Web demosu veri saklamaz: sayfa yenilenince girilenler silinir.

## Çalıştırma

```bash
npm install
npx expo start        # Expo Go ile telefonda aç
npx expo start --web  # tarayıcıda aç
```

## Android APK

**İndir:** [Releases](https://github.com/kaanklcrsln/LogFit/releases/latest) → `LogFit-vX.Y.Z.apk` (kurulmazsa `-universal` olanı)

Yeni sürüm: `git tag v1.0.1 && git push --tags` → APK otomatik derlenip release'e eklenir.

Yerelde derlemek için (JDK 17 + Android SDK):

```bash
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease
# android/app/build/outputs/apk/release/app-release.apk
```

## Logo

`assets/logo/logo.svg` dosyasını değiştir, ardından `npm run logo` ile ikon, splash ve favicon yeniden üretilir.
