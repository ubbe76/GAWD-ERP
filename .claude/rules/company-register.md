---
paths:
  - "apps/api/src/modules/system/**/company-register*"
  - "apps/web/app/system/foretagsregistret/**"
  - "apps/web/components/partners/Company*"
  - "apps/web/components/system/CompanyRegister*"
  - "apps/web/lib/companyRegister.ts"
  - "packages/shared/src/company-register.ts"
  - "packages/shared/src/org-number.ts"
  - "apps/api/test/company-register*"
---

# Företagsregistret (SCB)

- **Källan** är SCB:s allmänna företagsregister (`https://apiafr.scb.se/openapi.json`, gratis, API-nyckel per person via BankID, 5 anrop/s, uppdateras ~04:00). Bara `company-register.ts` anropar SCB; inget av svaret lagras och inget slås upp utan att någon trycker **Sök**/**Slå upp**.
- **Nyckeln** `company_register_api_key` är en hemlighet (`SECRET_SETTING_KEYS`). `redirect: "error"` — en omdirigering skulle bära nyckeln vidare. Loggen får aldrig sökvägen (en enskild firmas nummer är ett personnummer) eller `err.message`; därför är våra egna `/company-register/search` och `/company` POST med `readOnlySafe` — gawd loggar adresser utan frågesträng (`request-log.ts`), men en proxy framför skriver ut hela.
- **Versaler** görs om till vanlig skrivning (`capitals.ts`) i namn, gata och ort, bara när hela texten är versal. En förkortning som går att läsa som ett ord (ABC) blir Abc; jämförelsen på kortet bryr sig inte om skiftläget.
- **Numret prövas före anropet** (`parseCompanyQuery`: längd, Luhn; `SE…01` godtas), även utan nyckel. `normalizeOrgNumber`/`isValidOrgNumber` bor i shared `org-number.ts` och delas med fakturaskanningen. SCB:s id har tolv siffror: 16 för juridiska personer (tredje siffran ≥ 2), annars provas 19 och 20.
- **Namn är prefixsökning på det registrerade namnet**, så `nameVariants` frågar efter både "X AB" och "X Aktiebolag" och efter "X" bara när ingen av dem finns. Ett namn utan två bokstäver/siffror skickas aldrig: `..` i sökvägen skulle fråga efter hela registret.
- **Varningar är bara det man måste agera på** (BolStat, inte verksamt). Moms och F-skatt är uppgifter — en kommun saknar F-skatt utan att något är fel. VAT-numret är uträknat; en momsgrupp har ett eget.
- **Webben:** `CompanySearch` ligger inne i andra formulär: knapparna är `type="button"`, Enter söker, och `onChange` stoppas så att kortet inte räknas som ändrat. På kortet heter knappen **Slå upp** — **Kontrollera** är Peppol-knappen på samma flik. Den visas inte för privatperson eller annat land.
- Behörighet: `forsaljning` eller `inkop`, inställningen admin. Test: `company-register.test.ts` (fejkad fetch; `test/setup.ts` vägrar scb.se).
