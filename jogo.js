'use strict';
/* Miniband — jogo HTML5, celular primeiro. Arte da v11, marcador B, offset MP3 25.1 ms. */
const M = window.MANIFESTO, IN = window.INDICADOR, R = window.ROTEIROS;
const ATRASO_MP3 = 25.1;
const JANELA = { perfeito: 60, bom: 120, errou: 180 };
const LS_CALIB = 'miniband.calibMs';
const LS_REC = 'miniband.recordes';

const cv = document.getElementById('c'), cx = cv.getContext('2d');
cx.imageSmoothingEnabled = false;

/* ---------- layout 9:16 ---------- */
const app = document.getElementById('app');
function layout(){
  /* o #app já usa max-width/height e aspect-ratio; só evitamos scroll */
  document.body.style.height = window.innerHeight + 'px';
}
addEventListener('resize', layout); layout();

/* ---------- persistência ---------- */
let CALIB = parseInt(localStorage.getItem(LS_CALIB) || '0', 10) || 0;
function recordes(){ try{ return JSON.parse(localStorage.getItem(LS_REC) || '{}'); }catch(e){ return {}; } }
function salvarRecorde(faixa, d){
  const r = recordes(), old = r[faixa];
  const melhor = !old || d.score > old.score;
  if (melhor){ r[faixa] = d; localStorage.setItem(LS_REC, JSON.stringify(r)); }
  return melhor;
}

/* ---------- imagens ---------- */
const IMG = {};
function carregarImagens(onProg){
  const srcs = new Set([M.fundo, IN.atlas]);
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
let A = { base: null, tri: null }, triOn = false, rot = null, faixaIdx = 0;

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
  /* reserva: beep sintetizado */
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
function tocarFaixa(){
  A.base.currentTime = 0; A.tri.currentTime = 0; A.tri.muted = !triOn;
  A.base.onended = () => {
    if (tela === 'jogo' && jogo && !jogo.acabou){
      perdidas(rot.duracao_laco_ms + JANELA.errou + 1);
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

/* tempo da música em ms, já com o atraso do decodificador MP3 e a calibração do aparelho */
function tempoMs(){
  if (!A.base) return 0;
  return A.base.currentTime * 1000 - ATRASO_MP3 - CALIB;
}

/* ---------- estado do jogo ---------- */
let tela = 'carrega', pausado = false, jogo = null;
const toqueFlash = { esq: -1e9, dir: -1e9 };
let voltaDoCalib = 'menu';

function novoJogo(){
  const notas = { esq: [], dir: [] };
  rot.indicador.notas.forEach(n => notas[n.lado].push(n.t_ms));
  jogo = {
    notas, prox: { esq: 0, dir: 0 }, fb: { esq: null, dir: null },
    combo: 0, comboMax: 0, score: 0, energia: 100,
    cont: { perfeito: 0, bom: 0, errou: 0 },
    total: rot.indicador.notas.length, acabou: false, falhou: false
  };
  triOn = false; if (A.tri) A.tri.muted = true;
}
function T(lado, g){
  const b = jogo.notas[lado];
  if (!b.length) return 1e15;
  if (g >= b.length) return 1e15;
  return b[g];
}
function julga(lado, nome, tAbs){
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
  for (const lado of ['esq', 'dir']){
    while (T(lado, jogo.prox[lado]) + JANELA.errou < tAbs){
      julga(lado, 'errou', T(lado, jogo.prox[lado]) + JANELA.errou);
      if (jogo.acabou) return;
      jogo.prox[lado]++;
    }
  }
}
function toque(lado, tAbs){
  if (!jogo || jogo.acabou) return;
  perdidas(tAbs);
  const g = jogo.prox[lado], alvo = T(lado, g);
  const e = tAbs - alvo;
  if (Math.abs(e) > JANELA.errou) return; /* toque solto */
  julga(lado, Math.abs(e) <= JANELA.perfeito ? 'perfeito' : (Math.abs(e) <= JANELA.bom ? 'bom' : 'errou'), tAbs);
  if (!jogo.acabou) jogo.prox[lado]++;
  try{ if (navigator.vibrate && Math.abs(e) <= JANELA.perfeito) navigator.vibrate(8); }catch(ex){}
}
function bate(lado){
  toqueFlash[lado] = performance.now();
  somToque(lado);
  if (tela === 'jogo' && !pausado && A.base) toque(lado, tempoMs());
}

function precisao(){
  if (!jogo || !jogo.total) return 0;
  return (jogo.cont.perfeito + 0.5 * jogo.cont.bom) / jogo.total * 100;
}
function estrelasDe(j){
  if (!j || j.falhou) return 0;
  const p = (j.cont.perfeito + 0.5 * j.cont.bom) / j.total * 100;
  return p >= 90 ? 3 : p >= 70 ? 2 : p >= 40 ? 1 : 0;
}

/* ---------- telas ---------- */
const $ = id => document.getElementById(id);
function mostrar(nome){
  tela = nome;
  for (const id of ['carrega','tela-inicio','tela-menu','tela-calib','tela-pause','tela-fim','hud'])
    $(id).classList.toggle('vis', id === (nome === 'jogo' ? 'hud' : (nome === 'inicio' ? 'tela-inicio' : nome === 'menu' ? 'tela-menu' : nome === 'calib' ? 'tela-calib' : nome === 'pause' ? 'tela-pause' : nome === 'fim' ? 'tela-fim' : 'carrega')) || (nome === 'jogo' && id === 'hud'));
  /* ajuste explícito */
  $('carrega').classList.toggle('vis', nome === 'carrega');
  $('tela-inicio').classList.toggle('vis', nome === 'inicio');
  $('tela-menu').classList.toggle('vis', nome === 'menu');
  $('tela-calib').classList.toggle('vis', nome === 'calib');
  $('tela-pause').classList.toggle('vis', nome === 'pause');
  $('tela-fim').classList.toggle('vis', nome === 'fim');
  $('hud').classList.toggle('vis', nome === 'jogo' || nome === 'pause');
}

function montarMenu(){
  const rec = recordes(), box = $('lista-faixas');
  box.innerHTML = '';
  R.forEach((r, i) => {
    const d = rec[r.faixa], est = d ? (d.stars || 0) : 0;
    const el = document.createElement('button');
    el.className = 'carta';
    el.innerHTML = `<div><h3>${r.titulo}</h3><div class="meta">${r.ritmo} · ${r.bpm} bpm · ${r.compasso}</div></div>
      <div class="rec"><div class="estrelas">${'★'.repeat(est)}${'☆'.repeat(3-est)}</div>${d ? d.score.toLocaleString('pt-BR') + ' pts' : '—'} </div>`;
    el.onclick = () => comecarJogo(i);
    box.appendChild(el);
  });
}

async function comecarJogo(i){
  carregarFaixa(i);
  novoJogo();
  pausado = false;
  mostrar('jogo');
  atualizaHud();
  await tocarFaixa();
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
  /* notas que não chegaram a ser julgadas (fim antecipado) não entram */
  pausado = true; pausarFaixa();
  const stars = estrelasDe(jogo);
  const dados = {
    score: jogo.score, acc: +precisao().toFixed(1), stars,
    perfeito: jogo.cont.perfeito, bom: jogo.cont.bom, errou: jogo.cont.errou,
    comboMax: jogo.comboMax, falhou: !!jogo.falhou, quando: Date.now()
  };
  const novo = !jogo.falhou && salvarRecorde(rot.faixa, dados);
  $('fim-titulo').textContent = jogo.falhou ? 'A galera esfriou' : rot.titulo;
  $('estrelas-fim').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  $('pontos-fim').textContent = jogo.score.toLocaleString('pt-BR');
  $('fim-novo').textContent = novo ? 'Novo recorde!' : (jogo.falhou ? 'A energia chegou a zero.' : '');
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

function desenhaIndicador(tAbs){
  if (!jogo || !rot) return;
  const ant = (IN.antecedencia_tempos || 2) * rot.ms_por_tempo, mpb = rot.ms_por_tempo;
  const AB = IN.anel || { passos: 11, hits: 2, clip: { esq: { xmin: 0, xmax: 337 }, dir: { xmin: 346, xmax: 719 } } };
  for (const lado of ['esq', 'dir']){
    const g0 = IN.geo[lado], X = g0.cx, Y = g0.cy, fut = [];
    for (let g = jogo.prox[lado]; T(lado, g) <= tAbs + ant; g++) if (T(lado, g) - tAbs > -JANELA.errou) fut.push(T(lado, g));
    const fb = jogo.fb[lado], acerto = fb && fb[0] !== 'errou' && tAbs - fb[1] < 160;
    centro(acerto ? `alvo-${lado}-acerto` : `alvo-${lado}`, X, Y, acerto ? 1 : 0.55);
    const vis = fut.slice(0, AB.hits || 2), cl = AB.clip[lado];
    for (let i = vis.length - 1; i >= 0; i--){
      const db = Math.max(0, (vis[i] - tAbs) / mpb), k = Math.round(Math.min(1, db / (IN.antecedencia_tempos || 2)) * (AB.passos || 11));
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
  /* anel fechando a cada pulso, no centro inferior da tela de calibração — desenhado no canvas */
  const t = now - calibTimer;
  const fase = (t % CALIB_MPB) / CALIB_MPB; /* 0 no pulso, vai a 1 */
  const db = (1 - fase) * 2; /* 2 tempos de antecedência, um pulso por vez */
  /* usamos as congas do palco já desenhadas: só o anel da esquerda como referência */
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
  const err = t - alvo; /* positivo = atrasado */
  /* o anel fecha em fase=1, ou seja no pulso. Se o jogador toca atrasado, precisa de calib positiva? */
  /* tempoMs = currentTime*1000 - 25.1 - CALIB. Se o áudio "parece atrasado" (toque antes do som), CALIB negativo? */
  /* Aqui o pulso é visual. Se o jogador toca depois do anel fechar, err>0: o aparelho dele (quando for música) talvez precise de CALIB = err médio. */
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
      if (!jogo.acabou && (tMs >= rot.duracao_laco_ms + JANELA.errou || acabouAudio)){
        perdidas(rot.duracao_laco_ms + JANELA.errou + 1);
        if (!jogo.acabou) terminar();
      }
      if (now - ultimoHud > 80){ atualizaHud(); ultimoHud = now; }
    }
  } else if (tela === 'calib'){
    tMs = beatFake * (60000 / 90);
  } else {
    tMs = beatFake * (60000 / 90);
  }

  /* palco de fundo em quase todas as telas */
  if (IMG[M.fundo]){
    if (tela === 'jogo' && rot) desenhaPalco(Math.max(0, tMs));
    else if (tela === 'fim' && rot) desenhaPalco(Math.max(0, A.base ? tempoMs() : rot.duracao_laco_ms));
    else desenhaPalcoIdle(tMs);
    if (tela === 'jogo' && jogo && !jogo.acabou) desenhaIndicador(tMs);
    if (tela === 'calib') desenhaCalib(now);
  }
}
function desenhaPalcoIdle(tMs){
  /* palco parado/aquecendo, sem faixa carregada: usa a primeira só para estrutura? Não — anima com estados de espera. */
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
$('btn-calib').onclick = () => iniciarCalib('menu');
$('btn-calib-salvar').onclick = () => encerrarCalib(true);
$('btn-calib-voltar').onclick = () => encerrarCalib(false);
$('btn-pause').onclick = () => pausar();
$('btn-continuar').onclick = () => continuar();
$('btn-pause-calib').onclick = () => iniciarCalib('pause');
$('btn-desistir').onclick = () => desistir();
$('btn-denovo').onclick = () => comecarJogo(faixaIdx);
$('btn-menu').onclick = () => { pararAudio(); jogo = null; montarMenu(); mostrar('menu'); };

/* ---------- PWA ---------- */
if ('serviceWorker' in navigator){
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

/* ---------- gancho de teste (headless) ---------- */
window.Miniband = {
  tela: () => tela,
  escolher: i => comecarJogo(i),
  tempo: () => tempoMs(),
  bate, terminar, desistir,
  setTri: on => { triOn = !!on; if (A.tri) A.tri.muted = !triOn; },
  pausar, continuar,
  estado: () => jogo ? { tela, score: jogo.score, combo: jogo.combo, comboMax: jogo.comboMax, energia: jogo.energia,
    cont: { ...jogo.cont }, total: jogo.total, falhou: jogo.falhou, acabou: jogo.acabou, calib: CALIB, triOn, faixa: rot && rot.faixa } : { tela, calib: CALIB },
  setCalib: ms => { CALIB = +ms || 0; localStorage.setItem(LS_CALIB, String(CALIB)); },
  pularPara: sec => { if (A.base){ A.base.currentTime = sec; if (A.tri) A.tri.currentTime = sec; } },
  proximo: lado => jogo && !jogo.acabou ? T(lado, jogo.prox[lado]) : null,

  duracao: () => rot ? rot.duracao_laco_ms / 1000 : 0,
};

/* ---------- arranque ---------- */
carregarImagens(p => { $('barra-carrega').style.width = Math.round(p * 100) + '%'; })
  .then(() => { mostrar('inicio'); requestAnimationFrame(frame); })
  .catch(err => { $('marca').querySelector('p').textContent = 'Não deu para carregar: ' + err.message; });
