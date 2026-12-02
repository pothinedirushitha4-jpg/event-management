const NV = (() => {
  const KEYS = {
    users:'neonverse_users', events:'neonverse_events', bookings:'neonverse_bookings',
    categories:'neonverse_categories', wishlist:'neonverse_wishlist',
    notifications:'neonverse_notifications', session:'neonverse_session', settings:'neonverse_settings',
    payments:'neonverse_payments', tickets:'neonverse_tickets', coupons:'neonverse_coupons'
  };
  const get = (key, fallback = []) => {
    try {
      const value = localStorage.getItem(KEYS[key] || key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      console.warn('LocalStorage read recovered:', error);
      return fallback;
    }
  };
  const set = (key, value) => {
    try {
      localStorage.setItem(KEYS[key] || key, JSON.stringify(value));
      return true;
    } catch (error) {
      alert('Storage is unavailable or full. Please remove large images or reset demo data.');
      return false;
    }
  };
  const uid = prefix => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`.toUpperCase();
  const seed = () => {
    if (!localStorage.getItem(KEYS.events)) {
      const categories = [
        {id:'music',name:'Music & Performance',icon:'fa-music',color:'#b7873e'},
        {id:'technology',name:'Technology & Innovation',icon:'fa-microchip',color:'#35658f'},
        {id:'business',name:'Careers & Entrepreneurship',icon:'fa-briefcase',color:'#527c68'},
        {id:'art',name:'Arts & Culture',icon:'fa-palette',color:'#9b6477'},
        {id:'sports',name:'Sports & Wellness',icon:'fa-basketball',color:'#3b82f6'},
        {id:'gaming',name:'Student Clubs & Esports',icon:'fa-gamepad',color:'#6e6a99'},
        {id:'workshops',name:'Workshops & Skills',icon:'fa-chalkboard-user',color:'#a27636'},
        {id:'festivals',name:'Campus Life & Festivals',icon:'fa-star',color:'#ad6b45'}
      ];
      set('categories', categories);
      const eventSeed = [
        ['Winter Music Society Showcase','Student music society performance','music','2026-12-18','21:00','02:00','Main Quad Stage','Main Campus','1299',2400,'Student Music Society','https://images.unsplash.com/photo-1501386761578-eac5c94b800a'],
        ['Campus Technology & Research Summit','University technology conference','technology','2026-12-21','09:30','17:30','University Conference Hall','Main Campus','2499',1200,'School of Computing','https://images.unsplash.com/photo-1540575467063-178a50c2df87'],
        ['Student AI & Robotics Expo','Student research and robotics showcase','technology','2027-01-09','10:00','18:00','Engineering Innovation Lab','Main Campus','1899',900,'AI & Robotics Club','https://images.unsplash.com/photo-1485827404703-89b55fcc595e'],
        ['Inter-College Cultural Night','Student union cultural performance','festivals','2026-12-31','22:00','04:00','Campus Amphitheatre','Main Campus','1599',1800,'Student Union','https://images.unsplash.com/photo-1514525253161-7a46d19cd819'],
        ['Design Lab: Creative Workshop','Hands-on design and portfolio workshop','workshops','2027-01-14','11:00','16:00','Design Studio','Main Campus','799',300,'Design Society','https://images.unsplash.com/photo-1558655146-d09347e92766'],
        ['Campus Founders & Alumni Mixer','Entrepreneurship and alumni networking','business','2027-02-06','09:00','18:00','Alumni Centre','Main Campus','2199',800,'Alumni Relations','https://images.unsplash.com/photo-1556761175-b413da4baf72'],
        ['Inter-College Esports Championship','University esports tournament','gaming','2027-01-28','12:00','22:00','Sports & Recreation Arena','Main Campus','999',1600,'Esports Society','https://images.unsplash.com/photo-1542751371-adc38448a05e'],
        ['Student Art & Photography Exhibition','Student art and photography exhibition','art','2027-02-12','10:30','20:00','Student Commons Gallery','Main Campus','499',650,'Fine Arts Club','https://images.unsplash.com/photo-1547891654-e66ed7ebb968'],
        ['Spring Live Music Showcase','Live performances from campus bands','music','2027-02-20','19:00','23:30','Open-Air Stage','Main Campus','1799',2200,'Student Music Society','https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f'],
        ['Campus Developer Conference','Student-led software and engineering talks','technology','2027-03-05','09:00','17:00','Computing Auditorium','Main Campus','1299',1100,'Developer Club','https://images.unsplash.com/photo-1505373877841-8d25f7d46678'],
        ["Founders' Day Cultural Festival",'Annual university culture festival','festivals','2027-03-15','16:00','23:00','Main Quad','Main Campus','699',3000,'Student Union','https://images.unsplash.com/photo-1533174072545-7a4b6ad7a6c3'],
        ['Student Futures & Careers Fair','Campus careers and internship fair','business','2027-03-27','10:00','19:00','Career Development Centre','Main Campus','1999',1500,'Career Services','https://images.unsplash.com/photo-1497366811353-6870744d04b2']
      ];
      const events = eventSeed.map((e,i) => ({
        id:`EVT-${String(i+1).padStart(3,'0')}`, title:e[0], description:`${e[1]} hosted by ${e[10]}. Connect with students, explore new ideas and take part in campus life.`,
        category:e[2], date:e[3], startTime:e[4], endTime:e[5], venue:e[6], city:e[7], price:Number(e[8]),
        totalTickets:e[9], available:e[9] - ((i%3+1)*67), organizer:e[10],         image:`${e[11]}?auto=format&fit=crop&w=900&q=85`, status:'published', featured:i<6, views:120+i*37,
        ticketTypes:[{name:'General',price:Number(e[8]),available:Math.max(100,e[9]-((i%3+1)*67))},{name:'VIP',price:Number(e[8])*2,available:Math.floor(e[9]*.12)},{name:'Backstage',price:Number(e[8])*3,available:Math.floor(e[9]*.05)}]
      }));
      set('events',events);
    }
    const categoryLabels = {
      'Music & Concerts':'Music & Performance',
      'Technology':'Technology & Innovation',
      'Business & Networking':'Careers & Entrepreneurship',
      'Art & Culture':'Arts & Culture',
      'Sports':'Sports & Wellness',
      'Gaming & Esports':'Student Clubs & Esports',
      'Workshops':'Workshops & Skills',
      'Festivals':'Campus Life & Festivals'
    };
    const storedCategories = get('categories');
    let categoriesChanged = false;
    storedCategories.forEach(category => {
      if (categoryLabels[category.name]) {
        category.name = categoryLabels[category.name];
        categoriesChanged = true;
      }
    });
    if (categoriesChanged) set('categories', storedCategories);

    const legacyEventUpdates = {
      'NEON NIGHTS 2026': {title:'Winter Music Society Showcase',description:'Student music society performance hosted by Student Music Society. Connect with students, explore new ideas and take part in campus life.',venue:'Main Quad Stage',city:'Main Campus',organizer:'Student Music Society'},
      'TECHVERSE SUMMIT': {title:'Campus Technology & Research Summit',description:'University technology conference hosted by the School of Computing. Connect with students, explore new ideas and take part in campus life.',venue:'University Conference Hall',city:'Main Campus',organizer:'School of Computing'},
      'BEYOND AI': {title:'Student AI & Robotics Expo',description:'Student research and robotics showcase hosted by AI & Robotics Club. Connect with students, explore new ideas and take part in campus life.',venue:'Engineering Innovation Lab',city:'Main Campus',organizer:'AI & Robotics Club'},
      'COSMIC RAVE': {title:'Inter-College Cultural Night',description:'Student union cultural performance hosted by Student Union. Connect with students, explore new ideas and take part in campus life.',category:'festivals',venue:'Campus Amphitheatre',city:'Main Campus',organizer:'Student Union'},
      'DESIGN DISTRICT': {title:'Design Lab: Creative Workshop',description:'Hands-on design and portfolio workshop hosted by Design Society. Connect with students, explore new ideas and take part in campus life.',venue:'Design Studio',city:'Main Campus',organizer:'Design Society'},
      'STARTUP IGNITE': {title:'Campus Founders & Alumni Mixer',description:'Entrepreneurship and alumni networking hosted by Alumni Relations. Connect with students, explore new ideas and take part in campus life.',venue:'Alumni Centre',city:'Main Campus',organizer:'Alumni Relations'},
      "GAMER'S ARENA": {title:'Inter-College Esports Championship',description:'University esports tournament hosted by Esports Society. Connect with students, explore new ideas and take part in campus life.',venue:'Sports & Recreation Arena',city:'Main Campus',organizer:'Esports Society'},
      'THE ART ESCAPE': {title:'Student Art & Photography Exhibition',description:'Student art and photography exhibition hosted by Fine Arts Club. Connect with students, explore new ideas and take part in campus life.',venue:'Student Commons Gallery',city:'Main Campus',organizer:'Fine Arts Club'},
      'FUTURE SOUND': {title:'Spring Live Music Showcase',description:'Live performances from campus bands hosted by Student Music Society. Connect with students, explore new ideas and take part in campus life.',venue:'Open-Air Stage',city:'Main Campus',organizer:'Student Music Society'},
      'CODE STORM': {title:'Campus Developer Conference',description:'Student-led software and engineering talks hosted by Developer Club. Connect with students, explore new ideas and take part in campus life.',venue:'Computing Auditorium',city:'Main Campus',organizer:'Developer Club'},
      'CULTURE CARNIVAL': {title:"Founders' Day Cultural Festival",description:'Annual university culture festival hosted by Student Union. Connect with students, explore new ideas and take part in campus life.',venue:'Main Quad',city:'Main Campus',organizer:'Student Union'},
      'DIGITAL FRONTIERS': {title:'Student Futures & Careers Fair',description:'Campus careers and internship fair hosted by Career Services. Connect with students, explore new ideas and take part in campus life.',venue:'Career Development Centre',city:'Main Campus',organizer:'Career Services'}
    };
    const storedEvents = get('events');
    let eventsChanged = false;
    storedEvents.forEach(event => {
      const update = /^EVT-\d{3}$/.test(event.id) && legacyEventUpdates[event.title];
      if (update) {
        Object.assign(event, update);
        eventsChanged = true;
      }
    });
    if (eventsChanged) set('events', storedEvents);
    if (!localStorage.getItem(KEYS.users)) set('users',[]);
    if (!localStorage.getItem(KEYS.bookings)) set('bookings',[]);
    if (!localStorage.getItem(KEYS.wishlist)) set('wishlist',[]);
    if (!localStorage.getItem(KEYS.notifications)) set('notifications',[
      {id:uid('NTF'),userId:'USR-001',type:'booking',title:'Booking confirmed',message:'Your Winter Music Society Showcase tickets are ready.',read:false,date:new Date().toISOString()},
      {id:uid('NTF'),userId:'USR-001',type:'event',title:'New event announced',message:'Student Futures & Careers Fair registration is open.',read:false,date:new Date().toISOString()}
    ]);
    if (!localStorage.getItem(KEYS.settings)) set('settings',{portalName:'CampusConnect',adminName:'Campus Events',theme:'midnight',emailNotifications:true,bookingAlerts:true});
    if (!localStorage.getItem(KEYS.payments)) set('payments',[]);
    if (!localStorage.getItem(KEYS.tickets)) set('tickets',[]);
    if (!localStorage.getItem(KEYS.coupons)) set('coupons',[
      {code:'CAMPUS10',type:'percent',value:10,active:true},
      {code:'WELCOME20',type:'percent',value:20,active:true},
      {code:'FEST50',type:'percent',value:50,active:true}
    ]);
    const coupons = get('coupons');
    const oldCoupon = coupons.find(coupon => coupon.code === 'NEON10');
    if (oldCoupon && !coupons.some(coupon => coupon.code === 'CAMPUS10')) {
      oldCoupon.code = 'CAMPUS10';
      set('coupons', coupons);
    }
    const settings = get('settings', {});
    let settingsChanged = false;
    if (settings.portalName === 'NEONVERSE') {
      settings.portalName = 'CampusConnect';
      settingsChanged = true;
    }
    if (settings.adminName === 'Nova Admin') {
      settings.adminName = 'Campus Events';
      settingsChanged = true;
    }
    if (settingsChanged) set('settings', settings);
  };
  const reset = () => Object.values(KEYS).forEach(key => localStorage.removeItem(key));
  return {KEYS,get,set,uid,seed,reset};
})();
