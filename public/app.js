import { CATALOGUE, UNITS, WHOLE_UNITS, ROOMS, amount } from '/catalogue.js';
import { icon } from '/icons.js';
import { LANGUAGES, MONTHS, say, term, sizeWords, plainDigits } from '/i18n.js';

const app = document.getElementById('app');
const toastBox = document.getElementById('toast');
const [, area, token] = location.pathname.split('/');

// ---------- Small helpers ----------

// Text always goes in as text, never as HTML, so typed-in names are safe to show.
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false || value === null) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (key === 'value' || key === 'checked') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const memory = (kind) => ({
  get(key) { try { return JSON.parse(window[kind].getItem(key)); } catch { return null; } },
  set(key, value) { try { window[kind].setItem(key, JSON.stringify(value)); } catch { /* private browsing */ } },
  drop(key) { try { window[kind].removeItem(key); } catch { /* private browsing */ } },
});
const saved = memory('localStorage');
const session = memory('sessionStorage');

const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
// ---------- Language ----------

let lang = saved.get('language');
if (!LANGUAGES.some(([code]) => code === lang)) {
  lang = navigator.languages.map((l) => l.slice(0, 2)).find((l) => LANGUAGES.some(([code]) => code === l)) ?? 'en';
}
let redraw = () => {}; // Each page sets this, so changing language never loses what was typed.
const tr = (text, vars) => say(lang, text, vars);
const word = (text) => term(lang, text);

function languageBar() {
  document.documentElement.lang = lang;
  const bar = document.getElementById('languages');
  bar.setAttribute('aria-label', tr('Language'));
  bar.replaceChildren(...LANGUAGES.map(([code, name]) => h('button', {
    type: 'button', lang: code, 'aria-pressed': String(code === lang),
    onclick: () => {
      lang = code;
      saved.set('language', code);
      toastBox.replaceChildren();
      languageBar();
      redraw();
      bar.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
    },
  }, name)));
}

// ---------- More helpers ----------

const plural = (n) => (n === 1 ? tr('1 product') : tr('{n} products', { n }));
const howMuch = (qty, unit) => (lang === 'en' ? amount(qty, unit) : `${qty} ${word(unit)}`);
// Many phones have no Odia dates built in, so month names come from our own list.
const time = (ms) => {
  const date = new Date(ms);
  const clock = date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return `${date.getDate()} ${MONTHS[lang][date.getMonth()]}, ${clock}`;
};
const whatsapp = (message) => `https://wa.me/?text=${encodeURIComponent(message)}`;

async function api(method, path, body) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 10_000);
  let res, data;
  try {
    res = await fetch(`/api${path}`, {
      method, signal: stop.signal,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body && JSON.stringify(body),
    });
    data = await res.json();
  } catch {
    throw Object.assign(new Error(tr('Not saved. Check your internet, then try again.')), { offline: true });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw Object.assign(new Error(tr(data.error)), { status: res.status });
  return data;
}

let toastTimer;
function toast(message, action) {
  clearTimeout(toastTimer);
  toastBox.replaceChildren(h('div', {}, h('span', {}, message),
    action && h('button', { type: 'button', onclick: () => { toastBox.replaceChildren(); action.run(); } }, action.label)));
  toastTimer = setTimeout(() => toastBox.replaceChildren(), action ? 9000 : 3500);
}

async function copy(value, message) {
  let ok = false;
  try {
    await navigator.clipboard.writeText(value);
    ok = true;
  } catch {
    // Phones on plain Wi-Fi links have no clipboard access, so use the older way.
    const box = h('textarea', { value, readonly: true });
    document.body.append(box);
    box.select();
    box.setSelectionRange(0, value.length);
    try { ok = document.execCommand('copy'); } catch { /* handled below */ }
    box.remove();
  }
  toast(ok ? message : tr('Could not copy. Press and hold the text to copy it.'));
}

function show({ focus = true, bar = false }, ...children) {
  app.replaceChildren(...children.flat().filter(Boolean));
  app.classList.toggle('has-bar', bar);
  if (focus) {
    scrollTo(0, 0);
    const title = app.querySelector('h1');
    if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
  }
}

// Runs a save with the button locked, and puts any problem right beside the button.
async function submit(button, errorBox, busyLabel, work) {
  if (button.disabled) return;
  const label = button.textContent;
  button.disabled = true;
  button.textContent = busyLabel;
  errorBox.hidden = true;
  try {
    await work();
  } catch (err) {
    errorBox.textContent = err.message;
    errorBox.hidden = false;
    errorBox.scrollIntoView({ block: 'nearest' });
  }
  button.disabled = false;
  button.textContent = label;
}
const errorLine = () => h('p', { class: 'error', role: 'alert', hidden: true });

const field = (label, optional, control) => h('label', { class: 'field' },
  h('span', { class: 'name' }, label, optional && h('small', {}, ` (${tr('optional')})`)), control);

const typeIcon = (type) => CATALOGUE.find((c) => c.type === type)?.icon ?? 'own';
// Sizes like "6 A" stay together on one line.
const isListed = (i) => CATALOGUE.find((c) => c.type === i.type)?.products.find((k) => k.name === i.product);
const sizeText = (i, size) => (isListed(i)?.sizes.includes(size) ? sizeWords(lang, size) : size);
const title = (i) => [word(i.product), sizeText(i, i.size).replaceAll(' ', '\u00a0'), word(i.colour)].filter(Boolean).join(', ');

function groupByType(items) {
  const order = CATALOGUE.map((c) => c.type);
  const groups = Map.groupBy ? Map.groupBy(items, (i) => i.type) : items.reduce((m, i) => m.set(i.type, [...(m.get(i.type) ?? []), i]), new Map());
  const rank = (t) => (order.includes(t) ? order.indexOf(t) : order.length);
  return [...groups].sort(([a], [b]) => rank(a) - rank(b));
}
const groupHeading = (type) => h('h2', {}, icon(typeIcon(type)), word(type));

function problemPage(err, retry) {
  document.title = 'Hoik';
  redraw = () => problemPage(err, retry);
  show({}, err.offline
    ? [h('h1', {}, tr('Cannot open the list')), h('p', { class: 'lead' }, tr('Check your internet, then try again.')),
      h('div', { class: 'block' }, h('button', { class: 'btn main', type: 'button', onclick: retry }, tr('Try again')))]
    : [h('h1', {}, tr('This link does not work')),
      h('p', { class: 'lead' }, tr('Part of the link may be missing. Ask the person who sent it to send it again.')),
      h('div', { class: 'block' }, h('a', { class: 'btn', href: '/' }, tr('Make a new list')))]);
}

// Keeps both sides up to date while the page is on screen.
function keepFresh(refresh) {
  setInterval(() => { if (!document.hidden) refresh(); }, 4000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
}

// ---------- Homeowner: start a list ----------

const homeForm = { requestId: newId(), name: '', address: '', note: '' };
function homePage() {
  redraw = homePage;
  const keep = (key) => ({ value: homeForm[key], oninput: (e) => { homeForm[key] = e.target.value; } });
  const name = h('input', { ...keep('name'), type: 'text', maxlength: 80, autocomplete: 'off', placeholder: tr('For example: Sharma house') });
  const address = h('input', { ...keep('address'), type: 'text', maxlength: 200, autocomplete: 'street-address' });
  const note = h('textarea', { ...keep('note'), maxlength: 500, rows: 3, placeholder: tr('For example: 3 bedrooms, new wiring everywhere') });
  const error = errorLine();
  const button = h('button', { class: 'btn main' }, tr('Make the link'));
  const lists = saved.get('lists') ?? [];

  show({ focus: false },
    h('p', { class: 'brand' }, h('img', { src: '/favicon.svg', alt: '', width: 36, height: 36 }), 'Hoik'),
    h('h1', {}, tr('Ask your electrician what to buy')),
    h('p', { class: 'lead' }, tr('Send one link. Your electrician fills in the products, and you get a shopping list.')),
    h('form', {
      class: 'panel block', novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        submit(button, error, tr('Making the link…'), async () => {
          if (!name.value.trim()) { name.focus(); throw new Error(tr('Give the house a name first.')); }
          const { ownerToken } = await api('POST', '/jobs', { requestId: homeForm.requestId, name: name.value, address: address.value, note: note.value });
          saved.set('lists', [{ token: ownerToken, name: name.value.trim() }, ...lists]);
          location.href = `/my/${ownerToken}`;
        });
      },
    },
    field(tr('Name of the house'), false, name),
    field(tr('Address'), true, address),
    field(tr('What work is needed?'), true, note),
    h('div', { class: 'block stack' }, error, button)),
    lists.length > 0 && h('section', { class: 'group' }, h('h2', {}, tr('Your lists')),
      h('ul', { class: 'rows' }, lists.map((l) => h('li', {}, h('a', { class: 'row', href: `/my/${l.token}` },
        h('span', { class: 'what' }, h('b', {}, l.name)), h('span', { class: 'do' }, tr('Open'))))))));
}

// ---------- Homeowner: see the list and buy ----------

// Same product in two rooms becomes one line with the total, because that is what you ask for in the shop.
function combine(items) {
  const lines = new Map();
  for (const i of items) {
    const key = JSON.stringify([i.type, i.product, i.size, i.colour, i.unit, i.note, i.bought]);
    const line = lines.get(key) ?? { ...i, qty: 0, parts: [], rooms: new Map() };
    line.qty = Math.round((line.qty + i.qty) * 1000) / 1000;
    line.parts.push({ id: i.id, rev: i.rev });
    line.changed ||= i.changed;
    if (i.room) line.rooms.set(i.room, Math.round(((line.rooms.get(i.room) ?? 0) + i.qty) * 1000) / 1000);
    lines.set(key, line);
  }
  return [...lines.values()];
}
const roomText = (line) => (line.parts.length === 1
  ? [...line.rooms.keys()].map(word).join('')
  : [...line.rooms].map(([room, qty]) => `${word(room)} ${qty}`).join(', '));

function shopText(job) {
  const out = [tr('Electrical shopping list: {name}', { name: job.name })];
  for (const [type, items] of groupByType(job.items.filter((i) => !i.bought))) {
    out.push('', word(type));
    for (const l of combine(items)) out.push(`- ${title(l)}: ${howMuch(l.qty, l.unit)}${l.note ? ` (${l.note})` : ''}`);
  }
  return out.join('\n');
}

async function ownerPage() {
  const path = `/my/${token}`;
  let job, last, busy = false, asked = 0;

  function sharePanel() {
    const message = tr('Hello, please fill in the electrical products we need to buy for {name}. Tap this link: {link}', { name: job.name, link: job.shareLink });
    return [
      h('a', { class: 'btn go', href: whatsapp(message), target: '_blank', rel: 'noopener' }, tr('Send on WhatsApp')),
      h('button', { class: 'btn', type: 'button', onclick: () => copy(job.shareLink, tr('Link copied')) }, tr('Copy the link')),
      h('p', {}, tr('Or let your electrician point their phone camera at this:')),
      h('img', { class: 'qr', src: `/api${path}/qr.svg`, alt: tr('QR code that opens the electrician’s link'), width: 208, height: 208 }),
      h('span', { class: 'link' }, job.shareLink),
    ];
  }

  async function tick(line, box) {
    busy = true;
    box.disabled = true;
    try {
      await api('POST', `${path}/bought`, { items: line.parts, bought: box.checked });
    } catch (err) {
      toast(err.message);
      box.checked = line.bought;
    }
    busy = false;
    box.disabled = false;
    await refresh();
  }

  function row(line) {
    const what = h('span', { class: 'what' }, h('b', {}, title(line)),
      line.rooms.size > 0 && h('span', {}, roomText(line)), line.note && h('span', {}, line.note),
      line.changed && !line.bought && h('span', { class: 'flag' }, tr('New or changed')));
    const many = h('span', { class: 'many' }, howMuch(line.qty, line.unit));
    if (!job.sentAt) return h('li', {}, h('div', { class: 'row' }, what, many));
    const box = h('input', { type: 'checkbox', class: 'tick', id: `t-${line.parts[0].id}`, checked: line.bought, onchange: () => tick(line, box) });
    return h('li', { class: line.bought && 'done' }, h('label', { class: 'row' }, box, what, many));
  }

  function draw(focus) {
    const n = job.items.length;
    const who = job.electricianName || tr('Your electrician');
    const left = job.items.filter((i) => !i.bought);
    const focused = document.activeElement?.id;
    const open = [...app.querySelectorAll('details')].map((d) => d.open);
    document.title = tr('{name}: shopping list', { name: job.name });
    show({ focus },
      h('a', { class: 'back no-print', href: '/' }, tr('All lists')),
      h('h1', {}, job.name),
      job.address && h('p', { class: 'lead' }, job.address),

      !job.sentAt && h('section', { class: 'panel block stack' }, h('h2', {}, tr('Send this link to your electrician')), ...sharePanel()),
      !job.sentAt && h('p', { class: 'notice block' }, n === 0
        ? tr('Waiting for your electrician. Products will show up here by themselves.')
        : tr('Your electrician has added {products} so far. Wait until they finish before you buy.', { products: plural(n) })),

      job.sentAt && h('p', { class: `${left.length ? 'notice' : 'good'} block no-print` }, left.length
        ? tr('{who} sent this list on {time}. Tick each product when you buy it.', { who, time: time(job.sentAt) })
        : tr('Everything on the list is bought.')),
      job.changedAt && left.length > 0 && h('p', { class: 'error block no-print' }, tr('{who} changed the list after sending it, on {time}. Check it before you buy.', { who, time: time(job.changedAt) })),

      groupByType(job.items).map(([type, items]) => h('section', { class: 'group' }, groupHeading(type), h('ul', { class: 'rows' }, combine(items).map(row)))),

      job.sentAt && h('section', { class: 'block stack no-print' },
        left.length > 0 && h('a', { class: 'btn go', href: whatsapp(shopText(job)), target: '_blank', rel: 'noopener' }, tr('Send to the shop on WhatsApp')),
        left.length > 0 && h('button', { class: 'btn', type: 'button', onclick: () => copy(shopText(job), tr('List copied')) }, tr('Copy the list')),
        h('button', { class: 'btn', type: 'button', onclick: () => print() }, tr('Print'))),

      h('section', { class: 'block no-print' },
        job.sentAt && h('details', {}, h('summary', {}, tr('Show the electrician’s link')), h('div', { class: 'panel stack' }, ...sharePanel())),
        h('details', {}, h('summary', {}, tr('Open this list on another phone')),
          h('div', { class: 'panel stack' }, h('p', {}, tr('This link is only for you. Do not send it to the electrician.')),
            h('button', { class: 'btn', type: 'button', onclick: () => copy(job.ownerLink, tr('Your link copied')) }, tr('Copy my own link')),
            h('span', { class: 'link' }, job.ownerLink)))));
    const details = app.querySelectorAll('details');
    if (details.length === open.length) details.forEach((d, i) => { d.open = open[i]; });
    if (!focus && focused) document.getElementById(focused)?.focus({ preventScroll: true });
  }

  async function refresh(first = false) {
    if (busy) return;
    const mine = ++asked;
    try {
      const fresh = await api('GET', path);
      if (mine !== asked || busy) return;
      job = fresh;
      const now = JSON.stringify(job);
      if (now !== last) { last = now; draw(first); }
      if (first) {
        const lists = saved.get('lists') ?? [];
        if (!lists.some((l) => l.token === token)) saved.set('lists', [{ token, name: job.name }, ...lists]);
        keepFresh(refresh);
      }
    } catch (err) {
      if (first) problemPage(err, () => refresh(true));
    }
  }
  redraw = () => { if (job) draw(false); };
  await refresh(true);
}

// ---------- Electrician: fill in the list ----------

async function electricianPage() {
  const path = `/list/${token}`;
  const draftKey = `draft-${token}`;
  let job, last, asked = 0;
  let draft = session.get(draftKey);

  const keepDraft = () => session.set(draftKey, draft);
  const go = (hash) => { location.hash = hash; };
  const finish = () => { draft = null; session.drop(draftKey); history.replaceState(null, '', '#'); route(); };

  const back = (label, hash) => h('button', { class: 'back', type: 'button', onclick: () => go(hash) }, label);

  // "Write your own" box, the same on the type screen and the product screen.
  function ownBox(label, placeholder, max, next) {
    const input = h('input', { type: 'text', maxlength: max, placeholder, autocomplete: 'off' });
    const error = errorLine();
    return h('form', {
      class: 'panel block stack', novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const value = input.value.replace(/\s+/g, ' ').trim();
        if (value) return next(value);
        error.textContent = tr('Write a name first.');
        error.hidden = false;
        input.focus();
      },
    }, field(label, false, input), error, h('button', { class: 'btn' }, tr('Use this')));
  }

  function listView(focus) {
    const n = job.items.length;
    const dialog = h('dialog', { 'aria-labelledby': 'send-title' });
    const name = h('input', { type: 'text', maxlength: 60, autocomplete: 'name', value: job.electricianName || saved.get('my-name') || '' });
    const error = errorLine();
    const button = h('button', { class: 'btn go' }, tr('Send list'));
    dialog.append(h('form', {
      class: 'stack', novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        submit(button, error, tr('Sending…'), async () => {
          accept(await api('POST', `${path}/send`, { name: name.value }));
          saved.set('my-name', name.value.trim());
          dialog.close();
          listView(true);
          toast(tr('List sent'));
        });
      },
    },
    h('h2', { id: 'send-title' }, tr('Send {products}?', { products: plural(n) })),
    h('p', {}, tr('The homeowner will start buying from this list.')),
    field(tr('Your name'), true, name), error, button,
    h('button', { class: 'btn', type: 'button', onclick: () => dialog.close() }, tr('Not yet'))));

    show({ focus, bar: true },
      h('h1', {}, job.name),
      job.address && h('p', { class: 'lead' }, job.address),
      job.note && h('p', { class: 'panel block' }, h('b', {}, tr('Work needed: ')), job.note),
      job.sentAt
        ? h('p', { class: 'good block' }, tr('List sent. You can still make changes. The homeowner sees them straight away.'))
        : n === 0 && h('p', { class: 'lead' }, tr('Add each product the house needs. When you finish, send the list.')),
      groupByType(job.items).map(([type, items]) => h('section', { class: 'group' }, groupHeading(type),
        h('ul', { class: 'rows' }, items.map((i) => {
          const inside = [
            h('span', { class: 'what' }, h('b', {}, title(i)), i.room && h('span', {}, word(i.room)), i.note && h('span', {}, i.note),
              h('span', { class: i.bought ? '' : 'do' }, i.bought ? tr('Already bought') : tr('Change'))),
            h('span', { class: 'many' }, howMuch(i.qty, i.unit)),
          ];
          return h('li', {}, i.bought ? h('div', { class: 'row' }, inside)
            : h('button', { class: 'row', type: 'button', onclick: () => { draft = { ...i, qty: String(i.qty), old: i }; keepDraft(); go('details'); } }, inside));
        })))),
      h('div', { class: 'bar' }, h('div', { class: 'stack' },
        h('button', { class: 'btn main', type: 'button', onclick: () => go('add') }, tr('Add a product')),
        n > 0 && !job.sentAt && h('button', { class: 'btn go', type: 'button', onclick: () => { error.hidden = true; dialog.showModal(); } }, tr('Finished? Send the list')))),
      dialog);
  }

  function typesView() {
    const own = [...new Set(job.items.map((i) => i.type))].filter((t) => !CATALOGUE.some((c) => c.type === t));
    const pick = (type) => go(`add/${encodeURIComponent(type)}`);
    show({}, back(tr('Back to the list'), ''), h('h1', {}, tr('What do you need?')),
      h('div', { class: 'switchplate block' }, h('div', { class: 'rockers' },
        [...CATALOGUE.map((c) => c.type), ...own].map((type) => h('button', { class: 'rocker', type: 'button', onclick: () => pick(type) }, icon(typeIcon(type)), word(type))))),
      ownBox(tr('Something else? Write the type'), tr('For example: Solar'), 60, pick));
  }

  function productsView(type) {
    const known = CATALOGUE.find((c) => c.type === type)?.products ?? [];
    const own = [...new Set(job.items.filter((i) => i.type === type).map((i) => i.product))].filter((x) => !known.some((k) => k.name === x));
    const pick = (product) => {
      // Going back and picking the same product keeps what was already filled in.
      // After a failed save it starts fresh, in case that save did reach the list.
      if (!draft || draft.old || draft.tried || job.items.some((i) => i.id === draft.id) || draft.type !== type || draft.product !== product) {
        const unit = known.find((k) => k.name === product)?.unit ?? 'pieces';
        draft = { id: newId(), type, product, size: '', colour: '', qty: '', unit, room: '', note: '' };
        keepDraft();
      }
      go('details');
    };
    show({}, back(tr('Back to types'), 'add'), h('h1', {}, word(type)),
      known.length + own.length > 0 && h('ul', { class: 'rows block' }, [...known.map((k) => k.name), ...own].map((name) => h('li', {},
        h('button', { class: 'row', type: 'button', onclick: () => pick(name) }, h('span', { class: 'what' }, h('b', {}, word(name))))))),
      ownBox(known.length + own.length ? tr('Not here? Write the product') : tr('Write the product'), tr('Product name'), 100, pick));
  }

  // A set of choices plus "Other", which opens a box to write in.
  function choices(label, key, options, { required = false, max = 40, onpick } = {}) {
    const isOther = Boolean(draft[key]) && !options.includes(draft[key]);
    const other = h('input', { type: 'text', maxlength: max, 'aria-label': tr('{label}: write your own', { label }), placeholder: tr('Write it here'), value: isOther ? draft[key] : '', hidden: !isOther,
      oninput: () => { draft[key] = other.value; keepDraft(); onpick?.(); } });
    const chip = (text, checked, pick) => {
      const radio = h('input', { type: 'radio', name: key, checked, onchange: () => { if (radio.checked) pick(); } });
      if (!required) radio.addEventListener('click', () => {
        // Tapping a chosen optional answer again clears it.
        if (radio.dataset.on) { radio.checked = false; draft[key] = ''; other.hidden = true; keepDraft(); }
        const on = radio.checked;
        box.querySelectorAll('input[type=radio]').forEach((r) => delete r.dataset.on);
        if (on) radio.dataset.on = '1';
      });
      if (checked) radio.dataset.on = '1';
      return h('label', { class: 'chip' }, radio, h('span', {}, text));
    };
    const box = h('div', { class: 'chips' });
    box.append(
      ...options.map((o) => chip(key === 'size' ? sizeText(draft, o) : word(o), draft[key] === o, () => { draft[key] = o; other.hidden = true; keepDraft(); onpick?.(); })),
      chip(tr('Other'), isOther, () => { draft[key] = other.value; other.hidden = false; other.focus(); keepDraft(); onpick?.(); }));
    return h('fieldset', {}, h('legend', { class: 'name' }, label, !required && h('small', {}, ` (${tr('optional')})`)), box, other);
  }

  function detailsView() {
    const known = CATALOGUE.find((c) => c.type === draft.type)?.products.find((k) => k.name === draft.product);
    const mine = (key, base) => [...new Set([...base, ...job.items.map((i) => i[key]).filter(Boolean)])];
    const old = draft.old;
    const whole = () => WHOLE_UNITS.includes(draft.unit);
    const readQty = () => (/^\d*\.?\d+$/.test(draft.qty.trim()) ? Number(draft.qty) : NaN);

    const qty = h('input', { type: 'text', id: 'qty', inputmode: 'decimal', autocomplete: 'off', maxlength: 9, value: draft.qty,
      oninput: () => { draft.qty = plainDigits(qty.value); keepDraft(); } });
    const step = (by) => {
      const next = Math.max(whole() ? 1 : 0, Math.round(((readQty() || 0) + by) * 1000) / 1000);
      qty.value = draft.qty = next ? String(next) : '';
      keepDraft();
    };
    const note = h('textarea', { maxlength: 300, rows: 2, value: draft.note, placeholder: tr('For example: white, any good brand'), oninput: () => { draft.note = note.value; keepDraft(); } });
    const error = errorLine();
    const button = h('button', { class: 'btn main' }, old ? tr('Save changes') : tr('Add to list'));

    const check = () => {
      const n = readQty();
      const fail = (message) => { qty.focus(); throw new Error(message); };
      if (!draft.qty.trim()) fail(tr('Write how many or how much you need.'));
      if (!(n > 0)) fail(tr('Use only a number, like 5 or 2.5.'));
      if (whole() && !Number.isInteger(n)) fail(tr('Use a whole number for {unit}, like 5.', { unit: word(draft.unit) }));
      if (!draft.unit.trim()) throw new Error(tr('Choose how it is measured, like pieces or metres.'));
      const { type, product, size, colour, unit, room, note: text } = draft;
      return { type, product, size, colour, unit, room, note: text, qty: n };
    };

    const remove = async () => {
      const { id } = old;
      accept(await api('DELETE', `${path}/items/${id}`));
      finish();
      toast(tr('{product} removed', { product: word(old.product) }), { label: tr('Undo'), run: async () => {
        try {
          accept(await api('PUT', `${path}/items/${id}`, old));
          if (!location.hash.slice(1)) listView(false);
          toast(tr('{product} is back', { product: word(old.product) }));
        } catch (err) { toast(err.message); }
      } });
    };

    // A custom size is offered again next time the same product is picked.
    const usedSizes = job.items.filter((i) => i.type === draft.type && i.product === draft.product);
    const extra = (key, base = []) => [...new Set([...base, ...usedSizes.map((i) => i[key]).filter(Boolean)])];

    show({},
      old ? back(tr('Back without saving'), '') : back(tr('Back to products'), `add/${encodeURIComponent(draft.type)}`),
      h('h1', {}, word(draft.product)),
      h('form', {
        class: 'panel block form', novalidate: true,
        onsubmit: (e) => {
          e.preventDefault();
          const current = draft;
          submit(button, error, tr('Saving…'), async () => {
            const values = check();
            current.tried = true;
            keepDraft();
            const result = await api('PUT', `${path}/items/${current.id}`, values);
            accept(result);
            if (draft === current) finish();
            toast(old ? tr('Changes saved') : tr('Added to the list'));
          });
        },
      },
      choices(tr('Size'), 'size', extra('size', known?.sizes), { max: 60 }),
      (known?.colours.length > 0 || draft.colour) && choices(tr('Colour'), 'colour', extra('colour', known?.colours)),
      h('div', {}, h('label', { class: 'name', for: 'qty' }, tr('How many or how much?')),
        h('div', { class: 'count' },
          h('button', { type: 'button', 'aria-label': tr('One less'), onclick: () => step(-1) }, '−'), qty,
          h('button', { type: 'button', 'aria-label': tr('One more'), onclick: () => step(1) }, '+'))),
      choices(tr('Measured in'), 'unit', mine('unit', UNITS), { required: true, max: 30 }),
      choices(tr('Which room?'), 'room', mine('room', ROOMS), { max: 60 }),
      field(tr('Brand or anything else'), true, note),
      h('div', { class: 'stack' }, error, button,
        old && h('button', { class: 'btn remove', type: 'button', onclick: (e) => submit(e.currentTarget, error, tr('Removing…'), remove) }, tr('Remove from list')))));
  }

  function accept(fresh) {
    asked++; // Any refresh already on its way is now out of date.
    job = fresh;
    last = JSON.stringify(job);
  }

  function route() {
    document.title = tr('{name}: products needed', { name: job.name });
    const [view, rest] = location.hash.slice(1).split('/');
    if (view === 'add' && rest) {
      let type;
      try { type = decodeURIComponent(rest); } catch { return go(''); }
      return productsView(type);
    }
    if (view === 'add') return typesView();
    if (view === 'details' && draft) return detailsView();
    return listView(true);
  }

  async function refresh(first = false) {
    const mine = ++asked;
    try {
      const fresh = await api('GET', path);
      if (mine !== asked) return;
      const now = JSON.stringify(fresh);
      const changed = now !== last;
      job = fresh;
      last = now;
      if (first) {
        route();
        addEventListener('hashchange', route);
        keepFresh(refresh);
      } else if (changed && !location.hash.slice(1) && !app.querySelector('dialog[open]')) listView(false);
    } catch (err) {
      if (first) problemPage(err, () => refresh(true));
    }
  }
  redraw = () => { if (job) route(); };
  await refresh(true);
}

// ---------- Start ----------

languageBar();

// The phone's Back button can bring back a frozen old page. Load it fresh instead.
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

if (area === 'my' && token) ownerPage();
else if (area === 'list' && token) electricianPage();
else if (location.pathname === '/') homePage();
else problemPage(new Error('not found'));
