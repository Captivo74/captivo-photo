(() => {
  const C = window.CAPTIVO, sb = window.sb;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MOIS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
  const JOURS = ['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const longDate = (s) => { const d = parse(s); return cap(`${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`); };
  const pub = (path) => sb.storage.from('site-photos').getPublicUrl(path).data.publicUrl;
  const notify = (type, id) => sb.functions.invoke('notify', { body: { type, id } }).catch(() => {});

  $('#yr').textContent = new Date().getFullYear();

  // ---------- Photos publiques ----------
  let photosByStyle = {};
  const photosReady = sb.from('public_photos').select('style, path, position, created_at').order('position').order('created_at')
    .then(({ data }) => { photosByStyle = {}; (data || []).forEach((p) => (photosByStyle[p.style] ||= []).push(pub(p.path))); })
    .catch(() => {});

  // ---------- Menu ----------
  const nav = $('#nav'), burger = $('#burger'), dd = $('#dd'), galBtn = $('#galBtn');
  burger.onclick = () => { const o = nav.classList.toggle('open'); burger.setAttribute('aria-expanded', o); burger.textContent = o ? '×' : '☰'; };
  const closeMenus = () => { dd.classList.remove('open'); galBtn.setAttribute('aria-expanded', 'false'); nav.classList.remove('open'); burger.textContent = '☰'; burger.setAttribute('aria-expanded', 'false'); };
  galBtn.onclick = (e) => { e.stopPropagation(); const o = dd.classList.toggle('open'); galBtn.setAttribute('aria-expanded', o); };
  $('#heroGal').onclick = (e) => { e.stopPropagation(); window.scrollTo({ top: 0 }); dd.classList.add('open'); galBtn.setAttribute('aria-expanded', 'true'); if (getComputedStyle(burger).display !== 'none') nav.classList.add('open'); };
  document.addEventListener('click', (e) => { if (!dd.contains(e.target) && e.target !== galBtn) { dd.classList.remove('open'); galBtn.setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenus(); closeLb(); } });
  $('#ddList').innerHTML = C.STYLES.map((s, i) => `<a href="#galerie/${encodeURIComponent(s)}"><small>0${i + 1}</small><span>${s}</span></a>`).join('');

  // ---------- Accueil ----------
  function renderHome() {
    $('#tiles').innerHTML = C.STYLES.map((s, i) => {
      const img = photosByStyle[s]?.[0];
      return `<a class="tile" href="#galerie/${encodeURIComponent(s)}"><div class="ph" ${img ? `style="background-image:url('${img}')"` : ''}><small>0${i + 1}</small></div><div class="nm"><span>${s}</span><i>Voir →</i></div></a>`;
    }).join('');
    const hero = photosByStyle['Accueil']?.[0];
    if (hero) $('#heroBg').style.backgroundImage = `url('${hero}')`;
  }

  // ---------- Lightbox ----------
  let lbList = [], lbI = 0;
  const lb = $('#lb');
  function openLb(list, i) { lbList = list; lbI = i; $('#lbImg').src = list[i]; lb.classList.add('open'); $('#lbX').focus(); }
  function closeLb() { lb.classList.remove('open'); $('#lbImg').src = ''; }
  const step = (d) => { lbI = (lbI + d + lbList.length) % lbList.length; $('#lbImg').src = lbList[lbI]; };
  $('#lbX').onclick = closeLb; $('#lbP').onclick = () => step(-1); $('#lbN').onclick = () => step(1);
  lb.onclick = (e) => { if (e.target === lb) closeLb(); };
  document.addEventListener('keydown', (e) => { if (!lb.classList.contains('open')) return; if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });

  // ---------- Page style ----------
  function renderStyle(style) {
    $('#crumbStyle').textContent = style; $('#styleTitle').textContent = style;
    document.title = `${style} — Captivo Photographe`;
    const list = photosByStyle[style] || [];
    $('#stylePhotos').innerHTML = list.length
      ? list.map((u, i) => `<button data-i="${i}" aria-label="Agrandir la photo ${i + 1}"><img src="${u}" alt="Photo ${style} ${i + 1}" loading="lazy"></button>`).join('')
      : `<div class="empty" style="grid-column:1/-1"><p style="margin:0 0 6px;font:400 26px var(--serif);color:var(--head)">Photos à venir</p><p style="margin:0">Les photos de cet univers arrivent très bientôt.</p></div>`;
    $$('#stylePhotos button').forEach((b) => (b.onclick = () => openLb(list, +b.dataset.i)));
  }

  // ---------- Galerie privée ----------
  let privPhotos = [];
  $('#privForm').onsubmit = async (e) => {
    e.preventDefault();
    const code = $('#pw').value.trim(); const err = $('#pwErr'), btn = $('#pwBtn');
    err.hidden = true; btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
    try {
      const { data, error } = await sb.functions.invoke('gallery-access', { body: { code } });
      if (error) {
        let msg = 'Mot de passe incorrect.';
        try { const j = await error.context.json(); if (j.error) msg = j.error; } catch (_) {}
        throw new Error(msg);
      }
      privPhotos = data.photos || [];
      $('#privTitle').textContent = `Séance de ${data.client} · ${privPhotos.length} photo${privPhotos.length > 1 ? 's' : ''}`;
      $('#privGrid').innerHTML = privPhotos.length ? privPhotos.map((p, i) => `<div><img src="${p.url}" alt="Photo ${i + 1}" loading="lazy" data-i="${i}"><a class="dlbtn" href="${p.download}"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12m0 0l-5-5m5 5l5-5M4 21h16"/></svg>Télécharger</a></div>`).join('')
        : '<p style="color:var(--mut3);margin:0">Vos photos arrivent bientôt dans cette galerie.</p>';
      $$('#privGrid img').forEach((im) => (im.onclick = () => openLb(privPhotos.map((p) => p.url), +im.dataset.i)));
      $('#dlAll').hidden = !privPhotos.length;
      $('#privRes').hidden = false; $('#privRes').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (ex) { err.textContent = ex.message; err.hidden = false; }
    btn.disabled = false; btn.textContent = 'Ouvrir';
  };
  $('#dlAll').onclick = async () => {
    const btn = $('#dlAll'); const old = btn.innerHTML; btn.disabled = true;
    try {
      const zip = new JSZip(); let n = 0;
      for (const p of privPhotos) {
        btn.innerHTML = `<span class="spin"></span> ${++n}/${privPhotos.length}`;
        const r = await fetch(p.url); zip.file(p.name, await r.blob());
      }
      btn.innerHTML = '<span class="spin"></span> Préparation…';
      const blob = await zip.generateAsync({ type: 'blob' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'photos-captivo.zip'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } catch (_) { alert('Le téléchargement groupé a échoué. Vous pouvez télécharger les photos une par une.'); }
    btn.disabled = false; btn.innerHTML = old;
  };

  // ---------- Tarifs ----------
  $('#offers').innerHTML = Object.entries(C.PRICES).map(([n, p]) => `<div class="offer"><h3>${n}</h3><div class="pr">${p} €</div><hr><p>${C.DESC[n]}</p><a class="btn ghost" style="margin-top:auto" href="#reservation" data-type="${n}">Réserver</a></div>`).join('');
  $$('#offers [data-type]').forEach((a) => (a.onclick = () => { bk.type = a.dataset.type; renderTypes(); }));

  // ---------- Réservation ----------
  const bk = { type: 'Portrait', mOff: 0, day: null, slot: null, avail: {} };
  function renderTypes() {
    $('#bTypes').innerHTML = Object.keys(C.PRICES).map((n) => `<button class="chip ${bk.type === n ? 'on' : ''}" data-n="${n}" aria-pressed="${bk.type === n}">${n}</button>`).join('');
    $$('#bTypes .chip').forEach((b) => (b.onclick = () => { bk.type = b.dataset.n; renderTypes(); }));
    renderSum();
  }
  async function loadMonth() {
    const t = new Date(); const first = new Date(t.getFullYear(), t.getMonth() + bk.mOff, 1); const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    $('#mLabel').textContent = cap(`${MOIS[first.getMonth()]} ${first.getFullYear()}`);
    $('#mPrev').disabled = bk.mOff === 0; $('#mNext').disabled = bk.mOff >= 11;
    $('#cal').innerHTML = '<p style="grid-column:1/-1;color:var(--mut3);margin:20px 0"><span class="spin"></span> Chargement…</p>';
    const { data, error } = await sb.rpc('get_availability', { p_from: iso(first), p_to: iso(last) });
    bk.avail = {};
    (data || []).forEach((r) => (bk.avail[r.day] ||= []).push({ h: r.heure, taken: r.taken }));
    renderCal(first, last, !!error);
  }
  function renderCal(first, last, failed) {
    const lead = (first.getDay() + 6) % 7; let h = ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'].map((d) => `<div class="wd">${d}</div>`).join('');
    for (let i = 0; i < lead; i++) h += '<button class="blank" tabindex="-1" aria-hidden="true"></button>';
    let openCount = 0;
    for (let n = 1; n <= last.getDate(); n++) {
      const k = iso(new Date(first.getFullYear(), first.getMonth(), n));
      const free = (bk.avail[k] || []).some((s) => !s.taken); if (free) openCount++;
      h += `<button class="${free ? 'av' : ''} ${bk.day === k ? 'sel' : ''}" ${free ? '' : 'disabled'} data-k="${k}" aria-label="${n} ${MOIS[first.getMonth()]}${free ? '' : ', non disponible'}">${n}</button>`;
    }
    $('#cal').innerHTML = h;
    $$('#cal button.av').forEach((b) => (b.onclick = () => { bk.day = b.dataset.k; bk.slot = null; renderCal(first, last); renderSlots(); renderSum(); }));
    $('#calInfo').textContent = failed ? "L'agenda n'a pas pu être chargé. Réessayez dans un instant." : openCount ? '' : 'Aucune date ouverte ce mois-ci : regardez le mois suivant.';
  }
  function renderSlots() {
    if (!bk.day) { $('#slotBox').innerHTML = `<p style="margin:0;color:var(--mut3)">Choisissez d'abord un jour dans l'agenda.</p>`; return; }
    const list = bk.avail[bk.day] || [];
    $('#slotBox').innerHTML = `<p style="margin:0 0 16px;font:400 22px var(--serif);color:var(--head)">${longDate(bk.day)}</p><div class="slots">${list.map((s) => `<button class="slot ${bk.slot === s.h ? 'on' : ''}" ${s.taken ? 'disabled aria-label="' + s.h + ', déjà réservé"' : ''} data-h="${s.h}">${s.h}</button>`).join('')}</div>`;
    $$('#slotBox .slot:not(:disabled)').forEach((b) => (b.onclick = () => { bk.slot = b.dataset.h; renderSlots(); renderSum(); }));
  }
  function renderSum() {
    $('#sType').textContent = bk.type; $('#sPrice').textContent = `${C.PRICES[bk.type]} €`;
    $('#sDate').textContent = bk.day ? longDate(bk.day) : 'À choisir'; $('#sDate').classList.toggle('no', !bk.day);
    $('#sSlot').textContent = bk.slot || 'À choisir'; $('#sSlot').classList.toggle('no', !bk.slot);
  }
  $('#mPrev').onclick = () => { if (bk.mOff > 0) { bk.mOff--; loadMonth(); } };
  $('#mNext').onclick = () => { if (bk.mOff < 11) { bk.mOff++; loadMonth(); } };
  $('#bSubmit').onclick = async () => {
    const err = $('#bErr'), btn = $('#bSubmit'); err.hidden = true;
    const name = $('#bName').value.trim(), email = $('#bEmail').value.trim();
    const fail = (m) => { err.textContent = m; err.hidden = false; };
    if (!bk.day || !bk.slot) return fail('Choisissez un jour et un créneau.');
    if (name.length < 2) return fail('Indiquez votre nom.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('Indiquez une adresse e-mail valide.');
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Envoi…';
    const { data, error } = await sb.rpc('request_booking', { p_day: bk.day, p_heure: bk.slot, p_type: bk.type, p_name: name, p_phone: $('#bPhone').value, p_email: email, p_message: $('#bMsg').value });
    btn.disabled = false; btn.textContent = 'Demander ce rendez-vous';
    if (error) { fail(error.message.includes('déjà') ? 'Ce créneau vient d\'être réservé. Choisissez-en un autre.' : (error.message || 'Une erreur est survenue.')); loadMonth(); return; }
    notify('booking_new', data);
    $('#doneTxt').textContent = `${bk.type} · ${longDate(bk.day)} · ${bk.slot}`;
    $('#bookForm').hidden = true; $('#bookDone').hidden = false; window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  $('#bAgain').onclick = () => { bk.day = null; bk.slot = null; $('#bookDone').hidden = true; $('#bookForm').hidden = false; renderSlots(); renderSum(); loadMonth(); };

  // ---------- Contact ----------
  $('#cType').innerHTML = ['<option value="">— Choisir —</option>', ...Object.keys(C.PRICES).map((n) => `<option>${n}</option>`), '<option>Autre</option>'].join('');
  $('#cForm').onsubmit = async (e) => {
    e.preventDefault(); const err = $('#cErr'), btn = $('#cBtn'); err.hidden = true;
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Envoi…';
    const { data, error } = await sb.rpc('send_contact', { p_name: $('#cName').value, p_email: $('#cEmail').value, p_type: $('#cType').value, p_message: $('#cMsg').value });
    btn.disabled = false; btn.textContent = 'Envoyer le message';
    if (error) { err.textContent = error.message || 'Une erreur est survenue.'; err.hidden = false; return; }
    notify('contact_new', data);
    $('#cForm').hidden = true; $('#cDone').hidden = false;
  };

  // ---------- Routeur ----------
  let bookLoaded = false;
  async function route() {
    closeMenus(); closeLb();
    const h = decodeURIComponent(location.hash.replace(/^#/, '')) || 'accueil';
    let [page, arg] = h.split('/');
    if (!['accueil', 'presentation', 'galerie', 'tarifs', 'reservation', 'contact'].includes(page)) page = 'accueil';
    if (page === 'galerie' && !C.STYLES.includes(arg)) arg = C.STYLES[0];
    $$('[data-page]').forEach((s) => (s.hidden = s.dataset.page !== page));
    $$('nav.main [data-r]').forEach((a) => a.classList.toggle('on', a.dataset.r === page));
    document.title = { accueil: 'Captivo — Photographe en Haute-Savoie et Savoie', presentation: 'Présentation — Captivo Photographe', tarifs: 'Tarifs — Captivo Photographe', reservation: 'Réservation — Captivo Photographe', contact: 'Contact — Captivo Photographe' }[page] || document.title;
    window.scrollTo({ top: 0 });
    await photosReady;
    if (page === 'accueil') renderHome();
    if (page === 'galerie') { renderStyle(arg); $('#privRes').hidden = true; $('#pwErr').hidden = true; $('#pw').value = ''; }
    if (page === 'reservation') { renderTypes(); if (!bookLoaded) { bookLoaded = true; loadMonth(); } }
  }
  window.addEventListener('hashchange', route);
  route();
})();
