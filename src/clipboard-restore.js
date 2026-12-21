'use strict';

/**
 * コピー＆自動ペースト後に、元のクリップボード内容を復元する処理。
 * Electron に依存しない純粋モジュール（アダプタを注入してテストできる）。
 *
 * 方針:
 * - 変換結果を書く前に元のクリップボードを退避する。
 * - 自動ペーストが成功した場合だけ、少し待ってから復元する。
 * - 自動ペーストが失敗した場合は復元しない
 *   （変換結果をクリップボードに残し、手動貼り付けできるようにするため）。
 * - 復元直前にクリップボードが変換結果のままでなければ復元しない
 *   （その間にユーザーが別のものをコピーしていたら上書きしない）。
 */
async function performCopyAndPaste(options) {
  const {
    text,
    snapshot,        // () => 退避データ（任意の型）
    writeText,       // (text) => void
    readText,        // () => 現在のクリップボードのテキスト
    restoreSnapshot, // (snapshot) => void
    paste,           // () => Promise<boolean> 自動ペースト試行
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    restore = true,
    pasteDelayMs = 200,   // 元のアプリへフォーカスが戻るまでの待ち
    restoreDelayMs = 300, // ペーストが読み終わるまでの待ち
    beforePaste = null,   // () => void ウィンドウを隠す等
  } = options;

  const saved = restore ? snapshot() : null;
  writeText(text);
  if (beforePaste) beforePaste();
  await sleep(pasteDelayMs);
  const pasted = await paste();

  let restored = false;
  if (pasted && restore) {
    await sleep(restoreDelayMs);
    if (readText() === text) {
      restoreSnapshot(saved);
      restored = true;
    }
  }
  return { copied: true, pasted, restored };
}

module.exports = { performCopyAndPaste };
