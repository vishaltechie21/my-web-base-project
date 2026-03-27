const parsedLookback = Number(process.env.META_LEADS_LOOKBACK_HOURS);
export const META_LEADS_LOOKBACK_HOURS = Number.isFinite(parsedLookback) && parsedLookback > 0
  ? parsedLookback
  : 24;

export const getMetaLeadsSinceTimestamp = (): number => {
  return Math.floor((Date.now() - META_LEADS_LOOKBACK_HOURS * 60 * 60 * 1000) / 1000);
};

export const isLeadWithinLookback = (createdTime?: string | null): boolean => {
  if (!createdTime) return false;
  const createdAtMs = Date.parse(createdTime);
  if (Number.isNaN(createdAtMs)) return false;
  const cutoffMs = Date.now() - META_LEADS_LOOKBACK_HOURS * 60 * 60 * 1000;
  return createdAtMs >= cutoffMs;
};
