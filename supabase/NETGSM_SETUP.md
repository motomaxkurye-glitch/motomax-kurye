# Müşteri takip SMS'i (Netgsm)

Bu kurulum, işletme siparişi kaydeder kaydetmez müşteriye SMS gönderir. SMS hesabı olmadan gönderim yapılamaz; hesap açıldıktan sonra API erişimi ve onaylı gönderici adı gerekir.

## 1. Veritabanı

Supabase SQL Editor'da önce `supabase/live-tracking.sql`, ardından `supabase/customer-tracking.sql` dosyasını çalıştırın. Bu, siparişe tahmin edilmesi zor bir takip anahtarı ekler ve müşterinin yalnızca sipariş numarası, durumu ve aktif kurye koordinatlarını okuyabildiği `customer_track_order` işlevini oluşturur.

## 2. SMS hesabı ve sunucu sırları

Netgsm hesabında API erişimini etkinleştirin ve SMS başlığı (gönderici adı) onaylatın. Bilgileri asla web sayfasındaki JavaScript'e koymayın. Supabase Edge Function secrets içine şu değerleri ekleyin:

- `NETGSM_USERNAME`: Netgsm kullanıcı adı/abone numarası
- `NETGSM_PASSWORD`: API erişimli Netgsm şifresi
- `NETGSM_SENDER`: Onaylı gönderici adı
- `MOTOMAX_PUBLIC_URL`: Uygulamanın gerçek HTTPS adresi (ör. `https://motomaxkurye.com`)

Supabase proje URL'si, anon key ve service role key Edge Function çalışma ortamında Supabase tarafından sağlanır. Service role key'i kimseyle paylaşmayın.

## 3. Edge Function

`supabase/functions/send-customer-tracking-sms/index.ts` işlevini Supabase projesine dağıtın. `supabase/config.toml` içinde bu işlev için JWT kontrolü kapalıdır; işlev yine de işletme oturumunu kendisi doğrular ve siparişin o işletmeye ait olduğunu kontrol eder.

## 4. Mesaj davranışı

Sipariş kaydı başarılı olunca uygulama bu işlevi otomatik çağırır. İşlev Netgsm'in resmî token ve SMS API uçlarını kullanır. SMS API mesajı kuyruğa aldıysa uygulama bunu bildirir; bu, telefon operatörüne teslim edildiğini tek başına kanıtlamaz. SMS hesabı/ayarları eksikse sipariş kaydı yine tamamlanır, işletmeye SMS gönderilemediği bildirilir.

Linkte müşterinin adı, telefonu veya adresi bulunmaz. Konum, kurye siparişi teslim aldıktan sonra görünür ve teslimat tamamlanınca takip kapanır.
