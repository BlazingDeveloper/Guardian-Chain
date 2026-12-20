// Pure helpers for reading calldata and bytecode. No network access.

const MAX_UINT256 = 'f'.repeat(64);
const APPROVE = '095ea7b3';            // approve(address,uint256)
const SET_APPROVAL_FOR_ALL = 'a22cb465'; // setApprovalForAll(address,bool)
const TRANSFER = 'a9059cbb';           // transfer(address,uint256)

const strip = (hex) => String(hex || '').toLowerCase().replace(/^0x/, '');

/** Identify approvals by decoding calldata rather than searching it for "ffff…". */
export function decodeCall(data) {
  const hex = strip(data);
  const selector = hex.slice(0, 8);
  const word = (i) => hex.slice(8 + i * 64, 8 + (i + 1) * 64);
  const hasTwoArgs = hex.length >= 8 + 128;

  if (selector === APPROVE && hasTwoArgs) {
    return { kind: 'approve', spender: `0x${word(0).slice(24)}`, unlimited: word(1) === MAX_UINT256 };
  }
  if (selector === SET_APPROVAL_FOR_ALL && hasTwoArgs) {
    return { kind: 'approveAll', spender: `0x${word(0).slice(24)}`, unlimited: /1$/.test(word(1)) };
  }
  if (selector === TRANSFER && hasTwoArgs) return { kind: 'transfer', spender: null, unlimited: false };
  return { kind: hex ? 'call' : 'send', spender: null, unlimited: false };
}

/**
 * Walk the bytecode one instruction at a time. PUSH operands are data, so they
 * are skipped: otherwise any address containing the byte f4 looks like DELEGATECALL.
 */
export function scanOpcodes(bytecode) {
  const hex = strip(bytecode);
  let delegateCall = 0;
  let selfDestruct = 0;
  // Solidity appends CBOR metadata; its last two bytes hold the length.
  const metadata = parseInt(hex.slice(-4), 16) * 2 + 4;
  const end = metadata > 4 && metadata < hex.length && metadata <= 400 ? hex.length - metadata : hex.length;
  for (let i = 0; i + 1 < end; i += 2) {
    const op = parseInt(hex.slice(i, i + 2), 16);
    if (op >= 0x60 && op <= 0x7f) i += (op - 0x5f) * 2;
    else if (op === 0xf4) delegateCall++;
    else if (op === 0xff) selfDestruct++;
  }
  return { delegateCall, selfDestruct };
}

/** True when the simulation moves the sender's tokens out and returns nothing. */
export function isDrain(changes, from, callKind) {
  if (!from || callKind === 'transfer' || callKind === 'send') return false;
  const me = from.toLowerCase();
  const moves = (changes || []).filter((c) => c.changeType === 'TRANSFER');
  const out = moves.some((c) => c.from?.toLowerCase() === me && BigInt(c.rawAmount || 1) > 0n);
  const back = moves.some((c) => c.to?.toLowerCase() === me);
  return out && !back;
}

/** EIP-7702 lets an ordinary wallet point at code. It is still a wallet, not a contract. */
export function isContractCode(code) {
  const hex = strip(code);
  return hex.length > 0 && !(hex.startsWith('ef0100') && hex.length === 46);
}
