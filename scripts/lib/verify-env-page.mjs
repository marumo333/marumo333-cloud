/** 検証環境の初期画面。プロダクトの --apply はここへ戻す。 */
export const INITIAL_VERIFY_ENV_HTML = `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <title>検証環境</title>
</head>
<body>
  <main>
    <h1>検証環境</h1>
    <p id="status">未確認</p>
    <button id="confirm" type="button">確認する</button>
    <section>
      <h2>実装の前の選択</h2>
      <p>推奨が付いた選択肢を初期値にしている。別の選択肢も選べる。自由記述に書くと、そちらが選んだ文になる。</p>
      <fieldset>
        <legend>選択肢</legend>
        <label><input type="radio" name="pick" value="既存の実装と依存を見たうえで、この差分だけを実装する" checked> <strong>推奨</strong> 既存の実装と依存を見たうえで、この差分だけを実装する</label>
        <label><input type="radio" name="pick" value="実装を止める"> 実装を止める</label>
      </fieldset>
      <label>自由記述 <textarea id="free" rows="3"></textarea></label>
      <p id="choice-status">未選択</p>
      <button id="choose" type="button">この選択にする</button>
    </section>
  </main>
  <script>
    document.getElementById('confirm').addEventListener('click', () => {
      document.getElementById('status').textContent = '確認できた';
    });
    document.getElementById('choose').addEventListener('click', () => {
      const free = document.getElementById('free').value.trim();
      const picked = document.querySelector('input[name="pick"]:checked');
      const text = free || (picked ? picked.value : '');
      document.getElementById('choice-status').textContent = text ? '選択: ' + text : '未選択';
    });
  </script>
</body>
</html>
`;
