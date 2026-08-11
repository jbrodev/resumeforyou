// The rendered letter must show the name exactly once, however the model signs off.
const fs = require('fs');
const vm = require('vm');
const SITE = 'C:/Users/jbroe/OneDrive/Desktop/resume/site/index.html';

function stub() {
  const f = function () { return stub(); };
  return new Proxy(f, {
    get(t, p) {
      if (p === 'offsetWidth' || p === 'clientWidth') return 816;
      if (p === 'offsetHeight' || p === 'scrollHeight') return 900;
      if (p === 'length') return 0;
      if (p === 'forEach' || p === 'map') return () => [];
      if (p === Symbol.toPrimitive) return () => '';
      if (p === Symbol.iterator) return function* () {};
      if (p === 'then') return undefined;
      return stub();
    },
    set() { return true; }, apply() { return stub(); }, has() { return true; }
  });
}
const ctx = {
  document: stub(), window: stub(), location: { protocol: 'file:' },
  localStorage: { getItem: () => null, setItem: () => {} },
  setTimeout: fn => { try { fn(); } catch (e) {} }, clearTimeout: () => {},
  setInterval: () => 0, clearInterval: () => {},
  Blob, Response, DecompressionStream, TextDecoder, TextEncoder, Date, JSON, Math,
  Object, String, Array, Number, RegExp, DataView, Uint8Array, ArrayBuffer,
  parseInt, parseFloat, isNaN, Error, Promise, console, FileReader: stub(),
  URL: { createObjectURL: () => '', revokeObjectURL: () => {} }
};
ctx.globalThis = ctx;
let src = fs.readFileSync(SITE, 'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
src += '\n;globalThis.__t = { applyResult, renderLetter, blank, setData:(d)=>{data=d;}, getData:()=>data };';
vm.createContext(ctx);
vm.runInContext(src, ctx);
const T = ctx.__t;

let fails = 0;
const check = (name, cond, extra) => {
  console.log((cond ? 'OK  ' : 'FAIL ') + name + (cond ? '' : '  -> ' + extra));
  if (!cond) fails++;
};

const NAME = 'Jacob D Broerman';
const base = {
  name: NAME, contact: 'j@x.com | 727-657-7841', title: 'Scheduler',
  summary: 's', skills: [], experience: [], projects: [], education: [],
  company: 'Acme', letter_recipient: 'Hiring Team\nAcme',
  letter_salutation: 'Dear Hiring Team,',
  letter_body: 'First paragraph.\n\nSecond paragraph.',
  letter_closing: 'Sincerely,', changes: [], gaps: []
};

const countName = html => {
  const re = new RegExp(NAME.replace(/ /g, '\\s'), 'g');
  return (html.match(re) || []).length;
};

// the letter header also carries the name, so a correct render has it exactly twice:
// once at the top, once under the sign-off
const CASES = [
  ['clean output', {}],
  ['name inside letter_closing', { letter_closing: 'Sincerely,\n' + NAME }],
  ['name inside closing, comma style', { letter_closing: 'Sincerely, ' + NAME }],
  ['closing is only the name', { letter_closing: NAME }],
  ['body ends with signature block',
   { letter_body: 'First paragraph.\n\nSecond paragraph.\n\nSincerely,\n' + NAME }],
  ['body ends with just the name',
   { letter_body: 'First paragraph.\n\nSecond paragraph.\n\n' + NAME }],
  ['body ends with "Best regards," only',
   { letter_body: 'First paragraph.\n\nSecond paragraph.\n\nBest regards,' }],
  ['both body and closing sign',
   { letter_body: 'First paragraph.\n\nRegards,\n' + NAME, letter_closing: 'Regards,\n' + NAME }]
];

CASES.forEach(([label, override]) => {
  const d = T.blank();
  d.name = NAME;
  T.setData(d);
  T.applyResult(Object.assign({}, base, override));
  const html = T.renderLetter();
  const n = countName(html);
  check(label + ' -> name appears twice (header + signature)', n === 2, n + ' occurrences');
});

// the body must not lose real content
const d = T.blank(); d.name = NAME; T.setData(d);
T.applyResult(Object.assign({}, base,
  { letter_body: 'First paragraph.\n\nI did my best work there.\n\nSincerely,\n' + NAME }));
const html = T.renderLetter();
check('a paragraph ending in "best" is not clipped',
  /I did my best work there\./.test(html), 'body was over-trimmed');
check('signature still rendered once after trimming',
  /class="sig">Sincerely,<br>/.test(html), html.slice(-160));

console.log('\n' + (fails ? fails + ' FAILURES' : 'all signature checks passed'));
process.exit(fails ? 1 : 0);
