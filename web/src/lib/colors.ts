// The eight area hues, in a fixed order that keeps neighbours apart for colour-blind eyes.
// Each has its own dark-surface step; a new area takes the next unused slot.
export const AREA_COLORS = [
  { name: 'Azul', light: '#2a78d6', dark: '#3987e5' },
  { name: 'Laranja', light: '#eb6834', dark: '#d95926' },
  { name: 'Água', light: '#1baf7a', dark: '#199e70' },
  { name: 'Amarelo', light: '#eda100', dark: '#c98500' },
  { name: 'Rosa', light: '#e87ba4', dark: '#d55181' },
  { name: 'Verde', light: '#008300', dark: '#2f9a2f' },
  { name: 'Violeta', light: '#6250d6', dark: '#9085e9' },
  { name: 'Vermelho', light: '#e34948', dark: '#e66767' },
];

const NEUTRAL = { light: '#85837d', dark: '#8b8a85' };

export function tint(hex: string | null | undefined, dark: boolean) {
  if (!hex) return dark ? NEUTRAL.dark : NEUTRAL.light;
  const slot = AREA_COLORS.find((c) => c.light.toLowerCase() === hex.toLowerCase());
  return slot ? (dark ? slot.dark : slot.light) : hex;
}

export function nextColor(used: string[]) {
  const taken = new Set(used.map((c) => c.toLowerCase()));
  return (AREA_COLORS.find((c) => !taken.has(c.light)) ?? AREA_COLORS[used.length % AREA_COLORS.length]).light;
}
