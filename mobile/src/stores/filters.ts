import { create } from 'zustand';

import type { PriceType, SkillLevel, TrainingType } from '@/api/types';

export type Shift = 'morning' | 'afternoon' | 'evening';

export type Filters = {
  modalityIds: number[];
  trainingTypes: TrainingType[];
  levels: SkillLevel[];
  priceType: PriceType | null;
  shift: Shift | null;
  radiusKm: number;
};

export const DEFAULT_FILTERS: Filters = {
  modalityIds: [],
  trainingTypes: [],
  levels: [],
  priceType: null,
  shift: null,
  radiusKm: 25,
};

type FiltersState = Filters & {
  set: (patch: Partial<Filters>) => void;
  reset: () => void;
};

export const useFilters = create<FiltersState>((set) => ({
  ...DEFAULT_FILTERS,
  set: (patch) => set(patch),
  reset: () => set(DEFAULT_FILTERS),
}));

export function activeFilterCount(f: Filters): number {
  return (
    (f.modalityIds.length ? 1 : 0) +
    (f.trainingTypes.length ? 1 : 0) +
    (f.levels.length ? 1 : 0) +
    (f.priceType ? 1 : 0) +
    (f.shift ? 1 : 0) +
    (f.radiusKm !== DEFAULT_FILTERS.radiusKm ? 1 : 0)
  );
}

/** Parâmetros de busca da API a partir dos filtros. */
export function filtersToQuery(f: Filters) {
  return {
    modality_ids: f.modalityIds.length ? f.modalityIds : undefined,
    training_types: f.trainingTypes.length ? f.trainingTypes : undefined,
    levels: f.levels.length ? f.levels : undefined,
    price_type: f.priceType ?? undefined,
    shift: f.shift ?? undefined,
    radius_km: f.radiusKm,
  };
}
