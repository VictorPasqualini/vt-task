import type { AppState } from '../types';

export interface Achievement {
  id: string;
  title: string;
  hint: string;
  progress: number;
  goal: number;
}

export function achievements({ stats }: AppState): Achievement[] {
  const areasWithXp = Object.values(stats.areaXp).filter((xp) => xp > 0).length;
  return [
    { id: 'first', title: 'Primeiro passo', hint: 'Conclua sua primeira atividade', progress: stats.done, goal: 1 },
    { id: 'ten', title: 'Dezena', hint: 'Conclua 10 atividades', progress: stats.done, goal: 10 },
    { id: 'streak3', title: 'Embalado', hint: '3 dias seguidos concluindo algo', progress: stats.bestStreak, goal: 3 },
    { id: 'streak7', title: 'Semana cheia', hint: '7 dias seguidos', progress: stats.bestStreak, goal: 7 },
    { id: 'ontime', title: 'Pontual', hint: '20 atividades no prazo', progress: stats.onTime, goal: 20 },
    { id: 'goal', title: 'Meta batida', hint: 'Conclua uma meta', progress: stats.goalsDone, goal: 1 },
    { id: 'multi', title: 'Em várias frentes', hint: 'Ganhe XP em 3 áreas', progress: areasWithXp, goal: 3 },
    { id: 'lvl5', title: 'Nível 5', hint: 'Alcance o nível 5', progress: stats.level, goal: 5 },
    { id: 'xp1k', title: 'Mil XP', hint: 'Acumule 1.000 XP', progress: stats.xp, goal: 1000 },
    { id: 'hundred', title: 'Centena', hint: 'Conclua 100 atividades', progress: stats.done, goal: 100 },
    { id: 'streak30', title: 'Hábito formado', hint: '30 dias seguidos', progress: stats.bestStreak, goal: 30 },
    { id: 'lvl10', title: 'Nível 10', hint: 'Alcance o nível 10', progress: stats.level, goal: 10 },
  ];
}
