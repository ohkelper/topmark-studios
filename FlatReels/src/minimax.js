// MiniMax voices (optional, needs your own MiniMax API key from platform.minimax.io). One request per line,
// 24 kHz mono PCM back as hex. Characters map to MiniMax's English system voices; "minimaxVoices" in config.json
// can override any of them ({ "narrator": "English_CaptivatingStoryteller" }).
import { QuotaError } from './eleven.js';

const VOICES = {
  narrator: 'English_expressive_narrator', narrator_deep: 'English_ManWithDeepVoice', narrator_uk: 'English_CaptivatingStoryteller', narrator_f: 'English_Graceful_Lady',
  kid: 'English_Strong-WilledBoy', sister: 'English_PlayfulGirl', friend: 'English_DecentYoungMan', teacher: 'English_CalmWoman', mom: 'English_SereneWoman',
  dad: 'English_Trustworth_Man', grandpa: 'English_Deep-VoicedGentleman', grandma: 'English_Wiselady', imam: 'English_Gentle-voiced_man', boss: 'English_Persuasive_Man',
};
const EMO = { happy: 'happy', laugh: 'happy', sad: 'sad', cry: 'sad', angry: 'angry', scared: 'fearful', nervous: 'fearful', shock: 'surprised' };
const QUOTA = [1008, 2053, 2056, 2067], BADKEY = [1004, 2049], BUSY = [1000, 1001, 1002, 1039, 1045, 2045, 2064];

// one line -> Float32Array at 24 kHz
export async function minimaxLine(cfg, who, text, emotion, speed = 1) {
  const body = { model: cfg.minimaxModel || 'speech-2.8-hd', text, stream: false, language_boost: 'English',
    voice_setting: { voice_id: cfg.minimaxVoices?.[who] || VOICES[who] || VOICES.friend, speed: Math.max(0.7, Math.min(1.3, speed)), vol: 1, pitch: 0, ...(EMO[emotion] ? { emotion: EMO[emotion] } : {}) },
    audio_setting: { sample_rate: 24000, format: 'pcm', channel: 1 } };
  for (let attempt = 1; ; attempt++) {
    let j = null, err = '';
    try { const r = await fetch((cfg.minimaxHost || 'https://api.minimax.io') + '/v1/t2a_v2', { method: 'POST', headers: { authorization: `Bearer ${cfg.minimaxKey}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
      if (r.status === 401 || r.status === 403) throw new QuotaError('MiniMax rejected the key'); j = await r.json().catch(() => null); if (!j) err = `HTTP ${r.status}`; }
    catch (e) { if (e instanceof QuotaError) throw e; err = e.message; }
    const code = j?.base_resp?.status_code;
    if (j && code === 0 && j.data?.audio) { const b = Buffer.from(j.data.audio, 'hex'); const n = b.length >> 1, a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = b.readInt16LE(i * 2) / 32768; return a; }
    if (QUOTA.includes(code)) throw new QuotaError('MiniMax credits are used up');
    if (BADKEY.includes(code)) throw new QuotaError('MiniMax rejected the key');
    if (j && code !== undefined && !BUSY.includes(code)) throw new Error(`MiniMax error ${code}: ${j.base_resp.status_msg || ''}`);
    if (attempt >= 5) throw new Error('MiniMax kept failing (' + (err || j?.base_resp?.status_msg || 'busy') + ')');
    await new Promise(res => setTimeout(res, 3000 * attempt)); // busy or rate limited: wait and try again
  }
}
