/**
 * 本文の画像と動画に width / height を付ける処理 (scripts/site-media.ts)。
 *
 * 寸法が無いと読み込み時にレイアウトがずれる (CLS) ので、実際の site/assets の
 * GIF / MP4 がすべて読めること、本文の埋め込みに属性が付くことを確かめる。
 */
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  addMediaSizes,
  gifSize,
  mediaSize,
  mp4Size,
} from '../../scripts/site-media.ts';

const ASSETS = 'site/assets';

describe('mediaSize', () => {
  for (const dir of ['ppr', 'conventions']) {
    for (const name of readdirSync(join(ASSETS, dir))) {
      if (!/\.(gif|mp4)$/.test(name)) continue;
      test(`${dir}/${name} の寸法を読める`, () => {
        const size = mediaSize(name, readFileSync(join(ASSETS, dir, name)));
        expect(size?.width).toBeGreaterThan(0);
        expect(size?.height).toBeGreaterThan(0);
      });
    }
  }

  test('GIF でないバイト列は undefined', () => {
    expect(gifSize(new TextEncoder().encode('not a gif'))).toBeUndefined();
  });

  test('moov の無い MP4 は undefined', () => {
    expect(mp4Size(new Uint8Array(16))).toBeUndefined();
  });
});

describe('addMediaSizes', () => {
  const read = (path: string): Uint8Array => readFileSync(path);

  test('video に width / height を付ける', () => {
    const html = addMediaSizes(
      '<p><video src="/assets/conventions/data.mp4" controls></video></p>',
      ASSETS,
      read
    );
    expect(html).toMatch(
      /<video src="\/assets\/conventions\/data\.mp4" width="\d+" height="\d+" controls>/
    );
  });

  test('既に width のあるタグはそのまま', () => {
    const tag = '<video width="10" src="/assets/conventions/data.mp4">';
    expect(addMediaSizes(tag, ASSETS, read)).toBe(tag);
  });

  test('/assets/ 以外の src は触らない', () => {
    const tag = '<img src="https://example.com/a.gif">';
    expect(addMediaSizes(tag, ASSETS, read)).toBe(tag);
  });

  test('寸法の読めないファイルはエラー', () => {
    expect(() =>
      addMediaSizes('<img src="/assets/x.gif">', ASSETS, () => new Uint8Array())
    ).toThrow('/assets/x.gif');
  });
});
