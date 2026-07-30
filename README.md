# 天気予報アプリ

[OpenWeatherMap](https://openweathermap.org/api) の無料 API を使って、都市検索または現在地から天気予報を表示する Next.js アプリです。カレンダー（日付ピッカー）で日付を切り替えて、5日間の3時間ごと予報の中から該当日の気温・天気・湿度・降水確率を確認できます。

## 機能

- 都市名検索 または 現在地取得による天気表示
- 気温（最低/最高）・天気・湿度・降水確率の表示
- 日付ピッカーで表示日を切り替え（3時間ごとの詳細も表示）
- API キーはサーバー側 Route Handler 経由でのみ使用し、クライアントに公開しない

## セットアップ

### 1. 依存関係のインストール

```bash
npm install
```

### 2. API キーの設定

[OpenWeatherMap](https://openweathermap.org/api) でアカウントを作成し、API キーを発行してください（発行後、有効化まで最大2時間ほどかかる場合があります）。

`.env.local.example` を `.env.local` にコピーし、取得したキーを設定します。

```bash
cp .env.local.example .env.local
```

```
OPENWEATHER_API_KEY=あなたのAPIキー
```

`.env.local` は `.gitignore` で除外されているため、リポジトリにはコミットされません。

### 3. 開発サーバーの起動

```bash
npm run dev
```

[http://localhost:3000](http://localhost:3000) を開いて確認してください。

## デプロイ (Vercel)

1. [Vercel](https://vercel.com) にログインし、このリポジトリを Import する
2. Environment Variables に `OPENWEATHER_API_KEY` を設定する（Production / Preview / Development すべて）
3. Deploy を実行する

## 使用技術

- Next.js (App Router) / TypeScript / Tailwind CSS
- OpenWeatherMap Geocoding API / 5 Day / 3 Hour Forecast API
