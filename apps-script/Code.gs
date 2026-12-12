/**
 * Kriol Think - Gestão de Debates (Google Apps Script Backend)
 *
 * COMO PUBLICAR:
 * 1. Abra a sua Google Sheet -> Extensões -> Apps Script.
 * 2. Substitua todo o código por este ficheiro e guarde.
 * 3. (Opcional) Altere SENHA_PADRAO abaixo ou configure a Script Property "SENHA_MODERADOR".
 * 4. Clique em Implementar -> Gerir implementações -> Editar -> Nova versão -> Implementar.
 * 5. Certifique-se de que o acesso está definido como "Qualquer pessoa".
 */

const SENHA_PADRAO = 'kt2025';

const SHEET_PEDIDOS = 'Pedidos';
const SHEET_ESTADO = 'Estado';
const SHEET_HISTORICO = 'Historico';

function getSenhaModerador_() {
  const prop = PropertiesService.getScriptProperties().getProperty('SENHA_MODERADOR');
  return (prop && prop.trim()) ? prop.trim() : SENHA_PADRAO;
}

function isAutorizado_(params) {
  return String(params.senha || '') === getSenhaModerador_();
}

function getOrCreateSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (headers && headers.length) {
      sheet.appendRow(headers);
    }
  } else if (sheet.getLastRow() === 0 && headers && headers.length) {
    sheet.appendRow(headers);
  }
  return sheet;
}

function formatHoraCell_(val, ts) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'HH:mm');
  }
  if (ts) {
    return Utilities.formatDate(new Date(Number(ts)), Session.getScriptTimeZone(), 'HH:mm');
  }
  return String(val || '');
}

function readPedidos_(ss) {
  const sheet = getOrCreateSheet_(ss, SHEET_PEDIDOS, ['id', 'nome', 'tipo', 'referencia', 'timestamp', 'hora']);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];

  const pedidos = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (!row[0] && !row[1]) continue;
    const ts = Number(row[4]) || 0;
    pedidos.push({
      id: String(row[0]),
      nome: String(row[1] || ''),
      tipo: String(row[2] || 'intervencao'),
      referencia: String(row[3] || ''),
      timestamp: ts,
      hora: formatHoraCell_(row[5], ts)
    });
  }
  return pedidos;
}

function readEstadoMap_(ss) {
  const sheet = getOrCreateSheet_(ss, SHEET_ESTADO, ['chave', 'valor']);
  const values = sheet.getDataRange().getValues();
  const map = {};
  for (let i = 1; i < values.length; i++) {
    if (values[i][0]) {
      map[String(values[i][0])] = String(values[i][1] || '');
    }
  }
  return { sheet, map };
}

function writeEstadoKey_(ss, chave, valor) {
  const { sheet } = readEstadoMap_(ss);
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === chave) {
      sheet.getRange(i + 1, 2).setValue(valor);
      return;
    }
  }
  sheet.appendRow([chave, valor]);
}

function readHistorico_(ss) {
  const sheet = getOrCreateSheet_(ss, SHEET_HISTORICO, ['id', 'nome', 'tipo', 'referencia', 'timestamp', 'hora']);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];

  const historico = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (!row[1]) continue;
    historico.push({
      id: String(row[0] || ''),
      nome: String(row[1] || ''),
      tipo: String(row[2] || 'intervencao'),
      referencia: String(row[3] || ''),
      timestamp: Number(row[4]) || 0,
      hora: String(row[5] || '')
    });
  }
  return historico;
}

function buildState_(ss) {
  const pedidos = readPedidos_(ss);
  const { map } = readEstadoMap_(ss);
  const historico = readHistorico_(ss);

  let ativo = null;
  if (map.ativo) {
    try {
      ativo = JSON.parse(map.ativo);
    } catch (_) {
      ativo = null;
    }
  }

  const inscricoesAbertas = map.inscricoesAbertas !== 'false';

  return {
    ok: true,
    status: 'OK',
    pedidos,
    ativo,
    inscricoesAbertas,
    historico,
    serverTime: Date.now()
  };
}

function deletePedidoById_(ss, id) {
  const sheet = getOrCreateSheet_(ss, SHEET_PEDIDOS, ['id', 'nome', 'tipo', 'referencia', 'timestamp', 'hora']);
  const values = sheet.getDataRange().getValues();
  let removed = null;
  for (let i = values.length - 1; i >= 1; i--) {
    if (String(values[i][0]) === String(id)) {
      removed = {
        id: String(values[i][0]),
        nome: String(values[i][1] || ''),
        tipo: String(values[i][2] || 'intervencao'),
        referencia: String(values[i][3] || ''),
        timestamp: Number(values[i][4]) || 0,
        hora: String(values[i][5] || '')
      };
      sheet.deleteRow(i + 1);
      break;
    }
  }
  return removed;
}

function respond_(payload, callback) {
  const json = JSON.stringify(payload);
  // Sanitiza callback JSONP para prevenir injeção
  const safeCb = callback && /^[a-zA-Z0-9_$.]{1,80}$/.test(callback) ? callback : '';
  if (safeCb) {
    return ContentService
      .createTextOutput(`${safeCb}(${json});`)
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService
    .createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const params = (e && e.parameter) ? e.parameter : {};
  const action = String(params.action || 'getState');
  const callback = String(params.callback || '');
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  try {
    if (action === 'getState' || action === 'getPedidos') {
      return respond_(buildState_(ss), callback);
    }

    if (action === 'verifyAuth') {
      return respond_({
        ok: isAutorizado_(params),
        status: isAutorizado_(params) ? 'OK' : 'Erro: Senha incorreta'
      }, callback);
    }

    // Operações de escrita usam Lock para evitar conflitos simultâneos
    const lock = LockService.getScriptLock();
    lock.waitLock(8000);
    try {
      if (action === 'addPedido') {
        const { map } = readEstadoMap_(ss);
        if (map.inscricoesAbertas === 'false') {
          return respond_({ ok: false, status: 'Erro: As inscrições estão temporariamente encerradas pelo moderador.' }, callback);
        }

        const nome = String(params.nome || '').trim().slice(0, 80);
        const tipo = params.tipo === 'replica' ? 'replica' : 'intervencao';
        const referencia = tipo === 'replica' ? String(params.referencia || '').trim().slice(0, 100) : '';
        if (!nome) {
          return respond_({ ok: false, status: 'Erro: Nome obrigatório.' }, callback);
        }
        if (tipo === 'replica' && !referencia) {
          return respond_({ ok: false, status: 'Erro: Referência obrigatória para réplica.' }, callback);
        }

        const now = Date.now();
        const existentes = readPedidos_(ss);
        const duplicado = existentes.some(p =>
          p.nome.toLowerCase() === nome.toLowerCase() &&
          p.tipo === tipo &&
          Math.abs(now - p.timestamp) < 5000
        );
        if (duplicado) {
          return respond_(buildState_(ss), callback);
        }

        const id = String(params.id || now);
        const hora = String(params.hora || Utilities.formatDate(new Date(now), Session.getScriptTimeZone(), 'HH:mm:ss'));
        const sheet = getOrCreateSheet_(ss, SHEET_PEDIDOS, ['id', 'nome', 'tipo', 'referencia', 'timestamp', 'hora']);
        sheet.appendRow([id, nome, tipo, referencia, now, hora]);
        return respond_(buildState_(ss), callback);
      }

      if (action === 'deletePedido') {
        deletePedidoById_(ss, params.id);
        return respond_(buildState_(ss), callback);
      }

      // Ações exclusivas do moderador
      if (!isAutorizado_(params)) {
        return respond_({ ok: false, status: 'Erro: Não autorizado.' }, callback);
      }

      if (action === 'ativarPedido') {
        const removed = deletePedidoById_(ss, params.id);
        const nome = removed ? removed.nome : String(params.nome || '').trim();
        if (!nome) {
          return respond_({ ok: false, status: 'Erro: Pedido não encontrado.' }, callback);
        }
        const tipo = removed ? removed.tipo : (params.tipo === 'replica' ? 'replica' : 'intervencao');
        const referencia = removed ? removed.referencia : String(params.referencia || '');
        const duracaoSegundos = Math.max(15, Math.min(3600, Number(params.duracaoSegundos) || (tipo === 'replica' ? 60 : 180)));
        const now = Date.now();
        const hora = Utilities.formatDate(new Date(now), Session.getScriptTimeZone(), 'HH:mm:ss');

        const ativo = {
          id: String(params.id || now),
          nome,
          tipo,
          referencia,
          inicioFala: now,
          duracaoSegundos,
          restanteSegundos: duracaoSegundos,
          pausado: false
        };
        writeEstadoKey_(ss, 'ativo', JSON.stringify(ativo));

        const histSheet = getOrCreateSheet_(ss, SHEET_HISTORICO, ['id', 'nome', 'tipo', 'referencia', 'timestamp', 'hora']);
        histSheet.appendRow([ativo.id, nome, tipo, referencia, now, hora]);

        return respond_(buildState_(ss), callback);
      }

      if (action === 'atualizarTimer') {
        const { map } = readEstadoMap_(ss);
        if (map.ativo) {
          const ativo = JSON.parse(map.ativo);
          if (params.pausado !== undefined) ativo.pausado = String(params.pausado) === 'true';
          if (params.restanteSegundos !== undefined) ativo.restanteSegundos = Math.max(0, Number(params.restanteSegundos) || 0);
          if (params.duracaoSegundos !== undefined) ativo.duracaoSegundos = Math.max(15, Number(params.duracaoSegundos) || ativo.duracaoSegundos);
          ativo.inicioFala = Date.now();
          writeEstadoKey_(ss, 'ativo', JSON.stringify(ativo));
        }
        return respond_(buildState_(ss), callback);
      }

      if (action === 'encerrarFala') {
        writeEstadoKey_(ss, 'ativo', '');
        return respond_(buildState_(ss), callback);
      }

      if (action === 'limparFila') {
        const sheet = getOrCreateSheet_(ss, SHEET_PEDIDOS, ['id', 'nome', 'tipo', 'referencia', 'timestamp', 'hora']);
        if (sheet.getLastRow() > 1) {
          sheet.deleteRows(2, sheet.getLastRow() - 1);
        }
        return respond_(buildState_(ss), callback);
      }

      if (action === 'toggleInscricoes') {
        const abertas = String(params.abertas) === 'true' ? 'true' : 'false';
        writeEstadoKey_(ss, 'inscricoesAbertas', abertas);
        return respond_(buildState_(ss), callback);
      }

      if (action === 'limparHistorico') {
        const sheet = getOrCreateSheet_(ss, SHEET_HISTORICO, ['id', 'nome', 'tipo', 'referencia', 'timestamp', 'hora']);
        if (sheet.getLastRow() > 1) {
          sheet.deleteRows(2, sheet.getLastRow() - 1);
        }
        return respond_(buildState_(ss), callback);
      }

      return respond_({ ok: false, status: `Erro: Ação desconhecida (${action})` }, callback);
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return respond_({ ok: false, status: `Erro: ${err.message}` }, callback);
  }
}
