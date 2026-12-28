import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { hospitalPrescriptionApi } from '@shared/api/hospitalApi';
import { buildSuggestIndex } from '@shared/utils/suggestSearch';

export const CLINICAL_TERMS_KEY = ['hospital', 'clinical-terms'] as const;

/**
 * Suggestions for diagnosis, condition and symptoms: the ready-made JSON list
 * plus what this hospital has already written, most used first. If either one
 * cannot be loaded the other still works, and the boxes stay plain text boxes.
 */
export function useClinicalTerms(enabled: boolean) {
  const builtIn = useQuery({
    queryKey: [...CLINICAL_TERMS_KEY, 'built-in'],
    // Loaded with the form, not with the app.
    queryFn: async () => (await import('../data/clinicalTerms.json')).default,
    enabled,
    staleTime: Infinity,
  }).data;
  const used = useQuery({
    queryKey: [...CLINICAL_TERMS_KEY, 'used'],
    queryFn: () => hospitalPrescriptionApi.usedTerms(),
    enabled,
    staleTime: 10 * 60_000,
  }).data;

  return useMemo(
    () => ({
      diagnosis: buildSuggestIndex(builtIn?.diagnosis ?? [], used?.diagnosis),
      condition: buildSuggestIndex(builtIn?.condition ?? [], used?.condition),
      symptoms: buildSuggestIndex(builtIn?.symptoms ?? [], used?.symptoms),
    }),
    [builtIn, used]
  );
}
