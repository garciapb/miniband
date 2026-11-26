const CACHE='miniband-v2';
const FILES=["./", "./audio/01-baiao-preto-de-sol_base.mp3", "./audio/01-baiao-preto-de-sol_triangulo.mp3", "./audio/02-reza-regueada_base.mp3", "./audio/02-reza-regueada_triangulo.mp3", "./audio/03-xote-da-lua-nova_base.mp3", "./audio/03-xote-da-lua-nova_triangulo.mp3", "./audio/04-filhos-do-vento_base.mp3", "./audio/04-filhos-do-vento_triangulo.mp3", "./audio/05-jongo-da-roca_base.mp3", "./audio/05-jongo-da-roca_triangulo.mp3", "./audio/06-coco-da-mare-cheia_base.mp3", "./audio/06-coco-da-mare-cheia_triangulo.mp3", "./audio/hit-agudo.mp3", "./audio/hit-grave.mp3", "./dados.js", "./icones/apple-touch-icon.png", "./icones/icon-192.png", "./icones/icon-512.png", "./index.html", "./jogo.js", "./manifest.webmanifest", "./sprites/baixista.webp", "./sprites/baterista.webp", "./sprites/caixa-dir.webp", "./sprites/caixa-esq.webp", "./sprites/cantor.webp", "./sprites/cantora.webp", "./sprites/conga-dir.webp", "./sprites/conga-esq.webp", "./sprites/fundo-limpo.webp", "./sprites/guitarrista.webp", "./sprites/indicador-atlas.webp", "./sprites/publico-aquece.webp", "./sprites/publico-groove.webp", "./sprites/publico-maos.webp", "./sprites/publico-palmas.webp", "./sprites/publico-pulo.webp", "./sprites/mao-tutorial.png", "./sprites/tecladista.webp", "./sprites/triangulo.webp"];
self.addEventListener('install', e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch', e=>{
  if (e.request.method!=='GET') return;
  const url=new URL(e.request.url);
  if (url.origin!==location.origin) return;
  e.respondWith(
    caches.match(e.request).then(r=> r || fetch(e.request).then(res=>{
      return res;
    }).catch(()=>caches.match('./index.html')))
  );
});
