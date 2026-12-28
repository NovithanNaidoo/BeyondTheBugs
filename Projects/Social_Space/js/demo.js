/* Social Space demo: stands in for PHP and MySQL.
   It answers the same api/*.php calls the real app makes, using sample data
   kept in this browser's localStorage. Nothing is sent anywhere. */
(function () {
    'use strict';
    const KEY = 'socialspace-demo';
    const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
    const $ = (selector) => document.querySelector(selector);

    // Same job as htmlspecialchars() in PHP
    const esc = (text) => String(text).replace(/[&<>"']/g, (c) =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));

    // Same wording as time_elapsed() in includes/functions.php
    function timeAgo(time) {
        const age = Date.now() - time;
        const units = [[365 * DAY, 'y'], [30 * DAY, 'mo'], [DAY, 'd'], [HOUR, 'h'], [MIN, 'm']];
        const unit = units.find((u) => age >= u[0]);
        return unit ? Math.floor(age / unit[0]) + unit[1] + ' ago' : 'Just now';
    }

    // Profile picture: the uploaded one, or a circle with the person's initials
    function picture(user) {
        if (user.pic) return user.pic;
        const colours = ['#0f766e', '#7c3aed', '#b45309', '#be185d', '#1d4ed8'];
        const initials = user.full_name.split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0] || '').join('').toUpperCase();
        return 'data:image/svg+xml,' + encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="' +
            colours[user.id % colours.length] + '"/><text x="50" y="52" fill="#fff" font-family="Segoe UI,Arial,sans-serif" font-size="40" ' +
            'text-anchor="middle" dominant-baseline="central">' + esc(initials) + '</text></svg>').replace(/'/g, '%27');
    }

    // ---------------------------------------- sample data
    function sampleData() {
        const now = Date.now();
        return {
            signedIn: null,
            nextId: 100,
            users: [
                { id: 1, username: 'demo', full_name: 'Demo User', bio: 'Just looking around Social Space.' },
                { id: 2, username: 'lerato', full_name: 'Lerato Molefe', bio: '' },
                { id: 3, username: 'jason', full_name: 'Jason Pillay', bio: '' },
                { id: 4, username: 'amy', full_name: 'Amy Botha', bio: '' },
                { id: 5, username: 'sipho', full_name: 'Sipho Dlamini', bio: '' }
            ],
            posts: [
                { id: 1, user: 1, content: 'My next car to be owned soon', image: 'demo/car.jpg', likes: [2, 3], time: now - 3 * HOUR },
                { id: 2, user: 2, content: 'Sunset drive under the palms. No filter needed.', image: 'demo/palms.jpg', likes: [1, 3, 4], time: now - 9 * HOUR },
                { id: 3, user: 3, content: 'New graphics card day! Time to rebuild the whole PC.', image: 'demo/graphics-card.jpg', likes: [2], time: now - DAY - HOUR },
                { id: 4, user: 2, content: 'Anyone up for a hike this weekend?\nI was thinking of an early start on Saturday.', image: null, likes: [1], time: now - 2 * DAY },
                { id: 5, user: 1, content: 'Finally saw the sign in person.', image: 'demo/hills.jpg', likes: [2, 3, 5], time: now - 5 * DAY }
            ],
            comments: [
                { id: 1, post: 1, user: 3, text: 'Take me for a spin when you get it!', time: now - 2 * HOUR },
                { id: 2, post: 2, user: 1, text: 'Beautiful shot.', time: now - 8 * HOUR },
                { id: 3, post: 3, user: 2, text: 'Send photos when it is done.', time: now - DAY },
                { id: 4, post: 4, user: 3, text: 'Count me in.', time: now - 2 * DAY + 3 * HOUR }
            ],
            friendships: [
                { id: 1, from: 1, to: 2, status: 'accepted' },
                { id: 2, from: 3, to: 1, status: 'accepted' },
                { id: 3, from: 4, to: 1, status: 'pending' }
            ],
            messages: [
                { id: 1, from: 2, to: 1, text: 'Hey! Did you see my hike post?', time: now - 5 * HOUR },
                { id: 2, from: 1, to: 2, text: 'I did, Saturday works for me 😊', time: now - 4 * HOUR },
                { id: 3, from: 3, to: 1, text: 'The new card runs so quietly 🔥', time: now - DAY }
            ],
            themes: {}
        };
    }

    // ---------------------------------------- storage
    let db = null;
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* blocked or damaged */ }
    if (!db || !Array.isArray(db.users) || !Array.isArray(db.posts)) db = sampleData();

    function save() {
        try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch (e) { return false; }
    }
    const me = () => db.users.find((u) => u.id === db.signedIn);
    const userById = (id) => db.users.find((u) => u.id === id);
    const friendshipWith = (id) => db.friendships.find((f) =>
        (f.from === db.signedIn && f.to === id) || (f.to === db.signedIn && f.from === id));
    const inChat = (m, id) => (m.from === db.signedIn && m.to === id) || (m.from === id && m.to === db.signedIn);
    const person = (u) => ({ id: u.id, username: esc(u.username), full_name: esc(u.full_name), profile_pic: picture(u) });

    // Shrink an uploaded picture so it fits in browser storage
    async function readPicture(file, maxSize) {
        const url = URL.createObjectURL(file);
        try {
            const img = new Image();
            img.src = url;
            await img.decode();
            const scale = Math.min(1, maxSize / Math.max(img.naturalWidth, img.naturalHeight));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            return canvas.toDataURL('image/jpeg', 0.8);
        } finally {
            URL.revokeObjectURL(url);
        }
    }
    const allowed = (file) => /\.(jpe?g|png|gif)$/i.test(file.name);
    const chosen = (file) => file && typeof file === 'object' && file.size > 0;

    // ---------------------------------------- the pretend server
    const ok = (extra) => Object.assign({ success: true }, extra);
    const fail = (message) => ({ success: false, message });
    const FULL = 'This demo keeps everything in your browser and it is full. Try a smaller picture, or reset the demo.';

    const api = {
        async posts(q) {
            const id = Number(q.get('post_id'));
            const post = db.posts.find((p) => p.id === id);
            switch (q.get('action')) {
                case 'create': {
                    const file = q.get('image');
                    let image = null;
                    if (chosen(file)) {
                        if (!allowed(file)) return fail('Only JPG, PNG and GIF pictures are allowed.');
                        try { image = await readPicture(file, 1000); } catch (e) { return fail('That picture could not be read.'); }
                    }
                    db.posts.push({ id: db.nextId++, user: db.signedIn, content: q.get('content').trim(), image, likes: [], time: Date.now() });
                    if (!save()) { db.posts.pop(); return fail(FULL); }
                    return ok();
                }
                case 'delete':
                    if (!post || post.user !== db.signedIn) return fail('Unauthorized');
                    db.posts = db.posts.filter((p) => p !== post);
                    db.comments = db.comments.filter((c) => c.post !== id);
                    save();
                    return ok();
                case 'like': {
                    if (!post) return fail('Post not found');
                    const liked = !post.likes.includes(db.signedIn);
                    post.likes = liked ? post.likes.concat(db.signedIn) : post.likes.filter((u) => u !== db.signedIn);
                    save();
                    return ok({ liked, count: post.likes.length });
                }
                case 'comment':
                    if (!post) return fail('Post not found');
                    db.comments.push({ id: db.nextId++, post: id, user: db.signedIn, text: q.get('comment').trim(), time: Date.now() });
                    save();
                    return ok();
                case 'get_comments':
                    return ok({
                        comments: db.comments.filter((c) => c.post === id).map((c) => Object.assign(person(userById(c.user)), {
                            id: c.id, comment: esc(c.text), time_ago: timeAgo(c.time), can_delete: c.user === db.signedIn
                        }))
                    });
                case 'delete_comment': {
                    const comment = db.comments.find((c) => c.id === Number(q.get('comment_id')));
                    if (!comment || comment.user !== db.signedIn) return fail('Unauthorized');
                    db.comments = db.comments.filter((c) => c !== comment);
                    save();
                    return ok();
                }
                case 'share':
                    return ok();
            }
            return fail('Invalid action');
        },

        async friends(q) {
            const other = Number(q.get('friend_id'));
            const request = db.friendships.find((f) => f.id === Number(q.get('request_id')) && f.to === db.signedIn);
            switch (q.get('action')) {
                case 'send_request':
                    if (friendshipWith(other)) return fail('Request already exists');
                    db.friendships.push({ id: db.nextId++, from: db.signedIn, to: other, status: 'pending' });
                    save();
                    return ok();
                case 'accept_request':
                    if (request) request.status = 'accepted';
                    save();
                    return ok();
                case 'reject_request':
                    db.friendships = db.friendships.filter((f) => f !== request);
                    save();
                    return ok();
                case 'unfriend': {
                    const friendship = friendshipWith(other);
                    db.friendships = db.friendships.filter((f) => f !== friendship);
                    save();
                    return ok();
                }
                case 'get_requests':
                    return ok({
                        requests: db.friendships.filter((f) => f.to === db.signedIn && f.status === 'pending')
                            .map((f) => Object.assign(person(userById(f.from)), { id: f.id }))
                    });
                case 'get_friends':
                    return ok({
                        friends: db.users.filter((u) => (friendshipWith(u.id) || {}).status === 'accepted')
                            .sort((a, b) => a.full_name.localeCompare(b.full_name)).map(person)
                    });
            }
            return fail('Invalid action');
        },

        async messages(q) {
            const friend = Number(q.get('friend_id'));
            const themeKey = db.signedIn + '-' + friend;
            switch (q.get('action')) {
                case 'send': {
                    const from = db.signedIn, to = Number(q.get('receiver_id'));
                    const first = !db.messages.some((m) => m.auto && m.from === to && m.to === from);
                    db.messages.push({ id: db.nextId++, from, to, text: q.get('message').trim(), time: Date.now() });
                    save();
                    // One canned answer per friend, so the chat feels alive
                    if (first) {
                        setTimeout(() => {
                            db.messages.push({ id: db.nextId++, from: to, to: from, auto: true, time: Date.now(),
                                text: 'Got it! 👋 (This is an automatic demo reply.)' });
                            save();
                        }, 1500);
                    }
                    return ok();
                }
                case 'get':
                    return ok({
                        messages: db.messages.filter((m) => inChat(m, friend)).map((m) => ({
                            id: m.id, message: esc(m.text), is_mine: m.from === db.signedIn, time_ago: timeAgo(m.time)
                        }))
                    });
                case 'delete':
                    db.messages = db.messages.filter((m) => !(m.id === Number(q.get('message_id')) && m.from === db.signedIn));
                    save();
                    return ok();
                case 'delete_chat':
                    db.messages = db.messages.filter((m) => !inChat(m, friend));
                    save();
                    return ok();
                case 'set_theme':
                    db.themes[themeKey] = q.get('theme');
                    save();
                    return ok();
                case 'get_theme':
                    return ok({ theme: db.themes[themeKey] || 'default' });
            }
            return fail('Invalid action');
        },

        async profile(q) {
            const user = me(), before = Object.assign({}, user), file = q.get('profile_pic');
            if (chosen(file)) {
                if (!allowed(file)) return fail('Invalid file type. Only JPG, PNG, GIF allowed.');
                try { user.pic = await readPicture(file, 300); } catch (e) { return fail('That picture could not be read.'); }
            }
            user.full_name = q.get('full_name').trim() || before.full_name;
            user.bio = q.get('bio').trim();
            if (!save()) { Object.assign(user, before, { pic: before.pic }); return fail(FULL); }
            return ok();
        },

        async search(q) {
            const term = q.get('query').trim().toLowerCase();
            return ok({
                users: db.users.filter((u) => u.id !== db.signedIn && (u.username + '\n' + u.full_name).toLowerCase().includes(term))
                    .slice(0, 10).map((u) => {
                        const f = friendshipWith(u.id);
                        const status = !f ? 'none' : f.status === 'accepted' ? 'friend' : f.from === db.signedIn ? 'pending_sent' : 'pending_received';
                        return Object.assign(person(u), { friendship_status: status });
                    })
            });
        }
    };

    // Answer the app's own fetch('api/....php') calls from the code above
    const realFetch = window.fetch;
    window.fetch = async function (url, options) {
        const call = /^api\/(\w+)\.php(?:\?(.*))?$/.exec(String(url));
        if (!call || !api[call[1]]) return realFetch.apply(window, arguments);
        const result = await api[call[1]]((options && options.body) || new URLSearchParams(call[2]));
        return new Response(JSON.stringify(result), { headers: { 'Content-Type': 'application/json' } });
    };

    // ---------------------------------------- pages
    const page = document.body.dataset.page;

    function show(kind, message) {
        const box = $('#auth-message');
        box.className = kind + '-message';
        box.textContent = message;
        box.hidden = false;
    }

    const reset = $('#demo-reset');
    if (reset) {
        reset.addEventListener('click', () => {
            const signedIn = db.signedIn === 1 ? 1 : null;
            db = sampleData();
            db.signedIn = signedIn;
            save();
            location.reload();
        });
    }

    if (page === 'login' || page === 'register') {
        if (me()) { location.replace('dashboard.html'); return; }
        $('#auth-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const form = new FormData(e.target);
            const username = form.get('username').trim();
            const existing = db.users.find((u) => u.username.toLowerCase() === username.toLowerCase());

            if (page === 'login') {
                // Sample friends can't be signed in to; the demo account and new accounts can
                if (!existing || (existing.id > 1 && existing.id < 100)) {
                    show('error', 'Invalid username or password. Try the username "demo".');
                    return;
                }
                db.signedIn = existing.id;
                if (!save()) { show('error', 'This demo needs browser storage, which is switched off here.'); return; }
                location.href = 'dashboard.html';
                return;
            }

            // The password is checked like the real app does, but never stored
            const password = form.get('password'), full_name = form.get('full_name').trim();
            if (!username || !full_name) show('error', 'All fields are required');
            else if (password.length < 6) show('error', 'Password must be at least 6 characters');
            else if (password !== form.get('confirm_password')) show('error', 'Passwords do not match');
            else if (existing) show('error', 'Username or email already exists');
            else {
                const id = db.nextId++;
                db.users.push({ id, username, full_name, bio: '' });
                db.friendships.push({ id: db.nextId++, from: 2, to: id, status: 'pending' });
                if (!save()) { show('error', 'This demo needs browser storage, which is switched off here.'); return; }
                e.target.reset();
                show('success', 'Registration successful! You can now login.');
            }
        });
        return;
    }

    // Dashboard and profile need someone signed in
    const user = me();
    if (!user) { location.replace('index.html'); return; }

    $('#logout').addEventListener('click', () => { db.signedIn = null; save(); });

    // The same post card that dashboard.php and profile.php print
    function postCard(post) {
        const author = userById(post.user);
        const id = post.id;
        const comments = db.comments.filter((c) => c.post === id).length;
        return `
            <div class="post-card" data-post-id="${id}">
                <div class="post-header">
                    <div class="post-user">
                        <img src="${picture(author)}" alt="Profile" class="post-avatar">
                        <div>
                            <h4>${esc(author.full_name)}</h4>
                            <span class="post-time">${timeAgo(post.time)}</span>
                        </div>
                    </div>
                    ${post.user === user.id ? `<button class="delete-btn" aria-label="Delete post" onclick="deletePost(${id})">🗑️</button>` : ''}
                </div>
                <div class="post-content">
                    <p>${esc(post.content).replace(/\r?\n/g, '<br>')}</p>
                    ${post.image ? `<img src="${esc(post.image)}" alt="Post" class="post-image">` : ''}
                </div>
                <div class="post-stats">
                    <span>${post.likes.length} likes</span>
                    <span>${comments} comments</span>
                </div>
                <div class="post-actions">
                    <button onclick="likePost(${id})" class="action-btn ${post.likes.includes(user.id) ? 'liked' : ''}">❤️ Like</button>
                    <button onclick="toggleComments(${id})" class="action-btn">💬 Comment</button>
                    <button onclick="sharePost(${id})" class="action-btn">🔗 Share</button>
                </div>
                <div class="comments-section" id="comments-${id}" style="display:none;">
                    <div class="comments-list"></div>
                    <div class="comment-input">
                        <input type="text" placeholder="Write a comment..." id="comment-input-${id}">
                        <button onclick="addComment(${id})">Send</button>
                    </div>
                </div>
            </div>`;
    }

    const posts = db.posts.filter((p) => page === 'dashboard' || p.user === user.id).sort((a, b) => b.time - a.time);
    $('#posts-feed').innerHTML = posts.length ? posts.map(postCard).join('') : '<div class="no-posts"><p>No posts yet</p></div>';

    if (page === 'profile') {
        document.title = user.full_name + ' - Social Space';
        $('.profile-picture').src = picture(user);
        $('#profile-name').textContent = user.full_name;
        $('.username-text').textContent = '@' + user.username;
        const bio = $('.bio-text');
        if (user.bio) bio.innerHTML = esc(user.bio).replace(/\r?\n/g, '<br>');
        else {
            bio.textContent = 'No bio yet. Click edit to add one!';
            bio.style.cssText = 'color: #94a3b8; font-style: italic;';
        }
        $('#post-count').textContent = posts.length;
        $('#friend-count').textContent = db.friendships.filter((f) => f.status === 'accepted' && (f.from === user.id || f.to === user.id)).length;
        $('#edit-profile-form [name="full_name"]').value = user.full_name;
        $('#edit-profile-form [name="bio"]').value = user.bio;
    }
}());
