export interface AchievementDef {
  id: string;
  icon: string;
  category: 'pushups' | 'bosses' | 'level' | 'streak';
  title: string;
  description: string;
  requirement: number;
  rewardXp: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_rep', icon: 'target', category: 'pushups', title: 'Birinchi rep', description: 'Arenada ilk bor to‘g‘ri push-up bajaring', requirement: 1, rewardXp: 25 },
  { id: 'first_boss', icon: 'swords', category: 'bosses', title: 'Birinchi boss', description: 'Ilk bossni mag‘lub eting', requirement: 1, rewardXp: 100 },
  { id: 'pushups_100', icon: 'flame', category: 'pushups', title: '100 push-up', description: 'Jami 100 ta push-up bajaring', requirement: 100, rewardXp: 150 },
  { id: 'pushups_500', icon: 'zap', category: 'pushups', title: '500 push-up', description: 'Jami 500 ta push-up bajaring', requirement: 500, rewardXp: 350 },
  { id: 'pushups_1000', icon: 'crown', category: 'pushups', title: '1000 push-up', description: 'Jami 1000 ta push-up — haqiqiy temir iroda', requirement: 1000, rewardXp: 750 },
  { id: 'level_10', icon: 'star', category: 'level', title: '10-daraja', description: '10-darajaga ko‘tariling', requirement: 10, rewardXp: 200 },
  { id: 'level_25', icon: 'trophy', category: 'level', title: '25-daraja', description: '25-darajaga yeting — Chempion maqomi', requirement: 25, rewardXp: 500 },
  { id: 'level_50', icon: 'shield', category: 'level', title: '50-daraja (Afsona)', description: '50-darajani zabt eting — Afsona maqomi', requirement: 50, rewardXp: 1500 },
  { id: 'streak_7', icon: 'calendar', category: 'streak', title: '7 kunlik seriya', description: '7 kun ketma-ket mashq qiling', requirement: 7, rewardXp: 250 }
];
