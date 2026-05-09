// Member portal — multi-page DSGo app.
//
// Routes: / (overview), /posts (your posts), /preferences.
// Logged-out users see a sign-in prompt.
//
// Bridge notes (confirmed from transport.ts):
//   - dsgo.user.current() -> { id, name, slug, email, avatar_url, roles } | null
//   - dsgo.posts.list(q) passes q straight to /wp/v2/posts via URLSearchParams.
//     WP REST accepts `author` as a single int ID — so { author: user.id } works.
//   - dsgo.storage.user.get(key) returns the value directly (already unwrapped).
//   - dsgo.router.subscribe(fn) where fn receives { path, search, hash, state }.

const dsgo = window.dsgo;
const view = document.getElementById('view');

function el(tag, opts) {
    var args = Array.prototype.slice.call(arguments, 2);
    opts = opts || {};
    var node = document.createElement(tag);
    if (opts.class) node.className = opts.class;
    if (opts.text != null) node.textContent = opts.text;
    if (opts.href) node.href = opts.href;
    if (opts.target) node.target = opts.target;
    if (opts.rel) node.rel = opts.rel;
    for (var i = 0; i < args.length; i++) {
        if (args[i]) node.appendChild(args[i]);
    }
    return node;
}

function setActive(path) {
    document.querySelectorAll('.nav__link').forEach(function(a) {
        a.classList.toggle('nav__link--active', a.dataset.route === path);
    });
}

function postTitle(p) {
    if (p.title && typeof p.title === 'object' && p.title.rendered != null) return p.title.rendered;
    if (typeof p.title === 'string') return p.title;
    return '(untitled)';
}

function showCard() {
    var kids = Array.prototype.slice.call(arguments);
    view.replaceChildren.apply(view, kids);
}

function showError(err) {
    showCard(el('div', { class: 'card error', text: err && err.message ? err.message : String(err) }));
}

async function renderHome() {
    setActive('/');
    try {
        var user = await dsgo.user.current();
        if (!user || !user.id) { renderSignedOut(); return; }
        var initial = (user.name || user.slug || '?').charAt(0).toUpperCase();

        var avatar = el('div', { class: 'avatar', text: initial });
        var greeting = el('h2', { text: 'Hi, ' + (user.name || user.slug) });
        var sub = el('p', { class: 'muted', text: 'Logged in as ' + (user.email || '(no email)') });
        var userBlock = el('div', null, greeting, sub);
        var row = el('div', { class: 'row' }, avatar, userBlock);
        var card1 = el('div', { class: 'card' }, row);
        var card2 = el('div', { class: 'card' }, el('p', { text: 'Use the nav above to see your posts or change preferences.' }));
        showCard(card1, card2);
    } catch (err) { showError(err); }
}

async function renderPosts() {
    setActive('/posts');
    try {
        var user = await dsgo.user.current();
        if (!user || !user.id) { renderSignedOut(); return; }

        // posts.list passes params straight to /wp/v2/posts via URLSearchParams.
        // WP REST accepts `author` as a single int — passes through as "author=<id>".
        var result = await dsgo.posts.list({ author: user.id, per_page: 20, orderby: 'date', order: 'desc' });
        // result shape: { items: Post[], total, total_pages }
        var posts = (result && Array.isArray(result.items)) ? result.items : (Array.isArray(result) ? result : []);

        var card = el('div', { class: 'card' }, el('h2', { text: 'Your posts' }));
        if (!posts.length) {
            card.appendChild(el('p', { class: 'muted', text: "You haven't written any posts yet." }));
        } else {
            var list = el('ul', { class: 'posts-list' });
            posts.forEach(function(p) {
                var link = p.link || p.permalink || '';
                var a = el('a', { href: link, target: '_top', rel: 'noopener', text: postTitle(p) });
                var dateStr = p.date ? new Date(p.date).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '';
                var date = el('span', { class: 'muted', text: dateStr });
                list.appendChild(el('li', null, a, date));
            });
            card.appendChild(list);
        }
        showCard(card);
    } catch (err) { showError(err); }
}

async function renderPreferences() {
    setActive('/preferences');
    try {
        var user = await dsgo.user.current();
        if (!user || !user.id) { renderSignedOut(); return; }

        // storage.user.get returns the value directly (already unwrapped by transport.ts)
        var stored = null;
        try { stored = await dsgo.storage.user.get('prefs'); } catch (_) {}
        var prefs = (stored && typeof stored === 'object' && !Array.isArray(stored))
            ? stored
            : { density: 'comfortable', notify: 'weekly' };

        var form = document.createElement('form');
        form.id = 'prefs-form';

        function selectField(id, labelText, options, current) {
            var wrap = el('div', { class: 'field' });
            wrap.appendChild(el('label', { text: labelText }));
            var select = document.createElement('select');
            select.name = id;
            options.forEach(function(opt) {
                var o = document.createElement('option');
                o.value = opt.value;
                o.textContent = opt.label;
                if (current === opt.value) o.selected = true;
                select.appendChild(o);
            });
            wrap.appendChild(select);
            return { wrap: wrap, select: select };
        }

        var density = selectField('density', 'Display density', [
            { value: 'comfortable', label: 'Comfortable' },
            { value: 'compact',     label: 'Compact' },
        ], prefs.density);
        form.appendChild(density.wrap);

        var notify = selectField('notify', 'Notification frequency', [
            { value: 'daily',  label: 'Daily' },
            { value: 'weekly', label: 'Weekly' },
            { value: 'none',   label: 'None' },
        ], prefs.notify);
        form.appendChild(notify.wrap);

        var submitBtn = document.createElement('button');
        submitBtn.className = 'btn btn--primary';
        submitBtn.type = 'submit';
        submitBtn.textContent = 'Save';
        form.appendChild(submitBtn);

        var saveStatus = el('span', { class: 'muted' });
        saveStatus.style.marginLeft = '1rem';
        form.appendChild(saveStatus);

        form.addEventListener('submit', async function(e) {
            e.preventDefault();
            try {
                await dsgo.storage.user.set('prefs', { density: density.select.value, notify: notify.select.value });
                saveStatus.textContent = 'Saved';
                setTimeout(function() { saveStatus.textContent = ''; }, 2000);
            } catch (err) {
                saveStatus.textContent = 'Save failed';
            }
        });

        var card = el('div', { class: 'card' }, el('h2', { text: 'Preferences' }), form);
        showCard(card);
    } catch (err) { showError(err); }
}

function renderSignedOut() {
    var card = el('div', { class: 'card signin-prompt' });
    card.appendChild(el('h2', { text: 'Sign in to see your portal' }));
    card.appendChild(el('p', { class: 'muted', text: 'Your account, your posts, and your preferences live here.' }));
    var link = el('a', {
        class: 'btn btn--primary',
        href: '/wp-login.php?redirect_to=' + encodeURIComponent('/apps/account'),
        target: '_top',
        text: 'Sign in',
    });
    card.appendChild(link);
    showCard(card);
}

var routes = { '/': renderHome, '/posts': renderPosts, '/preferences': renderPreferences };

function navigate(path) {
    var fn = routes[path] || renderHome;
    fn();
}

document.querySelectorAll('.nav__link').forEach(function(a) {
    a.addEventListener('click', function(e) {
        e.preventDefault();
        var path = a.dataset.route;
        if (dsgo.router && dsgo.router.navigate) {
            dsgo.router.navigate(path);
        }
        navigate(path);
    });
});

if (dsgo.router && dsgo.router.subscribe) {
    dsgo.router.subscribe(function(loc) {
        navigate(loc.path);
    });
}

(async function bootstrap() {
    if (dsgo.ready) await dsgo.ready;
    var initialPath = (dsgo.context && dsgo.context.path) ? dsgo.context.path : '/';
    navigate(initialPath);
})();
