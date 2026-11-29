# MotoMAX arka plan bildirimlerini etkinleştirme

Kod ve istemci abonelik sistemi depoya eklendi. Uygulama kapalıyken gerçek bildirimlerin gönderilmesi için aşağıdaki Supabase kurulumu bir kez tamamlanmalıdır.

## 1. Abonelik tablosunu oluşturun

Supabase Dashboard → SQL Editor → New query bölümünde `supabase/push-notifications.sql` dosyasının tamamını çalıştırın.

## 2. VAPID anahtarlarını üretin

Bilgisayarınızda Node.js kuruluysa terminalde çalıştırın:

```bash
npx web-push generate-vapid-keys
```

Çıkan **Public Key** ve **Private Key** değerlerini ayrı ayrı saklayın. Private Key'i GitHub'a veya tarayıcı koduna koymayın.

## 3. Webhook için gizli anahtar üretin

Node.js terminalinde:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Çıkan değeri `MOTOMAX_WEBHOOK_SECRET` olarak kullanın. Aynı değeri Supabase Database Webhook başlığında da kullanacaksınız.

## 4. Supabase Edge Function'ı dağıtın

Supabase CLI ile proje kök dizininde:

```bash
supabase login
supabase link --project-ref tsmbzryngbbusmueuhyl
supabase functions deploy push-notify
```

Ardından gizli değerleri tanımlayın (tırnak içlerini kendi değerlerinizle değiştirin):

```bash
supabase secrets set VAPID_PUBLIC_KEY="PUBLIC_KEY" VAPID_PRIVATE_KEY="PRIVATE_KEY" VAPID_SUBJECT="mailto:gkalpmemo2121@gmail.com" MOTOMAX_WEBHOOK_SECRET="WEBHOOK_SECRET" --project-ref tsmbzryngbbusmueuhyl
```

Supabase, `SUPABASE_URL` ve `SUPABASE_SERVICE_ROLE_KEY` ortam değişkenlerini Edge Function için otomatik sağlar. Bunları ayrıca GitHub'a eklemeyin.

## 5. İki Database Webhook oluşturun

Supabase Dashboard → Database → Webhooks → Create a new webhook.

Her iki webhook için:
- Type: Supabase Edge Functions / HTTP Request (paneldeki seçenek adı değişebilir)
- URL: `https://tsmbzryngbbusmueuhyl.supabase.co/functions/v1/push-notify`
- Method: POST
- Header: `x-motomax-webhook-secret`
- Header value: 3. adımda ürettiğiniz aynı gizli anahtar

Webhook 1:
- Table: `public.orders`
- Events: INSERT ve UPDATE

Webhook 2:
- Table: `public.profiles`
- Events: INSERT ve UPDATE

Body olarak Supabase'in varsayılan kayıt olay yükünü (type, table, record, old_record) gönderin.

## 6. Cihazlarda bildirim iznini açın

GitHub Pages güncellemesi yayınlandıktan ve SQL, Function, Webhook adımları tamamlandıktan sonra uygulamayı HTTPS üzerinden açın. Yönetici, işletme ve kurye panellerindeki **Bildirimleri aç** düğmesine her cihazda bir kez basın. Her telefon/tarayıcı için ayrı abonelik kaydedilir.

## Bildirim kapsamı

- Yeni sipariş: yöneticilere ve ilgili işletmeye
- Kurye ataması: atanan kuryeye
- Sipariş durumu değişikliği: ilgili işletmeye, atanan kuryeye ve yöneticilere
- Yeni hesap başvurusu: yöneticilere
- Hesap onayı: ilgili kullanıcıya

Not: Tarayıcı/işletim sistemi bildirimleri engelliyorsa cihaz ayarlarından MotoMAX için bildirim izni verilmelidir. iPhone'da web push için uygulamanın Ana Ekrana eklenmiş olması ve desteklenen iOS sürümü gerekir.
