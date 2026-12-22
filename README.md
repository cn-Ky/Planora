# PLANORA

## Çalıştırma
    npm install
    npm run dev

## Bulut kaydı (isteğe bağlı)
1. Supabase projesi aç, `supabase/schema.sql` dosyasını SQL Editor'da çalıştır.
2. Authentication ayarlarından anonim girişi aç.
3. `.env.example` dosyasını `.env.local` olarak kopyalayıp URL ve anon key yaz.

Supabase ayarlanmazsa oyun tarayıcıya kaydeder.

## Denge
Süreler, maliyetler ve olay sıklığı `lib/game.ts` içinde.
