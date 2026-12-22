// Made-up requests to try. The addresses belong to nobody in particular.
const who = '5afe0000000000000000000000000000000c0de5', you = '0x1111111111111111111111111111111111111111';
const word = (v) => BigInt(v).toString(16).padStart(64, '0');

export const EXAMPLES = [
  ['An unlimited approval', `0x095ea7b3${who.padStart(64, '0')}${'f'.repeat(64)}`],
  ['A token payment', `0xa9059cbb${who.padStart(64, '0')}${word(250000000)}`],
  ['A sneaky NFT listing', JSON.stringify({
    primaryType: 'OrderComponents', domain: { name: 'Seaport', version: '1.6', chainId: 1 },
    message: { offerer: you, offer: [{ itemType: 2, token: '0x2222222222222222222222222222222222222222', identifierOrCriteria: '4821', startAmount: '1', endAmount: '1' }],
      consideration: [{ itemType: 0, token: `0x${'0'.repeat(40)}`, identifierOrCriteria: '0', startAmount: '1', endAmount: '1', recipient: `0x${who}` }] },
  }, null, 2)],
  ['Taking a permission away', `0xa22cb465${who.padStart(64, '0')}${word(0)}`],
  ['Something unknown', `0x3593564c${word(96)}${word(160)}`],
];
