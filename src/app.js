const state = {
  allRows: [],
  filteredRows: [],
  traceValue: 0.05,
  selectedView: 'overview',
  scale: 'monthly',
  charts: [],
  thresholds: {},
  tableSearch: ''
};

const palette = {
  text: '#eef5ff',
  muted: '#9fb0c8',
  grid: 'rgba(148, 163, 184, 0.16)',
  blue: '#38bdf8',
  yellow: '#facc15',
  red: '#fb7185',
  green: '#34d399',
  orange: '#fb923c',
  purple: '#a78bfa',
  slate: '#94a3b8'
};

const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const views = [
  {
    id: 'overview',
    eyebrow: 'Climate signal overview',
    title: 'Main signals from the Hulhule station record',
    nav: 'Overview',
    desc: 'Temperature, rainfall, wind, humidity, and sunshine signals across the full daily record.',
    render: renderOverview
  },
  {
    id: 'annual-temperature',
    eyebrow: 'Temperature trend',
    title: 'Annual temperature trend with average and linear signal lines',
    nav: 'Annual temperature',
    desc: 'Annual daily maximum, mean, and minimum temperatures. Complete years are used for trend calculations.',
    render: renderAnnualTemperature
  },
  {
    id: 'temperature-anomalies',
    eyebrow: 'Temperature anomalies',
    title: 'Monthly temperature anomalies against the 2016 to 2025 baseline',
    nav: 'Temperature anomalies',
    desc: 'Month specific anomalies reduce seasonality and show warmer or cooler than usual months.',
    render: renderTemperatureAnomalies
  },
  {
    id: 'hot-days',
    eyebrow: 'Heat extremes',
    title: 'Hot days and warm nights',
    nav: 'Hot days and nights',
    desc: 'Annual counts above the station 90th percentile. This is a standard climate index style view.',
    render: renderHotDays
  },
  {
    id: 'daily-heat',
    eyebrow: 'Daily heat records',
    title: 'Daily maximum temperature with percentile thresholds',
    nav: 'Daily heat records',
    desc: 'Daily heat values with p90, p95, and p99 threshold lines. Record heat days are highlighted.',
    render: renderDailyHeatRecords
  },
  {
    id: 'rainfall-extremes',
    eyebrow: 'Rainfall trend',
    title: 'Annual rainfall totals and one day extremes',
    nav: 'Rainfall extremes',
    desc: 'Annual rainfall totals, wet days, and maximum one day rainfall for public flood risk analysis.',
    render: renderRainfallExtremes
  },
  {
    id: 'rainfall-calendar',
    eyebrow: 'Rainfall anomalies',
    title: 'Monthly rainfall anomaly calendar',
    nav: 'Rainfall anomaly calendar',
    desc: 'Monthly rainfall anomalies compared with the 2016 to 2025 month specific baseline.',
    render: renderRainfallCalendar
  },
  {
    id: 'spells',
    eyebrow: 'Dry and wet spells',
    title: 'Longest dry and wet spells by year',
    nav: 'Dry and wet spells',
    desc: 'Consecutive dry and wet day runs. Dry days are below 1 mm. Wet days are 1 mm or above.',
    render: renderSpells
  },
  {
    id: 'wind-rose',
    eyebrow: 'Wind climate',
    title: 'Wind rose by direction and speed bin',
    nav: 'Wind rose',
    desc: 'Directional frequency of wind by speed class. Use the control to switch between mean and maximum wind.',
    render: renderWindRose
  },
  {
    id: 'wind-trend',
    eyebrow: 'Wind trend',
    title: 'Annual wind speed and gust signal',
    nav: 'Wind speed trend',
    desc: 'Annual mean wind speed, p95 maximum wind, and peak daily maximum wind.',
    render: renderWindTrend
  },
  {
    id: 'humidity-sunshine',
    eyebrow: 'Humidity and sunshine',
    title: 'Humidity and sunshine annual cycle',
    nav: 'Humidity and sun',
    desc: 'Monthly normal cycle and annual change in humidity and sunshine.',
    render: renderHumiditySunshine
  },
  {
    id: 'extreme-table',
    eyebrow: 'Extreme events',
    title: 'Ranked extreme event table',
    nav: 'Extreme event table',
    desc: 'Search and compare high temperature, rainfall, wind, humidity, and sunshine extremes.',
    render: renderExtremeTable
  }
];

function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (c === '"' && inQuotes && next === '"') {
      value += '"';
      i += 1;
    } else if (c === '"') {
      inQuotes = !inQuotes;
    } else if (c === ',' && !inQuotes) {
      row.push(value);
      value = '';
    } else if ((c === '\n' || c === '\r') && !inQuotes) {
      if (c === '\r' && next === '\n') i += 1;
      row.push(value);
      if (row.some(v => v.length > 0)) rows.push(row);
      row = [];
      value = '';
    } else {
      value += c;
    }
  }
  if (value.length || row.length) {
    row.push(value);
    rows.push(row);
  }
  const headers = rows.shift();
  return rows.map(r => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])));
}

function parseDate(value) {
  const [d, m, y] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDate(date) {
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

function formatMonth(date) {
  return new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' }).format(date);
}

function number(value, digits = 1) {
  if (!Number.isFinite(value)) return 'n/a';
  return value.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

function sum(values) {
  return values.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
}

function mean(values) {
  const clean = values.filter(Number.isFinite);
  return clean.length ? sum(clean) / clean.length : null;
}

function max(values) {
  const clean = values.filter(v => v instanceof Date ? !Number.isNaN(v.getTime()) : Number.isFinite(v));
  if (!clean.length) return null;
  if (clean[0] instanceof Date) return new Date(Math.max(...clean.map(v => v.getTime())));
  return Math.max(...clean);
}

function min(values) {
  const clean = values.filter(v => v instanceof Date ? !Number.isNaN(v.getTime()) : Number.isFinite(v));
  if (!clean.length) return null;
  if (clean[0] instanceof Date) return new Date(Math.min(...clean.map(v => v.getTime())));
  return Math.min(...clean);
}

function quantile(values, q) {
  const clean = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!clean.length) return null;
  const pos = (clean.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return clean[base + 1] !== undefined ? clean[base] + rest * (clean[base + 1] - clean[base]) : clean[base];
}

function linearTrend(points) {
  const clean = points.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
  const n = clean.length;
  if (n < 2) return null;
  const sx = sum(clean.map(p => p.x));
  const sy = sum(clean.map(p => p.y));
  const sxx = sum(clean.map(p => p.x * p.x));
  const sxy = sum(clean.map(p => p.x * p.y));
  const denom = n * sxx - sx * sx;
  if (!denom) return null;
  const slope = (n * sxy - sx * sy) / denom;
  const intercept = (sy - slope * sx) / n;
  return { slope, intercept, n, predict: x => intercept + slope * x };
}

function movingAverage(values, windowSize) {
  return values.map((value, index) => {
    const start = Math.max(0, index - windowSize + 1);
    const slice = values.slice(start, index + 1).filter(Number.isFinite);
    return slice.length ? mean(slice) : null;
  });
}

function weekStart(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function groupBy(items, keyFn) {
  const map = new Map();
  for (const item of items) {
    const key = keyFn(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return map;
}

function rowFromCsv(r) {
  const date = parseDate(r.date);
  return {
    date,
    dateKey: toIsoDate(date),
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    maxTemp: Number(r.max_temp_degC),
    minTemp: Number(r.min_temp_degC),
    meanTemp: Number(r.mean_temp_degC),
    humidity: Number(r.mean_humidity_percent),
    meanWindDir: r.mean_wind_direction_compass,
    meanWind: Number(r.mean_wind_speed_mph),
    maxWindDir: r.max_wind_direction_compass,
    maxWind: Number(r.max_wind_speed_mph),
    rainfallRaw: r.rainfall_mm,
    rainfall: parseRain(r.rainfall_mm, state.traceValue),
    sunshine: Number(r.sunshine_hrs)
  };
}

function parseRain(value, traceValue) {
  if (String(value).trim().toUpperCase() === 'TR') return traceValue;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function updateRainfall() {
  state.allRows.forEach(row => row.rainfall = parseRain(row.rainfallRaw, state.traceValue));
}

function aggregateRows(rows, scale) {
  const keyFns = {
    daily: r => r.dateKey,
    weekly: r => toIsoDate(weekStart(r.date)),
    monthly: r => `${r.year}-${String(r.month).padStart(2, '0')}`,
    yearly: r => String(r.year)
  };
  const grouped = groupBy(rows, keyFns[scale] || keyFns.monthly);
  return Array.from(grouped.entries()).map(([key, items]) => {
    const dates = items.map(r => r.date);
    const start = new Date(Math.min(...dates));
    const end = new Date(Math.max(...dates));
    return {
      key,
      label: labelForScale(scale, start, end),
      start,
      end,
      n: items.length,
      year: start.getFullYear(),
      month: start.getMonth() + 1,
      maxTempAvg: mean(items.map(r => r.maxTemp)),
      minTempAvg: mean(items.map(r => r.minTemp)),
      meanTemp: mean(items.map(r => r.meanTemp)),
      maxTempPeak: max(items.map(r => r.maxTemp)),
      minTempLow: min(items.map(r => r.minTemp)),
      humidity: mean(items.map(r => r.humidity)),
      rainTotal: sum(items.map(r => r.rainfall)),
      wetDays: items.filter(r => r.rainfall >= 1).length,
      heavyRainDays: items.filter(r => r.rainfall >= state.thresholds.rain95).length,
      maxRain: max(items.map(r => r.rainfall)),
      meanWind: mean(items.map(r => r.meanWind)),
      maxWindMean: mean(items.map(r => r.maxWind)),
      maxWindPeak: max(items.map(r => r.maxWind)),
      sunshine: mean(items.map(r => r.sunshine))
    };
  }).sort((a, b) => a.start - b.start);
}

function labelForScale(scale, start, end) {
  if (scale === 'daily') return formatDate(start);
  if (scale === 'weekly') return `${formatDate(start)} to ${formatDate(end)}`;
  if (scale === 'monthly') return formatMonth(start);
  return String(start.getFullYear());
}

function annualRows(rows) {
  return aggregateRows(rows, 'yearly');
}

function completeAnnualRows(rows) {
  return annualRows(rows).filter(r => r.n >= 365 && r.year < 2026);
}

function baselineRows() {
  return state.allRows.filter(r => r.year >= 2016 && r.year <= 2025);
}

function monthlyBaseline(metric) {
  const monthly = aggregateRows(baselineRows(), 'monthly');
  const byMonth = groupBy(monthly, r => r.month);
  const result = new Map();
  for (const [month, rows] of byMonth) {
    result.set(Number(month), mean(rows.map(metric)));
  }
  return result;
}

function getCommonChartOptions() {
  return {
    backgroundColor: 'transparent',
    textStyle: { color: palette.text, fontFamily: 'Inter, system-ui, sans-serif' },
    tooltip: { trigger: 'axis', backgroundColor: '#08111f', borderColor: 'rgba(148, 163, 184, 0.36)', textStyle: { color: palette.text } },
    legend: { top: 0, textStyle: { color: palette.muted } },
    grid: { left: 56, right: 42, top: 64, bottom: 72 },
    dataZoom: [
      { type: 'inside', throttle: 50 },
      { type: 'slider', height: 22, bottom: 20, borderColor: 'rgba(148, 163, 184, 0.2)', textStyle: { color: palette.muted } }
    ],
    xAxis: { axisLine: { lineStyle: { color: palette.grid } }, axisLabel: { color: palette.muted }, splitLine: { show: false } },
    yAxis: { axisLine: { lineStyle: { color: palette.grid } }, axisLabel: { color: palette.muted }, splitLine: { lineStyle: { color: palette.grid } } }
  };
}

function makeChart(id, className = 'chart-box') {
  const el = document.createElement('div');
  el.id = id;
  el.className = className;
  document.getElementById('chartHost').appendChild(el);
  const chart = echarts.init(el, null, { renderer: 'canvas' });
  state.charts.push(chart);
  return chart;
}

function disposeCharts() {
  for (const chart of state.charts) chart.dispose();
  state.charts = [];
  document.getElementById('chartHost').innerHTML = '';
  const tableHost = document.getElementById('tableHost');
  tableHost.innerHTML = '';
  tableHost.classList.add('hidden');
}

function setInsights(items) {
  document.getElementById('viewInsights').innerHTML = items.map(item => `
    <div class="insight-item">
      <strong>${item.title}</strong>
      <span>${item.text}</span>
    </div>
  `).join('');
}

function setViewControls(html) {
  document.getElementById('viewControls').innerHTML = html || '';
}

function setHeader(view) {
  document.getElementById('viewEyebrow').textContent = view.eyebrow;
  document.getElementById('viewTitle').textContent = view.title;
  document.getElementById('viewDescription').textContent = view.desc;
}

function refreshNav() {
  const nav = document.getElementById('chartNav');
  nav.innerHTML = views.map(view => `
    <button class="nav-item ${view.id === state.selectedView ? 'active' : ''}" data-view="${view.id}">
      <strong>${view.nav}</strong>
      <span>${view.desc}</span>
    </button>
  `).join('');
  nav.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      state.selectedView = btn.dataset.view;
      render();
    });
  });
}

function applyDateFilter() {
  const startValue = document.getElementById('startDate').value;
  const endValue = document.getElementById('endDate').value;
  const start = startValue ? new Date(startValue + 'T00:00:00') : min(state.allRows.map(r => r.date));
  const end = endValue ? new Date(endValue + 'T23:59:59') : max(state.allRows.map(r => r.date));
  state.filteredRows = state.allRows.filter(r => r.date >= start && r.date <= end);
}

function computeThresholds() {
  const base = baselineRows();
  state.thresholds = {
    maxTemp90: quantile(base.map(r => r.maxTemp), 0.9),
    maxTemp95: quantile(base.map(r => r.maxTemp), 0.95),
    maxTemp99: quantile(base.map(r => r.maxTemp), 0.99),
    minTemp90: quantile(base.map(r => r.minTemp), 0.9),
    rain90: quantile(base.map(r => r.rainfall), 0.9),
    rain95: quantile(base.map(r => r.rainfall), 0.95),
    rain99: quantile(base.map(r => r.rainfall), 0.99),
    wind95: quantile(base.map(r => r.maxWind), 0.95)
  };
}

function buildHeroFacts() {
  const rows = state.allRows;
  const start = min(rows.map(r => r.date));
  const end = max(rows.map(r => r.date));
  const missing = countMissingDays(rows);
  const complete = completeAnnualRows(rows);
  const trend = linearTrend(complete.map(r => ({ x: r.year, y: r.maxTempAvg })));
  document.getElementById('heroFacts').innerHTML = `
    <div class="hero-fact"><strong>${rows.length.toLocaleString()}</strong><span>daily observations</span></div>
    <div class="hero-fact"><strong>${formatDate(start)} to ${formatDate(end)}</strong><span>available date range</span></div>
    <div class="hero-fact"><strong>${missing}</strong><span>missing dates in sequence</span></div>
    <div class="hero-fact"><strong>${trend ? `${trend.slope * 10 >= 0 ? '+' : ''}${number(trend.slope * 10, 2)} °C/decade` : 'n/a'}</strong><span>annual daily max temperature signal, complete years</span></div>
  `;
}

function countMissingDays(rows) {
  const dates = new Set(rows.map(r => r.dateKey));
  const start = min(rows.map(r => r.date));
  const end = max(rows.map(r => r.date));
  let missing = 0;
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    if (!dates.has(toIsoDate(d))) missing += 1;
  }
  return missing;
}

function buildKpis() {
  const rows = state.filteredRows;
  if (!rows.length) {
    document.getElementById('kpiGrid').innerHTML = '';
    return;
  }
  const hottest = rows.reduce((a, b) => b.maxTemp > a.maxTemp ? b : a, rows[0]);
  const wettest = rows.reduce((a, b) => b.rainfall > a.rainfall ? b : a, rows[0]);
  const windiest = rows.reduce((a, b) => b.maxWind > a.maxWind ? b : a, rows[0]);
  const complete = completeAnnualRows(rows);
  const trend = linearTrend(complete.map(r => ({ x: r.year, y: r.maxTempAvg })));
  document.getElementById('kpiGrid').innerHTML = [
    { label: 'Hottest daily max', value: `${number(hottest.maxTemp, 1)} °C`, note: formatDate(hottest.date) },
    { label: 'Wettest day', value: `${number(wettest.rainfall, 1)} mm`, note: formatDate(wettest.date) },
    { label: 'Peak max wind', value: `${number(windiest.maxWind, 0)} mph`, note: `${formatDate(windiest.date)} from ${windiest.maxWindDir}` },
    { label: 'Complete year heat signal', value: trend ? `${trend.slope * 10 >= 0 ? '+' : ''}${number(trend.slope * 10, 2)} °C/decade` : 'n/a', note: 'Annual daily max average' }
  ].map(kpi => `
    <div class="kpi-card">
      <small>${kpi.label}</small>
      <strong>${kpi.value}</strong>
      <p>${kpi.note}</p>
    </div>
  `).join('');
}

function render() {
  applyDateFilter();
  computeThresholds();
  buildKpis();
  refreshNav();
  disposeCharts();
  const view = views.find(v => v.id === state.selectedView) || views[0];
  setHeader(view);
  view.render();
  setTimeout(() => state.charts.forEach(chart => chart.resize()), 0);
}

function renderOverview() {
  setViewControls('');
  const rows = state.filteredRows;
  const annual = completeAnnualRows(rows);
  const maxTrend = linearTrend(annual.map(r => ({ x: r.year, y: r.maxTempAvg })));
  const rainTrend = linearTrend(annual.map(r => ({ x: r.year, y: r.maxRain })));
  const windTrend = linearTrend(annual.map(r => ({ x: r.year, y: r.meanWind })));
  setInsights([
    { title: 'Climate signal, not attribution', text: 'The record is useful for local signals, but it is shorter than a 30 year climate normal.' },
    { title: 'Heat signal', text: maxTrend ? `Average daily maximum temperature changes at about ${signed(maxTrend.slope * 10)} °C per decade across complete years.` : 'Trend needs at least two complete years.' },
    { title: 'Rain and wind extremes', text: `${rainTrend ? `One day rainfall maxima change at about ${signed(rainTrend.slope * 10)} mm per decade.` : ''} ${windTrend ? `Mean wind changes at about ${signed(windTrend.slope * 10)} mph per decade.` : ''}` }
  ]);

  const chart = makeChart('overviewChart', 'chart-box tall');
  const years = annual.map(r => r.year);
  const maxAvg = annual.map(r => r.maxTempAvg);
  const hotDays = annual.map(r => state.allRows.filter(d => d.year === r.year && d.maxTemp >= state.thresholds.maxTemp90).length);
  const rainMax = annual.map(r => r.maxRain);
  const maxTrendLine = maxTrend ? years.map(y => maxTrend.predict(y)) : [];
  chart.setOption({
    ...getCommonChartOptions(),
    title: { text: 'Public climate signal dashboard summary', subtext: 'Temperature trend, heat exceedance, and one day rainfall extremes', textStyle: { color: palette.text }, subtextStyle: { color: palette.muted } },
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: years, axisLabel: { color: palette.muted }, axisLine: { lineStyle: { color: palette.grid } } },
    yAxis: [
      { type: 'value', name: '°C', axisLabel: { color: palette.muted }, splitLine: { lineStyle: { color: palette.grid } } },
      { type: 'value', name: 'Days or mm', axisLabel: { color: palette.muted }, splitLine: { show: false } }
    ],
    series: [
      { name: 'Annual average daily max °C', type: 'line', smooth: true, data: maxAvg, yAxisIndex: 0, symbolSize: 8, lineStyle: { width: 3, color: palette.red }, itemStyle: { color: palette.red } },
      { name: 'Linear heat signal', type: 'line', data: maxTrendLine, yAxisIndex: 0, symbol: 'none', lineStyle: { width: 2, type: 'dashed', color: palette.yellow } },
      { name: `Hot days above p90 ${number(state.thresholds.maxTemp90, 1)} °C`, type: 'bar', data: hotDays, yAxisIndex: 1, itemStyle: { color: palette.orange, opacity: 0.72 } },
      { name: 'Maximum one day rainfall mm', type: 'line', data: rainMax, yAxisIndex: 1, symbolSize: 8, lineStyle: { width: 3, color: palette.blue }, itemStyle: { color: palette.blue } }
    ]
  });
}

function renderAnnualTemperature() {
  const rows = state.filteredRows;
  const annual = annualRows(rows);
  const complete = annual.filter(r => r.n >= 365 && r.year < 2026);
  const trend = linearTrend(complete.map(r => ({ x: r.year, y: r.maxTempAvg })));
  const labels = annual.map(r => r.year);
  const avgMax = mean(complete.map(r => r.maxTempAvg));
  const avgMean = mean(complete.map(r => r.meanTemp));
  setViewControls('');
  setInsights([
    { title: 'Complete years only for trend', text: 'Partial years stay visible but do not drive the linear signal.' },
    { title: 'Daily max temperature signal', text: trend ? `${signed(trend.slope * 10)} °C per decade across complete years.` : 'Trend needs at least two complete years.' },
    { title: 'Warmest annual daily max average', text: recordText(complete, 'maxTempAvg', '°C') }
  ]);
  const chart = makeChart('annualTempChart', 'chart-box tall');
  chart.setOption({
    ...getCommonChartOptions(),
    title: { text: 'Annual temperature profile', subtext: 'Average lines and trend line are included for public interpretation', textStyle: { color: palette.text }, subtextStyle: { color: palette.muted } },
    xAxis: { type: 'category', data: labels, axisLabel: { color: palette.muted }, axisLine: { lineStyle: { color: palette.grid } } },
    yAxis: { type: 'value', name: 'Temperature °C', axisLabel: { color: palette.muted }, splitLine: { lineStyle: { color: palette.grid } } },
    series: [
      { name: 'Average daily maximum', type: 'line', smooth: true, data: annual.map(r => r.maxTempAvg), lineStyle: { width: 3, color: palette.red }, itemStyle: { color: palette.red } },
      { name: 'Annual mean temperature', type: 'line', smooth: true, data: annual.map(r => r.meanTemp), lineStyle: { width: 3, color: palette.yellow }, itemStyle: { color: palette.yellow } },
      { name: 'Average daily minimum', type: 'line', smooth: true, data: annual.map(r => r.minTempAvg), lineStyle: { width: 3, color: palette.blue }, itemStyle: { color: palette.blue } },
      { name: 'Annual hottest day', type: 'scatter', data: annual.map(r => r.maxTempPeak), symbolSize: 12, itemStyle: { color: palette.orange } },
      { name: 'Trend in average daily maximum', type: 'line', data: trend ? labels.map(y => trend.predict(Number(y))) : [], symbol: 'none', lineStyle: { type: 'dashed', width: 2, color: palette.text } },
      { name: 'Long term average daily maximum', type: 'line', data: labels.map(() => avgMax), symbol: 'none', lineStyle: { type: 'dotted', width: 2, color: palette.red } },
      { name: 'Long term mean temperature average', type: 'line', data: labels.map(() => avgMean), symbol: 'none', lineStyle: { type: 'dotted', width: 2, color: palette.yellow } }
    ]
  });
}

function renderTemperatureAnomalies() {
  setViewControls('');
  const monthly = aggregateRows(state.filteredRows, 'monthly');
  const baseline = monthlyBaseline(r => r.meanTemp);
  const anomalies = monthly.map(r => r.meanTemp - baseline.get(r.month));
  const ma12 = movingAverage(anomalies, 12);
  const warmest = monthly.map((r, i) => ({ r, anomaly: anomalies[i] })).sort((a, b) => b.anomaly - a.anomaly)[0];
  setInsights([
    { title: 'Baseline method', text: 'Each month is compared with its own 2016 to 2025 average.' },
    { title: 'Warmest anomaly', text: warmest ? `${warmest.r.label}: ${signed(warmest.anomaly)} °C` : 'No monthly data selected.' },
    { title: 'Rolling signal', text: 'The 12 month line reduces seasonal noise and makes persistent warmth easier to see.' }
  ]);
  const chart = makeChart('tempAnomalyChart', 'chart-box tall');
  chart.setOption({
    ...getCommonChartOptions(),
    title: { text: 'Monthly temperature anomalies', subtext: 'Positive values are warmer than the month specific baseline', textStyle: { color: palette.text }, subtextStyle: { color: palette.muted } },
    xAxis: { type: 'category', data: monthly.map(r => r.label), axisLabel: { color: palette.muted }, axisLine: { lineStyle: { color: palette.grid } } },
    yAxis: { type: 'value', name: 'Anomaly °C', axisLabel: { color: palette.muted }, splitLine: { lineStyle: { color: palette.grid } } },
    series: [
      { name: 'Monthly anomaly', type: 'bar', data: anomalies.map(v => ({ value: v, itemStyle: { color: v >= 0 ? palette.red : palette.blue } })) },
      { name: '12 month rolling average', type: 'line', data: ma12, smooth: true, symbol: 'none', lineStyle: { width: 3, color: palette.yellow } },
      { name: 'Baseline', type: 'line', data: anomalies.map(() => 0), symbol: 'none', lineStyle: { color: palette.text, type: 'dashed' } }
    ]
  });
}

function renderHotDays() {
  setViewControls('');
  const annual = annualRows(state.filteredRows);
  const annualCounts = annual.map(r => {
    const rows = state.filteredRows.filter(d => d.year === r.year);
    return {
      year: r.year,
      n: r.n,
      hotDays: rows.filter(d => d.maxTemp >= state.thresholds.maxTemp90).length,
      warmNights: rows.filter(d => d.minTemp >= state.thresholds.minTemp90).length,
      veryHotDays: rows.filter(d => d.maxTemp >= state.thresholds.maxTemp95).length
    };
  });
  const complete = annualCounts.filter(r => r.n >= 365 && r.year < 2026);
  const hotTrend = linearTrend(complete.map(r => ({ x: r.year, y: r.hotDays })));
  const nightTrend = linearTrend(complete.map(r => ({ x: r.year, y: r.warmNights })));
  setInsights([
    { title: 'Hot day threshold', text: `Daily maximum at or above p90: ${number(state.thresholds.maxTemp90, 1)} °C.` },
    { title: 'Warm night threshold', text: `Daily minimum at or above p90: ${number(state.thresholds.minTemp90, 1)} °C.` },
    { title: 'Extreme heat signal', text: hotTrend ? `Hot days change at about ${signed(hotTrend.slope * 10, 0)} days per decade.` : 'Trend needs complete years.' }
  ]);
  const labels = annualCounts.map(r => r.year);
  const chart = makeChart('hotDaysChart', 'chart-box tall');
  chart.setOption({
    ...getCommonChartOptions(),
    title: { text: 'Annual heat exceedance counts', subtext: 'Counts above the station percentile thresholds', textStyle: { color: palette.text }, subtextStyle: { color: palette.muted } },
    xAxis: { type: 'category', data: labels, axisLabel: { color: palette.muted }, axisLine: { lineStyle: { color: palette.grid } } },
    yAxis: { type: 'value', name: 'Days', axisLabel: { color: palette.muted }, splitLine: { lineStyle: { color: palette.grid } } },
    series: [
      { name: 'Hot days p90', type: 'bar', data: annualCounts.map(r => r.hotDays), itemStyle: { color: palette.orange } },
      { name: 'Warm nights p90', type: 'bar', data: annualCounts.map(r => r.warmNights), itemStyle: { color: palette.red } },
      { name: 'Very hot days p95', type: 'bar', data: annualCounts.map(r => r.veryHotDays), itemStyle: { color: palette.yellow } },
      { name: 'Hot day trend', type: 'line', data: hotTrend ? labels.map(y => hotTrend.predict(Number(y))) : [], symbol: 'none', lineStyle: { type: 'dashed', color: palette.text, width: 2 } },
      { name: 'Warm night trend', type: 'line', data: nightTrend ? labels.map(y => nightTrend.predict(Number(y))) : [], symbol: 'none', lineStyle: { type: 'dashed', color: palette.purple, width: 2 } }
    ]
  });
}

function renderDailyHeatRecords() {
  setViewControls(`<label>Display scale<select id="localScale"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></label>`);
  const localScale = document.getElementById('localScale');
  localScale.value = state.scale;
  localScale.addEventListener('change', () => { state.scale = localScale.value; document.getElementById('aggregationScale').value = state.scale; render(); });
  const data = aggregateRows(state.filteredRows, state.scale);
  const top = [...state.filteredRows].sort((a, b) => b.maxTemp - a.maxTemp).slice(0, 20);
  setInsights([
    { title: 'p90 threshold', text: `${number(state.thresholds.maxTemp90, 1)} °C based on 2016 to 2025 daily maximums.` },
    { title: 'p95 threshold', text: `${number(state.thresholds.maxTemp95, 1)} °C. Useful for high heat alerts and building heat stress discussion.` },
    { title: 'Record high', text: `${number(top[0]?.maxTemp, 1)} °C on ${top[0] ? formatDate(top[0].date) : 'n/a'}.` }
  ]);
  const chart = makeChart('dailyHeatChart', 'chart-box tall');
  chart.setOption({
    ...getCommonChartOptions(),
    title: { text: 'Maximum temperature and percentile thresholds', subtext: `${state.scale} view with high heat reference lines`, textStyle: { color: palette.text }, subtextStyle: { color: palette.muted } },
    xAxis: { type: 'category', data: data.map(r => r.label), axisLabel: { color: palette.muted }, axisLine: { lineStyle: { color: palette.grid } } },
    yAxis: { type: 'value', name: 'Temperature °C', axisLabel: { color: palette.muted }, splitLine: { lineStyle: { color: palette.grid } } },
    series: [
      { name: 'Maximum temperature', type: 'line', data: data.map(r => state.scale === 'daily' ? r.maxTempPeak : r.maxTempAvg), smooth: true, symbol: 'none', lineStyle: { width: 2, color: palette.red } },
      { name: 'p90', type: 'line', data: data.map(() => state.thresholds.maxTemp90), symbol: 'none', lineStyle: { type: 'dashed', color: palette.yellow } },
      { name: 'p95', type: 'line', data: data.map(() => state.thresholds.maxTemp95), symbol: 'none', lineStyle: { type: 'dashed', color: palette.orange } },
      { name: 'p99', type: 'line', data: data.map(() => state.thresholds.maxTemp99), symbol: 'none', lineStyle: { type: 'dotted', color: palette.text } },
      { name: 'Top daily records', type: 'scatter', data: state.scale === 'daily' ? data.map(r => top.some(t => t.dateKey === r.key) ? r.maxTempPeak : null) : [], symbolSize: 12, itemStyle: { color: palette.yellow } }
    ]
  });
}

function renderRainfallExtremes() {
  setViewControls('');
  const annual = annualRows(state.filteredRows);
  const complete = annual.filter(r => r.n >= 365 && r.year < 2026);
  const rainTrend = linearTrend(complete.map(r => ({ x: r.year, y: r.rainTotal })));
  const extremeTrend = linearTrend(complete.map(r => ({ x: r.year, y: r.maxRain })));
  const avgRain = mean(complete.map(r => r.rainTotal));
  setInsights([
    { title: 'Annual rainfall signal', text: rainTrend ? `${signed(rainTrend.slope * 10, 0)} mm per decade across complete years.` : 'Trend needs complete years.' },
    { title: 'One day rainfall signal', text: extremeTrend ? `${signed(extremeTrend.slope * 10, 0)} mm per decade for annual one day maxima.` : 'Trend needs complete years.' },
    { title: 'Wet day definition', text: 'Wet days are days with at least 1 mm of rainfall.' }
  ]);
  const labels = annual.map(r => r.year);
  const chart = makeChart('rainfallExtremesChart', 'chart-box tall');
  chart.setOption({
    ...getCommonChartOptions(),
    title: { text: 'Annual rainfall and extreme rainfall', subtext: 'Totals, wet days, average line, and one day maximums', textStyle: { color: palette.text }, subtextStyle: { color: palette.muted } },
    xAxis: { type: 'category', data: labels, axisLabel: { color: palette.muted }, axisLine: { lineStyle: { color: palette.grid } } },
    yAxis: [
      { type: 'value', name: 'Rainfall mm', axisLabel: { color: palette.muted }, splitLine: { lineStyle: { color: palette.grid } } },
      { type: 'value', name: 'Wet days', axisLabel: { color: palette.muted }, splitLine: { show: false } }
    ],
    series: [
      { name: 'Annual rainfall total', type: 'bar', data: annual.map(r => r.rainTotal), itemStyle: { color: palette.blue } },
      { name: 'Long term annual average', type: 'line', data: annual.map(() => avgRain), symbol: 'none', lineStyle: { type: 'dashed', color: palette.text } },
      { name: 'Rainfall trend', type: 'line', data: rainTrend ? labels.map(y => rainTrend.predict(Number(y))) : [], symbol: 'none', lineStyle: { type: 'dashed', color: palette.green } },
      { name: 'Max one day rainfall', type: 'line', data: annual.map(r => r.maxRain), yAxisIndex: 0, lineStyle: { width: 3, color: palette.orange }, itemStyle: { color: palette.orange } },
      { name: 'Wet days', type: 'line', data: annual.map(r => r.wetDays), yAxisIndex: 1, lineStyle: { width: 2, color: palette.purple }, itemStyle: { color: palette.purple } }
    ]
  });
}

function renderRainfallCalendar() {
  setViewControls('');
  const monthly = aggregateRows(state.filteredRows, 'monthly');
  const baseline = monthlyBaseline(r => r.rainTotal);
  const years = [...new Set(monthly.map(r => r.year))];
  const values = monthly.map(r => [r.month - 1, years.indexOf(r.year), r.rainTotal - baseline.get(r.month), r.rainTotal, r.label]);
  const wettest = [...monthly].sort((a, b) => b.rainTotal - a.rainTotal)[0];
  setInsights([
    { title: 'Anomaly method', text: 'Each month is compared with the 2016 to 2025 average for the same month.' },
    { title: 'Wettest selected month', text: wettest ? `${wettest.label}: ${number(wettest.rainTotal, 1)} mm.` : 'No monthly data selected.' },
    { title: 'Interpretation', text: 'Blue months are wetter than the baseline. Brown months are drier than the baseline.' }
  ]);
  const chart = makeChart('rainfallCalendarChart', 'chart-box tall');
  chart.setOption({
    backgroundColor: 'transparent',
    title: { text: 'Rainfall anomaly calendar', subtext: 'Monthly deviation from the 2016 to 2025 baseline', textStyle: { color: palette.text }, subtextStyle: { color: palette.muted } },
    tooltip: { backgroundColor: '#08111f', borderColor: 'rgba(148, 163, 184, 0.36)', textStyle: { color: palette.text }, formatter: p => `${p.value[4]}<br/>Rainfall: ${number(p.value[3], 1)} mm<br/>Anomaly: ${signed(p.value[2], 1)} mm` },
    grid: { left: 70, right: 30, top: 80, bottom: 50 },
    xAxis: { type: 'category', data: MONTHS, axisLabel: { color: palette.muted }, axisLine: { lineStyle: { color: palette.grid } } },
    yAxis: { type: 'category', data: years, axisLabel: { color: palette.muted }, axisLine: { lineStyle: { color: palette.grid } } },
    visualMap: { min: -260, max: 320, calculable: true, orient: 'horizontal', left: 'center', bottom: 0, textStyle: { color: palette.muted }, inRange: { color: ['#a16207', '#e2e8f0', '#0284c7'] } },
    series: [{ name: 'Rainfall anomaly', type: 'heatmap', data: values, label: { show: false }, emphasis: { itemStyle: { borderColor: '#fff', borderWidth: 1 } } }]
  });
}

function renderSpells() {
  setViewControls('');
  const spells = spellByYear(state.filteredRows);
  const longestDry = [...spells].sort((a, b) => b.dryDays - a.dryDays)[0];
  const longestWet = [...spells].sort((a, b) => b.wetDays - a.wetDays)[0];
  setInsights([
    { title: 'Dry spell rule', text: 'Consecutive days below 1 mm of rainfall.' },
    { title: 'Longest selected dry spell', text: longestDry ? `${longestDry.dryDays} days in ${longestDry.year}.` : 'No spell data selected.' },
    { title: 'Longest selected wet spell', text: longestWet ? `${longestWet.wetDays} days in ${longestWet.year}.` : 'No spell data selected.' }
  ]);
  const labels = spells.map(r => r.year);
  const chart = makeChart('spellsChart', 'chart-box tall');
  chart.setOption({
    ...getCommonChartOptions(),
    title: { text: 'Longest dry and wet spells by year', subtext: 'Useful for water stress, drainage, and public health planning', textStyle: { color: palette.text }, subtextStyle: { color: palette.muted } },
    xAxis: { type: 'category', data: labels, axisLabel: { color: palette.muted }, axisLine: { lineStyle: { color: palette.grid } } },
    yAxis: { type: 'value', name: 'Consecutive days', axisLabel: { color: palette.muted }, splitLine: { lineStyle: { color: palette.grid } } },
    series: [
      { name: 'Longest dry spell', type: 'bar', data: spells.map(r => r.dryDays), itemStyle: { color: palette.yellow } },
      { name: 'Longest wet spell', type: 'bar', data: spells.map(r => r.wetDays), itemStyle: { color: palette.blue } }
    ]
  });
}

function spellByYear(rows) {
  const byYear = groupBy(rows, r => r.year);
  return Array.from(byYear.entries()).map(([year, items]) => {
    const sorted = items.sort((a, b) => a.date - b.date);
    return {
      year: Number(year),
      dryDays: longestRun(sorted, r => r.rainfall < 1),
      wetDays: longestRun(sorted, r => r.rainfall >= 1)
    };
  }).sort((a, b) => a.year - b.year);
}

function longestRun(rows, predicate) {
  let best = 0;
  let current = 0;
  for (const row of rows) {
    if (predicate(row)) {
      current += 1;
      best = Math.max(best, current);
    } else {
      current = 0;
    }
  }
  return best;
}

function renderWindRose() {
  setViewControls(`<label>Wind field<select id="windType"><option value="mean">Mean wind</option><option value="max">Maximum wind</option></select></label>`);
  const windType = document.getElementById('windType');
  windType.value = state.windType || 'mean';
  windType.addEventListener('change', () => { state.windType = windType.value; render(); });
  const type = state.windType || 'mean';
  const rose = buildWindRose(state.filteredRows, type);
  const dominant = rose.totals.map((v, i) => ({ dir: DIRS[i], days: v })).sort((a, b) => b.days - a.days)[0];
  const variable = rose.variable;
  setInsights([
    { title: 'Dominant direction', text: dominant ? `${dominant.dir} has the highest directional frequency in the selected range.` : 'No wind data selected.' },
    { title: 'Variable or calm records', text: `${number(variable, 0)} selected records are variable, calm, or not assigned to a compass sector.` },
    { title: 'Public use', text: 'Wind roses support air quality, odor, smoke, coastal exposure, and rain approach analysis.' }
  ]);
  const chart = makeChart('windRoseChart', 'chart-box tall');
  chart.setOption({
    backgroundColor: 'transparent',
    title: { text: `${type === 'mean' ? 'Mean' : 'Maximum'} wind rose`, subtext: 'Frequency by direction and speed bin', textStyle: { color: palette.text }, subtextStyle: { color: palette.muted } },
    legend: { top: 30, textStyle: { color: palette.muted } },
    tooltip: { backgroundColor: '#08111f', borderColor: 'rgba(148, 163, 184, 0.36)', textStyle: { color: palette.text }, formatter: params => `${params.seriesName}<br/>${params.name}: ${number(params.value, 0)} days` },
    angleAxis: { type: 'category', data: DIRS, axisLabel: { color: palette.muted }, axisLine: { lineStyle: { color: palette.grid } } },
    radiusAxis: { axisLabel: { color: palette.muted }, axisLine: { lineStyle: { color: palette.grid } }, splitLine: { lineStyle: { color: palette.grid } } },
    polar: { radius: '66%' },
    series: rose.bins.map((bin, index) => ({
      type: 'bar',
      name: bin.label,
      data: bin.values,
      coordinateSystem: 'polar',
      stack: 'wind',
      itemStyle: { color: [palette.green, palette.blue, palette.yellow, palette.orange, palette.red][index] }
    }))
  });
}

function buildWindRose(rows, type) {
  const bins = [
    { min: 0, max: 5, label: '0 to 5 mph', values: Array(DIRS.length).fill(0) },
    { min: 5, max: 10, label: '5 to 10 mph', values: Array(DIRS.length).fill(0) },
    { min: 10, max: 15, label: '10 to 15 mph', values: Array(DIRS.length).fill(0) },
    { min: 15, max: 20, label: '15 to 20 mph', values: Array(DIRS.length).fill(0) },
    { min: 20, max: Infinity, label: '20 mph and above', values: Array(DIRS.length).fill(0) }
  ];
  let variable = 0;
  for (const row of rows) {
    const speed = type === 'mean' ? row.meanWind : row.maxWind;
    const dirString = type === 'mean' ? row.meanWindDir : row.maxWindDir;
    const dirs = splitDirections(dirString);
    if (!dirs.length || !Number.isFinite(speed)) {
      variable += 1;
      continue;
    }
    const bin = bins.find(b => speed >= b.min && speed < b.max);
    for (const dir of dirs) {
      const index = DIRS.indexOf(dir);
      if (index >= 0) bin.values[index] += 1 / dirs.length;
    }
  }
  const totals = DIRS.map((_, i) => sum(bins.map(b => b.values[i])));
  return { bins, totals, variable };
}

function splitDirections(value) {
  if (!value) return [];
  return String(value).split(',').map(v => v.trim()).filter(v => DIRS.includes(v));
}

function renderWindTrend() {
  setViewControls('');
  const annual = annualRows(state.filteredRows);
  const complete = annual.filter(r => r.n >= 365 && r.year < 2026);
  const windTrend = linearTrend(complete.map(r => ({ x: r.year, y: r.meanWind })));
  const peakTrend = linearTrend(complete.map(r => ({ x: r.year, y: r.maxWindPeak })));
  const annualP95 = annual.map(a => {
    const rows = state.filteredRows.filter(r => r.year === a.year);
    return quantile(rows.map(r => r.maxWind), 0.95);
  });
  setInsights([
    { title: 'Mean wind signal', text: windTrend ? `${signed(windTrend.slope * 10, 2)} mph per decade across complete years.` : 'Trend needs complete years.' },
    { title: 'Strong wind threshold', text: `Station p95 daily maximum wind is ${number(state.thresholds.wind95, 0)} mph.` },
    { title: 'Planning use', text: 'Useful for tree risk, facade exposure, dust transport, and coastal operations.' }
  ]);
  const labels = annual.map(r => r.year);
  const chart = makeChart('windTrendChart', 'chart-box tall');
  chart.setOption({
    ...getCommonChartOptions(),
    title: { text: 'Annual wind speed indicators', subtext: 'Mean wind, p95 daily max wind, and peak daily max wind', textStyle: { color: palette.text }, subtextStyle: { color: palette.muted } },
    xAxis: { type: 'category', data: labels, axisLabel: { color: palette.muted }, axisLine: { lineStyle: { color: palette.grid } } },
    yAxis: { type: 'value', name: 'Wind speed mph', axisLabel: { color: palette.muted }, splitLine: { lineStyle: { color: palette.grid } } },
    series: [
      { name: 'Annual mean wind', type: 'line', data: annual.map(r => r.meanWind), smooth: true, lineStyle: { width: 3, color: palette.blue }, itemStyle: { color: palette.blue } },
      { name: 'p95 daily maximum wind', type: 'line', data: annualP95, smooth: true, lineStyle: { width: 3, color: palette.yellow }, itemStyle: { color: palette.yellow } },
      { name: 'Peak daily maximum wind', type: 'scatter', data: annual.map(r => r.maxWindPeak), symbolSize: 12, itemStyle: { color: palette.red } },
      { name: 'Mean wind trend', type: 'line', data: windTrend ? labels.map(y => windTrend.predict(Number(y))) : [], symbol: 'none', lineStyle: { type: 'dashed', color: palette.text } },
      { name: 'Peak wind trend', type: 'line', data: peakTrend ? labels.map(y => peakTrend.predict(Number(y))) : [], symbol: 'none', lineStyle: { type: 'dashed', color: palette.red } }
    ]
  });
}

function renderHumiditySunshine() {
  setViewControls('');
  const annual = annualRows(state.filteredRows);
  const monthlyBase = aggregateRows(baselineRows(), 'monthly');
  const byMonth = groupBy(monthlyBase, r => r.month);
  const normals = MONTHS.map((m, i) => {
    const rows = byMonth.get(i + 1) || [];
    return { month: m, humidity: mean(rows.map(r => r.humidity)), sunshine: mean(rows.map(r => r.sunshine)), rain: mean(rows.map(r => r.rainTotal)) };
  });
  const lowestSun = [...normals].sort((a, b) => a.sunshine - b.sunshine)[0];
  const highestHumidity = [...normals].sort((a, b) => b.humidity - a.humidity)[0];
  setInsights([
    { title: 'Least sunshine month', text: lowestSun ? `${lowestSun.month}: ${number(lowestSun.sunshine, 1)} hours per day on average.` : 'No data.' },
    { title: 'Highest humidity month', text: highestHumidity ? `${highestHumidity.month}: ${number(highestHumidity.humidity, 1)} percent mean humidity.` : 'No data.' },
    { title: 'Public use', text: 'Humidity and sunshine help explain heat stress, solar energy, drying, and public comfort.' }
  ]);
  const chart1 = makeChart('humidityAnnualChart', 'chart-box');
  chart1.setOption({
    ...getCommonChartOptions(),
    title: { text: 'Annual humidity and sunshine', subtext: 'Dual axis annual view', textStyle: { color: palette.text }, subtextStyle: { color: palette.muted } },
    xAxis: { type: 'category', data: annual.map(r => r.year), axisLabel: { color: palette.muted }, axisLine: { lineStyle: { color: palette.grid } } },
    yAxis: [
      { type: 'value', name: 'Humidity %', axisLabel: { color: palette.muted }, splitLine: { lineStyle: { color: palette.grid } } },
      { type: 'value', name: 'Sunshine hours', axisLabel: { color: palette.muted }, splitLine: { show: false } }
    ],
    series: [
      { name: 'Mean humidity', type: 'line', data: annual.map(r => r.humidity), smooth: true, lineStyle: { width: 3, color: palette.blue }, itemStyle: { color: palette.blue } },
      { name: 'Mean sunshine hours', type: 'bar', yAxisIndex: 1, data: annual.map(r => r.sunshine), itemStyle: { color: palette.yellow } }
    ]
  });
  const chart2 = makeChart('humidityCycleChart', 'chart-box');
  chart2.setOption({
    ...getCommonChartOptions(),
    dataZoom: [],
    title: { text: 'Monthly normal cycle', subtext: '2016 to 2025 baseline by month', textStyle: { color: palette.text }, subtextStyle: { color: palette.muted } },
    xAxis: { type: 'category', data: MONTHS, axisLabel: { color: palette.muted }, axisLine: { lineStyle: { color: palette.grid } } },
    yAxis: [
      { type: 'value', name: 'Humidity %', axisLabel: { color: palette.muted }, splitLine: { lineStyle: { color: palette.grid } } },
      { type: 'value', name: 'Sunshine or rain', axisLabel: { color: palette.muted }, splitLine: { show: false } }
    ],
    series: [
      { name: 'Humidity normal', type: 'line', data: normals.map(r => r.humidity), lineStyle: { width: 3, color: palette.blue }, itemStyle: { color: palette.blue } },
      { name: 'Sunshine normal', type: 'line', yAxisIndex: 1, data: normals.map(r => r.sunshine), lineStyle: { width: 3, color: palette.yellow }, itemStyle: { color: palette.yellow } },
      { name: 'Rainfall normal', type: 'bar', yAxisIndex: 1, data: normals.map(r => r.rain), itemStyle: { color: palette.green, opacity: 0.55 } }
    ]
  });
}

function renderExtremeTable() {
  setViewControls(`<label>Search table<input id="extremeSearch" type="search" placeholder="Search date, event, direction" /></label>`);
  const input = document.getElementById('extremeSearch');
  input.value = state.tableSearch || '';
  input.addEventListener('input', () => { state.tableSearch = input.value; buildExtremeTable(); });
  setInsights([
    { title: 'Ranked records', text: 'The table includes top ranked temperature, rainfall, wind, low temperature, and low sunshine records.' },
    { title: 'Searchable', text: 'Search by event type, date, year, month, or wind direction.' },
    { title: 'Download source', text: 'Use the top control to download the filtered daily dataset.' }
  ]);
  document.getElementById('tableHost').classList.remove('hidden');
  buildExtremeTable();
}

function buildExtremeTable() {
  const rows = state.filteredRows;
  const events = [];
  const addTop = (label, field, unit, directionField, high = true, count = 25) => {
    [...rows].sort((a, b) => high ? b[field] - a[field] : a[field] - b[field]).slice(0, count).forEach((r, i) => {
      events.push({ rank: i + 1, event: label, date: formatDate(r.date), value: `${number(r[field], field.includes('Wind') ? 0 : 1)} ${unit}`, direction: directionField ? r[directionField] : '', year: r.year });
    });
  };
  addTop('Highest daily maximum temperature', 'maxTemp', '°C');
  addTop('Highest mean temperature', 'meanTemp', '°C');
  addTop('Lowest daily minimum temperature', 'minTemp', '°C', null, false);
  addTop('Highest daily rainfall', 'rainfall', 'mm');
  addTop('Highest daily maximum wind', 'maxWind', 'mph', 'maxWindDir');
  addTop('Lowest sunshine', 'sunshine', 'hrs', null, false);
  const q = (state.tableSearch || '').toLowerCase();
  const filtered = events.filter(e => Object.values(e).join(' ').toLowerCase().includes(q));
  document.getElementById('tableHost').innerHTML = `
    <table>
      <thead>
        <tr><th>Rank</th><th>Event</th><th>Date</th><th>Value</th><th>Direction</th><th>Year</th></tr>
      </thead>
      <tbody>
        ${filtered.map(e => `<tr><td>${e.rank}</td><td>${e.event}</td><td>${e.date}</td><td>${e.value}</td><td>${e.direction}</td><td>${e.year}</td></tr>`).join('')}
      </tbody>
    </table>
  `;
}

function recordText(rows, field, unit) {
  if (!rows.length) return 'No complete years in selected range.';
  const r = [...rows].sort((a, b) => b[field] - a[field])[0];
  return `${r.year}: ${number(r[field], 2)} ${unit}.`;
}

function signed(value, digits = 2) {
  if (!Number.isFinite(value)) return 'n/a';
  return `${value >= 0 ? '+' : ''}${number(value, digits)}`;
}

function downloadFilteredCsv() {
  const header = ['date','max_temp_degC','min_temp_degC','mean_temp_degC','mean_humidity_percent','mean_wind_direction_compass','mean_wind_speed_mph','max_wind_direction_compass','max_wind_speed_mph','rainfall_mm','rainfall_mm_numeric','sunshine_hrs'];
  const lines = [header.join(',')];
  for (const r of state.filteredRows) {
    lines.push([
      r.dateKey,
      r.maxTemp,
      r.minTemp,
      r.meanTemp,
      r.humidity,
      csvEscape(r.meanWindDir),
      r.meanWind,
      csvEscape(r.maxWindDir),
      r.maxWind,
      csvEscape(r.rainfallRaw),
      r.rainfall,
      r.sunshine
    ].join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'hulhule_weather_filtered.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function csvEscape(value) {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function bindControls() {
  document.getElementById('applyFilters').addEventListener('click', render);
  document.getElementById('resetFilters').addEventListener('click', () => {
    const start = min(state.allRows.map(r => r.date));
    const end = max(state.allRows.map(r => r.date));
    document.getElementById('startDate').value = toIsoDate(start);
    document.getElementById('endDate').value = toIsoDate(end);
    state.traceValue = 0.05;
    document.getElementById('traceMode').value = '0.05';
    updateRainfall();
    render();
  });
  document.getElementById('traceMode').addEventListener('change', e => {
    state.traceValue = Number(e.target.value);
    updateRainfall();
    render();
  });
  document.getElementById('aggregationScale').addEventListener('change', e => {
    state.scale = e.target.value;
    render();
  });
  document.getElementById('downloadCsv').addEventListener('click', downloadFilteredCsv);
  window.addEventListener('resize', () => state.charts.forEach(chart => chart.resize()));
}

async function init() {
  try {
    const response = await fetch('./data/Hulhule_daily_data.csv');
    if (!response.ok) throw new Error('CSV file failed to load');
    const text = await response.text();
    state.allRows = parseCsv(text).map(rowFromCsv).sort((a, b) => a.date - b.date);
    const start = min(state.allRows.map(r => r.date));
    const end = max(state.allRows.map(r => r.date));
    document.getElementById('startDate').value = toIsoDate(start);
    document.getElementById('endDate').value = toIsoDate(end);
    bindControls();
    computeThresholds();
    buildHeroFacts();
    render();
  } catch (error) {
    document.getElementById('chartHost').innerHTML = `<div class="insight-item"><strong>Dashboard failed to load</strong><span>${error.message}</span></div>`;
  }
}

init();
