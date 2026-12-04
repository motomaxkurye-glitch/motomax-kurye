# Yönetici kurye hesabı oluşturma

Kurye hesabı oluşturma işlemi Supabase Edge Function üzerinden yapılır. Bu sunucu işlevi, isteği yapan kullanıcının onaylı yönetici olduğunu kontrol eder; auth hesabını telefon ve şifreyle kurar; profilini doğrudan onaylı duruma geçirir. Şifre tarayıcıda veya profil tablosunda saklanmaz.

## Supabase'e dağıtım

Supabase CLI ile bu depoyu klonlayıp proje klasöründe çalıştırın:

```sh
supabase login
supabase link --project-ref tsmbzryngbbusmueuhyl
supabase functions deploy admin-create-courier
```

İşlev çalışma zamanı `SUPABASE_URL`, `SUPABASE_ANON_KEY` ve `SUPABASE_SERVICE_ROLE_KEY` ortam değişkenlerini kullanır. Bunlar Supabase tarafından işlevlere sağlanır. Service role anahtarını web uygulamasına, GitHub'a veya istemci koduna eklemeyin.

Supabase Auth panelinde Phone provider açık olmalı. Bu kurulum tamamlanana kadar paneldeki form hesap oluşturamaz.
