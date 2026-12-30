(() => {
  const C = window.CAPTIVO, sb = window.sb;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MOIS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
  const MON = ['janv','févr','mars','avr','mai','juin','juil','août','sept','oct','nov','déc'];
  const JOURS = ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const longDate = (s) => { const d = parse(s); return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`; };
  const today = iso(new Date());
  const pub = (path) => sb.storage.from('site-photos').getPublicUrl(path).data.publicUrl;
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

  let toastT;
  function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.classList.toggle('err', !!bad); t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => (t.style.display = 'none'), 4200); }

  async function resize(file, max, q) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (_) { bmp = await createImageBitmap(file); }
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((res) => c.toBlob(res, 'image/jpeg', q));
  }
  async function notify(type, id) {
    const { error } = await sb.functions.invoke('notify', { body: { type, id } });
    if (error) { let m = 'le mail n\'a pas pu partir'; try { const j = await error.context.json(); if (j.error) m = j.error; } catch (_) {} throw new Error(m); }
  }

  // ================= Connexion =================
  async function boot() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return showLogin();
    const { data: ok, error } = await sb.rpc('claim_admin');
    if (error || !ok) { await sb.auth.signOut(); showLogin('Ce compte n\'a pas accès à l\'espace photographe.'); return; }
    $('#who').textContent = session.user.email;
    $('#loginView').hidden = true; $('#appView').hidden = false;
    go(location.hash.replace('#', '') || 'dash');
  }
  async function showLogin(msg) {
    $('#appView').hidden = true; $('#loginView').hidden = false;
    if (msg) { $('#lErr').textContent = msg; $('#lErr').hidden = false; }
    const { data } = await sb.rpc('admin_exists');
    $('#firstBox').hidden = !!data;
  }
  $('#loginForm').onsubmit = async (e) => {
    e.preventDefault(); $('#lErr').hidden = true; $('#lOk').hidden = true;
    const btn = $('#lBtn'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
    const { error } = await sb.auth.signInWithPassword({ email: $('#lEmail').value.trim(), password: $('#lPass').value });
    btn.disabled = false; btn.textContent = 'Se connecter';
    if (error) { $('#lErr').textContent = error.message.includes('confirm') ? 'Confirme d\'abord ton e-mail (lien reçu par mail), puis reconnecte-toi.' : 'E-mail ou mot de passe incorrect.'; $('#lErr').hidden = false; return; }
    boot();
  };
  $('#signupBtn').onclick = async () => {
    $('#lErr').hidden = true; $('#lOk').hidden = true;
    const email = $('#lEmail').value.trim(), password = $('#lPass').value;
    if (!email || password.length < 8) { $('#lErr').textContent = 'Indique ton e-mail et un mot de passe d\'au moins 8 caractères.'; $('#lErr').hidden = false; return; }
    const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split('#')[0] } });
    if (error) { $('#lErr').textContent = error.message; $('#lErr').hidden = false; return; }
    if (data.session) return boot();
    $('#lOk').textContent = 'Compte créé ! Clique sur le lien de confirmation reçu par mail, puis connecte-toi ici.'; $('#lOk').hidden = false;
  };
  $('#logout').onclick = async () => { await sb.auth.signOut(); location.hash = ''; showLogin(); };
  sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') showLogin(); });

  // ================= Navigation =================
  const views = { dash, agenda, req, gal, photos, msg };
  function go(t) {
    if (!views[t]) t = 'dash';
    history.replaceState(null, '', '#' + t);
    $$('.side .tab').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    $('#view').innerHTML = '<p style="color:var(--mut3)"><span class="spin"></span> Chargement…</p>';
    views[t]().catch((e) => { $('#view').innerHTML = `<p class="err">Erreur : ${esc(e.message)}</p>`; });
    refreshBadges();
    window.scrollTo({ top: 0 });
  }
  $$('.side .tab').forEach((b) => (b.onclick = () => go(b.dataset.t)));
  async function refreshBadges() {
    const [{ count: p }, { count: m }] = await Promise.all([
      sb.from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      sb.from('contact_messages').select('id', { count: 'exact', head: true }).eq('read', false)]);
    $('#bReq').textContent = p || ''; $('#bReq').hidden = !p;
    $('#bMsg').textContent = m || ''; $('#bMsg').hidden = !m;
  }

  // ================= Tableau de bord =================
  async function dash() {
    const [bk, slots, gals, msgs] = await Promise.all([
      sb.from('bookings').select('*').gte('day', today).order('day').order('heure'),
      sb.from('open_slots').select('day').gte('day', today),
      sb.from('galleries').select('id', { count: 'exact', head: true }),
      sb.from('contact_messages').select('id', { count: 'exact', head: true }).eq('read', false)]);
    const b = bk.data || [];
    const pending = b.filter((x) => x.status === 'pending'), acc = b.filter((x) => x.status === 'accepted');
    const days = new Set((slots.data || []).map((s) => s.day)).size;
    $('#view').innerHTML = `
      <p class="eyebrow">Tableau de bord</p><h1>Bonjour <em>Steven</em></h1><p class="sub">Voici où en est ton activité.</p>
      <div class="stats">
        <button class="stat" data-go="req" style="border-top:2px solid ${pending.length ? 'var(--gold)' : 'var(--line2)'}"><small>Demandes en attente</small><b>${pending.length}</b></button>
        <button class="stat" data-go="req"><small>Séances à venir</small><b>${acc.length}</b></button>
        <button class="stat" data-go="agenda"><small>Dates ouvertes</small><b>${days}</b></button>
        <button class="stat" data-go="gal"><small>Galeries privées</small><b>${gals.count || 0}</b></button>
        <button class="stat" data-go="msg"><small>Messages non lus</small><b>${msgs.count || 0}</b></button>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:20px">
        <div class="card" style="flex:1 1 420px;padding:28px">
          <h2 style="font-size:28px;font-weight:400;margin-bottom:14px">Prochaines séances</h2>
          ${acc.length ? acc.slice(0, 5).map((r) => { const d = parse(r.day); return `<div style="display:flex;align-items:center;gap:18px;padding:14px 0;border-top:1px solid #1d1914"><div class="dbox"><b>${d.getDate()}</b><small>${MON[d.getMonth()]}</small></div><div><p style="margin:0 0 2px">${esc(r.name)}</p><p style="margin:0;font-size:13px;color:var(--mut2)">${esc(r.session_type)} · ${r.heure}</p></div></div>`; }).join('') : '<p style="margin:0;color:var(--mut3)">Aucune séance confirmée pour l\'instant.</p>'}
        </div>
        <div class="card" style="flex:1 1 280px;padding:28px;display:flex;flex-direction:column;gap:12px">
          <h2 style="font-size:28px;font-weight:400;margin-bottom:6px">Raccourcis</h2>
          <button class="btn" data-go="agenda">Ouvrir des dates</button>
          <button class="btn ghost" data-go="gal">Créer une galerie privée</button>
          <button class="btn ghost" data-go="photos">Ajouter des photos au site</button>
        </div>
      </div>`;
    $$('[data-go]').forEach((x) => (x.onclick = () => go(x.dataset.go)));
  }

  // ================= Agenda =================
  const ag = { mOff: 0, sel: null, slots: [], bookings: [], newH: '10:00' };
  async function agenda() {
    const t = new Date(); const first = new Date(t.getFullYear(), t.getMonth() + ag.mOff, 1); const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    const [s, b] = await Promise.all([
      sb.from('open_slots').select('*').gte('day', iso(first)).lte('day', iso(last)).order('heure'),
      sb.from('bookings').select('*').gte('day', iso(first)).lte('day', iso(last)).in('status', ['pending', 'accepted'])]);
    ag.slots = s.data || []; ag.bookings = b.data || [];
    const lead = (first.getDay() + 6) % 7;
    let cal = ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'].map((d) => `<div class="wd">${d}</div>`).join('');
    for (let i = 0; i < lead; i++) cal += '<button class="blank" tabindex="-1" aria-hidden="true"></button>';
    for (let n = 1; n <= last.getDate(); n++) {
      const k = iso(new Date(first.getFullYear(), first.getMonth(), n)), past = k < today;
      const sl = ag.slots.filter((x) => x.day === k).length, bk = ag.bookings.filter((x) => x.day === k).length;
      const cls = [past ? 'past' : '', bk ? 'bk' : sl ? 'open' : '', ag.sel === k ? 'sel' : ''].join(' ');
      cal += `<button class="${cls}" data-k="${k}" ${past ? 'disabled' : ''} aria-label="${n} ${MOIS[first.getMonth()]}${sl ? ', ouverte' : ''}"><span>${n}</span><small>${bk ? bk + ' résa' : sl ? sl + ' créneau' + (sl > 1 ? 'x' : '') : ''}</small></button>`;
    }
    $('#view').innerHTML = `
      <p class="eyebrow">Agenda</p><h1>Mes <em>disponibilités</em></h1>
      <p class="sub">Clique sur un jour, ajoute tes créneaux. Seules les dates avec des créneaux apparaissent sur le site.</p>
      <div style="display:flex;flex-wrap:wrap;gap:20px;align-items:flex-start">
        <div class="card" style="flex:1 1 520px;padding:26px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px" class="calnav">
            <button id="aPrev" ${ag.mOff ? '' : 'disabled'} aria-label="Mois précédent">‹</button>
            <span>${MOIS[first.getMonth()][0].toUpperCase() + MOIS[first.getMonth()].slice(1)} ${first.getFullYear()}</span>
            <button id="aNext" ${ag.mOff >= 11 ? 'disabled' : ''} aria-label="Mois suivant">›</button>
          </div>
          <div class="acal">${cal}</div>
          <div class="legend"><span><i style="border:1px solid var(--gold);background:#1a160f"></i>Ouverte</span><span><i style="background:#2c4430;border:1px solid #3a5a3e"></i>Réservation</span><span><i style="border:1px solid var(--line2)"></i>Fermée</span></div>
        </div>
        <div class="card" style="flex:1 1 320px;padding:26px;border-top:2px solid var(--gold)" id="dayPanel"></div>
      </div>`;
    $('#aPrev').onclick = () => { ag.mOff--; ag.sel = null; agenda(); };
    $('#aNext').onclick = () => { ag.mOff++; ag.sel = null; agenda(); };
    $$('.acal button[data-k]:not([disabled])').forEach((b) => (b.onclick = () => { ag.sel = b.dataset.k; agenda(); }));
    renderDay();
  }
  function renderDay() {
    const p = $('#dayPanel');
    if (!ag.sel) { p.innerHTML = '<p style="margin:0;font:300 26px var(--serif);color:var(--mut2)">Sélectionne un jour dans l\'agenda.</p>'; return; }
    const sl = ag.slots.filter((x) => x.day === ag.sel);
    const bkOf = (h) => ag.bookings.find((b) => b.day === ag.sel && b.heure === h);
    p.innerHTML = `
      <p style="margin:0 0 4px;font-size:11px;letter-spacing:.3em;text-transform:uppercase;color:var(--mut3)">Jour sélectionné</p>
      <p style="margin:0 0 20px;font:400 28px var(--serif);color:var(--head)">${longDate(ag.sel)}</p>
      <p class="stp" style="margin-bottom:12px">Créneaux (${sl.length})</p>
      <div style="display:flex;flex-direction:column;gap:8px">${sl.length ? sl.map((s) => { const b = bkOf(s.heure); return `<div class="slotrow" style="${b ? 'border-color:#3a5a3e' : ''}"><span>${s.heure}</span><span style="display:flex;align-items:center;gap:8px">${b ? `<em style="color:${b.status === 'accepted' ? 'var(--ok)' : 'var(--gold)'}">${b.status === 'accepted' ? 'Confirmé' : 'En attente'} · ${esc(b.name)}</em>` : ''}<button class="x" data-del="${s.id}" data-booked="${b ? 1 : ''}" aria-label="Supprimer le créneau ${s.heure}">×</button></span></div>`; }).join('') : '<p style="margin:0;color:var(--mut3);font-size:14px">Date fermée : aucun créneau.</p>'}</div>
      <p style="margin:22px 0 8px;font-size:11px;letter-spacing:.25em;text-transform:uppercase;color:var(--mut3)">Ajouter un créneau</p>
      <div style="display:flex;gap:8px"><input type="time" id="newH" value="${ag.newH}" style="flex:1" aria-label="Heure"><button class="btn sm" id="addH">Ajouter</button></div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px">${['09:00','10:00','14:00','16:30','18:00','19:30'].map((h) => `<button class="preset" data-h="${h}">+ ${h}</button>`).join('')}</div>
      ${sl.length ? '<button class="btn danger sm" id="closeDay" style="width:100%;margin-top:22px">Fermer cette date</button>' : ''}`;
    const add = async (h) => {
      if (!/^\d{2}:\d{2}$/.test(h)) return toast('Heure invalide', true);
      const { error } = await sb.from('open_slots').insert({ day: ag.sel, heure: h });
      if (error && !String(error.message).includes('duplicate')) return toast(error.message, true);
      agenda();
    };
    $('#newH').onchange = (e) => (ag.newH = e.target.value);
    $('#addH').onclick = () => add($('#newH').value);
    $$('.preset').forEach((b) => (b.onclick = () => add(b.dataset.h)));
    $$('[data-del]').forEach((b) => (b.onclick = async () => {
      if (b.dataset.booked && !confirm('Ce créneau a une réservation. Le retirer de l\'agenda ne prévient pas le client. Continuer ?')) return;
      const { error } = await sb.from('open_slots').delete().eq('id', b.dataset.del);
      if (error) return toast(error.message, true); agenda();
    }));
    const cd = $('#closeDay');
    if (cd) cd.onclick = async () => {
      if (!confirm('Fermer cette date ? Tous ses créneaux seront retirés du site.')) return;
      const { error } = await sb.from('open_slots').delete().eq('day', ag.sel);
      if (error) return toast(error.message, true); agenda();
    };
  }

  // ================= Demandes =================
  let reqFilter = 'pending';
  async function req() {
    let q = sb.from('bookings').select('*').order('day').order('heure');
    if (reqFilter === 'pending') q = q.eq('status', 'pending');
    if (reqFilter === 'accepted') q = q.eq('status', 'accepted').gte('day', today);
    if (reqFilter === 'past') q = sb.from('bookings').select('*').lt('day', today).order('day', { ascending: false });
    if (reqFilter === 'refused') q = q.eq('status', 'refused');
    const { data, error } = await q; if (error) throw error;
    const F = [['pending', 'En attente'], ['accepted', 'Confirmées à venir'], ['refused', 'Refusées'], ['past', 'Passées']];
    $('#view').innerHTML = `
      <p class="eyebrow">Réservations</p><h1>Les <em>demandes</em></h1><p class="sub">Accepte ou refuse : le client reçoit automatiquement un e-mail.</p>
      <div class="filters">${F.map(([k, l]) => `<button class="chip ${reqFilter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
      <div class="list">${(data || []).length ? data.map((r) => { const d = parse(r.day); return `
        <div class="item ${r.status}">
          <div class="dbox"><b>${d.getDate()}</b><small>${MON[d.getMonth()]} ${d.getFullYear()}</small></div>
          <div class="grow"><p class="t">${esc(r.name)}</p>
            <p class="m">${esc(r.session_type)} · ${r.heure} · ${C.PRICES[r.session_type] || '?'} €</p>
            <p class="m"><a href="mailto:${esc(r.email)}">${esc(r.email)}</a>${r.phone ? ` · <a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>` : ''}</p>
            ${r.message ? `<p class="q">« ${esc(r.message)} »</p>` : ''}</div>
          ${r.status === 'pending' ? `<div class="row" style="gap:10px"><button class="btn mute sm" data-st="refused" data-id="${r.id}">Refuser</button><button class="btn sm" data-st="accepted" data-id="${r.id}">Accepter</button></div>`
            : `<div style="text-align:right"><p style="margin:0 0 4px;font:500 11px var(--sans);letter-spacing:.2em;text-transform:uppercase;color:${r.status === 'accepted' ? 'var(--ok)' : 'var(--err)'}">${r.status === 'accepted' ? 'Confirmée' : 'Refusée'}</p><p style="margin:0;font-size:12px;color:var(--mut3)">${r.status_notified_at ? 'Mail envoyé au client' : 'Mail non envoyé'}</p>${!r.status_notified_at ? `<button class="btn ghost sm" data-resend="${r.id}" style="margin-top:8px">Renvoyer le mail</button>` : ''}</div>`}
        </div>`; }).join('') : '<p style="color:var(--mut3)">Rien ici pour le moment.</p>'}</div>`;
    $$('[data-f]').forEach((b) => (b.onclick = () => { reqFilter = b.dataset.f; req(); }));
    $$('[data-st]').forEach((b) => (b.onclick = async () => {
      const acc = b.dataset.st === 'accepted';
      if (!confirm(acc ? 'Confirmer cette séance ? Le client recevra un e-mail de confirmation.' : 'Refuser cette demande ? Le client recevra un e-mail et le créneau redeviendra libre.')) return;
      b.disabled = true;
      const { error } = await sb.from('bookings').update({ status: b.dataset.st }).eq('id', b.dataset.id);
      if (error) { b.disabled = false; return toast(error.message, true); }
      try { await notify('booking_status', b.dataset.id); toast(acc ? 'Séance confirmée, mail envoyé ✓' : 'Demande refusée, mail envoyé ✓'); }
      catch (e) { toast('Statut enregistré, mais ' + e.message, true); }
      req(); refreshBadges();
    }));
    $$('[data-resend]').forEach((b) => (b.onclick = async () => {
      b.disabled = true;
      try { await notify('booking_status', b.dataset.resend); toast('Mail envoyé ✓'); } catch (e) { toast(e.message, true); }
      req();
    }));
  }

  // ================= Galeries privées =================
  const genCode = (style) => (style || 'CAP').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X') + '-' + (1000 + Math.floor(Math.random() * 9000));
  async function gal() {
    const { data, error } = await sb.from('galleries').select('*, gallery_photos(count)').order('created_at', { ascending: false });
    if (error) throw error;
    $('#view').innerHTML = `
      <p class="eyebrow">Galeries privées</p><h1>Photos des <em>clients</em></h1><p class="sub">Crée une galerie, ajoute les photos, puis envoie le mot de passe au client.</p>
      <div style="display:flex;flex-wrap:wrap;gap:20px;align-items:flex-start">
        <div style="flex:1 1 520px;display:flex;flex-direction:column;gap:12px" id="gList">
          ${(data || []).length ? data.map((g) => `
            <div class="card" style="padding:22px 24px" data-g="${g.id}">
              <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center">
                <div class="grow"><p class="t" style="margin:0 0 4px;font:400 24px var(--serif);color:var(--head)">${esc(g.client_name)}</p>
                  <p style="margin:0;font-size:13px;color:var(--mut2)">${esc(g.style)} · <span data-count>${g.gallery_photos?.[0]?.count || 0}</span> photos · ${new Date(g.created_at).toLocaleDateString('fr-FR')}${g.client_email ? ' · ' + esc(g.client_email) : ''}</p></div>
                <div style="text-align:right"><small style="display:block;font-size:10px;letter-spacing:.25em;text-transform:uppercase;color:var(--mut3)">Mot de passe</small><span style="font:500 17px var(--sans);letter-spacing:.12em;color:var(--gold)">${esc(g.code)}</span></div>
              </div>
              <div class="row" style="gap:8px;margin-top:16px">
                <label class="btn sm" style="cursor:pointer">+ Ajouter des photos<input type="file" accept="image/*" multiple hidden data-up="${g.id}"></label>
                <button class="btn ghost sm" data-see="${g.id}">Voir les photos</button>
                ${g.client_email ? `<button class="btn ghost sm" data-mail="${g.id}">${g.notified_at ? 'Renvoyer le mail' : 'Envoyer le mail au client'}</button>` : ''}
                <button class="btn danger sm" data-delg="${g.id}">Supprimer</button>
              </div>
              <div data-prog hidden><p style="margin:14px 0 0;font-size:13px;color:var(--mut2)" data-ptxt></p><div class="prog"><i></i></div></div>
              <div data-thumbs style="margin-top:14px" hidden></div>
            </div>`).join('') : '<div class="empty">Aucune galerie pour le moment.</div>'}
        </div>
        <form class="card" id="gForm" style="flex:1 1 320px;padding:28px;border-top:2px solid var(--gold);display:flex;flex-direction:column;gap:14px">
          <h2 style="font-size:28px;font-weight:400">Nouvelle galerie</h2>
          <div class="field"><label class="l" for="gc">Nom du client *</label><input id="gc" required placeholder="Ex. Famille Martin"></div>
          <div class="field"><label class="l" for="ge">E-mail du client</label><input id="ge" type="email" placeholder="Pour lui envoyer le mot de passe"></div>
          <div class="field"><label class="l" for="gs">Style</label><select id="gs">${C.STYLES.map((s) => `<option>${s}</option>`).join('')}</select></div>
          <div class="field"><label class="l" for="gp">Mot de passe</label><div style="display:flex;gap:8px"><input id="gp" required style="letter-spacing:.12em;text-transform:uppercase"><button type="button" class="btn ghost sm" id="gGen">Générer</button></div></div>
          <button class="btn" type="submit">Créer la galerie</button>
          <p style="margin:0;font-size:12px;color:var(--mut3)">Les photos sont réduites à 3000 px (qualité HD) avant l'envoi pour économiser l'espace de stockage.</p>
        </form>
      </div>`;
    $('#gp').value = genCode('Portrait');
    $('#gs').onchange = () => ($('#gp').value = genCode($('#gs').value));
    $('#gGen').onclick = () => ($('#gp').value = genCode($('#gs').value));
    $('#gForm').onsubmit = async (e) => {
      e.preventDefault();
      const code = $('#gp').value.trim().toUpperCase();
      if (code.length < 4) return toast('Mot de passe trop court (4 caractères minimum)', true);
      const { error } = await sb.from('galleries').insert({ client_name: $('#gc').value.trim(), client_email: $('#ge').value.trim() || null, style: $('#gs').value, code });
      if (error) return toast(error.message.includes('duplicate') ? 'Ce mot de passe existe déjà, génères-en un autre.' : error.message, true);
      toast('Galerie créée ✓ Ajoute maintenant les photos.'); gal();
    };
    $$('[data-up]').forEach((inp) => (inp.onchange = () => uploadGallery(inp.dataset.up, [...inp.files], inp.closest('[data-g]'))));
    $$('[data-see]').forEach((b) => (b.onclick = () => showGalleryThumbs(b.dataset.see, b.closest('[data-g]'))));
    $$('[data-mail]').forEach((b) => (b.onclick = async () => {
      b.disabled = true;
      try { await notify('gallery_ready', b.dataset.mail); toast('Mail envoyé au client ✓'); gal(); } catch (e) { b.disabled = false; toast(e.message, true); }
    }));
    $$('[data-delg]').forEach((b) => (b.onclick = async () => {
      if (!confirm('Supprimer définitivement cette galerie et toutes ses photos ?')) return;
      const id = b.dataset.delg;
      const { data: ph } = await sb.from('gallery_photos').select('path').eq('gallery_id', id);
      if (ph?.length) { const { error } = await sb.storage.from('client-galleries').remove(ph.map((p) => p.path)); if (error) return toast(error.message, true); }
      const { error } = await sb.from('galleries').delete().eq('id', id);
      if (error) return toast(error.message, true); toast('Galerie supprimée'); gal();
    }));
  }
  async function uploadGallery(gid, files, card) {
    if (!files.length) return;
    const box = $('[data-prog]', card), bar = $('.prog i', card), txt = $('[data-ptxt]', card); box.hidden = false;
    let ok = 0;
    for (let i = 0; i < files.length; i++) {
      txt.textContent = `Envoi ${i + 1}/${files.length}…`; bar.style.width = `${(i / files.length) * 100}%`;
      try {
        const blob = await resize(files[i], 3000, 0.9);
        const name = (files[i].name.replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '_').slice(0, 40) || 'photo') + '_' + uid().slice(0, 6) + '.jpg';
        const path = `${gid}/${name}`;
        const { error } = await sb.storage.from('client-galleries').upload(path, blob, { contentType: 'image/jpeg' });
        if (error) throw error;
        const { error: e2 } = await sb.from('gallery_photos').insert({ gallery_id: gid, path });
        if (e2) throw e2; ok++;
      } catch (e) { toast(`${files[i].name} : ${e.message}`, true); }
    }
    bar.style.width = '100%'; txt.textContent = `${ok} photo${ok > 1 ? 's' : ''} ajoutée${ok > 1 ? 's' : ''} ✓`;
    const c = $('[data-count]', card); c.textContent = +c.textContent + ok;
    if (!$('[data-thumbs]', card).hidden) showGalleryThumbs(gid, card);
  }
  async function showGalleryThumbs(gid, card) {
    const box = $('[data-thumbs]', card); box.hidden = false; box.innerHTML = '<span class="spin"></span>';
    const { data } = await sb.from('gallery_photos').select('id, path').eq('gallery_id', gid).order('created_at');
    if (!data?.length) { box.innerHTML = '<p style="margin:0;font-size:13px;color:var(--mut3)">Aucune photo.</p>'; return; }
    const { data: urls2 } = await sb.storage.from('client-galleries').createSignedUrls(data.map((p) => p.path), 3600);
    box.innerHTML = `<div class="thumbs">${data.map((p, i) => `<div><img src="${urls2?.[i]?.signedUrl || ''}" alt="" loading="lazy"><button data-dp="${p.id}" data-path="${esc(p.path)}" aria-label="Supprimer cette photo">×</button></div>`).join('')}</div>`;
    $$('[data-dp]', box).forEach((b) => (b.onclick = async () => {
      if (!confirm('Supprimer cette photo ?')) return;
      await sb.storage.from('client-galleries').remove([b.dataset.path]);
      await sb.from('gallery_photos').delete().eq('id', b.dataset.dp);
      const c = $('[data-count]', card); c.textContent = Math.max(0, +c.textContent - 1);
      b.parentElement.remove();
    }));
  }

  // ================= Photos du site =================
  let phSection = 'Accueil';
  async function photos() {
    const sections = ['Accueil', ...C.STYLES];
    const { data } = await sb.from('public_photos').select('*').eq('style', phSection).order('position').order('created_at');
    $('#view').innerHTML = `
      <p class="eyebrow">Photos du site</p><h1>Ma <em>galerie publique</em></h1>
      <p class="sub">Choisis une rubrique et ajoute tes plus belles photos. « Accueil » = la grande photo en haut du site. La 1<sup>re</sup> photo de chaque style sert aussi de vignette sur l'accueil.</p>
      <div class="filters">${sections.map((s) => `<button class="chip ${phSection === s ? 'on' : ''}" data-sec="${s}">${s}</button>`).join('')}</div>
      <div class="card" style="padding:24px">
        <label class="drop">+ Ajouter des photos dans « ${esc(phSection)} »<input type="file" accept="image/*" multiple hidden id="pUp"></label>
        <div id="pProg" hidden><p style="margin:14px 0 0;font-size:13px;color:var(--mut2)" id="pTxt"></p><div class="prog"><i id="pBar"></i></div></div>
        <div class="thumbs" style="margin-top:18px">${(data || []).map((p) => `<div><img src="${pub(p.path)}" alt="" loading="lazy"><button data-dpp="${p.id}" data-path="${esc(p.path)}" aria-label="Supprimer">×</button></div>`).join('') || '<p style="margin:0;color:var(--mut3);grid-column:1/-1">Aucune photo dans cette rubrique.</p>'}</div>
      </div>
      <p style="margin:18px 0 0;font-size:12px;color:var(--mut3)">⚠️ Pour les photos de grossesse, de nouveau-nés et d'enfants, garde l'accord écrit des parents avant de les publier.</p>`;
    $$('[data-sec]').forEach((b) => (b.onclick = () => { phSection = b.dataset.sec; photos(); }));
    $('#pUp').onchange = async (e) => {
      const files = [...e.target.files]; if (!files.length) return;
      $('#pProg').hidden = false; let pos = (data || []).length;
      for (let i = 0; i < files.length; i++) {
        $('#pTxt').textContent = `Envoi ${i + 1}/${files.length}…`; $('#pBar').style.width = `${(i / files.length) * 100}%`;
        try {
          const blob = await resize(files[i], 2200, 0.85);
          const path = `${phSection.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_')}/${uid()}.jpg`;
          const { error } = await sb.storage.from('site-photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
          if (error) throw error;
          const { error: e2 } = await sb.from('public_photos').insert({ style: phSection, path, position: pos++ });
          if (e2) throw e2;
        } catch (ex) { toast(`${files[i].name} : ${ex.message}`, true); }
      }
      toast('Photos ajoutées ✓'); photos();
    };
    $$('[data-dpp]').forEach((b) => (b.onclick = async () => {
      if (!confirm('Retirer cette photo du site ?')) return;
      await sb.storage.from('site-photos').remove([b.dataset.path]);
      const { error } = await sb.from('public_photos').delete().eq('id', b.dataset.dpp);
      if (error) return toast(error.message, true); photos();
    }));
  }

  // ================= Messages =================
  async function msg() {
    const { data, error } = await sb.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    $('#view').innerHTML = `
      <p class="eyebrow">Messages</p><h1>Formulaire de <em>contact</em></h1><p class="sub">Les messages reçus depuis la page Contact (tu les reçois aussi par mail).</p>
      <div class="list">${(data || []).length ? data.map((m) => `
        <div class="item ${m.read ? '' : 'unread'}">
          <div class="grow"><p class="t">${esc(m.name)} ${m.read ? '' : '<span class="badge" style="vertical-align:middle;font-size:10px">Nouveau</span>'}</p>
            <p class="m"><a href="mailto:${esc(m.email)}">${esc(m.email)}</a>${m.session_type ? ' · ' + esc(m.session_type) : ''} · ${new Date(m.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</p>
            <p class="q">${esc(m.message)}</p></div>
          <div class="row" style="gap:8px"><a class="btn sm" href="mailto:${esc(m.email)}?subject=${encodeURIComponent('Re : votre message — Captivo')}">Répondre</a>
          <button class="btn ghost sm" data-rd="${m.id}" data-v="${m.read ? '' : '1'}">${m.read ? 'Marquer non lu' : 'Marquer lu'}</button>
          <button class="btn danger sm" data-dm="${m.id}" aria-label="Supprimer">×</button></div>
        </div>`).join('') : '<p style="color:var(--mut3)">Aucun message.</p>'}</div>`;
    $$('[data-rd]').forEach((b) => (b.onclick = async () => { await sb.from('contact_messages').update({ read: !!b.dataset.v }).eq('id', b.dataset.rd); msg(); refreshBadges(); }));
    $$('[data-dm]').forEach((b) => (b.onclick = async () => { if (!confirm('Supprimer ce message ?')) return; await sb.from('contact_messages').delete().eq('id', b.dataset.dm); msg(); refreshBadges(); }));
  }

  // ================= Appli installable =================
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./admin-sw.js', { scope: './admin' }).catch(() => {});
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('#installBtn').hidden = false; });
  window.addEventListener('appinstalled', () => { installEvt = null; $('#installBtn').hidden = true; toast('Appli installée ✓ Retrouve-la sur ton écran d\'accueil.'); });
  $('#installBtn').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#installBtn').hidden = true; };
  window.addEventListener('hashchange', () => { if (!$('#appView').hidden) go(location.hash.replace('#', '')); });
  boot();
})();
