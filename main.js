// Khi đổi số, cập nhật cả các liên kết dự phòng trong index.html.
// Chấp nhận 09xxxxxxxx, +849xxxxxxxx hoặc 849xxxxxxxx.
const contact = {
  phone: '0981491091',
  zalo: '' // Bỏ trống để dùng cùng số hotline.
};

function normalizePhone(value) {
  const digits = value.replace(/\D/g, '');
  if (/^0[35789]\d{8}$/.test(digits)) return '84' + digits.slice(1);
  if (/^84[35789]\d{8}$/.test(digits)) return digits;
  if (/^0[2]\d{9}$/.test(digits)) return '84' + digits.slice(1);
  if (/^842\d{9}$/.test(digits)) return digits;
  return '';
}

const phone = normalizePhone(contact.phone);
const zalo = normalizePhone(contact.zalo || contact.phone);
const displayPhone = value => '0' + value.slice(2);
document.getElementById('year').textContent = new Date().getFullYear();

document.querySelectorAll('[data-contact]').forEach(link => {
  const isZalo = link.dataset.contact === 'zalo';
  const number = isZalo ? zalo : phone;
  if (number) {
    link.href = isZalo ? 'https://zalo.me/' + number : 'tel:+' + number;
    if (isZalo) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
    const label = link.dataset.contactLabel || (isZalo ? 'Nhắn Zalo' : 'Gọi điện');
    link.setAttribute('aria-label', label + ' ' + displayPhone(number));
  } else {
    link.href = '#contact';
    link.removeAttribute('target');
    link.removeAttribute('rel');
    link.setAttribute('aria-disabled', 'true');
    link.title = 'Số liên hệ đang được cập nhật';
    link.addEventListener('click', event => {
      event.preventDefault();
      document.getElementById('contact').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      const notice = document.getElementById('contact-placeholder');
      notice.hidden = false;
      notice.textContent = isZalo ? 'Số Zalo đang được cập nhật. Vui lòng quay lại sau.' : 'Số hotline đang được cập nhật. Vui lòng quay lại sau.';
      notice.setAttribute('role', 'status');
    });
  }
});
if (phone) document.querySelectorAll('[data-phone-label]').forEach(label => label.textContent = displayPhone(phone));
const notice = document.getElementById('contact-placeholder');
notice.hidden = Boolean(phone && zalo);
if (!notice.hidden) notice.textContent = !phone && !zalo ? 'Số liên hệ đang được cập nhật.' : !phone ? 'Số hotline đang được cập nhật.' : 'Số Zalo đang được cập nhật.';

const toggle = document.querySelector('.menu-toggle');
const nav = document.getElementById('main-nav');
function setMenu(open) {
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Đóng điều hướng' : 'Mở điều hướng');
  nav.classList.toggle('open', open);
}
toggle.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
  if (!nav.classList.contains('open')) return;
  setMenu(false);
  document.getElementById(link.hash.slice(1))?.focus({ preventScroll: true });
}));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    setMenu(false);
    toggle.focus();
  }
});
document.addEventListener('click', event => {
  if (!nav.contains(event.target) && !toggle.contains(event.target)) setMenu(false);
});

const docSearch = document.getElementById('docSearch');
const docFilters = [...document.querySelectorAll('#docFilters .filter')];
const docGrid = document.getElementById('docGrid');

function searchText(value) {
  return value.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd');
}

function filterDocs() {
  const query = searchText(docSearch.value.trim());
  const category = docFilters.find(filter => filter.classList.contains('active')).dataset.filter;
  const docCards = [...docGrid.querySelectorAll('.doc-card')];
  docCards.forEach(card => {
    card.hidden = (category !== 'all' && card.dataset.cat !== category) ||
      !searchText(card.textContent).includes(query);
  });
  document.getElementById('noDocs').hidden = docCards.some(card => !card.hidden);
}

docSearch.addEventListener('input', filterDocs);
document.getElementById('doc-search-form').addEventListener('submit', event => {
  event.preventDefault();
  filterDocs();
});
docFilters.forEach(filter => {
  filter.setAttribute('aria-pressed', String(filter.classList.contains('active')));
  filter.addEventListener('click', () => {
    docFilters.forEach(item => {
      item.classList.toggle('active', item === filter);
      item.setAttribute('aria-pressed', String(item === filter));
    });
    filterDocs();
  });
});

async function loadDocumentsForGroup(folder, category) {
  const bucketUrl = supabaseUrl + '/storage/v1/object';
  const limit = 100;
  for (let offset = 0; ; offset += limit) {
    const response = await fetch(bucketUrl + '/list/' + publicDocumentBucket, {
      method: 'POST',
      headers: { apikey: supabaseConfig.publishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix: folder, limit, offset, sortBy: { column: 'name', order: 'asc' } })
    });
    if (!response.ok) return;
    const files = await response.json();
    for (const file of files) {
      if (!file.id || !file.name) continue;
      const card = document.createElement('article');
      card.className = 'doc-card';
      card.dataset.cat = category;
      const tag = document.createElement('div');
      tag.className = 'doc-tag';
      tag.textContent = category;
      const title = document.createElement('h3');
      title.textContent = documentName(file.name);
      const actions = document.createElement('div');
      actions.className = 'doc-meta';
      const link = document.createElement('a');
      link.className = 'more';
      link.textContent = 'Mở tài liệu';
      link.href = bucketUrl + '/public/' + publicDocumentBucket + '/' + folder + '/' + encodeURIComponent(file.name);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      actions.append(link);
      card.append(tag, title, actions);
      docGrid.append(card);
    }
    filterDocs();
    if (files.length < limit) return;
  }
}

if (useSupabase) {
  Promise.allSettled(Object.entries(documentGroups).map(([folder, category]) => loadDocumentsForGroup(folder, category)))
    .then(filterDocs);
} else {
  filterDocs();
}

const supportForm = document.getElementById('support-form');
const supportFormNote = document.getElementById('support-form-note');
const supportSubmit = supportForm.querySelector('button[type="submit"]');
const captchaContainer = document.getElementById('support-captcha');
let captchaWidget;
let pendingSubmission;
if (turnstileSiteKey) {
  captchaContainer.hidden = false;
  const script = document.createElement('script');
  window.tdSupportCaptchaReady = () => {
    captchaWidget = window.turnstile.render(captchaContainer, {
      sitekey: turnstileSiteKey,
      action: 'support_request',
      size: 'flexible'
    });
  };
  script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=tdSupportCaptchaReady';
  script.async = true;
  script.addEventListener('error', () => {
    supportFormNote.textContent = 'Chưa tải được xác minh. Hãy tải lại trang hoặc liên hệ qua Zalo.';
  });
  document.head.append(script);
}
if (useSupabase) {
  document.querySelectorAll('[data-product-image]').forEach(image => {
    const uploaded = new Image();
    uploaded.addEventListener('load', () => {
      image.src = uploaded.src;
      if (!image.closest('.product-slot')) image.hidden = false;
    }, { once: true });
    uploaded.src = supabaseUrl + '/storage/v1/object/public/td-product-images/' +
      encodeURIComponent(image.dataset.productImage) + '?v=' + Math.floor(Date.now() / 60000);
  });
}
const supportDescription = supportForm.elements.namedItem('description');
const supportEquipment = supportForm.elements.namedItem('equipment');
document.querySelectorAll('.service-request').forEach(link => {
  link.addEventListener('click', () => {
    supportEquipment.value = link.dataset.equipment;
  });
});
const quoteContinue = document.getElementById('quote-continue');
const quoteCancel = document.getElementById('quote-cancel');
const quoteStatus = document.getElementById('quote-status');
const quoteCatalogStatus = document.getElementById('quote-catalog-status');
const quoteDraft = document.getElementById('quote-draft');
const cartButtons = document.querySelectorAll('[data-open-cart]');
const cartCounts = document.querySelectorAll('[data-cart-count]');
const quoteCart = document.getElementById('quote-cart');
const quoteClose = document.getElementById('quote-close');
const quoteStorageKey = 'td-quote-cart';
const maxQuantity = 999;
const quoteProducts = [...document.querySelectorAll('[data-quote-add]')].map(button => ({
  button,
  card: button.closest('article'),
  id: button.dataset.quoteAdd,
  name: button.closest('article').querySelector('h3').textContent
}));
const quoteItems = document.getElementById('quote-items');
let cart = {};
try {
  const saved = JSON.parse(localStorage.getItem(quoteStorageKey));
  for (const { id } of quoteProducts) {
    const quantity = saved?.[id];
    if (Number.isInteger(quantity) && quantity > 0 && quantity <= maxQuantity) cart[id] = quantity;
  }
} catch {
  // The cart remains usable for the current visit when storage is unavailable.
}
let draft = '';

function quoteText() {
  return quoteProducts.filter(({ id, button }) => cart[id] && !button.hidden)
    .map(({ id, name }) => '• ' + name + ' × ' + cart[id]).join('\n');
}

function updateCart() {
  const total = quoteProducts.reduce((sum, product) => {
    const quantity = product.button.hidden ? 0 : cart[product.id] || 0;
    product.row.hidden = !quantity;
    product.input.value = quantity || 1;
    return sum + quantity;
  }, 0);
  cartCounts.forEach(count => { count.textContent = total; });
  cartButtons.forEach(button => button.setAttribute('aria-label', 'Giỏ báo giá, số lượng ' + total));
  document.getElementById('quote-empty').hidden = total > 0;
  quoteContinue.disabled = !total || supportSubmit.disabled;
  try {
    localStorage.setItem(quoteStorageKey, JSON.stringify(cart));
  } catch {
    // A blocked storage write does not affect the current cart.
  }
}

function reportCartChange(message) {
  (quoteCart.open ? quoteStatus : quoteCatalogStatus).textContent = message;
}

function changeQuantity(product, quantity) {
  if (quantity === 0) delete cart[product.id];
  else cart[product.id] = quantity;
  updateCart();
  if (draft && !supportSubmit.disabled) setQuoteDraft(quoteText());
  reportCartChange(quantity ? product.name + ' · Số lượng ' + quantity : 'Đã bỏ ' + product.name);
}

for (const product of quoteProducts) {
  const row = document.createElement('li');
  row.className = 'quote-row';
  const name = document.createElement('span');
  name.textContent = product.name;
  const quantity = document.createElement('input');
  quantity.type = 'number';
  quantity.min = 1;
  quantity.max = maxQuantity;
  quantity.setAttribute('aria-label', 'Số lượng ' + product.name);
  quantity.addEventListener('change', () => {
    const value = quantity.valueAsNumber;
    if (Number.isInteger(value) && value >= 1 && value <= maxQuantity) {
      changeQuantity(product, value);
    } else {
      quantity.value = cart[product.id];
      reportCartChange('Số lượng phải từ 1 đến ' + maxQuantity + '.');
    }
  });
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'btn light small';
  remove.textContent = 'Xóa';
  remove.setAttribute('aria-label', 'Xóa ' + product.name + ' khỏi giỏ');
  remove.addEventListener('click', () => {
    changeQuantity(product, 0);
    (quoteProducts.find(({ id, button }) => cart[id] && !button.hidden)?.input || quoteClose).focus();
  });
  product.button.addEventListener('click', () => {
    const next = (cart[product.id] || 0) + 1;
    if (next <= maxQuantity) changeQuantity(product, next);
    else reportCartChange('Mỗi mặt hàng tối đa ' + maxQuantity + ' đơn vị.');
  });
  row.append(name, quantity, remove);
  quoteItems.append(row);
  product.row = row;
  product.input = quantity;
  product.label = name;
}
updateCart();

async function loadCatalog() {
  const response = await fetch(supabaseUrl + '/rest/v1/td_product_catalog?select=id,name,category,description,price_vnd', {
    headers: { apikey: supabaseConfig.publishableKey }
  });
  if (!response.ok) throw new Error('Không tải được danh mục');
  const records = new Map((await response.json()).map(record => [record.id, record]));
  const formatPrice = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
  for (const product of quoteProducts) {
    const record = records.get(product.id);
    if (!record) continue;
    const { card } = product;
    if (product.button.hidden) {
      if (!record.name) continue;
      product.name = record.name;
      card.querySelector('h3').textContent = record.name;
      for (const [selector, value] of [['.kicker', record.category], ['.product-description', record.description]]) {
        const field = card.querySelector(selector);
        field.textContent = value || '';
        field.hidden = !value;
      }
      const image = card.querySelector('img');
      image.alt = record.name;
      image.hidden = !image.hasAttribute('src');
      product.label.textContent = record.name;
      product.input.setAttribute('aria-label', 'Số lượng ' + record.name);
      product.row.querySelector('button').setAttribute('aria-label', 'Xóa ' + record.name + ' khỏi giỏ');
      product.button.hidden = false;
      card.classList.remove('product-slot');
    }
    card.querySelector('.product-price strong').textContent =
      record.price_vnd === null ? 'Liên hệ' : formatPrice.format(record.price_vnd);
  }
  updateCart();
  if (draft && !supportSubmit.disabled) setQuoteDraft(quoteText());
}

if (useSupabase) loadCatalog().catch(() => {});
cartButtons.forEach(button => {
  button.addEventListener('click', () => {
    quoteStatus.textContent = '';
    quoteCart.showModal();
  });
});

function setQuoteDraft(items) {
  draft = items;
  quoteDraft.hidden = !draft;
  document.getElementById('quote-draft-items').textContent = draft;
  supportDescription.required = !draft;
  supportSubmit.textContent = draft ? 'Gửi yêu cầu báo giá' : 'Gửi yêu cầu';
}

quoteContinue.addEventListener('click', () => {
  setQuoteDraft(quoteText());
  if (!supportEquipment.value) supportEquipment.value = 'Khác';
  quoteCart.close();
  supportForm.elements.namedItem('customer').focus();
});
quoteCancel.addEventListener('click', () => {
  setQuoteDraft('');
  supportDescription.focus();
});

supportForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (supportSubmit.disabled) return;

  const fields = new FormData(supportForm);
  const customer = fields.get('customer').trim();
  const callback = normalizePhone(fields.get('callback'));
  const notes = fields.get('description').trim();
  const submittedQuote = draft;
  const description = submittedQuote
    ? 'Yêu cầu báo giá\n' + submittedQuote + (notes ? '\nGhi chú: ' + notes : '')
    : notes;

  if (!customer || !callback || !description) {
    supportFormNote.textContent = 'Vui lòng điền họ tên, số điện thoại Việt Nam hợp lệ và nội dung hỗ trợ.';
    supportForm.elements.namedItem(!customer ? 'customer' : !callback ? 'callback' : 'description').focus();
    return;
  }
  if (Array.from(description).length > 500) {
    supportFormNote.textContent = 'Danh sách và ghi chú tối đa 500 ký tự. Vui lòng rút gọn ghi chú.';
    supportDescription.focus();
    return;
  }
  const token = captchaWidget === undefined ? '' : window.turnstile.getResponse(captchaWidget);
  if (turnstileSiteKey && !token) {
    supportFormNote.textContent = 'Vui lòng hoàn thành xác minh chống spam rồi gửi lại.';
    return;
  }

  supportSubmit.disabled = true;
  quoteContinue.disabled = true;
  quoteCancel.disabled = true;
  supportFormNote.textContent = 'Đang gửi yêu cầu…';
  try {
    if (!useSupabase) throw new Error('Supabase chưa được cấu hình');
    const payload = { customer, phone: displayPhone(callback), equipment: fields.get('equipment'), description };
    const fingerprint = JSON.stringify(payload);
    if (turnstileSiteKey && pendingSubmission?.fingerprint !== fingerprint) {
      pendingSubmission = { fingerprint, key: crypto.randomUUID() };
    }
    const endpoint = turnstileSiteKey ? '/functions/v1/submit-support' : '/rest/v1/rpc/td_submit_support';
    const body = turnstileSiteKey ? { ...payload, token, key: pendingSubmission.key } : {
      p_customer: payload.customer, p_phone: payload.phone,
      p_equipment: payload.equipment, p_description: payload.description
    };
    const response = await fetch(supabaseUrl + endpoint, {
      method: 'POST',
      headers: { apikey: supabaseConfig.publishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000)
    });
    const result = response.ok ? await response.json() : null;
    if (response.status === 429) {
      supportFormNote.textContent = 'Đã có nhiều yêu cầu trong thời gian ngắn. Vui lòng thử lại sau vài phút hoặc gọi hotline.';
      return;
    }
    if (response.status === 422 && turnstileSiteKey) {
      supportFormNote.textContent = 'Xác minh đã hết hạn hoặc chưa hợp lệ. Vui lòng xác minh lại.';
      return;
    }
    if (turnstileSiteKey ? result?.code !== 'accepted' : result !== true) {
      throw new Error('Yêu cầu chưa được xác nhận');
    }
    supportForm.reset();
    pendingSubmission = undefined;
    if (submittedQuote && submittedQuote === quoteText()) cart = {};
    setQuoteDraft('');
    supportFormNote.textContent = submittedQuote
      ? 'Đã gửi yêu cầu báo giá. TĐ sẽ liên hệ lại qua số điện thoại bạn cung cấp.'
      : 'Đã gửi yêu cầu. TĐ sẽ liên hệ lại qua số điện thoại bạn cung cấp.';
  } catch {
    supportFormNote.textContent = 'Chưa xác nhận được yêu cầu. Bạn có thể liên hệ qua Zalo hoặc gọi hotline.';
  } finally {
    if (captchaWidget !== undefined) window.turnstile.reset(captchaWidget);
    supportSubmit.disabled = false;
    quoteCancel.disabled = false;
    updateCart();
  }
});
