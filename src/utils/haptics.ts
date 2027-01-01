import * as Haptics from 'expo-haptics';

/**
 * Vibrações curtas que confirmam ações. Nunca lançam erro
 * (alguns telemóveis não têm motor de vibração ou têm-no desligado).
 */
export const haptics = {
  /** Escolher uma opção (dia, separador, filtro). */
  select: () => void Haptics.selectionAsync().catch(() => undefined),
  /** Toque ligeiro (favorito, abrir um cartão). */
  light: () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined),
  /** Ação importante (começar/parar a exploração). */
  medium: () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined),
  /** Algo conseguido (visitado, medalha). */
  success: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined),
};
