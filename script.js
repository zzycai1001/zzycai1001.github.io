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
  en: ['Sending…', 'Thank you. Your inquiry was submitted.', 'Submission could not be confirmed. Please retry or email us directly.', 'Or email us'],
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

function enableInquiry(form, send) {
  const status = document.createElement('p');
  status.className = 'inquiry-status';
  status.setAttribute('role', 'status');
  const note = form.querySelector('.mail-note');
  note.before(status);
  const button = form.querySelector('button[type=submit]');
  const fields = all('input:not([type=hidden]),textarea', form);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const values = new FormData(form);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    button.disabled = true;
    fields.forEach(field => field.readOnly = true);
    status.textContent = sending;
    try {
      await send(values, controller.signal);
      form.reset();
      status.textContent = submitted;
    } catch {
      status.textContent = unconfirmed;
    } finally {
      clearTimeout(timer);
      fields.forEach(field => field.readOnly = false);
      button.disabled = false;
    }
  });
  form.addEventListener('input', () => {
    if (!button.disabled) status.textContent = '';
  });
}

const inquiryMailbox = "3044556808@qq.com";

// Send only the seven inquiry fields and the public page path.
async function sendInquiry(values, signal) {
  const payload = {
    name: values.get('form_fields[name]'),
    'Last name': values.get('form_fields[field_69935dd]'),
    email: values.get('form_fields[email]'),
    Country: values.get('form_fields[field_b4811a7]'),
    Phone: values.get('form_fields[field_029147d]'),
    Company: values.get('form_fields[field_d906cac]'),
    message: values.get('form_fields[message]'),
    Page: location.origin + location.pathname,
    _subject: 'CNCshaft inquiry - ' + document.title.slice(0, 100),
    _template: 'table',
    _honey: values.get('_honey')
  };
  if (payload._honey) throw new Error('Invalid submission');
  const response = await fetch('https://formsubmit.co/ajax/' + inquiryMailbox, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'omit',
    referrerPolicy: 'origin',
    body: JSON.stringify(payload),
    signal
  });
  if (!response.ok) throw new Error('Inquiry service unavailable');
  const data = await response.json();
  if ((data.success !== true && data.success !== 'true') || /activat|confirm your email/i.test(data.message || '')) {
    throw new Error('Submission unconfirmed');
  }
}

all('.elementor-form').forEach(form => {
  const note = form.querySelector('.mail-note');
  const link = document.createElement('a');
  link.href = 'mailto:' + inquiryMailbox;
  link.textContent = inquiryMailbox;
  const provider = document.createElement('a');
  provider.href = 'https://formsubmit.co/privacy.pdf';
  provider.textContent = 'FormSubmit';
  provider.target = '_blank';
  provider.rel = 'noopener noreferrer';
  note.replaceChildren(provider, ' · ' + alternative + ' ', link);
  const trap = document.createElement('input');
  trap.name = '_honey';
  trap.autocomplete = 'off';
  trap.tabIndex = -1;
  trap.hidden = true;
  form.append(trap);
  enableInquiry(form, sendInquiry);
});

