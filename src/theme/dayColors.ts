/** Cor de cada dia do roteiro (rotas no mapa e números das paragens). Repete a partir do 8.º dia. */
export const DAY_COLORS = ['#0E7C86', '#7C3AED', '#EA580C', '#2563EB', '#DB2777', '#16A34A', '#B45309'];

export function dayColor(day: number): string {
  return DAY_COLORS[(day - 1) % DAY_COLORS.length];
}
