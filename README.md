# ZavodAI

Zavod ta'minotini boshidan oxirigacha nazorat qiladigan ochiq kodli tizim. Birinchi sohasi lift ishlab chiqarish, lekin tuzilishi boshqa zavodlarga ham mos.

> Loyiha qurilmoqda. Tayyor qismlar quyida belgilangan.

## Nima uchun

Zayavkalar Excelda qölda yozilib, bölimdan bölimga alohida fayllarda yuradi. Detal unutiladi, miqdor adashadi, yöldagi yuk körinmaydi. ZavodAI butun yölni bitta bazada körsatadi: planchi, rahbar, konstruktor, snabjeniye, finans, yetkazish, sklad.

## Holat

- [x] Kirish, rollar, audit jurnali, özbek va rus tillari
- [x] Katalog, BOM, buyurtmalar va sklad
- [x] Zayavka va tasdiqlash yöli
- [x] Xarid va yetkazish nazorati (yashil, sariq, qizil)
- [x] Rahbar paneli, xabarlar, Telegram bot
- [x] Excel bilan ikki tomonlama ishlash
- [x] AI analitik: zayavka tekshiruvi, kunlik va haftalik hisobot, chat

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

| Özgaruvchi    | Nima uchun                                                                      |
| ------------- | ------------------------------------------------------------------------------- |
| `AI_API_KEY`  | [Google AI Studio](https://aistudio.google.com/apikey) kaliti, tekin tarifi bor |
| `AI_MODELS`   | Modellar, eng yaxshisi birinchi. Limiti tugasa keyingisiga ötiladi              |
| `AI_BASE_URL` | Gemini örniga OpenAI-mos xizmat: OpenRouter, Groq yoki ichki Ollama             |

## Tekshirish

```bash
pnpm check                # lint, tiplar va testlar parallel; Docker ishlab turishi kerak
```

## Tuzilishi

`src/modules` ichida har soha alohida: `domain` sof qoidalar, `service.ts` tranzaksiya, ruxsat va audit, `schema.ts` jadvallar. Sayt, Excel, Telegram va AI bir xil servislar orqali ishlaydi. Batafsil: [docs/architecture.md](docs/architecture.md).

## Maxfiylik

Haqiqiy zavod fayllari repoga qöshilmaydi: `.env`, Excel fayllar va `data/` papkasi `.gitignore` bilan yopilgan. Repodagi barcha ma'lumot öylab topilgan.

## Litsenziya

[AGPL-3.0](LICENSE)
