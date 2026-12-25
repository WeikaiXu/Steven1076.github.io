import {wedding} from './config.js?v=live1';

const login = document.querySelector('#login');
const password = document.querySelector('#password');
const dashboard = document.querySelector('#dashboard');
const rows = document.querySelector('#responses');
const totals = document.querySelector('#totals');
const notice = document.querySelector('#admin-error');
const buttons = document.querySelectorAll('button');
let credential = '';

function logout() {
  credential = '';
  rows.replaceChildren();
  totals.textContent = '';
  dashboard.hidden = true;
  login.hidden = false;
  password.value = '';
  password.focus();
}

async function load(path, token) {
  const response = await fetch(wedding.apiOrigin + '/api/admin/' + path, {
    headers: {Authorization: 'Bearer ' + token},
    signal: AbortSignal.timeout(15000)
  });
  if (response.status === 401) {
    logout();
    throw new Error('请输入正确的管理密码。');
  }
  if (!response.ok) throw new Error('暂时无法载入回执，请稍后再试。');
  return response;
}

async function perform(action) {
  for (const button of buttons) button.disabled = true;
  notice.hidden = true;
  try {
    await action();
  } catch (error) {
    notice.textContent = error instanceof TypeError || error instanceof SyntaxError || error.name === 'TimeoutError'
      ? '暂时无法连接回执服务，请稍后再试。'
      : error.message;
    notice.hidden = false;
  } finally {
    for (const button of buttons) button.disabled = false;
  }
}

async function showReplies(token) {
  const response = await load('rsvps', token);
  const {items, attendingGuests} = await response.json();
  credential = token;
  const records = items.map(item => {
    const row = document.createElement('tr');
    const date = new Date(item.created_at).toLocaleString('zh-CN', {dateStyle: 'short', timeStyle: 'short'});
    for (const value of [item.name, item.attendance === 'yes' ? '出席' : '无法出席', item.guests, item.dietary, item.message, date]) {
      row.insertCell().textContent = value === '' ? '—' : value;
    }
    return row;
  });
  rows.replaceChildren(...records);
  totals.textContent = items.length + ' 份回执，预计 ' + attendingGuests + ' 人出席';
  password.value = '';
  login.hidden = true;
  dashboard.hidden = false;
}

login.addEventListener('submit', event => {
  event.preventDefault();
  void perform(() => showReplies(password.value));
});
document.querySelector('#refresh').addEventListener('click', () => {
  void perform(() => showReplies(credential));
});
document.querySelector('#logout').addEventListener('click', () => {
  notice.hidden = true;
  logout();
});
document.querySelector('#export').addEventListener('click', () => {
  void perform(async () => {
    const response = await load('rsvps.csv', credential);
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = 'wedding-rsvps.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
});
