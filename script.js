// Static interactions for the Taiyuan catalog.
const all = (selector, root = document) => [...root.querySelectorAll(selector)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function toggleControl(control, panel) {
  const setOpen = open => {
    control.classList.toggle('elementor-active', open);
    control.setAttribute('aria-expanded', String(open));
    panel.setAttribute('aria-hidden', String(!open));
    all('a', panel).forEach(a => a.tabIndex = open ? 0 : -1);
  };
  control.addEventListener('click', event => {
    event.preventDefault();
    const open = control.getAttribute('aria-expanded') !== 'true';
    setOpen(open);
  });
  control.addEventListener('keydown', event => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      control.click();
    }
  });
  document.addEventListener('click', event => {
    if (!control.contains(event.target) && !panel.contains(event.target)) setOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && control.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      control.focus();
    }
  });
}
const header = document.querySelector('.elementor-location-header');
if (header) {
  const mobile = document.createElement('div');
  mobile.className = 'mobile-nav';
  const logo = header.querySelector('img')?.closest('a');
  if (logo) mobile.append(logo.cloneNode(true));
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label','Menu');
  button.setAttribute('aria-expanded','false');
  button.textContent = '☰';
  const menu = document.createElement('nav');
  menu.setAttribute('aria-hidden','true');
  all('.elementor-nav-menu--main', header).forEach(nav => {
    const group = document.createElement('div');
    for (const a of all('a:not(.menu-item-has-children > a)',nav)) {
      const link = document.createElement('a');
      link.href = a.href;
      link.textContent = a.textContent.trim();
      group.append(link);
    }
    menu.append(group);
  });
  mobile.append(button, menu);
  header.append(mobile);
  toggleControl(button, menu);
}
all('.elementor-menu-toggle').forEach(btn => toggleControl(btn, btn.nextElementSibling));
all('.menu-item-has-children > a').forEach(link => {
  link.setAttribute('role', 'button');
  link.setAttribute('aria-expanded', 'false');
  toggleControl(link, link.nextElementSibling);
});

all('.elementor-widget-slides, .elementor-widget-loop-carousel').forEach(widget => {
  const settings = JSON.parse(widget.dataset.settings);
  const products = widget.classList.contains('elementor-widget-loop-carousel');
  const slider = widget.querySelector('.swiper');
  if (!slider || !window.Swiper) return;
  new Swiper(slider, {
    loop: settings.infinite === 'yes',
    speed: reduced.matches ? 0 : settings.transition_speed || settings.speed,
    slidesPerView: 1,
    spaceBetween: products ? settings.image_spacing_custom.size : 0,
    breakpoints: products ? {
      768: { slidesPerView: Number(settings.slides_to_show_tablet) },
      1025: { slidesPerView: Number(settings.slides_to_show) }
    } : {},
    autoplay: reduced.matches ? false : {
      delay: settings.autoplay_speed,
      pauseOnMouseEnter: true,
      disableOnInteraction: false
    },
    navigation: {
      nextEl: widget.querySelector('.elementor-swiper-button-next'),
      prevEl: widget.querySelector('.elementor-swiper-button-prev')
    },
    pagination: { el: widget.querySelector('.swiper-pagination'), clickable: true }
  });
});

all('.elementor-widget-tabs').forEach(widget => {
  const titles = all('.elementor-tab-title', widget);
  const panels = all('.elementor-tab-content', widget);
  function select(number) {
    for (const item of [...panels, ...titles]) {
      const active = item.dataset.tab === number;
      item.classList.toggle('elementor-active', active);
      if (panels.includes(item)) item.hidden = !active;
      else {
        item.setAttribute('aria-selected', String(active));
        item.setAttribute('aria-expanded', String(active));
      }
    }
  }
  titles.forEach(title => {
    title.addEventListener('click', () => select(title.dataset.tab));
    title.addEventListener('keydown', event => {
      if (['Enter',' '].includes(event.key)) {
        event.preventDefault();
        title.click();
      }
    });
  });
  if (titles.length) select(titles[0].dataset.tab);
});

all('.woocommerce-product-gallery').forEach(gallery => {
  const items = all('.woocommerce-product-gallery__image', gallery);
  const thumbs = document.createElement('div');
  thumbs.className = 'catalog-thumbs';
  const viewer = document.createElement('dialog');
  viewer.className = 'catalog-viewer';
  viewer.innerHTML = '<button type="button" aria-label="Close">×</button><img alt="">';
  document.body.append(viewer);
  viewer.addEventListener('click', () => viewer.close());
  let current = 0;
  function show(index) {
    current = (index + items.length) % items.length;
    items.forEach((item,i) => {
      item.hidden = i !== current;
      thumbs.children[i].setAttribute('aria-pressed', String(i === current));
    });
    const image = items[current].querySelector('img');
    const large = viewer.querySelector('img');
    large.src = image.src;
    large.alt = image.alt;
  }
  items.forEach((item, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.append(item.querySelector('img').cloneNode());
    button.addEventListener('click', () => show(index));
    thumbs.append(button);
    item.querySelector('a').addEventListener('click', event => {
      event.preventDefault();
      show(index);
      viewer.showModal();
    });
  });
  if (!items.length) return;
  if (items.length > 1) gallery.append(thumbs);
  for (const node of [gallery, viewer]) {
    node.addEventListener('keydown', event => {
      if (event.key === 'ArrowRight') show(current + 1);
      if (event.key === 'ArrowLeft') show(current - 1);
    });
  }
  show(0);
});

// Localized feedback shared by all catalog and contact forms.
const inquiryText = {
  en: ['Sending…', 'Thank you. Your inquiry was submitted.', 'We couldn’t confirm submission. Your message may have arrived. You can send a copy by email with the same reference.', 'Or email us'],
  de: ['Wird gesendet…', 'Vielen Dank. Ihre Anfrage wurde übermittelt.', 'Der Versand konnte nicht bestätigt werden. Bitte erneut versuchen oder uns eine E-Mail schicken.', 'Oder per E-Mail'],
  es: ['Enviando…', 'Gracias. Su consulta se ha enviado.', 'No se pudo confirmar el envío. Inténtelo de nuevo o envíenos un correo.', 'O por correo electrónico'],
  fr: ['Envoi en cours…', 'Merci. Votre demande a été transmise.', 'Envoi non confirmé. Réessayez ou contactez-nous par e-mail.', 'Ou par e-mail'],
  it: ['Invio in corso…', 'Grazie. La richiesta è stata inviata.', 'Invio non confermato. Riprova o scrivici via e-mail.', 'Oppure via e-mail'],
  ru: ['Отправка…', 'Спасибо. Ваш запрос отправлен.', 'Не удалось подтвердить отправку. Повторите попытку или напишите нам.', 'Электронная почта'],
  tr: ['Gönderiliyor…', 'Teşekkürler. Talebiniz iletildi.', 'Gönderim doğrulanamadı. Lütfen tekrar deneyin veya bize e-posta gönderin.', 'E-posta'],
  nl: ['Bezig met verzenden…', 'Bedankt. Uw aanvraag is verzonden.', 'Verzending niet bevestigd. Probeer het opnieuw of mail ons.', 'Of mail ons'],
  cs: ['Odesílání…', 'Děkujeme. Poptávka byla odeslána.', 'Odeslání se nepodařilo potvrdit. Zkuste to znovu nebo nám napište.', 'Nebo e-mailem'],
  ar: ['جارٍ الإرسال…', 'شكرًا لك. تم إرسال استفسارك.', 'تعذر تأكيد الإرسال. حاول مجددًا أو راسلنا عبر البريد الإلكتروني.', 'أو راسلنا على']
};
const [sending, submitted, unconfirmed, alternative] =
  inquiryText[document.documentElement.lang.split('-')[0]] || inquiryText.en;

const fallbackLabels = {
  en: ['Open email draft', 'Save a copy', 'Still waiting for confirmation. Please keep this page open.'],
  de: ['E-Mail öffnen', 'Kopie speichern', 'Bestätigung steht aus. Bitte lassen Sie diese Seite geöffnet.'],
  es: ['Abrir correo', 'Guardar copia', 'Esperando confirmación. Mantenga abierta esta página.'],
  fr: ['Ouvrir un e-mail', 'Enregistrer une copie', 'Confirmation en attente. Gardez cette page ouverte.'],
  it: ['Apri e-mail', 'Salva copia', 'Conferma in attesa. Lascia aperta la pagina.'],
  ru: ['Написать письмо', 'Сохранить копию', 'Ожидаем подтверждения. Не закрывайте страницу.'],
  tr: ['E-posta oluştur', 'Kopyayı kaydet', 'Onay bekleniyor. Lütfen sayfayı açık tutun.'],
  nl: ['E-mail opstellen', 'Kopie opslaan', 'Wachten op bevestiging. Houd deze pagina open.'],
  cs: ['Otevřít e-mail', 'Uložit kopii', 'Čekáme na potvrzení. Nechte stránku otevřenou.'],
  ar: ['فتح مسودة البريد', 'حفظ نسخة', 'بانتظار التأكيد. يرجى إبقاء الصفحة مفتوحة.']
};
const [composeLabel, saveLabel, waiting] =
  fallbackLabels[document.documentElement.lang.split('-')[0]] || fallbackLabels.en;

function enableInquiry(form, send, index) {
  const note = form.querySelector('.mail-note');
  const status = document.createElement('p');
  status.className = 'inquiry-status';
  status.setAttribute('role', 'status');
  const tools = document.createElement('div');
  tools.className = 'inquiry-tools';
  const compose = document.createElement('a');
  compose.textContent = composeLabel;
  const save = document.createElement('a');
  save.textContent = saveLabel;
  tools.append(compose, save);
  tools.hidden = true;
  note.before(status, tools);
  const button = form.querySelector('button[type=submit]');
  const label = button.querySelector('.elementor-button-text') || button;
  const original = label.textContent;
  const fields = all('input:not([hidden]):not([type=hidden]),textarea', form);
  const key = 'taiyuan.inquiry.' + location.pathname + ':' + index;
  let reference = '';
  let pending = false;
  function draft(action, data) {
    try {
      if (action === 'clear') sessionStorage.removeItem(key);
      if (action === 'save') sessionStorage.setItem(key, JSON.stringify(data));
      if (action === 'load') return JSON.parse(sessionStorage.getItem(key));
    } catch { /* Keep the form usable when browser storage is unavailable. */ }
  }
  function persist() {
    const values = fields.map(f => f.value);
    if (values.some(Boolean)) draft('save', { values, reference, time: Date.now() });
    else draft('clear');
  }
  function show(state, text) {
    status.dataset.state = state;
    status.textContent = text ? text + (reference ? ' · ' + reference : '') : '';
  }
  function offerCopy(payload) {
    const body = Object.entries(payload).filter(([k,v]) => !k.startsWith('_') && v)
      .map(([k,v]) => k + ': ' + v).join('\r\n');
    const subject = encodeURIComponent(payload._subject);
    compose.href = 'mailto:' + inquiryMailbox + '?subject=' + subject + '&body=' + encodeURIComponent(body);
    save.download = reference + '.txt';
    save.href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(body);
    tools.hidden = false;
  }
  const previous = draft('load');
  if (previous && Date.now() - previous.time < 3600000 && previous.values?.length === fields.length) {
    fields.forEach((field,i) => field.value = previous.values[i]);
    reference = previous.reference;
    if (reference) {
      show('unknown', unconfirmed);
      offerCopy(inquiryPayload(new FormData(form), reference));
    }
  } else draft('clear');

  form.addEventListener('input', () => {
    if (pending) return;
    reference = '';
    show('', '');
    tools.hidden = true;
    compose.removeAttribute('href');
    save.removeAttribute('href');
    persist();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending || !form.reportValidity()) return;
    if (!reference) reference = 'TY-' + Date.now().toString(36).toUpperCase() +
      '-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join('').toUpperCase();
    const payload = inquiryPayload(new FormData(form), reference);
    persist();
    pending = true;
    button.disabled = true;
    label.textContent = sending;
    fields.forEach(field => field.readOnly = true);
    show('pending', sending);
    tools.hidden = true;
    const controller = new AbortController();
    const slow = setTimeout(() => {
      show('pending', waiting);
      offerCopy(payload);
      compose.hidden = true;
    }, 10000);
    const timeout = setTimeout(() => controller.abort(), 90000);
    try {
      await send(payload, controller.signal);
      draft('clear');
      form.reset();
      show('success', submitted);
      offerCopy(payload);
      reference = '';
    } catch {
      show('unknown', unconfirmed);
      offerCopy(payload);
    } finally {
      clearTimeout(slow);
      compose.hidden = false;
      clearTimeout(timeout);
      pending = false;
      fields.forEach(field => field.readOnly = false);
      button.disabled = false;
      label.textContent = original;
    }
  });
}


const inquiryMailbox = "yczhanb@gmail.com";

// Keep the same reference across unchanged manual retries and fallback email.
function inquiryPayload(values, reference) {
  return {
    Reference: reference,
    name: values.get('form_fields[name]'),
    'Last name': values.get('form_fields[field_69935dd]'),
    email: values.get('form_fields[email]'),
    Country: values.get('form_fields[field_b4811a7]'),
    Phone: values.get('form_fields[field_029147d]'),
    Company: values.get('form_fields[field_d906cac]'),
    message: values.get('form_fields[message]'),
    Page: location.origin + location.pathname,
    _subject: 'CNCshaft inquiry [' + reference + '] - ' + document.title.slice(0, 100),
    _template: 'table',
    _honey: values.get('_honey')
  };
}

// Set only after the remote D1 schema and Worker are verified.
const inquiryEndpoint = 'https://cncshaft-inquiries.https-github-com-zzycai1001-zzycai1001-github.workers.dev/inquiries';
async function sendInquiry(payload, signal) {
  if (payload._honey) throw new Error('Invalid submission');
  if (inquiryEndpoint) {
    const response = await fetch(inquiryEndpoint, {
      method: 'POST', credentials: 'omit', redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), signal
    });
    if (!response.ok) throw new Error('Storage unavailable');
    const receipt = await response.json();
    if (receipt.saved !== true || receipt.reference !== payload.Reference) {
      throw new Error('Storage unconfirmed');
    }
    return;
  }
  const response = await fetch('https://formsubmit.co/ajax/' + inquiryMailbox, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    credentials: 'omit',
    referrerPolicy: 'origin',
    body: new URLSearchParams(payload),
    signal
  });
  if (!response.ok) throw new Error('Inquiry service unavailable');
  const data = await response.json();
  if ((data.success !== true && data.success !== 'true') || /activat|confirm your email/i.test(data.message || '')) {
    throw new Error('Submission unconfirmed');
  }
}

all('.elementor-form').forEach((form, index) => {
  const note = form.querySelector('.mail-note');
  const link = document.createElement('a');
  link.href = 'mailto:' + inquiryMailbox;
  link.textContent = inquiryMailbox;
  const provider = document.createElement('a');
  provider.href = 'https://formsubmit.co/privacy.pdf';
  provider.textContent = 'FormSubmit';
  provider.target = '_blank';
  provider.rel = 'noopener noreferrer';
  const storage = document.createElement('a');
  storage.href = 'https://www.cloudflare.com/privacypolicy/';
  storage.target = '_blank';
  storage.rel = 'noopener noreferrer';
  storage.textContent = 'Cloudflare D1';
  note.replaceChildren(storage, ' / ', provider, ' · ' + alternative + ' ', link);
  const trap = document.createElement('input');
  trap.name = '_honey';
  trap.autocomplete = 'off';
  trap.tabIndex = -1;
  trap.hidden = true;
  form.append(trap);
  enableInquiry(form, sendInquiry, index);
});

