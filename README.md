# Hulhule Weather and Climate Signal Dashboard

Interactive static dashboard for Hulhule daily weather observations from Maldives Meteorological Service.

## What changed in version 2

- Reworked the page into a chart library with a right side list of charts and insight pages.
- Added public climate analysis views: annual temperature trend, temperature anomalies, hot day and warm night exceedance counts, rainfall extremes, rainfall anomaly calendar, dry and wet spells, wind rose, wind speed trend, and humidity plus sunshine cycle.
- Added average lines, percentile thresholds, linear trend lines, 12 month rolling averages, anomaly baselines, and ranked extreme event tables.
- Moved MMS and COG source credits and logos to the page footer.
- Added local SVG credit marks so logos render on static deployments.
- Kept Apache ECharts through CDN for all charts.

## Data resolution

The source file has one row per day. Hourly, 6 hour, and 12 hour aggregation is not produced from daily data because it would imply sub-daily precision that is not present. The dashboard supports daily, weekly, monthly, and yearly views.

## Local use

```bash
npm install
npm run build
npm run dev
```

Open the local server URL shown in the terminal. On Vercel, use the included `vercel.json`.

## Credits

Weather observations are credited to Maldives Meteorological Service.

This proof of concept was developed by the Coalition for Open Governance for civic data and public accountability work.
