/**
 * Trading date (yyyy-mm-dd) of a Yahoo daily bar in the exchange's own time zone.
 * Do not use meta.gmtoffset for this: it is today's offset, so in winter it shifts every
 * summer bar stamped at local midnight (futures, FX) back to the previous day.
 */
export function localDay(tz) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' });
  return (unixSeconds) => f.format(unixSeconds * 1000);
}
