const byId = id => document.getElementById(id);
const notice = byId('admin-status');
const loginForm = byId('admin-login');
const recoveryForm = byId('recovery-form');
const requestList = byId('requests-list');
const documentList = byId('documents-list');
const imageForm = byId('image-upload');
const catalogSlot = byId('catalog-slot');
const catalogForm = byId('catalog-form');
const catalogFields = byId('catalog-fields');
const catalogStatus = byId('catalog-status');
const documentForm = byId('document-upload');
const publicDocumentForm = byId('public-document-upload');
const statusLabels = { new: 'Mới', working: 'Đang xử lý', done: 'Đã xử lý' };
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const documentTypes = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
};
const batchSize = 50;
let client;
let lastRequestId;
let documentOffset = 0;

function setNotice(message, error = false) {
  notice.textContent = message;
  notice.classList.toggle('error', error);
}

function element(tag, content) {
  const node = document.createElement(tag);
  node.textContent = content;
  return node;
}

async function withButton(button, action, errorMessage) {
  button.disabled = true;
  try {
    await action();
  } catch {
    setNotice(errorMessage, true);
  } finally {
    button.disabled = false;
  }
}

function showLogin() {
  byId('admin-panel').hidden = true;
  byId('recovery-panel').hidden = true;
  byId('login-panel').hidden = false;
  requestList.replaceChildren();
  documentList.replaceChildren();
  lastRequestId = undefined;
  documentOffset = 0;
  byId('requests-more').hidden = true;
  byId('documents-more').hidden = true;
  imageForm.reset();
  catalogForm.reset();
  catalogFields.disabled = true;
  documentForm.reset();
  publicDocumentForm.reset();
  byId('public-document-status').textContent = '';
  recoveryForm.reset();
}

function renderRequest(item) {
  const card = document.createElement('article');
  const date = new Date(item.created_at).toLocaleString('vi-VN');
  const phone = element('a', item.phone);
  phone.href = 'tel:' + item.phone;
  const description = element('p', item.description);
  description.className = 'request-notes';
  const status = document.createElement('select');
  for (const [value, label] of Object.entries(statusLabels)) status.add(new Option(label, value));
  status.value = item.status;
  const statusLabel = element('label', 'Trạng thái ');
  statusLabel.append(status);
  const save = element('button', 'Lưu trạng thái');
  save.type = 'button';
  save.addEventListener('click', () => withButton(save, async () => {
    const { error } = await client.from('td_support_requests')
      .update({ status: status.value }).eq('id', item.id).select('id').single();
    if (error) throw error;
    setNotice('Đã lưu trạng thái yêu cầu #' + item.id + '.');
  }, 'Chưa lưu được trạng thái. Vui lòng thử lại.'));
  card.append(element('small', '#' + item.id + ' · ' + date),
    element('h3', item.customer + ' · ' + item.equipment), phone, description, statusLabel, save);
  return card;
}

async function loadRequests() {
  let query = client.from('td_support_requests')
    .select('id,created_at,customer,phone,equipment,description,status')
    .order('id', { ascending: false }).limit(batchSize + 1);
  if (lastRequestId !== undefined) query = query.lt('id', lastRequestId);
  const { data, error } = await query;
  if (error) throw error;
  const rows = data.slice(0, batchSize);
  if (!rows.length && lastRequestId === undefined) {
    requestList.append(element('p', 'Chưa có yêu cầu.'));
  }
  rows.forEach(row => requestList.append(renderRequest(row)));
  if (rows.length) lastRequestId = rows.at(-1).id;
  byId('requests-more').hidden = data.length <= batchSize;
}

function imageUrl(product) {
  return supabaseUrl + '/storage/v1/object/public/td-product-images/' +
    encodeURIComponent(product) + '?v=' + Date.now();
}

function refreshImage() {
  const preview = byId('product-preview');
  preview.hidden = true;
  preview.onload = () => { preview.hidden = false; };
  preview.onerror = () => { preview.hidden = true; };
  preview.src = imageUrl(catalogSlot.value);
}

let catalogLoad = 0;
async function loadCatalogSlot() {
  const load = ++catalogLoad;
  const id = catalogSlot.value;
  const extra = id.startsWith('slot-');
  catalogFields.disabled = true;
  catalogForm.reset();
  catalogStatus.hidden = true;
  byId('catalog-details').hidden = !extra;
  const { data, error } = await client.from('td_product_catalog')
    .select('name,category,description,price_vnd').eq('id', id).maybeSingle();
  if (load !== catalogLoad || byId('admin-panel').hidden) return;
  if (error) {
    catalogStatus.textContent = 'Chưa tải được danh mục. Kiểm tra migration danh mục sản phẩm trong Supabase hoặc tải lại trang.';
    catalogStatus.hidden = false;
    throw error;
  }
  for (const field of ['name', 'category', 'description']) {
    catalogForm.elements[field].value = data?.[field] ?? '';
  }
  catalogForm.elements.price.value = data?.price_vnd ?? '';
  catalogFields.disabled = false;
}

async function uploadDocument(bucket, folder, file, extension) {
  const name = Array.from(new TextEncoder().encode(file.name), byte => byte.toString(16).padStart(2, '0')).join('');
  const key = crypto.randomUUID() + '--' + name + '.' + extension;
  const path = folder ? folder + '/' + key : key;
  const { error } = await client.storage.from(bucket).upload(path, file, {
    contentType: documentTypes[extension]
  });
  if (error) throw error;
}

function renderDocument(file) {
  const row = document.createElement('li');
  row.className = 'document-row';
  const name = documentName(file.name);
  const download = element('button', 'Tải xuống');
  download.type = 'button';
  download.addEventListener('click', () => withButton(download, async () => {
    const { data, error } = await client.storage.from('td-documents').download(file.name);
    if (error) throw error;
    const url = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'Chưa tải được tài liệu. Vui lòng thử lại.'));
  row.append(element('span', name), download);
  return row;
}

async function loadDocuments(reset = false) {
  const offset = reset ? 0 : documentOffset;
  const { data, error } = await client.storage.from('td-documents').list('', {
    limit: batchSize + 1, offset, sortBy: { column: 'name', order: 'asc' }
  });
  if (error) throw error;
  if (reset) documentList.replaceChildren();
  data.slice(0, batchSize).forEach(file => documentList.append(renderDocument(file)));
  if (!data.length && offset === 0) documentList.append(element('li', 'Chưa có tài liệu.'));
  documentOffset = offset + Math.min(batchSize, data.length);
  byId('documents-more').hidden = data.length <= batchSize;
}

async function showAdmin(session) {
  if (!session) {
    showLogin();
    setNotice('');
    return;
  }
  const { data, error } = await client.rpc('td_is_admin');
  if (error) throw error;
  if (data !== true) {
    await client.auth.signOut({ scope: 'local' });
    showLogin();
    setNotice('Tài khoản này chưa được cấp quyền quản trị.', true);
    return;
  }
  byId('login-panel').hidden = true;
  byId('admin-panel').hidden = false;
  setNotice('');
  refreshImage();
  const [requests, documents, catalog] = await Promise.allSettled([loadRequests(), loadDocuments(true), loadCatalogSlot()]);
  const unavailable = [];
  if (requests.status === 'rejected') unavailable.push('yêu cầu hỗ trợ và báo giá');
  if (documents.status === 'rejected') unavailable.push('tài liệu nội bộ');
  if (catalog.status === 'rejected') unavailable.push('danh mục sản phẩm');
  if (unavailable.length) {
    setNotice('Chưa tải được ' + unavailable.join(', ') + ' từ Supabase. Vui lòng tải lại trang.', true);
  }
}

async function startAdmin() {
  if (!useSupabase) {
    setNotice('Trang quản trị Supabase chưa được kết nối.');
    return;
  }
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm');
  const recoveryUrl = new URL(location.pathname, location.origin);
  recoveryUrl.searchParams.set('recover', '1');
  const recoveryReturn = new URL(location.href).searchParams.get('recover') === '1';
  let recovering = false;
  client = createClient(supabaseUrl, supabaseConfig.publishableKey, {
    auth: { flowType: 'pkce', detectSessionInUrl: recoveryReturn }
  });
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' && recoveryReturn && session) {
      recovering = true;
      byId('login-panel').hidden = true;
      byId('admin-panel').hidden = true;
      byId('recovery-panel').hidden = false;
      history.replaceState(null, '', location.pathname);
      setNotice('');
    }
    if (event === 'SIGNED_OUT') {
      recovering = false;
      showLogin();
    }
  });

  byId('forgot-password').addEventListener('click', event => {
    const email = loginForm.elements.email;
    if (!email.reportValidity()) return;
    withButton(event.currentTarget, async () => {
      const { error } = await client.auth.resetPasswordForEmail(email.value.trim(), {
        redirectTo: recoveryUrl.href
      });
      if (error) throw error;
      setNotice('Nếu email đã đăng ký, hãy kiểm tra hộp thư và mở liên kết trong cùng trình duyệt.');
    }, 'Chưa gửi được email đặt lại mật khẩu. Vui lòng thử lại sau.');
  });

  recoveryForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!recovering) return;
    const { newPassword, confirmation } = recoveryForm.elements;
    if (newPassword.value !== confirmation.value) {
      setNotice('Hai mật khẩu chưa khớp.', true);
      confirmation.focus();
      return;
    }
    withButton(event.submitter, async () => {
      const { error } = await client.auth.updateUser({ password: newPassword.value });
      if (error) {
        setNotice(error.code === 'weak_password'
          ? 'Mật khẩu chưa đạt yêu cầu bảo mật. Hãy chọn mật khẩu mạnh hơn.'
          : 'Chưa đổi được mật khẩu. Hãy thử lại hoặc yêu cầu liên kết mới.', true);
        return;
      }
      recovering = false;
      recoveryForm.reset();
      await client.auth.signOut({ scope: 'local' });
      showLogin();
      setNotice('Đã đặt mật khẩu mới. Hãy đăng nhập lại.');
    }, 'Chưa hoàn tất được việc đặt lại mật khẩu. Vui lòng thử lại.');
  });

  loginForm.addEventListener('submit', event => {
    event.preventDefault();
    const fields = new FormData(loginForm);
    withButton(event.submitter, async () => {
      const { data, error } = await client.auth.signInWithPassword({
        email: fields.get('email').trim(), password: fields.get('password')
      });
      if (error) {
        setNotice('Đăng nhập thất bại. Kiểm tra email, mật khẩu hoặc thử lại sau.', true);
        return;
      }
      loginForm.reset();
      await showAdmin(data.session);
    }, 'Chưa tải được trang quản trị. Vui lòng thử lại.');
  });

  byId('admin-logout').addEventListener('click', event => withButton(event.currentTarget, async () => {
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw error;
    setNotice('Đã đăng xuất.');
  }, 'Chưa đăng xuất được. Vui lòng thử lại.'));

  byId('requests-more').addEventListener('click', event =>
    withButton(event.currentTarget, loadRequests, 'Chưa tải được yêu cầu.'));
  byId('documents-more').addEventListener('click', event =>
    withButton(event.currentTarget, () => loadDocuments(), 'Chưa tải được danh sách tài liệu.'));
  catalogSlot.addEventListener('change', () => {
    imageForm.reset();
    refreshImage();
    loadCatalogSlot().catch(() => setNotice('Chưa tải được thông tin sản phẩm.', true));
  });

  catalogForm.addEventListener('submit', event => {
    event.preventDefault();
    const id = catalogSlot.value;
    const fields = catalogForm.elements;
    const price = fields.price.value;
    const record = { id, price_vnd: price === '' ? null : fields.price.valueAsNumber };
    if (id.startsWith('slot-')) {
      record.name = fields.name.value.trim();
      if (!record.name) {
        setNotice('Nhập tên sản phẩm để hiển thị ô này.', true);
        fields.name.focus();
        return;
      }
      record.category = fields.category.value.trim();
      record.description = fields.description.value.trim();
    }
    catalogSlot.disabled = true;
    withButton(event.submitter, async () => {
      const { error } = await client.from('td_product_catalog').upsert(record);
      if (error) throw error;
      setNotice('Đã lưu thông tin sản phẩm.');
    }, 'Chưa lưu được thông tin sản phẩm. Vui lòng thử lại.').finally(() => {
      catalogSlot.disabled = false;
    });
  });

  imageForm.addEventListener('submit', event => {
    event.preventDefault();
    const file = imageForm.elements.file.files[0];
    const product = catalogSlot.value;
    if (!file || !imageTypes.has(file.type) || file.size > 5 * 1024 * 1024) {
      setNotice('Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB.', true);
      return;
    }
    withButton(event.submitter, async () => {
      const { error } = await client.storage.from('td-product-images').upload(product, file, {
        upsert: true, contentType: file.type, cacheControl: '60'
      });
      if (error) throw error;
      if (catalogSlot.value === product) {
        imageForm.elements.file.value = '';
        refreshImage();
      }
      setNotice('Đã lưu ảnh sản phẩm.');
    }, 'Chưa lưu được ảnh. Vui lòng thử lại.');
  });

  for (const form of [documentForm, publicDocumentForm]) form.addEventListener('submit', event => {
    event.preventDefault();
    const isPublic = form === publicDocumentForm;
    const status = isPublic ? byId('public-document-status') : notice;
    const category = isPublic ? form.elements.category.value : '';
    const file = form.elements.file.files[0];
    const extension = file?.name.split('.').at(-1).toLowerCase();
    if (isPublic && !Object.hasOwn(documentGroups, category)) {
      status.textContent = 'Chọn nhóm tài liệu trước khi đăng.';
      return;
    }
    if (!file || !Object.hasOwn(documentTypes, extension) ||
        file.name.length > 180 || new TextEncoder().encode(file.name).length > 450 ||
        file.size > 20 * 1024 * 1024) {
      status.textContent = 'Chọn tệp PDF, DOCX, XLSX hoặc PPTX tối đa 20 MB và rút gọn tên tệp nếu quá dài.';
      return;
    }
    status.textContent = 'Đang tải tài liệu lên…';
    withButton(event.submitter, async () => {
      try {
        await uploadDocument(isPublic ? publicDocumentBucket : 'td-documents', category, file, extension);
      } catch {
        status.textContent = 'Chưa tải được tài liệu. Kiểm tra thiết lập Supabase rồi thử lại.';
        return;
      }
      form.reset();
      if (isPublic) {
        status.textContent = 'Đã đăng vào nhóm ' + documentGroups[category] + '.';
        return;
      }
      setNotice('Đã thêm tài liệu.');
      try {
        await loadDocuments(true);
      } catch {
        setNotice('Đã lưu tài liệu. Tải lại trang để xem danh sách mới.', true);
      }
    }, 'Chưa thêm được tài liệu. Vui lòng thử lại.');
  });

  const { data, error } = await client.auth.getSession();
  if (recovering) return;
  if (recoveryReturn) {
    history.replaceState(null, '', location.pathname);
    showLogin();
    setNotice('Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Hãy yêu cầu liên kết mới.', true);
    return;
  }
  if (error) throw error;
  await showAdmin(data.session);
}

startAdmin().catch(() => setNotice('Chưa kết nối được trang quản trị Supabase. Vui lòng tải lại trang.', true));
