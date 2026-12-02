NV.seed();

(() => {
  const es = NV.get('events', []);
  let changed = false;
  es.forEach(event => {
    if (event.image && event.image.includes('images.unsplash.com') && event.image.includes('&q=')) {
      event.image = event.image.replace('&q=', '?auto=format&fit=crop&w=900&q=');
      changed = true;
    } else if (event.image && event.image.includes('images.unsplash.com') && event.image.includes('&w=900') && !event.image.includes('?')) {
      event.image = event.image.replace('&w=900', '?auto=format&fit=crop&w=900');
      changed = true;
    }
  });
  if (changed) NV.set('events', es);
})();

const $ = (selector, root=document) => root.querySelector(selector);
const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
const app = $('#app');
const modalRoot = $('#modalRoot');
const STATIC_DEMO = document.documentElement.dataset.appMode === 'static-demo';
const formatDate = value => new Date(`${value}T12:00:00`).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
const formatMoney = value => `₹${Number(value||0).toLocaleString('en-IN')}`;
const toPaise = rupees => Math.round(Number(rupees || 0) * 100);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
async function apiRequest(path,options={}){
  if(STATIC_DEMO)return LocalDemoApi.request(path,options);
  const headers={...(options.headers||{}),'X-CSRF-Token':document.querySelector('meta[name="csrf-token"]')?.content||''};
  if(options.body)headers['Content-Type']='application/json';
  const response=await fetch(path,{...options,headers,credentials:'same-origin'});
  const result=await response.json().catch(()=>({error:'The server returned an invalid response.'}));
  if(result.csrfToken)document.querySelector('meta[name="csrf-token"]').content=result.csrfToken;
  if(!response.ok)throw new Error(result.error||'The request could not be completed.');
  return result;
}
async function sharedPaymentRequest(path,method='GET',body){
  const options={method,cache:'no-store'};
  if(body){
    options.headers={'Content-Type':'application/json'};
    options.body=JSON.stringify(body);
  }
  const response=await fetch(path,options);
  let result;
  try{result=await response.json()}catch{throw new Error('The payment service returned an invalid response.')}
  if(!response.ok)throw new Error(result.error||'The payment request could not be completed.');
  return result;
}
async function refreshBackendState(){
  const state=await apiRequest('/api/bootstrap');
  Object.entries({
    events:state.events,categories:state.categories,users:state.users,bookings:state.bookings,
    payments:state.payments,tickets:state.tickets,notifications:state.notifications,
    wishlist:state.wishlist,coupons:state.coupons,settings:state.settings
  }).forEach(([key,value])=>NV.set(key,value));
  NV.set('session',state.user?{
    userId:state.user.role==='user'?state.user.id:null,
    admin:state.user.role==='admin',name:state.user.name,email:state.user.email
  }:null);
}
const session = () => NV.get('session',null);
const events = () => NV.get('events',[]);
const users = () => NV.get('users',[]);
const bookings = () => NV.get('bookings',[]);

function toast(title,message,type='success'){
  const el=document.createElement('div');
  el.className=`toast ${type}`;
  el.innerHTML=`<i class="fa-solid ${type==='error'?'fa-circle-exclamation':type==='success'?'fa-circle-check':'fa-bell'}"></i><div><strong>${escapeHtml(title)}</strong>${escapeHtml(message)}</div>`;
  $('#toastRoot').append(el);
  setTimeout(()=>el.remove(),3800);
}

function confirmAction(message,action){
  openModal(`<div class="success-modal"><div class="success-icon" style="background:rgba(255,113,134,.1);color:#ff7186"><i class="fa-solid fa-triangle-exclamation"></i></div><h2>Confirm action</h2><p style="color:var(--muted);margin:12px 0 24px">${escapeHtml(message)}</p><div style="display:flex;gap:10px;justify-content:center"><button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-danger" id="confirmAction">Confirm</button></div></div>`);
  $('#confirmAction').onclick=()=>{closeModal();action();};
}

function openModal(html){
  modalRoot.innerHTML=`<div class="modal-backdrop"><div class="modal">${html}</div></div>`;
  const backdrop=$('.modal-backdrop');
  backdrop.onclick=e=>{if(e.target===backdrop)closeModal()};
  $$('[data-close]',modalRoot).forEach(b=>b.onclick=closeModal);
  document.body.style.overflow='hidden';
}
function closeModal(){modalRoot.innerHTML='';document.body.style.overflow=''}
function renderQrCode(container,payload,size=140){
  if(!container)return;
  container.replaceChildren();
  if(typeof QRCode==='undefined'){
    container.textContent='QR generator unavailable';
    container.setAttribute('role','status');
    return;
  }
  new QRCode(container,{
    text:payload,
    width:size,
    height:size,
    colorDark:'#070710',
    colorLight:'#ffffff',
    correctLevel:QRCode.CorrectLevel.M
  });
}

function initEffects(){
  const canvas=$('#particleCanvas'),ctx=canvas.getContext('2d');
  let w,h,particles=[];
  const resize=()=>{w=canvas.width=innerWidth;h=canvas.height=innerHeight;particles=Array.from({length:Math.min(55,w/25)},()=>({x:Math.random()*w,y:Math.random()*h,r:Math.random()*1.5+.3,vx:(Math.random()-0.5)*.18,vy:(Math.random()-0.5)*.18,a:Math.random()*.5+.15}))};
  resize();addEventListener('resize',resize);
  const draw=()=>{ctx.clearRect(0,0,w,h);particles.forEach(p=>{p.x+=p.vx;p.y+=p.vy;if(p.x<0)p.x=w;if(p.x>w)p.x=0;if(p.y<0)p.y=h;if(p.y>h)p.y=0;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fillStyle=`rgba(0,245,255,${p.a})`;ctx.fill()});requestAnimationFrame(draw)};draw();
  if(matchMedia('(pointer:fine)').matches){
    document.addEventListener('mousemove',e=>{const g=$('.cursor-glow');g.style.left=e.clientX+'px';g.style.top=e.clientY+'px'});
  }
  addEventListener('scroll',()=>$('.nav')?.classList.toggle('scrolled',scrollY>20),{passive:true});
  const reveal=()=>$$('.reveal').forEach(el=>{if(el.getBoundingRect){}}); // reveal observer initialized after render
}

function loader(){
  const el=$('#loader'),percent=$('.loader-percent');
  let n=0;
  const timer=setInterval(()=>{n+=Math.ceil(Math.random()*8);if(n>=100){n=100;clearInterval(timer);setTimeout(()=>el.classList.add('done'),350)}percent.textContent=n+'%'},55);
}

function route(){
  if(STATIC_DEMO){
    const paymentMatch=location.pathname.match(/^\/pay\/([^/]+)\/?$/);
    if(paymentMatch){renderRemotePaymentPage(paymentMatch[1]);return}
    const ticketMatch=location.pathname.match(/^\/tickets\/([A-Za-z0-9_-]+)\/?$/);
    if(ticketMatch){renderLocalTicketPage(ticketMatch[1]);return}
  }
  const hash=(location.hash||'#home').replace(/^#/,'');
  const s=session();
  if(hash.startsWith('admin/')&&!s?.admin){location.hash='admin-login';return}
  if(hash.startsWith('dashboard/')&&!s?.userId){location.hash='login';return}
  if(hash==='admin-login'||hash==='login'){renderAuth(hash==='admin-login');return}
  if(hash.startsWith('admin/')){renderAdmin(hash.split('/')[1]);return}
  if(hash.startsWith('dashboard/')){renderUser(hash.split('/')[1]);return}
  renderLanding();
}

function publicNav(){
  return `<nav class="nav" id="nav">
    <a class="brand" href="#home"><span class="brand-mark"><i class="fa-solid fa-graduation-cap"></i></span><span class="brand-copy">CampusConnect<small>UNIVERSITY EVENTS</small></span></a>
    <div class="nav-links" id="navLinks"><a href="#home" class="active">Home</a><a href="#events" data-scroll="events">Explore events</a><a href="#categories" data-scroll="categories">Categories</a><a href="#about" data-scroll="about">How it works</a><a href="#dashboard/bookings">My registrations</a></div>
    <div class="nav-actions"><button class="btn btn-outline btn-sm" onclick="location.hash='login'">Student sign in</button><button class="btn btn-primary btn-sm" onclick="location.hash='login'">Create account</button><button class="mobile-menu" id="mobileMenu" aria-label="Open navigation"><i class="fa-solid fa-bars"></i></button></div>
  </nav>`;
}

function eventCard(event){
  const wish=NV.get('wishlist',[]).includes(event.id);
  const category=NV.get('categories',[]).find(item=>item.id===event.category)?.name||event.category;
  const availability=Number(event.available)||0;
  return `<article class="event-card reveal" data-event-id="${event.id}">
    <div class="event-image"><img src="${escapeHtml(event.image)}" alt="${escapeHtml(event.title)}" loading="lazy"><span class="badge">${escapeHtml(category)}</span><button class="wishlist-btn ${wish?'active':''}" data-wish="${event.id}" aria-label="${wish?'Remove from':'Add to'} saved events"><i class="fa-${wish?'solid':'regular'} fa-heart"></i></button></div>
    <div class="event-body"><h3 class="event-title">${escapeHtml(event.title)}</h3><div class="event-meta"><i class="fa-solid fa-calendar"></i>${formatDate(event.date)} · ${escapeHtml(event.startTime)}</div><div class="event-meta"><i class="fa-solid fa-location-dot"></i>${escapeHtml(event.venue)}, ${escapeHtml(event.city)}</div><div class="event-card-bottom"><span class="event-availability ${availability<50?'limited':''}"><i class="fa-solid fa-circle"></i>${availability?`${availability.toLocaleString('en-IN')} places available`:'Registration full'}</span><div class="event-footer"><div class="price">${formatMoney(event.price)} <small>registration fee</small></div><div class="card-actions"><button class="btn btn-outline btn-sm" data-details="${event.id}">Details</button><button class="btn btn-primary btn-sm" data-book="${event.id}" ${availability?'':'disabled'}>Register</button></div></div></div></div>
  </article>`;
}

function renderLanding(){
  const allEvents=events().filter(event=>event.status==='published').slice().sort((a,b)=>new Date(a.date)-new Date(b.date));
  const featured=allEvents.find(event=>event.featured)||allEvents[0];
  const categories=NV.get('categories',[]);
  app.innerHTML=`<div class="campus-portal">${publicNav()}
    <div class="campus-announcement"><span><i class="fa-solid fa-bullhorn"></i> Student life, learning and campus events</span><span>Registration portal <i class="fa-solid fa-arrow-right"></i></span></div>
    <main>
      <section class="hero" id="home">
        <div class="hero-content reveal"><div class="eyebrow">UNIVERSITY EVENTS · STUDENT LIFE</div><h1>Find your place<br>in <span class="gradient-text">campus life.</span></h1><p class="hero-sub">Explore talks, workshops, performances and student-led events. Find the details, reserve your place and keep your registrations together.</p><div class="hero-actions"><button class="btn btn-primary" data-scroll="events">Explore events <i class="fa-solid fa-arrow-right"></i></button><button class="btn btn-outline" onclick="location.hash='login'">Create a student account</button></div><div class="hero-proof"><span><i class="fa-solid fa-calendar-check"></i> ${allEvents.length} upcoming events</span><span><i class="fa-solid fa-ticket"></i> One place for your registrations</span></div></div>
        <div class="hero-stage reveal">${featured?`<img src="${escapeHtml(featured.image)}" alt="${escapeHtml(featured.title)}"><div class="hero-photo-shade"></div><div class="hero-event-card"><span class="hero-event-label"><i class="fa-solid fa-star"></i> FEATURED CAMPUS EVENT</span><h2>${escapeHtml(featured.title)}</h2><p><i class="fa-solid fa-calendar"></i> ${formatDate(featured.date)} · ${escapeHtml(featured.startTime)}</p><p><i class="fa-solid fa-location-dot"></i> ${escapeHtml(featured.venue)}</p><button class="btn btn-primary btn-sm" data-book="${featured.id}">View registration <i class="fa-solid fa-arrow-right"></i></button></div>`:'<div class="hero-event-card"><h2>Campus events</h2><p>New events will appear here.</p></div>'}<span class="hero-stage-badge"><i class="fa-solid fa-circle-check"></i> Registration open</span></div>
      </section>
      <div class="portal-trust-strip"><span><i class="fa-solid fa-magnifying-glass"></i> Discover events</span><span><i class="fa-solid fa-clipboard-check"></i> Register online</span><span><i class="fa-solid fa-ticket"></i> Keep your digital passes together</span></div>
      <section class="section" id="events"><div class="section-head reveal"><div><div class="eyebrow">YOUR CAMPUS CALENDAR</div><h2>Explore upcoming events</h2></div><p>Search by name, location or organizer. Select an event to review its schedule and registration options.</p></div>
        <div class="event-finder"><label class="search-box"><i class="fa-solid fa-magnifying-glass"></i><span class="visually-hidden">Search events</span><input id="publicEventSearch" type="search" placeholder="Search events, venues or organizers"></label><label class="portal-select"><span>Category</span><select id="publicEventCategory"><option value="">All categories</option>${categories.map(category=>`<option value="${escapeHtml(category.id)}">${escapeHtml(category.name)}</option>`).join('')}</select></label><label class="portal-select"><span>Sort by</span><select id="publicEventSort"><option value="date">Soonest first</option><option value="price-low">Lowest fee</option><option value="price-high">Highest fee</option><option value="name">Event name</option></select></label></div>
        <div class="event-results"><strong id="publicEventCount">${allEvents.length} events</strong><span>Registration details are shown on each event card.</span></div>
        <div class="events-grid" id="publicEventGrid">${allEvents.map(eventCard).join('')}</div>
      </section>
      <section class="section section-muted" id="categories"><div class="section-head reveal"><div><div class="eyebrow">FIND YOUR INTEREST</div><h2>Browse by category</h2></div><p>From academic ideas to performances and student clubs, start with what interests you.</p></div><div class="category-grid">${categories.slice(0,8).map(category=>`<article class="category-card reveal" role="button" tabindex="0" data-category="${escapeHtml(category.id)}" style="--accent:${escapeHtml(category.color)}" aria-label="Show ${escapeHtml(category.name)} events"><div class="category-icon"><i class="fa-solid ${escapeHtml(category.icon)}"></i></div><div><h3>${escapeHtml(category.name)}</h3><p>${allEvents.filter(event=>event.category===category.id).length} upcoming events</p></div></article>`).join('')}</div></section>
      <section class="section" id="about"><div class="section-head reveal"><div><div class="eyebrow">SIMPLE BY DESIGN</div><h2>From discovery<br>to your event pass</h2></div><p>Everything students need to plan and manage their participation.</p></div><div class="portal-features">${[
        ['fa-calendar-days','Find the right event','Browse event dates, venues, organizers and registration fees before you decide.'],
        ['fa-bookmark','Save for later','Keep interesting events in your wishlist and return when you are ready.'],
        ['fa-ticket','Manage registrations','Review your bookings and keep digital passes together in your student dashboard.'],
        ['fa-shield-halved','Transparent checkout','Walk through a payment simulation; this portal does not charge real money.']
      ].map((feature,index)=>`<article class="portal-feature reveal"><span class="portal-feature-icon"><i class="fa-solid ${feature[0]}"></i></span><span class="portal-feature-number">0${index+1}</span><h3>${feature[1]}</h3><p>${feature[2]}</p></article>`).join('')}</div><p class="portal-disclaimer"><i class="fa-solid fa-circle-info"></i> Prototype portal: student profiles and registrations are stored in this browser. Payment options are simulations only.</p></section>
      <section class="cta reveal"><div><div class="eyebrow">GET INVOLVED</div><h2>Your next campus<br>experience starts here.</h2><p>Sign in to register, save events and manage your passes.</p><button class="btn btn-primary" onclick="location.hash='login'">Student sign in / register <i class="fa-solid fa-arrow-right"></i></button></div></section>
    </main><footer class="footer"><div class="footer-grid"><div><a class="brand" href="#home"><span class="brand-mark"><i class="fa-solid fa-graduation-cap"></i></span><span class="brand-copy">CampusConnect<small>UNIVERSITY EVENTS</small></span></a><p>One place to discover and register for campus events.</p></div><div><h4>Explore</h4><a href="#events" data-scroll="events">Upcoming events</a><a href="#categories" data-scroll="categories">Event categories</a><a href="#dashboard/bookings">My registrations</a></div><div><h4>Student services</h4><a href="#login">Student sign in</a><a href="#login">Create account</a><a href="#about" data-scroll="about">How registration works</a></div><div><h4>Portal information</h4><p>Generic university portal prototype. Replace this label with your institution’s name and official contact details.</p></div></div><div class="footer-bottom"><span>© 2026 CampusConnect · University Events Portal</span><span>Prototype · No real payments are processed</span></div></footer></div>`;
  bindPublic();
  initReveal();
}

function bindEventCards(root=document){
  $$('[data-wish]',root).forEach(button=>button.onclick=event=>{event.stopPropagation();toggleWish(button.dataset.wish)});
  $$('[data-details], [data-book]',root).forEach(button=>button.onclick=()=>{
    const eventId=button.dataset.details||button.dataset.book;
    if(!session()?.userId){location.hash='login';sessionStorage.setItem('neonverse_pending_event',eventId)}
    else openBooking(eventId);
  });
}

function bindPublic(){
  $('#mobileMenu')?.addEventListener('click',()=>$('#navLinks').classList.toggle('open'));
  $$('[data-scroll]').forEach(link=>link.addEventListener('click',event=>{
    const section=$(`#${link.dataset.scroll}`);
    if(!section)return;
    event.preventDefault();
    section.scrollIntoView({behavior:'smooth',block:'start'});
    $('#navLinks')?.classList.remove('open');
  }));
  bindEventCards(app);
  const drawPublicEvents=()=>{
    const query=$('#publicEventSearch').value.trim().toLocaleLowerCase();
    const category=$('#publicEventCategory').value;
    const sort=$('#publicEventSort').value;
    let filtered=events().filter(event=>event.status==='published'
      &&(!category||event.category===category)
      &&(`${event.title} ${event.venue} ${event.city} ${event.organizer}`.toLocaleLowerCase().includes(query)));
    if(sort==='price-low')filtered.sort((a,b)=>a.price-b.price);
    else if(sort==='price-high')filtered.sort((a,b)=>b.price-a.price);
    else if(sort==='name')filtered.sort((a,b)=>a.title.localeCompare(b.title));
    else filtered.sort((a,b)=>new Date(a.date)-new Date(b.date));
    $('#publicEventCount').textContent=`${filtered.length} ${filtered.length===1?'event':'events'}`;
    $('#publicEventGrid').innerHTML=filtered.length?filtered.map(eventCard).join(''):'<div class="empty-state" style="grid-column:1/-1"><i class="fa-solid fa-calendar-xmark"></i><p>No events match those filters. Try another category or search.</p></div>';
    bindEventCards($('#publicEventGrid'));
    initReveal();
  };
  $('#publicEventSearch').addEventListener('input',drawPublicEvents);
  $('#publicEventCategory').addEventListener('change',drawPublicEvents);
  $('#publicEventSort').addEventListener('change',drawPublicEvents);
  drawPublicEvents();
  $$('[data-category]').forEach(card=>{
    const activate=()=>{
      $('#publicEventCategory').value=card.dataset.category;
      $('#publicEventCategory').dispatchEvent(new Event('change'));
      $$('[data-category]').forEach(category=>category.classList.toggle('active',category===card));
      $('#events').scrollIntoView({behavior:'smooth',block:'start'});
    };
    card.onclick=activate;
    card.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();activate()}};
  });
}

function initReveal(){
  const observer=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('visible');observer.unobserve(entry.target)}})
  },{threshold:.12});
  $$('.reveal').forEach(el=>observer.observe(el));
}
function animateCounts(){
  $$('[data-count]').forEach(el=>{
    const target=Number(el.dataset.count);let n=0;const step=Math.max(1,Math.ceil(target/28));
    const timer=setInterval(()=>{n=Math.min(target,n+step);el.textContent=n.toLocaleString('en-IN');if(n>=target)clearInterval(timer)},35);
  });
}

function toggleWish(eventId){
  const s=session();
  if(!s?.userId){location.hash='login';sessionStorage.setItem('neonverse_pending_event',eventId);toast('Sign in required','Your wishlist will be available after login','');return}
  apiRequest(`/api/events/${encodeURIComponent(eventId)}/wishlist`,{method:'POST',body:'{}'})
    .then(({saved})=>{
      let list=NV.get('wishlist',[]);
      list=saved?[...new Set([...list,eventId])]:list.filter(id=>id!==eventId);
      NV.set('wishlist',list);
      toast(saved?'Saved':'Removed',saved?'Event added to your wishlist':'Event removed from your wishlist',saved?'success':'');
      $$(`[data-wish="${eventId}"]`).forEach(b=>{b.classList.toggle('active',saved);b.innerHTML=`<i class="fa-${saved?'solid':'regular'} fa-heart"></i>`});
    })
    .catch(error=>toast('Wishlist unavailable',error.message,'error'));
}

function renderAuth(isAdmin=false){
  if(isAdmin&&STATIC_DEMO){
    app.innerHTML='<main class="auth-page"><section class="auth-card admin"><a class="brand" href="#home"><span class="brand-mark"><i class="fa-solid fa-graduation-cap"></i></span><span class="brand-copy">CampusConnect<small>UNIVERSITY EVENTS</small></span></a><div class="eyebrow">Organizer access</div><h1>Organizer tools</h1><p class="auth-copy">Event publishing and organizer access require the university’s managed backend. This prototype does not provide administrator access.</p><a class="btn btn-primary" href="#home">BACK TO EVENTS</a></section></main>';
    return;
  }
  app.innerHTML=`<main class="auth-page">${isAdmin?'':'<a class="auth-back btn btn-outline btn-sm" href="#home"><i class="fa-solid fa-arrow-left"></i> Events</a>'}<div class="auth-orb a"></div><div class="auth-orb b"></div>
    <section class="auth-card ${isAdmin?'admin':''}">
      <a class="brand" href="#home"><span class="brand-mark"><i class="fa-solid fa-graduation-cap"></i></span><span class="brand-copy">CampusConnect<small>UNIVERSITY EVENTS</small></span></a>
      <div class="eyebrow">${isAdmin?'Organizer access':'STUDENT EVENT PORTAL'}</div><h1>${isAdmin?'Organizer sign in':'Welcome to campus events'}</h1>
      <p class="auth-copy">${isAdmin?'Sign in with an authorized university organizer account.':STATIC_DEMO?'Prototype account: profile data stays in this browser. Use a test password, not a personal password.':'Sign in to register for events and manage your tickets.'}</p>
      ${isAdmin?'':`<div class="auth-options" style="justify-content:flex-start;gap:8px;margin-bottom:14px"><button class="btn btn-primary btn-sm" id="loginTab">Student sign in</button><button class="btn btn-outline btn-sm" id="registerTab">Create account</button></div>`}
      <form id="authForm" novalidate>${isAdmin?`
        <div class="field"><label for="email">Email address</label><input id="email" type="email" placeholder="Administrator email" required></div>
        <div class="field password-field"><label for="password">Password</label><input id="password" type="password" placeholder="Administrator password" required><button type="button" class="password-toggle" aria-label="Show password"><i class="fa-solid fa-eye"></i></button></div>
        <div class="auth-options"><label><input type="checkbox" id="remember"> Remember me</label></div>`:`
        <div id="registerFields" class="content-hidden"><div class="field"><label for="name">Full name</label><input id="name" type="text" placeholder="Your name"></div><div class="field"><label for="phone">Phone</label><input id="phone" type="tel" placeholder="+91 98765 43210"></div></div>
        <div class="field"><label for="email">Email address</label><input id="email" type="email" placeholder="student@university.edu" required></div>
        <div class="field password-field"><label for="password">Password</label><input id="password" type="password" placeholder="Minimum 8 characters" required><button type="button" class="password-toggle" aria-label="Show password"><i class="fa-solid fa-eye"></i></button></div>`}
        <button class="btn btn-primary" type="submit">${isAdmin?'SIGN IN TO ORGANIZER PORTAL':'CONTINUE TO CAMPUSCONNECT'} <i class="fa-solid fa-arrow-right"></i></button>
      </form>
      ${isAdmin?`<p class="auth-switch">Use the organizer credentials configured for this server.</p>`:`<p class="auth-switch">${STATIC_DEMO?'Prototype only: accounts, registrations and tickets stay in this browser.':'Your registrations and tickets are managed from your student account.'}</p>`}
    </section>`;
  initAuth(isAdmin);
}

function initAuth(isAdmin){
  let registering=false;
  if(!isAdmin){
    $('#loginTab').onclick=()=>{registering=false;$('#registerFields').classList.add('content-hidden');$('#loginTab').className='btn btn-primary btn-sm';$('#registerTab').className='btn btn-outline btn-sm'};
    $('#registerTab').onclick=()=>{registering=true;$('#registerFields').classList.remove('content-hidden');$('#registerTab').className='btn btn-primary btn-sm';$('#loginTab').className='btn btn-outline btn-sm'};
  }
  $('#authForm').onsubmit=async e=>{
    e.preventDefault();const email=$('#email').value.trim().toLowerCase(),password=$('#password').value;
    if(!email||!password){toast('Missing information','Please complete all required fields','error');return}
    try{
      if(registering){
      const name=$('#name').value.trim(),phone=$('#phone').value.trim();
      if(name.length<2||phone.length<7||password.length<8||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){toast('Check your details','Use a valid email and password with 8+ characters','error');return}
        await apiRequest('/api/auth/register',{method:'POST',body:JSON.stringify({name,email,phone,password})});
        await refreshBackendState();
        toast('Account created','Welcome to CampusConnect','success');
      setTimeout(()=>{const pending=sessionStorage.getItem('neonverse_pending_event');sessionStorage.removeItem('neonverse_pending_event');location.hash=pending?'dashboard/explore':'dashboard/overview'},300);return;
      }
      const {user}=await apiRequest('/api/auth/login',{method:'POST',body:JSON.stringify({email,password})});
      await refreshBackendState();
      toast(isAdmin?'Access granted':'Welcome back',isAdmin?'Welcome to the command center':`Hello, ${user.name}`,'success');
      setTimeout(()=>{
        if(isAdmin){location.hash='admin/overview';return}
        const pending=sessionStorage.getItem('neonverse_pending_event');
        sessionStorage.removeItem('neonverse_pending_event');
        location.hash=pending?'dashboard/explore':'dashboard/overview';
      },300);
    }catch(error){toast(isAdmin?'Access denied':'Sign in failed',error.message,'error')}
  };
}

function sidebarLinks(role){
  const links=role==='admin'
    ?[['overview','fa-chart-pie','Dashboard'],['events','fa-calendar-days','Manage Events'],['new-event','fa-plus','Add New Event'],['bookings','fa-ticket','Manage Bookings'],['payments','fa-credit-card','Payments'],['users','fa-users','Manage Users'],['categories','fa-layer-group','Categories'],['analytics','fa-chart-line','Analytics'],['notifications','fa-bell','Notifications'],['settings','fa-gear','Settings']]
    :[['overview','fa-grid-2','Overview'],['explore','fa-compass','Explore Events'],['bookings','fa-ticket','My Bookings'],['tickets','fa-qrcode','My Tickets'],['payments','fa-credit-card','Payment History'],['wishlist','fa-heart','Wishlist'],['notifications','fa-bell','Notifications'],['profile','fa-user','My Profile']];
  return links.map(l=>`<button class="side-link" data-route="${l[0]}"><i class="fa-solid ${l[1]}"></i>${l[2]}</button>`).join('');
}
function dashShell(role,active,title,subtitle,content){
  const s=session();let name=s?.name||'Guest';
  if(role==='user'){const u=users().find(x=>x.id===s?.userId);name=u?.name||name}
  app.innerHTML=`<div class="dashboard"><aside class="sidebar" id="sidebar"><div class="sidebar-brand"><a class="brand" href="#home"><span class="brand-mark"><i class="fa-solid fa-graduation-cap"></i></span><span class="brand-copy">CampusConnect<small>UNIVERSITY EVENTS</small></span></a></div><nav class="sidebar-nav">${sidebarLinks(role)}</nav><div class="sidebar-bottom"><button class="side-link" id="logout"><i class="fa-solid fa-right-from-bracket"></i>Sign out</button></div></aside><main class="dashboard-main"><header class="dash-header"><div><h1>${title}</h1><p>${subtitle}</p></div><div class="header-tools"><button class="icon-button" id="dashNotify" aria-label="Notifications"><i class="fa-solid fa-bell"></i></button><div class="user-menu"><div class="avatar">${escapeHtml(name.charAt(0).toUpperCase())}</div><span>${escapeHtml(name)}</span></div></div></header>${content}</main><nav class="mobile-bottom">${role==='admin'
    ?'<button data-route="overview"><i class="fa-solid fa-chart-pie"></i></button><button data-route="events"><i class="fa-solid fa-calendar-days"></i></button><button data-route="new-event"><i class="fa-solid fa-plus"></i></button><button data-route="users"><i class="fa-solid fa-users"></i></button><button data-route="settings"><i class="fa-solid fa-gear"></i></button>'
    :'<button data-route="overview"><i class="fa-solid fa-grid-2"></i></button><button data-route="explore"><i class="fa-solid fa-compass"></i></button><button data-route="tickets"><i class="fa-solid fa-qrcode"></i></button><button data-route="wishlist"><i class="fa-solid fa-heart"></i></button><button data-route="profile"><i class="fa-solid fa-user"></i></button>'}</nav></div>`;
  $$('[data-route]',app).forEach(b=>b.onclick=()=>location.hash=`${role==='admin'?'admin':'dashboard'}/${b.dataset.route}`);
  $('#logout').onclick=async()=>{
    try{
      await apiRequest('/api/auth/logout',{method:'POST',body:'{}'});
      await refreshBackendState();
      toast('Signed out','You have left the session','success');
      setTimeout(()=>location.hash='home',300);
    }catch(error){toast('Sign out failed',error.message,'error')}
  };
  $('#dashNotify').onclick=()=>location.hash=`${role==='admin'?'admin':'dashboard'}/notifications`;
  $$('.side-link').forEach(b=>b.classList.toggle('active',b.dataset.route===active));
  $$('.mobile-bottom button').forEach(b=>b.classList.toggle('active',b.dataset.route===active));
}

function renderUser(page){
  const s=session();if(!s?.userId){location.hash='login';return}
  const u=users().find(x=>x.id===s.userId);if(!u?.active){NV.set('session',null);location.hash='login';return}
  const view={overview:'renderUserOverview',explore:'renderExplore',bookings:'renderBookings',tickets:'renderTickets',wishlist:'renderWishlist',notifications:'renderNotifications',profile:'renderProfile',payments:'renderPaymentHistory',checkout:'renderCheckout',payment_success:'renderPaymentSuccess',payment_failure:'renderPaymentFailure'}[page]||'renderUserOverview';
  window[view]();
}

function statCard(icon,label,value,trend='+12%',color='#a855f7'){
  return `<article class="stat-card" style="--glow:${color}22"><div class="stat-top"><span>${label}</span><div class="stat-icon"><i class="fa-solid ${icon}"></i></div></div><strong>${value}</strong><span class="trend">${trend} this month</span></article>`;
}
function renderUserOverview(){
  const s=session(),u=users().find(x=>x.id===s.userId),ubs=bookings().filter(b=>b.userId===u.id),now=new Date();
  const upcoming=ubs.filter(b=>b.status==='confirmed'&&events().some(e=>e.id===b.eventId&&new Date(e.date)>=now)).length;
  const completed=ubs.filter(b=>b.status==='confirmed'&&events().some(e=>e.id===b.eventId&&new Date(e.date)<now)).length;
  const wish=NV.get('wishlist',[]).length;
  const content=`<div class="stats-grid">${statCard('fa-ticket','Total bookings',ubs.length,'+18%')}${statCard('fa-calendar-check','Upcoming',upcoming,'+8%')}${statCard('fa-clock','Completed',completed,'+5%')}${statCard('fa-heart','Wishlist',wish,'+21%')}</div>
    <div class="dashboard-grid"><section class="panel"><div class="panel-head"><h3>Upcoming bookings</h3><button class="btn btn-ghost btn-sm" onclick="location.hash='dashboard/bookings'">View all</button></div>${ubs.filter(b=>b.status==='confirmed').slice(0,3).map(b=>miniBooking(b)).join('')||'<div class="empty-state"><i class="fa-solid fa-ticket"></i><p>No upcoming bookings</p></div>'}</section>
    <section class="panel"><div class="panel-head"><h3>Quick actions</h3></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><button class="btn btn-primary" onclick="location.hash='dashboard/explore'"><i class="fa-solid fa-compass"></i>Explore</button><button class="btn btn-outline" onclick="location.hash='dashboard/tickets'"><i class="fa-solid fa-qrcode"></i>Tickets</button><button class="btn btn-outline" onclick="location.hash='dashboard/wishlist'"><i class="fa-solid fa-heart"></i>Wishlist</button><button class="btn btn-outline" onclick="location.hash='dashboard/profile'"><i class="fa-solid fa-user"></i>Profile</button></div></section></div>
    <div class="dashboard-grid" style="margin-top:14px"><section class="panel"><div class="panel-head"><h3>Recommended for you</h3></div>${events().slice(0,3).map(e=>`<div class="mini-event"><img src="${escapeHtml(e.image)}" alt=""><div><h4>${escapeHtml(e.title)}</h4><p>${formatDate(e.date)} · ${escapeHtml(e.city)}</p></div></div>`).join('')}</section><section class="panel"><div class="panel-head"><h3>Recent activity</h3></div>${ubs.slice(-4).reverse().map(b=>`<div class="activity-item"><span class="activity-dot"></span><span>${b.status==='cancelled'?'Cancelled':'Booked'} ${escapeHtml(events().find(e=>e.id===b.eventId)?.title||'event')}</span></div>`).join('')}</section></div>`;
  dashShell('user','overview',`Welcome back, ${escapeHtml(u.name.split(' ')[0])}!`,'Your campus event registrations at a glance.',content);
}
function miniBooking(b){
  const e=events().find(x=>x.id===b.eventId);if(!e)return '';
  return `<div class="mini-event"><img src="${escapeHtml(e.image)}" alt=""><div><h4>${escapeHtml(e.title)}</h4><p>${formatDate(e.date)} · ${escapeHtml(b.ticketType)} · ${b.quantity} ticket(s)</p><span class="status confirmed">${b.status}</span></div></div>`;
}

function renderExplore(){
  const content=`<div class="toolbar"><div class="search-box"><i class="fa-solid fa-magnifying-glass"></i><input id="eventSearch" placeholder="Search events, venues, cities"></div><select id="categoryFilter"><option value="">All categories</option>${NV.get('categories',[]).map(c=>`<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}</select><select id="dateFilter"><option value="">Any date</option><option value="month">This month</option><option value="next">Next month</option></select><select id="priceFilter"><option value="">Any price</option><option value="1000">Under ₹1,000</option><option value="2000">Under ₹2,000</option></select><select id="sortFilter"><option value="newest">Newest</option><option value="price-low">Lowest price</option><option value="price-high">Highest price</option><option value="popular">Popularity</option></select><div class="view-tools"><button id="gridView" class="active"><i class="fa-solid fa-grip"></i></button><button id="listView"><i class="fa-solid fa-list"></i></button></div></div><div class="events-grid" id="exploreGrid">${events().map(eventCard).join('')}</div>`;
  dashShell('user','explore','Explore Events','Find your next unforgettable moment.',content);
  const apply=()=>{
    const q=$('#eventSearch').value.toLowerCase(),cat=$('#categoryFilter').value,price=$('#priceFilter').value,sort=$('#sortFilter').value;
    let es=events().filter(e=>(e.title+' '+e.city+' '+e.venue).toLowerCase().includes(q)&&(!cat||e.category===cat)&&(!price||e.price<Number(price)));
    if(sort==='price-low')es.sort((a,b)=>a.price-b.price);if(sort==='price-high')es.sort((a,b)=>b.price-a.price);if(sort==='popular')es.sort((a,b)=>b.views-a.views);if(sort==='newest')es.sort((a,b)=>new Date(a.date)-new Date(b.date));
    $('#exploreGrid').innerHTML=es.map(eventCard).join('')||'<div class="empty-state" style="grid-column:1/-1"><i class="fa-solid fa-magnifying-glass"></i><p>No experiences match your filters</p></div>';
    bindExploreCards();
  };
  ['eventSearch','categoryFilter','dateFilter','priceFilter','sortFilter'].forEach(id=>$('#'+id).addEventListener(id==='eventSearch'?'input':'change',apply));
  $('#gridView').onclick=()=>{$('#exploreGrid').className='events-grid';$('#gridView').classList.add('active');$('#listView').classList.remove('active')};
  $('#listView').onclick=()=>{$('#exploreGrid').className='events-grid list-view';$('#listView').classList.add('active');$('#gridView').classList.remove('active')};
  bindExploreCards();initReveal();
}
function bindExploreCards(){
  $$('[data-wish]').forEach(b=>b.onclick=e=>{e.stopPropagation();toggleWish(b.dataset.wish);});
  $$('[data-details], [data-book]').forEach(b=>b.onclick=()=>openBooking(b.dataset.details||b.dataset.book));
}

function openBooking(eventId){
  const e=events().find(x=>x.id===eventId);if(!e){toast('Unavailable','This event could not be found','error');return}
  if(e.available<=0){openModal(`<div class="success-modal"><div class="success-icon" style="color:#ff7186;background:rgba(255,113,134,.1)"><i class="fa-solid fa-ban"></i></div><h2>Event sold out</h2><p style="color:var(--muted)">No tickets remain for this experience.</p><button class="btn btn-outline" data-close>Close</button></div>`);return}
  const category=NV.get('categories',[]).find(item=>item.id===e.category)?.name||e.category;
  openModal(`<div class="modal-detail"><button class="icon-button modal-close" data-close><i class="fa-solid fa-xmark"></i></button><div class="detail-image" style="background-image:url('${escapeHtml(e.image)}')"></div><div class="detail-content"><span class="badge" style="position:static">${escapeHtml(category)}</span><h2>${escapeHtml(e.title)}</h2><div class="event-meta"><i class="fa-solid fa-calendar"></i>${formatDate(e.date)} · ${escapeHtml(e.startTime)}–${escapeHtml(e.endTime)}</div><div class="event-meta"><i class="fa-solid fa-location-dot"></i>${escapeHtml(e.venue)}, ${escapeHtml(e.city)}</div><div class="event-meta"><i class="fa-solid fa-users"></i>${e.available.toLocaleString('en-IN')} places available</div><div class="event-meta"><i class="fa-solid fa-building"></i>${escapeHtml(e.organizer)}</div><p class="detail-description">${escapeHtml(e.description)}</p><div class="ticket-options">${e.ticketTypes.map((t,i)=>`<div class="ticket-option ${i===0?'active':''}" data-ticket="${i}"><strong>${escapeHtml(t.name)} pass</strong><span>${formatMoney(t.price)}</span></div>`).join('')}</div><div class="booking-row"><div class="field"><label for="ticketQty">Number of passes</label><input id="ticketQty" type="number" min="1" max="${e.available}" value="1"></div><div class="field"><label for="couponCode">Student event code</label><div class="coupon-row"><input id="couponCode" placeholder="Try CAMPUS10"><button class="btn btn-outline btn-sm" id="applyCoupon">Apply</button></div></div></div><div class="price-breakdown" id="priceBreakdown"></div><button class="btn btn-primary" id="confirmBooking" style="width:100%">CONTINUE TO PAYMENT SIMULATION</button></div></div>`);
  let ticketIndex=0,discount=0;
  const update=()=>{const qty=Math.max(1,Math.min(Number($('#ticketQty').value)||1,e.available));const subtotal=e.ticketTypes[ticketIndex].price*qty;const total=subtotal-discount;$('#priceBreakdown').innerHTML=`<div class="price-line"><span>Tickets × ${qty}</span><span>${formatMoney(subtotal)}</span></div><div class="price-line"><span>Discount</span><span>-${formatMoney(discount)}</span></div><div class="price-line total"><span>Total</span><span>${formatMoney(total)}</span></div>`;return {qty,subtotal,total}};
  $$('.ticket-option').forEach((b,i)=>b.onclick=()=>{$$('.ticket-option').forEach(x=>x.classList.remove('active'));b.classList.add('active');ticketIndex=i;discount=0;$('#couponCode').value='';update()});
  $('#ticketQty').oninput=update;update();
  $('#applyCoupon').onclick=()=>{const code=$('#couponCode').value.trim().toUpperCase();if(code==='CAMPUS10'||code==='WELCOME20'){const {subtotal}=update();discount=code==='CAMPUS10'?subtotal*.1:subtotal*.2;update();toast('Coupon applied',`${code} discount added`,'success')}else{discount=0;update();toast('Invalid coupon','Try CAMPUS10 or WELCOME20','error')}};
  $('#confirmBooking').textContent='PROCEED TO CHECKOUT';
  $('#confirmBooking').onclick=()=>{
    const {qty}=update();
    if(qty>e.available){toast('Too many tickets','Selected quantity exceeds availability','error');return}
    const s=session(),u=users().find(x=>x.id===s.userId);
    if(!u){toast('Sign in required','Please sign in before checkout','error');location.hash='login';closeModal();return}
    const checkout={
      checkoutId:NV.uid('CHK'),eventId:e.id,userId:u.id,ticketType:e.ticketTypes[ticketIndex].name,
      quantity:qty,ticketPricePaise:toPaise(e.ticketTypes[ticketIndex].price),
      couponCode:$('#couponCode').value.trim().toUpperCase()
    };
    checkout.subtotalPaise=checkout.ticketPricePaise*qty;
    const amounts=PaymentService.calculateAmount(checkout.ticketPricePaise,qty,checkout.couponCode);
    Object.assign(checkout,amounts);
    sessionStorage.setItem('neonverse_checkout',JSON.stringify(checkout));
    closeModal();location.hash='dashboard/checkout';
  };
}
function confetti(){for(let i=0;i<70;i++){const c=document.createElement('i');c.className='confetti';c.style.left=(45+Math.random()*10)+'vw';c.style.top='45vh';c.style.background=['#a855f7','#00f5ff','#ff3cac','#39ff88'][i%4];c.style.setProperty('--x',(Math.random()-0.5)*800+'px');c.style.setProperty('--y',(Math.random()*500-100)+'px');document.body.append(c);setTimeout(()=>c.remove(),1800)}}

function readCheckout(){
  try{return JSON.parse(sessionStorage.getItem('neonverse_checkout'))}catch{return null}
}
function renderCheckout(){
  const checkout=readCheckout();
  if(!checkout){toast('Checkout unavailable','Start from an event booking','error');location.hash='dashboard/explore';return}
  const s=session(),event=events().find(e=>e.id===checkout.eventId);
  if(!event||s?.userId!==checkout.userId){toast('Invalid checkout','Please start a new booking','error');location.hash='dashboard/explore';return}
  if(event.available<checkout.quantity){toast('Inventory changed','This quantity is no longer available','error');location.hash='dashboard/explore';return}
  let couponCode=checkout.couponCode||'', amounts=PaymentService.calculateAmount(checkout.ticketPricePaise,checkout.quantity,couponCode);
  Object.assign(checkout,amounts);
  sessionStorage.setItem('neonverse_checkout',JSON.stringify(checkout));
  const u=users().find(x=>x.id===checkout.userId);
  dashShell('user','checkout','Event registration',STATIC_DEMO?'Review your registration and complete a safe payment simulation. No money is charged.':'Review your registration and payment details.',`<div class="checkout-shell">
    <div class="checkout-progress" aria-label="Registration steps"><div class="checkout-step complete"><span>01</span><strong>Event</strong></div><i class="fa-solid fa-chevron-right"></i><div class="checkout-step current"><span>02</span><strong>Payment simulation</strong></div><i class="fa-solid fa-chevron-right"></i><div class="checkout-step"><span>03</span><strong>Event pass</strong></div></div>
    <section class="checkout-order panel"><div class="panel-head"><div><span class="checkout-kicker">REGISTRATION SUMMARY</span><h3>Review your event</h3></div><span class="secure-badge"><i class="fa-solid fa-circle-info"></i> PROTOTYPE</span></div>
      <div class="checkout-event"><img src="${escapeHtml(event.image)}" alt="${escapeHtml(event.title)}"><div><span class="badge" style="position:static">${escapeHtml(event.category)}</span><h2>${escapeHtml(event.title)}</h2><p><i class="fa-solid fa-calendar"></i> ${formatDate(event.date)} · ${escapeHtml(event.startTime)}</p><p><i class="fa-solid fa-location-dot"></i> ${escapeHtml(event.venue)}, ${escapeHtml(event.city)}</p></div></div>
      <div class="checkout-ticket-row"><span class="checkout-ticket-icon"><i class="fa-solid fa-ticket"></i></span><div><strong>${escapeHtml(checkout.ticketType)} ticket</strong><small>${checkout.quantity} ${checkout.quantity===1?'ticket':'tickets'} reserved for checkout</small></div><span class="checkout-quantity">× ${checkout.quantity}</span></div>
      <div id="checkoutTotals"></div>
    </section>
    <section class="checkout-payment panel"><div class="panel-head"><div><span class="checkout-kicker">02 · PAYMENT SIMULATION</span><h3>Select a test method</h3></div><span class="demo-label"><i class="fa-solid fa-flask"></i> NO REAL CHARGE</span></div>
      <div class="payment-methods"><button class="payment-method active" data-method="UPI" aria-pressed="true"><i class="fa-solid fa-mobile-screen"></i><span class="method-name">UPI simulation</span><small>Cross-device demo</small></button><button class="payment-method" data-method="NETBANKING" aria-pressed="false"><i class="fa-solid fa-building-columns"></i><span class="method-name">Net banking</span><small>Choose a sample bank</small></button><button class="payment-method" data-method="WALLET" aria-pressed="false"><i class="fa-solid fa-wallet"></i><span class="method-name">Campus wallet</span><small>Simulated balance</small></button></div>
      <div class="coupon-entry"><label for="checkoutCoupon"><i class="fa-solid fa-tag"></i> Student event code</label><div class="coupon-row"><input id="checkoutCoupon" value="${escapeHtml(couponCode)}" placeholder="Try CAMPUS10 or WELCOME20"><button class="btn btn-outline btn-sm" id="applyCheckoutCoupon">Apply</button></div></div>
      <div id="paymentForm"></div>
      <div class="demo-scenario"><label for="demoScenario"><i class="fa-solid fa-sliders"></i> Simulation outcome</label><select id="demoScenario"><option value="SUCCESS">Approve test payment</option><option value="FAIL">Simulate a decline</option><option value="CANCEL">Simulate cancellation</option></select></div>
      <button class="btn btn-primary checkout-pay" id="payNow"><span><i class="fa-solid fa-play"></i> COMPLETE SIMULATION</span><strong id="payAmount"></strong></button>
      <p class="payment-disclaimer"><i class="fa-solid fa-circle-info"></i> This is a payment-flow prototype. Do not enter real payment details; no bank is contacted and no money is moved.</p>
    </section>
  </div><div id="processingOverlay" class="processing-overlay"><div class="processing-card"><div class="processing-ring"></div><h3>Processing payment</h3><p>Confirming your demo transaction…</p></div></div>`);
  let method='UPI',sharedSession=null,pollTimer=null,polling=false,paymentStarting=false;
  let sessionSync=Promise.resolve();
  const formatMoneyPaise=p=>PaymentService.money(p).toLocaleString('en-IN',{style:'currency',currency:'INR'});
  const updateTotals=()=>{$('#checkoutTotals').innerHTML=`<div class="checkout-line"><span>Registration subtotal</span><strong>${formatMoneyPaise(checkout.subtotalPaise)}</strong></div><div class="checkout-line discount"><span>Discount${checkout.couponCode?' · '+checkout.couponCode:''}</span><strong>-${formatMoneyPaise(checkout.discountPaise)}</strong></div><div class="checkout-line"><span>Tax (18%)</span><strong>${formatMoneyPaise(checkout.taxPaise)}</strong></div><div class="checkout-line grand-total"><span>Simulated total</span><strong>${formatMoneyPaise(checkout.finalAmountPaise)}</strong></div>`;$('#payAmount').textContent=formatMoneyPaise(checkout.finalAmountPaise)};
  const sharedSessionDetails=()=>({
    checkoutId:checkout.checkoutId,eventName:event.title,eventDate:event.date,eventTime:event.startTime,
    venue:event.venue,city:event.city,ticketType:checkout.ticketType,quantity:checkout.quantity,
    amountPaise:checkout.finalAmountPaise
  });
  const syncSharedSession=()=>{
    const operation=sessionSync.then(async()=>{
      if(!sharedSession)sharedSession=await sharedPaymentRequest('/api/payment-sessions','POST',sharedSessionDetails());
      else await sharedPaymentRequest(`/api/payment-sessions/${encodeURIComponent(sharedSession.token)}`,'PUT',sharedSessionDetails());
      return sharedSession;
    });
    sessionSync=operation.catch(()=>null);
    return operation;
  };
  const runDemoPayment=async(paymentMethod,details)=>{
    const button=$('#payNow');
    if(paymentStarting||!button)return;
    paymentStarting=true;
    button.disabled=true;button.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> PROCESSING';
    $('#processingOverlay').classList.add('active');
    try{
      await new Promise(resolve=>setTimeout(resolve,1500));
      const result=await apiRequest('/api/checkout',{
        method:'POST',
        body:JSON.stringify({
          checkoutId:checkout.checkoutId,eventId:checkout.eventId,ticketType:checkout.ticketType,quantity:checkout.quantity,
          couponCode:checkout.couponCode,paymentMethod,details
        })
      });
      await refreshBackendState();
      $('#processingOverlay').classList.remove('active');
      clearInterval(pollTimer);pollTimer=null;
      if(result.status==='SUCCESS'){
        sessionStorage.setItem('neonverse_payment_result',JSON.stringify({
          transactionId:result.transactionId,bookingId:result.booking.id,status:result.status
        }));
        location.hash='dashboard/payment_success';
      }else{
        sessionStorage.setItem('neonverse_payment_result',JSON.stringify({
          transactionId:result.transactionId,status:result.status,reason:result.reason
        }));
        location.hash='dashboard/payment_failure';
      }
    }catch(error){
      paymentStarting=false;
      $('#processingOverlay').classList.remove('active');
      button.disabled=false;
      button.innerHTML='RETRY SIMULATION';
      toast('Simulation could not be completed',error.message,'error');
    }
  };
  const pollSharedPayment=async()=>{
    if(polling||paymentStarting||!sharedSession)return;
    polling=true;
    try{
      const state=await sharedPaymentRequest(`/api/payment-sessions/${encodeURIComponent(sharedSession.token)}`);
      if(state.status==='paid'){
        clearInterval(pollTimer);pollTimer=null;
        const status=$('#upiQrStatus');
        if(status)status.textContent='Payment confirmed. Preparing your ticket…';
        await runDemoPayment('UPI',{demoScenario:'SUCCESS',upiId:'demo@upi'});
      }
    }catch(error){
      if(/expired|invalid/i.test(error.message)){
        clearInterval(pollTimer);pollTimer=null;
        const status=$('#upiQrStatus');
        if(status)status.textContent='This payment link expired. Refresh checkout to create a new one.';
      }else{
        const status=$('#upiQrStatus');
        if(status)status.textContent='Reconnecting to payment confirmation…';
      }
    }finally{polling=false}
  };
  const updatePaymentQr=async()=>{
    if(!STATIC_DEMO){
      renderQrCode($('#upiQr'),`CAMPUSCONNECT-PAYMENT-SIMULATION|${checkout.checkoutId}|INR|${checkout.finalAmountPaise}|${$('#upiId').value.trim()||'student@campus.demo'}`,128);
      return;
    }
    const qr=$('#upiQr'),status=$('#upiQrStatus');
    if(!qr||!status)return;
    qr.style.display='grid';
    status.textContent='Preparing a cross-device simulation link…';
    try{
      const session=await syncSharedSession();
      const paymentUrl=new URL(`/pay/${session.token}`,location.origin).href;
      renderQrCode(qr,paymentUrl,128);
      status.textContent='Scan on another device to confirm this simulation. No money will be charged.';
      const link=$('#upiPaymentLink');
      if(link){link.href=paymentUrl;link.hidden=false}
      if(!pollTimer)pollTimer=setInterval(()=>{void pollSharedPayment()},2500);
    }catch(error){
      qr.replaceChildren();
      qr.style.display='none';
      status.textContent=error.message;
      const link=$('#upiPaymentLink');
      if(link)link.hidden=true;
    }
  };
  const renderPaymentForm=()=>{
    if(method==='UPI') {
      $('#paymentForm').innerHTML=`<div class="upi-layout"><div class="upi-form"><div class="field"><label for="upiId">Sample UPI ID</label><input id="upiId" value="student@campus.demo"></div><p class="upi-hint">This sample value is only for the simulation. It is not sent to a payment provider.</p><button class="btn btn-outline" id="verifyUpi"><i class="fa-solid fa-circle-check"></i> Validate sample ID</button></div><div class="upi-qr"><div class="qr-caption"><i class="fa-solid fa-qrcode"></i><strong>${STATIC_DEMO?'Scan to continue':'Simulation QR'}</strong></div><div id="upiQr" class="qr-code"></div><small id="upiQrStatus" role="status">${STATIC_DEMO?'Preparing a cross-device simulation link…':'Prototype reference only'}</small>${STATIC_DEMO?'<a id="upiPaymentLink" class="upi-payment-link" target="_blank" rel="noopener" hidden>Open simulation page</a>':''}</div></div>`;
      void updatePaymentQr();
    }
    if(method==='NETBANKING') $('#paymentForm').innerHTML=`<div class="bank-grid">${['SBI','HDFC Bank','ICICI Bank','Axis Bank','Kotak Mahindra Bank'].map((b,i)=>`<button class="bank-option ${i===0?'active':''}" data-bank="${b}">${b}</button>`).join('')}</div>`;
    if(method==='WALLET') $('#paymentForm').innerHTML=`<div class="wallet-card"><i class="fa-solid fa-wallet"></i><div><span>Sample campus wallet balance</span><strong>${PaymentService.DEMO_WALLET_BALANCE.toLocaleString('en-IN',{style:'currency',currency:'INR'})}</strong></div></div>`;
  };
  updateTotals();renderPaymentForm();
  $('#applyCheckoutCoupon').onclick=()=>{
    couponCode=$('#checkoutCoupon').value.trim().toUpperCase();
    amounts=PaymentService.calculateAmount(checkout.ticketPricePaise,checkout.quantity,couponCode);
    if(!amounts.couponCode){toast('Invalid event code','Try CAMPUS10, WELCOME20 or FEST50','error');couponCode=''}
    else toast('Coupon applied',`${amounts.couponCode} discount added`,'success');
    Object.assign(checkout,amounts,{couponCode:amounts.couponCode});sessionStorage.setItem('neonverse_checkout',JSON.stringify(checkout));updateTotals();
    if(method==='UPI')void updatePaymentQr();
  };
  const bindMethodExtras=()=>{
    if(method==='UPI') $('#verifyUpi').onclick=()=>{$('#verifyUpi').innerHTML='<i class="fa-solid fa-check"></i> Sample ID validated';$('#verifyUpi').disabled=true};
    $$('.bank-option').forEach(b=>b.onclick=()=>{$$('.bank-option').forEach(x=>x.classList.remove('active'));b.classList.add('active')});
  };
  $$('.payment-method').forEach(button=>button.onclick=()=>{$$('.payment-method').forEach(b=>{b.classList.remove('active');b.setAttribute('aria-pressed','false')});button.classList.add('active');button.setAttribute('aria-pressed','true');method=button.dataset.method;renderPaymentForm();bindMethodExtras()});
  bindMethodExtras();
  $('#payNow').onclick=()=>{
    let details={demoScenario:$('#demoScenario').value};
    if(method==='UPI')details={...details,upiId:$('#upiId')?.value};
    if(method==='NETBANKING')details={...details,bank:$('.bank-option.active')?.dataset.bank};
    void runDemoPayment(method,details);
  };
}

function renderPaymentSuccess(){
  let result;
  try{result=JSON.parse(sessionStorage.getItem('neonverse_payment_result'))}catch{}
  if(!result||result.status!=='SUCCESS'||!result.bookingId){toast('Invalid success page','Complete a successful payment first','error');location.hash='dashboard/explore';return}
  const payment=PaymentService.getPayments().find(p=>p.transactionId===result.transactionId&&p.paymentStatus==='SUCCESS');
  const booking=bookings().find(b=>b.id===result.bookingId&&b.userId===session().userId);
  if(!payment||!booking){toast('Transaction unavailable','This result could not be verified','error');location.hash='dashboard/explore';return}
  const event=events().find(e=>e.id===booking.eventId);
  dashShell('user','payments','Registration confirmed','Your simulated checkout is complete; your event pass is ready.',`<div class="payment-result success-result"><div class="success-orb"></div><div class="success-icon"><i class="fa-solid fa-check"></i></div><div class="eyebrow">SIMULATION COMPLETE</div><h1>Your registration is confirmed.</h1><p>This simulated payment confirmed your event registration. No real money was charged.</p><div class="payment-result-grid"><div><span>Registration ID</span><strong>${escapeHtml(booking.id)}</strong></div><div><span>Simulation reference</span><strong>${escapeHtml(payment.transactionId)}</strong></div><div><span>Event</span><strong>${escapeHtml(event?.title||booking.eventName)}</strong></div><div><span>Passes</span><strong>${booking.quantity} × ${escapeHtml(booking.ticketType)}</strong></div><div><span>Simulated total</span><strong>${formatMoney(booking.total)}</strong></div><div><span>Test method</span><strong>${escapeHtml(payment.paymentMethod)}</strong></div></div><div class="payment-result-actions"><button class="btn btn-primary" onclick="location.hash='dashboard/tickets'">VIEW EVENT PASSES</button><button class="btn btn-outline" id="downloadLastTicket"><i class="fa-solid fa-download"></i>DOWNLOAD PASS</button><button class="btn btn-ghost" onclick="location.hash='dashboard/overview'">BACK TO EVENT HUB</button></div></div>`);
  confetti();
  $('#downloadLastTicket').onclick=()=>openTicket(booking.id);
}

function renderPaymentFailure(){
  let result;
  try{result=JSON.parse(sessionStorage.getItem('neonverse_payment_result'))}catch{}
  if(!result||result.status==='SUCCESS'||!result.transactionId){toast('Invalid payment result','No failed transaction was found','error');location.hash='dashboard/explore';return}
  dashShell('user','payments','Simulation not completed','No event pass was issued and no places were deducted.',`<div class="payment-result failure-result"><div class="failure-icon"><i class="fa-solid fa-xmark"></i></div><div class="eyebrow">SIMULATION NOT COMPLETED</div><h1>The test payment did not go through.</h1><p>${escapeHtml(result.reason||'The simulated payment was declined.')}</p><div class="payment-result-grid"><div><span>Simulation reference</span><strong>${escapeHtml(result.transactionId)}</strong></div><div><span>Test status</span><strong>${escapeHtml(result.status)}</strong></div></div><div class="payment-result-actions"><button class="btn btn-primary" id="retryCheckout">RETRY SIMULATION</button><button class="btn btn-outline" onclick="location.hash='dashboard/checkout'">CHANGE TEST METHOD</button><button class="btn btn-ghost" onclick="location.hash='dashboard/explore'">RETURN TO EVENTS</button></div></div>`);
  $('#retryCheckout').onclick=()=>location.hash='dashboard/checkout';
}

function renderPaymentHistory(){
  const s=session();
  const content=`<div class="toolbar"><button class="btn btn-primary btn-sm" data-payment-filter="ALL">All</button><button class="btn btn-outline btn-sm" data-payment-filter="SUCCESS">Successful</button><button class="btn btn-outline btn-sm" data-payment-filter="FAILED">Failed</button><button class="btn btn-outline btn-sm" data-payment-filter="CANCELLED">Cancelled</button></div><div class="panel"><div class="table-wrap"><table class="table"><thead><tr><th>Transaction</th><th>Event</th><th>Amount</th><th>Method</th><th>Date</th><th>Status</th><th></th></tr></thead><tbody id="paymentHistoryRows"></tbody></table></div></div>`;
  dashShell('user','payments','Payment simulations','A record of completed and test transactions. No real money is charged.',content);
  const draw=filter=>{
    const rows=PaymentService.getPaymentHistory(s.userId).filter(p=>filter==='ALL'||p.paymentStatus===filter).slice().reverse();
    $('#paymentHistoryRows').innerHTML=rows.map(p=>{const event=events().find(e=>e.id===p.eventId);return `<tr><td>${escapeHtml(p.transactionId)}</td><td>${escapeHtml(event?.title||'Unknown event')}</td><td>${formatMoney(PaymentService.money(p.amount))}</td><td>${escapeHtml(p.paymentMethod)}</td><td>${new Date(p.createdAt).toLocaleDateString('en-IN')}</td><td><span class="status ${p.paymentStatus==='SUCCESS'?'confirmed':p.paymentStatus==='FAILED'?'cancelled':'pending'}">${escapeHtml(p.paymentStatus)}</span></td><td><button class="btn btn-outline btn-sm" data-payment-detail="${p.transactionId}">Details</button></td></tr>`}).join('')||'<tr><td colspan="7">No transactions found</td></tr>';
    $$('[data-payment-detail]').forEach(b=>b.onclick=()=>{const p=rows.find(x=>x.transactionId===b.dataset.paymentDetail);openModal(`<div class="success-modal" style="text-align:left"><h2>Transaction details</h2><div class="detail-description"><p><strong>Transaction:</strong> ${escapeHtml(p.transactionId)}</p><p><strong>Status:</strong> ${escapeHtml(p.paymentStatus)}</p><p><strong>Amount:</strong> ${formatMoney(PaymentService.money(p.amount))}</p><p><strong>Method:</strong> ${escapeHtml(p.paymentMethod)}</p><p><strong>Booking:</strong> ${escapeHtml(p.bookingId||'Not issued')}</p><p><strong>Demo result:</strong> ${escapeHtml(p.reason||'No failure reason')}</p></div><button class="btn btn-outline" data-close>Close</button></div>`)});
  };
  $$('[data-payment-filter]').forEach(b=>b.onclick=()=>{$$('[data-payment-filter]').forEach(x=>x.className='btn btn-outline btn-sm');b.className='btn btn-primary btn-sm';draw(b.dataset.paymentFilter)});
  draw('ALL');
}

function renderBookings(){
  const s=session(),bs=bookings().filter(b=>b.userId===s.userId);
  const tabs=[['upcoming','Upcoming'],['past','Past'],['cancelled','Cancelled']];
  const content=`<div class="toolbar">${tabs.map(t=>`<button class="btn ${t[0]==='upcoming'?'btn-primary':'btn-outline'} btn-sm" data-tab="${t[0]}">${t[1]}</button>`).join('')}</div><div id="bookingContent"></div>`;
  dashShell('user','bookings','My registrations','Manage your event registrations and passes.',content);
  const renderTab=tab=>{
    let list=bs.filter(b=>{
      const e=events().find(x=>x.id===b.eventId);
      if(tab==='cancelled')return b.status==='cancelled';
      if(tab==='past')return b.status==='confirmed'&&e&&new Date(e.date)<new Date();
      return b.status==='confirmed'&&e&&new Date(e.date)>=new Date();
    });
    $('#bookingContent').innerHTML=list.length?`<div class="panel"><div class="table-wrap"><table class="table"><thead><tr><th>Event</th><th>Booking</th><th>Tickets</th><th>Total</th><th>Status</th><th></th></tr></thead><tbody>${list.map(b=>{const e=events().find(x=>x.id===b.eventId);return `<tr><td><strong>${escapeHtml(e?.title||'Unknown event')}</strong><br><span style="color:var(--muted)">${e?formatDate(e.date):''}</span></td><td>${b.id}</td><td>${b.quantity} × ${escapeHtml(b.ticketType)}</td><td>${formatMoney(b.total)}</td><td><span class="status ${b.status}">${b.status}</span></td><td><button class="btn btn-outline btn-sm" data-ticket="${b.id}">Ticket</button>${b.status==='confirmed'?`<button class="btn btn-danger btn-sm" data-cancel="${b.id}" style="margin-left:6px">Cancel</button>`:''}</td></tr>`}).join('')}</tbody></table></div></div>`:'<div class="empty-state"><i class="fa-solid fa-ticket"></i><p>No bookings in this view</p></div>';
    $$('[data-ticket]').forEach(b=>b.onclick=()=>openTicket(b.dataset.ticket));
    $$('[data-cancel]').forEach(b=>b.onclick=()=>confirmAction('Cancel this booking and restore its ticket inventory?',()=>cancelBooking(b.dataset.cancel)));
  };
  $$('[data-tab]').forEach(b=>b.onclick=()=>{$$('[data-tab]').forEach(x=>x.className='btn btn-outline btn-sm');b.className='btn btn-primary btn-sm';renderTab(b.dataset.tab)});
  renderTab('upcoming');
}
async function cancelBooking(id){
  try{
    await apiRequest(`/api/bookings/${encodeURIComponent(id)}/cancel`,{method:'POST',body:'{}'});
    await refreshBackendState();
    toast('Booking cancelled','Ticket inventory has been restored','success');
    route();
  }catch(error){toast('Cancellation failed',error.message,'error')}
}

function renderTickets(){
  const userId=session()?.userId;
  const ts=NV.get('tickets',[]).filter(t=>{
    const b=bookings().find(x=>x.id===t.bookingId);
    return b&&b.userId===userId&&b.status==='confirmed'&&b.paymentStatus==='SUCCESS'&&t.paymentStatus==='SUCCESS';
  });
  const content=`<div class="events-grid">${ts.map(t=>{const e=events().find(x=>x.id===t.eventId);return `<article class="event-card"><div class="event-image" style="height:150px">${e?.image?`<img src="${escapeHtml(e.image)}" alt="">`:''}<span class="badge">${escapeHtml(t.ticketType)}</span></div><div class="event-body"><h3 class="event-title">${escapeHtml(t.eventName)}</h3><div class="event-meta"><i class="fa-solid fa-calendar"></i>${formatDate(t.eventDate)}</div><div class="event-footer"><span class="status ${t.checkedIn?'confirmed':'active'}">${t.checkedIn?'Checked in':'Valid ticket'}</span><button class="btn btn-primary btn-sm" data-ticket="${escapeHtml(t.id)}">View ticket</button></div></div></article>`}).join('')||'<div class="empty-state" style="grid-column:1/-1"><i class="fa-solid fa-qrcode"></i><p>No digital tickets yet</p></div>'}</div>`;
  dashShell('user','tickets','My Tickets','Your digital pass collection.',content);
  $$('[data-ticket]').forEach(b=>b.onclick=()=>openTicket(b.dataset.ticket));
}
function openTicket(id){
  const s=session(),ticket=NV.get('tickets',[]).find(t=>t.id===id);
  const b=bookings().find(x=>x.id===ticket?.bookingId);
  if(!ticket||!b||b.userId!==s?.userId){toast('Access denied','This booking does not belong to your account','error');return}
  if(b.status!=='confirmed'||b.paymentStatus!=='SUCCESS'||ticket.paymentStatus!=='SUCCESS'){toast('Ticket unavailable','This ticket is not valid for admission','error');return}
  const e=events().find(x=>x.id===ticket.eventId)||ticket;if(!e)return;
  const ticketUrl=new URL(`/tickets/${encodeURIComponent(ticket.id)}`,window.location.origin).href;
  openModal(`<div class="success-modal" style="padding:20px"><div class="ticket"><div class="ticket-main"><div class="ticket-brand"><i class="fa-solid fa-graduation-cap"></i> CampusConnect</div><h2>${escapeHtml(ticket.eventName)}</h2><div class="ticket-info"><div><span>Attendee</span><strong>${escapeHtml(ticket.attendeeName)}</strong></div><div><span>Registration ID</span><strong>${escapeHtml(b.id)}</strong></div><div><span>Pass type</span><strong>${escapeHtml(ticket.ticketType)}</strong></div><div><span>Date & time</span><strong>${formatDate(ticket.eventDate)} · ${escapeHtml(ticket.eventTime)}</strong></div><div><span>Venue</span><strong>${escapeHtml(ticket.venue)}, ${escapeHtml(ticket.city)}</strong></div><div><span>Unique pass ID</span><strong>${escapeHtml(ticket.id)}</strong></div><div><span>Simulation status</span><strong style="color:var(--green)">CONFIRMED</strong></div></div></div><div class="ticket-qr"><div>${e.image?`<img src="${escapeHtml(e.image)}" alt="" style="width:130px;height:70px;object-fit:cover;border-radius:8px;margin-bottom:8px">`:''}<div class="qr-code" id="ticketQr"></div><div class="ticket-number">SCAN TO ${STATIC_DEMO?'VIEW PROTOTYPE PASS':'VERIFY TICKET'}</div></div></div></div><p style="text-align:center;color:var(--muted);font-size:12px">${STATIC_DEMO?'Prototype pass: stored only in this browser; no real payment was taken.':'Event administrators must sign in to check in this ticket.'}</p><div style="display:flex;justify-content:center;gap:10px;margin-top:16px"><button class="btn btn-primary" id="printTicket"><i class="fa-solid fa-print"></i>PRINT / SAVE PDF</button><button class="btn btn-outline" data-close>Close</button></div></div>`);
  renderQrCode($('#ticketQr'),ticketUrl,140);
  $('#printTicket').onclick=()=>window.print();
}

function bindLocalTicketSound(button,status){
  let audioContext;
  button.addEventListener('click',async()=>{
    const AudioContextClass=window.AudioContext||window.webkitAudioContext;
    if(!AudioContextClass){status.textContent='Celebration sound is not supported on this device.';button.disabled=true;return}
    try{
      if(!audioContext)audioContext=new AudioContextClass();
      await audioContext.resume();
      [523.25,659.25,783.99,1046.5,1318.51].forEach((frequency,index)=>{
        const startAt=audioContext.currentTime+index*.12,oscillator=audioContext.createOscillator(),volume=audioContext.createGain();
        oscillator.type='triangle';oscillator.frequency.setValueAtTime(frequency,startAt);
        volume.gain.setValueAtTime(.0001,startAt);volume.gain.linearRampToValueAtTime(.13,startAt+.025);volume.gain.exponentialRampToValueAtTime(.0001,startAt+.5);
        oscillator.connect(volume);volume.connect(audioContext.destination);oscillator.start(startAt);oscillator.stop(startAt+.51);
      });
      status.textContent='Playing celebration sound.';
    }catch(error){
      console.error('Celebration sound could not be played.',error);
      status.textContent='Sound could not be played. Check your device volume and try again.';
    }
  });
}

async function renderRemotePaymentPage(token){
  document.body.classList.add('ticket-verification-page');
  document.title='Confirm simulation · CampusConnect';
  const paymentPath=`/api/payment-sessions/${encodeURIComponent(token)}`;
  const renderError=message=>{
    app.innerHTML=`<main class="ticket-verification"><a class="brand" href="/"><span class="brand-mark"><i class="fa-solid fa-graduation-cap"></i></span><span class="brand-copy">CampusConnect<small>UNIVERSITY EVENTS</small></span></a><section class="ticket-verification-card remote-payment-card"><span class="ticket-verification-status invalid">REGISTRATION SIMULATION</span><h1>Confirmation unavailable</h1><p class="ticket-verification-message">${escapeHtml(message)}</p><a class="btn btn-outline" href="/">Back to campus events</a></section></main>`;
  };
  const renderDetails=(details,paid)=>{
    app.innerHTML=`<main class="ticket-verification"><a class="brand" href="/"><span class="brand-mark"><i class="fa-solid fa-graduation-cap"></i></span><span class="brand-copy">CampusConnect<small>UNIVERSITY EVENTS</small></span></a><section class="ticket-verification-card remote-payment-card ${paid?'ticket-success-card':''}">
      ${paid?`<div class="celebration-confetti" aria-hidden="true">${'<span></span>'.repeat(16)}</div><div class="success-mark" aria-hidden="true"><i class="fa-solid fa-check"></i></div>`:''}
      <span class="ticket-verification-status ${paid?'valid':'invalid'}">${paid?'REGISTRATION CONFIRMED':'PAYMENT SIMULATION'}</span>
      <h1>${paid?'You’re all set!':'Review this registration'}</h1>
      <p class="ticket-verification-message">${paid?'Simulation confirmed. Return to the registration device to view your event pass.':'Review the event details and confirm this payment simulation. No money will be charged.'}</p>
      <dl class="ticket-verification-details">
        <div><dt>Event</dt><dd>${escapeHtml(details.eventName)}</dd></div>
        <div><dt>Date and time</dt><dd>${formatDate(details.eventDate)} · ${escapeHtml(details.eventTime)}</dd></div>
        <div><dt>Venue</dt><dd>${escapeHtml(details.venue)}, ${escapeHtml(details.city)}</dd></div>
        <div><dt>Ticket</dt><dd>${escapeHtml(details.ticketType)} × ${details.quantity}</dd></div>
        <div><dt>Total</dt><dd>${PaymentService.money(details.amountPaise).toLocaleString('en-IN',{style:'currency',currency:'INR'})}</dd></div>
      </dl>
      ${paid?'<button class="btn btn-primary" id="remotePaymentDone">RETURN TO EVENTS</button>':'<button class="btn btn-primary" id="confirmRemotePayment">CONFIRM SIMULATION</button>'}
      <p class="remote-payment-note">Prototype only. This action does not contact a bank or move money.</p>
      <p class="remote-payment-status" id="remotePaymentStatus" role="status" aria-live="polite"></p>
    </section></main>`;
    if(paid){
      confetti();
      $('#remotePaymentDone').onclick=()=>{location.href='/'};
      return;
    }
    $('#confirmRemotePayment').onclick=async()=>{
      const button=$('#confirmRemotePayment'),status=$('#remotePaymentStatus');
      button.disabled=true;
      button.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> PROCESSING';
      status.textContent='Confirming this simulation…';
      try{
        const result=await sharedPaymentRequest(paymentPath,'POST');
        if(result.status!=='paid')throw new Error('The payment confirmation was not recorded.');
        renderDetails(result.details,true);
      }catch(error){
        button.disabled=false;
        button.textContent='TRY AGAIN';
        status.textContent=error.message;
      }
    };
  };
  try{
    const result=await sharedPaymentRequest(paymentPath);
    renderDetails(result.details,result.status==='paid');
  }catch(error){renderError(error.message)}
}

function renderLocalTicketPage(ticketId){
  document.body.classList.add('ticket-verification-page');
  const ticket=NV.get('tickets',[]).find(item=>item.id===ticketId);
  const booking=ticket&&bookings().find(item=>item.id===ticket.bookingId);
  const valid=Boolean(ticket&&booking&&booking.status==='confirmed'&&booking.paymentStatus==='SUCCESS'&&ticket.paymentStatus==='SUCCESS');
  document.title=valid?'Event pass · CampusConnect':'Pass unavailable · CampusConnect';
  if(!valid){
    app.innerHTML=`<main class="ticket-verification"><a class="brand" href="/"><span class="brand-mark"><i class="fa-solid fa-graduation-cap"></i></span><span class="brand-copy">CampusConnect<small>UNIVERSITY EVENTS</small></span></a><section class="ticket-verification-card"><span class="ticket-verification-status invalid">PROTOTYPE PASS</span><h1>Pass unavailable</h1><p class="ticket-verification-message">This prototype can only find pass details in the browser that created them. A managed university backend is required to verify tickets across devices.</p><a class="btn btn-outline" href="/">Back to campus events</a></section></main>`;
    return;
  }

  app.innerHTML=`<main class="ticket-verification"><a class="brand" href="/"><span class="brand-mark"><i class="fa-solid fa-graduation-cap"></i></span><span class="brand-copy">CampusConnect<small>UNIVERSITY EVENTS</small></span></a><section class="ticket-verification-card ticket-success-card">
    <div class="celebration-confetti" aria-hidden="true">${'<span></span>'.repeat(16)}</div>
    <div class="success-mark" aria-hidden="true"><i class="fa-solid fa-check"></i></div>
    <p class="success-kicker">SIMULATED REGISTRATION CONFIRMED</p>
    <span class="ticket-verification-status valid">PROTOTYPE EVENT PASS</span>
    <h1>You’re registered.</h1>
    <p class="success-subtitle">This pass belongs to a payment simulation and is stored in this browser only.</p>
    <dl class="ticket-verification-details">
      <div><dt>Event</dt><dd>${escapeHtml(ticket.eventName)}</dd></div>
      <div><dt>Ticket type</dt><dd>${escapeHtml(ticket.ticketType)}</dd></div>
      <div><dt>Date and time</dt><dd>${escapeHtml(ticket.eventDate)} · ${escapeHtml(ticket.eventTime)}</dd></div>
      <div><dt>Venue</dt><dd>${escapeHtml(ticket.venue)}, ${escapeHtml(ticket.city)}</dd></div>
      <div><dt>Ticket ID</dt><dd>${escapeHtml(ticket.id)}</dd></div>
    </dl>
    <p class="ticket-verification-message">This is not a real payment or admission credential, and cannot be verified on another device.</p>
    <button class="btn btn-outline celebration-sound" type="button" id="localTicketSound"><i class="fa-solid fa-volume-high" aria-hidden="true"></i> Play celebration sound</button>
    <span class="celebration-sound-status" id="localTicketSoundStatus" role="status" aria-live="polite"></span>
    <a class="btn btn-primary" href="/">Back to events</a>
  </section></main>`;
  bindLocalTicketSound($('#localTicketSound'),$('#localTicketSoundStatus'));
}

function renderWishlist(){
  const ids=NV.get('wishlist',[]),es=events().filter(e=>ids.includes(e.id));
  const content=`<div class="events-grid">${es.map(e=>eventCard(e)).join('')||'<div class="empty-state" style="grid-column:1/-1"><i class="fa-solid fa-heart"></i><p>Your wishlist is waiting for a spark</p><button class="btn btn-primary" onclick="location.hash=\'dashboard/explore\'" style="margin:15px auto 0">Explore events</button></div>'}</div>`;
  dashShell('user','wishlist','Wishlist','The experiences you saved for later.',content);bindExploreCards();
  $$('[data-wish]').forEach(b=>b.onclick=()=>{toggleWish(b.dataset.wish);renderWishlist()});
}

function renderNotifications(){
  const s=session(),ns=NV.get('notifications',[]).filter(n=>n.userId===s.userId);
  const content=`<div class="panel"><div class="panel-head"><h3>Recent notifications</h3><button class="btn btn-outline btn-sm" id="markRead">Mark all read</button></div>${ns.map(n=>`<div class="activity-item" style="border-bottom:1px solid var(--line);padding:16px 0"><span class="activity-dot" style="background:${n.read?'var(--muted)':'var(--cyan)'}"></span><div><strong style="color:#fff">${escapeHtml(n.title)}</strong><p style="margin:4px 0">${escapeHtml(n.message)}</p><span style="font-size:10px">${new Date(n.date).toLocaleDateString()}</span></div></div>`).join('')||'<div class="empty-state"><i class="fa-solid fa-bell"></i><p>You are all caught up</p></div>'}</div>`;
  dashShell('user','notifications','Notifications','Updates from your universe.',content);
  $('#markRead').onclick=async()=>{
    try{
      await apiRequest('/api/notifications/read',{method:'POST',body:'{}'});
      await refreshBackendState();
      toast('All caught up','Notifications marked as read','success');
      renderNotifications();
    }catch(error){toast('Could not update notifications',error.message,'error')}
  };
}

function renderProfile(){
  const s=session(),u=users().find(x=>x.id===s.userId);
  const content=`<div class="panel" style="max-width:720px"><div class="panel-head"><h3>Student profile</h3></div><form id="profileForm"><div style="display:flex;align-items:center;gap:16px;margin-bottom:22px"><div class="avatar" style="width:70px;height:70px;font-size:24px">${escapeHtml(u.name.charAt(0))}</div><div><strong>${escapeHtml(u.name)}</strong><p style="color:var(--muted);font-size:12px;margin:5px 0">CampusConnect student</p></div></div><div class="form-grid"><div class="field"><label>Name</label><input id="profileName" value="${escapeHtml(u.name)}"></div><div class="field"><label>Email</label><input id="profileEmail" type="email" value="${escapeHtml(u.email)}"></div><div class="field"><label>Phone</label><input id="profilePhone" value="${escapeHtml(u.phone)}"></div><div class="field password-field"><label>New password</label><input id="profilePassword" type="password" placeholder="Leave blank to keep current"></div></div><button class="btn btn-primary" type="submit">SAVE PROFILE</button></form></div>`;
  dashShell('user','profile','My Profile','Manage your identity and preferences.',content);
  $('#profileForm').onsubmit=async e=>{
    e.preventDefault();
    const name=$('#profileName').value.trim(),email=$('#profileEmail').value.trim(),phone=$('#profilePhone').value.trim(),password=$('#profilePassword').value;
    if(password&&password.length<8){toast('Weak password','Use at least 8 characters','error');return}
    try{
      await apiRequest('/api/profile',{method:'PUT',body:JSON.stringify({name,email,phone,password})});
      await refreshBackendState();
      toast('Profile updated','Your changes are saved','success');
      route();
    }catch(error){toast('Profile update failed',error.message,'error')}
  };
}

function renderAdmin(page){
  const s=session();if(!s?.admin){location.hash='admin-login';return}
  const view={overview:'renderAdminOverview',events:'renderAdminEvents','new-event':'renderAdminEventForm',bookings:'renderAdminBookings',payments:'renderAdminPayments',users:'renderAdminUsers',categories:'renderAdminCategories',analytics:'renderAdminAnalytics',notifications:'renderAdminNotifications',settings:'renderAdminSettings'}[page]||'renderAdminOverview';
  window[view]();
}
function renderAdminOverview(){
  const es=events(),us=users(),bs=bookings(),revenue=bs.filter(b=>b.status==='confirmed').reduce((n,b)=>n+b.total,0);
  const content=`<div class="stats-grid">${statCard('fa-calendar-days','Total Events',es.length,'+14%', '#a855f7')}${statCard('fa-users','Total Users',us.length,'+9%','#3b82f6')}${statCard('fa-ticket','Total Bookings',bs.length,'+22%','#ff3cac')}${statCard('fa-indian-sign','Total Revenue',formatMoney(revenue),'+18%','#39ff88')}</div>
  <div class="stats-grid" style="grid-template-columns:repeat(2,1fr)">${statCard('fa-satellite-dish','Upcoming Events',es.filter(e=>new Date(e.date)>=new Date()).length,'Live','#00f5ff')}${statCard('fa-hourglass-half','Pending Bookings',bs.filter(b=>b.status==='pending').length,'Review','#ffc147')}</div>
  <div class="chart-grid"><section class="panel chart-panel"><div class="panel-head"><h3>Monthly bookings</h3></div><canvas id="bookingChart"></canvas></section><section class="panel chart-panel"><div class="panel-head"><h3>Category mix</h3></div><canvas id="categoryChart"></canvas></section></div>
  <section class="panel" style="margin-top:14px"><div class="panel-head"><h3>Recent activity</h3></div>${bs.slice(-5).reverse().map(b=>{const e=es.find(x=>x.id===b.eventId);return `<div class="activity-item"><span class="activity-dot"></span><span><strong style="color:#fff">${escapeHtml(users().find(x=>x.id===b.userId)?.name||'Guest')}</strong> booked ${escapeHtml(e?.title||'an event')} · ${formatMoney(b.total)}</span></div>`}).join('')}</section>`;
  dashShell('admin','overview','Command Center','Live operational overview.',content);drawAdminCharts();
}
function drawAdminCharts(){
  if(!window.Chart)return;
  const es=events(),cats=NV.get('categories',[]);
  new Chart($('#bookingChart'),{type:'line',data:{labels:['Jul','Aug','Sep','Oct','Nov','Dec'],datasets:[{label:'Bookings',data:[18,26,22,41,38,bookings().length],borderColor:'#00f5ff',backgroundColor:'rgba(0,245,255,.08)',fill:true,tension:.4}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{grid:{color:'rgba(255,255,255,.05)'},ticks:{color:'#a1a1b5'}},y:{grid:{color:'rgba(255,255,255,.05)'},ticks:{color:'#a1a1b5'}}}}});
  const counts=cats.map(c=>es.filter(e=>e.category===c.id).length);
  new Chart($('#categoryChart'),{type:'doughnut',data:{labels:cats.map(c=>c.name),datasets:[{data:counts,backgroundColor:cats.map(c=>c.color),borderWidth:0}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{color:'#a1a1b5',boxWidth:10,font:{size:10}}}}}});
}

function renderAdminEvents(){
  const content=`<div class="toolbar"><div class="search-box"><i class="fa-solid fa-magnifying-glass"></i><input id="adminEventSearch" placeholder="Search events"></div><button class="btn btn-primary btn-sm" onclick="location.hash='admin/new-event'"><i class="fa-solid fa-plus"></i>Add event</button></div><div class="panel"><div class="table-wrap"><table class="table"><thead><tr><th>Event</th><th>Date</th><th>Inventory</th><th>Status</th><th>Featured</th><th>Actions</th></tr></thead><tbody id="adminEventRows">${events().map(e=>adminEventRow(e)).join('')}</tbody></table></div></div>`;
  dashShell('admin','events','Manage Events','Create, publish, and refine every experience.',content);
  $('#adminEventSearch').oninput=e=>{$('#adminEventRows').innerHTML=events().filter(x=>(x.title+' '+x.city).toLowerCase().includes(e.target.value.toLowerCase())).map(adminEventRow).join('')||'<tr><td colspan="6">No events found</td></tr>';bindAdminEventRows()};
  bindAdminEventRows();
}
function adminEventRow(e){return `<tr><td><strong>${escapeHtml(e.title)}</strong><br><span style="color:var(--muted)">${escapeHtml(e.city)} · ${escapeHtml(e.organizer)}</span></td><td>${formatDate(e.date)}</td><td>${e.available} / ${e.totalTickets}</td><td><span class="status ${e.status}">${e.status}</span></td><td>${e.featured?'Yes':'No'}</td><td><button class="btn btn-outline btn-sm" data-edit="${e.id}" title="Edit"><i class="fa-solid fa-pen"></i></button><button class="btn btn-outline btn-sm" data-toggle="${e.id}" title="Toggle status"><i class="fa-solid fa-eye"></i></button><button class="btn btn-danger btn-sm" data-delete="${e.id}" title="Delete"><i class="fa-solid fa-trash"></i></button></td></tr>`}
function bindAdminEventRows(){
  $$('[data-edit]').forEach(b=>b.onclick=()=>renderAdminEventForm(b.dataset.edit));
  $$('[data-toggle]').forEach(b=>b.onclick=async()=>{
    const event=events().find(x=>x.id===b.dataset.toggle);
    try{
      const status=event.status==='published'?'unpublished':'published';
      await apiRequest(`/api/events/${encodeURIComponent(event.id)}/status`,{method:'PATCH',body:JSON.stringify({status})});
      await refreshBackendState();
      toast('Status updated',`${event.title} is ${status}`,'success');
      renderAdminEvents();
    }catch(error){toast('Status update failed',error.message,'error')}
  });
  $$('[data-delete]').forEach(b=>b.onclick=()=>confirmAction('Delete this event? Events with booking history must be unpublished instead.',async()=>{
    try{
      await apiRequest(`/api/events/${encodeURIComponent(b.dataset.delete)}`,{method:'DELETE'});
      await refreshBackendState();
      toast('Event deleted','The event has been removed','success');
      renderAdminEvents();
    }catch(error){toast('Event could not be deleted',error.message,'error')}
  }));
}

function renderAdminEventForm(eventId){
  const editing=eventId?events().find(e=>e.id===eventId):null;
  const v=(key,fallback='')=>editing?.[key]??fallback;
  const content=`<form id="eventForm" class="panel"><div class="panel-head"><h3>${editing?'Edit experience':'Create new experience'}</h3><button type="button" class="btn btn-outline btn-sm" onclick="location.hash='admin/events'">Cancel</button></div><div class="form-grid">
    <div class="field"><label>Event title</label><input name="title" value="${escapeHtml(v('title'))}" required></div><div class="field"><label>Category</label><select name="category">${NV.get('categories',[]).map(c=>`<option value="${c.id}" ${v('category')===c.id?'selected':''}>${escapeHtml(c.name)}</option>`).join('')}</select></div>
    <div class="field"><label>Event date</label><input name="date" type="date" value="${escapeHtml(v('date'))}" required></div><div class="field"><label>Start time</label><input name="startTime" type="time" value="${escapeHtml(v('startTime','18:00'))}" required></div>
    <div class="field"><label>End time</label><input name="endTime" type="time" value="${escapeHtml(v('endTime','22:00'))}" required></div><div class="field"><label>Venue</label><input name="venue" value="${escapeHtml(v('venue'))}" required></div>
    <div class="field"><label>City</label><input name="city" value="${escapeHtml(v('city'))}" required></div><div class="field"><label>Organizer</label><input name="organizer" value="${escapeHtml(v('organizer'))}" required></div>
    <div class="field"><label>Ticket price (₹)</label><input name="price" type="number" min="0" value="${v('price',999)}" required></div><div class="field"><label>Total tickets</label><input name="totalTickets" type="number" min="1" value="${v('totalTickets',500)}" required></div>
    <div class="field"><label>Status</label><select name="status"><option value="published" ${v('status','published')==='published'?'selected':''}>Published</option><option value="draft" ${v('status')==='draft'?'selected':''}>Draft</option><option value="unpublished" ${v('status')==='unpublished'?'selected':''}>Unpublished</option></select></div><div class="field"><label>Image URL</label><input name="image" type="url" value="${escapeHtml(v('image','https://images.unsplash.com/photo-1506157786151-b8491531f063'))}" required></div>
  </div><div class="field"><label>Description</label><textarea name="description" required>${escapeHtml(v('description','An extraordinary live experience.'))}</textarea></div><label style="display:flex;gap:8px;color:var(--muted);font-size:12px;margin:10px 0 20px"><input name="featured" type="checkbox" ${v('featured')?'checked':''}> Featured event</label><button class="btn btn-primary" type="submit">${editing?'SAVE CHANGES':'PUBLISH EVENT'}</button></form>`;
  dashShell('admin',eventId?'events':'new-event',editing?'Edit Event':'Add New Event','Configure the complete experience.',content);
  $('#eventForm').onsubmit=async e=>{
    e.preventDefault();const fd=new FormData(e.currentTarget),data=Object.fromEntries(fd.entries()),price=Number(data.price),total=Number(data.totalTickets);
    if(!data.title.trim()||!data.date||total<1){toast('Check details','Complete required fields and ticket inventory','error');return}
    data.price=price;
    data.totalTickets=total;
    data.featured=fd.has('featured');
    try{
      await apiRequest(editing?`/api/events/${encodeURIComponent(editing.id)}`:'/api/events',{
        method:editing?'PUT':'POST',body:JSON.stringify(data)
      });
      await refreshBackendState();
      toast(editing?'Event updated':'Event created',editing?'Changes have been saved':'The new experience is ready','success');
      setTimeout(()=>location.hash='admin/events',300);
    }catch(error){
      toast('Event could not be saved',error.message,'error');
    }
  };
  if(!editing)$('input[name="date"]').value=new Date(Date.now()+86400000*30).toISOString().slice(0,10);
}

function renderAdminBookings(){
  let filter='all';
  const content=`<div class="toolbar"><div class="search-box"><i class="fa-solid fa-magnifying-glass"></i><input id="bookingSearch" placeholder="Search booking or attendee"></div><select id="bookingFilter"><option value="all">All statuses</option><option value="confirmed">Confirmed</option><option value="pending">Pending</option><option value="cancelled">Cancelled</option></select></div><div class="panel"><div class="table-wrap"><table class="table"><thead><tr><th>Attendee</th><th>Event</th><th>Booking</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead><tbody id="adminBookingRows"></tbody></table></div></div>`;
  dashShell('admin','bookings','Manage Bookings','Review, approve, and resolve reservations.',content);
  const draw=()=>{const q=$('#bookingSearch').value.toLowerCase();$('#adminBookingRows').innerHTML=bookings().filter(b=>(filter==='all'||b.status===filter)&&((users().find(u=>u.id===b.userId)?.name||'').toLowerCase().includes(q)||b.id.toLowerCase().includes(q)||events().find(e=>e.id===b.eventId)?.title.toLower().includes(q))).map(b=>{const u=users().find(x=>x.id===b.userId),e=events().find(x=>x.id===b.eventId);return `<tr><td>${escapeHtml(u?.name||'Unknown')}</td><td>${escapeHtml(e?.title||'Deleted event')}</td><td>${b.id}</td><td>${formatMoney(b.total)}</td><td><span class="status ${b.status}">${b.status}</span></td><td>${b.status==='pending'?`<button class="btn btn-primary btn-sm" data-approve="${b.id}">Approve</button>`:''}${b.status!=='cancelled'?`<button class="btn btn-danger btn-sm" data-admin-cancel="${b.id}" style="margin-left:5px">Cancel</button>`:''}</td></tr>`}).join('')||'<tr><td colspan="6">No bookings found</td></tr>';bind()};
  const bind=()=>{$$('[data-approve]').forEach(b=>b.onclick=()=>{const bs=bookings(),x=bs.find(y=>y.id===b.dataset.approve);x.status='confirmed';NV.set('bookings',bs);toast('Booking approved','Status changed to confirmed','success');draw()});$$('[data-admin-cancel]').forEach(b=>b.onclick=()=>confirmAction('Cancel this booking?',()=>{cancelBooking(b.dataset.adminCancel);draw()}))};
  $('#bookingSearch').oninput=draw;$('#bookingFilter').onchange=e=>{filter=e.target.value;draw()};draw();
}

function renderAdminPayments(){
  let statusFilter='ALL', methodFilter='ALL';
  const payments=PaymentService.getPayments();
  const success=payments.filter(p=>p.paymentStatus==='SUCCESS');
  const failed=payments.filter(p=>p.paymentStatus==='FAILED');
  const revenue=success.reduce((sum,p)=>sum+Number(p.amount||0),0);
  const content=`<div class="stats-grid">${statCard('fa-credit-card','Total Transactions',payments.length,'Demo total','#a855f7')}${statCard('fa-circle-check','Successful Payments',success.length,'Simulated','#39ff88')}${statCard('fa-circle-xmark','Failed Payments',failed.length,'Simulated','#ff7186')}${statCard('fa-coins','Successful Value',formatMoney(PaymentService.money(revenue)),'Demo only','#00f5ff')}</div><div class="toolbar"><div class="search-box"><i class="fa-solid fa-magnifying-glass"></i><input id="adminPaymentSearch" placeholder="Transaction or booking ID"></div><select id="adminPaymentStatus"><option value="ALL">All statuses</option><option value="SUCCESS">Successful</option><option value="FAILED">Failed</option><option value="CANCELLED">Cancelled</option></select><select id="adminPaymentMethod"><option value="ALL">All methods</option><option value="CARD">Card</option><option value="UPI">UPI</option><option value="NETBANKING">Net banking</option><option value="WALLET">Demo wallet</option></select><select id="adminPaymentEvent"><option value="ALL">All events</option>${events().map(e=>`<option value="${e.id}">${escapeHtml(e.title)}</option>`).join('')}</select><button class="btn btn-primary" id="exportPayments"><i class="fa-solid fa-download"></i>CSV</button></div><div class="panel"><div class="table-wrap"><table class="table"><thead><tr><th>Transaction</th><th>Booking</th><th>Event</th><th>Amount</th><th>Method</th><th>Status</th><th>Date</th><th></th></tr></thead><tbody id="adminPaymentRows"></tbody></table></div></div><p style="color:var(--muted);font-size:11px;margin-top:12px">All values are simulated demo payments. No real revenue was collected.</p>`;
  dashShell('admin','payments','Payments','Simulated transaction management.',content);
  let eventFilter='ALL';
  const draw=()=>{
    const q=$('#adminPaymentSearch').value.trim().toLowerCase();
    const filtered=PaymentService.getPayments().filter(p=>(statusFilter==='ALL'||p.paymentStatus===statusFilter)&&(methodFilter==='ALL'||p.paymentMethod===methodFilter)&&(eventFilter==='ALL'||p.eventId===eventFilter)&&(p.transactionId.toLowerCase().includes(q)||(p.bookingId||'').toLowerCase().includes(q)));
    $('#adminPaymentRows').innerHTML=filtered.slice().reverse().map(p=>{
      const event=events().find(e=>e.id===p.eventId);
      return `<tr><td>${escapeHtml(p.transactionId)}</td><td>${escapeHtml(p.bookingId||'—')}</td><td>${escapeHtml(event?.title||'Unknown event')}</td><td>${formatMoney(PaymentService.money(p.amount))}</td><td>${escapeHtml(p.paymentMethod)}</td><td><span class="status ${p.paymentStatus==='SUCCESS'?'confirmed':p.paymentStatus==='FAILED'?'cancelled':'pending'}">${escapeHtml(p.paymentStatus)}</span></td><td>${new Date(p.createdAt).toLocaleDateString('en-IN')}</td><td><button class="btn btn-outline btn-sm" data-admin-payment="${p.transactionId}">View</button></td></tr>`;
    }).join('')||'<tr><td colspan="8">No payment transactions found</td></tr>';
    $$('[data-admin-payment]').forEach(b=>b.onclick=()=>{const p=filtered.find(x=>x.transactionId===b.dataset.adminPayment);openModal(`<div class="success-modal" style="text-align:left"><h2>Payment details</h2><div class="detail-description"><p><strong>Transaction:</strong> ${escapeHtml(p.transactionId)}</p><p><strong>Booking:</strong> ${escapeHtml(p.bookingId||'Not created')}</p><p><strong>Status:</strong> ${escapeHtml(p.paymentStatus)}</p><p><strong>Amount:</strong> ${formatMoney(PaymentService.money(p.amount))}</p><p><strong>Payment method:</strong> ${escapeHtml(p.paymentMethod)}</p><p><strong>Masked card:</strong> ${escapeHtml(p.maskedCard||'Not used')}</p><p><strong>Reason:</strong> ${escapeHtml(p.reason||'Successful or pending demo payment')}</p></div><button class="btn btn-outline" data-close>Close</button></div>`)});
  };
  $('#adminPaymentSearch').oninput=draw;
  $('#adminPaymentStatus').onchange=e=>{statusFilter=e.target.value;draw()};
  $('#adminPaymentMethod').onchange=e=>{methodFilter=e.target.value;draw()};
  $('#adminPaymentEvent').onchange=e=>{eventFilter=e.target.value;draw()};
  $('#exportPayments').onclick=()=>{
    const rows=[['Transaction ID','Booking ID','Event','Amount INR','Method','Status','Date'],...PaymentService.getPayments().map(p=>[p.transactionId,p.bookingId||'',events().find(e=>e.id===p.eventId)?.title||'',PaymentService.money(p.amount),p.paymentMethod,p.paymentStatus,p.createdAt])];
    const csv=rows.map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
    const blob=new Blob([csv],{type:'text/csv'}),link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='neonverse-payments.csv';link.click();URL.revokeObjectURL(link.href);
    toast('Payments exported','Demo payment CSV downloaded','success');
  };
  draw();
}

function renderAdminUsers(){
  const content=`<div class="toolbar"><div class="search-box"><i class="fa-solid fa-magnifying-glass"></i><input id="userSearch" placeholder="Search users"></div></div><div class="panel"><div class="table-wrap"><table class="table"><thead><tr><th>User</th><th>Email</th><th>Phone</th><th>Bookings</th><th>Status</th><th>Actions</th></tr></thead><tbody id="adminUserRows"></tbody></table></div></div>`;
  dashShell('admin','users','Manage Users','Accounts and audience activity.',content);
  const draw=()=>{$('#adminUserRows').innerHTML=users().filter(u=>(u.name+' '+u.email).toLowerCase().includes($('#userSearch').value.toLowerCase())).map(u=>`<tr><td><div style="display:flex;align-items:center;gap:8px"><div class="avatar" style="width:32px;height:32px">${escapeHtml(u.name.charAt(0))}</div><strong>${escapeHtml(u.name)}</strong></div></td><td>${escapeHtml(u.email)}</td><td>${escapeHtml(u.phone)}</td><td>${bookings().filter(b=>b.userId===u.id).length}</td><td><span class="status ${u.active?'active':'inactive'}">${u.active?'Active':'Inactive'}</span></td><td><button class="btn btn-outline btn-sm" data-toggle-user="${u.id}">${u.active?'Deactivate':'Activate'}</button><button class="btn btn-danger btn-sm" data-delete-user="${u.id}" style="margin-left:5px">Delete</button></td></tr>`).join('')||'<tr><td colspan="6">No users found</td></tr>';
    $$('[data-toggle-user]').forEach(b=>b.onclick=async()=>{
      const user=users().find(x=>x.id===b.dataset.toggleUser);
      try{
        await apiRequest(`/api/users/${encodeURIComponent(user.id)}/active`,{
          method:'PATCH',body:JSON.stringify({active:!user.active})
        });
        await refreshBackendState();
        toast('Account updated',`${user.name} is now ${user.active?'inactive':'active'}`,'success');
        draw();
      }catch(error){toast('Account update failed',error.message,'error')}
    });
    $$('[data-delete-user]').forEach(b=>b.onclick=()=>confirmAction('Delete this user account? Accounts with booking history must be deactivated instead.',async()=>{
      try{
        await apiRequest(`/api/users/${encodeURIComponent(b.dataset.deleteUser)}`,{method:'DELETE'});
        await refreshBackendState();
        toast('User deleted','The account has been removed','success');
        draw();
      }catch(error){toast('User could not be deleted',error.message,'error')}
    }));
  };
  $('#userSearch').oninput=draw;draw();
}
function renderAdminCategories(){
  const content=`<div class="toolbar"><button class="btn btn-primary btn-sm" id="addCategory"><i class="fa-solid fa-plus"></i>Add category</button></div><div class="category-grid" id="categoryAdminGrid"></div>`;
  dashShell('admin','categories','Categories','Organize the event universe.',content);
  const draw=()=>{$('#categoryAdminGrid').innerHTML=NV.get('categories',[]).map(c=>`<article class="category-card" style="--accent:${c.color}"><div class="category-icon"><i class="fa-solid ${c.icon}"></i></div><div><h3>${escapeHtml(c.name)}</h3><p>${events().filter(e=>e.category===c.id).length} events</p><div style="display:flex;gap:6px;margin-top:12px"><button class="btn btn-outline btn-sm" data-edit-category="${c.id}">Edit</button><button class="btn btn-danger btn-sm" data-delete-category="${c.id}">Delete</button></div></div></article>`).join('');
    $$('[data-edit-category]').forEach(b=>b.onclick=()=>editCategory(b.dataset.editCategory));
    $$('[data-delete-category]').forEach(b=>b.onclick=()=>confirmAction('Delete this category?',async()=>{
      try{
        await apiRequest(`/api/categories/${encodeURIComponent(b.dataset.deleteCategory)}`,{method:'DELETE'});
        await refreshBackendState();
        toast('Category deleted','Category removed','success');
        draw();
      }catch(error){toast('Category could not be deleted',error.message,'error')}
    }));
  };
  $('#addCategory').onclick=()=>editCategory(null);draw();
}
function editCategory(id){
  const cats=NV.get('categories',[]),cat=cats.find(c=>c.id===id);
  openModal(`<div class="success-modal" style="text-align:left;padding:28px"><h2>${cat?'Edit':'Add'} category</h2><div class="field"><label>Name</label><input id="catName" value="${escapeHtml(cat?.name||'')}"></div><div class="field"><label>Color</label><input id="catColor" type="color" value="${cat?.color||'#a855f7'}"></div><div class="field"><label>Icon class</label><input id="catIcon" value="${escapeHtml(cat?.icon||'fa-star')}"></div><div style="display:flex;justify-content:flex-end;gap:8px"><button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" id="saveCategory">Save</button></div></div>`);
  $('#saveCategory').onclick=async()=>{
    const name=$('#catName').value.trim();if(!name)return toast('Name required','Enter a category name','error');
    try{
      await apiRequest(cat?`/api/categories/${encodeURIComponent(cat.id)}`:'/api/categories',{
        method:cat?'PUT':'POST',
        body:JSON.stringify({name,color:$('#catColor').value,icon:$('#catIcon').value})
      });
      await refreshBackendState();
      closeModal();toast('Category saved','The category is updated','success');renderAdminCategories();
    }catch(error){toast('Category could not be saved',error.message,'error')}
  };
}
function renderAdminAnalytics(){
  const content=`<div class="stats-grid">${statCard('fa-chart-line','Revenue',formatMoney(bookings().filter(b=>b.status==='confirmed').reduce((n,b)=>n+b.total,0)),'+18%','#39ff88')}${statCard('fa-ticket','Confirmed',bookings().filter(b=>b.status==='confirmed').length,'+22%','#ff3cac')}${statCard('fa-calendar','Live events',events().filter(e=>e.status==='published').length,'Live','#00f5ff')}${statCard('fa-fire','Top city',events().reduce((a,e)=>{a[e.city]=(a[e.city]||0)+1;return a},{'Mumbai':0})&&'Mumbai','Peak','#a855f7')}</div><div class="chart-grid"><section class="panel chart-panel"><div class="panel-head"><h3>Revenue overview</h3></div><canvas id="revenueChart"></canvas></section><section class="panel chart-panel"><div class="panel-head"><h3>Event categories</h3></div><canvas id="analyticsCategoryChart"></canvas></section></div><div class="toolbar" style="justify-content:flex-end;margin-top:14px"><button class="btn btn-primary" id="exportCsv"><i class="fa-solid fa-download"></i>Export demo report</button></div>`;
  dashShell('admin','analytics','Analytics','Performance across every dimension.',content);
  if(window.Chart){new Chart($('#revenueChart'),{type:'bar',data:{labels:['Jul','Aug','Sep','Oct','Nov','Dec'],datasets:[{label:'Revenue',data:[48000,62000,51000,87000,76000,bookings().reduce((n,b)=>n+b.total,0)],backgroundColor:['#a855f7','#3b82f6','#ff3cac','#00f5ff','#39ff88','#ffc147'],borderRadius:8}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{ticks:{color:'#a1a1b5'},grid:{display:false}},y:{ticks:{color:'#a1a1b5'},grid:{color:'rgba(255,255,255,.05)'}}}}});drawAdminCharts();}
  $('#exportCsv').onclick=()=>{
    const rows=[['Booking ID','Attendee','Event','Status','Total'],...bookings().map(b=>[b.id,users().find(u=>u.id===b.userId)?.name||'',events().find(e=>e.id===b.eventId)?.title||'',b.status,b.total])];
    const csv=rows.map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n'),blob=new Blob([csv],{type:'text/csv'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='neonverse-report.csv';a.click();URL.revokeObjectURL(a.href);toast('Report exported','Demo CSV downloaded','success');
  };
}
function renderAdminNotifications(){
  const ns=NV.get('notifications',[]).filter(n=>n.type==='event'||n.type==='booking'||n.type==='cancellation');
  const content=`<div class="toolbar"><button class="btn btn-primary" id="sendAnnouncement"><i class="fa-solid fa-bullhorn"></i>New announcement</button></div><div class="panel">${ns.slice(0,30).map(n=>`<div class="activity-item" style="border-bottom:1px solid var(--line);padding:16px 0"><span class="activity-dot"></span><div><strong style="color:#fff">${escapeHtml(n.title)}</strong><p style="margin:4px 0;color:var(--muted);font-size:12px">${escapeHtml(n.message)}</p></div></div>`).join('')||'<div class="empty-state">No notifications</div>'}</div>`;
  dashShell('admin','notifications','Notifications','Announce updates and review signals.',content);
  $('#sendAnnouncement').onclick=()=>{
    openModal(`<div class="success-modal" style="text-align:left;padding:28px"><h2>New announcement</h2><div class="field"><label>Title</label><input id="announcementTitle"></div><div class="field"><label>Message</label><textarea id="announcementMessage"></textarea></div><div style="display:flex;justify-content:flex-end;gap:8px"><button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" id="publishAnnouncement">Send</button></div></div>`);
    $('#publishAnnouncement').onclick=async()=>{
      const title=$('#announcementTitle').value.trim(),message=$('#announcementMessage').value.trim();
      if(!title||!message)return toast('Complete announcement','Title and message are required','error');
      try{
        await apiRequest('/api/announcements',{method:'POST',body:JSON.stringify({title,message})});
        await refreshBackendState();
        closeModal();toast('Announcement sent','All users have been notified','success');renderAdminNotifications();
      }catch(error){toast('Announcement could not be sent',error.message,'error')}
    };
  };
}

function renderAdminSettings(){
  const set=NV.get('settings',{});
  const content=`<div class="panel" style="max-width:720px"><div class="panel-head"><h3>Portal settings</h3></div><form id="settingsForm"><div class="form-grid"><div class="field"><label>Portal name</label><input id="portalName" value="${escapeHtml(set.portalName||'CampusConnect')}"></div><div class="field"><label>Organizer profile name</label><input id="adminName" value="${escapeHtml(set.adminName||'Campus Events')}"></div><div class="field"><label>Theme</label><select id="themeSetting"><option value="midnight" ${set.theme==='midnight'?'selected':''}>University navy</option><option value="ultraviolet" ${set.theme==='ultraviolet'?'selected':''}>Campus blue</option></select></div></div><label style="display:flex;gap:8px;color:var(--muted);font-size:12px;margin:12px 0"><input id="emailNotifications" type="checkbox" ${set.emailNotifications?'checked':''}> Email notifications</label><label style="display:flex;gap:8px;color:var(--muted);font-size:12px;margin:12px 0 24px"><input id="bookingAlerts" type="checkbox" ${set.bookingAlerts?'checked':''}> Registration alerts</label><button class="btn btn-primary" type="submit">SAVE SETTINGS</button></form><hr style="border:0;border-top:1px solid var(--line);margin:28px 0"><h3>Prototype data</h3><p style="color:var(--muted);font-size:12px">Reset this browser’s sample events, registrations and profile data.</p><button class="btn btn-danger" id="resetDemo"><i class="fa-solid fa-rotate-left"></i>RESET PROTOTYPE DATA</button></div>`;
  dashShell('admin','settings','Settings','Control the operating environment.',content);
  $('#settingsForm').onsubmit=async e=>{
    e.preventDefault();
    const settings={
      portalName:$('#portalName').value.trim(),adminName:$('#adminName').value.trim(),
      theme:$('#themeSetting').value,emailNotifications:$('#emailNotifications').checked,
      bookingAlerts:$('#bookingAlerts').checked
    };
    try{
      await apiRequest('/api/settings',{method:'PUT',body:JSON.stringify(settings)});
      NV.set('settings',settings);
      toast('Settings saved','Portal preferences updated','success');
    }catch(error){toast('Settings could not be saved',error.message,'error')}
  };
  $('#resetDemo').onclick=()=>confirmAction('Reset users, events, bookings, and preferences to demo defaults?',async()=>{
    try{
      await apiRequest('/api/admin/reset-demo',{method:'POST',body:'{}'});
      await refreshBackendState();
      toast('Demo reset','A fresh universe is ready','success');
      setTimeout(()=>location.hash='admin-login',500);
    }catch(error){toast('Demo reset failed',error.message,'error')}
  });
}

initEffects();
loader();
addEventListener('hashchange',route);
refreshBackendState()
  .then(route)
  .catch(error=>{
    app.innerHTML='<main class="auth-page"><section class="auth-card"><div class="eyebrow">Connection required</div><h1>CampusConnect is offline</h1><p class="auth-copy">Start the event portal server and refresh this page.</p></section></main>';
    console.error('Unable to load application data:',error);
  });
