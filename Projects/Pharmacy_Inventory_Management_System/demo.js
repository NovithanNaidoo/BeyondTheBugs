/* HealthFirst PIMS demo. The real app is a Java Swing desktop program with a MySQL
   database, which a website cannot run, so this file stands in for its windows and
   its database. Everything lives in this browser's localStorage and is never sent
   anywhere. */
(function () {
  'use strict';
  var KEY = 'healthfirst-pims-demo-v1';
  var PASSWORD = 'demo';
  var app = document.getElementById('app');
  var db, user = null, cart = [];

  /* ---------- helpers ---------- */
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel, root) { return (root || app).querySelector(sel); }
  function all(sel, root) { return [].slice.call((root || app).querySelectorAll(sel)); }
  function pad(n) { return ('0' + n).slice(-2); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function day(offset) { var d = new Date(); d.setDate(d.getDate() + offset); return iso(d); }
  function stamp(d) { return iso(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
  function ago(days, h, m) { var d = new Date(); d.setDate(d.getDate() - days); d.setHours(h, m, 0, 0); return stamp(d); }
  function money(cents) { return (cents / 100).toFixed(2); }          // prices are kept in cents
  function by(list, id) { return list.filter(function (x) { return x.id === Number(id); })[0]; }
  function add(table, row) { row.id = ++db.last[table]; db[table].push(row); return row; }
  function daysLeft(date) {
    var p = date.split('-'), t = new Date();
    return Math.round((Date.UTC(p[0], p[1] - 1, p[2]) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 86400000);
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* storage is off: keep going in memory */ } }

  /* ---------- sample data ---------- */
  function seed() {
    return {
      last: { users: 3, suppliers: 3, medicines: 7, sales: 4 },
      users: [
        { id: 1, username: 'admin', password: PASSWORD, name: 'Sample Admin', role: 'ADMIN', created: ago(60, 9, 0) },
        { id: 2, username: 'cashier1', password: PASSWORD, name: 'Sample Cashier', role: 'CASHIER', created: ago(60, 9, 5) },
        { id: 3, username: 'cashier2', password: PASSWORD, name: 'Trainee Cashier', role: 'CASHIER', created: ago(12, 10, 30) }
      ],
      suppliers: [
        { id: 1, name: 'Sample Medical Supplies', contact: 'Contact One', phone: '000 000 0001', email: 'orders@medical.example', address: '1 Example Street, Durban' },
        { id: 2, name: 'Example Pharma Wholesale', contact: 'Contact Two', phone: '000 000 0002', email: 'sales@pharma.example', address: '2 Example Street, Durban' },
        { id: 3, name: 'Demo Health Distributors', contact: 'Contact Three', phone: '000 000 0003', email: 'hello@health.example', address: '3 Example Street, Durban' }
      ],
      medicines: [
        { id: 1, name: 'Paracetamol 500mg', company: 'Example Labs', type: 'Tablet', price: 2200, stock: 97, reorder: 20, expiry: day(420), supplierId: 1 },
        { id: 2, name: 'Amoxicillin 500mg', company: 'Sample Pharma', type: 'Capsule', price: 4500, stock: 39, reorder: 15, expiry: day(210), supplierId: 1 },
        { id: 3, name: 'Cough Syrup 100ml', company: 'Demo Health', type: 'Syrup', price: 6575, stock: 21, reorder: 10, expiry: day(18), supplierId: 2 },
        { id: 4, name: 'Ibuprofen 200mg', company: 'Example Labs', type: 'Tablet', price: 3299, stock: 50, reorder: 15, expiry: day(365), supplierId: 1 },
        { id: 5, name: 'Antihistamine Cream', company: 'Demo Health', type: 'Cream', price: 3550, stock: 5, reorder: 10, expiry: day(300), supplierId: 3 },
        { id: 6, name: 'Saline Nasal Spray', company: 'Sample Pharma', type: 'Spray', price: 5490, stock: 12, reorder: 12, expiry: day(27), supplierId: 2 },
        { id: 7, name: 'Vitamin C 1000mg', company: 'Example Labs', type: 'Tablet', price: 8900, stock: 64, reorder: 20, expiry: day(540), supplierId: 3 }
      ],
      sales: [
        { id: 1, date: ago(6, 9, 42), userId: 2, items: [{ medicineId: 1, qty: 2, price: 2200 }, { medicineId: 3, qty: 1, price: 6575 }] },
        { id: 2, date: ago(4, 11, 15), userId: 2, items: [{ medicineId: 2, qty: 1, price: 4500 }] },
        { id: 3, date: ago(2, 14, 8), userId: 3, items: [{ medicineId: 7, qty: 2, price: 8900 }, { medicineId: 5, qty: 1, price: 3550 }, { medicineId: 1, qty: 1, price: 2200 }] },
        { id: 4, date: ago(1, 16, 51), userId: 2, items: [{ medicineId: 4, qty: 3, price: 3299 }, { medicineId: 6, qty: 1, price: 5490 }] }
      ]
    };
  }
  function load() {
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
    if (!db || !db.last) { db = seed(); save(); }
  }
  function total(items) { return items.reduce(function (s, i) { return s + i.qty * i.price; }, 0); }

  /* ---------- pop-ups ---------- */
  function popup(title, body, buttons, onOpen) {
    var d = document.createElement('dialog');
    d.setAttribute('aria-label', title);
    d.innerHTML = '<h2 class="titlebar">' + esc(title) + '</h2><form class="body" method="dialog" novalidate>' + body +
      '<div class="buttons">' + buttons.map(function (b, i) {
        return '<button class="btn" type="' + (i ? 'button' : 'submit') + '" data-i="' + i + '">' + esc(b.text) + '</button>';
      }).join('') + '</div></form>';
    document.body.appendChild(d);
    function close() { d.close(); }
    d.addEventListener('close', function () { d.remove(); });
    $('form', d).addEventListener('submit', function (e) { e.preventDefault(); if (!buttons[0].run || buttons[0].run(d) !== false) close(); });
    all('button[type=button][data-i]', d).forEach(function (b) {
      b.addEventListener('click', function () { var a = buttons[b.dataset.i]; if (!a.run || a.run(d) !== false) close(); });
    });
    d.showModal();
    if (onOpen) onOpen(d);
    return d;
  }
  function message(text, title) { popup(title || 'Message', '<p>' + esc(text) + '</p>', [{ text: 'OK' }]); }
  function confirmDelete(what, yes) {
    popup('Confirm Delete', '<p>' + esc('Are you sure you want to delete ' + what + '?') + '</p>',
      [{ text: 'Yes', run: function () { yes(); } }, { text: 'No' }]);
  }
  // fields: [key, label, value, type]. onSave gets the trimmed values and returns false to keep the form open.
  function form(title, fields, onSave) {
    popup(title, fields.map(function (f) {
      var input = f[3] === 'role'
        ? '<select name="' + f[0] + '"><option>CASHIER</option><option>ADMIN</option></select>'
        : '<input name="' + f[0] + '" type="' + (f[3] || 'text') + '" autocomplete="off" value="' + esc(f[2]) + '">';
      return '<label class="row"><span>' + esc(f[1]) + '</span>' + input + '</label>';
    }).join(''), [{ text: 'Save', run: function (d) {
      var v = {}, blank = false;
      fields.forEach(function (f) { v[f[0]] = $('[name=' + f[0] + ']', d).value.trim(); if (!v[f[0]]) blank = true; });
      if (blank) { message('Please fill in every field.'); return false; }
      return onSave(v);
    } }, { text: 'Cancel' }]);
  }

  /* ---------- tables ---------- */
  function table(label, heads, rows, selectable) {
    return '<div class="scroll" role="region" tabindex="0" aria-label="' + esc(label) + '"><table><thead><tr>' +
      heads.map(function (h) { return '<th scope="col">' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        return '<tr' + (selectable ? ' tabindex="0" aria-selected="false" data-id="' + r.id + '"' : '') + '>' +
          r.cells.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>';
      }).join('') : '<tr><td class="empty" colspan="' + heads.length + '">Nothing to show.</td></tr>') + '</tbody></table></div>';
  }
  function selectRows(root) {
    all('tr[data-id]', root).forEach(function (tr) {
      function pick() {
        all('tr[data-id]', root).forEach(function (o) { o.setAttribute('aria-selected', String(o === tr)); });
      }
      tr.addEventListener('click', pick);
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    });
  }
  function selected(root) { var tr = $('tr[aria-selected=true]', root); return tr ? Number(tr.dataset.id) : 0; }

  function frame(title, inner, cls) {
    document.title = title + ' (Demo)';
    app.innerHTML = '<section class="window ' + (cls || '') + '" aria-label="' + esc(title) + '"><div class="titlebar">' + esc(title) + '</div>' + inner + '</section>';
  }
  function topbar(text) { return '<div class="topbar"><span>' + esc(text) + '</span><button type="button" class="btn" id="logout">Logout</button></div>'; }
  function wireLogout() { $('#logout').addEventListener('click', login); }

  /* ---------- login ---------- */
  function login() {
    user = null; cart = [];
    frame('HealthFirst PIMS - Login',
      '<form id="login" novalidate><img src="logo.png" alt="" width="140" height="142"><h1>HealthFirst Pharmacy</h1><p class="sub">Inventory Management System</p>' +
      '<label class="row"><span>Username:</span><input id="u" autocomplete="off" autocapitalize="none"></label>' +
      '<div class="row"><label for="p">Password:</label><span class="pw"><input id="p" type="password" autocomplete="off"><button type="button" class="btn" id="eye" aria-pressed="false" aria-label="Show password">&#128065;</button></span></div>' +
      '<button class="btn wide">Login</button>' +
      '<div class="accounts"><p>Demo accounts (password: ' + PASSWORD + ')</p><button type="button" class="btn" data-as="admin">Log in as Admin</button> <button type="button" class="btn" data-as="cashier1">Log in as Cashier</button></div></form>', 'login');
    $('#eye').addEventListener('click', function () {
      var show = $('#p').type === 'password';
      $('#p').type = show ? 'text' : 'password';
      this.setAttribute('aria-pressed', String(show));
    });
    $('#login').addEventListener('submit', function (e) { e.preventDefault(); tryLogin($('#u').value, $('#p').value); });
    all('[data-as]').forEach(function (b) {
      b.addEventListener('click', function () {
        var u = findUser(b.dataset.as);
        if (u) open(u); else message('That demo account was deleted. Use "Start over" at the top to bring it back.');
      });
    });
  }
  function findUser(name) { return db.users.filter(function (u) { return u.username.toLowerCase() === name.toLowerCase(); })[0]; }
  function tryLogin(name, pass) {
    var u = findUser(name);
    if (u && u.password === pass) open(u); else message('Invalid username or password.', 'Login Failed');
  }
  function open(u) { user = u; if (u.role === 'ADMIN') admin(); else cashier(); }

  /* ---------- tabs ---------- */
  function tabs(root, names, show) {
    root.innerHTML = '<div class="tabs" role="tablist">' + names.map(function (n, i) {
      return '<button type="button" role="tab" data-t="' + i + '">' + esc(n) + '</button>';
    }).join('') + '</div><div role="tabpanel"></div>';
    var btns = all('[role=tab]', root), panel = $('[role=tabpanel]', root);
    function pick(i) {
      btns.forEach(function (b, j) { b.setAttribute('aria-selected', String(i === j)); b.tabIndex = i === j ? 0 : -1; });
      panel.setAttribute('aria-label', names[i]);
      show(i, panel);
    }
    btns.forEach(function (b, i) {
      b.addEventListener('click', function () { pick(i); });
      b.addEventListener('keydown', function (e) {
        var to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
        if (to === null) return;
        e.preventDefault(); to = (to + btns.length) % btns.length; pick(to); btns[to].focus();
      });
    });
    pick(0);
  }

  /* ---------- admin ---------- */
  function admin() {
    frame('HealthFirst PIMS - Admin Dashboard', topbar('Logged in as: Admin') + '<div id="tabs"></div>');
    wireLogout();
    tabs($('#tabs'), ['Medicines', 'Suppliers', 'Users', 'Reports'], function (i, p) { [medicines, suppliers, users, reports][i](p); });
  }
  function manage(panel, label, heads, rows, actions) {
    panel.innerHTML = '<div class="panel">' + table(label, heads, rows, true) + '<div class="buttons">' +
      actions.map(function (a, i) { return '<button type="button" class="btn" data-a="' + i + '">' + esc(a[0]) + '</button>'; }).join('') + '</div></div>';
    selectRows(panel);
    all('[data-a]', panel).forEach(function (b) { b.addEventListener('click', function () { actions[b.dataset.a][1](selected(panel)); }); });
  }

  function medicines(panel) {
    function again() { save(); medicines(panel); }
    function edit(m) {
      var o = m || {};
      form(m ? 'Edit Medicine' : 'Add Medicine', [
        ['name', 'Name:', o.name], ['company', 'Company:', o.company], ['type', 'Type:', o.type],
        ['price', 'Price:', m ? money(o.price) : ''], ['stock', 'Stock:', o.stock], ['reorder', 'Reorder Level:', o.reorder],
        ['expiry', 'Expiry Date (YYYY-MM-DD):', o.expiry], ['supplierId', 'Supplier ID:', o.supplierId]
      ], function (v) {
        var whole = /^[+-]?\d{1,9}$/;
        if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(v.price) || !whole.test(v.stock) || !whole.test(v.reorder) || !whole.test(v.supplierId)) {
          message('Price, Stock, Reorder Level, and Supplier ID must be numbers.'); return false;
        }
        var d = new Date(v.expiry + 'T00:00:00');
        if (!/^\d{4}-\d\d-\d\d$/.test(v.expiry) || isNaN(d) || iso(d) !== v.expiry) {
          message('Expiry Date must be in YYYY-MM-DD format, e.g. 2027-03-15.'); return false;
        }
        // The database refuses a supplier that does not exist, or a price over its column size.
        if (!by(db.suppliers, v.supplierId) || Math.abs(Number(v.price)) >= 1e8) { message('Failed to save medicine. Please try again.'); return false; }
        var row = { name: v.name, company: v.company, type: v.type, price: Math.round(Number(v.price) * 100), stock: Number(v.stock), reorder: Number(v.reorder), expiry: v.expiry, supplierId: Number(v.supplierId) };
        if (m) Object.assign(m, row); else add('medicines', row);
        again();
      });
    }
    manage(panel, 'Medicines', ['ID', 'Name', 'Company', 'Type', 'Price', 'Stock', 'Reorder Level', 'Expiry Date', 'Supplier ID'],
      db.medicines.map(function (m) { return { id: m.id, cells: [m.id, m.name, m.company, m.type, money(m.price), m.stock, m.reorder, m.expiry, m.supplierId] }; }), [
        ['Add Medicine', function () { edit(); }],
        ['Edit Selected', function (id) { if (id) edit(by(db.medicines, id)); else message('Please select a medicine to edit.'); }],
        ['Delete Selected', function (id) {
          if (!id) return message('Please select a medicine to delete.');
          confirmDelete('"' + by(db.medicines, id).name + '"', function () {
            // The database keeps medicines that appear on a past sale.
            var sold = db.sales.some(function (s) { return s.items.some(function (i) { return i.medicineId === id; }); });
            if (sold) return message('Failed to delete medicine.');
            db.medicines = db.medicines.filter(function (m) { return m.id !== id; }); again();
          });
        }],
        ['Refresh', again]
      ]);
  }

  function suppliers(panel) {
    function again() { save(); suppliers(panel); }
    function edit(s) {
      var o = s || {};
      form(s ? 'Edit Supplier' : 'Add Supplier', [['name', 'Name:', o.name], ['contact', 'Contact Person:', o.contact], ['phone', 'Phone:', o.phone], ['email', 'Email:', o.email], ['address', 'Address:', o.address]],
        function (v) { if (s) Object.assign(s, v); else add('suppliers', v); again(); });
    }
    manage(panel, 'Suppliers', ['ID', 'Name', 'Contact Person', 'Phone', 'Email', 'Address'],
      db.suppliers.map(function (s) { return { id: s.id, cells: [s.id, s.name, s.contact, s.phone, s.email, s.address] }; }), [
        ['Add Supplier', function () { edit(); }],
        ['Edit Selected', function (id) { if (id) edit(by(db.suppliers, id)); else message('Please select a supplier to edit.'); }],
        ['Delete Selected', function (id) {
          if (!id) return message('Please select a supplier to delete.');
          confirmDelete('"' + by(db.suppliers, id).name + '"', function () {
            if (db.medicines.some(function (m) { return m.supplierId === id; })) return message('Failed to delete supplier. It may still be linked to existing medicines.');
            db.suppliers = db.suppliers.filter(function (s) { return s.id !== id; }); again();
          });
        }],
        ['Refresh', again]
      ]);
  }

  function users(panel) {
    function again() { save(); users(panel); }
    manage(panel, 'Users', ['ID', 'Username', 'Full Name', 'Role', 'Created At'],
      db.users.map(function (u) { return { id: u.id, cells: [u.id, u.username, u.name, u.role, u.created] }; }), [
        ['Add User', function () {
          form('Add User', [['username', 'Username:', ''], ['password', 'Password:', '', 'password'], ['name', 'Full Name:', ''], ['role', 'Role:', '', 'role']], function (v) {
            if (findUser(v.username)) { message('That username is already taken. Please choose another.'); return false; }
            v.created = stamp(new Date()); add('users', v); again();
          });
        }],
        ['Delete Selected', function (id) {
          if (!id) return message('Please select a user to delete.');
          if (id === user.id) return message('You cannot delete your own account while logged in.');
          confirmDelete('user "' + by(db.users, id).username + '"', function () {
            // The database keeps users who have processed a sale.
            if (db.sales.some(function (s) { return s.userId === id; })) return message('Failed to delete user.');
            db.users = db.users.filter(function (u) { return u.id !== id; }); again();
          });
        }],
        ['Refresh', again]
      ]);
  }

  /* ---------- reports ---------- */
  function reports(panel) {
    tabs(panel, ['Sales Report', 'Item-Wise Report', 'Low Stock Report', 'Expiry Report (Next 30 Days)'], function (i, p) { report(i, p); });
  }
  function report(i, panel) {
    var heads, rows, foot = '';
    function name(id) { return by(db.medicines, id).name; }
    if (i === 0) {
      heads = ['Sale ID', 'Date', 'Total Amount', 'Processed By', 'Items'];
      rows = db.sales.slice().sort(function (a, b) { return b.date.localeCompare(a.date) || b.id - a.id; }).map(function (s) {
        return [s.id, s.date, money(total(s.items)), by(db.users, s.userId).name, s.items.map(function (x) { return name(x.medicineId); }).join(', ')];
      });
      foot = '<p class="total">Grand Total: R' + money(db.sales.reduce(function (t, s) { return t + total(s.items); }, 0)) + '</p>';
    } else if (i === 1) {
      heads = ['Medicine', 'Type', 'Total Quantity Sold', 'Total Revenue'];
      var sums = {};
      db.sales.forEach(function (s) { s.items.forEach(function (x) {
        var t = sums[x.medicineId] = sums[x.medicineId] || { id: x.medicineId, qty: 0, rev: 0 };
        t.qty += x.qty; t.rev += x.qty * x.price;
      }); });
      rows = Object.keys(sums).map(function (k) { return sums[k]; }).sort(function (a, b) { return b.qty - a.qty; })
        .map(function (t) { return [name(t.id), by(db.medicines, t.id).type, t.qty, money(t.rev)]; });
    } else if (i === 2) {
      heads = ['Medicine', 'Company', 'Current Stock', 'Reorder Level', 'Supplier ID'];
      rows = db.medicines.filter(function (m) { return m.stock <= m.reorder; }).sort(function (a, b) { return a.stock - b.stock; })
        .map(function (m) { return [m.name, m.company, m.stock, m.reorder, m.supplierId]; });
    } else {
      heads = ['Medicine', 'Company', 'Stock', 'Expiry Date', 'Days Remaining'];
      rows = db.medicines.filter(function (m) { var d = daysLeft(m.expiry); return d >= 0 && d <= 30; })
        .sort(function (a, b) { return a.expiry.localeCompare(b.expiry); })
        .map(function (m) { return [m.name, m.company, m.stock, m.expiry, daysLeft(m.expiry) + ' days']; });
    }
    panel.innerHTML = '<div class="panel">' + table('Report', heads, rows.map(function (r) { return { cells: r }; })) + foot +
      '<div class="buttons"><button type="button" class="btn">Refresh</button></div></div>';
    $('.buttons .btn', panel).addEventListener('click', function () { report(i, panel); });
  }

  /* ---------- cashier ---------- */
  function cashier() {
    frame('HealthFirst PIMS - Cashier Dashboard', topbar('Logged in as: ' + user.name + ' (Cashier)') +
      '<div class="pos"><fieldset><legend>Browse Medicines / Stock Check</legend><label class="search">Search: <input id="q" type="search" autocomplete="off"></label><div id="stock"></div>' +
      '<div class="buttons"><label>Quantity: <input id="qty" class="qty" type="number" min="1" max="999" step="1" value="1"></label><button type="button" class="btn" id="addCart">Add to Cart</button></div></fieldset>' +
      '<fieldset><legend>Cart</legend><div id="cart"></div><p class="total" id="total" aria-live="polite"></p>' +
      '<div class="buttons"><button type="button" class="btn" id="remove">Remove Selected</button><button type="button" class="btn" id="clear">Clear Cart</button><button type="button" class="btn" id="checkout">Checkout</button></div></fieldset></div>');
    wireLogout();
    $('#q').addEventListener('input', drawStock);
    $('#addCart').addEventListener('click', addToCart);
    $('#remove').addEventListener('click', function () {
      var id = selected($('#cart'));
      if (!id) return message('Please select an item in the cart to remove.');
      cart = cart.filter(function (c) { return c.medicineId !== id; }); drawCart();
    });
    $('#clear').addEventListener('click', function () { cart = []; drawCart(); });
    $('#checkout').addEventListener('click', checkout);
    drawStock(); drawCart();
  }
  function drawStock() {
    var q = $('#q').value, keep = selected($('#stock'));
    var rows = db.medicines.map(function (m) { return { id: m.id, cells: [m.id, m.name, m.type, money(m.price), m.stock] }; })
      .filter(function (r) { return !q.trim() || r.cells.some(function (c) { return String(c).toLowerCase().indexOf(q.toLowerCase()) > -1; }); });
    $('#stock').innerHTML = table('Medicines in stock', ['ID', 'Name', 'Type', 'Price', 'Stock'], rows, true);
    selectRows($('#stock'));
    var again = keep && $('#stock tr[data-id="' + keep + '"]');
    if (again) again.setAttribute('aria-selected', 'true');
  }
  function drawCart() {
    $('#cart').innerHTML = table('Cart', ['Medicine', 'Qty', 'Price', 'Subtotal'],
      cart.map(function (c) { return { id: c.medicineId, cells: [c.name, c.qty, money(c.price), money(c.qty * c.price)] }; }), true);
    selectRows($('#cart'));
    $('#total').textContent = 'Total: R' + money(total(cart));
  }
  function addToCart() {
    var id = selected($('#stock'));
    if (!id) return message('Please select a medicine first.');
    // Like the app's number spinner: whole numbers from 1 to 999 only.
    var qty = Math.min(999, Math.max(1, Math.floor(Number($('#qty').value)) || 1));
    $('#qty').value = qty;
    var m = by(db.medicines, id), line = cart.filter(function (c) { return c.medicineId === id; })[0], had = line ? line.qty : 0;
    if (had + qty > m.stock) return message('Not enough stock. Available: ' + m.stock + ', already in cart: ' + had);
    if (line) line.qty += qty; else cart.push({ medicineId: id, name: m.name, price: m.price, qty: qty });
    drawCart();
  }
  function checkout() {
    if (!cart.length) return message('Cart is empty. Add items before checking out.');
    var sale = add('sales', { date: stamp(new Date()), userId: user.id, items: cart.map(function (c) { return { medicineId: c.medicineId, qty: c.qty, price: c.price }; }) });
    cart.forEach(function (c) { by(db.medicines, c.medicineId).stock -= c.qty; });
    save();
    var text = receipt(sale);
    cart = []; drawCart(); drawStock();
    popup('Receipt - Sale #' + sale.id, '<pre tabindex="0">' + esc(text) + '</pre>', [
      { text: 'Save to File', run: function () {
        var a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
        a.href = url; a.download = 'Receipt_Sale' + sale.id + '.txt'; a.click();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        return false;
      } }, { text: 'Close' }]);
  }
  function receipt(sale) {
    var line = '========================================\n', thin = '----------------------------------------\n';
    return line + '       HEALTHFIRST PHARMACY\n' + line +
      'Sale ID:   ' + sale.id + '\nDate:      ' + sale.date.slice(0, 16).replace('T', ' ') + '\nCashier:   ' + user.name + '\n' + thin +
      cart.map(function (c) { return c.name.padEnd(20) + ' x' + String(c.qty).padEnd(3) + ' R' + money(c.qty * c.price).padStart(8) + '\n'; }).join('') +
      thin + 'TOTAL:'.padEnd(24) + ' R' + money(total(cart)).padStart(8) + '\n' + line + '     Thank you for shopping with us!\n';
  }

  /* ---------- start ---------- */
  document.getElementById('reset').addEventListener('click', function () { db = seed(); save(); login(); });
  load();
  login();
  popup('Terms & Disclaimer', '<p>' + esc('HealthFirst Pharmacy - Inventory Management System\n\nThis system is for authorized HealthFirst staff use only. All stock, sales, and user data shown in this system is for internal business use and must be kept confidential.\n\nBy clicking OK, you acknowledge that you are an authorized user of this system.') +
    '</p><p><br><strong>Demo note:</strong> HealthFirst is a made-up pharmacy, and everyone is welcome to look around.</p>', [{ text: 'OK' }]);
})();
