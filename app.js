/**
 * FRONTEND LOGIC / UNDA CupFlow (Keuangan UNDA Cup 2027)
 * Google Identity Services + Fetch API (Apps Script CORS-safe) + Chart.js + SheetJS
 */

// ================= KONFIGURASI API, GOOGLE OAUTH & REKENING RESMI =================
const API_URL = 'https://script.google.com/macros/s/AKfycbwr1S3Ynejx3h7kMl9ygrJnFcmae6iVL-Dpz28FJPfv-4M7-N_wiiMzdceTnBCQUIpWbA/exec';
const GOOGLE_CLIENT_ID = '849572979185-m9td7olouoorin9pqhi5q18u2afouohf.apps.googleusercontent.com';
const DEFAULT_BANK = 'BNI';
const DEFAULT_REKENING = 'Universitas Darwan Ali (193517710)';

// ================= STATE APLIKASI =================
const state = {
  idToken: localStorage.getItem('undacupflow_id_token') || '',
  user: null,
  spreadsheetUrl: '',
  configAdmins: [],
  dbAdmins: [],
  divisi: [],
  kategori: [],
  paketSponsor: [],
  transaksi: [],
  sponsor: [],
  filteredTransaksi: [],
  charts: {
    kategori: null,
    divisi: null
  },
  tempBenefits: []
};

// ================= INISIALISASI =================
document.addEventListener('DOMContentLoaded', () => {
  bindEvents();
  initGoogleSignIn();

  if (state.idToken) {
    loadInitialData();
  }
});

function initGoogleSignIn() {
  let attempts = 0;
  const timer = setInterval(() => {
    attempts++;
    if (window.google && window.google.accounts && window.google.accounts.id) {
      clearInterval(timer);
      if (!GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID.includes('GANTI_DENGAN')) {
        document.getElementById('googleSignInBtn').innerHTML =
          `<div class="text-expense text-sm">Google Client ID belum diatur di app.js</div>`;
        return;
      }

      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleGoogleCredentialResponse
      });

      window.google.accounts.id.renderButton(
        document.getElementById('googleSignInBtn'),
        {
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'pill',
          width: 280
        }
      );
    } else if (attempts > 40) {
      clearInterval(timer);
    }
  }, 150);
}

async function handleGoogleCredentialResponse(response) {
  const token = response && response.credential ? response.credential : '';
  if (!token) {
    showToast('Login Google dibatalkan atau gagal.', 'error');
    return;
  }

  try {
    state.idToken = token;
    await apiPost({ action: 'loginGoogle', id_token: token }, 'Memverifikasi akun Google...');
    localStorage.setItem('undacupflow_id_token', token);
    await loadInitialData();
    showToast('Selamat datang di UNDA CupFlow!', 'success');
  } catch (err) {
    state.idToken = '';
    localStorage.removeItem('undacupflow_id_token');
    showToast(err.message, 'error');
  }
}

// ================= KOMUNIKASI API (CORS-SAFE) =================
async function apiPost(payload, loadingMsg = 'Memproses data...') {
  if (!API_URL || API_URL.includes('GANTI_DENGAN')) {
    showToast('URL Web App Apps Script belum diatur di app.js!', 'error');
    throw new Error('API_URL belum dikonfigurasi');
  }

  showLoading(loadingMsg);
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({
        id_token: state.idToken,
        ...payload
      })
    });

    const json = await res.json();
    if (!json.success) {
      throw new Error(json.message || 'Permintaan gagal diproses server.');
    }
    return json;
  } finally {
    hideLoading();
  }
}

function handleLogout() {
  localStorage.removeItem('undacupflow_id_token');
  state.idToken = '';
  state.user = null;
  if (window.google && window.google.accounts && window.google.accounts.id) {
    window.google.accounts.id.disableAutoSelect();
  }
  switchTab('dashboard');
  document.getElementById('appShell').classList.add('hidden');
  document.getElementById('loginView').classList.remove('hidden');
  showToast('Anda telah keluar dari aplikasi.', 'success');
}

async function loadInitialData() {
  try {
    const res = await apiPost({ action: 'getInitialData' }, 'Memuat data keuangan...');
    const d = res.data;

    state.user = d.user;
    state.spreadsheetUrl = d.spreadsheetUrl || '';
    state.configAdmins = d.configAdmins || [];
    state.dbAdmins = d.dbAdmins || [];
    state.divisi = d.divisi || [];
    state.kategori = d.kategori || [];
    state.paketSponsor = d.paketSponsor || [];
    state.transaksi = d.transaksi || [];
    state.sponsor = d.sponsor || [];

    document.getElementById('loginView').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');

    renderUserInfo();
    populateDropdowns();
    renderDashboard();
    applyTransaksiFilter();
    renderSponsorList();
    renderLaporanLpj();
    if (isBendahara()) {
      renderKelolaAdmin();
    }
  } catch (err) {
    showToast(err.message, 'error');
    const msg = String(err.message || '').toLowerCase();
    if (msg.includes('token') || msg.includes('login') || msg.includes('akun google')) {
      handleLogout();
    }
  }
}

function isBendahara() {
  if (!state.user) return false;
  const p = String(state.user.peran || '').toLowerCase();
  return p === 'bendahara' || p === 'admin' || p === 'bendahara/admin';
}

function renderUserInfo() {
  document.getElementById('sidebarUserName').textContent = state.user.nama;
  document.getElementById('sidebarUserEmail').textContent = state.user.email || '';
  document.getElementById('sidebarUserMeta').textContent = `${state.user.peran} / ${state.user.divisi}`;
  document.getElementById('topbarRoleBadge').textContent = state.user.peran;

  const btnSidebar = document.getElementById('btnOpenSheetsSidebar');
  const btnTop = document.getElementById('btnOpenSheetsTop');
  const navAdmin = document.getElementById('navKelolaAdmin');
  const bottomAdmin = document.getElementById('bottomNavKelolaAdmin');

  if (isBendahara()) {
    navAdmin.classList.remove('hidden');
    bottomAdmin.classList.remove('hidden');
    if (state.spreadsheetUrl) {
      btnSidebar.href = state.spreadsheetUrl;
      btnTop.href = state.spreadsheetUrl;
      btnSidebar.classList.remove('hidden');
      btnTop.classList.remove('hidden');
    }
  } else {
    navAdmin.classList.add('hidden');
    bottomAdmin.classList.add('hidden');
    btnSidebar.classList.add('hidden');
    btnTop.classList.add('hidden');
  }
}

function populateDropdowns() {
  const divOptions = state.divisi.map(d => `<option value="${esc(d.nama)}">${esc(d.nama)}</option>`).join('');
  document.getElementById('filterDivisi').innerHTML = `<option value="">Semua Divisi</option>${divOptions}`;
  document.getElementById('filterLaporanDivisi').innerHTML = `<option value="">Semua Divisi</option>${divOptions}`;
  document.getElementById('trxDivisi').innerHTML = divOptions;

  const katOptions = state.kategori.map(k => `<option value="${esc(k.nama)}">${esc(k.nama)}</option>`).join('');
  document.getElementById('trxKategori').innerHTML = katOptions;

  const paketOptions = state.paketSponsor.map(p => `<option value="${esc(p.nama)}">${esc(p.nama)}</option>`).join('');
  document.getElementById('filterSpnPaket').innerHTML = `<option value="">Semua Paket</option>${paketOptions}`;
  document.getElementById('spnPaket').innerHTML = paketOptions;

  const pics = [...new Set(state.transaksi.map(t => t.PIC_Uang).filter(Boolean))].sort();
  document.getElementById('filterPic').innerHTML =
    `<option value="">Semua PIC</option>` +
    pics.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
}

// ================= KELOLA ADMIN =================
function renderKelolaAdmin() {
  if (!isBendahara()) return;

  const dbList = state.dbAdmins || [];
  const cfgList = state.configAdmins || [];

  document.getElementById('dbAdminCount').textContent = dbList.length;
  document.getElementById('configAdminCount').textContent = cfgList.length;

  const dbEl = document.getElementById('dbAdminList');
  if (dbList.length === 0) {
    dbEl.innerHTML = `<p class="empty-text">Belum ada admin tambahan dari database.</p>`;
  } else {
    dbEl.innerHTML = dbList.map(a => `
      <div class="attention-item">
        <div>
          <strong>${esc(a.email)}</strong>
          <div class="text-muted text-sm">${esc(a.nama || 'Admin / Bendahara')} / ${esc(a.divisi || 'Sekretariat')}</div>
        </div>
        <button type="button" class="btn btn-ghost-danger btn-sm" onclick="removeDbAdmin('${esc(a.email)}')">Hapus</button>
      </div>
    `).join('');
  }

  const cfgEl = document.getElementById('configAdminList');
  if (cfgList.length === 0) {
    cfgEl.innerHTML = `<p class="empty-text">Tidak ada email di CONFIG.SUPER_ADMIN_EMAILS.</p>`;
  } else {
    cfgEl.innerHTML = cfgList.map(email => `
      <div class="attention-item">
        <div>
          <strong>${esc(email)}</strong> <span class="badge badge-neutral">CONFIG</span>
          <div class="text-muted text-sm">Selalu aktif &amp; tidak dapat dihapus dari halaman ini</div>
        </div>
      </div>
    `).join('');
  }
}

async function handleAddAdmin(e) {
  e.preventDefault();
  if (!isBendahara()) return;

  const email = document.getElementById('inputAdminEmail').value.trim().toLowerCase();
  const nama = document.getElementById('inputAdminNama').value.trim();
  const divisi = document.getElementById('inputAdminDivisi').value.trim() || 'Sekretariat';

  if (!email) return;

  try {
    const res = await apiPost({
      action: 'addAdmin',
      data: { email, nama, divisi }
    }, 'Menambahkan admin...');
    document.getElementById('formAddAdmin').reset();
    document.getElementById('inputAdminDivisi').value = 'Sekretariat';
    showToast(res.message, 'success');
    await loadInitialData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function removeDbAdmin(email) {
  if (!isBendahara()) return;
  if (!confirm(`Hapus akses admin untuk ${email}?`)) return;

  try {
    const res = await apiPost({
      action: 'removeAdmin',
      email
    }, 'Menghapus akses admin...');
    showToast(res.message, 'success');
    await loadInitialData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ================= DASHBOARD =================
function renderDashboard() {
  const validTrx = state.transaksi.filter(t => t.Status_Verifikasi !== 'Ditolak');

  let totalMasuk = 0, countMasuk = 0;
  let totalKeluar = 0, countKeluar = 0;
  let saldoCash = 0, saldoTransfer = 0;

  const perKategori = {};
  const perDivisi = {};

  validTrx.forEach(t => {
    const nom = Number(t.Nominal) || 0;
    const isMasuk = t.Jenis === 'Pemasukan';

    if (isMasuk) {
      totalMasuk += nom;
      countMasuk++;
      if (t.Metode === 'Cash') saldoCash += nom;
      else saldoTransfer += nom;
    } else {
      totalKeluar += nom;
      countKeluar++;
      if (t.Metode === 'Cash') saldoCash -= nom;
      else saldoTransfer -= nom;

      perKategori[t.Kategori] = (perKategori[t.Kategori] || 0) + nom;
      perDivisi[t.Divisi] = (perDivisi[t.Divisi] || 0) + nom;
    }
  });

  document.getElementById('statPemasukan').textContent = formatRupiah(totalMasuk);
  document.getElementById('statPemasukanCount').textContent = `${countMasuk} transaksi`;
  document.getElementById('statPengeluaran').textContent = formatRupiah(totalKeluar);
  document.getElementById('statPengeluaranCount').textContent = `${countKeluar} transaksi`;
  document.getElementById('statSaldo').textContent = formatRupiah(totalMasuk - totalKeluar);
  document.getElementById('statSaldoCash').textContent = formatRupiah(saldoCash);
  document.getElementById('statSaldoTransfer').textContent = formatRupiah(saldoTransfer);

  renderAttentionList();
  renderBudgetProgress(perDivisi);
  renderCharts(perKategori, perDivisi);
  renderSponsorSummary();
}

function renderAttentionList() {
  const container = document.getElementById('attentionList');
  const items = [];
  const today = getTodayYmd();

  const tanpaNota = state.transaksi.filter(t => t.Jenis === 'Pengeluaran' && !t.Link_Nota && t.Status_Verifikasi !== 'Ditolak');
  const menungguVerif = state.transaksi.filter(t => t.Status_Verifikasi === 'Menunggu');
  const reimbursePending = state.transaksi.filter(t => t.Perlu_Reimburse === 'Ya' && t.Status_Reimburse !== 'Sudah Dibayar' && t.Status_Verifikasi !== 'Ditolak');
  const sponsorTelat = state.sponsor.filter(s =>
    s.Jatuh_Tempo && s.Jatuh_Tempo < today && Number(s.Sisa_Komitmen) > 0 &&
    s.Status_Pipeline !== 'Lunas' && s.Status_Pipeline !== 'Batal'
  );

  if (menungguVerif.length > 0) {
    items.push({ text: `${menungguVerif.length} transaksi menunggu verifikasi Bendahara`, tab: 'transaksi', danger: false });
  }
  if (tanpaNota.length > 0) {
    items.push({ text: `${tanpaNota.length} transaksi pengeluaran belum melampirkan nota`, tab: 'transaksi', danger: true });
  }
  if (reimbursePending.length > 0) {
    items.push({ text: `${reimbursePending.length} pengajuan reimburse belum dibayar`, tab: 'transaksi', danger: false });
  }
  if (sponsorTelat.length > 0) {
    items.push({ text: `${sponsorTelat.length} sponsor melewati tanggal jatuh tempo`, tab: 'sponsor', danger: true });
  }

  if (items.length === 0) {
    container.innerHTML = `<p class="empty-text">Semua beres! Tidak ada item yang perlu perhatian.</p>`;
    return;
  }

  container.innerHTML = items.map(it => `
    <div class="attention-item ${it.danger ? 'danger' : ''}" onclick="switchTab('${it.tab}')">
      <span>${esc(it.text)}</span>
      <strong>Lihat &rarr;</strong>
    </div>
  `).join('');
}

function renderBudgetProgress(perDivisi) {
  const container = document.getElementById('budgetList');
  if (state.divisi.length === 0) {
    container.innerHTML = `<p class="empty-text">Data anggaran divisi belum tersedia.</p>`;
    return;
  }

  container.innerHTML = state.divisi.map(d => {
    const realisasi = perDivisi[d.nama] || 0;
    const anggaran = Number(d.anggaran) || 0;
    const persen = anggaran > 0 ? Math.round((realisasi / anggaran) * 100) : 0;
    const barWidth = Math.min(persen, 100);

    let barClass = '';
    let labelWarn = '';
    if (persen >= 100) {
      barClass = 'over';
      labelWarn = ' <span class="badge badge-expense">Melebihi Anggaran!</span>';
    } else if (persen >= 80) {
      barClass = 'warn';
      labelWarn = ' <span class="badge badge-warning">Hampir Habis</span>';
    }

    return `
      <div class="budget-item">
        <div class="budget-item-top">
          <div><strong>${esc(d.nama)}</strong>${labelWarn}</div>
          <div>${formatRupiah(realisasi)} / ${formatRupiah(anggaran)} (<strong>${persen}%</strong>)</div>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${barClass}" style="width: ${barWidth}%"></div>
        </div>
      </div>
    `;
  }).join('');
}

function renderCharts(perKategori, perDivisi) {
  if (typeof Chart === 'undefined') return;

  const palette = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#db2777', '#4f46e5', '#65a30d', '#ea580c'];

  const katLabels = Object.keys(perKategori);
  const katData = Object.values(perKategori);
  if (state.charts.kategori) state.charts.kategori.destroy();
  state.charts.kategori = new Chart(document.getElementById('chartKategori'), {
    type: 'doughnut',
    data: {
      labels: katLabels.length ? katLabels : ['Belum ada data'],
      datasets: [{
        data: katData.length ? katData : [1],
        backgroundColor: katData.length ? palette : ['#e2e8f0']
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } }
    }
  });

  const divLabels = Object.keys(perDivisi);
  const divData = Object.values(perDivisi);
  if (state.charts.divisi) state.charts.divisi.destroy();
  state.charts.divisi = new Chart(document.getElementById('chartDivisi'), {
    type: 'bar',
    data: {
      labels: divLabels,
      datasets: [{
        label: 'Pengeluaran (Rp)',
        data: divData,
        backgroundColor: '#2563eb',
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true }
      }
    }
  });
}

function renderSponsorSummary() {
  const aktif = state.sponsor.filter(s => s.Status_Pipeline !== 'Batal');
  const totalKomitmen = aktif.reduce((sum, s) => sum + (Number(s.Nilai_Komitmen) || 0), 0);
  const totalDiterima = aktif.reduce((sum, s) => sum + (Number(s.Nilai_Diterima) || 0), 0);
  const totalSisa = aktif.reduce((sum, s) => sum + (Number(s.Sisa_Komitmen) || 0), 0);

  document.getElementById('spnStatKomitmen').textContent = formatRupiah(totalKomitmen);
  document.getElementById('spnStatDiterima').textContent = formatRupiah(totalDiterima);
  document.getElementById('spnStatSisa').textContent = formatRupiah(totalSisa);
  document.getElementById('spnStatTotal').textContent = `${state.sponsor.length} instansi`;

  const countMap = {};
  state.sponsor.forEach(s => {
    countMap[s.Status_Pipeline] = (countMap[s.Status_Pipeline] || 0) + 1;
  });

  const wrap = document.getElementById('spnStatusBadges');
  wrap.innerHTML = Object.entries(countMap)
    .map(([status, cnt]) => `<span class="badge badge-neutral">${esc(status)}: ${cnt}</span>`)
    .join('');
}

// ================= TRANSAKSI =================
function applyTransaksiFilter() {
  const q = document.getElementById('filterSearch').value.trim().toLowerCase();
  const tglDari = document.getElementById('filterTanggalDari').value;
  const tglSampai = document.getElementById('filterTanggalSampai').value;
  const divisi = document.getElementById('filterDivisi').value;
  const jenis = document.getElementById('filterJenis').value;
  const metode = document.getElementById('filterMetode').value;
  const pic = document.getElementById('filterPic').value;
  const verif = document.getElementById('filterVerifikasi').value;
  const sortBy = document.getElementById('sortTransaksi').value;

  let list = state.transaksi.filter(t => {
    if (q) {
      const hay = `${t.ID_Transaksi} ${t.Keterangan} ${t.Kebutuhan} ${t.PIC_Uang} ${t.Divisi} ${t.Kategori} ${t.Diinput_Oleh}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (tglDari && t.Tanggal < tglDari) return false;
    if (tglSampai && t.Tanggal > tglSampai) return false;
    if (divisi && t.Divisi !== divisi) return false;
    if (jenis && t.Jenis !== jenis) return false;
    if (metode && t.Metode !== metode) return false;
    if (pic && t.PIC_Uang !== pic) return false;
    if (verif && t.Status_Verifikasi !== verif) return false;
    return true;
  });

  list.sort((a, b) => {
    if (sortBy === 'tanggal_asc') return String(a.Tanggal).localeCompare(String(b.Tanggal));
    if (sortBy === 'nominal_desc') return (Number(b.Nominal) || 0) - (Number(a.Nominal) || 0);
    if (sortBy === 'nominal_asc') return (Number(a.Nominal) || 0) - (Number(b.Nominal) || 0);
    return String(b.Tanggal).localeCompare(String(a.Tanggal)) || String(b.ID_Transaksi).localeCompare(String(a.ID_Transaksi));
  });

  state.filteredTransaksi = list;
  renderTransaksiTable(list);
}

function renderTransaksiTable(list) {
  const tbody = document.getElementById('transaksiTbody');
  document.getElementById('trxCountInfo').textContent = `${list.length} transaksi`;

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-text">Tidak ada transaksi yang sesuai filter.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(t => {
    const isMasuk = t.Jenis === 'Pemasukan';
    const nomClass = isMasuk ? 'text-income' : 'text-expense';
    const sign = isMasuk ? '+' : '-';
    const verifBadge = getVerifBadge(t.Status_Verifikasi);
    const notaIcon = t.Link_Nota ? '📎' : '';

    return `
      <tr onclick="openDetailTransaksi('${esc(t.ID_Transaksi)}')">
        <td>
          <strong>${esc(t.ID_Transaksi)}</strong> ${notaIcon}<br />
          <span class="text-muted text-sm">${formatTanggalIndo(t.Tanggal)}</span>
        </td>
        <td>
          <span class="badge ${isMasuk ? 'badge-income' : 'badge-expense'}">${esc(t.Jenis)}</span>
          <strong>${esc(t.Keterangan)}</strong>
          ${t.Kebutuhan ? `<div class="text-muted text-sm">${esc(t.Kebutuhan)}</div>` : ''}
        </td>
        <td>
          <div>${esc(t.Divisi)}</div>
          <span class="text-muted text-sm">${esc(t.Kategori)}</span>
        </td>
        <td>
          <div>${esc(t.PIC_Uang)}</div>
          <span class="text-muted text-sm">${esc(t.Metode)}${t.Bank_Ewallet ? ' / ' + esc(t.Bank_Ewallet) : ''}</span>
        </td>
        <td class="text-right">
          <strong class="${nomClass}">${sign} ${formatRupiah(t.Nominal)}</strong>
          <div class="text-muted text-sm">${esc(t.Status_Pembayaran)}</div>
        </td>
        <td>
          ${verifBadge}
          ${t.Perlu_Reimburse === 'Ya' ? `<div class="text-sm text-muted">Reimburse: ${esc(t.Status_Reimburse)}</div>` : ''}
        </td>
      </tr>
    `;
  }).join('');
}

function openFormTransaksi(editId = null) {
  const form = document.getElementById('formTransaksi');
  form.reset();
  document.getElementById('trxId').value = '';
  document.getElementById('trxNotaPreview').classList.add('hidden');
  document.getElementById('trxNotaPreview').innerHTML = '';

  if (editId) {
    const t = state.transaksi.find(x => x.ID_Transaksi === editId);
    if (!t) return;
    document.getElementById('modalTransaksiTitle').textContent = `Edit Transaksi ${t.ID_Transaksi}`;
    document.getElementById('trxId').value = t.ID_Transaksi;
    document.getElementById('trxTanggal').value = t.Tanggal;
    document.getElementById('trxJenis').value = t.Jenis;
    document.getElementById('trxDivisi').value = t.Divisi;
    document.getElementById('trxKategori').value = t.Kategori;
    document.getElementById('trxKeterangan').value = t.Keterangan;
    document.getElementById('trxKebutuhan').value = t.Kebutuhan || '';
    document.getElementById('trxJumlah').value = t.Jumlah || '';
    document.getElementById('trxSatuan').value = t.Satuan || '';
    document.getElementById('trxHargaSatuan').value = t.Harga_Satuan || '';
    document.getElementById('trxNominal').value = t.Nominal;
    document.getElementById('trxPicUang').value = t.PIC_Uang;
    document.getElementById('trxMetode').value = t.Metode;
    document.getElementById('trxBank').value = t.Bank_Ewallet || '';
    document.getElementById('trxRekening').value = t.Nama_Rekening || '';
    document.getElementById('trxSumberDana').value = t.Sumber_Dana || 'Kas Panitia';
    document.getElementById('trxStatusBayar').value = t.Status_Pembayaran || 'Lunas';
    document.getElementById('trxPerluReimburse').value = t.Perlu_Reimburse || 'Tidak';
    document.getElementById('trxStatusReimburse').value = t.Status_Reimburse === 'Sudah Dibayar' ? 'Sudah Dibayar' : 'Diajukan';
    document.getElementById('trxCatatan').value = t.Catatan || '';
  } else {
    document.getElementById('modalTransaksiTitle').textContent = 'Catat Transaksi Baru';
    document.getElementById('trxTanggal').value = getTodayYmd();
    document.getElementById('trxPicUang').value = state.user ? state.user.nama : '';
    if (state.user && state.user.divisi) {
      const divSelect = document.getElementById('trxDivisi');
      if ([...divSelect.options].some(o => o.value === state.user.divisi)) {
        divSelect.value = state.user.divisi;
      }
    }
  }

  toggleTransferFields();
  toggleReimburseField();
  updateNominalPreview();
  openModal('modalTransaksi');
}

async function handleSaveTransaksi(e) {
  e.preventDefault();
  const editId = document.getElementById('trxId').value;
  const jenis = document.getElementById('trxJenis').value;
  const nominal = Number(document.getElementById('trxNominal').value) || 0;
  const fileInput = document.getElementById('trxFileNota');
  const file = fileInput.files[0];

  if (nominal <= 0) {
    showToast('Nominal transaksi wajib lebih dari Rp 0.', 'error');
    return;
  }

  if (!editId && jenis === 'Pengeluaran' && nominal > 50000 && !file) {
    showToast('Nota/bukti wajib diupload untuk pengeluaran di atas Rp 50.000!', 'error');
    return;
  }

  let fileNotaPayload = null;
  if (file) {
    try {
      showLoading('Mengompres & menyiapkan nota...');
      fileNotaPayload = await prepareFileUpload(file);
    } catch (err) {
      hideLoading();
      showToast(err.message, 'error');
      return;
    }
  }

  const data = {
    ID_Transaksi: editId || undefined,
    Tanggal: document.getElementById('trxTanggal').value,
    Jenis: jenis,
    Divisi: document.getElementById('trxDivisi').value,
    Kategori: document.getElementById('trxKategori').value,
    Keterangan: document.getElementById('trxKeterangan').value.trim(),
    Kebutuhan: document.getElementById('trxKebutuhan').value.trim(),
    Jumlah: document.getElementById('trxJumlah').value,
    Satuan: document.getElementById('trxSatuan').value.trim(),
    Harga_Satuan: document.getElementById('trxHargaSatuan').value,
    Nominal: nominal,
    PIC_Uang: document.getElementById('trxPicUang').value.trim(),
    Metode: document.getElementById('trxMetode').value,
    Bank_Ewallet: document.getElementById('trxBank').value.trim(),
    Nama_Rekening: document.getElementById('trxRekening').value.trim(),
    Sumber_Dana: document.getElementById('trxSumberDana').value,
    Status_Pembayaran: document.getElementById('trxStatusBayar').value,
    Perlu_Reimburse: document.getElementById('trxPerluReimburse').value,
    Status_Reimburse: document.getElementById('trxStatusReimburse').value,
    Catatan: document.getElementById('trxCatatan').value.trim(),
    file_nota: fileNotaPayload
  };

  try {
    const action = editId ? 'updateTransaksi' : 'addTransaksi';
    const res = await apiPost({ action, data }, 'Menyimpan transaksi...');
    closeModal('modalTransaksi');
    showToast(res.message, 'success');
    await loadInitialData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openDetailTransaksi(id) {
  const t = state.transaksi.find(x => x.ID_Transaksi === id);
  if (!t) return;

  document.getElementById('detailTrxTitle').textContent = `Detail ${t.ID_Transaksi}`;
  const qtyText = t.Jumlah ? `${t.Jumlah} ${t.Satuan || ''} x ${formatRupiah(t.Harga_Satuan || 0)}` : '-';

  document.getElementById('detailTrxBody').innerHTML = `
    <div class="detail-grid">
      <div class="detail-row"><span>Tanggal</span><strong>${formatTanggalIndo(t.Tanggal)}</strong></div>
      <div class="detail-row"><span>Jenis</span><strong>${esc(t.Jenis)}</strong></div>
      <div class="detail-row"><span>Divisi / Kategori</span><strong>${esc(t.Divisi)} / ${esc(t.Kategori)}</strong></div>
      <div class="detail-row"><span>Keterangan</span><strong>${esc(t.Keterangan)}</strong></div>
      <div class="detail-row"><span>Kebutuhan</span><strong>${esc(t.Kebutuhan || '-')}</strong></div>
      <div class="detail-row"><span>Rincian Qty</span><strong>${qtyText}</strong></div>
      <div class="detail-row"><span>Nominal</span><strong class="${t.Jenis === 'Pemasukan' ? 'text-income' : 'text-expense'}">${formatRupiah(t.Nominal)}</strong></div>
      <div class="detail-row"><span>PIC Uang</span><strong>${esc(t.PIC_Uang)}</strong></div>
      <div class="detail-row"><span>Metode</span><strong>${esc(t.Metode)} ${t.Bank_Ewallet ? `(${esc(t.Bank_Ewallet)} - ${esc(t.Nama_Rekening)})` : ''}</strong></div>
      <div class="detail-row"><span>Sumber Dana</span><strong>${esc(t.Sumber_Dana)}</strong></div>
      <div class="detail-row"><span>Status Pembayaran</span><strong>${esc(t.Status_Pembayaran)}</strong></div>
      <div class="detail-row"><span>Reimburse</span><strong>${esc(t.Perlu_Reimburse)} (${esc(t.Status_Reimburse || '-')})</strong></div>
      <div class="detail-row"><span>Catatan</span><strong>${esc(t.Catatan || '-')}</strong></div>
      <div class="detail-row"><span>Diinput Oleh</span><strong>${esc(t.Diinput_Oleh)} (${esc(t.Waktu_Input)})</strong></div>
      <div class="detail-row"><span>Status Verifikasi</span><strong>${getVerifBadge(t.Status_Verifikasi)}</strong></div>
      ${t.Alasan_Penolakan ? `<div class="detail-row"><span>Alasan Penolakan</span><strong class="text-expense">${esc(t.Alasan_Penolakan)}</strong></div>` : ''}
      ${t.Diverifikasi_Oleh ? `<div class="detail-row"><span>Diverifikasi Oleh</span><strong>${esc(t.Diverifikasi_Oleh)}</strong></div>` : ''}
      <div class="detail-row">
        <span>Bukti / Nota</span>
        <strong>${t.Link_Nota ? `<a href="${esc(t.Link_Nota)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">Buka Nota di Drive ↗</a>` : 'Belum ada nota'}</strong>
      </div>
    </div>
  `;

  const footer = document.getElementById('detailTrxFooter');
  if (isBendahara()) {
    footer.innerHTML = `
      <button class="btn btn-success btn-sm" onclick="verifyTransaksi('${esc(t.ID_Transaksi)}', 'Disetujui')">✓ Setujui</button>
      <button class="btn btn-danger btn-sm" onclick="verifyTransaksi('${esc(t.ID_Transaksi)}', 'Ditolak')">✕ Tolak</button>
      ${t.Perlu_Reimburse === 'Ya' && t.Status_Reimburse !== 'Sudah Dibayar'
        ? `<button class="btn btn-primary btn-sm" onclick="markReimbursePaid('${esc(t.ID_Transaksi)}')">💸 Reimburse Dibayar</button>` : ''}
      <button class="btn btn-outline btn-sm" onclick="closeModal('modalDetailTransaksi'); openFormTransaksi('${esc(t.ID_Transaksi)}')">Edit</button>
      <button class="btn btn-ghost-danger btn-sm" onclick="deleteTransaksi('${esc(t.ID_Transaksi)}')">Hapus</button>
    `;
  } else {
    footer.innerHTML = `<button class="btn btn-outline btn-sm" onclick="closeModal('modalDetailTransaksi')">Tutup</button>`;
  }

  openModal('modalDetailTransaksi');
}

async function verifyTransaksi(id, status) {
  let alasan = '';
  if (status === 'Ditolak') {
    alasan = prompt('Masukkan alasan penolakan transaksi ini:');
    if (alasan === null) return;
  }

  try {
    const res = await apiPost({
      action: 'verifyTransaksi',
      data: { ID_Transaksi: id, Status_Verifikasi: status, Alasan_Penolakan: alasan }
    }, 'Memperbarui status verifikasi...');
    closeModal('modalDetailTransaksi');
    showToast(res.message, 'success');
    await loadInitialData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function markReimbursePaid(id) {
  try {
    const res = await apiPost({
      action: 'updateReimburse',
      data: { ID_Transaksi: id, Status_Reimburse: 'Sudah Dibayar' }
    }, 'Memperbarui status reimburse...');
    closeModal('modalDetailTransaksi');
    showToast(res.message, 'success');
    await loadInitialData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteTransaksi(id) {
  if (!confirm(`Yakin ingin menghapus transaksi ${id}? Tindakan ini tidak dapat dibatalkan.`)) return;
  try {
    const res = await apiPost({ action: 'deleteTransaksi', id }, 'Menghapus transaksi...');
    closeModal('modalDetailTransaksi');
    showToast(res.message, 'success');
    await loadInitialData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ================= SPONSOR =================
function renderSponsorList() {
  const q = document.getElementById('filterSpnSearch').value.trim().toLowerCase();
  const status = document.getElementById('filterSpnStatus').value;
  const paket = document.getElementById('filterSpnPaket').value;

  const list = state.sponsor.filter(s => {
    if (q) {
      const hay = `${s.ID_Sponsor} ${s.Nama_Instansi} ${s.PIC_Panitia} ${s.Kontak_PIC_Sponsor}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (status && s.Status_Pipeline !== status) return false;
    if (paket && s.Paket_Tier !== paket) return false;
    return true;
  });

  document.getElementById('spnCountInfo').textContent = `${list.length} sponsor`;
  const container = document.getElementById('sponsorList');

  if (list.length === 0) {
    container.innerHTML = `<p class="empty-text">Belum ada data sponsor yang sesuai.</p>`;
    return;
  }

  container.innerHTML = list.map(s => {
    const benefits = parseBenefits(s.Kontraprestasi_JSON);
    const doneCount = benefits.filter(b => b.done).length;
    const canRecordIncome = s.Bentuk_Sponsor !== 'Barang' && s.Status_Pipeline !== 'Batal';

    return `
      <div class="sponsor-card">
        <div class="sponsor-card-head">
          <div>
            <div class="sponsor-card-title">${esc(s.Nama_Instansi)}</div>
            <div class="sponsor-meta">${esc(s.ID_Sponsor)} / Paket <strong>${esc(s.Paket_Tier)}</strong> / PIC: ${esc(s.PIC_Panitia)}</div>
          </div>
          <span class="badge badge-primary">${esc(s.Status_Pipeline)}</span>
        </div>

        <div class="sponsor-money-row">
          <div><span class="text-muted">Komitmen</span><br /><strong>${formatRupiah(s.Nilai_Komitmen)}</strong></div>
          <div><span class="text-muted">Diterima</span><br /><strong class="text-income">${formatRupiah(s.Nilai_Diterima)}</strong></div>
          <div><span class="text-muted">Sisa</span><br /><strong class="text-expense">${formatRupiah(s.Sisa_Komitmen)}</strong></div>
        </div>

        <div class="sponsor-meta">
          Jatuh Tempo: <strong>${s.Jatuh_Tempo ? formatTanggalIndo(s.Jatuh_Tempo) : '-'}</strong> /
          Kontraprestasi: <strong>${doneCount}/${benefits.length} dipenuhi</strong>
        </div>

        <div class="sponsor-card-actions">
          <button class="btn btn-outline btn-sm" onclick="openDetailSponsor('${esc(s.ID_Sponsor)}')">Detail</button>
          ${canRecordIncome ? `<button class="btn btn-success btn-sm" onclick="openSponsorIncomeModal('${esc(s.ID_Sponsor)}')">+ Catat sebagai Pemasukan</button>` : ''}
          ${isBendahara() ? `<button class="btn btn-outline btn-sm" onclick="openFormSponsor('${esc(s.ID_Sponsor)}')">Edit</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function openFormSponsor(editId = null) {
  document.getElementById('formSponsor').reset();
  document.getElementById('spnId').value = '';

  if (editId) {
    const s = state.sponsor.find(x => x.ID_Sponsor === editId);
    if (!s) return;
    document.getElementById('modalSponsorTitle').textContent = `Edit Sponsor ${s.ID_Sponsor}`;
    document.getElementById('spnId').value = s.ID_Sponsor;
    document.getElementById('spnNama').value = s.Nama_Instansi;
    document.getElementById('spnKontak').value = s.Kontak_PIC_Sponsor || '';
    document.getElementById('spnPicPanitia').value = s.PIC_Panitia || '';
    document.getElementById('spnPaket').value = s.Paket_Tier;
    document.getElementById('spnBentuk').value = s.Bentuk_Sponsor;
    document.getElementById('spnStatus').value = s.Status_Pipeline;
    document.getElementById('spnKomitmen').value = s.Nilai_Komitmen || 0;
    document.getElementById('spnEstimasiBarang').value = s.Estimasi_Barang || 0;
    document.getElementById('spnDiterima').value = s.Nilai_Diterima || 0;
    document.getElementById('spnJatuhTempo').value = s.Jatuh_Tempo || '';
    document.getElementById('spnCatatan').value = s.Catatan || '';
    state.tempBenefits = parseBenefits(s.Kontraprestasi_JSON);
  } else {
    document.getElementById('modalSponsorTitle').textContent = 'Tambah Sponsor Baru';
    document.getElementById('spnPicPanitia').value = state.user ? state.user.nama : '';
    applyDefaultBenefitsFromPaket();
  }

  renderTempBenefits();
  openModal('modalSponsor');
}

function applyDefaultBenefitsFromPaket() {
  const paketNama = document.getElementById('spnPaket').value;
  const found = state.paketSponsor.find(p => p.nama === paketNama);
  if (found && found.benefitDefault) {
    state.tempBenefits = found.benefitDefault
      .split(',')
      .map(t => ({ text: t.trim(), done: false }))
      .filter(b => b.text);
  } else {
    state.tempBenefits = [];
  }
  renderTempBenefits();
}

function renderTempBenefits() {
  const wrap = document.getElementById('spnBenefitList');
  if (state.tempBenefits.length === 0) {
    wrap.innerHTML = `<div class="text-muted text-sm">Belum ada item kontraprestasi.</div>`;
    return;
  }

  wrap.innerHTML = state.tempBenefits.map((b, idx) => `
    <div class="benefit-item">
      <label>
        <input type="checkbox" ${b.done ? 'checked' : ''} onchange="toggleTempBenefit(${idx}, this.checked)" />
        <span>${esc(b.text)}</span>
      </label>
      <button type="button" class="btn btn-ghost-danger btn-sm" onclick="removeTempBenefit(${idx})">&times;</button>
    </div>
  `).join('');
}

function toggleTempBenefit(idx, checked) {
  if (state.tempBenefits[idx]) state.tempBenefits[idx].done = checked;
}

function removeTempBenefit(idx) {
  state.tempBenefits.splice(idx, 1);
  renderTempBenefits();
}

async function handleSaveSponsor(e) {
  e.preventDefault();
  const editId = document.getElementById('spnId').value;
  const fileMou = document.getElementById('spnFileMou').files[0];
  const fileBukti = document.getElementById('spnFileBukti').files[0];

  let mouPayload = null, buktiPayload = null;
  try {
    if (fileMou) {
      showLoading('Menyiapkan file MoU...');
      mouPayload = await prepareFileUpload(fileMou);
    }
    if (fileBukti) {
      showLoading('Menyiapkan bukti transfer...');
      buktiPayload = await prepareFileUpload(fileBukti);
    }
  } catch (err) {
    hideLoading();
    showToast(err.message, 'error');
    return;
  }

  const data = {
    ID_Sponsor: editId || undefined,
    Nama_Instansi: document.getElementById('spnNama').value.trim(),
    Kontak_PIC_Sponsor: document.getElementById('spnKontak').value.trim(),
    PIC_Panitia: document.getElementById('spnPicPanitia').value.trim(),
    Paket_Tier: document.getElementById('spnPaket').value,
    Bentuk_Sponsor: document.getElementById('spnBentuk').value,
    Status_Pipeline: document.getElementById('spnStatus').value,
    Nilai_Komitmen: Number(document.getElementById('spnKomitmen').value) || 0,
    Estimasi_Barang: Number(document.getElementById('spnEstimasiBarang').value) || 0,
    Nilai_Diterima: Number(document.getElementById('spnDiterima').value) || 0,
    Jatuh_Tempo: document.getElementById('spnJatuhTempo').value,
    Kontraprestasi_JSON: state.tempBenefits,
    Catatan: document.getElementById('spnCatatan').value.trim(),
    file_mou: mouPayload,
    file_bukti: buktiPayload
  };

  try {
    const action = editId ? 'updateSponsor' : 'addSponsor';
    const res = await apiPost({ action, data }, 'Menyimpan data sponsor...');
    closeModal('modalSponsor');
    showToast(res.message, 'success');
    await loadInitialData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openDetailSponsor(id) {
  const s = state.sponsor.find(x => x.ID_Sponsor === id);
  if (!s) return;

  const benefits = parseBenefits(s.Kontraprestasi_JSON);
  document.getElementById('detailSpnTitle').textContent = `${s.Nama_Instansi} (${s.ID_Sponsor})`;
  document.getElementById('detailSpnBody').innerHTML = `
    <div class="detail-grid">
      <div class="detail-row"><span>Kontak PIC Sponsor</span><strong>${esc(s.Kontak_PIC_Sponsor || '-')}</strong></div>
      <div class="detail-row"><span>PIC Panitia</span><strong>${esc(s.PIC_Panitia)}</strong></div>
      <div class="detail-row"><span>Paket / Bentuk</span><strong>${esc(s.Paket_Tier)} / ${esc(s.Bentuk_Sponsor)}</strong></div>
      <div class="detail-row"><span>Status Pipeline</span><strong>${esc(s.Status_Pipeline)}</strong></div>
      <div class="detail-row"><span>Nilai Komitmen Dana</span><strong>${formatRupiah(s.Nilai_Komitmen)}</strong></div>
      <div class="detail-row"><span>Estimasi Nilai Barang</span><strong>${formatRupiah(s.Estimasi_Barang)}</strong></div>
      <div class="detail-row"><span>Sudah Diterima</span><strong class="text-income">${formatRupiah(s.Nilai_Diterima)}</strong></div>
      <div class="detail-row"><span>Sisa Piutang</span><strong class="text-expense">${formatRupiah(s.Sisa_Komitmen)}</strong></div>
      <div class="detail-row"><span>Jatuh Tempo</span><strong>${s.Jatuh_Tempo ? formatTanggalIndo(s.Jatuh_Tempo) : '-'}</strong></div>
      <div class="detail-row"><span>MoU / Surat Kerja Sama</span><strong>${s.Link_MoU ? `<a href="${esc(s.Link_MoU)}" target="_blank" rel="noopener">Buka MoU ↗</a>` : '-'}</strong></div>
      <div class="detail-row"><span>Bukti Transfer</span><strong>${s.Link_Bukti_Transfer ? `<a href="${esc(s.Link_Bukti_Transfer)}" target="_blank" rel="noopener">Buka Bukti ↗</a>` : '-'}</strong></div>
      <div class="detail-row"><span>Catatan</span><strong>${esc(s.Catatan || '-')}</strong></div>
    </div>
    <div style="margin-top:14px;">
      <strong>Checklist Kontraprestasi:</strong>
      <div class="benefit-list" style="margin-top:6px;">
        ${benefits.length ? benefits.map(b => `
          <div class="benefit-item">
            <span>${b.done ? '✅' : '⬜'} ${esc(b.text)}</span>
            <span class="badge ${b.done ? 'badge-income' : 'badge-neutral'}">${b.done ? 'Sudah dipenuhi' : 'Belum'}</span>
          </div>
        `).join('') : '<span class="text-muted text-sm">Tidak ada daftar kontraprestasi.</span>'}
      </div>
    </div>
  `;

  const footer = document.getElementById('detailSpnFooter');
  footer.innerHTML = `
    ${isBendahara() ? `<button class="btn btn-outline btn-sm" onclick="closeModal('modalDetailSponsor'); openFormSponsor('${esc(s.ID_Sponsor)}')">Edit</button>` : ''}
    ${isBendahara() ? `<button class="btn btn-ghost-danger btn-sm" onclick="deleteSponsor('${esc(s.ID_Sponsor)}')">Hapus</button>` : ''}
    <button class="btn btn-outline btn-sm" onclick="closeModal('modalDetailSponsor')">Tutup</button>
  `;

  openModal('modalDetailSponsor');
}

async function deleteSponsor(id) {
  if (!confirm(`Hapus data sponsor ${id}?`)) return;
  try {
    const res = await apiPost({ action: 'deleteSponsor', id }, 'Menghapus sponsor...');
    closeModal('modalDetailSponsor');
    showToast(res.message, 'success');
    await loadInitialData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openSponsorIncomeModal(id) {
  const s = state.sponsor.find(x => x.ID_Sponsor === id);
  if (!s) return;

  document.getElementById('formSponsorIncome').reset();
  document.getElementById('incSpnId').value = s.ID_Sponsor;
  document.getElementById('incTanggal').value = getTodayYmd();
  document.getElementById('incNominal').value = Number(s.Sisa_Komitmen) > 0 ? s.Sisa_Komitmen : '';
  document.getElementById('incPicUang').value = state.user ? state.user.nama : '';
  document.getElementById('incBank').value = DEFAULT_BANK;
  document.getElementById('incRekening').value = DEFAULT_REKENING;
  document.getElementById('incTransferFields').classList.remove('hidden');

  document.getElementById('incSpnInfo').innerHTML = `
    <strong>${esc(s.Nama_Instansi)}</strong> (${esc(s.ID_Sponsor)})<br />
    Komitmen: ${formatRupiah(s.Nilai_Komitmen)} / Sisa: <strong>${formatRupiah(s.Sisa_Komitmen)}</strong>
  `;
  openModal('modalSponsorIncome');
}

async function handleSaveSponsorIncome(e) {
  e.preventDefault();
  const file = document.getElementById('incFileBukti').files[0];
  let buktiPayload = null;

  if (file) {
    try {
      showLoading('Menyiapkan bukti transfer...');
      buktiPayload = await prepareFileUpload(file);
    } catch (err) {
      hideLoading();
      showToast(err.message, 'error');
      return;
    }
  }

  const data = {
    ID_Sponsor: document.getElementById('incSpnId').value,
    Tanggal: document.getElementById('incTanggal').value,
    Nominal: Number(document.getElementById('incNominal').value) || 0,
    Metode: document.getElementById('incMetode').value,
    PIC_Uang: document.getElementById('incPicUang').value.trim(),
    Bank_Ewallet: document.getElementById('incBank').value.trim(),
    Nama_Rekening: document.getElementById('incRekening').value.trim(),
    Catatan: document.getElementById('incCatatan').value.trim(),
    file_bukti: buktiPayload
  };

  try {
    const res = await apiPost({ action: 'recordSponsorIncome', data }, 'Mencatat pemasukan sponsor...');
    closeModal('modalSponsorIncome');
    showToast(res.message, 'success');
    await loadInitialData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ================= LAPORAN LPJ =================
function renderLaporanLpj() {
  const divFilter = document.getElementById('filterLaporanDivisi').value;
  const list = state.transaksi.filter(t =>
    t.Status_Verifikasi !== 'Ditolak' && (!divFilter || t.Divisi === divFilter)
  );

  document.getElementById('lpjSubtitle').textContent =
    `Rekapitulasi ${divFilter ? 'Divisi ' + divFilter : 'Seluruh Divisi'} | Dicetak via UNDA CupFlow`;
  document.getElementById('lpjDatePlace').textContent = `Sampit, ${formatTanggalIndo(getTodayYmd())}`;

  let totalMasuk = 0, totalKeluar = 0;
  const tbody = document.getElementById('lpjTbody');

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty-text">Belum ada data transaksi untuk dicetak.</td></tr>`;
  } else {
    tbody.innerHTML = list.map(t => {
      const nom = Number(t.Nominal) || 0;
      const isMasuk = t.Jenis === 'Pemasukan';
      if (isMasuk) totalMasuk += nom;
      else totalKeluar += nom;

      return `
        <tr>
          <td>${formatTanggalIndo(t.Tanggal)}</td>
          <td>${esc(t.ID_Transaksi)}</td>
          <td>${esc(t.Divisi)}</td>
          <td><strong>${esc(t.Keterangan)}</strong>${t.Kebutuhan ? '<br /><small>' + esc(t.Kebutuhan) + '</small>' : ''}</td>
          <td>${esc(t.Metode)}</td>
          <td class="text-right">${isMasuk ? formatRupiah(nom) : '-'}</td>
          <td class="text-right">${!isMasuk ? formatRupiah(nom) : '-'}</td>
        </tr>
      `;
    }).join('');
  }

  document.getElementById('lpjTfoot').innerHTML = `
    <tr>
      <th colspan="5" class="text-right">TOTAL</th>
      <th class="text-right">${formatRupiah(totalMasuk)}</th>
      <th class="text-right">${formatRupiah(totalKeluar)}</th>
    </tr>
    <tr>
      <th colspan="5" class="text-right">SALDO AKHIR</th>
      <th colspan="2" class="text-right">${formatRupiah(totalMasuk - totalKeluar)}</th>
    </tr>
  `;

  document.getElementById('lpjSummary').innerHTML = `
    <div class="mini-stat"><span>Total Pemasukan</span><strong class="text-income">${formatRupiah(totalMasuk)}</strong></div>
    <div class="mini-stat"><span>Total Pengeluaran</span><strong class="text-expense">${formatRupiah(totalKeluar)}</strong></div>
    <div class="mini-stat"><span>Saldo Akhir</span><strong>${formatRupiah(totalMasuk - totalKeluar)}</strong></div>
  `;
}

// ================= EKSPOR EXCEL & CSV =================
function exportTransaksi(type) {
  if (typeof XLSX === 'undefined') {
    showToast('Library SheetJS belum siap. Coba muat ulang halaman.', 'error');
    return;
  }
  if (state.filteredTransaksi.length === 0) {
    showToast('Tidak ada data transaksi untuk diekspor.', 'warning');
    return;
  }

  const ws = XLSX.utils.json_to_sheet(state.filteredTransaksi);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Transaksi');

  const stamp = getTodayYmd();
  if (type === 'csv') {
    XLSX.writeFile(wb, `UNDA_CupFlow_Transaksi_${stamp}.csv`, { bookType: 'csv' });
  } else {
    XLSX.writeFile(wb, `UNDA_CupFlow_Transaksi_${stamp}.xlsx`);
  }
}

function exportSponsorExcel() {
  if (typeof XLSX === 'undefined' || state.sponsor.length === 0) {
    showToast('Tidak ada data sponsor untuk diekspor.', 'warning');
    return;
  }
  const ws = XLSX.utils.json_to_sheet(state.sponsor);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sponsor');
  XLSX.writeFile(wb, `UNDA_CupFlow_Sponsor_${getTodayYmd()}.xlsx`);
}

// ================= KOMPRESI GAMBAR & FILE UPLOAD =================
function prepareFileUpload(file) {
  return new Promise((resolve, reject) => {
    const maxBytes = 5 * 1024 * 1024;
    if (file.type === 'application/pdf') {
      if (file.size > maxBytes) {
        return reject(new Error('Ukuran file PDF melebihi batas maksimal 5 MB.'));
      }
      const reader = new FileReader();
      reader.onload = () => resolve({
        fileName: file.name,
        mimeType: 'application/pdf',
        base64: reader.result
      });
      reader.onerror = () => reject(new Error('Gagal membaca file PDF.'));
      reader.readAsDataURL(file);
      return;
    }

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const maxWidth = 1280;
          let width = img.width;
          let height = img.height;
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7);
          resolve({
            fileName: file.name.replace(/\.[^.]+$/, '.jpg'),
            mimeType: 'image/jpeg',
            base64: compressedBase64
          });
        };
        img.onerror = () => reject(new Error('File gambar tidak valid.'));
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
      return;
    }

    reject(new Error('Format file harus berupa gambar (JPG/PNG) atau PDF.'));
  });
}

// ================= EVENT LISTENERS =================
function bindEvents() {
  document.getElementById('btnLogoutSidebar').addEventListener('click', handleLogout);
  document.getElementById('btnLogoutTop').addEventListener('click', handleLogout);
  document.getElementById('btnRefresh').addEventListener('click', loadInitialData);
  document.getElementById('formAddAdmin').addEventListener('submit', handleAddAdmin);

  document.querySelectorAll('[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('btnAddTransaksi').addEventListener('click', () => openFormTransaksi());
  document.getElementById('fabAddTransaksi').addEventListener('click', () => openFormTransaksi());
  document.getElementById('btnAddSponsor').addEventListener('click', () => openFormSponsor());

  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => closeModal(btn.dataset.close));
  });

  document.getElementById('formTransaksi').addEventListener('submit', handleSaveTransaksi);
  document.getElementById('formSponsor').addEventListener('submit', handleSaveSponsor);
  document.getElementById('formSponsorIncome').addEventListener('submit', handleSaveSponsorIncome);

  ['trxJumlah', 'trxHargaSatuan'].forEach(id => {
    document.getElementById(id).addEventListener('input', () => {
      const qty = Number(document.getElementById('trxJumlah').value) || 0;
      const harga = Number(document.getElementById('trxHargaSatuan').value) || 0;
      if (qty > 0 && harga > 0) {
        document.getElementById('trxNominal').value = Math.round(qty * harga);
        updateNominalPreview();
      }
    });
  });

  document.getElementById('trxNominal').addEventListener('input', updateNominalPreview);
  document.getElementById('trxMetode').addEventListener('change', toggleTransferFields);
  document.getElementById('trxPerluReimburse').addEventListener('change', toggleReimburseField);
  document.getElementById('incMetode').addEventListener('change', () => {
    const isTransfer = document.getElementById('incMetode').value === 'Transfer';
    document.getElementById('incTransferFields').classList.toggle('hidden', !isTransfer);
    if (isTransfer) {
      if (!document.getElementById('incBank').value) document.getElementById('incBank').value = DEFAULT_BANK;
      if (!document.getElementById('incRekening').value) document.getElementById('incRekening').value = DEFAULT_REKENING;
    }
  });

  document.getElementById('trxFileNota').addEventListener('change', (e) => {
    const file = e.target.files[0];
    const preview = document.getElementById('trxNotaPreview');
    if (!file) {
      preview.classList.add('hidden');
      return;
    }
    preview.classList.remove('hidden');
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      preview.innerHTML = `<div>File siap dikompres: <strong>${esc(file.name)}</strong></div><img src="${url}" alt="Preview Nota" />`;
    } else {
      preview.innerHTML = `<div>PDF dipilih: <strong>${esc(file.name)}</strong> (${(file.size / 1024 / 1024).toFixed(2)} MB)</div>`;
    }
  });

  ['filterSearch', 'filterTanggalDari', 'filterTanggalSampai', 'filterDivisi', 'filterJenis', 'filterMetode', 'filterPic', 'filterVerifikasi', 'sortTransaksi'].forEach(id => {
    const el = document.getElementById(id);
    el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', applyTransaksiFilter);
  });

  document.getElementById('btnResetFilter').addEventListener('click', () => {
    ['filterSearch', 'filterTanggalDari', 'filterTanggalSampai', 'filterDivisi', 'filterJenis', 'filterMetode', 'filterPic', 'filterVerifikasi'].forEach(id => {
      document.getElementById(id).value = '';
    });
    document.getElementById('sortTransaksi').value = 'tanggal_desc';
    applyTransaksiFilter();
  });

  ['filterSpnSearch', 'filterSpnStatus', 'filterSpnPaket'].forEach(id => {
    const el = document.getElementById(id);
    el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', renderSponsorList);
  });

  document.getElementById('spnPaket').addEventListener('change', () => {
    if (!document.getElementById('spnId').value) applyDefaultBenefitsFromPaket();
  });

  document.getElementById('btnAddBenefit').addEventListener('click', () => {
    const input = document.getElementById('spnNewBenefit');
    const txt = input.value.trim();
    if (!txt) return;
    state.tempBenefits.push({ text: txt, done: false });
    input.value = '';
    renderTempBenefits();
  });

  document.getElementById('btnExportExcel').addEventListener('click', () => exportTransaksi('xlsx'));
  document.getElementById('btnExportCsv').addEventListener('click', () => exportTransaksi('csv'));
  document.getElementById('btnExportSponsorExcel').addEventListener('click', exportSponsorExcel);
  document.getElementById('filterLaporanDivisi').addEventListener('change', renderLaporanLpj);
  document.getElementById('btnPrintLpj').addEventListener('click', () => window.print());
}

// ================= HELPER UI & FORMAT =================
function switchTab(tabName) {
  if (tabName === 'admin' && !isBendahara()) return;
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.getElementById(`tab-${tabName}`).classList.add('active');

  document.querySelectorAll('[data-tab]').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });

  const titles = {
    dashboard: 'Dashboard',
    transaksi: 'Daftar Transaksi',
    sponsor: 'Manajemen Sponsor',
    laporan: 'Laporan LPJ',
    admin: 'Kelola Admin'
  };
  document.getElementById('pageTitle').textContent = titles[tabName] || 'UNDA CupFlow';
  if (tabName === 'admin') renderKelolaAdmin();
}

function toggleTransferFields() {
  const isTransfer = document.getElementById('trxMetode').value === 'Transfer';
  document.getElementById('transferFields').classList.toggle('hidden', !isTransfer);
  if (isTransfer) {
    if (!document.getElementById('trxBank').value) document.getElementById('trxBank').value = DEFAULT_BANK;
    if (!document.getElementById('trxRekening').value) document.getElementById('trxRekening').value = DEFAULT_REKENING;
  }
}

function toggleReimburseField() {
  const isYa = document.getElementById('trxPerluReimburse').value === 'Ya';
  document.getElementById('reimburseStatusGroup').classList.toggle('hidden', !isYa);
}

function updateNominalPreview() {
  const val = Number(document.getElementById('trxNominal').value) || 0;
  document.getElementById('trxNominalPreview').textContent = formatRupiah(val);
}

function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

function showLoading(msg) {
  document.getElementById('loadingText').textContent = msg || 'Memproses...';
  document.getElementById('loadingOverlay').classList.remove('hidden');
}

function hideLoading() {
  document.getElementById('loadingOverlay').classList.add('hidden');
}

function showToast(msg, type = 'success') {
  const wrap = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

function formatRupiah(num) {
  const n = Number(num) || 0;
  const prefix = n < 0 ? '-Rp ' : 'Rp ';
  return prefix + Math.abs(Math.round(n)).toLocaleString('id-ID');
}

function formatTanggalIndo(ymd) {
  if (!ymd) return '-';
  const parts = String(ymd).split('-');
  if (parts.length !== 3) return ymd;
  const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const m = parseInt(parts[1], 10) - 1;
  return `${parseInt(parts[2], 10)} ${bulan[m] || parts[1]} ${parts[0]}`;
}

function getTodayYmd() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getVerifBadge(status) {
  if (status === 'Disetujui') return `<span class="badge badge-income">Disetujui</span>`;
  if (status === 'Ditolak') return `<span class="badge badge-expense">Ditolak</span>`;
  return `<span class="badge badge-warning">Menunggu</span>`;
}

function parseBenefits(raw) {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
