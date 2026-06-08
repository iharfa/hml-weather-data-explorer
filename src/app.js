const DATA_URL = './data/Hulhule_daily_data.csv';
const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MMS_LOGO_CANDIDATES = [
  'https://www.meteorology.gov.mv/favicon.ico',
  'https://www.meteorology.gov.mv/images/logo.png',
  'https://www.meteorology.gov.mv/assets/images/logo.png',
  'https://www.meteorology.gov.mv/assets/img/logo.png',
  'https://www.meteorology.gov.mv/img/logo.png'
];

const state = {
  allRecords: [],
  filteredRecords: [],
  traceValue: 0.05,
  tableRows: [],
  charts: {}
};

const chartTheme = {
  text: '#f4f8fb',
  muted: '#a9b7c6',
  gridLine: 'rgba(255,255,255,0.08)',
  axisLine: 'rgba(255,255,255,0.18)'
};

function parseCSV(text) {
  const rows = [];
  let row = [];
  let value = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        value += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === ',' && !inQuotes) {
      row.push(value);
      value = '';
      continue;
    }

    if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') i += 1;
      row.push(value);
      if (row.some((cell) => cell.trim() !== '')) rows.push(row);
      row = [];
      value = '';
      continue;
    }

    value += char;
  }

  if (value.length || row.length) {
    row.push(value);
    if (row.some((cell) => cell.trim() !== '')) rows.push(row);
  }

  const headers = rows.shift().map((h) => h.trim());
  return rows.map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] || '').trim()])));
}

function parseDMY(value) {
  const [day, month, year] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function displayDate(date) {
  return date.toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' });
}

function numberOrNull(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function cleanRain(value) {
  const raw = String(value || '').trim().toUpperCase();
  if (raw === 'TR') return state.traceValue;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

function normalizeRecord(row) {
  const date = parseDMY(row.date);
  return {
    date,
    iso: isoDate(date),
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    dateLabel: displayDate(date),
    max_temp_degC: numberOrNull(row.max_temp_degC),
    min_temp_degC: numberOrNull(row.min_temp_degC),
    mean_temp_degC: numberOrNull(row.mean_temp_degC),
    mean_humidity_percent: numberOrNull(row.mean_humidity_percent),
    mean_wind_direction_compass: row.mean_wind_direction_compass || '',
    mean_wind_speed_mph: numberOrNull(row.mean_wind_speed_mph),
    max_wind_direction_compass: row.max_wind_direction_compass || '',
    max_wind_speed_mph: numberOrNull(row.max_wind_speed_mph),
    rainfall_mm_raw: row.rainfall_mm,
    rainfall_mm: cleanRain(row.rainfall_mm),
    sunshine_hrs: numberOrNull(row.sunshine_hrs)
  };
}

function reloadRainValues() {
  state.allRecords = state.allRecords.map((record) => ({ ...record, rainfall_mm: cleanRain(record.rainfall_mm_raw) }));
  applyRange();
}

function getChart(id) {
  if (!state.charts[id]) {
    state.charts[id] = echarts.init(document.getElementById(id), null, { renderer: 'canvas' });
  }
  return state.charts[id];
}

function axisDefaults() {
  return {
    axisLine: { lineStyle: { color: chartTheme.axisLine } },
    axisLabel: { color: chartTheme.muted },
    splitLine: { lineStyle: { color: chartTheme.gridLine } }
  };
}

function baseGrid() {
  return { top: 52, left: 56, right: 30, bottom: 74 };
}

function avg(values) {
  const filtered = values.filter((v) => Number.isFinite(v));
  return filtered.length ? filtered.reduce((a, b) => a + b, 0) / filtered.length : null;
}

function sum(values) {
  return values.filter((v) => Number.isFinite(v)).reduce((a, b) => a + b, 0);
}

function maxBy(records, key) {
  return records.reduce((best, r) => (best === null || r[key] > best[key] ? r : best), null);
}

function minBy(records, key) {
  return records.reduce((best, r) => (best === null || r[key] < best[key] ? r : best), null);
}

function startOfWeek(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() - day + 1);
  return d;
}

function periodStart(record, scale) {
  if (scale === 'daily') return record.date;
  if (scale === 'weekly') return startOfWeek(record.date);
  if (scale === 'monthly') return new Date(Date.UTC(record.year, record.month - 1, 1));
  return new Date(Date.UTC(record.year, 0, 1));
}

function labelForPeriod(date, scale) {
  if (scale === 'daily') return isoDate(date);
  if (scale === 'weekly') return `Week of ${isoDate(date)}`;
  if (scale === 'monthly') return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  return String(date.getUTCFullYear());
}

function aggregate(records, scale) {
  if (scale === 'daily') {
    return records.map((r) => ({
      date: r.date,
      label: r.iso,
      count: 1,
      max_temp_peak: r.max_temp_degC,
      min_temp_low: r.min_temp_degC,
      mean_temp: r.mean_temp_degC,
      humidity: r.mean_humidity_percent,
      rainfall: r.rainfall_mm,
      wet_days: r.rainfall_mm > 0 ? 1 : 0,
      sunshine: r.sunshine_hrs,
      sunshine_total: r.sunshine_hrs,
      wind: r.mean_wind_speed_mph,
      max_wind_peak: r.max_wind_speed_mph
    }));
  }

  const groups = new Map();
  for (const r of records) {
    const start = periodStart(r, scale);
    const key = isoDate(start);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }

  return Array.from(groups.entries())
    .map(([key, group]) => {
      const date = new Date(`${key}T00:00:00Z`);
      return {
        date,
        label: labelForPeriod(date, scale),
        count: group.length,
        max_temp_peak: Math.max(...group.map((g) => g.max_temp_degC)),
        min_temp_low: Math.min(...group.map((g) => g.min_temp_degC)),
        mean_temp: avg(group.map((g) => g.mean_temp_degC)),
        humidity: avg(group.map((g) => g.mean_humidity_percent)),
        rainfall: sum(group.map((g) => g.rainfall_mm)),
        wet_days: group.filter((g) => g.rainfall_mm > 0).length,
        sunshine: avg(group.map((g) => g.sunshine_hrs)),
        sunshine_total: sum(group.map((g) => g.sunshine_hrs)),
        wind: avg(group.map((g) => g.mean_wind_speed_mph)),
        max_wind_peak: Math.max(...group.map((g) => g.max_wind_speed_mph))
      };
    })
    .sort((a, b) => a.date - b.date);
}

function monthlyAggregates(records) {
  return aggregate(records, 'monthly').map((m) => ({ ...m, month: m.date.getUTCMonth() + 1, year: m.date.getUTCFullYear() }));
}

function monthlyBaseline(records) {
  const months = monthlyAggregates(records);
  const byMonth = new Map();
  for (const m of months) {
    if (!byMonth.has(m.month)) byMonth.set(m.month, []);
    byMonth.get(m.month).push(m);
  }
  const baseline = new Map();
  for (const [month, values] of byMonth.entries()) {
    baseline.set(month, {
      temp: avg(values.map((v) => v.mean_temp)),
      rain: avg(values.map((v) => v.rainfall)),
      wind: avg(values.map((v) => v.wind))
    });
  }
  return baseline;
}

function formatValue(value, decimals = 1) {
  if (!Number.isFinite(value)) return 'NA';
  return value.toLocaleString('en-US', { maximumFractionDigits: decimals, minimumFractionDigits: decimals });
}

function setupLogoFallback(imgId, fallbackId, candidates) {
  const img = document.getElementById(imgId);
  const fallback = document.getElementById(fallbackId);
  let i = 0;
  img.onerror = () => {
    i += 1;
    if (i < candidates.length) {
      img.src = candidates[i];
    } else {
      img.classList.add('hidden');
      fallback.classList.remove('hidden');
    }
  };
}

function initControls() {
  const dates = state.allRecords.map((r) => r.iso).sort();
  const min = dates[0];
  const max = dates[dates.length - 1];
  for (const id of ['startDate', 'endDate']) {
    const input = document.getElementById(id);
    input.min = min;
    input.max = max;
  }
  document.getElementById('startDate').value = min;
  document.getElementById('endDate').value = max;

  document.getElementById('applyFilters').addEventListener('click', applyRange);
  document.getElementById('resetFilters').addEventListener('click', () => {
    document.getElementById('startDate').value = min;
    document.getElementById('endDate').value = max;
    applyRange();
  });
  document.getElementById('traceMode').addEventListener('change', (event) => {
    state.traceValue = Number(event.target.value);
    reloadRainValues();
  });
  document.getElementById('downloadCsv').addEventListener('click', downloadFilteredCsv);

  const redrawIds = ['tempScale', 'tempMode', 'rainScale', 'rainMode', 'windRoseType', 'windScale', 'anomalyMetric', 'sunScale', 'heatmapMetric'];
  for (const id of redrawIds) {
    document.getElementById(id).addEventListener('change', renderAll);
  }
  document.getElementById('eventSearch').addEventListener('input', renderExtremesTable);
}

function applyRange() {
  const start = document.getElementById('startDate').value;
  const end = document.getElementById('endDate').value;
  const startDate = new Date(`${start}T00:00:00Z`);
  const endDate = new Date(`${end}T23:59:59Z`);
  state.filteredRecords = state.allRecords.filter((r) => r.date >= startDate && r.date <= endDate);
  renderAll();
}

function renderAll() {
  renderKpis();
  renderInsights();
  renderTempChart();
  renderRainChart();
  renderWindRose();
  renderWindSpeedChart();
  renderAnomalyChart();
  renderSunHumidityChart();
  renderHeatmapChart();
  buildExtremesRows();
  renderExtremesTable();
}

function renderKpis() {
  const records = state.filteredRecords;
  const totalRain = sum(records.map((r) => r.rainfall_mm));
  const hottest = maxBy(records, 'max_temp_degC');
  const wettest = maxBy(records, 'rainfall_mm');
  const strongest = maxBy(records, 'max_wind_speed_mph');
  const meanTemp = avg(records.map((r) => r.mean_temp_degC));
  const dateRange = records.length ? `${displayDate(records[0].date)} to ${displayDate(records[records.length - 1].date)}` : 'No data';

  const cards = [
    ['Records', records.length.toLocaleString(), dateRange],
    ['Mean temperature', `${formatValue(meanTemp)} °C`, 'Average of daily mean temperature'],
    ['Highest temperature', `${formatValue(hottest?.max_temp_degC)} °C`, hottest ? hottest.dateLabel : 'NA'],
    ['Rainfall total', `${formatValue(totalRain)} mm`, `${records.filter((r) => r.rainfall_mm > 0).length.toLocaleString()} wet days`],
    ['Highest daily rainfall', `${formatValue(wettest?.rainfall_mm)} mm`, wettest ? wettest.dateLabel : 'NA'],
    ['Strongest wind', `${formatValue(strongest?.max_wind_speed_mph, 0)} mph`, strongest ? `${strongest.max_wind_direction_compass} on ${strongest.dateLabel}` : 'NA']
  ];

  document.getElementById('kpiGrid').innerHTML = cards
    .map(([label, value, detail]) => `<div class="kpi-card"><span>${label}</span><strong>${value}</strong><small>${detail}</small></div>`)
    .join('');
}

function renderInsights() {
  const records = state.filteredRecords;
  if (!records.length) {
    document.getElementById('insightsList').innerHTML = '<div class="insight-item">No records found for this range.</div>';
    return;
  }
  const all = state.allRecords;
  const fullCoverage = all.length;
  const complete = hasContinuousDates(all);
  const hottest = maxBy(records, 'max_temp_degC');
  const coldest = minBy(records, 'min_temp_degC');
  const wettest = maxBy(records, 'rainfall_mm');
  const wind = maxBy(records, 'max_wind_speed_mph');
  const monthly = monthlyAggregates(records);
  const base = monthlyBaseline(state.allRecords);
  const anomalyRows = monthly.map((m) => ({
    ...m,
    tempAnom: m.mean_temp - base.get(m.month).temp,
    rainAnom: m.rainfall - base.get(m.month).rain,
    windAnom: m.wind - base.get(m.month).wind
  }));
  const topTemp = anomalyRows.sort((a, b) => b.tempAnom - a.tempAnom)[0];
  const topRain = anomalyRows.sort((a, b) => b.rainAnom - a.rainAnom)[0];
  const dryRun = longestRun(records, (r) => r.rainfall_mm === 0);
  const wetRun = longestRun(records, (r) => r.rainfall_mm > 0);

  const items = [
    `The uploaded file contains ${fullCoverage.toLocaleString()} daily records from ${displayDate(all[0].date)} to ${displayDate(all[all.length - 1].date)}. Date coverage is ${complete ? 'complete with no missing days' : 'not complete'}.`,
    `Highest maximum temperature in the selected range is ${formatValue(hottest.max_temp_degC)} °C on ${hottest.dateLabel}. Lowest minimum temperature is ${formatValue(coldest.min_temp_degC)} °C on ${coldest.dateLabel}.`,
    `Highest daily rainfall is ${formatValue(wettest.rainfall_mm)} mm on ${wettest.dateLabel}. Longest dry spell is ${dryRun.days} days from ${displayDate(dryRun.start)} to ${displayDate(dryRun.end)}.`,
    `Strongest recorded wind is ${formatValue(wind.max_wind_speed_mph, 0)} mph from ${wind.max_wind_direction_compass} on ${wind.dateLabel}.`,
    topTemp ? `Warmest monthly anomaly is ${labelForPeriod(topTemp.date, 'monthly')} at ${formatValue(topTemp.tempAnom)} °C above the same month baseline.` : 'Temperature anomaly needs monthly data.',
    topRain ? `Largest rainfall anomaly is ${labelForPeriod(topRain.date, 'monthly')} at ${formatValue(topRain.rainAnom)} mm above the same month baseline. Longest wet spell is ${wetRun.days} days from ${displayDate(wetRun.start)} to ${displayDate(wetRun.end)}.` : 'Rainfall anomaly needs monthly data.'
  ];

  document.getElementById('insightsList').innerHTML = items.map((item) => `<div class="insight-item">${item}</div>`).join('');
}

function hasContinuousDates(records) {
  for (let i = 1; i < records.length; i += 1) {
    const diff = (records[i].date - records[i - 1].date) / 86400000;
    if (diff !== 1) return false;
  }
  return true;
}

function longestRun(records, predicate) {
  let best = { days: 0, start: records[0]?.date, end: records[0]?.date };
  let currentStart = null;
  for (let i = 0; i < records.length; i += 1) {
    if (predicate(records[i]) && currentStart === null) currentStart = i;
    const atEnd = i === records.length - 1;
    if ((!predicate(records[i]) || atEnd) && currentStart !== null) {
      const endIndex = predicate(records[i]) && atEnd ? i : i - 1;
      const days = endIndex - currentStart + 1;
      if (days > best.days) best = { days, start: records[currentStart].date, end: records[endIndex].date };
      currentStart = null;
    }
  }
  return best;
}

function renderTempChart() {
  const scale = document.getElementById('tempScale').value;
  const mode = document.getElementById('tempMode').value;
  const chart = getChart('tempChart');

  if (mode === 'anomaly') {
    const months = monthlyAggregates(state.filteredRecords);
    const baseline = monthlyBaseline(state.allRecords);
    const data = months.map((m) => [m.label, Number((m.mean_temp - baseline.get(m.month).temp).toFixed(2))]);
    chart.setOption(lineBarOption({
      title: 'Monthly mean temperature anomaly',
      x: data.map((d) => d[0]),
      yName: '°C anomaly',
      series: [{ name: 'Anomaly', type: 'bar', data: data.map((d) => d[1]) }]
    }), true);
    return;
  }

  const rows = aggregate(state.filteredRecords, scale);
  const x = rows.map((r) => r.label);
  const series = mode === 'peaks'
    ? [
        { name: 'Period max temperature', type: 'line', smooth: true, data: rows.map((r) => r.max_temp_peak) },
        { name: 'Period min temperature', type: 'line', smooth: true, data: rows.map((r) => r.min_temp_low) }
      ]
    : [
        { name: 'Max temperature', type: 'line', smooth: true, data: rows.map((r) => r.max_temp_peak) },
        { name: 'Mean temperature', type: 'line', smooth: true, data: rows.map((r) => r.mean_temp) },
        { name: 'Min temperature', type: 'line', smooth: true, data: rows.map((r) => r.min_temp_low) }
      ];

  chart.setOption(lineBarOption({ title: 'Temperature', x, yName: '°C', series }), true);
}

function renderRainChart() {
  const scale = document.getElementById('rainScale').value;
  const mode = document.getElementById('rainMode').value;
  const chart = getChart('rainChart');

  if (mode === 'cumulative') {
    const rows = state.filteredRecords.map((r) => ({ ...r }));
    const totals = new Map();
    const data = rows.map((r) => {
      const current = totals.get(r.year) || 0;
      const next = current + r.rainfall_mm;
      totals.set(r.year, next);
      return [r.iso, Number(next.toFixed(2)), String(r.year)];
    });
    const years = Array.from(new Set(data.map((d) => d[2])));
    const series = years.map((year) => ({
      name: year,
      type: 'line',
      smooth: false,
      showSymbol: false,
      data: data.filter((d) => d[2] === year).map((d) => [d[0], d[1]])
    }));
    chart.setOption({
      tooltip: { trigger: 'axis' },
      legend: { type: 'scroll', textStyle: { color: chartTheme.muted }, top: 4 },
      grid: baseGrid(),
      xAxis: { type: 'time', ...axisDefaults() },
      yAxis: { type: 'value', name: 'mm', nameTextStyle: { color: chartTheme.muted }, ...axisDefaults() },
      dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 22 }],
      series
    }, true);
    return;
  }

  const rows = aggregate(state.filteredRecords, scale);
  const x = rows.map((r) => r.label);
  const series = mode === 'wetdays'
    ? [{ name: 'Wet days', type: 'bar', data: rows.map((r) => r.wet_days) }]
    : [{ name: 'Rainfall total', type: 'bar', data: rows.map((r) => Number(r.rainfall.toFixed(2))) }];
  chart.setOption(lineBarOption({ title: mode === 'wetdays' ? 'Wet days' : 'Rainfall total', x, yName: mode === 'wetdays' ? 'days' : 'mm', series }), true);
}

function lineBarOption({ title, x, yName, series }) {
  return {
    title: { text: title, textStyle: { color: chartTheme.text, fontSize: 13 }, top: 2, left: 4 },
    tooltip: { trigger: 'axis' },
    legend: { type: 'scroll', top: 0, right: 0, textStyle: { color: chartTheme.muted } },
    grid: baseGrid(),
    xAxis: {
      type: 'category',
      data: x,
      boundaryGap: series.some((s) => s.type === 'bar'),
      ...axisDefaults()
    },
    yAxis: {
      type: 'value',
      name: yName,
      nameTextStyle: { color: chartTheme.muted },
      ...axisDefaults()
    },
    dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 22 }],
    series: series.map((s) => ({
      ...s,
      symbol: 'none',
      emphasis: { focus: 'series' }
    }))
  };
}

function splitDirection(raw) {
  const cleaned = String(raw || '').toUpperCase().replace(/\s+/g, '');
  if (!cleaned || cleaned === '999' || cleaned === 'VRB' || cleaned === 'CALM') return [];
  return cleaned.split(',').filter((dir) => DIRS.includes(dir));
}

function speedBin(speed) {
  if (speed < 5) return '0 to 5';
  if (speed < 10) return '5 to 10';
  if (speed < 15) return '10 to 15';
  if (speed < 20) return '15 to 20';
  return '20 plus';
}

function renderWindRose() {
  const type = document.getElementById('windRoseType').value;
  const chart = getChart('windRoseChart');
  const bins = ['0 to 5', '5 to 10', '10 to 15', '15 to 20', '20 plus'];
  const matrix = Object.fromEntries(bins.map((bin) => [bin, Object.fromEntries(DIRS.map((dir) => [dir, 0]))]));
  let totalWeight = 0;

  for (const r of state.filteredRecords) {
    const dirs = splitDirection(type === 'mean' ? r.mean_wind_direction_compass : r.max_wind_direction_compass);
    if (!dirs.length) continue;
    const speed = type === 'mean' ? r.mean_wind_speed_mph : r.max_wind_speed_mph;
    const bin = speedBin(speed);
    const weight = 1 / dirs.length;
    for (const dir of dirs) matrix[bin][dir] += weight;
    totalWeight += 1;
  }

  const series = bins.map((bin) => ({
    name: `${bin} mph`,
    type: 'bar',
    coordinateSystem: 'polar',
    stack: 'wind',
    data: DIRS.map((dir) => totalWeight ? Number(((matrix[bin][dir] / totalWeight) * 100).toFixed(2)) : 0),
    emphasis: { focus: 'series' }
  }));

  chart.setOption({
    tooltip: { trigger: 'item', valueFormatter: (v) => `${v}% of days` },
    legend: { type: 'scroll', bottom: 0, textStyle: { color: chartTheme.muted } },
    polar: { radius: ['15%', '68%'] },
    angleAxis: { type: 'category', data: DIRS, startAngle: 90, axisLabel: { color: chartTheme.muted } },
    radiusAxis: { axisLabel: { color: chartTheme.muted, formatter: '{value}%' }, splitLine: { lineStyle: { color: chartTheme.gridLine } } },
    series
  }, true);
}

function renderWindSpeedChart() {
  const scale = document.getElementById('windScale').value;
  const rows = aggregate(state.filteredRecords, scale);
  const chart = getChart('windSpeedChart');
  chart.setOption(lineBarOption({
    title: 'Wind speed',
    x: rows.map((r) => r.label),
    yName: 'mph',
    series: [
      { name: 'Mean wind speed', type: 'line', smooth: true, data: rows.map((r) => r.wind) },
      { name: 'Peak wind speed', type: 'line', smooth: true, data: rows.map((r) => r.max_wind_peak) }
    ]
  }), true);
}

function renderAnomalyChart() {
  const metric = document.getElementById('anomalyMetric').value;
  const months = monthlyAggregates(state.filteredRecords);
  const baseline = monthlyBaseline(state.allRecords);
  const x = months.map((m) => m.label);
  let yName = '';
  let data = [];
  let title = '';

  if (metric === 'temperature') {
    title = 'Temperature anomaly against same month baseline';
    yName = '°C';
    data = months.map((m) => Number((m.mean_temp - baseline.get(m.month).temp).toFixed(2)));
  } else if (metric === 'rainfall') {
    title = 'Rainfall anomaly against same month baseline';
    yName = 'mm';
    data = months.map((m) => Number((m.rainfall - baseline.get(m.month).rain).toFixed(2)));
  } else {
    title = 'Wind speed anomaly against same month baseline';
    yName = 'mph';
    data = months.map((m) => Number((m.wind - baseline.get(m.month).wind).toFixed(2)));
  }

  getChart('anomalyChart').setOption(lineBarOption({
    title,
    x,
    yName,
    series: [{ name: 'Anomaly', type: 'bar', data }]
  }), true);
}

function renderSunHumidityChart() {
  const scale = document.getElementById('sunScale').value;
  const rows = aggregate(state.filteredRecords, scale);
  const chart = getChart('sunHumidityChart');
  chart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { type: 'scroll', top: 0, textStyle: { color: chartTheme.muted } },
    grid: baseGrid(),
    xAxis: { type: 'category', data: rows.map((r) => r.label), ...axisDefaults() },
    yAxis: [
      { type: 'value', name: 'Humidity %', nameTextStyle: { color: chartTheme.muted }, ...axisDefaults() },
      { type: 'value', name: 'Sunshine hours', nameTextStyle: { color: chartTheme.muted }, ...axisDefaults() }
    ],
    dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 22 }],
    series: [
      { name: 'Mean humidity', type: 'line', smooth: true, symbol: 'none', data: rows.map((r) => r.humidity) },
      { name: 'Mean sunshine', type: 'bar', yAxisIndex: 1, data: rows.map((r) => Number(r.sunshine.toFixed(2))) }
    ]
  }, true);
}

function renderHeatmapChart() {
  const metric = document.getElementById('heatmapMetric').value;
  const months = monthlyAggregates(state.filteredRecords);
  const years = Array.from(new Set(months.map((m) => m.year))).sort((a, b) => a - b);
  const data = months.map((m) => {
    let value = m.mean_temp;
    if (metric === 'max_temp') value = m.max_temp_peak;
    if (metric === 'rainfall') value = m.rainfall;
    if (metric === 'wind') value = m.wind;
    return [m.month - 1, years.indexOf(m.year), Number(value.toFixed(2)), m.label];
  });
  const values = data.map((d) => d[2]);
  const min = Math.min(...values);
  const max = Math.max(...values);

  getChart('heatmapChart').setOption({
    tooltip: {
      position: 'top',
      formatter: (params) => `${params.data[3]}<br>${labelForMetric(metric)}: ${params.data[2]}`
    },
    grid: { top: 36, left: 60, right: 24, bottom: 52 },
    xAxis: { type: 'category', data: MONTHS, splitArea: { show: true }, axisLabel: { color: chartTheme.muted } },
    yAxis: { type: 'category', data: years.map(String), splitArea: { show: true }, axisLabel: { color: chartTheme.muted } },
    visualMap: {
      min,
      max,
      calculable: true,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      textStyle: { color: chartTheme.muted }
    },
    series: [{
      name: labelForMetric(metric),
      type: 'heatmap',
      data,
      label: { show: false },
      emphasis: { itemStyle: { shadowBlur: 10, shadowColor: 'rgba(0, 0, 0, 0.45)' } }
    }]
  }, true);
}

function labelForMetric(metric) {
  if (metric === 'mean_temp') return 'Mean temperature °C';
  if (metric === 'max_temp') return 'Peak temperature °C';
  if (metric === 'rainfall') return 'Rainfall mm';
  return 'Mean wind mph';
}

function buildExtremesRows() {
  const records = state.filteredRecords;
  const rows = [];

  function pushTop(metric, label, valueFn, contextFn, descending = true, count = 5) {
    const sorted = [...records]
      .filter((r) => Number.isFinite(valueFn(r)))
      .sort((a, b) => descending ? valueFn(b) - valueFn(a) : valueFn(a) - valueFn(b))
      .slice(0, count);
    sorted.forEach((r, i) => rows.push({
      rank: i + 1,
      metric: label,
      date: r.dateLabel,
      value: valueFn(r),
      context: contextFn(r)
    }));
  }

  pushTop('max_temp_degC', 'Highest maximum temperature', (r) => r.max_temp_degC, (r) => `${r.mean_temp_degC} °C mean, ${r.min_temp_degC} °C min`);
  pushTop('min_temp_degC', 'Lowest minimum temperature', (r) => r.min_temp_degC, (r) => `${r.mean_temp_degC} °C mean, ${r.max_temp_degC} °C max`, false);
  pushTop('rainfall_mm', 'Highest daily rainfall', (r) => r.rainfall_mm, (r) => `Original rainfall value: ${r.rainfall_mm_raw}`);
  pushTop('max_wind_speed_mph', 'Strongest maximum wind', (r) => r.max_wind_speed_mph, (r) => `Direction: ${r.max_wind_direction_compass}`);
  pushTop('sunshine_hrs', 'Highest sunshine hours', (r) => r.sunshine_hrs, (r) => `Mean humidity: ${r.mean_humidity_percent}%`);

  state.tableRows = rows;
}

function renderExtremesTable() {
  const query = document.getElementById('eventSearch').value.toLowerCase().trim();
  const rows = state.tableRows.filter((row) => !query || Object.values(row).join(' ').toLowerCase().includes(query));
  document.getElementById('extremesTable').innerHTML = rows.map((row) => `
    <tr>
      <td>${row.rank}</td>
      <td>${row.metric}</td>
      <td>${row.date}</td>
      <td>${formatValue(Number(row.value))}</td>
      <td>${row.context}</td>
    </tr>
  `).join('');
}

function downloadFilteredCsv() {
  const headers = [
    'date', 'max_temp_degC', 'min_temp_degC', 'mean_temp_degC', 'mean_humidity_percent',
    'mean_wind_direction_compass', 'mean_wind_speed_mph', 'max_wind_direction_compass',
    'max_wind_speed_mph', 'rainfall_mm_cleaned', 'rainfall_mm_original', 'sunshine_hrs'
  ];
  const lines = [headers.join(',')];
  for (const r of state.filteredRecords) {
    lines.push([
      r.iso,
      r.max_temp_degC,
      r.min_temp_degC,
      r.mean_temp_degC,
      r.mean_humidity_percent,
      csvCell(r.mean_wind_direction_compass),
      r.mean_wind_speed_mph,
      csvCell(r.max_wind_direction_compass),
      r.max_wind_speed_mph,
      r.rainfall_mm,
      csvCell(r.rainfall_mm_raw),
      r.sunshine_hrs
    ].join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'hulhule_filtered_weather_data.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function csvCell(value) {
  const text = String(value ?? '');
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

window.addEventListener('resize', () => {
  for (const chart of Object.values(state.charts)) chart.resize();
});

async function main() {
  setupLogoFallback('mmsLogo', 'mmsLogoFallback', MMS_LOGO_CANDIDATES);
  setupLogoFallback('cogLogo', 'cogLogoFallback', ['https://what-da-moody.vercel.app/assets/cog-logo.svg']);
  const response = await fetch(DATA_URL);
  if (!response.ok) throw new Error(`Failed to load ${DATA_URL}`);
  const csv = await response.text();
  const raw = parseCSV(csv);
  state.allRecords = raw.map(normalizeRecord).sort((a, b) => a.date - b.date);
  initControls();
  applyRange();
}

main().catch((error) => {
  console.error(error);
  document.body.innerHTML = `<div class="app-shell"><section class="section-card" style="padding:24px"><h1>Dashboard failed to load</h1><p>${error.message}</p></section></div>`;
});
