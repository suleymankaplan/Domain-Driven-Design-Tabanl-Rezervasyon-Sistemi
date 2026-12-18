import { DemandLevel } from '../value-objects/DemandLevel';

export interface IDemandPolicyStore {
  getLevel(): DemandLevel;
  setLevel(level: DemandLevel): DemandLevel;
}
