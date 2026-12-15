# PeȘine

Harta izocronelor feroviare din România. Proiect ISI, UPB 2026–2027.

## Structură

```
client/   Angular + ArcGIS Maps SDK for JavaScript
server/   Node.js + Express + TypeScript
```

## Rulare locală

```
docker compose up -d                       # PostgreSQL + PostGIS
cd server && cp .env.example .env && npm install
npm run db:setup                           # creează tabelele
npm run import:gtfs                        # importă cel mai nou zip din data/gtfs
npm run dev                                # http://localhost:3000/api/health
cd client && npm install && npm start      # http://localhost:4200
```

Un cont creat din aplicație devine administrator cu:

```
cd server && npm run make-admin -- email@exemplu.ro
```

## Chei ArcGIS

Cheile nu se pun în repo. Se copiază fișierele exemplu și se completează local:

```
cp client/src/environments/environment.example.ts client/src/environments/environment.ts
cp server/.env.example server/.env
```

## Resurse GIS

Mersul trenurilor: feed GTFS „Romanian Railway Operators”, conversie a datelor deschise Informatică Feroviară (OGL-ROU-1.0), cu trasee din OpenStreetMap (ODbL). https://mobilitydatabase.org/feeds/gtfs/mdb-3236, descărcare: https://jbb.ghsq.de/gtfs/ro-railway.gtfs.zip. O copie locală se păstrează în data/gtfs/ (nu e inclusă în repo).

Limite județe: geoBoundaries ROU ADM1 (CC BY 4.0), copie în data/judete.geojson. https://www.geoboundaries.org/api/current/gbOpen/ROU/ADM1/

Straturi ArcGIS Online (hosted feature layers): gari (puncte), linii (polilinii), judete (poligoane).
