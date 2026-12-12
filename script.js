// ============================================================================
// Kriol Think — Gestão de Debates (Firebase Realtime Database + Auth)
// ============================================================================

const FIREBASE_SDK_BASE = 'https://www.gstatic.com/firebasejs/11.0.2';

const fb = {
  ready: false,
  initPromise: null,
  db: null,
  auth: null,
  currentUser: null,
  subscribed: false,
  api: null
};

const appState = {
  pedidos: [],
  ativo: null,
  inscricoesAbertas: true,
  historico: [],
  tema: '',
  encerramento: null,
  lastRenderedFeedbackQrUrl: '',
  serverOffsetMs: 0,
  hasLoadedOnce: false,
  knownPedidoIds: new Set(),
  overtimeBeepedForId: null,
  projUrgentBeepedForId: null,
  lastAlertedMyTurnId: null,
  lastAlertedMyNextId: null,
  soundEnabled: true,
  projSoundEnabled: false,
  lastRenderSignature: '',
  tickTimer: null
};

// Ícones SVG minimalistas (traço uniforme 2px, herdam currentColor)
const ICONS = {
  mic: '<svg class="icon" width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>',
  reply: '<svg class="icon" width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  bell: '<svg class="icon" width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
  bellOff: '<svg class="icon" width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5"/><path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><line x1="2" x2="22" y1="2" y2="22"/></svg>',
  pause: '<svg class="icon" width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
  play: '<svg class="icon" width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 3 20 12 6 21 6 3"/></svg>',
  reset: '<svg class="icon" width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
  check: '<svg class="icon" width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  x: '<svg class="icon" width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" x2="6" y1="6" y2="18"/><line x1="6" x2="18" y1="6" y2="18"/></svg>',
  dotOpen: '<span class="status-dot-open" aria-hidden="true"></span>'
};

// ============================================================================
// UTILITÁRIOS (SEGURANÇA, TEMPO, SOM, VIBRAÇÃO, TOASTS, DIÁLOGOS, TEMA)
// ============================================================================

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeName(name) {
  return String(name || '').trim().toLowerCase();
}

function formatMMSS(totalSeconds) {
  const neg = totalSeconds < 0;
  const abs = Math.abs(Math.floor(totalSeconds));
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  return `${neg ? '-' : ''}${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatHoraPedido(timestamp, rawHora) {
  if (timestamp && Number.isFinite(timestamp) && timestamp > 0) {
    return new Date(timestamp).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  }
  const s = String(rawHora || '');
  const match = s.match(/\b(\d{2}:\d{2})(?::\d{2})?\b/);
  return match ? match[1] : s;
}

function getRemainingSeconds(ativo) {
  if (!ativo) return 0;
  const base = Number(ativo.restanteSegundos ?? ativo.duracaoSegundos ?? 180);
  if (ativo.pausado) return base;
  const nowServer = Date.now() + appState.serverOffsetMs;
  const elapsedSec = Math.floor((nowServer - Number(ativo.inicioFala || nowServer)) / 1000);
  return base - Math.max(0, elapsedSec);
}

function triggerVibrate(pattern) {
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  } catch (_) {}
}

function playTone(type) {
  if (!appState.soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const beep = (freq, start, duration, gainVal = 0.08) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(gainVal, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    if (type === 'new') {
      beep(660, now, 0.14);
      beep(880, now + 0.12, 0.18);
    } else if (type === 'overtime') {
      beep(520, now, 0.18, 0.1);
      beep(440, now + 0.22, 0.28, 0.1);
    }
    setTimeout(() => ctx.close().catch(() => {}), 800);
  } catch (_) {}
}

function announceSR(message) {
  if (typeof document.ariaNotify === 'function') {
    try {
      document.ariaNotify(message);
      return;
    } catch (_) {}
  }
  const el = document.getElementById('aria-announcer');
  if (!el) return;
  el.textContent = '';
  setTimeout(() => { el.textContent = message; }, 40);
}

function showToast(message, variant = 'info', durationMs = 4500) {
  const region = document.getElementById('toast-region');
  if (!region) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${variant}`;
  toast.innerHTML = `
    <span>${escapeHtml(message)}</span>
    <button type="button" class="toast-close" aria-label="Fechar notificação">${ICONS.x}</button>
  `;

  let dismissTimer = null;
  const removeToast = () => {
    clearTimeout(dismissTimer);
    toast.remove();
  };

  toast.querySelector('.toast-close').addEventListener('click', removeToast);

  const scheduleDismiss = () => {
    clearTimeout(dismissTimer);
    if (durationMs > 0) {
      dismissTimer = setTimeout(() => {
        if (toast.contains(document.activeElement)) return;
        removeToast();
      }, durationMs);
    }
  };

  toast.addEventListener('focusin', () => clearTimeout(dismissTimer));
  toast.addEventListener('focusout', scheduleDismiss);

  region.appendChild(toast);
  announceSR(message);
  scheduleDismiss();
}

function setLiveStatus(state, text) {
  const pill = document.getElementById('live-indicator');
  const label = document.getElementById('live-indicator-text');
  if (!pill || !label) return;
  pill.hidden = false;
  pill.classList.toggle('is-syncing', state === 'syncing');
  pill.classList.toggle('is-error', state === 'error');
  label.textContent = text;
}

// --- Diálogo Nativo de Confirmação (<dialog>) ---
function initDialogLightDismissFallback() {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const isOutside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  document.querySelectorAll('dialog[closedby="any"]').forEach(dialog => {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', e => { pressedOutside = isOutside(e, dialog); });
    dialog.addEventListener('pointerup', e => {
      if (pressedOutside && isOutside(e, dialog)) dialog.close();
    });
  });
}

function confirmAction({ title, message, confirmLabel = 'Confirmar', danger = true }) {
  const dialog = document.getElementById('confirm-dialog');
  if (!dialog || typeof dialog.showModal !== 'function') {
    return Promise.resolve(window.confirm(message));
  }

  document.getElementById('confirm-dialog-title').textContent = title;
  document.getElementById('confirm-dialog-message').textContent = message;
  const okBtn = document.getElementById('confirm-dialog-ok');
  okBtn.textContent = confirmLabel;
  okBtn.className = danger ? 'btn btn-danger' : 'btn btn-primary';

  return new Promise(resolve => {
    const onClose = () => {
      const confirmed = dialog.returnValue === 'confirm';
      dialog.returnValue = '';
      dialog.removeEventListener('close', onClose);
      resolve(confirmed);
    };
    dialog.addEventListener('close', onClose);
    dialog.showModal();
  });
}

// --- Alternância de Tema Claro / Escuro ---
function initThemeToggle() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const btn = document.getElementById('theme-toggle');
  if (!meta || !btn) return;

  const getSystemScheme = () => (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

  const applyFromStorage = () => {
    let stored = null;
    try { stored = localStorage.getItem('color-scheme'); } catch (_) {}
    meta.content = (stored === 'light' || stored === 'dark') ? stored : 'light dark';
  };

  btn.addEventListener('click', () => {
    let stored = null;
    try { stored = localStorage.getItem('color-scheme'); } catch (_) {}
    const currentRendered = (stored === 'light' || stored === 'dark') ? stored : getSystemScheme();
    const target = currentRendered === 'dark' ? 'light' : 'dark';
    const system = getSystemScheme();

    try {
      if (target === system) {
        localStorage.removeItem('color-scheme');
        meta.content = 'light dark';
      } else {
        localStorage.setItem('color-scheme', target);
        meta.content = target;
      }
    } catch (_) {
      meta.content = target;
    }
  });

  window.addEventListener('storage', e => {
    if (e.key === 'color-scheme') applyFromStorage();
  });
}

// ============================================================================
// FIREBASE REALTIME DATABASE & AUTH
// ============================================================================

async function ensureFirebase() {
  if (fb.ready) return fb;
  if (fb.initPromise) return fb.initPromise;

  const cfg = window.KRIOLTHINK_FIREBASE?.config;
  if (!cfg || !cfg.databaseURL) {
    throw new Error('Configuração Firebase em falta em firebase-config.js.');
  }

  fb.initPromise = (async () => {
    const [appMod, dbMod, authMod] = await Promise.all([
      import(`${FIREBASE_SDK_BASE}/firebase-app.js`),
      import(`${FIREBASE_SDK_BASE}/firebase-database.js`),
      import(`${FIREBASE_SDK_BASE}/firebase-auth.js`)
    ]);

    const app = appMod.initializeApp(cfg);
    fb.db = dbMod.getDatabase(app);
    fb.auth = authMod.getAuth(app);
    fb.api = { ...dbMod, ...authMod };
    fb.ready = true;

    dbMod.onValue(dbMod.ref(fb.db, '.info/serverTimeOffset'), snap => {
      appState.serverOffsetMs = Number(snap.val()) || 0;
    });

    dbMod.onValue(dbMod.ref(fb.db, '.info/connected'), snap => {
      if (snap.val() === true) {
        setLiveStatus('ok', 'Em direto');
      } else if (appState.hasLoadedOnce) {
        setLiveStatus('syncing', 'A reconectar…');
      }
    });

    return fb;
  })();

  return fb.initPromise;
}

async function subscribeFirebaseDebate() {
  const ctx = await ensureFirebase();
  if (fb.subscribed) return;
  fb.subscribed = true;
  setLiveStatus('syncing', 'A ligar…');

  const { ref, onValue } = ctx.api;
  onValue(ref(ctx.db, 'debate'), snap => {
    const val = snap.val() || {};
    applyDebateState({
      pedidos: Object.values(val.pedidos || {}),
      ativo: val.ativo || null,
      inscricoesAbertas: val.inscricoesAbertas !== false,
      historico: Object.values(val.historico || {}),
      tema: typeof val.tema === 'string' ? val.tema.trim() : '',
      encerramento: val.encerramento || null
    });
    setLiveStatus('ok', 'Em direto');
  }, err => {
    setLiveStatus('error', 'Sem ligação');
    showToast(`Erro Firebase: ${err.message}`, 'error');
  });
}

function normalizePedido(p) {
  const ts = Number(p.timestamp) || 0;
  return {
    id: String(p.id),
    nome: String(p.nome || '').trim(),
    tipo: p.tipo === 'replica' ? 'replica' : 'intervencao',
    referencia: String(p.referencia || '').trim(),
    timestamp: ts,
    hora: formatHoraPedido(ts, p.hora)
  };
}

function applyDebateState(data) {
  appState.pedidos = (data.pedidos || []).map(normalizePedido);
  appState.ativo = data.ativo || null;
  appState.inscricoesAbertas = data.inscricoesAbertas !== false;
  appState.historico = Array.isArray(data.historico) ? data.historico : [];
  appState.tema = String(data.tema || '').trim();
  appState.encerramento = data.encerramento && data.encerramento.ativo && data.encerramento.url
    ? {
        ativo: true,
        url: String(data.encerramento.url).trim(),
        titulo: String(data.encerramento.titulo || '').trim()
      }
    : null;

  // Alerta sonoro para novos pedidos no painel do moderador
  const currentIds = new Set(appState.pedidos.map(p => p.id));
  if (appState.hasLoadedOnce && isModeratorPage() && isModeratorLoggedIn()) {
    let hasNew = false;
    currentIds.forEach(id => {
      if (!appState.knownPedidoIds.has(id)) hasNew = true;
    });
    if (hasNew) {
      playTone('new');
      showToast('Novo pedido de palavra na fila.', 'info', 3000);
    }
  }
  appState.knownPedidoIds = currentIds;
  appState.hasLoadedOnce = true;

  const signature = JSON.stringify({
    pedidos: appState.pedidos,
    ativo: appState.ativo,
    inscricoesAbertas: appState.inscricoesAbertas,
    historico: appState.historico,
    tema: appState.tema,
    encerramento: appState.encerramento
  });

  if (signature !== appState.lastRenderSignature) {
    appState.lastRenderSignature = signature;
    renderCurrentPage();
  } else {
    updateLiveTimers();
  }
}

async function sendAction(params, { successMsg } = {}) {
  try {
    const ctx = await ensureFirebase();
    const { ref, set, update, remove } = ctx.api;
    const nowServer = Date.now() + appState.serverOffsetMs;
    const action = params.action;

    if (action === 'addPedido') {
      const id = String(params.id || nowServer);
      await set(ref(ctx.db, `debate/pedidos/${id}`), {
        id,
        nome: String(params.nome || '').trim().slice(0, 80),
        tipo: params.tipo === 'replica' ? 'replica' : 'intervencao',
        referencia: params.tipo === 'replica' ? String(params.referencia || '').trim().slice(0, 100) : '',
        timestamp: nowServer,
        hora: new Date(nowServer).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })
      });
    } else if (action === 'deletePedido') {
      await remove(ref(ctx.db, `debate/pedidos/${params.id}`));
    } else if (action === 'ativarPedido') {
      const id = String(params.id || nowServer);
      const duracaoSegundos = Math.max(15, Math.min(3600, Number(params.duracaoSegundos) || 180));
      const hora = new Date(nowServer).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
      const entry = {
        id,
        nome: String(params.nome || '').trim(),
        tipo: params.tipo === 'replica' ? 'replica' : 'intervencao',
        referencia: String(params.referencia || '').trim()
      };
      await update(ref(ctx.db, 'debate'), {
        [`pedidos/${id}`]: null,
        ativo: {
          ...entry,
          inicioFala: nowServer,
          duracaoSegundos,
          restanteSegundos: duracaoSegundos,
          pausado: false
        },
        [`historico/${id}_${nowServer}`]: {
          ...entry,
          timestamp: nowServer,
          hora
        }
      });
    } else if (action === 'atualizarTimer') {
      await update(ref(ctx.db, 'debate/ativo'), {
        pausado: String(params.pausado) === 'true',
        restanteSegundos: Math.max(0, Number(params.restanteSegundos) || 0),
        duracaoSegundos: Math.max(15, Number(params.duracaoSegundos) || 60),
        inicioFala: nowServer
      });
    } else if (action === 'encerrarFala') {
      await set(ref(ctx.db, 'debate/ativo'), null);
    } else if (action === 'limparFila') {
      await set(ref(ctx.db, 'debate/pedidos'), null);
    } else if (action === 'toggleInscricoes') {
      await set(ref(ctx.db, 'debate/inscricoesAbertas'), String(params.abertas) === 'true');
    } else if (action === 'limparHistorico') {
      await set(ref(ctx.db, 'debate/historico'), null);
    } else if (action === 'setTema') {
      const tema = String(params.tema || '').trim().slice(0, 120);
      await set(ref(ctx.db, 'debate/tema'), tema || null);
    } else if (action === 'setEncerramento') {
      if (params.ativo && params.url) {
        await set(ref(ctx.db, 'debate/encerramento'), {
          ativo: true,
          url: String(params.url).trim().slice(0, 500),
          titulo: String(params.titulo || '').trim().slice(0, 100)
        });
      } else {
        await set(ref(ctx.db, 'debate/encerramento'), null);
      }
    } else {
      throw new Error(`Ação desconhecida: ${action}`);
    }

    if (successMsg) showToast(successMsg, 'success');
    return true;
  } catch (err) {
    showToast(err.message || 'Erro ao guardar no Firebase.', 'error');
    return false;
  }
}

function startTimerTick(tickMs = 1000) {
  if (!appState.tickTimer) {
    appState.tickTimer = setInterval(updateLiveTimers, tickMs);
  }
}

// ============================================================================
// DETEÇÃO DE PÁGINA & AUTORIZAÇÃO
// ============================================================================

function isModeratorPage() {
  return Boolean(document.getElementById('moderador-interface'));
}

function isProjectionPage() {
  return Boolean(document.getElementById('projecao-interface'));
}

function isAuthorizedModeratorEmail(email) {
  const list = window.KRIOLTHINK_FIREBASE?.authorizedEmails;
  if (!Array.isArray(list) || list.length === 0) return true;
  const cleaned = list.map(e => String(e || '').trim().toLowerCase()).filter(Boolean);
  return cleaned.length === 0 || cleaned.includes(String(email || '').trim().toLowerCase());
}

function isModeratorLoggedIn() {
  return Boolean(fb.currentUser && isAuthorizedModeratorEmail(fb.currentUser.email));
}

function renderCurrentPage() {
  if (isProjectionPage()) {
    renderProjectionView();
  } else if (isModeratorPage()) {
    if (isModeratorLoggedIn()) renderModeratorDashboard();
  } else {
    renderParticipantView();
  }
  updateLiveTimers();
}

// ============================================================================
// VISTA DO PARTICIPANTE (index.html)
// ============================================================================

function getSavedParticipantName() {
  try {
    return localStorage.getItem('kt_nome') || sessionStorage.getItem('kriolthink_nome') || '';
  } catch (_) {
    return '';
  }
}

function saveParticipantName(name) {
  try {
    if (name) {
      localStorage.setItem('kt_nome', name);
      sessionStorage.setItem('kriolthink_nome', name);
    }
  } catch (_) {}
}

function initParticipantPage() {
  const form = document.getElementById('pedido-form');
  const nomeInput = document.getElementById('nome-participante');
  const refField = document.getElementById('referencia-field');
  const refInput = document.getElementById('referencia-participante');
  const submitBtn = document.getElementById('submit-pedido-btn');
  const refreshBtn = document.getElementById('refresh-btn');
  const radios = form.querySelectorAll('input[name="tipo"]');

  const savedName = getSavedParticipantName();
  if (savedName) nomeInput.value = savedName;

  const syncTipoUI = () => {
    const isReplica = form.querySelector('input[name="tipo"]:checked')?.value === 'replica';
    refField.hidden = !isReplica;
    refInput.required = isReplica;
    if (!isReplica) {
      refInput.classList.remove('user-invalid-fallback');
      refInput.setAttribute('aria-invalid', 'false');
    }
    submitBtn.textContent = isReplica ? 'Pedir Réplica' : 'Pedir Intervenção';
    submitBtn.className = isReplica ? 'btn btn-replica btn-lg' : 'btn btn-primary btn-lg';
  };

  radios.forEach(r => r.addEventListener('change', syncTipoUI));
  syncTipoUI();

  nomeInput.addEventListener('blur', () => {
    const trimmed = nomeInput.value.trim();
    if (trimmed) {
      saveParticipantName(trimmed);
      renderParticipantView();
    }
  });

  const validateInput = input => {
    const valid = input.checkValidity() && (!input.required || input.value.trim().length > 0);
    input.classList.toggle('user-invalid-fallback', !valid);
    input.setAttribute('aria-invalid', valid ? 'false' : 'true');
    const errorId = input.dataset.error;
    if (errorId) {
      const ids = (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== errorId);
      if (!valid) ids.push(errorId);
      input.setAttribute('aria-describedby', ids.join(' '));
    }
    return valid;
  };

  [nomeInput, refInput].forEach(input => {
    input.addEventListener('input', () => {
      if (input.getAttribute('aria-invalid') === 'true') validateInput(input);
    });
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!appState.inscricoesAbertas) {
      showToast('As inscrições estão temporariamente fechadas pelo moderador.', 'warning');
      return;
    }

    const tipo = form.querySelector('input[name="tipo"]:checked')?.value || 'intervencao';
    if (!validateInput(nomeInput)) { nomeInput.focus(); return; }
    if (tipo === 'replica' && !validateInput(refInput)) { refInput.focus(); return; }

    const nome = nomeInput.value.trim();
    const referencia = tipo === 'replica' ? refInput.value.trim() : '';
    saveParticipantName(nome);

    submitBtn.disabled = true;
    const originalLabel = submitBtn.textContent;
    submitBtn.textContent = 'A enviar pedido…';

    const ok = await sendAction({
      action: 'addPedido',
      id: Date.now().toString(),
      nome,
      tipo,
      referencia
    }, {
      successMsg: tipo === 'replica' ? 'Pedido de réplica registado na fila!' : 'Pedido de intervenção registado na fila!'
    });

    submitBtn.disabled = !appState.inscricoesAbertas;
    submitBtn.textContent = originalLabel;

    if (ok) {
      refInput.value = '';
      refInput.classList.remove('user-invalid-fallback');
      refInput.setAttribute('aria-invalid', 'false');
    }
  });

  refreshBtn?.addEventListener('click', () => {
    const trimmed = nomeInput.value.trim();
    if (trimmed) saveParticipantName(trimmed);
    renderParticipantView();
    showToast('Ligação em tempo real ativa.', 'info', 2200);
  });

  subscribeFirebaseDebate();
  startTimerTick(1000);
}

function renderParticipantView() {
  const feedbackCard = document.getElementById('participant-feedback-card');
  if (feedbackCard) {
    if (appState.encerramento?.ativo && appState.encerramento?.url) {
      feedbackCard.hidden = false;
      document.getElementById('participant-feedback-title').textContent =
        appState.encerramento.titulo || 'Obrigado por participar! Deixe o seu feedback';
      document.getElementById('participant-feedback-link').href = appState.encerramento.url;
    } else {
      feedbackCard.hidden = true;
    }
  }

  const topicBadge = document.getElementById('participant-topic');
  if (topicBadge) {
    topicBadge.hidden = !appState.tema;
    topicBadge.textContent = appState.tema;
  }

  const closedBanner = document.getElementById('inscricoes-fechadas-banner');
  const submitBtn = document.getElementById('submit-pedido-btn');
  if (closedBanner && submitBtn) {
    closedBanner.hidden = appState.inscricoesAbertas;
    submitBtn.disabled = !appState.inscricoesAbertas;
  }

  const meuNome = normalizeName(getSavedParticipantName() || document.getElementById('nome-participante')?.value);

  // 1. Palco "A falar agora" + Alerta tátil/visual quando for a minha vez
  const stageSection = document.getElementById('participant-stage');
  if (stageSection) {
    if (appState.ativo) {
      const isMe = Boolean(meuNome && normalizeName(appState.ativo.nome) === meuNome);
      stageSection.hidden = false;
      stageSection.classList.toggle('is-my-turn', isMe);

      const badge = document.getElementById('stage-badge');
      badge.className = isMe
        ? 'badge badge-success'
        : (appState.ativo.tipo === 'replica' ? 'badge badge-replica' : 'badge badge-intervencao');
      badge.innerHTML = isMe
        ? `${ICONS.mic} É a sua vez de falar!`
        : (appState.ativo.tipo === 'replica' ? `${ICONS.reply} A falar agora · Réplica` : `${ICONS.mic} A falar agora · Intervenção`);

      document.getElementById('stage-speaker-name').textContent = appState.ativo.nome;
      document.getElementById('stage-speaker-meta').textContent = appState.ativo.referencia
        ? `Em resposta a: ${appState.ativo.referencia}`
        : (appState.ativo.pausado ? 'Cronómetro em pausa' : 'Intervenção em curso');

      if (isMe && appState.lastAlertedMyTurnId !== appState.ativo.id) {
        appState.lastAlertedMyTurnId = appState.ativo.id;
        triggerVibrate([180, 90, 180]);
        showToast('É a sua vez de falar agora!', 'success', 6000);
        stageSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    } else {
      stageSection.hidden = true;
    }
  }

  // 2. Filas ordenadas
  const intervencoes = appState.pedidos.filter(p => p.tipo === 'intervencao').sort((a, b) => a.timestamp - b.timestamp);
  const replicas = appState.pedidos.filter(p => p.tipo === 'replica').sort((a, b) => a.timestamp - b.timestamp);

  // 3. Os Meus Pedidos
  const myCard = document.getElementById('my-requests-card');
  const myList = document.getElementById('status-participante');
  const myCount = document.getElementById('my-requests-count');
  const meusPedidos = meuNome
    ? appState.pedidos.filter(p => normalizeName(p.nome) === meuNome).sort((a, b) => a.timestamp - b.timestamp)
    : [];

  if (myCard && myList) {
    if (meusPedidos.length > 0) {
      myCard.hidden = false;
      myCount.textContent = String(meusPedidos.length);
      let firstNextPedidoId = null;

      myList.innerHTML = meusPedidos.map(p => {
        const fila = p.tipo === 'replica' ? replicas : intervencoes;
        const pos = fila.findIndex(item => item.id === p.id) + 1;
        const isNext = pos === 1;
        if (isNext && !firstNextPedidoId) firstNextPedidoId = p.id;
        const tipoLabel = p.tipo === 'replica' ? 'Réplica' : 'Intervenção';
        const badgeCls = p.tipo === 'replica' ? 'badge-replica' : 'badge-intervencao';

        return `
          <div class="my-request-item ${isNext ? 'is-next' : ''}">
            <div>
              <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
                <span class="badge ${badgeCls}">${tipoLabel}</span>
                ${isNext ? '<span class="badge badge-success">Próximo na fila!</span>' : ''}
              </div>
              <p class="my-request-pos">
                Posição #${pos} de ${fila.length}
                ${p.referencia ? ` · Ref.: <strong>${escapeHtml(p.referencia)}</strong>` : ''}
              </p>
              <small style="color: var(--text-secondary);">
                Pedido às ${escapeHtml(p.hora)} · Espera: <span class="tempo-espera" data-timestamp="${p.timestamp}"></span>
              </small>
            </div>
            <button type="button" class="btn btn-danger-ghost btn-sm" data-cancel-id="${escapeHtml(p.id)}">
              Cancelar
            </button>
          </div>
        `;
      }).join('');

      if (firstNextPedidoId && appState.hasLoadedOnce && appState.lastAlertedMyNextId !== firstNextPedidoId) {
        appState.lastAlertedMyNextId = firstNextPedidoId;
        triggerVibrate(100);
        showToast('Prepare-se — está em #1 na fila!', 'info', 4000);
      }

      myList.querySelectorAll('[data-cancel-id]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const ok = await confirmAction({
            title: 'Cancelar pedido de palavra?',
            message: 'O seu pedido será removido da fila atual.',
            confirmLabel: 'Sim, cancelar',
            danger: true
          });
          if (ok) {
            sendAction({ action: 'deletePedido', id: btn.dataset.cancelId }, { successMsg: 'Pedido cancelado.' });
          }
        });
      });
    } else {
      myCard.hidden = true;
      myList.innerHTML = '';
    }
  }

  // 4. Fila Pública
  const publicBox = document.getElementById('public-queue-container');
  if (publicBox) {
    const renderPublicCol = (title, items, badgeCls) => `
      <div class="public-queue-box">
        <h3>
          <span>${title}</span>
          <span class="badge ${badgeCls}">${items.length}</span>
        </h3>
        ${items.length === 0
          ? '<p style="margin:0; font-size:0.85rem; color:var(--text-secondary);">Fila vazia</p>'
          : `<ol class="public-queue-list">
              ${items.map((p, idx) => {
                const isMe = meuNome && normalizeName(p.nome) === meuNome;
                return `
                  <li class="public-queue-item ${isMe ? 'is-me' : ''}">
                    <span class="queue-rank">${idx + 1}</span>
                    <span style="min-width:0; flex:1; overflow:hidden; text-overflow:ellipsis;">
                      ${escapeHtml(p.nome)} ${isMe ? '<span class="badge badge-intervencao" style="margin-left:0.25rem;">Você</span>' : ''}
                      ${p.referencia ? `<div style="font-size:0.76rem; color:var(--text-secondary);">→ ${escapeHtml(p.referencia)}</div>` : ''}
                    </span>
                  </li>
                `;
              }).join('')}
            </ol>`
        }
      </div>
    `;

    publicBox.innerHTML =
      renderPublicCol(`${ICONS.mic} Intervenções`, intervencoes, 'badge-intervencao') +
      renderPublicCol(`${ICONS.reply} Réplicas`, replicas, 'badge-replica');
  }
}

// ============================================================================
// PAINEL DO MODERADOR (moderador.html)
// ============================================================================

function getDefaultDurationSec(tipo) {
  const inputId = tipo === 'replica' ? 'duracao-replica' : 'duracao-intervencao';
  const fallbackMin = tipo === 'replica' ? 1 : 3;
  const val = parseFloat(document.getElementById(inputId)?.value);
  return Math.round((Number.isFinite(val) && val > 0 ? val : fallbackMin) * 60);
}

function initModeratorPage() {
  const erroEl = document.getElementById('mensagem-erro');
  const googleBtn = document.getElementById('google-login-btn');
  const temaInput = document.getElementById('debate-tema-input');
  const projLink = document.getElementById('proj-open-link');

  // Restaurar preferências locais
  try {
    appState.soundEnabled = localStorage.getItem('kt_sound') !== 'false';
    const savedInt = localStorage.getItem('kt_dur_int');
    const savedRep = localStorage.getItem('kt_dur_rep');
    if (savedInt) document.getElementById('duracao-intervencao').value = savedInt;
    if (savedRep) document.getElementById('duracao-replica').value = savedRep;
  } catch (_) {}

  document.getElementById('duracao-intervencao')?.addEventListener('change', e => {
    try { localStorage.setItem('kt_dur_int', e.target.value); } catch (_) {}
  });
  document.getElementById('duracao-replica')?.addEventListener('change', e => {
    try { localStorage.setItem('kt_dur_rep', e.target.value); } catch (_) {}
  });

  // Sincronização em tempo real do Tema do Debate (debounced 500ms)
  let temaTimer = null;
  const syncProjLink = () => {
    if (!temaInput || !projLink) return;
    const tema = temaInput.value.trim();
    projLink.href = tema ? `projecao.html?tema=${encodeURIComponent(tema)}` : 'projecao.html';
  };
  temaInput?.addEventListener('input', () => {
    syncProjLink();
    clearTimeout(temaTimer);
    temaTimer = setTimeout(() => {
      if (isModeratorLoggedIn()) sendAction({ action: 'setTema', tema: temaInput.value.trim() });
    }, 500);
  });
  temaInput?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(temaTimer);
      if (isModeratorLoggedIn()) {
        sendAction({ action: 'setTema', tema: temaInput.value.trim() }, { successMsg: 'Tema atualizado em tempo real.' });
      }
      temaInput.blur();
    }
  });

  const enterDashboard = () => {
    document.getElementById('login-screen').hidden = true;
    const panel = document.getElementById('painel-conteudo');
    panel.hidden = false;
    panel.style.display = 'flex';
    syncSoundButton();
    subscribeFirebaseDebate();
    startTimerTick(1000);
  };

  googleBtn?.addEventListener('click', async () => {
    erroEl.textContent = '';
    googleBtn.disabled = true;
    try {
      const ctx = await ensureFirebase();
      const provider = new ctx.api.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await ctx.api.signInWithPopup(ctx.auth, provider);
      const user = result.user;
      if (!isAuthorizedModeratorEmail(user?.email)) {
        await ctx.api.signOut(ctx.auth);
        fb.currentUser = null;
        erroEl.textContent = `A conta ${user?.email || ''} não tem permissão de moderador.`;
        return;
      }
      fb.currentUser = user;
      enterDashboard();
    } catch (err) {
      console.error('Firebase Google Sign-In error:', err);
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        erroEl.textContent = 'Login cancelado.';
      } else if (code === 'auth/popup-blocked') {
        try {
          const ctx = await ensureFirebase();
          const provider = new ctx.api.GoogleAuthProvider();
          provider.setCustomParameters({ prompt: 'select_account' });
          await ctx.api.signInWithRedirect(ctx.auth, provider);
        } catch (redirErr) {
          erroEl.textContent = `Popup bloqueado (${redirErr?.code || code}). Permita popups para este site.`;
        }
      } else if (code === 'auth/unauthorized-domain') {
        erroEl.textContent = 'Domínio não autorizado no Firebase Auth: adicione kriolthink.github.io em Authentication → Settings → Authorized domains.';
      } else if (code === 'auth/operation-not-allowed') {
        erroEl.textContent = 'O login com Google ainda não está ativado no Firebase (Authentication → Sign-in method → Google).';
      } else {
        erroEl.textContent = `Não foi possível entrar com a conta Google (${code || err?.message || 'erro desconhecido'}).`;
      }
    } finally {
      googleBtn.disabled = false;
    }
  });

  // Botões da barra de comandos
  document.getElementById('toggle-inscricoes-btn').addEventListener('click', async () => {
    const nextState = !appState.inscricoesAbertas;
    await sendAction({
      action: 'toggleInscricoes',
      abertas: String(nextState)
    }, {
      successMsg: nextState ? 'Inscrições reabertas para participantes!' : 'Inscrições pausadas para participantes.'
    });
  });

  document.getElementById('share-qr-btn').addEventListener('click', openShareQrModal);

  // Modal de Encerramento / QR de Feedback
  const feedbackDialog = document.getElementById('feedback-dialog');
  const feedbackForm = document.getElementById('feedback-form');
  const feedbackUrlInput = document.getElementById('feedback-url-input');
  const feedbackTitleInput = document.getElementById('feedback-title-input');
  const feedbackStopBtn = document.getElementById('feedback-stop-btn');

  document.getElementById('feedback-qr-btn')?.addEventListener('click', () => {
    let savedUrl = '';
    let savedTitle = '';
    try {
      savedUrl = localStorage.getItem('kt_feedback_url') || '';
      savedTitle = localStorage.getItem('kt_feedback_title') || '';
    } catch (_) {}
    feedbackUrlInput.value = appState.encerramento?.url || savedUrl;
    feedbackTitleInput.value = appState.encerramento?.titulo || savedTitle;
    feedbackStopBtn.hidden = !appState.encerramento?.ativo;
    feedbackDialog.showModal();
  });

  document.getElementById('feedback-cancel-btn')?.addEventListener('click', () => feedbackDialog.close());

  feedbackStopBtn?.addEventListener('click', async () => {
    const ok = await sendAction({ action: 'setEncerramento', ativo: false }, { successMsg: 'Ecrã de projeção voltou ao debate.' });
    if (ok) feedbackDialog.close();
  });

  feedbackForm?.addEventListener('submit', async e => {
    e.preventDefault();
    const rawUrl = feedbackUrlInput.value.trim();
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
      showToast('Introduza um link válido a começar por https://', 'warning');
      feedbackUrlInput.focus();
      return;
    }
    const titulo = feedbackTitleInput.value.trim() || 'Obrigado por participar! Deixe o seu feedback';
    try {
      localStorage.setItem('kt_feedback_url', rawUrl);
      localStorage.setItem('kt_feedback_title', titulo);
    } catch (_) {}

    const ok = await sendAction(
      { action: 'setEncerramento', ativo: true, url: rawUrl, titulo },
      { successMsg: 'QR Code de feedback projetado em tempo real!' }
    );
    if (ok) feedbackDialog.close();
  });

  document.getElementById('toggle-sound-btn').addEventListener('click', () => {
    appState.soundEnabled = !appState.soundEnabled;
    try { localStorage.setItem('kt_sound', String(appState.soundEnabled)); } catch (_) {}
    syncSoundButton();
    if (appState.soundEnabled) playTone('new');
  });

  document.getElementById('mod-refresh-btn').addEventListener('click', () => {
    renderModeratorDashboard();
    showToast('Sincronização em tempo real ativa.', 'info', 2200);
  });

  // Adicionar pedido manualmente pelo painel do moderador
  const modAddForm = document.getElementById('mod-add-form');
  const modAddNome = document.getElementById('mod-add-nome');
  const modAddTipo = document.getElementById('mod-add-tipo');
  const modAddRef = document.getElementById('mod-add-ref');
  const modAddBtn = document.getElementById('mod-add-btn');

  const syncModAddTipo = () => {
    if (!modAddTipo || !modAddRef || !modAddBtn) return;
    const isRep = modAddTipo.value === 'replica';
    modAddRef.hidden = !isRep;
    modAddRef.required = isRep;
    modAddBtn.className = isRep ? 'btn btn-replica btn-sm' : 'btn btn-primary btn-sm';
  };
  modAddTipo?.addEventListener('change', syncModAddTipo);
  syncModAddTipo();

  modAddForm?.addEventListener('submit', async e => {
    e.preventDefault();
    const nome = modAddNome.value.trim();
    const tipo = modAddTipo.value === 'replica' ? 'replica' : 'intervencao';
    const referencia = tipo === 'replica' ? modAddRef.value.trim() : '';

    if (!nome) {
      showToast('Introduza o nome do participante.', 'warning');
      modAddNome.focus();
      return;
    }
    if (tipo === 'replica' && !referencia) {
      showToast('Indique a quem responde a réplica.', 'warning');
      modAddRef.focus();
      return;
    }

    modAddBtn.disabled = true;
    const ok = await sendAction({
      action: 'addPedido',
      id: Date.now().toString(),
      nome,
      tipo,
      referencia
    }, {
      successMsg: `${nome} adicionado à fila de ${tipo === 'replica' ? 'réplicas' : 'intervenções'}.`
    });
    modAddBtn.disabled = false;

    if (ok) {
      modAddNome.value = '';
      modAddRef.value = '';
      modAddNome.focus();
    }
  });

  document.getElementById('clear-queue-btn').addEventListener('click', async () => {
    if (appState.pedidos.length === 0) {
      showToast('A fila já está vazia.', 'info');
      return;
    }
    const ok = await confirmAction({
      title: 'Limpar toda a fila?',
      message: `Isto vai remover todos os ${appState.pedidos.length} pedidos pendentes. Esta ação não pode ser desfeita.`,
      confirmLabel: 'Limpar Fila',
      danger: true
    });
    if (ok) await sendAction({ action: 'limparFila' }, { successMsg: 'Fila limpa com sucesso.' });
  });

  document.getElementById('copy-history-btn')?.addEventListener('click', copyDebateSummary);

  // Atalhos de teclado (Espaço: pausar/retomar, +: +30s)
  document.addEventListener('keydown', e => {
    if (!isModeratorLoggedIn() || !appState.ativo) return;
    if (document.querySelector('dialog[open]')) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.code === 'Space') {
      e.preventDefault();
      updateActiveTimer({ pausado: !appState.ativo.pausado });
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      const rem = Math.max(0, getRemainingSeconds(appState.ativo));
      updateActiveTimer({ restanteSegundos: rem + 30 });
    }
  });

  document.getElementById('clear-history-btn').addEventListener('click', async () => {
    const ok = await confirmAction({
      title: 'Reiniciar histórico do debate?',
      message: 'Todos os registos de participações deste debate serão limpos.',
      confirmLabel: 'Reiniciar Histórico',
      danger: true
    });
    if (ok) await sendAction({ action: 'limparHistorico' }, { successMsg: 'Histórico reiniciado.' });
  });

  document.getElementById('logout-btn').addEventListener('click', async () => {
    const ok = await confirmAction({
      title: 'Terminar sessão?',
      message: 'Terá de voltar a entrar com a sua conta Google para gerir o debate.',
      confirmLabel: 'Terminar Sessão',
      danger: true
    });
    if (!ok) return;
    if (fb.ready) {
      await fb.api.signOut(fb.auth).catch(() => {});
      fb.currentUser = null;
    }
    window.location.reload();
  });

  document.getElementById('copy-link-btn').addEventListener('click', async () => {
    const input = document.getElementById('share-url-input');
    try {
      await navigator.clipboard.writeText(input.value);
      showToast('Link copiado para a área de transferência!', 'success');
    } catch (_) {
      input.select();
      document.execCommand('copy');
      showToast('Link copiado!', 'success');
    }
  });

  // Restaurar sessão Google ativa automaticamente
  ensureFirebase().then(ctx => {
    ctx.api.onAuthStateChanged(ctx.auth, async user => {
      if (user && isAuthorizedModeratorEmail(user.email)) {
        fb.currentUser = user;
        enterDashboard();
      } else if (user) {
        await ctx.api.signOut(ctx.auth).catch(() => {});
        fb.currentUser = null;
        erroEl.textContent = `A conta ${user.email || ''} não tem permissão de moderador.`;
      } else {
        fb.currentUser = null;
      }
    });
  }).catch(err => {
    erroEl.textContent = err.message;
  });
}

function syncSoundButton() {
  const btn = document.getElementById('toggle-sound-btn');
  if (!btn) return;
  btn.setAttribute('aria-pressed', String(appState.soundEnabled));
  btn.innerHTML = appState.soundEnabled ? `${ICONS.bell} Som: Ligado` : `${ICONS.bellOff} Som: Desligado`;
}

function getParticipantShareUrl() {
  return new URL('index.html', window.location.href).toString();
}

let qrLibPromise = null;
function loadQrLibrary() {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  if (qrLibPromise) return qrLibPromise;
  qrLibPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';
    s.onload = () => resolve(window.qrcode);
    s.onerror = () => reject(new Error('Falha ao carregar gerador QR'));
    document.head.appendChild(s);
  });
  return qrLibPromise;
}

async function openShareQrModal() {
  const dialog = document.getElementById('qr-dialog');
  const urlInput = document.getElementById('share-url-input');
  const qrBox = document.getElementById('qr-code-box');
  const shareUrl = getParticipantShareUrl();

  urlInput.value = shareUrl;
  dialog.showModal();

  try {
    const qrFactory = await loadQrLibrary();
    const qr = qrFactory(0, 'M');
    qr.addData(shareUrl);
    qr.make();
    qrBox.innerHTML = qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
  } catch (_) {
    qrBox.innerHTML = '<span style="color:#475569; font-size:0.85rem;">QR indisponível offline — copie o link abaixo.</span>';
  }
}

async function activateSpeaker(pedido) {
  const duracaoSegundos = getDefaultDurationSec(pedido.tipo);
  appState.overtimeBeepedForId = null;
  await sendAction({
    action: 'ativarPedido',
    id: pedido.id,
    nome: pedido.nome,
    tipo: pedido.tipo,
    referencia: pedido.referencia,
    duracaoSegundos
  }, { successMsg: `A dar palavra a ${pedido.nome}.` });
}

async function updateActiveTimer(changes) {
  if (!appState.ativo) return;
  const currentRem = Math.max(0, getRemainingSeconds(appState.ativo));
  const nextPausado = changes.pausado !== undefined ? changes.pausado : appState.ativo.pausado;
  const nextRestante = changes.restanteSegundos !== undefined ? changes.restanteSegundos : currentRem;
  const nextDuracao = changes.duracaoSegundos !== undefined
    ? changes.duracaoSegundos
    : Math.max(appState.ativo.duracaoSegundos || 60, nextRestante);

  if (nextRestante > 0) appState.overtimeBeepedForId = null;

  await sendAction({
    action: 'atualizarTimer',
    pausado: String(nextPausado),
    restanteSegundos: String(nextRestante),
    duracaoSegundos: String(nextDuracao)
  });
}

async function finishActiveSpeech() {
  await sendAction({ action: 'encerrarFala' }, { successMsg: 'Fala concluída.' });
}

function getSpeakerCountsMap() {
  const counts = new Map();
  appState.historico.forEach(h => {
    const key = normalizeName(h.nome);
    if (!key) return;
    const entry = counts.get(key) || { nome: h.nome, total: 0, intervencoes: 0, replicas: 0 };
    entry.total += 1;
    if (h.tipo === 'replica') entry.replicas += 1;
    else entry.intervencoes += 1;
    counts.set(key, entry);
  });
  return counts;
}

function renderModeratorDashboard() {
  // 1. Botão explícito de Pausar / Reabrir Inscrições
  const inscBtn = document.getElementById('toggle-inscricoes-btn');
  if (inscBtn) {
    inscBtn.innerHTML = appState.inscricoesAbertas
      ? `${ICONS.pause} Pausar Inscrições`
      : `${ICONS.play} Reabrir Inscrições`;
    inscBtn.className = appState.inscricoesAbertas ? 'btn btn-secondary btn-sm' : 'btn btn-amber btn-sm';
  }

  // Destaque do botão QR Feedback quando está ativo na projeção
  const feedbackBtn = document.getElementById('feedback-qr-btn');
  if (feedbackBtn) {
    const isFeedbackOn = Boolean(appState.encerramento?.ativo);
    feedbackBtn.className = isFeedbackOn ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm';
    feedbackBtn.title = isFeedbackOn ? 'QR de Feedback ativo na projeção (clique para gerir/desativar)' : 'Projetar QR Code do formulário de satisfação no fim do debate';
  }

  // Sincronizar campo de tema se não estiver a ser editado
  const temaInput = document.getElementById('debate-tema-input');
  const projLink = document.getElementById('proj-open-link');
  if (temaInput && document.activeElement !== temaInput && temaInput.value !== appState.tema) {
    temaInput.value = appState.tema;
  }
  if (projLink) {
    projLink.href = appState.tema ? `projecao.html?tema=${encodeURIComponent(appState.tema)}` : 'projecao.html';
  }

  // 2. Filas ordenadas
  const intervencoes = appState.pedidos.filter(p => p.tipo === 'intervencao').sort((a, b) => a.timestamp - b.timestamp);
  const replicas = appState.pedidos.filter(p => p.tipo === 'replica').sort((a, b) => a.timestamp - b.timestamp);

  const totalBadge = document.getElementById('total-pending-badge');
  if (totalBadge) {
    const n = appState.pedidos.length;
    totalBadge.textContent = `${n} ${n === 1 ? 'pendente' : 'pendentes'}`;
  }

  // 3. Palco "A Falar Agora"
  const stageCard = document.getElementById('moderator-stage');
  const stageContent = document.getElementById('moderator-stage-content');
  if (stageCard && stageContent) {
    if (appState.ativo) {
      const a = appState.ativo;
      const badgeCls = a.tipo === 'replica' ? 'badge-replica' : 'badge-intervencao';
      const tipoLabel = a.tipo === 'replica' ? 'Réplica' : 'Intervenção';

      stageContent.innerHTML = `
        <div class="stage-body">
          <div>
            <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
              <span class="badge ${badgeCls}">${a.tipo === 'replica' ? ICONS.reply : ICONS.mic} A falar agora · ${tipoLabel}</span>
              ${a.pausado ? '<span class="badge badge-neutral">Em pausa</span>' : ''}
            </div>
            <h2 class="stage-speaker-name">${escapeHtml(a.nome)}</h2>
            <p class="stage-meta">${a.referencia ? `Em resposta a: <strong>${escapeHtml(a.referencia)}</strong>` : 'Intervenção principal'}</p>
          </div>
          <div id="mod-timer-display" class="timer-display" aria-label="Tempo restante"></div>
        </div>
        <div class="timer-progress-track" aria-hidden="true">
          <div id="mod-timer-bar" class="timer-progress-bar" style="width: 100%"></div>
        </div>
        <div class="stage-controls">
          <button type="button" id="btn-timer-pause" class="btn btn-secondary btn-sm">
            ${a.pausado ? `${ICONS.play} Retomar` : `${ICONS.pause} Pausar`}
          </button>
          <button type="button" id="btn-timer-plus30" class="btn btn-secondary btn-sm">+30s</button>
          <button type="button" id="btn-timer-reset" class="btn btn-ghost btn-sm">${ICONS.reset} Reiniciar</button>
          <span class="kbd-hint">Espaço: Pausar · +: +30s</span>
          <button type="button" id="btn-finish-speech" class="btn btn-primary btn-sm" style="margin-left:auto;">
            ${ICONS.check} Concluir Fala
          </button>
        </div>
      `;

      document.getElementById('btn-timer-pause').addEventListener('click', () => {
        updateActiveTimer({ pausado: !a.pausado });
      });
      document.getElementById('btn-timer-plus30').addEventListener('click', () => {
        const rem = Math.max(0, getRemainingSeconds(appState.ativo));
        updateActiveTimer({ restanteSegundos: rem + 30 });
      });
      document.getElementById('btn-timer-reset').addEventListener('click', () => {
        const dur = getDefaultDurationSec(a.tipo);
        updateActiveTimer({ restanteSegundos: dur, duracaoSegundos: dur, pausado: false });
      });
      document.getElementById('btn-finish-speech').addEventListener('click', finishActiveSpeech);
    } else {
      stageCard.classList.remove('is-warning', 'is-overtime');
      const nextRep = replicas[0];
      const nextInt = intervencoes[0];
      stageContent.innerHTML = `
        <div class="stage-empty">
          <div>
            <span class="badge badge-neutral">Palco livre</span>
            <p class="stage-meta" style="margin-top:0.35rem;">Selecione um pedido abaixo ou chame diretamente o próximo da fila.</p>
          </div>
          <div class="toolbar-group">
            <button type="button" id="btn-call-next-rep" class="btn btn-replica btn-sm" ${nextRep ? '' : 'disabled'}>
              ${ICONS.reply} Próxima Réplica${nextRep ? `: ${escapeHtml(nextRep.nome)}` : ''}
            </button>
            <button type="button" id="btn-call-next-int" class="btn btn-primary btn-sm" ${nextInt ? '' : 'disabled'}>
              ${ICONS.mic} Próxima Intervenção${nextInt ? `: ${escapeHtml(nextInt.nome)}` : ''}
            </button>
          </div>
        </div>
      `;

      if (nextRep) document.getElementById('btn-call-next-rep').addEventListener('click', () => activateSpeaker(nextRep));
      if (nextInt) document.getElementById('btn-call-next-int').addEventListener('click', () => activateSpeaker(nextInt));
    }
  }

  // 4. Filas do Moderador
  const listasDiv = document.getElementById('listas-moderador');
  const countsMap = getSpeakerCountsMap();

  const renderFila = (titulo, items, isReplica) => `
    <div class="fila-col ${isReplica ? 'fila-replica' : ''}">
      <div class="fila-header">
        <h3>${titulo} <span class="badge ${isReplica ? 'badge-replica' : 'badge-intervencao'}">${items.length}</span></h3>
      </div>
      ${items.length === 0
        ? `<div class="empty-state">Nenhuma ${isReplica ? 'réplica' : 'intervenção'} pendente.</div>`
        : `<div class="pedido-list">
            ${items.map((p, idx) => {
              const prevCount = countsMap.get(normalizeName(p.nome))?.total || 0;
              return `
                <article class="pedido-item">
                  <div class="pedido-info">
                    <div class="pedido-top">
                      <span class="queue-rank">${idx + 1}</span>
                      <span class="pedido-name">${escapeHtml(p.nome)}</span>
                      ${prevCount > 0 ? `<span class="badge badge-neutral" title="Participações neste debate">Já falou ${prevCount}×</span>` : ''}
                    </div>
                    ${p.referencia ? `<p class="pedido-ref">Resp. a <strong>${escapeHtml(p.referencia)}</strong></p>` : ''}
                    <div class="pedido-meta">
                      <span>${escapeHtml(p.hora)}</span>
                      <span>·</span>
                      <span class="tempo-espera" data-timestamp="${p.timestamp}"></span>
                    </div>
                  </div>
                  <div class="pedido-actions">
                    <button type="button" class="btn ${isReplica ? 'btn-replica' : 'btn-primary'} btn-sm" data-activate-id="${escapeHtml(p.id)}">
                      Dar Palavra
                    </button>
                    <button type="button" class="btn btn-danger-ghost btn-sm" data-delete-id="${escapeHtml(p.id)}" data-delete-name="${escapeHtml(p.nome)}" title="Remover sem ativar" aria-label="Remover ${escapeHtml(p.nome)}">
                      ${ICONS.x}
                    </button>
                  </div>
                </article>
              `;
            }).join('')}
          </div>`
      }
    </div>
  `;

  if (listasDiv) {
    listasDiv.innerHTML =
      renderFila(`${ICONS.mic} Intervenções`, intervencoes, false) +
      renderFila(`${ICONS.reply} Réplicas`, replicas, true);

    listasDiv.querySelectorAll('[data-activate-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pedido = appState.pedidos.find(p => p.id === btn.dataset.activateId);
        if (pedido) activateSpeaker(pedido);
      });
    });

    listasDiv.querySelectorAll('[data-delete-id]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const ok = await confirmAction({
          title: 'Remover pedido da fila?',
          message: `Remover o pedido de ${btn.dataset.deleteName} sem o chamar ao palco?`,
          confirmLabel: 'Remover',
          danger: true
        });
        if (ok) sendAction({ action: 'deletePedido', id: btn.dataset.deleteId }, { successMsg: 'Pedido removido.' });
      });
    });
  }

  renderHistorySection(countsMap);
  updateLiveTimers();
}

function copyDebateSummary() {
  const total = appState.historico.length;
  if (total === 0) {
    showToast('Ainda não há participações no histórico para copiar.', 'info');
    return;
  }
  const totalInt = appState.historico.filter(h => h.tipo !== 'replica').length;
  const totalRep = appState.historico.filter(h => h.tipo === 'replica').length;
  const countsMap = getSpeakerCountsMap();
  const rows = Array.from(countsMap.values()).sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
  const tema = appState.tema || document.getElementById('debate-tema-input')?.value.trim();

  const lines = [
    'Resumo do Debate — Kriol Think',
    ...(tema ? [`Tema: ${tema}`] : []),
    `Data: ${new Date().toLocaleDateString('pt-PT')}`,
    `Total de falas: ${total} (${totalInt} intervenções · ${totalRep} réplicas)`,
    '',
    'Participações:',
    ...rows.map(r => `- ${r.nome}: ${r.total} (${r.intervencoes} interv., ${r.replicas} répl.)`)
  ];
  const text = lines.join('\n');

  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast('Resumo copiado para a área de transferência!', 'success'))
      .catch(() => fallbackCopyText(text));
  } else {
    fallbackCopyText(text);
  }
}

function fallbackCopyText(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
  showToast('Resumo copiado!', 'success');
}

function renderHistorySection(countsMap) {
  const totalBadge = document.getElementById('history-total-badge');
  const statsEl = document.getElementById('history-stats');
  const tableWrap = document.getElementById('history-table-wrap');
  if (!statsEl || !tableWrap) return;

  const total = appState.historico.length;
  const totalInt = appState.historico.filter(h => h.tipo !== 'replica').length;
  const totalRep = appState.historico.filter(h => h.tipo === 'replica').length;

  if (totalBadge) totalBadge.textContent = `${total} ${total === 1 ? 'fala' : 'falas'}`;

  statsEl.innerHTML = `
    <div class="stat-box">
      <div class="stat-value">${total}</div>
      <div class="stat-label">Total de Falas</div>
    </div>
    <div class="stat-box">
      <div class="stat-value">${totalInt}</div>
      <div class="stat-label">Intervenções</div>
    </div>
    <div class="stat-box">
      <div class="stat-value">${totalRep}</div>
      <div class="stat-label">Réplicas</div>
    </div>
  `;

  const rows = Array.from(countsMap.values()).sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
  if (rows.length === 0) {
    tableWrap.innerHTML = '<div class="empty-state">Ainda não há participações registadas neste debate.</div>';
    return;
  }

  tableWrap.innerHTML = `
    <table class="history-table">
      <thead>
        <tr>
          <th>Participante</th>
          <th>Intervenções</th>
          <th>Réplicas</th>
          <th>Total</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(r => `
          <tr>
            <td><strong>${escapeHtml(r.nome)}</strong></td>
            <td>${r.intervencoes}</td>
            <td>${r.replicas}</td>
            <td><span class="badge badge-intervencao">${r.total}</span></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

// ============================================================================
// ATUALIZAÇÃO CONTÍNUA DE CRONÓMETROS
// ============================================================================

function updateLiveTimers() {
  document.querySelectorAll('.tempo-espera').forEach(el => {
    const ts = Number(el.getAttribute('data-timestamp'));
    if (!ts) return;
    const elapsedSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    const mins = Math.floor(elapsedSec / 60);
    const secs = elapsedSec % 60;
    el.textContent = `${mins}m ${String(secs).padStart(2, '0')}s`;
    el.classList.toggle('is-long', mins >= 5);
  });

  if (!appState.ativo) return;
  const rem = getRemainingSeconds(appState.ativo);
  const dur = Math.max(1, Number(appState.ativo.duracaoSegundos || 180));
  const pct = Math.max(0, Math.min(100, (rem / dur) * 100));
  const isOvertime = rem <= 0;
  const isWarning = !isOvertime && rem <= 30;

  const updateStage = (cardId, displayId, barId) => {
    const card = document.getElementById(cardId);
    const display = document.getElementById(displayId);
    const bar = document.getElementById(barId);
    if (!card || !display || !bar) return;
    display.textContent = formatMMSS(rem);
    bar.style.width = `${pct}%`;
    card.classList.toggle('is-warning', isWarning);
    card.classList.toggle('is-overtime', isOvertime);
  };

  updateStage('participant-stage', 'stage-timer-display', 'stage-timer-bar');
  updateStage('moderator-stage', 'mod-timer-display', 'mod-timer-bar');

  if (isOvertime && isModeratorPage() && isModeratorLoggedIn() && appState.overtimeBeepedForId !== appState.ativo.id) {
    appState.overtimeBeepedForId = appState.ativo.id;
    playTone('overtime');
    showToast(`Tempo esgotado para ${appState.ativo.nome}.`, 'warning');
  }

  if (isProjectionPage()) {
    const projStage = document.getElementById('projection-stage');
    const projTimer = document.getElementById('proj-timer-display');
    const projBar = document.getElementById('proj-timer-bar');
    const projAlert = document.getElementById('proj-alert-label');
    if (projStage && projTimer && projBar && projAlert) {
      const isUrgent = !isOvertime && rem <= 10;
      const isProjWarn = !isOvertime && !isUrgent && rem <= 30;

      projTimer.textContent = formatMMSS(rem);
      projBar.style.width = `${pct}%`;

      projStage.classList.toggle('is-warning', isProjWarn);
      projStage.classList.toggle('is-urgent', isUrgent);
      projStage.classList.toggle('is-overtime', isOvertime);

      if (isOvertime) {
        projAlert.textContent = 'Tempo esgotado';
        if (appState.projSoundEnabled && appState.overtimeBeepedForId !== appState.ativo.id) {
          appState.overtimeBeepedForId = appState.ativo.id;
          const prev = appState.soundEnabled;
          appState.soundEnabled = true;
          playTone('overtime');
          appState.soundEnabled = prev;
        }
      } else if (isUrgent) {
        projAlert.textContent = 'Últimos 10 segundos';
        if (appState.projSoundEnabled && appState.projUrgentBeepedForId !== appState.ativo.id) {
          appState.projUrgentBeepedForId = appState.ativo.id;
          const prev = appState.soundEnabled;
          appState.soundEnabled = true;
          playTone('new');
          appState.soundEnabled = prev;
        }
      } else if (isProjWarn) {
        projAlert.textContent = 'Menos de 30 segundos';
      } else {
        projAlert.textContent = '';
      }
    }
  }
}

// ============================================================================
// ECRÃ DE PROJEÇÃO (projecao.html)
// ============================================================================

function initProjectionPage() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  document.getElementById('proj-theme-btn')?.addEventListener('click', () => {
    const next = meta.content === 'light' ? 'dark' : 'light';
    meta.content = next;
    try { localStorage.setItem('kt_proj_scheme', next); } catch (_) {}
  });

  const soundBtn = document.getElementById('proj-sound-btn');
  const syncProjSound = () => {
    if (!soundBtn) return;
    soundBtn.setAttribute('aria-pressed', String(appState.projSoundEnabled));
    soundBtn.innerHTML = `${appState.projSoundEnabled ? ICONS.bell : ICONS.bellOff}<span>${appState.projSoundEnabled ? 'Som: On' : 'Som'}</span>`;
  };
  soundBtn?.addEventListener('click', () => {
    appState.projSoundEnabled = !appState.projSoundEnabled;
    syncProjSound();
    if (appState.projSoundEnabled) {
      const prev = appState.soundEnabled;
      appState.soundEnabled = true;
      playTone('new');
      appState.soundEnabled = prev;
    }
  });
  syncProjSound();

  const fsBtn = document.getElementById('proj-fullscreen-btn');
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };
  fsBtn?.addEventListener('click', toggleFullscreen);
  document.addEventListener('keydown', e => {
    if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && !e.altKey) {
      toggleFullscreen();
    }
  });

  const controlsEl = document.getElementById('proj-controls');
  let hideTimer = null;
  let hoveringControls = false;
  controlsEl?.addEventListener('mouseenter', () => { hoveringControls = true; });
  controlsEl?.addEventListener('mouseleave', () => { hoveringControls = false; scheduleHide(); });

  const scheduleHide = () => {
    clearTimeout(hideTimer);
    document.body.classList.remove('controls-hidden');
    hideTimer = setTimeout(() => {
      if (!hoveringControls) document.body.classList.add('controls-hidden');
    }, 3000);
  };
  ['pointermove', 'keydown', 'touchstart'].forEach(evt => {
    document.addEventListener(evt, scheduleHide, { passive: true });
  });
  scheduleHide();

  const requestWakeLock = () => {
    if ('wakeLock' in navigator) {
      navigator.wakeLock.request('screen').catch(() => {});
    }
  };
  requestWakeLock();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') requestWakeLock();
  });

  const shareUrl = getParticipantShareUrl();
  const displayUrl = shareUrl.replace(/^https?:\/\//, '').replace(/\/index\.html$/, '');
  const urlEl = document.getElementById('proj-idle-url');
  if (urlEl) urlEl.textContent = displayUrl;

  loadQrLibrary().then(qrFactory => {
    const qr = qrFactory(0, 'M');
    qr.addData(shareUrl);
    qr.make();
    const svg = qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
    const idleBox = document.getElementById('proj-idle-qr');
    const sideBox = document.getElementById('proj-side-qr');
    if (idleBox) idleBox.innerHTML = svg;
    if (sideBox) sideBox.innerHTML = svg;
  }).catch(() => {});

  subscribeFirebaseDebate();
  startTimerTick(250);
}

function renderProjectionView() {
  const layout = document.getElementById('projecao-interface');
  const stage = document.getElementById('projection-stage');
  const activeView = document.getElementById('proj-active-view');
  const idleView = document.getElementById('proj-idle-view');
  const feedbackView = document.getElementById('proj-feedback-view');
  const sideQrCard = document.getElementById('proj-side-qr-card');

  // Tema em tempo real (Firebase tem prioridade; fallback para ?tema= no URL)
  const urlTema = new URLSearchParams(window.location.search).get('tema')?.trim().slice(0, 120) || '';
  const activeTema = appState.tema || urlTema;
  const idleTopic = document.getElementById('proj-idle-topic');
  const activeTopic = document.getElementById('proj-active-topic');
  if (idleTopic) { idleTopic.textContent = activeTema; idleTopic.hidden = !activeTema; }
  if (activeTopic) { activeTopic.textContent = activeTema; activeTopic.hidden = !activeTema; }
  document.title = activeTema ? `${activeTema} — Kriol Think Projeção` : 'Kriol Think — Ecrã de Projeção';

  // Modo Encerramento / QR de Feedback em Ecrã Cheio
  const isFeedbackMode = Boolean(appState.encerramento?.ativo && appState.encerramento?.url);
  if (layout) layout.classList.toggle('is-feedback-mode', isFeedbackMode);

  if (isFeedbackMode && feedbackView) {
    stage.classList.remove('is-warning', 'is-urgent', 'is-overtime');
    activeView.hidden = true;
    idleView.hidden = true;
    feedbackView.hidden = false;

    const fbTopic = document.getElementById('proj-feedback-topic');
    if (fbTopic) { fbTopic.textContent = activeTema; fbTopic.hidden = !activeTema; }
    document.getElementById('proj-feedback-title').textContent =
      appState.encerramento.titulo || 'Obrigado por participar! Deixe o seu feedback';
    document.getElementById('proj-feedback-url').textContent =
      appState.encerramento.url.replace(/^https?:\/\//i, '');

    if (appState.lastRenderedFeedbackQrUrl !== appState.encerramento.url) {
      appState.lastRenderedFeedbackQrUrl = appState.encerramento.url;
      loadQrLibrary().then(qrFactory => {
        const qr = qrFactory(0, 'M');
        qr.addData(appState.encerramento.url);
        qr.make();
        const box = document.getElementById('proj-feedback-qr');
        if (box) box.innerHTML = qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
      }).catch(() => {});
    }
    return;
  }

  if (feedbackView) feedbackView.hidden = true;

  if (appState.ativo) {
    const a = appState.ativo;
    activeView.hidden = false;
    idleView.hidden = true;
    if (sideQrCard) sideQrCard.hidden = false;

    const typeBadge = document.getElementById('proj-type-badge');
    const isRep = a.tipo === 'replica';
    typeBadge.className = `badge ${isRep ? 'badge-replica' : 'badge-intervencao'} proj-badge-lg`;
    typeBadge.innerHTML = `${isRep ? ICONS.reply : ICONS.mic} ${isRep ? 'Réplica' : 'Intervenção'}`;

    const pausedBadge = document.getElementById('proj-paused-badge');
    if (pausedBadge) pausedBadge.hidden = !a.pausado;

    document.getElementById('proj-speaker-name').textContent = a.nome;
    const refEl = document.getElementById('proj-speaker-ref');
    if (a.referencia) {
      refEl.hidden = false;
      refEl.innerHTML = `Em resposta a <strong>${escapeHtml(a.referencia)}</strong>`;
    } else {
      refEl.hidden = true;
      refEl.textContent = '';
    }
  } else {
    stage.classList.remove('is-warning', 'is-urgent', 'is-overtime');
    activeView.hidden = true;
    idleView.hidden = false;
    if (sideQrCard) sideQrCard.hidden = true;

    const pill = document.getElementById('proj-inscricoes-pill');
    if (pill) {
      pill.classList.toggle('is-closed', !appState.inscricoesAbertas);
      pill.innerHTML = appState.inscricoesAbertas
        ? `${ICONS.dotOpen}<span>Inscrições abertas</span>`
        : `${ICONS.pause}<span>Inscrições temporariamente encerradas</span>`;
    }
  }

  const MAX_VISIBLE = 5;
  const intervencoes = appState.pedidos.filter(p => p.tipo === 'intervencao').sort((a, b) => a.timestamp - b.timestamp);
  const replicas = appState.pedidos.filter(p => p.tipo === 'replica').sort((a, b) => a.timestamp - b.timestamp);

  const renderSideList = (listId, countId, items, isRep) => {
    const listEl = document.getElementById(listId);
    const countEl = document.getElementById(countId);
    if (countEl) countEl.textContent = String(items.length);
    if (!listEl) return;

    if (items.length === 0) {
      listEl.innerHTML = `<li class="proj-queue-empty">Sem ${isRep ? 'réplicas' : 'intervenções'} em espera</li>`;
      return;
    }

    const visible = items.slice(0, MAX_VISIBLE);
    const remaining = items.length - visible.length;
    listEl.innerHTML = visible.map((p, idx) => `
      <li class="proj-queue-item ${idx === 0 ? (isRep ? 'is-first-replica' : 'is-first') : ''}">
        <span class="queue-rank">${idx + 1}</span>
        <span style="min-width:0; flex:1; overflow:hidden; text-overflow:ellipsis;">
          ${escapeHtml(p.nome)}
          ${p.referencia ? `<span class="proj-queue-ref">→ ${escapeHtml(p.referencia)}</span>` : ''}
        </span>
      </li>
    `).join('') + (remaining > 0 ? `<li class="proj-queue-more">+${remaining} em espera</li>` : '');
  };

  renderSideList('proj-rep-list', 'proj-rep-count', replicas, true);
  renderSideList('proj-int-list', 'proj-int-count', intervencoes, false);
}

// ============================================================================
// INICIALIZAÇÃO
// ============================================================================

document.addEventListener('DOMContentLoaded', () => {
  if (isProjectionPage()) {
    initProjectionPage();
    return;
  }

  initThemeToggle();
  initDialogLightDismissFallback();

  if (isModeratorPage()) {
    initModeratorPage();
  } else if (document.getElementById('participante-interface')) {
    initParticipantPage();
  }
});
