'use strict';
/* Miniband — jogo HTML5, celular primeiro. Arte da v11, marcador B, offset MP3 25.1 ms.
   Níveis: Fácil (tempos fortes, uma conga), Médio, Difícil (mapa completo). */
const M = window.MANIFESTO, IN = window.INDICADOR, R = window.ROTEIROS;
const ATRASO_MP3 = 25.1;
const LS_CALIB = 'miniband.calibMs';
const LS_REC = 'miniband.recordes';
const LS_TUT = 'miniband.tutorialVisto';
const GRACA_MS = 100;
const TUT_NOTAS = 8;
const MAO = 'sprites/mao-tutorial.png';

const NIVEIS = {
  facil:   { id: 'facil',   nome: 'Fácil',   ant: 4.0, janela: { perfeito: 90, bom: 200, errou: 240 } },
  medio:   { id: 'medio',   nome: 'Médio',   ant: 3.0, janela: { perfeito: 70, bom: 150, errou: 180 } },
  dificil: { id: 'dificil', nome: 'Difícil', ant: 2.5, janela: { perfeito: 55, bom: 110, errou: 140 } }
};
const ORDEM_NIVEL = ['facil', 'medio', 'dificil'];

const cv = document.getElementById('c'), cx = cv.getContext('2d');
cx.imageSmoothingEnabled = false;

/* ---------- layout 9:16 ---------- */
const app = document.getElementById('app');
function layout(){
  document.body.style.height = window.innerHeight + 'px';
}
addEventListener('resize', layout); layout();

/* ---------- persistência ---------- */
let CALIB = parseInt(localStorage.getItem(LS_CALIB) || '0', 10) || 0;
function recordes(){ try{ return JSON.parse(localStorage.getItem(LS_REC) || '{}'); }catch(e){ return {}; } }
function recNivel(faixa, nivel){
  const r = recordes()[faixa];
  if (!r) return null;
  if (r.facil || r.medio || r.dificil) return r[nivel] || null;
  /* recorde antigo (só existia o mapa cheio) */
  if (nivel === 'dificil' && typeof r.score === 'number') return r;
  return null;
}
function salvarRecorde(faixa, nivel, d){
  const all = recordes();
  let slot = all[faixa] || {};
  if (slot && typeof slot.score === 'number' && !slot.facil && !slot.medio && !slot.dificil)
    slot = { dificil: slot };
  const old = slot[nivel];
  if (!old){
    slot[nivel] = d; all[faixa] = slot;
    localStorage.setItem(LS_REC, JSON.stringify(all));
    return true;
  }
  const melhorScore = d.score > old.score;
  const maisEstrelas = (d.stars || 0) > (old.stars || 0);
  if (melhorScore || maisEstrelas){
    slot[nivel] = melhorScore ? Object.assign({}, d, { stars: Math.max(d.stars || 0, old.stars || 0) })
                              : Object.assign({}, old, { stars: d.stars });
    all[faixa] = slot;
    localStorage.setItem(LS_REC, JSON.stringify(all));
  }
  return melhorScore;
}
function tutorialVisto(){ return localStorage.getItem(LS_TUT) === '1'; }
function marcarTutorialVisto(){ localStorage.setItem(LS_TUT, '1'); }
function desbloqueado(faixa, nivel){
  if (nivel === 'facil') return true;
  if (nivel === 'medio') return (recNivel(faixa, 'facil') || {}).stars >= 2;
  if (nivel === 'dificil') return (recNivel(faixa, 'medio') || {}).stars >= 2;
  return false;
}

/* ---------- mapas por nível, gerados a partir do beat map original ---------- */
function tempoNota(n, mspt){ return (n.tempo != null) ? n.tempo : n.t_ms / mspt; }
function notasDoNivel(rot, nivel){
  const all = rot.indicador.notas, mspt = rot.ms_por_tempo;
  const nbeats = Math.round(rot.duracao_laco_ms / mspt);
  if (nivel === 'dificil') return all.map(n => Object.assign({}, n));
  if (nivel === 'facil'){
    const used = new Set(), out = [];
    for (let tb = 0; tb < nbeats; tb += 2){
      let best = null;
      all.forEach((n, i) => {
        if (used.has(i)) return;
        const d = Math.abs(tempoNota(n, mspt) - tb);
        if (d <= 0.2 && (!best || d < best.d)) best = { d, i, n };
      });
      if (best){ used.add(best.i); out.push(Object.assign({}, best.n, { lado: 'esq' })); }
    }
    return out;
  }
  /* Médio: cerca de 8 notas a cada 8 tempos, lados originais */
  const used = new Set(), out = [];
  for (let w = 0; w < nbeats; w += 8){
    const inWin = n => { const t = tempoNota(n, mspt); return t >= w - 0.05 && t < w + 8 - 0.05; };
    const countWin = () => out.filter(inWin).length;
    for (let sl = 0; sl < 8; sl++){
      const tb = w + sl;
      let best = null;
      all.forEach((n, i) => {
        if (used.has(i)) return;
        const d = Math.abs(tempoNota(n, mspt) - tb);
        if (d <= 0.22 && (!best || d < best.d)) best = { d, i, n };
      });
      if (best && countWin() < 8){ used.add(best.i); out.push(Object.assign({}, best.n)); }
    }
    const cands = [];
    all.forEach((n, i) => {
      if (used.has(i) || !inWin(n)) return;
      const t = tempoNota(n, mspt);
      cands.push({ d: Math.abs(t - Math.round(t * 2) / 2), t, i, n });
    });
    cands.sort((a, b) => a.d - b.d || a.t - b.t);
    for (const c of cands){
      if (countWin() >= 8) break;
      if (out.some(x => Math.abs(tempoNota(x, mspt) - c.t) < 0.35)) continue;
      used.add(c.i); out.push(Object.assign({}, c.n));
    }
  }
  return out.sort((a, b) => a.t_ms - b.t_ms);
}
function infoMapas(rot){
  const durMin = rot.duracao_laco_ms / 60000, beats = rot.duracao_laco_ms / rot.ms_por_tempo;
  const o = {};
  for (const nv of ORDEM_NIVEL){
    const n = notasDoNivel(rot, nv);
    o[nv] = { n: n.length, npm: +(n.length / durMin).toFixed(1), per8: +(n.length / (beats / 8)).toFixed(2) };
  }
  return o;
}

/* ---------- imagens ---------- */
const IMG = {};
function carregarImagens(onProg){
  const srcs = new Set([M.fundo, IN.atlas, MAO]);
  for (const s of Object.values(M.sprites)){
    if (s.tipo === 'publico') Object.values(s.folhas).forEach(p => srcs.add(p));
    else srcs.add(s.folha);
  }
  const lista = [...srcs];
  let ok = 0;
  return Promise.all(lista.map(src => new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => { IMG[src] = i; ok++; onProg && onProg(ok / lista.length); res(i); };
    i.onerror = () => rej(new Error('falha ao carregar ' + src));
    i.src = src;
  })));
}

/* ---------- áudio ---------- */
let AC = null, HIT = { esq: null, dir: null };
let A = { base: null, tri: null }, triOn = false, rot = null, faixaIdx = 0, nivelAtual = 'facil';

async function desbloquearAudio(){
  try{
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') await AC.resume();
    const b = AC.createBuffer(1, 1, 22050), s = AC.createBufferSource();
    s.buffer = b; s.connect(AC.destination); s.start();
  }catch(e){}
  if (AC && !HIT.esq){
    try{
      const dec = async url => AC.decodeAudioData(await (await fetch(url)).arrayBuffer());
      HIT.esq = await dec('audio/hit-grave.mp3');
      HIT.dir = await dec('audio/hit-agudo.mp3');
    }catch(e){}
  }
}
function somToque(lado){
  if (AC && HIT[lado]){
    try{
      const s = AC.createBufferSource(), g = AC.createGain();
      s.buffer = HIT[lado]; g.gain.value = 0.95;
      s.connect(g).connect(AC.destination); s.start();
      return;
    }catch(e){}
  }
  try{
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
    o.type = 'sine'; o.frequency.setValueAtTime(lado === 'esq' ? 190 : 260, t);
    o.frequency.exponentialRampToValueAtTime(lado === 'esq' ? 120 : 170, t + 0.12);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + 0.2);
  }catch(e){}
}
function carregarFaixa(i){
  pararAudio();
  rot = R[i]; faixaIdx = i;
  A.base = new Audio(rot.audio.base); A.tri = new Audio(rot.audio.triangulo);
  A.base.preload = A.tri.preload = 'auto';
  A.base.loop = A.tri.loop = false;
  A.base.playsInline = A.tri.playsInline = true;
  A.tri.muted = !triOn;
}
function pararAudio(){
  for (const k of ['base', 'tri']){
    if (A[k]){ try{ A[k].pause(); A[k].src = ''; }catch(e){} A[k] = null; }
  }
}
function jan(){ return (jogo && jogo.janela) || NIVEIS[nivelAtual].janela || NIVEIS.dificil.janela; }
function tocarFaixa(){
  A.base.currentTime = 0; A.tri.currentTime = 0; A.tri.muted = !triOn;
  A.base.onended = () => {
    if (tela === 'jogo' && jogo && !jogo.acabou){
      perdidas(rot.duracao_laco_ms + jan().bom + 1);
      if (!jogo.acabou) terminar();
    }
  };
  return Promise.all([A.base.play(), A.tri.play()]).catch(() => {});
}
function pausarFaixa(){ if (A.base) A.base.pause(); if (A.tri) A.tri.pause(); }
function retomarFaixa(){ if (A.base) A.base.play(); if (A.tri) A.tri.play().catch(() => {}); }
function sincronizaStems(){
  if (!A.base || !A.tri) return;
  if (Math.abs(A.tri.currentTime - A.base.currentTime) > 0.04) A.tri.currentTime = A.base.currentTime;
}
function tempoMs(){
  if (!A.base) return 0;
  return A.base.currentTime * 1000 - ATRASO_MP3 - CALIB;
}

/* ---------- estado do jogo ---------- */
let tela = 'carrega', pausado = false, jogo = null;
const toqueFlash = { esq: -1e9, dir: -1e9 };
let voltaDoCalib = 'menu';

function novoJogo(opts){
  opts = opts || {};
  const nv = NIVEIS[nivelAtual] || NIVEIS.facil;
  const lista = notasDoNivel(rot, nivelAtual);
  const notas = { esq: [], dir: [] };
  lista.forEach(n => notas[n.lado].push(n.t_ms));
  const tut = !!opts.tutorial;
  jogo = {
    nivel: nivelAtual, janela: nv.janela, ant: nv.ant, lista,
    notas, prox: { esq: 0, dir: 0 }, fb: { esq: null, dir: null },
    combo: 0, comboMax: 0, score: 0, energia: 100,
    cont: { perfeito: 0, bom: 0, errou: 0 },
    total: Math.max(0, lista.length - (tut ? TUT_NOTAS : 0)),
    tutorialRestantes: tut ? Math.min(TUT_NOTAS, lista.length) : 0,
    ultimoToque: { esq: -1e9, dir: -1e9 },
    dica: tut ? 'Pratique — as 8 primeiras não valem ponto' : '',
    dicaAte: tut ? 1e15 : -1,
    acabou: false, falhou: false
  };
  triOn = false; if (A.tri) A.tri.muted = true;
}
function T(lado, g){
  const b = jogo.notas[lado];
  if (!b.length) return 1e15;
  if (g >= b.length) return 1e15;
  return b[g];
}
function julgados(){
  if (!jogo) return 0;
  return jogo.cont.perfeito + jogo.cont.bom + jogo.cont.errou;
}
function precisao(){
  const j = julgados();
  if (!j) return 0;
  return (jogo.cont.perfeito + 0.5 * jogo.cont.bom) / j * 100;
}
function estrelasDe(j){
  if (!j || j.falhou) return 0;
  const n = j.cont.perfeito + j.cont.bom + j.cont.errou;
  if (!n) return 0;
  const p = (j.cont.perfeito + 0.5 * j.cont.bom) / n * 100;
  return p >= 90 ? 3 : p >= 70 ? 2 : p >= 40 ? 1 : 0;
}
function julga(lado, nome, tAbs, opts){
  const vazio = !!(opts && opts.vazio);
  if (jogo.tutorialRestantes > 0){
    if (vazio) return;
    if (nome !== 'errou') jogo.fb[lado] = ['perfeito', tAbs];
    else jogo.fb[lado] = null;
    jogo.tutorialRestantes--;
    if (jogo.tutorialRestantes === 0){
      marcarTutorialVisto();
      jogo.dica = 'Agora vale ponto!';
      jogo.dicaAte = tAbs + 2200;
    }
    return;
  }
  jogo.fb[lado] = [nome, tAbs];
  jogo.cont[nome]++;
  if (nome === 'errou'){
    jogo.combo = 0;
    jogo.energia = Math.max(0, jogo.energia - 5);
  } else {
    jogo.combo++;
    jogo.comboMax = Math.max(jogo.comboMax, jogo.combo);
    if (nome === 'perfeito'){ jogo.score += 300 + jogo.combo * 10; jogo.energia = Math.min(100, jogo.energia + 1); }
    else { jogo.score += 100 + jogo.combo * 5; }
  }
  if (jogo.energia <= 0){ jogo.falhou = true; terminar(); }
}
function perdidas(tAbs){
  const J = jan();
  for (const lado of ['esq', 'dir']){
    while (T(lado, jogo.prox[lado]) + J.bom < tAbs){
      julga(lado, 'errou', T(lado, jogo.prox[lado]) + J.bom);
      if (jogo.acabou) return;
      jogo.prox[lado]++;
    }
  }
}
function toque(lado, tAbs){
  if (!jogo || jogo.acabou) return;
  if (tAbs - (jogo.ultimoToque[lado] || -1e9) < GRACA_MS) return;
  perdidas(tAbs);
  const g = jogo.prox[lado], alvo = T(lado, g);
  const e = tAbs - alvo;
  const J = jan();
  if (Math.abs(e) <= J.bom){
    jogo.ultimoToque[lado] = tAbs;
    julga(lado, Math.abs(e) <= J.perfeito ? 'perfeito' : 'bom', tAbs);
    if (!jogo.acabou) jogo.prox[lado]++;
    try{ if (navigator.vibrate && Math.abs(e) <= J.perfeito) navigator.vibrate(8); }catch(ex){}
    return;
  }
  /* toque sem nota na janela de Bom: Errou e zera o combo; não consome a próxima */
  jogo.ultimoToque[lado] = tAbs;
  julga(lado, 'errou', tAbs, { vazio: true });
}
function bate(lado){
  toqueFlash[lado] = performance.now();
  somToque(lado);
  if (tela === 'jogo' && !pausado && A.base) toque(lado, tempoMs());
}

/* ---------- telas ---------- */
const $ = id => document.getElementById(id);
function mostrar(nome){
  tela = nome;
  $('carrega').classList.toggle('vis', nome === 'carrega');
  $('tela-inicio').classList.toggle('vis', nome === 'inicio');
  $('tela-menu').classList.toggle('vis', nome === 'menu');
  $('tela-calib').classList.toggle('vis', nome === 'calib');
  $('tela-pause').classList.toggle('vis', nome === 'pause');
  $('tela-fim').classList.toggle('vis', nome === 'fim');
  $('hud').classList.toggle('vis', nome === 'jogo' || nome === 'pause');
}

function estrelasTxt(n){ n = n || 0; return '★'.repeat(n) + '☆'.repeat(3 - n); }
function montarMenu(){
  const box = $('lista-faixas');
  box.innerHTML = '';
  R.forEach((r, i) => {
    const el = document.createElement('div');
    el.className = 'carta';
    const niveis = ORDEM_NIVEL.map(nv => {
      const rec = recNivel(r.faixa, nv);
      const ok = desbloqueado(r.faixa, nv);
      const est = rec && !rec.falhou ? (rec.stars || 0) : 0;
      const pts = rec && ok ? rec.score.toLocaleString('pt-BR') : (ok ? '—' : '');
      const hint = nv === 'medio' ? 'Conquiste 2 estrelas no Fácil para liberar o Médio' :
                   nv === 'dificil' ? 'Conquiste 2 estrelas no Médio para liberar o Difícil' : '';
      return `<button class="${ok ? '' : 'bloqueado'}" data-i="${i}" data-nv="${nv}" ${ok ? '' : 'disabled'} title="${ok ? NIVEIS[nv].nome : hint}">
        <b>${NIVEIS[nv].nome}</b>
        <span class="estrelas">${ok ? estrelasTxt(est) : '🔒'}</span>
        <span class="nv-pts">${ok ? pts : ''}</span>
      </button>`;
    }).join('');
    el.innerHTML = `<div class="carta-topo"><h3>${r.titulo}</h3><div class="meta">${r.ritmo} · ${r.bpm} bpm · ${r.compasso}</div></div>
      <div class="niveis">${niveis}</div>`;
    el.querySelectorAll('button[data-nv]').forEach(btn => {
      btn.onclick = ev => {
        ev.stopPropagation();
        if (btn.disabled) return;
        const autoTut = btn.dataset.nv === 'facil' && !tutorialVisto();
        comecarJogo(+btn.dataset.i, btn.dataset.nv, { tutorial: autoTut });
      };
    });
    box.appendChild(el);
  });
}

async function comecarJogo(i, nivel, opts){
  opts = opts || {};
  if (nivel && !NIVEIS[nivel]) nivel = 'facil';
  if (nivel && !desbloqueado(R[i].faixa, nivel) && !opts.forcar){
    montarMenu(); mostrar('menu'); return;
  }
  nivelAtual = nivel || nivelAtual || 'facil';
  carregarFaixa(i);
  const tut = opts.tutorial === true || (opts.tutorial !== false && nivelAtual === 'facil' && !tutorialVisto());
  novoJogo({ tutorial: tut });
  pausado = false;
  mostrar('jogo');
  atualizaHud();
  await tocarFaixa();
}

function iniciarTutorial(){
  /* tutorial sempre no Fácil da primeira faixa, mesmo se já visto */
  comecarJogo(0, 'facil', { tutorial: true });
}

function pausar(){
  if (tela !== 'jogo' || jogo && jogo.acabou) return;
  pausado = true; pausarFaixa(); mostrar('pause');
}
function continuar(){
  if (tela !== 'pause') return;
  pausado = false; mostrar('jogo'); retomarFaixa();
}
function desistir(){
  pausado = false; pararAudio(); jogo = null; montarMenu(); mostrar('menu');
}

function terminar(){
  if (!jogo || jogo.acabou) return;
  jogo.acabou = true;
  pausado = true; pausarFaixa();
  if (jogo.tutorialRestantes === 0) marcarTutorialVisto();
  const stars = estrelasDe(jogo);
  const dados = {
    score: jogo.score, acc: +precisao().toFixed(1), stars,
    perfeito: jogo.cont.perfeito, bom: jogo.cont.bom, errou: jogo.cont.errou,
    comboMax: jogo.comboMax, falhou: !!jogo.falhou, quando: Date.now()
  };
  const novo = !jogo.falhou && salvarRecorde(rot.faixa, jogo.nivel, dados);
  const nvNome = (NIVEIS[jogo.nivel] || {}).nome || '';
  $('fim-titulo').textContent = jogo.falhou ? 'A galera esfriou' : (rot.titulo + (nvNome ? ' · ' + nvNome : ''));
  $('estrelas-fim').textContent = estrelasTxt(stars);
  $('pontos-fim').textContent = jogo.score.toLocaleString('pt-BR');
  let extra = jogo.falhou ? 'A energia chegou a zero.' : (novo ? 'Novo recorde!' : '');
  if (!jogo.falhou && stars >= 2 && jogo.nivel === 'facil')
    extra = (extra ? extra + ' ' : '') + 'Médio liberado!';
  else if (!jogo.falhou && stars >= 2 && jogo.nivel === 'medio')
    extra = (extra ? extra + ' ' : '') + 'Difícil liberado!';
  $('fim-novo').textContent = extra;
  $('n-perfeito').textContent = jogo.cont.perfeito;
  $('n-bom').textContent = jogo.cont.bom;
  $('n-errou').textContent = jogo.cont.errou;
  $('n-prec').textContent = precisao().toFixed(1).replace('.', ',') + '%';
  $('n-combo').textContent = jogo.comboMax;
  mostrar('fim');
}

function atualizaHud(){
  if (!jogo) return;
  $('placar').textContent = jogo.score.toLocaleString('pt-BR');
  $('energia-preen').style.width = jogo.energia + '%';
  $('hud-combo').textContent = jogo.combo >= 2 ? 'combo ' + jogo.combo : '';
  const dica = $('hud-dica');
  if (dica){
    const t = A.base ? tempoMs() : 0;
    dica.textContent = (jogo.dica && t < jogo.dicaAte) ? jogo.dica : '';
  }
}

/* ---------- palco ---------- */
function secao(beat){
  const bar = Math.min(32, Math.max(1, Math.floor(beat / 4) + 1));
  const sc = rot ? rot.secoes.find(s => bar >= s.de && bar <= s.ate) : null;
  return [sc, bar];
}
function estadoPublico(script){
  if (!jogo) return script || 'aquece';
  if (script === 'palmas') return 'palmas';
  if (jogo.energia < 30) return 'aquece';
  if (jogo.combo >= 16 && jogo.energia >= 70) return (script === 'maos') ? 'maos' : 'pulo';
  if (jogo.combo >= 8 && script === 'aquece') return 'groove';
  return script || 'groove';
}

function blit(rgbaNome, sx, sy, sw, sh, dx, dy, dw, dh){
  const im = IMG[rgbaNome]; if (!im) return;
  cx.drawImage(im, sx, sy, sw, sh, dx, dy, dw || sw, dh || sh);
}

function desenhaPalco(tMs, bpmFalso){
  const mpb = rot ? rot.ms_por_tempo : 666.6667;
  const t = tMs, beat = t / mpb;
  const [sc, bar] = rot ? secao(beat) : [null, 1];
  const f = Math.floor((((beat % 2) + 2) % 2) * 8) % 16;
  const est = sc ? sc.estados : { cantora:'parada', cantor:'parada', guitarrista:'parada', baixista:'parada', tecladista:'parada', baterista:'parada', publico:'aquece' };

  cx.drawImage(IMG[M.fundo], 0, 0);
  for (const k of M.ordem_desenho){
    const s = M.sprites[k];
    if (s.tipo === 'publico'){
      const st = estadoPublico(est.publico);
      const im = IMG[s.folhas[st]] || IMG[s.folhas.aquece];
      const r = Math.floor(f / s.colunas), c = f % s.colunas;
      if (im) cx.drawImage(im, c * s.w, r * s.h, s.w, s.h, s.x, s.y, s.w, s.h);
    } else if (s.tipo === 'laco'){
      const row = s.estados[est[k]] ?? 0;
      cx.drawImage(IMG[s.folha], f * s.w, row * s.h, s.w, s.h, s.x, s.y, s.w, s.h);
    } else if (s.tipo === 'escala'){
      const ph = ((beat % 1) + 1) % 1;
      let forca = (Math.floor(beat) % 4 === 0) ? 1 : 0.5;
      if (sc && sc.nome === 'break-percussao') forca *= 0.5;
      const esc = 1 + 0.04 * forca * Math.exp(-5 * ph);
      const q = Math.max(0, Math.min(4, Math.round((esc - 1) / 0.01)));
      cx.drawImage(IMG[s.folha], q * s.w, 0, s.w, s.h, s.x, s.y, s.w, s.h);
    } else if (k === 'conga-esq' || k === 'conga-dir'){
      const lado = k.slice(-3);
      const dtt = performance.now() - toqueFlash[lado];
      const q = dtt < 70 ? 1 : dtt < 150 ? 2 : 0;
      cx.drawImage(IMG[s.folha], q * s.w, 0, s.w, s.h, s.x, s.y, s.w, s.h);
    } else if (k === 'triangulo'){
      let q = 0;
      if (triOn && rot){
        const ev = ultimo(rot.triangulo.toques, t);
        if (ev){ const dt = t - ev.t_ms; q = dt < 60 ? (ev.tipo === 'forte' ? 1 : 2) : dt < 130 ? 3 : 0; }
      }
      cx.drawImage(IMG[s.folha], q * s.w, 0, s.w, s.h, s.x, s.y, s.w, s.h);
    }
  }
}

function ultimo(lista, t){
  let lo = 0, hi = lista.length - 1, r = -1;
  while (lo <= hi){ const m = (lo + hi) >> 1; if (lista[m].t_ms <= t){ r = m; lo = m + 1; } else hi = m - 1; }
  return r >= 0 ? lista[r] : null;
}

/* ---------- marcador B (anel que fecha, com recorte para não colidir) ---------- */
function spr(nome, x, y, a){
  const s = IN.sprites[nome]; if (!s) return;
  if (a !== undefined) cx.globalAlpha = Math.max(0, Math.min(1, a));
  cx.drawImage(IMG[IN.atlas], s.x, s.y, s.w, s.h, Math.round(x), Math.round(y), s.w, s.h);
  cx.globalAlpha = 1;
}
function centro(nome, x, y, a){ const s = IN.sprites[nome]; if (s) spr(nome, x - s.w / 2, y - s.h / 2, a); }
function centroClip(nome, x, y, xmin, xmax, a){
  const s = IN.sprites[nome]; if (!s) return;
  const dx = Math.round(x - s.w / 2), dy = Math.round(y - s.h / 2);
  const dx0 = Math.max(dx, xmin), dx1 = Math.min(dx + s.w, xmax + 1);
  if (dx1 <= dx0) return;
  if (a !== undefined) cx.globalAlpha = Math.max(0, Math.min(1, a));
  cx.drawImage(IMG[IN.atlas], s.x + (dx0 - dx), s.y, dx1 - dx0, s.h, dx0, dy, dx1 - dx0, s.h);
  cx.globalAlpha = 1;
}
function corDe(db){ return db > 1 ? 'vermelho' : (db > 1 / 3 ? 'amarelo' : 'verde'); }
function antTempos(){ return (jogo && jogo.ant) || (IN.antecedencia_tempos || 2); }

function desenhaIndicador(tAbs){
  if (!jogo || !rot) return;
  const antT = antTempos();
  const ant = antT * rot.ms_por_tempo, mpb = rot.ms_por_tempo;
  const AB = IN.anel || { passos: 11, hits: 2, clip: { esq: { xmin: 0, xmax: 337 }, dir: { xmin: 346, xmax: 719 } } };
  const J = jan();
  for (const lado of ['esq', 'dir']){
    const g0 = IN.geo[lado], X = g0.cx, Y = g0.cy, fut = [];
    for (let g = jogo.prox[lado]; T(lado, g) <= tAbs + ant; g++) if (T(lado, g) - tAbs > -J.bom) fut.push(T(lado, g));
    const fb = jogo.fb[lado], acerto = fb && fb[0] !== 'errou' && tAbs - fb[1] < 160;
    centro(acerto ? `alvo-${lado}-acerto` : `alvo-${lado}`, X, Y, acerto ? 1 : 0.55);
    const vis = fut.slice(0, AB.hits || 2), cl = AB.clip[lado];
    for (let i = vis.length - 1; i >= 0; i--){
      const db = Math.max(0, (vis[i] - tAbs) / mpb), k = Math.round(Math.min(1, db / antT) * (AB.passos || 11));
      centroClip(`anel-${lado}-${corDe(db)}-${k}` + (i === 0 ? '' : '-fino'), X, Y, cl.xmin, cl.xmax);
    }
    if (fb){
      const dt = tAbs - fb[1];
      if (dt >= 0 && dt < 450){
        const s = IN.sprites['txt-' + fb[0]], sub = -Math.min(1, dt / 160) * 10, a = dt < 300 ? 1 : (450 - dt) / 150;
        if (s){ const yy = Y - 62 + sub - s.h / 2, xx = lado === 'esq' ? X + 26 - s.w : X - 26; spr('txt-' + fb[0], xx, yy, a); }
      }
    }
  }
  if (jogo.combo >= 2){
    const d = String(jogo.combo), c = IN.sprites['txt-combo'];
    let tot = c.w + 9; for (const ch of d) tot += IN.sprites['dig-' + ch].w;
    let x = 342 - tot / 2; spr('txt-combo', x, 1250 - c.h / 2); x += c.w + 9;
    for (const ch of d){ const s = IN.sprites['dig-' + ch]; spr('dig-' + ch, x, 1250 - s.h / 2); x += s.w; }
  }
  desenhaTutorial(tAbs);
}

function desenhaTutorial(tAbs){
  if (!jogo || jogo.tutorialRestantes <= 0) return;
  let next = null, lado = null;
  for (const L of ['esq', 'dir']){
    const t = T(L, jogo.prox[L]);
    if (t < 1e14 && (next == null || t < next)){ next = t; lado = L; }
  }
  if (next == null || !lado) return;
  const db = (next - tAbs) / rot.ms_por_tempo;
  if (db > antTempos() + 0.15) return;
  const g = IN.geo[lado];
  const bounce = Math.round(Math.sin((tAbs + 800) / 110) * 6);
  const img = IMG[MAO];
  if (img){
    const x = Math.round(g.cx - img.width / 2);
    const y = Math.round(g.cy - img.height - 10 + bounce);
    cx.imageSmoothingEnabled = false;
    cx.drawImage(img, x, y);
  }
  if (db < 1.25){
    cx.save();
    cx.font = 'bold 28px system-ui,-apple-system,sans-serif';
    cx.textAlign = 'center';
    cx.textBaseline = 'bottom';
    cx.lineWidth = 5;
    cx.strokeStyle = '#140c0a';
    cx.fillStyle = '#e6b325';
    const tx = g.cx, ty = g.cy - (img ? img.height + 16 : 120) + bounce;
    cx.strokeText('Bata agora', tx, ty);
    cx.fillText('Bata agora', tx, ty);
    cx.restore();
  }
}

/* ---------- calibração (metrônomo visual + toque) ---------- */
let calibPulso = 0, calibTaps = [], calibRodando = false, calibTimer = 0;
const CALIB_BPM = 90, CALIB_MPB = 60000 / 90;
function iniciarCalib(voltar){
  voltaDoCalib = voltar || 'menu';
  calibTaps = []; calibRodando = true; calibPulso = 0; calibTimer = performance.now();
  $('slider-calib').value = CALIB;
  $('calib-valor').textContent = CALIB + ' ms';
  mostrar('calib');
  if (tela === 'pause' || voltaDoCalib === 'pause') pausarFaixa();
}
function encerrarCalib(salvar){
  calibRodando = false;
  if (salvar){ CALIB = parseInt($('slider-calib').value, 10) || 0; localStorage.setItem(LS_CALIB, String(CALIB)); }
  if (voltaDoCalib === 'pause' && jogo && !jogo.acabou){ mostrar('pause'); }
  else { montarMenu(); mostrar('menu'); }
}
$('slider-calib').oninput = function(){ $('calib-valor').textContent = this.value + ' ms'; CALIB = parseInt(this.value, 10) || 0; };

function desenhaCalib(now){
  const t = now - calibTimer;
  const fase = (t % CALIB_MPB) / CALIB_MPB;
  const X = IN.geo.esq.cx, Y = IN.geo.esq.cy;
  const k = Math.round(Math.min(1, (1 - fase)) * (IN.anel ? IN.anel.passos : 11));
  const cor = fase > 0.83 ? 'verde' : (fase > 0.5 ? 'amarelo' : 'vermelho');
  centro(`alvo-esq`, X, Y, 0.6);
  centro(`anel-esq-${cor}-${k}`, X, Y);
  if (fase < 0.06) centro('alvo-esq-acerto', X, Y);
}

function tapCalib(){
  if (!calibRodando) return;
  const t = performance.now() - calibTimer;
  const alvo = Math.round(t / CALIB_MPB) * CALIB_MPB;
  const err = t - alvo;
  calibTaps.push(err);
  if (calibTaps.length > 8) calibTaps.shift();
  const med = Math.round(calibTaps.reduce((a,b)=>a+b,0) / calibTaps.length);
  const v = Math.max(-200, Math.min(200, med));
  $('slider-calib').value = v;
  $('calib-valor').textContent = v + ' ms';
  CALIB = v;
  somToque('esq');
}

/* ---------- laço de desenho ---------- */
let ultimoHud = 0;
function frame(now){
  requestAnimationFrame(frame);
  let tMs, beatFake = (now / (60000 / 90));
  if (tela === 'jogo' && !pausado && A.base){
    sincronizaStems();
    tMs = tempoMs();
    if (jogo && !jogo.acabou){
      perdidas(tMs);
      const acabouAudio = A.base && A.base.duration > 0 && (A.base.ended || A.base.currentTime >= A.base.duration - 0.05);
      if (!jogo.acabou && (tMs >= rot.duracao_laco_ms + jan().bom || acabouAudio)){
        perdidas(rot.duracao_laco_ms + jan().bom + 1);
        if (!jogo.acabou) terminar();
      }
      if (now - ultimoHud > 80){ atualizaHud(); ultimoHud = now; }
    }
  } else if (tela === 'calib'){
    tMs = beatFake * (60000 / 90);
  } else {
    tMs = beatFake * (60000 / 90);
  }

  if (IMG[M.fundo]){
    if (tela === 'jogo' && rot) desenhaPalco(Math.max(0, tMs));
    else if (tela === 'fim' && rot) desenhaPalco(Math.max(0, A.base ? tempoMs() : rot.duracao_laco_ms));
    else desenhaPalcoIdle(tMs);
    if (tela === 'jogo' && jogo && !jogo.acabou) desenhaIndicador(tAbsOr(tMs));
    if (tela === 'calib') desenhaCalib(now);
  }
}
function tAbsOr(tMs){ return tMs; }
function desenhaPalcoIdle(tMs){
  const saved = rot;
  rot = saved || R[0];
  const t = tMs;
  const beat = t / rot.ms_por_tempo;
  const f = Math.floor((((beat % 2) + 2) % 2) * 8) % 16;
  const est = { cantora:'parada', cantor:'parada', guitarrista:'parada', baixista:'parada', tecladista:'parada', baterista:'parada', publico:'aquece' };
  cx.drawImage(IMG[M.fundo], 0, 0);
  for (const k of M.ordem_desenho){
    const s = M.sprites[k];
    if (s.tipo === 'publico'){
      const im = IMG[s.folhas.aquece]; const r = Math.floor(f / s.colunas), c = f % s.colunas;
      if (im) cx.drawImage(im, c * s.w, r * s.h, s.w, s.h, s.x, s.y, s.w, s.h);
    } else if (s.tipo === 'laco'){
      const row = s.estados[est[k]] ?? 0;
      cx.drawImage(IMG[s.folha], f * s.w, row * s.h, s.w, s.h, s.x, s.y, s.w, s.h);
    } else if (s.tipo === 'escala'){
      cx.drawImage(IMG[s.folha], 0, 0, s.w, s.h, s.x, s.y, s.w, s.h);
    } else {
      cx.drawImage(IMG[s.folha], 0, 0, s.w, s.h, s.x, s.y, s.w, s.h);
    }
  }
  if (!saved) rot = null;
  else rot = saved;
}

/* ---------- entrada ---------- */
function pos(ev){
  const r = cv.getBoundingClientRect();
  return [(ev.clientX - r.left) * 720 / r.width, (ev.clientY - r.top) * 1280 / r.height];
}
cv.addEventListener('pointerdown', ev => {
  if (tela === 'calib'){ tapCalib(); return; }
  if (tela !== 'jogo' || pausado) return;
  const [x, y] = pos(ev);
  const tr = M.sprites.triangulo;
  if (x >= tr.x && x <= tr.x + tr.w && y >= tr.y && y <= tr.y + tr.h){
    triOn = !triOn; if (A.tri) A.tri.muted = !triOn;
    ev.preventDefault(); return;
  }
  if (y >= 1000){ bate(x < 360 ? 'esq' : 'dir'); ev.preventDefault(); }
});
addEventListener('keydown', ev => {
  if (ev.repeat) return;
  const k = ev.key.toLowerCase();
  if (tela === 'calib' && (k === 'f' || k === 'j' || k === ' ' || k.startsWith('arrow'))){ tapCalib(); ev.preventDefault(); return; }
  if (tela === 'jogo' && !pausado){
    if (k === 'f' || k === 'arrowleft') bate('esq');
    else if (k === 'j' || k === 'arrowright') bate('dir');
    else if (k === 't'){ triOn = !triOn; if (A.tri) A.tri.muted = !triOn; }
    else if (k === 'escape' || k === 'p') pausar();
  } else if (tela === 'pause' && (k === 'escape' || k === 'p' || k === ' ')) continuar();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && tela === 'jogo' && !pausado) pausar();
});

/* ---------- botões ---------- */
$('btn-comecar').onclick = async () => { await desbloquearAudio(); montarMenu(); mostrar('menu'); };
$('btn-tutorial').onclick = async () => { await desbloquearAudio(); iniciarTutorial(); };
$('btn-calib').onclick = () => iniciarCalib('menu');
$('btn-calib-salvar').onclick = () => encerrarCalib(true);
$('btn-calib-voltar').onclick = () => encerrarCalib(false);
$('btn-pause').onclick = () => pausar();
$('btn-continuar').onclick = () => continuar();
$('btn-pause-calib').onclick = () => iniciarCalib('pause');
$('btn-desistir').onclick = () => desistir();
$('btn-denovo').onclick = () => comecarJogo(faixaIdx, nivelAtual, { tutorial: false });
$('btn-menu').onclick = () => { pararAudio(); jogo = null; montarMenu(); mostrar('menu'); };

/* ---------- PWA ---------- */
if ('serviceWorker' in navigator){
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

/* ---------- gancho de teste (headless) ---------- */
window.Miniband = {
  tela: () => tela,
  escolher: (i, nivel, opts) => comecarJogo(i, nivel || 'facil', opts || { tutorial: false }),
  tempo: () => tempoMs(),
  bate, terminar, desistir,
  setTri: on => { triOn = !!on; if (A.tri) A.tri.muted = !triOn; },
  pausar, continuar,
  estado: () => jogo ? { tela, score: jogo.score, combo: jogo.combo, comboMax: jogo.comboMax, energia: jogo.energia,
    cont: { ...jogo.cont }, total: jogo.total, falhou: jogo.falhou, acabou: jogo.acabou, calib: CALIB, triOn,
    faixa: rot && rot.faixa, nivel: jogo.nivel, tutorialRestantes: jogo.tutorialRestantes, janela: { ...jogo.janela },
    ant: jogo.ant, notas: jogo.lista ? jogo.lista.length : 0 } : { tela, calib: CALIB },
  setCalib: ms => { CALIB = +ms || 0; localStorage.setItem(LS_CALIB, String(CALIB)); },
  pularPara: sec => { if (A.base){ A.base.currentTime = sec; if (A.tri) A.tri.currentTime = sec; } },
  proximo: lado => jogo && !jogo.acabou ? T(lado, jogo.prox[lado]) : null,
  duracao: () => rot ? rot.duracao_laco_ms / 1000 : 0,
  setTutorialVisto: v => { if (v) marcarTutorialVisto(); else localStorage.removeItem(LS_TUT); },
  desbloquear: (faixa, nivel, stars) => {
    salvarRecorde(faixa, nivel, { score: 1, acc: 80, stars: stars == null ? 2 : stars, perfeito: 0, bom: 0, errou: 0, comboMax: 0, falhou: false, quando: Date.now() });
  },
  recordes, desbloqueado, notasDoNivel, infoMapas, NIVEIS,
  limparRecordes: () => localStorage.removeItem(LS_REC)
};

/* ---------- arranque ---------- */
carregarImagens(p => { $('barra-carrega').style.width = Math.round(p * 100) + '%'; })
  .then(() => { mostrar('inicio'); requestAnimationFrame(frame); })
  .catch(err => { $('marca').querySelector('p').textContent = 'Não deu para carregar: ' + err.message; });
