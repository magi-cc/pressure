#!/usr/bin/env node
/**
 * Genera els MP3 de veus de grada amb ElevenLabs a partir de src/i18n/<lang>.js.
 *
 * Ús:
 *   node scripts/generate-voices.mjs --dry-run
 *   node scripts/generate-voices.mjs --only airball --dry-run
 *   node scripts/generate-voices.mjs
 *   node scripts/generate-voices.mjs --only idle_rival
 *
 * Requisits:
 *   - scripts/voices.json amb els voice_id de cada rol (rival_dad, rival_mom, own_dad, own_mom, ref)
 *   - ELEVENLABS_API_KEY a .env.local (o a l'entorn). No s'imprimeix mai.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT, '.env.local');
const VOICES_PATH = path.join(__dirname, 'voices.json');

const MODEL_ID = 'eleven_v3';
const OUTPUT_FORMAT = 'mp3_44100_128';
const LANG = 'ca';
const VOICE_SETTINGS = { stability: 0.5, similarity_boost: 0.75 };

function parseArgs(argv) {
  let dryRun = false;
  let only = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--only') {
      only = argv[++i] ?? '';
      if (!only || only.startsWith('-')) {
        throw new Error('Cal indicar un nom de bossa després de --only (p. ex. --only airball).');
      }
    } else if (arg.startsWith('--only=')) {
      only = arg.slice('--only='.length);
      if (!only) {
        throw new Error('Cal indicar un nom de bossa després de --only=.');
      }
    } else if (arg === '--help' || arg === '-h') {
      console.log('Ús: node scripts/generate-voices.mjs [--dry-run] [--only <bossa>]');
      process.exit(0);
    } else {
      throw new Error(`Opció desconeguda: ${arg}`);
    }
  }

  return { dryRun, only };
}

async function readEnvKey(keyName) {
  if (process.env[keyName]) return process.env[keyName].trim();

  let raw;
  try {
    raw = await fs.readFile(ENV_PATH, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return '';
    throw err;
  }

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const withoutExport = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
    const eqIdx = withoutExport.indexOf('=');
    if (eqIdx === -1) continue;
    const k = withoutExport.slice(0, eqIdx).trim();
    if (k !== keyName) continue;
    let v = withoutExport.slice(eqIdx + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    return v.trim();
  }
  return '';
}

// Etiquetes d'emoció (eleven_v3/v4) segons l'acció de la frase: perquè soni a crit de grada.
const TAGS = {
  shout: "[shouting]",
  wave: "[shouting] [mischievously]",
  cheer: "[excited] [shouting]",
  facepalm: "[sighs]",
  phone: "[mischievously]",
};
function withTag(text, who, action) {
  if (who === "ref") return text.includes("!") ? `[shouting] ${text}` : text;
  return `${TAGS[action] ?? "[shouting]"} ${text}`;
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function synthesize({ apiKey, voiceId, text }) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=${OUTPUT_FORMAT}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Accept: 'audio/mpeg',
      'Content-Type': 'application/json',
      'xi-api-key': apiKey,
    },
    body: JSON.stringify({
      text,
      model_id: MODEL_ID,
      language_code: LANG,
      voice_settings: VOICE_SETTINGS,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Error HTTP ${res.status} d'ElevenLabs: ${errText.slice(0, 300)}`);
  }

  return Buffer.from(await res.arrayBuffer());
}

async function writeManifest(outDir) {
  const entries = await fs.readdir(outDir, { withFileTypes: true });
  const ids = entries
    .filter((e) => e.isFile() && e.name.endsWith('.mp3'))
    .map((e) => e.name.slice(0, -4))
    .sort();
  const manifestPath = path.join(outDir, 'manifest.json');
  await fs.writeFile(manifestPath, `${JSON.stringify(ids, null, 2)}\n`, 'utf8');
  return ids.length;
}

async function main() {
  const { dryRun, only } = parseArgs(process.argv.slice(2));

  const dictUrl = pathToFileURL(path.join(ROOT, 'src', 'i18n', `${LANG}.js`)).href;
  const { default: dict } = await import(dictUrl);
  const lines = dict?.lines;
  if (!lines || typeof lines !== 'object') {
    throw new Error(`No s'ha trobat export default.lines a src/i18n/${LANG}.js`);
  }

  if (only && !(only in lines)) {
    throw new Error(`La bossa "${only}" no existeix. Disponibles: ${Object.keys(lines).join(', ')}`);
  }

  const voicesMap = JSON.parse(await fs.readFile(VOICES_PATH, 'utf8'));
  const outDir = path.join(ROOT, 'public', 'voice', LANG);

  const bags = only ? [only] : Object.keys(lines);
  const jobs = [];
  for (const bag of bags) {
    const items = lines[bag];
    for (let i = 0; i < items.length; i++) {
      const [who, rawText, action = "shout"] = items[i];
      const text = withTag(rawText, who, action);
      const id = `${bag}_${String(i).padStart(2, '0')}`;
      const outPath = path.join(outDir, `${id}.mp3`);
      const exists = await fileExists(outPath);
      const voiceId = typeof voicesMap[who] === 'string' ? voicesMap[who].trim() : '';
      jobs.push({ id, bag, who, text, voiceId, outPath, exists, chars: text.length });
    }
  }

  const pending = jobs.filter((j) => !j.exists);
  const totalChars = pending.reduce((sum, j) => sum + j.chars, 0);
  const missingRoles = [...new Set(pending.filter((j) => !j.voiceId).map((j) => j.who))];

  if (dryRun) {
    console.log(`[dry-run] Model: ${MODEL_ID} · Idioma: ${LANG} · Format: ${OUTPUT_FORMAT}`);
    console.log(`[dry-run] Carpeta de sortida: ${path.relative(ROOT, outDir)}/`);
    console.log(`[dry-run] Bosses: ${bags.join(', ')}`);
    console.log('');

    for (const j of jobs) {
      const status = j.exists ? 'SKIP (ja existeix)' : 'GEN ';
      const voiceLabel = j.voiceId ? j.voiceId : '<sense voice_id>';
      console.log(`${status}  ${j.id.padEnd(16)}  ${j.who.padEnd(10)}  ${voiceLabel}  (${j.chars} cars)  ${JSON.stringify(j.text)}`);
    }

    console.log('');
    console.log(`Total frases seleccionades: ${jobs.length}`);
    console.log(`Ja existents (s'ometrien):  ${jobs.length - pending.length}`);
    console.log(`Pendents de generar:        ${pending.length}`);
    console.log(`Caràcters totals pendents:  ${totalChars}`);
    if (missingRoles.length > 0) {
      console.log(`Rols sense voice_id a scripts/voices.json: ${missingRoles.join(', ')}`);
    }
    const hasKey = Boolean(await readEnvKey('ELEVENLABS_API_KEY'));
    console.log(`ELEVENLABS_API_KEY detectada: ${hasKey ? 'sí' : 'no'}`);
    console.log('[dry-run] Cap crida a la API feta. Cap fitxer escrit.');
    return;
  }

  const apiKey = await readEnvKey('ELEVENLABS_API_KEY');
  if (!apiKey) {
    throw new Error("Falta ELEVENLABS_API_KEY a .env.local (o a les variables d'entorn).");
  }

  if (missingRoles.length > 0) {
    throw new Error(
      `Falta assignar voice_id a scripts/voices.json per a: ${missingRoles.join(', ')}.`,
    );
  }

  await fs.mkdir(outDir, { recursive: true });

  let generated = 0;
  for (const j of pending) {
    console.log(`Generant ${j.id} (${j.who}, ${j.chars} cars)...`);
    const audio = await synthesize({ apiKey, voiceId: j.voiceId, text: j.text });
    await fs.writeFile(j.outPath, audio);
    generated++;
  }

  const count = await writeManifest(outDir);
  console.log(`Fet! Generats: ${generated}. Total al manifest.json: ${count}.`);
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
