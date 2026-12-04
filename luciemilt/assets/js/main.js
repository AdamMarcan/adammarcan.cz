const header = document.querySelector('.site-header');

// Pravítko pod hlavičkou: velké dílky zarovnat pod středy položek menu
const firstNavItem = document.querySelector('.nav li');
const alignRuler = () => {
  if (!header || !firstNavItem) return;
  const r = firstNavItem.getBoundingClientRect();
  header.style.setProperty('--ruler-x', Math.round(r.left + r.width / 2) + 'px');
};
alignRuler();
window.addEventListener('resize', alignRuler);
document.fonts?.ready.then(alignRuler);

// Pravítko se ukáže po odrolování
const onScroll = () => header?.classList.toggle('is-scrolled', window.scrollY > 8);
onScroll();
window.addEventListener('scroll', onScroll, { passive: true });

// Postupné objevování obsahu při rolování
const io = 'IntersectionObserver' in window && new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); } });
}, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
document.querySelectorAll('.reveal').forEach(el => io ? io.observe(el) : el.classList.add('is-visible'));

// Kontaktní formulář – kontrola polí a odeslání na /api/kontakt
// (server pošle zprávu Lucii a odesílateli potvrzení; ochrana proti spamu je na serveru).
const FORM_MSG = {
  success: 'Děkuji, zpráva dorazila. Potvrzení jsem vám poslala na e-mail, ozvu se co nejdřív.',
  successNoConfirm: 'Děkuji, zpráva dorazila. Ozvu se vám co nejdřív.',
  error: 'Zprávu se nepodařilo odeslat. Zkuste to prosím znovu, nebo mi zavolejte na +420 777 804 248.',
};
const FIELD_RULES = {
  jmeno: v => (v ? '' : 'Napište prosím, jak vás mám oslovit.'),
  email: v => (!v ? 'E-mail potřebuji, abych vám mohla odpovědět.'
    : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'Tento e-mail nevypadá úplně správně, zkontrolujte ho prosím.'),
  telefon: v => (!v || /^\+?[0-9 ()-]{9,20}$/.test(v) ? '' : 'Telefon prosím zadejte jen čísly, třeba 777 123 456.'),
  zprava: v => (v ? '' : 'Napište prosím pár slov o vašem prostoru.'),
};

function checkField(input) {
  const error = FIELD_RULES[input.name](input.value.trim());
  const field = input.closest('.field');
  let box = field.querySelector('.field__error');
  field.classList.toggle('has-error', Boolean(error));
  input.setAttribute('aria-invalid', error ? 'true' : 'false');
  if (!error) { box?.remove(); input.removeAttribute('aria-describedby'); return true; }
  if (!box) {
    box = document.createElement('p');
    box.className = 'field__error';
    box.id = input.id + '-error';
    input.after(box);
  }
  box.textContent = error;
  input.setAttribute('aria-describedby', box.id);
  return false;
}

document.querySelectorAll('form[data-contact]').forEach(form => {
  const status = form.querySelector('.form__status');
  const button = form.querySelector('button[type="submit"]');
  const inputs = Object.keys(FIELD_RULES).map(name => form.elements[name]).filter(Boolean);
  const started = Date.now(); // server zahodí zprávy odeslané hned po načtení (roboti)

  inputs.forEach(input => {
    input.addEventListener('input', () => { if (input.closest('.field').classList.contains('has-error')) checkField(input); });
    input.addEventListener('blur', () => { if (input.value.trim()) checkField(input); });
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const invalid = inputs.filter(input => !checkField(input));
    if (invalid.length) { invalid[0].focus(); return; }
    const data = Object.fromEntries(new FormData(form));
    data._t = Date.now() - started;
    button.disabled = true;
    status.className = 'form__status';
    status.textContent = 'Odesílám…';
    try {
      const res = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || FORM_MSG.error);
      form.reset();
      status.classList.add('is-ok');
      status.textContent = body.confirmed === false ? FORM_MSG.successNoConfirm : FORM_MSG.success;
    } catch (err) {
      status.classList.add('is-err');
      status.textContent = err instanceof TypeError ? FORM_MSG.error : err.message;
    } finally {
      button.disabled = false;
    }
  });
});

// Rok v patičce se aktualizuje sám
document.querySelectorAll("[data-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });
