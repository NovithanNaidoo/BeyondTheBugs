/* Staybnb demo. The real app is ASP.NET Core MVC with SQL Server, which a static
   site cannot run, so this file stands in for its controllers and database.
   Everything lives in this browser's localStorage and is never sent anywhere. */
(function () {
  'use strict';
  var KEY = 'staybnb-demo-v1';
  var CLEANING_FEE = 150, SERVICE_FEE = 100;   // same as BookingController
  var TYPES = ['Apartment', 'Cabin', 'Villa', 'House'];
  var main = document.getElementById('main');
  var nav = document.getElementById('nav');
  var db, notice = '', returnTo = '';

  /* ---------- helpers ---------- */
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return ('0' + n).slice(-2); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function day(offset) { var d = new Date(); d.setDate(d.getDate() + offset); return iso(d); }
  function ago(hours) { return Date.now() - hours * 3600000; }
  function date(s) { return s.replace(/-/g, '/'); }
  function when(ms) { var d = new Date(ms); return date(iso(d)) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function rand(n) { return 'R' + Number(n).toFixed(2); }
  function by(list, id) { return list.filter(function (x) { return x.id === Number(id); })[0]; }
  function userByEmail(e) { e = e.trim().toLowerCase(); return db.users.filter(function (u) { return u.email === e; })[0]; }
  function add(list, row) { row.id = list.reduce(function (m, x) { return Math.max(m, x.id); }, 0) + 1; list.push(row); return row; }
  function me() { return by(db.users, db.me); }
  function is() { var u = me(); return !!u && [].slice.call(arguments).some(function (r) { return u.roles.indexOf(r) > -1; }); }
  function notify(userId, title) { add(db.notifications, { userId: userId, title: title, read: false, at: Date.now() }); }
  function log(userId, action, type) { add(db.logs, { userId: userId, action: action, type: type, at: Date.now() }); }
  function newest(list) { return list.slice().sort(function (a, b) { return b.at - a.at || b.id - a.id; }); }

  /* ---------- sample data ---------- */
  function seed() {
    return {
      me: 0,
      users: [
        { id: 1, email: 'guest@example.com', first: 'Lerato', last: 'Sample', roles: ['Guest'] },
        { id: 2, email: 'host@example.com', first: 'Sam', last: 'Sample', roles: ['Host'] },
        { id: 3, email: 'admin@example.com', first: 'Aisha', last: 'Sample', roles: ['Admin'] },
        { id: 4, email: 'superadmin@example.com', first: 'Pieter', last: 'Sample', roles: ['SuperAdmin'] },
        { id: 5, email: 'newhost@example.com', first: 'Naledi', last: 'Sample', roles: ['Guest'] }
      ],
      properties: [
        { id: 1, title: 'Seaview Apartment', city: 'Durban', type: 'Apartment', price: 950, hostId: 2, address: '1 Example Road, Durban', active: true, image: 'img/apartment.svg', description: 'A bright two-bedroom apartment a short walk from the beachfront, with a balcony that catches the morning sun.', amenities: ['WiFi', 'Parking', 'Balcony'] },
        { id: 2, title: 'Poolside Villa', city: 'Ballito', type: 'Villa', price: 2800, hostId: 2, address: '2 Example Road, Ballito', active: true, image: 'img/villa.svg', description: 'A family villa with a private pool, a covered patio and room for eight.', amenities: ['WiFi', 'Pool', 'Braai area', 'Parking'] },
        { id: 3, title: 'Forest Cabin', city: 'Knysna', type: 'Cabin', price: 1100, hostId: 2, address: '3 Example Road, Knysna', active: true, image: 'img/cabin.svg', description: 'A wooden cabin between the trees with a fireplace for cold evenings.', amenities: ['Fireplace', 'Parking'] },
        { id: 4, title: 'Mountain House', city: 'Cape Town', type: 'House', price: 1900, hostId: 2, address: '4 Example Road, Cape Town', active: true, image: 'img/house.svg', description: 'A three-bedroom house with mountain views and a small garden.', amenities: ['WiFi', 'Garden', 'Parking'] },
        { id: 5, title: 'City Centre Studio', city: 'Johannesburg', type: 'Apartment', price: 720, hostId: 2, address: '5 Example Road, Johannesburg', active: true, image: 'img/studio.svg', description: 'A compact studio high above the city, close to shops and transport.', amenities: ['WiFi', 'Lift'] },
        { id: 6, title: 'Karoo Cottage', city: 'Graaff-Reinet', type: 'House', price: 850, hostId: 5, address: '6 Example Road, Graaff-Reinet', active: false, image: 'img/cottage.svg', description: 'A quiet cottage with a wide stoep and very good stars.', amenities: [] }
      ],
      bookings: [
        { id: 1, propertyId: 1, guestId: 1, from: day(14), to: day(17), total: 3100, status: 'Pending' },
        { id: 2, propertyId: 3, guestId: 1, from: day(-20), to: day(-18), total: 2450, status: 'Approved' }
      ],
      applications: [{ id: 1, userId: 5, propertyId: 6, status: 'Pending', at: ago(20) }],
      messages: [
        { id: 1, from: 1, to: 2, content: 'Hi Sam, is there safe parking at the Seaview Apartment?', read: false, at: ago(5) },
        { id: 2, from: 2, to: 1, content: 'Hi Lerato, the cabin is ready for you. The key is in the box by the door.', read: false, at: ago(480) }
      ],
      notifications: [
        { id: 1, userId: 2, title: 'New booking request for Seaview Apartment', read: false, at: ago(6) },
        { id: 2, userId: 2, title: 'New message from guest@example.com', read: false, at: ago(5) },
        { id: 3, userId: 1, title: 'Your booking for Forest Cabin was approved!', read: false, at: ago(500) }
      ],
      logs: [
        { id: 1, userId: 1, action: 'Booking approved by host', type: 'BookingStatusUpdate', at: ago(500) },
        { id: 2, userId: 5, action: 'Submitted a host application', type: 'HostApplicationSubmitted', at: ago(20) },
        { id: 3, userId: 1, action: 'Booked property #1', type: 'BookingStatusUpdate', at: ago(6) }
      ]
    };
  }
  function load() {
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
    if (!db || !Array.isArray(db.users) || !Array.isArray(db.logs)) { db = seed(); }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* storage blocked or full: keep going in memory */ } }

  /* ---------- shared markup ---------- */
  function empty(text) { return '<div class="text-center py-5"><p class="text-muted">' + text + '</p></div>'; }
  function place(p) { return esc(p.city || p.address); }
  function table(heads, rows) {
    return '<div class="table-responsive"><table class="table"><thead><tr>' + heads.map(function (h) { return '<th scope="col">' + h + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows.map(function (r) { return '<tr><td>' + r.join('</td><td>') + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }
  function act(name, id, css, label, about) {
    return '<button type="button" class="btn btn-sm ' + css + '" data-act="' + name + '" data-id="' + id + '" aria-label="' + esc(label + ': ' + about) + '">' + label + '</button> ';
  }
  function field(name, label, attrs, tag) {
    var id = 'f-' + name, common = 'id="' + id + '" name="' + name + '" class="form-control" ' + (attrs || '');
    return '<div class="mb-3"><label class="form-label" for="' + id + '">' + label + '</label>' +
      (tag === 'textarea' ? '<textarea ' + common + ' rows="4"></textarea>' : '<input ' + common + '>') +
      '<span class="text-danger" data-error="' + name + '"></span></div>';
  }
  function options(selected) {
    return TYPES.map(function (t) { return '<option' + (t === selected ? ' selected' : '') + '>' + t + '</option>'; }).join('');
  }
  function badge(status) {
    var css = { Pending: 'bg-warning text-dark', Approved: 'bg-success', Rejected: 'bg-danger' }[status] || 'bg-secondary';
    return '<span class="badge ' + css + '">' + esc(status) + '</span>';
  }
  function summary() { return '<div class="text-danger mb-2" data-error="" role="alert"></div>'; }
  var photo = field('image', 'Property Photo', 'type="file" accept="image/*"') +
    '<p class="text-muted small">The photo stays in this browser. It is not uploaded.</p>';
  function listingFields() {
    return field('title', 'Title', 'maxlength="100"') + field('description', 'Description', '', 'textarea') +
      field('price', 'Price per night', 'inputmode="decimal"') + field('address', 'Address');
  }

  /* ---------- pages ---------- */
  var pages = {
    '': { title: 'Home', view: function () {
      return '<div class="text-center py-5 px-3 mb-4" style="background-color:#fff5f6;border-radius:12px"><h1 class="display-4 fw-bold" style="color:var(--staybnb-dark-text)">Relax. Unwind. Choose your next stay.</h1>' +
        '<p class="lead text-muted">Find the perfect place, or become a host and start earning.</p><a href="#/properties" class="btn btn-primary btn-lg mt-2">Browse Properties</a></div>' +
        '<div class="row text-center">' + [
          ['🏠 Find a Stay', 'Browse verified properties across South Africa, filtered by city or type.'],
          ['🔑 Become a Host', 'List your property and start welcoming guests in just a few steps.'],
          ['✅ Safe &amp; Verified', 'Every host application is reviewed by our admin team before going live.']
        ].map(function (x) { return '<div class="col-md-4 mb-4"><h2 class="h4">' + x[0] + '</h2><p class="text-muted">' + x[1] + '</p></div>'; }).join('') + '</div>';
    } },

    properties: { title: 'Browse Properties', view: function (id, q) {
      var city = q.get('city') || '', type = q.get('type') || '';
      var found = db.properties.filter(function (p) {
        return p.active && p.city.toLowerCase().indexOf(city.trim().toLowerCase()) > -1 && (!type || p.type === type);
      });
      return '<h2 class="mb-1">Relax. Unwind. Choose your next stay.</h2><p class="text-muted mb-4">Find your perfect stay across South Africa</p>' +
        '<form data-form="search" class="row g-2 mb-4 align-items-end"><div class="col-auto"><label class="form-label small text-muted mb-1" for="city">City</label>' +
        '<input id="city" name="city" class="form-control" placeholder="Search by city..." value="' + esc(city) + '"></div>' +
        '<div class="col-auto"><label class="form-label small text-muted mb-1" for="type">Type</label><select id="type" name="type" class="form-select"><option value="">All Types</option>' + options(type) + '</select></div>' +
        '<div class="col-auto"><button class="btn btn-primary">Search</button></div></form>' +
        (found.length ? '<div class="row">' + found.map(function (p) {
          return '<div class="col-md-4 mb-4"><a href="#/property/' + p.id + '" class="text-decoration-none text-dark"><div class="card h-100">' +
            '<img src="' + esc(p.image) + '" alt="" class="card-img-top" style="height:220px;object-fit:cover;border-radius:12px 12px 0 0"><div class="card-body">' +
            '<h3 class="h5 card-title mb-1">' + esc(p.title) + '</h3><p class="text-muted mb-1">📍 ' + place(p) + '</p>' +
            '<p class="fw-bold mb-0">' + rand(p.price) + ' <span class="fw-normal text-muted">/ night</span></p></div></div></a></div>';
        }).join('') + '</div>' : empty('No properties found. Try a different search.'));
    } },

    property: { title: 'Property', view: function (id) {
      var p = by(db.properties, id);
      if (!p || !p.active) { return null; }
      return '<div class="row"><div class="col-md-8"><h2 class="mb-1">' + esc(p.title) + '</h2><p class="text-muted mb-3">📍 ' + place(p) + '</p>' +
        '<div class="gallery mb-4"><img src="' + esc(p.image) + '" alt="' + esc(p.title) + '" class="img-fluid w-100" style="border-radius:12px"></div><hr>' +
        '<h3 class="h4 mt-4">About this place</h3><p>' + esc(p.description) + '</p>' +
        (p.amenities.length ? '<hr><h3 class="h4 mt-4">Amenities</h3><ul class="list-unstyled">' + p.amenities.map(function (a) { return '<li class="mb-1">✓ ' + esc(a) + '</li>'; }).join('') + '</ul>' : '') +
        '<hr><p class="text-muted mt-3">Hosted by ' + esc(by(db.users, p.hostId).first) + '</p></div>' +
        '<div class="col-md-4"><div class="card p-3" style="position:sticky;top:20px"><p class="h4 mb-3">' + rand(p.price) + ' <span class="fw-normal text-muted fs-6">/ night</span></p>' +
        '<a href="#/book/' + p.id + '" class="btn btn-primary">Book Now</a></div></div></div>';
    } },

    book: { title: 'Book', auth: true, view: function (id) {
      var p = by(db.properties, id);
      if (!p || !p.active) { return null; }
      return '<h2>Book: ' + esc(p.title) + '</h2><p>' + rand(p.price) + ' / night, plus ' + rand(CLEANING_FEE) + ' cleaning and ' + rand(SERVICE_FEE) + ' service</p>' +
        '<form data-form="book" data-id="' + p.id + '" novalidate>' + summary() +
        field('from', 'Check-in', 'type="date" value="' + day(0) + '"') + field('to', 'Check-out', 'type="date" value="' + day(1) + '"') +
        field('guests', 'Guests', 'type="number" min="1" max="20" value="1"') + '<button class="btn btn-primary">Confirm Booking</button></form>';
    } },

    booked: { title: 'Booking Confirmed', auth: true, view: function (id) {
      var b = by(db.bookings, id);
      if (!b || b.guestId !== db.me) { return null; }
      return '<h2>Booking Requested!</h2><p>Your booking for <strong>' + esc(by(db.properties, b.propertyId).title) + '</strong> has been sent to the host for approval.</p>' +
        '<ul><li>Check-in: ' + date(b.from) + '</li><li>Check-out: ' + date(b.to) + '</li><li>Total Price: ' + rand(b.total) + '</li><li>Status: ' + b.status + '</li></ul>' +
        '<a href="#/properties" class="btn btn-primary">Back to Browsing</a>' +
        '<p class="text-muted mt-4">To see the other side, log out and log in as the host, then open Booking Requests.</p>';
    } },

    requests: { title: 'Booking Requests', roles: ['Host'], view: function () {
      var mine = db.bookings.filter(function (b) { return by(db.properties, b.propertyId).hostId === db.me; })
        .sort(function (a, b) { return a.from < b.from ? 1 : -1; });
      return '<h2 class="mb-1">Booking Requests</h2><p class="text-muted mb-4">Review and manage requests for your properties</p>' +
        (mine.length ? table(['Property', 'Guest', 'Check-in', 'Check-out', 'Total', 'Status', 'Actions'], mine.map(function (b) {
          var t = by(db.properties, b.propertyId).title;
          return [esc(t), esc(by(db.users, b.guestId).email), date(b.from), date(b.to), rand(b.total), badge(b.status),
            b.status === 'Pending' ? act('approveBooking', b.id, 'btn-success', 'Approve', t) + act('rejectBooking', b.id, 'btn-danger', 'Reject', t) : ''];
        })) : empty('No booking requests yet.'));
    } },

    apply: { title: 'Become a Host', roles: ['Guest'], view: function () {
      return '<h2>Become a Host</h2><p>Tell us about your property. You\'ll need at least one photo to apply.</p><form data-form="apply" novalidate>' + summary() +
        listingFields() + photo + '<button class="btn btn-primary">Submit Application</button></form>';
    } },

    applied: { title: 'Application Submitted', auth: true, view: function () {
      return '<h2>Application Submitted!</h2><p>Thanks for applying to become a Host. An admin will review your application soon.</p><a href="#/" class="btn btn-primary">Back to Home</a>' +
        '<p class="text-muted mt-4">To approve it yourself, log out and log in as the admin, then open Host Applications.</p>';
    } },

    dashboard: { title: 'Host Dashboard', roles: ['Host'], view: function () {
      var mine = db.properties.filter(function (p) { return p.hostId === db.me; });
      return '<h2 class="mb-1">My Properties</h2><p class="text-muted mb-4">Manage your listings and track their status</p>' +
        (mine.length ? '<div class="row">' + mine.map(function (p) {
          return '<div class="col-md-4 mb-4"><div class="card h-100"><img src="' + esc(p.image) + '" alt="" class="card-img-top" style="height:200px;object-fit:cover;border-radius:12px 12px 0 0">' +
            '<div class="card-body"><h3 class="h5 card-title mb-1">' + esc(p.title) + '</h3><p class="text-muted mb-1">📍 ' + esc(p.address) + '</p>' +
            '<p class="fw-bold mb-2">' + rand(p.price) + ' <span class="fw-normal text-muted">/ night</span></p>' +
            (p.active ? '<span class="badge bg-success">Active</span>' : '<span class="badge bg-secondary">Inactive</span>') + '</div></div></div>';
        }).join('') + '</div>' : empty("You don't have any properties yet."));
    } },

    applications: { title: 'Host Applications', roles: ['Admin', 'SuperAdmin'], view: function () {
      var open = db.applications.filter(function (a) { return a.status === 'Pending'; });
      return '<h2>Pending Host Applications</h2>' + (open.length ? table(['Applicant', 'Property', 'Applied', 'Actions'], open.map(function (a) {
        var t = by(db.properties, a.propertyId).title;
        return [esc(by(db.users, a.userId).email), esc(t), when(a.at).slice(0, 10),
          act('approveHost', a.id, 'btn-success', 'Approve', t) + act('rejectHost', a.id, 'btn-danger', 'Reject', t)];
      })) : '<p>No pending applications right now.</p>');
    } },

    logs: { title: 'System Activity Log', roles: ['Admin', 'SuperAdmin'], view: function () {
      return '<h2>Activity Log</h2>' + table(['User', 'Action', 'Type', 'When'], newest(db.logs).map(function (l) {
        return [esc(by(db.users, l.userId).email), esc(l.action), esc(l.type), when(l.at)];
      }));
    } },

    users: { title: 'Manage Users', roles: ['SuperAdmin'], view: function () {
      return '<h2>All Users</h2>' + table(['Email', 'Name', 'Current Roles', 'Action'], db.users.map(function (u) {
        var admin = u.roles.indexOf('Admin') > -1 || u.roles.indexOf('SuperAdmin') > -1;
        return [esc(u.email), esc(u.first + ' ' + u.last), u.roles.join(', '), admin ? '' : act('makeAdmin', u.id, 'btn-warning', 'Make Admin', u.email)];
      }));
    } },

    'add-property': { title: 'Add Property', roles: ['SuperAdmin'], view: function () {
      return '<h2>Add a New Property</h2><p class="text-muted">SuperAdmin only - adds a property directly for an existing host, no approval needed.</p>' +
        '<form data-form="addProperty" novalidate>' + summary() + field('hostEmail', "Host's Email", 'type="email" placeholder="e.g. host@example.com"') + listingFields() +
        field('city', 'City') + '<div class="mb-3"><label class="form-label" for="f-type">Property type</label><select id="f-type" name="type" class="form-select">' + options() + '</select></div>' +
        photo + '<button class="btn btn-primary">Add Property</button></form>';
    } },

    inbox: { title: 'Inbox', auth: true, view: function () {
      var mine = newest(db.messages.filter(function (m) { return m.to === db.me; }));
      return '<h2>Inbox</h2><a href="#/send" class="btn btn-primary mb-3">Send a Message</a>' + (mine.length ? table(['From', 'Message', 'When', 'Status'], mine.map(function (m) {
        return [esc(by(db.users, m.from).email), '<a href="#/message/' + m.id + '">' + esc(m.content.length > 50 ? m.content.slice(0, 50) + '...' : m.content) + '</a>', when(m.at),
          m.read ? '<span class="badge bg-secondary">Read</span>' : '<span class="badge bg-primary">Unread</span>'];
      })) : '<p>No messages yet.</p>');
    } },

    message: { title: 'Message', auth: true, view: function (id) {
      var m = by(db.messages, id);
      if (!m || m.to !== db.me) { return null; }
      m.read = true; save();
      return '<h2>Message from ' + esc(by(db.users, m.from).email) + '</h2><p class="text-muted">' + when(m.at) + '</p><p>' + esc(m.content) + '</p><a href="#/inbox" class="btn btn-secondary">Back to Inbox</a>';
    } },

    send: { title: 'Send Message', auth: true, view: function () {
      return '<h2>Send a Message</h2><form data-form="send" novalidate>' + summary() + field('to', 'To (email)', 'type="email" list="people"') +
        '<datalist id="people">' + db.users.map(function (u) { return '<option value="' + esc(u.email) + '">'; }).join('') + '</datalist>' +
        field('content', 'Message', '', 'textarea') + '<button class="btn btn-primary">Send</button></form>';
    } },

    notifications: { title: 'Notifications', auth: true, view: function () {
      var mine = newest(db.notifications.filter(function (n) { return n.userId === db.me; }));
      return '<h2>Notifications</h2>' + (mine.length ? '<ul class="list-group">' + mine.map(function (n) {
        return '<li class="list-group-item d-flex justify-content-between align-items-center' + (n.read ? '' : ' list-group-item-light fw-bold') + '"><div><div>' + esc(n.title) +
          '</div><small class="text-muted">' + when(n.at) + '</small></div>' + (n.read ? '<span class="badge bg-secondary">Read</span>' : act('readNote', n.id, 'btn-outline-primary', 'Mark as read', n.title)) + '</li>';
      }).join('') + '</ul>' : '<p>No notifications yet.</p>');
    } },

    login: { title: 'Log in', view: function () {
      var about = {
        Guest: 'Book a stay, message a host, apply to become a host',
        Host: 'See your listings, approve or reject booking requests',
        Admin: 'Review host applications, read the activity log',
        SuperAdmin: 'Everything an admin does, plus manage users and add properties'
      };
      return '<h1>Log in</h1><p class="text-muted">Pick a sample account. The real app uses email and password accounts; the demo needs neither.</p><div class="row">' +
        db.users.slice(0, 4).map(function (u, i) {
          var role = ['Guest', 'Host', 'Admin', 'SuperAdmin'][i];
          return '<div class="col-md-6 mb-3"><div class="card h-100"><div class="card-body d-flex flex-column"><h2 class="h5">' + role + '</h2><p class="text-muted small mb-1">' + esc(u.email) + '</p><p>' + about[role] +
            '</p><div class="mt-auto"><button type="button" class="btn btn-primary" data-act="login" data-id="' + u.id + '">Log in as ' + role + '</button></div></div></div></div>';
        }).join('') + '</div>';
    } }
  };

  /* ---------- buttons ---------- */
  var acts = {
    login: function (id) { db.me = id; var to = returnTo; returnTo = ''; go(to || '/'); },
    logout: function () { db.me = 0; returnTo = ''; go('/'); },
    approveBooking: function (id) { decideBooking(id, 'Approved', ' was approved!'); },
    rejectBooking: function (id) { decideBooking(id, 'Rejected', ' was not approved.'); },
    approveHost: function (id) {
      var a = by(db.applications, id), u = by(db.users, a.userId);
      u.roles = u.roles.filter(function (r) { return r !== 'Guest' && r !== 'Host'; }).concat('Host');
      a.status = 'Approved';
      by(db.properties, a.propertyId).active = true;
      notify(u.id, 'Your host application has been approved!');
      log(u.id, 'Host application approved', 'HostApplicationReviewed');
    },
    rejectHost: function (id) {
      var a = by(db.applications, id);
      a.status = 'Rejected';
      notify(a.userId, 'Your host application was not approved.');
      log(a.userId, 'Host application rejected', 'HostApplicationReviewed');
    },
    makeAdmin: function (id) { by(db.users, id).roles.push('Admin'); log(id, 'Promoted to Admin', 'RoleChange'); },
    readNote: function (id) { by(db.notifications, id).read = true; }
  };
  function decideBooking(id, status, words) {
    var b = by(db.bookings, id);
    b.status = status;
    notify(b.guestId, 'Your booking for ' + by(db.properties, b.propertyId).title + words);
    log(b.guestId, 'Booking ' + status.toLowerCase() + ' by host', 'BookingStatusUpdate');
  }

  /* ---------- forms: each returns an errors object, or the page to open next ---------- */
  function need(v, names) {
    var e = {};
    Object.keys(names).forEach(function (k) { if (!String(v[k] || '').trim()) { e[k] = 'The ' + names[k] + ' field is required.'; } });
    return e;
  }
  function checkListing(v, extra) {
    var names = { title: 'Title', description: 'Description', price: 'Price per night', address: 'Address' };
    Object.keys(extra || {}).forEach(function (k) { names[k] = extra[k]; });
    var e = need(v, names), n = Number(v.price);
    if (!e.price && !(n >= 1 && n <= 100000)) { e.price = 'Price per night must be between 1 and 100000.'; }
    if (!v.image) { e.image = 'Please upload at least one property image.'; }
    return e;
  }
  function listing(v, hostId, active) {
    return add(db.properties, { title: v.title.trim(), city: (v.city || '').trim(), type: v.type || '', price: Number(v.price), hostId: hostId, address: v.address.trim(), active: active, image: v.image, description: v.description.trim(), amenities: [] });
  }
  var forms = {
    search: function (v) { return '/properties?' + new URLSearchParams({ city: v.city, type: v.type }); },
    book: function (v, id) {
      var e = need(v, { from: 'Check-in', to: 'Check-out', guests: 'Guests' }), g = Number(v.guests);
      if (!e.guests && !(g >= 1 && g <= 20 && g % 1 === 0)) { e.guests = 'Guests must be between 1 and 20.'; }
      if (!e.from && !e.to && v.to <= v.from) { e[''] = 'Check-out date must be after check-in date.'; }
      if (Object.keys(e).length) { return e; }
      var p = by(db.properties, id), nights = Math.round((Date.parse(v.to) - Date.parse(v.from)) / 86400000);
      var b = add(db.bookings, { propertyId: p.id, guestId: db.me, from: v.from, to: v.to, total: p.price * nights + CLEANING_FEE + SERVICE_FEE, status: 'Pending' });
      notify(p.hostId, 'New booking request for ' + p.title);
      log(db.me, 'Booked property #' + p.id, 'BookingStatusUpdate');
      return '/booked/' + b.id;
    },
    apply: function (v) {
      var e = checkListing(v);
      if (Object.keys(e).length) { return e; }
      add(db.applications, { userId: db.me, propertyId: listing(v, db.me, false).id, status: 'Pending', at: Date.now() });
      log(db.me, 'Submitted a host application', 'HostApplicationSubmitted');
      return '/applied';
    },
    addProperty: function (v) {
      var e = checkListing(v, { hostEmail: "Host's Email", city: 'City' });
      if (Object.keys(e).length) { return e; }
      var host = userByEmail(v.hostEmail);
      if (!host) { return { '': 'No user found with that email.' }; }
      var p = listing(v, host.id, true);
      log(host.id, 'Property added directly by SuperAdmin: ' + p.title, 'Other');
      notice = p.title + ' was added and is now live under Browse Properties.';
      return '/add-property';
    },
    send: function (v) {
      var e = need(v, { to: 'To (email)', content: 'Message' });
      if (Object.keys(e).length) { return e; }
      var to = userByEmail(v.to);
      if (!to) { return { '': 'No user found with that email.' }; }
      add(db.messages, { from: db.me, to: to.id, content: v.content.trim(), read: false, at: Date.now() });
      notify(to.id, 'New message from ' + me().email);
      notice = 'Message sent to ' + to.email + '.';
      return '/inbox';
    }
  };
  /* Shrinks a chosen photo so it fits in browser storage. Gives '' if it is not an image. */
  function readImage(file, done) {
    if (!file || !file.size) { return done(''); }
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var k = Math.min(1, 800 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      done(c.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = function () { URL.revokeObjectURL(url); done(''); };
    img.src = url;
  }

  /* ---------- drawing ---------- */
  function drawNav(current) {
    function link(to, text) {
      return '<li class="nav-item"><a class="nav-link text-dark" href="#/' + to + '"' + (to === current ? ' aria-current="page"' : '') + '>' + text + '</a></li>';
    }
    var h = link('', 'Home') + link('properties', 'Browse Properties');
    if (is('Guest')) { h += link('apply', 'Become a Host'); }
    if (is('Host')) { h += link('dashboard', 'Host Dashboard') + link('requests', 'Booking Requests'); }
    if (is('Admin', 'SuperAdmin')) { h += link('applications', 'Host Applications') + link('logs', 'Activity Log'); }
    if (is('SuperAdmin')) { h += link('users', 'Manage Users') + link('add-property', 'Add Property'); }
    if (me()) { h += link('inbox', 'Inbox') + link('notifications', 'Notifications'); }
    nav.innerHTML = '<ul class="navbar-nav flex-grow-1">' + h + '</ul><ul class="navbar-nav">' + (me()
      ? '<li class="nav-item"><span class="nav-link text-dark">Hello ' + esc(me().email) + '!</span></li><li class="nav-item"><button type="button" class="nav-link btn btn-link text-dark" data-act="logout">Logout</button></li>'
      : link('login', 'Login')) + '</ul>';
  }
  function go(path) { save(); if (location.hash === '#' + path) { draw(true); } else { location.hash = path; } }
  function draw(moved) {
    var raw = location.hash.replace(/^#\/?/, ''), cut = raw.split('?'), parts = cut[0].split('/');
    var page = Object.prototype.hasOwnProperty.call(pages, parts[0]) ? pages[parts[0]] : null, html = null, title = page ? page.title : 'Not found';
    if (page && (page.auth || page.roles) && !me()) { returnTo = '/' + raw; location.replace('#/login'); return; }
    if (page && page.roles && !is.apply(null, page.roles)) {
      html = '<h1>Access denied</h1><p class="text-danger">You do not have access to this page.</p>'; title = 'Access denied';
    } else if (page) { html = page.view(parts[1], new URLSearchParams(cut[1] || '')); }
    if (html === null) { html = '<h1>Not found</h1><p>That page does not exist in this demo.</p><a href="#/" class="btn btn-primary">Back to Home</a>'; title = 'Not found'; }
    main.innerHTML = (notice ? '<div class="alert alert-success" role="status">' + esc(notice) + '</div>' : '') + html;
    notice = '';
    document.title = title + ' - Staybnb';
    nav.classList.remove('show');
    drawNav(parts[0]);
    if (moved) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
  }

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-act]');
    if (!b) { return; }
    var moves = b.dataset.act === 'login' || b.dataset.act === 'logout';
    acts[b.dataset.act](Number(b.dataset.id));
    save();
    if (!moves) { draw(); main.focus({ preventScroll: true }); }
  });
  main.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var form = ev.target, v = {};
    new FormData(form).forEach(function (x, k) { v[k] = x; });
    readImage(v.image, function (data) {
      v.image = data;
      var out = forms[form.dataset.form](v, form.dataset.id);
      if (typeof out === 'string') { go(out); return; }
      [].forEach.call(form.querySelectorAll('[data-error]'), function (s) { s.textContent = out[s.dataset.error] || ''; });
      var first = Object.keys(out)[0];
      if (first && form.elements[first]) { form.elements[first].focus(); }
    });
  });
  document.getElementById('reset').addEventListener('click', function () { db = seed(); returnTo = ''; notice = 'The demo is back to its starting point.'; go('/'); });
  window.addEventListener('hashchange', function () { draw(true); });

  load();
  draw();
}());
