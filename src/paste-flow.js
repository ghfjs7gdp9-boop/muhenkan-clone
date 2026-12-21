'use strict';

/**
 * 変換API失敗（ひらがなフォールバック）時の貼り付け判定。
 * レンダラー（ブラウザ）と Node テストの両方から使える UMD 形式。
 *
 * APIに接続できなかったときは、いきなり貼り付けて窓を隠すと
 * エラー表示が見えず入力が消えたように見えるため、1回目は止めて
 * 警告を表示し、同じ入力でもう一度実行されたらひらがなのまま貼り付ける。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PasteFlow = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  function shouldBlockPasteForFallback(args) {
    var usedApi = args.usedApi;
    var text = args.text;
    var acknowledgedFor = args.acknowledgedFor;
    if (usedApi) return false;
    return acknowledgedFor !== text;
  }
  return { shouldBlockPasteForFallback: shouldBlockPasteForFallback };
});
