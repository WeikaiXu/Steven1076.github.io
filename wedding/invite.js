import {wedding} from './config.js?v=live1';

for (const label of document.querySelectorAll('[data-names]')) label.textContent = wedding.names;
const heading = document.querySelector('#names');
const names = wedding.names.split(/\s*&\s*/);
if (names.length === 2) {
  heading.firstElementChild.textContent = names[0];
  heading.lastElementChild.textContent = names[1];
} else {
  heading.textContent = wedding.names;
}
document.title = wedding.names + ' · 婚礼邀请';
const [year, month, day] = wedding.date.split('-').map(Number);
const date = document.querySelector('#date');
date.dateTime = wedding.date;
date.textContent = [year, month, day].join('.');
document.querySelector('#year').textContent = year;
document.querySelector('#month-day').textContent = month + '.' + day;
document.querySelector('#venue').textContent = wedding.venue;
document.querySelector('#address').textContent = wedding.address;
const map = new URL('https://www.amap.com/search');
map.searchParams.set('query', wedding.venue + ' ' + wedding.address);
document.querySelector('.map-link').href = map.href;
const timeline = document.querySelector('.timeline');
timeline.textContent = "";
for (const [start, description] of wedding.schedule) {
  const entry = document.createElement('li');
  const time = document.createElement('time');
  time.dateTime = wedding.date + 'T' + start + ':00+08:00';
  time.textContent = start;
  const label = document.createElement('span');
  label.textContent = description;
  if (/^[A-Za-z]/.test(description)) label.lang = 'en';
  entry.append(time, label);
  timeline.append(entry);
}
const deadline = document.querySelector('#deadline');
if (wedding.replyBy) {
  deadline.textContent = '请于 ' + wedding.replyBy + ' 前回复。';
  deadline.hidden = false;
}

const strip = document.querySelector('.photos');
const art = document.querySelector('.hero-art');
const controls = document.querySelector('.photo-controls');
const viewer = document.querySelector('#photo-viewer');
const previous = controls.querySelector('.previous');
const next = controls.querySelector('.next');
let photoVersion = 0;

function updatePosition() {
  if (strip.hidden) return;
  const index = Math.round(strip.scrollLeft / strip.clientWidth);
  const total = strip.childElementCount;
  controls.querySelector('output').textContent = (index + 1) + ' / ' + total;
  previous.disabled = index === 0;
  next.disabled = index === total - 1;
}

function movePhoto(direction) {
  strip.scrollBy({left: direction * strip.clientWidth});
}

strip.addEventListener('scroll', updatePosition);
previous.addEventListener('click', () => movePhoto(-1));
next.addEventListener('click', () => movePhoto(1));
viewer.addEventListener('click', () => viewer.close());
viewer.addEventListener('close', () => viewer.querySelector('img').removeAttribute('src'));

async function showPhotos(sources) {
  const version = ++photoVersion;
  const loaded = await Promise.all(sources.map(async source => {
    const photo = new Image();
    photo.src = source;
    try {
      await photo.decode();
      return photo;
    } catch {
      return null;
    }
  }));
  if (version !== photoVersion) return;
  const images = loaded.filter(Boolean);
  strip.replaceChildren();
  for (const [index, photo] of images.entries()) {
    const button = document.createElement('button');
    photo.alt = wedding.names + ' · 照片 ' + (index + 1);
    button.setAttribute('aria-label', '放大查看照片 ' + (index + 1));
    button.append(photo);
    button.addEventListener('click', () => {
      const full = viewer.querySelector('img');
      full.src = photo.src;
      full.alt = photo.alt;
      viewer.showModal();
    });
    strip.append(button);
  }
  art.hidden = images.length > 0;
  strip.hidden = images.length === 0;
  controls.hidden = images.length < 2;
  strip.scrollLeft = 0;
  updatePosition();
  return images.length;
}

showPhotos(wedding.photos || []);

const form = document.querySelector('#reply-form');
const submit = form.querySelector('button[type=submit]');
const fields = document.querySelector('#guest-fields');
const error = document.querySelector('#reply-error');
const confirmation = document.querySelector('#confirmed');
const name = form.elements.namedItem('name');
let lastAttempt;

function replyId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

const guests = form.elements.guests;
const decrease = document.querySelector('#decrease');
const increase = document.querySelector('#increase');
let previousCount = '1';

function updateCountButtons() {
  decrease.disabled = guests.disabled || guests.valueAsNumber <= Number(guests.min);
  increase.disabled = guests.disabled || guests.valueAsNumber >= Number(guests.max);
}

function updateGuestFields() {
  const attendance = form.elements.attendance.value;
  const declining = attendance === 'no';
  if (declining && !guests.disabled) {
    previousCount = guests.validity.valid ? guests.value : '1';
    guests.value = '0';
  } else if (!declining && guests.disabled) {
    guests.value = previousCount;
  }
  guests.disabled = declining;
  fields.hidden = attendance !== 'yes';
  form.elements.dietary.disabled = fields.hidden;
  updateCountButtons();
}

decrease.addEventListener('click', () => {
  guests.stepDown();
  updateCountButtons();
});
increase.addEventListener('click', () => {
  guests.stepUp();
  updateCountButtons();
});
guests.addEventListener('input', updateCountButtons);
window.addEventListener('pageshow', updateGuestFields);
form.addEventListener('change', updateGuestFields);
updateGuestFields();
name.addEventListener('input', () => name.setCustomValidity(''));

submit.disabled = false;
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  error.hidden = true;
  if (!name.value.trim()) {
    name.setCustomValidity('请输入姓名。');
    name.reportValidity();
    return;
  }
  const values = new FormData(form);
  const reply = {
    name: name.value.trim(),
    attendance: values.get('attendance'),
    guests: Number(values.get('guests')),
    dietary: values.get('dietary') || '',
    message: values.get('message') || ''
  };
  const fingerprint = JSON.stringify(reply);
  if (lastAttempt?.fingerprint !== fingerprint) lastAttempt = {fingerprint, id: replyId()};
  submit.disabled = true;
  submit.textContent = '正在提交…';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(wedding.apiOrigin + '/api/rsvp', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({...reply, id: lastAttempt.id}),
      signal: controller.signal
    });
    if (response.status === 409) lastAttempt = null;
    const result = await response.json();
    if (!response.ok || result.received !== true) {
      throw new Error(result.error || '提交失败，请稍后再试。');
    }
    document.querySelector('#confirmation-message').textContent = reply.attendance === 'yes'
      ? '已为你登记 ' + reply.guests + ' 人出席，婚礼见！'
      : '谢谢你告诉我们，也谢谢你的祝福。';
    form.hidden = true;
    confirmation.hidden = false;
    confirmation.focus();
  } catch (failure) {
    error.textContent = failure instanceof TypeError || failure instanceof SyntaxError || failure.name === 'AbortError'
      ? '暂时无法连接回执服务，请稍后再试。'
      : failure.message;
    error.hidden = false;
  } finally {
    clearTimeout(timeout);
    submit.disabled = false;
    submit.textContent = '提交回执';
  }
});
