# Noltos Matrix-server

Synapse körs i en Cloudflare Container. Element Web levereras som statiska filer från samma Worker. Adressen i Matrix blir `@namn:nolto.social`. API:t finns på `matrix.nolto.social` och webbklienten på `chat.nolto.social`. Bara sökvägen `nolto.social/.well-known/matrix/*` går före Noltos befintliga gateway.

Under **Meddelanden → Matrix** kan en användare öppna sin Matrix-inkorg eller ange en mottagares fullständiga Matrix-adress. Element ber användaren logga in via Nolto. Synapse använder Noltos befintliga OAuth-flöde med S256 och behörigheten `read:accounts`. Användarens beständiga konto-ID binder identiteten. Det första användarnamnet föreslår en Matrix-adress och ett senare namnbyte behåller den kopplingen. Privata rum får kryptering som standard. Noltos lokala kontakter, blockeringar, meddelanden och OpenPGP-nycklar överförs aldrig till Matrix.

## Första installation

1. Aktivera Workers Paid och R2 på kontot som äger zonen. Skapa en privat R2-bucket, exempelvis `nolto-matrix-media`, med en S3-nyckel som har **Object Read & Write** enbart för den bucketen. Spara S3-slutpunkten från R2. Bilagor skrivs synkront till bucketen innan en uppladdning bekräftas.
2. Skapa en egen databas i Noltos Supabase-projekt med en administrativ **direktanslutning eller sessionsanslutning** i `psql`. Kör följande en gång med autocommit. Ange rollens lösenord i den interaktiva prompten. Matrix använder högst fyra samtidiga poolanslutningar. Synapse kräver UTF-8 och C-lokalisering.

   ```sql
   CREATE ROLE nolto_matrix LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE CONNECTION LIMIT 6;
   \password nolto_matrix
   GRANT nolto_matrix TO postgres;
   CREATE DATABASE nolto_matrix OWNER nolto_matrix TEMPLATE template0
     ENCODING 'UTF8' LOCALE_PROVIDER libc LC_COLLATE 'C' LC_CTYPE 'C';
   REVOKE ALL ON DATABASE nolto_matrix FROM PUBLIC;
   ```

   Kontrollera att rollen kan ansluta till just `nolto_matrix` över TLS från driftmiljön. Använd port 5432, fullständig certifikatkontroll och vid behov Supabases rotcertifikat. Med sessionspoolern används `nolto_matrix.PROJEKTREFERENS`. Databasen ligger utanför projektets PostgREST-API. Den delar CPU, minne och disk med Nolto. Följ projektets resursanvändning under piloten.
3. Kör från repots rot med Python 3, Node, Docker och en Wrangler-inloggning på rätt konto. Installationsskriptet registrerar klienten hos Nolto och skapar en ny signeringsnyckel. Filen innehåller serverns identitet och alla driftuppgifter. Spara en krypterad säkerhetskopia och använd samma fil vid varje ny driftsättning.

   ```sh
   mkdir -p "$HOME/.config/nolto"
   python3 deploy/matrix/setup-secrets.py "$HOME/.config/nolto/matrix-worker.json"
   npm --prefix deploy ci
   sh deploy/matrix/prepare-element.sh
   deploy/node_modules/.bin/wrangler deploy --config deploy/matrix/wrangler.jsonc \
     --secrets-file "$HOME/.config/nolto/matrix-worker.json"
   ```

   Element hämtas från den versionslåsta releasen och kontrollsumman verifieras. En namngiven Durable Object-instans styr en enda Synapse-process. PostgreSQL lagrar rum, händelser och sessionsuppgifter. R2 lagrar media. Den lokala containerdisken är tillfällig.

## Aktivering och kontroll

Vid en ny installation eller återställning, sätt `MATRIX_PUBLISHED=false` före första driftsättningen. Det låter operatören prova servern direkt. Kontrollera `https://matrix.nolto.social/_matrix/client/versions`, `/_matrix/client/v3/login` och `/_matrix/key/v2/server`. Öppna sedan `https://chat.nolto.social` och använd två godkända testkonton för inloggning, en krypterad direktchatt och en bilaga. Starta om containern och kontrollera samma Matrix-ID, federationsnyckel, meddelande och bilaga. Säkerhetskopiera databasen med `pg_dump` och prova återläsning tillsammans med mediebucket och signeringsnyckel.

Sätt `MATRIX_PUBLISHED` till `"true"` i `wrangler.jsonc` och driftsätt samma Worker igen. Kontrollera att båda discovery-adresserna ger JSON. Verifiera ett meddelande i båda riktningarna med en mottagare på en annan Matrix-server. Den publicerade servern får en hälsokontroll var femte minut så att federationsköer kan arbeta mellan besöken. När Noltos webbändring är publicerad visar inkorgen Matrix-fliken automatiskt.

## Förvaltning

Noltos produktionscontainer körs i Cloudflares region `WEUR`. Serverns signeringsnyckel, sessionshemligheter och lösenord för databasrollen finns även i Supabase Vault under `nolto_matrix_server_identity_v1`. Återanvänd dessa värden när servern återställs. Om åtkomsten till R2 eller Noltos OAuth-klient behöver ersättas, använd samma mediebucket, behörighet och återanropsadress som vid installationen.

Matrix har egna enheter, sessioner, återställningsnycklar och blockeringar. En återkallad Nolto-inloggning stoppar nästa SSO-inloggning. För att även stänga en användares befintliga Matrix-sessioner behöver operatören inaktivera Matrix-kontot i Synapse. Hantera därför också avstängnings- och raderingsärenden där. Synapses administrations-API är tillgängligt inifrån containern. Vid medieradering behöver motsvarande objekt och miniatyrer även rensas ur R2. S3-leverantören implementerar lagring och hämtning. Andra federerade servrar och redan anslutna klienter kan ha egna kopior.

För att ta bort valet ur Noltos gränssnitt, sätt `MATRIX_PUBLISHED=false` och driftsätt igen. Befintliga Matrix-klienter kan fortfarande använda API-adressen. En full avstängning kräver även att Matrix-trafiken stoppas. Bevara databas, media och signeringsnyckel under avvecklingen.
