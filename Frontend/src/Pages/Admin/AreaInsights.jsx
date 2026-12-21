import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { toast } from 'react-hot-toast';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Printer,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Info,
  Lightbulb,
  Flame,
  ShieldAlert,
  MapPin,
  Search,
  Globe,
  Loader2,
  ChevronDown,
  Layers,
  Zap,
  Wrench,
  Eye,
  X,
  Activity,
  Thermometer,
  Clock,
  Sparkles,
  Building2,
  Radio,
  Copy,
  Users,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { fetchInsights, searchNominatimLocations } from '../../services/api';
import HotspotDetailPanel from '../../components/admin/HotspotDetailPanel';
import AnalyticsSection from '../../components/dashboard/AnalyticsSection';
import PrintReport from './PrintReport.jsx';
import { humaniseCategory } from '../../utils/reportLabels.js';
import { formatAdminDate } from '../../utils/formatDate.js';
import {
  temperatureAxisDomain,
  summariseTemperature,
  barWidthPct,
} from '../../utils/chartHelpers.js';

const TIER_STYLES = {
  critical: 'bg-red-50 text-red-700 border-red-200',
  high: 'bg-orange-50 text-orange-700 border-orange-200',
  moderate: 'bg-amber-50 text-amber-800 border-amber-300',
  low: 'bg-yellow-50 text-yellow-800 border-yellow-300',
  unknown: 'bg-slate-100 text-slate-600 border-slate-200',
};

const ACTION_METADATA = {
  'dense-pop-priority': {
    title: 'Set up shaded cooling places and drinking water points',
    leadAgency: 'Municipal Corporation / PDMA & Rescue 1122',
    urgency: 'High priority',
    urgencyStyle: 'bg-red-50 text-red-700 border-red-200',
  },
  'monitor-volume': {
    title: 'Watch heat stress closely and act fast',
    leadAgency: 'District Health Office & Emergency Ops Centre',
    urgency: 'Keep checking',
    urgencyStyle: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  'standard-advisory': {
    title: 'Send a local heat and drinking water warning',
    leadAgency: 'District Administration / Public Info Office',
    urgency: 'Public health',
    urgencyStyle: 'bg-green-50 text-green-800 border-green-200',
  },
  'extreme-temp-protocol': {
    title: 'Open night cooling places in extreme heat',
    leadAgency: 'PDMA / Civil Protection',
    urgency: 'Urgent',
    urgencyStyle: 'bg-red-100 text-red-800 border-red-300',
  },
  'verify-coverage': {
    title: 'Check relief cover and supplies on the ground',
    leadAgency: 'Field Inspection Teams / Municipal Corp',
    urgency: 'Check first',
    urgencyStyle: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  'school-shift': {
    title: 'Change school and care facility hours',
    leadAgency: 'District Education Authority',
    urgency: 'Protection',
    urgencyStyle: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

const PHASE_CONFIG = {
  1: {
    name: 'Phase 1: Help now (First 48 Hours)',
    short: 'Phase 1 • First 48h',
    badge: 'bg-red-50 text-red-700 border-red-200',
    topBar: 'bg-red-500',
    icon: Zap,
    timeline: 'Immediate (0–48 hours)',
    subtitle: 'Drinking water points, mobile cooling units & public heat alerts',
  },
  2: {
    name: 'Phase 2: Preventive Measures (Weeks 1–2)',
    short: 'Phase 2 • Weeks 1–2',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    topBar: 'bg-amber-500',
    icon: Wrench,
    timeline: 'Short-term (Weeks 1–2)',
    subtitle: 'Adjust school/work hours, protect vulnerable sites & prepare clinics',
  },
  3: {
    name: 'Phase 3: Ongoing Monitoring & Watch',
    short: 'Phase 3 • Ongoing Watch',
    badge: 'bg-green-50 text-green-800 border-green-200',
    topBar: 'bg-green-700',
    icon: Eye,
    timeline: 'Keep checking',
    subtitle: 'Track incoming heat reports and escalate if reports spike',
  },
};

function resolveActionMetadata(id, text) {
  if (ACTION_METADATA[id]) {
    return ACTION_METADATA[id];
  }
  const cleanStr = String(text || '').toLowerCase();
  if (/water|cooling|hydrat/i.test(cleanStr)) {
    return {
      title: 'Set up shaded cooling places and drinking water points',
      leadAgency: 'Municipal Corporation / PDMA & Rescue 1122',
      urgency: 'High priority',
      urgencyStyle: 'bg-red-50 text-red-700 border-red-200',
    };
  }
  if (/health|hospital|clinic|medical/i.test(cleanStr)) {
    return {
      title: 'Prepare clinics for heat stroke cases',
      leadAgency: 'Health Department',
      urgency: 'High priority',
      urgencyStyle: 'bg-red-50 text-red-700 border-red-200',
    };
  }
  if (/advisory|alert|warning|broadcast/i.test(cleanStr)) {
    return {
      title: 'Send a local heat warning',
      leadAgency: 'District Administration',
      urgency: 'Public health',
      urgencyStyle: 'bg-green-50 text-green-800 border-green-200',
    };
  }
  if (/monitor|surveillance|double/i.test(cleanStr)) {
    return {
      title: 'Check reports every day',
      leadAgency: 'District Health Office',
      urgency: 'Keep checking',
      urgencyStyle: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  return {
    title: 'Add cooling where it is needed most',
    leadAgency: 'Municipal Corporation / District Administration',
    urgency: 'ACTION NEEDED',
    urgencyStyle: 'bg-slate-100 text-slate-700 border-slate-200',
  };
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// API sentences are shown as plain copy: no em dashes in the briefing.
function plainBriefingText(text) {
  return typeof text === 'string' ? text.replace(/\s*\u2014\s*/g, ', ') : text;
}

// Pre-defined City Codes (3-letter abbreviations)
const CITY_CODES = {
  karachi: 'KHI',
  lahore: 'LHR',
  faisalabad: 'FSD',
  multan: 'MUX',
  rawalpindi: 'RWP',
  islamabad: 'ISB',
  peshawar: 'PEW',
  quetta: 'QTA',
  gujranwala: 'GUJ',
  sialkot: 'SKT',
  hyderabad: 'HYD',
  bahawalpur: 'BWP',
  sukkur: 'SKR',
  larkana: 'LKN',
  mardan: 'MDN',
  abbottabad: 'ABT',
  sargodha: 'SGD',
  gujrat: 'GJT',
  sahiwal: 'SWL',
  sheikhupura: 'SKP',
  jhang: 'JHG',
  rahim_yar_khan: 'RYK',
  kasur: 'KSR',
  okara: 'OKR',
  mingora: 'MNG',
  deraismailkhan: 'DIK',
  d_g_khan: 'DGK',
  mirpur: 'MPR',
  gwadar: 'GWD',
  turbat: 'TRB',
  khuzdar: 'KZD',
  chaman: 'CHM',
};

// Pre-defined Area / Locality Codes (3-letter abbreviations)
const AREA_CODES = {
  'gulshan-e-iqbal': 'GLS',
  'gulshan': 'GLS',
  'saddar': 'SDR',
  'gulberg': 'GLB',
  'johar town': 'JHR',
  'johar': 'JHR',
  'madina town': 'MDN',
  'gulgasht colony': 'GLG',
  'gulgasht': 'GLG',
  'cantt': 'CNT',
  'cantonment': 'CNT',
  'model town': 'MDL',
  'satellite town': 'STL',
  'blue area': 'BLU',
  'g-9 markaz': 'G09',
  'g-9': 'G09',
  'g-8': 'G08',
  'g-10': 'G10',
  'f-6': 'F06',
  'f-7': 'F07',
  'f-8': 'F08',
  'f-10': 'F10',
  'i-8': 'I08',
  'i-9': 'I09',
  'i-10': 'I10',
  'latifabad': 'LTF',
  'qasimabad': 'QSM',
  'hayatabad': 'HYT',
  'university town': 'UNI',
  'korangi': 'KRG',
  'clifton': 'CLF',
  'north nazimabad': 'NNZ',
  'nazimabad': 'NZM',
  'dha': 'DHA',
  'malir': 'MLR',
  'lyari': 'LYR',
  'site': 'SIT',
  'jinnah colony': 'JNH',
  'peoples colony': 'PPL',
  'allama iqbal town': 'AIT',
  'iqbal town': 'AIT',
  'defence': 'DEF',
  'bahria town': 'BHR',
  'samundri road': 'SMD',
  'shamsabad': 'SHM',
  'liaquat bagh': 'LQT',
  'wariach': 'WRC',
};

function getCityCode(cityName) {
  if (!cityName) return 'PAK';
  const clean = String(cityName).trim().toLowerCase().replace(/[^a-z]/g, '');
  if (CITY_CODES[clean]) return CITY_CODES[clean];
  for (const [k, code] of Object.entries(CITY_CODES)) {
    if (clean.includes(k) || k.includes(clean)) return code;
  }
  const letters = clean.replace(/[^a-z]/g, '').toUpperCase();
  return letters.slice(0, 3).padEnd(3, 'X');
}

function getAreaCode(areaName) {
  if (!areaName) return 'ZON';
  const clean = String(areaName).trim().toLowerCase();
  if (AREA_CODES[clean]) return AREA_CODES[clean];
  for (const [k, code] of Object.entries(AREA_CODES)) {
    if (clean.includes(k) || k.includes(clean)) return code;
  }
  const words = clean.split(/[\s\-_]+/).filter(Boolean);
  if (words.length >= 3) {
    return (words[0][0] + words[1][0] + words[2][0]).toUpperCase();
  }
  if (words.length === 2) {
    return (words[0].slice(0, 2) + words[1].slice(0, 1)).toUpperCase();
  }
  const letters = clean.replace(/[^a-z0-9]/g, '');
  const consonants = letters.replace(/[aeiou]/g, '');
  if (consonants.length >= 3) {
    return consonants.slice(0, 3).toUpperCase();
  }
  return letters.slice(0, 3).toUpperCase().padEnd(3, 'X');
}

function getClusterNum(clusterId, fallbackIndex = 0) {
  if (clusterId) {
    const match = String(clusterId).match(/\d+/);
    if (match) return match[0].padStart(2, '0');
  }
  return String(fallbackIndex + 1).padStart(2, '0');
}

function getHotspotLocality(h) {
  if (!h) return '';
  if (h.area && h.city && h.area.toLowerCase() !== h.city.toLowerCase()) return h.area;
  if (h.district && h.city && h.district.toLowerCase() !== h.city.toLowerCase()) return h.district;
  if (h.zone && h.city && h.zone.toLowerCase() !== h.city.toLowerCase()) return h.zone;
  return h.area || h.district || h.zone || '';
}

function formatClusterCode(h, scopeMode = 'city', index = 0) {
  if (!h) return `CL-${String(index + 1).padStart(2, '0')}`;

  const locality = getHotspotLocality(h);
  const num = getClusterNum(h.clusterId, index);
  const cityCode = getCityCode(h.city);
  const areaCode = locality ? getAreaCode(locality) : cityCode;

  // In Province Scope: combine City + Area so all clusters across the province are globally distinct
  // e.g. LHR-GLB-01, MUX-GLG-01, KHI-GLS-01
  if (scopeMode === 'province') {
    return `${cityCode}-${areaCode}-${num}`;
  }

  // In City Scope (e.g. Karachi, Lahore): area-wise identifier
  // e.g. GLS-01 (Gulshan-e-Iqbal), SDR-02 (Saddar), GLB-01 (Gulberg)
  return `${areaCode}-${num}`;
}

function formatClusterLocation(h, fallback = 'Zone', scopeMode = 'city') {
  if (!h) return fallback;
  const locality = getHotspotLocality(h);
  if (locality) {
    if (scopeMode === 'city') {
      return locality;
    }
    return `${h.city} (${locality})`;
  }
  return h.area || h.district || h.city || fallback;
}



function CustomTooltip({ active, payload, label, unit = '' }) {
  if (active && payload && payload.length) {
    const val = payload[0].value;
    return (
      <div className="bg-slate-900/95 text-white px-3 py-2 text-xs shadow-sm border border-slate-800">
        <p className="font-semibold text-slate-300 mb-0.5">{label}</p>
        <p className="font-bold text-green-400">
          {val != null ? `${val}${unit}` : 'No data'}
        </p>
      </div>
    );
  }
  return null;
}

const PROVINCES = [
  { id: 'punjab', name: 'Punjab', city: 'Lahore' },
  { id: 'sindh', name: 'Sindh', city: 'Karachi' },
  { id: 'kpk', name: 'Khyber Pakhtunkhwa', city: 'Peshawar' },
  { id: 'balochistan', name: 'Balochistan', city: 'Quetta' },
  { id: 'islamabad', name: 'Islamabad Capital Territory', city: 'Islamabad' },
  { id: 'ajk', name: 'Azad Kashmir', city: 'Muzaffarabad' },
  { id: 'gb', name: 'Gilgit Baltistan', city: 'Gilgit' },
];

export default function AreaInsights() {
  const [scopeMode, setScopeMode] = useState('city'); // 'city' | 'province'
  const [selectedCity, setSelectedCity] = useState('Karachi');
  const [selectedCityProvince, setSelectedCityProvince] = useState('');
  const [citySearchInput, setCitySearchInput] = useState('Karachi');
  const [selectedProvince, setSelectedProvince] = useState(PROVINCES[0].name); // 'Punjab'
  const [days, setDays] = useState(30);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [dataStale, setDataStale] = useState(false);

  // Live Nominatim OpenStreetMap Search State
  const [nominatimResults, setNominatimResults] = useState([]);
  const [searchingOsm, setSearchingOsm] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const searchContainerRef = useRef(null);
  const osmAbortRef = useRef(null);

  const loadData = useCallback(async (mode, city, province, currentDays) => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        days: currentDays,
      };
      if (mode === 'city') {
        params.city = (city || 'Karachi').trim();
        if (province && province.trim()) {
          params.province = province.trim();
        }
      } else {
        const provDef = PROVINCES.find((p) => p.name === province) || PROVINCES[0];
        params.province = provDef.name;
        params.city = provDef.city || provDef.name;
      }
      const res = await fetchInsights(params);
      setData(res);
      setDataStale(false);
    } catch (err) {
      console.error('Failed to load area report:', err?.response?.status ?? 'network error');
      const msg =
        err?.response?.data?.message ||
        (err?.response?.status === 503
          ? 'The report service is not available right now.'
          : err?.response?.status === 400
            ? 'City not recognized. Please choose a Pakistani city from the search suggestions.'
            : 'The area report could not be prepared.');
      setError(msg);
      // A failed reload keeps the previous briefing visible but stale:
      // export stays disabled until a fresh load succeeds.
      setDataStale(true);
      toast.error(msg, { position: 'top-right' });
    } finally {
      setLoading(false);
    }
  }, []);

  // Sync state on filter change
  useEffect(() => {
    if (scopeMode === 'city') {
      loadData('city', selectedCity, selectedCityProvince, days);
    } else {
      loadData('province', '', selectedProvince, days);
    }
  }, [scopeMode, selectedCity, selectedCityProvince, selectedProvince, days, loadData]);

  // Live OpenStreetMap Nominatim search debounced
  useEffect(() => {
    if (scopeMode !== 'city') return;
    const query = citySearchInput.trim();
    if (query.length < 2) {
      setNominatimResults([]);
      setSearchingOsm(false);
      return;
    }

    setSearchingOsm(true);
    if (osmAbortRef.current) {
      osmAbortRef.current.abort();
    }
    const abortController = new AbortController();
    osmAbortRef.current = abortController;

    const timer = setTimeout(async () => {
      try {
        const results = await searchNominatimLocations(query, {
          signal: abortController.signal,
        });
        setNominatimResults(results);
      } catch (err) {
        if (err?.name !== 'AbortError') {
          setNominatimResults([]);
        }
      } finally {
        setSearchingOsm(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      abortController.abort();
    };
  }, [citySearchInput, scopeMode]);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleScopeModeChange = (mode) => {
    setScopeMode(mode);
    setShowDropdown(false);
  };

  const handleProvinceChange = (newProvince) => {
    setSelectedProvince(newProvince);
  };

  const handleCitySearchSubmit = (e) => {
    e.preventDefault();
    const query = citySearchInput.trim();
    if (!query) {
      toast.error('Please enter a city name to search', { position: 'top-right' });
      return;
    }
    setShowDropdown(false);
    setSelectedCity(query);
    const matchedOsm = nominatimResults.find(
      (r) => r.name.toLowerCase() === query.toLowerCase() || r.city?.toLowerCase() === query.toLowerCase()
    );
    setSelectedCityProvince(matchedOsm?.province || '');
  };

  const handleCityInputChange = (e) => {
    const val = e.target.value;
    setCitySearchInput(val);
    setShowDropdown(true);
    setActiveSuggestion(-1);
  };

  const handleSelectLocation = (loc) => {
    const targetName = loc.city || loc.name;
    setCitySearchInput(targetName);
    setSelectedCity(targetName);
    setSelectedCityProvince(loc.province || '');
    setShowDropdown(false);
    setActiveSuggestion(-1);
  };

  // Combobox keys: arrows move the active suggestion, Enter picks it,
  // Escape closes the list without changing the typed city.
  const handleCityKeyDown = (e) => {
    if (e.key === 'Escape') {
      setShowDropdown(false);
      setActiveSuggestion(-1);
      return;
    }
    if (!showDropdown || nominatimResults.length === 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActiveSuggestion((prev) => {
        const next = prev + step;
        if (next < 0) return nominatimResults.length - 1;
        if (next >= nominatimResults.length) return 0;
        return next;
      });
    } else if (e.key === 'Enter' && activeSuggestion >= 0) {
      e.preventDefault();
      handleSelectLocation(nominatimResults[activeSuggestion]);
    }
  };

  // Clipboard success is claimed only after the write resolves.
  const copyReference = async (value, successMessage, missingMessage) => {
    if (!value) {
      toast.error(missingMessage, { position: 'top-right' });
      return;
    }
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(value);
      toast.success(successMessage, { position: 'top-right' });
    } catch {
      toast.error('Copy failed. Select the reference text and copy it manually.', { position: 'top-right' });
    }
  };


  // Derive target location and standardized report title / file name
  const { reportFileName, reportTitle } = useMemo(() => {
    const loc =
      scopeMode === 'city'
        ? (data?.scope?.city || selectedCity || 'City')
        : (data?.scope?.province || selectedProvince || 'Province');
    const clean = String(loc).trim().replace(/[^a-zA-Z0-9_-]+/g, '_');
    const win = data?.scope?.days || days || 30;
    const dStr = (data?.scope?.to || new Date().toISOString()).slice(0, 10).replace(/-/g, '');
    const fileName = `ThermaX_${clean}_Thermal_Report_${win}D_${dStr}`;
    return {
      reportFileName: fileName,
      reportTitle: `ThermaX ${loc} Thermal Report`,
    };
  }, [data?.scope?.city, data?.scope?.province, data?.scope?.days, data?.scope?.to, scopeMode, selectedCity, selectedProvince, days]);

  const handleExportReport = () => {
    if (!data || dataStale || error || loading) return;

    const originalTitle = document.title;
    document.title = reportFileName;

    // Helpful reminder: Chrome requires 'Save as PDF' (not 'Microsoft Print to PDF') to auto-name
    toast(
      'In the print dialog, choose Destination: Save as PDF (not Microsoft Print to PDF) so the file name fills in automatically.',
      { duration: 9000, position: 'top-right' }
    );

    const restoreTitle = () => {
      document.title = originalTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };

    window.addEventListener('afterprint', restoreTitle);

    try {
      window.print();
    } finally {
      // Fallback restore in case browser does not fire afterprint event
      setTimeout(restoreTitle, 3000);
    }
  };

  // Smart classification and deduplication of takeaways for authority leadership
  const operationalTakeaways = useMemo(() => {
    if (!data?.takeaways || !Array.isArray(data.takeaways)) {
      return { epicenters: [], dangerWindows: [], receptors: [], trends: [], other: [] };
    }

    const epicenters = [];
    const dangerWindows = [];
    const receptors = [];
    const trends = [];
    const other = [];

    const seen = new Set();
    for (const raw of data.takeaways) {
      if (!raw || typeof raw !== 'string') continue;
      const t = plainBriefingText(raw.trim());
      if (!t || seen.has(t.toLowerCase())) continue;
      seen.add(t.toLowerCase());

      // 1. Filter out duplicate report counts (already highlighted in KPI grid and Memo)
      if (/^Based on \d+ verified reports/i.test(t)) continue;

      // 2. Filter out duplicate recommendation if already covered in Hero Directive
      if (/^Recommended focus:/i.test(t)) continue;

      // 3. Classify into operational facets
      if (/^Highest-risk zone:/i.test(t) || /Ranked #\d+/i.test(t)) {
        epicenters.push(t);
      } else if (/Extreme heat concentrates|danger window|restrict outdoor labor/i.test(t)) {
        dangerWindows.push(t);
      } else if (/overlapping schools|receptors|clinics/i.test(t)) {
        receptors.push(t);
      } else if (
        /Report volume (up|down)|averages \d+(\.\d+)?°C (above|below)|trends withheld|Fewer than \d+ verified reports/i.test(
          t
        )
      ) {
        trends.push(t);
      } else {
        other.push(t);
      }
    }

    return { epicenters, dangerWindows, receptors, trends, other };
  }, [data?.takeaways]);

  const priorityActions = (data?.hotspots || []).flatMap((hs, hsIdx) =>
    (hs.directives || []).map((d, idx) => {
      const tier = hs.riskTier && hs.riskTier !== 'unknown' ? hs.riskTier : null;
      const priority = tier ? tier.charAt(0).toUpperCase() + tier.slice(1) : 'Priority not recorded';
      return {
        key: `${hs.id || hs._id || hs.clusterId || 'hs'}-${hsIdx}-${d.id || 'dir'}-${idx}`,
        id: d.id,
        area: `${formatClusterLocation(hs, data?.scope?.city || 'Area', scopeMode)} Hotspot (${formatClusterCode(hs, scopeMode, hsIdx)})`,
        action: plainBriefingText(d.text || d.directive || 'Add cooling where it is needed most.'),
        priority,
      };
    })
  );

  // Unified Phased Operational Municipal Heat Action Plan (Option A)
  const synthesizedPlan = useMemo(() => {
    if (!data) return [];
    const sourceDirectives =
      data.topDirectives && data.topDirectives.length > 0
        ? data.topDirectives
        : priorityActions;

    // Filter out internal system disclaimers and non-actions from municipal response
    const filtered = sourceDirectives.filter(
      (d) => d.id !== 'provisional-note' && d.id !== 'routine-monitor'
    );

    const backendPlanMap = new Map();
    for (const item of data.actionPlan || []) {
      if (item.directiveId) backendPlanMap.set(item.directiveId, item);
    }

    const items = filtered.map((rec) => {
      const meta = resolveActionMetadata(rec.id, rec.text || rec.action);
      const planItem = backendPlanMap.get(rec.id);

      const matchingHotspots = (data.hotspots || []).filter((h) =>
        (h.directives || []).some((d) => d.id === rec.id)
      );

      const targetLocations = matchingHotspots.map((h, hIdx) => ({
        area: formatClusterLocation(h, data?.scope?.city || 'Zone', scopeMode),
        clusterId: formatClusterCode(h, scopeMode, hIdx),
        tier: h.riskTier || 'unknown',
      }));

      let phaseNumber = planItem?.phaseNumber;
      if (!phaseNumber) {
        const str = `${rec.id} ${rec.text || rec.action}`.toLowerCase();
        if (/water|cooling|mist|hydrat|hospital-alert|disaster-coord/i.test(str)) {
          phaseNumber = 1;
        } else if (/advisory|alert|warning|school|clinic|hospital|labor|labour|tree|shade|infrastructure|vulnerable/i.test(str)) {
          phaseNumber = 2;
        } else {
          phaseNumber = 3;
        }
      }

      return {
        id: rec.id,
        rank: planItem?.rank ?? null,
        title: meta.title,
        text: plainBriefingText(rec.text || rec.action),
        leadAgency: planItem?.owner || meta.leadAgency,
        costBand: planItem?.costBand || meta.costBand || null,
        urgency: meta.urgency,
        urgencyStyle: meta.urgencyStyle,
        timeline:
          phaseNumber === 1
            ? 'Immediate (0–48 hours)'
            : phaseNumber === 2
              ? 'Short-term (Weeks 1–2)'
              : 'Keep checking',
        phaseNumber,
        phaseName:
          phaseNumber === 1
            ? 'Phase 1: Help now'
            : phaseNumber === 2
              ? 'Phase 2: Safety steps'
              : 'Phase 3: Keep checking',
        targetLocations,
        hotspotCount: targetLocations.length > 0 ? targetLocations.length : rec.hotspotCount ?? null,
        evidence: planItem?.evidence || (targetLocations.length > 0 ? `Applies to ${targetLocations.length} active hotspot zones` : ''),
      };
    });

    const seenActions = new Set();
    const deduped = items.filter((item) => {
      const key = `${item.id || ''}|${String(item.text || item.title).trim().toLowerCase()}`;
      if (seenActions.has(key)) return false;
      seenActions.add(key);
      return true;
    });
    return deduped.sort(
      (a, b) =>
        a.phaseNumber - b.phaseNumber ||
        (a.rank ?? 999) - (b.rank ?? 999) ||
        b.hotspotCount - a.hotspotCount
    );
  }, [data, priorityActions, scopeMode]);

  // Mapped data for the 2 visual analytics cards: Report Trend, Severity Mix
  const analyticsCharts = useMemo(() => {
    if (!data) return { trend: [], severity: [] };

    // 1. Trend: map volumeSeries
    const trend = (data.volumeSeries || []).map((v) => ({
      date: formatDate(v.date),
      reports: v.count ?? 0,
    }));

    // 2. Severity: map severityDistribution
    const severity = (data.severityDistribution || []).map((s) => ({
      // Plain level number: AnalyticsSection names it Level N (word)
      // from the shared severity vocabulary.
      severity: s.severity,
      value: s.count ?? 0,
      count: s.count ?? 0,
    }));

    return { trend, severity };
  }, [data]);

  const receptorMap = useMemo(() => {
    const map = new Map();
    for (const rf of data?.receptorFlags || []) {
      if (rf.hotspotId) map.set(String(rf.hotspotId), rf.receptors || []);
      if (rf.area) map.set(String(rf.area).toLowerCase(), rf.receptors || []);
    }
    return map;
  }, [data?.receptorFlags]);

  return (
    <div className="area-insights-page min-w-0 space-y-6 print:space-y-0 print:p-0 print-full-width">

      {/* 2. Top Action Banner (screen only) */}
      <header className="no-print print:hidden flex flex-col gap-4 border-b-2 border-green-800 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="shrink-0 border border-slate-200 bg-green-50 p-2 text-green-800">
            <Flame className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest text-green-800">Administration</p>
            <h1 className="mt-1 font-serif text-3xl font-bold text-slate-900 sm:text-4xl">
              Area Insights
            </h1>
            <p className="mt-1 max-w-xl text-sm leading-snug text-slate-600 sm:text-base">
              Heat risk briefing and action plan for the selected area
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
          <button
            type="button"
            onClick={handleExportReport}
            disabled={loading || !data || dataStale || Boolean(error)}
            className="inline-flex min-h-11 items-center gap-2 px-4 py-2 text-sm font-semibold bg-green-700 text-white hover:bg-green-800 transition-colors disabled:bg-slate-200 disabled:text-slate-700 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
            title="Export Thermal Report as PDF"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export Report (PDF)</span>
          </button>
          <span className="max-w-72 text-left text-xs leading-relaxed text-slate-600 sm:text-right">
            {dataStale || error
              ? 'Export is disabled until a fresh briefing loads successfully.'
              : "In the print dialog, uncheck 'Headers and footers' for a clean copy."}
          </span>
        </div>
      </header>

      {/* 3. Scope Controls Bar (screen only) */}
      <section className="no-print print:hidden bg-white border border-slate-300 p-4 space-y-4">
        {/* Scope Mode Switcher Tabs & Demo Mode Toggle */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
          <div role="group" aria-label="Briefing scope" className="flex items-center gap-1.5 p-1 bg-slate-100">
            <button
              type="button"
              aria-pressed={scopeMode === 'city'}
              onClick={() => handleScopeModeChange('city')}
              className={`min-h-11 px-3 py-1.5 text-xs font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 ${
      scopeMode === 'city'
                  ? 'bg-white text-green-800 font-semibold shadow-[inset_0_-2px_0_0_#166534]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              City Search
            </button>
            <button
              type="button"
              aria-pressed={scopeMode === 'province'}
              onClick={() => handleScopeModeChange('province')}
              className={`min-h-11 px-3 py-1.5 text-xs font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 ${
                scopeMode === 'province'
                  ? 'bg-white text-green-800 font-semibold shadow-[inset_0_-2px_0_0_#166534]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Province Scope
            </button>
          </div>
        </div>

        {/* Filter Controls Form */}
        {scopeMode === 'province' ? (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-8">
              <label htmlFor="area-province" className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1">
                Select Province
              </label>
              <div className="relative">
                <select
                  id="area-province"
                  value={selectedProvince}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  className="min-h-11 w-full text-sm font-semibold text-slate-800 bg-white border border-slate-300 px-3 py-2.5 focus:bg-white focus:outline-none focus:border-green-700 focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 appearance-none cursor-pointer"
                >
                  {PROVINCES.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-600 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>

            <div className="md:col-span-3">
              <span id="area-time-window-label" className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1">
                Time Window
              </span>
              <div role="group" aria-labelledby="area-time-window-label" className="flex bg-slate-100 p-0.5 border border-slate-200">
                {[7, 30, 90].map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={days === d}
                    aria-label={`Past ${d} days`}
                    onClick={() => setDays(d)}
                    className={`min-h-11 flex-1 py-1.5 text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 ${
                      days === d
                        ? 'bg-white text-green-800 font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-1 flex items-end">
              <button
                type="button"
                onClick={() => loadData('province', '', selectedProvince, days)}
                disabled={loading}
                className="flex min-h-11 w-full items-center justify-center bg-white hover:bg-slate-100 border border-slate-300 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer disabled:bg-slate-200 disabled:text-slate-700 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
                title="Refresh Province Briefing"
                aria-label="Refresh province briefing"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-green-700' : ''}`} />
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCitySearchSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-8">
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="area-city-search" className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                  Search City or Town in Pakistan
                </label>
                <span className="inline-flex items-center gap-1 text-xs text-green-700 font-semibold bg-green-50 px-2 py-0.5 rounded border border-green-200">
                  <Globe className="w-2.5 h-2.5" />
                  Live Location Search
                </span>
              </div>
              <div ref={searchContainerRef} className="relative flex items-center">
                <MapPin className="w-3.5 h-3.5 text-slate-600 absolute left-3 top-3 pointer-events-none" />
                <input
                  id="area-city-search"
                  type="text"
                  role="combobox"
                  aria-expanded={showDropdown && citySearchInput.trim().length >= 2}
                  aria-controls="area-city-suggestions"
                  aria-autocomplete="list"
                  aria-activedescendant={
                    activeSuggestion >= 0
                      ? `area-city-option-${activeSuggestion}`
                      : undefined
                  }
                  autoComplete="off"
                  value={citySearchInput}
                  onChange={handleCityInputChange}
                  onFocus={() => setShowDropdown(true)}
                  onKeyDown={handleCityKeyDown}
                  placeholder="e.g. Moro, Liaquatpur, F-7, Kharian, Gwadar, Abbottabad..."
                  className="min-h-11 w-full text-sm font-medium text-slate-800 bg-white border border-slate-300 pl-8.5 pr-28 py-2.5 focus:bg-white focus:outline-none focus:border-green-700 focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
                />
                <div className="absolute right-1.5 flex items-center gap-1.5">
                  {searchingOsm && (
                    <Loader2 className="w-3.5 h-3.5 text-green-700 animate-spin mr-0.5" />
                  )}
                  {citySearchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setCitySearchInput('');
                        setNominatimResults([]);
                        setActiveSuggestion(-1);
                      }}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center text-slate-600 hover:text-slate-700 text-xs cursor-pointer font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
                      title="Clear city search"
                      aria-label="Clear city search"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={loading || !citySearchInput.trim()}
                    className="inline-flex min-h-11 items-center px-3 py-1 text-xs font-semibold bg-green-700 text-white hover:bg-green-800 transition-colors cursor-pointer disabled:bg-slate-200 disabled:text-slate-700 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
                  >
                    Search
                  </button>
                </div>

                {/* Floating Autocomplete Dropdown */}
                {showDropdown && citySearchInput.trim().length >= 2 && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-300 shadow-sm z-50 overflow-hidden divide-y divide-slate-100 max-h-80 overflow-y-auto">
                    <p className="sr-only" role="status">
                      {searchingOsm
                        ? 'Searching locations.'
                        : `${nominatimResults.length} location suggestion${nominatimResults.length === 1 ? '' : 's'} available. Use arrow keys and Enter to choose.`}
                    </p>
                    {nominatimResults.length > 0 && (
                      <div>
                        <div className="px-3 py-1.5 bg-green-50/70 text-xs font-bold text-green-800 flex items-center justify-between border-b border-green-100/60">
                          <span className="flex items-center gap-1 font-semibold">
                            <Globe className="w-3 h-3 text-green-700" />
                            OpenStreetMap Nominatim Results
                          </span>
                          <span className="text-xs text-green-700 font-medium">Live Geocoded</span>
                        </div>
                        <ul
                          id="area-city-suggestions"
                          role="listbox"
                          aria-label="City suggestions"
                        >
                        {nominatimResults.map((loc, locIndex) => (
                          <li
                            key={loc.id || loc.displayName}
                            id={`area-city-option-${locIndex}`}
                            role="option"
                            aria-selected={activeSuggestion === locIndex}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectLocation(loc);
                            }}
                            onMouseEnter={() => setActiveSuggestion(locIndex)}
                            className={`flex min-h-11 w-full cursor-pointer items-start gap-2.5 border-b border-slate-50 px-3 py-2 text-left transition-colors last:border-b-0 ${
                              activeSuggestion === locIndex
                                ? 'bg-green-50'
                                : 'hover:bg-green-50/60'
              }`}
                          >
                            <MapPin className="w-3.5 h-3.5 text-green-700 shrink-0 mt-0.5 group-hover:scale-110 transition-transform" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold text-slate-900 group-hover:text-green-800 transition-colors">
                                  {loc.name}
                                </span>
                                {loc.province && (
                                  <span className="text-xs font-semibold px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                    {loc.province}
                                  </span>
                                )}
                                {loc.district && (
                                  <span className="text-xs text-slate-600">
                                    {loc.district}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-600 break-words mt-0.5" title={loc.displayName}>
                                {loc.displayName}
                              </p>
                            </div>
                          </li>
                        ))}
                        </ul>
                      </div>
                    )}
                    {searchingOsm && nominatimResults.length === 0 && (
                      <div className="px-4 py-3 text-center text-xs text-slate-600 flex items-center justify-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-green-700" />
                        <span>Searching OpenStreetMap across Pakistan...</span>
                      </div>
                    )}
                    {!searchingOsm && nominatimResults.length === 0 && (
                      <div className="px-4 py-3 text-center text-xs text-slate-600">
                        No locations found for &ldquo;{citySearchInput}&rdquo;. Press Search to query database directly.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="md:col-span-3">
              <span id="area-time-window-label" className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1">
                Time Window
              </span>
              <div role="group" aria-labelledby="area-time-window-label" className="flex bg-slate-100 p-0.5 border border-slate-200">
                {[7, 30, 90].map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={days === d}
                    aria-label={`Past ${d} days`}
                    onClick={() => setDays(d)}
                    className={`min-h-11 flex-1 py-1.5 text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 ${
                      days === d
                        ? 'bg-white text-green-800 font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-1 flex items-end">
              <button
                type="button"
                onClick={() => loadData('city', selectedCity, selectedCityProvince, days)}
                disabled={loading}
                className="flex min-h-11 w-full items-center justify-center bg-white hover:bg-slate-100 border border-slate-300 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer disabled:bg-slate-200 disabled:text-slate-700 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
                title="Refresh City Briefing"
                aria-label="Refresh city briefing"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-green-700' : ''}`} />
              </button>
            </div>
          </form>
        )}

        {/* Applied Scope indicator */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-600 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-600">Active Area:</span>
            <span className="bg-green-50 text-green-800 border border-green-200 px-2.5 py-0.5 text-xs font-semibold">
              {scopeMode === 'city'
                ? `City: ${data?.scope?.city || selectedCity}`
                : `Province: ${data?.scope?.province || selectedProvince} (All Districts Combined)`}
            </span>
            {data?.scope?.province && scopeMode === 'city' && (
              <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-xs font-medium">
                {data.scope?.province}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Loading state indicator */}
      {loading && !data && (
        <div className="bg-white border border-slate-300 p-12 text-center">
          <Loader2 className="w-8 h-8 text-green-700 animate-spin mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-800">Preparing the area report...</p>
          <p className="text-xs text-slate-600 mt-1">
            Reading the reports, hotspots, and suggested actions.
          </p>
        </div>
      )}

      {loading && data && (
        <p role="status" aria-live="polite" className="no-print print:hidden border border-slate-300 bg-white px-4 py-3 text-xs font-medium text-slate-700">
          Reloading the briefing. Export stays disabled until the fresh briefing loads.
        </p>
      )}

      {/* Error state: previous briefing, if any, is stale and not exportable */}
      {error && (
        <div role="alert" className="no-print print:hidden bg-red-50 border border-red-200 p-4 text-sm text-red-900 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-2">
            <p className="font-semibold">The area report could not be prepared</p>
            <p className="text-red-800">{error}</p>
            {data && (
              <p className="font-medium">
                The briefing below is the previous one and is now stale. Export is disabled until a reload succeeds.
              </p>
            )}
            <button
              type="button"
              onClick={() =>
                scopeMode === 'city'
                  ? loadData('city', selectedCity, selectedCityProvince, days)
                  : loadData('province', '', selectedProvince, days)
              }
              disabled={loading}
              className="inline-flex min-h-11 items-center gap-1.5 border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:bg-slate-200 disabled:text-slate-700"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Retry loading briefing
            </button>
          </div>
        </div>
      )}

      {data && (
        <PrintReport
          data={data}
          reportTitle={reportTitle}
          placeLabel={
            scopeMode === 'province'
              ? `Province: ${data.scope?.province || selectedProvince}`
              : `City: ${data.scope?.city || selectedCity}`
          }
          windowDays={data.scope?.days ?? days}
          recommendations={synthesizedPlan}
          findings={[
            ...operationalTakeaways.epicenters,
            ...operationalTakeaways.dangerWindows,
            ...operationalTakeaways.receptors,
            ...operationalTakeaways.trends,
            ...operationalTakeaways.other,
          ]}
          formatLocation={(h) =>
            formatClusterLocation(h, h.area || h.city, scopeMode)
          }
          formatCode={(h, i) => formatClusterCode(h, scopeMode, i)}
          plainText={plainBriefingText}
        />
      )}

      {/* Main Content Sections */}
      {data && (
        <main className="min-w-0 space-y-6 print:space-y-4" aria-busy={loading || undefined}>
          {/* SECTION 1: Unified Summary & 48h Surge Surveillance */}
          <section className="border border-slate-300 bg-white text-slate-900 overflow-hidden summary-card print:border-slate-300 print:shadow-none">
            {/* Top Masthead Bar */}
            <div className="px-4 py-3.5 sm:px-5 bg-green-50 border-b border-slate-300 flex flex-wrap items-center justify-between gap-3 print:bg-slate-100 print:border-slate-300 print:py-2 print:px-4">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-green-700 print:bg-green-700" />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold uppercase tracking-widest text-green-800 print:text-black">
                      Summary
                    </span>
                    <span className="text-xs text-slate-600 print:text-black">•</span>
                    <span className="text-xs font-mono text-slate-600 print:text-black font-bold">
                      {data.scope?.briefRef || 'Report reference not recorded'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 print:hidden">
                    Heat summary for {scopeMode === 'province' ? `Province: ${data.scope?.province || selectedProvince}` : `City: ${data.scope?.city || selectedCity}`} (past {data.scope?.days ?? days} days)
                  </p>
                </div>
              </div>
            </div>

            {/* Directive & 48-Hour Activity Grid */}
            <div className="p-5 grid grid-cols-1 lg:grid-cols-12 print:grid-cols-12 gap-5 items-start print:p-3.5 print:gap-3.5">
              {/* Left Column: Primary Directive */}
              <div className="lg:col-span-7 xl:col-span-8 space-y-3 print:col-span-7 print:space-y-2">
                <div>
                  <span className="inline-block text-xs font-bold px-2 py-0.5 rounded bg-green-50 border border-green-200 text-green-800 mb-1.5">
                    Top Recommended Action
                  </span>
                  {data.actionPlan?.[0] ? (
                    <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 leading-snug print:text-sm">
                      &ldquo;{data.actionPlan[0].action}&rdquo;
                    </h2>
                  ) : (
                    <h2 className="font-serif text-xl sm:text-2xl font-medium text-slate-600 leading-snug print:text-sm">
                      No urgent action is needed from the current data
                    </h2>
                  )}
                </div>

                {data.ministerBrief && (
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-normal print:text-[11.5px]">
                    {plainBriefingText(data.ministerBrief)
                      .split(/(?<=\.)\s+/)
                      .filter((sentence) => !/^Recommended first step:/i.test(sentence))
                      .join(' ')}
                  </p>
                )}

                {/* Summary details */}
                <div className="pt-1 flex flex-wrap items-center gap-2 print:gap-1.5 text-slate-800">
                  {data.actionPlan?.[0]?.owner && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 text-xs font-medium text-slate-700 print:py-0.5 print:px-2 print:text-xs">
                      <Building2 className="w-3.5 h-3.5 text-green-700" />
                      <span>Suggested lead: <strong className="text-slate-900 font-semibold">{data.actionPlan[0].owner}</strong></span>
                    </span>
                  )}

                  {data.dangerWindow?.window && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 text-xs font-medium text-slate-700 print:py-0.5 print:px-2 print:text-xs">
                      <Clock className="w-3.5 h-3.5 text-red-700" />
                      <span>Peak Danger Hours: <strong className="text-slate-900 font-semibold">{data.dangerWindow.window}</strong></span>
                    </span>
                  )}

                  {data.scope?.population?.count != null && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 text-xs font-medium text-slate-700 print:py-0.5 print:px-2 print:text-xs">
                      <Users className="w-3.5 h-3.5 text-slate-600" />
                      <span>
                        Population:{' '}
                        <strong className="text-slate-900 font-semibold">
                          {Number(data.scope.population.count).toLocaleString()}
                        </strong>
                      </span>
                    </span>
                  )}
                </div>
              </div>

              {/* Right Column: 48-Hour Surveillance Detail */}
              {!data.escalation ? (
                <div className="lg:col-span-5 xl:col-span-4 border border-dashed border-slate-300 bg-slate-50/70 p-4 print:col-span-5">
                  <p className="text-xs font-bold text-slate-700">Recent Activity (Past 48 Hours)</p>
                  <p className="mt-1 text-xs text-slate-600">
                    48-hour activity was not included in this briefing, so no sudden-rise check is shown.
                  </p>
                </div>
              ) : (
                <div className="lg:col-span-5 xl:col-span-4 bg-slate-50/70 border border-slate-200 p-4 space-y-3 print:col-span-5 print:p-2.5 print:space-y-1.5">
                  <div className="flex items-center justify-between flex-wrap gap-1">
                    <div className="flex items-center gap-2">
                      <Radio className="w-4 h-4 text-green-700" />
                      <span className="text-xs font-bold text-slate-900 print:text-[10.5px]">
                        Recent Activity (Past 48 Hours)
                      </span>
                    </div>
                    <span className="text-xs text-slate-600 font-mono whitespace-nowrap shrink-0">
                      {data.escalation.last48hCount ?? 0} reports in 48h
                    </span>
                  </div>

                  <div
                    className={`p-3 print:p-2 border text-xs print:text-[11px] leading-relaxed ${
                      data.escalation.status === 'ESCALATE'
                        ? 'bg-red-50/90 border-red-200 text-red-900'
                        : data.escalation.status === 'WATCH'
                          ? 'bg-amber-50/90 border-amber-200 text-amber-900'
                          : data.escalation.status === 'NO_RECENT_DATA'
                            ? 'bg-slate-50 border-slate-200 text-slate-700'
                            : 'bg-white border-slate-200 text-slate-700'
              }`}
                  >
                    {data.escalation.status === 'ESCALATE' ? (
                      <p className="font-medium">
                        <strong className="text-red-800 font-bold block mb-0.5">Many reports in 48 hours:</strong>
                        Very high number of heat reports received in the last 48 hours ({data.escalation.last48hCount} reports). Open emergency cooling centers and alert hospitals immediately.
                      </p>
                    ) : data.escalation.status === 'WATCH' ? (
                      <p className="font-medium">
                        <strong className="text-amber-800 font-bold block mb-0.5">Watch Status Active:</strong>
                        Heat reports are rising in the last 48 hours ({data.escalation.last48hCount} reports). Prepare water tankers and alert local health clinics.
                      </p>
                    ) : data.escalation.status === 'NO_RECENT_DATA' ? (
                      <p className="font-medium">
                        <strong className="text-slate-800 font-bold block mb-0.5">No Recent 48-Hour Data:</strong>
                        No verified reports received in the last 48 hours, so escalation cannot be assessed. Standard baseline monitoring active.
                      </p>
                    ) : (
                      <p className="font-medium">
                        <strong className="text-green-800 font-bold block mb-0.5">Conditions are Stable:</strong>
                        No sudden heat spikes or sudden rises were detected in the past 48 hours. Standard monitoring continues.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-600 pt-1 border-t border-slate-200">
                    <span>Alert Triggers: Watch at 10 reports • Emergency at 20 reports</span>
                    {data.escalation.outlierNotifications &&
                      (data.escalation.outlierNotifications.extreme_contradiction > 0 ||
                        data.escalation.outlierNotifications.enrichment_failed > 0) ? (
                      <span className="text-amber-700 font-mono whitespace-nowrap shrink-0">
                        {(data.escalation.outlierNotifications.extreme_contradiction || 0) + (data.escalation.outlierNotifications.enrichment_failed || 0)} Flagged
                      </span>
                    ) : (
                      <span className="text-slate-600 font-mono font-medium whitespace-nowrap shrink-0">
                        {data.escalation.outlierNotifications ? '0 Outlier Flags Detected' : 'No Flags Detected'}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* SECTION 2: Key Metrics Overview & Comparative Rank */}
          <section className="space-y-3 print:space-y-2">
            {/* Comparative Rank vs City strip */}
            {data.comparative && data.comparative.areaRank != null && (
              <div className="bg-white border border-slate-300 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 print:border-slate-300 print:shadow-none">
                <div className="flex items-center gap-2 text-xs print:text-[10.5px] text-slate-800">
                  <MapPin className="w-4 h-4 print:w-3.5 print:h-3.5 text-green-700 shrink-0" />
                  <span>
                    <strong>Area Comparison:</strong> Ranked <strong className="text-green-700 font-mono font-bold">#{data.comparative.areaRank}</strong> of{' '}
                    <strong>{data.comparative.areasRanked}</strong> areas in {data.scope?.city || 'city'} by overall heat risk.
                  </span>
                </div>
                {data.comparative.areaDeltaC != null && (
                  <div className="text-xs print:text-xs font-medium text-slate-600 flex items-center gap-1.5">
                    <span>City average: <strong className="font-mono text-slate-800">{data.comparative.cityAvgTemp != null ? `${data.comparative.cityAvgTemp}°C` : 'not recorded'}</strong></span>
                    <span>•</span>
                    <span>
                      Difference vs city:{' '}
                      <strong className={`font-mono ${data.comparative.areaDeltaC > 0 ? 'text-red-600' : 'text-green-700'}`}>
                        {data.comparative.areaDeltaC > 0 ? `+${data.comparative.areaDeltaC}` : data.comparative.areaDeltaC}°C
                      </strong>
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* KPI Metric Cards */}
            <div className="grid grid-cols-2 md:grid-cols-5 print-grid-5 gap-3.5 print:gap-2">
              {/* Confirmed Reports */}
              <div className="bg-white border border-slate-300 p-4 print:p-2.5 print:shadow-none print:border-slate-300">
                <div className="flex items-center justify-between text-slate-600 mb-1 print:mb-0.5">
                  <span className="text-xs print:text-xs font-bold uppercase tracking-wide">Confirmed Reports</span>
                  <CheckCircle2 className="w-4 h-4 print:w-3.5 print:h-3.5 text-green-700" />
                </div>
                <p className="font-serif text-3xl print:text-xl font-bold text-slate-900">
                  {data.summary?.totalReports ?? 'Not recorded'}
                </p>
                <p className="mt-1 text-xs leading-snug text-slate-600">
                  Verified reports in this window. Hotspot report counts come from the current published hotspot run and may not add up to this total.
                </p>
              </div>

              {/* Average Temperature */}
              <div className="bg-white border border-slate-300 p-4 print:p-2.5 print:shadow-none print:border-slate-300">
                <div className="flex items-center justify-between text-slate-600 mb-1 print:mb-0.5">
                  <span className="text-xs print:text-xs font-bold uppercase tracking-wide">Average Temperature</span>
                  <Thermometer className="w-4 h-4 print:w-3.5 print:h-3.5 text-amber-500" />
                </div>
                <p className="font-serif text-3xl print:text-xl font-bold text-slate-900">
                  {data.summary?.avgTemp != null ? `${data.summary.avgTemp}°C` : 'N/A'}
                </p>
                <div className="mt-1 print:mt-0.5 break-words">
                  {data.scope?.area && data.baseline?.areaAvgTempDelta != null ? (
                    <span
                      className={`inline-flex items-center gap-0.5 text-xs print:text-[11px] font-semibold ${
                        data.baseline.areaAvgTempDelta > 0
                          ? 'text-red-600'
                          : data.baseline.areaAvgTempDelta < 0
                            ? 'text-green-700'
                            : 'text-slate-600'
              }`}
                    >
                      {data.baseline.areaAvgTempDelta > 0 ? (
                        <TrendingUp className="w-3 h-3 print:w-2.5 print:h-2.5" />
                      ) : data.baseline.areaAvgTempDelta < 0 ? (
                        <TrendingDown className="w-3 h-3 print:w-2.5 print:h-2.5" />
                      ) : (
                        <Minus className="w-3 h-3 print:w-2.5 print:h-2.5" />
                      )}
                      {data.baseline.areaAvgTempDelta > 0 ? `+${data.baseline.areaAvgTempDelta}` : data.baseline.areaAvgTempDelta}
                      °C vs {data.scope?.province || data.scope?.city}
                    </span>
                  ) : data.scope?.area && data.baseline?.cityAvgTemp != null ? (
                    <span className="text-xs print:text-[11px] text-slate-600">
                      Province baseline: {data.baseline.cityAvgTemp}°C
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Highest Temperature */}
              <div className="bg-white border border-slate-300 p-4 print:p-2.5 print:shadow-none print:border-slate-300">
                <div className="flex items-center justify-between text-slate-600 mb-1 print:mb-0.5">
                  <span className="text-xs print:text-xs font-bold uppercase tracking-wide">Highest Temperature</span>
                  <Flame className="w-4 h-4 print:w-3.5 print:h-3.5 text-red-500" />
                </div>
                <p className="font-serif text-3xl print:text-xl font-bold text-slate-900">
                  {data.summary?.peakTemp != null ? `${data.summary.peakTemp}°C` : 'N/A'}
                </p>
              </div>

              {/* Active Hotspots */}
              <div className="bg-white border border-slate-300 p-4 print:p-2.5 print:shadow-none print:border-slate-300">
                <div className="flex items-center justify-between text-slate-600 mb-1 print:mb-0.5">
                  <span className="text-xs print:text-xs font-bold uppercase tracking-wide">Active Hotspots</span>
                  <Layers className="w-4 h-4 print:w-3.5 print:h-3.5 text-slate-600" />
                </div>
                <p className="font-serif text-3xl print:text-xl font-bold text-slate-900">
                  {data.summary?.activeHotspots ?? 'Not recorded'}
                </p>
              </div>

              {/* Critical Hotspots */}
              <div className="bg-white border border-slate-300 p-4 print:p-2.5 print:shadow-none print:border-slate-300 col-span-2 md:col-span-1 print:col-span-1">
                <div className="flex items-center justify-between text-slate-600 mb-1 print:mb-0.5">
                  <span className="text-xs print:text-xs font-bold uppercase tracking-wide">Critical Hotspots</span>
                  <ShieldAlert className="w-4 h-4 print:w-3.5 print:h-3.5 text-red-600" />
                </div>
                <p className="font-serif text-3xl print:text-xl font-bold text-red-700">
                  {data.summary?.criticalHotspots ?? 'Not recorded'}
                </p>
              </div>
            </div>
          </section>

          {/* SECTION 3: Priority Action Areas (3 Pillars & Trends) */}
          <section className="space-y-3 print:space-y-2">
            <header className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 bg-green-700 text-white flex items-center justify-center print:w-5 print:h-5">
                  <Lightbulb className="w-4 h-4 print:w-3.5 print:h-3.5" />
                </div>
                <div>
                  <h2 className="font-serif text-lg font-bold leading-tight text-slate-900 print:text-xs">
                    Priority Action Areas
                  </h2>
                  <p className="text-xs text-slate-600 print:text-xs">
                    Where to send help, what hours are dangerous, and which public places need protection.
                  </p>
                </div>
              </div>
            </header>

            {/* 3 Operational Focus Pillars */}
            <div className="grid grid-cols-1 md:grid-cols-2 print-grid-2 gap-3.5 print:gap-2">
              {/* Pillar 1: Spatial Epicenter */}
              <article className="bg-white border border-slate-300 p-4 print:p-2.5 space-y-2.5 print:space-y-1 flex flex-col justify-between print:border-slate-300">
                <div>
                  <div className="flex items-center justify-between mb-2 print:mb-1">
                    <span className="text-xs print:text-[11px] font-semibold text-green-700 bg-green-50 px-2 py-0.5 rounded border border-green-200">
                      Hottest Area
                    </span>
                    <MapPin className="w-4 h-4 print:w-3 print:h-3 text-green-700" />
                  </div>
                  <h3 className="text-base print:text-xs font-bold text-slate-900">
                    {data.hotspots?.[0]?.area || data.scope?.area || data.scope?.city || 'Priority Area'}
                  </h3>
                  <p className="text-xs print:text-[10.5px] text-slate-600 mt-1 leading-relaxed">
                    {data.hotspots?.[0] ? (
                      <>
                        Hottest recorded zone, with{' '}
                        <strong className="font-mono text-slate-800">
                          {data.hotspots[0].reportCount == null
                            ? 'report count not recorded'
                            : `${data.hotspots[0].reportCount} confirmed report${data.hotspots[0].reportCount === 1 ? '' : 's'}`}
                        </strong>{' '}
                        and a high of{' '}
                        <strong className="font-mono text-slate-800">
                          {data.hotspots[0].peakTemp != null ? `${data.hotspots[0].peakTemp}°C` : 'temperature not recorded'}
                        </strong>{' '}
                        ({data.hotspots[0].riskTier && data.hotspots[0].riskTier !== 'unknown' ? `${data.hotspots[0].riskTier} heat risk` : 'heat risk not recorded'}).
                      </>
                    ) : (
                      'Heat reports are scattered across the area without one single extreme danger cluster.'
                    )}
                  </p>
                </div>
              </article>

              {/* Pillar 2: Thermal Danger Window */}
              <article className="bg-white border border-slate-300 p-4 print:p-2.5 space-y-2.5 print:space-y-1 flex flex-col justify-between print:border-slate-300">
                <div>
                  <div className="flex items-center justify-between mb-2 print:mb-1">
                    <span className="text-xs print:text-[11px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      Peak Heat Hours
                    </span>
                    <Clock className="w-4 h-4 print:w-3 print:h-3 text-amber-600" />
                  </div>
                  <h3 className="text-base print:text-xs font-bold text-slate-900">
                    {data.dangerWindow?.window
                      ? data.dangerWindow.window
                      : data.dangerWindow?.reason === 'insufficient-data'
                        ? 'Insufficient Data'
                        : 'No Sustained Peak Window'}
                  </h3>
                  <p className="text-xs print:text-[10.5px] text-slate-600 mt-1 leading-relaxed">
                    {data.dangerWindow?.window ? (
                      <>
                        Temperatures are highest between <strong className="font-mono text-slate-800">{data.dangerWindow.window}</strong>
                        {data.dangerWindow.peakMeanTemp != null && (
                          <>
                            {' '}(peaking at <strong className="font-mono text-slate-800">{data.dangerWindow.peakMeanTemp}°C</strong>
                            {data.dangerWindow.peakHour != null ? ` around ${data.dangerWindow.peakHour}:00` : ''})
                          </>
                        )}
                        .
                      </>
                    ) : data.dangerWindow?.reason === 'insufficient-data' ? (
                      'Fewer than 10 verified reports in this time window, so danger hours cannot be reliably computed.'
                    ) : (
                      'No sustained 2-hour window above 38°C detected in the current observation period.'
                    )}
                  </p>
                </div>
              </article>
            </div>

            {/* Key findings: every takeaway bucket the API sent, deduplicated */}
            {(() => {
              const groups = [
                ['Highest-risk areas', operationalTakeaways.epicenters],
                ['Peak heat hours', operationalTakeaways.dangerWindows],
                ['Places needing protection', operationalTakeaways.receptors],
                ['Recent changes', operationalTakeaways.trends],
                ['Additional findings', operationalTakeaways.other],
              ].filter(([, items]) => items.length > 0);
              if (groups.length === 0) {
                return (
                  <div className="border border-dashed border-slate-300 bg-slate-50/60 px-4 py-6 text-center print:py-3">
                    <p className="text-sm font-semibold text-slate-700">No key findings in this briefing</p>
                    <p className="mt-1 text-xs text-slate-600">
                      The analysis returned no takeaways for this area and window.
                    </p>
                  </div>
                );
              }
              return (
                <div className="grid grid-cols-1 md:grid-cols-2 print-grid-2 gap-3.5 print:gap-2">
                  {groups.map(([heading, items]) => (
                    <article
                      key={heading}
                      className="border border-slate-200 bg-slate-50/60 p-4 print:p-2.5 print:border-slate-300"
                    >
                      <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-900 print:text-[11px]">
                        <Activity className="w-4 h-4 text-green-700 print:w-3 print:h-3" aria-hidden="true" />
                        {heading}
                      </h3>
                      <ul className="mt-2 space-y-1.5 print:mt-1">
                        {items.map((item) => (
                          <li key={item} className="flex gap-2 text-xs leading-relaxed text-slate-700 print:text-xs">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-green-500" aria-hidden="true" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  ))}
                </div>
              );
            })()}
          </section>

          {/* SECTION 4: Visual Analytics & Meteorological Trajectory */}
          <section className="space-y-4 print:space-y-2.5">
            {/* Visual Analytics 3 Cards */}
            <AnalyticsSection
              charts={analyticsCharts}
              days={data.scope?.days ?? days}
              loading={loading}
              trendEmptyMessage={
                data.dataQuality?.trendEligible
                  ? 'No daily report counts in this window yet.'
                  : `Daily counts are withheld: ${data.dataQuality?.verifiedCount ?? 0} verified reports is below the ${data.dataQuality?.minReportsForTrend ?? 'required'} needed for a reliable trend.`
              }
              severityEmptyMessage="No severity data recorded for verified reports in this window yet."
            />

            {/* Daily average temperature */}
            <div className="bg-white border border-slate-300 p-5 print:p-3 print-break-inside-avoid print:border-slate-300 print:shadow-none">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 print:mb-1.5">
                <div className="flex items-center gap-2">
                  <Thermometer className="w-4 h-4 text-amber-500" />
                  <h3 className="font-serif text-lg font-bold leading-tight text-slate-900">
                    Daily Average Temperature (Past {data.scope?.days ?? days} Days)
                  </h3>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  {data.dangerWindow?.reason === 'insufficient-data' && (
                    <span className="text-xs text-slate-600 italic">
                      Not enough readings to determine peak hours
                    </span>
                  )}
                  <span className="text-xs print:text-xs text-slate-600 font-mono">
                    {formatDate(data.scope?.from)} to {formatDate(data.scope?.to)}
                  </span>
                </div>
              </div>

              {!data.dataQuality?.trendEligible ? (
                <div className="my-auto py-8 px-6 text-center bg-slate-50 border border-dashed border-slate-300">
                  <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-2.5">
                    <Info className="w-5 h-5" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-800 mb-1">
                    Not Enough Data for Trend Line
                  </h4>
                  <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                    This area currently has <strong className="text-slate-700">{data.dataQuality?.verifiedCount ?? 0} verified reports</strong>.
                    A minimum of <strong className="text-slate-700">{data.dataQuality?.minReportsForTrend ?? 0} verified reports</strong> is
                    required to show an accurate daily trend line.
                  </p>
                </div>
              ) : (
                <>
                  <div className="h-52 print:h-36 w-full min-w-0">
                    {(() => {
                      // One chart definition for screen and print.
                      // Missing days stay gaps (no connectNulls) and
                      // the axis starts at 0 degrees, so the line is
                      // never drawn on a truncated scale.
                      const domain = temperatureAxisDomain(data.tempSeries);
                      const renderTempChart = (width, height, tickSize) => (
                        <LineChart
                          width={width}
                          height={height}
                          data={data.tempSeries}
                          margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                          <XAxis
                            dataKey="date"
                            tickFormatter={formatDate}
                            tick={{ fontSize: tickSize, fill: '#475569' }}
                            stroke="#e2e8f0"
                          />
                          <YAxis
                            tick={{ fontSize: tickSize, fill: '#475569' }}
                            stroke="#e2e8f0"
                            domain={domain}
                            width={44}
                            tickFormatter={(v) => `${v}°C`}
                          />
                          <Tooltip content={<CustomTooltip unit="°C" />} />
                          <Line
                            type="monotone"
                            dataKey="avgTemp"
                            name="Daily average temperature"
                            stroke="#d97706"
                            strokeWidth={2.5}
                            dot={{ r: 3, fill: '#d97706' }}
                            activeDot={{ r: 5 }}
                            isAnimationActive={false}
                          />
                        </LineChart>
                      );
                      const tempSummary = summariseTemperature(data.tempSeries, formatDate);
                      return (
                        <>
                          <div
                            className="print:hidden w-full h-full"
                            role="img"
                            aria-label={
                              tempSummary
                                ? `Temperature trend chart. ${tempSummary}`
                                : 'Temperature trend chart'
                            }
                          >
                            <ResponsiveContainer width="100%" height={208} minWidth={0} minHeight={200} initialDimension={{ width: 500, height: 208 }}>
                              {renderTempChart(undefined, 208, 11)}
                            </ResponsiveContainer>
                          </div>
                          <div className="hidden print:block w-full" aria-hidden="true">
                            {renderTempChart(680, 140, 11)}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                  <div className="mt-2.5 pt-2 border-t border-slate-100 text-xs print:text-xs text-slate-600 space-y-1">
                    <span className="flex items-center gap-1.5 font-medium text-slate-700">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" aria-hidden="true" />
                      Daily Average Temperature
                    </span>
                    {summariseTemperature(data.tempSeries, formatDate) && (
                      <p>{summariseTemperature(data.tempSeries, formatDate)}</p>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Root-Cause Breakdown: Why is this area hot? */}
            <div className="bg-white border border-slate-300 p-4 print:p-2.5 print:border-slate-300 print:shadow-none space-y-3 print:space-y-1.5 print-break-inside-avoid">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-slate-100 pb-2 print:pb-1">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 bg-amber-700 text-white flex items-center justify-center">
                      <Flame className="w-3.5 h-3.5" />
                    </div>
                    <h3 className="font-serif text-lg font-bold leading-tight text-slate-900">
                      Why Is This Area Hot? (Reported by Citizens)
                    </h3>
                  </div>
                  <span className="text-xs text-slate-600 font-medium">
                    {data.causeBreakdown?.length ? `Top ${data.causeBreakdown.length} causes cited, percentages of reports that gave a cause` : 'Causes cited on verified reports'}
                  </span>
                </div>

                {!data.causeBreakdown || data.causeBreakdown.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-600">
                    No causes were recorded on verified reports in this window, so there is no cause breakdown to show.
                  </p>
                ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 print-grid-2 gap-x-4 gap-y-2 pt-1">
                  {data.causeBreakdown.map((item, idx) => (
                    <div key={idx} className="space-y-0.5">
                      <div className="flex items-center justify-between text-xs print:text-xs">
                        <span className="font-semibold text-slate-800">
                          {humaniseCategory(item.cause) || item.cause}
                        </span>
                        <div className="flex items-center gap-1.5 font-mono">
                          <span className="text-slate-600 text-xs">
                            {item.count} {item.count === 1 ? 'report' : 'reports'}
                          </span>
                          <span className="font-bold text-slate-900">
                            {item.pct}%
                          </span>
                        </div>
                      </div>
                      <div
                        className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden"
                        role="progressbar"
                        aria-label={`${humaniseCategory(item.cause) || item.cause}: ${item.count} ${item.count === 1 ? 'report' : 'reports'}, ${item.pct} percent`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={barWidthPct(item.pct)}
                      >
                        <div
                          className="bg-green-700 h-1.5 rounded-full transition-all duration-500"
                          style={{ width: `${barWidthPct(item.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                )}
            </div>
          </section>

          {/* SECTION 5: Ranked Heat Hotspots & Area Dossiers */}
          <section className="space-y-4 print:space-y-2.5">
            {/* Ranked Hotspots Table */}
            <div className="bg-white border border-slate-300 overflow-hidden print:border-slate-300 print:shadow-none">
              <div className="p-4 print:p-2.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-lg font-bold leading-tight text-slate-900">
                    Ranked Heat Hotspots
                  </h3>
                  <p className="text-xs text-slate-600">
                    Sorted from highest to lowest heat risk.
                  </p>
                </div>
              </div>

              {/* Critical Receptor Alert */}
              {(() => {
                const criticalWithFlags = (data.receptorFlags || []).filter(
                  (rf) => rf.riskTier === 'critical' && rf.receptors && rf.receptors.length > 0
                );
                if (criticalWithFlags.length === 0) return null;
                return (
                  <div className="mx-4 my-2 p-3 print:p-2 bg-red-50/90 border border-red-200 text-xs print:text-xs text-red-900 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 print:w-3.5 print:h-3.5 text-red-600 shrink-0" />
                    <span>
                      <strong>High Danger Facility Alert:</strong> {criticalWithFlags.length} critical hotspot(s) overlap school, healthcare, or market/labor areas ({criticalWithFlags.map((c) => c.area).join(', ')}).
                    </span>
                  </div>
                );
              })()}

              {(data.hotspots || []).length === 0 ? (
                <div className="p-8 text-center bg-slate-50/60 m-4 border border-dashed border-slate-300">
                  <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center mx-auto mb-2.5">
                    <Info className="w-5 h-5 text-slate-600" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-800 mb-1">
                    {data.dataQuality?.hotspotEmptyReason === 'no-published-run'
                      ? 'No Active Hotspot Run'
                      : data.dataQuality?.hotspotEmptyReason === 'no-area-match'
                        ? 'No Hotspots in Selected Area'
                        : data.dataQuality?.hotspotEmptyReason === 'below-threshold'
                          ? 'Below Hotspot Threshold'
                          : 'No Concentrated Heat Zones'}
                  </h4>
                  <p className="text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
                    {data.dataQuality?.hotspotEmptyReason === 'no-published-run'
                      ? 'No hotspot models have been published for these cities in this window yet. Reports below are shown individually.'
                      : data.dataQuality?.hotspotEmptyReason === 'no-area-match'
                        ? 'Hotspots exist in this city/province, but none fall within the specified area filter.'
                        : data.dataQuality?.hotspotEmptyReason === 'below-threshold'
                          ? 'No areas exceeded the heat clustering threshold. Reports did not reach extreme cluster levels.'
                          : 'No concentrated heat zones recorded for this scope in the selected observation window.'}
                  </p>
                </div>
              ) : (
                <div className="min-w-0 overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-sm text-slate-700 print:min-w-0 print-compact-table">
                    <caption className="sr-only">
                      Ranked hotspot zones for this briefing, most severe first. Area and city get the widest column; nearby places and heat index appear on wider screens and always in print.
                    </caption>
                    <colgroup>
                      <col className="w-8" />
                      <col className="w-24" />
                      <col className="w-[26%]" />
                      <col className="w-[16%]" />
                      <col className="w-[12%]" />
                      <col className="hidden w-[16%] lg:table-column print:table-column" />
                      <col className="w-[11%]" />
                      <col className="w-[11%]" />
                      <col className="hidden w-[11%] md:table-column print:table-column" />
                    </colgroup>
                    <thead className="bg-green-50 text-slate-700 text-xs font-bold uppercase tracking-wide border-b border-slate-300">
                      <tr>
                        <th scope="col" className="px-3 py-3">#</th>
                        <th scope="col" className="px-3 py-3 whitespace-nowrap">Zone Code</th>
                        <th scope="col" className="px-3 py-3">Area &amp; City</th>
                        <th scope="col" className="px-3 py-3">Thermal Vulnerability Index (TVI), 0 to 1</th>
                        <th scope="col" className="px-3 py-3">Risk Level</th>
                        <th scope="col" className="hidden px-3 py-3 lg:table-cell print:table-cell">Nearby Places</th>
                        <th scope="col" className="px-3 py-3">Confirmed Reports</th>
                        <th scope="col" className="px-3 py-3">Highest Temp</th>
                        <th scope="col" className="hidden px-3 py-3 md:table-cell print:table-cell">Heat Index</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data.hotspots || []).map((h, i) => {
                        const tier = h.riskTier || 'unknown';
                        const receptors = receptorMap.get(String(h.id || h.clusterId)) || receptorMap.get(String(h.area || '').toLowerCase()) || [];
                        return (
                          <tr key={h.id || h._id || `${h.clusterId || 'hs'}-${i}`} className="group hover:bg-green-50/60 transition-colors">
                            <td className="px-3 py-3 font-mono font-bold text-slate-600">{i + 1}</td>
                            <td className="px-3 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                              <span
                                className="inline-block whitespace-nowrap px-2 py-0.5 rounded bg-slate-100 border border-slate-200/80 font-bold text-xs print:text-xs font-mono"
                                
                              >
                                {formatClusterCode(h, scopeMode, i)}
                              </span>
                            </td>
                            <td
                              className="px-3 py-3 font-medium text-slate-800 break-words"
                              title={formatClusterLocation(h, h.area || h.city, scopeMode)}
                            >
                              {formatClusterLocation(h, h.area || h.city, scopeMode)}
                            </td>
                            <td className="px-3 py-3 font-mono font-bold text-slate-900">
                              {h.tvi != null ? (
                                <>
                                  <span>{h.tvi.toFixed(2)}</span>
                                  {(Array.isArray(h.tviComponentsMissing)
                                    ? h.tviComponentsMissing.includes('population')
                                    : (Array.isArray(h.tviComponents)
                                        ? !h.tviComponents.includes('population')
                                        : h.tviComponents?.population == null)) && (
                                    <span className="block font-sans text-xs font-normal text-slate-600">
                                      Score uses 2 of 3 components because population data is unavailable for this city
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-slate-600 font-normal italic">Unscored</span>
                              )}
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`text-xs font-bold px-2 py-0.5 border ${
                                  TIER_STYLES[tier] || TIER_STYLES.unknown
              }`}
                              >
                                {tier === 'unknown'
                                  ? 'Risk not recorded'
                                  : humaniseCategory(tier) || tier}
                              </span>
                            </td>
                            <td className="hidden px-3 py-3 lg:table-cell print:table-cell">
                              {receptors.length === 0 ? (
                                <span className="text-slate-600 text-xs">N/A</span>
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {receptors.map((rec) => (
                                    <span
                                      key={rec}
                                      className={`text-xs font-bold px-1.5 py-0.5 rounded border ${
                                        rec === 'school'
                                          ? 'bg-slate-100 text-slate-700 border-slate-200'
                                          : rec === 'health'
                                            ? 'bg-red-50 text-red-700 border-red-200'
                                            : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
                                    >
                                      {humaniseCategory(rec) || rec}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-3 font-mono">{h.reportCount ?? 'Not recorded'}</td>
                            <td className="px-3 py-3 font-mono">{h.peakTemp != null ? `${h.peakTemp}°C` : 'N/A'}</td>
                            <td className="hidden px-3 py-3 font-mono font-medium text-slate-900 md:table-cell print:table-cell">
                              {h.heatIndexMean != null ? `${h.heatIndexMean}°C` : 'N/A'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs print:text-[9.5px] text-slate-600 italic">
                <span>Nearby places are identified from descriptions in citizen reports.</span>
              </div>
            </div>

            {/* Detailed Area Summaries & Safety Instructions (Dossiers) */}
            {(data.hotspots || []).length === 0 ? (
              <div className="border border-dashed border-slate-300 bg-slate-50/60 px-4 py-6 text-center print:py-3">
                <p className="text-sm font-semibold text-slate-700">No area summaries to show</p>
                <p className="mt-1 text-xs text-slate-600">There are no hotspots in this briefing, so there are no detailed area summaries.</p>
              </div>
            ) : (
              <div className="bg-white border border-slate-300 p-4 print:p-2.5 print:shadow-none print:border-slate-300 space-y-3 print:space-y-2">
                <header className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="font-serif text-lg font-bold leading-tight text-slate-900 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-green-700" />
                      Detailed Area Summaries &amp; Safety Instructions
                    </h3>
                  </div>
                </header>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 dossier-grid print-grid-2 gap-4 print:gap-2.5">
                  {data.hotspots.map((h, i) => (
                    <article
                      key={h.id || h._id || `${h.clusterId || 'hs'}-${i}`}
                      id={`dossier-${h.clusterId || i}`}
                      className="bg-white border border-slate-300/90 overflow-hidden print:shadow-none print:border-slate-300 print-break-inside-avoid"
                    >
                      <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between flex-wrap gap-2 print:py-1.5 print:px-2.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="text-xs print:text-[11px] font-mono font-bold text-slate-900 bg-white border border-slate-300 px-2 py-0.5 rounded whitespace-nowrap shrink-0"
                            
                          >
                            {formatClusterCode(h, scopeMode, i)}
                          </span>
                          <span
                            className="text-xs print:text-[11px] font-bold text-slate-800 break-words"
                            title={formatClusterLocation(h, 'Cluster Zone', scopeMode)}
                          >
                            {formatClusterLocation(h, 'Cluster Zone', scopeMode)}
                          </span>
                        </div>
                      </div>
                      <div className="p-3 print:p-2">
                        <HotspotDetailPanel hotspot={h} embedded />
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* SECTION 6: Unified Operational Municipal Heat Action Plan */}
          {synthesizedPlan.length === 0 ? (
            <section className="border border-dashed border-slate-300 bg-slate-50/60 px-4 py-6 text-center print:py-3">
              <h3 className="text-sm font-semibold text-slate-700">No action plan items triggered</h3>
              <p className="mt-1 text-xs text-slate-600">
                The current data does not call for action in this area and period. Standard monitoring continues.
              </p>
            </section>
          ) : (
            <section className="bg-white border border-slate-300 overflow-hidden print:border-slate-300 print:shadow-none">
              <header className="p-4 py-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-lg font-bold leading-tight text-slate-900 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-green-700" />
                    City Heat Action Plan
                  </h3>
                </div>
              </header>

              <div className="p-4 print:p-2.5">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 print-grid-3 gap-4 print:gap-2.5">
                  {synthesizedPlan.map((action, idx) => {
                    const cfg = PHASE_CONFIG[action.phaseNumber] || PHASE_CONFIG[1];
                    const PhaseIcon = cfg.icon;
                    return (
                      <article
                        key={action.id || idx}
                        className="border border-slate-200/90 bg-white flex flex-col justify-between overflow-hidden print:border-slate-300 print-break-inside-avoid"
                      >
                        {/* Top Accent Bar */}
                        <div className={`h-1.5 w-full ${cfg.topBar}`} />

                        <div className="p-4 print:p-2.5 flex-1 flex flex-col justify-between space-y-3 print:space-y-2">
                          <div className="space-y-2.5 print:space-y-1.5">
                            {/* Badges Bar: Phase + Urgency + Cost */}
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 border ${cfg.badge}`}>
                                <PhaseIcon className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{cfg.short}</span>
                              </span>

                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`text-xs font-bold px-2 py-0.5 border ${action.urgencyStyle}`}>
                                  {action.urgency}
                                </span>
                                {action.costBand && (
                                  <span className="text-xs font-semibold px-2 py-0.5 bg-slate-100 text-slate-700 border border-slate-200">
                                    Budget: {String(action.costBand).charAt(0).toUpperCase() + String(action.costBand).slice(1)} cost
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Lead Agency */}
                            <div className="flex items-center gap-2 text-xs bg-slate-50 px-2.5 py-1.5 border border-slate-100">
                              <Building2 className="w-3.5 h-3.5 text-green-700 shrink-0" />
                              <span className="text-slate-600 font-medium shrink-0">Lead Agency:</span>
                              <span className="font-semibold text-slate-800 leading-tight">
                                {action.leadAgency}
                              </span>
                            </div>

                            {/* Title & Directive Text */}
                            <div>
                              <h4 className="text-base font-bold text-slate-900 leading-snug">
                                {action.title}
                              </h4>
                              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                {action.text}
                              </p>
                            </div>
                          </div>

                          {/* Geographic Target Locations & Timing */}
                          <div className="pt-2.5 border-t border-slate-100 space-y-1.5 text-xs">
                            <div className="flex items-center text-slate-700">
                              <span className="flex items-center gap-1 font-bold">
                                <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                Target Areas{action.hotspotCount != null ? ` (${action.hotspotCount})` : ''}:
                              </span>
                            </div>
                            {action.targetLocations.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {action.targetLocations.map((loc, lIdx) => (
                                  <span
                                    key={lIdx}
                                    className="inline-flex max-w-full items-center gap-1 text-xs print:text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200"
                                  >
                                    <span className="break-words" title={loc.area}>{loc.area}</span>
                                    <span className="font-mono text-slate-600 text-xs whitespace-nowrap">
                                      ({loc.clusterId})
                                    </span>
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-600 italic">
                                Applies across all monitored areas.
                              </span>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

              </div>
            </section>
          )}

          {/* SECTION 7: Data Summary & Verification Notes */}
          <footer className="bg-slate-50/70 border border-slate-200/90 p-3.5 sm:p-4 print:bg-slate-50/50 print:border-slate-300 print:p-2.5 print:shadow-none space-y-3 print:space-y-1.5 print-break-inside-avoid">
            {/* Header: Title & Certification Badges */}
            <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-slate-200/60 print:pb-1 print:border-slate-300/80">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 bg-white border border-slate-300 text-slate-700 flex items-center justify-center print:w-4 print:h-4">
                  <Info className="w-3.5 h-3.5 text-slate-600 print:w-3 print:h-3" />
                </div>
                <div>
                  <h4 className="font-serif text-lg font-bold leading-tight text-slate-900 flex items-center gap-1.5">
                    <span>Data Summary &amp; Verification Notes</span>
                  </h4>
                </div>
              </div>
            </div>

            {/* 5-Column Audit Parameter Tiles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 print-grid-5 gap-2.5 print:gap-1.5">
              {/* Tile 1: Report ID */}
              <div className="bg-white p-2.5 border border-slate-200/70 print:bg-white print:border-slate-200 print:p-1.5 print:shadow-none flex flex-col justify-between min-w-0">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-xs font-bold text-slate-600 block">
                      Report ID
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyReference(
                          data.scope?.briefRef,
                          'Report ID copied',
                          'No report ID was recorded to copy'
                        )
                      }
                      className="inline-flex min-h-11 min-w-11 items-center justify-center text-slate-600 hover:bg-slate-100 hover:text-slate-700 print:hidden transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
                      title="Copy full Report ID"
                      aria-label="Copy full Report ID"
                    >
                      <Copy className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                  <strong
                    className="text-xs sm:text-xs font-bold font-mono text-slate-800 break-all select-all block leading-snug print:text-xs"
                    title={data.scope?.briefRef || undefined}
                  >
                    {data.scope?.briefRef || 'Not recorded'}
                  </strong>
                </div>
              </div>

              {/* Tile 2: Total Reports */}
              <div className="bg-white p-2.5 border border-slate-200/70 print:bg-white print:border-slate-200 print:p-1.5 print:shadow-none flex flex-col justify-between min-w-0">
                <div>
                  <span className="text-xs font-bold text-slate-600 block mb-1">
                    Total Reports
                  </span>
                  <div className="text-xs font-bold text-slate-800 block leading-snug print:text-xs">
                    {data.dataQuality?.verifiedCount ?? 'Not recorded'} verified{' '}
                    <span className="font-normal text-slate-600 text-xs whitespace-nowrap">
                      of {data.dataQuality?.reportCount ?? 'not recorded'} total
                    </span>
                  </div>
                </div>
                <span className="text-xs text-slate-600 block mt-1.5">
                  {data.dataQuality?.flaggedCount ?? 'Not recorded'} flagged by the quality check and excluded from scoring
                </span>
              </div>

              {/* Tile 3: Time Period */}
              <div className="bg-white p-2.5 border border-slate-200/70 print:bg-white print:border-slate-200 print:p-1.5 print:shadow-none flex flex-col justify-between min-w-0">
                <div>
                  <span className="text-xs font-bold text-slate-600 block mb-1">
                    Time Period
                  </span>
                  <strong className="text-xs font-bold text-slate-800 block print:text-xs">
                    {data.scope?.days ?? days} days
                  </strong>
                </div>
                <span
                  className="text-xs text-slate-600 block mt-1.5 font-mono wrap-break-word leading-tight"
                  title={`${formatAdminDate(data.scope?.from)} to ${formatAdminDate(data.scope?.to)}`}
                >
                  {formatAdminDate(data.scope?.from)} to {formatAdminDate(data.scope?.to)}
                </span>
              </div>

              {/* Tile 4: Data Quality */}
              <div className="bg-white p-2.5 border border-slate-200/70 print:bg-white print:border-slate-200 print:p-1.5 print:shadow-none flex flex-col justify-between min-w-0">
                <div>
                  <span className="text-xs font-bold text-slate-600 block mb-1">
                    Data Quality
                  </span>
                  <div className="text-xs font-bold text-green-700 print:text-xs">
                    {data.dataQuality?.reportCount > 0 && data.dataQuality?.verifiedCount != null
                      ? `${Math.round((data.dataQuality.verifiedCount / data.dataQuality.reportCount) * 100)}% of reports in the window are verified (${data.dataQuality.verifiedCount} of ${data.dataQuality.reportCount})`
                      : 'Verified share not recorded'}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Only verified reports are used for scoring.
                  </p>
                </div>
              </div>

              {/* Tile 5: Analysis Run */}
              <div className="bg-white p-2.5 border border-slate-200/70 print:bg-white print:border-slate-200 print:p-1.5 print:shadow-none flex flex-col justify-between min-w-0">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-xs font-bold text-slate-600 block">
                      Hotspot Analysis Run
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyReference(
                          data.dataQuality?.hotspotRunId,
                          'Run reference copied',
                          'No single run reference to copy for this briefing'
                        )
                      }
                      className="inline-flex min-h-11 min-w-11 items-center justify-center text-slate-600 hover:bg-slate-100 hover:text-slate-700 print:hidden transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
                      title="Copy full Run ID"
                      aria-label="Copy full Run ID"
                    >
                      <Copy className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                  <strong
                    className="text-xs sm:text-xs font-bold font-mono text-slate-800 break-all select-all block leading-snug print:text-[9.5px]"
                    title={data.dataQuality?.hotspotRunId || undefined}
                  >
                    {data.dataQuality?.hotspotRunId ||
                      (data.dataQuality?.hotspotRuns?.length
                        ? `${data.dataQuality.hotspotRuns.length} city hotspot run${data.dataQuality.hotspotRuns.length === 1 ? '' : 's'}`
                        : 'Not recorded')}
                  </strong>
                </div>
              </div>
            </div>

            {/* Bottom Footnote & Comparison Baseline */}
            <div className="pt-2 border-t border-slate-200/60 print:border-slate-300/80 flex items-center justify-between text-xs print:text-[8.5px] text-slate-600 flex-wrap gap-2">
              <p className="italic">
                Comparison is based on{' '}
                <strong className="font-semibold text-slate-600">
                  {data.baseline?.cityReportCount ?? 'not recorded'} verified reports
                </strong>{' '}
                across {scopeMode === 'province' ? data.scope?.province || selectedProvince : data.scope?.city || selectedCity} during the same time period.
              </p>
            </div>
          </footer>
        </main>
      )}
    </div>
  );
}
