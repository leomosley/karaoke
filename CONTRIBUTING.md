# Contributing

## Setup

You need [Node](https://nodejs.org) 22 or newer.

```sh
npm install
npm run dev
```

The app runs at `http://localhost:3000` and reloads as you change it. Phones only allow the mic over HTTPS, so test with a real phone on a deployed build.

## Checks

```sh
npm run typecheck
npm test
npm run build
```

`npm test` includes the voice buffer running against simulated networks.

If you change anything on the voice path, run `npm run bench` on an idle machine before and after. It needs a Chromium build, so set `CHROME_PATH` to yours. See [docs/latency.md](docs/latency.md) for what the numbers mean.
