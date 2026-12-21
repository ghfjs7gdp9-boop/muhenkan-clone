'use strict';

const input = document.getElementById('input');
const result = document.getElementById('result');
const status = document.getElementById('status');
const btnConvert = document.getElementById('convert');
const btnPaste = document.getElementById('paste');
const btnCopy = document.getElementById('copy');
const btnClear = document.getElementById('clear');

const isMac = window.api.platform === 'darwin';
document.getElementById('hotkey-hint').textContent =
  isMac ? 'Cmd+Shift+Space で開閉' : 'Ctrl+Shift+Space で開閉';

let lastConvertedFor = null;
let lastResult = '';
let lastUsedApi = true;
// API失敗（ひらがなフォールバック）を警告済みの入力。
// 同じ入力でもう一度実行されたら、ひらがなのまま貼り付ける。
let fallbackAcknowledgedFor = null;

function setStatus(msg, warn = false) {
  status.textContent = msg;
  status.classList.toggle('warn', warn);
}

// 戻り値: { text, usedApi, input }。失敗時は text が ''。
// 失敗しても入力欄の内容は消さない。
async function doConvert() {
  const text = input.value.trim();
  if (!text) {
    result.textContent = '';
    setStatus('ローマ字を入力してください');
    return { text: '', usedApi: true, input: text };
  }
  // API失敗時の結果はキャッシュしない（再実行で変換を再試行できるように）
  if (text === lastConvertedFor && lastResult && lastUsedApi) {
    return { text: lastResult, usedApi: lastUsedApi, input: text };
  }
  btnConvert.disabled = true;
  setStatus('変換中…');
  try {
    const r = await window.api.convert(text);
    lastConvertedFor = text;
    lastResult = r.text;
    lastUsedApi = r.usedApi;
    result.textContent = r.text;
    if (r.usedApi) {
      setStatus('変換しました');
    } else {
      setStatus('変換APIに接続できなかったため、ひらがなのまま表示しています。入力は残っています', true);
    }
    return { text: r.text, usedApi: r.usedApi, input: text };
  } catch (e) {
    // 入力は消さず、エラーを表示して再試行できるようにする
    result.textContent = '';
    setStatus(`変換に失敗しました: ${e.message}。入力は残っています`, true);
    return { text: '', usedApi: false, input: text };
  } finally {
    btnConvert.disabled = false;
  }
}

async function doCopyAndPaste() {
  const r = await doConvert();
  if (!r.text) return;
  // API失敗時は1回目で止めて警告を見せる（貼り付けて窓を隠すと
  // エラーが見えず入力が消えたように見えるため）。
  // 同じ入力でもう一度実行されたら、ひらがなのまま貼り付ける。
  if (window.PasteFlow.shouldBlockPasteForFallback({
    usedApi: r.usedApi,
    text: r.input,
    acknowledgedFor: fallbackAcknowledgedFor,
  })) {
    fallbackAcknowledgedFor = r.input;
    setStatus('変換APIに接続できませんでした。入力は残っています。もう一度Enterで、ひらがなのまま貼り付けます', true);
    input.focus();
    return;
  }
  try {
    const res = await window.api.copyAndPaste(r.text);
    if (!res.pasted) {
      // ウィンドウは隠れているので、次に開いたときに分かるよう状態を残す
      setStatus('コピーしました。自動ペーストはできなかったので、手動で貼り付けてください', true);
    }
  } catch (e) {
    setStatus(`貼り付けに失敗しました: ${e.message}。入力は残っています`, true);
  }
}

btnConvert.addEventListener('click', doConvert);

btnCopy.addEventListener('click', async () => {
  const r = await doConvert();
  if (!r.text) return;
  await window.api.copy(r.text);
  setStatus(r.usedApi ? 'コピーしました' : 'ひらがなのままコピーしました（変換APIに接続できませんでした）', !r.usedApi);
});

btnPaste.addEventListener('click', doCopyAndPaste);

btnClear.addEventListener('click', () => {
  input.value = '';
  result.textContent = '';
  lastConvertedFor = null;
  lastResult = '';
  lastUsedApi = true;
  fallbackAcknowledgedFor = null;
  setStatus('');
  input.focus();
});

input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    doCopyAndPaste();
  } else if (e.key === 'Escape') {
    window.api.hide();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') window.api.hide();
});

window.api.onFocusInput(() => {
  input.focus();
  input.select();
});

window.api.onConvertAndPaste(() => {
  doCopyAndPaste();
});

input.focus();
