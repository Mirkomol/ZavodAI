# ZavodAI

Zavod ta'minotini boshidan oxirigacha nazorat qiladigan ochiq kodli tizim. Birinchi sohasi lift ishlab chiqarish, lekin tuzilishi boshqa zavodlarga ham mos.

![Rahbar paneli: zayavkalar qaysi bölimda, yöldagi yuklar va e'tibor talab ishlar](docs/images/dashboard.png)

## Nima uchun

Zayavkalar Excelda qölda yozilib, bölimdan bölimga alohida fayllarda yuradi. Detal unutiladi, miqdor adashadi, yöldagi yuk körinmaydi. ZavodAI butun yölni bitta bazada körsatadi: planchi, rahbar, konstruktor, snabjeniye, finans, yetkazish, sklad.

## Nima qila oladi

- **Zayavka yöli.** Buyurtma yoki minimal qoldiqdan zayavka özi tuziladi, har bölim öz navbatida tasdiqlaydi yoki sabab bilan qaytaradi.
- **Xato tekshiruvi.** Unutilgan, kam, ortiqcha, takror va kechikadigan detallar tölovdan oldin aytiladi.
- **Yetkazish nazorati.** Yashil, sariq va qizil muddatlar, import bosqichlari, qisman qabul.
- **Rahbar paneli.** Nima qayerda tiqilgan, qaysi buyurtma xavfda, qaysi yetkazib beruvchi kechiktiradi.
- **Excel.** Faylni olib, özgartirib qaytarish mumkin. Ikki tomonda özgargan qiymatni odam tanlaydi.
- **Telegram bot.** Dashboard rasmi bilan kunlik hisobot, eslatmalar, AI bilan savol-javob va Excel fayllarni qabul qilish.
- **AI analitik.** Kunlik va haftalik hisobot, izoh va savol-javob. Raqamlarni kod hisoblaydi, AI tushuntiradi.
- Yetti rol, audit jurnali, özbek va rus tillari, telefonda ham ishlaydi.

| Yetkazish nazorati                               | Zayavka                                          |
| ------------------------------------------------ | ------------------------------------------------ |
| ![Yetkazish röyxati](docs/images/deliveries.png) | ![Zayavka sahifasi](docs/images/requisition.png) |

Foydalanish: [docs/qollanma.md](docs/qollanma.md). Rahbariyat uchun taqdimot: [docs/ZavodAI-taqdimot.pptx](docs/ZavodAI-taqdimot.pptx)

## Ishga tushirish

Kerak: Node.js 22.12+, pnpm 12, Docker.

```bash
cp .env.example .env      # AUTH_SECRET va DEMO_PASSWORD ni töldiring
pnpm install
docker compose up -d db
pnpm db:migrate
pnpm db:seed              # namuna xodimlar: admin@zavod.test, planner@zavod.test ...
pnpm dev                  # http://localhost:3100
pnpm worker               # boshqa terminalda: eslatmalar va Telegram bot
```

Telegram bot ixtiyoriy: @BotFather bergan tokenni `.env` dagi `TELEGRAM_BOT_TOKEN` ga yozing va `pnpm worker` ni qayta ishga tushiring. Keyin har xodim Xabarlar sahifasidan özini ulaydi.

Butun tizim Dockerda: `docker compose --profile app up -d --build`

### AI'ni ulash (ixtiyoriy)

AI'siz ham hamma hisob, ranglar va zayavka tekshiruvi ishlaydi. Izoh va chat uchun `.env` ga kalit yozing va tizimni qayta ishga tushiring:

| Özgaruvchi    | Nima uchun                                                                                   |
| ------------- | -------------------------------------------------------------------------------------------- |
| `AI_API_KEY`  | [Google AI Studio](https://aistudio.google.com/apikey) kaliti, tekin tarifi bor              |
| `AI_MODELS`   | Kuchlisi birinchi, limiti kattasi oxirida. Hisobot birinchisidan, chat oxirgisidan boshlaydi |
| `AI_BASE_URL` | Gemini örniga OpenAI-mos xizmat: OpenRouter, Groq yoki ichki Ollama                          |

### Haqiqiy ish uchun

`pnpm db:seed` örniga bösh bazada `pnpm admin:create` ni ishga tushiring: u birinchi administratorni ochadi, qolgan xodimlarni administrator saytda qöshadi. Detallarni Excel fayldan yuklash mumkin.

Dockerda: `docker compose --profile app run --rm migrate pnpm exec tsx scripts/create-admin.ts`

- Boshqa kompyuterlardan kirilsa, `APP_URL` ga töliq manzilni yozing va HTTPS qöying (masalan Caddy yoki Nginx orqali): shifrlanmagan tarmoqda parol ochiq uzatiladi.
- Zaxira nusxa: `docker compose exec -T db pg_dump -U zavod -Fc zavod > zavod.dump`. Chizmalar `STORAGE_DIR` papkasida (Dockerda `files` hajmida), uni ham nusxalang.

## Tekshirish

```bash
pnpm check                # lint, tiplar va testlar parallel; Docker ishlab turishi kerak
pnpm check:e2e            # yiğish va brauzer testlari, öz vaqtinchalik bazasida
```

## Tuzilishi

`src/modules` ichida har soha alohida: `domain` sof qoidalar, `service.ts` tranzaksiya, ruxsat va audit, `schema.ts` jadvallar. Sayt, Excel, Telegram va AI bir xil servislar orqali ishlaydi. Batafsil: [docs/architecture.md](docs/architecture.md).

## Maxfiylik

Haqiqiy zavod fayllari repoga qöshilmaydi: `.env`, Excel fayllar va `data/` papkasi `.gitignore` bilan yopilgan. Repodagi barcha ma'lumot öylab topilgan.

## Litsenziya

[AGPL-3.0](LICENSE)
