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
    localStorage.removeItem(KEYS.users);
    localStorage.removeItem(KEYS.session);
    if (!localStorage.getItem(KEYS.events)) {
      const categories = [
        {id:'music',name:'Music & Concerts',icon:'fa-music',color:'#ff3cac'},
        {id:'technology',name:'Technology',icon:'fa-microchip',color:'#00f5ff'},
        {id:'business',name:'Business & Networking',icon:'fa-briefcase',color:'#a855f7'},
        {id:'art',name:'Art & Culture',icon:'fa-palette',color:'#39ff88'},
        {id:'sports',name:'Sports',icon:'fa-basketball',color:'#3b82f6'},
        {id:'gaming',name:'Gaming & Esports',icon:'fa-gamepad',color:'#ff6b35'},
        {id:'workshops',name:'Workshops',icon:'fa-chalkboard-user',color:'#ffc147'},
        {id:'festivals',name:'Festivals',icon:'fa-star',color:'#ff4d6d'}
      ];
      set('categories', categories);
      const eventSeed = [
        ['NEON NIGHTS 2026','Electronic Music Festival','music','2026-12-18','21:00','02:00','Nova Arena','Mumbai','1299',2400,'Pulse Collective','https://images.unsplash.com/photo-1501386761578-eac5c94b800a'],
        ['TECHVERSE SUMMIT','Technology Conference','technology','2026-12-21','09:30','17:30','Skyline Convention Centre','Bengaluru','2499',1200,'FutureLab','https://images.unsplash.com/photo-1540575467063-178a50c2df87'],
        ['BEYOND AI','Artificial Intelligence Expo','technology','2027-01-09','10:00','18:00','Innovation Hub','Hyderabad','1899',900,'Neural Works','https://images.unsplash.com/photo-1485827404703-89b55fcc595e'],
        ['COSMIC RAVE','EDM Night','music','2026-12-31','22:00','04:00','Orbit Grounds','Goa','1599',1800,'Cosmos Events','https://images.unsplash.com/photo-1514525253161-7a46d19cd819'],
        ['DESIGN DISTRICT','Creative Design Workshop','workshops','2027-01-14','11:00','16:00','Canvas House','Pune','799',300,'Studio Prism','https://images.unsplash.com/photo-1558655146-d09347e92766'],
        ['STARTUP IGNITE','Entrepreneurship Summit','business','2027-02-06','09:00','18:00','The Foundry','Delhi','2199',800,'Ignite Network','https://images.unsplash.com/photo-1556761175-b413da4baf72'],
        ['GAMER&apos;S ARENA','Esports Championship','gaming','2027-01-28','12:00','22:00','Arena X','Mumbai','999',1600,'Xtreme Gaming','https://images.unsplash.com/photo-1542751371-adc38448a05e'],
        ['THE ART ESCAPE','Art Exhibition','art','2027-02-12','10:30','20:00','Modern Art Gallery','Jaipur','499',650,'Canvas Collective','https://images.unsplash.com/photo-1547891654-e66ed7ebb968'],
        ['FUTURE SOUND','Live Music Concert','music','2027-02-20','19:00','23:30','Echo Stadium','Chennai','1799',2200,'Echo Live','https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f'],
        ['CODE STORM','Developer Conference','technology','2027-03-05','09:00','17:00','Tech Park Auditorium','Bengaluru','1299',1100,'DevStorm','https://images.unsplash.com/photo-1505373877841-8d25f7d46678'],
        ['CULTURE CARNIVAL','Cultural Festival','festivals','2027-03-15','16:00','23:00','Riverside Fest Grounds','Kolkata','699',3000,'Culture Society','https://images.unsplash.com/photo-1533174072545-7a4b6ad7a6c3'],
        ['DIGITAL FRONTIERS','Innovation Expo','business','2027-03-27','10:00','19:00','World Trade Centre','Delhi','1999',1500,'Frontier Labs','https://images.unsplash.com/photo-1497366811353-6870744d04b2']
      ];
      const events = eventSeed.map((e,i) => ({
        id:`EVT-${String(i+1).padStart(3,'0')}`, title:e[0].replace('&apos;',"'"), description:`Enter a new dimension at ${e[0].replace('&apos;',"'")}. Featuring extraordinary creators, immersive environments, and an unforgettable lineup across ${e[7]}.`,
        category:e[2], date:e[3], startTime:e[4], endTime:e[5], venue:e[6], city:e[7], price:Number(e[8]),
        totalTickets:e[9], available:e[9] - ((i%3+1)*67), organizer:e[10],         image:`${e[11]}?auto=format&fit=crop&w=900&q=85`, status:'published', featured:i<6, views:120+i*37,
        ticketTypes:[{name:'General',price:Number(e[8]),available:Math.max(100,e[9]-((i%3+1)*67))},{name:'VIP',price:Number(e[8])*2,available:Math.floor(e[9]*.12)},{name:'Backstage',price:Number(e[8])*3,available:Math.floor(e[9]*.05)}]
      }));
      set('events',events);
    }
    if (!localStorage.getItem(KEYS.users)) set('users',[]);
    if (!localStorage.getItem(KEYS.bookings)) set('bookings',[]);
    if (!localStorage.getItem(KEYS.wishlist)) set('wishlist',[]);
    if (!localStorage.getItem(KEYS.notifications)) set('notifications',[
      {id:uid('NTF'),userId:'USR-001',type:'booking',title:'Booking confirmed',message:'Your NEON NIGHTS tickets are ready.',read:false,date:new Date().toISOString()},
      {id:uid('NTF'),userId:'USR-001',type:'event',title:'New event announced',message:'DIGITAL FRONTIERS is now open for booking.',read:false,date:new Date().toISOString()}
    ]);
    if (!localStorage.getItem(KEYS.settings)) set('settings',{portalName:'NEONVERSE',adminName:'Nova Admin',theme:'midnight',emailNotifications:true,bookingAlerts:true});
    if (!localStorage.getItem(KEYS.payments)) set('payments',[]);
    if (!localStorage.getItem(KEYS.tickets)) set('tickets',[]);
    if (!localStorage.getItem(KEYS.coupons)) set('coupons',[
      {code:'NEON10',type:'percent',value:10,active:true},
      {code:'WELCOME20',type:'percent',value:20,active:true},
      {code:'FEST50',type:'percent',value:50,active:true}
    ]);
  };
  const reset = () => Object.values(KEYS).forEach(key => localStorage.removeItem(key));
  return {KEYS,get,set,uid,seed,reset};
})();
