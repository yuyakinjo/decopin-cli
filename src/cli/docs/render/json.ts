/**
 * `decopin docs --format json`。サイト生成や検索など、別の道具が読む形。
 *
 * 型は 2 通りで載せる。`type` は help と同じ短い表記 (人が見る列にそのまま
 * 出せる)、`schema` は MCP の `inputSchema` と同じ JSON Schema (ADR 33)。
 * 道具が制約 (min / max / pattern ...) を読みたいとき、表記を解析し直させない。
 *
 * 形が変わったら `version` を上げる。読む側はこれで分岐できる
 */
import { toJsonSchema } from '../../../core/types/json-schema.ts';
import type { JsonSchema } from '../../../core/types/json-schema.ts';
import { typeLabel } from '../../../core/types/type-node.ts';
import type { DocsResult } from '../document.ts';
import { displayName, usageLine, visibleOptions } from './shared.ts';

/** JSON の形の版。項目を足すだけなら上げない。消す・意味を変えるなら上げる */
export const DOCS_JSON_VERSION = 1;

export interface ArgumentJson {
  name: string;
  type: string;
  schema: JsonSchema;
  required: boolean;
  variadic: boolean;
  default?: unknown;
  description?: string;
}

export interface OptionJson {
  name: string;
  alias?: string;
  type: string;
  schema: JsonSchema;
  required: boolean;
  default?: unknown;
  description?: string;
}

export interface ExampleJson {
  command: string;
  description?: string;
  /** 走らせていない (`--no-run`) ときは false で、exitCode と output を持たない */
  ran: boolean;
  exitCode?: number;
  output?: string;
}

export interface CommandJson {
  /** ルート名 (`user/list`)。ルートコマンドは空文字 */
  name: string;
  /** 打つときの名前 (`cli user list`) */
  command: string;
  description?: string;
  usage: string;
  arguments: ArgumentJson[];
  options: OptionJson[];
  examples: ExampleJson[];
}

export interface DocsJson {
  version: typeof DOCS_JSON_VERSION;
  program: string;
  commands: CommandJson[];
}

export function toDocsJson({ program, commands }: DocsResult): DocsJson {
  return {
    version: DOCS_JSON_VERSION,
    program,
    commands: commands.map((doc) => ({
      name: doc.name,
      command: displayName(program, doc.name),
      description: doc.description,
      usage: usageLine(program, doc.name, doc.spec),
      arguments: doc.spec.args.map((arg) => ({
        name: arg.name,
        type: typeLabel(arg.type),
        schema: toJsonSchema(arg.type),
        required: arg.required,
        variadic: arg.variadic,
        default: arg.defaultValue,
        description: arg.description,
      })),
      options: visibleOptions(doc.spec).map((option) => ({
        name: option.name,
        alias: option.alias,
        type: typeLabel(option.type),
        schema: toJsonSchema(option.type),
        required: option.required,
        default: option.defaultValue,
        description: option.description,
      })),
      examples: doc.runs.map((run) =>
        run.skipped
          ? { command: run.command, description: run.description, ran: false }
          : {
              command: run.command,
              description: run.description,
              ran: true,
              exitCode: run.exitCode,
              output: run.output,
            }
      ),
    })),
  };
}

export function renderJson(result: DocsResult): string {
  // undefined の項目は JSON.stringify が落とす。読む側は「無い」で判定できる
  return `${JSON.stringify(toDocsJson(result), null, 2)}\n`;
}
