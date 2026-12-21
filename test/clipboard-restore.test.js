'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { performCopyAndPaste } = require('../src/clipboard-restore');
const { shouldBlockPasteForFallback } = require('../src/paste-flow');

function fakeClipboard(initial) {
  return {
    value: initial,
    snapshot() { return this.value; },
    writeText(t) { this.value = t; },
    readText() { return this.value; },
    restoreSnapshot(snap) { this.value = snap; },
  };
}

const noSleep = async () => {};

test('自動ペースト成功後に元のクリップボードを復元する', async () => {
  const cb = fakeClipboard('元の内容');
  let pastedValue = null;
  const r = await performCopyAndPaste({
    text: '変換結果',
    snapshot: () => cb.snapshot(),
    writeText: (t) => cb.writeText(t),
    readText: () => cb.readText(),
    restoreSnapshot: (s) => cb.restoreSnapshot(s),
    paste: async () => { pastedValue = cb.readText(); return true; },
    sleep: noSleep,
  });
  assert.equal(pastedValue, '変換結果');
  assert.equal(r.pasted, true);
  assert.equal(r.restored, true);
  assert.equal(cb.value, '元の内容');
});

test('自動ペースト失敗時は復元せず変換結果を残す（手動貼り付け用）', async () => {
  const cb = fakeClipboard('元の内容');
  const r = await performCopyAndPaste({
    text: '変換結果',
    snapshot: () => cb.snapshot(),
    writeText: (t) => cb.writeText(t),
    readText: () => cb.readText(),
    restoreSnapshot: (s) => cb.restoreSnapshot(s),
    paste: async () => false,
    sleep: noSleep,
  });
  assert.equal(r.pasted, false);
  assert.equal(r.restored, false);
  assert.equal(cb.value, '変換結果');
});

test('復元前にユーザーが別のものをコピーしていたら上書きしない', async () => {
  const cb = fakeClipboard('元の内容');
  const r = await performCopyAndPaste({
    text: '変換結果',
    snapshot: () => cb.snapshot(),
    writeText: (t) => cb.writeText(t),
    readText: () => cb.readText(),
    restoreSnapshot: (s) => cb.restoreSnapshot(s),
    paste: async () => { cb.writeText('ユーザーがコピーしたもの'); return true; },
    sleep: noSleep,
  });
  assert.equal(r.restored, false);
  assert.equal(cb.value, 'ユーザーがコピーしたもの');
});

test('復元設定オフなら元の内容に戻さない', async () => {
  const cb = fakeClipboard('元の内容');
  const r = await performCopyAndPaste({
    text: '変換結果',
    snapshot: () => cb.snapshot(),
    writeText: (t) => cb.writeText(t),
    readText: () => cb.readText(),
    restoreSnapshot: (s) => cb.restoreSnapshot(s),
    paste: async () => true,
    sleep: noSleep,
    restore: false,
  });
  assert.equal(r.restored, false);
  assert.equal(cb.value, '変換結果');
});

test('API失敗時は1回目の貼り付けを止め、同じ入力の2回目は通す', () => {
  assert.equal(shouldBlockPasteForFallback({
    usedApi: false, text: 'abc', acknowledgedFor: null,
  }), true);
  assert.equal(shouldBlockPasteForFallback({
    usedApi: false, text: 'abc', acknowledgedFor: 'abc',
  }), false);
  // 入力が変わったら再度止める
  assert.equal(shouldBlockPasteForFallback({
    usedApi: false, text: 'abcd', acknowledgedFor: 'abc',
  }), true);
  // API成功時は止めない
  assert.equal(shouldBlockPasteForFallback({
    usedApi: true, text: 'abc', acknowledgedFor: null,
  }), false);
});
