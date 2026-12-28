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

all('.elementor-form').forEach(form => {
  form.addEventListener('submit', event => {
    event.preventDefault();
    const lines = all('input, textarea', form).map(field => {
      const label = field.labels[0]?.textContent.trim() || field.name;
      return label + ': ' + field.value;
    });
    lines.push('', location.href);
    const subject = 'Inquiry - ' + document.title;
    location.href = form.action + '?subject=' + encodeURIComponent(subject) +
      '&body=' + encodeURIComponent(lines.join('\r\n'));
  });
});
