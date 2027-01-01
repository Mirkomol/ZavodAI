# 0003: Excel uch tomonlama solishtiriladi

**Holat:** qabul qilingan

**Sabab:** xodimlar Excelda ishlashda davom etadi, fayllar har kimning öz kompyuterida turadi. Faylni töğridan-töğri bazaga yozish boshqa odamning yangi özgarishini jimgina öchirib yuboradi.

**Qaror:** har eksport paytidagi holat `excel_exports` jadvalida saqlanadi, faylning özida faqat uning raqami yashirin varaqda turadi. Fayl qaytganda eksport holati, Excel va hozirgi baza solishtiriladi:

| Excelda          | Tizimda          | Natija                    |
| ---------------- | ---------------- | ------------------------- |
| özgargan         | özgarmagan       | taklif, xodim tasdiqlaydi |
| özgarmagan       | özgargan         | tizimdagi qiymat qoladi   |
| har xil özgargan | har xil özgargan | ziddiyat, xodim tanlaydi  |

- Yozish oddiy servislar orqali yuradi: ruxsat, bosqich qoidasi va audit saytdagidek.
- Hammasi bitta tranzaksiyada: bitta qator ötmasa, hech biri yozilmaydi.
- Xodim körgan röyxatdan keyin tizim özgargan bölsa, qayta körib chiqish söraladi.
- Exceldan öchirilgan qator oldindan belgilanmaydi. Tasodifan tushib qolgan detal zayavkadan ham yöqolib ketmasligi kerak.
- "1,250" kabi ikki xil öqiladigan matn taxmin qilinmaydi, xato bölib chiqadi.

**Begona fayllar:** ustunlar bir marta qölda moslanadi va sarlavhalar böyicha eslab qolinadi. Ularda eksport holati yöq, shuning uchun ziddiyatni aniqlab bölmaydi va hech narsa öchirilmaydi.

**Oqibat:** faylni saytga yoki Telegram botga yuborish kerak, kompyuterdagi faylni tizim özi öqimaydi. ExcelJS 2024-yildan beri yangilanmagan, shuning uchun u faqat `excel/workbook.ts` ichida ishlatiladi.
