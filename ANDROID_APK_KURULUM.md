# MotoMAX Kurye Android APK

Bu klasörleme, mevcut MotoMAX web uygulamasını Capacitor ile Android uygulamasına paketlemek içindir.

## Gerekenler

- Windows bilgisayar
- Node.js 20 veya üzeri
- Android Studio
- Android Studio içinden Android SDK kurulumu
- Java 21 (Android Studio'nun gömülü JDK 21'i kullanılabilir)

## İlk kurulum

Proje klasöründe terminal açın ve sırayla çalıştırın:

```bash
npm install
npm run build:mobile
npx cap add android
npx cap sync android
npx cap open android
```

Android Studio açıldıktan sonra Gradle eşitlemesinin bitmesini bekleyin.

## APK oluşturma

Android Studio menüsünden:

1. Build
2. Build Bundle(s) / APK(s)
3. Build APK(s)

İşlem tamamlandığında Android Studio APK dosyasının bulunduğu yeri gösterecektir. Genellikle:

`android/app/build/outputs/apk/debug/app-debug.apk`

Bu debug APK test içindir. Dağıtım veya Play Store için imzalı release APK/AAB oluşturulmalıdır.

## Web paneli güncellendiğinde

Projedeki web dosyaları değiştikten sonra:

```bash
npm run android:sync
```

Ardından Android Studio'da yeniden APK oluşturun.

## Önemli notlar

- Uygulama giriş, sipariş ve canlı veriler için internet bağlantısı gerektirir.
- Supabase istemci anahtarı mevcut web uygulamasındaki herkese açık publishable anahtardır. Service role veya gizli anahtar Android uygulamasına eklenmemelidir.
- Konum izni Android cihazında kullanıcı tarafından verilmelidir. GPS, pil tasarrufu ve arka plan kısıtlamaları canlı kurye takibini etkileyebilir.
- Bu aşama Android proje iskeletini hazırlar; gerçek cihazda giriş, GPS, harita ve bildirim testleri yapılmadan üretim sürümü olarak dağıtılmamalıdır.
