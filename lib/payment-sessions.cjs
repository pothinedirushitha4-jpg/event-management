const { randomBytes } = require('node:crypto');

const SESSION_TTL_SECONDS = 15 * 60;
const SESSION_KEY_PREFIX = 'neonverse:payment-session:';
const text = (value, maxLength) => (
  typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
);

function normalizePaymentDetails(value) {
  const details = {
    checkoutId: text(value.checkoutId, 100),
    eventName: text(value.eventName, 120),
    eventDate: text(value.eventDate, 10),
    eventTime: text(value.eventTime, 20),
    venue: text(value.venue, 120),
    city: text(value.city, 80),
    ticketType: text(value.ticketType, 80),
    quantity: value.quantity,
    amountPaise: value.amountPaise
  };
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(details.checkoutId)
      || !details.eventName
      || !/^\d{4}-\d{2}-\d{2}$/.test(details.eventDate)
      || !details.eventTime
      || !details.venue
      || !details.city
      || !details.ticketType
      || !Number.isInteger(details.quantity)
      || details.quantity < 1
      || details.quantity > 20
      || !Number.isSafeInteger(details.amountPaise)
      || details.amountPaise < 1
      || details.amountPaise > 1_000_000_000) {
    return null;
  }
  return details;
}

function redisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token || !url.startsWith('https://')) {
    throw new Error('Set Upstash REST credentials or the Vercel KV_REST_API_URL/KV_REST_API_TOKEN variables.');
  }
  return { url, token };
}

async function redisCommand(command) {
  const { url, token } = redisConfig();
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(command),
    cache: 'no-store'
  });
  const result = await response.json();
  if (!response.ok || result.error) {
    throw new Error(result.error || `Redis request failed with status ${response.status}.`);
  }
  return result.result;
}

function keyFor(token) {
  return `${SESSION_KEY_PREFIX}${token}`;
}

async function createPaymentSession(details) {
  const token = randomBytes(24).toString('hex');
  const session = {
    status: 'pending',
    details,
    createdAt: new Date().toISOString()
  };
  const result = await redisCommand([
    'SET',
    keyFor(token),
    JSON.stringify(session),
    'EX',
    SESSION_TTL_SECONDS,
    'NX'
  ]);
  if (result !== 'OK') throw new Error('Could not reserve a payment session.');
  return { token, ...session };
}

async function readPaymentSession(token) {
  const value = await redisCommand(['GET', keyFor(token)]);
  if (!value) return null;
  return JSON.parse(value);
}

async function updatePaymentSession(token, details) {
  const script = [
    "local raw = redis.call('GET', KEYS[1])",
    "if not raw then return 0 end",
    'local session = cjson.decode(raw)',
    "if session.status ~= 'pending' then return -1 end",
    'session.details = cjson.decode(ARGV[1])',
    'session.updatedAt = ARGV[2]',
    "redis.call('SET', KEYS[1], cjson.encode(session), 'KEEPTTL')",
    'return 1'
  ].join('\n');
  return Number(await redisCommand([
    'EVAL',
    script,
    1,
    keyFor(token),
    JSON.stringify(details),
    new Date().toISOString()
  ]));
}

async function confirmPaymentSession(token) {
  const script = [
    "local raw = redis.call('GET', KEYS[1])",
    "if not raw then return nil end",
    'local session = cjson.decode(raw)',
    "if session.status == 'pending' then",
    "  session.status = 'paid'",
    '  session.paidAt = ARGV[1]',
    "  redis.call('SET', KEYS[1], cjson.encode(session), 'KEEPTTL')",
    'end',
    'return cjson.encode(session)'
  ].join('\n');
  const value = await redisCommand([
    'EVAL',
    script,
    1,
    keyFor(token),
    new Date().toISOString()
  ]);
  return value ? JSON.parse(value) : null;
}

module.exports = {
  confirmPaymentSession,
  createPaymentSession,
  normalizePaymentDetails,
  readPaymentSession,
  updatePaymentSession
};
