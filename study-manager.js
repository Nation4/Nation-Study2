/* ===== Nation Study — study-manager.js (Tahap 2) =====
   Manajemen folder study + input sumber materi (Copy-Paste, PDF, Gambar/OCR).
   Bergantung pada: PDF.js (pdfjsLib), Tesseract.js (Tesseract), Lucide (lucide).
   Terhubung ke app.js lewat window.NationStudy (toast, addXP) bila tersedia. */
(function () {
  'use strict';

  /* ---------- Konstanta ---------- */
  const STORAGE_KEY = 'nationStudy_folders';
  const DEFAULT_NAME = 'Study';
  const NEW_FOLDER_XP = 20;
  const OTHER = 'Lainnya (Tulis Sendiri)';
  const SUBJECTS = [
    'Matematika', 'Bahasa Indonesia', 'Bahasa Inggris', 'Fisika', 'Kimia', 'Biologi',
    'IPA Terpadu', 'Sejarah', 'Geografi', 'Ekonomi', 'Sosiologi', 'IPS Terpadu', 'PPKn',
    'Informatika / TIK', 'Seni Budaya', 'PJOK', 'Pendidikan Agama', OTHER
  ];
  const PDF_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  const TABS = [
    { id: 'chat',       label: 'Chat AI',    icon: 'message-circle', stage: 3, desc: 'Tanya jawab dengan AI tentang semua materi di folder ini.' },
    { id: 'rangkuman',  label: 'Rangkuman',  icon: 'notebook-text',  stage: 3, desc: 'Ringkasan materi yang rapi dan mudah diulang.' },
    { id: 'slide',      label: 'Slide',      icon: 'presentation',   stage: 4, desc: 'Materi diubah menjadi slide siap presentasi.' },
    { id: 'infografik', label: 'Infografik', icon: 'chart-pie',      stage: 4, desc: 'Poin-poin penting dalam bentuk visual.' },
    { id: 'flashcard',  label: 'Flashcard',  icon: 'layers',         stage: 4, desc: 'Kartu tanya-jawab untuk melatih ingatan.' },
    { id: 'kuis',       label: 'Kuis',       icon: 'circle-help',    stage: 4, desc: 'Soal latihan untuk menguji pemahamanmu.' }
  ];

  const TYPE_META = {
    paste: { label: 'Teks tempel', icon: 'clipboard-paste' },
    pdf:   { label: 'PDF',         icon: 'file-text' },
    image: { label: 'Gambar',      icon: 'image' }
  };

  const OCR_LABELS = {
    'loading tesseract core': 'Menyiapkan mesin OCR…',
    'initializing tesseract': 'Menyiapkan mesin OCR…',
    'initialized tesseract': 'Menyiapkan mesin OCR…',
    'loading language traineddata': 'Mengunduh data bahasa…',
    'loaded language traineddata': 'Data bahasa siap…',
    'initializing api': 'Menyiapkan pembaca teks…',
    'initialized api': 'Menyiapkan pembaca teks…',
    'recognizing text': 'Membaca teks pada gambar…'
  };

  /* ---------- Util ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fmtDate = (iso) => {
    const d = new Date(iso);
    return isNaN(d) ? '-' : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  };
  const icons = () => { if (window.lucide) window.lucide.createIcons(); };
  const notify = (msg) => {
    if (window.NationStudy && window.NationStudy.toast) window.NationStudy.toast(msg);
    else alert(msg);
  };
  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

  function giveXP(amount) {
    if (window.NationStudy && window.NationStudy.addXP) return window.NationStudy.addXP(amount);
    // Cadangan bila hook app.js belum dipasang: tulis langsung ke state Tahap 1
    try {
      const s = JSON.parse(localStorage.getItem('ns_state') || '{}');
      s.xp = (s.xp || 0) + amount;
      localStorage.setItem('ns_state', JSON.stringify(s));
    } catch (e) {}
    return false;
  }

  /* ---------- Data folder ---------- */
  const newFeatures = () => ({ chat: [], rangkuman: null, slide: null, infografik: null, flashcard: null, kuis: null });

  function normalize(f) {
    return {
      id: f.id || uid(),
      name: f.name || DEFAULT_NAME,
      subject: f.subject || 'Lainnya',
      createdAt: f.createdAt || new Date().toISOString(),
      sources: Array.isArray(f.sources) ? f.sources : [],
      features: Object.assign(newFeatures(), f.features || {}),
      activeTab: TABS.some((t) => t.id === f.activeTab) ? f.activeTab : 'chat'
    };
  }

  function loadFolders() {
    try {
      const arr = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(arr) ? arr.map(normalize) : [];
    } catch (e) { return []; }
  }

  let folders = loadFolders();
  let activeId = null;

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(folders));
      return true;
    } catch (e) {
      notify('Penyimpanan browser penuh. Hapus beberapa materi atau pakai gambar yang lebih kecil.');
      return false;
    }
  }

  const getFolder = (id) => folders.find((f) => f.id === id);
  const totalChars = (f) => f.sources.reduce((n, s) => n + (s.text ? s.text.length : 0), 0);

  /* ---------- Modal helper ---------- */
  function openEl(el) { el.hidden = false; }
  function closeEl(el) { el.hidden = true; }

  /* ---------- Tampilan: daftar folder ---------- */
  function showList() {
    activeId = null;
    $('#folder-list-view').hidden = false;
    $('#folder-detail-view').hidden = true;
    renderList();
  }

  function renderList() {
    const list = $('#folder-list');
    const empty = $('#folder-empty');
    if (!folders.length) {
      list.innerHTML = '';
      empty.hidden = false;
      icons();
      return;
    }
    empty.hidden = true;
    const sorted = folders.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    list.innerHTML = sorted.map((f) => `
      <article class="card folder-card">
        <button type="button" class="folder-open" data-action="open" data-id="${f.id}" aria-label="Buka folder ${esc(f.name)}">
          <span class="folder-ico"><i data-lucide="folder-open" class="w-6 h-6"></i></span>
          <span class="folder-info">
            <strong class="folder-name">${esc(f.name)}</strong>
            <span class="badge">${esc(f.subject)}</span>
            <span class="folder-meta">${f.sources.length} sumber materi · Dibuat ${fmtDate(f.createdAt)}</span>
          </span>
        </button>
        <div class="folder-actions">
          <button type="button" class="icon-btn" data-action="rename" data-id="${f.id}" aria-label="Edit nama folder ${esc(f.name)}"><i data-lucide="pencil" class="w-4 h-4"></i></button>
          <button type="button" class="icon-btn icon-danger" data-action="delete-folder" data-id="${f.id}" aria-label="Hapus folder ${esc(f.name)}"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
        </div>
      </article>`).join('');
    icons();
  }

  /* ---------- Tampilan: isi folder ---------- */
  function openFolder(id) {
    if (!getFolder(id)) return;
    activeId = id;
    $('#folder-list-view').hidden = true;
    $('#folder-detail-view').hidden = false;
    renderDetail();
    window.scrollTo({ top: 0 });
  }

  function renderDetail() {
    const f = getFolder(activeId);
    if (!f) { showList(); return; }

    $('#folder-detail').innerHTML = `
      <button type="button" class="back-btn" data-action="back"><i data-lucide="arrow-left" class="w-4 h-4"></i> Kembali ke Daftar Folder</button>

      <div class="card folder-head">
        <div class="min-w-0">
          <div class="flex items-center gap-1">
            <h2 class="page-title folder-title">${esc(f.name)}</h2>
            <button type="button" class="icon-btn" data-action="rename" data-id="${f.id}" aria-label="Edit nama folder"><i data-lucide="pencil" class="w-4 h-4"></i></button>
          </div>
          <div class="flex items-center flex-wrap gap-2 mt-1">
            <span class="badge">${esc(f.subject)}</span>
            <span class="muted text-xs">Dibuat ${fmtDate(f.createdAt)}</span>
          </div>
        </div>
        <button type="button" class="btn-primary" data-action="add-source"><i data-lucide="plus" class="w-4 h-4"></i> Tambah Sumber Materi</button>
      </div>

      <details class="card sources-panel" open>
        <summary>
          <span class="flex items-center gap-2"><i data-lucide="library" class="w-5 h-5"></i> Sumber Materi Tersimpan</span>
          <span class="badge">${f.sources.length}</span>
        </summary>
        <ul class="source-list">
          ${f.sources.length ? f.sources.map((s) => sourceItem(s)).join('') : '<li class="muted text-sm p-4">Belum ada sumber materi di folder ini.</li>'}
        </ul>
      </details>

      <div class="tabbar" role="tablist" aria-label="Fitur belajar">
        ${TABS.map((t) => `
          <button type="button" role="tab" class="tab-btn ${t.id === f.activeTab ? 'active' : ''}" aria-selected="${t.id === f.activeTab}" data-action="tab" data-tab="${t.id}">
            <i data-lucide="${t.icon}" class="w-4 h-4"></i> ${t.label}
          </button>`).join('')}
      </div>
      <div id="tab-area" class="card tab-panel" role="tabpanel"></div>`;

    renderTabArea();
    icons();
  }

  function sourceItem(s) {
    const meta = TYPE_META[s.type] || TYPE_META.paste;
    const chars = s.text ? s.text.length : 0;
    return `
      <li class="source-item">
        <span class="source-ico"><i data-lucide="${meta.icon}" class="w-5 h-5"></i></span>
        <div class="source-info">
          <strong>${esc(s.title)}</strong>
          <span class="muted text-xs">${meta.label} · ${chars.toLocaleString('id-ID')} karakter · ${fmtDate(s.createdAt)}</span>
        </div>
        <button type="button" class="btn-secondary btn-sm" data-action="view-source" data-id="${s.id}"><i data-lucide="eye" class="w-4 h-4"></i> Lihat</button>
        <button type="button" class="icon-btn icon-danger" data-action="delete-source" data-id="${s.id}" aria-label="Hapus sumber ${esc(s.title)}"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
      </li>`;
  }

  function renderTabArea() {
    const f = getFolder(activeId);
    const area = $('#tab-area');
    if (!f || !area) return;
    const t = TABS.find((x) => x.id === f.activeTab) || TABS[0];
    const chars = totalChars(f);
    area.innerHTML = `
      <div class="tab-empty">
        <span class="empty-icon"><i data-lucide="${t.icon}" class="w-8 h-8"></i></span>
        <h3 class="text-lg font-bold mt-4">${t.label}</h3>
        <p class="muted mt-1 max-w-sm">${t.desc}</p>
        <span class="badge badge-gold mt-3">Hadir di Tahap ${t.stage}</span>
        <p class="muted text-xs mt-4">${f.sources.length
          ? `Siap dipakai: ${f.sources.length} sumber · ${chars.toLocaleString('id-ID')} karakter materi.`
          : 'Tambahkan sumber materi dulu agar fitur ini bisa dipakai nanti.'}</p>
      </div>`;
    icons();
  }

  function setTab(tabId) {
    const f = getFolder(activeId);
    if (!f || !TABS.some((t) => t.id === tabId)) return;
    f.activeTab = tabId;
    persist();
    $$('.tab-btn').forEach((b) => {
      const on = b.dataset.tab === tabId;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    renderTabArea();
  }

  /* ---------- Hapus & ubah nama ---------- */
  function deleteFolder(id) {
    const f = getFolder(id);
    if (!f) return;
    if (!confirm(`Hapus folder "${f.name}" beserta ${f.sources.length} sumber materinya? Tindakan ini tidak bisa dibatalkan.`)) return;
    folders = folders.filter((x) => x.id !== id);
    persist();
    if (activeId === id) showList(); else renderList();
    notify('Folder dihapus.');
  }

  function deleteSource(folderId, sourceId) {
    const f = getFolder(folderId);
    if (!f) return;
    const s = f.sources.find((x) => x.id === sourceId);
    if (!s || !confirm(`Hapus sumber "${s.title}"?`)) return;
    f.sources = f.sources.filter((x) => x.id !== sourceId);
    persist();
    renderDetail();
    notify('Sumber materi dihapus.');
  }

  let renameId = null;
  function openRename(id) {
    const f = getFolder(id);
    if (!f) return;
    renameId = id;
    $('#rename-input').value = f.name;
    openEl($('#rename-modal'));
    $('#rename-input').focus();
    $('#rename-input').select();
  }
  function saveRename() {
    const f = getFolder(renameId);
    if (!f) return;
    f.name = $('#rename-input').value.trim() || DEFAULT_NAME;
    persist();
    closeEl($('#rename-modal'));
    if (activeId) renderDetail(); else renderList();
    notify('Nama folder diperbarui.');
  }

  /* ---------- Penampil isi sumber ---------- */
  function openViewer(folderId, sourceId) {
    const f = getFolder(folderId);
    const s = f && f.sources.find((x) => x.id === sourceId);
    if (!s) return;
    const meta = TYPE_META[s.type] || TYPE_META.paste;
    $('#viewer-title').textContent = s.title;
    $('#viewer-meta').textContent = `${meta.label} · ${fmtDate(s.createdAt)}`;
    $('#viewer-body').innerHTML =
      (s.image ? `<img class="viewer-img" src="${s.image}" alt="Gambar sumber materi: ${esc(s.title)}">` : '') +
      (s.text ? `<div class="reader">${esc(s.text)}</div>` : '<p class="muted text-sm">Tidak ada teks yang tersimpan untuk sumber ini.</p>');
    openEl($('#viewer-modal'));
  }

  /* ---------- Modal input sumber materi ---------- */
  const m = { mode: 'new', folderId: null, method: 'paste', pdfName: '', image: null, busy: false };
  let pdfSeq = 0;
  let ocrSeq = 0;

  function setStatus(el, kind, text) {
    if (!kind) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.className = 'status status-' + kind;
    el.innerHTML = (kind === 'loading' ? '<span class="spinner" aria-hidden="true"></span>' : '') + `<span>${esc(text)}</span>`;
  }

  function setBusy(b) {
    m.busy = b;
    const btn = $('#src-save');
    btn.disabled = b;
    btn.classList.toggle('is-disabled', b);
  }

  function setMethod(method) {
    m.method = method;
    $$('.seg-btn').forEach((b) => {
      const on = b.dataset.method === method;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    $$('.src-panel').forEach((p) => { p.hidden = p.dataset.panel !== method; });
  }

  function resetSourceModal() {
    pdfSeq++; ocrSeq++;
    setBusy(false);
    m.pdfName = '';
    m.image = null;
    $('#src-name').value = DEFAULT_NAME;
    $('#src-subject').selectedIndex = 0;
    $('#src-custom').value = '';
    $('#src-custom-wrap').hidden = true;
    $('#src-paste').value = '';
    $('#src-pdf-file').value = '';
    $('#pdf-text').value = '';
    $('#pdf-text-wrap').hidden = true;
    setStatus($('#pdf-status'), null);
    $('#src-image-file').value = '';
    $('#img-preview').hidden = true;
    $('#img-preview').removeAttribute('src');
    $('#ocr-bar').hidden = true;
    $('#ocr-fill').style.width = '0%';
    $('#ocr-text').value = '';
    $('#ocr-text-wrap').hidden = true;
    setStatus($('#ocr-status'), null);
    setMethod('paste');
  }

  function openSourceModal(mode, folderId) {
    m.mode = mode;
    m.folderId = folderId || null;
    resetSourceModal();

    const isAdd = mode === 'add';
    const f = isAdd ? getFolder(folderId) : null;
    if (isAdd && !f) return;

    $('#src-modal-title').textContent = isAdd ? 'Tambah Sumber Materi' : 'Sumber Materi Baru';
    $('#src-folder-fields').hidden = isAdd;
    const note = $('#src-folder-note');
    note.hidden = !isAdd;
    if (isAdd) note.innerHTML = `Ditambahkan ke folder <strong>${esc(f.name)}</strong> · ${esc(f.subject)}`;

    openEl($('#source-modal'));
    (isAdd ? $('#src-paste') : $('#src-name')).focus();
  }

  function closeSourceModal() {
    pdfSeq++; ocrSeq++; // batalkan proses yang masih berjalan
    setBusy(false);
    closeEl($('#source-modal'));
  }

  /* --- PDF --- */
  async function handlePDF(file) {
    const seq = ++pdfSeq;
    const status = $('#pdf-status');
    const box = $('#pdf-text');
    $('#pdf-text-wrap').hidden = true;
    box.value = '';
    m.pdfName = '';
    if (!file) { setStatus(status, null); return; }

    if (!(file.type === 'application/pdf' || /\.pdf$/i.test(file.name))) {
      setStatus(status, 'error', 'File harus berformat .pdf.');
      return;
    }
    if (!window.pdfjsLib) {
      setStatus(status, 'error', 'Pembaca PDF belum termuat. Periksa koneksi internet lalu muat ulang halaman.');
      return;
    }

    setBusy(true);
    setStatus(status, 'loading', 'Membuka file PDF…');
    try {
      const data = await file.arrayBuffer();
      const pdf = await window.pdfjsLib.getDocument({ data }).promise;
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        if (seq !== pdfSeq) return;
        setStatus(status, 'loading', `Membaca halaman ${i} dari ${pdf.numPages}…`);
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        pages.push(content.items.map((it) => it.str + (it.hasEOL ? '\n' : '')).join(' '));
      }
      if (seq !== pdfSeq) return;
      const text = pages.join('\n\n').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      if (!text) {
        setStatus(status, 'error', 'PDF ini tidak berisi teks yang bisa dibaca (mungkin hasil scan). Coba unggah sebagai gambar di tab Gambar.');
        return;
      }
      m.pdfName = file.name;
      box.value = text;
      $('#pdf-text-wrap').hidden = false;
      setStatus(status, 'ok', `Selesai: ${pdf.numPages} halaman, ${text.length.toLocaleString('id-ID')} karakter terbaca.`);
    } catch (err) {
      if (seq !== pdfSeq) return;
      setStatus(status, 'error', 'PDF tidak bisa dibaca. Pastikan file tidak terkunci kata sandi atau rusak.');
    } finally {
      if (seq === pdfSeq) setBusy(false);
    }
  }

  /* --- Gambar + OCR --- */
  function fileToImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('gambar')); };
      img.src = url;
    });
  }

  function scaleImage(img, max, quality) {
    const r = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * r);
    c.height = Math.round(img.height * r);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', quality);
  }

  async function handleImage(file) {
    const seq = ++ocrSeq;
    const status = $('#ocr-status');
    const fill = $('#ocr-fill');
    $('#ocr-text-wrap').hidden = true;
    $('#ocr-text').value = '';
    $('#img-preview').hidden = true;
    $('#ocr-bar').hidden = true;
    m.image = null;
    if (!file) { setStatus(status, null); return; }

    if (!file.type.startsWith('image/')) {
      setStatus(status, 'error', 'File harus berupa gambar (.jpg, .png, atau .webp).');
      return;
    }

    setBusy(true);
    setStatus(status, 'loading', 'Memuat gambar…');
    try {
      const img = await fileToImage(file);
      if (seq !== ocrSeq) return;
      const forOCR = scaleImage(img, 1600, 0.9);
      const thumb = scaleImage(img, 800, 0.7);
      m.image = { name: file.name, dataUrl: thumb };
      const prev = $('#img-preview');
      prev.src = thumb;
      prev.hidden = false;

      if (!window.Tesseract) {
        setStatus(status, 'error', 'Pembaca teks (OCR) belum termuat. Gambar tetap bisa disimpan, atau muat ulang halaman untuk mencoba lagi.');
        return;
      }

      $('#ocr-bar').hidden = false;
      fill.style.width = '0%';
      const result = await window.Tesseract.recognize(forOCR, 'ind+eng', {
        logger: (info) => {
          if (seq !== ocrSeq) return;
          const label = OCR_LABELS[info.status] || 'Memproses…';
          const pct = Math.round((info.progress || 0) * 100);
          fill.style.width = pct + '%';
          setStatus(status, 'loading', `${label} ${pct}%`);
        }
      });
      if (seq !== ocrSeq) return;
      const text = (result.data.text || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
      fill.style.width = '100%';
      $('#ocr-text').value = text;
      $('#ocr-text-wrap').hidden = false;
      setStatus(status, text ? 'ok' : 'error', text
        ? `Selesai: ${text.length.toLocaleString('id-ID')} karakter terbaca. Periksa dan perbaiki bila perlu.`
        : 'Tidak ada teks yang terbaca. Kamu masih bisa menyimpan gambarnya atau mengetik teksnya sendiri.');
    } catch (err) {
      if (seq !== ocrSeq) return;
      setStatus(status, 'error', 'Gambar tidak bisa diproses. Coba file gambar lain.');
    } finally {
      if (seq === ocrSeq) setBusy(false);
    }
  }

  /* --- Simpan --- */
  function buildSource() {
    const now = new Date().toISOString();
    if (m.method === 'paste') {
      const text = $('#src-paste').value.trim();
      if (!text) { notify('Tempel catatan atau artikelmu dulu.'); $('#src-paste').focus(); return null; }
      const firstLine = text.split('\n').find((l) => l.trim()) || 'Catatan';
      return { id: uid(), type: 'paste', title: clip(firstLine.trim(), 42), text, createdAt: now };
    }
    if (m.method === 'pdf') {
      const text = $('#pdf-text').value.trim();
      if (!m.pdfName || !text) { notify('Pilih file PDF yang berisi teks dulu.'); return null; }
      return { id: uid(), type: 'pdf', title: m.pdfName, text, createdAt: now };
    }
    if (!m.image) { notify('Pilih file gambar dulu.'); return null; }
    return { id: uid(), type: 'image', title: m.image.name, text: $('#ocr-text').value.trim(), image: m.image.dataUrl, createdAt: now };
  }

  function saveSource() {
    if (m.busy) { notify('Tunggu sebentar, materi masih diproses.'); return; }

    let subject = '';
    let name = '';
    if (m.mode === 'new') {
      name = $('#src-name').value.trim() || DEFAULT_NAME;
      subject = $('#src-subject').value;
      if (subject === OTHER) {
        subject = $('#src-custom').value.trim();
        if (!subject) { notify('Tulis nama mata pelajarannya dulu.'); $('#src-custom').focus(); return; }
      }
    }

    const source = buildSource();
    if (!source) return;

    const snapshot = JSON.stringify(folders);
    let target;
    if (m.mode === 'new') {
      target = normalize({ id: uid(), name, subject, createdAt: new Date().toISOString(), sources: [source] });
      folders.push(target);
    } else {
      target = getFolder(m.folderId);
      if (!target) { closeSourceModal(); return; }
      target.sources.push(source);
    }

    if (!persist()) { folders = JSON.parse(snapshot).map(normalize); return; } // gagal simpan: kembalikan

    closeSourceModal();
    if (m.mode === 'new') {
      const leveledUp = giveXP(NEW_FOLDER_XP);
      notify(leveledUp ? `Folder "${target.name}" dibuat. +${NEW_FOLDER_XP} XP dan naik level! 🎉` : `Folder "${target.name}" dibuat. +${NEW_FOLDER_XP} XP!`);
    } else {
      notify('Sumber materi ditambahkan.');
    }
    openFolder(target.id);
  }

  /* ---------- Event ---------- */
  function bindEvents() {
    // Aksi di dalam halaman Belajar (delegasi)
    $('#belajar-view').addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const id = el.dataset.id;
      switch (el.dataset.action) {
        case 'new-source':    openSourceModal('new'); break;
        case 'add-source':    openSourceModal('add', activeId); break;
        case 'open':          openFolder(id); break;
        case 'back':          showList(); break;
        case 'rename':        openRename(id || activeId); break;
        case 'delete-folder': deleteFolder(id); break;
        case 'view-source':   openViewer(activeId, id); break;
        case 'delete-source': deleteSource(activeId, id); break;
        case 'tab':           setTab(el.dataset.tab); break;
      }
    });

    // Tutup modal milik Tahap 2 (atribut khusus agar tidak bentrok dengan modal Pengaturan)
    $$('[data-close-sm]').forEach((el) => el.addEventListener('click', () => {
      const modal = el.closest('.modal');
      if (modal.id === 'source-modal') closeSourceModal(); else closeEl(modal);
    }));
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!$('#source-modal').hidden) closeSourceModal();
      else if (!$('#rename-modal').hidden) closeEl($('#rename-modal'));
      else if (!$('#viewer-modal').hidden) closeEl($('#viewer-modal'));
    });

    // Modal sumber materi
    $$('.seg-btn').forEach((b) => b.addEventListener('click', () => setMethod(b.dataset.method)));
    $('#src-subject').addEventListener('change', (e) => {
      const other = e.target.value === OTHER;
      $('#src-custom-wrap').hidden = !other;
      if (other) $('#src-custom').focus();
    });
    $('#src-pdf-file').addEventListener('change', (e) => handlePDF(e.target.files[0]));
    $('#src-image-file').addEventListener('change', (e) => handleImage(e.target.files[0]));
    $('#src-save').addEventListener('click', saveSource);

    // Modal ubah nama
    $('#rename-save').addEventListener('click', saveRename);
    $('#rename-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') saveRename(); });
  }

  /* ---------- Mulai ---------- */
  function init() {
    if (!$('#belajar-view') || !$('#source-modal')) {
      console.warn('study-manager.js: markup Tahap 2 belum ditempel di index.html.');
      return;
    }
    if (window.pdfjsLib) window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER;
    $('#src-subject').innerHTML = SUBJECTS.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
    bindEvents();
    showList();
    icons();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
