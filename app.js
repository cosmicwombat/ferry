/* Whatcom Chief Ferry — site widgets
 * NOAA tides + NWS marine forecast.
 * Pure vanilla JS, no build step.
 */

// ---------- NOAA TIDES (Cherry Point station 9449424) ----------
async function loadTides() {
  const el = document.getElementById('tides-widget');
  if (!el) return;
  // NOAA CO-OPS API: next high/low predictions
  const today = new Date();
  const yyyymmdd = today.toISOString().slice(0, 10).replace(/-/g, '');
  const url = `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&application=whatcomchief&begin_date=${yyyymmdd}&range=36&datum=MLLW&station=9449424&time_zone=lst_ldt&units=english&interval=hilo&format=json`;
  try {
    const r = await fetch(url);
    const data = await r.json();
    if (!data.predictions) throw new Error('no predictions');
    const now = new Date();
    const upcoming = data.predictions
      .map(p => ({ ...p, d: new Date(p.t.replace(' ', 'T')) }))
      .filter(p => p.d > now)
      .slice(0, 4);
    if (upcoming.length === 0) throw new Error('no upcoming');
    const rows = upcoming.map(p => {
      const label = p.type === 'H' ? 'High' : 'Low';
      const time = p.d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      const day = p.d.toLocaleDateString('en-US', { weekday: 'short' });
      return `
        <div class="flex justify-between items-center text-sm py-1 border-b border-gray-100 last:border-0">
          <span class="font-medium ${p.type === 'H' ? 'text-chief-blue' : 'text-gray-600'}">${label} Tide</span>
          <span class="text-gray-700">${day} ${time}</span>
          <span class="font-bold text-gray-800">${parseFloat(p.v).toFixed(1)} ft</span>
        </div>`;
    }).join('');
    el.innerHTML = `
      <h3 class="font-bold text-chief-blue mb-2">🌊 Tides — Cherry Point</h3>
      ${rows}
      <p class="text-xs text-gray-400 mt-2">Source: NOAA CO-OPS station 9449424</p>
    `;
  } catch (e) {
    el.innerHTML = '<p class="text-sm text-gray-500">Tide data unavailable.</p>';
  }
}

// ---------- MARINE FORECAST (NWS marine zones) ----------
async function fetchZoneForecast(zone) {
  const r = await fetch(`https://api.weather.gov/zones/forecast/${zone}/forecast`, {
    headers: { 'Accept': 'application/geo+json' }
  });
  if (!r.ok) throw new Error(`${zone} HTTP ${r.status}`);
  const data = await r.json();
  if (!data || !data.properties || !Array.isArray(data.properties.periods) || data.properties.periods.length === 0) {
    throw new Error(`${zone} no periods`);
  }
  return data;
}

async function loadMarine() {
  const el = document.getElementById('marine-widget');
  if (!el) return;
  // Northern Inland Waters and adjacent zones as fallbacks
  const zones = ['PZZ135', 'PZZ130', 'PZZ133', 'PZZ131'];
  try {
    let data, usedZone;
    let lastErr;
    for (const z of zones) {
      try { data = await fetchZoneForecast(z); usedZone = z; break; }
      catch (err) { lastErr = err; console.warn('Marine zone failed:', z, err); }
    }
    if (!data) throw lastErr || new Error('All marine zones failed');

    const periods = data.properties.periods.slice(0, 2);
    const rows = periods.map(p => `
      <div class="mb-2">
        <div class="font-semibold text-chief-blue text-sm">${p.name}</div>
        <div class="text-xs text-gray-700 leading-snug">${p.detailedForecast}</div>
      </div>`).join('');

    // Active marine alerts for the zone (non-fatal)
    let alertHtml = '';
    try {
      const ar = await fetch(`https://api.weather.gov/alerts/active/zone/${usedZone}`, {
        headers: { 'Accept': 'application/geo+json' }
      });
      if (ar.ok) {
        const adata = await ar.json();
        if (adata.features && adata.features.length > 0) {
          alertHtml = adata.features.map(a => `
            <div class="bg-alert-red/10 border-l-4 border-alert-red p-2 mb-2 rounded">
              <div class="font-bold text-alert-red text-sm">⚠️ ${a.properties.event}</div>
              <div class="text-xs text-gray-700">${a.properties.headline || ''}</div>
            </div>`).join('');
        }
      }
    } catch (e) { /* ignore alert errors */ }

    el.innerHTML = `
      <h3 class="font-bold text-chief-blue mb-2">⛵ Marine Forecast — Northern Inland Waters</h3>
      ${alertHtml}
      ${rows}
      <p class="text-xs text-gray-400 mt-1">Source: NWS zone ${usedZone}</p>
    `;
  } catch (e) {
    console.error('loadMarine failed:', e);
    el.innerHTML = '<p class="text-sm text-gray-500">Marine forecast unavailable.</p>';
  }
}

// ---------- BOAT LOCATION (from ferry-status-worker) ----------
const STATUS_API = 'https://ferry-status-worker.cosmicwombat.workers.dev';

async function loadBoatStatus() {
  const el = document.getElementById('boat-status');
  if (!el) return;
  try {
    const r = await fetch(STATUS_API + '/status');
    const d = await r.json();
    const map = {
      lummi:      { label: 'At Lummi Island',     cls: 'text-safe-green' },
      gooseberry: { label: 'At Gooseberry Point',  cls: 'text-safe-green' },
      crossing:   { label: 'Crossing',             cls: 'text-chief-gold' },
      unknown:    { label: 'Determining\u2026',   cls: 'text-gray-500' },
    };
    const info = map[d.location] || map.unknown;
    let when = '';
    if (d.updated) {
      const mins = Math.round((Date.now() - d.updated) / 60000);
      when = mins <= 1 ? 'just now' : mins + ' min ago';
    }
    el.innerHTML = `
      <div class="text-xs uppercase tracking-wider text-chief-gold font-bold">Ferry Location</div>
      <div class="text-3xl font-extrabold ${info.cls} mt-1">\uD83D\uDEA2 ${info.label}</div>
      ${when ? `<div class="text-xs text-gray-400 mt-1">Updated ${when}</div>` : ''}
    `;
  } catch (e) {
    el.innerHTML = '<p class="text-sm text-gray-500">Ferry location unavailable.</p>';
  }
}

// ---------- INIT ----------
document.addEventListener('DOMContentLoaded', () => {
  loadTides();
  loadMarine();
  // Ferry Location pill hidden 2026-07-09 (ferry_live_location.py retired) — re-enable when rebuilt
  // loadBoatStatus();
  // setInterval(loadBoatStatus, 45 * 1000); // refresh location every 45s
});
