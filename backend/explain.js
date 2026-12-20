// Plain-language explanations that work without any AI service.

const HINDI = {
  critical: 'यह लेनदेन खतरनाक है। इसे ब्लॉक करें।',
  high: 'यह लेनदेन खतरनाक लग रहा है। इसे ब्लॉक करना बेहतर है।',
  medium: 'सावधान! आगे बढ़ने से पहले जाँच लें।',
  incomplete: 'पूरी जाँच नहीं हो सकी। सावधानी से आगे बढ़ें।',
  low: 'कोई बड़ा जोखिम नहीं मिला।',
};

const OPENING = {
  critical: 'This transaction is very likely to cost you money.',
  high: 'This transaction shows strong warning signs.',
  medium: 'This transaction has some warning signs.',
  incomplete: 'We could not check this contract properly, so treat it as unknown.',
  low: 'We found no major warning signs.',
};

export const hindiFor = (verdict) => HINDI[verdict];

export function explain({ verdict, flags }) {
  const reasons = flags.length ? ` ${flags.slice(0, 3).join('. ')}.` : '';
  return `${OPENING[verdict]}${reasons}`;
}

export function describeCall(call) {
  switch (call.kind) {
    case 'approve': return call.unlimited
      ? `You are letting ${call.spender} spend all of this token, with no limit.`
      : `You are letting ${call.spender} spend some of this token.`;
    case 'approveAll': return call.unlimited
      ? `You are letting ${call.spender} move every item you own in this collection.`
      : `You are removing ${call.spender}'s access to this collection.`;
    case 'transfer': return 'You are sending tokens to another address.';
    case 'send': return 'You are sending ETH to another address.';
    default: return 'You are calling a function on this contract.';
  }
}
