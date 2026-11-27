# MotoMAX backend kurulumu

Bu depo şu anda mobil uyumlu web arayüzü taslaklarını içeriyor. Gerçek kayıt, oturum, onay ve sipariş verileri için Supabase altyapısı kullanılacak.

## 1. Supabase projesi oluşturun
1. https://supabase.com adresine gidip hesap açın.
2. New project seçin.
3. Proje adı olarak MotoMAX Kurye yazın.
4. Güçlü bir veritabanı parolası belirleyip güvenli yerde saklayın.
5. Proje bölgesi olarak size uygun Avrupa bölgesini seçin.

## 2. Veritabanı şemasını kurun
1. Supabase projesinde SQL Editor bölümünü açın.
2. New query seçin.
3. Bu depodaki `supabase/schema.sql` dosyasının tamamını yapıştırın.
4. Run düğmesine basın.
5. Table Editor bölümünde profiles, businesses, orders ve order_status_events tablolarını kontrol edin.

## 3. Güvenlik
- Kullanıcı parolaları yalnızca Supabase Auth'ta tutulur.
- Yeni işletme ve kurye profilleri otomatik olarak pending olur.
- Admin rolü herkese açık kayıt formundan verilemez.
- Yönetici onayı ve kurye ataması sunucu tarafındaki güvenilir işlemle yapılmalıdır.
- Supabase service_role anahtarını hiçbir zaman tarayıcıya, mobil uygulamaya veya GitHub'a koymayın.
- Gerçek uygulama bağlantısı eklenmeden önce admin onay/atama için Edge Function'lar ve ek RLS kontrolleri tamamlanmalıdır.


## 4. İlk yönetici hesabını güvenli oluşturma
1. Önce uygulamanın kayıt akışı hazır olduğunda kendi telefon numaranızla normal bir hesap başvurusu oluşturun.
2. Supabase Dashboard > SQL Editor bölümünde aşağıdaki sorguyu kendi kayıtlı telefon numaranızla düzenleyip çalıştırın. Telefonu başında ülke kodu olacak şekilde, profiles tablosundaki kayıtla aynı biçimde yazın.

```sql
update public.profiles
set role = 'admin', status = 'approved', updated_at = now()
where phone = '+90XXXXXXXXXX';
```

3. Sorgu sonucunda bir satırın güncellendiğini doğrulayın. Yönetici hesabını herkese açık kayıt ekranından seçilebilir yapmayın.
4. Bu işlemi yalnızca Supabase proje sahibi/yetkili yönetici yapmalıdır.

## Önemli
Bu ilk şema altyapı başlangıcıdır; henüz uygulamanın ekranlarına bağlanmamıştır. SQL'i çalıştırdıktan sonra proje URL'si ve anon/publishable key ile istemci bağlantısı yapılabilir. Bu anahtarlar da yalnızca RLS politikaları doğrulandıktan sonra kullanılmalıdır. Service role anahtarını paylaşmayın.
