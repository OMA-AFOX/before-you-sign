# Before You Sign

Paste a crypto transaction and see what it would let someone do, in plain English.

**Try it:** https://oma-afox.github.io/arthur-fox-consulting/experiments/before-you-sign/

## How it works

Paste transaction data or a signature request (EIP-712). You get a picture of what passes between you and them, an explanation, and the raw data marked up with how it was read. It never says something is safe. If it cannot read a request in full, it says so. It never connects to a wallet, and a security rule in `index.html` stops the page from sending data anywhere.

It is an experiment, not security advice. It only reads what a request says it does, and a scam contract can use a familiar name for something else.

## Files

HTML, CSS and JavaScript. There is nothing to install or build.

- `read.js`: the reader. It covers transfers, approvals, Permit, Permit2, swaps (Uniswap v2, v3 and the Universal Router), vaults, Aave, Seaport listings, Safe shared wallets, and ownership and upgrade calls.
- `names.js`: well-known addresses, copied from each project’s own published packages. A known name never lowers the risk, and an address that starts and ends like a known one is called out.
- `read.test.mjs`: tests, including broken and hostile input. Add one with every new function.
- `picture.js`: the picture, and the pattern made from each address.
- `examples.js`: the examples on the page.

## Run it

```bash
npx serve .
node --test
```

## Publishing

This repo has no website of its own. [arthur-fox-consulting](https://github.com/OMA-AFOX/arthur-fox-consulting) copies the `main` branch into `/experiments/before-you-sign/` when it is deployed, so changes here go live the next time that site is published. Keep links relative.

## Next

Ideas for making it better:

- An independent security review before anyone relies on it
- Uniswap v4 steps, which it says it cannot read yet
- Other signature types, such as CoW Swap and 1inch orders
