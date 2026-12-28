/**
 * Estilos do mapa base. OpenFreeMap: mapas vetoriais com dados OpenStreetMap,
 * gratuitos e sem chave. Para mudar de fornecedor (MapTiler, Mapbox…), troca estes URLs.
 */
export const MAP_STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/liberty';
export const MAP_STYLE_DARK = 'https://tiles.openfreemap.org/styles/dark';

export function mapStyleFor(dark: boolean): string {
  return dark ? MAP_STYLE_DARK : MAP_STYLE_LIGHT;
}
