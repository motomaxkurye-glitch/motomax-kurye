# MotoMAX Kurye – Proje Planı

## Ürün hedefi
Batman Merkez'de MotoMAX operasyonlarını yönetmek için Android ve iOS üzerinde çalışacak Türkçe bir uygulama.

## Kullanıcı rolleri
- **Yönetici:** Başvuruları onaylar veya reddeder; işletmeleri, kuryeleri ve siparişleri yönetir; kurye ataması ve raporlama yapar.
- **İşletme:** Yönetici onayından sonra giriş yapar; teslimat siparişi oluşturur ve kendi siparişlerini takip eder.
- **Kurye:** Yönetici onayından sonra giriş yapar; kendisine atanan işleri görür, teslim alma ve teslim etme durumlarını günceller.

## Kayıt ve erişim kuralları
1. Her yeni kullanıcı başvuru formunu doldurur.
2. Başvurular varsayılan olarak **beklemede** durumunda kaydedilir.
3. Yönetici onaylamadan kullanıcı uygulamanın ilgili bölümüne erişemez.
4. Kullanıcı kendi rolünü veya yetkisini değiştiremez.
5. Yönetici hesabı herkese açık kayıt ekranından oluşturulmaz; güvenli kurulumla tanımlanır.

## Başvuru alanları
- Tüm başvuranlar: ad soyad, telefon numarası, parola, hesap türü.
- İşletmeler: işletme adı ve adresi.
- Kuryeler: gerekli iletişim ve çalışma bilgileri (ayrıntıları ürün kararıyla netleştirilecek).

## İlk sürüm kapsamı
- Giriş ve hesap başvurusu arayüzü
- Yönetici başvuru onay ekranı
- İşletme sipariş oluşturma ve sipariş geçmişi
- Kurye görev listesi ve teslimat durumları
- Yönetici sipariş atama ve temel rapor ekranları

## Önemli teknik not
Bu belge ürün gereksinimlerini tanımlar. Gerçek kullanıcı hesabı, parola güvenliği, rol kontrolü, veritabanı, bildirimler ve canlı konum takibi için sunucu tarafı altyapı kurulmalı; yalnızca mobil arayüzde yapılan kontroller güvenlik için yeterli değildir.
