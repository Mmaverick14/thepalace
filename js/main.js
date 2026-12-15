const toggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('.main-nav');
toggle?.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  toggle.setAttribute('aria-expanded', String(open));
});
nav?.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
  nav.classList.remove('open');
  toggle?.setAttribute('aria-expanded', 'false');
}));

const dateInput = document.querySelector('input[name="date"]');
if (dateInput) {
  const today = new Date();
  const local = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  dateInput.min = local;
}

const form = document.querySelector('#reservation-form');
const status = document.querySelector('.form-status');
const toast = document.querySelector('#toast');
form?.addEventListener('submit', event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const data = Object.fromEntries(new FormData(form).entries());
  const date = data.date.split('-').reverse().join('.');
  status.textContent = `Děkujeme, ${data.name}. Poptávka na ${date} v ${data.time} je připravena k odeslání.`;
  toast.textContent = 'Demo: formulář je pouze ukázkový, rezervace nebyla odeslána.';
  toast.classList.add('show');
  window.setTimeout(() => toast.classList.remove('show'), 4200);
  form.reset();
  if (dateInput) dateInput.min = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0,10);
});
