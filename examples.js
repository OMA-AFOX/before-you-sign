// Made-up requests to try. The unnamed addresses belong to nobody in particular.
const who = '5afe0000000000000000000000000000000c0de5', you = '0x1111111111111111111111111111111111111111';
const word = (v) => BigInt(v).toString(16).padStart(64, '0'), pad = (a) => a.replace(/^0x/, '').padStart(64, '0');
const USDC = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', WETH = '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2';
const json = (v) => JSON.stringify(v, null, 2), tx = (to, data) => json({ to, data });

export const EXAMPLES = [
  ['An unlimited approval', tx(USDC, `0x095ea7b3${pad(who)}${'f'.repeat(64)}`)],
  ['An ordinary swap', `0x38ed1739${word(500000000)}${word(150000000000000000n)}${word(160)}${pad(you)}${word(1900000000)}${word(2)}${pad(USDC)}${pad(WETH)}`],
  ['A sneaky NFT listing', json({
    primaryType: 'OrderComponents', domain: { name: 'Seaport', version: '1.6', chainId: 1 },
    message: { offerer: you, offer: [{ itemType: 2, token: '0x2222222222222222222222222222222222222222', identifierOrCriteria: '4821', startAmount: '1', endAmount: '1' }],
      consideration: [{ itemType: 0, token: `0x${'0'.repeat(40)}`, identifierOrCriteria: '0', startAmount: '1', endAmount: '1', recipient: `0x${who}` }] },
  })],
  ['A lookalike address', tx(USDC, `0x095ea7b3${pad('0x7a250d00c1a551f1ed00000000000000000f488d')}${word(250000000)}`)],
  ['A shared wallet takeover', json({ primaryType: 'SafeTx', domain: { chainId: 1, verifyingContract: '0x3333333333333333333333333333333333333333' },
    message: { to: `0x${who}`, value: '0', data: `0xa9059cbb${pad(you)}${word(0)}`, operation: 1, nonce: '71' } })],
  ['Taking a permission away', `0xa22cb465${pad(who)}${word(0)}`],
  ['Something unknown', `0x9f2c1a77${word(96)}${word(160)}`],
];
