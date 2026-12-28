/* BeyondTheStay demo: stands in for PHP and MySQL.
   Bookings live in this browser's localStorage and are never sent anywhere. */
(function () {
  'use strict';
  var KEY = 'beyondthestay-demo';
  var homes = window.BTS_HOMES || {};
  var memory = null;

  function load() {
    try { memory = JSON.parse(localStorage.getItem(KEY)) || memory; } catch (e) { /* storage blocked */ }
    if (!memory || !Array.isArray(memory.bookings)) { memory = { signedIn: false, bookings: [], notice: '' }; }
    memory.bookings = memory.bookings.filter(function (b) { return homes[b.home]; });
    return memory;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch (e) { /* storage blocked */ } }
  function $(s, r) { return (r || document).querySelector(s); }
  function all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) { return 'R ' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function date(iso, short) {
    var p = iso.split('-');
    var m = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[Number(p[1]) - 1];
    return Number(p[2]) + ' ' + m + (short ? '' : ' ' + p[0]);
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  var state = load();

  /* Header: signed in or signed out */
  if (state.signedIn) {
    all('.site-nav, .mobile-nav').forEach(function (nav) {
      var a = document.createElement('a');
      a.href = 'dashboard.html';
      a.textContent = 'Dashboard';
      nav.insertBefore(a, nav.children[2] || null);
    });
    all('.site-header__actions a[href="login.html"], .mobile-nav a[href="login.html"]').forEach(function (a) {
      if (/get started/i.test(a.textContent)) { a.remove(); return; }
      a.textContent = 'Sign out';
      a.href = 'index.html';
      a.addEventListener('click', function () { state.signedIn = false; save(); });
    });
  }

  /* One-off message carried over from the previous page */
  if (state.notice) {
    var flash = document.createElement('div');
    flash.className = 'wrap';
    flash.innerHTML = '<div class="flash flash-success" role="status">' + esc(state.notice) + '</div>';
    $('#main').insertBefore(flash, $('#main').firstChild);
    state.notice = '';
    save();
  }

  /* Sign in as the sample student */
  var enter = $('#demoEnter');
  if (enter) {
    enter.addEventListener('click', function () {
      var next = Number(new URLSearchParams(location.search).get('home'));
      state.signedIn = true;
      save();
      location.href = homes[next] ? 'book.html?home=' + next : 'dashboard.html';
    });
  }

  /* Property page: the booking button */
  var bookLink = $('[data-book]');
  if (bookLink) {
    var hid = bookLink.getAttribute('data-book');
    if (state.signedIn) {
      bookLink.href = 'book.html?home=' + hid;
      bookLink.textContent = homes[hid].instant ? 'Book instantly' : 'Request this room';
    } else {
      bookLink.href = 'login.html?home=' + hid;
    }
  }

  /* Search and filters */
  var filterForm = $('.filters form');
  if (filterForm) {
    var cards = all('.listing-card[data-home]');
    var empty = $('#noMatches');
    var q = $('#q'), max = $('#max_price');
    var nsfas = $('input[name="nsfas"]'), instant = $('input[name="instant"]');
    var fromUrl = function () {
      var p = new URLSearchParams(location.search);
      q.value = p.get('q') || '';
      max.value = p.get('max_price') || p.get('max') || 12000;
      nsfas.checked = p.get('nsfas') === '1';
      instant.checked = p.get('instant') === '1';
      max.dispatchEvent(new Event('input'));
      apply();
    };
    var apply = function () {
      var term = q.value.trim().toLowerCase(), limit = Number(max.value), shown = 0;
      cards.forEach(function (card) {
        var h = homes[card.getAttribute('data-home')];
        var ok = [h.title, h.city, h.suburb, h.near].join('\n').toLowerCase().indexOf(term) !== -1 &&
                 (limit >= 12000 || h.rent <= limit) &&
                 (!nsfas.checked || h.nsfas) && (!instant.checked || h.instant);
        card.hidden = !ok;
        card.style.display = ok ? '' : 'none';
        if (ok) { shown++; }
      });
      var on = Boolean(term || limit < 12000 || nsfas.checked || instant.checked);
      $('.results-count').innerHTML = '<b>' + shown + '</b> ' + (shown === 1 ? 'home' : 'homes') + (on ? ' match your filters' : '');
      $('#clearFilters').hidden = !on;
      empty.hidden = shown > 0;
    };
    filterForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var p = new URLSearchParams();
      if (q.value.trim()) { p.set('q', q.value.trim()); }
      if (Number(max.value) < 12000) { p.set('max_price', max.value); }
      if (nsfas.checked) { p.set('nsfas', '1'); }
      if (instant.checked) { p.set('instant', '1'); }
      try { history.pushState(null, '', location.pathname + (String(p) ? '?' + p : '')); } catch (err) { /* file:// */ }
      apply();
    });
    window.addEventListener('popstate', fromUrl);
    fromUrl();
  }

  /* Booking request */
  var book = $('#bookPage');
  if (book) {
    var id = Number(new URLSearchParams(location.search).get('home'));
    var home = homes[id];
    if (!home) { location.replace('properties.html'); return; }
    if (!state.signedIn) { location.replace('login.html?home=' + id); return; }
    document.title = 'Book ' + home.title + ' | BeyondTheStay';
    $('#bookKind').textContent = home.instant ? 'Instant Book' : 'Booking request';
    $('#bookTitle').textContent = home.title;
    $('#bookPlace').textContent = home.suburb + ', ' + home.city;
    $('#bookRent').textContent = money(home.rent);
    $('#bookDeposit').textContent = money(home.deposit);
    $('#bookSubmit').textContent = home.instant ? 'Confirm Instant Book' : 'Send booking request';
    $('#move-in').min = today();
    $('#bookForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var when = $('#move-in').value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(when) || when < today()) {
        $('#bookError').hidden = false;
        return;
      }
      state.bookings.unshift({ key: Date.now(), home: id, moveIn: when, status: home.instant ? 'approved' : 'pending', ref: '' });
      state.notice = home.instant ? 'Booking approved. The simulated deposit step is ready.' : 'Booking request sent to the landlord.';
      save();
      location.href = 'dashboard.html';
    });
  }

  /* Student dashboard */
  var dash = $('#demoBookings');
  if (dash) {
    if (!state.signedIn) { location.replace('login.html'); return; }
    var LABEL = { pending: 'Awaiting landlord', approved: 'Approved - deposit due', deposit_held: 'Deposit securely held', checked_in: 'Checked in' };
    var MEANING = {
      pending: ['Waiting for the landlord to respond.', 'deadline'],
      approved: ['Approved. The room is not held until the deposit is paid.', 'success-line'],
      deposit_held: ['Your deposit is held safely. Confirm check-in once you have moved in and checked the place over.', 'success-line'],
      checked_in: ['Checked in. Your deposit has been released to the landlord.', 'success-line']
    };
    var ACTION = {
      pending: ['approved', 'Accept as the landlord', 'Demo shortcut: in the real app the landlord answers this.', 'The landlord accepted your request.'],
      approved: ['deposit_held', 'Pay the deposit', 'Simulated. No real money moves.', 'Deposit recorded as held. No real funds moved.'],
      deposit_held: ['checked_in', 'Confirm check-in', 'This releases your deposit. Check the place first.', 'Check-in confirmed and the deposit released to the landlord.']
    };
    var first = function (s) { return state.bookings.filter(function (b) { return b.status === s; })[0]; };

    var render = function (message) {
      var list = state.bookings, held = 0;
      list.forEach(function (b) { if (b.status === 'deposit_held') { held += homes[b.home].deposit; } });
      var next = list.filter(function (b) { return b.status !== 'pending' && b.moveIn >= today(); })
                     .map(function (b) { return b.moveIn; }).sort()[0];
      $('#mActive').textContent = list.length;
      $('#mHeld').textContent = money(held);
      $('#mNext').textContent = next ? date(next, true) : '\u2014';

      var pay = first('approved'), check = first('deposit_held'), wait = first('pending'), step;
      if (pay) { step = ['Pay your deposit to secure ' + homes[pay.home].title, 'The landlord has accepted your request. The room is not held for you until the deposit is paid.', 'Go to the booking', '#bookings', 'urgent']; }
      else if (check) { step = ['Confirm your check-in at ' + homes[check.home].title, 'Once you have moved in and checked the place matches its listing, confirm here. That releases your deposit to the landlord.', 'Review the booking', '#bookings', 'normal']; }
      else if (wait) { step = ['Waiting on the landlord for ' + homes[wait.home].title, 'In this demo you can answer for the landlord and carry on.', 'Review the booking', '#bookings', 'normal']; }
      else { step = ['Find somewhere to stay', 'Filter by city, budget and NSFAS accreditation. Requesting a room costs nothing and commits you to nothing.', 'Browse homes', 'properties.html', 'normal']; }
      $('#nextStep').className = 'next-step next-step--' + step[4];
      $('#nextStep').innerHTML = '<div><p class="bts-eyebrow">Your next step</p><h2 class="bts-display">' + esc(step[0]) +
        '</h2><p>' + esc(step[1]) + '</p></div><a class="button" href="' + step[3] + '">' + esc(step[2]) + '</a>';

      dash.innerHTML = list.length ? list.map(function (b) {
        var h = homes[b.home], a = ACTION[b.status], m = MEANING[b.status];
        return '<article class="booking-card"><div style="flex:1 1 380px"><span class="status status-' + b.status + '">' + LABEL[b.status] +
          '</span><h3>' + esc(h.title) + '</h3><p>' + esc(h.suburb) + ', ' + esc(h.city) + ' &middot; near ' + esc(h.near) + '</p><p>Move-in ' +
          esc(date(b.moveIn)) + ' &middot; rent ' + money(h.rent) + ' &middot; deposit ' + money(h.deposit) + '</p><p class="' + m[1] + '">' + m[0] + '</p>' +
          (b.ref ? '<p class="deadline">Payment reference <code>' + esc(b.ref) + '</code></p>' : '') + '</div><div style="flex:0 1 240px">' +
          (a ? '<button class="button button-block" type="button" data-advance="' + Number(b.key) + '">' + a[1] + '</button><p class="deadline" style="margin-top:8px">' + a[2] + '</p>' : '') +
          '<a class="button button-small button-ghost button-block" style="margin-top:10px" href="property-' + Number(b.home) + '.html">View the listing</a></div></article>';
      }).join('') : '<div class="empty-state"><h3 class="bts-display">No bookings yet</h3><p>When you request a room it appears here, and you can follow it all the way to check-in.</p><p><a class="button" href="properties.html">Browse homes</a></p></div>';
      $('#dashNotice').innerHTML = message ? '<div class="flash flash-success">' + esc(message) + '</div>' : '';
    };

    dash.addEventListener('click', function (e) {
      var button = e.target.closest('[data-advance]');
      if (!button) { return; }
      var b = state.bookings.filter(function (x) { return String(x.key) === button.getAttribute('data-advance'); })[0];
      var a = ACTION[b.status];
      if (b.status === 'approved') { b.ref = 'SIM-' + Math.random().toString(16).slice(2, 10).toUpperCase(); }
      b.status = a[0];
      save();
      render(a[3]);
    });
    $('#demoReset').addEventListener('click', function () {
      state.bookings = [];
      save();
      render('Demo reset. Your sample bookings were cleared.');
    });
    render('');
  }
}());
