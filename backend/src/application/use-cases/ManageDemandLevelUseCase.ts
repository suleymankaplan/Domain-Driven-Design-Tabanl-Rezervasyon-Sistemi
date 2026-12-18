import {
  DEMAND_LEVEL_META,
  DemandLevelMeta,
  IDemandPolicyStore,
  InvalidDemandLevelError,
  isDemandLevel
} from '../../domain';

export class ManageDemandLevelUseCase {
  constructor(private readonly demandPolicyStore: IDemandPolicyStore) {}

  public get(): DemandLevelMeta {
    return DEMAND_LEVEL_META[this.demandPolicyStore.getLevel()];
  }

  public set(rawLevel: unknown): DemandLevelMeta {
    if (!isDemandLevel(rawLevel)) {
      throw new InvalidDemandLevelError(rawLevel);
    }
    const saved = this.demandPolicyStore.setLevel(rawLevel);
    return DEMAND_LEVEL_META[saved];
  }
}
