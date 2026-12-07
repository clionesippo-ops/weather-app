import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import type { AiCommentEntry, AiCommentRequest } from "@/lib/weather-types";

const MODEL = "claude-haiku-5-5";
/** 3時間ごと × 今日〜明日 は最大16コマ。余計なデータを送り込まれないよう上限を設ける */
const MAX_ENTRIES = 40;

const SYSTEM_PROMPT = `あなたは天気予報アプリの「ひとこと解説」担当です。
渡された今日と明日の3時間ごとの予報をもとに、利用者に向けた短い解説を書いてください。

- 日本語で2〜3文、全体で100文字程度
- 親しみやすい話し言葉（です・ます調）
- 「午前中」「午後から」「夕方」「夜」など、時間帯に具体的に触れる
- 雨・気温の変化など、生活で気をつけるべき点を優先する（例: 明日は午後から雨。お迎えの時間は傘が必須です）
- データにないことは書かない。前置き・見出し・箇条書き・絵文字は使わない`;

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

/** UNIX秒 + 時差 → その都市の現地日時（UTCのDateとして扱う） */
function toLocal(unixSec: number, timezone: number) {
  return new Date((unixSec + timezone) * 1000);
}

function localDateKey(d: Date) {
  return d.toISOString().slice(0, 10);
}

function isValidEntry(e: unknown): e is AiCommentEntry {
  if (typeof e !== "object" || e === null) return false;
  const x = e as Record<string, unknown>;
  return (
    typeof x.dt === "number" &&
    typeof x.temp === "number" &&
    typeof x.pop === "number" &&
    typeof x.description === "string"
  );
}

/** 予報データを、モデルに渡すテキスト（現地時刻）に整形する。今日と明日の分だけ */
function buildForecastText(body: AiCommentRequest) {
  const now = toLocal(Math.floor(Date.now() / 1000), body.timezone);
  const today = localDateKey(now);
  const tomorrow = localDateKey(new Date(now.getTime() + 24 * 60 * 60 * 1000));

  const lines: string[] = [];
  for (const e of body.entries) {
    const local = toLocal(e.dt, body.timezone);
    const key = localDateKey(local);
    if (key !== today && key !== tomorrow) continue;
    const dayLabel = key === today ? "今日" : "明日";
    const date = `${local.getUTCMonth() + 1}/${local.getUTCDate()}(${WEEKDAYS[local.getUTCDay()]})`;
    lines.push(
      `${dayLabel} ${date} ${local.getUTCHours()}時: ${e.description.slice(0, 30)}, ` +
        `${Math.round(e.temp)}℃, 降水確率${Math.round(e.pop * 100)}%`
    );
  }
  return lines;
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "サーバーに ANTHROPIC_API_KEY が設定されていません。" },
      { status: 500 }
    );
  }

  let body: AiCommentRequest;
  try {
    const raw = (await request.json()) as Partial<AiCommentRequest>;
    if (
      typeof raw.city !== "string" ||
      typeof raw.timezone !== "number" ||
      !Array.isArray(raw.entries) ||
      raw.entries.length > MAX_ENTRIES ||
      !raw.entries.every(isValidEntry)
    ) {
      throw new Error("invalid");
    }
    body = { city: raw.city.slice(0, 100), timezone: raw.timezone, entries: raw.entries };
  } catch {
    return NextResponse.json({ error: "リクエストの形式が正しくありません。" }, { status: 400 });
  }

  const lines = buildForecastText(body);
  if (lines.length === 0) {
    return NextResponse.json({ error: "今日〜明日の予報データがありません。" }, { status: 400 });
  }

  const client = new Anthropic({ apiKey });

  try {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 2000,
      // 短い要約なので思考は浅めで十分（応答も速くなる）
      output_config: { effort: "low" },
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `都市: ${body.city}\n\n<forecast>\n${lines.join("\n")}\n</forecast>`,
        },
      ],
    });

    if (response.stop_reason === "refusal") {
      return NextResponse.json({ error: "解説を生成できませんでした。" }, { status: 502 });
    }

    const comment = response.content
      .flatMap((b) => (b.type === "text" ? [b.text] : []))
      .join("")
      .trim();

    if (!comment) {
      return NextResponse.json({ error: "解説を生成できませんでした。" }, { status: 502 });
    }

    return NextResponse.json({ comment });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      return NextResponse.json(
        { error: "Anthropic APIキーが無効です。.env.local の ANTHROPIC_API_KEY を確認してください。" },
        { status: 401 }
      );
    }
    if (error instanceof Anthropic.RateLimitError) {
      return NextResponse.json(
        { error: "AIが混み合っています。少し時間をおいて再度お試しください。" },
        { status: 429 }
      );
    }
    if (error instanceof Anthropic.APIError) {
      console.error("Anthropic API error", error.status, error.message);
      return NextResponse.json({ error: "AI解説の取得に失敗しました。" }, { status: 502 });
    }
    console.error("AI comment error", error);
    return NextResponse.json({ error: "AI解説の取得に失敗しました。" }, { status: 500 });
  }
}
