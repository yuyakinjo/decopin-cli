/**
 * `decopin docs --format html` (src/cli/docs/render/html.ts)。
 *
 * 1 ファイルで完結すること、利用者の文字列がページを書き換えられないこと、
 * 失敗した例と走らせなかった例が成功と同じ見た目にならないことを見る
 */
import { describe, expect, test } from 'bun:test';

import { renderHtml } from '../../../../src/cli/docs/render/html.ts';
import { RESULT } from './fixture.ts';

const html = renderHtml(RESULT);

describe('1 ファイルで完結し、外へ何も読みに行かない', () => {
  test('スクリプトも外部の CSS も持たない', () => {
    expect(html).toStartWith('<!DOCTYPE html>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<link');
    expect(html).not.toContain('http://');
    expect(html).not.toContain('https://');
  });
});

describe('説明と出力は文字として載り、タグにならない', () => {
  test('説明の < > & " を逃がす', () => {
    expect(html).toContain('Greet &lt;someone&gt; &amp; &quot;friends&quot;.');
    expect(html).not.toContain('<someone>');
  });

  test('例の出力のタグと制御文字は、見える文字にする', () => {
    expect(html).toContain('&lt;b&gt;hello&lt;/b&gt;, world');
    expect(html).not.toContain('<b>hello');
    expect(html).not.toContain('\u001b');
  });
});

describe('Markdown 版と同じ中身を、同じリンク先で載せる', () => {
  test('一覧のリンク先と各節の id が一致する', () => {
    expect(html).toContain('<a href="#cli-user-list">');
    expect(html).toContain('<section id="cli-user-list">');
  });

  test('打つ形・型・既定値を載せ、隠したオプションは載せない', () => {
    expect(html).toContain('cli hello [name] [-t, --times &lt;number&gt;]');
    expect(html).toContain('<code>&quot;world&quot;</code>');
    expect(html).not.toContain('secret');
  });
});

describe('失敗した例・走らせなかった例は成功と見分けがつく', () => {
  test('失敗には終了コードと印が付く', () => {
    expect(html).toContain('<div class="example failed">');
    expect(html).toContain('failed (exit 2)');
  });

  test('走らせなかった例は出力の代わりにそう書く', () => {
    expect(html).toContain('<p class="note">not run</p>');
  });
});
