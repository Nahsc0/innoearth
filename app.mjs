const $ = (id) => document.getElementById(id);
const reportSource = 'https://unosat.org/static/unosat_filesystem/3427/UNOSAT_Population_Exposure_FL20221019NGA_1Oct_25Oct2022_Nigeria.pdf';
const languages = {
  en: 'English', ha: 'Hausa', yo: 'Yorùbá', ig: 'Igbo', sw: 'Kiswahili',
  am: 'አማርኛ', om: 'Afaan Oromoo', so: 'Soomaali', ff: 'Fulfulde',
  kr: 'Kanuri', wo: 'Wolof', bm: 'Bamanankan', tw: 'Twi', zu: 'isiZulu',
  xh: 'isiXhosa', sn: 'ChiShona', rw: 'Ikinyarwanda', ln: 'Lingála',
  lg: 'Luganda', ti: 'ትግርኛ', ny: 'Chichewa'
};
const english = {
  'nav-explore': 'Explorer', 'nav-data': 'Data sources', 'nav-guide': 'Methodology',
  title: 'Kaduna flood explorer',
  intro: 'Explore local government areas and published satellite-derived flood exposure from October 2022.',
  'area-title': 'Study area', 'area-label': 'Local government area', 'layer-title': 'Map layers',
  'basemap-title': 'Street basemap', 'boundary-title': 'LGA boundaries', 'opacity-title': 'Boundary opacity',
  'export-area': 'Download boundary GeoJSON', 'export-report': 'Download evidence report',
  'event-title': 'October 2022 floods', 'ask-title': 'Research assistant',
  'ask-help': 'Choose a question about the selected area.', 'ask-button': 'Show answer',
  'period-label': 'Satellite observation period', 'export-flood': 'Download selected flood layer'
};
const hausa = {
  'nav-explore': 'Binciken taswira', 'nav-data': 'Tushen bayanai', 'nav-guide': 'Hanyar bincike',
  title: 'Binciken ambaliyar ruwa a Kaduna',
  intro: 'Duba ƙananan hukumomi da bayanan ambaliyar ruwa da aka wallafa daga hotunan tauraron ɗan adam na Oktoba 2022.',
  'area-title': 'Yankin bincike', 'area-label': 'Ƙaramar hukuma', 'layer-title': 'Sassan taswira',
  'basemap-title': 'Taswirar tituna', 'boundary-title': 'Iyakar ƙananan hukumomi',
  'opacity-title': 'Bayyanar iyakoki', 'export-area': 'Sauke iyakoki (GeoJSON)',
  'export-report': 'Sauke rahoto', 'event-title': 'Ambaliyar Oktoba 2022',
  'ask-title': 'Mataimakin bincike', 'ask-help': 'Zaɓi tambaya game da yankin da ka zaɓa.',
  'ask-button': 'Nuna amsa', 'period-label': 'Lokacin da aka ɗauki hotuna',
  'export-flood': 'Sauke bayanan ruwan da aka zaɓa'
};
const map = L.map('map', { scrollWheelZoom: false }).setView([10.4, 7.7], 8);
map.attributionControl.setPrefix(false);
const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
}).addTo(map);
const areas = L.geoJSON(null, {
  style(feature) {
    const active = feature.properties.shapeName === $('area').value;
    const opacity = Number($('opacity').value) / 100;
    return { color: active ? '#0b0f39' : '#1d32f2', opacity, weight: active ? 3 : 1.5,
      fillColor: '#b5ccff', fillOpacity: opacity * (active ? 0.34 : 0.1) };
  },
  onEachFeature(feature, layer) {
    const name = feature.properties.shapeName;
    layer.bindTooltip(name);
    layer.on('click', () => {
      $('area').value = name;
      updateSelection();
    });
  }
}).addTo(map);
const water = L.geoJSON(null, {
  interactive: false,
  style: { color: '#075574', weight: 1, fillColor: '#1589ab', fillOpacity: 0.78 },
  attribution: 'Satellite flood layer: UNITAR / UNOSAT (adapted)'
}).addTo(map);

let registry;
const floodLayers = {};
let language = localStorage.getItem('innoearth-language') || 'en';
if (!Object.hasOwn(languages, language)) language = 'en';
let asked = false;
const areaName = () => $('area').value || 'Kaduna State';
const selectedPeriod = () => registry?.flood.periods[$('period').value];
const number = (value) => new Intl.NumberFormat(language, { maximumFractionDigits: 3 }).format(value);
const reading = () => {
  const period = selectedPeriod();
  return $('area').value ? period?.lgaKm2[$('area').value] : period?.stateKm2;
};

function addMetric(list, label, value) {
  const term = document.createElement('dt');
  const definition = document.createElement('dd');
  term.textContent = label;
  definition.textContent = value;
  list.append(term, definition);
}

function renderEvidence() {
  const list = document.createElement('dl');
  const value = reading();
  const stateOctober = !$('area').value && $('period').value === 'october';
  addMetric(list, language === 'ha' ? 'Yankin ruwan da tauraron ɗan adam ya gano' : 'Mapped floodwater in selected area',
    value === undefined ? '—' : `${number(value)} km²`);
  if (stateOctober) {
    addMetric(list, language === 'ha' ? 'Faɗin ruwan da UNOSAT ta wallafa' : 'UNOSAT published flood extent', `${number(456)} km²`);
    addMetric(list, language === 'ha' ? 'Mutanen da wataƙila ambaliyar ta shafa' : 'People potentially exposed · UNOSAT', number(120699));
  }
  const detail = document.createElement('p');
  detail.textContent = stateOctober
    ? 'Published totals use the provider’s boundaries and methodology. The clipped area uses GRID3.'
    : 'Population exposure is available here for Kaduna State in October 2022 only.';
  $('results').replaceChildren(list, detail);
}

function renderAnswer() {
  if (!asked) return;
  const topic = $('question').value;
  const value = reading();
  const period = selectedPeriod();
  let answer;
  if (topic === 'source') {
    answer = 'Flood polygons come from UNITAR / UNOSAT’s VIIRS analysis. InnoEarth clips those polygons to GRID3 boundaries and computes WGS84 ellipsoidal areas. Published Kaduna totals come from UNOSAT Table 3.';
  } else if (topic === 'access') {
    answer = language === 'ha'
      ? 'Ba a ƙididdige sauyin lokacin tafiya zuwa cibiyoyin lafiya ba. Ana buƙatar bayanan hanyoyi, cibiyoyin lafiya da tabbacin hanyoyin da ambaliyar ta rufe.'
      : 'Travel-time change is unavailable. A road network, facility data and evidence of road disruption are required to estimate it.';
  } else if (value === undefined) {
    answer = 'The flood geometry did not load. A mapped area is unavailable.';
  } else {
    answer = language === 'ha'
      ? `A ${areaName()}, bayanan UNOSAT daga ${period.start} zuwa ${period.end} sun nuna ruwan ambaliya a faɗin km² ${number(value)} a cikin iyakokin GRID3.`
      : `For ${areaName()}, the UNOSAT interval ${period.start} to ${period.end} covers ${number(value)} km² of mapped floodwater inside GRID3 boundaries.`;
    if (!$('area').value && $('period').value === 'october') {
      answer += language === 'ha'
        ? ` UNOSAT ta ƙiyasta cewa wataƙila ambaliyar ta shafi mutane ${number(120699)}.`
        : ` UNOSAT separately estimated ${number(120699)} people potentially exposed statewide.`;
    }
  }
  const output = document.createElement('p');
  const translated = language === 'ha' && topic !== 'source' && value !== undefined;
  output.lang = translated ? 'ha' : 'en';
  output.textContent = `${language !== 'en' && !translated ? 'English fallback · ' : ''}${answer} `;
  const link = document.createElement('a');
  link.href = reportSource;
  link.textContent = 'UNOSAT';
  output.append(link);
  $('answer').replaceChildren(output);
}

function updateSelection(zoom = true) {
  areas.resetStyle();
  const layer = areas.getLayers().find((candidate) => candidate.feature.properties.shapeName === $('area').value);
  if (zoom && areas.getLayers().length) map.fitBounds(layer ? layer.getBounds() : areas.getBounds(), { padding: [20, 20], maxZoom: 12 });
  renderEvidence();
  renderAnswer();
}

function updatePeriod() {
  const data = floodLayers[$('period').value];
  water.clearLayers();
  if (data) water.addData(data);
  $('export-flood').disabled = !data;
  renderEvidence();
  renderAnswer();
}

function download(name, value, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function applyLanguage() {
  document.documentElement.lang = language === 'ha' ? 'ha' : 'en';
  for (const [id, label] of Object.entries(language === 'ha' ? hausa : english)) $(id).textContent = label;
  $('locale-status').textContent = language === 'ha'
    ? 'Hausa na gwaji · Wasu rubutu suna da Turanci'
    : language === 'en' ? '' : `${languages[language]} · English fallback; translation pending`;
  renderEvidence();
  renderAnswer();
}
async function read(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}
for (const [code, label] of Object.entries(languages)) $('language').add(new Option(label, code));
$('language').value = language;
$('language').onchange = () => {
  language = $('language').value;
  localStorage.setItem('innoearth-language', language);
  applyLanguage();
};
$('tiles').onchange = (e) => e.target.checked ? tiles.addTo(map) : tiles.remove();
$('bounds').onchange = (e) => e.target.checked ? areas.addTo(map) : areas.remove();
$('water').onchange = (e) => e.target.checked ? water.addTo(map) : water.remove();
$('opacity').oninput = () => areas.resetStyle();
$('area').onchange = () => updateSelection();
$('period').onchange = updatePeriod;
$('ask').onsubmit = (e) => { e.preventDefault(); asked = true; renderAnswer(); };
$('export-area').onclick = () => {
  const features = areas.toGeoJSON().features.filter((f) => !$('area').value || f.properties.shapeName === $('area').value);
  download('kaduna-boundary.geojson', { type: 'FeatureCollection', features,
    attribution: 'GRID3 via geoBoundaries; CC BY 4.0', source: registry?.boundary.metadata.simplifiedGeometryGeoJSON }, 'application/geo+json');
};
$('export-flood').onclick = () => download('kaduna-floodwater.geojson', { ...floodLayers[$('period').value],
  attribution: 'UNITAR / UNOSAT; CC BY-SA; clipped to Kaduna', source: registry.flood.source }, 'application/geo+json');
$('export-report').onclick = () => download('innoearth-kaduna-evidence.json', {
  area: areaName(), observation: selectedPeriod() && { start: selectedPeriod().start, end: selectedPeriod().end },
  clippedFloodwaterKm2: reading() ?? null,
  publishedStateOctober: !$('area').value && $('period').value === 'october'
    ? { floodwaterKm2: 456, potentiallyExposedPeople: 120699, source: reportSource, table: 3 } : null,
  healthcareTravelTimeChange: null, floodForecast: null, source: registry?.flood.source,
  assistant: asked ? { language: $('answer').firstElementChild?.lang, text: $('answer').textContent } : null
});

applyLanguage();
try {
  const [boundaries, sources, september, october] = await Promise.all([
    read('data/kaduna.geojson'), read('data/registry.json'), read('data/september.geojson'), read('data/october.geojson')
  ]);
  registry = sources;
  Object.assign(floodLayers, { september, october });
  areas.addData(boundaries);
  for (const name of Object.keys(registry.flood.periods.october.lgaKm2)) $('area').add(new Option(name, name));
  $('export-area').disabled = false;
  $('map-note').textContent = 'Blue polygons show UNOSAT satellite-detected floodwater clipped to GRID3 boundaries.';
  updatePeriod();
  updateSelection();
} catch (error) {
  $('map-note').textContent = 'The local geospatial layers could not be loaded. Check the server and generated data.';
  console.error(error);
}

