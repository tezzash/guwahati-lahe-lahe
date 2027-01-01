/**
 * Guwahati Quests, Daily Challenges, Garage Upgrades, Trophy Shelf & Fuel Pricing
 * (Items #71–#80 — zero bloat, pure compact TypeScript helpers).
 */

export interface GarageUpgrades {
  gripTires: boolean;
  ledLamps: boolean;
  ecoEngine: boolean;
  hornPack: boolean;
}

export const GARAGE_UPGRADE_CATALOG: Array<{
  key: keyof GarageUpgrades;
  label: string;
  desc: string;
  costInr: number;
}> = [
  { key: 'gripTires', label: 'Monsoon Grip Tires', desc: '+25% wet-road traction & smoother corners', costInr: 180 },
  { key: 'ledLamps', label: 'Bright LED Headlamps', desc: 'Crisper night road illumination', costInr: 140 },
  { key: 'ecoEngine', label: 'Eco Fuel Tune', desc: '28% slower fuel burn across Pan Bazar', costInr: 220 },
  { key: 'hornPack', label: 'Heritage Horn Pack', desc: 'Extra crisp acoustic chime & horn boost', costInr: 95 },
];

export interface TrophyDef {
  id: string;
  label: string;
  desc: string;
}

export const TROPHY_SHELF: TrophyDef[] = [
  { id: 'bookworm', label: 'Bookworm', desc: 'Visit all 4 iconic Pan Bazar bookshops' },
  { id: 'foodie', label: 'Pan Bazar Foodie', desc: 'Complete the 4-stop Street-Food Crawl' },
  { id: 'gamusa_hunter', label: 'Gamusa Collector', desc: 'Find 5+ golden Gamusa ribbons' },
  { id: 'ghat_artist', label: 'Sunrise Artist', desc: 'Snap all 3 Brahmaputra river ghats' },
  { id: 'rail_respecter', label: 'Rail Respecter', desc: 'Earn a safe-stop bonus at NFR crossing' },
  { id: 'sprinter', label: 'GHY Sprinter', desc: 'Finish a Kachari ↔ Paltan sprint run' },
];

export const DAILY_CHALLENGES = [
  { id: 'zero_challan', label: 'Zero Challan Day', goal: 'Reach ₹750 with respectful driving' },
  { id: 'gamusa_run', label: 'Gamusa Hunt', goal: 'Collect 3 golden Gamusa ribbons across Pan Bazar' },
  { id: 'ghat_snap', label: 'Riverfront Lens', goal: 'Open Photo Mode at Kachari, Sukreswar & Uzan Bazar' },
  { id: 'chai_crawl', label: 'Chai & Books', goal: 'Visit Book Lane & Shaikh Brothers Bakery' },
];

export function getDailyChallenge() {
  const day = Math.floor(Date.now() / 86_400_000);
  return DAILY_CHALLENGES[day % DAILY_CHALLENGES.length];
}

export function getDynamicFuelPrice(daySeed: number): number {
  const swing = Math.sin(daySeed * 1.7) * 4.5;
  return Math.round((97.4 + swing) * 10) / 10;
}

export interface QuickMissionDef {
  id: 'tea_run' | 'night_rush' | 'medical_drop' | 'slalom_test';
  label: string;
  desc: string;
  rewardInr: number;
  pickupLabel: string;
  pickupLat: number;
  pickupLon: number;
  dropLabel: string;
  dropLat: number;
  dropLon: number;
  timeLimitSec: number;
  fragile: boolean;
}

export const QUICK_MISSIONS: QuickMissionDef[] = [
  {
    id: 'tea_run',
    label: 'Monsoon Tea Run',
    desc: 'Carry hot Assam CTC from Cotton University to Kachari Ghat without spilling',
    rewardInr: 220,
    pickupLabel: 'Cotton University Gate',
    pickupLat: 26.1864,
    pickupLon: 91.7478,
    dropLabel: 'Kachari Ghat Promenade',
    dropLat: 26.1905,
    dropLon: 91.7448,
    timeLimitSec: 150,
    fragile: true,
  },
  {
    id: 'night_rush',
    label: 'Book Lane Express',
    desc: 'Rapid parcel run from Pan Bazar Book Lane to Fancy Bazar',
    rewardInr: 260,
    pickupLabel: 'Pan Bazar Book Lane',
    pickupLat: 26.1856,
    pickupLon: 91.7484,
    dropLabel: 'Fancy Bazar Crossing',
    dropLat: 26.1848,
    dropLon: 91.7396,
    timeLimitSec: 135,
    fragile: false,
  },
  {
    id: 'medical_drop',
    label: 'Urgent Medical Drop',
    desc: 'Smooth zero-scrape delivery from Pan Bazar to Uzan Bazar Clinic',
    rewardInr: 300,
    pickupLabel: 'Shaikh Brothers Corner',
    pickupLat: 26.1854,
    pickupLon: 91.7469,
    dropLabel: 'Uzan Bazar Ghat',
    dropLat: 26.1914,
    dropLon: 91.7525,
    timeLimitSec: 140,
    fragile: true,
  },
  {
    id: 'slalom_test',
    label: 'Heritage Loop Run',
    desc: 'Smooth lahe-lahe tour around Dighalipukhuri & Sukreswar Ghat',
    rewardInr: 180,
    pickupLabel: 'Dighalipukhuri West',
    pickupLat: 26.1880,
    pickupLon: 91.7495,
    dropLabel: 'Sukreswar Ghat',
    dropLat: 26.1886,
    dropLon: 91.7376,
    timeLimitSec: 165,
    fragile: true,
  },
];
