# Wayfinder

App de viagens em React Native com Expo (SDK 58). Especificação completa em [`SPEC.md`](./SPEC.md).

**Estado:** Fases 1 a 4 concluídas e Fase 5: viagens, pontos, alojamentos, idiomas e unidades (Fase 1); mapa interativo e pesquisa de locais (Fase 2); roteiro automático e rotas por dia (Fase 3); agente IA (Fase 4); ruas percorridas e percentagem explorada (Fase 5). Só Android, por agora.

## Arrancar

A partir da Fase 2 a app usa o MapLibre, que tem código nativo e **não corre no Expo Go**. Usa-se uma *development build*: uma versão de desenvolvimento da app, instalada uma vez no telemóvel Android.

### 1. Gerar e instalar a development build (só quando mudam módulos nativos)

```bash
npm install
npx eas-cli@latest login          # conta Expo gratuita
npx eas-cli@latest build --profile development --platform android
```

No fim, o EAS mostra um link e um código QR para descarregar o APK. Abre-o no telemóvel e instala-o (o Android pede para permitir instalar apps desta origem).

### 2. Desenvolver no dia a dia

```bash
npx expo start
```

Abre a app **Wayfinder** instalada no telemóvel (não o Expo Go) e lê o código QR, ou escolhe o servidor na lista. As alterações em código JavaScript aparecem logo, sem novo build. Só é preciso repetir o passo 1 quando se acrescenta ou atualiza um módulo nativo.

### Versão independente (sem PC)

Para usar a app na rua sem o `npx expo start`: `npx eas-cli@latest build --profile preview --platform android`.
Instala-se ao lado da de desenvolvimento como **Wayfinder (beta)** (`app.config.js` muda o identificador). Tem os seus próprios dados.
As chaves do `.env.local` não vão para o EAS: guardam-se uma vez com `eas env:create --environment preview ...` (ver a conversa da Fase 5 ou a documentação do EAS).

### Testes

```bash
npm test                # domínio, base de dados, geografia e pesquisa de locais (Node, sem telemóvel)
npm run typecheck       # TypeScript da app e dos testes
```

## O que a Fase 1 faz

- **Viagens:** nome, partida, destino, número de dias e data de início opcional. Com a data, cada dia mostra a sua data. Pode haver várias viagens. Se reduzires os dias, os pontos fixados em dias que deixam de existir ficam sem dia e os alojamentos são ajustados.
- **Pontos de interesse:** nome, categoria (com cor e símbolo), favorito, visitado, morada, dia fixado e notas. Marcar como favorito ou visitado diretamente na lista. Pesquisa sem acentos e filtros por estado, categoria e dia.
- **Alojamentos:** vários por viagem, cada um com o intervalo de dias em que se aplica. Avisos para dias sem alojamento ou com mais de um.
- **Dias:** pré-visualização do roteiro (alojamento e pontos fixados em cada dia, e pontos ainda sem dia).
- **Definições:** português (Portugal), espanhol e inglês; sistema métrico ou imperial; distância para marcar automaticamente como visitado (para a Fase 5). Na primeira execução, o idioma e as unidades seguem o dispositivo.

## O que a Fase 2 faz

- **Mapa da viagem** (botão «Ver no mapa» no detalhe da viagem): pontos com a cor e o símbolo da categoria, estrela nos favoritos, aspeto esbatido nos visitados e alojamentos com um marcador próprio. Enquadra tudo automaticamente.
- **Filtros no mapa**: os mesmos da lista (favoritos, visitados ou por visitar, categorias, dia).
- **Toque num marcador**: cartão com detalhes, distância ao alojamento (do dia fixado ou o mais próximo), favorito, visitado e editar.
- **A minha localização**: a autorização só é pedida quando tocas no botão; a posição atualiza-se em tempo real.
- **Pesquisa de locais** nos formulários de pontos e alojamentos: preenche nome, morada e coordenadas; num ponto novo sugere a categoria a partir das etiquetas do OpenStreetMap.

Serviços usados (gratuitos, sem chave):
- Mapa base: [OpenFreeMap](https://openfreemap.org) (`src/services/mapStyle.ts`).
- Pesquisa: [Nominatim](https://nominatim.org) do OpenStreetMap (`src/services/geocoding.ts`). As regras de uso obrigam a: no máximo 1 pedido por segundo, User-Agent que identifica a app, pesquisa só quando o utilizador pede (sem autocompletar) e cache de resultados. Tudo isto já está implementado.

Para trocar para MapTiler ou Mapbox basta mudar estes dois ficheiros.

## O que a Fase 3 faz

- **Roteiro automático** (separador Dias): os pontos fixados ficam no seu dia; os outros são distribuídos pelos dias, agrupando os que estão perto e com um número de paragens equilibrado. Para mudar um ponto de dia, fixa-o.
- **Ordem das paragens**: o percurso mais curto com início e fim no alojamento desse dia.
- **Para cada dia**: paragens numeradas, distância e tempo de cada troço e do dia, e transporte sugerido (a pé, bicicleta, táxi ou carro, conforme as distâncias), que podes mudar.
- **Rotas no mapa**: uma linha por dia, com a cor do dia. Ao filtrar um dia, os marcadores mostram a ordem das paragens.
- **Rotas reais pelas ruas** com o [OpenRouteService](https://openrouteservice.org) (plano gratuito: 2.000 rotas por dia). As rotas ficam guardadas no telemóvel durante 30 dias, para gastar menos pedidos e funcionarem sem rede. Sem chave, a app mostra estimativas (linha tracejada).

### Configurar a chave do OpenRouteService

1. Cria uma conta gratuita em [account.heigit.org](https://account.heigit.org) (a HeiGIT mantém o OpenRouteService) e, no painel, em *Tokens*, cria um token do plano *Standard*.
2. Na pasta do projeto, copia `.env.example` para `.env.local` e cola a chave a seguir a `EXPO_PUBLIC_ORS_API_KEY=`.
3. Pára e volta a arrancar o `npx expo start` (as variáveis só são lidas no arranque).

O `.env.local` não vai para o Git. Atenção: a chave fica dentro da app; na Fase 4 passa para o servidor intermédio.

## O que a Fase 4 faz

- **Assistente IA** (ícone ✨ no detalhe da viagem e no mapa), sempre no idioma escolhido:
  - **Sugerir pontos**: 5 a 8 sítios novos com categoria e justificação; **Adicionar** cria o ponto e procura logo a localização.
  - **Rever o roteiro**: propõe mudanças de dia com o motivo; **Aplicar** fixa o ponto nesse dia e o roteiro recalcula-se.
  - **Transportes**: conselho por dia, incluindo metro, autocarro e comboio; **Usar** aplica o transporte ao dia.
  - **Conversa livre** sobre a viagem.
- A app nunca tem a chave da API do Claude: chama uma função no Supabase (`supabase/functions/agent/index.ts`) que a guarda como segredo. As notas dos pontos não são enviadas.

### Configurar o agente IA

1. **API do Claude**: em [console.anthropic.com](https://console.anthropic.com) cria uma conta, carrega crédito e cria uma chave (*API Keys*). Convém definir um limite de gastos mensal (*Limits*).
2. **Supabase**: em [supabase.com](https://supabase.com) cria um projeto gratuito.
3. **Segredo**: no projeto, *Edge Functions → Secrets*, acrescenta `ANTHROPIC_API_KEY` com a chave do passo 1.
4. **Função**: *Edge Functions → Deploy a new function → Via Editor*, dá-lhe o nome `agent`, apaga o código de exemplo, cola o conteúdo de `supabase/functions/agent/index.ts` e faz *Deploy*.
5. **App**: em `.env.local` preenche `EXPO_PUBLIC_AGENT_URL` (o endereço que o Supabase mostra para a função, `https://<projeto>.supabase.co/functions/v1/agent`) e `EXPO_PUBLIC_SUPABASE_KEY` (*Settings → API Keys*, chave *publishable*). Depois `npx expo start --clear`.

Depois do *Deploy*, abre a função (*Details*) e **desliga *Verify JWT***: a própria função verifica a chave *publishable* com o `withSupabase`.
O modelo por omissão é `claude-sonnet-5-6`; para trocar, acrescenta o segredo `AGENT_MODEL`.

## O que a Fase 5 faz (versão simples)

- **Explorar** (botão verde no mapa da viagem): regista o percurso em segundo plano, com o ecrã desligado ou a app fechada. O Android mostra uma notificação permanente enquanto a exploração está ligada.
- **Ruas exploradas**: no mapa, as ruas por onde passaste ficam pintadas a verde (traço largo e semitransparente que acompanha o zoom). Mostra também a distância explorada.
- **Marcação automática**: os pontos por onde passas, dentro do raio escolhido nas definições, ficam marcados como visitados (pode desligar-se).
- **Bateria**: só recebe posições quando há deslocação (10 m); leituras imprecisas (> 35 m) são ignoradas; troços com velocidade de carro ou saltos de GPS não contam.
- **Privacidade**: aviso antes de pedir a localização "sempre"; os percursos ficam só no telemóvel; podem apagar-se por viagem (no mapa) ou todos (definições). Não são enviados ao assistente.

**Ruas reais e percentagem (Fase 5 completa):**
- A app descarrega uma vez as ruas da **zona da viagem** (caixa à volta dos pontos, alojamentos e percurso, com margem de 400 m e no máximo 3,5 km de lado) a partir do OpenStreetMap ([Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API)), e guarda-as no telemóvel durante 60 dias. Um pedido por zona, dentro das regras de uso.
- Cada rua é dividida em troços de ~25 m; um troço fica explorado quando o percurso passou a menos de 20 m. O sombreado passa a seguir a **rua verdadeira** e o mapa mostra a **percentagem das ruas da zona** já percorridas (contorno tracejado = zona).
- As ruas exploradas ficam registadas em `explored_streets` (identificador OSM, nome, data da primeira passagem).
- Contam as vias que se percorrem a pé (ruas, praças, caminhos, escadas); autoestradas, acessos privados e passeios desenhados à parte ficam de fora.

Ainda por fazer: cifrar os percursos na base local (previsto para a Fase 6, com o SQLCipher do expo-sqlite).

Esta fase acrescentou módulos nativos (`expo-task-manager`, localização em segundo plano): **é preciso gerar e instalar uma nova development build**.

## Novo visual (simples e moderno)

- **Separadores**: Viagens, Conquistas e Perfil (definições). Tema automático claro/escuro; títulos e números em Space Grotesk.
- **Ecrã inicial**: cartão em destaque com a viagem a decorrer (ou a próxima), o plano de hoje, a próxima paragem e o anel de progresso; as outras viagens numa lista compacta.
- **Viagem = mapa**: o mapa ocupa o ecrã inteiro. Em baixo há um painel que se arrasta: dias ("Todos", "Dia 2 · hoje"…), resumo do dia (distância, tempo, transporte, próxima paragem), botão **Explorar** e, aberto, as listas de Pontos, Dias e Estadias. Escolher um dia filtra o mapa e mostra a rota numerada.
- **Gestos**: num ponto, deslizar para a direita marca-o como visitado; para a esquerda escolhe o dia. Aparece um aviso com **Anular** e quanto falta para a medalha «Colecionador». Vibração ligeira nos toques.
- **Conquistas**: nível de explorador pelos km explorados, estatísticas (km, ruas, pontos visitados, dias seguidos), 9 medalhas com progresso e a percentagem explorada de cada viagem. Tudo calculado no telemóvel (`domain/achievements.ts`).
- **Atualizações sem reinstalar** (`expo-updates`): depois de instalada uma build com este módulo, as alterações só de código chegam à versão beta com `npx eas-cli@latest update --channel preview --environment preview --message "..."`.

Módulos nativos novos (reanimated, gesture-handler, svg, haptics, expo-updates): **é preciso gerar e instalar novas builds** (development e preview).

## Organização

```
src/
  app/                    Ecrãs (Expo Router, um ficheiro por rota)
    (tabs)/               Separadores: index (viagens), achievements (conquistas), settings (perfil)
    trips/new.tsx
    trips/[tripId]/       Viagem (mapa + painel), agente, edição, pontos e alojamentos
  components/             Componentes de interface (ui/, forms/, trip/, CategoryIcon, PoiRow…)
  db/
    migrations.ts         Esquema versionado (PRAGMA user_version)
    repositories/         Acesso a dados: trips, pois, lodgings, settings
    types.ts              Interface `Db` (subconjunto do expo-sqlite, testável em Node)
  domain/                 Lógica pura sem React: tipos, categorias, unidades, datas, validação, filtros, geografia, roteiro
  services/               Serviços externos: estilo do mapa, pesquisa de locais, rotas e agente IA
  i18n/                   i18next + traduções (pt-PT é a referência; chaves tipadas)
  settings/               Contexto de definições (idioma, unidades)
  tracking/               Tarefa de GPS em segundo plano e início/fim da exploração
  theme/                  Cores claras/escuras, espaçamentos
tests/                    Testes com node:test e node:sqlite
supabase/functions/agent/ Servidor do agente IA (Supabase Edge Function, Deno)
```

Regras seguidas:
- Distâncias guardadas sempre em metros; a conversão para km/mi só acontece em `domain/units.ts`, na apresentação. Trocar de unidades ou idioma nunca altera os dados.
- Todo o texto visível vem das traduções; um teste garante que as três línguas têm as mesmas chaves.
- Os repositórios recebem uma interface `Db`, por isso a mesma lógica SQL é testada em Node.

## Próximos passos

- **Fase 6**: contas e sincronização (Supabase), cifrar a base local, modo offline, ícones e publicação. Na Google Play, a localização em segundo plano exige uma declaração e um vídeo a mostrar a funcionalidade.

## Web

A web serve só para pré-visualizar os ecrãs que não usam o mapa. O `metro.config.js` já tem a configuração que o `expo-sqlite` pede (ficheiros `.wasm` e cabeçalhos COOP/COEP). Para publicar na web, o servidor tem de enviar os mesmos cabeçalhos.
