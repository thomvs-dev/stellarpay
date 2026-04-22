# Arcade Credits

Arcade Credits is a Stellar White Belt submission project built as a playful, neon-styled testnet payment console. It connects to the Freighter wallet, funds the connected account with Friendbot, displays the live XLM balance, and sends XLM transactions on Stellar testnet with clear success or failure feedback.

## Features

- Freighter wallet connect and disconnect
- Explicit Stellar `TESTNET` gating
- In-app Friendbot funding flow
- Live XLM balance display for the connected wallet
- XLM transfer form with transaction result feedback
- Transaction hash display after a successful send

## Tech Stack

- React
- Vite
- TypeScript
- `@stellar/freighter-api`
- `stellar-sdk`
- Framer Motion
- Lucide React

## Run Locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Start the development server:

   ```bash
   npm run dev
   ```

3. Open the local URL shown in the terminal.
4. Install the Freighter browser extension if needed.
5. Switch Freighter to Stellar Testnet before connecting.

## Build

```bash
npm run build
```

## How To Use

1. Click `Connect Wallet`.
2. Approve the connection in Freighter.
3. Use `Fund on Testnet` to request testnet XLM from Friendbot.
4. Confirm that the balance is visible in the wallet panel.
5. Enter a Stellar destination address and an amount in XLM.
6. Click `Send XLM` and approve the transaction in Freighter.
7. Review the result panel for success or failure feedback and the transaction hash.

## Submission Checklist Notes

This repo includes the required application logic for:

- wallet setup with Freighter on testnet
- wallet connect and disconnect
- balance fetch and clear UI display
- testnet XLM send flow
- transaction feedback with hash/result state

For final challenge submission, add these screenshots to the repository after running the app with a real Freighter testnet wallet:

- connected wallet state
- balance displayed
- successful testnet transaction
- transaction result shown to the user

## Deployment

This app is ready for frontend-only deployment on Vercel:

1. Push the repo to GitHub.
2. Import the repository into Vercel.
3. Deploy with the default Vite build settings.

No backend or environment variables are required for the current version.
