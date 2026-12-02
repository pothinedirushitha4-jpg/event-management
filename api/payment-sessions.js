const {
  createPaymentSession,
  normalizePaymentDetails
} = require('../lib/payment-sessions.cjs');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use POST to create a payment session.' });
  }

  const payload = typeof req.body === 'string'
    ? (() => { try { return JSON.parse(req.body); } catch { return null; } })()
    : req.body;
  const details = payload && typeof payload === 'object' ? normalizePaymentDetails(payload) : null;
  if (!details) return res.status(400).json({ error: 'Checkout details are missing or invalid.' });

  try {
    const session = await createPaymentSession(details);
    return res.status(201).json(session);
  } catch (error) {
    console.error('Could not create cross-device payment session.', error);
    return res.status(503).json({
      error: 'Cross-device payments are unavailable. Configure Upstash REST credentials or Vercel KV_REST_API_URL/KV_REST_API_TOKEN.'
    });
  }
};
