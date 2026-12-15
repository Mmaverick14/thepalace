# The Palace – starter project

Základ veřejného webu a serverové aplikace pro FiveM podnik The Palace.

## Požadavky
- Node.js 20 nebo novější
- npm

## Spuštění
1. Rozbal projekt.
2. Otevři složku ve VS Code.
3. V terminálu spusť `npm install`.
4. Zkopíruj `.env.example` jako `.env`.
5. Vygeneruj dlouhý náhodný `SESSION_SECRET`.
6. Pro lokální náhled spusť `npm run dev`.
7. Otevři `http://localhost:3000`.

## Discord OAuth konfigurace
V Discord Developer Portal vytvoř OAuth2 aplikaci a nastav redirect URL přesně podle `DISCORD_REDIRECT_URI`.
Doplň do `.env`:
- `DISCORD_CLIENT_ID`
- `DISCORD_CLIENT_SECRET`
- `DISCORD_REDIRECT_URI`
- `DISCORD_GUILD_ID`
- `DISCORD_ALLOWED_ROLE_IDS` (ID rolí oddělená čárkou)

Pro mapování konkrétních Discord rolí na interní oprávnění přidej `DISCORD_ROLE_MAP` ve formátu:
`ROLE_ID:Owner,ROLE_ID:Manager,ROLE_ID:Employee`
Příkladové názvy jsou pouze ilustrativní; použij skutečná ID rolí ze serveru The Palace.
OAuth scopes jsou `identify` a `guilds.members.read`. Uživatel musí být členem nastaveného Discord serveru a mít jednu z povolených rolí.

## Důležité před nasazením
- Nepoužívej výchozí MemoryStore pro produkční Express sessions; nastav trvalé session úložiště.
- Použij HTTPS a bezpečné cookies.
- Doplň CSRF ochranu pro formuláře měnící data.
- Doplň validaci vstupů a serverové oprávnění pro každý administrační endpoint.
- Připrav zálohování databáze a audit citlivých změn.
- Nikdy nevkládej Discord Client Secret do frontendového JavaScriptu.
- Rezervace a objednávky v tomto základu jsou pouze počáteční endpointy; jejich administrační workflow a Discord notifikace je nutné doprogramovat.

## Aktuální stav
Je připravený veřejný prezentační web, Discord OAuth základ, databázové tabulky a několik chráněných API endpointů. Zaměstnanecký a management dashboard, plná správa dat, objednávkový formulář, Discord webhooky a produkční session store jsou další vývojové kroky.
