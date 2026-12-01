/**
 * 本文に埋め込む画像と動画 (`<img src="/assets/...gif">`, `<video src="/assets/...mp4">`) に
 * width / height を付ける。
 *
 * 寸法が無いと、ブラウザはファイルのヘッダが届くまで高さを確保できず、
 * 届いた時点で下の本文が押し下げられる (Lighthouse の CLS)。属性があれば
 * CSS の `max-width: 100%; height: auto` のまま縦横比から先に高さが決まる。
 *
 * 寸法は録り直しのたびに変わるので手では書かず、ビルド時にファイルのヘッダから読む。
 * ffprobe などの外部コマンドに頼らないよう、GIF と MP4 のヘッダを直に解く。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface MediaSize {
  width: number;
  height: number;
}

/** GIF の論理画面サイズ (ヘッダ 6〜9 バイト目、リトルエンディアン) */
export function gifSize(bytes: Uint8Array): MediaSize | undefined {
  if (bytes.length < 10) return undefined;
  const signature = new TextDecoder().decode(bytes.subarray(0, 6));
  if (signature !== 'GIF87a' && signature !== 'GIF89a') return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint16(6, true), height: view.getUint16(8, true) };
}

/** [start, end) に並ぶ ISO BMFF のボックスを順に返す */
function* boxes(
  view: DataView,
  start: number,
  end: number
): Generator<{ type: string; body: number; end: number }> {
  let offset = start;
  while (offset + 8 <= end) {
    let size = view.getUint32(offset);
    const type = String.fromCharCode(
      view.getUint8(offset + 4),
      view.getUint8(offset + 5),
      view.getUint8(offset + 6),
      view.getUint8(offset + 7)
    );
    let header = 8;
    if (size === 1) {
      if (offset + 16 > end) return;
      size = Number(view.getBigUint64(offset + 8));
      header = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < header || offset + size > end) return;
    yield { type, body: offset + header, end: offset + size };
    offset += size;
  }
}

/**
 * MP4 の表示サイズ。moov > trak > tkhd の width / height (16.16 固定小数) のうち、
 * 0 でない最初のもの (= 映像トラック) を返す
 */
export function mp4Size(bytes: Uint8Array): MediaSize | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (const moov of boxes(view, 0, view.byteLength)) {
    if (moov.type !== 'moov') continue;
    for (const trak of boxes(view, moov.body, moov.end)) {
      if (trak.type !== 'trak') continue;
      for (const tkhd of boxes(view, trak.body, trak.end)) {
        if (tkhd.type !== 'tkhd') continue;
        // version 0 は時刻と長さが 32bit、1 は 64bit
        const version = view.getUint8(tkhd.body);
        const at = tkhd.body + (version === 1 ? 88 : 76);
        if (at + 8 > tkhd.end) continue;
        const width = Math.round(view.getUint32(at) / 0x10000);
        const height = Math.round(view.getUint32(at + 4) / 0x10000);
        if (width > 0 && height > 0) return { width, height };
      }
    }
  }
  return undefined;
}

/** 拡張子でヘッダの解き方を選ぶ */
export function mediaSize(
  path: string,
  bytes: Uint8Array
): MediaSize | undefined {
  if (/\.gif$/i.test(path)) return gifSize(bytes);
  if (/\.mp4$/i.test(path)) return mp4Size(bytes);
  return undefined;
}

/**
 * 本文 HTML の `<img>` / `<video>` のうち、src が `/assets/` で始まり width の無いものに
 * width / height を付ける。site/assets から読むので rebase で BASE を付ける前に通す。
 * 寸法の読めないファイルはビルドを止める (付け忘れたまま公開しないように)
 */
export function addMediaSizes(
  html: string,
  assetsDir: string,
  read: (path: string) => Uint8Array = (path) => readFileSync(path)
): string {
  return html.replace(
    /<(img|video)\b([^>]*?)\bsrc="\/assets\/([^"]+)"([^>]*)>/g,
    (tag, name: string, before: string, asset: string, after: string) => {
      if (/\bwidth=/.test(before + after)) return tag;
      if (!/\.(gif|mp4)$/i.test(asset)) return tag;
      const size = mediaSize(asset, read(join(assetsDir, asset)));
      if (!size) throw new Error(`could not read the size of /assets/${asset}`);
      return `<${name}${before}src="/assets/${asset}" width="${size.width}" height="${size.height}"${after}>`;
    }
  );
}
