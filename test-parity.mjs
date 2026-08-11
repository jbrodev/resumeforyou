// Parity: a visitor and the owner-with-own-key must get the same treatment.
// Compares the actual request each path puts on the wire — not the source text,
// which differs harmlessly in formatting.
import fs from 'node:fs';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';

const SITE = 'C:/Users/jbroe/OneDrive/Desktop/resume/site/';
let fails = 0;
const check = (name, cond, extra) => {
  console.log((cond ? 'OK  ' : 'FAIL ') + name + (cond ? '' : '  -> ' + extra));
  if (!cond) fails++;
};

const RESUME = 'Jacob D Broerman\njacob@example.com\nEXPERIENCE\n- did the thing';
const JOB = 'Surgical Scheduler. Epic, prior authorizations.';

/* ---------- what the server sends ---------- */
const handler = (await import(pathToFileURL(SITE + 'api/tailor.js').href)).default;
let serverSent = null;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  serverSent = JSON.parse(opts.body);
  return { ok: true, status: 200,
           body: new ReadableStream({ start(c) { c.close(); } }) };
};
process.env.ANTHROPIC_API_KEY = 'sk-ant-server';
await handler(new Request('https://site.test/api/tailor', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-forwarded-for': '1.1.1.1' },
  body: JSON.stringify({ resumeText: RESUME, jobText: JOB, company: 'Acme', role: 'Scheduler' })
}));
globalThis.fetch = realFetch;

/* ---------- what the client sends in own-key mode ---------- */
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
let clientSent = null;
const ctx = {
  document: stub(), window: stub(),
  location: { protocol: 'file:', href: 'file:///x' },
  localStorage: { getItem: () => null, setItem: () => {} },
  setTimeout: fn => { try { fn(); } catch (e) {} }, clearTimeout: () => {},
  setInterval: () => 0, clearInterval: () => {},
  Blob, Response, TextDecoder, TextEncoder, Date, JSON, Math, Object, String, Array,
  Number, RegExp, DataView, Uint8Array, ArrayBuffer, parseInt, parseFloat, isNaN,
  Error, Promise, console, FileReader: stub(), DecompressionStream,
  URL: { createObjectURL: () => '', revokeObjectURL: () => {} },
  fetch: async (url, opts) => {
    clientSent = JSON.parse(opts.body);
    const b = new TextEncoder().encode('event: message_stop\ndata: {}\n\n');
    let pos = 0;
    return { ok: true, status: 200, body: { getReader: () => ({ read: async () => {
      if (pos >= b.length) return { done: true };
      pos = b.length; return { done: false, value: b };
    }})}};
  }
};
ctx.globalThis = ctx;
let src = fs.readFileSync(SITE + 'index.html', 'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
src += '\n;globalThis.__t = { callClaude, LIMITS };';
vm.createContext(ctx);
vm.runInContext(src, ctx);
try {
  await ctx.__t.callClaude({ key: 'sk-ant-own', model: 'claude-opus-5',
    resumeText: RESUME, jobText: JOB, company: 'Acme', role: 'Scheduler' }, () => {});
} catch (e) { /* the stub stream ends early; we only need the request */ }

/* ---------- compare ---------- */
check('both paths actually sent a request', !!serverSent && !!clientSent,
  'server=' + !!serverSent + ' client=' + !!clientSent);

check('identical system prompt', serverSent.system === clientSent.system,
  'lengths ' + serverSent.system.length + ' vs ' + clientSent.system.length);

check('identical output schema',
  JSON.stringify(serverSent.output_config.format.schema) ===
  JSON.stringify(clientSent.output_config.format.schema), 'schemas differ on the wire');

check('identical effort',
  serverSent.output_config.effort === clientSent.output_config.effort,
  serverSent.output_config.effort + ' vs ' + clientSent.output_config.effort);

check('identical max_tokens', serverSent.max_tokens === clientSent.max_tokens,
  serverSent.max_tokens + ' vs ' + clientSent.max_tokens);

check('both stream', serverSent.stream === true && clientSent.stream === true, '');

check('neither sends sampling params',
  !('temperature' in serverSent) && !('temperature' in clientSent) &&
  !('top_p' in serverSent) && !('top_p' in clientSent), '');

check('same user message shape',
  serverSent.messages.length === 1 && clientSent.messages.length === 1 &&
  /<resume>/.test(serverSent.messages[0].content) &&
  /<resume>/.test(clientSent.messages[0].content), '');

check('both fence the posting as untrusted data',
  /<job_posting>/.test(serverSent.messages[0].content) &&
  /<job_posting>/.test(clientSent.messages[0].content), '');

/* the one intended difference */
console.log('\n  intended difference — model: server "' + serverSent.model +
            '", own-key "' + clientSent.model + '"');

/* input caps enforced on both sides */
const L = ctx.__t.LIMITS;
const srv = fs.readFileSync(SITE + 'api/tailor.js', 'utf8');
const n = re => Number((srv.match(re) || [])[1]);
check('resume cap matches', L.resume === n(/MAX_RESUME\s*=\s*(\d+)/),
  L.resume + ' vs ' + n(/MAX_RESUME\s*=\s*(\d+)/));
check('job cap matches', L.job === n(/MAX_JOB\s*=\s*(\d+)/),
  L.job + ' vs ' + n(/MAX_JOB\s*=\s*(\d+)/));
check('token cap matches', L.maxTokens === n(/MAX_TOKENS\s*=\s*(\d+)/),
  L.maxTokens + ' vs ' + n(/MAX_TOKENS\s*=\s*(\d+)/));

console.log('\n' + (fails ? fails + ' FAILURES' : 'all parity checks passed'));
process.exit(fails ? 1 : 0);
