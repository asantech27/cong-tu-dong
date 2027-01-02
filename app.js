// ============================================================================
// APP.JS - PHAN 1: CAU HINH, CORE API, FORMAT, NEN ANH, LOGIN GIS & TONG QUAN
// ============================================================================

const APP_CONFIG = {
  VERSION: '2.1.0',
  API_URL: 'https://script.google.com/macros/s/AKfycbxKYDLT8S0cAaKa1Limy0vqJwuxEQUnaEF0vZ6NI9XWJWTDwggcgUnV6ASlqlMIztGIUQ/exec',
  GOOGLE_CLIENT_ID: '741610325436-07q48k36b199qsoa92c3bkj4jvr08r98.apps.googleusercontent.com',
  LS_PREFIX: 'CUACONG_V21_'
};

const STATE = {
  token: null,
  user: null,
  permissions: {},
  cauHinh: {},
  danhMucChiPhi: [],
  activeTab: 'TONG_QUAN',
  // Cache du lieu cac tab de chuyen tab tuc thi
  vatTu: [],
  khachHang: [],
  doiTac: [],
  phieuNhap: [],
  chiTietNhap: [],
  kiemKe: [],
  serials: [],
  donBanLe: [],
  chiTietBanLe: [],
  doiTra: [],
  congTrinh: [],
  baoGiaChiTiet: [],
  phieuXuat: [],
  chiTietXuat: [],
  chiPhiCongTrinh: [],
  chiPhiChung: [],
  thuChi: [],
  baoHanh: [],
  // Luu tru dang thao tac
  billFileName: 'Bill_CuaCong.png',
  qrScanner: null,
  swRegistration: null
};

const TAB_DEFS = [
  { id: 'TONG_QUAN', label: 'Tổng quan', icon: 'layout-dashboard', roles: ['GIAM_DOC', 'KE_TOAN', 'KINH_DOANH', 'KY_THUAT', 'THU_KHO'] },
  { id: 'BAN_LE', label: 'Bán lẻ thiết bị', icon: 'shopping-cart', roles: ['GIAM_DOC', 'KE_TOAN', 'KINH_DOANH'] },
  { id: 'CONG_TRINH', label: 'Công trình lắp đặt', icon: 'hard-hat', roles: ['GIAM_DOC', 'KE_TOAN', 'KINH_DOANH', 'KY_THUAT', 'THU_KHO'] },
  { id: 'KHO', label: 'Kho & Nhập/Kiểm', icon: 'warehouse', roles: ['GIAM_DOC', 'KE_TOAN', 'THU_KHO'] },
  { id: 'THU_CHI', label: 'Thu/Chi & Công nợ', icon: 'wallet', roles: ['GIAM_DOC', 'KE_TOAN', 'KINH_DOANH'] },
  { id: 'BAO_HANH', label: 'Bảo hành & Lịch lắp', icon: 'wrench', roles: ['GIAM_DOC', 'KE_TOAN', 'KINH_DOANH', 'KY_THUAT', 'THU_KHO'] },
  { id: 'BAO_CAO', label: 'Báo cáo & Hệ thống', icon: 'bar-chart-3', roles: ['GIAM_DOC', 'KE_TOAN'] }
];

const ROLE_LABELS = {
  GIAM_DOC: 'Giám đốc',
  KE_TOAN: 'Kế toán',
  KINH_DOANH: 'Kinh doanh',
  KY_THUAT: 'Kỹ thuật',
  THU_KHO: 'Thủ kho'
};

// ============================================================================
// 1. KHOI DONG UNG DUNG & SERVICE WORKER
// ============================================================================

document.addEventListener('DOMContentLoaded', () => {
  if (window.lucide) lucide.createIcons();
  registerServiceWorker_();

  const savedToken = lsGet_('TOKEN');
  if (savedToken) {
    STATE.token = savedToken;
    bootstrapSession_();
  } else {
    showLoginScreen_();
  }
});

function registerServiceWorker_() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    STATE.swRegistration = reg;
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      if (!nw) return;
      nw.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) {
          toast('Đã có phiên bản App mới! Bấm nút "Cập nhật" ở góc trên.', 'info');
        }
      });
    });
  }).catch(() => {});
}

async function forceUpdateApp() {
  showLoader('Đang kiểm tra & cập nhật App mới...');
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('cuacong-v21-cache-')).map((k) => caches.delete(k)));
    }
  } catch (e) {}
  window.location.reload();
}

// ============================================================================
// 2. XAC THUC GOOGLE GIS & PHIEN DANG NHAP
// ============================================================================

function showLoginScreen_() {
  document.getElementById('login-screen').classList.remove('hidden');
  document.getElementById('app-shell').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('flex');
  initGoogleSignInBtn_();
}

function initGoogleSignInBtn_() {
  const errEl = document.getElementById('login-error');
  const container = document.getElementById('gis-btn-container');
  container.innerHTML = '';

  if (!APP_CONFIG.GOOGLE_CLIENT_ID || APP_CONFIG.GOOGLE_CLIENT_ID.includes('DAN_GOOGLE_CLIENT_ID')) {
    errEl.textContent = 'Chưa cấu hình GOOGLE_CLIENT_ID trong app.js (sẽ cấu hình ở Bước 8B).';
    errEl.classList.remove('hidden');
    return;
  }

  let tries = 0;
  const timer = setInterval(() => {
    tries++;
    if (window.google && google.accounts && google.accounts.id) {
      clearInterval(timer);
      errEl.classList.add('hidden');
      google.accounts.id.initialize({
        client_id: APP_CONFIG.GOOGLE_CLIENT_ID,
        callback: onGoogleCredential_,
        auto_select: false,
        cancel_on_tap_outside: true
      });
      // Chuan V2.1: size medium, tat personalized button (type standard, text signin_with)
      google.accounts.id.renderButton(container, {
        type: 'standard',
        theme: 'outline',
        size: 'medium',
        text: 'signin_with',
        shape: 'rectangular',
        logo_alignment: 'left'
      });
    } else if (tries > 25) {
      clearInterval(timer);
      errEl.textContent = 'Không tải được nút đăng nhập Google. Vui lòng kiểm tra mạng và tải lại.';
      errEl.classList.remove('hidden');
    }
  }, 200);
}

async function onGoogleCredential_(response) {
  if (!response || !response.credential) return;
  showLoader('Đang xác thực tài khoản...');
  try {
    const res = await apiCall('login', {
      idToken: response.credential,
      deviceInfo: navigator.userAgent.substring(0, 80)
    }, { noAuth: true, isWrite: false });

    STATE.token = res.token;
    STATE.user = res.user;
    STATE.permissions = res.permissions || {};
    STATE.cauHinh = res.cauHinh || {};
    lsSet_('TOKEN', res.token);

    await bootstrapSession_();
    toast('Đăng nhập thành công!', 'success');
  } catch (err) {
    const errEl = document.getElementById('login-error');
    errEl.textContent = err.message || 'Đăng nhập thất bại.';
    errEl.classList.remove('hidden');
  } finally {
    hideLoader();
  }
}

async function bootstrapSession_() {
  showLoader('Đang tải cấu hình hệ thống...');
  try {
    const init = await apiCall('getInitialData', {});
    STATE.user = init.user;
    STATE.permissions = init.permissions || {};
    STATE.cauHinh = init.cauHinh || {};
    STATE.danhMucChiPhi = init.danhMucChiPhi || [];

    // Tai truoc danh muc vat tu & khach hang dung chung
    try {
      const dm = await apiCall('getDanhMucKho', {});
      STATE.vatTu = dm.vatTu || [];
      STATE.khachHang = dm.khachHang || [];
      STATE.doiTac = dm.doiTac || [];
    } catch (e) {}

    renderAppShell_();
    switchTab('TONG_QUAN');
  } catch (err) {
    lsRemove_('TOKEN');
    STATE.token = null;
    showLoginScreen_();
    toast(err.message || 'Phiên đăng nhập không hợp lệ.', 'error');
  } finally {
    hideLoader();
  }
}

async function handleLogout() {
  if (!confirm('Bạn có chắc muốn đăng xuất?')) return;
  try {
    await apiCall('logout', { token: STATE.token });
  } catch (e) {}
  lsRemove_('TOKEN');
  STATE.token = null;
  STATE.user = null;
  if (window.google && google.accounts && google.accounts.id) {
    google.accounts.id.disableAutoSelect();
  }
  showLoginScreen_();
}

// ============================================================================
// 3. GOI API APPS SCRIPT (CHONG CORS & CHONG TRUNG REQUESTID)
// ============================================================================

async function apiCall(action, payload = {}, opts = {}) {
  if (!APP_CONFIG.API_URL || APP_CONFIG.API_URL.includes('DAN_WEB_APP_URL')) {
    throw new Error('Chưa cấu hình API_URL trong app.js.');
  }

  const body = {
    action: action,
    token: opts.noAuth ? '' : (STATE.token || ''),
    requestId: opts.isWrite ? genRequestId_() : '',
    payload: payload
  };

  const resp = await fetch(APP_CONFIG.API_URL, {
    method: 'POST',
    // Dung text/plain de tranh CORS preflight OPTIONS voi Apps Script
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  });

  if (!resp.ok) {
    throw new Error('Lỗi kết nối máy chủ (' + resp.status + ').');
  }

  const json = await resp.json();
  if (!json.ok) {
    if (json.code === 'UNAUTHORIZED') {
      lsRemove_('TOKEN');
      STATE.token = null;
      showLoginScreen_();
    }
    throw new Error(json.error || 'Yêu cầu thất bại.');
  }
  if (json.duplicate) {
    toast('Thao tác đã được ghi nhận trước đó (chống trùng).', 'info');
  }
  return json.data;
}

function genRequestId_() {
  return 'REQ_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
}

// ============================================================================
// 4. TIEN ICH LOCALSTORAGE, FORMAT TIEN, NGAY, BAO LO & NEN ANH
// ============================================================================

function lsSet_(k, v) { localStorage.setItem(APP_CONFIG.LS_PREFIX + k, JSON.stringify(v)); }
function lsGet_(k) {
  try {
    const raw = localStorage.getItem(APP_CONFIG.LS_PREFIX + k);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
function lsRemove_(k) { localStorage.removeItem(APP_CONFIG.LS_PREFIX + k); }

function fmtMoney(val, suffix = 'đ') {
  const n = Math.round(Number(val) || 0);
  const abs = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '-' : '') + abs + suffix;
}

function fmtNum(val) {
  const n = Number(val) || 0;
  if (Number.isInteger(n)) return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return n.toFixed(2).replace('.', ',').replace(/,00$/, '');
}

/**
 * Chuan V2.1: Hien thi lo do dam "Lo 20.000d" KHONG dau tru "-"
 */
function fmtProfitHtml(val) {
  const n = Math.round(Number(val) || 0);
  if (n < 0) {
    return `<span class="text-red-600 font-bold">Lỗ ${fmtMoney(Math.abs(n))}</span>`;
  }
  return `<span class="text-emerald-700 font-bold">${fmtMoney(n)}</span>`;
}

function parseMoneyInput(str) {
  if (typeof str === 'number') return Math.round(str);
  const cleaned = String(str || '').replace(/[^\d]/g, '');
  return cleaned ? Math.round(Number(cleaned)) : 0;
}

function fmtMoneyInputVal(val) {
  const n = Math.round(Number(val) || 0);
  return n === 0 ? '' : n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function handleMoneyInputLive(el) {
  const raw = el.value.replace(/[^\d]/g, '');
  el.value = raw ? raw.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '';
}

function escHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function canSeeFinance() {
  return STATE.user && ['GIAM_DOC', 'KE_TOAN'].includes(STATE.user.vaiTro);
}

/**
 * Nen anh truc tiep tren dien thoai (~150-180KB) truoc khi upload len Google Drive
 */
async function compressImageFile(file, maxWidth = 1280, targetMaxKB = 175) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được file ảnh.'));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error('File không phải ảnh hợp lệ.'));
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxWidth) {
          h = Math.round(h * maxWidth / w);
          w = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        let quality = 0.78;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        // Giam dan chat luong neu dung luong con > targetMaxKB
        while (Math.round(dataUrl.length * 0.75 / 1024) > targetMaxKB && quality > 0.35) {
          quality -= 0.08;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve({
          base64: dataUrl,
          mimeType: 'image/jpeg',
          sizeKB: Math.round(dataUrl.length * 0.75 / 1024),
          fileName: (file.name || 'anh').replace(/\.[^.]+$/, '') + '.jpg'
        });
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function driveThumbUrl(fileId) {
  return fileId ? `https://lh3.googleusercontent.com/d/${fileId}=w400` : '';
}

function driveFullUrl(fileId) {
  return fileId ? `https://lh3.googleusercontent.com/d/${fileId}=w1200` : '';
}

function buildVietQrUrl(amount, addInfo) {
  const bank = (STATE.cauHinh.NganHangMa || 'MB').trim();
  const acc = (STATE.cauHinh.SoTaiKhoan || '').trim();
  const name = (STATE.cauHinh.ChuTaiKhoan || '').trim();
  if (!acc) return '';
  const cleanInfo = String(addInfo || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/\s+/g, ' ').trim().substring(0, 42);
  return `https://img.vietqr.io/image/${encodeURIComponent(bank)}-${encodeURIComponent(acc)}-compact2.png?amount=${Math.round(amount || 0)}&addInfo=${encodeURIComponent(cleanInfo)}&accountName=${encodeURIComponent(name)}`;
}

function buildMapsUrl_(address) {
  const q = String(address || '').trim();
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : '#';
}

// ============================================================================
// 5. UI HELPERS: LOADER, TOAST, MODAL, QR SCANNER & BILL PNG/ZALO
// ============================================================================

function showLoader(msg = 'Đang xử lý...') {
  document.getElementById('loader-text').textContent = msg;
  document.getElementById('global-loader').classList.remove('hidden');
}

function hideLoader() {
  document.getElementById('global-loader').classList.add('hidden');
}

function toast(msg, type = 'info') {
  const box = document.getElementById('toast-container');
  const colors = {
    success: 'bg-emerald-600 text-white',
    error: 'bg-red-600 text-white',
    info: 'bg-slate-800 text-white'
  };
  const el = document.createElement('div');
  el.className = `px-4 py-2.5 rounded-xl shadow-lg text-xs font-medium flex items-center gap-2 transition-all ${colors[type] || colors.info}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 250);
  }, 3500);
}

function openModal(title, bodyHtml, footerHtml = '', wide = false) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHtml;
  const footer = document.getElementById('modal-footer');
  if (footerHtml) {
    footer.innerHTML = footerHtml;
    footer.classList.remove('hidden');
  } else {
    footer.innerHTML = '';
    footer.classList.add('hidden');
  }
  const panel = document.getElementById('app-modal-panel');
  panel.classList.toggle('sm:max-w-4xl', !!wide);
  panel.classList.toggle('sm:max-w-2xl', !wide);
  document.getElementById('app-modal').classList.remove('hidden');
  if (window.lucide) lucide.createIcons();
}

function closeModal() {
  document.getElementById('app-modal').classList.add('hidden');
}

function openBillModal(htmlContent, fileName = 'Bill_CuaCong.png') {
  STATE.billFileName = fileName;
  document.getElementById('bill-print-area').innerHTML = htmlContent;
  document.getElementById('bill-modal').classList.remove('hidden');
  if (window.lucide) lucide.createIcons();
}

function closeBillModal() {
  document.getElementById('bill-modal').classList.add('hidden');
}

async function captureBillCanvas_() {
  const el = document.getElementById('bill-print-area');
  return await html2canvas(el, {
    useCORS: true,
    allowTaint: false,
    scale: 2,
    backgroundColor: '#ffffff'
  });
}

async function downloadBillPng() {
  showLoader('Đang xuất ảnh Bill...');
  try {
    const canvas = await captureBillCanvas_();
    const link = document.createElement('a');
    link.download = STATE.billFileName;
    link.href = canvas.toDataURL('image/png');
    link.click();
    toast('Đã tải ảnh Bill về máy!', 'success');
  } catch (e) {
    toast('Không xuất được ảnh Bill: ' + e.message, 'error');
  } finally {
    hideLoader();
  }
}

async function shareBillPng() {
  showLoader('Đang tạo ảnh gửi Zalo...');
  try {
    const canvas = await captureBillCanvas_();
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
    const file = new File([blob], STATE.billFileName, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      hideLoader();
      await navigator.share({ files: [file], title: 'Hóa đơn / Phiếu bán hàng' });
    } else {
      const link = document.createElement('a');
      link.download = STATE.billFileName;
      link.href = URL.createObjectURL(blob);
      link.click();
      toast('Đã tải ảnh Bill — hãy mở Zalo và gửi ảnh vừa tải!', 'info');
    }
  } catch (e) {
    if (e.name !== 'AbortError') toast('Lỗi chia sẻ: ' + e.message, 'error');
  } finally {
    hideLoader();
  }
}

function startQrScanner(onResult) {
  document.getElementById('qr-scanner-modal').classList.remove('hidden');
  if (typeof Html5Qrcode === 'undefined') {
    toast('Thư viện quét QR chưa sẵn sàng.', 'error');
    return;
  }
  const reader = new Html5Qrcode('qr-reader');
  STATE.qrScanner = reader;
  reader.start(
    { facingMode: 'environment' },
    { fps: 10, qrbox: { width: 230, height: 230 } },
    (decodedText) => {
      stopQrScanner();
      if (typeof onResult === 'function') onResult(String(decodedText || '').trim());
    },
    () => {}
  ).catch(() => {
    toast('Không mở được camera. Vui lòng cấp quyền camera cho trình duyệt.', 'error');
    stopQrScanner();
  });
}

function stopQrScanner() {
  document.getElementById('qr-scanner-modal').classList.add('hidden');
  if (STATE.qrScanner) {
    STATE.qrScanner.stop().then(() => {
      STATE.qrScanner.clear();
      STATE.qrScanner = null;
    }).catch(() => { STATE.qrScanner = null; });
  }
}

// ============================================================================
// 6. DIEU HUONG 7 TAB & HEADER
// ============================================================================

function renderAppShell_() {
  document.getElementById('login-screen').classList.add('hidden');
  const shell = document.getElementById('app-shell');
  shell.classList.remove('hidden');
  shell.classList.add('flex');

  document.getElementById('header-company-name').textContent = STATE.cauHinh.TenCongTy || 'Cửa & Cổng Tự Động';
  document.getElementById('header-user-name').textContent = STATE.user.hoTen || STATE.user.email;
  document.getElementById('header-role-badge').textContent = ROLE_LABELS[STATE.user.vaiTro] || STATE.user.vaiTro;
  document.getElementById('app-version-badge').textContent = 'v' + APP_CONFIG.VERSION;
  document.getElementById('footer-version').textContent = 'v' + APP_CONFIG.VERSION;

  const navContainer = document.querySelector('#main-tabs > div');
  const allowedTabs = TAB_DEFS.filter((t) => t.roles.includes(STATE.user.vaiTro));
  navContainer.innerHTML = allowedTabs.map((t) => `
    <button type="button" data-tab="${t.id}" onclick="switchTab('${t.id}')"
      class="tab-btn shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap">
      <i data-lucide="${t.icon}" class="w-4 h-4"></i>
      <span>${t.label}</span>
    </button>
  `).join('');
  if (window.lucide) lucide.createIcons();
}

function switchTab(tabId) {
  STATE.activeTab = tabId;
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const active = btn.getAttribute('data-tab') === tabId;
    btn.classList.toggle('bg-slate-900', active);
    btn.classList.toggle('text-white', active);
    btn.classList.toggle('text-slate-600', !active);
    btn.classList.toggle('hover:bg-slate-100', !active);
  });

  if (tabId === 'TONG_QUAN') renderTabTongQuan();
  else if (tabId === 'BAN_LE' && typeof renderTabBanLe === 'function') renderTabBanLe();
  else if (tabId === 'CONG_TRINH' && typeof renderTabCongTrinh === 'function') renderTabCongTrinh();
  else if (tabId === 'KHO' && typeof renderTabKho === 'function') renderTabKho();
  else if (tabId === 'THU_CHI' && typeof renderTabThuChi === 'function') renderTabThuChi();
  else if (tabId === 'BAO_HANH' && typeof renderTabBaoHanh === 'function') renderTabBaoHanh();
  else if (tabId === 'BAO_CAO' && typeof renderTabBaoCao === 'function') renderTabBaoCao();
  else {
    document.getElementById('main-content').innerHTML = `
      <div class="bg-white rounded-2xl p-8 text-center border border-slate-200 text-slate-500 text-sm">
        Phân hệ <strong>${tabId}</strong> sẽ được gắn ở bước tiếp theo.
      </div>`;
  }
}

// ============================================================================
// 7. TAB TONG QUAN (MOI THE KPI BAM VAO XEM CHI TIET)
// ============================================================================

async function renderTabTongQuan(forceSync = false) {
  const container = document.getElementById('main-content');
  const cachedData = _LOADED_TABS.TONG_QUAN_DATA;

  const drawTongQuanUI = (data, syncing) => {
    const syncBadge = `<span id="tq-sync-badge" class="text-[11px] text-sky-600 ${syncing ? '' : 'hidden'}">⟳ Đang đồng bộ...</span>`;
    if (canSeeFinance()) {
      container.innerHTML = `
        <div class="space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <h2 class="text-base font-bold text-slate-900">Tổng quan tháng ${escHtml(data.thang)}</h2>
              ${syncBadge}
            </div>
            <button onclick="renderTabTongQuan(true)" class="text-xs text-sky-600 font-semibold flex items-center gap-1 hover:underline">
              <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Làm mới
            </button>
          </div>
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            ${kpiCard_('Doanh thu chưa VAT', fmtMoney(data.doanhThuThang), 'trending-up', 'sky', "switchTab('BAO_CAO')")}
            ${kpiCard_('Lãi ròng tạm tính', data.laiRongThang < 0 ? 'Lỗ ' + fmtMoney(Math.abs(data.laiRongThang)) : fmtMoney(data.laiRongThang), 'badge-dollar-sign', data.laiRongThang < 0 ? 'red' : 'emerald', "switchTab('BAO_CAO')")}
            ${kpiCard_('Thu thực tế', fmtMoney(data.thuThang), 'arrow-down-left', 'emerald', "switchTab('THU_CHI')")}
            ${kpiCard_('Chi thực tế', fmtMoney(data.chiThang), 'arrow-up-right', 'amber', "switchTab('THU_CHI')")}
            ${kpiCard_('VietQR chờ duyệt', fmtNum(data.choDuyetVietQR) + ' phiếu', 'qr-code', data.choDuyetVietQR > 0 ? 'red' : 'slate', "switchTab('THU_CHI')")}
            ${kpiCard_('Công nợ phải thu', fmtMoney(data.congNoPhaiThu), 'users', 'orange', "switchTab('THU_CHI')")}
            ${kpiCard_('Công nợ phải trả', fmtMoney(data.congNoPhaiTra), 'truck', 'rose', "switchTab('THU_CHI')")}
            ${kpiCard_('CT đang thi công / BH mở', `${data.congTrinhDangLam} CT · ${data.baoHanhDangMo} BH`, 'hard-hat', 'indigo', "switchTab('CONG_TRINH')")}
          </div>
          ${renderLowStockAlertCard_(data.canhBaoTonThap)}
        </div>`;
    } else if (data.role === 'KINH_DOANH') {
      const orders = data.myOrders || [];
      const projects = data.myProjects || [];
      container.innerHTML = `
        <div class="space-y-4">
          <div class="flex items-center justify-end">${syncBadge}</div>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            ${kpiCard_('Công nợ đơn/CT của tôi', fmtMoney(data.myDebt), 'wallet', 'orange', "switchTab('THU_CHI')")}
            ${kpiCard_('Công trình của tôi', projects.length + ' CT', 'hard-hat', 'sky', "switchTab('CONG_TRINH')")}
            ${kpiCard_('Đơn bán lẻ của tôi', orders.length + ' đơn', 'shopping-cart', 'emerald', "switchTab('BAN_LE')")}
          </div>
          <div class="grid lg:grid-cols-2 gap-4">
            <div class="bg-white rounded-2xl border border-slate-200 p-4">
              <div class="flex items-center justify-between mb-3">
                <h3 class="text-sm font-bold text-slate-900">Công trình của tôi</h3>
                <button onclick="switchTab('CONG_TRINH')" class="text-xs text-sky-600 font-semibold">Xem tất cả</button>
              </div>
              <div class="space-y-2">
                ${projects.length ? projects.map((c) => `
                  <div onclick="switchTab('CONG_TRINH')" class="p-2.5 rounded-xl bg-slate-50 hover:bg-sky-50 border border-slate-200 cursor-pointer flex justify-between gap-2">
                    <div class="min-w-0">
                      <div class="text-xs font-bold text-slate-800 truncate">${escHtml(c.TenCongTrinh)}</div>
                      <div class="text-[11px] text-slate-500">${escHtml(c.MaCT)} · ${escHtml(c.TenKH)}</div>
                    </div>
                    <div class="text-right shrink-0">
                      <div class="text-xs font-bold text-slate-900">${fmtMoney(c.TongGiaTriHopDong)}</div>
                      <div class="text-[10px] px-1.5 py-0.5 rounded bg-sky-100 text-sky-700 inline-block">${escHtml(c.TrangThaiTienDo)}</div>
                    </div>
                  </div>`).join('') : '<p class="text-xs text-slate-400 text-center py-4">Chưa có công trình nào.</p>'}
              </div>
            </div>
            <div class="bg-white rounded-2xl border border-slate-200 p-4">
              <div class="flex items-center justify-between mb-3">
                <h3 class="text-sm font-bold text-slate-900">Đơn hàng đã tạo / đã chốt</h3>
                <button onclick="switchTab('BAN_LE')" class="text-xs text-sky-600 font-semibold">Mở Bán lẻ</button>
              </div>
              <div class="space-y-2">
                ${orders.length ? orders.map((d) => `
                  <div onclick="switchTab('BAN_LE')" class="p-2.5 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 cursor-pointer flex justify-between gap-2">
                    <div class="min-w-0">
                      <div class="text-xs font-bold text-slate-800 truncate">${escHtml(d.MaDon)} · ${escHtml(d.TenKH)}</div>
                      <div class="text-[11px] text-slate-500">${escHtml(String(d.NgayBan).substring(0, 10))} · Nợ: ${fmtMoney(d.ConNo)}</div>
                    </div>
                    <div class="text-right shrink-0">
                      <div class="text-xs font-bold text-slate-900">${fmtMoney(d.TongThanhToan)}</div>
                      <span class="text-[10px] px-1.5 py-0.5 rounded font-semibold ${d.TrangThai === 'DA_CHOT' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">${d.TrangThai === 'DA_CHOT' ? 'Đã chốt' : 'Lưu tạm'}</span>
                    </div>
                  </div>`).join('') : '<p class="text-xs text-slate-400 text-center py-4">Chưa có đơn hàng nào.</p>'}
              </div>
            </div>
          </div>
        </div>`;
    } else {
      const lich = data.lichLap || [];
      container.innerHTML = `
        <div class="space-y-4">
          <div class="flex items-center justify-end">${syncBadge}</div>
          <div class="grid grid-cols-2 gap-3">
            ${kpiCard_('Lịch lắp đặt đang chạy', lich.length + ' CT', 'calendar-clock', 'sky', "switchTab('BAO_HANH')")}
            ${kpiCard_('Phiếu bảo hành đang mở', data.baoHanhDangMo + ' phiếu', 'wrench', 'amber', "switchTab('BAO_HANH')")}
          </div>
          <div class="bg-white rounded-2xl border border-slate-200 p-4">
            <h3 class="text-sm font-bold text-slate-900 mb-3">Công trình / Lịch lắp đặt gần nhất</h3>
            <div class="space-y-2">
              ${lich.length ? lich.map((c) => `
                <div onclick="switchTab('CONG_TRINH')" class="p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer flex justify-between gap-2">
                  <div class="min-w-0">
                    <div class="text-xs font-bold text-slate-900 truncate">${escHtml(c.TenCongTrinh)}</div>
                    <div class="text-[11px] text-slate-500">${escHtml(c.TenKH)} · ${escHtml(c.SDT)} · ${escHtml(c.DiaChiLapDat)}</div>
                  </div>
                  <div class="text-right shrink-0">
                    <div class="text-[11px] font-semibold text-sky-700">${escHtml(c.NgayHenLap || 'Chưa hẹn')}</div>
                    <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">${escHtml(c.TrangThaiTienDo)}</span>
                  </div>
                </div>`).join('') : '<p class="text-xs text-slate-400 text-center py-4">Không có lịch lắp đặt đang chờ.</p>'}
            </div>
          </div>
          ${data.canhBaoTonThap && data.canhBaoTonThap.length ? renderLowStockAlertCard_(data.canhBaoTonThap) : ''}
        </div>`;
    }
    if (window.lucide) lucide.createIcons();
  };

  if (cachedData) {
    drawTongQuanUI(cachedData, true);
  } else {
    container.innerHTML = `<div class="py-10 text-center text-slate-400 text-sm">Đang tải tổng quan...</div>`;
  }

  try {
    const data = await apiCall('getDashboardSummary', {});
    _LOADED_TABS.TONG_QUAN_DATA = data;
    if (STATE.activeTab === 'TONG_QUAN') {
      drawTongQuanUI(data, false);
    }
  } catch (err) {
    if (!cachedData) {
      container.innerHTML = `<div class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-xs">Lỗi tải tổng quan: ${escHtml(err.message)}</div>`;
    } else {
      document.getElementById('tq-sync-badge')?.classList.add('hidden');
      if (forceSync) toast(err.message, 'error');
    }
  }
}

function kpiCard_(label, value, icon, color, onClickJs) {
  const map = {
    sky: 'bg-sky-50 text-sky-600 border-sky-100',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    red: 'bg-red-50 text-red-600 border-red-100',
    amber: 'bg-amber-50 text-amber-600 border-amber-100',
    orange: 'bg-orange-50 text-orange-600 border-orange-100',
    rose: 'bg-rose-50 text-rose-600 border-rose-100',
    indigo: 'bg-indigo-50 text-indigo-600 border-indigo-100',
    slate: 'bg-slate-100 text-slate-600 border-slate-200'
  };
  return `
    <div onclick="${onClickJs}" class="bg-white rounded-2xl border border-slate-200 p-3.5 hover:border-sky-400 hover:shadow-sm transition cursor-pointer">
      <div class="flex items-start justify-between gap-2">
        <span class="text-[11px] font-medium text-slate-500 leading-tight">${escHtml(label)}</span>
        <div class="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${map[color] || map.slate}">
          <i data-lucide="${icon}" class="w-4 h-4"></i>
        </div>
      </div>
      <div class="text-base sm:text-lg font-extrabold mt-2 ${color === 'red' ? 'text-red-600' : 'text-slate-900'}">${escHtml(value)}</div>
    </div>`;
}

function renderLowStockAlertCard_(items) {
  if (!items || items.length === 0) return '';
  return `
    <div class="bg-amber-50 rounded-2xl border border-amber-200 p-4">
      <div class="flex items-center justify-between mb-2">
        <h3 class="text-sm font-bold text-amber-900 flex items-center gap-1.5">
          <i data-lucide="alert-triangle" class="w-4 h-4"></i> Cảnh báo vật tư sắp hết (${items.length})
        </h3>
        <button onclick="switchTab('KHO')" class="text-xs font-semibold text-amber-800 hover:underline">Mở Kho</button>
      </div>
      <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
        ${items.slice(0, 9).map((v) => `
          <div class="bg-white rounded-lg p-2 border border-amber-200 flex justify-between items-center text-xs gap-2">
            <span class="font-medium text-slate-800 line-clamp-1 sm:line-clamp-none">${escHtml(v.TenVT)}</span>
            <span class="text-red-600 font-bold shrink-0">Còn ${fmtNum(v.TonKhaDung)} ${escHtml(v.DonViTinh)}</span>
          </div>`).join('')}
      </div>
    </div>`;
}

// ============================================================================
// APP.JS - PHAN 2: TAB BAN LE THIET BI & DOI TRA
// ============================================================================

const BL_STATE = {
  maDon: '',
  maKH: '',
  tenKH: 'Khách lẻ',
  sdt: '',
  nhomGia: 'LE',
  ngayBan: todayStr(),
  items: [], // { MaVT, TenVT, DonViTinh, ChoPhepSoLe, CoSerial, SoLuong, DonGia, LaCongLapDat, SerialsText }
  loaiCK: 'PHAN_TRAM', // PHAN_TRAM | TIEN
  giaTriCK: '',
  layVAT: false,
  mstKhach: '',
  soHoaDonVAT: '',
  thueSuatVAT: 10,
  daThanhToan: 0,
  hinhThucTT: 'TIEN_MAT',
  ghiChu: '',
  isLockedForEdit: false
};

async function renderTabBanLe() {
  const container = document.getElementById('main-content');
  const hasCache = !!_LOADED_TABS.BAN_LE;

  const drawBanLeUI = (syncing) => {
    const canDoiTra = ['GIAM_DOC', 'KE_TOAN', 'THU_KHO'].includes(STATE.user.vaiTro);
    container.innerHTML = `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h2 class="text-base font-bold text-slate-900">Bán lẻ thiết bị</h2>
            <span id="bl-sync-badge" class="text-[11px] text-sky-600 ${syncing ? '' : 'hidden'}">⟳ Đang đồng bộ...</span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button onclick="openKhachHangListModal_()" class="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-300 text-xs font-semibold flex items-center gap-1"><i data-lucide="users" class="w-4 h-4"></i> Khách hàng</button>
            ${canDoiTra ? `<button onclick="openDoiTraModal()" class="px-3 py-1.5 rounded-lg bg-amber-100 text-amber-800 hover:bg-amber-200 text-xs font-semibold flex items-center gap-1"><i data-lucide="rotate-ccw" class="w-4 h-4"></i> Đổi trả</button>` : ''}
            <button onclick="openBanLeFormModal()" class="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1 shadow-sm">
              <i data-lucide="plus" class="w-4 h-4"></i> Tạo đơn bán lẻ
            </button>
          </div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div class="p-3 border-b border-slate-100 flex items-center gap-2">
            <input type="text" id="bl-search" oninput="filterBanLeTable_()" placeholder="Tìm mã đơn, tên khách, SĐT..."
              class="w-full sm:max-w-xs px-3 py-1.5 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-sky-500 outline-none" />
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-xs text-left">
              <thead class="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th class="px-2 sm:px-3 py-2 whitespace-nowrap">Mã đơn / Ngày</th>
                  <th class="px-2 sm:px-3 py-2 whitespace-nowrap">Khách hàng</th>
                  <th class="px-2 sm:px-3 py-2 text-right whitespace-nowrap">Tổng tiền</th>
                  <th class="px-2 sm:px-3 py-2 text-right whitespace-nowrap">Đã TT / Nợ</th>
                  <th class="px-2 sm:px-3 py-2 text-center whitespace-nowrap">Trạng thái</th>
                  <th class="px-2 sm:px-3 py-2 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody id="bl-table-body" class="divide-y divide-slate-100"></tbody>
            </table>
          </div>
        </div>
      </div>`;
    filterBanLeTable_();
    if (window.lucide) lucide.createIcons();
  };

  if (hasCache) {
    drawBanLeUI(true);
  } else {
    container.innerHTML = `<div class="py-10 text-center text-slate-400 text-sm">Đang tải dữ liệu Bán lẻ...</div>`;
  }

  try {
    const [dm, bl] = await Promise.all([
      apiCall('getDanhMucKho', {}),
      apiCall('getBanLeData', {})
    ]);
    STATE.vatTu = dm.vatTu || [];
    STATE.khachHang = dm.khachHang || [];
    STATE.donBanLe = bl.donBanLe || [];
    STATE.chiTietBanLe = bl.chiTietBanLe || [];
    STATE.doiTra = bl.doiTra || [];
    _LOADED_TABS.BAN_LE = true;

    if (STATE.activeTab === 'BAN_LE') {
      if (hasCache && document.getElementById('bl-table-body')) {
        filterBanLeTable_();
        document.getElementById('bl-sync-badge')?.classList.add('hidden');
      } else {
        drawBanLeUI(false);
      }
    }
  } catch (err) {
    if (!hasCache) {
      container.innerHTML = `<div class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-xs">Lỗi: ${escHtml(err.message)}</div>`;
    } else {
      document.getElementById('bl-sync-badge')?.classList.add('hidden');
    }
  }
}

function filterBanLeTable_() {
  const kw = (document.getElementById('bl-search')?.value || '').toLowerCase().trim();
  const tbody = document.getElementById('bl-table-body');
  if (!tbody) return;
  const allRows = STATE.donBanLe.slice().reverse().filter((d) =>
    !kw ||
    String(d.MaDon).toLowerCase().includes(kw) ||
    String(d.TenKH).toLowerCase().includes(kw) ||
    String(d.SDT).toLowerCase().includes(kw)
  );
  if (allRows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-slate-400">Chưa có đơn bán lẻ nào.</td></tr>`;
    return;
  }
  const rows = allRows.slice(0, getViewLimit_('BAN_LE'));
  tbody.innerHTML = rows.map((d) => {
    const isChot = d.TrangThai === 'DA_CHOT';
    const isLockedKD = STATE.user.vaiTro === 'KINH_DOANH' && (isChot || Number(d.DaThanhToan || 0) > 0);
    const dtList = (STATE.doiTra || []).filter((x) => String(x.MaThamChieu || '').trim() === String(d.MaDon || '').trim());
    const hasDoiTra = dtList.length > 0;
    const tongHoan = dtList.reduce((s, x) => s + (Number(x.SoTienHoan) || 0), 0);

    let statusHtml = `
      <span class="inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold ${isChot ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">
        ${isChot ? 'Đã chốt' : 'Lưu tạm'}
      </span>`;
    if (hasDoiTra) {
      statusHtml = `
        <span class="inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 text-rose-700">Đã đổi trả</span>
        <div class="text-[10px] text-rose-600 mt-0.5 whitespace-nowrap">${dtList.map((x) => escHtml(x.MaDTra)).join(', ')}${tongHoan > 0 ? ` • Hoàn ${fmtMoney(tongHoan)}` : ''}</div>`;
    }

    return `
      <tr class="hover:bg-slate-50">
        <td class="px-2 sm:px-3 py-2 whitespace-nowrap">
          <div class="font-bold text-slate-900">${escHtml(d.MaDon)}</div>
          <div class="text-[11px] text-slate-400">${escHtml(String(d.NgayBan).substring(0, 10))}</div>
        </td>
        <td class="px-2 sm:px-3 py-2 min-w-[115px]">
          <div class="font-medium text-slate-800">${escHtml(d.TenKH)}</div>
          <div class="text-[11px] text-slate-500 whitespace-nowrap">${escHtml(d.SDT)} ${d.LayHoaDonVAT === true || d.LayHoaDonVAT === 'TRUE' ? '<span class="ml-1 px-1 rounded bg-sky-100 text-sky-700 font-semibold">VAT</span>' : ''}</div>
        </td>
        <td class="px-2 sm:px-3 py-2 text-right font-bold text-slate-900 whitespace-nowrap">
          ${fmtMoney(d.TongThanhToan)}
          ${canSeeFinance() ? `<div class="text-[10px] font-normal">${fmtProfitHtml(d.LaiGop)}</div>` : ''}
        </td>
        <td class="px-2 sm:px-3 py-2 text-right whitespace-nowrap">
          <div class="text-emerald-700 font-medium">${fmtMoney(d.DaThanhToan)}</div>
          <div class="text-[11px] ${Number(d.ConNo) > 0 ? 'text-red-600 font-semibold' : 'text-slate-400'}">Nợ: ${fmtMoney(d.ConNo)}</div>
        </td>
        <td class="px-2 sm:px-3 py-2 text-center whitespace-nowrap">${statusHtml}</td>
        <td class="px-2 sm:px-3 py-2 text-right space-x-1 whitespace-nowrap">
          <button onclick="previewSavedBanLeBill('${escHtml(d.MaDon)}')" class="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]">Bill</button>
          <button onclick="openBanLeFormModal('${escHtml(d.MaDon)}')" class="px-2 py-1 rounded ${isLockedKD ? 'bg-slate-100 text-slate-500' : 'bg-sky-50 hover:bg-sky-100 text-sky-700'} font-semibold text-[11px]">
            ${isLockedKD ? 'Xem' : 'Sửa'}
          </button>
        </td>
      </tr>`;
  }).join('') + renderLoadMoreTr_('BAN_LE', allRows.length, rows.length, 6, 'filterBanLeTable_');
}

function getPriceByGroup_(vt, group) {
  if (group === 'DL1') return Number(vt.GiaDL1) || Number(vt.GiaBanLe) || 0;
  if (group === 'DL2') return Number(vt.GiaDL2) || Number(vt.GiaBanLe) || 0;
  return Number(vt.GiaBanLe) || 0;
}

function openBanLeFormModal(maDon = '') {
  if (maDon) {
    const order = STATE.donBanLe.find((x) => x.MaDon === maDon);
    if (!order) return;
    const details = STATE.chiTietBanLe.filter((x) => x.MaDon === maDon);
    const isLocked = (order.TrangThai === 'DA_CHOT') || (STATE.user.vaiTro === 'KINH_DOANH' && Number(order.DaThanhToan || 0) > 0);
    BL_STATE.maDon = order.MaDon;
    BL_STATE.maKH = order.MaKH || '';
    BL_STATE.tenKH = order.TenKH || 'Khách lẻ';
    BL_STATE.sdt = order.SDT || '';
    BL_STATE.nhomGia = order.NhomGiaApDung || 'LE';
    BL_STATE.ngayBan = String(order.NgayBan).substring(0, 10) || todayStr();
    BL_STATE.loaiCK = order.LoaiChietKhau || 'PHAN_TRAM';
    BL_STATE.giaTriCK = Number(order.GiaTriChietKhau || 0) > 0 ? (BL_STATE.loaiCK === 'TIEN' ? fmtMoneyInputVal(order.GiaTriChietKhau) : String(order.GiaTriChietKhau)) : '';
    BL_STATE.layVAT = order.LayHoaDonVAT === true || String(order.LayHoaDonVAT).toUpperCase() === 'TRUE';
    BL_STATE.mstKhach = order.MSTKhach || '';
    BL_STATE.soHoaDonVAT = order.SoHoaDonVAT || '';
    BL_STATE.thueSuatVAT = Number(order.ThueSuatVAT || STATE.cauHinh.ThueSuatGTGTMacDinh || 10);
    BL_STATE.daThanhToan = Number(order.DaThanhToan || 0);
    BL_STATE.hinhThucTT = 'TIEN_MAT';
    BL_STATE.ghiChu = order.GhiChu || '';
    BL_STATE.isLockedForEdit = isLocked;
    BL_STATE.items = details.map((d) => {
      const vt = STATE.vatTu.find((v) => v.MaVT === d.MaVT);
      let sArr = [];
      try { sArr = JSON.parse(d.DanhSachSerialJSON || '[]'); } catch (e) {}
      return {
        MaVT: d.MaVT,
        TenVT: d.TenVT,
        DonViTinh: d.DonViTinh,
        ChoPhepSoLe: vt ? (vt.ChoPhepSoLe === true || String(vt.ChoPhepSoLe).toUpperCase() === 'TRUE') : false,
        CoSerial: vt ? (vt.CoSerial === true || String(vt.CoSerial).toUpperCase() === 'TRUE') : false,
        SoLuong: Number(d.SoLuong || 1),
        DonGia: Number(d.DonGia || 0),
        LaCongLapDat: d.LaCongLapDat === true || String(d.LaCongLapDat).toUpperCase() === 'TRUE',
        SerialsText: sArr.join(', ')
      };
    });
  } else {
    BL_STATE.maDon = '';
    BL_STATE.maKH = '';
    BL_STATE.tenKH = 'Khách lẻ';
    BL_STATE.sdt = '';
    BL_STATE.nhomGia = 'LE';
    BL_STATE.ngayBan = todayStr();
    BL_STATE.items = [];
    BL_STATE.loaiCK = 'PHAN_TRAM';
    BL_STATE.giaTriCK = '';
    BL_STATE.layVAT = false;
    BL_STATE.mstKhach = '';
    BL_STATE.soHoaDonVAT = '';
    BL_STATE.thueSuatVAT = Number(STATE.cauHinh.ThueSuatGTGTMacDinh || 10);
    BL_STATE.daThanhToan = 0;
    BL_STATE.hinhThucTT = 'TIEN_MAT';
    BL_STATE.ghiChu = '';
    BL_STATE.isLockedForEdit = false;
  }

  renderBanLeModalContent_();
}

function renderBanLeModalContent_() {
  const locked = BL_STATE.isLockedForEdit;
  const khOptions = `<option value="">-- Khách lẻ vãng lai --</option>` + STATE.khachHang.map((k) =>
    `<option value="${escHtml(k.MaKH)}" ${BL_STATE.maKH === k.MaKH ? 'selected' : ''}>${escHtml(k.TenKH)} (${escHtml(k.SDT || 'Chưa SĐT')}) [${escHtml(k.NhomGia)}]</option>`
  ).join('');

  const vtOptions = `<option value="">-- Chọn vật tư (hiện tồn Khả dụng) --</option>` + STATE.vatTu
    .filter((v) => v.TrangThai !== 'NGUNG_BAN')
    .map((v) => `<option value="${escHtml(v.MaVT)}">${escHtml(v.TenVT)} — Khả dụng: ${fmtNum(v.TonKhaDung)} ${escHtml(v.DonViTinh)}</option>`)
    .join('');

  const body = `
    <div class="space-y-3">
      ${locked ? `<div class="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">Đơn đã chốt hoặc đã tạm ứng — đang ở chế độ chỉ xem.</div>` : ''}

      <div class="grid sm:grid-cols-2 gap-2.5">
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Ngày bán</label>
          <input type="date" id="bl-ngay" value="${escHtml(BL_STATE.ngayBan)}" ${locked ? 'disabled' : ''}
            onchange="BL_STATE.ngayBan=this.value" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs" />
        </div>
        <div>
          <div class="flex items-center justify-between mb-1">
            <label class="text-[11px] font-semibold text-slate-600">Khách hàng &amp; Nhóm giá</label>
            ${!locked ? `<button type="button" onclick="openQuickAddCustomerModal()" class="text-[11px] font-bold text-sky-600 hover:underline">+ Tạo nhanh khách mới</button>` : ''}
          </div>
          <select id="bl-kh" ${locked ? 'disabled' : ''} onchange="onSelectBlCustomer_(this.value)"
            class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs">${khOptions}</select>
        </div>
      </div>

      ${!locked ? `
      <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
        <label class="block text-[11px] font-semibold text-slate-600">Thêm thiết bị / phụ kiện vào giỏ</label>
        <div class="flex flex-wrap sm:flex-nowrap gap-2">
          <select id="bl-pick-vt" class="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white">${vtOptions}</select>
          <button type="button" onclick="addBlItemFromSelect_()" class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0">+ Thêm VT</button>
          <button type="button" onclick="addBlLaborRow_()" class="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold shrink-0">+ Công cài đặt/sửa vặt</button>
        </div>
      </div>` : ''}

      <!-- GIO HANG GRID-COLS-12 (THU HEP SL, MO RONG DON GIA) -->
      <div class="space-y-2" id="bl-cart-list"></div>

      <!-- CHIET KHAU: 1 LABEL + 1 NUT + LIVE PREVIEW -->
      <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span id="bl-ck-label" class="text-xs font-bold text-slate-700">
            ${BL_STATE.loaiCK === 'PHAN_TRAM' ? 'Đang chọn %' : 'Đang chọn tiền'}
          </span>
          ${!locked ? `
          <button type="button" id="bl-ck-toggle-btn" onclick="toggleBlDiscountMode_()"
            class="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-semibold text-sky-700">
            ${BL_STATE.loaiCK === 'PHAN_TRAM' ? 'Chuyển sang tiền' : 'Chuyển sang %'}
          </button>` : ''}
        </div>
        <div class="grid sm:grid-cols-2 gap-2 items-end">
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-1">Giá trị chiết khấu</label>
            <input type="text" inputmode="numeric" id="bl-ck-input" value="${escHtml(BL_STATE.giaTriCK)}" ${locked ? 'disabled' : ''}
              placeholder="${BL_STATE.loaiCK === 'PHAN_TRAM' ? 'Ví dụ: 5 (tương đương 5%)' : 'Ví dụ: 200.000'}"
              oninput="onBlDiscountInput_(this)" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white" />
          </div>
          <div id="bl-ck-preview" class="text-xs text-right font-semibold text-amber-700 pb-1.5">Giảm: 0đ</div>
        </div>
      </div>

      <!-- HOA DON VAT 10% -->
      <div class="p-3 rounded-xl bg-sky-50/60 border border-sky-200 space-y-2">
        <label class="inline-flex items-center gap-2 text-xs font-bold text-sky-900 cursor-pointer">
          <input type="checkbox" id="bl-vat-chk" ${BL_STATE.layVAT ? 'checked' : ''} ${locked ? 'disabled' : ''}
            onchange="BL_STATE.layVAT=this.checked; document.getElementById('bl-vat-fields').classList.toggle('hidden', !this.checked); recalcBlTotals_();" class="rounded text-sky-600" />
          Khách lấy hóa đơn VAT (${BL_STATE.thueSuatVAT}%)
        </label>
        <div id="bl-vat-fields" class="${BL_STATE.layVAT ? '' : 'hidden'} grid sm:grid-cols-2 gap-2">
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-1">Mã số thuế khách hàng</label>
            <input type="text" value="${escHtml(BL_STATE.mstKhach)}" ${locked ? 'disabled' : ''} oninput="BL_STATE.mstKhach=this.value"
              placeholder="Ví dụ: 0312345678" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-slate-600 mb-1">Số hóa đơn VAT</label>
            <input type="text" value="${escHtml(BL_STATE.soHoaDonVAT)}" ${locked ? 'disabled' : ''} oninput="BL_STATE.soHoaDonVAT=this.value"
              placeholder="Ví dụ: 0000125" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white" />
          </div>
        </div>
      </div>

      <!-- THANH TOAN & TONG KET -->
      <div class="grid sm:grid-cols-2 gap-2.5">
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Tiền khách trả ngay / Tạm ứng (đ)</label>
          <input type="text" inputmode="numeric" id="bl-datt" value="${fmtMoneyInputVal(BL_STATE.daThanhToan)}" ${locked ? 'disabled' : ''}
            placeholder="Ví dụ: 1.500.000 (bỏ trống nếu nợ hết)"
            oninput="handleMoneyInputLive(this); BL_STATE.daThanhToan=parseMoneyInput(this.value); recalcBlTotals_();"
            class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-emerald-700" />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Hình thức thanh toán</label>
          <select ${locked ? 'disabled' : ''} onchange="BL_STATE.hinhThucTT=this.value" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs">
            <option value="TIEN_MAT" ${BL_STATE.hinhThucTT === 'TIEN_MAT' ? 'selected' : ''}>Tiền mặt</option>
            <option value="CHUYEN_KHOAN_VIETQR" ${BL_STATE.hinhThucTT === 'CHUYEN_KHOAN_VIETQR' ? 'selected' : ''}>Chuyển khoản VietQR</option>
          </select>
        </div>
      </div>

      <div>
        <label class="block text-[11px] font-semibold text-slate-600 mb-1">Ghi chú đơn hàng</label>
        <input type="text" value="${escHtml(BL_STATE.ghiChu)}" ${locked ? 'disabled' : ''} oninput="BL_STATE.ghiChu=this.value"
          placeholder="Ví dụ: Giao hàng buổi chiều, kèm 2 remote" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs" />
      </div>

      <div id="bl-summary-box" class="p-3 rounded-xl bg-slate-900 text-white text-xs space-y-1"></div>
    </div>`;

  const footer = `
    <button type="button" onclick="previewCurrentBlDraftBill()" class="px-3 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold flex items-center gap-1 mr-auto">
      <i data-lucide="file-text" class="w-4 h-4"></i> Xem Bill / Gửi Zalo
    </button>
    ${!locked ? `
      <button type="button" onclick="submitBanLeOrder('LUU_TAM')" class="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold">Lưu tạm</button>
      <button type="button" onclick="submitBanLeOrder('DA_CHOT')" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">Chốt đơn</button>
    ` : `<button type="button" onclick="closeModal()" class="px-4 py-2 rounded-lg bg-slate-800 text-white text-xs font-semibold">Đóng</button>`}
  `;

  openModal(BL_STATE.maDon ? `Đơn bán lẻ: ${BL_STATE.maDon}` : 'Tạo đơn bán lẻ mới', body, footer, true);
  renderBlCart_();
  recalcBlTotals_();
}

function onSelectBlCustomer_(maKH) {
  const kh = STATE.khachHang.find((k) => k.MaKH === maKH);
  if (kh) {
    BL_STATE.maKH = kh.MaKH;
    BL_STATE.tenKH = kh.TenKH;
    BL_STATE.sdt = kh.SDT || '';
    BL_STATE.nhomGia = kh.NhomGia || 'LE';
  } else {
    BL_STATE.maKH = '';
    BL_STATE.tenKH = 'Khách lẻ';
    BL_STATE.sdt = '';
    BL_STATE.nhomGia = 'LE';
  }
  toast(`Đang áp dụng bảng giá: ${BL_STATE.nhomGia}`, 'info');
}

function addBlItemFromSelect_() {
  const maVT = document.getElementById('bl-pick-vt')?.value;
  if (!maVT) return toast('Vui lòng chọn vật tư.', 'error');
  const vt = STATE.vatTu.find((v) => v.MaVT === maVT);
  if (!vt) return;
  BL_STATE.items.push({
    MaVT: vt.MaVT,
    TenVT: vt.TenVT,
    DonViTinh: vt.DonViTinh,
    ChoPhepSoLe: vt.ChoPhepSoLe === true || String(vt.ChoPhepSoLe).toUpperCase() === 'TRUE',
    CoSerial: vt.CoSerial === true || String(vt.CoSerial).toUpperCase() === 'TRUE',
    SoLuong: 1,
    DonGia: getPriceByGroup_(vt, BL_STATE.nhomGia),
    LaCongLapDat: false,
    SerialsText: ''
  });
  document.getElementById('bl-pick-vt').value = '';
  renderBlCart_();
  recalcBlTotals_();
}

function addBlLaborRow_() {
  BL_STATE.items.push({
    MaVT: 'CONG_LAP',
    TenVT: 'Công cài đặt / sửa vặt',
    DonViTinh: 'Lần',
    ChoPhepSoLe: false,
    CoSerial: false,
    SoLuong: 1,
    DonGia: 200000,
    LaCongLapDat: true,
    SerialsText: ''
  });
  renderBlCart_();
  recalcBlTotals_();
}

function renderBlCart_() {
  const box = document.getElementById('bl-cart-list');
  if (!box) return;
  const locked = BL_STATE.isLockedForEdit;
  if (BL_STATE.items.length === 0) {
    box.innerHTML = `<div class="p-4 text-center text-xs text-slate-400 border border-dashed border-slate-300 rounded-xl">Giỏ hàng trống — chọn vật tư hoặc thêm công cài đặt phía trên.</div>`;
    return;
  }

  box.innerHTML = BL_STATE.items.map((it, idx) => `
    <div class="p-2.5 rounded-xl border ${it.LaCongLapDat ? 'bg-indigo-50/40 border-indigo-200' : 'bg-white border-slate-200'} space-y-2">
      <!-- grid-cols-12: thu hep SL (3 col), mo rong Don gia (5 col), thanh tien + xoa (4 col) -->
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0 flex-1">
          ${it.LaCongLapDat && !locked
            ? `<input type="text" value="${escHtml(it.TenVT)}" oninput="BL_STATE.items[${idx}].TenVT=this.value" placeholder="Ví dụ: Công căn chỉnh motor" class="w-full px-2 py-1 rounded border border-indigo-300 text-xs font-semibold bg-white" />`
            : `<div class="text-xs font-bold text-slate-800">${escHtml(it.TenVT)}</div>`}
          <div class="text-[10px] text-slate-400">${escHtml(it.LaCongLapDat ? 'Hạng mục công dịch vụ' : it.MaVT + ' · ' + it.DonViTinh)}</div>
        </div>
        ${!locked ? `<button type="button" onclick="BL_STATE.items.splice(${idx},1); renderBlCart_(); recalcBlTotals_();" class="p-1 text-red-500 hover:bg-red-50 rounded"><i data-lucide="trash-2" class="w-4 h-4"></i></button>` : ''}
      </div>

      <div class="grid grid-cols-12 gap-2 items-end">
        <div class="col-span-3">
          <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">SL</label>
          <input type="number" step="${it.ChoPhepSoLe ? '0.01' : '1'}" min="0.01" value="${it.SoLuong}" ${locked ? 'disabled' : ''}
            oninput="BL_STATE.items[${idx}].SoLuong=Number(this.value)||0; recalcBlTotals_();"
            class="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs text-center font-semibold" />
        </div>
        <div class="col-span-5">
          <label class="block text-[10px] font-semibold text-slate-500 mb-0.5">Đơn giá (đ)</label>
          <input type="text" inputmode="numeric" value="${fmtMoneyInputVal(it.DonGia)}" ${locked ? 'disabled' : ''}
            placeholder="Ví dụ: 1.250.000"
            oninput="handleMoneyInputLive(this); BL_STATE.items[${idx}].DonGia=parseMoneyInput(this.value); recalcBlTotals_();"
            class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-right" />
        </div>
        <div class="col-span-4 text-right pb-1.5">
          <div class="text-[10px] text-slate-400">Thành tiền</div>
          <div id="bl-line-total-${idx}" class="text-xs font-bold text-slate-900">${fmtMoney(it.SoLuong * it.DonGia)}</div>
        </div>
      </div>

      ${it.CoSerial ? `
      <div class="flex items-center gap-1.5 pt-1 border-t border-slate-100">
        <input type="text" id="bl-sn-${idx}" value="${escHtml(it.SerialsText)}" ${locked ? 'disabled' : ''}
          placeholder="Nhập Serial cách nhau dấu phẩy (VD: SN001, SN002)"
          oninput="BL_STATE.items[${idx}].SerialsText=this.value"
          class="flex-1 px-2 py-1 rounded border border-slate-300 text-[11px]" />
        ${!locked ? `<button type="button" onclick="scanSerialIntoBlItem_(${idx})" class="px-2 py-1 rounded bg-slate-800 text-white text-[11px] flex items-center gap-1 shrink-0"><i data-lucide="scan-line" class="w-3.5 h-3.5"></i> Quét</button>` : ''}
      </div>` : ''}
    </div>`).join('');
  if (window.lucide) lucide.createIcons();
}

function scanSerialIntoBlItem_(idx) {
  startQrScanner((code) => {
    const cur = BL_STATE.items[idx].SerialsText ? BL_STATE.items[idx].SerialsText + ', ' : '';
    BL_STATE.items[idx].SerialsText = cur + code;
    const inp = document.getElementById('bl-sn-' + idx);
    if (inp) inp.value = BL_STATE.items[idx].SerialsText;
    toast('Đã thêm Serial: ' + code, 'success');
  });
}

function toggleBlDiscountMode_() {
  BL_STATE.loaiCK = BL_STATE.loaiCK === 'PHAN_TRAM' ? 'TIEN' : 'PHAN_TRAM';
  BL_STATE.giaTriCK = ''; // Reset o nhap khi chuyen che do
  const lbl = document.getElementById('bl-ck-label');
  const btn = document.getElementById('bl-ck-toggle-btn');
  const inp = document.getElementById('bl-ck-input');
  if (lbl) lbl.textContent = BL_STATE.loaiCK === 'PHAN_TRAM' ? 'Đang chọn %' : 'Đang chọn tiền';
  if (btn) btn.textContent = BL_STATE.loaiCK === 'PHAN_TRAM' ? 'Chuyển sang tiền' : 'Chuyển sang %';
  if (inp) {
    inp.value = '';
    inp.placeholder = BL_STATE.loaiCK === 'PHAN_TRAM' ? 'Ví dụ: 5 (tương đương 5%)' : 'Ví dụ: 200.000';
  }
  recalcBlTotals_();
}

function onBlDiscountInput_(el) {
  if (BL_STATE.loaiCK === 'TIEN') {
    handleMoneyInputLive(el);
    BL_STATE.giaTriCK = el.value;
  } else {
    el.value = el.value.replace(/[^\d.]/g, '');
    BL_STATE.giaTriCK = el.value;
  }
  recalcBlTotals_();
}

function computeBlTotals_() {
  let tienHang = 0;
  let tienCong = 0;
  BL_STATE.items.forEach((it, idx) => {
    const tt = Math.round((Number(it.SoLuong) || 0) * (Number(it.DonGia) || 0));
    const el = document.getElementById('bl-line-total-' + idx);
    if (el) el.textContent = fmtMoney(tt);
    if (it.LaCongLapDat) tienCong += tt;
    else tienHang += tt;
  });

  const valCK = BL_STATE.loaiCK === 'TIEN' ? parseMoneyInput(BL_STATE.giaTriCK) : (Number(BL_STATE.giaTriCK) || 0);
  let tienCK = BL_STATE.loaiCK === 'PHAN_TRAM' ? Math.round(tienHang * valCK / 100) : Math.round(valCK);
  if (tienCK > tienHang) tienCK = tienHang;

  const truocThue = Math.max(0, tienHang - tienCK + tienCong);
  const tienVAT = BL_STATE.layVAT ? Math.round(truocThue * BL_STATE.thueSuatVAT / 100) : 0;
  const tongTT = truocThue + tienVAT;
  const conNo = Math.max(0, tongTT - (Number(BL_STATE.daThanhToan) || 0));
  return { tienHang, tienCong, valCK, tienCK, truocThue, tienVAT, tongTT, conNo };
}

function recalcBlTotals_() {
  const t = computeBlTotals_();
  const prev = document.getElementById('bl-ck-preview');
  if (prev) prev.textContent = `Giảm: ${fmtMoney(t.tienCK)}`;

  const box = document.getElementById('bl-summary-box');
  if (!box) return;
  box.innerHTML = `
    <div class="flex justify-between"><span>Tiền hàng:</span><span>${fmtMoney(t.tienHang)}</span></div>
    ${t.tienCong > 0 ? `<div class="flex justify-between"><span>Công cài đặt / sửa vặt:</span><span>${fmtMoney(t.tienCong)}</span></div>` : ''}
    ${t.tienCK > 0 ? `<div class="flex justify-between text-amber-300"><span>Chiết khấu:</span><span>-${fmtMoney(t.tienCK)}</span></div>` : ''}
    ${BL_STATE.layVAT ? `<div class="flex justify-between text-sky-300"><span>Thuế GTGT (${BL_STATE.thueSuatVAT}%):</span><span>${fmtMoney(t.tienVAT)}</span></div>` : ''}
    <div class="flex justify-between text-sm font-extrabold border-t border-slate-700 pt-1.5 mt-1"><span>TỔNG THANH TOÁN:</span><span class="text-sky-300">${fmtMoney(t.tongTT)}</span></div>
    <div class="flex justify-between text-[11px] text-slate-300"><span>Đã thanh toán / Tạm ứng:</span><span>${fmtMoney(BL_STATE.daThanhToan)}</span></div>
    <div class="flex justify-between text-[11px] ${t.conNo > 0 ? 'text-rose-300 font-bold' : 'text-emerald-300'}"><span>Còn nợ:</span><span>${fmtMoney(t.conNo)}</span></div>
  `;
}

async function submitBanLeOrder(targetStatus) {
  if (BL_STATE.items.length === 0) return toast('Giỏ hàng chưa có sản phẩm nào.', 'error');
  const t = computeBlTotals_();
  const payload = {
    MaDon: BL_STATE.maDon,
    NgayBan: BL_STATE.ngayBan,
    MaKH: BL_STATE.maKH,
    TenKH: BL_STATE.tenKH,
    SDT: BL_STATE.sdt,
    NhomGiaApDung: BL_STATE.nhomGia,
    TrangThai: targetStatus,
    LoaiChietKhau: BL_STATE.loaiCK,
    GiaTriChietKhau: t.valCK,
    TienCongLapDat: 0,
    LayHoaDonVAT: BL_STATE.layVAT,
    MSTKhach: BL_STATE.mstKhach,
    SoHoaDonVAT: BL_STATE.soHoaDonVAT,
    ThueSuatVAT: BL_STATE.thueSuatVAT,
    DaThanhToan: BL_STATE.daThanhToan,
    HinhThucTT: BL_STATE.hinhThucTT,
    GhiChu: BL_STATE.ghiChu,
    items: BL_STATE.items.map((it) => ({
      MaVT: it.MaVT,
      TenVT: it.TenVT,
      SoLuong: it.SoLuong,
      DonGia: it.DonGia,
      LaCongLapDat: it.LaCongLapDat,
      Serials: String(it.SerialsText || '').split(',').map((s) => s.trim()).filter(Boolean)
    }))
  };

  showLoader(targetStatus === 'DA_CHOT' ? 'Đang chốt đơn & trừ kho...' : 'Đang lưu tạm...');
  try {
    const res = await apiCall('saveDonBanLe', payload, { isWrite: true });
    toast(`${targetStatus === 'DA_CHOT' ? 'Đã chốt đơn' : 'Đã lưu tạm'}: ${res.MaDon}`, 'success');
    closeModal();
    renderTabBanLe();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    hideLoader();
  }
}

function previewCurrentBlDraftBill() {
  const t = computeBlTotals_();
  const html = buildBillHtml_({
    maDon: BL_STATE.maDon || 'NHÁP',
    ngay: BL_STATE.ngayBan,
    tenKH: BL_STATE.tenKH,
    sdt: BL_STATE.sdt,
    items: BL_STATE.items.map((it) => ({ ten: it.TenVT, sl: it.SoLuong, dvt: it.DonViTinh, gia: it.DonGia, tt: Math.round(it.SoLuong * it.DonGia) })),
    tienHang: t.tienHang,
    tienCong: t.tienCong,
    tienCK: t.tienCK,
    layVAT: BL_STATE.layVAT,
    thueSuat: BL_STATE.thueSuatVAT,
    tienVAT: t.tienVAT,
    tongTT: t.tongTT,
    daTT: BL_STATE.daThanhToan,
    conNo: t.conNo
  });
  openBillModal(html, `Bill_${BL_STATE.maDon || 'Nhap'}.png`);
}

function previewSavedBanLeBill(maDon) {
  const d = STATE.donBanLe.find((x) => x.MaDon === maDon);
  if (!d) return;
  const cts = STATE.chiTietBanLe.filter((x) => x.MaDon === maDon);
  const html = buildBillHtml_({
    maDon: d.MaDon,
    ngay: String(d.NgayBan).substring(0, 10),
    tenKH: d.TenKH,
    sdt: d.SDT,
    items: cts.map((c) => ({ ten: c.TenVT, sl: c.SoLuong, dvt: c.DonViTinh, gia: c.DonGia, tt: c.ThanhTien })),
    tienHang: Number(d.TongTienHang || 0),
    tienCong: Number(d.TienCongLapDat || 0),
    tienCK: Number(d.TienChietKhau || 0),
    layVAT: d.LayHoaDonVAT === true || String(d.LayHoaDonVAT).toUpperCase() === 'TRUE',
    thueSuat: Number(d.ThueSuatVAT || 10),
    tienVAT: Number(d.TienThueVAT || 0),
    tongTT: Number(d.TongThanhToan || 0),
    daTT: Number(d.DaThanhToan || 0),
    conNo: Number(d.ConNo || 0)
  });
  openBillModal(html, `Bill_${d.MaDon}.png`);
}

function buildBillHtml_(info) {
  const qrUrl = info.conNo > 0 ? buildVietQrUrl(info.conNo, `TT ${info.maDon}`) : '';
  return `
    <div class="space-y-3">
      <div class="text-center border-b border-dashed border-slate-300 pb-2">
        <div class="font-extrabold text-sm uppercase">${escHtml(STATE.cauHinh.TenCongTy || 'CỬA & CỔNG TỰ ĐỘNG')}</div>
        <div class="text-[11px] text-slate-600">${escHtml(STATE.cauHinh.DiaChiCongTy || '')}</div>
        <div class="text-[11px] text-slate-600">Hotline: ${escHtml(STATE.cauHinh.SDTCongTy || '')}</div>
        <div class="font-bold text-xs mt-1.5 text-slate-900">PHIẾU BÁN HÀNG · ${escHtml(info.maDon)}</div>
        <div class="text-[10px] text-slate-500">Ngày: ${escHtml(info.ngay)}</div>
      </div>
      <div class="text-[11px]">
        <div><strong>Khách hàng:</strong> ${escHtml(info.tenKH)}</div>
        ${info.sdt ? `<div><strong>SĐT:</strong> ${escHtml(info.sdt)}</div>` : ''}
      </div>
      <table class="w-full text-[11px] border-t border-b border-slate-300">
        <thead><tr class="text-left text-slate-600 border-b border-slate-200"><th class="py-1">Hàng hóa</th><th class="py-1 text-center">SL</th><th class="py-1 text-right">Thành tiền</th></tr></thead>
        <tbody class="divide-y divide-slate-100">
          ${info.items.map((it) => `<tr><td class="py-1 pr-1">${escHtml(it.ten)}<div class="text-[10px] text-slate-400">${fmtMoney(it.gia)}/${escHtml(it.dvt)}</div></td><td class="py-1 text-center">${fmtNum(it.sl)}</td><td class="py-1 text-right font-semibold">${fmtMoney(it.tt)}</td></tr>`).join('')}
        </tbody>
      </table>
      <div class="space-y-0.5 text-[11px]">
        <div class="flex justify-between"><span>Tiền hàng:</span><span>${fmtMoney(info.tienHang)}</span></div>
        ${info.tienCong > 0 ? `<div class="flex justify-between"><span>Công lắp đặt/sửa vặt:</span><span>${fmtMoney(info.tienCong)}</span></div>` : ''}
        ${info.tienCK > 0 ? `<div class="flex justify-between"><span>Chiết khấu:</span><span>-${fmtMoney(info.tienCK)}</span></div>` : ''}
        ${info.layVAT ? `<div class="flex justify-between"><span>VAT (${info.thueSuat}%):</span><span>${fmtMoney(info.tienVAT)}</span></div>` : ''}
        <div class="flex justify-between font-extrabold text-xs border-t border-slate-300 pt-1"><span>TỔNG CỘNG:</span><span>${fmtMoney(info.tongTT)}</span></div>
        <div class="flex justify-between"><span>Đã thanh toán:</span><span>${fmtMoney(info.daTT)}</span></div>
        ${info.conNo > 0 ? `<div class="flex justify-between font-bold text-red-600"><span>CÒN PHẢI THANH TOÁN:</span><span>${fmtMoney(info.conNo)}</span></div>` : ''}
      </div>
      ${qrUrl ? `<div class="text-center pt-2 border-t border-dashed border-slate-300"><div class="text-[10px] font-semibold text-slate-600 mb-1">Quét mã VietQR để thanh toán</div><img crossorigin="anonymous" src="${qrUrl}" class="w-44 mx-auto rounded-lg border border-slate-200" /></div>` : ''}
      <div class="text-center text-[10px] text-slate-400 pt-1">Cảm ơn Quý khách đã tin tưởng ủng hộ!</div>
    </div>`;
}

// ============================================================================
// TAO NHANH KHACH HANG MOI (DUNG CHUNG CHO BAN LE & CONG TRINH)
// ============================================================================

function openQuickAddCustomerModal(onDoneCallback) {
  const prevTitle = document.getElementById('modal-title').textContent;
  const sub = document.createElement('div');
  sub.id = 'quick-kh-overlay';
  sub.className = 'fixed inset-0 z-[70] bg-slate-900/60 flex items-center justify-center p-4';
  sub.innerHTML = `
    <div class="bg-white w-full max-w-sm rounded-2xl shadow-2xl p-4 space-y-3">
      <div class="flex items-center justify-between border-b pb-2">
        <h4 class="text-sm font-bold text-slate-900">Tạo nhanh khách hàng mới</h4>
        <button type="button" onclick="document.getElementById('quick-kh-overlay').remove()" class="text-slate-500">✕</button>
      </div>
      <div>
        <label class="block text-[11px] font-semibold text-slate-600 mb-1">Tên khách hàng *</label>
        <input id="qkh-ten" placeholder="Ví dụ: Anh Hùng - Villa Thảo Điền" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs" />
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Số điện thoại</label>
          <input id="qkh-sdt" type="tel" placeholder="Ví dụ: 0909123456" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs" />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Nhóm giá *</label>
          <select id="qkh-nhom" class="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs">
            <option value="LE">Khách lẻ (LE)</option>
            <option value="DL1">Đại lý 1 (DL1)</option>
            <option value="DL2">Đại lý 2 (DL2)</option>
          </select>
        </div>
      </div>
      <div>
        <label class="block text-[11px] font-semibold text-slate-600 mb-1">Địa chỉ</label>
        <input id="qkh-dc" placeholder="Ví dụ: 120 Nguyễn Văn Linh, Q.7" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs" />
      </div>
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="document.getElementById('quick-kh-overlay').remove()" class="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold">Hủy</button>
        <button type="button" onclick="submitQuickCustomer_(${!!onDoneCallback})" class="px-4 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold">Lưu khách</button>
      </div>
    </div>`;
  window._quickKhCb = onDoneCallback || null;
  document.body.appendChild(sub);
}

async function submitQuickCustomer_(hasCb) {
  const ten = document.getElementById('qkh-ten').value.trim();
  if (!ten) return toast('Vui lòng nhập tên khách hàng.', 'error');
  showLoader('Đang lưu khách hàng...');
  try {
    const res = await apiCall('saveKhachHang', {
      TenKH: ten,
      SDT: document.getElementById('qkh-sdt').value.trim(),
      NhomGia: document.getElementById('qkh-nhom').value,
      DiaChi: document.getElementById('qkh-dc').value.trim()
    }, { isWrite: true });
    STATE.khachHang = res.list || [];
    document.getElementById('quick-kh-overlay')?.remove();
    toast('Đã thêm khách: ' + res.saved.TenKH, 'success');
    if (hasCb && typeof window._quickKhCb === 'function') {
      window._quickKhCb(res.saved);
    } else if (STATE.activeTab === 'BAN_LE') {
      BL_STATE.maKH = res.saved.MaKH;
      BL_STATE.tenKH = res.saved.TenKH;
      BL_STATE.sdt = res.saved.SDT || '';
      BL_STATE.nhomGia = res.saved.NhomGia || 'LE';
      renderBanLeModalContent_();
    }
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    hideLoader();
  }
}

function openQuickAddNccModal_() {
  document.getElementById('quick-ncc-overlay')?.remove();
  const sub = document.createElement('div');
  sub.id = 'quick-ncc-overlay';
  sub.className = 'fixed inset-0 z-[70] bg-slate-900/60 flex items-center justify-center p-4';
  sub.innerHTML = `
    <div class="bg-white w-full max-w-sm rounded-2xl shadow-2xl p-4 space-y-3">
      <div class="flex items-center justify-between border-b pb-2">
        <h4 class="text-sm font-bold text-slate-900">Tạo nhanh nhà cung cấp (NCC)</h4>
        <button type="button" onclick="document.getElementById('quick-ncc-overlay').remove()" class="text-slate-500">✕</button>
      </div>
      <div>
        <label class="block text-[11px] font-semibold text-slate-600 mb-1">Tên nhà cung cấp *</label>
        <input id="qncc-ten" placeholder="Ví dụ: Công ty Motor Cổng ABC" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs" />
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Số điện thoại</label>
          <input id="qncc-sdt" type="tel" placeholder="Ví dụ: 0909111222" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs" />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Mã số thuế</label>
          <input id="qncc-mst" placeholder="Ví dụ: 0312345678" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs" />
        </div>
      </div>
      <div>
        <label class="block text-[11px] font-semibold text-slate-600 mb-1">Địa chỉ</label>
        <input id="qncc-dc" placeholder="Ví dụ: 15 Nguyễn Văn Linh, Q.7" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs" />
      </div>
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" onclick="document.getElementById('quick-ncc-overlay').remove()" class="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold">Hủy</button>
        <button type="button" onclick="submitQuickNcc_()" class="px-4 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold">Lưu NCC</button>
      </div>
    </div>`;
  document.body.appendChild(sub);
  setTimeout(() => document.getElementById('qncc-ten')?.focus(), 50);
}

async function submitQuickNcc_() {
  const ten = document.getElementById('qncc-ten').value.trim();
  if (!ten) return toast('Vui lòng nhập tên nhà cung cấp.', 'error');
  const prevIds = new Set((STATE.doiTac || []).map((d) => d.MaDT));
  showLoader('Đang lưu nhà cung cấp...');
  try {
    const list = await apiCall('saveDoiTac', {
      TenDT: ten,
      LoaiDT: 'NCC',
      SDT: document.getElementById('qncc-sdt').value.trim(),
      MST: document.getElementById('qncc-mst').value.trim(),
      DiaChi: document.getElementById('qncc-dc').value.trim()
    }, { isWrite: true });

    if (Array.isArray(list)) STATE.doiTac = list;
    const created = (STATE.doiTac || []).find((d) => !prevIds.has(d.MaDT)) ||
      (STATE.doiTac || []).slice().reverse().find((d) => d.TenDT === ten && d.LoaiDT === 'NCC');

    document.getElementById('quick-ncc-overlay')?.remove();
    const sel = document.getElementById('pn-ncc');
    if (sel) {
      sel.innerHTML = `<option value="">-- Chọn nhà cung cấp --</option>` +
        (STATE.doiTac || []).filter((d) => d.LoaiDT === 'NCC').map((d) => `<option value="${escHtml(d.MaDT)}">${escHtml(d.TenDT)}</option>`).join('');
      if (created) sel.value = created.MaDT;
    }
    toast('Đã thêm NCC: ' + (created ? created.TenDT : ten), 'success');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    hideLoader();
  }
}

function openKhachHangListModal_() {
  const canEditKH = ['GIAM_DOC', 'KE_TOAN', 'KINH_DOANH'].includes(STATE.user.vaiTro);
  const canImportKH = ['GIAM_DOC', 'KE_TOAN'].includes(STATE.user.vaiTro);
  const body = `
    <div class="space-y-3 text-xs">
      <div class="flex flex-wrap items-center gap-2">
        <input id="kh-list-search" oninput="renderKhachHangListRows_()" placeholder="Tìm mã KH, tên, SĐT, địa chỉ..."
          class="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-slate-300 outline-none focus:ring-2 focus:ring-sky-500" />
        ${canImportKH ? `
          <button type="button" onclick="downloadKhachHangExcelTemplate_()" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-semibold shrink-0">Mẫu Excel</button>
          <label class="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer shrink-0">Import Excel<input type="file" accept=".xlsx,.xls" class="hidden" onchange="handleImportKhachHangExcel_(this, true)" /></label>
        ` : ''}
        ${canEditKH ? `<button type="button" onclick="openKhachHangFormModal_()" class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold shrink-0">+ Thêm KH</button>` : ''}
      </div>
      <div class="max-h-[60vh] overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100" id="kh-list-rows"></div>
    </div>`;
  openModal(`Danh sách khách hàng (${STATE.khachHang.length})`, body, `<button onclick="closeModal()" class="px-3 py-1.5 rounded-lg bg-slate-200 text-xs font-semibold">Đóng</button>`);
  renderKhachHangListRows_();
}

function renderKhachHangListRows_() {
  const box = document.getElementById('kh-list-rows');
  if (!box) return;
  const canEditKH = ['GIAM_DOC', 'KE_TOAN', 'KINH_DOANH'].includes(STATE.user.vaiTro);
  const kw = (document.getElementById('kh-list-search')?.value || '').toLowerCase().trim();
  const allList = (STATE.khachHang || []).slice().reverse().filter((k) =>
    !kw ||
    String(k.MaKH).toLowerCase().includes(kw) ||
    String(k.TenKH).toLowerCase().includes(kw) ||
    String(k.SDT).toLowerCase().includes(kw) ||
    String(k.DiaChi).toLowerCase().includes(kw)
  );
  if (!allList.length) {
    box.innerHTML = `<div class="py-8 text-center text-slate-400">Không tìm thấy khách hàng nào.</div>`;
    return;
  }
  const list = allList.slice(0, getViewLimit_('KHACH_HANG'));
  const nhomLabel = { LE: 'Khách lẻ', DL1: 'Đại lý 1', DL2: 'Đại lý 2' };
  const moreBtn = list.length < allList.length ? `
    <div class="p-2.5 text-center bg-slate-50">
      <button type="button" onclick="loadMoreView_('KHACH_HANG', renderKhachHangListRows_)" class="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700">
        Đang hiện ${list.length}/${allList.length} khách — Xem thêm ${Math.min(50, allList.length - list.length)}
      </button>
    </div>` : '';
  box.innerHTML = list.map((k) => {
    const no = Number(k.CongNoPhaiThu || 0);
    return `
      <div class="p-2.5 flex items-start justify-between gap-2 hover:bg-slate-50">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-bold text-slate-900">${escHtml(k.TenKH)}</span>
            <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">${escHtml(k.MaKH)}</span>
            <span class="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 text-[10px] font-semibold">${nhomLabel[k.NhomGia] || escHtml(k.NhomGia || 'LE')}</span>
          </div>
          <div class="text-[11px] text-slate-600 mt-0.5">
            SĐT: <b>${escHtml(k.SDT || '—')}</b>${k.MST ? ` • MST: ${escHtml(k.MST)}` : ''}${no > 0 ? ` • <span class="text-red-600 font-semibold">Nợ: ${fmtMoney(no)}</span>` : ''}
          </div>
          ${k.DiaChi ? `
            <div class="text-[11px] text-slate-400 flex items-center gap-2">
              <span class="truncate">${escHtml(k.DiaChi)}</span>
              <a href="${buildMapsUrl_(k.DiaChi)}" target="_blank" class="text-sky-600 font-semibold shrink-0 hover:underline">📍 Chỉ đường</a>
            </div>` : ''}
        </div>
        ${canEditKH ? `<button type="button" onclick="openKhachHangFormModal_('${escHtml(k.MaKH)}')" class="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 font-semibold text-[11px] shrink-0">Sửa</button>` : ''}
      </div>`;
  }).join('') + moreBtn;
}

function openKhachHangFormModal_(maKH = '') {
  document.getElementById('kh-form-overlay')?.remove();
  const k = maKH ? STATE.khachHang.find((x) => x.MaKH === maKH) : null;
  const html = `
    <div id="kh-form-overlay" class="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-3">
      <div class="bg-white rounded-2xl w-full max-w-md shadow-xl overflow-hidden text-xs">
        <div class="px-4 py-3 border-b font-bold text-slate-900 flex items-center justify-between">
          <span>${k ? `Sửa khách hàng: ${escHtml(k.MaKH)}` : 'Thêm khách hàng mới'}</span>
          <button type="button" onclick="document.getElementById('kh-form-overlay')?.remove()" class="text-slate-400 hover:text-slate-700 text-base font-bold">&times;</button>
        </div>
        <div class="p-4 space-y-2.5">
          <div>
            <label class="block text-[11px] font-semibold mb-1">Tên khách hàng *</label>
            <input id="khf-ten" value="${escHtml(k?.TenKH || '')}" placeholder="Nguyễn Văn A / Công ty..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[11px] font-semibold mb-1">Số điện thoại</label>
              <input id="khf-sdt" value="${escHtml(k?.SDT || '')}" placeholder="090..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label class="block text-[11px] font-semibold mb-1">Nhóm giá</label>
              <select id="khf-nhom" class="w-full px-2 py-1.5 rounded-lg border border-slate-300">
                <option value="LE" ${!k || k.NhomGia === 'LE' ? 'selected' : ''}>Khách lẻ (LE)</option>
                <option value="DL1" ${k?.NhomGia === 'DL1' ? 'selected' : ''}>Đại lý cấp 1 (DL1)</option>
                <option value="DL2" ${k?.NhomGia === 'DL2' ? 'selected' : ''}>Đại lý cấp 2 (DL2)</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block text-[11px] font-semibold mb-1">Mã số thuế (nếu xuất VAT)</label>
            <input id="khf-mst" value="${escHtml(k?.MST || '')}" placeholder="031..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold mb-1">Địa chỉ</label>
            <input id="khf-dc" value="${escHtml(k?.DiaChi || '')}" placeholder="Số nhà, đường, quận/huyện..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold mb-1">Ghi chú</label>
            <input id="khf-gc" value="${escHtml(k?.GhiChu || '')}" placeholder="Ghi chú thêm..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
          </div>
        </div>
        <div class="px-4 py-3 bg-slate-50 border-t flex justify-end gap-2">
          <button type="button" onclick="document.getElementById('kh-form-overlay')?.remove()" class="px-3 py-1.5 rounded-lg bg-slate-200 font-semibold">Hủy</button>
          <button type="button" onclick="submitKhachHangForm_('${escHtml(k?.MaKH || '')}')" class="px-4 py-1.5 rounded-lg bg-sky-600 text-white font-bold">Lưu khách hàng</button>
        </div>
      </div>
    </div>`;
  document.body.insertAdjacentHTML('beforeend', html);
}

async function submitKhachHangForm_(maKH = '') {
  const ten = document.getElementById('khf-ten').value.trim();
  if (!ten) return toast('Vui lòng nhập tên khách hàng.', 'error');
  showLoader('Đang lưu khách hàng...');
  try {
    const res = await apiCall('saveKhachHang', {
      MaKH: maKH,
      TenKH: ten,
      SDT: document.getElementById('khf-sdt').value.trim(),
      NhomGia: document.getElementById('khf-nhom').value,
      MST: document.getElementById('khf-mst').value.trim(),
      DiaChi: document.getElementById('khf-dc').value.trim(),
      GhiChu: document.getElementById('khf-gc').value.trim()
    }, { isWrite: true });
    STATE.khachHang = res.list || [];
    document.getElementById('kh-form-overlay')?.remove();
    toast((maKH ? 'Đã cập nhật: ' : 'Đã thêm khách: ') + res.saved.TenKH, 'success');
    renderKhachHangListRows_();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    hideLoader();
  }
}

// ============================================================================
// PHIEU DOI TRA
// ============================================================================

function openDoiTraModal() {
  const vtOpts = STATE.vatTu.map((v) => `<option value="${escHtml(v.MaVT)}">${escHtml(v.TenVT)}</option>`).join('');
  const body = `
    <div class="space-y-3 text-xs">
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Mã đơn / CT tham chiếu</label>
          <input id="dt-ref" placeholder="Ví dụ: BL0001" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Hình thức xử lý</label>
          <select id="dt-ht" class="w-full px-2 py-1.5 rounded-lg border border-slate-300">
            <option value="NHAP_LAI_KHO">Nhập lại kho (trả hàng tốt)</option>
            <option value="DOI_MOI">Đổi mới thiết bị lỗi</option>
            <option value="HOAN_TIEN">Trả hàng &amp; Hoàn tiền</option>
          </select>
        </div>
      </div>
      <div>
        <label class="block text-[11px] font-semibold text-slate-600 mb-1">Vật tư đổi trả</label>
        <select id="dt-vt" class="w-full px-2 py-1.5 rounded-lg border border-slate-300">${vtOpts}</select>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Số lượng</label>
          <input id="dt-sl" type="number" value="1" min="0.01" step="0.01" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slate-600 mb-1">Số tiền hoàn khách (đ)</label>
          <input id="dt-tien" type="text" inputmode="numeric" placeholder="Ví dụ: 500.000" oninput="handleMoneyInputLive(this)" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
        </div>
      </div>
      <div>
        <label class="block text-[11px] font-semibold text-slate-600 mb-1">Serial (nếu có)</label>
        <input id="dt-sn" placeholder="Ví dụ: SN2026001" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
      </div>
      <div>
        <label class="block text-[11px] font-semibold text-slate-600 mb-1">Lý do đổi trả</label>
        <input id="dt-lydo" placeholder="Ví dụ: Khách đổi sang motor công suất lớn hơn" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
      </div>
    </div>`;
  const footer = `
    <button onclick="closeModal()" class="px-3 py-1.5 rounded-lg bg-slate-200 text-xs font-semibold">Hủy</button>
    <button onclick="submitDoiTra_()" class="px-4 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold">Lưu phiếu đổi trả</button>`;
  openModal('Lập phiếu đổi trả thiết bị', body, footer);
}

async function submitDoiTra_() {
  showLoader('Đang xử lý đổi trả...');
  try {
    const res = await apiCall('savePhieuDoiTra', {
      LoaiThamChieu: 'BAN_LE',
      MaThamChieu: document.getElementById('dt-ref').value.trim(),
      MaVT: document.getElementById('dt-vt').value,
      SoLuong: Number(document.getElementById('dt-sl').value || 1),
      Serial: document.getElementById('dt-sn').value.trim(),
      HinhThucXuLy: document.getElementById('dt-ht').value,
      SoTienHoan: parseMoneyInput(document.getElementById('dt-tien').value),
      LyDo: document.getElementById('dt-lydo').value.trim()
    }, { isWrite: true });
    toast('Đã lập phiếu đổi trả ' + res.MaDTra, 'success');
    closeModal();
    renderTabBanLe();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    hideLoader();
  }
}

// ============================================================================
// APP.JS - PHAN 3: TAB KHO & NHAP / KIEM / DOI TAC
// ============================================================================

let KHO_SUBTAB = 'TON_KHO';
const PN_STATE = {
  items: [], // { isNewVT, MaVT, TenVT, NhomHang, LoaiVT, DonViTinh, ChoPhepSoLe, CoSerial, ThangBaoHanh, GiaBanLe, GiaDL1, GiaDL2, SoLuong, DonGiaChuaVAT, SerialsText }
  anhID: '',
  anhThumb: ''
};

const _LOADED_TABS = {};

const _VIEW_LIMITS = {};
function getViewLimit_(key) {
  return _VIEW_LIMITS[key] || 50;
}
function loadMoreView_(key, rerenderFn) {
  _VIEW_LIMITS[key] = getViewLimit_(key) + 50;
  if (typeof rerenderFn === 'function') rerenderFn();
}
function renderLoadMoreTr_(key, total, shown, colspan, fnName) {
  if (shown >= total) return '';
  const remain = total - shown;
  return `<tr><td colspan="${colspan}" class="p-3 text-center bg-slate-50/80">
    <button type="button" onclick="loadMoreView_('${key}', ${fnName})" class="px-4 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700 shadow-sm">
      Đang hiện ${shown}/${total} dòng — Xem thêm ${Math.min(50, remain)} dòng cũ hơn
    </button>
  </td></tr>`;
}

async function renderTabKho(subTab = KHO_SUBTAB) {
  KHO_SUBTAB = subTab;
  const container = document.getElementById('main-content');
  const hasCache = !!_LOADED_TABS.KHO;

  const drawKhoUI = (syncing) => {
    const tabs = [
      { id: 'TON_KHO', label: 'Tồn kho & Giá' },
      { id: 'NHAP_KHO', label: 'Lịch sử Nhập' },
      { id: 'KIEM_KE', label: 'Kiểm kê' },
      { id: 'DOI_TAC', label: 'NCC / Thợ phụ' }
    ];
    container.innerHTML = `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h2 class="text-base font-bold text-slate-900">Kho &amp; Nhập / Kiểm</h2>
            <span id="kho-sync-badge" class="text-[11px] text-sky-600 ${syncing ? '' : 'hidden'}">⟳ Đang đồng bộ...</span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button onclick="openVatTuModal()" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold">+ Thêm VT</button>
            <button onclick="openPhieuNhapModal()" class="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold">+ Nhập kho</button>
            <button onclick="openKiemKeModal()" class="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold">Kiểm kê</button>
          </div>
        </div>
        <div class="flex gap-1.5 overflow-x-auto no-scrollbar">
          ${tabs.map((t) => `<button onclick="renderTabKho('${t.id}')" class="px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ${KHO_SUBTAB === t.id ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}">${t.label}</button>`).join('')}
        </div>
        <div id="kho-sub-content"></div>
      </div>`;
    if (KHO_SUBTAB === 'TON_KHO') renderKhoTonView_();
    else if (KHO_SUBTAB === 'NHAP_KHO') renderKhoNhapView_();
    else if (KHO_SUBTAB === 'KIEM_KE') renderKhoKiemView_();
    else if (KHO_SUBTAB === 'DOI_TAC') renderKhoDoiTacView_();
    if (window.lucide) lucide.createIcons();
  };

  if (hasCache) {
    drawKhoUI(true);
  } else {
    container.innerHTML = `<div class="py-10 text-center text-slate-400 text-sm">Đang tải dữ liệu Kho...</div>`;
  }

  try {
    const [dm, kho] = await Promise.all([
      apiCall('getDanhMucKho', {}),
      apiCall('getKhoData', {})
    ]);
    STATE.vatTu = dm.vatTu || [];
    STATE.doiTac = dm.doiTac || [];
    STATE.phieuNhap = kho.phieuNhap || [];
    STATE.chiTietNhap = kho.chiTietNhap || [];
    STATE.kiemKe = kho.kiemKe || [];
    STATE.serials = kho.serials || [];
    _LOADED_TABS.KHO = true;

    if (STATE.activeTab === 'KHO') {
      if (hasCache && document.getElementById('kho-sub-content')) {
        if (KHO_SUBTAB === 'TON_KHO') renderKhoTonView_();
        else if (KHO_SUBTAB === 'NHAP_KHO') renderKhoNhapView_();
        else if (KHO_SUBTAB === 'KIEM_KE') renderKhoKiemView_();
        else if (KHO_SUBTAB === 'DOI_TAC') renderKhoDoiTacView_();
        document.getElementById('kho-sync-badge')?.classList.add('hidden');
      } else {
        drawKhoUI(false);
      }
    }
  } catch (err) {
    if (!hasCache) {
      container.innerHTML = `<div class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-xs">Lỗi: ${escHtml(err.message)}</div>`;
    } else {
      document.getElementById('kho-sync-badge')?.classList.add('hidden');
    }
  }
}

function renderKhoTonView_() {
  const box = document.getElementById('kho-sub-content');
  box.innerHTML = `
    <div class="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div class="p-3 border-b border-slate-100 flex flex-wrap gap-2">
        <input id="kho-search" oninput="filterKhoTon_()" placeholder="Tìm mã VT, tên thiết bị..." class="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs" />
        <select id="kho-group" onchange="filterKhoTon_()" class="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs">
          <option value="">Tất cả nhóm</option>
          <option value="CUA_TU_DONG">Cửa tự động</option>
          <option value="CONG_TU_DONG">Cổng tự động</option>
        </select>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-xs text-left">
          <thead class="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
            <tr>
              <th class="px-3 py-2.5 min-w-[180px]">Mã VT &amp; Tên vật tư</th>
              <th class="px-3 py-2.5 text-center">T.tế/Giữ/K.dụng</th>
              ${canSeeFinance() ? `<th class="px-3 py-2.5 text-right">Giá vốn BQ</th>` : ''}
              <th class="px-3 py-2.5 text-right">Giá Lẻ / ĐL1 / ĐL2</th>
              <th class="px-3 py-2.5 text-right">Sửa</th>
            </tr>
          </thead>
          <tbody id="kho-ton-body" class="divide-y divide-slate-100"></tbody>
        </table>
      </div>
    </div>`;
  filterKhoTon_();
}

function filterKhoTon_() {
  const kw = (document.getElementById('kho-search')?.value || '').toLowerCase().trim();
  const grp = document.getElementById('kho-group')?.value || '';
  const tbody = document.getElementById('kho-ton-body');
  if (!tbody) return;
  const colSpan = canSeeFinance() ? 5 : 4;
  const allRows = STATE.vatTu.filter((v) =>
    (!grp || v.NhomHang === grp) &&
    (!kw || String(v.MaVT).toLowerCase().includes(kw) || String(v.TenVT).toLowerCase().includes(kw))
  );
  if (!allRows.length) {
    tbody.innerHTML = `<tr><td colspan="${colSpan}" class="py-8 text-center text-slate-400">Chưa có vật tư nào.</td></tr>`;
    return;
  }
  const rows = allRows.slice(0, getViewLimit_('KHO_TON'));
  tbody.innerHTML = rows.map((v) => `
    <tr class="hover:bg-slate-50">
      <td class="px-3 py-2.5 cursor-pointer max-w-[180px] sm:max-w-md" onclick="openVatTuModal('${escHtml(v.MaVT)}')">
        <div class="font-bold text-slate-900 line-clamp-1 sm:line-clamp-none">${escHtml(v.TenVT)}</div>
        <div class="text-[10px] text-slate-400">${escHtml(v.MaVT)} · ${escHtml(v.DonViTinh)} · ${v.NhomHang === 'CONG_TU_DONG' ? 'Cổng TĐ' : 'Cửa TĐ'}</div>
      </td>
      <td class="px-3 py-2.5 text-center whitespace-nowrap">
        <span class="font-bold text-slate-800">${fmtNum(v.TonThucTe)}</span> /
        <span class="text-amber-600 font-semibold">${fmtNum(v.DaGiu)}</span> /
        <span class="${Number(v.TonKhaDung) <= Number(v.TonToiThieu || 0) ? 'text-red-600' : 'text-emerald-700'} font-extrabold">${fmtNum(v.TonKhaDung)}</span>
      </td>
      ${canSeeFinance() ? `<td class="px-3 py-2.5 text-right font-medium text-slate-600 whitespace-nowrap">${fmtMoney(v.GiaVonBQ)}</td>` : ''}
      <td class="px-3 py-2.5 text-right whitespace-nowrap text-[11px]">
        <div class="font-bold text-slate-900">${fmtMoney(v.GiaBanLe)}</div>
        <div class="text-slate-500">${fmtMoney(v.GiaDL1)} · ${fmtMoney(v.GiaDL2)}</div>
      </td>
      <td class="px-3 py-2.5 text-right whitespace-nowrap">
        <button onclick="openQuickPriceModal('${escHtml(v.MaVT)}')" class="px-2 py-1 rounded bg-sky-50 text-sky-700 hover:bg-sky-100 text-[11px] font-semibold">Giá 3 cấp</button>
      </td>
    </tr>`).join('') + renderLoadMoreTr_('KHO_TON', allRows.length, rows.length, colSpan, 'filterKhoTon_');
}

function openQuickPriceModal(maVT) {
  const v = STATE.vatTu.find((x) => x.MaVT === maVT);
  if (!v) return;
  const body = `
    <div class="space-y-2.5 text-xs">
      <div class="p-2 rounded-lg bg-slate-50 font-bold text-slate-800">${escHtml(v.TenVT)}</div>
      <div><label class="block text-[11px] font-semibold mb-1">Giá bán lẻ (đ)</label><input id="qp-le" type="text" inputmode="numeric" value="${fmtMoneyInputVal(v.GiaBanLe)}" placeholder="Ví dụ: 8.500.000" oninput="handleMoneyInputLive(this)" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>
      <div><label class="block text-[11px] font-semibold mb-1">Giá Đại lý 1 (đ)</label><input id="qp-dl1" type="text" inputmode="numeric" value="${fmtMoneyInputVal(v.GiaDL1)}" placeholder="Ví dụ: 7.200.000" oninput="handleMoneyInputLive(this)" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>
      <div><label class="block text-[11px] font-semibold mb-1">Giá Đại lý 2 (đ)</label><input id="qp-dl2" type="text" inputmode="numeric" value="${fmtMoneyInputVal(v.GiaDL2)}" placeholder="Ví dụ: 6.800.000" oninput="handleMoneyInputLive(this)" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>
    </div>`;
  const footer = `<button onclick="closeModal()" class="px-3 py-1.5 rounded-lg bg-slate-200 text-xs font-semibold">Hủy</button><button onclick="submitQuickPrice_('${escHtml(maVT)}')" class="px-4 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold">Lưu giá</button>`;
  openModal('Cập nhật nhanh giá 3 cấp', body, footer);
}

async function submitQuickPrice_(maVT) {
  showLoader('Đang lưu giá...');
  try {
    await apiCall('quickUpdateGiaVatTu', {
      MaVT: maVT,
      GiaBanLe: parseMoneyInput(document.getElementById('qp-le').value),
      GiaDL1: parseMoneyInput(document.getElementById('qp-dl1').value),
      GiaDL2: parseMoneyInput(document.getElementById('qp-dl2').value)
    }, { isWrite: true });
    toast('Đã cập nhật giá 3 cấp!', 'success');
    closeModal();
    renderTabKho('TON_KHO');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

let VT_IMG_STATE = { anhID: '', anhThumb: '' };

function openVatTuModal(maVT = '') {
  const v = maVT ? STATE.vatTu.find((x) => x.MaVT === maVT) : null;
  VT_IMG_STATE = {
    anhID: String(v?.AnhID || '').trim(),
    anhThumb: String(v?.AnhThumb || '').trim()
  };

  const imgPreviewHtml = VT_IMG_STATE.anhThumb
    ? `<div class="flex items-center gap-2"><a href="${escHtml(VT_IMG_STATE.anhThumb)}" target="_blank"><img src="${escHtml(VT_IMG_STATE.anhThumb)}" class="w-12 h-12 rounded-lg object-cover border" /></a><button type="button" onclick="clearVtImage_()" class="px-2 py-1 rounded bg-red-50 text-red-600 text-[11px] font-semibold border border-red-200">Xóa ảnh</button></div>`
    : `<span class="text-[11px] text-slate-500">Chưa có ảnh vật tư.</span>`;

  const body = `
    <div class="space-y-2.5 text-xs">
      <div class="grid sm:grid-cols-3 gap-2">
        <div><label class="block text-[11px] font-semibold mb-1">Mã VT (bỏ trống tự tạo)</label><input id="vt-ma" value="${escHtml(v?.MaVT || '')}" ${v ? 'disabled' : ''} placeholder="Ví dụ: VT001" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>
        <div class="sm:col-span-2"><label class="block text-[11px] font-semibold mb-1">Tên vật tư / thiết bị *</label><input id="vt-ten" value="${escHtml(v?.TenVT || '')}" placeholder="Ví dụ: Motor cổng âm sàn Roger R21" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div><label class="block text-[11px] font-semibold mb-1">Nhóm hàng</label><select id="vt-nhom" class="w-full px-2 py-1.5 rounded-lg border border-slate-300"><option value="CUA_TU_DONG" ${v?.NhomHang === 'CUA_TU_DONG' ? 'selected' : ''}>Cửa tự động</option><option value="CONG_TU_DONG" ${v?.NhomHang === 'CONG_TU_DONG' ? 'selected' : ''}>Cổng tự động</option></select></div>
        <div><label class="block text-[11px] font-semibold mb-1">Loại</label><select id="vt-loai" class="w-full px-2 py-1.5 rounded-lg border border-slate-300"><option value="THIET_BI" ${v?.LoaiVT === 'THIET_BI' ? 'selected' : ''}>Thiết bị</option><option value="PHU_KIEN" ${v?.LoaiVT === 'PHU_KIEN' ? 'selected' : ''}>Phụ kiện</option></select></div>
        <div><label class="block text-[11px] font-semibold mb-1">Đơn vị tính</label><input id="vt-dvt" value="${escHtml(v?.DonViTinh || 'Bộ')}" placeholder="Bộ / Cái / Mét" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>
        <div><label class="block text-[11px] font-semibold mb-1">Bảo hành (tháng)</label><input id="vt-bh" type="number" value="${v ? (v.ThangBaoHanh || 12) : 12}" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>
      </div>
      <div class="flex flex-wrap gap-4 py-1">
        <label class="inline-flex items-center gap-1.5 font-semibold"><input id="vt-sole" type="checkbox" ${v && (v.ChoPhepSoLe === true || String(v.ChoPhepSoLe).toUpperCase() === 'TRUE') ? 'checked' : ''} /> Hỗ trợ số lẻ (mét)</label>
        <label class="inline-flex items-center gap-1.5 font-semibold"><input id="vt-serial" type="checkbox" ${v && (v.CoSerial === true || String(v.CoSerial).toUpperCase() === 'TRUE') ? 'checked' : ''} /> Quản lý Serial</label>
      </div>
      <div class="grid grid-cols-3 gap-2">
        <div><label class="block text-[11px] font-semibold mb-1">Giá lẻ (đ)</label><input id="vt-gle" type="text" inputmode="numeric" value="${fmtMoneyInputVal(v?.GiaBanLe)}" placeholder="8.500.000" oninput="handleMoneyInputLive(this)" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>
        <div><label class="block text-[11px] font-semibold mb-1">Giá ĐL1 (đ)</label><input id="vt-gdl1" type="text" inputmode="numeric" value="${fmtMoneyInputVal(v?.GiaDL1)}" placeholder="7.200.000" oninput="handleMoneyInputLive(this)" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>
        <div><label class="block text-[11px] font-semibold mb-1">Giá ĐL2 (đ)</label><input id="vt-gdl2" type="text" inputmode="numeric" value="${fmtMoneyInputVal(v?.GiaDL2)}" placeholder="6.800.000" oninput="handleMoneyInputLive(this)" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="block text-[11px] font-semibold mb-1">Tồn tối thiểu cảnh báo</label><input id="vt-min" type="number" step="0.01" value="${v ? (v.TonToiThieu || 0) : 2}" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>
        ${canSeeFinance() ? `<div><label class="block text-[11px] font-semibold mb-1">Giá vốn BQ chưa VAT (đ)</label><input id="vt-gv" type="text" inputmode="numeric" value="${fmtMoneyInputVal(v?.GiaVonBQ)}" placeholder="5.000.000" oninput="handleMoneyInputLive(this)" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>` : ''}
      </div>
      <div class="p-2.5 rounded-xl border border-slate-200 flex flex-wrap items-center gap-2">
        <label class="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer inline-flex items-center gap-1">
          <i data-lucide="camera" class="w-4 h-4"></i> Chụp ảnh
          <input type="file" accept="image/*" capture="environment" class="hidden" onchange="handleVtImageUpload_(this)" />
        </label>
        <label class="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-300 text-slate-800 font-semibold cursor-pointer inline-flex items-center gap-1">
          <i data-lucide="image" class="w-4 h-4"></i> Chọn từ máy
          <input type="file" accept="image/*" class="hidden" onchange="handleVtImageUpload_(this)" />
        </label>
        <div id="vt-img-preview">${imgPreviewHtml}</div>
      </div>
    </div>`;
  const footer = `<button onclick="closeModal()" class="px-3 py-1.5 rounded-lg bg-slate-200 text-xs font-semibold">Đóng</button><button onclick="submitVatTu_()" class="px-4 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold">Lưu vật tư</button>`;
  openModal(v ? `Chi tiết vật tư: ${v.MaVT}` : 'Thêm vật tư mới', body, footer);
  if (window.lucide) lucide.createIcons();
}

async function handleVtImageUpload_(input) {
  const file = input.files?.[0];
  if (!file) return;
  showLoader('Đang nén & tải ảnh vật tư...');
  try {
    const comp = await compressImageFile(file);
    const res = await apiCall('uploadImage', {
      base64: comp.base64,
      fileName: 'VT_' + comp.fileName,
      mimeType: comp.mimeType,
      oldFileId: VT_IMG_STATE.anhID
    }, { isWrite: true });
    VT_IMG_STATE.anhID = res.fileId;
    VT_IMG_STATE.anhThumb = res.thumbUrl;
    document.getElementById('vt-img-preview').innerHTML = `
      <div class="flex items-center gap-2">
        <a href="${escHtml(res.thumbUrl)}" target="_blank"><img src="${escHtml(res.thumbUrl)}" class="w-12 h-12 rounded-lg object-cover border" /></a>
        <span class="text-emerald-700 font-semibold text-[11px]">Đã tải (${comp.sizeKB}KB) - Nhớ bấm Lưu vật tư</span>
        <button type="button" onclick="clearVtImage_()" class="px-2 py-1 rounded bg-red-50 text-red-600 text-[11px] font-semibold border border-red-200">Xóa</button>
      </div>`;
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    hideLoader();
  }
}

function clearVtImage_() {
  VT_IMG_STATE = { anhID: '', anhThumb: '' };
  const el = document.getElementById('vt-img-preview');
  if (el) el.innerHTML = `<span class="text-[11px] text-slate-500">Đã gỡ ảnh - Nhớ bấm Lưu vật tư.</span>`;
}

async function submitVatTu_() {
  const payload = {
    MaVT: document.getElementById('vt-ma').value.trim(),
    TenVT: document.getElementById('vt-ten').value.trim(),
    NhomHang: document.getElementById('vt-nhom').value,
    LoaiVT: document.getElementById('vt-loai').value,
    DonViTinh: document.getElementById('vt-dvt').value.trim(),
    ThangBaoHanh: Number(document.getElementById('vt-bh').value || 12),
    ChoPhepSoLe: document.getElementById('vt-sole').checked,
    CoSerial: document.getElementById('vt-serial').checked,
    GiaBanLe: parseMoneyInput(document.getElementById('vt-gle').value),
    GiaDL1: parseMoneyInput(document.getElementById('vt-gdl1').value),
    GiaDL2: parseMoneyInput(document.getElementById('vt-gdl2').value),
    TonToiThieu: Number(document.getElementById('vt-min').value || 0),
    AnhID: VT_IMG_STATE.anhID,
    AnhThumb: VT_IMG_STATE.anhThumb
  };
  const gvEl = document.getElementById('vt-gv');
  if (gvEl) payload.GiaVonBQ = parseMoneyInput(gvEl.value);
  showLoader('Đang lưu vật tư...');
  try {
    const updatedList = await apiCall('saveVatTu', payload, { isWrite: true });
    if (Array.isArray(updatedList)) STATE.vatTu = updatedList;
    toast('Đã lưu vật tư!', 'success');
    closeModal();
    renderTabKho('TON_KHO');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

function renderKhoNhapView_() {
  const box = document.getElementById('kho-sub-content');
  const allRows = STATE.phieuNhap.slice().reverse();
  const rows = allRows.slice(0, getViewLimit_('KHO_NHAP'));
  box.innerHTML = `
    <div class="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
      <table class="w-full text-xs text-left">
        <thead class="bg-slate-50 text-slate-600 font-semibold border-b">
          <tr>
            <th class="px-3 py-2.5">Mã PN / Ngày</th>
            <th class="px-3 py-2.5">Nhà cung cấp / HĐ</th>
            ${canSeeFinance() ? `<th class="px-3 py-2.5 text-right">Tổng tiền / Nợ</th>` : ''}
            <th class="px-3 py-2.5 text-center">Ảnh CT</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          ${rows.length ? rows.map((p) => `
            <tr>
              <td class="px-3 py-2.5"><div class="font-bold">${escHtml(p.MaPN)}</div><div class="text-[10px] text-slate-400">${escHtml(String(p.NgayNhap).substring(0, 10))}</div></td>
              <td class="px-3 py-2.5">${escHtml(p.TenNCC || '—')} <div class="text-[10px] text-slate-500">${escHtml(p.SoHoaDonNCC || '')} ${p.CoHoaDonVAT === true || String(p.CoHoaDonVAT).toUpperCase() === 'TRUE' ? '<span class="px-1 bg-sky-100 text-sky-700 rounded">VAT</span>' : ''}</div></td>
              ${canSeeFinance() ? `<td class="px-3 py-2.5 text-right"><div class="font-bold">${fmtMoney(p.TongThanhToan)}</div><div class="text-[10px] text-red-600">Nợ: ${fmtMoney(p.ConNo)}</div></td>` : ''}
              <td class="px-3 py-2.5 text-center space-x-1.5 whitespace-nowrap">
                ${p.AnhChungTuID ? `<a href="${driveFullUrl(p.AnhChungTuID)}" target="_blank" class="text-sky-600 font-semibold underline">Xem ảnh</a>` : ''}
                <button type="button" onclick="openPnImgModal_('${escHtml(p.MaPN)}')" class="px-2 py-1 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold">
                  ${p.AnhChungTuID ? 'Đổi ảnh' : '+ Ảnh'}
                </button>
              </td>
            </tr>`).join('') + renderLoadMoreTr_('KHO_NHAP', allRows.length, rows.length, canSeeFinance() ? 4 : 3, 'renderKhoNhapView_') : `<tr><td colspan="${canSeeFinance() ? 4 : 3}" class="py-8 text-center text-slate-400">Chưa có phiếu nhập nào.</td></tr>`}
        </tbody>
      </table>
    </div>`;
}

function openPnImgModal_(maPN) {
  const p = STATE.phieuNhap.find((x) => x.MaPN === maPN);
  if (!p) return;
  const hasImg = !!String(p.AnhChungTuID || '').trim();
  const body = `
    <div class="space-y-3 text-xs">
      <div class="text-slate-600">Phiếu nhập: <b class="text-slate-900">${escHtml(maPN)}</b> ${p.TenNCC ? '- ' + escHtml(p.TenNCC) : ''}</div>
      ${hasImg ? `
        <div class="p-2 rounded-xl bg-slate-50 border flex items-center gap-3">
          <a href="${driveFullUrl(p.AnhChungTuID)}" target="_blank">
            <img src="https://drive.google.com/thumbnail?id=${escHtml(p.AnhChungTuID)}&sz=w400" class="w-16 h-16 rounded-lg object-cover border bg-white" />
          </a>
          <div class="space-y-1">
            <div class="text-[11px] text-slate-600">Đang có ảnh chứng từ (bấm ảnh để xem rõ).</div>
            <div class="text-[11px] text-amber-600">Nếu tải ảnh mới, ảnh cũ sẽ tự chuyển vào thùng rác Drive.</div>
          </div>
        </div>` : `<div class="text-[11px] text-slate-500">Phiếu nhập này chưa có ảnh chứng từ.</div>`}
      <div class="p-2.5 rounded-xl border border-slate-200 flex flex-wrap items-center gap-2">
        <label class="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer inline-flex items-center gap-1">
          <i data-lucide="camera" class="w-4 h-4"></i> Chụp ảnh
          <input type="file" accept="image/*" capture="environment" class="hidden" onchange="handleUpdatePnImg_(this, '${escHtml(maPN)}')" />
        </label>
        <label class="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-300 text-slate-800 font-semibold cursor-pointer inline-flex items-center gap-1">
          <i data-lucide="image" class="w-4 h-4"></i> Chọn từ máy
          <input type="file" accept="image/*" class="hidden" onchange="handleUpdatePnImg_(this, '${escHtml(maPN)}')" />
        </label>
      </div>
    </div>`;
  openModal('Ảnh chứng từ phiếu nhập', body, `<button onclick="closeModal()" class="px-3 py-1.5 rounded-lg bg-slate-200 text-xs font-semibold">Đóng</button>`);
  if (window.lucide) lucide.createIcons();
}

async function handleUpdatePnImg_(input, maPN) {
  const file = input.files?.[0];
  if (!file) return;
  const p = STATE.phieuNhap.find((x) => x.MaPN === maPN);
  const oldId = p ? String(p.AnhChungTuID || '').trim() : '';
  showLoader('Đang nén & cập nhật ảnh phiếu nhập...');
  try {
    const comp = await compressImageFile(file);
    const up = await apiCall('uploadImage', {
      base64: comp.base64,
      fileName: 'PN_' + maPN + '_' + comp.fileName,
      mimeType: comp.mimeType,
      oldFileId: oldId
    }, { isWrite: true });
    await apiCall('updateAnhPhieuNhap', { MaPN: maPN, AnhChungTuID: up.fileId }, { isWrite: true });
    if (p) p.AnhChungTuID = up.fileId;
    toast(`Đã cập nhật ảnh cho ${maPN} (${comp.sizeKB}KB)!`, 'success');
    closeModal();
    renderKhoNhapView_();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    hideLoader();
  }
}

function openPhieuNhapModal() {
  PN_STATE.items = [];
  PN_STATE.anhID = '';
  PN_STATE.anhThumb = '';
  const nccOpts = `<option value="">-- Chọn nhà cung cấp --</option>` + STATE.doiTac.filter((d) => d.LoaiDT === 'NCC').map((d) => `<option value="${escHtml(d.MaDT)}">${escHtml(d.TenDT)}</option>`).join('');
  const vtOpts = `<option value="">-- Chọn vật tư có sẵn --</option>` + STATE.vatTu.map((v) => `<option value="${escHtml(v.MaVT)}">${escHtml(v.TenVT)} (${escHtml(v.DonViTinh)})</option>`).join('');

  const body = `
    <div class="space-y-3 text-xs">
      <div class="grid sm:grid-cols-3 gap-2">
        <div><label class="block text-[11px] font-semibold mb-1">Ngày nhập</label><input id="pn-ngay" type="date" value="${todayStr()}" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>
        <div>
          <div class="flex justify-between mb-1">
            <label class="text-[11px] font-semibold">Nhà cung cấp</label>
            <button type="button" onclick="openQuickAddNccModal_()" class="text-[11px] text-sky-600 font-bold">+ Tạo nhanh NCC</button>
          </div>
          <select id="pn-ncc" class="w-full px-2 py-1.5 rounded-lg border border-slate-300">${nccOpts}</select>
        </div>
        <div><label class="block text-[11px] font-semibold mb-1">Số hóa đơn NCC</label><input id="pn-sohd" placeholder="Ví dụ: HD00089" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>
      </div>

      <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
        <div class="flex flex-wrap gap-2">
          <select id="pn-pick-vt" class="flex-1 min-w-[180px] px-2 py-1.5 rounded-lg border border-slate-300 bg-white">${vtOpts}</select>
          <button type="button" onclick="addPnExistingItem_()" class="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold">+ Thêm VT</button>
          <button type="button" onclick="addPnNewItem_()" class="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold">+ Tạo nhanh VT mới</button>
        </div>
      </div>

      <div id="pn-items-list" class="space-y-2"></div>

      <div class="grid sm:grid-cols-2 gap-2 items-center p-2.5 rounded-xl bg-sky-50 border border-sky-200">
        <label class="inline-flex items-center gap-2 font-bold text-sky-900"><input id="pn-vat" type="checkbox" checked onchange="recalcPnTotals_()" /> Có hóa đơn VAT đầu vào (10%)</label>
        <div><label class="block text-[10px] font-semibold mb-0.5">Đã trả NCC ngay (đ)</label><input id="pn-datra" type="text" inputmode="numeric" placeholder="Ví dụ: 10.000.000" oninput="handleMoneyInputLive(this); recalcPnTotals_();" class="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white" /></div>
      </div>

      <!-- 2 NUT ANH CHUNG TU: CHUP ANH & CHON TU MAY -->
      <div class="p-2.5 rounded-xl border border-slate-200 flex flex-wrap items-center gap-2">
        <label class="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer inline-flex items-center gap-1">
          <i data-lucide="camera" class="w-4 h-4"></i> Chụp ảnh
          <input type="file" accept="image/*" capture="environment" class="hidden" onchange="handlePnImageUpload_(this)" />
        </label>
        <label class="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-300 text-slate-800 font-semibold cursor-pointer inline-flex items-center gap-1">
          <i data-lucide="image" class="w-4 h-4"></i> Chọn từ máy
          <input type="file" accept="image/*" class="hidden" onchange="handlePnImageUpload_(this)" />
        </label>
        <div id="pn-img-preview" class="text-[11px] text-slate-500">Chưa đính kèm ảnh chứng từ.</div>
      </div>

      <div id="pn-summary" class="p-2.5 rounded-xl bg-slate-900 text-white text-xs"></div>
    </div>`;
  const footer = `<button onclick="closeModal()" class="px-3 py-1.5 rounded-lg bg-slate-200 text-xs font-semibold">Hủy</button><button onclick="submitPhieuNhap_()" class="px-4 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold">Lưu phiếu nhập</button>`;
  openModal('Tạo phiếu nhập kho', body, footer, true);
  renderPnItems_();
}

function addPnExistingItem_() {
  const ma = document.getElementById('pn-pick-vt').value;
  if (!ma) return;
  const v = STATE.vatTu.find((x) => x.MaVT === ma);
  if (!v) return;
  PN_STATE.items.push({ isNewVT: false, MaVT: v.MaVT, TenVT: v.TenVT, DonViTinh: v.DonViTinh, CoSerial: v.CoSerial === true || String(v.CoSerial).toUpperCase() === 'TRUE', SoLuong: 1, DonGiaChuaVAT: Number(v.GiaVonBQ || 0), SerialsText: '' });
  document.getElementById('pn-pick-vt').value = '';
  renderPnItems_();
}

function addPnNewItem_() {
  PN_STATE.items.push({ isNewVT: true, MaVT: '', TenVT: '', NhomHang: 'CUA_TU_DONG', LoaiVT: 'THIET_BI', DonViTinh: 'Bộ', ChoPhepSoLe: false, CoSerial: false, GiaBanLe: 0, GiaDL1: 0, GiaDL2: 0, SoLuong: 1, DonGiaChuaVAT: 0, SerialsText: '' });
  renderPnItems_();
}

function renderPnItems_() {
  const box = document.getElementById('pn-items-list');
  if (!box) return;
  if (!PN_STATE.items.length) {
    box.innerHTML = `<div class="p-3 text-center text-slate-400 border border-dashed rounded-xl">Chưa thêm vật tư nhập.</div>`;
    recalcPnTotals_();
    return;
  }
  box.innerHTML = PN_STATE.items.map((it, idx) => `
    <div class="p-2.5 rounded-xl border ${it.isNewVT ? 'bg-sky-50/40 border-sky-200' : 'bg-white border-slate-200'} space-y-2">
      <div class="flex justify-between gap-2">
        ${it.isNewVT ? `<input value="${escHtml(it.TenVT)}" oninput="PN_STATE.items[${idx}].TenVT=this.value" placeholder="Tên VT mới (VD: Cảm biến an toàn)" class="flex-1 px-2 py-1 rounded border border-sky-300 bg-white font-semibold" />` : `<div class="font-bold text-slate-800">${escHtml(it.TenVT)}</div>`}
        <button type="button" onclick="PN_STATE.items.splice(${idx},1); renderPnItems_();" class="text-red-500 text-xs font-bold">Xóa</button>
      </div>
      ${it.isNewVT ? `
      <div class="grid grid-cols-3 gap-1.5">
        <input value="${escHtml(it.DonViTinh)}" oninput="PN_STATE.items[${idx}].DonViTinh=this.value" placeholder="ĐVT (Bộ/Mét)" class="px-2 py-1 rounded border bg-white text-[11px]" />
        <input type="text" inputmode="numeric" placeholder="Giá bán lẻ" oninput="handleMoneyInputLive(this); PN_STATE.items[${idx}].GiaBanLe=parseMoneyInput(this.value)" class="px-2 py-1 rounded border bg-white text-[11px]" />
        <label class="inline-flex items-center gap-1 text-[11px]"><input type="checkbox" onchange="PN_STATE.items[${idx}].CoSerial=this.checked; renderPnItems_();" /> Serial</label>
      </div>` : ''}
      <div class="grid grid-cols-12 gap-2">
        <div class="col-span-3"><label class="text-[10px] text-slate-500">SL</label><input type="number" step="0.01" value="${it.SoLuong}" oninput="PN_STATE.items[${idx}].SoLuong=Number(this.value)||0; recalcPnTotals_();" class="w-full px-2 py-1 rounded border text-center" /></div>
        <div class="col-span-5"><label class="text-[10px] text-slate-500">Giá nhập chưa VAT</label><input type="text" inputmode="numeric" value="${fmtMoneyInputVal(it.DonGiaChuaVAT)}" placeholder="Ví dụ: 5.000.000" oninput="handleMoneyInputLive(this); PN_STATE.items[${idx}].DonGiaChuaVAT=parseMoneyInput(this.value); recalcPnTotals_();" class="w-full px-2 py-1 rounded border text-right" /></div>
        <div class="col-span-4 text-right pt-4 font-bold" id="pn-line-${idx}">${fmtMoney(it.SoLuong * it.DonGiaChuaVAT)}</div>
      </div>
      ${it.CoSerial ? `<div class="flex gap-1"><input id="pn-sn-${idx}" value="${escHtml(it.SerialsText)}" oninput="PN_STATE.items[${idx}].SerialsText=this.value" placeholder="Serial cách dấu phẩy (SN1, SN2)" class="flex-1 px-2 py-1 rounded border text-[11px]" /><button type="button" onclick="startQrScanner(c=>{PN_STATE.items[${idx}].SerialsText=(PN_STATE.items[${idx}].SerialsText?PN_STATE.items[${idx}].SerialsText+', ':'')+c; document.getElementById('pn-sn-${idx}').value=PN_STATE.items[${idx}].SerialsText;})" class="px-2 py-1 rounded bg-slate-800 text-white text-[10px]">Quét</button></div>` : ''}
    </div>`).join('');
  recalcPnTotals_();
}

function recalcPnTotals_() {
  let sum = 0;
  PN_STATE.items.forEach((it, idx) => {
    const tt = Math.round((Number(it.SoLuong) || 0) * (Number(it.DonGiaChuaVAT) || 0));
    sum += tt;
    const el = document.getElementById('pn-line-' + idx);
    if (el) el.textContent = fmtMoney(tt);
  });
  const coVAT = document.getElementById('pn-vat')?.checked;
  const vat = coVAT ? Math.round(sum * 0.1) : 0;
  const tong = sum + vat;
  const daTra = parseMoneyInput(document.getElementById('pn-datra')?.value || 0);
  const box = document.getElementById('pn-summary');
  if (box) box.innerHTML = `Tiền hàng: <strong>${fmtMoney(sum)}</strong> · VAT: <strong>${fmtMoney(vat)}</strong> · Tổng: <strong class="text-sky-300">${fmtMoney(tong)}</strong> · Nợ NCC: <strong class="text-rose-300">${fmtMoney(Math.max(0, tong - daTra))}</strong>`;
}

async function handlePnImageUpload_(input) {
  const file = input.files?.[0];
  if (!file) return;
  showLoader('Đang nén & tải ảnh lên Drive...');
  try {
    const comp = await compressImageFile(file);
    const res = await apiCall('uploadImage', { base64: comp.base64, fileName: 'PN_' + comp.fileName, mimeType: comp.mimeType, oldFileId: PN_STATE.anhID }, { isWrite: true });
    PN_STATE.anhID = res.fileId;
    PN_STATE.anhThumb = res.thumbUrl;
    document.getElementById('pn-img-preview').innerHTML = `<img src="${res.thumbUrl}" class="w-12 h-12 rounded object-cover border inline-block" /> <span class="text-emerald-700 font-semibold">Đã tải (${comp.sizeKB}KB)</span>`;
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

async function submitPhieuNhap_() {
  if (!PN_STATE.items.length) return toast('Chưa có vật tư nhập kho.', 'error');
  const maNCC = document.getElementById('pn-ncc').value;
  const nccObj = STATE.doiTac.find((d) => d.MaDT === maNCC);
  showLoader('Đang lưu phiếu nhập & cập nhật giá vốn...');
  try {
    const res = await apiCall('savePhieuNhapKho', {
      NgayNhap: document.getElementById('pn-ngay').value,
      MaNCC: maNCC,
      TenNCC: nccObj ? nccObj.TenDT : '',
      SoHoaDonNCC: document.getElementById('pn-sohd').value.trim(),
      CoHoaDonVAT: document.getElementById('pn-vat').checked,
      ThueSuatVAT: 10,
      DaThanhToan: parseMoneyInput(document.getElementById('pn-datra').value),
      AnhChungTuID: PN_STATE.anhID,
      items: PN_STATE.items.map((it) => ({
        isNewVT: it.isNewVT, MaVT: it.MaVT, TenVT: it.TenVT, NhomHang: it.NhomHang, LoaiVT: it.LoaiVT,
        DonViTinh: it.DonViTinh, ChoPhepSoLe: it.ChoPhepSoLe, CoSerial: it.CoSerial,
        GiaBanLe: it.GiaBanLe, GiaDL1: it.GiaDL1, GiaDL2: it.GiaDL2,
        SoLuong: it.SoLuong, DonGiaChuaVAT: it.DonGiaChuaVAT,
        Serials: String(it.SerialsText || '').split(',').map((s) => s.trim()).filter(Boolean)
      }))
    }, { isWrite: true });
    toast('Đã nhập kho thành công: ' + res.MaPN, 'success');
    closeModal();
    renderTabKho('NHAP_KHO');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

function renderKhoKiemView_() {
  const box = document.getElementById('kho-sub-content');
  const rows = STATE.kiemKe.slice().reverse();
  box.innerHTML = `<div class="bg-white rounded-2xl border border-slate-200 overflow-x-auto"><table class="w-full text-xs text-left"><thead class="bg-slate-50 border-b"><tr><th class="px-3 py-2">Mã / Ngày</th><th class="px-3 py-2">Vật tư</th><th class="px-3 py-2 text-center">Hệ thống / Thực tế / Lệch</th><th class="px-3 py-2">Lý do</th></tr></thead><tbody class="divide-y">${rows.length ? rows.map((k) => `<tr><td class="px-3 py-2"><strong>${escHtml(k.MaKK)}</strong><div class="text-[10px] text-slate-400">${escHtml(String(k.NgayKiem).substring(0, 10))}</div></td><td class="px-3 py-2">${escHtml(k.TenVT)}</td><td class="px-3 py-2 text-center">${fmtNum(k.TonHeThong)} / <strong>${fmtNum(k.TonThucTe)}</strong> / <span class="${Number(k.ChenhLech) < 0 ? 'text-red-600' : 'text-emerald-600'} font-bold">${Number(k.ChenhLech) > 0 ? '+' : ''}${fmtNum(k.ChenhLech)}</span></td><td class="px-3 py-2">${escHtml(k.LyDo)}</td></tr>`).join('') : `<tr><td colspan="4" class="py-6 text-center text-slate-400">Chưa có phiếu kiểm kê.</td></tr>`}</tbody></table></div>`;
}

function openKiemKeModal() {
  const opts = STATE.vatTu.map((v) => `<option value="${escHtml(v.MaVT)}">${escHtml(v.TenVT)} (HT: ${fmtNum(v.TonThucTe)})</option>`).join('');
  const body = `<div class="space-y-2.5 text-xs"><div><label class="block text-[11px] font-semibold mb-1">Chọn vật tư kiểm kê</label><select id="kk-vt" class="w-full px-2 py-1.5 rounded-lg border">${opts}</select></div><div><label class="block text-[11px] font-semibold mb-1">Số lượng thực tế đếm được *</label><input id="kk-sl" type="number" step="0.01" placeholder="Ví dụ: 12" class="w-full px-3 py-1.5 rounded-lg border" /></div><div><label class="block text-[11px] font-semibold mb-1">Lý do chênh lệch</label><input id="kk-lydo" placeholder="Ví dụ: Hao hụt dây điện cắt lẻ" class="w-full px-3 py-1.5 rounded-lg border" /></div></div>`;
  openModal('Kiểm kê & cân bằng tồn kho', body, `<button onclick="closeModal()" class="px-3 py-1.5 rounded-lg bg-slate-200 text-xs font-semibold">Hủy</button><button onclick="submitKiemKe_()" class="px-4 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold">Cân bằng kho</button>`);
}

async function submitKiemKe_() {
  showLoader('Đang cân bằng kho...');
  try {
    await apiCall('saveKiemKeKho', { MaVT: document.getElementById('kk-vt').value, TonThucTe: Number(document.getElementById('kk-sl').value), LyDo: document.getElementById('kk-lydo').value.trim() }, { isWrite: true });
    toast('Đã cập nhật kiểm kê kho!', 'success');
    closeModal();
    renderTabKho('KIEM_KE');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

function renderKhoDoiTacView_() {
  const box = document.getElementById('kho-sub-content');
  box.innerHTML = `
    <div class="mb-2 flex justify-end"><button onclick="openDoiTacModal()" class="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold">+ Thêm NCC / Thợ phụ</button></div>
    <div class="bg-white rounded-2xl border border-slate-200 overflow-x-auto"><table class="w-full text-xs text-left"><thead class="bg-slate-50 border-b"><tr><th class="px-3 py-2">Mã / Tên đối tác</th><th class="px-3 py-2">Loại</th><th class="px-3 py-2">SĐT / STK</th><th class="px-3 py-2 text-right">Nợ phải trả</th></tr></thead><tbody class="divide-y">${STATE.doiTac.length ? STATE.doiTac.map((d) => `
      <tr onclick="openDoiTacModal('${escHtml(d.MaDT)}')" class="hover:bg-slate-50 cursor-pointer">
        <td class="px-3 py-2">
          <strong>${escHtml(d.TenDT)}</strong>
          <div class="text-[10px] text-slate-400">${escHtml(d.MaDT)}${d.MST ? ` • MST: ${escHtml(d.MST)}` : ''}</div>
          ${d.DiaChi ? `<div class="text-[10px] text-slate-500 flex items-center gap-1.5 mt-0.5"><span class="truncate max-w-[180px]">${escHtml(d.DiaChi)}</span><a href="${buildMapsUrl_(d.DiaChi)}" target="_blank" onclick="event.stopPropagation()" class="text-sky-600 font-semibold shrink-0 hover:underline">📍 Chỉ đường</a></div>` : ''}
        </td>
        <td class="px-3 py-2"><span class="px-1.5 py-0.5 rounded bg-slate-100 font-semibold text-[10px]">${escHtml(d.LoaiDT)}</span></td>
        <td class="px-3 py-2">${escHtml(d.SDT)}<div class="text-[10px] text-slate-400">${escHtml(d.NganHang)} ${escHtml(d.SoTaiKhoan)}</div></td>
        <td class="px-3 py-2 text-right font-bold text-rose-600 whitespace-nowrap">${fmtMoney(d.CongNoPhaiTra)}</td>
      </tr>`).join('') : `<tr><td colspan="4" class="py-6 text-center text-slate-400">Chưa có đối tác.</td></tr>`}</tbody></table></div>`;
}

function openDoiTacModal(maDT = '') {
  const d = maDT ? STATE.doiTac.find((x) => x.MaDT === maDT) : null;
  const body = `
    <div class="space-y-2.5 text-xs">
      <div>
        <label class="block text-[11px] font-semibold mb-1">Tên NCC / Thợ phụ *</label>
        <input id="dtac-ten" value="${escHtml(d?.TenDT || '')}" placeholder="Ví dụ: Công ty Thiết bị Cửa ABC" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-[11px] font-semibold mb-1">Loại</label>
          <select id="dtac-loai" class="w-full px-2 py-1.5 rounded-lg border border-slate-300">
            <option value="NCC" ${d?.LoaiDT === 'NCC' ? 'selected' : ''}>Nhà cung cấp</option>
            <option value="THO_PHU" ${d?.LoaiDT === 'THO_PHU' ? 'selected' : ''}>Thợ phụ / Thầu ngoài</option>
          </select>
        </div>
        <div>
          <label class="block text-[11px] font-semibold mb-1">SĐT</label>
          <input id="dtac-sdt" value="${escHtml(d?.SDT || '')}" placeholder="0901234567" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
        </div>
      </div>
      <div class="grid grid-cols-3 gap-2">
        <div>
          <label class="block text-[11px] font-semibold mb-1">Mã số thuế</label>
          <input id="dtac-mst" value="${escHtml(d?.MST || '')}" placeholder="031..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
        </div>
        <div>
          <label class="block text-[11px] font-semibold mb-1">Ngân hàng</label>
          <input id="dtac-nh" value="${escHtml(d?.NganHang || '')}" placeholder="MB / VCB" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
        </div>
        <div>
          <label class="block text-[11px] font-semibold mb-1">Số tài khoản</label>
          <input id="dtac-stk" value="${escHtml(d?.SoTaiKhoan || '')}" placeholder="123456789" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
        </div>
      </div>
      <div>
        <label class="block text-[11px] font-semibold mb-1">Địa chỉ</label>
        <input id="dtac-dc" value="${escHtml(d?.DiaChi || '')}" placeholder="Số nhà, đường, quận/huyện..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
      </div>
      <div>
        <label class="block text-[11px] font-semibold mb-1">Ghi chú</label>
        <input id="dtac-gc" value="${escHtml(d?.GhiChu || '')}" placeholder="Thông tin liên hệ, điều khoản công nợ..." class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
      </div>
    </div>`;
  openModal(
    d ? `Sửa đối tác: ${d.MaDT}` : 'Thêm đối tác mới',
    body,
    `<button onclick="closeModal()" class="px-3 py-1.5 rounded-lg bg-slate-200 text-xs font-semibold">Hủy</button><button onclick="submitDoiTac_('${escHtml(maDT)}')" class="px-4 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold">Lưu</button>`
  );
}

async function submitDoiTac_(maDT) {
  showLoader('Đang lưu đối tác...');
  try {
    await apiCall('saveDoiTac', {
      MaDT: maDT,
      TenDT: document.getElementById('dtac-ten').value.trim(),
      LoaiDT: document.getElementById('dtac-loai').value,
      SDT: document.getElementById('dtac-sdt').value.trim(),
      MST: document.getElementById('dtac-mst').value.trim(),
      NganHang: document.getElementById('dtac-nh').value.trim(),
      SoTaiKhoan: document.getElementById('dtac-stk').value.trim(),
      DiaChi: document.getElementById('dtac-dc').value.trim(),
      GhiChu: document.getElementById('dtac-gc').value.trim()
    }, { isWrite: true });
    toast('Đã lưu đối tác!', 'success');
    closeModal();
    renderTabKho('DOI_TAC');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

// ============================================================================
// APP.JS - PHAN 4: TAB CONG TRINH LAP DAT 5 BUOC & CHI PHI / PHAN BO
// ============================================================================

let CT_SUBTAB = 'DANH_SACH';
const CT_FORM = {
  maCT: '',
  tenCT: '',
  maKH: '',
  tenKH: '',
  sdt: '',
  diaChi: '',
  ngayHenLap: '',
  tienDo: 'KHAO_SAT_BAO_GIA',
  khoaSua: false,
  loaiCK: 'PHAN_TRAM',
  giaTriCK: '',
  layVAT: false,
  thueSuatVAT: 10,
  ghiChu: '',
  items: [], // { MaBGCT, MaVT, TenVT, DonViTinh, LaHangMucCong, SL_BaoGia, DonGia, SL_DaGiu, SL_DaXuat }
  imgs: []   // [{ fileId, fileName, thumbUrl }]
};

const TIEN_DO_LABELS = {
  KHAO_SAT_BAO_GIA: '1. Khảo sát / Báo giá',
  DA_CHOT_GIU_HANG: '2. Đã chốt & Giữ hàng',
  DANG_THI_CONG: '3. Đang thi công',
  NGHIEM_THU: '4. Nghiệm thu',
  HOAN_THANH: '5. Hoàn thành',
  HUY: 'Đã hủy'
};

async function renderTabCongTrinh(subTab = CT_SUBTAB) {
  CT_SUBTAB = subTab;
  const container = document.getElementById('main-content');
  const hasCache = !!_LOADED_TABS.CONG_TRINH;

  const drawCongTrinhUI = (syncing) => {
    const canCreate = ['GIAM_DOC', 'KE_TOAN', 'KINH_DOANH'].includes(STATE.user.vaiTro);
    container.innerHTML = `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h2 class="text-base font-bold text-slate-900">Công trình lắp đặt</h2>
            <span id="ct-sync-badge" class="text-[11px] text-sky-600 ${syncing ? '' : 'hidden'}">⟳ Đang đồng bộ...</span>
          </div>
          <div class="flex gap-1.5">
            ${canSeeFinance() ? `<button onclick="openChiPhiChungModal()" class="px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-800 hover:bg-amber-200 text-xs font-semibold">+ Chi phí chung</button>` : ''}
            ${canCreate ? `<button onclick="openCongTrinhModal()" class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold">+ Tạo công trình</button>` : ''}
          </div>
        </div>
        ${canSeeFinance() ? `
        <div class="flex gap-1.5">
          <button onclick="renderTabCongTrinh('DANH_SACH')" class="px-3 py-1.5 rounded-lg text-xs font-semibold ${CT_SUBTAB === 'DANH_SACH' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'}">Danh sách công trình</button>
          <button onclick="renderTabCongTrinh('CP_CHUNG')" class="px-3 py-1.5 rounded-lg text-xs font-semibold ${CT_SUBTAB === 'CP_CHUNG' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'}">Chi phí chung &amp; Phân bổ</button>
        </div>` : ''}
        <div id="ct-sub-content"></div>
      </div>`;
    if (CT_SUBTAB === 'CP_CHUNG' && canSeeFinance()) renderChiPhiChungView_();
    else renderCongTrinhListView_();
    if (window.lucide) lucide.createIcons();
  };

  if (hasCache) {
    drawCongTrinhUI(true);
  } else {
    container.innerHTML = `<div class="py-10 text-center text-slate-400 text-sm">Đang tải Công trình...</div>`;
  }

  try {
    const [dm, ct] = await Promise.all([
      apiCall('getDanhMucKho', {}),
      apiCall('getCongTrinhData', {})
    ]);
    STATE.vatTu = dm.vatTu || [];
    STATE.khachHang = dm.khachHang || [];
    STATE.doiTac = dm.doiTac || [];
    STATE.congTrinh = ct.congTrinh || [];
    STATE.baoGiaChiTiet = ct.baoGiaChiTiet || [];
    STATE.phieuXuat = ct.phieuXuat || [];
    STATE.chiTietXuat = ct.chiTietXuat || [];
    STATE.chiPhiCongTrinh = ct.chiPhiCongTrinh || [];
    STATE.chiPhiChung = ct.chiPhiChung || [];
    _LOADED_TABS.CONG_TRINH = true;

    if (STATE.activeTab === 'CONG_TRINH') {
      const subEl = document.getElementById('ct-sub-content');
      const isTyping = subEl && subEl.contains(document.activeElement) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
      if (hasCache && subEl) {
        if (!isTyping) {
          if (CT_SUBTAB === 'CP_CHUNG' && canSeeFinance()) renderChiPhiChungView_();
          else renderCongTrinhListView_();
        }
        document.getElementById('ct-sync-badge')?.classList.add('hidden');
      } else {
        drawCongTrinhUI(false);
      }
    }
  } catch (err) {
    if (!hasCache) {
      container.innerHTML = `<div class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-xs">Lỗi: ${escHtml(err.message)}</div>`;
    } else {
      document.getElementById('ct-sync-badge')?.classList.add('hidden');
    }
  }
}

function renderCongTrinhListView_() {
  const box = document.getElementById('ct-sub-content');
  const allRows = STATE.congTrinh.slice().reverse();
  const rows = allRows.slice(0, getViewLimit_('CONG_TRINH'));
  const moreBtn = rows.length < allRows.length ? `
    <div class="pt-1 text-center">
      <button type="button" onclick="loadMoreView_('CONG_TRINH', renderCongTrinhListView_)" class="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700 shadow-sm">
        Đang hiện ${rows.length}/${allRows.length} công trình — Xem thêm ${Math.min(50, allRows.length - rows.length)}
      </button>
    </div>` : '';

  box.innerHTML = `
    <div class="space-y-2.5">
      ${rows.length ? rows.map((c) => {
        const isLocked = c.KhoaSuaBaoGia === true || String(c.KhoaSuaBaoGia).toUpperCase() === 'TRUE';
        const tenKH = typeof getLatestKhName_ === 'function' ? getLatestKhName_(c.MaKH, c.TenKH) : (c.TenKH || '');
        return `
        <div onclick="openCongTrinhModal('${escHtml(c.MaCT)}')" class="bg-white rounded-2xl border border-slate-200 p-3.5 hover:border-sky-400 transition cursor-pointer">
          <div class="flex flex-wrap justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-xs font-extrabold text-slate-900">${escHtml(c.TenCongTrinh)}</span>
                ${isLocked ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold">Đã khóa BG</span>` : ''}
              </div>
              <div class="text-[11px] text-slate-500 mt-0.5">${escHtml(c.MaCT)} · ${escHtml(tenKH)} (${escHtml(c.SDT)}) · Hẹn lắp: <strong>${escHtml(c.NgayHenLap ? String(c.NgayHenLap).substring(0, 10) : 'Chưa hẹn')}</strong></div>
              ${c.DiaChiLapDat ? `<div class="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5"><span class="truncate">${escHtml(c.DiaChiLapDat)}</span>${typeof buildMapsUrl_ === 'function' ? `<a href="${buildMapsUrl_(c.DiaChiLapDat)}" target="_blank" onclick="event.stopPropagation()" class="text-sky-600 font-semibold shrink-0 hover:underline">📍 Chỉ đường</a>` : ''}</div>` : ''}
            </div>
            <div class="text-right shrink-0">
              <div class="text-xs font-extrabold text-slate-900">${fmtMoney(c.TongGiaTriHopDong)}</div>
              <div class="text-[10px] text-rose-600 font-semibold">Còn thu: ${fmtMoney(c.ConPhaiThu)}</div>
              ${canSeeFinance() ? `<div class="text-[11px] mt-0.5">${fmtProfitHtml(c.LaiRong)}</div>` : ''}
            </div>
          </div>
          <div class="flex flex-wrap gap-1.5 mt-2 pt-2 border-t border-slate-100">
            <span class="text-[10px] px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-semibold">${escHtml(TIEN_DO_LABELS[c.TrangThaiTienDo] || c.TrangThaiTienDo)}</span>
            <span class="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">${escHtml(c.TrangThaiThanhToan)}</span>
          </div>
        </div>`;
      }).join('') + moreBtn : `<div class="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-400">Chưa có công trình nào.</div>`}
    </div>`;
}

function openCongTrinhModal(maCT = '') {
  if (maCT) {
    const c = STATE.congTrinh.find((x) => x.MaCT === maCT);
    if (!c) return;
    let parsedImgs = [];
    try { parsedImgs = JSON.parse(c.DanhSachAnhJSON || '[]'); } catch (e) {}
    CT_FORM.maCT = c.MaCT;
    CT_FORM.tenCT = c.TenCongTrinh || '';
    CT_FORM.maKH = c.MaKH || '';
    CT_FORM.tenKH = c.TenKH || '';
    CT_FORM.sdt = c.SDT || '';
    CT_FORM.diaChi = c.DiaChiLapDat || '';
    CT_FORM.ngayHenLap = c.NgayHenLap ? String(c.NgayHenLap).substring(0, 10) : '';
    CT_FORM.tienDo = c.TrangThaiTienDo || 'KHAO_SAT_BAO_GIA';
    CT_FORM.khoaSua = c.KhoaSuaBaoGia === true || String(c.KhoaSuaBaoGia).toUpperCase() === 'TRUE';
    CT_FORM.loaiCK = c.LoaiChietKhau || 'PHAN_TRAM';
    CT_FORM.giaTriCK = Number(c.GiaTriChietKhau || 0) > 0 ? (CT_FORM.loaiCK === 'TIEN' ? fmtMoneyInputVal(c.GiaTriChietKhau) : String(c.GiaTriChietKhau)) : '';
    CT_FORM.layVAT = c.LayHoaDonVAT === true || String(c.LayHoaDonVAT).toUpperCase() === 'TRUE';
    CT_FORM.thueSuatVAT = Number(c.ThueSuatVAT || 10);
    CT_FORM.ghiChu = c.GhiChu || '';
    CT_FORM.imgs = Array.isArray(parsedImgs) ? parsedImgs : [];
    CT_FORM.items = STATE.baoGiaChiTiet.filter((b) => b.MaCT === maCT).map((b) => ({
      MaBGCT: b.MaBGCT, MaVT: b.MaVT, TenVT: b.TenVT, DonViTinh: b.DonViTinh,
      LaHangMucCong: b.LaHangMucCong === true || String(b.LaHangMucCong).toUpperCase() === 'TRUE',
      SL_BaoGia: Number(b.SL_BaoGia || 0), DonGia: Number(b.DonGia || 0),
      SL_DaGiu: Number(b.SL_DaGiu || 0), SL_DaXuat: Number(b.SL_DaXuat || 0)
    }));
  } else {
    CT_FORM.maCT = ''; CT_FORM.tenCT = ''; CT_FORM.maKH = ''; CT_FORM.tenKH = '';
    CT_FORM.sdt = ''; CT_FORM.diaChi = ''; CT_FORM.ngayHenLap = todayStr();
    CT_FORM.tienDo = 'KHAO_SAT_BAO_GIA'; CT_FORM.khoaSua = false;
    CT_FORM.loaiCK = 'PHAN_TRAM'; CT_FORM.giaTriCK = ''; CT_FORM.layVAT = false;
    CT_FORM.thueSuatVAT = Number(STATE.cauHinh.ThueSuatGTGTMacDinh || 10);
    CT_FORM.ghiChu = ''; CT_FORM.items = []; CT_FORM.imgs = [];
  }
  renderCongTrinhModalContent_();
}

function renderCongTrinhModalContent_() {
  const role = STATE.user.vaiTro;
  const isAdmin = role === 'GIAM_DOC';
  const canEditQuote = ['GIAM_DOC', 'KE_TOAN', 'KINH_DOANH'].includes(role) && (!CT_FORM.khoaSua || isAdmin);
  const canUploadImg = ['GIAM_DOC', 'KE_TOAN', 'KY_THUAT', 'KINH_DOANH'].includes(role);
  const canExportStock = ['GIAM_DOC', 'KE_TOAN', 'THU_KHO'].includes(role) && !!CT_FORM.maCT;
  const maxImgs = Number(STATE.cauHinh.GioiHanAnhCongTrinh || 5);

  const khOpts = `<option value="">-- Chọn khách hàng --</option>` + STATE.khachHang.map((k) => `<option value="${escHtml(k.MaKH)}" ${CT_FORM.maKH === k.MaKH ? 'selected' : ''}>${escHtml(k.TenKH)} (${escHtml(k.SDT)})</option>`).join('');
  const vtOpts = `<option value="">-- Chọn vật tư đưa vào báo giá --</option>` + STATE.vatTu.map((v) => `<option value="${escHtml(v.MaVT)}">${escHtml(v.TenVT)} — KD: ${fmtNum(v.TonKhaDung)}</option>`).join('');

  const ctObj = CT_FORM.maCT ? STATE.congTrinh.find((x) => x.MaCT === CT_FORM.maCT) : null;
  const cps = CT_FORM.maCT ? STATE.chiPhiCongTrinh.filter((x) => x.MaCT === CT_FORM.maCT) : [];
  const soDotDaXuat = CT_FORM.maCT ? STATE.phieuXuat.filter((p) => p.MaCT === CT_FORM.maCT).length : 0;
  const conVatTuChuaXuat = CT_FORM.items.some((x) => !x.LaHangMucCong && Number(x.SL_BaoGia || 0) > Number(x.SL_DaXuat || 0));
  const hasReservedOrUsed = CT_FORM.khoaSua ||
    (ctObj && ['DA_CHOT_GIU_HANG', 'DANG_THI_CONG', 'NGHIEM_THU', 'HOAN_THANH'].includes(ctObj.TrangThaiTienDo)) ||
    CT_FORM.items.some((x) => Number(x.SL_DaGiu || 0) > 0 || Number(x.SL_DaXuat || 0) > 0);

  const body = `
    <div class="space-y-3 text-xs">
      ${CT_FORM.maCT ? `
      <div class="flex flex-wrap gap-1.5 pb-2 border-b border-slate-200">
        ${isAdmin ? `<button type="button" onclick="toggleLockBaoGia_('${escHtml(CT_FORM.maCT)}', ${!CT_FORM.khoaSua})" class="px-2.5 py-1 rounded-lg bg-slate-800 text-white font-semibold">${CT_FORM.khoaSua ? 'Mở khóa sửa BG' : 'Khóa báo giá'}</button>` : ''}
        ${!CT_FORM.khoaSua && ['GIAM_DOC', 'KE_TOAN', 'KINH_DOANH', 'THU_KHO'].includes(role) ? `<button type="button" onclick="chotGiuHangCT_('${escHtml(CT_FORM.maCT)}')" class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-semibold">Chốt BG &amp; Giữ hàng</button>` : ''}
        ${canExportStock ? (
          soDotDaXuat > 0 && !conVatTuChuaXuat
            ? `<span class="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-semibold">Đã xuất đủ (${soDotDaXuat} đợt)</span>`
            : `<button type="button" onclick="openXuatCongTrinhModal('${escHtml(CT_FORM.maCT)}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">Xuất kho đợt ${soDotDaXuat + 1}</button>`
        ) : ''}
        ${canSeeFinance() ? `<button type="button" onclick="openChiPhiCTModal('${escHtml(CT_FORM.maCT)}')" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">+ Chi phí trực tiếp</button>` : ''}
      </div>` : ''}

      <div class="grid sm:grid-cols-2 gap-2">
        <div class="sm:col-span-2"><label class="block text-[11px] font-semibold mb-1">Tên công trình *</label><input value="${escHtml(CT_FORM.tenCT)}" ${!canEditQuote ? 'disabled' : ''} oninput="CT_FORM.tenCT=this.value" placeholder="Ví dụ: Cổng trượt tự động nhà anh Minh Q.2" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>
        <div>
          <div class="flex justify-between mb-1"><label class="text-[11px] font-semibold">Khách hàng</label>${canEditQuote ? `<button type="button" onclick="openQuickAddCustomerModal(kh=>{CT_FORM.maKH=kh.MaKH; CT_FORM.tenKH=kh.TenKH; CT_FORM.sdt=kh.SDT||''; CT_FORM.diaChi=kh.DiaChi||''; renderCongTrinhModalContent_();})" class="text-[11px] text-sky-600 font-bold">+ Tạo nhanh KH</button>` : ''}</div>
          <select ${!canEditQuote ? 'disabled' : ''} onchange="onPickCtCustomer_(this.value)" class="w-full px-2 py-1.5 rounded-lg border border-slate-300">${khOpts}</select>
        </div>
        <div><label class="block text-[11px] font-semibold mb-1">Ngày hẹn lắp</label><input type="date" value="${escHtml(CT_FORM.ngayHenLap)}" ${!canEditQuote ? 'disabled' : ''} onchange="CT_FORM.ngayHenLap=this.value" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" /></div>
        <div class="sm:col-span-2">
          <div class="flex items-center justify-between mb-1">
            <label class="text-[11px] font-semibold">Địa chỉ lắp đặt</label>
            ${CT_FORM.diaChi ? `<a href="${buildMapsUrl_(CT_FORM.diaChi)}" target="_blank" class="text-[11px] text-sky-600 font-bold hover:underline">📍 Chỉ đường Google Maps</a>` : ''}
          </div>
          <input value="${escHtml(CT_FORM.diaChi)}" ${!canEditQuote ? 'disabled' : ''} oninput="CT_FORM.diaChi=this.value" placeholder="Ví dụ: 45 Đường số 3, Thảo Điền, Thủ Đức" class="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
        </div>
        <div>
          <label class="block text-[11px] font-semibold mb-1">Trạng thái tiến độ</label>
          <select id="ct-tiendo" ${!canEditQuote && role !== 'KY_THUAT' ? 'disabled' : ''} onchange="CT_FORM.tienDo=this.value" class="w-full px-2 py-1.5 rounded-lg border border-slate-300">
            ${Object.keys(TIEN_DO_LABELS).map((k) => {
              const lockOpt = k === 'DA_CHOT_GIU_HANG' && !hasReservedOrUsed && CT_FORM.items.some((x) => !x.LaHangMucCong);
              const label = lockOpt ? `${TIEN_DO_LABELS[k]} (dùng nút Chốt BG & Giữ hàng)` : TIEN_DO_LABELS[k];
              return `<option value="${k}" ${CT_FORM.tienDo === k ? 'selected' : ''} ${lockOpt ? 'disabled' : ''}>${label}</option>`;
            }).join('')}
          </select>
          ${!CT_FORM.khoaSua && CT_FORM.items.some((x) => !x.LaHangMucCong) ? `<p class="text-[10px] text-amber-700 mt-0.5">* Để giữ hàng kho: Lưu công trình rồi bấm nút <strong>Chốt BG &amp; Giữ hàng</strong> ở trên.</p>` : ''}
        </div>
        <div class="flex items-end"><label class="inline-flex items-center gap-2 font-bold text-sky-800 pb-1.5"><input type="checkbox" ${CT_FORM.layVAT ? 'checked' : ''} ${!canEditQuote ? 'disabled' : ''} onchange="CT_FORM.layVAT=this.checked; renderCtSummary_();" /> Lấy hóa đơn VAT (${CT_FORM.thueSuatVAT}%)</label></div>
      </div>

      ${canEditQuote ? `
      <div class="p-2 rounded-xl bg-slate-50 border flex flex-wrap gap-1.5">
        <select id="ct-pick-vt" class="flex-1 min-w-[160px] px-2 py-1 rounded border bg-white">${vtOpts}</select>
        <button type="button" onclick="addCtItemVt_()" class="px-2.5 py-1 rounded bg-slate-900 text-white font-semibold">+ Thêm VT</button>
        <button type="button" onclick="CT_FORM.items.push({MaBGCT:'',MaVT:'HANG_MUC_CONG',TenVT:'Nhân công lắp đặt trọn gói',DonViTinh:'Gói',LaHangMucCong:true,SL_BaoGia:1,DonGia:2000000,SL_DaGiu:0,SL_DaXuat:0}); renderCtQuoteList_();" class="px-2.5 py-1 rounded bg-indigo-100 text-indigo-800 font-semibold">+ Nhân công</button>
      </div>` : ''}

      <div id="ct-quote-list" class="space-y-1.5"></div>
      <div id="ct-summary-box" class="p-3 rounded-xl bg-slate-900 text-white space-y-1"></div>

      <!-- ANH CONG TRINH (LAZY-LOAD =w400, TOI DA 5 ANH, 2 NUT CHUP & CHON) -->
      <div class="p-3 rounded-xl border border-slate-200 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-bold text-slate-800">Ảnh công trình (${CT_FORM.imgs.length}/${maxImgs})</span>
          ${canUploadImg && CT_FORM.imgs.length < maxImgs ? `
          <div class="flex gap-1.5">
            <label class="px-2.5 py-1 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer inline-flex items-center gap-1"><i data-lucide="camera" class="w-3.5 h-3.5"></i> Chụp ảnh<input type="file" accept="image/*" capture="environment" class="hidden" onchange="uploadCtImage_(this)" /></label>
            <label class="px-2.5 py-1 rounded-lg bg-slate-100 border text-slate-800 font-semibold cursor-pointer inline-flex items-center gap-1"><i data-lucide="image" class="w-3.5 h-3.5"></i> Chọn từ máy<input type="file" accept="image/*" class="hidden" onchange="uploadCtImage_(this)" /></label>
          </div>` : ''}
        </div>
        <div id="ct-imgs-grid" class="grid grid-cols-3 sm:grid-cols-5 gap-2">
          ${CT_FORM.imgs.length ? CT_FORM.imgs.map((im, idx) => `
            <div class="relative rounded-lg overflow-hidden border bg-slate-100 aspect-square">
              <a href="${driveFullUrl(im.fileId)}" target="_blank"><img loading="lazy" src="${driveThumbUrl(im.fileId)}" class="w-full h-full object-cover" /></a>
              ${canUploadImg ? `<button type="button" onclick="removeCtImage_(${idx})" class="absolute top-1 right-1 w-5 h-5 rounded-full bg-red-600 text-white text-[10px] font-bold">✕</button>` : ''}
            </div>`).join('') : `<div class="col-span-full text-slate-400 text-[11px]">Chưa có ảnh công trình.</div>`}
        </div>
      </div>

      ${canSeeFinance() && ctObj ? `
      <div class="p-3 rounded-xl bg-indigo-50/50 border border-indigo-200 space-y-1.5">
        <div class="font-bold text-indigo-900">Tài chính &amp; Lãi ròng (${escHtml(ctObj.MaCT)})</div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          <div>Giá vốn VT: <strong>${fmtMoney(ctObj.TongGiaVonVatTu)}</strong></div>
          <div>CP trực tiếp: <strong>${fmtMoney(ctObj.TongChiPhiTrucTiep)}</strong></div>
          <div>CP chung phân bổ: <strong>${fmtMoney(ctObj.TongChiPhiPhanBo)}</strong></div>
          <div>Lãi ròng: ${fmtProfitHtml(ctObj.LaiRong)}</div>
        </div>
        ${cps.length ? `<div class="text-[10px] text-slate-600 pt-1 border-t border-indigo-100 space-y-0.5">${cps.map((x) => `<div>• [${x.NguonChi}] ${escHtml(x.TenLoaiCP)}: ${escHtml(x.NoiDung)} — <strong>${fmtMoney(x.TienChuaVAT)}</strong></div>`).join('')}</div>` : ''}
      </div>` : ''}
    </div>`;

  const canDeleteCT = !!CT_FORM.maCT && ctObj &&
    Number(ctObj.DaThu || 0) === 0 &&
    !STATE.phieuXuat.some((p) => p.MaCT === CT_FORM.maCT) &&
    cps.length === 0 &&
    (!CT_FORM.khoaSua || isAdmin) &&
    ['GIAM_DOC', 'KE_TOAN', 'KINH_DOANH'].includes(role);

  const footer = `
    ${canDeleteCT ? `<button type="button" onclick="deleteCongTrinh_('${escHtml(CT_FORM.maCT)}')" class="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-semibold mr-auto">Xóa CT</button>` : ''}
    <button onclick="closeModal()" class="px-3 py-1.5 rounded-lg bg-slate-200 text-xs font-semibold">Đóng</button>
    ${role === 'KY_THUAT' && CT_FORM.maCT
      ? `<button onclick="submitCtKyThuat_()" class="px-4 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold">Lưu ảnh &amp; tiến độ</button>`
      : (canEditQuote ? `<button onclick="submitCongTrinh_()" class="px-4 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold">Lưu công trình &amp; Báo giá</button>` : '')}
  `;
  openModal(CT_FORM.maCT ? `Công trình: ${CT_FORM.maCT}` : 'Tạo công trình lắp đặt mới', body, footer, true);
  renderCtQuoteList_();
}

async function deleteCongTrinh_(maCT) {
  if (!confirm(`Xác nhận xóa vĩnh viễn công trình ${maCT}?\n(Chỉ xóa được khi chưa xuất kho, chưa thu tiền và chưa phát sinh chi phí).`)) return;
  showLoader('Đang xóa công trình...');
  try {
    await apiCall('deleteCongTrinh', { MaCT: maCT }, { isWrite: true });
    toast(`Đã xóa công trình ${maCT}`, 'success');
    closeModal();
    renderTabCongTrinh();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    hideLoader();
  }
}

function onPickCtCustomer_(maKH) {
  const k = STATE.khachHang.find((x) => x.MaKH === maKH);
  if (k) {
    CT_FORM.maKH = k.MaKH; CT_FORM.tenKH = k.TenKH;
    CT_FORM.sdt = k.SDT || ''; CT_FORM.diaChi = CT_FORM.diaChi || k.DiaChi || '';
  }
}

function addCtItemVt_() {
  const ma = document.getElementById('ct-pick-vt').value;
  if (!ma) return;
  const v = STATE.vatTu.find((x) => x.MaVT === ma);
  if (!v) return;
  CT_FORM.items.push({ MaBGCT: '', MaVT: v.MaVT, TenVT: v.TenVT, DonViTinh: v.DonViTinh, LaHangMucCong: false, SL_BaoGia: 1, DonGia: Number(v.GiaBanLe || 0), SL_DaGiu: 0, SL_DaXuat: 0 });
  document.getElementById('ct-pick-vt').value = '';
  renderCtQuoteList_();
}

function renderCtQuoteList_() {
  const box = document.getElementById('ct-quote-list');
  if (!box) return;
  const canEdit = ['GIAM_DOC', 'KE_TOAN', 'KINH_DOANH'].includes(STATE.user.vaiTro) && (!CT_FORM.khoaSua || STATE.user.vaiTro === 'GIAM_DOC');
  if (!CT_FORM.items.length) {
    box.innerHTML = `<div class="p-3 text-center text-slate-400 border border-dashed rounded-xl">Chưa có hạng mục báo giá.</div>`;
    renderCtSummary_();
    return;
  }
  box.innerHTML = CT_FORM.items.map((it, idx) => `
    <div class="p-2 rounded-lg border bg-white space-y-1.5">
      <div class="flex justify-between gap-2">
        <div class="font-bold text-slate-800">${escHtml(it.TenVT)} <span class="text-[10px] font-normal text-slate-400">(Giữ: ${fmtNum(it.SL_DaGiu)} · Xuất: ${fmtNum(it.SL_DaXuat)})</span></div>
        ${canEdit && it.SL_DaXuat <= 0 ? `<button type="button" onclick="CT_FORM.items.splice(${idx},1); renderCtQuoteList_();" class="text-red-500 font-bold">Xóa</button>` : ''}
      </div>
      <div class="grid grid-cols-12 gap-2">
        <div class="col-span-3"><input type="number" step="0.01" value="${it.SL_BaoGia}" ${!canEdit ? 'disabled' : ''} oninput="CT_FORM.items[${idx}].SL_BaoGia=Number(this.value)||0; renderCtSummary_();" class="w-full px-2 py-1 rounded border text-center" /></div>
        <div class="col-span-5"><input type="text" inputmode="numeric" value="${fmtMoneyInputVal(it.DonGia)}" ${!canEdit ? 'disabled' : ''} oninput="handleMoneyInputLive(this); CT_FORM.items[${idx}].DonGia=parseMoneyInput(this.value); renderCtSummary_();" class="w-full px-2 py-1 rounded border text-right" /></div>
        <div class="col-span-4 text-right pt-1 font-bold" id="ct-bg-line-${idx}">${fmtMoney(it.SL_BaoGia * it.DonGia)}</div>
      </div>
    </div>`).join('');
  renderCtSummary_();
}

function renderCtSummary_() {
  let sum = 0;
  CT_FORM.items.forEach((it, idx) => {
    const tt = Math.round((Number(it.SL_BaoGia) || 0) * (Number(it.DonGia) || 0));
    sum += tt;
    const el = document.getElementById('ct-bg-line-' + idx);
    if (el) el.textContent = fmtMoney(tt);
  });
  const vat = CT_FORM.layVAT ? Math.round(sum * CT_FORM.thueSuatVAT / 100) : 0;
  const box = document.getElementById('ct-summary-box');
  if (box) box.innerHTML = `<div class="flex justify-between"><span>Tổng báo giá chưa VAT:</span><strong>${fmtMoney(sum)}</strong></div>${CT_FORM.layVAT ? `<div class="flex justify-between text-sky-300"><span>VAT (${CT_FORM.thueSuatVAT}%):</span><span>${fmtMoney(vat)}</span></div>` : ''}<div class="flex justify-between text-sm font-extrabold border-t border-slate-700 pt-1"><span>TỔNG HỢP ĐỒNG:</span><span class="text-sky-300">${fmtMoney(sum + vat)}</span></div>`;
}

async function uploadCtImage_(input) {
  const file = input.files?.[0];
  if (!file) return;
  showLoader('Đang nén & tải ảnh công trình...');
  try {
    const comp = await compressImageFile(file);
    const res = await apiCall('uploadImage', { base64: comp.base64, fileName: `CT_${CT_FORM.maCT || 'NEW'}_${comp.fileName}`, mimeType: comp.mimeType }, { isWrite: true });
    CT_FORM.imgs.push({ fileId: res.fileId, fileName: res.fileName });
    renderCongTrinhModalContent_();
    toast(`Đã tải ảnh (${comp.sizeKB}KB)! Nhớ bấm Lưu để ghi nhận.`, 'success');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

async function removeCtImage_(idx) {
  if (!confirm('Xóa ảnh này khỏi công trình (đưa vào Thùng rác Drive)?')) return;
  const img = CT_FORM.imgs[idx];
  if (img && img.fileId) {
    try { await apiCall('deleteImage', { fileId: img.fileId }, { isWrite: true }); } catch (e) {}
  }
  CT_FORM.imgs.splice(idx, 1);
  renderCongTrinhModalContent_();
}

async function submitCongTrinh_() {
  if (!CT_FORM.tenCT.trim()) return toast('Nhập tên công trình.', 'error');
  const ctOld = CT_FORM.maCT ? STATE.congTrinh.find((x) => x.MaCT === CT_FORM.maCT) : null;
  const oldStarted = ctOld && ['DA_CHOT_GIU_HANG', 'DANG_THI_CONG', 'NGHIEM_THU', 'HOAN_THANH'].includes(ctOld.TrangThaiTienDo);
  if (!CT_FORM.khoaSua && !oldStarted && CT_FORM.tienDo === 'DA_CHOT_GIU_HANG' && CT_FORM.items.some((x) => !x.LaHangMucCong)) {
    return toast('Để giữ hàng trong kho, hãy chọn "Khảo sát / Báo giá", bấm Lưu rồi bấm nút "Chốt BG & Giữ hàng".', 'error');
  }
  showLoader('Đang lưu công trình...');
  try {
    const res = await apiCall('saveCongTrinh', {
      MaCT: CT_FORM.maCT, TenCongTrinh: CT_FORM.tenCT, MaKH: CT_FORM.maKH, TenKH: CT_FORM.tenKH,
      SDT: CT_FORM.sdt, DiaChiLapDat: CT_FORM.diaChi, NgayHenLap: CT_FORM.ngayHenLap,
      TrangThaiTienDo: CT_FORM.tienDo, LayHoaDonVAT: CT_FORM.layVAT, ThueSuatVAT: CT_FORM.thueSuatVAT,
      DanhSachAnh: CT_FORM.imgs, GhiChu: CT_FORM.ghiChu, items: CT_FORM.items
    }, { isWrite: true });
    toast('Đã lưu công trình: ' + res.MaCT, 'success');
    closeModal();
    renderTabCongTrinh('DANH_SACH');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

async function submitCtKyThuat_() {
  showLoader('Đang lưu ảnh & tiến độ...');
  try {
    await apiCall('updateCongTrinhKyThuat', { MaCT: CT_FORM.maCT, DanhSachAnh: CT_FORM.imgs, TrangThaiTienDo: CT_FORM.tienDo }, { isWrite: true });
    toast('Đã cập nhật tiến độ & ảnh công trình!', 'success');
    closeModal();
    renderTabCongTrinh('DANH_SACH');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

async function chotGiuHangCT_(maCT) {
  if (!confirm('Chốt báo giá, KHÓA sửa báo giá và GIỮ HÀNG trong kho cho công trình này?')) return;
  showLoader('Đang giữ hàng...');
  try {
    await apiCall('chotGiuHangCongTrinh', { MaCT: maCT }, { isWrite: true });
    toast('Đã chốt & giữ hàng thành công!', 'success');
    closeModal();
    renderTabCongTrinh('DANH_SACH');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

async function toggleLockBaoGia_(maCT, khoa) {
  showLoader('Đang cập nhật khóa...');
  try {
    await apiCall('moKhoaBaoGia', { MaCT: maCT, Khoa: khoa }, { isWrite: true });
    toast(khoa ? 'Đã khóa báo giá.' : 'Đã mở khóa sửa báo giá!', 'success');
    closeModal();
    renderTabCongTrinh('DANH_SACH');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

// ============================================================================
// XUAT KHO CONG TRINH NHIEU DOT
// ============================================================================

function openXuatCongTrinhModal(maCT) {
  const bgs = STATE.baoGiaChiTiet.filter((b) => b.MaCT === maCT && !(b.LaHangMucCong === true || String(b.LaHangMucCong).toUpperCase() === 'TRUE'));
  const body = `
    <div class="space-y-2.5 text-xs">
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-[11px] font-semibold">Ngày xuất</label><input id="xct-ngay" type="date" value="${todayStr()}" class="w-full px-2 py-1.5 rounded border" /></div>
        <div><label class="text-[11px] font-semibold">Người nhận (Kỹ thuật)</label><input id="xct-nguoi" placeholder="Ví dụ: Anh Tuấn KT" class="w-full px-2 py-1.5 rounded border" /></div>
      </div>
      <div class="space-y-2">
        ${bgs.map((b, i) => {
          const con = Math.max(0, Number(b.SL_BaoGia) - Number(b.SL_DaXuat || 0));
          return `
          <div class="p-2 rounded-lg border bg-slate-50 space-y-1">
            <div class="font-bold">${escHtml(b.TenVT)}</div>
            <div class="text-[10px] text-slate-500">BG: ${fmtNum(b.SL_BaoGia)} · Đang giữ: ${fmtNum(b.SL_DaGiu)} · Đã xuất: ${fmtNum(b.SL_DaXuat)} · Còn: <strong>${fmtNum(con)}</strong></div>
            <div class="grid grid-cols-2 gap-2">
              <input id="xct-sl-${i}" data-bg="${escHtml(b.MaBGCT)}" type="number" step="0.01" max="${con}" value="${con}" class="px-2 py-1 rounded border bg-white" />
              <input id="xct-sn-${i}" placeholder="Serial (cách dấu phẩy)" class="px-2 py-1 rounded border bg-white text-[11px]" />
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>`;
  openModal(`Xuất kho công trình ${maCT}`, body, `<button onclick="closeModal()" class="px-3 py-1.5 rounded bg-slate-200 text-xs">Hủy</button><button onclick="submitXuatCT_('${escHtml(maCT)}', ${bgs.length})" class="px-4 py-1.5 rounded bg-emerald-600 text-white text-xs font-bold">Xác nhận xuất kho</button>`);
}

async function submitXuatCT_(maCT, count) {
  const items = [];
  for (let i = 0; i < count; i++) {
    const slEl = document.getElementById('xct-sl-' + i);
    const sl = Number(slEl?.value || 0);
    if (sl > 0) {
      items.push({
        MaBGCT: slEl.getAttribute('data-bg'),
        SoLuongXuat: sl,
        Serials: String(document.getElementById('xct-sn-' + i)?.value || '').split(',').map((s) => s.trim()).filter(Boolean)
      });
    }
  }
  if (!items.length) return toast('Nhập ít nhất 1 vật tư có số lượng > 0.', 'error');
  showLoader('Đang xuất kho công trình...');
  try {
    const res = await apiCall('savePhieuXuatCongTrinh', { MaCT: maCT, NgayXuat: document.getElementById('xct-ngay').value, NguoiNhan: document.getElementById('xct-nguoi').value.trim(), items }, { isWrite: true });
    toast('Đã xuất kho: ' + res.MaPXCT, 'success');
    closeModal();
    renderTabCongTrinh('DANH_SACH');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

// ============================================================================
// CHI PHI TRUC TIEP & PHAN BO CHI PHI CHUNG
// ============================================================================

function openChiPhiCTModal(maCT) {
  const dmOpts = STATE.danhMucChiPhi.filter((d) => ['CONG_TRINH', 'CA_HAI'].includes(d.NhomApDung)).map((d) => `<option value="${escHtml(d.MaLoaiCP)}">${escHtml(d.TenLoaiCP)}</option>`).join('');
  const dtOpts = `<option value="">-- Không chọn đối tác --</option>` + STATE.doiTac.map((d) => `<option value="${escHtml(d.MaDT)}">${escHtml(d.TenDT)}</option>`).join('');
  const body = `
    <div class="space-y-2.5 text-xs">
      <div><label class="text-[11px] font-semibold">Loại chi phí</label><select id="cpct-loai" class="w-full px-2 py-1.5 rounded border">${dmOpts}</select></div>
      <div><label class="text-[11px] font-semibold">Nội dung chi *</label><input id="cpct-nd" placeholder="Ví dụ: Thuê thợ hàn sắt + vít nở" class="w-full px-3 py-1.5 rounded border" /></div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-[11px] font-semibold">Tiền chưa VAT (đ) *</label><input id="cpct-tien" type="text" inputmode="numeric" placeholder="Ví dụ: 1.200.000" oninput="handleMoneyInputLive(this)" class="w-full px-3 py-1.5 rounded border" /></div>
        <div><label class="text-[11px] font-semibold">Đã thanh toán ngay (đ)</label><input id="cpct-datt" type="text" inputmode="numeric" placeholder="Bỏ trống nếu nợ thợ" oninput="handleMoneyInputLive(this)" class="w-full px-3 py-1.5 rounded border" /></div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-[11px] font-semibold">Đối tác / Thợ phụ</label><select id="cpct-dt" class="w-full px-2 py-1.5 rounded border">${dtOpts}</select></div>
        <div class="flex items-end pb-1"><label class="inline-flex items-center gap-1.5 font-semibold"><input id="cpct-vat" type="checkbox" /> Có HĐ VAT (10%)</label></div>
      </div>
    </div>`;
  openModal(`Thêm chi phí trực tiếp (${maCT})`, body, `<button onclick="closeModal()" class="px-3 py-1.5 rounded bg-slate-200 text-xs">Hủy</button><button onclick="submitChiPhiCT_('${escHtml(maCT)}')" class="px-4 py-1.5 rounded bg-indigo-600 text-white text-xs font-bold">Lưu chi phí</button>`);
}

async function submitChiPhiCT_(maCT) {
  const sel = document.getElementById('cpct-loai');
  const dtSel = document.getElementById('cpct-dt');
  showLoader('Đang lưu chi phí...');
  try {
    await apiCall('saveChiPhiCongTrinh', {
      MaCT: maCT,
      MaLoaiCP: sel.value,
      TenLoaiCP: sel.options[sel.selectedIndex]?.text || '',
      MaDoiTac: dtSel.value,
      TenDoiTac: dtSel.value ? (dtSel.options[dtSel.selectedIndex]?.text || '') : '',
      NoiDung: document.getElementById('cpct-nd').value.trim(),
      TienChuaVAT: parseMoneyInput(document.getElementById('cpct-tien').value),
      DaThanhToan: parseMoneyInput(document.getElementById('cpct-datt').value),
      CoHoaDonVAT: document.getElementById('cpct-vat').checked,
      ThueSuatVAT: 10
    }, { isWrite: true });
    toast('Đã ghi nhận chi phí công trình!', 'success');
    closeModal();
    renderTabCongTrinh('DANH_SACH');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

function renderChiPhiChungView_() {
  const box = document.getElementById('ct-sub-content');
  const rows = STATE.chiPhiChung.slice().reverse();
  box.innerHTML = `
    <div class="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
      <table class="w-full text-xs text-left">
        <thead class="bg-slate-50 border-b"><tr><th class="px-3 py-2">Mã / Ngày</th><th class="px-3 py-2">Loại / Nội dung</th><th class="px-3 py-2 text-right">Chưa VAT / Tổng</th><th class="px-3 py-2 text-right">Phân bổ</th></tr></thead>
        <tbody class="divide-y">
          ${rows.length ? rows.map((x) => `
            <tr>
              <td class="px-3 py-2"><strong>${escHtml(x.MaCPC)}</strong><div class="text-[10px] text-slate-400">${escHtml(String(x.NgayChi).substring(0, 10))}</div></td>
              <td class="px-3 py-2"><div class="font-semibold">${escHtml(x.TenLoaiCP)}</div><div class="text-[11px] text-slate-500">${escHtml(x.NoiDung)}</div></td>
              <td class="px-3 py-2 text-right"><strong>${fmtMoney(x.TienChuaVAT)}</strong><div class="text-[10px] text-slate-400">Tổng: ${fmtMoney(x.TongTien)}</div></td>
              <td class="px-3 py-2 text-right">${x.TrangThaiPhanBo === 'DA_PHAN_BO' ? `<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-semibold">Đã phân bổ</span>` : `<button onclick="openPhanBoModal('${escHtml(x.MaCPC)}')" class="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-semibold">Phân bổ</button>`}</td>
            </tr>`).join('') : `<tr><td colspan="4" class="py-6 text-center text-slate-400">Chưa có chi phí chung.</td></tr>`}
        </tbody>
      </table>
    </div>`;
}

function openChiPhiChungModal() {
  const dmOpts = STATE.danhMucChiPhi.filter((d) => ['CHI_PHI_CHUNG', 'CA_HAI'].includes(d.NhomApDung)).map((d) => `<option value="${escHtml(d.MaLoaiCP)}">${escHtml(d.TenLoaiCP)}</option>`).join('');
  const body = `
    <div class="space-y-2.5 text-xs">
      <div><label class="text-[11px] font-semibold">Loại chi phí chung</label><select id="cpc-loai" class="w-full px-2 py-1.5 rounded border">${dmOpts}</select></div>
      <div><label class="text-[11px] font-semibold">Nội dung *</label><input id="cpc-nd" placeholder="Ví dụ: Tiền xăng xe & giao hàng tháng 12" class="w-full px-3 py-1.5 rounded border" /></div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-[11px] font-semibold">Số tiền chưa VAT (đ) *</label><input id="cpc-tien" type="text" inputmode="numeric" placeholder="Ví dụ: 3.000.000" oninput="handleMoneyInputLive(this)" class="w-full px-3 py-1.5 rounded border" /></div>
        <div><label class="text-[11px] font-semibold">Số hóa đơn VAT</label><input id="cpc-hd" placeholder="Tùy chọn" class="w-full px-3 py-1.5 rounded border" /></div>
      </div>
      <label class="inline-flex items-center gap-1.5 font-semibold"><input id="cpc-vat" type="checkbox" /> Có hóa đơn VAT đầu vào (10%)</label>
    </div>`;
  openModal('Tập hợp chi phí chung', body, `<button onclick="closeModal()" class="px-3 py-1.5 rounded bg-slate-200 text-xs">Hủy</button><button onclick="submitChiPhiChung_()" class="px-4 py-1.5 rounded bg-amber-600 text-white text-xs font-bold">Lưu chi phí chung</button>`);
}

async function submitChiPhiChung_() {
  const sel = document.getElementById('cpc-loai');
  showLoader('Đang lưu chi phí chung...');
  try {
    await apiCall('saveChiPhiChung', {
      MaLoaiCP: sel.value,
      TenLoaiCP: sel.options[sel.selectedIndex]?.text || '',
      NoiDung: document.getElementById('cpc-nd').value.trim(),
      TienChuaVAT: parseMoneyInput(document.getElementById('cpc-tien').value),
      SoHoaDon: document.getElementById('cpc-hd').value.trim(),
      CoHoaDonVAT: document.getElementById('cpc-vat').checked,
      ThueSuatVAT: 10
    }, { isWrite: true });
    toast('Đã lưu chi phí chung!', 'success');
    closeModal();
    renderTabCongTrinh('CP_CHUNG');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

function openPhanBoModal(maCPC) {
  const cpc = STATE.chiPhiChung.find((x) => x.MaCPC === maCPC);
  if (!cpc) return;
  const activeCT = STATE.congTrinh.filter((c) => c.TrangThaiTienDo !== 'HUY');
  const body = `
    <div class="space-y-3 text-xs">
      <div class="p-2.5 rounded-lg bg-amber-50 border border-amber-200">Cần phân bổ: <strong>${fmtMoney(cpc.TienChuaVAT)}</strong> (${escHtml(cpc.NoiDung)})</div>
      <div><label class="text-[11px] font-semibold">Phương pháp phân bổ</label><select id="pb-method" onchange="document.querySelectorAll('.pb-manual-inp').forEach(el=>el.classList.toggle('hidden', this.value!=='NHAP_TAY'))" class="w-full px-2 py-1.5 rounded border"><option value="DOANH_THU">Tự động theo tỷ lệ Doanh thu</option><option value="NHAP_TAY">Nhập số tiền tay cho từng CT</option></select></div>
      <div class="space-y-1.5 max-h-64 overflow-y-auto">
        ${activeCT.map((c) => `<div class="flex items-center justify-between gap-2 p-2 rounded border bg-white"><label class="flex items-center gap-2 flex-1 min-w-0"><input type="checkbox" class="pb-chk" value="${escHtml(c.MaCT)}" checked /><span class="truncate font-medium">${escHtml(c.TenCongTrinh)} (${fmtMoney(c.TongTienHangChuaVAT)})</span></label><input type="text" inputmode="numeric" data-ct="${escHtml(c.MaCT)}" placeholder="Số tiền đ" oninput="handleMoneyInputLive(this)" class="pb-manual-inp hidden w-28 px-2 py-1 rounded border text-right" /></div>`).join('')}
      </div>
    </div>`;
  openModal(`Phân bổ chi phí chung ${maCPC}`, body, `<button onclick="closeModal()" class="px-3 py-1.5 rounded bg-slate-200 text-xs">Hủy</button><button onclick="submitPhanBo_('${escHtml(maCPC)}')" class="px-4 py-1.5 rounded bg-emerald-600 text-white text-xs font-bold">Thực hiện phân bổ</button>`);
}

async function submitPhanBo_(maCPC) {
  const method = document.getElementById('pb-method').value;
  const targets = [];
  document.querySelectorAll('.pb-chk:checked').forEach((chk) => {
    const inp = document.querySelector(`.pb-manual-inp[data-ct="${chk.value}"]`);
    targets.push({ MaCT: chk.value, SoTien: method === 'NHAP_TAY' ? parseMoneyInput(inp?.value || 0) : 0 });
  });
  if (!targets.length) return toast('Chọn ít nhất 1 công trình.', 'error');
  showLoader('Đang phân bổ chi phí chung...');
  try {
    await apiCall('phanBoChiPhiChung', { MaCPC: maCPC, PhuongPhapPhanBo: method, targets }, { isWrite: true });
    toast('Đã phân bổ chi phí chung & tính lại Lãi ròng!', 'success');
    closeModal();
    renderTabCongTrinh('CP_CHUNG');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

// ============================================================================
// APP.JS - PHAN 5: TAB THU/CHI & CONG NO + TAB BAO HANH & LICH LAP
// ============================================================================

let TC_SUBTAB = 'QUY';
const BH_IMG_STATE = { fileId: '', oldFileId: '' };

async function renderTabThuChi(subTab = TC_SUBTAB) {
  TC_SUBTAB = subTab;
  const container = document.getElementById('main-content');
  const hasCache = !!_LOADED_TABS.THU_CHI;

  const drawThuChiUI = (syncing) => {
    const pendingCount = STATE.thuChi.filter((t) => t.TrangThai === 'CHO_DUYET').length;
    container.innerHTML = `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h2 class="text-base font-bold text-slate-900">Thu/Chi &amp; Công nợ</h2>
            <span id="tc-sync-badge" class="text-[11px] text-sky-600 ${syncing ? '' : 'hidden'}">⟳ Đang đồng bộ...</span>
          </div>
          <button onclick="openThuChiModal()" class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold">+ Lập phiếu ${canSeeFinance() ? 'Thu/Chi' : 'báo Thu'}</button>
        </div>
        <div class="flex gap-1.5 overflow-x-auto no-scrollbar">
          <button onclick="renderTabThuChi('QUY')" class="px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ${TC_SUBTAB === 'QUY' ? 'bg-slate-900 text-white' : 'bg-white border text-slate-600'}">Quỹ &amp; Duyệt VietQR <span id="tc-pending-lbl">${pendingCount > 0 ? `(${pendingCount})` : ''}</span></button>
          <button onclick="renderTabThuChi('PHAI_THU')" class="px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ${TC_SUBTAB === 'PHAI_THU' ? 'bg-slate-900 text-white' : 'bg-white border text-slate-600'}">Công nợ phải thu</button>
          ${canSeeFinance() ? `<button onclick="renderTabThuChi('PHAI_TRA')" class="px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ${TC_SUBTAB === 'PHAI_TRA' ? 'bg-slate-900 text-white' : 'bg-white border text-slate-600'}">Công nợ phải trả</button>` : ''}
        </div>
        <div id="tc-sub-content"></div>
      </div>`;
    if (TC_SUBTAB === 'PHAI_THU') renderCongNoPhaiThuView_();
    else if (TC_SUBTAB === 'PHAI_TRA' && canSeeFinance()) renderCongNoPhaiTraView_();
    else renderQuyThuChiView_();
  };

  if (hasCache) {
    drawThuChiUI(true);
  } else {
    container.innerHTML = `<div class="py-10 text-center text-slate-400 text-sm">Đang tải Thu/Chi &amp; Công nợ...</div>`;
  }

  try {
    const calls = [
      apiCall('getThuChiData', {}),
      apiCall('getDanhMucKho', {}),
      apiCall('getBanLeData', {}),
      apiCall('getCongTrinhData', {})
    ];
    if (canSeeFinance()) calls.push(apiCall('getKhoData', {}));
    const res = await Promise.all(calls);
    STATE.thuChi = res[0].thuChi || [];
    STATE.khachHang = res[1].khachHang || [];
    STATE.doiTac = res[1].doiTac || [];
    STATE.donBanLe = res[2].donBanLe || [];
    STATE.congTrinh = res[3].congTrinh || [];
    if (canSeeFinance()) {
      STATE.chiPhiCongTrinh = res[3].chiPhiCongTrinh || [];
      if (res[4]) STATE.phieuNhap = res[4].phieuNhap || [];
    }
    _LOADED_TABS.THU_CHI = true;

    if (STATE.activeTab === 'THU_CHI') {
      const subEl = document.getElementById('tc-sub-content');
      const isTyping = subEl && subEl.contains(document.activeElement) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
      if (hasCache && subEl) {
        const pendingCount = STATE.thuChi.filter((t) => t.TrangThai === 'CHO_DUYET').length;
        const lbl = document.getElementById('tc-pending-lbl');
        if (lbl) lbl.textContent = pendingCount > 0 ? `(${pendingCount})` : '';
        if (!isTyping) {
          if (TC_SUBTAB === 'PHAI_THU') renderCongNoPhaiThuView_();
          else if (TC_SUBTAB === 'PHAI_TRA' && canSeeFinance()) renderCongNoPhaiTraView_();
          else renderQuyThuChiView_();
        }
        document.getElementById('tc-sync-badge')?.classList.add('hidden');
      } else {
        drawThuChiUI(false);
      }
    }
  } catch (err) {
    if (!hasCache) {
      container.innerHTML = `<div class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-xs">Lỗi: ${escHtml(err.message)}</div>`;
    } else {
      document.getElementById('tc-sync-badge')?.classList.add('hidden');
    }
  }
}

function renderQuyThuChiView_() {
  const box = document.getElementById('tc-sub-content');
  const allRows = STATE.thuChi.slice().reverse();
  const rows = allRows.slice(0, getViewLimit_('THU_CHI'));
  box.innerHTML = `
    <div class="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
      <table class="w-full text-xs text-left">
        <thead class="bg-slate-50 border-b text-slate-600">
          <tr><th class="px-3 py-2.5">Mã / Ngày</th><th class="px-3 py-2.5">Nội dung / Đối tượng</th><th class="px-3 py-2.5 text-right">Số tiền</th><th class="px-3 py-2.5 text-center">Trạng thái</th><th class="px-3 py-2.5 text-right">Thao tác</th></tr>
        </thead>
        <tbody class="divide-y">
          ${rows.length ? rows.map((t) => {
            const isThu = t.LoaiGD === 'THU';
            const badge = t.TrangThai === 'DA_DUYET' ? 'bg-emerald-100 text-emerald-700' : (t.TrangThai === 'TU_CHOI' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800');
            const isPending = t.TrangThai === 'CHO_DUYET';
            const canEdit = isPending && !String(t.RequestID || '').endsWith('_TC') && (canSeeFinance() || String(t.NguoiTao).toLowerCase().trim() === STATE.user.email);
            return `
            <tr>
              <td class="px-3 py-2.5"><strong>${escHtml(t.MaTC)}</strong><div class="text-[10px] text-slate-400">${escHtml(String(t.NgayGiaoDich).substring(0, 10))}</div></td>
              <td class="px-3 py-2.5"><div class="font-medium text-slate-800">${escHtml(t.NoiDung)}</div><div class="text-[10px] text-slate-500">${escHtml(t.TenDoiTuong || '')} · ${escHtml(t.HinhThuc)} ${t.MaThamChieu ? '· ' + escHtml(t.MaThamChieu) : ''}</div></td>
              <td class="px-3 py-2.5 text-right font-bold whitespace-nowrap ${isThu ? 'text-emerald-700' : 'text-rose-600'}">${isThu ? '+' : '-'}${fmtMoney(t.SoTien)}</td>
              <td class="px-3 py-2.5 text-center"><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${badge}">${escHtml(t.TrangThai)}</span></td>
              <td class="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                ${canEdit ? `<button onclick="openThuChiModal('','','',0,'','','${escHtml(t.MaTC)}')" class="px-2 py-1 rounded bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">Sửa</button>` : ''}
                ${isPending && canSeeFinance() ? `
                  <button onclick="duyetPhieuThuChi_('${escHtml(t.MaTC)}','DA_DUYET')" class="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold">Duyệt</button>
                  <button onclick="duyetPhieuThuChi_('${escHtml(t.MaTC)}','TU_CHOI')" class="px-2 py-1 rounded bg-red-100 text-red-700 text-[10px] font-bold">Từ chối</button>
                ` : (!canEdit ? '—' : '')}
              </td>
            </tr>`;
          }).join('') + renderLoadMoreTr_('THU_CHI', allRows.length, rows.length, 5, 'renderQuyThuChiView_') : `<tr><td colspan="5" class="py-8 text-center text-slate-400">Chưa có phiếu thu/chi.</td></tr>`}
        </tbody>
      </table>
    </div>`;
}

function renderCongNoPhaiThuView_() {
  const box = document.getElementById('tc-sub-content');
  const items = [];
  (STATE.congTrinh || []).forEach((c) => {
    if (c.TrangThaiTienDo !== 'HUY' && Number(c.ConPhaiThu) > 0) {
      items.push({
        ma: c.MaCT,
        tenCT: c.TenCongTrinh || '',
        maKH: c.MaKH || '',
        tenKH: getLatestKhName_(c.MaKH, c.TenKH),
        sdt: c.SDT || '',
        no: Number(c.ConPhaiThu),
        loai: 'Công trình',
        nhomGD: 'CONG_TRINH',
        trangThai: (typeof TIEN_DO_LABELS !== 'undefined' && TIEN_DO_LABELS[c.TrangThaiTienDo]) ? TIEN_DO_LABELS[c.TrangThaiTienDo] : (c.TrangThaiTienDo || '')
      });
    }
  });
  (STATE.donBanLe || []).forEach((d) => {
    if (d.TrangThai === 'DA_CHOT' && Number(d.ConNo) > 0) {
      items.push({
        ma: d.MaDon,
        tenCT: 'Đơn bán lẻ',
        maKH: d.MaKH || '',
        tenKH: getLatestKhName_(d.MaKH, d.TenKH),
        sdt: d.SDT || '',
        no: Number(d.ConNo),
        loai: 'Bán lẻ',
        nhomGD: 'BAN_LE',
        trangThai: 'Đã chốt'
      });
    }
  });

  const isKD = STATE.user.vaiTro === 'KINH_DOANH';
  const khList = !isKD ? (STATE.khachHang || []).filter((k) => Number(k.CongNoPhaiThu || 0) > 0) : [];

  box.innerHTML = `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl border overflow-x-auto">
        <div class="px-3 py-2 bg-slate-50 border-b font-bold text-xs text-slate-800">Chi tiết Công trình &amp; Đơn hàng còn phải thu (${items.length})</div>
        <table class="w-full text-xs text-left">
          <thead class="bg-slate-50 border-b text-slate-600">
            <tr>
              <th class="px-3 py-2">Mã / Tiến độ</th>
              <th class="px-3 py-2">Khách hàng / Công trình</th>
              <th class="px-3 py-2 text-right">Còn phải thu</th>
              <th class="px-3 py-2 text-right">Thu tiền</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            ${items.length ? items.map((x) => `
              <tr>
                <td class="px-3 py-2 whitespace-nowrap">
                  <strong>${escHtml(x.ma)}</strong>
                  <div class="text-[10px] text-sky-700 font-semibold">${escHtml(x.trangThai)}</div>
                </td>
                <td class="px-3 py-2">
                  <div class="font-semibold text-slate-800">${escHtml(x.tenKH)} ${x.sdt ? '· ' + escHtml(x.sdt) : ''}</div>
                  <div class="text-[10px] text-slate-500">${escHtml(x.tenCT)}</div>
                </td>
                <td class="px-3 py-2 text-right font-bold text-red-600 whitespace-nowrap">${fmtMoney(x.no)}</td>
                <td class="px-3 py-2 text-right whitespace-nowrap">
                  <button onclick="openThuChiModal('THU','${escHtml(x.maKH)}','${escHtml(x.tenKH)}',${x.no},'${escHtml(x.ma)}','${x.nhomGD}')" class="px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-[11px]">Thu tiền</button>
                </td>
              </tr>`).join('') : `<tr><td colspan="4" class="py-6 text-center text-slate-400">Không có công trình hay đơn hàng nào còn nợ.</td></tr>`}
          </tbody>
        </table>
      </div>

      ${!isKD && khList.length ? `
      <div class="bg-white rounded-2xl border overflow-x-auto">
        <div class="px-3 py-2 bg-slate-50 border-b font-bold text-xs text-slate-700">Tổng hợp công nợ theo Khách hàng (${khList.length})</div>
        <table class="w-full text-xs text-left">
          <thead class="bg-slate-50 border-b text-slate-600"><tr><th class="px-3 py-2">Khách hàng</th><th class="px-3 py-2">SĐT / Nhóm</th><th class="px-3 py-2 text-right">Tổng phải thu</th><th class="px-3 py-2 text-right">Thu nợ</th></tr></thead>
          <tbody class="divide-y">${khList.map((k) => `<tr><td class="px-3 py-2 font-bold">${escHtml(k.TenKH)}<div class="text-[10px] font-normal text-slate-400">${escHtml(k.MaKH)}</div></td><td class="px-3 py-2">${escHtml(k.SDT)} [${escHtml(k.NhomGia)}]</td><td class="px-3 py-2 text-right font-bold text-orange-600 whitespace-nowrap">${fmtMoney(k.CongNoPhaiThu)}</td><td class="px-3 py-2 text-right whitespace-nowrap"><button onclick="openThuChiModal('THU','${escHtml(k.MaKH)}','${escHtml(k.TenKH)}',${Number(k.CongNoPhaiThu)})" class="px-2 py-1 rounded bg-emerald-50 text-emerald-700 font-semibold text-[11px]">Thu tiền</button></td></tr>`).join('')}</tbody>
        </table>
      </div>` : ''}
    </div>`;
}

function renderCongNoPhaiTraView_() {
  const box = document.getElementById('tc-sub-content');
  const payableItems = [];

  (STATE.chiPhiCongTrinh || []).forEach((cp) => {
    const no = Number(cp.ConNo || 0);
    if (no > 0) {
      payableItems.push({
        ref: cp.MaCPCT,
        ngay: String(cp.NgayChi || '').substring(0, 10),
        loai: 'CP Công trình (' + (cp.MaCT || '') + ')',
        nhomGD: 'TRA_THO',
        maDT: cp.MaDoiTac || '',
        tenDT: cp.TenDoiTac || 'Thợ / CP nội bộ',
        noiDung: (cp.TenLoaiCP ? cp.TenLoaiCP + ': ' : '') + (cp.NoiDung || ''),
        tong: Number(cp.TongTien || 0),
        no: no
      });
    }
  });

  (STATE.phieuNhap || []).forEach((pn) => {
    const no = Number(pn.ConNo || 0);
    if (no > 0) {
      payableItems.push({
        ref: pn.MaPN,
        ngay: String(pn.NgayNhap || '').substring(0, 10),
        loai: 'Phiếu nhập kho',
        nhomGD: 'TRA_NCC',
        maDT: pn.MaNCC || '',
        tenDT: pn.TenNCC || 'NCC',
        noiDung: pn.SoHoaDonNCC ? ('HĐ: ' + pn.SoHoaDonNCC) : 'Nhập hàng kho',
        tong: Number(pn.TongThanhToan || 0),
        no: no
      });
    }
  });

  const dtList = (STATE.doiTac || []).filter((d) => Number(d.CongNoPhaiTra || 0) > 0);

  box.innerHTML = `
    <div class="space-y-4">
      <div class="bg-white rounded-2xl border overflow-x-auto">
        <div class="px-3 py-2 bg-slate-50 border-b font-bold text-xs text-slate-800">Chi tiết Nhân công / Chi phí CT &amp; Nhập kho chưa trả (${payableItems.length})</div>
        <table class="w-full text-xs text-left">
          <thead class="bg-slate-50 border-b text-slate-600">
            <tr>
              <th class="px-3 py-2">Mã / Nguồn</th>
              <th class="px-3 py-2">Nội dung / Đối tượng</th>
              <th class="px-3 py-2 text-right">Còn phải trả</th>
              <th class="px-3 py-2 text-right">Chi trả</th>
            </tr>
          </thead>
          <tbody class="divide-y">
            ${payableItems.length ? payableItems.slice().reverse().map((x) => `
              <tr>
                <td class="px-3 py-2 whitespace-nowrap">
                  <strong>${escHtml(x.ref)}</strong>
                  <div class="text-[10px] text-slate-500">${escHtml(x.loai)}</div>
                </td>
                <td class="px-3 py-2">
                  <div class="font-semibold text-slate-800">${escHtml(x.noiDung)}</div>
                  <div class="text-[10px] text-slate-500">${escHtml(x.tenDT)} · ${escHtml(x.ngay)}</div>
                </td>
                <td class="px-3 py-2 text-right font-bold text-rose-600 whitespace-nowrap">${fmtMoney(x.no)}</td>
                <td class="px-3 py-2 text-right whitespace-nowrap">
                  <button onclick="openThuChiModal('CHI','${escHtml(x.maDT)}','${escHtml(x.tenDT)}',${x.no},'${escHtml(x.ref)}','${x.nhomGD}')" class="px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-[11px]">Trả tiền</button>
                </td>
              </tr>`).join('') : `<tr><td colspan="4" class="py-6 text-center text-slate-400">Không có khoản chi phí hay phiếu nhập nào còn nợ.</td></tr>`}
          </tbody>
        </table>
      </div>

      ${dtList.length ? `
      <div class="bg-white rounded-2xl border overflow-x-auto">
        <div class="px-3 py-2 bg-slate-50 border-b font-bold text-xs text-slate-700">Tổng hợp công nợ theo Đối tác (${dtList.length})</div>
        <table class="w-full text-xs text-left">
          <thead class="bg-slate-50 border-b text-slate-600"><tr><th class="px-3 py-2">Đối tác</th><th class="px-3 py-2">Loại / SĐT</th><th class="px-3 py-2 text-right">Phải trả</th><th class="px-3 py-2 text-right">Trả nợ</th></tr></thead>
          <tbody class="divide-y">${dtList.map((d) => `<tr><td class="px-3 py-2 font-bold">${escHtml(d.TenDT)}<div class="text-[10px] font-normal text-slate-400">${escHtml(d.MaDT)}</div></td><td class="px-3 py-2">${escHtml(d.LoaiDT)} · ${escHtml(d.SDT)}</td><td class="px-3 py-2 text-right font-bold text-rose-600 whitespace-nowrap">${fmtMoney(d.CongNoPhaiTra)}</td><td class="px-3 py-2 text-right whitespace-nowrap"><button onclick="openThuChiModal('CHI','${escHtml(d.MaDT)}','${escHtml(d.TenDT)}',${Number(d.CongNoPhaiTra)})" class="px-2 py-1 rounded bg-rose-50 text-rose-700 font-semibold text-[11px]">Trả tiền</button></td></tr>`).join('')}</tbody>
        </table>
      </div>` : ''}
    </div>`;
}

function openThuChiModal(defaultLoai = 'THU', maDT = '', tenDT = '', defaultMoney = 0, defaultRef = '', defaultNhom = 'CONG_TRINH', editMaTC = '') {
  const isKD = STATE.user.vaiTro === 'KINH_DOANH';
  const editItem = editMaTC ? (STATE.thuChi || []).find((x) => x.MaTC === editMaTC) : null;

  const loaiVal = editItem ? editItem.LoaiGD : (defaultLoai || 'THU');
  const nhomVal = editItem ? editItem.NhomGD : (defaultNhom || 'CONG_TRINH');
  const refVal = editItem ? (editItem.MaThamChieu || '') : (defaultRef || '');
  const ngayVal = editItem ? String(editItem.NgayGiaoDich || '').substring(0, 10) : todayStr();
  const maDtVal = editItem ? (editItem.MaDoiTuong || '') : (maDT || '');
  const tenDtVal = editItem ? (editItem.TenDoiTuong || '') : (tenDT || '');
  const tienVal = editItem ? Number(editItem.SoTien || 0) : (defaultMoney || 0);
  const htVal = editItem ? (editItem.HinhThuc || 'CHUYEN_KHOAN_VIETQR') : 'CHUYEN_KHOAN_VIETQR';
  const ndVal = editItem ? (editItem.NoiDung || '') : '';

  const body = `
    <div class="space-y-2.5 text-xs">
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-[11px] font-semibold mb-1">Loại phiếu</label>
          <select id="tc-loai" ${isKD ? 'disabled' : ''} onchange="previewTcVietQr_()" class="w-full px-2 py-1.5 rounded border">
            <option value="THU" ${loaiVal === 'THU' ? 'selected' : ''}>Phiếu Thu</option>
            ${!isKD ? `<option value="CHI" ${loaiVal === 'CHI' ? 'selected' : ''}>Phiếu Chi</option>` : ''}
          </select>
        </div>
        <div>
          <label class="block text-[11px] font-semibold mb-1">Nhóm giao dịch</label>
          <select id="tc-nhom" onchange="refreshTcRefOptions_()" class="w-full px-2 py-1.5 rounded border">
            <option value="CONG_TRINH" ${nhomVal === 'CONG_TRINH' ? 'selected' : ''}>Công trình</option>
            <option value="BAN_LE" ${nhomVal === 'BAN_LE' ? 'selected' : ''}>Bán lẻ</option>
            <option value="TRA_NCC" ${nhomVal === 'TRA_NCC' ? 'selected' : ''}>Trả NCC</option>
            <option value="TRA_THO" ${nhomVal === 'TRA_THO' ? 'selected' : ''}>Trả thợ ngoài</option>
            <option value="KHAC" ${nhomVal === 'KHAC' ? 'selected' : ''}>Khác</option>
          </select>
        </div>
      </div>

      <div id="tc-ref-picker-wrap">
        <label class="block text-[11px] font-semibold mb-1">Chọn nhanh từ dữ liệu <span id="tc-ref-loading" class="text-sky-600 font-normal hidden">(Đang tải danh sách...)</span></label>
        <select id="tc-ref-select" onchange="onSelectTcRef_('${escHtml(editMaTC)}')" class="w-full px-2 py-1.5 rounded border bg-sky-50/50 border-sky-200"></select>
        <div id="tc-pending-warn" class="hidden mt-1 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1"></div>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <div><label class="block text-[11px] font-semibold mb-1">Mã tham chiếu (BL/CT/PN)</label><input id="tc-ref" value="${escHtml(refVal)}" placeholder="Ví dụ: CT0001" class="w-full px-3 py-1.5 rounded border" /></div>
        <div><label class="block text-[11px] font-semibold mb-1">Ngày giao dịch</label><input id="tc-ngay" type="date" value="${escHtml(ngayVal)}" class="w-full px-3 py-1.5 rounded border" /></div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="block text-[11px] font-semibold mb-1">Mã đối tượng</label><input id="tc-madt" value="${escHtml(maDtVal)}" placeholder="KH0001 / DT0001" class="w-full px-3 py-1.5 rounded border" /></div>
        <div><label class="block text-[11px] font-semibold mb-1">Tên đối tượng</label><input id="tc-tendt" value="${escHtml(tenDtVal)}" placeholder="Ví dụ: Anh Hùng" class="w-full px-3 py-1.5 rounded border" /></div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="block text-[11px] font-semibold mb-1">Số tiền (đ) *</label><input id="tc-tien" type="text" inputmode="numeric" value="${fmtMoneyInputVal(tienVal)}" placeholder="Ví dụ: 5.000.000" oninput="handleMoneyInputLive(this); previewTcVietQr_();" class="w-full px-3 py-1.5 rounded border font-bold" /></div>
        <div>
          <label class="block text-[11px] font-semibold mb-1">Hình thức</label>
          <select id="tc-ht" onchange="previewTcVietQr_()" class="w-full px-2 py-1.5 rounded border">
            <option value="CHUYEN_KHOAN_VIETQR" ${htVal === 'CHUYEN_KHOAN_VIETQR' ? 'selected' : ''}>Chuyển khoản VietQR</option>
            <option value="TIEN_MAT" ${htVal === 'TIEN_MAT' ? 'selected' : ''}>Tiền mặt</option>
          </select>
        </div>
      </div>
      <div><label class="block text-[11px] font-semibold mb-1">Nội dung *</label><input id="tc-nd" value="${escHtml(ndVal)}" placeholder="Ví dụ: Tạm ứng / Thu tiền công trình CT0001" oninput="previewTcVietQr_()" class="w-full px-3 py-1.5 rounded border" /></div>
      ${canSeeFinance() ? `
        <label class="inline-flex items-center gap-1.5 font-semibold text-emerald-700 pt-0.5 cursor-pointer">
          <input id="tc-duyetngay" type="checkbox" /> Duyệt ngay (đã nhận/chi tiền thực tế)
        </label>` : ''}
      <div id="tc-vietqr-box" class="text-center hidden pt-2"></div>
    </div>`;
  openModal(
    editItem ? `Sửa phiếu Thu/Chi: ${editItem.MaTC}` : 'Lập phiếu Thu / Chi',
    body,
    `<button onclick="closeModal()" class="px-3 py-1.5 rounded bg-slate-200 text-xs">Hủy</button><button onclick="submitThuChi_('${escHtml(editMaTC)}')" class="px-4 py-1.5 rounded bg-sky-600 text-white text-xs font-bold">${editItem ? 'Cập nhật phiếu' : 'Lưu phiếu'}</button>`
  );
  refreshTcRefOptions_(refVal, editMaTC);
  ensureTcLookupData_(editMaTC);
  previewTcVietQr_();
}

async function ensureTcLookupData_(editMaTC = '') {
  const needCT = !_LOADED_TABS.CONG_TRINH && !(STATE.congTrinh && STATE.congTrinh.length);
  const needBL = !_LOADED_TABS.BAN_LE && !(STATE.donBanLe && STATE.donBanLe.length);
  const needKho = (!STATE.user || !['KINH_DOANH'].includes(STATE.user.vaiTro)) ? (!_LOADED_TABS.KHO && !(STATE.phieuNhap && STATE.phieuNhap.length)) : false;
  if (!needCT && !needBL && !needKho) return;

  document.getElementById('tc-ref-loading')?.classList.remove('hidden');
  try {
    const jobs = [];
    if (needCT) jobs.push(apiCall('getCongTrinhData', {}).then((r) => { STATE.congTrinh = r.congTrinh || []; _LOADED_TABS.CONG_TRINH = true; }));
    if (needBL) jobs.push(apiCall('getBanLeData', {}).then((r) => { STATE.donBanLe = r.donBanLe || []; _LOADED_TABS.BAN_LE = true; }));
    if (needKho) jobs.push(apiCall('getKhoData', {}).then((r) => { STATE.phieuNhap = r.phieuNhap || []; }));
    await Promise.all(jobs);
    refreshTcRefOptions_('', editMaTC);
  } catch (e) {} finally {
    document.getElementById('tc-ref-loading')?.classList.add('hidden');
  }
}

function getLatestKhName_(maKH, fallbackName) {
  if (maKH && STATE.khachHang && STATE.khachHang.length) {
    const kh = STATE.khachHang.find((k) => k.MaKH === maKH);
    if (kh && kh.TenKH) return kh.TenKH;
  }
  return fallbackName || '';
}

function getPendingThuByRef_(ref, excludeMaTC = '') {
  if (!ref) return 0;
  return (STATE.thuChi || [])
    .filter((t) => t.TrangThai === 'CHO_DUYET' && t.LoaiGD === 'THU' && String(t.MaThamChieu || '').trim() === ref && t.MaTC !== excludeMaTC)
    .reduce((s, t) => s + (Number(t.SoTien) || 0), 0);
}

function refreshTcRefOptions_(preselectRef = '', editMaTC = '') {
  const sel = document.getElementById('tc-ref-select');
  const wrap = document.getElementById('tc-ref-picker-wrap');
  const nhom = document.getElementById('tc-nhom')?.value || 'CONG_TRINH';
  if (!sel || !wrap) return;

  let opts = [];
  if (nhom === 'CONG_TRINH') {
    const list = (STATE.congTrinh || []).filter((c) => c.TrangThaiTienDo !== 'HUY').slice().sort((a, b) => (Number(b.ConPhaiThu || 0) > 0 ? 1 : 0) - (Number(a.ConPhaiThu || 0) > 0 ? 1 : 0));
    opts = list.map((c) => {
      const no = Number(c.ConPhaiThu || 0);
      const pending = getPendingThuByRef_(c.MaCT, editMaTC);
      const tenKH = getLatestKhName_(c.MaKH, c.TenKH);
      const goiY = Math.max(0, no - pending);
      return {
        ref: c.MaCT,
        maDT: c.MaKH || '',
        tenDT: tenKH,
        money: goiY,
        pending: pending,
        note: `Thu tiền công trình ${c.MaCT} - ${c.TenCongTrinh}`,
        label: `${c.MaCT} · ${c.TenCongTrinh} (${tenKH || '—'})${no > 0 ? ' — Còn thu: ' + fmtMoney(no) : ' — Đã thu đủ'}${pending > 0 ? ' [Chờ duyệt: ' + fmtMoney(pending) + ']' : ''}`
      };
    });
  } else if (nhom === 'BAN_LE') {
    const list = (STATE.donBanLe || []).slice().reverse().sort((a, b) => (Number(b.ConNo || 0) > 0 ? 1 : 0) - (Number(a.ConNo || 0) > 0 ? 1 : 0));
    opts = list.map((d) => {
      const no = Number(d.ConNo || 0);
      const pending = getPendingThuByRef_(d.MaDon, editMaTC);
      const tenKH = getLatestKhName_(d.MaKH, d.TenKH);
      return {
        ref: d.MaDon,
        maDT: d.MaKH || '',
        tenDT: tenKH,
        money: Math.max(0, no - pending),
        pending: pending,
        note: `Thu nợ đơn bán lẻ ${d.MaDon}`,
        label: `${d.MaDon} · ${tenKH || 'Khách lẻ'}${no > 0 ? ' — Nợ: ' + fmtMoney(no) : ' — Đủ'}${pending > 0 ? ' [Chờ duyệt: ' + fmtMoney(pending) + ']' : ''}`
      };
    });
  } else if (nhom === 'TRA_NCC') {
    const pnList = (STATE.phieuNhap || []).slice().reverse().sort((a, b) => (Number(b.ConNo || 0) > 0 ? 1 : 0) - (Number(a.ConNo || 0) > 0 ? 1 : 0));
    opts = pnList.map((p) => {
      const no = Number(p.ConNo || 0);
      return {
        ref: p.MaPN,
        maDT: p.MaNCC || '',
        tenDT: p.TenNCC || '',
        money: no > 0 ? no : 0,
        pending: 0,
        note: `Thanh toán phiếu nhập ${p.MaPN}`,
        label: `${p.MaPN} · ${p.TenNCC || 'NCC'}${no > 0 ? ' — Nợ: ' + fmtMoney(no) : ' — Đủ'}`
      };
    });
  } else if (nhom === 'TRA_THO') {
    const cpNoList = (STATE.chiPhiCongTrinh || []).filter((cp) => Number(cp.ConNo || 0) > 0).map((cp) => ({
      ref: cp.MaCPCT,
      maDT: cp.MaDoiTac || '',
      tenDT: cp.TenDoiTac || 'Thợ / CP CT',
      money: Number(cp.ConNo || 0),
      pending: 0,
      note: `Chi trả ${cp.MaCPCT} CT ${cp.MaCT}`,
      label: `${cp.MaCPCT} (CT ${cp.MaCT}) · ${cp.NoiDung} — Nợ: ${fmtMoney(cp.ConNo)}`
    }));
    const thoList = (STATE.doiTac || []).filter((d) => d.LoaiDT === 'THO_PHU').map((t) => ({
      ref: '',
      maDT: t.MaDT,
      tenDT: t.TenDT,
      money: Number(t.CongNoPhaiTra || 0),
      pending: 0,
      note: `Thanh toán công thợ ${t.TenDT}`,
      label: `${t.MaDT} · ${t.TenDT}${Number(t.CongNoPhaiTra || 0) > 0 ? ' — Nợ: ' + fmtMoney(t.CongNoPhaiTra) : ''}`
    }));
    opts = cpNoList.concat(thoList);
  }

  if (nhom === 'KHAC') {
    wrap.classList.add('hidden');
    return;
  }
  wrap.classList.remove('hidden');
  window._TC_REF_OPTS = opts;
  const curRef = preselectRef || document.getElementById('tc-ref')?.value.trim() || '';
  sel.innerHTML = `<option value="">-- Chọn từ danh sách (${opts.length}) hoặc tự nhập bên dưới --</option>` +
    opts.map((o, idx) => `<option value="${idx}" ${curRef && o.ref === curRef ? 'selected' : ''}>${escHtml(o.label)}</option>`).join('');
  updateTcPendingWarn_(curRef, editMaTC);
}

function updateTcPendingWarn_(ref, editMaTC = '') {
  const warn = document.getElementById('tc-pending-warn');
  if (!warn) return;
  const pending = getPendingThuByRef_(ref, editMaTC);
  if (pending > 0) {
    warn.classList.remove('hidden');
    warn.textContent = `⚠ ${ref} đang có phiếu thu chờ duyệt (${fmtMoney(pending)}). Hãy duyệt hoặc sửa phiếu cũ để tránh tạo trùng!`;
  } else {
    warn.classList.add('hidden');
  }
}

function onSelectTcRef_(editMaTC = '') {
  const idx = document.getElementById('tc-ref-select')?.value;
  if (idx === '' || idx === undefined || !window._TC_REF_OPTS) return;
  const item = window._TC_REF_OPTS[Number(idx)];
  if (!item) return;

  document.getElementById('tc-ref').value = item.ref || '';
  if (item.maDT) document.getElementById('tc-madt').value = item.maDT;
  if (item.tenDT) document.getElementById('tc-tendt').value = item.tenDT;
  document.getElementById('tc-tien').value = item.money > 0 ? fmtMoneyInputVal(item.money) : '';
  const ndEl = document.getElementById('tc-nd');
  if (ndEl && (!ndEl.value.trim() || ndEl.dataset.auto === '1')) {
    ndEl.value = item.note || '';
    ndEl.dataset.auto = '1';
  }
  updateTcPendingWarn_(item.ref, editMaTC);
  previewTcVietQr_();
}

function previewTcVietQr_() {
  const box = document.getElementById('tc-vietqr-box');
  if (!box) return;
  const loai = document.getElementById('tc-loai')?.value;
  const ht = document.getElementById('tc-ht')?.value;
  const amt = parseMoneyInput(document.getElementById('tc-tien')?.value || 0);
  const nd = document.getElementById('tc-nd')?.value || 'Thanh toan';
  const qr = (loai === 'THU' && ht === 'CHUYEN_KHOAN_VIETQR' && amt > 0) ? buildVietQrUrl(amt, nd) : '';
  if (qr) {
    box.classList.remove('hidden');
    box.innerHTML = `<div class="text-[11px] text-slate-600 mb-1">Mã VietQR thu tiền khách hàng</div><img src="${qr}" class="w-40 mx-auto rounded-lg border" />`;
  } else {
    box.classList.add('hidden');
  }
}

async function submitThuChi_(editMaTC = '') {
  const loai = document.getElementById('tc-loai').value;
  const ref = document.getElementById('tc-ref').value.trim();
  const pending = loai === 'THU' ? getPendingThuByRef_(ref, editMaTC) : 0;
  if (pending > 0 && !confirm(`${ref} đang có phiếu thu chờ duyệt (${fmtMoney(pending)}).\nBạn có chắc chắn muốn lập thêm phiếu nữa không?`)) {
    return;
  }

  showLoader(editMaTC ? 'Đang cập nhật phiếu...' : 'Đang lưu phiếu...');
  try {
    const res = await apiCall('saveThuChi', {
      MaTC: editMaTC,
      LoaiGD: loai,
      NhomGD: document.getElementById('tc-nhom').value,
      MaThamChieu: ref,
      NgayGiaoDich: document.getElementById('tc-ngay').value,
      MaDoiTuong: document.getElementById('tc-madt').value.trim(),
      TenDoiTuong: document.getElementById('tc-tendt').value.trim(),
      SoTien: parseMoneyInput(document.getElementById('tc-tien').value),
      HinhThuc: document.getElementById('tc-ht').value,
      DuyetNgay: !!document.getElementById('tc-duyetngay')?.checked,
      NoiDung: document.getElementById('tc-nd').value.trim()
    }, { isWrite: true });
    toast(`${editMaTC ? 'Đã cập nhật' : 'Đã tạo'} phiếu ${res.MaTC} (${res.TrangThai})`, 'success');
    closeModal();
    renderTabThuChi('QUY');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

async function duyetPhieuThuChi_(maTC, status) {
  if (!confirm(`Xác nhận ${status === 'DA_DUYET' ? 'DUYỆT' : 'TỪ CHỐI'} phiếu ${maTC}?`)) return;
  showLoader('Đang xử lý...');
  try {
    await apiCall('duyetThuChi', { MaTC: maTC, TrangThai: status }, { isWrite: true });
    toast('Đã cập nhật trạng thái duyệt!', 'success');
    renderTabThuChi('QUY');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

// ============================================================================
// TAB BAO HANH & LICH LAP (CHIA RO 2 MUC: LICH LAP + TRA CUU 4-IN-1 & PHIEU BH)
// ============================================================================

async function renderTabBaoHanh() {
  const container = document.getElementById('main-content');
  const hasCache = !!_LOADED_TABS.BAO_HANH;

  const renderBhParts = () => {
    const lichLap = STATE.congTrinh.filter((c) => c.TrangThaiTienDo !== 'HOAN_THANH' && c.TrangThaiTienDo !== 'HUY');
    const canCreateBH = ['GIAM_DOC', 'KE_TOAN', 'KY_THUAT'].includes(STATE.user.vaiTro);

    const lichCountEl = document.getElementById('bh-lich-count');
    if (lichCountEl) lichCountEl.textContent = lichLap.length;

    const lichBox = document.getElementById('bh-lich-list');
    if (lichBox) {
      lichBox.innerHTML = lichLap.length ? lichLap.map((c) => `
        <div onclick="switchTab('CONG_TRINH')" class="p-3 rounded-xl bg-slate-50 border border-slate-200 hover:border-sky-400 cursor-pointer space-y-1">
          <div class="flex justify-between gap-2"><span class="text-xs font-bold text-slate-900 truncate">${escHtml(c.TenCongTrinh)}</span><span class="text-[11px] font-bold text-sky-700 shrink-0">${escHtml(c.NgayHenLap ? String(c.NgayHenLap).substring(0, 10) : 'Chưa hẹn')}</span></div>
          <div class="text-[11px] text-slate-600">${escHtml(c.TenKH)} · ${escHtml(c.SDT)}</div>
          <div class="text-[11px] text-slate-500 flex items-center justify-between gap-2">
            <span class="truncate">${escHtml(c.DiaChiLapDat || 'Chưa có địa chỉ')}</span>
            ${c.DiaChiLapDat ? `<a href="${buildMapsUrl_(c.DiaChiLapDat)}" target="_blank" onclick="event.stopPropagation()" class="text-sky-600 font-semibold shrink-0 hover:underline">📍 Chỉ đường</a>` : ''}
          </div>
          <span class="inline-block text-[10px] px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-semibold">${escHtml(c.TrangThaiTienDo)}</span>
        </div>`).join('') : `<div class="col-span-full text-center text-xs text-slate-400 py-4">Không có lịch lắp đặt đang chờ.</div>`;
    }

    renderBhTableOnly_();
  };

function renderBhTableOnly_() {
  const tbody = document.getElementById('bh-table-body');
  if (!tbody) return;
  const canCreateBH = ['GIAM_DOC', 'KE_TOAN', 'KY_THUAT'].includes(STATE.user.vaiTro);
  const allRows = (STATE.baoHanh || []).slice().reverse();
  const rows = allRows.slice(0, getViewLimit_('BAO_HANH'));
  tbody.innerHTML = rows.length ? rows.map((b) => `
    <tr>
      <td class="px-3 py-2"><strong>${escHtml(b.MaBH)}</strong><div class="text-[10px] text-slate-400">${escHtml(String(b.NgayTiepNhan).substring(0, 10))}</div></td>
      <td class="px-3 py-2"><strong>${escHtml(b.TenKH)}</strong> (${escHtml(b.SDT)})<div class="text-[10px] text-slate-500">${escHtml(b.TenThietBi)} ${b.Serial ? '· SN: ' + escHtml(b.Serial) : ''}</div></td>
      <td class="px-3 py-2">${escHtml(b.NoiDungLoi)}</td>
      <td class="px-3 py-2 text-center"><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${b.TrangThai === 'HOAN_THANH' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}">${escHtml(b.TrangThai)}</span></td>
      <td class="px-3 py-2 text-right whitespace-nowrap">${b.AnhLoiID ? `<a href="${driveFullUrl(b.AnhLoiID)}" target="_blank" class="text-sky-600 font-semibold mr-2 underline">Ảnh</a>` : ''}${canCreateBH ? `<button onclick="openBaoHanhModal('${escHtml(b.MaBH)}')" class="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-semibold">Sửa</button>` : ''}</td>
    </tr>`).join('') + renderLoadMoreTr_('BAO_HANH', allRows.length, rows.length, 5, 'renderBhTableOnly_') : `<tr><td colspan="5" class="py-6 text-center text-slate-400">Chưa có phiếu bảo hành nào.</td></tr>`;
}

  const drawBaoHanhUI = (syncing) => {
    const canCreateBH = ['GIAM_DOC', 'KE_TOAN', 'KY_THUAT'].includes(STATE.user.vaiTro);
    container.innerHTML = `
      <div class="space-y-5">
        <section class="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2"><i data-lucide="calendar-clock" class="w-4 h-4 text-sky-600"></i> 1. Lịch lắp đặt công trình (<span id="bh-lich-count">0</span>)</h2>
            <span id="bh-sync-badge" class="text-[11px] text-sky-600 ${syncing ? '' : 'hidden'}">⟳ Đang đồng bộ...</span>
          </div>
          <div id="bh-lich-list" class="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5"></div>
        </section>

        <section class="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2"><i data-lucide="wrench" class="w-4 h-4 text-amber-600"></i> 2. Tra cứu &amp; Phiếu Bảo hành / Sửa chữa</h2>
            ${canCreateBH ? `<button onclick="openBaoHanhModal()" class="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold">+ Lập phiếu BH</button>` : ''}
          </div>
          <div class="flex gap-2">
            <input id="bh-search-kw" onkeydown="if(event.key==='Enter') runTraCuu4In1_()" placeholder="Tra cứu 4-trong-1: SĐT / Serial / Tên khách / Địa chỉ..." class="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            <button onclick="startQrScanner(code=>{document.getElementById('bh-search-kw').value=code; runTraCuu4In1_();})" class="px-3 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold flex items-center gap-1 shrink-0"><i data-lucide="scan-line" class="w-4 h-4"></i> QR</button>
            <button onclick="runTraCuu4In1_()" class="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shrink-0">Tìm</button>
          </div>
          <div id="bh-lookup-result" class="hidden p-3 rounded-xl bg-sky-50 border border-sky-200 space-y-2 text-xs"></div>

          <div class="overflow-x-auto pt-2">
            <table class="w-full text-xs text-left">
              <thead class="bg-slate-50 border-b text-slate-600"><tr><th class="px-3 py-2">Mã / Ngày</th><th class="px-3 py-2">Khách hàng / Thiết bị</th><th class="px-3 py-2">Nội dung lỗi</th><th class="px-3 py-2 text-center">Trạng thái</th><th class="px-3 py-2 text-right">Ảnh / Sửa</th></tr></thead>
              <tbody id="bh-table-body" class="divide-y"></tbody>
            </table>
          </div>
        </section>
      </div>`;
    renderBhParts();
    if (window.lucide) lucide.createIcons();
  };

  if (hasCache) {
    drawBaoHanhUI(true);
  } else {
    container.innerHTML = `<div class="py-10 text-center text-slate-400 text-sm">Đang tải Bảo hành &amp; Lịch lắp...</div>`;
  }

  try {
    const [bhRes, ctRes] = await Promise.all([apiCall('getBaoHanhData', {}), apiCall('getCongTrinhData', {})]);
    STATE.baoHanh = bhRes.baoHanh || [];
    STATE.congTrinh = ctRes.congTrinh || [];
    _LOADED_TABS.BAO_HANH = true;

    if (STATE.activeTab === 'BAO_HANH') {
      if (hasCache && document.getElementById('bh-table-body')) {
        renderBhParts();
        document.getElementById('bh-sync-badge')?.classList.add('hidden');
      } else {
        drawBaoHanhUI(false);
      }
    }
  } catch (err) {
    if (!hasCache) {
      container.innerHTML = `<div class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-xs">Lỗi: ${escHtml(err.message)}</div>`;
    } else {
      document.getElementById('bh-sync-badge')?.classList.add('hidden');
    }
  }
}

async function runTraCuu4In1_() {
  const kw = document.getElementById('bh-search-kw').value.trim();
  const box = document.getElementById('bh-lookup-result');
  if (!kw) return box.classList.add('hidden');
  showLoader('Đang tra cứu 4-trong-1...');
  try {
    const res = await apiCall('traCuuBaoHanh4In1', { keyword: kw });
    const parts = [];
    if (res.serials.length) parts.push(`<div class="font-bold text-sky-900">Serial khớp (${res.serials.length}):</div>` + res.serials.map((s) => `<div class="flex justify-between bg-white p-1.5 rounded border"><span><strong>${escHtml(s.Serial)}</strong> — ${escHtml(s.TenVT)} · ${escHtml(s.TenKhachHang)} · Hạn BH: <strong>${escHtml(String(s.HanBaoHanh).substring(0, 10))}</strong></span><button onclick="openBaoHanhModal('', ${escHtml(JSON.stringify({ TenKH: s.TenKhachHang, SDT: s.SDTKhach, Serial: s.Serial, MaVT: s.MaVT, TenThietBi: s.TenVT, MaThamChieu: s.MaThamChieu }))})" class="text-sky-600 font-bold ml-2 shrink-0">+ Lập phiếu</button></div>`).join(''));
    if (res.congTrinh.length) parts.push(`<div class="font-bold text-sky-900">Công trình khớp (${res.congTrinh.length}):</div>` + res.congTrinh.map((c) => `<div class="flex justify-between bg-white p-1.5 rounded border"><span><strong>${escHtml(c.MaCT)}</strong> — ${escHtml(c.TenCongTrinh)} · ${escHtml(c.TenKH)} (${escHtml(c.SDT)})</span><button onclick="openBaoHanhModal('', ${escHtml(JSON.stringify({ MaKH: c.MaKH, TenKH: c.TenKH, SDT: c.SDT, DiaChi: c.DiaChiLapDat, MaThamChieu: c.MaCT }))})" class="text-sky-600 font-bold ml-2 shrink-0">+ Lập phiếu</button></div>`).join(''));
    if (res.donBanLe.length) parts.push(`<div class="font-bold text-sky-900">Đơn bán lẻ khớp (${res.donBanLe.length}):</div>` + res.donBanLe.map((d) => `<div class="flex justify-between bg-white p-1.5 rounded border"><span><strong>${escHtml(d.MaDon)}</strong> — ${escHtml(d.TenKH)} (${escHtml(d.SDT)})</span><button onclick="openBaoHanhModal('', ${escHtml(JSON.stringify({ MaKH: d.MaKH, TenKH: d.TenKH, SDT: d.SDT, MaThamChieu: d.MaDon }))})" class="text-sky-600 font-bold ml-2 shrink-0">+ Lập phiếu</button></div>`).join(''));
    box.classList.remove('hidden');
    box.innerHTML = parts.length ? parts.join('') : `<div class="text-slate-600">Không tìm thấy hồ sơ nào khớp "${escHtml(kw)}".</div>`;
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

function openBaoHanhModal(maBH = '', prefill = null) {
  const b = maBH ? STATE.baoHanh.find((x) => x.MaBH === maBH) : prefill;
  BH_IMG_STATE.fileId = (maBH && b && b.AnhLoiID) ? b.AnhLoiID : '';
  BH_IMG_STATE.oldFileId = '';
  const body = `
    <div class="space-y-2.5 text-xs">
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-[11px] font-semibold">Tên khách hàng *</label><input id="bh-ten" value="${escHtml(b?.TenKH || '')}" placeholder="Ví dụ: Anh Bình" class="w-full px-3 py-1.5 rounded border" /></div>
        <div><label class="text-[11px] font-semibold">SĐT</label><input id="bh-sdt" value="${escHtml(b?.SDT || '')}" placeholder="0909123456" class="w-full px-3 py-1.5 rounded border" /></div>
      </div>
      <div><label class="text-[11px] font-semibold">Địa chỉ sửa chữa</label><input id="bh-dc" value="${escHtml(b?.DiaChi || '')}" placeholder="Số nhà, đường, phường/quận" class="w-full px-3 py-1.5 rounded border" /></div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-[11px] font-semibold">Mã đơn / CT tham chiếu</label><input id="bh-ref" value="${escHtml(b?.MaThamChieu || '')}" placeholder="CT0001 / BL0002" class="w-full px-3 py-1.5 rounded border" /></div>
        <div><label class="text-[11px] font-semibold">Serial thiết bị</label><input id="bh-sn" value="${escHtml(b?.Serial || '')}" placeholder="SN2026..." class="w-full px-3 py-1.5 rounded border" /></div>
      </div>
      <div><label class="text-[11px] font-semibold">Tên thiết bị *</label><input id="bh-tb" value="${escHtml(b?.TenThietBi || '')}" placeholder="Ví dụ: Board điều khiển cổng âm sàn" class="w-full px-3 py-1.5 rounded border" /></div>
      <div><label class="text-[11px] font-semibold">Nội dung lỗi / hiện tượng *</label><input id="bh-loi" value="${escHtml(b?.NoiDungLoi || '')}" placeholder="Ví dụ: Remote bấm không nhận tín hiệu" class="w-full px-3 py-1.5 rounded border" /></div>
      <div><label class="text-[11px] font-semibold">Kết quả xử lý</label><input id="bh-kq" value="${escHtml(b?.KetQuaXuLy || '')}" placeholder="Ví dụ: Đã thay tụ + cài lại remote" class="w-full px-3 py-1.5 rounded border" /></div>
      <div class="grid grid-cols-3 gap-2">
        <div><label class="text-[11px] font-semibold">Trạng thái</label><select id="bh-tt" class="w-full px-2 py-1.5 rounded border"><option value="TIEP_NHAN" ${b?.TrangThai === 'TIEP_NHAN' ? 'selected' : ''}>Tiếp nhận</option><option value="DANG_SUA" ${b?.TrangThai === 'DANG_SUA' ? 'selected' : ''}>Đang sửa</option><option value="HOAN_THANH" ${b?.TrangThai === 'HOAN_THANH' ? 'selected' : ''}>Hoàn thành</option></select></div>
        <div><label class="text-[11px] font-semibold">CP phát sinh (đ)</label><input id="bh-cp" type="text" inputmode="numeric" value="${fmtMoneyInputVal(b?.ChiPhiPhatSinh)}" placeholder="0" oninput="handleMoneyInputLive(this)" class="w-full px-2 py-1.5 rounded border" /></div>
        <div><label class="text-[11px] font-semibold">Thu khách (đ)</label><input id="bh-thu" type="text" inputmode="numeric" value="${fmtMoneyInputVal(b?.ThuCuaKhach)}" placeholder="0" oninput="handleMoneyInputLive(this)" class="w-full px-2 py-1.5 rounded border" /></div>
      </div>

      <!-- BAO HANH: 1 ANH "CHON TU MAY" (CANH BAO THAY ANH CU NEU DA CO ANH) -->
      <div class="p-2.5 rounded-xl border border-slate-200 flex flex-wrap items-center gap-2">
        <label class="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-300 font-semibold cursor-pointer inline-flex items-center gap-1">
          <i data-lucide="image" class="w-4 h-4"></i> Chọn từ máy (tối đa 1 ảnh)
          <input type="file" accept="image/*" class="hidden" onchange="handleBhSingleImage_(this)" />
        </label>
        <div id="bh-img-preview" class="text-[11px] text-slate-500">
          ${BH_IMG_STATE.fileId ? `<img src="${driveThumbUrl(BH_IMG_STATE.fileId)}" class="w-12 h-12 rounded object-cover border inline-block" /> <span class="text-emerald-700 font-semibold">Đang có 1 ảnh</span>` : 'Chưa có ảnh lỗi.'}
        </div>
      </div>
    </div>`;
  openModal(maBH ? `Phiếu bảo hành: ${maBH}` : 'Lập phiếu bảo hành / sửa chữa mới', body, `<button onclick="closeModal()" class="px-3 py-1.5 rounded bg-slate-200 text-xs">Đóng</button><button onclick="submitBaoHanh_('${escHtml(maBH)}')" class="px-4 py-1.5 rounded bg-amber-600 text-white text-xs font-bold">Lưu phiếu BH</button>`);
}

async function handleBhSingleImage_(input) {
  const file = input.files?.[0];
  if (!file) return;
  if (BH_IMG_STATE.fileId) {
    const ok = confirm('Phiếu bảo hành chỉ lưu tối đa 1 ảnh. Bạn có chắc muốn THAY THẾ ảnh cũ bằng ảnh mới không? (Ảnh cũ sẽ chuyển vào Thùng rác Drive)');
    if (!ok) { input.value = ''; return; }
  }
  showLoader('Đang nén & tải ảnh bảo hành...');
  try {
    const comp = await compressImageFile(file);
    const res = await apiCall('uploadImage', { base64: comp.base64, fileName: 'BH_' + comp.fileName, mimeType: comp.mimeType, oldFileId: BH_IMG_STATE.fileId }, { isWrite: true });
    BH_IMG_STATE.fileId = res.fileId;
    document.getElementById('bh-img-preview').innerHTML = `<img src="${res.thumbUrl}" class="w-12 h-12 rounded object-cover border inline-block" /> <span class="text-emerald-700 font-semibold">Đã cập nhật (${comp.sizeKB}KB)</span>`;
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

async function submitBaoHanh_(maBH) {
  showLoader('Đang lưu phiếu bảo hành...');
  try {
    const res = await apiCall('saveBaoHanh', {
      MaBH: maBH, TenKH: document.getElementById('bh-ten').value.trim(), SDT: document.getElementById('bh-sdt').value.trim(),
      DiaChi: document.getElementById('bh-dc').value.trim(), MaThamChieu: document.getElementById('bh-ref').value.trim(),
      Serial: document.getElementById('bh-sn').value.trim(), TenThietBi: document.getElementById('bh-tb').value.trim(),
      NoiDungLoi: document.getElementById('bh-loi').value.trim(), KetQuaXuLy: document.getElementById('bh-kq').value.trim(),
      TrangThai: document.getElementById('bh-tt').value, ChiPhiPhatSinh: parseMoneyInput(document.getElementById('bh-cp').value),
      ThuCuaKhach: parseMoneyInput(document.getElementById('bh-thu').value), AnhLoiID: BH_IMG_STATE.fileId
    }, { isWrite: true });
    toast('Đã lưu phiếu bảo hành ' + res.MaBH, 'success');
    closeModal();
    renderTabBaoHanh();
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

// ============================================================================
// APP.JS - PHAN 6: TAB BAO CAO (5 MAU) & QUAN TRI HE THONG (GIAM_DOC)
// ============================================================================

let BC_SUBTAB = 'BAO_CAO';
let BC_LAST_EXPORT = null; // { title, sheets: [{ name, headers, rows }] }

function getMonthRange_() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const last = new Date(y, now.getMonth() + 1, 0).getDate();
  return { from: `${y}-${m}-01`, to: `${y}-${m}-${String(last).padStart(2, '0')}` };
}

function getQuarterRange_() {
  const now = new Date();
  const y = now.getFullYear();
  const q = Math.floor(now.getMonth() / 3);
  const startM = String(q * 3 + 1).padStart(2, '0');
  const endM = String(q * 3 + 3).padStart(2, '0');
  const last = new Date(y, q * 3 + 3, 0).getDate();
  return { from: `${y}-${startM}-01`, to: `${y}-${endM}-${String(last).padStart(2, '0')}` };
}

function getYearRange_() {
  const y = new Date().getFullYear();
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}

function renderTabBaoCao(subTab = BC_SUBTAB) {
  if (!canSeeFinance()) {
    document.getElementById('main-content').innerHTML = `<div class="p-6 bg-red-50 rounded-xl text-red-700 text-xs">Bạn không có quyền truy cập phân hệ Báo cáo.</div>`;
    return;
  }
  BC_SUBTAB = subTab;
  const isAdmin = STATE.user.vaiTro === 'GIAM_DOC';
  const container = document.getElementById('main-content');
  const mr = getMonthRange_();

  container.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-bold text-slate-900">Báo cáo &amp; Hệ thống</h2>
        <button type="button" onclick="handleLogout()" class="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold flex items-center gap-1.5">
          <i data-lucide="log-out" class="w-4 h-4"></i> Đăng xuất
        </button>
      </div>
      <div class="flex gap-1.5 overflow-x-auto no-scrollbar">
        <button onclick="renderTabBaoCao('BAO_CAO')" class="px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ${BC_SUBTAB === 'BAO_CAO' ? 'bg-slate-900 text-white' : 'bg-white border text-slate-600'}">5 Mẫu báo cáo</button>
        ${isAdmin ? `
          <button onclick="renderTabBaoCao('PHAN_QUYEN')" class="px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ${BC_SUBTAB === 'PHAN_QUYEN' ? 'bg-slate-900 text-white' : 'bg-white border text-slate-600'}">Phân quyền</button>
          <button onclick="renderTabBaoCao('CAU_HINH')" class="px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ${BC_SUBTAB === 'CAU_HINH' ? 'bg-slate-900 text-white' : 'bg-white border text-slate-600'}">Cấu hình &amp; DM Chi phí</button>
          <button onclick="renderTabBaoCao('CONG_CU')" class="px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ${BC_SUBTAB === 'CONG_CU' ? 'bg-slate-900 text-white' : 'bg-white border text-slate-600'}">Import / Sao lưu / Chốt sổ</button>
        ` : ''}
      </div>
      <div id="bc-sub-content"></div>
    </div>`;

  if (BC_SUBTAB === 'PHAN_QUYEN' && isAdmin) renderSysPhanQuyen_();
  else if (BC_SUBTAB === 'CAU_HINH' && isAdmin) renderSysCauHinh_();
  else if (BC_SUBTAB === 'CONG_CU' && isAdmin) renderSysTools_();
  else renderBaoCao5Mau_(mr.from, mr.to);
  if (window.lucide) lucide.createIcons();
}

// ============================================================================
// 1. 5 MAU BAO CAO + XUAT EXCEL (.XLSX) + XUAT GOOGLE SHEET DRIVE
// ============================================================================

function renderBaoCao5Mau_(fromDate, toDate) {
  const box = document.getElementById('bc-sub-content');
  box.innerHTML = `
    <div class="space-y-3">
      <div class="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
        <div class="grid sm:grid-cols-12 gap-2 items-end text-xs">
          <div class="sm:col-span-4">
            <label class="block text-[11px] font-semibold text-slate-600 mb-1">Chọn mẫu báo cáo</label>
            <select id="bc-type" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-semibold">
              <option value="DOANH_THU_DONG_TIEN">1. Doanh thu (chưa VAT) vs Dòng tiền</option>
              <option value="NHAP_XUAT_TON">2. Nhập – Xuất – Tồn Kho</option>
              <option value="CONG_NO">3. Công nợ Phải thu &amp; Phải trả</option>
              <option value="LAI_LO">4. Lãi / Lỗ (CT + Bán lẻ)</option>
              <option value="THUE_GTGT">5. Bảng kê Thuế GTGT (Khấu trừ 10%)</option>
            </select>
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-semibold text-slate-600 mb-1">Từ ngày</label>
            <input type="date" id="bc-from" value="${fromDate}" class="w-full px-2 py-1.5 rounded-lg border border-slate-300" />
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-semibold text-slate-600 mb-1">Đến ngày</label>
            <input type="date" id="bc-to" value="${toDate}" class="w-full px-2 py-1.5 rounded-lg border border-slate-300" />
          </div>
          <div class="sm:col-span-4 flex flex-wrap gap-1.5">
            <button onclick="setBcPreset_('M')" class="px-2 py-1.5 rounded bg-slate-100 hover:bg-slate-200 font-semibold">Tháng này</button>
            <button onclick="setBcPreset_('Q')" class="px-2 py-1.5 rounded bg-slate-100 hover:bg-slate-200 font-semibold">Quý này</button>
            <button onclick="setBcPreset_('Y')" class="px-2 py-1.5 rounded bg-slate-100 hover:bg-slate-200 font-semibold">Năm nay</button>
            <button onclick="runBaoCao_()" class="px-3.5 py-1.5 rounded bg-sky-600 hover:bg-sky-700 text-white font-bold">Xem báo cáo</button>
          </div>
        </div>
        <div id="bc-export-bar" class="hidden pt-2 border-t border-slate-100 flex flex-wrap gap-2">
          <button onclick="exportCurrentBaoCaoExcel_()" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1"><i data-lucide="file-spreadsheet" class="w-4 h-4"></i> Xuất Excel (.xlsx)</button>
          <button onclick="exportCurrentBaoCaoDriveSheet_()" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold flex items-center gap-1"><i data-lucide="sheet" class="w-4 h-4"></i> Tạo file Google Sheet trên Drive</button>
        </div>
      </div>
      <div id="bc-result" class="text-xs"></div>
    </div>`;
  if (window.lucide) lucide.createIcons();
}

function setBcPreset_(mode) {
  const r = mode === 'Q' ? getQuarterRange_() : (mode === 'Y' ? getYearRange_() : getMonthRange_());
  document.getElementById('bc-from').value = r.from;
  document.getElementById('bc-to').value = r.to;
  runBaoCao_();
}

async function runBaoCao_() {
  const type = document.getElementById('bc-type').value;
  const fromDate = document.getElementById('bc-from').value;
  const toDate = document.getElementById('bc-to').value;
  const out = document.getElementById('bc-result');
  out.innerHTML = `<div class="py-8 text-center text-slate-400">Đang tổng hợp báo cáo...</div>`;
  try {
    const data = await apiCall('getBaoCao', { type, fromDate, toDate });
    document.getElementById('bc-export-bar').classList.remove('hidden');

    if (type === 'DOANH_THU_DONG_TIEN') {
      const s = data.summary;
      BC_LAST_EXPORT = {
        title: `BC_DoanhThu_DongTien_${fromDate}_${toDate}`,
        sheets: [
          {
            name: 'DoanhThu',
            headers: ['Mã', 'Ngày', 'Loại', 'Khách hàng', 'Doanh thu chưa VAT', 'Đã thu'],
            rows: data.chiTietDoanhThu.map((r) => [r.Ma, r.Ngay, r.Loai, r.KhachHang, r.DoanhThuChuaVAT, r.DaThu])
          },
          {
            name: 'DongTienThuChi',
            headers: ['Mã TC', 'Ngày', 'Loại GD', 'Nhóm GD', 'Đối tượng', 'Số tiền', 'Nội dung'],
            rows: data.chiTietThuChi.map((r) => [r.MaTC, r.Ngay, r.LoaiGD, r.NhomGD, r.DoiTuong, r.SoTien, r.NoiDung])
          }
        ]
      };
      out.innerHTML = `
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mb-3">
          ${miniStat_('Tổng DT chưa VAT', fmtMoney(s.tongDoanhThuChuaVAT), 'text-sky-700')}
          ${miniStat_('DT Bán lẻ / CT', `${fmtMoney(s.doanhThuBanLe)} / ${fmtMoney(s.doanhThuCongTrinh)}`)}
          ${miniStat_('Thu / Chi thực tế', `${fmtMoney(s.tongThuThucTe)} / ${fmtMoney(s.tongChiThucTe)}`)}
          ${miniStat_('Dòng tiền ròng', fmtMoney(s.dongTienRong), s.dongTienRong < 0 ? 'text-red-600' : 'text-emerald-700')}
        </div>
        ${simpleTableHtml_(['Mã', 'Ngày', 'Loại', 'Khách hàng', 'DT chưa VAT', 'Đã thu'], data.chiTietDoanhThu.map((r) => [r.Ma, r.Ngay, r.Loai, r.KhachHang, fmtMoney(r.DoanhThuChuaVAT), fmtMoney(r.DaThu)]))}`;
    } else if (type === 'NHAP_XUAT_TON') {
      BC_LAST_EXPORT = {
        title: `BC_NhapXuatTon_${fromDate}_${toDate}`,
        sheets: [{
          name: 'NhapXuatTon',
          headers: ['Mã VT', 'Tên vật tư', 'ĐVT', 'Nhập kỳ', 'Xuất lẻ', 'Xuất CT', 'Tồn thực tế', 'Đang giữ', 'Khả dụng', 'Giá vốn BQ', 'Giá trị tồn'],
          rows: data.items.map((x) => [x.MaVT, x.TenVT, x.DonViTinh, x.NhapTrongKy, x.XuatBanLe, x.XuatCongTrinh, x.TonThucTe, x.DaGiu, x.TonKhaDung, x.GiaVonBQ, x.GiaTriTon])
        }]
      };
      out.innerHTML = `
        <div class="grid grid-cols-2 gap-2.5 mb-3">
          ${miniStat_('Tổng mã vật tư', data.summary.tongMaVT)}
          ${miniStat_('Tổng giá trị tồn kho', fmtMoney(data.summary.tongGiaTriTon), 'text-sky-700')}
        </div>
        ${simpleTableHtml_(['Mã VT', 'Tên VT', 'Nhập', 'Xuất (Lẻ/CT)', 'Tồn/Giữ/KD', 'Giá vốn', 'Giá trị'], data.items.map((x) => [x.MaVT, x.TenVT, fmtNum(x.NhapTrongKy), `${fmtNum(x.XuatBanLe)} / ${fmtNum(x.XuatCongTrinh)}`, `${fmtNum(x.TonThucTe)} / ${fmtNum(x.DaGiu)} / ${fmtNum(x.TonKhaDung)}`, fmtMoney(x.GiaVonBQ), fmtMoney(x.GiaTriTon)]))}`;
    } else if (type === 'CONG_NO') {
      BC_LAST_EXPORT = {
        title: `BC_CongNo_${toDate}`,
        sheets: [
          { name: 'PhaiThu', headers: ['Mã KH', 'Tên KH', 'SĐT', 'Nhóm', 'Phải thu'], rows: data.phaiThu.map((x) => [x.MaKH, x.TenKH, x.SDT, x.NhomGia, x.CongNoPhaiThu]) },
          { name: 'PhaiTra', headers: ['Mã ĐT', 'Tên ĐT', 'Loại', 'SĐT', 'Phải trả'], rows: data.phaiTra.map((x) => [x.MaDT, x.TenDT, x.LoaiDT, x.SDT, x.CongNoPhaiTra]) }
        ]
      };
      out.innerHTML = `
        <div class="grid grid-cols-2 gap-2.5 mb-3">
          ${miniStat_('Tổng phải thu khách', fmtMoney(data.summary.tongPhaiThu), 'text-orange-600')}
          ${miniStat_('Tổng phải trả đối tác', fmtMoney(data.summary.tongPhaiTra), 'text-rose-600')}
        </div>
        <div class="space-y-3">
          <div><div class="font-bold mb-1">Phải thu khách hàng</div>${simpleTableHtml_(['Mã', 'Khách hàng', 'SĐT', 'Nợ phải thu'], data.phaiThu.map((x) => [x.MaKH, x.TenKH, x.SDT, fmtMoney(x.CongNoPhaiThu)]))}</div>
          <div><div class="font-bold mb-1">Phải trả NCC / Thợ phụ</div>${simpleTableHtml_(['Mã', 'Đối tác', 'Loại', 'Nợ phải trả'], data.phaiTra.map((x) => [x.MaDT, x.TenDT, x.LoaiDT, fmtMoney(x.CongNoPhaiTra)]))}</div>
        </div>`;
    } else if (type === 'LAI_LO') {
      const s = data.summary;
      BC_LAST_EXPORT = {
        title: `BC_LaiLo_${fromDate}_${toDate}`,
        sheets: [
          { name: 'CongTrinh', headers: ['Mã CT', 'Tên CT', 'Ngày', 'DT chưa VAT', 'Giá vốn VT', 'CP trực tiếp', 'CP chung PB', 'Lãi/Lỗ'], rows: data.congTrinh.map((c) => [c.MaCT, c.TenCongTrinh, c.Ngay, c.DoanhThuChuaVAT, c.GiaVonVatTu, c.ChiPhiTrucTiep, c.ChiPhiPhanBo, c.LaiRong]) },
          { name: 'BanLe', headers: ['Mã đơn', 'Khách hàng', 'Ngày', 'DT chưa VAT', 'Giá vốn', 'Lãi/Lỗ gộp'], rows: data.banLe.map((d) => [d.MaDon, d.TenKH, d.Ngay, d.DoanhThuChuaVAT, d.GiaVon, d.LaiGop]) }
        ]
      };
      out.innerHTML = `
        <div class="grid grid-cols-2 lg:grid-cols-3 gap-2.5 mb-3">
          ${miniStat_('Tổng DT chưa VAT', fmtMoney(s.tongDoanhThuChuaVAT))}
          ${miniStat_('Giá vốn + CP TT + CP PB', fmtMoney(s.tongGiaVon + s.tongChiPhiTrucTiep + s.tongChiPhiPhanBo))}
          <div class="bg-white rounded-xl border p-3"><div class="text-[10px] text-slate-500">Lãi ròng sau cùng (CP chung chưa PB: ${fmtMoney(s.chiPhiChungChuaPhanBo)})</div><div class="text-base mt-1">${fmtProfitHtml(s.laiRongTong)}</div></div>
        </div>
        <div class="space-y-3">
          <div><div class="font-bold mb-1">Chi tiết Lãi/Lỗ từng Công trình</div>${simpleTableHtml_(['Mã CT', 'Tên CT', 'DT chưa VAT', 'Giá vốn', 'CP TT / PB', 'Lãi / Lỗ'], data.congTrinh.map((c) => [c.MaCT, c.TenCongTrinh, fmtMoney(c.DoanhThuChuaVAT), fmtMoney(c.GiaVonVatTu), `${fmtMoney(c.ChiPhiTrucTiep)} / ${fmtMoney(c.ChiPhiPhanBo)}`, c.LaiRong < 0 ? `<span class="text-red-600 font-bold">Lỗ ${fmtMoney(Math.abs(c.LaiRong))}</span>` : `<span class="text-emerald-700 font-bold">${fmtMoney(c.LaiRong)}</span>`]), true)}</div>
          <div><div class="font-bold mb-1">Chi tiết Lãi/Lỗ từng Đơn bán lẻ</div>${simpleTableHtml_(['Mã đơn', 'Khách hàng', 'DT chưa VAT', 'Giá vốn', 'Lãi / Lỗ gộp'], data.banLe.map((d) => [d.MaDon, d.TenKH, fmtMoney(d.DoanhThuChuaVAT), fmtMoney(d.GiaVon), d.LaiGop < 0 ? `<span class="text-red-600 font-bold">Lỗ ${fmtMoney(Math.abs(d.LaiGop))}</span>` : `<span class="text-emerald-700 font-bold">${fmtMoney(d.LaiGop)}</span>`]), true)}</div>
        </div>`;
    } else if (type === 'THUE_GTGT') {
      const s = data.summary;
      BC_LAST_EXPORT = {
        title: `BC_ThueGTGT_${fromDate}_${toDate}`,
        sheets: [
          { name: 'ToKhaiTongHop', headers: ['Chỉ tiêu', 'Giá trị (đ)'], rows: [['Tổng doanh số bán ra chưa VAT', s.tongDoanhSoBanRa], ['Thuế GTGT bán ra', s.thueGTGTBanRa], ['Tổng mua vào chưa VAT', s.tongMuaVaoChuaVAT], ['Thuế GTGT mua vào được khấu trừ', s.thueGTGTMuaVao], ['Thuế GTGT phải nộp (âm = còn khấu trừ)', s.thueGTGTPhaNop]] },
          { name: 'BangKeBanRa', headers: ['Ngày', 'Số HĐ', 'Mã CT/Đơn', 'Khách hàng', 'MST', 'DT chưa VAT', 'Thuế suất %', 'Thuế GTGT'], rows: data.banRa.map((x) => [x.Ngay, x.SoHoaDon, x.MaChungTu, x.TenKhach, x.MST, x.DoanhSoChuaVAT, x.ThueSuat, x.ThueGTGT]) },
          { name: 'BangKeMuaVao', headers: ['Ngày', 'Số HĐ', 'Nguồn', 'Đối tác', 'GT chưa VAT', 'Thuế suất %', 'Thuế GTGT'], rows: data.muaVao.map((x) => [x.Ngay, x.SoHoaDon, x.Nguon, x.TenDoiTac, x.GiaTriChuaVAT, x.ThueSuat, x.ThueGTGT]) }
        ]
      };
      out.innerHTML = `
        <div class="grid grid-cols-2 lg:grid-cols-3 gap-2.5 mb-3">
          ${miniStat_('Thuế GTGT Bán ra', fmtMoney(s.thueGTGTBanRa), 'text-sky-700')}
          ${miniStat_('Thuế GTGT Mua vào', fmtMoney(s.thueGTGTMuaVao), 'text-emerald-700')}
          ${miniStat_(s.thueGTGTPhaNop >= 0 ? 'Thuế GTGT phải nộp' : 'Còn được khấu trừ kỳ sau', fmtMoney(Math.abs(s.thueGTGTPhaNop)), s.thueGTGTPhaNop >= 0 ? 'text-red-600' : 'text-emerald-700')}
        </div>
        <div class="space-y-3">
          <div><div class="font-bold mb-1">Bảng kê Bán ra (${data.banRa.length})</div>${simpleTableHtml_(['Ngày', 'Số HĐ', 'Mã', 'Khách', 'Chưa VAT', 'VAT'], data.banRa.map((x) => [x.Ngay, x.SoHoaDon, x.MaChungTu, x.TenKhach, fmtMoney(x.DoanhSoChuaVAT), fmtMoney(x.ThueGTGT)]))}</div>
          <div><div class="font-bold mb-1">Bảng kê Mua vào (${data.muaVao.length})</div>${simpleTableHtml_(['Ngày', 'Số HĐ', 'Nguồn', 'Đối tác', 'Chưa VAT', 'VAT'], data.muaVao.map((x) => [x.Ngay, x.SoHoaDon, x.Nguon, x.TenDoiTac, fmtMoney(x.GiaTriChuaVAT), fmtMoney(x.ThueGTGT)]))}</div>
        </div>`;
    }
  } catch (err) {
    out.innerHTML = `<div class="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4">${escHtml(err.message)}</div>`;
  }
}

function miniStat_(label, val, colorCls = 'text-slate-900') {
  return `<div class="bg-white rounded-xl border border-slate-200 p-3"><div class="text-[10px] text-slate-500">${escHtml(label)}</div><div class="text-sm sm:text-base font-extrabold mt-0.5 ${colorCls}">${escHtml(String(val))}</div></div>`;
}

function simpleTableHtml_(headers, rows, allowHtml = false) {
  return `<div class="bg-white rounded-xl border border-slate-200 overflow-x-auto"><table class="w-full text-xs text-left"><thead class="bg-slate-50 border-b text-slate-600"><tr>${headers.map((h) => `<th class="px-2.5 py-2 whitespace-nowrap">${escHtml(h)}</th>`).join('')}</tr></thead><tbody class="divide-y">${rows.length ? rows.map((r) => `<tr>${r.map((c) => `<td class="px-2.5 py-1.5 whitespace-nowrap">${allowHtml ? c : escHtml(c)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${headers.length}" class="py-5 text-center text-slate-400">Không có dữ liệu trong kỳ.</td></tr>`}</tbody></table></div>`;
}

function exportCurrentBaoCaoExcel_() {
  if (!BC_LAST_EXPORT || typeof XLSX === 'undefined') return toast('Chưa có dữ liệu báo cáo để xuất.', 'error');
  const wb = XLSX.utils.book_new();
  BC_LAST_EXPORT.sheets.forEach((sd) => {
    const aoa = [sd.headers, ...sd.rows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    // Dinh dang tieu de voi xlsx-js-style
    sd.headers.forEach((_, idx) => {
      const ref = XLSX.utils.encode_cell({ r: 0, c: idx });
      if (ws[ref]) {
        ws[ref].s = {
          font: { bold: true, color: { rgb: 'FFFFFF' } },
          fill: { fgColor: { rgb: '1E293B' } },
          alignment: { horizontal: 'center', vertical: 'center' }
        };
      }
    });
    ws['!cols'] = sd.headers.map((h) => ({ wch: Math.max(14, String(h).length + 4) }));
    XLSX.utils.book_append_sheet(wb, ws, sd.name.substring(0, 31));
  });
  XLSX.writeFile(wb, `${BC_LAST_EXPORT.title}.xlsx`);
  toast('Đã xuất file Excel!', 'success');
}

async function exportCurrentBaoCaoDriveSheet_() {
  if (!BC_LAST_EXPORT) return toast('Chưa có dữ liệu báo cáo để xuất.', 'error');
  showLoader('Đang tạo Google Sheet trên Drive...');
  try {
    const res = await apiCall('exportBaoCaoDrive', BC_LAST_EXPORT, { isWrite: true });
    openModal('Đã tạo file Google Sheet trên Drive', `<div class="space-y-2 text-xs"><p>File: <strong>${escHtml(res.fileName)}</strong></p><a href="${escHtml(res.url)}" target="_blank" class="inline-block px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold">Mở Google Sheet ngay</a></div>`);
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

// ============================================================================
// 2. QUAN TRI HE THONG (CHI GIAM_DOC): PHAN QUYEN, CAU HINH, CONG CU
// ============================================================================

async function renderSysPhanQuyen_() {
  const box = document.getElementById('bc-sub-content');
  try {
    const list = await apiCall('getPhanQuyen', {});
    box.innerHTML = `
      <div class="space-y-3">
        <div class="flex justify-between items-center"><span class="text-xs text-slate-600">Lưu ý: <strong>MaTranQuyen</strong> được khóa và chỉ sửa trực tiếp trên Google Sheet.</span><button onclick="openPhanQuyenModal()" class="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold">+ Cấp quyền email mới</button></div>
        <div class="bg-white rounded-2xl border overflow-x-auto"><table class="w-full text-xs text-left"><thead class="bg-slate-50 border-b"><tr><th class="px-3 py-2">Email / Họ tên</th><th class="px-3 py-2">Vai trò</th><th class="px-3 py-2">Trạng thái</th><th class="px-3 py-2 text-right">Thao tác</th></tr></thead><tbody class="divide-y">${list.map((u) => `<tr><td class="px-3 py-2"><strong>${escHtml(u.Email)}</strong><div class="text-[10px] text-slate-500">${escHtml(u.HoTen)}</div></td><td class="px-3 py-2 font-semibold">${escHtml(u.VaiTro)}</td><td class="px-3 py-2"><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${u.TrangThai === 'HOAT_DONG' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}">${escHtml(u.TrangThai)}</span></td><td class="px-3 py-2 text-right"><button onclick='openPhanQuyenModal(${JSON.stringify(u).replace(/'/g, "&#39;")})' class="px-2 py-1 rounded bg-slate-100 font-semibold">Sửa</button></td></tr>`).join('')}</tbody></table></div>
      </div>`;
  } catch (err) { box.innerHTML = `<div class="text-red-600 text-xs">${escHtml(err.message)}</div>`; }
}

function openPhanQuyenModal(u = null) {
  const body = `
    <div class="space-y-2.5 text-xs">
      <div><label class="text-[11px] font-semibold">Email Google *</label><input id="pq-email" value="${escHtml(u?.Email || '')}" ${u ? 'disabled' : ''} placeholder="nhanvien@gmail.com" class="w-full px-3 py-1.5 rounded border" /></div>
      <div><label class="text-[11px] font-semibold">Họ tên</label><input id="pq-ten" value="${escHtml(u?.HoTen || '')}" placeholder="Ví dụ: Nguyễn Văn A" class="w-full px-3 py-1.5 rounded border" /></div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="text-[11px] font-semibold">Vai trò</label><select id="pq-role" class="w-full px-2 py-1.5 rounded border">${Object.keys(ROLE_LABELS).map((r) => `<option value="${r}" ${u?.VaiTro === r ? 'selected' : ''}>${ROLE_LABELS[r]} (${r})</option>`).join('')}</select></div>
        <div><label class="text-[11px] font-semibold">Trạng thái</label><select id="pq-st" class="w-full px-2 py-1.5 rounded border"><option value="HOAT_DONG" ${u?.TrangThai === 'HOAT_DONG' ? 'selected' : ''}>HOAT_DONG</option><option value="KHOA" ${u?.TrangThai === 'KHOA' ? 'selected' : ''}>KHOA</option></select></div>
      </div>
    </div>`;
  openModal(u ? 'Sửa phân quyền' : 'Thêm người dùng mới', body, `${u ? `<button onclick="deletePhanQuyen_('${escHtml(u.Email)}')" class="px-3 py-1.5 rounded bg-red-100 text-red-700 text-xs font-semibold mr-auto">Xóa</button>` : ''}<button onclick="closeModal()" class="px-3 py-1.5 rounded bg-slate-200 text-xs">Hủy</button><button onclick="submitPhanQuyen_()" class="px-4 py-1.5 rounded bg-sky-600 text-white text-xs font-bold">Lưu quyền</button>`);
}

async function submitPhanQuyen_() {
  showLoader('Đang lưu phân quyền...');
  try {
    await apiCall('savePhanQuyen', { Email: document.getElementById('pq-email').value.trim(), HoTen: document.getElementById('pq-ten').value.trim(), VaiTro: document.getElementById('pq-role').value, TrangThai: document.getElementById('pq-st').value }, { isWrite: true });
    toast('Đã lưu phân quyền!', 'success');
    closeModal();
    renderSysPhanQuyen_();
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

async function deletePhanQuyen_(email) {
  if (!confirm(`Xóa quyền truy cập của ${email}?`)) return;
  showLoader('Đang xóa...');
  try {
    await apiCall('savePhanQuyen', { mode: 'DELETE', Email: email }, { isWrite: true });
    toast('Đã xóa ' + email, 'success');
    closeModal();
    renderSysPhanQuyen_();
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

function renderSysCauHinh_() {
  const c = STATE.cauHinh || {};
  const keys = [
    ['TenCongTy', 'Tên công ty'], ['DiaChiCongTy', 'Địa chỉ công ty'], ['SDTCongTy', 'Hotline'], ['MSTCongTy', 'Mã số thuế'],
    ['NganHangMa', 'Mã ngân hàng VietQR (MB, VCB, ACB...)'], ['SoTaiKhoan', 'Số tài khoản VietQR'], ['ChuTaiKhoan', 'Chủ tài khoản (không dấu)'],
    ['ThueSuatGTGTMacDinh', 'Thuế suất GTGT mặc định (%)'], ['GioiHanAnhCongTrinh', 'Giới hạn ảnh công trình'], ['GoogleClientID', 'Google Client ID (OAuth)']
  ];
  document.getElementById('bc-sub-content').innerHTML = `
    <div class="grid lg:grid-cols-2 gap-4">
      <div class="bg-white rounded-2xl border p-4 space-y-2.5 text-xs">
        <div class="font-bold text-slate-900">Cấu hình hệ thống (CauHinh)</div>
        ${keys.map(([k, lbl]) => `<div><label class="block text-[11px] font-semibold text-slate-600 mb-0.5">${lbl}</label><input data-cfg="${k}" value="${escHtml(c[k] || '')}" class="w-full px-3 py-1.5 rounded border" /></div>`).join('')}
        <button onclick="saveSysCauHinh_()" class="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold">Lưu cấu hình</button>
      </div>
      <div class="bg-white rounded-2xl border p-4 space-y-2.5 text-xs">
        <div class="flex justify-between items-center"><span class="font-bold text-slate-900">Danh mục chi phí</span><button onclick="openAddDmChiPhi_()" class="px-2.5 py-1 rounded bg-amber-500 text-white font-semibold">+ Thêm loại CP</button></div>
        <div class="space-y-1.5 max-h-96 overflow-y-auto">${STATE.danhMucChiPhi.map((d) => `<div class="p-2 rounded border bg-slate-50 flex justify-between"><div><strong>${escHtml(d.MaLoaiCP)}</strong> — ${escHtml(d.TenLoaiCP)}</div><span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 font-semibold">${escHtml(d.NhomApDung)}</span></div>`).join('')}</div>
      </div>
    </div>`;
}

async function saveSysCauHinh_() {
  const configs = {};
  document.querySelectorAll('[data-cfg]').forEach((el) => { configs[el.getAttribute('data-cfg')] = el.value.trim(); });
  showLoader('Đang lưu cấu hình...');
  try {
    const res = await apiCall('saveCauHinh', { configs }, { isWrite: true });
    STATE.cauHinh = res.cauHinh || STATE.cauHinh;
    toast('Đã lưu cấu hình!', 'success');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

function openAddDmChiPhi_() {
  const body = `<div class="space-y-2 text-xs"><div><label class="text-[11px] font-semibold">Tên loại chi phí *</label><input id="dmcp-ten" placeholder="Ví dụ: Thuê cẩu nâng cổng" class="w-full px-3 py-1.5 rounded border" /></div><div><label class="text-[11px] font-semibold">Nhóm áp dụng</label><select id="dmcp-nhom" class="w-full px-2 py-1.5 rounded border"><option value="CONG_TRINH">CONG_TRINH</option><option value="CHI_PHI_CHUNG">CHI_PHI_CHUNG</option><option value="CA_HAI">CA_HAI</option></select></div></div>`;
  openModal('Thêm loại chi phí', body, `<button onclick="closeModal()" class="px-3 py-1.5 rounded bg-slate-200 text-xs">Hủy</button><button onclick="submitDmChiPhi_()" class="px-4 py-1.5 rounded bg-amber-600 text-white text-xs font-bold">Lưu</button>`);
}

async function submitDmChiPhi_() {
  showLoader('Đang lưu...');
  try {
    STATE.danhMucChiPhi = await apiCall('saveDanhMucChiPhi', { TenLoaiCP: document.getElementById('dmcp-ten').value.trim(), NhomApDung: document.getElementById('dmcp-nhom').value }, { isWrite: true });
    toast('Đã thêm loại chi phí!', 'success');
    closeModal();
    renderSysCauHinh_();
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

function renderSysTools_() {
  document.getElementById('bc-sub-content').innerHTML = `
    <div class="grid sm:grid-cols-2 gap-3 text-xs">
      <div class="bg-white rounded-2xl border p-4 space-y-2">
        <div class="font-bold text-slate-900">Import Excel Danh mục Khách hàng</div>
        <p class="text-slate-500">Cột Excel gồm: <code>MaKH, TenKH, SDT, NhomGia, DiaChi, MST, GhiChu</code> (để trống <code>MaKH</code> để tự sinh mã).</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" onclick="downloadKhachHangExcelTemplate_()" class="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-semibold">Tải file mẫu (.xlsx)</button>
          <label class="inline-block px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer">Chọn file Excel (.xlsx)<input type="file" accept=".xlsx,.xls" class="hidden" onchange="handleImportKhachHangExcel_(this)" /></label>
        </div>
      </div>
      <div class="bg-white rounded-2xl border p-4 space-y-2">
        <div class="font-bold text-slate-900">Import Excel Nhà cung cấp / Đối tác</div>
        <p class="text-slate-500">Cột Excel gồm: <code>MaDT, TenDT, LoaiDT, SDT, DiaChi, MST, SoTaiKhoan, NganHang, GhiChu</code> (<code>LoaiDT</code>: <code>NCC</code> hoặc <code>THO_PHU</code>).</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" onclick="downloadDoiTacExcelTemplate_()" class="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-semibold">Tải file mẫu (.xlsx)</button>
          <label class="inline-block px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer">Chọn file Excel (.xlsx)<input type="file" accept=".xlsx,.xls" class="hidden" onchange="handleImportDoiTacExcel_(this)" /></label>
        </div>
      </div>
      <div class="bg-white rounded-2xl border p-4 space-y-2">
        <div class="font-bold text-slate-900">Đối chiếu lại tồn giữ (DaGiu)</div>
        <p class="text-slate-500">Tính lại số lượng <code>DaGiu</code> và <code>TonKhaDung</code> trên Kho khớp 100% với báo giá các công trình đang chạy.</p>
        <button onclick="runReconcileDaGiu_()" class="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-semibold">Đối chiếu &amp; Sửa ngay</button>
      </div>
      <div class="bg-white rounded-2xl border p-4 space-y-2">
        <div class="font-bold text-slate-900">Sao lưu / Chốt sổ cuối năm (.json lên Drive)</div>
        <p class="text-slate-500">Chụp toàn bộ 24 sheets lưu thành file <code>.json</code> trong thư mục Drive dự án.</p>
        <div class="flex gap-2"><input id="bk-label" value="CHOT_SO_2026" class="flex-1 px-2 py-1.5 rounded border" /><button onclick="runBackupJson_()" class="px-3 py-2 rounded-lg bg-sky-600 text-white font-semibold">Sao lưu ngay</button></div>
      </div>
      <div class="bg-white rounded-2xl border p-4 space-y-2">
        <div class="font-bold text-slate-900">Dọn Phiên đăng nhập (PhienDangNhap)</div>
        <p class="text-slate-500">Dùng khi bảo trì hoặc bàn giao "Chìa khóa trao tay" cho chủ app (đăng xuất tất cả thiết bị).</p>
        <div class="flex gap-2"><button onclick="runCleanupSessions_(false)" class="px-3 py-2 rounded-lg bg-slate-200 font-semibold">Xóa phiên hết hạn</button><button onclick="runCleanupSessions_(true)" class="px-3 py-2 rounded-lg bg-red-600 text-white font-semibold">Xóa TẤT CẢ</button></div>
      </div>
    </div>`;
}

async function handleImportVatTuExcel_(input) {
  const file = input.files?.[0];
  if (!file) return;
  showLoader('Đang đọc file Excel & import...');
  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
    const res = await apiCall('importVatTuBatch', { rows }, { isWrite: true });
    toast(`Import thành công! Thêm mới: ${res.inserted}, Cập nhật: ${res.updated}`, 'success');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); input.value = ''; }
}

function downloadKhachHangExcelTemplate_() {
  const sampleRows = [
    { MaKH: '', TenKH: 'Anh Minh - Thao Dien', SDT: '0901234567', NhomGia: 'LE', DiaChi: '45 Duong so 3, Thu Duc', MST: '', GhiChu: 'Khach le (de trong MaKH de tu sinh)' },
    { MaKH: '', TenKH: 'Cua Cuon Dai Phat', SDT: '0918765432', NhomGia: 'DL1', DiaChi: '120 Quoc lo 13, Binh Duong', MST: '0312345678', GhiChu: 'NhomGia nhap LE, DL1 hoac DL2' }
  ];
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [{ wch: 10 }, { wch: 26 }, { wch: 14 }, { wch: 10 }, { wch: 30 }, { wch: 14 }, { wch: 34 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'KhachHang');
  XLSX.writeFile(wb, 'Mau_Import_KhachHang.xlsx');
}

async function handleImportKhachHangExcel_(input, refreshModal = false) {
  const file = input.files?.[0];
  if (!file) return;
  showLoader('Đang đọc file Excel & import khách hàng...');
  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { raw: false, defval: '' });
    const rows = rawRows.map((r) => ({
      MaKH: String(r.MaKH ?? r['Mã KH'] ?? '').trim(),
      TenKH: String(r.TenKH ?? r['Tên KH'] ?? r['Tên khách hàng'] ?? '').trim(),
      SDT: String(r.SDT ?? r['SĐT'] ?? r['Số điện thoại'] ?? '').trim(),
      NhomGia: String(r.NhomGia ?? r['Nhóm giá'] ?? 'LE').trim(),
      DiaChi: String(r.DiaChi ?? r['Địa chỉ'] ?? '').trim(),
      MST: String(r.MST ?? r['Mã số thuế'] ?? '').trim(),
      GhiChu: String(r.GhiChu ?? r['Ghi chú'] ?? '').trim()
    })).filter((r) => r.TenKH);

    if (!rows.length) {
      toast('Không tìm thấy dòng hợp lệ (cần có cột TenKH).', 'error');
      return;
    }

    const res = await apiCall('importKhachHangBatch', { rows }, { isWrite: true });
    if (Array.isArray(res.list)) STATE.khachHang = res.list;
    toast(`Import KH thành công! Thêm mới: ${res.inserted}, Cập nhật: ${res.updated}`, 'success');
    if (refreshModal && document.getElementById('kh-list-rows')) {
      openKhachHangListModal_();
    }
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); input.value = ''; }
}

function downloadDoiTacExcelTemplate_() {
  const sampleRows = [
    { MaDT: '', TenDT: 'Cong ty Motor Cong Roger VN', LoaiDT: 'NCC', SDT: '0909111222', DiaChi: '15 Nguyen Van Linh, Q.7, TP.HCM', MST: '0309998887', SoTaiKhoan: '0071000123456', NganHang: 'Vietcombank', GhiChu: 'De trong MaDT de tu sinh; LoaiDT: NCC hoac THO_PHU' },
    { MaDT: '', TenDT: 'Doi tho han Anh Tuan', LoaiDT: 'THO_PHU', SDT: '0912333444', DiaChi: 'Binh Thanh, TP.HCM', MST: '', SoTaiKhoan: '1903344556677', NganHang: 'Techcombank', GhiChu: 'Tho gia cong co khi' }
  ];
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [{ wch: 10 }, { wch: 28 }, { wch: 10 }, { wch: 14 }, { wch: 30 }, { wch: 14 }, { wch: 18 }, { wch: 16 }, { wch: 34 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'DoiTac');
  XLSX.writeFile(wb, 'Mau_Import_NhaCungCap_DoiTac.xlsx');
}

async function handleImportDoiTacExcel_(input) {
  const file = input.files?.[0];
  if (!file) return;
  showLoader('Đang đọc file Excel & import nhà cung cấp...');
  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { raw: false, defval: '' });
    const rows = rawRows.map((r) => ({
      MaDT: String(r.MaDT ?? r['Mã ĐT'] ?? r['Mã NCC'] ?? '').trim(),
      TenDT: String(r.TenDT ?? r['Tên ĐT'] ?? r['Tên NCC'] ?? r['Tên nhà cung cấp'] ?? '').trim(),
      LoaiDT: String(r.LoaiDT ?? r['Loại'] ?? 'NCC').trim(),
      SDT: String(r.SDT ?? r['SĐT'] ?? r['Số điện thoại'] ?? '').trim(),
      DiaChi: String(r.DiaChi ?? r['Địa chỉ'] ?? '').trim(),
      MST: String(r.MST ?? r['Mã số thuế'] ?? '').trim(),
      SoTaiKhoan: String(r.SoTaiKhoan ?? r['Số tài khoản'] ?? '').trim(),
      NganHang: String(r.NganHang ?? r['Ngân hàng'] ?? '').trim(),
      GhiChu: String(r.GhiChu ?? r['Ghi chú'] ?? '').trim()
    })).filter((r) => r.TenDT);

    if (!rows.length) {
      toast('Không tìm thấy dòng hợp lệ (cần có cột TenDT).', 'error');
      return;
    }

    const res = await apiCall('importDoiTacBatch', { rows }, { isWrite: true });
    if (Array.isArray(res.list)) STATE.doiTac = res.list;
    toast(`Import NCC/Đối tác thành công! Thêm mới: ${res.inserted}, Cập nhật: ${res.updated}`, 'success');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); input.value = ''; }
}

async function runReconcileDaGiu_() {
  showLoader('Đang đối chiếu DaGiu...');
  try {
    const res = await apiCall('reconcileDaGiu', {}, { isWrite: true });
    toast(`Hoàn tất! Đã hiệu chỉnh ${res.fixedCount} mã vật tư.`, 'success');
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

async function runBackupJson_() {
  showLoader('Đang sao lưu .json lên Drive...');
  try {
    const res = await apiCall('backupDataJson', { label: document.getElementById('bk-label').value.trim() }, { isWrite: true });
    openModal('Sao lưu thành công', `<div class="space-y-2 text-xs"><p>File: <strong>${escHtml(res.fileName)}</strong> (${res.sizeKB} KB)</p><a href="${escHtml(res.url)}" target="_blank" class="inline-block px-4 py-2 rounded-lg bg-sky-600 text-white font-bold">Mở file sao lưu trên Drive</a></div>`);
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}

async function runCleanupSessions_(clearAll) {
  if (clearAll && !confirm('CẢNH BÁO: Thao tác này sẽ đăng xuất TẤT CẢ thiết bị (kể cả máy bạn)! Tiếp tục?')) return;
  showLoader('Đang dọn phiên đăng nhập...');
  try {
    const res = await apiCall('cleanupPhienDangNhap', { clearAll }, { isWrite: true });
    toast(`Đã xóa ${res.removed} phiên đăng nhập.`, 'success');
    if (clearAll) { lsRemove_('TOKEN'); showLoginScreen_(); }
  } catch (err) { toast(err.message, 'error'); } finally { hideLoader(); }
}