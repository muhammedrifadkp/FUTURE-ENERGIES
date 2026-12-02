(() => {
// Future Flow serves a copy of this app at /quote/: there quotations are loaded from and saved to the lead.
const IN_FF = /^\/quote(\/|$)/.test(location.pathname);
const STORE = 'fe-proposal-v1';
const HIST_STORE = 'fe-history-v1';
const pad = n => String(n).padStart(2, '0');
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

const TYPES = ['Hybrid', 'On-grid', 'Micro inverter']; // the system types Future Energies sells (Micro inverter: on-grid, no battery)
// Cleared by "New proposal" and never offered as suggestions; everything else is remembered on this device.
const CUSTOMER_KEYS = ['custName', 'custAddress', 'custPhone'];
const PER_PROPOSAL_KEYS = [...CUSTOMER_KEYS, 'ksebRegistration']; // cleared by New proposal

// Warranty band on page 5. The panel row also feeds the cover and page 4; the battery row is hidden for on-grid.
const DEFAULT_WARRANTY = [
  { kind: 'panel', label: 'Panels', years: '30' },
  { kind: 'inverter', label: 'Inverter', years: '8' },
  { kind: 'battery', label: 'Battery', years: '10' }
];
const normWarranty = list => (Array.isArray(list) ? list : DEFAULT_WARRANTY)
  .filter(w => w && typeof w === 'object')
  .map(w => ({ kind: ['panel', 'inverter', 'battery'].includes(w.kind) ? w.kind : 'item', label: String(w.label ?? ''), years: String(w.years ?? '') }));

// ---------- Companies: the same proposal can go out as Future Energies or as Pontis Energy ----------
// Switching keeps the customer, system, bill of materials and price; the company's own details below
// (CO_KEYS) are kept separately for each company, and the proposal takes that company's logo, colours and design.
const CO_KEYS = ['projectId', 'preparedBy', 'statProjects', 'coPhone1', 'coPhone2', 'coEmail', 'coInsta', 'coAddress',
  'gstNo', 'bankName', 'bankBranch', 'bankAcc', 'bankIfsc', 'bankAccName', 'bankUpi'];
const CO = {
  fe: {
    name: 'Future Energies', short: 'FE', logo: 'assets/logo.png', photo: 'assets/photo.jpg', themeColor: '#223A73',
    defaults: {
      projectId: 'FE26_0001', preparedBy: 'Future Energies', statProjects: '200+',
      coPhone1: '+91 62359 99005', coPhone2: '+91 62359 99006', coEmail: 'futuresolarenergy05@gmail.com', coInsta: '@futureenergies',
      coAddress: 'Opp. Union Bank,\nThiruvallur, Vadakara,\nCalicut - 673541',
      gstNo: '32AKVPF5101E2ZK', bankName: 'Canara Bank', bankBranch: 'Vadakara', bankAcc: '120037773140', bankIfsc: 'CNRB0002354',
      bankAccName: '', bankUpi: ''
    },
    texts: {} // the wording written in the page markup
  },
  pontis: {
    // photo: free Unsplash photo https://unsplash.com/photos/blue-solar-panel-WvusC5M-TM8, cropped square
    name: 'Pontis Energy', short: 'PE', logo: 'assets/pontis/logo.png', photo: 'assets/pontis/photo.jpg', themeColor: '#284C62',
    defaults: {
      projectId: 'PE26_0001', preparedBy: 'Pontis Energy', statProjects: '200+',
      coPhone1: '+91 85938 88899', coPhone2: '+91 75511 00200', coEmail: 'pontisenergy@gmail.com', coInsta: '@pontis.energy',
      coAddress: 'Muttungal, Near Chorode Gate,\nVadakara, Kozhikode,\nKerala - 673106',
      gstNo: '32ABFFP9224M1ZY', bankName: 'Federal Bank', bankBranch: 'Vadakara', bankAcc: '10710200017400', bankIfsc: 'FDRL0001071',
      bankAccName: 'Pontis Energy', bankUpi: ''
    },
    texts: {
      coverHead: 'Your bridge to<br><em class="green">clean</em> energy.',
      p6Head: 'Let’s power a<br><em class="green">brighter</em> tomorrow.',
      about: 'Pontis Energy is a solar energy company that bridges homes and businesses across Kerala to clean, dependable power. We take care of every step, from site survey and system design to supply, installation, KSEB approvals and after-sales service. Quality components, careful engineering and a responsive local team mean every system we build keeps delivering savings for years, for a cleaner and brighter future.',
      signHead2: 'For Pontis Energy'
    }
  }
};
// Cash or loan: a loan job's quotation shows the account the loan is paid into. The client asked (1 Dec 2026)
// for loan work to go to the Pontis Energy account at Federal Bank, so the loan account starts as Pontis Energy's
// bank details for both companies; it can be changed under "Company & bank details".
const LOAN_BANK = { bankName: 'loanBankName', bankBranch: 'loanBankBranch', bankAcc: 'loanBankAcc', bankIfsc: 'loanBankIfsc', bankAccName: 'loanBankAccName' };
Object.values(CO).forEach(c => Object.entries(LOAN_BANK).forEach(([k, lk]) => { c.defaults[lk] = CO.pontis.defaults[k]; }));
CO_KEYS.push(...Object.values(LOAN_BANK));
// text edited on the page that names the company is kept per company (Future Energies keeps the original keys)
const CO_EDIT_KEYS = ['about', 'signHead2'];
// Pontis colours for the artwork drawn in the page markup (the artwork files have copies in assets/pontis/art/)
const CO_COLOURS = {
  '#98C93E': '#2F86B8', '#98C940': '#2F86B8', '#8DC63F': '#2F86B8', '#8CB23F': '#7E9D57', '#8CB23E': '#7E9D57', '#83A94D': '#7E9D57',
  '#72923C': '#6F8F4C', '#BEDB8A': '#A9CDE6', '#F7F9F2': '#F1F6FA', '#F4F9EA': '#EAF3F9', '#F1F8E5': '#E8F2F9', '#F8F7ED': '#EEF4F8',
  '#FBF8F3': '#F3F7FA', '#10223F': '#1D3B4F', '#102340': '#1D3B4F', '#A97C50': '#8FB3CB', '#E0E0D1': '#D3DFE8'
};
const PONTIS_ART = ['feat-sun', 'ic-amc-check', 'ic-amc-search', 'ic-amc-shield2', 'ic-amc-truck', 'ic-bulb', 'ic-calendar', 'ic-chart',
  'ic-clipboard', 'ic-doc', 'ic-hourglass', 'ic-idcard', 'ic-mail', 'ic-notes', 'ic-panel', 'ic-person', 'ic-phone', 'ic-phone-big',
  'ic-pin-green', 'ic-truck', 'ic-user', 'ic-useradd', 'p1-deco', 'p1-stats', 'p1-tri', 'p2-deco', 'p3-bottom', 'p3-top', 'p4-leaf',
  'p5-sprig', 'p6-bottom', 'p6-dot', 'p6-right'];

const DEFAULTS = {
  v: 9,
  company: 'fe', coSaved: {},
  custName: 'Mr. Client Name', custAddress: 'Address line, City', custPhone: '+91 90000 00000',
  projectId: 'FE26_0001', date: todayISO(), dateText: '', preparedBy: 'Future Energies', projectManager: '', projectName: '', validDays: 15,
  payType: 'cash', systemType: 'Hybrid', invKw: 10, phase: 'Three phase', invMake: 'Waaree / Havells / Deye',
  // the mounting structure, chosen for each proposal (the client, 2 Dec 2026: Apollo GP as a rule, TATA GI only when the
  // customer asks); New proposal and a new Future Flow quotation start on Apollo GP again
  structure: 'Apollo GP',
  panelMake: 'Waaree', panelWatt: 620, panelCount: 16, panelTech: 'Bifacial Mono-PERC Half Cut Cells (Non-DCR)',
  batteryMake: 'Solinteg', batteryCount: 3, batterySpec: '102.4V, 50AH',
  systemCost: 600000, subsidyMode: 'auto', subsidyCustom: 78000, // cost is inclusive of all taxes
  pay1Pct: 50, pay1a: 'upfront', pay1b: 'when you agree to start',
  pay2Pct: 30, pay2a: 'after we deliver', pay2b: 'the solar equipment',
  pay3Pct: 20, pay3a: 'after we’ve set up', pay3b: 'the solar power plant.',
  payModes: 'NEFT, cheque or online',
  ksebFeasibility: '1,000', ksebRegistration: '', inspectorate: 'NIL',
  amcYears: 5, warranty: DEFAULT_WARRANTY,
  statSavings: '70-100%', statProjects: '200+',
  pb_waaree: true, pb_adani: true, pb_renewsys: false, pb_vikram: false, pb_tata: false, pb_premier: false,
  ib_waaree: true, ib_havells: true, ib_deye: true,
  showSign: true,
  packageId: '',
  managerPhone: '', mgrName: '', mgrPhones: {},
  ...CO.fe.defaults
};

// Bill of materials, one list per system type. Rows of kind panel / inverter / battery / meter / netmeter
// fill blank cells from the System section.
const ROW = (component, brand, spec, qty) => ({ kind: 'item', component, brand, spec, qty });
const AC_DB = ROW('Solar AC DB', 'Havells', '1 In 1 Out, IP65', '1 No');
const SOLAR_DC_DB = ROW('Solar DC DB', 'Havells', '1 In 1 Out, IP65, SPD Protection', '1 No');
const BATTERY_BOX = ROW('Battery Box', 'HV Box', '50AH', '1 No');
const BOM_TAIL = [
  ROW('DC Cable', 'Waacab', '4 sq.mm', 'Lot'),
  ROW('AC Cable', 'Finolex / Apar', '6 sq.mm', 'Lot'),
  ROW('Earthing', 'MNRE Approved', 'Copper Bonded Rod 100 Micron Coating', '3 Nos'),
  ROW('LA Earthing', 'MNRE Approved', '50 sq.mm Al Down Conductor', 'Required'),
  ROW('AC Earthing', 'Copper', '10 SWG', 'Required'),
  ROW('Lightning Arrester', 'MNRE Approved', 'Single Spike 100 Micron Coating', '1 No')
];
// the structure comes straight after the panel and the inverter
const BOM_STRUCTURE = [
  { kind: 'structure' },
  ROW('Walkway', 'GP Structure', 'Custom Design', 'Required')
];
const DEFAULT_BOMS = {
  'Hybrid': [{ kind: 'panel' }, { kind: 'inverter' }, ...BOM_STRUCTURE, ROW('Hybrid DC DB', 'Havells', '2 In 2 Out, IP65, SPD Protection', '1 No'), AC_DB,
    { kind: 'battery' }, BATTERY_BOX, { kind: 'meter' }, ...BOM_TAIL],
  'On-grid': [{ kind: 'panel' }, { kind: 'inverter' }, ...BOM_STRUCTURE, SOLAR_DC_DB, AC_DB, { kind: 'meter' }, ...BOM_TAIL],
  'Micro inverter': [{ kind: 'panel' }, { kind: 'inverter' }, ...BOM_STRUCTURE, AC_DB, { kind: 'meter' }, ...BOM_TAIL]
};
const BOM_FIELDS = ['component', 'brand', 'spec', 'qty'];
function moveStructureUp(rows) {
  const isStructure = r => r && r.kind === 'item' && (r.component === 'Mounting Structure' || r.component === 'Walkway');
  const first = rows.findIndex(isStructure);
  if (first < 0 || first < rows.length - 2) return rows; // not at the bottom: leave the order as it is
  const tail = rows.slice(first);
  if (!tail.every(isStructure)) return rows;
  const rest = rows.slice(0, first);
  const at = rest.findIndex(r => r.kind === 'inverter');
  const pos = at >= 0 ? at + 1 : Math.min(2, rest.length);
  return [...rest.slice(0, pos), ...tail, ...rest.slice(pos)];
}
// Moves bill-of-materials rows saved with the earlier default brands to the current ones; changed brands stay as they are
function upgradeRows(rows) {
  return (rows || []).filter(r => r && r.kind !== 'netmeter').map(r => {
    const o = { ...r };
    if (/DC DB$|AC DB$/.test(o.component) && o.brand === 'Finder / Mersen / LK') o.brand = 'Havells';
    if (o.brand === 'Excel Earthing') o.brand = 'MNRE Approved';
    if (o.component === 'AC Cable' && o.brand === 'Polycab') o.brand = 'Finolex / Apar';
    if (o.component === 'DC Cable' && o.brand === 'Polycab') o.brand = 'Waacab';
    return o;
  });
}
const nos = n => `${n} ${Number(n) === 1 ? 'No' : 'Nos'}`;
const AUTO = {
  panel: v => ({ component: 'Solar Panel', brand: v.panelMake, spec: `${v.panelWatt}Wp ${v.panelTech}`, qty: nos(v.panelCount) }),
  inverter: v => v.isMicro
    ? { component: 'Micro inverter', brand: v.invMake, spec: `${v.kwT}kW total, ${v.phaseT}`, qty: 'Required' }
    : { component: `${v.systemType} inverter`, brand: v.invMake, spec: `${v.kwT}kW ${v.phaseT}`, qty: '1 No' },
  battery: v => ({ component: 'Lithium Battery', brand: v.batteryMake, spec: v.batterySpec, qty: nos(v.batteryCount) }),
  structure: v => ({ component: 'Mounting Structure', brand: v.structure, spec: 'Custom Design', qty: 'Required' }),
  meter: v => ({ component: 'Solar Energy Meter', brand: 'HPL', spec: v.phaseT, qty: '1 No' }),
  netmeter: v => ({ component: 'Net Meter', brand: 'Genus', spec: v.phaseT, qty: 'Nil' })
};
const AUTO_LABEL = { panel: 'Solar panels: from System', inverter: 'Inverter: from System', structure: 'Mounting structure: from System', battery: 'Battery: from System', meter: 'Energy meter: phase from System', netmeter: 'Net meter: phase from System' };
const normBom = (rows, type) => (Array.isArray(rows) ? rows : DEFAULT_BOMS[type] || DEFAULT_BOMS.Hybrid)
  .filter(r => r && typeof r === 'object')
  .map(r => {
    const o = { kind: AUTO[r.kind] ? r.kind : 'item' };
    BOM_FIELDS.forEach(f => { o[f] = String(r[f] ?? ''); });
    return o;
  });
const normBoms = boms => Object.fromEntries(TYPES.map(t => [t, normBom(boms && boms[t], t)]));
const bomCell = (r, a, f) => String(r[f]).trim() || (a[f] ?? '');

// ---------- kW packages: choosing one fills the system, bill of materials and price ----------
// Demo packages until Future Energies sends the real ones; packages saved in the app stay on this device.
const PKG_STORE = 'fe-packages-v1';
const PACKAGE_KEYS = ['invKw', 'phase', 'invMake', 'panelMake', 'panelWatt', 'panelCount', 'panelTech', 'batteryMake', 'batteryCount', 'batterySpec', 'systemCost'];
const DEMO_SIZES = {
  3: { phase: 'Single phase', panelCount: 5, batteryCount: 1, price: { 'Hybrid': 310000, 'On-grid': 195000 } },
  5: { phase: 'Single phase', panelCount: 8, batteryCount: 2, price: { 'Hybrid': 460000, 'On-grid': 310000 } },
  10: { phase: 'Three phase', panelCount: 16, batteryCount: 3, price: { 'Hybrid': 840000, 'On-grid': 590000 } }
};
const DEFAULT_PACKAGE = 'Hybrid-10'; // what a new device starts with (the sample proposal)
const pkgId = p => `${p.type}-${p.kw}`;
const pickPkg = src => Object.fromEntries(PACKAGE_KEYS.filter(k => src[k] !== undefined).map(k => [k, src[k]]));
const clone = x => JSON.parse(JSON.stringify(x));
function demoBom(type, size) {
  const big = size >= 10;
  return normBom(DEFAULT_BOMS[type], type).map(r =>
    r.component === 'AC Cable' ? { ...r, spec: big ? '6 sq.mm' : '4 sq.mm' } :
    /DC DB$/.test(r.component) ? { ...r, spec: `${big ? '2 In 2 Out' : '1 In 1 Out'}, IP65, SPD Protection` } : r);
}
// Packages taken from the client's own proposals; they replace the demo package of the same type and size.
// 3 kW On-grid: from the proposal made for Fayis (FE26_0003).
const CLIENT_PACKAGES = [{
  type: 'On-grid', kw: 3,
  values: { invKw: 3, phase: 'Single phase', invMake: 'Waaree / Havells / Deye', panelMake: 'Waaree', panelWatt: 570, panelCount: 6, panelTech: 'Dcr topcon',
    batteryMake: 'Solinteg', batteryCount: 1, batterySpec: '102.4V, 50AH', systemCost: 220000 },
  bom: demoBom('On-grid', 3).filter(r => r.component !== 'Walkway').map(r => r.component === 'Mounting Structure' ? { ...r, brand: 'Appolo GP' } : r)
}];
function demoPackages() {
  const common = { invMake: 'Waaree / Havells / Deye', panelMake: 'Waaree', panelWatt: 620, panelTech: 'Bifacial Mono-PERC Half Cut Cells (Non-DCR)', batteryMake: 'Solinteg', batterySpec: '102.4V, 50AH' };
  const demo = TYPES.filter(t => DEMO_SIZES[3].price[t]).flatMap(type => Object.entries(DEMO_SIZES).map(([size, d]) => ({
    type, kw: Number(size),
    values: { ...common, invKw: Number(size), phase: d.phase, panelCount: d.panelCount, batteryCount: d.batteryCount, systemCost: d.price[type] },
    bom: demoBom(type, Number(size))
  })));
  return demo.map(p => { const c = CLIENT_PACKAGES.find(x => x.type === p.type && x.kw === p.kw); return c ? clone(c) : p; });
}
const normPackage = p => p && TYPES.includes(p.type) && Number(p.kw) > 0
  ? { type: p.type, kw: Number(p.kw), values: pickPkg(p.values || {}), bom: normBom(p.bom, p.type) } : null;
const sortPackages = list => list.sort((a, b) => a.type.localeCompare(b.type) || a.kw - b.kw);
let packages = [];
function loadPackages() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(PKG_STORE) || 'null'); } catch (e) { /* storage unavailable */ }
  packages = sortPackages(Array.isArray(saved) ? saved.map(normPackage).filter(Boolean) : demoPackages());
  let upgraded = null;
  try { upgraded = localStorage.getItem(PKG_STORE + '-up'); } catch (e) { /* ignore */ }
  if (Array.isArray(saved) && upgraded !== '7') {
    packages.forEach(p => { p.bom = normBom(moveStructureUp(upgradeRows(p.bom)), p.type); });
    CLIENT_PACKAGES.forEach(c => {
      const i = packages.findIndex(p => p.type === c.type && p.kw === c.kw);
      const v = i >= 0 ? packages[i].values : null;
      if (v && Number(v.systemCost) === 195000 && Number(v.panelCount) === 5) packages[i] = normPackage(clone(c)); // still the old demo figures
    });
    savePackages();
    try { localStorage.setItem(PKG_STORE + '-up', '7'); } catch (e) { /* ignore */ }
  }
}
function savePackages() {
  try { localStorage.setItem(PKG_STORE, JSON.stringify(packages)); } catch (e) { /* ignore */ }
}
const currentPackage = () => packages.find(p => pkgId(p) === state.packageId && p.type === state.systemType);
function fillFromPackage(p) {
  const oldKw = state.invKw;
  Object.assign(state, clone(p.values));
  followRegFee(oldKw);
  state.boms[p.type] = normBom(p.bom, p.type);
  state.packageId = pkgId(p);
}
function applyPackage(p) { fillFromPackage(p); fillForm(); renderBomEditor(); update(); save(); }
const packageChanged = p => PACKAGE_KEYS.some(k => p.values[k] !== undefined && String(state[k] ?? '') !== String(p.values[k])) ||
  JSON.stringify(bom()) !== JSON.stringify(normBom(p.bom, p.type));
let pkgOptions = '';
function renderPackages() {
  const sel = $('#pkgSelect');
  const html = packages.filter(p => p.type === state.systemType).map(p => `<option value="${esc(pkgId(p))}">${esc(kw(p.kw))} kW</option>`).join('') + '<option value="">Custom</option>';
  if (html !== pkgOptions) { sel.innerHTML = html; pkgOptions = html; } // only when the list changes, so an open dropdown isn't reset
  const p = currentPackage();
  sel.value = p ? pkgId(p) : '';
  const changed = !!p && packageChanged(p);
  const name = p ? `<b>${esc(kw(p.kw))} kW ${esc(p.type)}</b>` : '';
  $('#pkgRefill').hidden = !changed;
  $('#pkgDelete').hidden = !p;
  $('#pkgStatus').innerHTML = !p ? 'Custom: fill in the system yourself. <b>Save as package</b> keeps it as a new kW package.'
    : changed ? `Changed after filling from the ${name} package. <b>Save as package</b> keeps the changes for next time; <b>Fill again</b> goes back to the package.`
    : `Filled from the ${name} package: system, bill of materials and price.`;
}
function storeCurrentAs(size) {
  const p = normPackage({ type: state.systemType, kw: size, values: pickPkg(state), bom: bom() });
  packages = sortPackages([...packages.filter(x => pkgId(x) !== pkgId(p)), p]);
  savePackages();
  state.packageId = pkgId(p);
  update(); save();
}

// Each manager's phone number; a number typed in the app is remembered per manager and wins
const DEFAULT_MANAGER_PHONES = { Shamil: '+91 62359 99006', Jasir: '+91 62359 99005', Riyas: '+91 62359 99070' };
// Project managers in the dropdown; "Other" lets any name be typed
const MANAGERS = ['Shamil', 'Jasir', 'Riyas'];
// Suggestions offered in the form (customer details are never collected here)
const SUGGEST = {
  panelMake: ['Waaree', 'Adani', 'Vikram Solar', 'Tata Power', 'Premier Energies', 'RenewSys'],
  invMake: ['Waaree / Havells / Deye', 'Waaree', 'Deye', 'Havells', 'Growatt', 'Deye micro', 'Solinteg'],
  batteryMake: ['Solinteg', 'Deye'],
  'bom.component': [...new Set(Object.values(DEFAULT_BOMS).flat().map(r => r.component).filter(Boolean))],
  'bom.brand': [...new Set(Object.values(DEFAULT_BOMS).flat().map(r => r.brand).filter(Boolean))],
  'bom.spec': [],
  'bom.qty': ['1 No', '2 Nos', '3 Nos', 'Lot', 'Required', 'Nil']
};

let state = { ...DEFAULTS, boms: normBoms(), warranty: normWarranty() };
let edits = {};
let hist = {};
const original = {};

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '₹ ' + Math.round(n).toLocaleString('en-IN') + '/-';
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
const kw = n => String(Math.round(n * 100) / 100);
const fmtDate = d => d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
const fee = x => { const t = String(x ?? '').trim(); return !t ? 'NIL' : /^[\d,.\s]+$/.test(t) ? `${t}/-` : t; };
const regFee = kw => (Number(kw) > 0 ? Math.round(1000 * Number(kw) + 108).toLocaleString('en-IN') : '');
// follows the kW while it is empty or still the worked-out figure; a typed figure stays
function followRegFee(oldKw) {
  const cur = String(state.ksebRegistration || '').trim();
  if (!cur || cur === regFee(oldKw)) state.ksebRegistration = regFee(state.invKw);
}
const bom = () => state.boms[state.systemType] || (state.boms[state.systemType] = normBom(null, state.systemType));

// Brings details saved by an older version of the app (or an older proposal file) up to date.
// Values the user changed are kept; only values still at the old defaults move to the new ones.
function migrate(saved) {
  const s = { ...saved };
  if ((Number(s.v) || 1) < 2) {
    if (s.pay1Pct === 30 && s.pay2Pct === 60 && s.pay3Pct === 10) Object.assign(s, { pay1Pct: 50, pay2Pct: 30, pay3Pct: 20 });
    if (s.panelMake === 'Adani TopCon') s.panelMake = DEFAULTS.panelMake;
    if (s.invMake === 'Solinteg') s.invMake = DEFAULTS.invMake;
    if (!Array.isArray(s.warranty)) {
      s.warranty = normWarranty();
      [['panel', 'panelWarranty'], ['inverter', 'invWarranty'], ['battery', 'batteryWarranty']].forEach(([kind, key]) => {
        if (s[key] !== undefined && s[key] !== '') s.warranty.find(w => w.kind === kind).years = String(s[key]);
      });
    }
    ['panelWarranty', 'invWarranty', 'batteryWarranty'].forEach(k => { delete s[k]; });
  }
  if ((Number(s.v) || 1) < 3) {
    // GST removed: the saved cost was before GST, so keep the same total by adding the GST that was set
    if (s.gstPct !== undefined && s.systemCost !== undefined && s.systemCost !== '') s.systemCost = Math.round(Number(s.systemCost) * (1 + (Number(s.gstPct) || 0) / 100));
    delete s.gstPct;
    if (s.subsidyMode === 'none') s.subsidyMode = 'auto'; // the old default; subsidy is now worked out as in Zairo
  }
  if ((Number(s.v) || 1) < 4) {
    s.pb_waaree = true; s.pb_adani = true; // panels: Waaree and Adani
    ['renewsys', 'vikram', 'tata', 'premier'].forEach(b => { s['pb_' + b] = !!s['brand_' + b]; });
    s.ib_waaree = true; s.ib_havells = s.brand_havells !== false; s.ib_deye = s.brand_deye !== false;
    Object.keys(s).filter(k => k.startsWith('brand_')).forEach(k => { delete s[k]; });
    if (s.boms && typeof s.boms === 'object') s.boms = Object.fromEntries(Object.entries(s.boms).map(([t, rows]) => [t, upgradeRows(rows)]));
    if (s.ksebRegistration === '11,800') s.ksebRegistration = ''; // that was the sample's figure; now entered for each proposal
    delete s.custEmail;
  }
  if ((Number(s.v) || 1) < 5) {
    if (s.boms && typeof s.boms === 'object') s.boms = Object.fromEntries(Object.entries(s.boms).map(([t, rows]) => [t, upgradeRows(rows)]));
    // managers' numbers: fill the ones still empty
    s.mgrPhones = { ...(s.mgrPhones || {}) };
    Object.entries(DEFAULT_MANAGER_PHONES).forEach(([name, phone]) => { if (!String(s.mgrPhones[name] || '').trim()) s.mgrPhones[name] = phone; });
    const cur = String(s.projectManager || '').trim();
    if (cur && !String(s.managerPhone || '').trim()) s.managerPhone = s.mgrPhones[cur] || '';
  }
  if ((Number(s.v) || 1) < 7) {
    if (s.boms && typeof s.boms === 'object') s.boms = Object.fromEntries(Object.entries(s.boms).map(([t, rows]) => [t, moveStructureUp(rows || [])]));
  }
  if ((Number(s.v) || 1) < 6) {
    if (String(s.statProjects).trim() === '100+') s.statProjects = '200+';
    if (Array.isArray(s.warranty)) s.warranty = s.warranty.map(w => w && w.kind === 'inverter' && String(w.years).trim() === '12' ? { ...w, years: '8' } : w);
    delete s.lateFeePct;
  }
  if ((Number(s.v) || 1) < 9) {
    // The Mounting Structure row now takes its brand from the System section (structure). A proposal keeps what it
    // printed; New proposal starts on Apollo GP.
    let printed = '';
    if (s.boms && typeof s.boms === 'object') {
      s.boms = Object.fromEntries(Object.entries(s.boms).map(([t, rows]) => [t, (Array.isArray(rows) ? rows : []).map(r => {
        if (!r || r.kind !== 'item' || r.component !== 'Mounting Structure') return r;
        if (t === s.systemType && String(r.brand || '').trim()) printed = String(r.brand).trim();
        return { kind: 'structure', component: '', brand: '', spec: r.spec === 'Custom Design' ? '' : r.spec || '', qty: r.qty === 'Required' ? '' : r.qty || '' };
      })]));
    }
    if (printed && s.structure === undefined) s.structure = printed;
  }
  s.v = DEFAULTS.v;
  return s;
}
function fromSaved(saved) {
  const s = { ...DEFAULTS, ...migrate(saved) };
  if (!TYPES.includes(s.systemType)) s.systemType = DEFAULTS.systemType;
  if (!CO[s.company]) s.company = 'fe';
  s.coSaved = s.coSaved && typeof s.coSaved === 'object' ? s.coSaved : {};
  s.boms = normBoms(s.boms);
  s.warranty = normWarranty(s.warranty);
  if (!s.mgrName) s.mgrName = String(s.projectManager || '').trim();
  return s;
}

// ---------- Opened from a Future Flow lead ----------
// Future Flow's "Make quotation" opens ?ff=1&id=FE26_0120&name=…&phone=…&address=…&kw=…
// The lead's details replace the customer fields once (as Future Energies, with the lead's project ID),
// a package of that size is picked if there is one, and the address bar is cleaned so a reload doesn't do it again.
function prefillFromFutureFlow() {
  let p;
  try { p = new URLSearchParams(location.search); } catch (e) { return; }
  if (p.get('ff') !== '1') return;
  fillFromLead({ id: p.get('id'), name: p.get('name'), phone: p.get('phone'), address: p.get('address'), kw: p.get('kw') });
  save();
  try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
}
function fillFromLead(lead) {
  const text = (k, max) => String(lead[k] ?? '').trim().slice(0, max);
  if (state.company !== 'fe') {
    state.coSaved[state.company] = Object.fromEntries(CO_KEYS.map(k => [k, state[k]]));
    Object.assign(state, CO.fe.defaults, state.coSaved.fe || {});
    state.company = 'fe';
  }
  const id = text('id', 20);
  if (/^[A-Z]{1,4}\d{2}_\d{4,}$/.test(id)) state.projectId = id;
  const name = text('name', 80);
  if (name) state.custName = name;
  const phone = text('phone', 15).replace(/\D/g, '');
  if (/^\d{10}$/.test(phone)) state.custPhone = `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`;
  state.custAddress = text('address', 240);
  state.ksebRegistration = '';
  state.payType = 'cash'; // cash or loan is chosen for each job
  state.structure = DEFAULTS.structure; // so is the structure: Apollo GP unless the customer asks for TATA
  const kw = Number(text('kw', 6));
  if (kw > 0) {
    const pkg = packages.find(x => x.type === state.systemType && Number(x.kw) === kw) || packages.find(x => Number(x.kw) === kw);
    if (pkg) fillFromPackage(pkg);
  }
  if (!String(state.ksebRegistration).trim()) state.ksebRegistration = regFee(state.invKw);
  state.date = todayISO();
  state.dateText = '';
}

function load() {
  let found = false;
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved && saved.state) { state = fromSaved(saved.state); edits = saved.edits || {}; found = true; }
  } catch (e) { /* storage unavailable: run with defaults */ }
  try { hist = JSON.parse(localStorage.getItem(HIST_STORE) || '{}') || {}; } catch (e) { hist = {}; }
  return found;
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify({ state, edits })); } catch (e) { /* ignore */ }
}

// ---------- Remembered values, offered as suggestions next time ----------
function remember(key, value) {
  const v = String(value ?? '').trim();
  if (!v || v.length > 120) return;
  if (key === 'projectManager' && MANAGERS.includes(v)) return; // already in the dropdown
  hist[key] = [v, ...(hist[key] || []).filter(x => x !== v)].slice(0, 15);
  try { localStorage.setItem(HIST_STORE, JSON.stringify(hist)); } catch (e) { /* ignore */ }
  fillDatalist(key);
}
function fillDatalist(key) {
  const id = 'dl-' + key.replace(/\W/g, '-');
  let dl = document.getElementById(id);
  if (!dl) { dl = document.createElement('datalist'); dl.id = id; document.body.appendChild(dl); }
  const opts = [...new Set([...(hist[key] || []), ...(SUGGEST[key] || [])])];
  dl.innerHTML = opts.map(o => `<option value="${esc(o)}">`).join('');
  return id;
}
function wireDatalists() {
  $$('[data-hist]').forEach(el => el.setAttribute('list', fillDatalist(el.dataset.hist)));
  BOM_FIELDS.forEach(f => fillDatalist('bom.' + f));
}

function derive(s) {
  const n = k => Number(s[k]) || 0;
  const v = { ...s };
  v.kwT = kw(n('invKw'));
  v.dcKwp = n('panelCount') * n('panelWatt') / 1000;
  v.phaseT = s.phase === 'Single phase' ? '1 Phase' : '3 Phase';
  v.isOngrid = s.systemType !== 'Hybrid'; // no battery (on-grid and micro inverter)
  v.isMicro = s.systemType === 'Micro inverter';
  // Typed text is shown as typed (not trimmed) so editing on the page never moves the cursor
  v.projectNameT = String(s.projectName).trim() ? s.projectName : `${v.kwT}kW rooftop ${s.systemType.toLowerCase()} solar system`;
  v.warrantyRows = s.warranty.filter(w => !(w.kind === 'battery' && v.isOngrid) && (w.label.trim() || w.years.trim()));
  const pw = s.warranty.find(w => w.kind === 'panel') || s.warranty[0];
  v.panelWarranty = pw ? pw.years.trim() : '';

  // Commercial offer: one price inclusive of all taxes, less the subsidy (as in the Zairo quotation)
  v.total = Math.round(n('systemCost'));
  let sub = 0;
  if (s.subsidyMode === 'auto') {
    // PM Surya Ghar: ₹30,000/kW up to 2 kW, ₹18,000 for the 3rd kW, capped at ₹78,000
    const c = v.dcKwp;
    sub = Math.min(78000, Math.round(Math.min(c, 2) * 30000 + Math.max(0, Math.min(c, 3) - 2) * 18000));
  } else if (s.subsidyMode === 'custom') sub = n('subsidyCustom');
  v.subsidy = sub; v.hasSubsidy = sub > 0; v.noSubsidy = !v.hasSubsidy;
  v.subsidyLabel = s.subsidyMode === 'auto' ? 'Less: PM Surya Ghar Subsidy' : 'Less: Subsidy';
  v.netCost = v.total - sub;
  v.totalT = money(v.total); v.subsidyMinusT = '− ' + money(sub); v.netCostT = money(v.netCost);
  v.netLabel = v.hasSubsidy ? 'COST AFTER SUBSIDY' : 'TOTAL PROJECT COST';

  // Payment terms
  [1, 2, 3].forEach(i => { v[`pay${i}On`] = n(`pay${i}Pct`) > 0; });
  v.paySum = n('pay1Pct') + n('pay2Pct') + n('pay3Pct');

  // Charges, cover
  v.ksebFeasT = fee(s.ksebFeasibility); v.ksebRegT = String(s.ksebRegistration).trim() ? fee(s.ksebRegistration) : '—'; v.inspectT = fee(s.inspectorate);
  const proj = String(s.statProjects).trim();
  v.statProjNum = proj.replace(/\+$/, ''); v.statProjPlus = proj.endsWith('+') ? '+' : '';

  // Dates
  const d = s.date ? new Date(s.date + 'T00:00:00') : new Date();
  v.dateT = String(s.dateText).trim() ? s.dateText : fmtDate(d); // text typed on page 3 wins over the date picker

  // Company
  const co = CO[s.company] || CO.fe;
  v.coName = co.name;
  v.footT = [co.name.toUpperCase(), String(s.coAddress).split('\n').map(x => x.trim().replace(/,$/, '')).filter(Boolean).join(', '),
    [s.coPhone1, s.coPhone2].map(x => String(x).trim()).filter(Boolean).join(' / ')].filter(Boolean).join('   ·   '); // email is on page 6
  v.coPhones = [s.coPhone1, s.coPhone2].map(x => String(x).trim()).filter(Boolean).join('\n');
  v.hasCoPhone = !!v.coPhones;
  v.hasCoEmail = !!String(s.coEmail).trim();
  const insta = String(s.coInsta).trim();
  const m = insta.match(/instagram\.com\/([^/?#]+)/i);
  v.instaT = m ? '@' + m[1] : insta;
  v.hasCoInsta = !!insta;
  if (s.payType === 'loan') {
    Object.entries(LOAN_BANK).forEach(([k, lk]) => { v[k] = s[lk]; });
    v.bankUpi = '';
  }
  v.hasAccName = !!String(v.bankAccName).trim();
  v.hasUpi = !!String(s.bankUpi).trim();
  v.hasMgrPhone = !!String(s.managerPhone).trim();
  v.noSign = !s.showSign;
  return v;
}

// ---------- Renderers ----------
function render(v) {
  const R = {};
  R.bom = bom().map(r => {
    const a = AUTO[r.kind] ? AUTO[r.kind](v) : {};
    const c = f => bomCell(r, a, f);
    if (!c('component') && !c('brand') && !c('spec')) return '';
    return `<tr><td>${esc(c('component'))}</td><td>${esc(c('brand'))}</td><td>${esc(c('spec'))}</td><td>${esc(c('qty'))}</td></tr>`;
  }).join('');
  const years = y => /^\d+(\.\d+)?$/.test(y.trim()) ? `${y.trim()} Years` : y.trim();
  R.warranty = v.warrantyRows.map(w => `<span><span>${esc(w.label.trim())} :</span> ${esc(years(w.years))}</span>`).join('');
  return R;
}

function update() {
  const v = derive(state);
  $$('[data-f]').forEach(el => {
    const val = v[el.dataset.f];
    const txt = val === undefined || val === null ? '' : String(val);
    if (el.textContent !== txt) el.textContent = txt;
  });
  $$('[data-show]').forEach(el => { el.style.display = v[el.dataset.show] ? '' : 'none'; });
  const R = render(v);
  $$('[data-render]').forEach(el => { el.innerHTML = R[el.dataset.render] || ''; });

  // Editor helpers
  $$('[data-when]').forEach(el => {
    const [, k, op, val] = el.dataset.when.match(/^(\w+)(!?=)(.*)$/);
    el.style.display = (String(state[k]) === val) === (op === '=') ? '' : 'none';
  });
  $$('[data-type-label]').forEach(el => { el.textContent = state.systemType; });
  const ratio = v.dcKwp / (Number(state.invKw) || 1);
  bomPlaceholders(v);
  syncManager();
  renderPackages();
  $('[data-hint="system"]').innerHTML = `Panel capacity <b>${esc(kw(v.dcKwp))} kWp</b> · DC/AC ratio ${ratio.toFixed(2)}<br>Project name: ${esc(v.projectNameT)}`;
  $('[data-hint="price"]').innerHTML = (v.hasSubsidy ? `Subsidy ${inr(v.subsidy)} · <b>After subsidy ${inr(v.netCost)}</b>` : `<b>Total ${inr(v.total)}</b> (no subsidy)`) +
    (v.dcKwp ? `<br>${inr(v.total / v.dcKwp)} per kWp · panel capacity ${esc(kw(v.dcKwp))} kWp` : '');
  const amt = i => inr(v.total * (Number(state[`pay${i}Pct`]) || 0) / 100);
  $('[data-hint="pay"]').innerHTML = `Step 1 ${amt(1)} · Step 2 ${amt(2)} · Step 3 ${amt(3)}<br>Total ${v.paySum}%`;

  $('[data-hint="reg"]').innerHTML = Number(state.invKw) > 0 ? `Usual registration fee: ₹1,000 per kW + tax, so <b>${esc(kw(state.invKw))} kW → ${inr(state.invKw * 1000)} + tax</b>. Type the amount; it is not filled in automatically.` : 'Type the registration fee for this proposal.';
  const w = [];
  if (v.dcKwp && (ratio < 0.8 || ratio > 1.5)) w.push(`DC/AC ratio is ${ratio.toFixed(2)}. Check the panel count against the inverter size.`);
  if (v.paySum !== 100) w.push(`The payment steps add up to ${v.paySum}%, not 100%.`);
  if (!String(state.bankAcc).trim() || !String(state.bankIfsc).trim()) w.push({ info: true, t: 'Add the bank account number and IFSC (Company & bank details) before sending.' });
  setTimeout(() => {
    const over = checkFit();
    const list = over.length ? [...w, `Page ${over.join(', ')} has too much content to fit. Remove some items or shorten the text.`] : w;
    $('#warnings').innerHTML = list.map(x => typeof x === 'string'
      ? `<div class="warn">${esc(x)}</div>` : `<div class="warn info">${esc(x.t)}</div>`).join('');
  }, 0);
}

// Marks pages whose content runs past its space (limits are in points from the top / left of the page)
function checkFit() {
  const over = [];
  $$('.page').forEach((pg, i) => {
    const pr = pg.getBoundingClientRect();
    if (!pr.height) return;
    const k = 841.89 / pr.height;
    const top = el => (el.getBoundingClientRect().top - pr.top) * k;
    const bottom = el => (el.getBoundingClientRect().bottom - pr.top) * k;
    const right = el => (el.getBoundingClientRect().right - pr.left) * k;
    let bad = false;
    pg.querySelectorAll('[data-max]').forEach(el => {
      const max = Number(state.showSign && el.dataset.maxSign ? el.dataset.maxSign : el.dataset.max); // less room when the signature box is shown
      if (el.getClientRects().length && bottom(el) > max + .5) bad = true;
    });
    pg.querySelectorAll('[data-maxx]').forEach(el => { if (el.getClientRects().length && right(el) > Number(el.dataset.maxx) + .5) bad = true; });
    const tbl = pg.querySelector('.bomwrap'), offer = pg.querySelector('.offer');
    if (tbl && offer) {
      tbl.classList.remove('tight');
      if (bottom(tbl) > top(offer) - 6) {
        tbl.classList.add('tight');
        if (bottom(tbl) > top(offer) - 4) bad = true;
      }
    }
    pg.classList.toggle('overflow', bad);
    if (bad) over.push(i + 1);
  });
  return over;
}

const BOM_PH = { component: 'Component', brand: 'Brand', spec: 'Specification', qty: 'Qty' };
function renderBomEditor() {
  const rows = bom(), last = rows.length - 1;
  $('#bomList').innerHTML = rows.map((r, i) => `
    <div class="bom-row${AUTO[r.kind] ? ' auto' : ''}" data-i="${i}">
      <div class="bom-head">
        <span class="bom-n">${i + 1}</span>
        <span class="bom-kind">${AUTO_LABEL[r.kind] || ''}</span>
        <div class="bom-ctrl">
          <button type="button" data-act="up" title="Move up" aria-label="Move item ${i + 1} up"${i === 0 ? ' disabled' : ''}>↑</button>
          <button type="button" data-act="down" title="Move down" aria-label="Move item ${i + 1} down"${i === last ? ' disabled' : ''}>↓</button>
          <button type="button" data-act="del" title="Remove" aria-label="Remove item ${i + 1}">✕</button>
        </div>
      </div>
      <div class="bom-grid">
        ${['component', 'qty', 'brand', 'spec'].map(f => `<input data-bf="${f}" list="dl-bom-${f}" value="${esc(r[f])}" placeholder="${BOM_PH[f]}" aria-label="${BOM_PH[f]}, item ${i + 1}">`).join('')}
      </div>
    </div>`).join('');
  bomPlaceholders(derive(state));
}
function bomPlaceholders(v) {
  $$('#bomList .bom-row').forEach(row => {
    const r = bom()[+row.dataset.i];
    if (!r || !AUTO[r.kind]) return;
    const a = AUTO[r.kind](v);
    row.querySelectorAll('[data-bf]').forEach(inp => { inp.placeholder = a[inp.dataset.bf] || BOM_PH[inp.dataset.bf]; });
  });
}

function fillForm() {
  $$('[data-k]').forEach(el => {
    const val = state[el.dataset.k];
    if (el.type === 'checkbox') el.checked = !!val; else el.value = val ?? '';
  });
}
const editKey = k => CO_EDIT_KEYS.includes(k) && state.company !== 'fe' ? `${k}@${state.company}` : k;
const origText = k => (state.company !== 'fe' && CO[state.company].texts[k]) || original[k];
function applyEdits() {
  $$('[data-edit]').forEach(el => { el.innerHTML = edits[editKey(el.dataset.edit)] ?? origText(el.dataset.edit); });
}

// Puts the chosen company's logo, colours, artwork and wording on the pages and in the app
function applyCompany() {
  const c = CO[state.company] ? state.company : 'fe', co = CO[c], pontis = c === 'pontis';
  document.documentElement.dataset.co = c;
  $$('.page img.logo, #edLogo').forEach(img => { img.src = co.logo; img.alt = co.name; });
  $$('[data-co]').forEach(el => { el.style.display = el.dataset.co === c ? '' : 'none'; });
  $$('[data-cotext]').forEach(el => { el.innerHTML = co.texts[el.dataset.cotext] ?? CO.fe.texts[el.dataset.cotext]; });
  $$('[data-co-name]').forEach(el => { el.textContent = co.name; });
  // artwork files: Pontis has recoloured copies
  $$('.page svg.art image, .page img').forEach(im => {
    const attr = im.tagName.toLowerCase() === 'img' ? 'src' : 'href';
    if (im.dataset.orig === undefined) im.dataset.orig = im.getAttribute(attr) || '';
    const m = im.dataset.orig.match(/^assets\/art\/([\w-]+)\.svg$/);
    if (m) im.setAttribute(attr, pontis && PONTIS_ART.includes(m[1]) ? `assets/pontis/art/${m[1]}.svg` : im.dataset.orig);
    if (im.dataset.orig === 'assets/photo.jpg') im.setAttribute(attr, co.photo); // each company has its own solar photo
  });
  // colours written in the page artwork (the PDF draws this layer on its own, so they must be real colours)
  $$('.page svg.art [fill], .page svg.art [stroke]').forEach(el => {
    ['fill', 'stroke'].forEach(a => {
      if (!el.hasAttribute(a)) return;
      const key = 'o' + a;
      if (el.dataset[key] === undefined) el.dataset[key] = el.getAttribute(a);
      const orig = el.dataset[key];
      el.setAttribute(a, pontis ? (CO_COLOURS[orig.toUpperCase()] || orig) : orig);
    });
  });
  $$('#coSwitch input').forEach(r => { r.checked = r.value === c; r.parentElement.classList.toggle('on', r.checked); });
  const meta = $('meta[name="theme-color"]'); if (meta) meta.content = co.themeColor;
  document.title = `${co.name} Proposal Builder`;
}
function switchCompany(c) {
  if (!CO[c] || c === state.company) return;
  state.coSaved[state.company] = Object.fromEntries(CO_KEYS.map(k => [k, state[k]]));
  Object.assign(state, CO[c].defaults, state.coSaved[c] || {});
  state.company = c;
  applyCompany(); fillForm(); applyEdits(); update(); save();
}
$('#coSwitch').addEventListener('change', e => { if (e.target.name === 'company') switchCompany(e.target.value); });
$('#coSwitch').addEventListener('keyup', e => { if (e.target.name === 'company') e.target.parentElement.classList.add('focus'); });
$('#coSwitch').addEventListener('focusout', e => { e.target.parentElement.classList.toggle('focus', false); });

function onField(e) {
  const el = e.target;
  if (!el.dataset || !el.dataset.k) return;
  const k = el.dataset.k;
  const oldKw = state.invKw;
  state[k] = el.type === 'checkbox' ? el.checked : (el.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value);
  if (k === 'systemType') {
    // switching Hybrid / On-grid keeps the same size: fill from that type's package of the same kW, if there is one
    const prev = packages.find(p => pkgId(p) === state.packageId);
    const match = prev && packages.find(p => p.type === state.systemType && p.kw === prev.kw);
    if (match) fillFromPackage(match); else state.packageId = '';
    fillForm();
    renderBomEditor();
  }
  if (k === 'date') state.dateText = '';
  if (k === 'invKw') { followRegFee(oldKw); const f = $('[data-k="ksebRegistration"]'); if (f && f !== el) f.value = state.ksebRegistration; }
  if (k === 'projectManager' && e.type === 'change') commitManager();
  if (k === 'managerPhone') rememberManagerPhone();
  update(); save();
}
// A manager's phone number is remembered, so choosing that manager again brings it back
function rememberManagerPhone() {
  const name = String(state.projectManager).trim();
  if (name) state.mgrPhones[name] = String(state.managerPhone).trim();
}
function commitManager() {
  const name = String(state.projectManager).trim();
  if (name === state.mgrName) return;
  state.mgrName = name;
  state.managerPhone = name ? (state.mgrPhones[name] || DEFAULT_MANAGER_PHONES[name] || '') : '';
  const f = $('[data-k="managerPhone"]'); if (f) f.value = state.managerPhone;
}
// Values typed straight onto page 3 go into the same details as the form
function syncBound(el, final) {
  const k = el.dataset.bind;
  let val = el.textContent;
  if (final) val = val.replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
  state[k] = val;
  if (final && k === 'projectManager') commitManager();
  if (k === 'managerPhone') rememberManagerPhone();
  const fld = $(`[data-k="${k}"]`);
  if (fld) {
    fld.value = val;
    if (final && fld.dataset.hist) remember(fld.dataset.hist, val);
  }
  save(); update();
}
document.addEventListener('focusout', e => {
  const bd = e.target.closest && e.target.closest('[data-bind]');
  // only when typed in, so clicking into the automatic project name or date doesn't freeze it
  if (bd && bd.dataset.typed) { delete bd.dataset.typed; syncBound(bd, true); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.closest && e.target.closest('[data-bind],[data-oneline]')) { e.preventDefault(); e.target.blur(); }
});
document.addEventListener('paste', e => {
  if (!(e.target.closest && e.target.closest('[data-bind],[data-oneline]'))) return;
  e.preventDefault();
  document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s+/g, ' '));
});
document.addEventListener('input', e => {
  const bd = e.target.closest && e.target.closest('[data-bind]');
  if (bd) { bd.dataset.typed = '1'; syncBound(bd, false); return; }
  const ed = e.target.closest && e.target.closest('[data-edit]');
  if (ed) { edits[editKey(ed.dataset.edit)] = ed.innerHTML; save(); update(); return; }
  const bf = e.target.dataset && e.target.dataset.bf;
  if (bf) {
    const r = bom()[+e.target.closest('.bom-row').dataset.i];
    if (r) { r[bf] = e.target.value; update(); save(); }
    return;
  }
  onField(e);
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset && el.dataset.hist) remember(el.dataset.hist, el.value);
  if (el.dataset && el.dataset.bf) remember('bom.' + el.dataset.bf, el.value);
  if (el.dataset && el.dataset.k) onField(e);
});
$('#bomList').addEventListener('click', e => {
  const btn = e.target.closest('button[data-act]'); if (!btn) return;
  const i = +btn.closest('.bom-row').dataset.i, b = bom();
  const act = btn.dataset.act;
  let focusRow = i;
  if (act === 'del') {
    const a = AUTO[b[i].kind] ? AUTO[b[i].kind](derive(state)) : {};
    const name = bomCell(b[i], a, 'component') || 'this item';
    if (!confirm(`Remove "${name}" from the bill of materials?`)) return;
    b.splice(i, 1);
    focusRow = Math.min(i, b.length - 1);
  } else {
    const j = act === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= b.length) return;
    [b[i], b[j]] = [b[j], b[i]];
    focusRow = j;
  }
  renderBomEditor(); update(); save();
  const target = $(`#bomList .bom-row[data-i="${focusRow}"] button[data-act="${act}"]`);
  if (target && !target.disabled) target.focus();
});
$('#bomAdd').addEventListener('click', () => {
  bom().push({ kind: 'item', component: '', brand: '', spec: '', qty: '1 No' });
  renderBomEditor(); update(); save();
  const rows = $$('#bomList .bom-row');
  rows[rows.length - 1].querySelector('[data-bf="component"]').focus();
});
// ---------- Project manager: dropdown, with "Other" showing a box to type the name ----------
const pmSelect = $('#pmSelect'), pmOtherWrap = $('#pmOtherWrap'), pmInput = $('[data-k="projectManager"]');
pmSelect.innerHTML = '<option value="">Select…</option>' + MANAGERS.map(n => `<option>${esc(n)}</option>`).join('') + '<option value="other">Other</option>';
let pmOther = false; // "Other" chosen, even before a name is typed
function syncManager() {
  const name = String(state.projectManager).trim();
  // while the name box is being typed in, keep it open even if the text matches a listed name
  if (document.activeElement !== pmInput) pmOther = name ? !MANAGERS.includes(name) : pmOther;
  pmSelect.value = pmOther ? 'other' : name;
  pmOtherWrap.hidden = !pmOther;
}
pmSelect.addEventListener('change', () => {
  pmOther = pmSelect.value === 'other';
  const current = String(state.projectManager).trim();
  pmInput.value = pmOther ? (MANAGERS.includes(current) ? '' : current) : pmSelect.value;
  pmInput.dispatchEvent(new Event('input', { bubbles: true }));
  commitManager();
  save(); update();
  if (pmOther) pmInput.focus();
});

// ---------- Package buttons ----------
$('#pkgSelect').addEventListener('change', e => {
  const p = packages.find(x => pkgId(x) === e.target.value);
  if (p) applyPackage(p); else { state.packageId = ''; update(); save(); }
});
$('#pkgRefill').addEventListener('click', () => { const p = currentPackage(); if (p) applyPackage(p); });
$('#pkgSave').addEventListener('click', () => {
  const p = currentPackage();
  if (!p) { $('#pkgNew').click(); return; }
  if (!confirm(`Save the current system, bill of materials and price as the ${kw(p.kw)} kW ${p.type} package? It will fill in like this next time.`)) return;
  storeCurrentAs(p.kw);
});
$('#pkgNew').addEventListener('click', () => {
  const answer = prompt(`New ${state.systemType} package. Size in kW:`, String(state.invKw || ''));
  if (answer === null) return;
  const size = Number(String(answer).replace(/[^\d.]/g, ''));
  if (!(size > 0)) { alert('Enter the size in kW, for example 7 or 7.5.'); return; }
  if (packages.some(p => pkgId(p) === `${state.systemType}-${size}`) &&
      !confirm(`There is already a ${kw(size)} kW ${state.systemType} package. Replace it with the current details?`)) return;
  state.invKw = size; // the package's capacity matches its name
  fillForm();
  storeCurrentAs(size);
});
$('#pkgDelete').addEventListener('click', () => {
  const p = currentPackage(); if (!p) return;
  if (!confirm(`Delete the ${kw(p.kw)} kW ${p.type} package? This proposal keeps its details.`)) return;
  packages = packages.filter(x => x !== p);
  savePackages();
  state.packageId = '';
  update(); save();
});
$('#pkgRestore').addEventListener('click', e => {
  e.preventDefault();
  if (!confirm('Replace all packages with the demo packages (3, 5 and 10 kW)? Packages saved on this device are removed.')) return;
  try { localStorage.removeItem(PKG_STORE); } catch (err) { /* ignore */ }
  loadPackages(); update();
});
$('#pkgExport').addEventListener('click', e => {
  e.preventDefault();
  downloadBlob(new Blob([JSON.stringify({ app: 'fe-packages', version: 1, packages }, null, 2)], { type: 'application/json' }), 'Future Energies packages.json');
});
$('#pkgImport').addEventListener('click', e => { e.preventDefault(); $('#pkgFile').click(); });
$('#pkgFile').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    const list = data && data.app === 'fe-packages' && Array.isArray(data.packages) ? data.packages.map(normPackage).filter(Boolean) : [];
    if (!list.length) throw new Error('no packages');
    if (confirm(`Replace the packages on this device with the ${list.length} packages in this file?`)) { packages = sortPackages(list); savePackages(); update(); }
  } catch (err) { alert('That file is not a Future Energies packages file.'); }
  e.target.value = '';
});

// ---------- Warranty list ----------
function renderWarrantyEditor() {
  $('#warrList').innerHTML = state.warranty.map((w, i) => `
    <div class="wr-row" data-i="${i}">
      <input data-wf="label" value="${esc(w.label)}" placeholder="Item" aria-label="Warranty item ${i + 1}">
      <input data-wf="years" value="${esc(w.years)}" placeholder="Years" inputmode="decimal" aria-label="Years, warranty item ${i + 1}">
      <button type="button" data-wact="del" title="Remove" aria-label="Remove warranty item ${i + 1}">✕</button>
    </div>`).join('');
}
$('#warrList').addEventListener('input', e => {
  const f = e.target.dataset.wf; if (!f) return;
  const w = state.warranty[+e.target.closest('.wr-row').dataset.i];
  if (w) { w[f] = e.target.value; update(); save(); }
});
$('#warrList').addEventListener('click', e => {
  const btn = e.target.closest('button[data-wact="del"]'); if (!btn) return;
  state.warranty.splice(+btn.closest('.wr-row').dataset.i, 1);
  renderWarrantyEditor(); update(); save();
});
$('#warrAdd').addEventListener('click', () => {
  state.warranty.push({ kind: 'item', label: '', years: '' });
  renderWarrantyEditor(); update(); save();
  const rows = $$('#warrList .wr-row');
  rows[rows.length - 1].querySelector('[data-wf="label"]').focus();
});
$('#warrReset').addEventListener('click', () => {
  if (!confirm('Replace the warranty list with the default one (Panels, Inverter, Battery)?')) return;
  state.warranty = normWarranty();
  renderWarrantyEditor(); update(); save();
});

$('#bomReset').addEventListener('click', () => {
  if (!confirm(`Replace the ${state.systemType} bill of materials with the default list? Your changes to it will be lost.`)) return;
  state.boms[state.systemType] = normBom(null, state.systemType);
  renderBomEditor(); update(); save();
});

// Fit pages to the preview width
function fit() {
  const avail = $('#preview').clientWidth - 48;
  const pagePx = 210 * 96 / 25.4;
  const z = Number(Math.min(1, avail / pagePx).toFixed(3));
  document.documentElement.style.setProperty('--z', z);
  // transform doesn't change the layout size, so the wrapper is given the shrunk size
  $('#pagesFit').style.width = `${pagePx * z}px`;
  $('#pagesFit').style.height = `${$('#pages').offsetHeight * z}px`;
}
window.addEventListener('resize', () => { setSide(sideW); update(); });

// ---------- Resizable details panel (desktop): drag the edge, arrow keys, double-click resets ----------
const SIDE_STORE = 'fe-side-width';
const SIDE_DEFAULT = 370;
const resizer = $('#resizer');
const sideBounds = () => ({ min: 300, max: Math.max(300, Math.min(900, window.innerWidth - 380)) });
let sideW = SIDE_DEFAULT;
let dragging = false;
function setSide(px, persist) {
  const { min, max } = sideBounds();
  const w = Math.round(Math.min(max, Math.max(min, px)));
  document.documentElement.style.setProperty('--side', w + 'px');
  resizer.setAttribute('aria-valuemin', min);
  resizer.setAttribute('aria-valuemax', max);
  resizer.setAttribute('aria-valuenow', w);
  fit();
  if (persist) { try { localStorage.setItem(SIDE_STORE, String(w)); } catch (e) { /* ignore */ } }
  return w;
}
resizer.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  e.preventDefault();
  dragging = true;
  try { resizer.setPointerCapture(e.pointerId); } catch (err) { /* keep dragging without capture */ }
  document.body.classList.add('resizing');
});
resizer.addEventListener('pointermove', e => { if (dragging) sideW = setSide(e.clientX); });
const endDrag = () => {
  if (!dragging) return;
  dragging = false;
  document.body.classList.remove('resizing');
  sideW = setSide(sideW, true);
  update();
};
resizer.addEventListener('pointerup', endDrag);
resizer.addEventListener('pointercancel', endDrag);
resizer.addEventListener('lostpointercapture', endDrag);
resizer.addEventListener('dblclick', () => { sideW = setSide(SIDE_DEFAULT, true); update(); });
resizer.addEventListener('keydown', e => {
  const step = e.shiftKey ? 48 : 16;
  const { min, max } = sideBounds();
  const next = { ArrowLeft: sideW - step, ArrowRight: sideW + step, Home: min, End: max }[e.key];
  if (next === undefined) return;
  e.preventDefault();
  sideW = setSide(next, true);
  update();
});

function getPdfFileName() {
  const v = derive(state);
  const name = String(state.custName || '').trim() || `${CO[state.company].name} Proposal`;
  const sys = v.kwT && v.kwT !== '0' ? `${v.kwT}kW ${state.systemType}` : '';
  const id = String(state.projectId || '').trim();
  return [name, sys, id].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]+/g, '-');
}

function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// ---------- PDF made in the browser ----------
// Each page is drawn to an image (html2canvas) and placed on an exact A4 page, so the file is the same
// on iPhone, Android and computers: no browser margins, URL or date at the edges.
// Strict upload-safe 2 MB ceiling (1,950,000 B < 2,000,000 B decimal MB and < 2,097,152 B binary MiB).
const MAX_PDF_BYTES = 1_950_000;
const PDF_QUALITIES = [0.88, 0.82, 0.78]; // ordered best -> compact; never compromises text clarity in primary tiers
// Upgrade order when extra byte budget remains under MAX_PDF_BYTES: densest small-text pages first
const TEXT_PRIORITY_ORDER = [4, 3, 2, 5, 1, 0];
let h2cLoading = null;
function loadHtml2canvas() {
  if (window.html2canvas) return Promise.resolve();
  if (!h2cLoading) h2cLoading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'assets/vendor/html2canvas.min.js';
    s.onload = resolve;
    s.onerror = () => { h2cLoading = null; reject(new Error('html2canvas did not load')); };
    document.head.appendChild(s);
  });
  return h2cLoading;
}
const dataUrls = {};
function toDataUrl(url) {
  if (!dataUrls[url]) {
    dataUrls[url] = fetch(url)
      .then(r => { if (!r.ok) throw new Error(url); return r.blob(); })
      .then(b => new Promise((resolve, reject) => { const fr = new FileReader(); fr.onload = () => resolve(fr.result); fr.onerror = reject; fr.readAsDataURL(b); }))
      .catch(err => { delete dataUrls[url]; throw err; });
  }
  return dataUrls[url];
}

// Minimal PDF writer: one full-page JPEG per A4 page
function makePdf(images, title) {
  const enc = new TextEncoder();
  const parts = [], offsets = [];
  let len = 0;
  const push = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, write) => { offsets[n] = len; push(`${n} 0 obj\n`); write(); push('\nendobj\n'); };
  const text = s => '<FEFF' + String(s).split('').map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('') + '>';
  const W = 595.28, H = 841.89, first = 4;
  push('%PDF-1.4\n%âãÏÓ\n');
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push(`<< /Type /Pages /Count ${images.length} /Kids [${images.map((_, i) => `${first + i * 3} 0 R`).join(' ')}] >>`));
  obj(3, () => push(`<< /Title ${text(title)} /Producer ${text(`${CO[state.company].name} Proposal Builder`)} >>`));
  images.forEach((im, i) => {
    const p = first + i * 3;
    const draw = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    obj(p, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`));
    obj(p + 1, () => push(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
    obj(p + 2, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`);
      push(im.bytes);
      push('\nendstream');
    });
  });
  const count = first + images.length * 3, xref = len;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

// The page's artwork layer as one standalone SVG image at the exact output size.
// Drawn by the browser itself: html2canvas misplaced it on iPhones.
function artImage(svg, embedded, W, H) {
  const copy = svg.cloneNode(true);
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', W);
  copy.setAttribute('height', H);
  copy.setAttribute('preserveAspectRatio', 'none');
  copy.removeAttribute('class');
  // an SVG drawn as an image can't load other files, so the artwork and photos are embedded
  copy.querySelectorAll('image').forEach(im => { const h = im.getAttribute('href'); if (embedded[h]) im.setAttribute('href', embedded[h]); });
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => setTimeout(() => resolve(img), 60); // give Safari a moment to decode the embedded images
    img.onerror = () => reject(new Error('artwork did not load'));
    img.src = src;
  });
}

async function canvasToJpeg(canvas, quality) {
  const jpeg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!jpeg || jpeg.type !== 'image/jpeg') throw new Error('no-jpeg'); // a browser without JPEG output would make a broken PDF
  return { bytes: new Uint8Array(await jpeg.arrayBuffer()), w: canvas.width, h: canvas.height };
}

function scaleCanvas(src, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, w, h);
  return c;
}

function decodeJpegBytes(bytes) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
    img.src = url;
  });
}

// Picks the highest-resolution, highest-quality page set that keeps the final PDF strictly <= MAX_PDF_BYTES.
// Uses per-page quality upgrades on small-text pages (T&C, BOM, Summary, Bank) whenever spare budget exists.
function pickBestPdf(tiers, title) {
  const n = tiers[0].pages.length;
  const priority = [...TEXT_PRIORITY_ORDER.filter(i => i < n), ...Array.from({ length: n }, (_, i) => i).filter(i => !TEXT_PRIORITY_ORDER.includes(i))];
  for (const tier of tiers) {
    // tier.pages[i] is an array of JPEG variants matching PDF_QUALITIES (index 0 = best, last = most compact)
    const lastQ = PDF_QUALITIES.length - 1;
    const base = tier.pages.map(v => v[lastQ]);
    const basePdf = makePdf(base, title);
    if (basePdf.size > MAX_PDF_BYTES) continue;

    // All pages fit at this crisp resolution! Now upgrade individual pages to higher JPEG quality
    // while strictly staying <= MAX_PDF_BYTES, starting with the densest small-text pages.
    const chosenIdx = new Array(n).fill(lastQ);
    let currentBytes = basePdf.size;
    const budget = MAX_PDF_BYTES - 64;
    for (let qIdx = lastQ - 1; qIdx >= 0; qIdx--) {
      for (const pIdx of priority) {
        const delta = tier.pages[pIdx][qIdx].bytes.length - tier.pages[pIdx][chosenIdx[pIdx]].bytes.length;
        if (delta <= 0 || currentBytes + delta <= budget) {
          chosenIdx[pIdx] = qIdx;
          currentBytes += delta;
        }
      }
    }
    const finalPdf = makePdf(tier.pages.map((v, i) => v[chosenIdx[i]]), title);
    if (finalPdf.size <= MAX_PDF_BYTES) return finalPdf;
    // Safety if PDF header/xref grew by a few bytes
    return basePdf;
  }
  return null;
}

// Rare fallback (e.g. browsers with larger JPEG encoders or unusually dense custom text):
// cleanly steps down from the highest-quality captured pages until strictly <= MAX_PDF_BYTES.
async function fitFallbackPdf(masterImages, title) {
  const baseW = 210 * 96 / 25.4, baseH = 297 * 96 / 25.4;
  const decoded = await Promise.all(masterImages.map(im => decodeJpegBytes(im.bytes)));
  const fallbackTiers = [
    { scale: 2.05, minQ: 0.72, maxQ: 0.84 },
    { scale: 1.90, minQ: 0.70, maxQ: 0.82 },
    { scale: 1.75, minQ: 0.68, maxQ: 0.80 },
    { scale: 1.60, minQ: 0.64, maxQ: 0.78 },
    { scale: 1.45, minQ: 0.58, maxQ: 0.76 },
    { scale: 1.30, minQ: 0.52, maxQ: 0.72 },
    { scale: 1.15, minQ: 0.45, maxQ: 0.68 }
  ];
  const renderAll = async (scale, q) => {
    const w = Math.round(baseW * scale), h = Math.round(baseH * scale);
    const out = [];
    for (const img of decoded) {
      const c = scaleCanvas(img, w, h);
      try { out.push(await canvasToJpeg(c, q)); } finally { c.width = c.height = 0; }
    }
    return makePdf(out, title);
  };
  let smallest = makePdf(masterImages, title);
  for (const t of fallbackTiers) {
    const low = await renderAll(t.scale, t.minQ);
    if (low.size < smallest.size) smallest = low;
    if (low.size > MAX_PDF_BYTES) continue;
    let best = low;
    const high = await renderAll(t.scale, t.maxQ);
    if (high.size <= MAX_PDF_BYTES) return high;
    let lo = t.minQ, hi = t.maxQ;
    for (let step = 0; step < 4; step++) {
      const mid = +((lo + hi) / 2).toFixed(3);
      const cur = await renderAll(t.scale, mid);
      if (cur.size <= MAX_PDF_BYTES) { best = cur; lo = mid; } else hi = mid;
    }
    return best;
  }
  return smallest;
}

async function buildPdf(onProgress, scale) {
  await loadHtml2canvas();
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const hrefs = [...new Set($$('.page svg.art image').map(im => im.getAttribute('href')))];
  const embedded = Object.fromEntries(await Promise.all(hrefs.map(async h => [h, await toDataUrl(h)])));
  const baseW = 210 * 96 / 25.4, baseH = 297 * 96 / 25.4;
  const W = Math.round(baseW * scale), H = Math.round(baseH * scale);
  // Pre-encode crisp resolution tiers directly from the live canvas (zero extra html2canvas passes,
  // zero double-JPEG loss, and only one full-size canvas in RAM at a time for iPhone safety).
  const tierScales = [...new Set([scale, 2.4, 2.2].filter(s => s <= scale + 0.001))].sort((a, b) => b - a);
  const tiers = tierScales.map(s => ({ scale: s, w: Math.round(baseW * s), h: Math.round(baseH * s), pages: [] }));
  const pages = $$('.page');
  for (let i = 0; i < pages.length; i++) {
    onProgress(i, pages.length);
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    try {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      // 1. artwork underneath
      for (const svg of pages[i].querySelectorAll('svg.art')) ctx.drawImage(await artImage(svg, embedded, W, H), 0, 0, W, H);
      // 2. text, boxes and pictures on top, drawn by html2canvas without the artwork
      const top = await window.html2canvas(pages[i], {
        scale, backgroundColor: null, logging: false, windowWidth: 1400, windowHeight: 1000,
        onclone: doc => {
          doc.documentElement.classList.add('pdf-export');
          doc.querySelectorAll('.page svg.art').forEach(s => s.remove());
        }
      });
      ctx.drawImage(top, 0, 0, W, H);
      top.width = top.height = 0;
      for (const tier of tiers) {
        const target = (tier.w === W && tier.h === H) ? canvas : scaleCanvas(canvas, tier.w, tier.h);
        try {
          const variants = [];
          for (const q of PDF_QUALITIES) variants.push(await canvasToJpeg(target, q));
          tier.pages.push(variants);
        } finally {
          if (target !== canvas) target.width = target.height = 0;
        }
      }
    } finally {
      canvas.width = canvas.height = 0; // free the memory straight away on phones
    }
  }
  onProgress(pages.length, pages.length);
  const title = getPdfFileName();
  const fitted = pickBestPdf(tiers, title);
  if (fitted) return fitted;
  return fitFallbackPdf(tiers[0].pages.map(v => v[0]), title);
}

function pdfDialog(html, busy) {
  let el = $('#pdfModal');
  if (!el) {
    el = document.createElement('div');
    el.id = 'pdfModal';
    el.className = 'install-modal-backdrop';
    document.body.appendChild(el);
    el.addEventListener('click', e => { if (e.target === el && !el.dataset.busy) el.style.display = 'none'; });
  }
  if (busy) el.dataset.busy = '1'; else delete el.dataset.busy;
  el.innerHTML = `<div class="pdf-card" role="dialog" aria-modal="true" aria-labelledby="pdfTitle">${html}</div>`;
  el.style.display = 'flex';
  return el;
}
let pdfBusy = false;
$('#btnPdf').addEventListener('click', async () => {
  if (pdfBusy) return;
  if (!validate(true)) return;
  if (IN_FF && !(await ffBeforeShare())) return;
  pdfBusy = true;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  update();
  const modal = pdfDialog('<h3 id="pdfTitle">Creating PDF…</h3><p id="pdfStep">Preparing the pages</p><div class="pdf-bar"><i id="pdfFill"></i></div>', true);
  document.documentElement.classList.add('pdf-capturing');
  try {
    const progress = (done, total) => {
      $('#pdfStep').textContent = done < total ? `Page ${done + 1} of ${total}` : 'Finishing the file';
      $('#pdfFill').style.width = `${Math.round(done / total * 100)}%`;
    };
    const scales = window.matchMedia('(pointer: coarse)').matches ? [2.5, 2.1] : [2.6, 2.2];
    let blob;
    for (let i = 0; i < scales.length; i++) {
      try { blob = await buildPdf(progress, scales[i]); break; }
      catch (err) { if (!err || err.message === 'no-jpeg' || i === scales.length - 1) throw err; } // out of memory: try a smaller size
    }
    document.documentElement.classList.remove('pdf-capturing');
    const name = `${getPdfFileName()}.pdf`;
    const file = typeof File === 'function' ? new File([blob], name, { type: 'application/pdf' }) : null;
    const phone = window.matchMedia('(pointer: coarse)').matches;
    const canShare = phone && file && navigator.canShare && navigator.canShare({ files: [file] });
    const size = `${(blob.size / 1048576).toFixed(2)} MB`;
    if (!canShare) downloadBlob(blob, name);
    pdfDialog(`<h3 id="pdfTitle">PDF ready</h3><p>${esc(name)} · ${size}${canShare ? '' : '<br>Saved to your downloads.'}</p>
      <div class="btns">${canShare ? '<button class="btn primary" type="button" id="pdfShare">Share / Save</button>' : ''}
      <button class="btn${canShare ? '' : ' primary'}" type="button" id="pdfDownload">${canShare ? 'Download' : 'Download again'}</button>
      <button class="btn" type="button" id="pdfClose">Close</button></div>`);
    $('#pdfDownload').addEventListener('click', () => downloadBlob(blob, name));
    $('#pdfClose').addEventListener('click', () => { modal.style.display = 'none'; });
    $('#pdfShare')?.addEventListener('click', async () => {
      try { await navigator.share({ files: [file], title: name }); modal.style.display = 'none'; }
      catch (err) { if (err && err.name !== 'AbortError') downloadBlob(blob, name); }
    });
  } catch (err) {
    const why = err && err.message === 'no-jpeg'
      ? 'This browser can’t make the PDF images. Please update the phone’s software, or use Chrome or Safari on another device.'
      : 'Please try again. If it keeps failing, reload the app.';
    pdfDialog(`<h3 id="pdfTitle">Couldn’t create the PDF</h3><p>${why}</p><div class="btns"><button class="btn primary" type="button" id="pdfClose">Close</button></div>`);
    $('#pdfClose').addEventListener('click', () => { $('#pdfModal').style.display = 'none'; });
  } finally {
    document.documentElement.classList.remove('pdf-capturing');
    pdfBusy = false;
  }
});

// Safari (iPhone, iPad, Mac) prints with its own margins and the URL/date, so only Download PDF is offered there
const ua = navigator.userAgent;
const safariPrint = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ||
  (/Safari\//.test(ua) && !/(Chrome|Chromium|CriOS|Edg|OPR|Android)/.test(ua));
if (safariPrint) { $('#btnPrint').hidden = true; $('#printTip').hidden = true; }

// Tip boxes: closing hides them until the app is opened again (only the tips; real warnings always show)
const TIPS_KEY = 'fe-tips-hidden';
try { if (sessionStorage.getItem(TIPS_KEY) === '1') $('#tips').hidden = true; } catch (e) { /* ignore */ }
$('#tipsClose').addEventListener('click', () => {
  $('#tips').hidden = true;
  try { sessionStorage.setItem(TIPS_KEY, '1'); } catch (e) { /* ignore */ }
  $('#btnPdf').focus(); // focus goes to the next useful control, not lost
});

// ---------- Required fields: shown in red when PDF / print / save is tried without them ----------
const REQUIRED = [['custName'], ['custAddress'], ['custPhone'], ['projectId'], ['date'], ['projectManager'], ['managerPhone'],
  ['invKw', true], ['panelCount', true], ['panelWatt', true], ['systemCost', true], ['ksebRegistration']];
const reqEmpty = (k, num) => num ? !(Number(state[k]) > 0)
  : k === 'date' ? !String(state.date || '').trim() && !String(state.dateText || '').trim() : !String(state[k] ?? '').trim();
const reqField = k => k === 'projectManager' ? (pmOther ? pmInput : pmSelect) : $(`[data-k="${k}"]`);
let reqShown = false;
function markInvalid(el, msg) {
  el.classList.add('invalid');
  const box = el.closest('.fld');
  if (box && msg && !box.querySelector('.req-msg')) { const m = document.createElement('small'); m.className = 'req-msg'; m.textContent = msg; box.appendChild(m); }
}
function validate(focusFirst) {
  $$('.invalid').forEach(el => el.classList.remove('invalid'));
  $$('.req-msg').forEach(m => m.remove());
  const bad = [];
  REQUIRED.forEach(([k, num]) => { if (reqEmpty(k, num)) bad.push([reqField(k), 'Required']); });
  const sum = (Number(state.pay1Pct) || 0) + (Number(state.pay2Pct) || 0) + (Number(state.pay3Pct) || 0);
  if (Math.abs(sum - 100) > 0.001) ['pay1Pct', 'pay2Pct', 'pay3Pct'].forEach((k, i) => bad.push([$(`[data-k="${k}"]`), i ? '' : 'Steps must total 100%']));
  bad.forEach(([el, msg]) => markInvalid(el, msg));
  reqShown = bad.length > 0 && (reqShown || focusFirst);
  const banner = $('#reqBanner');
  banner.hidden = !reqShown;
  banner.textContent = `Please fill in the ${bad.length === 1 ? 'field' : bad.length + ' fields'} marked in red.`;
  if (bad.length && focusFirst) {
    const first = bad[0][0];
    const grp = first.closest('details'); if (grp) grp.open = true;
    first.scrollIntoView({ block: 'center', behavior: 'smooth' });
    try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); }
  }
  return bad.length === 0;
}
// a red field turns normal as soon as it is fixed
document.addEventListener('input', () => { if (reqShown) validate(false); });
document.addEventListener('change', () => { if (reqShown) validate(false); });
REQUIRED.forEach(([k]) => {
  const label = (reqField(k) || pmSelect).closest('.fld'), span = label && label.querySelector('span');
  if (span) span.insertAdjacentHTML('beforeend', ' <i class="rq" title="Required">*</i>');
});

// Actions
$('#btnPrint').addEventListener('click', () => {
  if (!validate(true)) return;
  const t = document.title;
  document.title = getPdfFileName();
  window.print();
  setTimeout(() => { document.title = t; }, 1000);
});
window.addEventListener('beforeprint', () => { document.title = getPdfFileName(); });
$('#btnNew').addEventListener('click', () => {
  if (!confirm('Start a new proposal? The customer details are cleared, cash or loan goes back to Cash, the structure to Apollo GP, and the project ID goes up by one. Everything else is kept.')) return;
  const m = String(state.projectId).match(/^(.*?)(\d+)(\D*)$/);
  if (m) state.projectId = m[1] + String(Number(m[2]) + 1).padStart(m[2].length, '0') + m[3];
  PER_PROPOSAL_KEYS.forEach(k => { state[k] = ''; });
  state.payType = 'cash';
  state.structure = DEFAULTS.structure;
  followRegFee(state.invKw);
  state.date = todayISO();
  state.dateText = '';
  fillForm(); update(); save();
  const first = $('[data-k="custName"]');
  first.closest('details').open = true;
  first.focus();
});
$('#btnExport').addEventListener('click', () => {
  if (!validate(true)) return;
  const blob = new Blob([JSON.stringify({ app: 'fe-proposal', version: 1, state, edits }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${getPdfFileName()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('#btnImport').addEventListener('click', () => $('#fileImport').click());
$('#fileImport').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data || data.app !== 'fe-proposal' || typeof data.state !== 'object') throw new Error('bad file');
    state = fromSaved(data.state);
    edits = data.edits && typeof data.edits === 'object' ? data.edits : {};
    applyCompany(); fillForm(); renderBomEditor(); renderWarrantyEditor(); applyEdits(); update(); save();
  } catch (err) { alert('That file is not a proposal file from this app.'); }
  e.target.value = '';
});
$('#btnResetText').addEventListener('click', e => {
  e.preventDefault();
  if (!confirm('Put all directly edited text back to the template wording?')) return;
  edits = {}; applyEdits(); update(); save();
});

// ---------- Inside Future Flow (/quote/?lead=FE26_0120[&q=2]) ----------
// A new quotation starts from the lead's details; an existing one is loaded as it was saved. Save keeps it
// on the lead as data (no PDF is stored). Download PDF saves, marks it sent and then makes the PDF; a sent
// quotation is locked, and "Copy as new quotation" starts the next number from it.
const ff = { lead: null, no: null, version: null, sent: false, canEdit: true, dirty: false, ready: false, busy: false, requestId: null };
const ffApi = async (path, opts = {}) => {
  const r = await fetch(`/api${path}`, { credentials: 'same-origin', headers: opts.body ? { 'content-type': 'application/json' } : {}, ...opts });
  if (r.status === 401) { location.href = `/login?next=${encodeURIComponent(ff.lead ? `/leads/${ff.lead.id}` : '/leads')}`; throw new Error('signed-out'); }
  let body = null;
  try { body = await r.json(); } catch (e) { /* empty */ }
  if (!r.ok) { const err = new Error((body && body.error && body.error.code) || 'server'); err.status = r.status; throw err; }
  return body;
};
const FF_ERRORS = {
  conflict: 'Someone saved this quotation at the same time. Reload the page to see the latest, then make your change again.',
  quotation_sent: 'This quotation was already shared, so it can’t change. Use “Copy as new quotation”.',
  not_open: 'This lead isn’t open any more (won or lost), so its quotations can’t change.',
  forbidden: 'Only the lead’s owner (or one of the four owners) can do this.',
  not_found: 'This quotation isn’t there any more.',
  invalid: 'Some details aren’t right. Check the fields and try again.'
};
const ffError = err => FF_ERRORS[err && err.message] || (navigator.onLine === false ? 'No internet. Nothing was saved; try again when you are online.' : 'Couldn’t save. Please try again.');

function ffSummary() {
  const v = derive(state);
  const int = x => (Number(x) > 0 ? Math.round(Number(x)) : null);
  const str = (x, max) => String(x ?? '').trim().slice(0, max);
  return {
    kw: Number(state.invKw) > 0 ? Number(state.invKw) : null,
    kwp: v.dcKwp > 0 ? Math.round(v.dcKwp * 100) / 100 : null,
    systemType: str(state.systemType, 20),
    payType: state.payType === 'loan' ? 'loan' : 'cash',
    phase: state.phase === 'Single phase' ? 'single' : 'three',
    panelBrand: str(state.panelMake, 80),
    panelWatts: int(state.panelWatt),
    panelQty: int(state.panelCount),
    inverterBrand: str(state.invMake, 120),
    structure: str(state.structure, 40),
    batteryQty: v.isOngrid ? null : int(state.batteryCount),
    amount: Math.max(0, v.total || 0),
    subsidy: Math.max(0, v.subsidy || 0)
  };
}

function ffBar() {
  let bar = $('#ffBar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'ffBar';
    bar.className = 'ff-bar';
    $('.ed-head').prepend(bar);
    bar.addEventListener('click', e => {
      const b = e.target.closest('button[data-ff]'); if (!b) return;
      if (b.dataset.ff === 'save') ffSave();
      if (b.dataset.ff === 'copy') ffCopy();
    });
  }
  const label = ff.no ? `Q${ff.no}` : 'New quotation';
  const status = !ff.no ? 'Not saved yet' : ff.sent ? 'Sent · locked' : ff.dirty ? 'Draft · changes not saved' : 'Draft · saved';
  const canSave = !ff.sent && ff.canEdit;
  bar.innerHTML = `<a class="ff-back" href="/leads/${encodeURIComponent(ff.lead.id)}">← <span translate="no">${esc(ff.lead.id)}</span> ${esc(ff.lead.name)}</a>
    <div class="ff-row"><b>${esc(label)}</b><span class="ff-status${ff.sent ? ' sent' : ''}" role="status" aria-live="polite">${esc(status)}</span>
    <span class="ff-btns">${canSave ? `<button class="btn primary" type="button" data-ff="save"${ff.busy ? ' disabled' : ''}>${ff.busy ? 'Saving…' : 'Save'}</button>` : ''}
    ${ff.no && ff.lead.can.work && ff.lead.stage === 'lead' ? '<button class="btn" type="button" data-ff="copy">Copy as new quotation</button>' : ''}</span></div>`;
  $('#btnPdf').textContent = ff.sent ? 'Download PDF' : 'Share as PDF';
}

function ffLock(on) {
  const scroll = $('.ed-scroll');
  scroll.inert = on;
  scroll.classList.toggle('ff-locked', on);
  $$('[data-edit]').forEach(el => el.setAttribute('contenteditable', on ? 'false' : 'true'));
  $$('[data-bind]').forEach(el => { if (on) el.setAttribute('contenteditable', 'false'); else el.removeAttribute('contenteditable'); });
}

function ffShow() {
  document.title = `${ff.no ? `Q${ff.no}` : 'New quotation'} · ${ff.lead.id} · Future Flow`;
  applyCompany(); fillForm(); renderBomEditor(); renderWarrantyEditor(); applyEdits(); update();
  ffLock(ff.sent || !ff.canEdit);
  ffBar();
}

async function ffStart() {
  document.documentElement.classList.add('in-ff');
  ['#btnNew', '#btnExport', '#btnImport', '#btnPrint', '#coSwitch', '#tips', '#printTip'].forEach(q => { const el = $(q); if (el) el.hidden = true; });
  const p = new URLSearchParams(location.search);
  const id = String(p.get('lead') || '').trim();
  const q = Number(p.get('q')) || null;
  const scroll = $('.ed-scroll');
  scroll.inert = true;
  try {
    if (!id) throw Object.assign(new Error('not_found'), { status: 404 });
    ff.lead = await ffApi(`/leads/${encodeURIComponent(id)}`);
    if (q) {
      const one = await ffApi(`/leads/${encodeURIComponent(id)}/quotations/${q}`);
      state = fromSaved(one.data.state);
      edits = one.data.edits && typeof one.data.edits === 'object' ? one.data.edits : {};
      Object.assign(ff, { no: one.no, version: one.version, sent: !!one.sentAt, canEdit: one.canEdit });
    } else {
      if (!ff.lead.can.work || ff.lead.stage !== 'lead') throw Object.assign(new Error('forbidden'), { status: 403 });
      const address = [ff.lead.address, ff.lead.place].filter(Boolean).join(', ');
      fillFromLead({ id: ff.lead.id, name: ff.lead.name, phone: ff.lead.phone, address, kw: ff.lead.kw });
      ff.dirty = true;
    }
    scroll.inert = false;
    ffShow();
    save();
    ff.ready = true;
  } catch (err) {
    if (err && err.message === 'signed-out') return;
    const msg = err && err.status === 404 ? 'This lead or quotation wasn’t found.' : err && err.status === 403 ? 'You can’t open this quotation. Ask the lead’s owner.' : 'Couldn’t load it. Check the internet and reload.';
    $('.ed-head').insertAdjacentHTML('afterbegin', `<div class="ff-bar"><a class="ff-back" href="${id ? `/leads/${encodeURIComponent(id)}` : '/leads'}">← Back to Future Flow</a><p class="ff-msg" role="alert">${esc(msg)}</p></div>`);
    $('#preview').hidden = true;
  }
}

function ffBody() {
  const body = { data: { app: 'fe-proposal', version: 1, state, edits }, summary: ffSummary(), builderVersion: APP_VERSION };
  if (ff.no) body.version = ff.version; else body.requestId = ff.requestId || (ff.requestId = crypto.randomUUID());
  return body;
}

async function ffSave(quiet) {
  if (ff.busy || ff.sent) return false; // a draft saves as it is; the required fields are checked when it is shared
  ff.busy = true; ffBar();
  try {
    const path = `/leads/${encodeURIComponent(ff.lead.id)}/quotations${ff.no ? `/${ff.no}` : ''}`;
    const one = await ffApi(path, { method: ff.no ? 'PUT' : 'POST', body: JSON.stringify(ffBody()) });
    Object.assign(ff, { no: one.no, version: one.version, sent: !!one.sentAt, canEdit: one.canEdit, dirty: false, requestId: null });
    try { history.replaceState(null, '', `${location.pathname}?lead=${encodeURIComponent(ff.lead.id)}&q=${one.no}`); } catch (e) { /* ignore */ }
    document.title = `Q${one.no} · ${ff.lead.id} · Future Flow`;
    return true;
  } catch (err) {
    if (err.message !== 'signed-out') alert(ffError(err));
    return false;
  } finally {
    ff.busy = false; ffBar();
    if (!quiet && !ff.dirty) $('#ffBar .ff-status').textContent = 'Draft · saved';
  }
}

async function ffBeforeShare() {
  if (!ff.ready) return false;
  if (ff.sent) return true;
  if (!ff.canEdit) { alert(FF_ERRORS.forbidden); return false; }
  const label = ff.no ? `Q${ff.no}` : 'this quotation';
  if (!confirm(`Share ${label} with the customer?\n\nIt is saved and locked: after this it can’t change. To change it later, make a copy (the next number).`)) return false;
  if ((ff.dirty || !ff.no) && !(await ffSave(true))) return false;
  try {
    const one = await ffApi(`/leads/${encodeURIComponent(ff.lead.id)}/quotations/${ff.no}/sent`, { method: 'POST', body: '{}' });
    Object.assign(ff, { version: one.version, sent: true, canEdit: false });
  } catch (err) {
    if (err.message !== 'signed-out') alert(ffError(err));
    return false;
  }
  ffLock(true); ffBar();
  return true;
}

function ffCopy() {
  if (ff.dirty && !ff.sent && !confirm('The changes to this draft are not saved. Copy it anyway (the copy keeps the changes)?')) return;
  Object.assign(ff, { no: null, version: null, sent: false, canEdit: true, dirty: true, requestId: null });
  state.date = todayISO(); state.dateText = '';
  try { history.replaceState(null, '', `${location.pathname}?lead=${encodeURIComponent(ff.lead.id)}`); } catch (e) { /* ignore */ }
  ffShow(); save();
  $('#ffBar .ff-status').textContent = 'Copy · not saved yet';
}

if (IN_FF) {
  const plainSave = save;
  save = function () { plainSave(); if (ff.ready && !ff.sent && !ff.dirty) { ff.dirty = true; ffBar(); } };
  window.addEventListener('beforeunload', e => { if (ff.ready && ff.dirty && !ff.sent) { e.preventDefault(); e.returnValue = ''; } });
}

// Init
$$('[data-edit]').forEach(el => { original[el.dataset.edit] = el.innerHTML; });
$$('[data-cotext]').forEach(el => { CO.fe.texts[el.dataset.cotext] = el.innerHTML; });
// Pontis letterhead footer: a wave band like the one in its logo, with the company's details, on every page
$$('.page').forEach(pg => {
  pg.querySelector('svg.art').insertAdjacentHTML('beforeend', '<g data-co="pontis"><path d="M0 808C110 798 214 822 334 812C436 804 522 800 595.3 808V841.9H0Z" fill="#7E9D57"/><path d="M0 815C122 805 232 828 352 819C452 811 532 810 595.3 816V841.9H0Z" fill="#284C62"/></g>');
  pg.insertAdjacentHTML('beforeend', '<div class="t co-foot tc" style="--x:297.6;--y:830;--fs:7.4" data-f="footT"></div>');
});
loadPackages();
if (!load()) { const first = packages.find(p => pkgId(p) === DEFAULT_PACKAGE); if (first) fillFromPackage(first); } // a new device starts from a package
if (!IN_FF) prefillFromFutureFlow();
if (!String(state.ksebRegistration || '').trim()) state.ksebRegistration = regFee(state.invKw);
wireDatalists();
applyCompany();
fillForm();
renderBomEditor();
renderWarrantyEditor();
applyEdits();
try { sideW = Number(localStorage.getItem(SIDE_STORE)) || SIDE_DEFAULT; } catch (e) { /* ignore */ }
sideW = setSide(sideW);
update();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(update);
window.addEventListener('load', update);
if (IN_FF) ffStart();

$$('.mobile-bar [data-go]').forEach(b => b.addEventListener('click', () => {
  const go = b.dataset.go;
  if (go === 'pdf') { $('#btnPdf').click(); return; }
  (go === 'editor' ? $('.editor') : $('#preview')).scrollIntoView({ behavior: 'smooth', block: 'start' });
}));

// ---------- Installable app (iPhone, Android, Desktop, Laptop) ----------
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let installPrompt = null;

function hideAllInstallUI() {
  const topBtn = $('#topInstallBtn');
  const edBtn = $('#btnInstall');
  if (topBtn) topBtn.style.display = 'none';
  if (edBtn) edBtn.style.display = 'none';
}
if (standalone || IN_FF) hideAllInstallUI();

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installPrompt = e;
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  hideAllInstallUI();
});

async function handleInstall() {
  if (installPrompt) {
    installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice && choice.outcome === 'accepted') hideAllInstallUI();
    installPrompt = null;
    return;
  }
  openInstallModal();
}
$('#topInstallBtn')?.addEventListener('click', handleInstall);
$('#btnInstall')?.addEventListener('click', handleInstall);

function openInstallModal() {
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
                (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /android/i.test(navigator.userAgent);
  const isMac = /macintosh|mac os x/i.test(navigator.userAgent) && !isIOS;
  const step = (n, html) => `<div class="im-step"><div class="im-step-n">${n}</div><div class="im-step-txt">${html}</div></div>`;

  let title, desc, stepsHtml;
  if (isIOS) {
    title = 'Install on iPhone / iPad';
    desc = 'Add the proposal builder to your Home Screen to use it full-screen like an app.';
    stepsHtml = step(1, 'In <b>Safari</b>, tap the <b>Share</b> button at the bottom of your screen.') +
      step(2, 'Scroll down the menu and tap <b>Add to Home Screen</b>.') +
      step(3, 'Tap <b>Add</b> in the top right corner.<span class="sub">The FE Proposals icon now appears on your home screen.</span>');
  } else if (isAndroid) {
    title = 'Install on Android';
    desc = 'Install the proposal builder on your phone for quick offline access.';
    stepsHtml = step(1, 'Tap the <b>three dots menu (⋮)</b> in the top right corner of Chrome.') +
      step(2, 'Tap <b>Install app</b> or <b>Add to Home screen</b>.') +
      step(3, 'Tap <b>Install</b> to confirm.');
  } else if (isMac) {
    title = 'Install on Mac';
    desc = 'Install the proposal builder as an app on macOS.';
    stepsHtml = step(1, '<b>In Chrome or Edge:</b> click the <b>Install</b> icon on the right side of the address bar, or Menu (⋮) → <b>Save and share</b> → <b>Install Future Energies Proposal Builder</b>.') +
      step(2, '<b>In Safari:</b> choose <b>File</b> in the top menu bar → <b>Add to Dock</b>.');
  } else {
    title = 'Install on Desktop / Laptop';
    desc = 'Use the proposal builder as an installed desktop app.';
    stepsHtml = step(1, 'Look for the <b>Install app icon</b> on the right side of the browser address bar.') +
      step(2, 'Or open the <b>browser menu (⋮ or …)</b> → <b>Save and share</b> or <b>Apps</b> → <b>Install Future Energies Proposal Builder</b>.') +
      step(3, 'Click <b>Install</b>. The app opens in its own window with a desktop shortcut.');
  }

  let modalEl = $('#installModal');
  if (!modalEl) {
    modalEl = document.createElement('div');
    modalEl.id = 'installModal';
    modalEl.className = 'install-modal-backdrop';
    document.body.appendChild(modalEl);
    modalEl.addEventListener('click', e => { if (e.target === modalEl) closeInstallModal(); });
  }
  modalEl.innerHTML = `
    <div class="install-modal" role="dialog" aria-modal="true" aria-labelledby="imTitle">
      <div class="im-head">
        <img class="im-icon" src="icons/icon-192.png" alt="">
        <div class="im-title"><h3 id="imTitle">${esc(title)}</h3><p>${esc(desc)}</p></div>
        <button class="im-close" type="button" aria-label="Close" id="imCloseBtn">✕</button>
      </div>
      <div class="im-body">${stepsHtml}</div>
      <div class="im-foot"><button class="btn primary" type="button" id="imGotItBtn">Got it</button></div>
    </div>`;
  modalEl.style.display = 'flex';
  $('#imCloseBtn')?.addEventListener('click', closeInstallModal);
  $('#imGotItBtn')?.addEventListener('click', closeInstallModal);
}
function closeInstallModal() {
  const modalEl = $('#installModal');
  if (modalEl) modalEl.style.display = 'none';
}
window.addEventListener('keydown', e => { if (e.key === 'Escape') closeInstallModal(); });

// ---------- Updates: an installed app checks for a new version and switches to it ----------
// For every release raise APP_VERSION here, VERSION in sw.js and version.json together.
const APP_VERSION = '2026.12.02-1';
const TRIED_KEY = 'fe-update-tried';
$('#appVersion').textContent = APP_VERSION;
let newVersion = '', lastCheck = 0, updating = false;
// true: a new version is out; false: this is the latest; null: couldn't check (offline), keep working
async function checkForUpdate() {
  lastCheck = Date.now();
  if (IN_FF) return null;
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const v = String((await r.json()).version || '');
    newVersion = v && v !== APP_VERSION ? v : '';
  } catch (e) { return null; }
  return !!newVersion;
}
const busyEditing = () => pdfBusy || ($('#pdfModal') && $('#pdfModal').style.display === 'flex') ||
  !!(document.activeElement && document.activeElement.matches('input, textarea, select, [contenteditable="true"]'));
function triedAlready() { try { return sessionStorage.getItem(TRIED_KEY) === newVersion; } catch (e) { return false; } }
async function applyUpdate() {
  if (updating) return;
  updating = true;
  try { sessionStorage.setItem(TRIED_KEY, newVersion); } catch (e) { /* ignore */ }
  $('#updateBar').classList.remove('show');
  // let the service worker fetch the new files first, so the page and its files come from the same release
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration().catch(() => null) : null;
  if (reg) {
    const switched = new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
    await reg.update().catch(() => {});
    if (reg.installing || reg.waiting) await Promise.race([switched, new Promise(resolve => setTimeout(resolve, 6000))]);
  }
  location.reload(); // all details are saved on the device, so nothing is lost
}
// Coming back to the app: switch straight away, unless something is being typed or this update was just tried
// (a just-tried update means the server is still sending the old page, so don't reload again).
async function onResume() {
  if (updating || Date.now() - lastCheck < 15000 || !(await checkForUpdate())) return;
  if (busyEditing() || triedAlready()) $('#updateBar').classList.add('show'); else applyUpdate();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') onResume(); });
window.addEventListener('pageshow', e => { if (e.persisted) onResume(); });
window.addEventListener('online', onResume);
setInterval(async () => { if (document.visibilityState === 'visible' && !updating && await checkForUpdate()) $('#updateBar').classList.add('show'); }, 30 * 60 * 1000);
setTimeout(onResume, 3000); // and once just after opening
$('#updateNow').addEventListener('click', applyUpdate);
$('#updateLater').addEventListener('click', () => $('#updateBar').classList.remove('show'));
$('#btnCheckUpdate').addEventListener('click', async e => {
  e.preventDefault();
  const msg = $('#updateMsg');
  msg.textContent = 'Checking…';
  const found = await checkForUpdate();
  if (found) { msg.textContent = `Updating to ${newVersion}…`; applyUpdate(); }
  else msg.textContent = found === null ? 'Couldn’t check right now (no internet?).' : 'You have the latest version.';
});

// Offline support (only over https / localhost, not when opened as a file)
if (!IN_FF && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
})();
