# Before You Sign

Paste a crypto transaction and read what it would let someone do, in plain English.

**Try it:** https://oma-afox.github.io/arthur-fox-consulting/experiments/before-you-sign/

## How it works

Paste transaction data or a signature request (EIP-712). It never says something is safe. If it cannot read a request in full, it says so. It never connects to a wallet, and a security rule in `index.html` stops the page from sending data anywhere.

It is an experiment, not security advice. It only reads what a request says it does, and a scam contract can use a familiar name for something else.

## Files

Plain HTML, CSS and JavaScript. There is nothing to install or build.

- `read.js`: the reader. It covers token and NFT transfers, approvals, Permit, Permit2, multicall, Seaport listings, and ownership and upgrade calls.
- `read.test.mjs`: tests, including broken and hostile input. Add one with every new function.
- `examples.js`: the examples on the page.

## Run it

```bash
npx serve .
node --test
```

## Publishing

This repo has no website of its own. [arthur-fox-consulting](https://github.com/OMA-AFOX/arthur-fox-consulting) copies the `main` branch into `/experiments/before-you-sign/` when it is deployed, so changes here go live the next time that site is published. Keep links relative.

## Next

This is a first version. Ideas for making it better:

- Swaps and the big routers
- Look up token names (this needs a network, so it changes the privacy promise)
- Independent review before anyone relies on it
