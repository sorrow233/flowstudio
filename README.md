# Flow Studio

オフライン優先・クラウド同期対応の軽量ワークスペース（Webアプリ / PWA）です。  
思考やタスクの記録、再利用可能なテンプレート管理、継続状況の集計をひとつの画面に統合しています。

- **Live Demo (日本語・ログイン不要)**: [https://flowstudio.catzz.work/ja](https://flowstudio.catzz.work/ja)
- **Portfolio**: [https://hukang.catzz.work/](https://hukang.catzz.work/)

---

## Screenshots

### インスピレーション（メモ・タスク・振り返り）
![Flow Studio 日本語版インスピレーション画面](docs/images/ja-workspace.png)

### データセンター（文字数・完了率・AI活用バランス）
![Flow Studio 日本語版データセンター画面](docs/images/ja-data.png)

---

## Overview

- **インスピレーション（Inspiration）**: 思いついたメモやタスクを素早く記録し、カテゴリ別に整理・検索できます。
- **ブループリント（Blueprint）**: 調査・開発・執筆で繰り返し使う手順やテンプレートを段階別に管理し、ワンクリックでコピーできます。
- **データセンター（Data Center）**: 文字数やタスク完了率、AI活用比率をブラウザ内で自動集計・可視化します。
- **オフライン優先設計**: IndexedDB と Yjs（CRDT）でローカルに保存し、必要に応じて Firebase で複数端末間を同期できます。

---

## English Summary

Flow Studio is a local-first workspace web app built with React, Vite, Yjs (CRDT), IndexedDB, and optional Firebase cloud sync. It is hosted on Cloudflare Pages as a lightweight PWA and can be tried directly in Japanese without signing in.

## Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS, Framer Motion
- **Local-first & Sync**: Yjs (CRDT), IndexedDB (`y-indexeddb`), Firebase (optional cloud sync)
- **Hosting**: Cloudflare Pages / Functions

## Local Setup

```bash
npm install
npm run dev
npm test
npm run build
```
