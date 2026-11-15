// Shared by the server (awarding XP) and the web app (drawing bars), so both agree on
// how much a task is worth and where each level starts.

export const EFFORT = {
  1: { label: 'Leve', xp: 10 },
  2: { label: 'Médio', xp: 25 },
  3: { label: 'Intenso', xp: 50 },
};

// A late task still counts, but only for half: finishing matters more than the date,
// and the date still has to matter.
export const LATE_FACTOR = 0.5;

export function taskXp(effort, late) {
  const base = (EFFORT[effort] ?? EFFORT[2]).xp;
  return late ? Math.round(base * LATE_FACTOR) : base;
}

export function goalBonus(target) {
  return Math.max(50, target * 10);
}

// Level n -> n+1 costs 100 + 50*(n-1). Early levels come fast, later ones ask for weeks.
export function xpToReach(level) {
  const n = level - 1;
  return 100 * n + 25 * n * (n - 1);
}

export function levelInfo(xp) {
  let level = 1;
  while (xpToReach(level + 1) <= xp) level++;
  const floor = xpToReach(level);
  const ceil = xpToReach(level + 1);
  return {
    level,
    xp,
    into: xp - floor,
    span: ceil - floor,
    toNext: ceil - xp,
    progress: (xp - floor) / (ceil - floor),
    title: levelTitle(level),
  };
}

const TITLES = [
  [1, 'Iniciante'],
  [3, 'Aprendiz'],
  [6, 'Praticante'],
  [10, 'Dedicado'],
  [15, 'Avançado'],
  [21, 'Especialista'],
  [28, 'Mestre'],
  [36, 'Lenda'],
];

export function levelTitle(level) {
  let title = TITLES[0][1];
  for (const [from, name] of TITLES) if (level >= from) title = name;
  return title;
}
