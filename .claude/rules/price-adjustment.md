---
paths:
  - "apps/api/src/modules/price-adjustment/**"
  - "apps/web/app/artiklar/prisjustering/**"
  - "apps/web/components/price-adjustment/**"
  - "apps/web/lib/priceAdjustment*.ts"
  - "packages/shared/src/price-adjustment.ts"
  - "packages/db/src/schema/price-adjustment.ts"
  - "apps/api/test/price-adjustment*"
  - "apps/api/test/web-price-adjustment*"
---

# Prisjustering i bulk (migration 0256)

Spec `docs/superpowers/specs/2026-12-17-prisjustering-design.md`. Artiklar → **Prisjustering** (`/artiklar/prisjustering`), serie `PJ-` (`price_adjustment`).

## Modellen

- **En pristyp per justering** (`kind`: `supplier` = leverantörens katalograd med staffel, `standard`, `sales` = artikelns försäljningspris, `price_list`, `customer` = kundprisregel på **artikel** med **pris** — aldrig rabatt-%, gruppregler eller ställpriset). Procent (−99,99 … 1 000) eller belopp i radens egen valuta; belopp över flera valutor ⇒ 400 `price-adjustment-mixed-currencies`.
- **EN prisregel:** `adjustPrice`/`priceProblem`/`samePrice` i den rena `service/adjust-price.ts` (procenten rundas först till kolumnens fyra decimaler, sedan vald avrundning via shared `roundToDecimals`). Förhandsvisningen, sparandet och stale-kontrollen går alla genom den.
- **Priserna fryses när justeringen sparas** (`price_adjustment_rows.old_price/new_price` + snapshot av artikelnummer, benämning, partner). Sparandet räknar om urvalet och jämför mot klientens `rows[].oldPrice` — en avvikelse ⇒ 409 `price-adjustment-stale` med ny förhandsvisning, inget skrivet. `validFrom` = idag ⇒ genomförs i samma transaktion; senare ⇒ `planned`; tidigare ⇒ 400.
- **Radens nyckel** (`row_key`, `priceKey` i `price-selection.ts`) är den naturliga — (katalograd, från-antal), artikel, (prislista, artikel, från-antal), (kund, artikel, från-antal) — aldrig staffelradens id: leverantörskatalogens staffel ersätts som en mängd. Snapshot-kolumnerna har därför inga FK (bara `article_id`, set null).
- **"Manuellt vinner":** Genomför skriver ett pris bara om det fortfarande är `old_price`, Ångra bara om det fortfarande är `new_price` (fyra decimaler); annars `skipped`/`undo_skipped` med `reason` `changed` (annat pris) eller `removed` (raden finns inte). CHECK:ar låser utfallet mot skälet och statusens tidsstämplar.
- **Status:** `planned` → `applied` (Spara med idag, **Genomför nu**, jobbet; `applied_by` null = jobbet) | `cancelled`; `applied` → `undone`. Varje övergång under justeringens radlås (`lockAdjustment` FOR UPDATE).

## Skrivvägarna och låsordningen (`repository/price-writers.ts`)

- Justeringens rad först, sedan pristypens målrader **i id-ordning i en sats, före någon skrivning**: `articles` FOR NO KEY UPDATE (standard, sales); `article_suppliers` FOR NO KEY UPDATE och sedan staffelraderna FOR UPDATE — katalograden före staffeln som `updateArticleSupplier`; `price_list_rows`/`customer_prices` FOR UPDATE.
- **Standardpriset går genom `writeStandardCostInTx`** (injicerad i `app.ts`) — historikraden, `valid_from`-ordningen (0190) och `article.updated` kommer därifrån; aldrig en egen UPDATE av `standard_cost`. Försäljningspriset och katalogen litar på sina triggrar (historiken skrivs av databasen).
- **`lockArticleSalesPair` tas medvetet inte** (avsteg från `sales.md`): en justering kan röra 5 000 par, advisory-låsen ligger i den delade låstabellen, och skrivaren diffar aldrig en mängd — varje skrivning är en rads compare-and-set under radlåset.
- **Deadlock möjlig mot flerradsskrivare** i annan ordning (accepterat, inget återförsök): `updateArticleSupplier` med `isPrimary` låser sin rad och sedan artikelns andra katalograd, `applyOrderConfirmation` låser katalograder i artikelordning. Postgres avbryter en (40P01): användaren får ett fel och kan trycka igen, jobbet tar justeringen vid nästa körning. Bara en enradsskrivare möter alltid justeringen i samma ordning.
- En staffel som ersätts av en PATCH med `priceBreaks` exakt medan justeringen genomförs blir `removed` — accepterat fönster.
- **Egen ändring (0257, användaren 2026-12-17: "per artikel ska kunna frångå procenten eller beloppet man valt"; valen: eget värde i justeringens enhet, varje rad för sig):** `rows[].value` i `createPriceAdjustmentSchema` (samma `changeValueSchema` och procentgränser som justeringens, valfritt/null = justeringens). `create` räknar radens nya pris med `adjustPrice(old, method, eget, rounding)` efter stale-kontrollen; ett värde lika med justeringens lagras som null. `price_adjustment_rows.own_value` (ingen CHECK — raden vet inte metoden; servicen validerar) och `ownValue` i radvyn; Genomför/Ångra läser bara de frysta priserna, så jobbet behöver inget. Förhandsvisningen är oförändrad: webben räknar raderna själv med **spegeln** `adjustPrice`/`roundPrice`/`priceProblem` i `lib/priceAdjustment.ts` (`editedRow`, beteendejämförd mot API:ts i `web-price-adjustment.test.ts` — ändra båda). Fälten töms med förhandsvisningen när urvalet eller ändringen ändras, står kvar vid en ny Förhandsgranska av samma ändring och efter en 409 stale; **Ny med samma urval** tar inte med dem. Audit `created` bär `ownValueRows`.
- **Värdet** rundas till fyra decimaler redan i zod (`value` … `.transform(round4)`), så priserna räknas på det värde kortet visar.
- **Försenad:** en `planned` med `valid_from` före idag (jobbet har inte kunnat genomföra den — loggen säger varför) visas som *Planerad, försenad* (`statusLabel` i `lib/priceAdjustment.ts`). En avbruten justerings rader står kvar som `pending` i API:t och visas *Inte genomförd* (`rowOutcomeLabel`).
- **Ny med samma urval** (`?from=`): ett id tappas bara när registret lästes **helt** och inte har det; ett register läst i del (över 1 000, eller ett fel) behåller id:t och får ett eget alternativ med justeringens namn.
- **Menyn:** sidan står under Artiklar och dessutom under Försäljning och Inköp — en användare med bara Försäljning eller Inköp kan inte öppna Artiklar-modulen.
- **Midnatt:** sidan Ny räknar om Stockholmsdagen när man sparar (`dayHasChanged`) — en sida öppen över midnatt skulle annars säga Planera för ett datum servern genomför direkt.

## Bakgrundsjobbet

- `priceAdjustments.runDue()` i `company-schedulers.ts` 5-minuterslista (aldrig `buildApp`). `lockNextDue`: `status = 'planned' AND valid_from <= stockholmToday()` FOR UPDATE **SKIP LOCKED** — reservationen; en justering per transaktion; en som fallerar läggs i `failedIds` och nästa tas. Audit (`applied`, `scheduled: true`) skrivs efter commit och får inte fälla körningen.

## Behörigheter

- Modulen: läsa `office` (plus prisspärren), skriva `PRICE_ADJUSTMENT_WRITE`. Servicen prövar `PRICE_ADJUSTMENT_KIND_WRITE[kind]` på förhandsvisning, sparande, Genomför nu, Avbryt och Ångra (403 `price-adjustment-kind-forbidden`), med samma regel som pristypens egen skrivare: leverantörspris `articleCardWrite(["inkop"])`, standard- och försäljningspris `artiklar`, **prislista bara admin** (som `/price-lists/:id/rows`), kundpris `forsaljning`. Webbens spegel av tabellen ska hållas i takt.
- Förhandsvisningen är `readOnlySafe` (låst i `read-only-account.test.ts`).

## Tester

`price-adjustment-calc.test.ts` (den rena regeln), `price-adjustments.route.test.ts` (statusflödet, stale, överhoppade och ångrade, staffeln, valutor, negativt/för stort, för många, behörighet per pristyp, läskonto, jobbet med samtidiga körningar, historikraderna), `web-price-adjustment.test.ts` (webbens rena logik).
