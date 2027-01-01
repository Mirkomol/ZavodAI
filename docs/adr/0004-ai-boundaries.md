# 0004: AI chegaralari

**Holat:** qabul qilingan

**Sabab:** AI raqam töqishi, ma'lumot ichidagi buyruqqa bösunishi va maxfiy ma'lumotni tashqi xizmatga chiqarib yuborishi mumkin. Tekin tarifda limit kichik va yuborilgan ma'lumot xizmat egasi tomonidan ishlatilishi mumkin.

**Qaror:**

- **Yozish yöq.** Modelga faqat öqiydigan vositalar beriladi. Ular sayt servislarini xodimning öz ruxsati bilan chaqiradi, ruxsati yöq vosita röyxatda ham körinmaydi.
- **Maydonlar röyxati ochiq.** Narx, mijoz, yetkazib beruvchi aloqasi, xodim ismi va erkin izohlar yuborilmaydi. Buni integratsion test tekshiradi.
- **Raqam nazorati.** Hisobot va izohdagi har son manbada bölishi shart, aks holda matn rad etiladi.
- **Havolani kod qöyadi.** Model faqat hujjat raqamini yozadi. Uning matnidagi HTML, rasm va begona havola oddiy matn bölib chiqadi.
- **Brauzerga ishonilmaydi.** Chatga faqat savol-javob matni qabul qilinadi, vosita javobini soxtalashtirib bölmaydi.
- **Modellar navbati.** Hisobot va izoh bitta sörov, shuning uchun kuchli modeldan boshlanadi. Chatdagi bitta savol bir nechta sörov sarflaydi, shuning uchun limiti katta, tez modeldan boshlanadi. Biri band bölsa, limiti tugasa yoki 15 soniya javob bermasa, keyingisi sinaladi. Hammasi tugasa tizim AI'siz ishlayveradi. Xodimga soatiga 30 sörov.
- **Yengil modelga moslash.** Javob tilini kod aniqlaydi. Muammosi yöq buyurtmaga muammo maydoni umuman yuborilmaydi: haqiqiy sinovda model `risk: none` ni xavf deb tushungan.

**Chegaralari:** chat javobi oqim bilan chiqadi, shuning uchun unda raqam nazorati yöq: u faqat körsatma va manbaga havola bilan himoyalangan. Nazorat sonning manbada borligini tekshiradi, töğri joyda ishlatilganini emas. Xodim savolga özi yozgan maxfiy ma'lumot ham tashqi xizmatga ketadi, sahifada bu haqda ogohlantirish bor.

**Haqiqiy ma'lumot uchun:** tekin tarif faqat namuna ma'lumot bilan. Keyin pullik tarif yoki ichki model (`AI_BASE_URL`).
