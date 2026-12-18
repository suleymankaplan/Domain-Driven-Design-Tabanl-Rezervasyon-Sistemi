import { DemandLevel, IDemandPolicyStore } from '../../domain';

export class InMemoryDemandPolicyStore implements IDemandPolicyStore {
  private level: DemandLevel;

  constructor(initialLevel: DemandLevel = 'NORMAL') {
    this.level = initialLevel;
  }

  public getLevel(): DemandLevel {
    return this.level;
  }

  public setLevel(level: DemandLevel): DemandLevel {
    this.level = level;
    return this.level;
  }
}
