// Meus dados: exportar e restaurar backup do trabalho de estudo (metas, revisões, playlists, anotações…).
// As partidas são ligadas pela assinatura da demo, que não muda de PC nem de pasta. Itens de partidas que ainda
// não estão neste PC ficam "aguardando demo" e voltam sozinhos quando a mesma partida é importada.
(function () {
  const FORMATO = 'analisador-cs2-backup', VF = 1;
  const PEND = 'cs-dados-pendentes';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const api = (u, corpo) => fetch(u, corpo === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).then((r) => r.json());
  const ler = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };

  // ---------- o que entra no backup ----------
  // tipo: lista (registros), conj (lista de textos), mapa (chave → valor), mapa2 (mapa de mapas), valor (um só valor)
  const CATS = [
    ['Metas e foco', [['cs-metas', 'Metas', 'lista'], ['cs-meta-v1', 'Meta de treino do Diagnóstico', 'valor'], ['cs-meta-lance-v1', 'Meta por tipo de lance', 'valor', ['base']],
      ['cs-rp16-obj', 'Objetivos no replay', 'lista'], ['cs-foco', 'Foco da semana', 'valor']]],
    ['Revisões', [['cs-revisoes', 'Revisões (respostas e confiança)', 'lista'], ['cs-revisoes-v1', 'Revisões do Debrief', 'mapa'], ['cs-decisoes-v1', 'Decisões revisadas', 'mapa'],
      ['cs-estudados', 'Lances já estudados', 'conj']]],
    ['Anotações e acertos', [['cs-lances-v1', 'Lances salvos e anotações', 'lista'], ['cs-biblioteca-v1', 'Biblioteca (favoritos, tags e notas)', 'mapa'], ['cs-acertos', 'Acertos', 'lista'],
      ['cs-escuta-salvos-v1', 'Sons salvos para repetir', 'lista']]],
    ['Playlists e recortes', [['cs-playlists-v1', 'Playlists (com a ordem dos lances)', 'lista'], ['cs-recortes', 'Recortes do Comparar', 'lista'], ['cs-pares-ab', 'Comparações A/B salvas', 'lista']]],
    ['Nomes e correções', [['cs_apelidos_v1', 'Nomes das posições', 'mapa2'], ['cs-jog-fix', 'Correções de tags de tática', 'mapa'], ['cs-gran-nomes-v1', 'Nomes de granadas', 'mapa'],
      ['cs-gran-grupo-v1', 'Agrupamento de granadas', 'mapa'], ['cs-granadas-salvas-v1', 'Granadas salvas para treinar', 'conj'], ['cs-rp16-int', 'Intenção das granadas', 'mapa']]],
    ['Pranchetas e execuções', [['cs-prancheta-lance-v1', 'Pranchetas de lances', 'lista'], ['cs2-prancheta-v1', 'Prancheta livre', 'valor'], ['cs-ex-estado-v1', 'Treino de execuções (respostas e notas)', 'valor'],
      ['cs-livro-v1', 'Livro de jogadas', 'valor'], ['cs-ex-time-v1', 'Time das execuções', 'valor']]],
    ['Treinos e quizzes', [['cs-exercicio-saber-v1', 'Exercício "o que você sabia"', 'lista'], ['cs-quiz', 'Quiz do Diagnóstico', 'mapa'], ['cs-quiz-eco', 'Quiz de economia', 'valor'], ['cs-plano-*', 'Planos de treino', 'valor']]],
    ['Vídeos sincronizados', [['cs-gravacoes-v1', 'Sincronia de vídeos (o arquivo de vídeo fica neste PC)', 'kmapa']]],
  ];
  const DEF = new Map(); for (const [g, xs] of CATS) for (const [k, r, t, campos] of xs) DEF.set(k, { k, r, t, g, campos: new Set(['k', 'partida', 'desde', ...(campos || [])]) });
  const defDe = (chave) => DEF.get(chave) || (chave.startsWith('cs-plano-') ? DEF.get('cs-plano-*') : null);
  const FORA = ['Preferências de tela (aba aberta, filtros, painéis recolhidos)', 'Configuração deste PC: pastas das demos, Steam ID e chave da FACEIT', 'Demos e análises (ficam nas pastas; o programa analisa de novo)'];
  const SECRETO = /faceit|senha|token|api[-_]?key|chave[-_]?api|password|segredo/i;
  const chavesLocais = () => { const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (defDe(k)) out.push(k); } return out.sort(); };

  // ---------- texto estável e comparação ----------
  const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v));
  const TXT = ['nota', 'texto', 'obs', 'porque', 'call', 'notas'];
  // o valor daqui já contém o do backup? (igual, ou só difere em texto que já foi juntado)
  const cobre = (a, b) => {
    if (canon(a) === canon(b)) return true;
    if (typeof a === 'string' && typeof b === 'string') return a.includes(b);
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const ks = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of ks) { if (canon(a[k]) === canon(b[k])) continue; if (TXT.includes(k) && typeof a[k] === 'string' && typeof b[k] === 'string' && a[k].includes(b[k])) continue; if (k === 'em' || k === 'at') continue; return false; }
    return true;
  };
  const junta = (a, b) => { // manter os dois textos no mesmo registro
    if (typeof a === 'string' && typeof b === 'string') return a.includes(b) ? a : `${a}\n— do backup: ${b}`;
    const o = { ...a }; let mudou = false;
    for (const k of TXT) if (typeof a[k] === 'string' && typeof b[k] === 'string' && a[k] !== b[k] && !a[k].includes(b[k])) { o[k] = a[k] ? `${a[k]}\n— do backup: ${b[k]}` : b[k]; mudou = true; }
    return mudou ? o : null;
  };
  const semCopia = (y) => (y && typeof y === 'object' && typeof y.id === 'string' && y.id.endsWith('~b') ? { ...y, id: y.id.slice(0, -2), nome: typeof y.nome === 'string' ? y.nome.replace(/ \(do backup\)$/, '') : y.nome } : y);
  const idDe = (x) => {
    if (!x || typeof x !== 'object') return 'v:' + canon(x);
    if (x.id != null) return 'id:' + canon(x.id);
    if (x.ch != null) return 'ch:' + canon(x.ch);
    if (typeof x.k === 'string') return 'k:' + x.k;
    const t = x.em ?? x.quando ?? x.criada ?? x.criado;
    if (t != null) return 't:' + canon(t) + '|' + canon(x.partida ?? x.k ?? x.nome ?? '');
    if (x.nome != null) return 'n:' + canon(x.nome);
    return 'v:' + canon(x);
  };

  // ---------- partidas: número local ↔ assinatura ----------
  const TOK = '@p:';
  let MAPA = null; // { k: {sig, mapa, data, placar, partida_id} }
  const carregaMapa = () => fetch('/api/assinaturas').then((r) => r.json()).then((o) => { MAPA = o.mapa || {}; return MAPA; });
  const k2sig = () => { const o = {}; for (const [k, d] of Object.entries(MAPA || {})) o[k] = d.sig; return o; };
  const sig2k = () => { const o = {}; for (const [k, d] of Object.entries(MAPA || {})) { o[d.sig] = +k; if (d.partida_id) o['id:' + d.partida_id] = +k; } return o; };
  const RX_L = /^([LM])(\d+)\.([\s\S]*)$/, RX_F = /^(meu|pro)\|(\d+)\|([\s\S]*)$/, RX_KR = /^(\d+)\|(\d+)((?:\|[\s\S]*)?)$/;
  const RX_TL = /^([LM])@p:([^.]+)\.([\s\S]*)$/, RX_TF = /^(meu|pro)\|@p:([^|]+)\|([\s\S]*)$/, RX_TKR = /^@p:([^|]+)\|(\d+)((?:\|[\s\S]*)?)$/;

  // número da partida → @p:assinatura (para gravar no backup)
  function paraTok(v, def, K, refs) {
    const s = (x) => { const sig = K[x]; if (sig) { refs.add(sig); return sig; } return null; };
    const str = (t) => {
      let m = RX_L.exec(t); if (m && s(m[2])) return `${m[1]}${TOK}${K[m[2]]}.${m[3]}`;
      m = RX_F.exec(t); if (m && s(m[2])) return `${m[1]}|${TOK}${K[m[2]]}|${m[3]}`;
      m = RX_KR.exec(t); if (m && s(m[1])) return `${TOK}${K[m[1]]}|${m[2]}${m[3]}`;
      return t;
    };
    const walk = (x, nivel) => {
      if (typeof x === 'string') return str(x);
      if (Array.isArray(x)) return x.map((y) => walk(y, nivel + 1));
      if (!x || typeof x !== 'object') return x;
      const o = {};
      for (const [k, y] of Object.entries(x)) {
        if (SECRETO.test(k)) continue;
        let nk = str(k); if (def.t === 'kmapa' && nivel === 0 && s(k)) nk = TOK + K[k];
        o[nk] = def.campos.has(k) && (typeof y === 'number' || (typeof y === 'string' && /^\d+$/.test(y))) && s(String(y)) ? TOK + K[String(y)] : walk(y, nivel + 1);
      }
      return o;
    };
    return walk(v, 0);
  }
  // @p:assinatura → número da partida neste PC (falta = continua com o marcador)
  function deTok(v, S, faltam) {
    const k = (sig) => { if (S[sig] != null) return S[sig]; const id = (DESC[sig] || {}).partida_id; if (id && S['id:' + id] != null) return S['id:' + id]; faltam.add(sig); return null; };
    const str = (t) => {
      if (typeof t !== 'string' || !t.includes(TOK)) return t;
      if (t.startsWith(TOK) && !t.includes('|')) { const n = k(t.slice(TOK.length)); return n == null ? t : n; }
      let m = RX_TL.exec(t); if (m) { const n = k(m[2]); return n == null ? t : `${m[1]}${n}.${m[3]}`; }
      m = RX_TF.exec(t); if (m) { const n = k(m[2]); return n == null ? t : `${m[1]}|${n}|${m[3]}`; }
      m = RX_TKR.exec(t); if (m) { const n = k(m[1]); return n == null ? t : `${n}|${m[2]}${m[3]}`; }
      return t;
    };
    const walk = (x) => {
      if (typeof x === 'string') return str(x);
      if (Array.isArray(x)) return x.map(walk);
      if (!x || typeof x !== 'object') return x;
      const o = {}; for (const [kk, y] of Object.entries(x)) { const nk = str(kk); o[typeof nk === 'number' ? String(nk) : nk] = walk(y); } return o;
    };
    return walk(v);
  }
  const temTok = (v) => JSON.stringify(v).includes(TOK);
  let DESC = {}; // assinatura → {mapa, data, placar} das partidas citadas no backup

  // ---------- exportar ----------
  function montaBackup() {
    const K = k2sig(); const refs = new Set(); const cats = {}; const cont = {};
    const P = ler(PEND, { itens: [], partidas: {} });
    for (const ch of chavesLocais()) {
      const def = defDe(ch); let v = ler(ch, null); if (v == null) continue;
      v = paraTok(v, def, K, refs);
      for (const it of P.itens || []) if (it.chave === ch) { // itens aguardando demo também vão no backup
        if (def.t === 'lista' || def.t === 'conj') { if (Array.isArray(v)) v.push(it.valor); } else if (it.sub != null && v && typeof v === 'object') v[it.sub] = it.valor;
        for (const sig of String(JSON.stringify(it.valor)).match(/@p:[^"|.]+/g) || []) refs.add(sig.slice(3));
      }
      cats[ch] = v; cont[ch] = Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 1;
    }
    for (const it of P.itens || []) if (!(it.chave in cats)) { const def = defDe(it.chave); if (!def) continue; if (def.t === 'lista' || def.t === 'conj') { cats[it.chave] = [it.valor]; cont[it.chave] = 1; } }
    const partidas = {};
    for (const d of Object.values(MAPA || {})) if (refs.has(d.sig)) partidas[d.sig] = { mapa: d.mapa, data: d.data, ano: d.ano, placar: d.placar, partida_id: d.partida_id, pro: d.pro };
    for (const [sig, d] of Object.entries(P.partidas || {})) if (refs.has(sig) && !partidas[sig]) partidas[sig] = d;
    const versao = (window.CS_VERSAO || (document.querySelector('.ai-rod span') || {}).textContent || '').match(/\d+\.\d+\.\d+/);
    return { formato: FORMATO, versao_formato: VF, criado_em: new Date().toISOString(), versao_app: versao ? versao[0] : '', categorias_incluidas: Object.keys(cats).map((k) => defDe(k).r),
      contagem: cont, partidas, nao_incluido: FORA, categorias: cats };
  }
  // backup completo: dados de estudo (navegador) + bloco do IGL (Playbook, versões, lixeira, vínculos, configurações, Academy)
  const montaCompleto = () => { const b = montaBackup(); return api('/api/igl/backup').then((g) => { if (g && !g.erro) b.igl = g; return b; }).catch(() => b); };
  const nomeArq = (pre) => { const d = new Date(); const z = (n) => String(n).padStart(2, '0'); return `${pre}-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.json`; };
  function grava(pre, b, abrir) {
    const texto = JSON.stringify(b, null, 1);
    return api('/api/backup/salvar', { nome: nomeArq(pre), texto, abrir }).catch(() => null).then((r) => {
      if (r && r.arquivo) return r;
      if (r && r.erro) throw new Error(r.erro);
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], { type: 'application/json' })); a.download = nomeArq(pre); document.body.append(a); a.click(); a.remove(); // sem o programa (navegador): baixa o arquivo
      return { arquivo: a.download + ' (pasta Downloads)' };
    });
  }

  // ---------- validar e planejar a restauração ----------
  function valida(o) {
    if (!o || typeof o !== 'object' || o.formato !== FORMATO) throw new Error('Este arquivo não é um backup do Analisador CS2.');
    if (typeof o.versao_formato !== 'number' || o.versao_formato > VF) throw new Error('Este backup foi feito por uma versão mais nova do programa. Atualize o programa e tente de novo.');
    if (!o.categorias || typeof o.categorias !== 'object' || Array.isArray(o.categorias)) throw new Error('O backup não tem a lista de categorias.');
    const ign = [];
    for (const [ch, v] of Object.entries(o.categorias)) {
      const def = defDe(ch);
      if (!def || SECRETO.test(ch)) { ign.push(ch); continue; }
      const t = def.t;
      if ((t === 'lista' || t === 'conj') && !Array.isArray(v)) throw new Error(`"${def.r}" está num formato inesperado (esperava uma lista).`);
      if (t === 'conj' && v.some((x) => typeof x !== 'string')) throw new Error(`"${def.r}" tem itens inválidos.`);
      if ((t === 'mapa' || t === 'mapa2' || t === 'kmapa') && (!v || typeof v !== 'object' || Array.isArray(v))) throw new Error(`"${def.r}" está num formato inesperado (esperava um cadastro).`);
      if (t === 'mapa2' && Object.values(v).some((m) => !m || typeof m !== 'object' || Array.isArray(m) || Object.values(m).some((x) => typeof x !== 'string'))) throw new Error(`"${def.r}" tem nomes inválidos.`);
      if (t === 'lista' && ch === 'cs-playlists-v1' && v.some((p) => !p || typeof p !== 'object' || !Array.isArray(p.itens))) throw new Error('Uma playlist do backup está sem a lista de lances.');
    }
    return ign;
  }

  // ação: 'manter' (daqui) | 'usar' (do backup) | 'ambos'
  function planeja(o) {
    const S = sig2k(); DESC = o.partidas || {};
    const plano = { cats: [], pend: [], ign: valida(o) };
    for (const [ch, bruto] of Object.entries(o.categorias)) {
      const def = defDe(ch); if (!def || plano.ign.includes(ch)) continue;
      const c = { ch, def, novos: [], dup: 0, conf: [], aguard: 0 };
      const local = ler(ch, null);
      const res = (v) => { const f = new Set(); const r = deTok(v, S, f); return { v: r, f }; };
      if (def.t === 'lista') {
        const L = Array.isArray(local) ? local : [];
        const porId = new Map(L.map((x) => [idDe(x), x]));
        for (const x0 of bruto) {
          const { v: x, f } = res(x0);
          if (f.size && ch !== 'cs-playlists-v1') { // playlist fica com o lance marcado "aguardando demo"; o resto espera fora
            if (!(ler(PEND, { itens: [] }).itens || []).some((p) => p.chave === ch && canon(p.valor) === canon(x))) plano.pend.push({ chave: ch, valor: x, sigs: [...f] });
            c.aguard++; continue;
          }
          if (ch === 'cs-playlists-v1') c.aguard += (x.itens || []).filter((it) => typeof it.k === 'string').length;
          const l = porId.get(idDe(x));
          if (L.some((y) => cobre(y, x) || cobre(semCopia(y), x))) c.dup++;
          else if (!l) c.novos.push(x);
          else c.conf.push({ id: idDe(x), aqui: l, backup: x, acao: 'manter', ambos: true });
        }
      } else if (def.t === 'conj') {
        const L = new Set(Array.isArray(local) ? local : []);
        for (const x0 of bruto) { const { v: x, f } = res(x0); if (f.size) { plano.pend.push({ chave: ch, valor: x, sigs: [...f] }); c.aguard++; } else if (L.has(x)) c.dup++; else c.novos.push(x); }
      } else if (def.t === 'mapa' || def.t === 'kmapa' || def.t === 'mapa2') {
        const M = local && typeof local === 'object' && !Array.isArray(local) ? local : {};
        const pares = def.t === 'mapa2' ? Object.entries(bruto).flatMap(([a, m]) => Object.entries(m).map(([b, v]) => [a + '\u0001' + b, v])) : Object.entries(bruto);
        const daqui = (k) => { if (def.t !== 'mapa2') return M[k]; const [a, b] = k.split('\u0001'); return (M[a] || {})[b]; };
        for (const [k0, v0] of pares) {
          const { v: kk, f: f1 } = res(k0); const { v, f } = res(v0); const k = String(kk);
          if (f.size || f1.size) { plano.pend.push({ chave: ch, sub: String(k0), valor: v, sigs: [...f, ...f1] }); c.aguard++; continue; }
          const l = daqui(k);
          if (l === undefined) c.novos.push([k, v]);
          else if (cobre(l, v)) c.dup++;
          else c.conf.push({ id: k, aqui: l, backup: v, acao: 'manter', ambos: !!junta(l, v) });
        }
      } else {
        const { v, f } = res(bruto);
        if (f.size) { plano.pend.push({ chave: ch, valor: v, sigs: [...f], unico: true }); c.aguard++; }
        else if (local == null) c.novos.push(v);
        else if (cobre(local, v)) c.dup++;
        else c.conf.push({ id: ch, aqui: local, backup: v, acao: 'manter', ambos: false });
      }
      plano.cats.push(c);
    }
    return plano;
  }

  // novo valor de cada chave, calculado inteiro antes de gravar qualquer coisa
  function aplicaEmMemoria(plano) {
    const out = new Map();
    for (const c of plano.cats) {
      const { ch, def } = c; let v = ler(ch, null);
      if (def.t === 'lista') {
        v = Array.isArray(v) ? v.slice() : [];
        for (const x of c.novos) v.push(x);
        for (const k of c.conf) {
          const i = v.findIndex((y) => idDe(y) === k.id); if (i < 0) continue;
          if (k.acao === 'usar') v[i] = k.backup;
          else if (k.acao === 'ambos') { const j = junta(v[i], k.backup); if (j) v[i] = j; else { const cp = { ...k.backup }; if (cp.id != null) cp.id = `${cp.id}~b`; if (cp.nome) cp.nome += ' (do backup)'; v.splice(i + 1, 0, cp); } }
        }
      } else if (def.t === 'conj') { v = Array.isArray(v) ? v.slice() : []; for (const x of c.novos) v.push(x); }
      else if (def.t === 'mapa' || def.t === 'kmapa') {
        v = v && typeof v === 'object' && !Array.isArray(v) ? { ...v } : {};
        for (const [k, x] of c.novos) v[k] = x;
        for (const k of c.conf) if (k.acao === 'usar') v[k.id] = k.backup; else if (k.acao === 'ambos') v[k.id] = junta(v[k.id], k.backup) || v[k.id];
      } else if (def.t === 'mapa2') {
        v = JSON.parse(JSON.stringify(v && typeof v === 'object' ? v : {}));
        const põe = (k, x) => { const [a, b] = k.split('\u0001'); (v[a] = v[a] || {})[b] = x; };
        for (const [k, x] of c.novos) põe(k, x);
        for (const k of c.conf) if (k.acao === 'usar') põe(k.id, k.backup);
      } else { if (c.novos.length) v = c.novos[0]; for (const k of c.conf) if (k.acao === 'usar') v = k.backup; }
      if (c.novos.length || c.conf.some((k) => k.acao !== 'manter')) out.set(ch, JSON.stringify(v));
    }
    if (plano.pend.length) {
      const P = ler(PEND, { v: 1, itens: [], partidas: {} });
      for (const p of plano.pend) if (!P.itens.some((q) => q.chave === p.chave && q.sub === p.sub && canon(q.valor) === canon(p.valor))) P.itens.push(p);
      for (const p of plano.pend) for (const s of p.sigs) if (DESC[s]) P.partidas[s] = DESC[s];
      out.set(PEND, JSON.stringify(P));
    }
    for (const c of plano.cats) if (c.ch === 'cs-playlists-v1' && c.aguard) { const P = out.has(PEND) ? JSON.parse(out.get(PEND)) : ler(PEND, { v: 1, itens: [], partidas: {} }); Object.assign(P.partidas, DESC); out.set(PEND, JSON.stringify(P)); }
    return out;
  }
  // grava tudo ou nada: se uma gravação falhar, volta o que estava antes
  function gravaTudo(novos) {
    const antes = new Map();
    for (const k of novos.keys()) antes.set(k, localStorage.getItem(k));
    try { for (const [k, v] of novos) localStorage.setItem(k, v); if (window.__csFalhaNoMeio) throw new Error('falha simulada'); return true; }
    catch (e) { for (const [k, v] of antes) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (x) { /* */ } } throw new Error('Não foi possível gravar (' + (e.message || e) + '). Nada foi alterado.'); }
  }

  // ---------- religar itens quando a demo chega ----------
  function religa() {
    if (!MAPA) return Promise.resolve(0);
    const P = ler(PEND, null); const S = sig2k();
    const PL = ler('cs-playlists-v1', []); let n = 0, mudouPL = false;
    DESC = (P && P.partidas) || {};
    for (const p of PL) for (const it of p.itens || []) if (typeof it.k === 'string' && it.k.startsWith(TOK)) { const f = new Set(); const v = deTok(it.k, S, f); if (!f.size) { it.k = v; n++; mudouPL = true; } }
    const novos = new Map(); if (mudouPL) novos.set('cs-playlists-v1', JSON.stringify(PL));
    if (P && P.itens && P.itens.length) {
      const fica = []; const porCh = new Map();
      for (const it of P.itens) {
        const f = new Set(); const v = deTok(it.valor, S, f); const sub = it.sub != null ? deTok(it.sub, S, f) : null;
        if (f.size) { fica.push(it); continue; }
        if (!porCh.has(it.chave)) porCh.set(it.chave, []); porCh.get(it.chave).push({ ...it, valor: v, sub: sub == null ? null : String(sub) }); n++;
      }
      for (const [ch, its] of porCh) {
        const def = defDe(ch); if (!def) continue; let v = novos.has(ch) ? JSON.parse(novos.get(ch)) : ler(ch, null);
        if (def.t === 'lista' || def.t === 'conj') { v = Array.isArray(v) ? v : []; for (const it of its) if (!v.some((y) => cobre(y, it.valor))) v.push(it.valor); }
        else if (def.t === 'mapa2') { v = v || {}; for (const it of its) { const [a, b] = it.sub.split('\u0001'); if (!(v[a] || {})[b]) (v[a] = v[a] || {})[b] = it.valor; } }
        else if (it0(its).sub != null) { v = v && typeof v === 'object' ? v : {}; for (const it of its) if (v[it.sub] === undefined) v[it.sub] = it.valor; }
        else if (v == null) v = its[0].valor;
        novos.set(ch, JSON.stringify(v));
      }
      if (fica.length !== P.itens.length) novos.set(PEND, JSON.stringify({ ...P, itens: fica }));
    }
    if (!novos.size) return Promise.resolve(0);
    try { gravaTudo(novos); } catch (e) { return Promise.resolve(0); }
    if (n) { aviso(`${n} ${n === 1 ? 'item foi religado' : 'itens foram religados'} à partida que acabou de chegar.`); try { window.csRedesenhaVisiveis && window.csRedesenhaVisiveis(); } catch (e) { /* */ } }
    return Promise.resolve(n);
  }
  const it0 = (a) => a[0] || {};
  const aguardando = () => {
    const P = ler(PEND, { itens: [], partidas: {} }); const por = new Map();
    const conta = (sig) => por.set(sig, (por.get(sig) || 0) + 1);
    for (const it of P.itens || []) for (const s of it.sigs || []) conta(s);
    for (const p of ler('cs-playlists-v1', [])) for (const it of p.itens || []) if (typeof it.k === 'string' && it.k.startsWith(TOK)) conta(it.k.slice(TOK.length));
    return [...por].map(([sig, n]) => ({ sig, n, d: (P.partidas || {})[sig] || {} }));
  };
  window.csPartidaAguardando = (k) => { if (typeof k !== 'string' || !k.startsWith(TOK)) return null; const d = (ler(PEND, { partidas: {} }).partidas || {})[k.slice(TOK.length)] || {}; return d.mapa ? `${d.mapa}${d.placar ? ' ' + d.placar : ''}${d.data ? ' (' + d.data + ')' : ''}` : 'partida do backup'; };

  // ---------- tela ----------
  function aviso(t) { const a = el('div', 'md-aviso', t); a.setAttribute('role', 'status'); document.body.append(a); setTimeout(() => a.remove(), 6000); }
  const UI = { plano: null, msg: '', obj: null, nome: '' };
  const contaTxt = (c) => { const p = []; if (c.novos.length) p.push(`${c.novos.length} novo${c.novos.length > 1 ? 's' : ''}`); if (c.dup) p.push(`${c.dup} já existe${c.dup > 1 ? 'm' : ''}`); if (c.conf.length) p.push(`${c.conf.length} diferente${c.conf.length > 1 ? 's' : ''}`); if (c.aguard) p.push(`${c.aguard} aguardando demo`); return p.join(' · ') || 'nada'; };
  const resumo = (v) => { if (v == null) return '—'; if (typeof v === 'string') return v.length > 90 ? v.slice(0, 90) + '…' : v; if (Array.isArray(v)) return `${v.length} itens`; const t = v.nome || v.nota || v.texto || v.rot || v.alvo; const n = v.itens ? ` · ${v.itens.length} lances: ${v.itens.map((i) => i.rot || `R${i.r}`).join(' → ').slice(0, 160)}` : ''; return (t != null ? String(t).slice(0, 80) : Object.keys(v).slice(0, 4).join(', ')) + n; };

  function abre(texto, nome) {
    UI.msg = ''; UI.plano = null; UI.nome = nome;
    let o; try { o = JSON.parse(texto); } catch (e) { UI.msg = 'Arquivo ilegível: não é um JSON válido. Nada foi alterado.'; dash.draw('app-meus-dados'); return; }
    carregaMapa().catch(() => (MAPA = MAPA || {})).then(() => { try { UI.obj = o; UI.plano = planeja(o); } catch (e) { UI.msg = (e.message || String(e)) + ' Nada foi alterado.'; } })
      .then(() => (UI.plano && o.igl ? api('/api/igl/backup/plano', { igl: o.igl }).then((r) => { if (r.erro) { UI.plano = null; UI.msg = 'O bloco do IGL deste backup é inválido: ' + r.erro + '. Nada foi alterado.'; } else { UI.plano.igl = r; UI.plano.iglAcoes = {}; } }) : null))
      .catch((e) => { UI.plano = null; UI.msg = 'Não consegui conferir o bloco do IGL (' + (e.message || e) + '). Nada foi alterado.'; })
      .then(() => dash.draw('app-meus-dados'));
  }
  function restaura() {
    const novos = aplicaEmMemoria(UI.plano);
    const G = UI.plano.igl; const temIgl = G && !G.nada;
    const fim = (t) => { UI.plano = null; UI.msg = t; try { sessionStorage.setItem('cs-md-msg', t); } catch (e) { /* */ } dash.draw('app-meus-dados'); setTimeout(() => location.reload(), 1200); };
    if (!novos.size && !temIgl) { UI.plano = null; UI.msg = 'Tudo o que está no backup já existe aqui. Nada foi alterado.'; dash.draw('app-meus-dados'); return; }
    let rArq = null; let copiaIgl = null; let iglMudou = [];
    montaCompleto().then((b) => grava('antes-de-restaurar', b, false)).then((r) => {
      rArq = r;
      if (!temIgl) return null;
      return api('/api/igl/backup/restaurar', { igl: UI.obj.igl, acoes: UI.plano.iglAcoes, simular_falha: !!window.__csFalhaIgl }).then((x) => {
        if (!x.ok) throw new Error(x.erro || 'falha ao restaurar o IGL');
        copiaIgl = x.copia; iglMudou = x.mudou || [];
      });
    }).then(() => {
      try { if (novos.size) gravaTudo(novos); } catch (e) {
        if (copiaIgl) api('/api/igl/backup/desfazer', { copia: copiaIgl }).catch(() => 0);
        UI.msg = e.message; dash.draw('app-meus-dados'); return;
      }
      const n = UI.plano.cats.reduce((s, c) => s + c.novos.length + c.conf.filter((k) => k.acao !== 'manter').length, 0);
      const ag = UI.plano.cats.reduce((s, c) => s + c.aguard, 0);
      fim(`Backup restaurado: ${n} ${n === 1 ? 'item entrou' : 'itens entraram'}${ag ? `, ${ag} aguardando demo` : ''}${iglMudou.length ? `; IGL: ${iglMudou.join(', ')}` : ''}. Cópia do estado anterior: ${rArq.arquivo}. A tela vai recarregar.`);
    }).catch((e) => { UI.msg = (rArq ? 'Não foi possível restaurar: ' : 'Não consegui guardar a cópia do estado atual antes de restaurar: ') + (e.message || e) + '. Nada foi alterado.'; dash.draw('app-meus-dados'); });
  }

  dash.draw('app-meus-dados', (box) => {
    box.replaceChildren();
    try { const m = sessionStorage.getItem('cs-md-msg'); if (m) { UI.msg = UI.msg || m; sessionStorage.removeItem('cs-md-msg'); } } catch (e) { /* */ }
    box.append(el('div', 'ai-dica', 'Guarde num arquivo o que você construiu no programa: metas, revisões, foco da semana, anotações, acertos, playlists, recortes, nomes das posições, correções de táticas, o Playbook do IGL (estratégias, versões, lixeira e rounds ligados), as configurações do IGL e o histórico do Academy. Serve para trocar de PC ou reinstalar. As demos continuam nas suas pastas e a chave da FACEIT não vai no arquivo.'));
    const lin = el('div', 'md-lin');
    const ex = el('button', 'ai-b md-prim', 'Exportar backup'); ex.type = 'button';
    ex.onclick = () => { ex.disabled = true; carregaMapa().catch(() => (MAPA = MAPA || {})).then(() => montaCompleto()).then((b) => { return grava('analisador-cs2-backup', b, true).then((r) => { UI.msg = ''; UI.exportado = { r, b }; }); }).catch((e) => { UI.msg = 'Não foi possível exportar: ' + (e.message || e); }).then(() => dash.draw('app-meus-dados')); };
    const fi = el('input'); fi.type = 'file'; fi.accept = '.json,application/json'; fi.hidden = true;
    fi.onchange = () => { const f = fi.files && fi.files[0]; if (f) f.text().then((t) => abre(t, f.name)); fi.value = ''; };
    const rs = el('button', 'ai-b', 'Restaurar backup…'); rs.type = 'button'; rs.onclick = () => fi.click();
    lin.append(ex, rs, fi);
    const ls = el('button', 'ai-b', 'Backups desta pasta'); ls.type = 'button'; ls.onclick = () => api('/api/backup/lista').then((o) => { UI.lista = o; dash.draw('app-meus-dados'); }).catch(() => {});
    lin.append(ls); box.append(lin);
    if (UI.lista) {
      const l = el('div', 'md-arqs'); l.append(el('div', 'ai-dica', `Pasta: ${UI.lista.pasta}`));
      if (!UI.lista.arquivos.length) l.append(el('p', 'note', 'Nenhum backup nessa pasta ainda.'));
      for (const a of UI.lista.arquivos) { const b = el('button', 'cp-bt', `${a.nome} · ${new Date(a.em * 1000).toLocaleString('pt-BR')}`); b.type = 'button'; b.onclick = () => api('/api/backup/ler', { nome: a.nome }).then((r) => (r.texto ? abre(r.texto, r.nome) : (UI.msg = r.erro, dash.draw('app-meus-dados')))); l.append(b); }
      box.append(l);
    }
    if (UI.msg) { const m = el('p', 'md-msg', UI.msg); m.setAttribute('role', 'status'); box.append(m); }
    if (UI.exportado) {
      const { r, b } = UI.exportado; const d = el('div', 'md-cob');
      d.append(el('b', null, `Backup salvo em ${r.arquivo}`));
      const ul = el('ul'); for (const [ch, n] of Object.entries(b.contagem)) ul.append(el('li', null, `${defDe(ch).r}: ${n}`));
      if (b.igl) for (const [r0, n] of Object.entries(b.igl.contagem || {})) if (n) ul.append(el('li', null, `${r0}: ${n}`)); if (!Object.keys(b.contagem).length) ul.append(el('li', null, 'Ainda não há dados de estudo para guardar.'));
      d.append(ul, el('div', 'ai-dica', `Partidas citadas: ${Object.keys(b.partidas).length}. Não vai no arquivo: ${FORA.join('; ')}.`));
      const x = el('button', 'cp-bt', 'Fechar'); x.type = 'button'; x.onclick = () => { UI.exportado = null; dash.draw('app-meus-dados'); }; d.append(x); box.append(d);
    }
    const ag = aguardando();
    if (ag.length) {
      const d = el('div', 'md-ag'); d.append(el('b', null, '⏳ Aguardando demo'));
      for (const a of ag) d.append(el('div', null, `${a.d.mapa || 'Partida'}${a.d.placar ? ' ' + a.d.placar : ''}${a.d.data ? ' · ' + a.d.data : ''}: ${a.n} ${a.n === 1 ? 'item' : 'itens'}. Volta sozinho quando esta partida for importada, de qualquer pasta.`));
      box.append(d);
    }
    if (UI.plano) {
      const P = UI.plano; const d = el('div', 'md-plano');
      d.append(el('h3', null, `Prévia: ${UI.nome}`));
      const o = UI.obj; d.append(el('div', 'ai-dica', `Feito em ${new Date(o.criado_em).toLocaleString('pt-BR')}${o.versao_app ? ' · versão ' + o.versao_app : ''}. Nada muda até você confirmar.`));
      const tb = el('table', 'md-tab'); const hd = el('tr'); for (const t of ['Categoria', 'Novos', 'Já existem', 'Diferentes', 'Sem a demo']) hd.append(el('th', null, t)); tb.append(hd);
      for (const c of P.cats) { const tr = el('tr'); tr.append(el('td', null, c.def.r), el('td', null, String(c.novos.length)), el('td', null, String(c.dup)), el('td', null, String(c.conf.length)), el('td', null, String(c.aguard))); tb.append(tr); }
      if (P.igl) for (const c of P.igl.cats) { if (!(c.novos || c.iguais || c.diferentes.length || c.aguardando)) continue; const tr = el('tr'); tr.append(el('td', null, c.rotulo), el('td', null, String(c.novos)), el('td', null, String(c.iguais)), el('td', null, String(c.diferentes.length)), el('td', null, String(c.aguardando))); tb.append(tr); }
      else if (o.igl === undefined) d.append(el('div', 'ai-dica', 'Este backup é de uma versão anterior e não tem Playbook nem configurações do IGL; essas partes deste PC não mudam.'));
      const tw = el('div', 'md-tabw'); tw.append(tb); d.append(tw);
      const iglConf = P.igl ? P.igl.cats.flatMap((c) => c.diferentes.map((k) => ({ c, k }))) : [];
      if (iglConf.length) {
        d.append(el('h4', null, `IGL: ${iglConf.length} ${iglConf.length === 1 ? 'item diferente' : 'itens diferentes'}`), el('div', 'ai-dica', 'O padrão é manter o daqui. "Usar o do backup" numa estratégia guarda a versão deste PC no histórico dela.'));
        for (const { c, k } of iglConf) {
          const ch = `${c.cat}:${k.id}`; const ac = P.iglAcoes[ch] || 'manter';
          const w = el('div', 'md-conf'); w.append(el('div', 'md-conf-t', c.rotulo), el('div', 'md-v', 'Aqui: ' + k.aqui), el('div', 'md-v', 'No backup: ' + k.backup));
          const ops = el('div', 'md-ops');
          for (const [a, t] of [['manter', 'Manter o daqui'], ['usar', 'Usar o do backup'], ...(c.cat === 'estrategias' ? [['ambos', 'Manter os dois']] : [])]) { const b = el('button', 'cp-bt' + (ac === a ? ' on' : ''), t); b.type = 'button'; b.setAttribute('aria-pressed', String(ac === a)); b.onclick = () => { P.iglAcoes[ch] = a; dash.draw('app-meus-dados'); }; ops.append(b); }
          w.append(ops); d.append(w);
        }
      }
      if (P.ign.length) d.append(el('div', 'ai-dica', `Ignorado (não é dado de estudo deste programa): ${P.ign.join(', ')}`));
      const confs = P.cats.flatMap((c) => c.conf.map((k) => ({ c, k })));
      if (confs.length) {
        d.append(el('h4', null, `${confs.length} ${confs.length === 1 ? 'item diferente' : 'itens diferentes'} do que já existe aqui`), el('div', 'ai-dica', 'O padrão é manter o que já está neste PC.'));
        for (const { c, k } of confs) {
          const w = el('div', 'md-conf'); w.append(el('div', 'md-conf-t', `${c.def.r}: ${String(k.id).replace(/^(id|k|n|t|ch|v):/, '').replace(/"/g, '').replace('\u0001', ' → ')}`));
          w.append(el('div', 'md-v', 'Aqui: ' + resumo(k.aqui)), el('div', 'md-v', 'No backup: ' + resumo(k.backup)));
          const ops = el('div', 'md-ops');
          for (const [a, t] of [['manter', 'Manter o daqui'], ['usar', 'Usar o do backup'], ...(k.ambos ? [['ambos', 'Manter os dois']] : [])]) { const b = el('button', 'cp-bt' + (k.acao === a ? ' on' : ''), t); b.type = 'button'; b.setAttribute('aria-pressed', String(k.acao === a)); b.onclick = () => { k.acao = a; dash.draw('app-meus-dados'); }; ops.append(b); }
          w.append(ops); d.append(w);
        }
      }
      const nada = !P.cats.some((c) => c.novos.length || c.conf.length) && !P.pend.length && !(P.igl && !P.igl.nada);
      const ok = el('button', 'ai-b md-prim', nada ? 'Nada a restaurar' : 'Restaurar'); ok.type = 'button'; ok.disabled = nada; ok.onclick = restaura;
      const cc = el('button', 'ai-b', 'Cancelar'); cc.type = 'button'; cc.onclick = () => { UI.plano = null; dash.draw('app-meus-dados'); };
      const lb = el('div', 'md-lin'); lb.append(ok, cc); d.append(lb, el('div', 'ai-dica', 'Antes de restaurar, o programa guarda uma cópia do estado atual na pasta de backups.'));
      box.append(d);
    }
  });

  // ao abrir o programa (e de tempos em tempos, se houver itens esperando): religa o que chegou
  fetch('/api/estado').then((r) => r.json()).then((e) => { if (e && e.versao) window.CS_VERSAO = e.versao; }).catch(() => {});
  const tenta = () => carregaMapa().then(religa).catch(() => 0);
  const precisa = () => aguardando().length > 0;
  setTimeout(() => { if (precisa()) tenta(); }, 1500);
  setInterval(() => { if (precisa()) tenta(); }, 30000);
  window.csMeusDados = { montaBackup, montaCompleto, planeja, aplicaEmMemoria, gravaTudo, religa, carregaMapa, valida, paraTok, deTok, defDe };
})();
