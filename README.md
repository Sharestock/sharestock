<p align="center">
  <a href="https://usesharestock.fun"><img src="public/banner.png" alt="Send a stock or a memecoin as a link." width="100%"></a>
</p>

<h1 align="center">Sharestock</h1>

<p align="center">
  <strong>Send a stock or a memecoin as a link.</strong><br>
  They open it and it lands in their wallet. No account. No gas.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-f4f4f0" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/solana-mainnet-f4f4f0" alt="Solana mainnet">
</p>

<p align="center">
  <a href="https://usesharestock.fun">Website</a> ·
  <a href="https://usesharestock.fun/send">Send</a> ·
  <a href="https://usesharestock.fun/volume">Volume</a> ·
  <a href="https://usesharestock.fun/app">Android</a> ·
  <a href="https://usesharestock.fun/docs">Docs</a> ·
  <a href="https://x.com/sharestockfun">X</a>
</p>

<p align="center">
  <strong>$SHARESTOCK</strong> on Solana<br>
  <code>GZwR22zVxC3aVDJ6pUJzzBDZUXxHsQBGQcLbMKRHBU7z</code>
</p>

<img src="public/how.png" alt="Pick what to send, send the link, they claim it." width="100%">

## How it works

1. Pick a stock or a memecoin. You pay in SOL.
2. You get a link back. The secret sits after the `#`, and browsers never send that part to a server.
3. They open the link and claim it into their own wallet. They pay no gas.

If they do not have a wallet yet, the page can make one. The 12 words are shown once. If those words are gone, the wallet is gone.

Anyone who has the link can claim the gift. Treat it like cash.

## What is live

| | |
| --- | --- |
| Send | [usesharestock.fun/send](https://usesharestock.fun/send) |
| Claim without a wallet | The claim page can make one |
| Giveaways | One link, split into equal shares. Each wallet claims one share. What nobody opens comes back to you |
| Private | Keeps a gift off the Volume page. The Solana transaction is still public |
| Volume | [Every public claim](https://usesharestock.fun/volume), who took it, and the transaction |
| Android | [Download the APK](https://usesharestock.fun/app) |

## What it cannot do

- iPhone is not out yet.
- You pay in SOL. Sending a stock you already hold is not live yet.
- A tokenized stock is not the share itself. The issuer can freeze it.
- The automatic checks can miss a bad mint. Look at what you are sending.

## Run it yourself

```bash
git clone https://github.com/Sharestock/sharestock.git
cd sharestock
cp .env.example .env.local
npm install
npm run dev
```

Fill in `.env.local` before you send or claim. `RELAYER_PRIVATE_KEY` pays the network fee when someone claims. `HELIUS_API_KEY` stays on the server. The browser never sees it.

The Android app lives in `mobile/`. It talks to the site, so the same key stays off the phone.

| Folder | What is in it |
| --- | --- |
| `app/` | The website, the claim page and the API |
| `lib/` | Gifts, prices, swaps and the public book |
| `mobile/` | The Android app |
| `public/` | Logos, and the pictures on this page |

## License

[MIT](LICENSE)
