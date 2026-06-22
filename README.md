This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Analytics (GA4)

Google Analytics 4 is loaded via `gtag` in `src/app/layout.js`, using the
Measurement ID in `NEXT_PUBLIC_GA_ID`. The `gtag('config', …)` call fires a
**page_view** on load.

One custom event, **`ai_feature_used`**, fires from the client
(`src/components/CommandBar.js`) the moment an AI chat command successfully
performs at least one inventory action. Params are non-personal only:
`actions_count` (number) and `success` (boolean) — never the typed text, snack
names, or any PII.

### Verify it's working

1. Make sure `NEXT_PUBLIC_GA_ID` is set (locally in `.env.local`, or in Vercel
   for the deployed site), then load the app.
2. In Google Analytics, open **Reports → Realtime** (or **Admin → DebugView**).
3. Loading the page should show **1 active user** and a **page_view** event.
4. In the app, send a chat command that changes inventory (e.g. *"add 5 Bamba"*).
   Within a few seconds an **`ai_feature_used`** event appears in Realtime; click
   it to confirm the `actions_count` / `success` params (no personal data).

> Tip: DebugView only shows your own session when debug mode is on. The simplest
> path is Realtime, which shows events from any visitor within ~30 minutes.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
