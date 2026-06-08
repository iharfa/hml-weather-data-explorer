# Hulhule Weather and Climate Dashboard

Interactive static dashboard for Hulhule daily weather data from Maldives Meteorological Service.

## What this includes

- Temperature explorer with daily, weekly, monthly, and yearly views
- Daily, weekly, monthly, and yearly temperature peaks
- Rainfall totals, wet day counts, and annual cumulative rainfall
- Wind rose diagrams for mean wind and maximum wind
- Wind speed trend charts
- Monthly anomaly explorer for temperature, rainfall, and wind
- Month by year heatmap
- Extreme event table with search
- Date range filter
- Trace rainfall toggle
- Filtered CSV download
- Maldives Meteorological Service and Coalition for Open Governance credit sections

## Dataset resolution

The uploaded file is daily data. It has one row per day from 2016-01-01 to 2026-05-31.

True hourly, 6 hour, and 12 hour aggregation cannot be produced from this file. The dashboard treats each row as a 24 hour daily record and adds weekly, monthly, and yearly rollups.

## Deployment on Vercel

1. Upload this folder to a GitHub repository.
2. Import the repository into Vercel.
3. Use these settings:
   - Framework preset: Other
   - Build command: npm run build
   - Output directory: dist
4. Deploy.

The build has no npm dependency install requirement. It copies static files into the dist folder.

## Local preview

Run:

```bash
npm run dev
```

Then open:

```text
http://localhost:5173
```

## Logo handling

The COG logo loads from:

```text
https://what-da-moody.vercel.app/assets/cog-logo.svg
```

The MMS logo is loaded from the official Maldives Meteorological Service website, with several fallback paths. If the website changes asset paths, update the MMS_LOGO_CANDIDATES array in:

```text
src/app.js
```

## Data file

The dashboard reads:

```text
data/Hulhule_daily_data.csv
```

To update the dashboard with a newer dataset, replace the CSV using the same filename and column structure.
