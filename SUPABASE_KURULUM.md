# MotoMAX Supabase kurulum ve kontrol rehberi

MotoMAX web panelleri Supabase Auth ve veritabanına bağlanacak şekilde hazırlanmıştır. Yönetici, işletme ve kurye panellerinin aynı verilerle çalışması için aşağıdaki SQL dosyaları gerekir.

## 1. Önce mevcut durumu kontrol edin

Supabase Dashboard > SQL Editor ve Table Editor bölümlerini açın.

- Daha önce SQL çalıştırıp çalıştırmadığınızdan emin değilseniz, **hiçbir dosyayı hemen yeniden çalıştırmayın**.
- `profiles`, `businesses`, `orders` ve `order_status_events` tabloları varsa temel şema daha önce kurulmuş olabilir.
- Supabase projesinde mevcut tablolar/veriler varsa bunları silmeyin. Önce kurulum durumunu kontrol edin.

## 2. İlk kurulum (veritabanı henüz boşsa)

SQL Editor > New query bölümünde dosyaları GitHub deposundaki `supabase` klasöründen açın. Her dosyanın tamamını ayrı bir sorgu olarak çalıştırın ve her adımın başarılı olduğunu doğrulayın.

**Çalıştırma sırası:**

1. `supabase/schema.sql` — kullanıcılar, işletmeler, siparişler ve temel güvenlik politikaları.
2. `supabase/secure-functions.sql` — yönetici onayı, kurye atama ve teslimat durumu işlemleri.
3. `supabase/dispatch-system.sql` — kurye çevrimiçi durumu, dağıtım ayarları ve sipariş havuzu.
4. `supabase/live-tracking.sql` — kurye konum paylaşımı ve canlı takip.
5. `supabase/route-optimization.sql` — koordinatlar, havuzdan sipariş alma ve otomatik atama.
6. `supabase/accounting-and-order-payment.sql` — sipariş bedeli, ödeme yöntemi ve muhasebe alanları.
7. `supabase/courier-break-requests.sql` — kurye mola talepleri ve yönetici onayı.
8. `supabase/courier-work-sessions.sql` — çalışma oturumları.
9. `supabase/admin-courier-presence.sql` — yöneticinin kurye çevrimiçi durumunu yönetmesi.

**Önemli:** Bu sıra önemlidir. Özellikle `live-tracking.sql`, teslimat durumu fonksiyonunu konum takibiyle birlikte günceller. Dosyaları rastgele sırada çalıştırmayın. Bir sorgu hata verirse sonraki dosyaya geçmeden hatayı kontrol edin.

## 3. İlk yönetici hesabı

1. Uygulamanın kayıt ekranından kendi telefon numaranızla normal bir hesap oluşturun.
2. Supabase Dashboard > SQL Editor içinde aşağıdaki sorguda telefon numarasını, `profiles` tablosunda kayıtlı değerle bire bir aynı olacak şekilde değiştirin:

```sql
update public.profiles
set role = 'admin', status = 'approved', updated_at = now()
where phone = '+90XXXXXXXXXX';
```

3. Sonuçta bir satırın güncellendiğini doğrulayın. Sıfır satır güncellendiyse telefon değeri eşleşmemiştir.
4. Yönetici rolünü herkese açık kayıt formundan seçilebilir hâle getirmeyin.

## 4. Panel test sırası

Kurulum tamamlandıktan sonra şu sırayla test edin:

1. Yönetici hesabıyla giriş yapın; bekleyen başvuru ve sipariş ekranlarının açıldığını kontrol edin.
2. Test amaçlı bir işletme hesabı oluşturun; yönetici panelinden onaylayın.
3. Test amaçlı bir kurye hesabı oluşturun; yönetici panelinden onaylayın.
4. İşletme panelinden deneme siparişi oluşturun.
5. Yönetici panelinden siparişi test kuryesine atayın.
6. Kurye panelinde siparişin göründüğünü, teslim alındığını ve teslim edildiğini kontrol edin.
7. Canlı konum, mola ve muhasebe özelliklerini ayrı ayrı deneyin.

Gerçek müşteri bilgileri yerine test verileri kullanın.

## 5. Güvenlik

- Supabase `service_role` anahtarını tarayıcıya, Android uygulamasına veya GitHub'a koymayın.
- Yalnızca proje URL'si ve publishable/anon anahtarı istemci tarafında kullanılabilir; veritabanı erişimi RLS ve sunucu tarafı fonksiyonlarıyla korunmalıdır.
- SQL hatası veya yetki hatası görülürse ekranı zorlayarak kullanmaya devam etmeyin; hata mesajını kontrol edin.

## 6. Bağlantı bilgileri

Panel dosyaları `supabase-config.js` içindeki Supabase URL ve publishable anahtarı kullanır. Bu değerler doğru Supabase projesine ait olmalıdır. Anahtarları sohbet üzerinden paylaşmanız gerekmez.
