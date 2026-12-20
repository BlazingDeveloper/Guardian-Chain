import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeCall, isContractCode, isDrain, scanOpcodes } from '../evm.js';

const SPENDER = '0x00000000000000000000000000000000deadbeef';
const pad = (hex) => hex.replace('0x', '').padStart(64, '0');
const approve = (amount) => `0x095ea7b3${pad(SPENDER)}${amount}`;

test('reads the spender and spots an unlimited approval', () => {
  assert.deepEqual(decodeCall(approve('f'.repeat(64))), { kind: 'approve', spender: SPENDER, unlimited: true });
});

test('a limited approval is not unlimited', () => {
  assert.equal(decodeCall(approve(pad('64'))).unlimited, false);
});

test('maximum-value bytes in another call are not an approval', () => {
  assert.equal(decodeCall(`0x12345678${'f'.repeat(64)}`).unlimited, false);
});

test('setApprovalForAll(true) is unlimited and false is not', () => {
  assert.equal(decodeCall(`0xa22cb465${pad(SPENDER)}${pad('1')}`).unlimited, true);
  assert.equal(decodeCall(`0xa22cb465${pad(SPENDER)}${pad('0')}`).unlimited, false);
});

test('counts real opcodes', () => {
  assert.deepEqual(scanOpcodes('0xf4ff'), { delegateCall: 1, selfDestruct: 1 });
});

test('ignores the same bytes inside PUSH data', () => {
  assert.deepEqual(scanOpcodes('0x61f4ff00'), { delegateCall: 0, selfDestruct: 0 });
});

test('tokens out with nothing back is a drain, but a swap is not', () => {
  const out = { changeType: 'TRANSFER', from: '0xAA', to: '0xBB', rawAmount: '5' };
  const back = { changeType: 'TRANSFER', from: '0xBB', to: '0xAA', rawAmount: '5' };
  assert.equal(isDrain([out], '0xaa', 'call'), true);
  assert.equal(isDrain([out, back], '0xaa', 'call'), false);
  assert.equal(isDrain([out], '0xaa', 'transfer'), false);
});

test('wallets, including EIP-7702 smart wallets, are not contracts', () => {
  assert.equal(isContractCode('0x'), false);
  assert.equal(isContractCode(`0xef0100${'ff'.repeat(20)}`), false);
  assert.equal(isContractCode('0x6080'), true);
});
