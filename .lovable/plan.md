# Stabil inloggning och Nolto som avsändare

## Vad jag har kontrollerat i dag

- Påslagna inloggningssätt: Google, Apple och e-post. Microsoft är inte påslaget och ingår inte i den här planen.
- Bluesky svarar som redo och presenterar sig redan som "Nolto", men utan logga.
- Mastodon registrerar sig redan som "Nolto" hos den server man loggar in via. Mastodon har inget fält för logga.
- Databasen slog i taket för läs- och skrivkapacitet igen i dag kl. 04:23 UTC. Samma sak hände 7 december, då inloggningar hängde i 35 sekunder och sedan misslyckades.
- Orsaken till trycket är mätt och ligger inte i inloggningskoden:
  - Körhistoriken för bakgrundsjobb är 728 MB av databasens 941 MB. Den har rader sedan 21 september trots att ett städjobb finns sedan 7 december.
  - En intern städning av svarsloggen för utgående anrop tar i snitt 13,8 sekunder per körning och står för den klart största delen av all databastid. Tabellen är 179 MB men innehåller 14 rader.
  - Två jobb körs varje minut. Ungefär vart åttonde försök har misslyckats (cirka 16 000 gånger vardera).
- Det jag inte kunde se: serverloggarna för inloggning var tomma när jag frågade, så jag kan inte peka ut en enskild krasch i dag. Kopplingen mellan krascherna och databastrycket bygger på händelsen 7 december och dagens larm.

## Del A – Få bort krascherna

1. Läs städfunktionen för körhistoriken och felmeddelandena från de misslyckade körningarna, så att orsaken är bekräftad innan något ändras.
2. Rätta städningen så att historiken bara behåller de senaste dagarna, och töm det gamla en gång. Det är driftloggar, inga användaruppgifter.
3. Krymp svarsloggen för utgående anrop så att den interna städningen blir snabb igen.
4. Kör integritetsunderhållet var femte minut i stället för varje minut. Leveransen till andra servrar lämnas på varje minut så att inlägg inte fördröjs.
5. Mät igen efter ett dygn. Om databasen fortfarande slår i taket visar jag kostnaden för en större storlek innan något byts.

## Del B – "Nolto" och mammuten i stället för Lovable

Texten på Googles och Apples sidor bestäms av vems konto inloggningen går genom. I dag används Lovables gemensamma konto för Google, därför står det Lovable. Det går inte att ändra från koden; det kräver Noltos egna konton hos Google och Apple. Jag kan inte skapa dem åt dig.

Google (du gör, jag guidar steg för steg):
1. Skapa en inloggningsklient i Google Cloud med appnamn Nolto, mammutloggan, domänen nolto.social samt länkar till integritetspolicy och villkor.
2. Lägg in den återgångsadress som visas under Användare → Inställningar → Inloggningsmetoder → Google → "Egna uppgifter".
3. Klistra in klient-id och hemlighet på samma sida. De ska aldrig skickas i chatten.
4. Sätt appen i produktionsläge hos Google. Google brukar granska loggan innan den visas; hur lång tid det tar har jag inte kontrollerat.

Apple:
- Namnet som visas kommer från registreringen hos Apple och kräver ett Apple-utvecklarkonto, som är ett betalt medlemskap. Jag kan inte se om Apple i dag går via Lovables eller egna uppgifter. Uppgifterna läggs in under Inloggningsmetoder → Apple och måste förnyas var sjätte månad.

Bluesky (jag gör):
- Lägg till mammutloggan i den beskrivning Nolto visar för Bluesky, så att loggan syns på godkännandesidan.

Övrigt (du gör):
- Standardadressen för inloggningslänkar pekar fortfarande på fediverse-career-newest.lovable.app. Ändra den till https://nolto.social under Användare → Inställningar → Avancerat.

## Del C – Gå igenom varje inloggningssätt

- Google och Apple: behåll dagens skyddade återgång. Den har redan "Försök igen" när servern är tillfälligt otillgänglig.
- Mastodon och Bluesky: ge återgången samma beteende, ett tydligt "Försök igen" vid tillfälligt fel i stället för att hela inloggningen måste göras om.
- E-post: samma tydliga felmeddelande och nytt försök när servern inte svarar i tid.
- Inget utseende ändras utöver felmeddelandena.

## Kontroll

- Automatiska tester för de nya återförsöken, med låtsad server. Inga riktiga mejl och inga påhittade konton mot den riktiga tjänsten.
- Jag kontrollerar att Google, Apple, Mastodon och Bluesky skickar vidare till rätt sida från nolto.social.
- Det sista steget, att godkänna med ett riktigt konto och se att det står Nolto, behöver du göra själv. Jag läser loggarna direkt efteråt.

## Tekniska detaljer

- Mätvärden: `cron.job_run_details` 728 MB, 269 611 rader, äldsta 2026-09-21, 34 669 misslyckade. `net._http_response` 179 MB, 14 levande rader, aldrig autovacuumad; pg_net 0.19.5, ttl 6 timmar. TTL-raderingen: 136 426 anrop, snitt 13,8 s.
- Jobb varje minut: `nolto-federation-delivery`, `nolto-privacy-maintenance`. Städjobbet `nolto-cron-history-retention` anropar `nolto_maintenance.prune_cron_history()`, som inte finns bland repo-migrationerna; definitionen läses först.
- Ändringarna görs som versionerad migration, körs genom `npm run test:fresh-install` och appliceras innan beroende kod. Inga grants breddas och RLS rörs inte.
- Bluesky: `logo_uri` i `atprotoMetadata` (`supabase/functions/_shared/atproto-policy.ts`) och i den publika `oauth-client-metadata.json`; PKCE/PAR/DPoP och DID-validering lämnas orörda.
- Återförsök: `src/pages/auth/AuthCallback.tsx`, `src/pages/auth/AtprotoCallback.tsx`, lösenordsinloggningen i `src/pages/auth/Auth.tsx`. Engångskoder får inte skickas två gånger; återförsök gäller bara fel innan servern tagit emot koden. MFA-spärren och samma-flik-återgången behålls.
- `SocialSignIn`, `socialLogin.ts` och `socialCallbackAuth.ts` ändras inte.
- Minnesposten om återgångsadress nämner fortfarande samverkan.se och rättas till nolto.social.
