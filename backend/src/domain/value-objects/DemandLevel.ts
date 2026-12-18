export const DEMAND_LEVELS = ['LOW', 'NORMAL', 'HIGH', 'PEAK'] as const;

export type DemandLevel = (typeof DEMAND_LEVELS)[number];

export interface DemandLevelMeta {
  level: DemandLevel;
  label: string;
  adjustmentPercent: number;
}

export const DEMAND_LEVEL_META: Readonly<Record<DemandLevel, DemandLevelMeta>> = {
  LOW: {
    level: 'LOW',
    label: 'Düşük Talep',
    adjustmentPercent: -10
  },
  NORMAL: {
    level: 'NORMAL',
    label: 'Normal',
    adjustmentPercent: 0
  },
  HIGH: {
    level: 'HIGH',
    label: 'Yüksek Talep',
    adjustmentPercent: 20
  },
  PEAK: {
    level: 'PEAK',
    label: 'Zirve / Festival',
    adjustmentPercent: 40
  }
};

export function isDemandLevel(value: unknown): value is DemandLevel {
  return (
    typeof value === 'string' &&
    (DEMAND_LEVELS as readonly string[]).includes(value)
  );
}
