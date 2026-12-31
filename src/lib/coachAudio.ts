import { getSetting, getSoundEnabled } from './settings';
import type { Lang } from '../i18n/translations';

function getActiveLang(): Lang {
  const val = getSetting<Lang>('lang', 'uz');
  return val === 'ru' || val === 'en' ? val : 'uz';
}

export type CoachCueKey =
  | 'ready'
  | 'start'
  | 'go'
  | 'deeper'
  | 'up'
  | 'back_straight'
  | 'show_body'
  | 'nice'
  | 'crit'
  | 'combo5'
  | 'combo10'
  | 'rage'
  | 'halfway'
  | 'last5'
  | 'last3'
  | 'last1'
  | 'victory'
  | 'defeat'
  | 'rank_up'
  | 'record';

export const COACH_SCRIPT_KEYS: CoachCueKey[] = [
  'ready',
  'start',
  'go',
  'deeper',
  'up',
  'back_straight',
  'show_body',
  'nice',
  'crit',
  'combo5',
  'combo10',
  'rage',
  'halfway',
  'last5',
  'last3',
  'last1',
  'victory',
  'defeat',
  'rank_up',
  'record'
];

const COACH_TEXT: Record<Lang, Record<CoachCueKey, string>> = {
  uz: {
    ready: 'Tayyorlan! Kameraga tush!',
    start: 'Jang boshlandi! Ketdik!',
    go: 'Boshla!',
    deeper: 'Pastga! Chuqurroq tush!',
    up: 'Yuqoriga! To‘liq ko‘taril!',
    back_straight: 'Belni tekis tut!',
    show_body: 'Butun tanang kadrda ko‘rinsin!',
    nice: 'Zo‘r!',
    crit: 'Toza! Krit zarba!',
    combo5: 'Beshta ketma-ket! Olov!',
    combo10: 'O‘nta ketma-ket! To‘xtama!',
    rage: 'Boss g‘azabda! Bos!',
    halfway: 'Yarmi qoldi! Bos!',
    last5: 'Oxirgi beshta! Tugat!',
    last3: 'Uchta qoldi!',
    last1: 'Oxirgisi! Ishini tugat!',
    victory: 'G‘alaba! Afsona!',
    defeat: 'U yarador qoldi! Qaytib kelib tugat!',
    rank_up: 'Yangi rang! Oldinga!',
    record: 'Yangi rekord!'
  },
  ru: {
    ready: 'Приготовься! Встань в кадр!',
    start: 'Бой начался! Поехали!',
    go: 'Начинай!',
    deeper: 'Ниже! Опускай грудь!',
    up: 'Вверх! Полное выпрямление!',
    back_straight: 'Держи спину ровно!',
    show_body: 'Покажи всё тело в кадре!',
    nice: 'Отлично!',
    crit: 'Чистая техника! Крит!',
    combo5: 'Пять подряд! Огонь!',
    combo10: 'Десять подряд! Не останавливайся!',
    rage: 'Босс в ярости! Жми!',
    halfway: 'Половина осталась! Дави!',
    last5: 'Последние пять! Добивай!',
    last3: 'Осталось три!',
    last1: 'Последний! Добей его!',
    victory: 'Победа! Легенда!',
    defeat: 'Он ранен! Вернись и добей!',
    rank_up: 'Новый ранг! Вперёд!',
    record: 'Новый рекорд!'
  },
  en: {
    ready: 'Get ready! Step into frame!',
    start: 'Battle started! Let us go!',
    go: 'Go!',
    deeper: 'Lower! Chest down!',
    up: 'Up! Full lockout!',
    back_straight: 'Keep your back straight!',
    show_body: 'Keep your full body visible!',
    nice: 'Nice!',
    crit: 'Clean form! Critical hit!',
    combo5: 'Five in a row! On fire!',
    combo10: 'Ten streak! Do not stop!',
    rage: 'Boss enraged! Push harder!',
    halfway: 'Halfway there! Keep going!',
    last5: 'Final five! Finish him!',
    last3: 'Three left!',
    last1: 'Last one! End it!',
    victory: 'Victory! Legend!',
    defeat: 'Still wounded! Come back and finish!',
    rank_up: 'Rank up! Keep climbing!',
    record: 'New record!'
  }
};

const COACH_KEY_STORAGE = 'pl_coach_voice_v1';
const AUDIO_EXTENSIONS = ['mp3', 'm4a', 'ogg'] as const;

const missingClipCache = new Set<string>();
const resolvedClipCache = new Map<string, string>();
const lastPlayedAt = new Map<CoachCueKey, number>();
let activeAudio: HTMLAudioElement | null = null;
let globalLastSpokenAt = 0;

export function getCoachVoiceEnabled(): boolean {
  try {
    const raw = localStorage.getItem(COACH_KEY_STORAGE);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

export function setCoachVoiceEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(COACH_KEY_STORAGE, enabled ? '1' : '0');
  } catch {
    // ignore storage quota errors
  }
}

export function getCoachText(key: CoachCueKey, lang?: Lang): string {
  const active: Lang = lang ?? getActiveLang();
  return COACH_TEXT[active]?.[key] ?? COACH_TEXT.uz[key];
}

function playSynthCue(key: CoachCueKey): void {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    const isHype = key === 'crit' || key === 'combo5' || key === 'combo10' || key === 'victory' || key === 'rank_up' || key === 'record';
    osc.type = isHype ? 'triangle' : 'sine';
    const baseFreq = isHype ? 587 : key === 'rage' || key === 'defeat' ? 220 : 440;
    osc.frequency.setValueAtTime(baseFreq, now);
    if (isHype) {
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.14);
    }
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
    osc.onended = () => ctx.close().catch(() => {});
  } catch {
    // Audio blocked before gesture — ignore silently
  }
}

function speakWithBrowser(key: CoachCueKey, lang: Lang): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    const synth = window.speechSynthesis;
    const voices = synth.getVoices();
    const wantedPrefix = lang === 'ru' ? 'ru' : lang === 'en' ? 'en' : 'uz';
    const matchingVoice = voices.find((v) => v.lang.toLowerCase().startsWith(wantedPrefix));
    // Only use speechSynthesis for Uzbek when an actual Uzbek voice is installed on device
    if (lang === 'uz' && !matchingVoice) return false;

    const utter = new SpeechSynthesisUtterance(getCoachText(key, lang));
    if (matchingVoice) utter.voice = matchingVoice;
    utter.lang = matchingVoice?.lang ?? (lang === 'ru' ? 'ru-RU' : 'en-US');
    utter.rate = 1.12;
    utter.pitch = 1.02;
    utter.volume = 0.9;
    synth.cancel();
    synth.speak(utter);
    return true;
  } catch {
    return false;
  }
}

const UZ_BUNDLE_SET = new Set<CoachCueKey>(COACH_SCRIPT_KEYS);
const audioCache = new Map<string, HTMLAudioElement>();

export function preloadCoachClips(lang?: Lang): void {
  if (typeof Audio === 'undefined') return;
  const active: Lang = lang ?? getActiveLang();
  if (active !== 'uz') return;
  for (const key of COACH_SCRIPT_KEYS) {
    const cacheKey = `${active}:${key}`;
    if (audioCache.has(cacheKey)) continue;
    try {
      const a = new Audio(`/audio/coach/uz/${key}.mp3`);
      a.preload = 'auto';
      a.volume = 0.95;
      audioCache.set(cacheKey, a);
    } catch {
      // ignore
    }
  }
}

async function tryPlayCustomClip(key: CoachCueKey, lang: Lang): Promise<boolean> {
  if (typeof Audio === 'undefined') return false;
  const cacheKey = `${lang}:${key}`;

  // Fast path: all 20 Uzbek studio MP3 files are bundled in /public/audio/coach/uz/
  if (lang === 'uz' && UZ_BUNDLE_SET.has(key)) {
    try {
      let audio = audioCache.get(cacheKey);
      if (!audio) {
        audio = new Audio(`/audio/coach/uz/${key}.mp3`);
        audio.preload = 'auto';
        audio.volume = 0.95;
        audioCache.set(cacheKey, audio);
      }
      if (activeAudio && activeAudio !== audio) {
        try {
          activeAudio.pause();
          activeAudio.currentTime = 0;
        } catch {
          // ignore
        }
      }
      activeAudio = audio;
      audio.currentTime = 0;
      await audio.play();
      return true;
    } catch {
      // Fallback below if blocked before user gesture
    }
  }

  const known = resolvedClipCache.get(cacheKey);
  const candidates = known
    ? [known]
    : AUDIO_EXTENSIONS.map((ext) => `/audio/coach/${lang}/${key}.${ext}`).filter((u) => !missingClipCache.has(u));

  if (candidates.length === 0) return false;

  for (const url of candidates) {
    try {
      const audio = new Audio(url);
      audio.volume = 0.95;
      audio.preload = 'auto';
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('timeout')), 1400);
        audio.oncanplaythrough = () => {
          window.clearTimeout(timer);
          resolve();
        };
        audio.onerror = () => {
          window.clearTimeout(timer);
          reject(new Error('missing'));
        };
        audio.load();
      });
      if (activeAudio) {
        try {
          activeAudio.pause();
        } catch {
          // ignore
        }
      }
      activeAudio = audio;
      resolvedClipCache.set(cacheKey, url);
      await audio.play();
      return true;
    } catch {
      missingClipCache.add(url);
    }
  }
  return false;
}

/**
 * Plays an energetic coach cue with priority/cooldown guard.
 * 1) Custom recorded audio in /public/audio/coach/<lang>/<key>.mp3
 * 2) Browser speechSynthesis (ru/en always, uz if installed)
 * 3) Crisp Web Audio synth cue fallback
 */
export function playCoachCue(
  key: CoachCueKey,
  options?: { cooldownMs?: number; force?: boolean; lang?: Lang }
): void {
  if (!getSoundEnabled() || !getCoachVoiceEnabled()) return;
  if (typeof window === 'undefined') return;

  const now = Date.now();
  const force = Boolean(options?.force);
  const cooldownMs =
    options?.cooldownMs ??
    (key === 'deeper' || key === 'up' || key === 'back_straight' || key === 'show_body' ? 5200 : 1200);
  const prev = lastPlayedAt.get(key) ?? 0;

  if (!force && (now - prev < cooldownMs || now - globalLastSpokenAt < 1100)) return;
  lastPlayedAt.set(key, now);
  globalLastSpokenAt = now;

  const lang: Lang = options?.lang ?? getActiveLang();

  // Attempt recorded custom clip first (all 20 Uzbek studio MP3 clips are bundled!)
  tryPlayCustomClip(key, lang).then((played) => {
    if (played) return;
    const spoke = speakWithBrowser(key, lang);
    if (!spoke) playSynthCue(key);
  });
}

/**
 * Reset cached missing clip flags (useful if user drops in new audio files at runtime).
 */
export function resetCoachClipCache(): void {
  missingClipCache.clear();
  resolvedClipCache.clear();
  audioCache.clear();
}
