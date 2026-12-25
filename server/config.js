import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(rootDir, '.env') });

export const config = {
  port: Number(process.env.PORT) || 3001,
  rootDir,
  dataDir: path.join(__dirname, 'data'),
  sarvamApiKey: (process.env.SARVAM_API_KEY || '').trim(),
  sarvamBaseUrl: 'https://api.sarvam.ai',
  models: {
    curriculum: 'sarvam-105b',
    tutor: 'sarvam-105b-conversations',
    stt: 'saaras:v4',
    tts: 'bulbul:v4-flash',
  },
};

export const SUPPORTED_LANGUAGES = [
  { code: 'en-IN', name: 'English', nativeName: 'English', defaultSpeaker: 'ritu_en_edtech' },
  { code: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी', defaultSpeaker: 'ishita_hi_edtech' },
  { code: 'mr-IN', name: 'Marathi', nativeName: 'मराठी', defaultSpeaker: 'ishita_mr_conversational' },
  { code: 'ta-IN', name: 'Tamil', nativeName: 'தமிழ்', defaultSpeaker: 'gokul_ta_narration' },
  { code: 'te-IN', name: 'Telugu', nativeName: 'తెలుగు', defaultSpeaker: 'kavitha_te_conversation' },
  { code: 'bn-IN', name: 'Bengali', nativeName: 'বাংলা', defaultSpeaker: 'roopa_bn_conversational' },
  { code: 'kn-IN', name: 'Kannada', nativeName: 'ಕನ್ನಡ', defaultSpeaker: 'chaitra_kn_conversation' },
  { code: 'gu-IN', name: 'Gujarati', nativeName: 'ગુજરાતી', defaultSpeaker: 'pooja_gu_conversational' },
  { code: 'pa-IN', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', defaultSpeaker: 'anand_pa_conversation' },
  { code: 'ml-IN', name: 'Malayalam', nativeName: 'മലയാളം', defaultSpeaker: 'shubh_enhi_companion' },
  { code: 'od-IN', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', defaultSpeaker: 'shubh_enhi_companion' },
];

export function getLanguageMeta(code) {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) || SUPPORTED_LANGUAGES[0];
}

export function isSarvamConfigured() {
  return Boolean(config.sarvamApiKey && config.sarvamApiKey.length > 5);
}
