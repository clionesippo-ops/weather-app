"use client";

import { useEffect, useState } from "react";
import type {
  AiCommentRequest,
  AiCommentResponse,
  ForecastResponse,
} from "@/lib/weather-types";

type Props = {
  /** 表示中の都市名 */
  city: string;
  forecast: ForecastResponse;
};

type State =
  | { status: "loading" }
  | { status: "done"; comment: string }
  | { status: "error"; message: string };

/**
 * 「🤖 AIひとこと」カード。
 * forecast（＝都市）が変わるたびに /api/ai-comment で解説を作り直す。
 * 失敗してもこのカードの中だけでエラーを表示し、アプリの他の部分には影響しない。
 */
export default function AiCommentCard({ city, forecast }: Props) {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setState({ status: "loading" });
      const body: AiCommentRequest = {
        city,
        timezone: forecast.city.timezone,
        // 今日〜明日に絞り込むのはサーバー側（現地時刻で判定）。ここでは先頭16コマ＝約2日分を送る
        entries: forecast.list.slice(0, 16).map((e) => ({
          dt: e.dt,
          temp: e.temp,
          pop: e.pop,
          description: e.description,
        })),
      };
      try {
        const res = await fetch("/api/ai-comment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        const data = (await res.json()) as AiCommentResponse;
        if (!res.ok || "error" in data) {
          throw new Error("error" in data ? data.error : "AI解説の取得に失敗しました。");
        }
        setState({ status: "done", comment: data.comment });
      } catch (e) {
        if (controller.signal.aborted) return;
        setState({
          status: "error",
          message: e instanceof Error ? e.message : "AI解説の取得に失敗しました。",
        });
      }
    }

    load();
    return () => controller.abort();
  }, [city, forecast]);

  return (
    <section
      aria-label="AIひとこと"
      aria-live="polite"
      className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 dark:border-violet-900 dark:bg-violet-950"
    >
      <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">🤖 AIひとこと</p>
      {state.status === "loading" && (
        <p className="mt-1 animate-pulse text-sm text-zinc-500 dark:text-zinc-400">考え中…</p>
      )}
      {state.status === "done" && (
        <p className="mt-1 text-sm leading-relaxed text-zinc-900 dark:text-zinc-50">
          {state.comment}
        </p>
      )}
      {state.status === "error" && (
        <p className="mt-1 text-sm text-red-700 dark:text-red-300">{state.message}</p>
      )}
    </section>
  );
}
