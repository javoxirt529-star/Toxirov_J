import chestCommon from '../assets/images/drop_chest_common_1797864728312.jpg';
import chestElite from '../assets/images/drop_chest_elite_1797864727672.jpg';
import chestMythic from '../assets/images/drop_chest_mythic_1797864728185.jpg';

/** Client-only Vite asset map for generated drop chest illustrations. */
export function getDropChestImage(imageKey?: string | null): string {
  if (imageKey === 'elite') return chestElite;
  if (imageKey === 'mythic') return chestMythic;
  return chestCommon;
}
