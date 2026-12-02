const PaymentService = (() => {
  const TAX_RATE = 18;
  const DEMO_WALLET_BALANCE = 50000;

  const getPayments = () => NV.get('payments', []);
  const getTickets = () => NV.get('tickets', []);
  const money = paise => Math.round(paise) / 100;
  const toPaise = rupees => Math.round(Number(rupees || 0) * 100);

  function generateTransactionId() {
    const count = getPayments().length + 1;
    return `TXN-2026-${String(count).padStart(6, '0')}`;
  }

  function initializePayment(checkout) {
    const existing = getPayments().find(p => p.checkoutId === checkout.checkoutId);
    if (existing) return existing;
    return {
      transactionId: generateTransactionId(),
      checkoutId: checkout.checkoutId,
      userId: checkout.userId,
      eventId: checkout.eventId,
      amount: checkout.finalAmountPaise,
      currency: 'INR',
      paymentMethod: checkout.paymentMethod,
      paymentStatus: 'PROCESSING',
      bookingId: null,
      maskedCard: checkout.maskedCard || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function validatePaymentDetails(method, details) {
    if (!['UPI', 'NETBANKING', 'WALLET'].includes(method)) return 'Select a supported demo payment method';
    if (method === 'UPI') {
      if (!/^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z0-9._-]{2,}$/.test(details.upiId || '')) return 'Enter a valid UPI ID';
    }
    if (method === 'NETBANKING' && !details.bank) return 'Select a demo bank';
    if (method === 'WALLET' && details.amountPaise > DEMO_WALLET_BALANCE * 100) return 'Insufficient demo wallet balance';
    return null;
  }

  function calculateAmount(pricePaise, quantity, couponCode) {
    const subtotalPaise = pricePaise * quantity;
    const coupon = NV.get('coupons', []).find(c => c.active && c.code === String(couponCode || '').trim().toUpperCase());
    const discountPaise = coupon ? Math.min(subtotalPaise, Math.round(subtotalPaise * coupon.value / 100)) : 0;
    const discountedPaise = subtotalPaise - discountPaise;
    const taxPaise = Math.round(discountedPaise * TAX_RATE / 100);
    return { subtotalPaise, discountPaise, taxPaise, finalAmountPaise: discountedPaise + taxPaise, couponCode: coupon ? coupon.code : '' };
  }

  function savePaymentRecord(record) {
    const payments = getPayments();
    const index = payments.findIndex(p => p.transactionId === record.transactionId);
    if (index >= 0) payments[index] = record;
    else payments.push(record);
    return NV.set('payments', payments);
  }

  function createBookingAndTickets(checkout, payment) {
    const allEvents = NV.get('events', []);
    const eventIndex = allEvents.findIndex(e => e.id === checkout.eventId);
    if (eventIndex < 0) throw new Error('Event no longer exists');
    const event = allEvents[eventIndex];
    if ((event.available || 0) < checkout.quantity) throw new Error('Not enough tickets are available');

    const existingBooking = NV.get('bookings', []).find(b => b.checkoutId === checkout.checkoutId);
    if (existingBooking) return { booking: existingBooking, tickets: getTickets().filter(t => t.bookingId === existingBooking.id) };

    const bookingId = `BK-2026-${String(Date.now()).slice(-8)}-${Math.floor(Math.random() * 90 + 10)}`;
    const tickets = [];
    for (let i = 0; i < checkout.quantity; i++) {
      tickets.push({
        id: `TKT-${Date.now().toString().slice(-8)}-${Math.random().toString(36).slice(2, 7).toUpperCase()}-${i + 1}`,
        bookingId,
        checkoutId: checkout.checkoutId,
        userId: checkout.userId,
        eventId: checkout.eventId,
        eventName: event.title,
        attendeeName: users().find(u => u.id === checkout.userId)?.name || 'Guest',
        ticketType: checkout.ticketType,
        eventDate: event.date,
        eventTime: event.startTime,
        venue: event.venue,
        city: event.city,
        paymentStatus: 'SUCCESS',
        createdAt: new Date().toISOString()
      });
    }

    event.available -= checkout.quantity;
    const type = event.ticketTypes?.find(t => t.name === checkout.ticketType);
    if (type) type.available = Math.max(0, (type.available || 0) - checkout.quantity);
    NV.set('events', allEvents);

    const booking = {
      id: bookingId,
      checkoutId: checkout.checkoutId,
      userId: checkout.userId,
      eventId: checkout.eventId,
      eventName: event.title,
      ticketType: checkout.ticketType,
      quantity: checkout.quantity,
      ticketPrice: checkout.ticketPricePaise,
      subtotal: money(checkout.subtotalPaise),
      discount: money(checkout.discountPaise),
      tax: money(checkout.taxPaise),
      total: money(checkout.finalAmountPaise),
      transactionId: payment.transactionId,
      paymentStatus: 'SUCCESS',
      bookingStatus: 'CONFIRMED',
      status: 'confirmed',
      couponCode: checkout.couponCode,
      paymentMethod: checkout.paymentMethod,
      date: new Date().toISOString(),
      ticketIds: tickets.map(t => t.id),
      ticketNumber: tickets[0]?.id || ''
    };

    const bookings = NV.get('bookings', []);
    bookings.push(booking);
    NV.set('bookings', bookings);
    NV.set('tickets', [...getTickets(), ...tickets]);

    const notifications = NV.get('notifications', []);
    notifications.unshift({
      id: NV.uid('NTF'), userId: checkout.userId, type: 'booking',
      title: 'Payment confirmed', message: `${booking.quantity} ticket(s) confirmed for ${event.title}.`,
      read: false, date: new Date().toISOString()
    });
    NV.set('notifications', notifications);
    return { booking, tickets };
  }

  function processPayment(checkout, details) {
    return new Promise(resolve => {
      const validationError = validatePaymentDetails(checkout.paymentMethod, details);
      if (validationError) {
        resolve({ status: 'FAILED', reason: validationError, transactionId: checkout.transactionId });
        return;
      }
      setTimeout(() => {
        let status = 'SUCCESS';
        let reason = '';
        if (details.demoScenario === 'FAIL') {
          status = 'FAILED';
          reason = 'Payment declined';
        } else if (details.demoScenario === 'CANCEL') {
          status = 'CANCELLED';
          reason = 'Payment cancelled';
        } else if (checkout.paymentMethod === 'WALLET' && checkout.finalAmountPaise > DEMO_WALLET_BALANCE * 100) {
          status = 'FAILED';
          reason = 'Insufficient demo wallet balance';
        }
        resolve({ status, reason, transactionId: checkout.transactionId });
      }, 1500);
    });
  }

  function getPaymentHistory(userId) {
    return getPayments().filter(p => !userId || p.userId === userId);
  }

  return {
    TAX_RATE, DEMO_WALLET_BALANCE, calculateAmount, initializePayment, validatePaymentDetails,
    processPayment, generateTransactionId, savePaymentRecord, createBookingAndTickets,
    getPaymentHistory, getPayments, getTickets, money, toPaise
  };
})();
