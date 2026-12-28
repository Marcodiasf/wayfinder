# Wayfinder – Especificação da app de viagens

Documento de partida para construir a app com o Claude Code. Versão 1, dezembro de 2026.

## 1. Visão

App móvel para quem viaja. Permite planear roteiros por dias, reunir pontos de interesse, indicar os alojamentos, obter as melhores rotas e meios de transporte, e acompanhar em tempo real o que já foi explorado: pontos visitados e ruas percorridas. O visual deve ser apelativo e interativo.

## 2. Requisitos

### 2.1 Idiomas e unidades
- Português (Portugal), espanhol e inglês, com troca a qualquer momento.
- Sistema métrico (km, m) ou imperial (mi, ft), à escolha do utilizador.
- As respostas do agente IA seguem o idioma escolhido.

### 2.2 Criação da viagem
- Menu com número de dias, local de partida e destino.
- Várias viagens por utilizador.

### 2.3 Pontos de interesse
- Submenus onde se introduzem os pontos que se quer visitar.
- Adicionar ou retirar pontos a qualquer momento, com o roteiro a ser recalculado.
- Cada ponto tem categoria, cor e símbolo próprios:
  - Museus, restaurantes, monumentos, natureza, vida noturna, compras, outros.
  - Favoritos, com estado independente da categoria.
- Possibilidade de fixar um ponto a um dia específico.
- Estado **visitado/visto**, que muda o aspeto do ponto na lista e no mapa.

### 2.4 Agente IA
- Disponível em qualquer altura, a partir de qualquer ecrã.
- Sugere novos pontos de interesse com categoria e uma justificação curta.
- Reorganiza o roteiro quando se adicionam ou retiram pontos.
- Sugere o melhor meio de transporte por dia ou por troço (a pé, metro, autocarro, comboio, carro, bicicleta, táxi).

### 2.5 Alojamentos e rotas
- O utilizador indica onde fica alojado, podendo mudar de alojamento ao longo da viagem.
- A partir do alojamento, a app agrupa os pontos por dia e calcula a melhor rota diária, com início e fim junto ao alojamento.
- Para cada dia: ordem das paragens, distância, tempo, transporte recomendado.

### 2.6 Mapa interativo (núcleo da app)
- Depois de o roteiro estar pré-elaborado, é importado para um mapa interativo.
- O mapa mostra todos os pontos relevantes: alojamentos, pontos de interesse (com cor e símbolo da categoria) e as rotas de cada dia.
- Filtros por dia, por categoria, favoritos e visitados.
- Toque num ponto para ver detalhes e marcá-lo como visitado ou favorito.
- A posição do utilizador atualiza-se em tempo real.

### 2.7 Exploração da cidade em tempo real
- À medida que o utilizador percorre as ruas, a app regista o percurso e marca essas ruas no mapa, para mostrar as áreas já exploradas.
- Vista de progresso: percentagem de ruas ou de zonas exploradas por cidade.
- Pontos de interesse podem ser marcados como visitados manualmente e, opcionalmente, de forma automática quando o utilizador está perto do local.

## 3. Arquitetura proposta

| Camada | Escolha sugerida | Notas |
|---|---|---|
| App | React Native com Expo (ou Flutter) | Um só código para iOS e Android |
| Mapa | MapLibre com dados OpenStreetMap | Alternativas: Mapbox ou Google Maps SDK |
| GPS em segundo plano | Módulo de localização do Expo (ou geolocator em Flutter) | Exige permissões especiais |
| Ruas percorridas | Map matching (Valhalla, OSRM ou Mapbox Map Matching) | Liga o GPS às ruas reais e devolve os identificadores |
| Rotas e distâncias | OpenRouteService, Valhalla ou Google Directions | Para a ordem das paragens e os tempos |
| Servidor e dados | Supabase ou Firebase | Contas, viagens, sincronização |
| IA | API do Claude, chamada pelo teu servidor | Nunca colocar a chave dentro da app |
| Armazenamento local | SQLite ou base local da própria framework | Funcionar com pouca ou nenhuma ligação |

## 4. Modelo de dados (resumo)

- **Utilizador:** idioma, unidades.
- **Viagem:** nome, origem, destino, número de dias, datas.
- **Alojamento:** nome, morada, coordenadas, dias em que se aplica.
- **Ponto de interesse:** nome, coordenadas, categoria, favorito, visitado, dia fixado, notas.
- **Dia do roteiro:** número, lista ordenada de paragens, distância, tempo, transporte.
- **Percurso:** pontos GPS com data e hora.
- **Rua explorada:** identificador da rua no mapa, viagem, data da primeira passagem.

## 5. Fases de desenvolvimento

### Fase 1 – Base
- Estrutura da app, idiomas, unidades, criação de viagens.
- Lista de pontos com categorias, favoritos e visitados.
- Já existe um protótipo web com esta fase, que serve de referência de ecrãs e comportamento.

### Fase 2 – Mapa
- Mapa real com pontos, categorias e alojamentos.
- Pesquisa de locais por nome para obter coordenadas.

### Fase 3 – Roteiro e rotas
- Distribuição dos pontos por dia e ordenação a partir do alojamento.
- Rotas desenhadas no mapa e sugestão de transportes.

### Fase 4 – Agente IA
- Sugestões de pontos e reorganização do roteiro.
- Servidor intermédio que guarda a chave da API.

### Fase 5 – Exploração em tempo real
- Registo do GPS em segundo plano.
- Map matching e camada de ruas exploradas no mapa.
- Estatísticas de progresso por cidade.

### Fase 6 – Acabamento
- Contas e sincronização entre dispositivos.
- Modo offline, animações, ícones e publicação nas lojas.

## 6. Privacidade e permissões

- Pedir a localização só quando necessário e explicar porquê.
- Pedir a localização em segundo plano apenas quando o utilizador ativar o registo de percurso.
- Os percursos são dados sensíveis: guardá-los cifrados, permitir apagá-los e não os partilhar sem consentimento.
- Permitir exportar e eliminar todos os dados do utilizador.

## 7. Pontos de atenção

- O GPS contínuo gasta bateria: ajustar a frequência de leitura e parar quando o utilizador está parado.
- As lojas de apps analisam o uso de localização em segundo plano; é preciso justificá-lo.
- Os serviços de mapas, rotas e IA têm custos que crescem com o número de utilizadores; definir limites.
- A precisão do GPS em ruas estreitas é fraca; o map matching ajuda, mas não é perfeito.
- Em áreas sem ligação, guardar o percurso localmente e processá-lo depois.

## 8. Critérios de aceitação da primeira versão

- Criar uma viagem com dias, origem e destino.
- Adicionar e retirar pontos com categoria, favorito e visitado.
- Ver no mapa alojamentos, pontos e rotas por dia.
- Trocar idioma e unidades sem perder dados.
- Receber sugestões do agente IA e aceitá-las com um toque.
- Ver no mapa as ruas já percorridas durante a viagem.

## 9. Primeiro pedido para o Claude Code

> Cria um projeto React Native com Expo chamado Wayfinder, seguindo o ficheiro SPEC.md. Começa pela Fase 1: ecrãs de viagem e de pontos de interesse, com categorias coloridas, favoritos e visitados, suporte a português, espanhol e inglês, e troca entre métrico e imperial. Usa uma base de dados local e deixa o código organizado para acrescentar o mapa na Fase 2. Pergunta-me o que for ambíguo antes de escrever código.
