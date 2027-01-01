# Arxitektura

ZavodAI modulli monolit: bitta kod bazasi, ikkita jarayon.

- **web**: Next.js, interfeys va API
- **worker**: muddat tekshiruvi, hisobotlar va Telegram bot (qurilmoqda)
- **PostgreSQL**: yagona haqiqat manbai va navbat

## Qatlamlar

1. `src/app`: sahifalar va server action'lar. Biznes qoida yozilmaydi.
2. `src/modules/<modul>/service.ts`: ruxsat, tranzaksiya, audit. Ma'lumotni özgartirishning yagona yöli.
3. `src/modules/<modul>/domain`: sof funksiyalar, bazasiz test qilinadi.
4. `src/modules/<modul>/schema.ts`: jadvallar.

Har servis `Ctx` oladi: baza ulanishi va amalni bajarayotgan xodim. Shu sababli Excel, Telegram va AI ham sayt bilan bir xil ruxsat tekshiruvidan ötadi.

## Qarorlar

- [0001: Modulli monolit](adr/0001-modular-monolith.md)
- [0002: Raqamlarni kod hisoblaydi, AI tushuntiradi](adr/0002-deterministic-numbers.md)
