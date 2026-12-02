const LocalDemoApi = (() => {
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const UPI_PATTERN = /^[A-Za-z0-9.\-_]{2,}@[A-Za-z0-9._-]{2,}$/;
  const now = () => new Date().toISOString();
  const read = key => NV.get(key, []);
  const save = (key, value) => {
    if (!NV.set(key, value)) throw new Error('Browser storage is unavailable. Enable storage and try again.');
  };
  const accounts = () => NV.get('demoAccounts', NV.get('users', []));
  const userForSession = () => {
    const activeSession = NV.get('session', null);
    if (!activeSession?.userId) return null;
    return accounts().find(user => user.id === activeSession.userId && user.active) || null;
  };
  const publicUser = user => user ? ({
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: 'user',
    active: Boolean(user.active)
  }) : null;
  const requireUser = () => {
    const user = userForSession();
    if (!user) throw new Error('Please sign in to continue.');
    return user;
  };
  const bodyFrom = options => {
    try {
      return options.body ? JSON.parse(options.body) : {};
    } catch {
      throw new Error('The request data is invalid.');
    }
  };
  const encodeHex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');

  async function hashPassword(password, salt) {
    if (!window.crypto?.subtle) throw new Error('Password hashing requires a secure browser connection. Use the HTTPS Vercel URL.');
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({
      name: 'PBKDF2',
      salt,
      iterations: 120000,
      hash: 'SHA-256'
    }, key, 256);
    return encodeHex(new Uint8Array(bits));
  }

  async function register(data) {
    const name = String(data.name || '').trim().slice(0, 80);
    const email = String(data.email || '').trim().toLowerCase().slice(0, 254);
    const phone = String(data.phone || '').trim().slice(0, 32);
    const password = data.password;
    if (name.length < 2) throw new Error('Name must contain at least 2 characters.');
    if (!EMAIL_PATTERN.test(email)) throw new Error('Enter a valid email address.');
    if (phone.length < 7) throw new Error('Enter a valid phone number.');
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      throw new Error('Password must contain 8 to 128 characters.');
    }

    const users = accounts();
    if (users.some(user => user.email.toLowerCase() === email)) {
      throw new Error('An account already exists for that email.');
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const user = {
      id: NV.uid('USR'),
      name,
      email,
      phone,
      passwordSalt: encodeHex(salt),
      passwordHash: await hashPassword(password, salt),
      role: 'user',
      active: true,
      createdAt: now()
    };
    save('demoAccounts', [...users, user]);
    save('session', { userId: user.id, admin: false, name: user.name, email: user.email });
    return { user: publicUser(user) };
  }

  async function login(data) {
    const email = String(data.email || '').trim().toLowerCase();
    const password = data.password;
    const user = accounts().find(candidate => candidate.email.toLowerCase() === email);
    if (!user || typeof password !== 'string' || !user.passwordSalt || !user.passwordHash) {
      throw new Error('Email or password is incorrect.');
    }
    const salt = Uint8Array.from(user.passwordSalt.match(/.{2}/g) || [], byte => parseInt(byte, 16));
    if (await hashPassword(password, salt) !== user.passwordHash) throw new Error('Email or password is incorrect.');
    if (!user.active) throw new Error('This account is inactive.');
    save('session', { userId: user.id, admin: false, name: user.name, email: user.email });
    return { user: publicUser(user) };
  }

  function bootstrap() {
    const user = userForSession();
    return {
      user: publicUser(user),
      events: read('events').filter(event => event.status === 'published'),
      categories: read('categories'),
      users: user ? [publicUser(user)] : [],
      bookings: read('bookings'),
      payments: read('payments'),
      tickets: read('tickets'),
      notifications: read('notifications'),
      wishlist: user ? NV.get(`wishlist_${user.id}`, []) : [],
      coupons: read('coupons').filter(coupon => coupon.active),
      settings: NV.get('settings', {}),
      csrfToken: ''
    };
  }

  function checkout(data) {
    const user = requireUser();
    const quantity = data.quantity;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      throw new Error('Choose between 1 and 20 tickets.');
    }
    if (!['UPI', 'NETBANKING', 'WALLET'].includes(data.paymentMethod)) {
      throw new Error('Select a supported demo payment method.');
    }
    const checkoutId = String(data.checkoutId || '');
    if (!/^[A-Za-z0-9_-]{8,100}$/.test(checkoutId)) throw new Error('Invalid checkout reference.');

    const payments = read('payments');
    const existing = payments.find(payment => payment.checkoutId === checkoutId);
    if (existing) {
      if (existing.userId !== user.id) throw new Error('This checkout reference is already in use.');
      return {
        status: existing.paymentStatus,
        reason: existing.reason,
        transactionId: existing.transactionId,
        booking: read('bookings').find(booking => booking.id === existing.bookingId) || null,
        payment: existing
      };
    }

    const allEvents = read('events');
    const event = allEvents.find(candidate => candidate.id === data.eventId && candidate.status === 'published');
    if (!event) throw new Error('This event is no longer available.');
    const selected = event.ticketTypes.find(ticket => ticket.name === data.ticketType);
    if (!selected) throw new Error('Choose a valid ticket type.');
    if (quantity > event.available || quantity > selected.available) throw new Error('Not enough tickets are available.');
    const couponCode = String(data.couponCode || '').trim().toUpperCase();
    if (couponCode && !read('coupons').some(coupon => coupon.code === couponCode && coupon.active)) {
      throw new Error('That coupon code is invalid.');
    }

    const details = data.details && typeof data.details === 'object' ? data.details : {};
    if (data.paymentMethod === 'UPI' && !UPI_PATTERN.test(String(details.upiId || ''))) {
      throw new Error('Enter a valid UPI ID.');
    }
    if (data.paymentMethod === 'NETBANKING' && !details.bank) throw new Error('Select a demo bank.');
    const amount = PaymentService.calculateAmount(selected.price * 100, quantity, couponCode);
    const checkout = {
      checkoutId,
      userId: user.id,
      eventId: event.id,
      ticketType: selected.name,
      quantity,
      ticketPricePaise: selected.price * 100,
      paymentMethod: data.paymentMethod,
      couponCode,
      ...amount
    };
    const payment = PaymentService.initializePayment(checkout);
    checkout.transactionId = payment.transactionId;
    const result = PaymentService.processPayment(checkout, details);

    return result.then(paymentResult => {
      const record = {
        ...payment,
        paymentStatus: paymentResult.status,
        reason: paymentResult.reason,
        updatedAt: now(),
        bookingId: null
      };
      let booking = null;
      if (paymentResult.status === 'SUCCESS') {
        booking = PaymentService.createBookingAndTickets(checkout, record).booking;
        record.bookingId = booking.id;
      }
      PaymentService.savePaymentRecord(record);
      return {
        status: record.paymentStatus,
        reason: record.reason,
        transactionId: record.transactionId,
        booking,
        payment: record
      };
    });
  }

  function cancelBooking(bookingId) {
    const user = requireUser();
    const allBookings = read('bookings');
    const booking = allBookings.find(item => item.id === bookingId);
    if (!booking) throw new Error('Booking not found.');
    if (booking.userId !== user.id) throw new Error('You cannot cancel another user’s booking.');
    if (booking.status === 'cancelled') throw new Error('This booking has already been cancelled.');
    const tickets = read('tickets');
    if (tickets.some(ticket => ticket.bookingId === bookingId && ticket.checkedIn)) {
      throw new Error('A booking with checked-in tickets cannot be cancelled.');
    }

    const allEvents = read('events');
    const event = allEvents.find(item => item.id === booking.eventId);
    if (event) {
      event.available += booking.quantity;
      const ticketType = event.ticketTypes.find(item => item.name === booking.ticketType);
      if (ticketType) ticketType.available += booking.quantity;
      save('events', allEvents);
    }
    booking.status = 'cancelled';
    save('bookings', allBookings);
    const notifications = read('notifications');
    notifications.unshift({
      id: NV.uid('NTF'),
      userId: user.id,
      type: 'cancellation',
      title: 'Booking cancelled',
      message: `${bookingId} has been cancelled.`,
      read: false,
      date: now()
    });
    save('notifications', notifications);
    return { ok: true };
  }

  async function updateProfile(data) {
    const user = requireUser();
    const name = String(data.name || '').trim().slice(0, 80);
    const email = String(data.email || '').trim().toLowerCase().slice(0, 254);
    const phone = String(data.phone || '').trim().slice(0, 32);
    const password = data.password || '';
    if (name.length < 2 || !EMAIL_PATTERN.test(email) || phone.length < 7) {
      throw new Error('Enter a valid name, email address, and phone number.');
    }
    if (password && (typeof password !== 'string' || password.length < 8 || password.length > 128)) {
      throw new Error('A new password must contain 8 to 128 characters.');
    }
    const allUsers = accounts();
    if (allUsers.some(item => item.id !== user.id && item.email.toLowerCase() === email)) {
      throw new Error('That email address is already in use.');
    }
    user.name = name;
    user.email = email;
    user.phone = phone;
    if (password) {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      user.passwordSalt = encodeHex(salt);
      user.passwordHash = await hashPassword(password, salt);
    }
    save('demoAccounts', allUsers);
    save('session', { userId: user.id, admin: false, name, email });
    return { user: publicUser(user) };
  }

  async function request(path, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const data = bodyFrom(options);
    const pathname = new URL(path, location.origin).pathname;

    if (method === 'GET' && pathname === '/api/bootstrap') return bootstrap();
    if (method === 'POST' && pathname === '/api/auth/register') return register(data);
    if (method === 'POST' && pathname === '/api/auth/login') return login(data);
    if (method === 'POST' && pathname === '/api/auth/logout') {
      save('session', null);
      return { ok: true, csrfToken: '' };
    }
    if (method === 'PUT' && pathname === '/api/profile') return updateProfile(data);
    if (method === 'POST' && pathname === '/api/checkout') return checkout(data);

    const wishlistMatch = pathname.match(/^\/api\/events\/([^/]+)\/wishlist$/);
    if (method === 'POST' && wishlistMatch) {
      const user = requireUser();
      const eventId = decodeURIComponent(wishlistMatch[1]);
      if (!read('events').some(event => event.id === eventId && event.status === 'published')) {
        throw new Error('Event not found.');
      }
      const wishlistKey = `wishlist_${user.id}`;
      const wishlist = NV.get(wishlistKey, []);
      const saved = !wishlist.includes(eventId);
      save(wishlistKey, saved ? [...wishlist, eventId] : wishlist.filter(id => id !== eventId));
      return { saved };
    }
    const bookingMatch = pathname.match(/^\/api\/bookings\/([^/]+)\/cancel$/);
    if (method === 'POST' && bookingMatch) return cancelBooking(decodeURIComponent(bookingMatch[1]));
    if (method === 'POST' && pathname === '/api/notifications/read') {
      const user = requireUser();
      save('notifications', read('notifications').map(notification => (
        notification.userId === user.id ? { ...notification, read: true } : notification
      )));
      return { ok: true };
    }
    if (pathname.startsWith('/api/admin/') || pathname.startsWith('/api/users/') ||
        pathname.startsWith('/api/categories') || pathname.startsWith('/api/events')) {
      throw new Error('Admin tools are disabled in this static demo.');
    }
    throw new Error('This feature is unavailable in the static demo.');
  }

  return { request };
})();
