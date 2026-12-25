import { CurrentRates, ShopScope } from '../entities';

export interface IRateRepository {
  findCurrent(scope: ShopScope): Promise<CurrentRates | null>;
}

export const RATE_REPOSITORY = Symbol('IRateRepository');
