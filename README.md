# Wayfinder

App de viagens em React Native com Expo (SDK 58). Especificação completa em [`SPEC.md`](./SPEC.md).

**Estado:** Fase 1 concluída: viagens, pontos de interesse, alojamentos, idiomas e unidades, com base de dados local.

## Arrancar

```bash
npm install
npx expo start          # depois: a (Android), i (iOS) ou w (web)
```

A app usa `expo-sqlite`, `expo-router` e `expo-localization`, que fazem parte do Expo Go, por isso pode ser testada diretamente no Expo Go.

```bash
npm test                # testes de domínio e da base de dados (Node, sem telemóvel)
npm run typecheck       # TypeScript da app e dos testes
```

## O que a Fase 1 faz

- **Viagens:** nome, partida, destino, número de dias e data de início opcional. Com a data, cada dia mostra a sua data. Pode haver várias viagens. Se reduzires os dias, os pontos fixados em dias que deixam de existir ficam sem dia e os alojamentos são ajustados.
- **Pontos de interesse:** nome, categoria (com cor e símbolo), favorito, visitado, morada, dia fixado e notas. Marcar como favorito ou visitado diretamente na lista. Pesquisa sem acentos e filtros por estado, categoria e dia.
- **Alojamentos:** vários por viagem, cada um com o intervalo de dias em que se aplica. Avisos para dias sem alojamento ou com mais de um.
- **Dias:** pré-visualização do roteiro (alojamento e pontos fixados em cada dia, e pontos ainda sem dia).
- **Definições:** português (Portugal), espanhol e inglês; sistema métrico ou imperial; distância para marcar automaticamente como visitado (para a Fase 5). Na primeira execução, o idioma e as unidades seguem o dispositivo.

## Organização

```
src/
  app/                    Ecrãs (Expo Router, um ficheiro por rota)
    index.tsx             Lista de viagens
    settings.tsx          Definições
    trips/new.tsx
    trips/[tripId]/       Detalhe (separadores Pontos/Alojamentos/Dias), edição, pontos e alojamentos
  components/             Componentes de interface (ui/, forms/, trip/, CategoryIcon, PoiRow…)
  db/
    migrations.ts         Esquema versionado (PRAGMA user_version)
    repositories/         Acesso a dados: trips, pois, lodgings, settings
    types.ts              Interface `Db` (subconjunto do expo-sqlite, testável em Node)
  domain/                 Lógica pura sem React: tipos, categorias, unidades, datas, validação, filtros
  i18n/                   i18next + traduções (pt-PT é a referência; chaves tipadas)
  settings/               Contexto de definições (idioma, unidades)
  theme/                  Cores claras/escuras, espaçamentos
tests/                    Testes com node:test e node:sqlite
```

Regras seguidas:
- Distâncias guardadas sempre em metros; a conversão para km/mi só acontece em `domain/units.ts`, na apresentação. Trocar de unidades ou idioma nunca altera os dados.
- Todo o texto visível vem das traduções; um teste garante que as três línguas têm as mesmas chaves.
- Os repositórios recebem uma interface `Db`, por isso a mesma lógica SQL é testada em Node.

## Preparação para a Fase 2 (mapa)

- Pontos e alojamentos já têm `latitude`/`longitude` (opcionais) na base de dados e `coordinates` no modelo. A pesquisa de locais só tem de as preencher.
- `CATEGORIES` (cor + ícone Ionicons) e `CategoryIcon` (incluindo o aspeto de visitado) servem também para os marcadores.
- `PoiFilter` / `filterPois` já cobrem os filtros que o mapa pede: dia, categoria, favoritos e visitados.
- O detalhe da viagem tem um tipo `Tab`; o mapa entra como novo separador.
- `lodgingForDay` indica o alojamento de partida de cada dia (base da Fase 3).
- Novas tabelas entram como novas entradas em `MIGRATIONS` (previstas: `itinerary_days`, `track_points`, `explored_streets`).

O MapLibre (`@maplibre/maplibre-react-native`) tem código nativo e não corre no Expo Go: a partir da Fase 2 é preciso uma *development build* (`npx expo run:android` / `run:ios` ou `eas build --profile development`).

## Web

A web serve só para pré-visualizar. O `metro.config.js` já tem a configuração que o `expo-sqlite` pede (ficheiros `.wasm` e cabeçalhos COOP/COEP). Para publicar na web, o servidor tem de enviar os mesmos cabeçalhos.
