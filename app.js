/* ===== Nation Study — app.js ===== */
(function () {
  'use strict';

  /* ---------- Konstanta ---------- */
  const KEYS = {
    state: 'ns_state',
    theme: 'ns_theme',
    mode: 'ns_ai_mode',
    apiKey: 'ns_gemini_key'
  };

  const MARQUEE_ITEMS = [
    '💡 Tips: belajar 25 menit, istirahat 5 menit (teknik Pomodoro).',
    '“Pendidikan adalah senjata paling ampuh untuk mengubah dunia.” — Nelson Mandela',
    '🎯 Misi harian menunggumu di tab Profil. Selesaikan untuk menambah XP!',
    '💡 Tips: jelaskan materi dengan kata-katamu sendiri, itu cara tercepat untuk paham.',
    '“Mulailah dari tempatmu berada, gunakan yang kamu punya, lakukan yang kamu bisa.” — Arthur Ashe',
    '💡 Tips: tidur cukup membantu otak menyimpan apa yang baru kamu pelajari.',
    '🔥 Jaga streak-mu: selesaikan satu misi setiap hari.',
    '💡 Tips: uji dirimu dengan kuis kecil, jangan hanya membaca ulang.'
  ];

  const AVATARS = ['🦉', '🌱', '📚', '🦊', '🐢', '🌻', '🚀', '🧠'];

  const MISSIONS = [
    { id: 'tips',  title: 'Baca 1 tips belajar hari ini', xp: 10 },
    { id: 'bio',   title: 'Lengkapi bio profil',          xp: 15, auto: true },
    { id: 'fokus', title: 'Target belajar 15 menit',      xp: 20 }
  ];

  const LEVELS = ['Pemula', 'Penjelajah', 'Pelajar Tekun', 'Ahli Muda', 'Master Belajar'];
  const XP_PER_LEVEL = 100;

  /* ---------- Util ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const store = {
    get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
    set(key, val) { try { localStorage.setItem(key, val); return true; } catch (e) { return false; } },
    remove(key) { try { localStorage.removeItem(key); } catch (e) {} }
  };

  function dateKey(d = new Date()) {
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${day}`;
  }
  function yesterdayKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return dateKey(d);
  }

  function icons() { if (window.lucide) window.lucide.createIcons(); }

  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  /* ---------- State ---------- */
  const defaultState = () => ({
    name: '',
    bio: '',
    avatar: { type: 'emoji', value: AVATARS[0] },
    xp: 0,
    streak: 0,
    lastStudy: '',
    missionsDate: dateKey(),
    missionsDone: []
  });

  let state = loadState();

  function loadState() {
    const base = defaultState();
    try {
      const saved = JSON.parse(store.get(KEYS.state) || 'null');
      if (saved && typeof saved === 'object') Object.assign(base, saved);
    } catch (e) {}
    // Misi harian di-reset setiap hari baru
    if (base.missionsDate !== dateKey()) {
      base.missionsDate = dateKey();
      base.missionsDone = [];
    }
    return base;
  }

  function saveState() {
    const ok = store.set(KEYS.state, JSON.stringify(state));
    if (!ok) toast('Penyimpanan penuh. Coba gunakan foto yang lebih kecil.');
    return ok;
  }

  function currentStreak() {
    if (state.lastStudy === dateKey() || state.lastStudy === yesterdayKey()) return state.streak;
    return 0;
  }

  function levelInfo() {
    const level = Math.floor(state.xp / XP_PER_LEVEL) + 1;
    const name = LEVELS[Math.min(level - 1, LEVELS.length - 1)];
    const into = state.xp % XP_PER_LEVEL;
    return { level, name, into, need: XP_PER_LEVEL - into };
  }

  /* ---------- Tema ---------- */
  function initTheme() {
    $('#theme-toggle').addEventListener('click', () => {
      const dark = document.documentElement.classList.toggle('dark');
      store.set(KEYS.theme, dark ? 'dark' : 'light');
    });
  }

  /* ---------- Marquee ---------- */
  function initMarquee() {
    const html = MARQUEE_ITEMS.map(t => `<span class="marquee-item">${t}</span>`).join('');
    // Diduplikasi agar loop mulus (animasi bergeser -50% → 0, ke arah kanan)
    $('#marquee-track').innerHTML = html + html;
  }

  /* ---------- Navigasi ---------- */
  function showView(name) {
    $$('.view').forEach(v => { v.hidden = v.dataset.view !== name; });
    $$('.nav-btn').forEach(b => {
      const active = b.dataset.goto === name;
      b.classList.toggle('active', active);
      if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    window.scrollTo({ top: 0 });
  }

  function initNav() {
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-goto]');
      if (btn) showView(btn.dataset.goto);
    });
    // Tombol Sumber Materi kini ditangani oleh study-manager.js (Tahap 2)
    showView('beranda');
  }

  /* ---------- Render ringkasan ---------- */
  function renderStats() {
    const lv = levelInfo();
    const streak = currentStreak();
    $('#home-streak').textContent = streak;
    $('#home-level').textContent = lv.level;
    $('#home-level-name').textContent = lv.name;
    $('#home-xp').textContent = state.xp;

    $('#profile-streak').textContent = streak;
    $('#profile-level').textContent = lv.level;
    $('#profile-level-name').textContent = lv.name;
    $('#profile-xp').textContent = state.xp;

    $('#xp-fill').style.width = `${lv.into}%`;
    $('#xp-progress').setAttribute('aria-valuenow', lv.into);
    $('#xp-hint').textContent = `${lv.need} XP lagi menuju Level ${lv.level + 1}`;
  }

  /* ---------- Profil ---------- */
  function renderAvatar() {
    const el = $('#avatar-preview');
    if (state.avatar.type === 'image') {
      el.style.backgroundImage = `url("${state.avatar.value}")`;
      el.textContent = '';
    } else {
      el.style.backgroundImage = 'none';
      el.textContent = state.avatar.value;
    }
    $$('.avatar-choice').forEach(b => {
      b.classList.toggle('active', state.avatar.type === 'emoji' && b.dataset.avatar === state.avatar.value);
    });
  }

  function resizeImage(file, size = 256) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const side = Math.min(img.width, img.height);
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = size;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function initProfile() {
    const nameEl = $('#profile-name');
    const bioEl = $('#profile-bio');
    nameEl.value = state.name;
    bioEl.value = state.bio;
    $('#bio-count').textContent = bioEl.value.length;

    $('#avatar-options').innerHTML = AVATARS.map(a =>
      `<button type="button" class="avatar-choice" data-avatar="${a}" aria-label="Pilih avatar ${a}">${a}</button>`
    ).join('');

    $('#avatar-options').addEventListener('click', (e) => {
      const b = e.target.closest('.avatar-choice');
      if (!b) return;
      state.avatar = { type: 'emoji', value: b.dataset.avatar };
      saveState();
      renderAvatar();
    });

    $('#avatar-upload').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        state.avatar = { type: 'image', value: await resizeImage(file) };
        saveState();
        renderAvatar();
        toast('Foto profil diperbarui.');
      } catch (err) {
        toast('Foto tidak bisa dibaca. Coba file gambar lain.');
      }
      e.target.value = '';
    });

    bioEl.addEventListener('input', () => { $('#bio-count').textContent = bioEl.value.length; });

    $('#save-profile').addEventListener('click', () => {
      state.name = nameEl.value.trim();
      state.bio = bioEl.value.trim();
      saveState();
      toast('Profil tersimpan.');
      if (state.bio) completeMission('bio', true);
      renderMissions();
    });

    renderAvatar();
  }

  /* ---------- Misi & XP ---------- */
  function renderMissions() {
    $('#mission-list').innerHTML = MISSIONS.map(m => {
      const done = state.missionsDone.includes(m.id);
      return `
        <li>
          <button type="button" class="mission ${done ? 'done' : ''}" data-mission="${m.id}" aria-pressed="${done}" ${done ? 'disabled' : ''}>
            <span class="mission-check"><i data-lucide="check" class="w-4 h-4"></i></span>
            <span class="mission-title">${m.title}</span>
            <span class="xp-chip">+${m.xp} XP</span>
          </button>
        </li>`;
    }).join('');
    icons();
  }

  function completeMission(id, silent) {
    const m = MISSIONS.find(x => x.id === id);
    if (!m || state.missionsDone.includes(id)) return;

    state.missionsDone.push(id);
    const oldLevel = levelInfo().level;
    state.xp += m.xp;

    // Update streak: hanya naik sekali per hari
    const today = dateKey();
    if (state.lastStudy !== today) {
      state.streak = state.lastStudy === yesterdayKey() ? state.streak + 1 : 1;
      state.lastStudy = today;
    }
    saveState();
    renderStats();
    renderMissions();

    const newLv = levelInfo();
    if (newLv.level > oldLevel) toast(`Naik ke Level ${newLv.level} · ${newLv.name}! 🎉`);
    else if (!silent) toast(`Misi selesai! +${m.xp} XP`);
    else toast(`Misi bio selesai! +${m.xp} XP`);
  }

  function initMissions() {
    // Misi bio otomatis tercentang jika bio sudah terisi
    if (state.bio && !state.missionsDone.includes('bio')) completeMissionQuiet('bio');
    renderMissions();
    $('#mission-list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mission]');
      if (!btn) return;
      const id = btn.dataset.mission;
      const m = MISSIONS.find(x => x.id === id);
      if (m && m.auto) {
        toast('Isi bio di kartu profil lalu tekan "Simpan profil".');
        return;
      }
      completeMission(id);
    });
  }

  function completeMissionQuiet(id) {
    const m = MISSIONS.find(x => x.id === id);
    state.missionsDone.push(id);
    state.xp += m.xp;
    const today = dateKey();
    if (state.lastStudy !== today) {
      state.streak = state.lastStudy === yesterdayKey() ? state.streak + 1 : 1;
      state.lastStudy = today;
    }
    saveState();
  }

  /* ---------- Pengaturan ---------- */
  function openModal() {
    const mode = store.get(KEYS.mode) || 'simulasi';
    $$('input[name="ai-mode"]').forEach(r => { r.checked = r.value === mode; });
    $('#api-key').value = store.get(KEYS.apiKey) || '';
    syncApiField();
    $('#settings-modal').hidden = false;
    $('#save-settings').focus();
  }
  function closeModal() {
    $('#settings-modal').hidden = true;
    $('#open-settings').focus();
  }
  function syncApiField() {
    const asli = ($('input[name="ai-mode"]:checked') || {}).value === 'asli';
    $('#api-field').hidden = !asli;
  }

  function initSettings() {
    $('#open-settings').addEventListener('click', openModal);
    $$('[data-close-modal]').forEach(el => el.addEventListener('click', closeModal));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('#settings-modal').hidden) closeModal();
    });
    $$('input[name="ai-mode"]').forEach(r => r.addEventListener('change', syncApiField));

    $('#save-settings').addEventListener('click', () => {
      const mode = $('input[name="ai-mode"]:checked').value;
      const key = $('#api-key').value.trim();
      if (mode === 'asli' && !key) {
        toast('Masukkan API Key Gemini dulu, atau pilih Mode Simulasi.');
        $('#api-key').focus();
        return;
      }
      store.set(KEYS.mode, mode);
      if (key) store.set(KEYS.apiKey, key); else store.remove(KEYS.apiKey);
      closeModal();
      toast('Pengaturan tersimpan.');
    });

    $('#reset-data').addEventListener('click', () => {
      if (!confirm('Hapus semua data (profil, XP, streak, misi, dan pengaturan) di perangkat ini? Tindakan ini tidak bisa dibatalkan.')) return;
      Object.values(KEYS).forEach(store.remove);
      store.remove('nationStudy_folders'); // folder & sumber materi (Tahap 2)
      location.reload();
    });
  }

  /* ---------- Hook untuk modul Tahap 2+ (study-manager.js) ---------- */
  window.NationStudy = {
    toast,
    showView,
    // Tambah XP + catat aktivitas belajar hari ini. Mengembalikan true bila naik level.
    addXP(amount) {
      const before = levelInfo().level;
      state.xp += amount;
      const today = dateKey();
      if (state.lastStudy !== today) {
        state.streak = state.lastStudy === yesterdayKey() ? state.streak + 1 : 1;
        state.lastStudy = today;
      }
      saveState();
      renderStats();
      return levelInfo().level > before;
    }
  };

  /* ---------- Mulai ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initMarquee();
    initNav();
    initProfile();
    initMissions();
    initSettings();
    renderStats();
    icons();
  });
})();
