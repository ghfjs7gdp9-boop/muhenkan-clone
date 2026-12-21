'use strict';

/**
 * ローマ字 -> ひらがな -> (Google CGI API) -> 日本語 の変換モジュール。
 * Electron に依存しない純粋モジュール。Node のテストからそのまま使える。
 */

// 3文字・2文字のローマ字 -> かな。ヘボン式と訓令式の両方を受ける。
const TABLE = {
  // 拗音 (3文字)
  kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ',
  sha: 'しゃ', shu: 'しゅ', sho: 'しょ', sya: 'しゃ', syu: 'しゅ', syo: 'しょ',
  cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ', tya: 'ちゃ', tyu: 'ちゅ', tyo: 'ちょ',
  cya: 'ちゃ', cyu: 'ちゅ', cyo: 'ちょ',
  nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ',
  hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ',
  mya: 'みゃ', myu: 'みゅ', myo: 'みょ',
  rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ',
  gya: 'ぎゃ', gyu: 'ぎゅ', gyo: 'ぎょ',
  ja: 'じゃ', ju: 'じゅ', jo: 'じょ',
  jya: 'じゃ', jyu: 'じゅ', jyo: 'じょ',
  zya: 'じゃ', zyu: 'じゅ', zyo: 'じょ',
  dya: 'ぢゃ', dyu: 'ぢゅ', dyo: 'ぢょ',
  bya: 'びゃ', byu: 'びゅ', byo: 'びょ',
  pya: 'ぴゃ', pyu: 'ぴゅ', pyo: 'ぴょ',
  // 外来音
  fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ',
  wi: 'うぃ', we: 'うぇ', wo: 'を',
  va: 'ゔぁ', vi: 'ゔぃ', vu: 'ゔ', ve: 'ゔぇ', vo: 'ゔぉ',
  tsa: 'つぁ', tsi: 'つぃ', tse: 'つぇ', tso: 'つぉ',
  thi: 'てぃ', dhi: 'でぃ', thu: 'てゅ', dhu: 'でゅ',
  she: 'しぇ', che: 'ちぇ', je: 'じぇ',
  // 2文字
  ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ',
  sa: 'さ', si: 'し', shi: 'し', su: 'す', se: 'せ', so: 'そ',
  ta: 'た', ti: 'ち', chi: 'ち', tu: 'つ', tsu: 'つ', te: 'て', to: 'と',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の',
  ha: 'は', hi: 'ひ', hu: 'ふ', fu: 'ふ', he: 'へ', ho: 'ほ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も',
  ya: 'や', yi: 'い', yu: 'ゆ', ye: 'いぇ', yo: 'よ',
  ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ',
  wa: 'わ', we2: 'ゑ',
  ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
  za: 'ざ', zi: 'じ', ji: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
  da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ',
  pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
  // 小さい文字 (x / l 接頭辞)
  xa: 'ぁ', xi: 'ぃ', xu: 'ぅ', xe: 'ぇ', xo: 'ぉ',
  la: 'ぁ', li: 'ぃ', lu: 'ぅ', le: 'ぇ', lo: 'ぉ',
  xya: 'ゃ', xyu: 'ゅ', xyo: 'ょ',
  lya: 'ゃ', lyu: 'ゅ', lyo: 'ょ',
  xtu: 'っ', xtsu: 'っ', ltu: 'っ', ltsu: 'っ',
  xwa: 'ゎ', lwa: 'ゎ',
  // 母音
  a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お',
};

// 文章に混ざりやすい英単語。ローマ字として読まず、そのまま保持する。
// 長いものから先に照合する。
const ENGLISH_WORDS = [
  'chatgpt', 'instagram', 'youtube', 'windows', 'iphone', 'google',
  'twitter', 'tiktok', 'amazon', 'zoom', 'line', 'mail', 'email',
  'ipad', 'excel', 'word', 'pdf', 'url', 'wifi', 'ai', 'pc', 'mac',
  'ios', 'app', 'web', 'sns', 'ok', 'ng', 'hello', 'thanks', 'please',
].sort((x, y) => y.length - x.length);

const PUNCT = { '.': '。', ',': '、', '?': '？', '!': '！', ':': '：', ';': '；' };

function isVowel(c) { return 'aiueo'.includes(c); }

/**
 * 英単語として保持する部分を切り分ける。
 * 戻り値: [{ type: 'romaji'|'english', text }]
 */
function splitEnglish(input) {
  const lower = input.toLowerCase();
  const parts = [];
  let buf = '';
  let i = 0;
  while (i < input.length) {
    const word = ENGLISH_WORDS.find((w) => lower.startsWith(w, i));
    // 英単語の直前が英字だと日本語ローマ字の一部である可能性が高いので、
    // 文頭か、直前が英字でない場合、または直後が助詞らしい並びの場合だけ切り分ける。
    if (word) {
      const before = i === 0 ? '' : lower[i - 1];
      const after = lower[i + word.length] || '';
      const beforeIsLetter = /[a-z]/.test(before);
      // 例: zoomno... / ...gptni... のように助詞が続く形は切り分ける
      const afterLooksParticle = /^(no|ni|wo|ha|ga|de|to|mo|he|kara|made|yori|koso)/.test(lower.slice(i + word.length));
      // 直前が英字の場合は、直後に助詞が続く形 (zoomno..., gptni...) だけ切り分ける。
      // kudasai の中の ai のような誤認を防ぐため。
      if (!beforeIsLetter || afterLooksParticle) {
        if (buf) { parts.push({ type: 'romaji', text: buf }); buf = ''; }
        parts.push({ type: 'english', text: input.slice(i, i + word.length) });
        i += word.length;
        continue;
      }
    }
    buf += input[i];
    i += 1;
  }
  if (buf) parts.push({ type: 'romaji', text: buf });
  return parts;
}

/**
 * ローマ字文字列をひらがなに変換する。
 * 変換できない英字の並びはそのまま残す（英単語として扱う）。
 */
function romajiToKana(input) {
  const s = String(input).toLowerCase();
  let out = '';
  let i = 0;
  while (i < s.length) {
    const c = s[i];

    // 数字・空白・改行はそのまま
    if (/[0-9\s]/.test(c)) { out += c; i += 1; continue; }
    // 長音
    if (c === '-' || c === 'ー') { out += 'ー'; i += 1; continue; }
    // 句読点 (小数点 1.5 のような数字間の . は保持)
    if (PUNCT[c]) {
      if (c === '.' && /[0-9]/.test(s[i - 1] || '') && /[0-9]/.test(s[i + 1] || '')) {
        out += '.';
      } else if (c === ':' && /[0-9]/.test(s[i - 1] || '') && /[0-9]/.test(s[i + 1] || '')) {
        out += ':';
      } else {
        out += PUNCT[c];
      }
      i += 1; continue;
    }
    if (!/[a-z']/.test(c)) { out += c; i += 1; continue; }

    // ん の処理
    if (c === 'n') {
      const next = s[i + 1] || '';
      if (next === "'") { out += 'ん'; i += 2; continue; }
      if (next === 'n') {
        // nn: 後ろに母音/y が続けば ん + n行、そうでなければ ん 1つ
        const after = s[i + 2] || '';
        if (isVowel(after) || after === 'y') { out += 'ん'; i += 1; continue; }
        out += 'ん'; i += 2; continue;
      }
      if (next === '' || (!isVowel(next) && next !== 'y')) {
        out += 'ん'; i += 1; continue;
      }
      // n + 母音/y は通常の な行 として下で処理
    }
    // m が b/p/m の前なら ん (shimbun, gumbai など)
    if (c === 'm' && 'bpm'.includes(s[i + 1] || '')) { out += 'ん'; i += 1; continue; }

    // 促音: 同じ子音が続く (n 以外)。tch も っ+ち
    if (c === 't' && s.startsWith('tch', i)) { out += 'っ'; i += 1; continue; }
    if (!isVowel(c) && c !== 'n' && s[i + 1] === c) { out += 'っ'; i += 1; continue; }

    // 最長一致 (4文字 -> 1文字)
    let matched = false;
    for (let len = 4; len >= 1; len -= 1) {
      const key = s.slice(i, i + len);
      if (TABLE[key]) { out += TABLE[key]; i += len; matched = true; break; }
    }
    if (matched) continue;

    // 変換できない英字はそのまま残す
    out += c;
    i += 1;
  }
  return out;
}

/**
 * 入力全体を、英単語を保持しつつひらがな化する。
 * 戻り値: [{ type: 'kana'|'english', text }]
 */
function toKanaParts(input) {
  return splitEnglish(String(input)).map((p) => (
    p.type === 'english'
      ? { type: 'english', text: p.text }
      : { type: 'kana', text: romajiToKana(p.text) }
  ));
}

function toKana(input) {
  return toKanaParts(input).map((p) => p.text).join('');
}

const GOOGLE_CGI_URL = 'https://www.google.com/transliterate?langpair=ja-Hira%7Cja&text=';

/**
 * Google CGI API for Japanese Input でひらがなを文節変換し、第一候補を結合する。
 * fetchFn は差し替え可能（テスト用モック）。失敗したら例外を投げる。
 */
async function googleConvert(kana, fetchFn) {
  const doFetch = fetchFn || globalThis.fetch;
  if (!doFetch) throw new Error('fetch が使えません');
  const res = await doFetch(GOOGLE_CGI_URL + encodeURIComponent(kana));
  if (!res || !res.ok) throw new Error(`Google CGI API error: ${res ? res.status : 'no response'}`);
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error('Google CGI API の応答形式が不正です');
  const joined = data.map((segment) => {
    const candidates = segment && segment[1];
    if (Array.isArray(candidates) && candidates.length > 0) return candidates[0];
    return (segment && segment[0]) || '';
  }).join('');
  // API は数字を全角で返すことがあるので半角に寄せる
  return joined.replace(/[０-９Ａ-Ｚａ-ｚ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
}

/** 長いひらがなを、読点や文字数で分割する（GET の長さ対策）。 */
function chunkKana(kana, maxLen = 120) {
  if (kana.length <= maxLen) return [kana];
  const chunks = [];
  let rest = kana;
  while (rest.length > maxLen) {
    let cut = rest.lastIndexOf('、', maxLen);
    if (cut < maxLen * 0.4) cut = maxLen;
    else cut += 1;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest) chunks.push(rest);
  return chunks;
}

/**
 * ひらがな1文を変換する。API 失敗時はひらがなのまま返す。
 * 戻り値: { text, usedApi }
 */
async function convertKanaSentence(kana, fetchFn) {
  // ひらがなが含まれていなければ API に送る意味がない
  if (!/[ぁ-んァ-ヶー]/.test(kana)) return { text: kana, usedApi: false };
  try {
    const pieces = [];
    for (const chunk of chunkKana(kana)) {
      // eslint-disable-next-line no-await-in-loop
      pieces.push(await googleConvert(chunk, fetchFn));
    }
    return { text: pieces.join(''), usedApi: true };
  } catch (e) {
    return { text: kana, usedApi: false };
  }
}

/**
 * ローマ字の文章全体を日本語に変換する。
 * 文（。？！改行）ごとに分割し、英単語は保持する。
 * 戻り値: { text, kana, usedApi }
 *   usedApi が false の文が1つでもあれば全体も false（フォールバック発生の目印）。
 */
async function convertText(input, options = {}) {
  const fetchFn = options.fetchFn;
  const parts = toKanaParts(input);
  const kanaAll = parts.map((p) => p.text).join('');
  let allUsedApi = true;
  const out = [];

  for (const part of parts) {
    if (part.type === 'english') { out.push(part.text); continue; }
    // 文ごとに分割。区切り記号は変換せず後ろに付ける。
    const sentences = part.text.split(/(?<=[。？！\n])/);
    for (const sentence of sentences) {
      if (!sentence) continue;
      const m = sentence.match(/^(.*?)([。？！\n]*)$/s);
      const body = m[1];
      const tail = m[2];
      if (!body) { out.push(tail); continue; }
      // eslint-disable-next-line no-await-in-loop
      const r = await convertKanaSentence(body, fetchFn);
      if (!r.usedApi && /[ぁ-んァ-ヶー]/.test(body)) allUsedApi = false;
      out.push(r.text + tail);
    }
  }
  return { text: out.join(''), kana: kanaAll, usedApi: allUsedApi };
}

module.exports = {
  romajiToKana,
  toKana,
  toKanaParts,
  splitEnglish,
  googleConvert,
  chunkKana,
  convertText,
  GOOGLE_CGI_URL,
};
