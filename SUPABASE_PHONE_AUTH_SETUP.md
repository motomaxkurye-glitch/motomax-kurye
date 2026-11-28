# MotoMAX — Telefonla giriş ve SMS doğrulama kurulumu

Kod tarafında giriş ve kayıt akışı telefon numarası + şifre olarak ayarlanmıştır. SMS OTP doğrulama ekranı da hazırdır. SMS gönderiminin çalışması için aşağıdaki Supabase ayarları proje sahibi tarafından tamamlanmalıdır.

## 1. Supabase telefon sağlayıcısını açın

1. Supabase Dashboard'da MotoMAX projesini açın.
2. **Authentication → Sign In / Providers → Phone** bölümüne gidin.
3. Phone provider seçeneğini etkinleştirin.
4. SMS sağlayıcısı olarak hesabınızın bulunduğu desteklenen sağlayıcıyı seçin (ör. Twilio) ve sağlayıcının istediği kimlik bilgilerini girin.
5. SMS OTP uzunluğu ve geçerlilik süresini belirleyip kaydedin.
6. Authentication ayarlarında telefon doğrulamasının etkin olduğundan emin olun.

SMS sağlayıcı hesabı ve SMS ücretleri Supabase dışındaki sağlayıcı tarafından yönetilir. SMS sağlayıcısı bağlanmadan kayıt sırasında doğrulama SMS'i gönderilemez.

## 2. Telefon numarası biçimi

Uygulama Türkiye numaralarını E.164 biçimine dönüştürür. Örnek:
- Kullanıcının girdiği: 05xx xxx xx xx
- Supabase'e gönderilen: +905xxxxxxxxx

## 3. Yeni hesap akışı

1. Kullanıcı kurye veya işletme başvuru formunu telefon numarası ve şifreyle doldurur.
2. Supabase SMS doğrulama kodu gönderir.
3. Kullanıcı uygulamadaki SMS kodu ekranında kodu doğrular.
4. Profil pending durumunda oluşturulur; yönetici onayından sonra telefon + şifre ile giriş yapılır.

## 4. Mevcut e-posta hesapları

Önceden e-posta/şifre ile açılmış kullanıcılar, yalnızca arayüz değişikliğiyle telefonla giriş yapamaz. Bu hesapların Supabase Auth kayıtlarına doğrulanmış telefon numarası atanması ve hesap geçişinin güvenli biçimde yapılması gerekir. Mevcut kullanıcıların şifrelerini veya siparişlerini silmeyin. Önce yedek alın ve her kullanıcıyı doğru Auth kaydıyla eşleştirin.

## 5. Kontrol listesi

- [ ] Supabase Phone provider etkin
- [ ] SMS sağlayıcısı ve kimlik bilgileri kaydedilmiş
- [ ] Test telefonuna SMS geliyor
- [ ] Yeni test kurye hesabı SMS koduyla doğrulanıyor
- [ ] Yönetici onayından sonra telefon + şifre girişi çalışıyor
- [ ] Yeni test işletme hesabı aynı akışla çalışıyor
- [ ] Eski kullanıcı hesapları için geçiş planı tamamlandı

**Güvenlik:** Supabase service_role anahtarını hiçbir zaman supabase-config.js, tarayıcı kodu veya GitHub deposuna koymayın. Yalnızca public/anon key tarayıcıda kullanılmalıdır.