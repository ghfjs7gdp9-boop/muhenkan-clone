'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { romajiToKana, toKana, convertText, chunkKana } = require('../src/convert');

// Google CGI API のモック。かな文字列を受け取り、文節配列を返す。
function mockFetch(map) {
  return async (url) => {
    const text = decodeURIComponent(url.split('text=')[1]);
    const segments = map[text];
    if (!segments) throw new Error(`mock に無い入力: ${text}`);
    return { ok: true, status: 200, json: async () => segments };
  };
}

test('ローマ字 -> ひらがな: 基本', () => {
  assert.equal(romajiToKana('asitanokaigiha10jikarakaisidesu.'), 'あしたのかいぎは10じからかいしです。');
  assert.equal(romajiToKana('kisyanokisyagakisyadekisyasita.'), 'きしゃのきしゃがきしゃできしゃした。');
});

test('ローマ字 -> ひらがな: 促音・ん・拗音・長音', () => {
  assert.equal(romajiToKana('gakkou'), 'がっこう');
  assert.equal(romajiToKana('shimbun'), 'しんぶん');
  assert.equal(romajiToKana('kanji'), 'かんじ');
  assert.equal(romajiToKana('konnichiha'), 'こんにちは');
  assert.equal(romajiToKana('insuto-ru'), 'いんすとーる');
  assert.equal(romajiToKana('chotto'), 'ちょっと');
  assert.equal(romajiToKana('jitensya'), 'じてんしゃ');
});

test('ローマ字 -> ひらがな: 訓令式とヘボン式の揺れ', () => {
  assert.equal(romajiToKana('sushi'), romajiToKana('susi'));
  assert.equal(romajiToKana('tsuki'), romajiToKana('tuki'));
  assert.equal(romajiToKana('fuji'), romajiToKana('huzi'));
  assert.equal(romajiToKana('chikatetsu'), romajiToKana('tikatetu'));
});

test('ローマ字 -> ひらがな: 句読点・数字・時刻', () => {
  assert.equal(
    romajiToKana('kaigiha10:30kara,1.5jikandesu!'),
    'かいぎは10:30から、1.5じかんです！',
  );
});

test('英単語混じりは保持する', () => {
  assert.equal(
    toKana('zoomnoinsuto-ruhouhouwotyattogptnikiitemimasu.'),
    'zoomのいんすとーるほうほうをちゃっとgptにきいてみます。',
  );
  // kudasai の中の ai を英単語と誤認しない
  assert.equal(toKana('chotto matte kudasai.'), 'ちょっと まって ください。');
});

test('convertText: モックAPIで文節の第一候補を結合する', async () => {
  const fetchFn = mockFetch({
    'あしたのかいぎは10じからかいしです': [
      ['あしたの', ['明日の', 'あしたの']],
      ['かいぎは', ['会議は', 'かいぎは']],
      ['10じから', ['１０時から', '10時から']],
      ['かいしです', ['開始です', 'かいしです']],
    ],
  });
  const r = await convertText('asitanokaigiha10jikarakaisidesu.', { fetchFn });
  assert.equal(r.text, '明日の会議は10時から開始です。');
  assert.equal(r.usedApi, true);
});

test('convertText: 文ごとに分割して変換する', async () => {
  const fetchFn = mockFetch({
    'おせわになっております': [['おせわに', ['お世話に']], ['なっております', ['なっております']]],
    'らいしゅうのすいようびまでにおくりいただくことはかのうでしょうか': [
      ['らいしゅうの', ['来週の']],
      ['すいようびまでに', ['水曜日までに']],
      ['おくりいただくことは', ['お送りいただくことは']],
      ['かのうでしょうか', ['可能でしょうか']],
    ],
  });
  const r = await convertText(
    'osewaninatteorimasu.raisyuunosuiyoubimadeniokuriitadakukotohakanoudesyouka.',
    { fetchFn },
  );
  assert.equal(r.text, 'お世話になっております。来週の水曜日までにお送りいただくことは可能でしょうか。');
});

test('convertText: API失敗時はひらがなのまま返す', async () => {
  const fetchFn = async () => { throw new Error('network down'); };
  const r = await convertText('asitanokaigiha10jikarakaisidesu.', { fetchFn });
  assert.equal(r.text, 'あしたのかいぎは10じからかいしです。');
  assert.equal(r.usedApi, false);
});

test('convertText: 英単語部分はAPIに送らず保持する', async () => {
  const seen = [];
  const fetchFn = async (url) => {
    const text = decodeURIComponent(url.split('text=')[1]);
    seen.push(text);
    const map = {
      'のいんすとーるほうほうをちゃっとgptにきいてみます': [
        ['の', ['の']],
        ['いんすとーる', ['インストール']],
        ['ほうほうを', ['方法を']],
        ['ちゃっと', ['チャット']],
        ['gptに', ['gptに']],
        ['きいてみます', ['聞いてみます']],
      ],
    };
    if (!map[text]) throw new Error(`mock に無い入力: ${text}`);
    return { ok: true, status: 200, json: async () => map[text] };
  };
  const r = await convertText('zoomnoinsuto-ruhouhouwotyattogptnikiitemimasu.', { fetchFn });
  assert.equal(r.text, 'zoomのインストール方法をチャットgptに聞いてみます。');
  assert.ok(!seen.some((t) => t.includes('zoom')));
});

test('chunkKana: 長い文を分割する', () => {
  const long = 'あ'.repeat(50) + '、' + 'い'.repeat(200);
  const chunks = chunkKana(long, 120);
  assert.ok(chunks.length >= 2);
  assert.equal(chunks.join(''), long);
  assert.ok(chunks.every((c) => c.length <= 121));
});
