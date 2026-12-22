// Well-known contracts, taken from each project's own published code:
// @uniswap/sdk-core, @uniswap/universal-router-sdk, @uniswap/permit2-sdk, @opensea/seaport-js, @bgd-labs/aave-address-book.
// A name here only means the address matches. It never makes a request less risky.
const CONTRACTS = {
  '0x000000000022D473030F116dDEE9F6B43aC78BA3': 'Permit2, by Uniswap',
  '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D': 'Uniswap v2 router',
  '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45': 'Uniswap v3 router',
  '0x2626664c2603336E57B271c5C0b26F421741e481': 'Uniswap v3 router (Base)',
  '0x3fC91A3afd70395Cd496C647d5a6CC9D4B2b7FAD': 'Uniswap Universal Router',
  '0x66a9893cc07d91d95644aedd05d03f95e1dba8af': 'Uniswap Universal Router',
  '0x6ff5693b99212da76ad316178a184ab56d299b43': 'Uniswap Universal Router (Base)',
  '0x00000000000000ADc04C56Bf30aC9d3c0aAF14dC': 'Seaport, used by OpenSea',
  '0x0000000000000068F116a894984e2DB1123eB395': 'Seaport, used by OpenSea',
  '0x1e0049783f008a0085193e00003d00cd54003c71': 'OpenSea conduit',
  '0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2': 'Aave v3 pool',
  '0xA238Dd80C259a72e81d7e4664a9801593F98d1c5': 'Aave v3 pool (Base)',
};
const COINS = {
  '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48': ['USDC', 6],
  '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913': ['USDC', 6],
  '0xdAC17F958D2ee523a2206206994597C13D831ec7': ['USDT', 6],
  '0x6B175474E89094C44Da98b954EedeAC495271d0F': ['DAI', 18],
  '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599': ['WBTC', 8],
  '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2': ['WETH', 18],
  '0x4200000000000000000000000000000000000006': ['WETH', 18],
};
const lower = (o) => new Map(Object.entries(o).map(([k, v]) => [k.toLowerCase(), v]));
const contracts = lower(CONTRACTS), coins = lower(COINS), NATIVE = new Set([`0x${'0'.repeat(40)}`, `0x${'e'.repeat(40)}`]);

export const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
export const coinOf = (a) => (a && NATIVE.has(a.toLowerCase()) ? ['ETH', 18] : a && coins.get(a.toLowerCase())) || null;
export const nameOf = (a) => (typeof a === 'string' && /^0x[0-9a-f]{40}$/i.test(a) ? contracts.get(a.toLowerCase()) ?? coinOf(a)?.[0] ?? null : null);

/** Scammers make addresses with the same first and last characters as a real one, because that's all most people check */
export function lookalike(a) {
  if (typeof a !== 'string' || !/^0x[0-9a-f]{40}$/i.test(a) || nameOf(a)) return null;
  for (const known of [...contracts.keys(), ...coins.keys()]) if (short(known) === short(a.toLowerCase())) return nameOf(known);
  return null;
}
