const {
  confirmPaymentSession,
  normalizePaymentDetails,
  readPaymentSession,
  updatePaymentSession
} = require('../../lib/payment-sessions.cjs');

function readToken(req) {
  const value = req.query?.token;
  return typeof value === 'string' && /^[a-f0-9]{48}$/.test(value) ? value : null;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const token = readToken(req);
  if (!token) return res.status(400).json({ error: 'Payment link is invalid.' });

  try {
    if (req.method === 'GET') {
      const session = await readPaymentSession(token);
      if (!session) return res.status(404).json({ error: 'This payment link has expired.' });
      return res.status(200).json(session);
    }

    if (req.method === 'POST') {
      const session = await confirmPaymentSession(token);
      if (!session) return res.status(404).json({ error: 'This payment link has expired.' });
      return res.status(200).json(session);
    }

    if (req.method === 'PUT') {
      const payload = typeof req.body === 'string'
        ? (() => { try { return JSON.parse(req.body); } catch { return null; } })()
        : req.body;
      const details = payload && typeof payload === 'object' ? normalizePaymentDetails(payload) : null;
      if (!details) return res.status(400).json({ error: 'Checkout details are missing or invalid.' });

      const result = await updatePaymentSession(token, details);
      if (result === 0) return res.status(404).json({ error: 'This payment link has expired.' });
      if (result < 0) return res.status(409).json({ error: 'Payment was already confirmed; checkout is completing.' });
      return res.status(200).json({ status: 'pending', details });
    }

    res.setHeader('Allow', 'GET, POST, PUT');
    return res.status(405).json({ error: 'Use GET, POST, or PUT for this payment link.' });
  } catch (error) {
    console.error('Could not process cross-device payment session.', error);
    return res.status(503).json({
      error: 'Cross-device payments are unavailable. Check Upstash REST credentials or Vercel KV_REST_API_URL/KV_REST_API_TOKEN.'
    });
  }
};
