# Arxitektura

ZavodAI modulli monolit: bitta kod bazasi, ikkita jarayon.

- **web**: Next.js, interfeys va API
- **worker**: muddat tekshiruvi (pg-boss jadvali böyicha) va Telegram bot
- **PostgreSQL**: yagona haqiqat manbai va navbat

## Qatlamlar

1. `src/app`: sahifalar va server action'lar. Biznes qoida yozilmaydi.
2. `src/modules/<modul>/service.ts`: ruxsat, tranzaksiya, audit. Ma'lumotni özgartirishning yagona yöli.
3. `src/modules/<modul>/domain`: sof funksiyalar, bazasiz test qilinadi.
4. `src/modules/<modul>/schema.ts`: jadvallar.

Har servis `Ctx` oladi: baza ulanishi va amalni bajarayotgan xodim. Shu sababli Excel, Telegram va AI ham sayt bilan bir xil ruxsat tekshiruvidan ötadi.

## Xabarlar

Xabar özgarish bilan bitta tranzaksiyada `notifications` jadvaliga yoziladi. Telegramga yuborish shu jadvaldagi navbat orqali worker'da bajariladi: Telegram ishlamasa ham zayavka ötaveradi, xabar esa qayta uriniladi. Zayavka bosqichdan ötsa, eski "qaror kutmoqda" xabarlari hammada yopiladi.

Muddat tekshiruvi ish vaqtida har soatda yuradi. Har voqeaning takrorlanmas kaliti bor, shuning uchun tekshiruvni istalgancha qayta ishga tushirish mumkin.

## Buyurtma tayyorligi

`analytics/domain/readiness.ts` qoldiq va kelayotgan yukni buyurtmalarga muddat navbati bilan taqsimlaydi. Natijada har buyurtma uchun detallar töliq böladigan kun, uni ushlab turgan detal va xavf darajasi chiqadi.

## Excel

`excel/targets.ts` Excel orqali yuritiladigan jadvallarni belgilaydi: katalog, qoldiq, BOM va zayavka. Solishtirish `excel/domain/merge.ts` da, bazasiz test qilinadi. Yuklangan fayl avval `excel_imports` ga tushadi va xodim tasdiqlamaguncha hech narsa özgarmaydi. Import 30 kun, eksport holati 180 kun saqlanadi.

## AI

AI tayyor raqamni tushuntiradi, özi hech narsa hisoblamaydi va yozmaydi.

- **Zayavka tekshiruvi** (`analytics/domain/requisition-check.ts`): unutilgan, kam, ortiqcha, takror, odatdan farqli va kechikadigan detallarni qoidalar topadi. AI ularni faqat sörov bilan izohlaydi, izoh ma'lumot xeshi böyicha keshlanadi.
- **Hisobot**: worker ish kunlari 8:00 da yozadi (dushanba haftalik). AI javob bermasa ham raqamlar bilan chiqadi.
- **Chat**: faqat öqiydigan vositalar, xodimning öz `Ctx` si bilan.

Modelga ketadigan maydonlar `ai/facts.ts`, `ai/tools.ts` va `ai/notes.ts` da nomma-nom yozilgan. Himoya tafsilotlari: [ADR 0004](adr/0004-ai-boundaries.md).

## Xavfsizlik

- Ruxsat servisda tekshiriladi, sahifada emas: yashirilgan tugma himoya hisoblanmaydi. Rol va faollik har sörovda bazadan öqiladi.
- Kirishga ikki cheklov bor: IP böyicha (Better Auth) va hisob böyicha (`login-throttle.ts`), chunki IP sarlavhasini soxtalashtirish mumkin. Hisob cheklovi web jarayoni xotirasida turadi: bir nechta nusxa ishga tushirilsa, umumiy saqlagichga köchirish kerak.
- Audit jurnalini baza triggeri himoya qiladi: yozuvni ilova nomidan ham özgartirib yoki öchirib bölmaydi.
- Yuklangan chizma har doim yuklab olinadigan fayl sifatida beriladi, Excel ochilgandagi hajmi cheklanadi.
- `Content-Security-Policy` begona skript, rasm va sörovlarni töxtatadi.

## Qarorlar

- [0001: Modulli monolit](adr/0001-modular-monolith.md)
- [0002: Raqamlarni kod hisoblaydi, AI tushuntiradi](adr/0002-deterministic-numbers.md)
- [0003: Excel uch tomonlama solishtiriladi](adr/0003-excel-three-way-merge.md)
- [0004: AI chegaralari](adr/0004-ai-boundaries.md)
