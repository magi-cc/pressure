// Pistes (pavellons). Només hi ha dades de la instal·lació i colors: cap nom de club, persona ni categoria.
// La dificultat NO és de la pista: surt de la posició que li toca al sorteig (vegeu difficultyFor).
//
// Per afegir-ne una: un objecte nou a VENUES amb id únic, nom, població, adreça,
// colors de la grada rival (rivalColor + rivalAccent), paleta de la pista (style) i hora habitual.

const OWN = { ownColor: '#1d5fc2', ownAccent: '#ffffff' };
// quan el rival també vesteix de blau, el nostre equip juga amb la segona equipació
const OWN_ALT = { ownColor: '#e8701c', ownAccent: '#ffffff' };

// paletes de pista: parquet, voltant, zona, parets, sostre i fons
const STYLES = {
  parquet: { floor: '#d2a46a', apron: '#9c6b3c', paint: '#b5452f', wall: '#d8d2c4', ceiling: '#9aa0a6', background: '#2b2a28' },
  fosc: { floor: '#b98552', apron: '#3a3d44', paint: '#8f2a2a', wall: '#e6e9ec', ceiling: '#7d848c', background: '#24282c' },
  blau: { floor: '#3a6f93', apron: '#26475f', paint: '#d0662b', wall: '#9b5a45', ceiling: '#55504c', background: '#1c1918' },
  verd: { floor: '#c79a62', apron: '#2f6b4a', paint: '#2f6b4a', wall: '#d9dccf', ceiling: '#8c918a', background: '#23281f' },
  gran: { floor: '#c4925a', apron: '#23252b', paint: '#23252b', wall: '#2c2f36', ceiling: '#1d1f24', background: '#121317' },
  sintetic: { floor: '#4f7f6a', apron: '#7a3d34', paint: '#c9a227', wall: '#e3ded2', ceiling: '#a4a39c', background: '#262622' },
  gris: { floor: '#7d8792', apron: '#3d5a80', paint: '#c0392b', wall: '#cfd5db', ceiling: '#8b939b', background: '#22262b' },
  clar: { floor: '#ddb57c', apron: '#b07a46', paint: '#2d6cb5', wall: '#f0ece2', ceiling: '#b5b7b8', background: '#2e2c29' },
};

const VENUES = [
  { id: 'argentona', name: "Pavelló d'Esports d'Argentona", short: 'Argentona', town: 'Argentona', address: 'Ctra. Vilassar, s/n', rivalColor: '#e8b900', rivalAccent: '#1e1e1e', style: 'parquet', hour: 12.75 },
  { id: 'santcugat', name: 'Pavelló 1 – Municipal Sant Cugat', short: 'Sant Cugat', town: 'Sant Cugat del Vallès', address: 'C/ Jaume Sabat, s/n', rivalColor: '#222226', rivalAccent: '#b82626', style: 'fosc', hour: 16 },
  { id: 'bordeta', name: 'Centre Esportiu La Bordeta', short: 'La Bordeta', town: 'Barcelona', address: 'Noguera Pallaresa, 34-42', rivalColor: '#7b2cbf', rivalAccent: '#f2c200', style: 'blau', hour: 12 },
  { id: 'montfalgars', name: 'Pavelló Santa Eugènia – Montfalgars', short: 'Montfalgars', town: 'Girona', address: 'C/ Enric Marquès Ribalta, 12', rivalColor: '#b3122a', rivalAccent: '#ffffff', style: 'clar', hour: 17.75 },
  { id: 'valldemia', name: 'Poliesportiu Valldemia', short: 'Valldemia', town: 'Mataró', address: 'C/ Mossèn Fornells, s/n', rivalColor: '#f2c200', rivalAccent: '#1a2a55', style: 'verd', hour: 12.25 },
  { id: 'palau-badalona', name: "Palau d'Esports de Badalona", short: 'Palau de Badalona', town: 'Badalona', address: 'C/ Alfons XIII, s/n', rivalColor: '#1b1b1d', rivalAccent: '#1f9a52', style: 'gran', hour: 16 },
  { id: 'santjoandespi', name: 'Ciutat Esportiva Joan Gamper', short: 'Sant Joan Despí', town: 'Sant Joan Despí', address: 'C/ del Sol, s/n', rivalColor: '#a50044', rivalAccent: '#1b3f8f', style: 'gris', hour: 10.75 },
  { id: 'congost', name: 'Complex Vell Congost', short: 'Congost', town: 'Manresa', address: 'Ctra. Manresa – Sant Joan de Vilatorrada, s/n', rivalColor: '#e0262b', rivalAccent: '#f4f4f4', style: 'fosc', hour: 18 },
  { id: 'santfeliu', name: "Palau Municipal d'Esports Juan Carlos Navarro", short: 'Sant Feliu', town: 'Sant Feliu de Llobregat', address: 'C/ Santiago Rusiñol, s/n', rivalColor: '#1f6fd6', rivalAccent: '#ffffff', style: 'parquet', hour: 12, own: OWN_ALT },
  { id: 'hospitalet', name: 'Pavelló del Centre – Marcel·lí Maneja', short: "L'Hospitalet", town: "L'Hospitalet de Llobregat", address: "C/ Digoine, cant. Riera de l'Escorxador", rivalColor: '#f2f2f2', rivalAccent: '#2b2b2b', style: 'sintetic', hour: 13.5 },
  { id: 'serrallo', name: 'Pavelló del Serrallo', short: 'El Serrallo', town: 'Tarragona', address: 'C/ Josep Català i Rufa, s/n', rivalColor: '#1565c0', rivalAccent: '#ffffff', style: 'clar', hour: 10.5, own: OWN_ALT },
  { id: 'parcclot', name: 'Nau Parc del Clot', short: 'Parc del Clot', town: 'Barcelona', address: 'C/ Llacuna, 170', rivalColor: '#1b1b1b', rivalAccent: '#d32f2f', style: 'gris', hour: 12.5 },
  { id: 'virreiamat', name: 'Pavelló Municipal Virrei Amat', short: 'Virrei Amat', town: 'Barcelona', address: 'C/ Joan Alcover, 6', rivalColor: '#1e4fa3', rivalAccent: '#ffffff', style: 'verd', hour: 13, own: OWN_ALT },
  { id: 'lacolina', name: 'Pavelló La Colina', short: 'La Colina', town: 'Badalona', address: 'C/ Gran Bretanya, s/n', rivalColor: '#f2c200', rivalAccent: '#6a1b9a', style: 'blau', hour: 16 },
  { id: 'agnesgregori', name: 'Pavelló Municipal Agnès Gregori', short: 'Agnès Gregori', town: 'Lleida', address: 'C/ Baró de Maials, 117', rivalColor: '#7a1f33', rivalAccent: '#9ccc65', style: 'sintetic', hour: 16 },
  { id: 'guinardo', name: 'Poliesportiu del Guinardó', short: 'Guinardó', town: 'Barcelona', address: 'C/ Telègrafs, 31-45', rivalColor: '#c62828', rivalAccent: '#1d3f8a', style: 'parquet', hour: 15.75 },
  { id: 'almeda', name: 'Pavelló Almeda', short: 'Almeda', town: 'Cornellà de Llobregat', address: 'C/ Sant Ferran, 45 bis', rivalColor: '#1b1b1b', rivalAccent: '#f2c200', style: 'gran', hour: 17.75 },
];

// llum segons l'hora habitual del partit: matí i migdia càlids, tarda amb focus més freds
function lightFor(v) {
  if (v.hour < 12) return { light: 0xfff3e0, exposure: 1.1 };
  if (v.hour < 15) return { light: 0xfff0d2, exposure: 1.08 };
  if (v.hour < 17) return { light: 0xf4f6ff, exposure: 1.02 };
  return { light: 0xeef4ff, exposure: 0.98 };
}

export const COURTS = VENUES.map((v) => ({ ...v, ...STYLES[v.style], ...(v.own || OWN), ...lightFor(v) }));

const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Dificultat segons la posició al sorteig (0 = primera pista, total-1 = l'última).
 * Va de "fàcil" (com l'antiga Argentona) a més difícil que l'antiga La Bordeta.
 */
export function difficultyFor(level, total) {
  const t = total > 1 ? level / (total - 1) : 0;
  const e = t * t * (3 - 2 * t) * 0.35 + t * 0.65; // corba suau, sense salts bruscos
  return {
    level,
    difficulty: t < 0.34 ? 'easy' : t < 0.67 ? 'medium' : t < 0.95 ? 'hard' : 'final',
    startPressure: Math.round(lerp(10, 36, e)),
    drift: lerp(1.4, 2.7, e), // pressió per segon a la línia
    shoutEvery: [lerp(3.4, 1.7, e), lerp(5.4, 2.9, e)], // segons entre crits
    rivalShare: lerp(0.6, 0.8, e),
    density: lerp(0.35, 0.8, e),
    power: lerp(0.2, 0.33, e), // sensibilitat de la potència (més baix = més permissiu)
    guide: lerp(0.06, 0.028, e), // mitja amplada de la zona bona que es mostra
  };
}

/** Pista llesta per jugar: identitat del pavelló + dificultat de la posició al sorteig. */
export function courtAt(id, level, total) {
  const base = COURTS.find((c) => c.id === id) || COURTS[0];
  return { ...base, ...difficultyFor(level, total), total };
}
