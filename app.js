/* =========================================
   Configuración
   ========================================= */

// Cambia esto si publicas tu JSON en GitHub Raw/Netlify:
const API_BASE_URL = ""; // p.ej.: "https://raw.githubusercontent.com/tu-user/tu-repo/main/data"
const API_LIST_ENDPOINT = "/hotwheels.json"; // Debe devolver un array de objetos.

// Fallback local:
const MOCK_URL = "./data/mock-hotwheels.json";

// Control de CORS/autenticación si algún día usas API con token:
const API_HEADERS = {}; // p.ej.: { "X-API-Key": "TU_TOKEN" }

/* =========================================
   Utilidades
   ========================================= */

const debounce = (fn, d = 250) => { let t; return (...a)=>{ clearTimeout(t); t=setTimeout(()=>fn(...a), d); }; };
const rnd = n => Math.floor(Math.random() * n);
const delay = (ms) => new Promise(r => setTimeout(r, ms));

function preloadImage(src){
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.loading = "eager";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function fitAspectToImage(imgEl){
  if(!imgEl || !imgEl.complete) return;
  const w = imgEl.naturalWidth, h = imgEl.naturalHeight;
  if(w && h){
    const wrap = imgEl.closest('.img-wrap, .reveal-imgwrap');
    if(wrap) wrap.style.aspectRatio = `${w} / ${h}`; // adapta el contenedor al ratio real
  }
}

const store = {
  get(k, def=null){ try{ return JSON.parse(localStorage.getItem(k)) ?? def; }catch{ return def; } },
  set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch{} }
};

/* =========================================
   Estado y referencias de UI
   ========================================= */

const els = {
  enjoyBtn: document.getElementById("enjoyBtn"),
  anotherBtn: document.getElementById("anotherBtn"),
  favBtn: document.getElementById("favBtn"),
  shareBtn: document.getElementById("shareBtn"),
  inlineActions: document.getElementById("inlineActions"),

  status: document.getElementById("status"),
  card: document.getElementById("card"),
  img: document.getElementById("carImg"),
  name: document.getElementById("carName"),
  meta: document.getElementById("carMeta"),
  source: document.getElementById("carSource"),

  errBox: document.getElementById("errorBox"),
  errMsg: document.getElementById("errorMsg"),
  retryBtn: document.getElementById("retryBtn"),

  hero: document.getElementById("heroIntro"),
};

// Mystery Box
const overlay = document.getElementById("mysteryOverlay");
const revealImg = document.getElementById("revealImg");
const revealName = document.getElementById("revealName");
const revealMeta = document.getElementById("revealMeta");
const closeRevealBtn = document.getElementById("closeRevealBtn");
const confettiCanvas = document.getElementById("confettiCanvas");
let confettiCtx = null;

let currentCar = null;
let nextCarPromise = null; // promesa del siguiente auto ya precargado

/* =========================================
   Fetch de datos
   ========================================= */

async function fetchCarsFromApi(){
  if(!API_BASE_URL){ throw new Error("NO_API_BASE_URL"); }
  const url = API_BASE_URL.replace(/\/$/, "") + API_LIST_ENDPOINT;
  const res = await fetch(url, { headers: API_HEADERS, mode: "cors" });
  if(!res.ok) throw new Error(`API_HTTP_${res.status}`);
  const data = await res.json();
  if(!Array.isArray(data)) throw new Error("API_BAD_FORMAT");
  return data;
}

async function fetchCarsFromMock(){
  const res = await fetch(MOCK_URL);
  if(!res.ok) throw new Error(`MOCK_HTTP_${res.status}`);
  const data = await res.json();
  if(!Array.isArray(data)) throw new Error("MOCK_BAD_FORMAT");
  return data;
}

async function getRandomCarData(){
  let list = null;
  try {
    list = await fetchCarsFromApi();
  } catch {
    list = await fetchCarsFromMock();
  }
  if(!Array.isArray(list) || !list.length) throw new Error("EMPTY_DATASET");

  const item = list[rnd(list.length)];
  const car = {
    id: item.id ?? item.castId ?? crypto.randomUUID(),
    name: item.name ?? item.title ?? "Modelo sin nombre",
    image: item.image ?? item.img ?? item.imageUrl ?? "",
    year: item.year ?? item.release_year ?? item.date ?? "",
    series: item.series ?? item.line ?? item.segment ?? "",
    source: (API_BASE_URL ? "api" : "mock")
  };

  if(!car.image){
    car.image = `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns='http://www.w3.org/2000/svg' width='800' height='450'><rect width='100%' height='100%' fill='#111'/><text x='50%' y='50%' fill='#bbb' font-family='Arial' font-size='24' text-anchor='middle' dominant-baseline='middle'>Sin imagen</text></svg>`
    )}`;
  }
  return car;
}

/* =========================================
   Preparación con precarga
   ========================================= */

async function getPreparedCar(){
  // Usa la promesa existente o crea una nueva
  const work = nextCarPromise ?? (async () => {
    const car = await getRandomCarData();
    await preloadImage(car.image);
    return car;
  })();

  // Prepara desde ya el siguiente en segundo plano
  nextCarPromise = (async () => {
    try{
      const c = await getRandomCarData();
      await preloadImage(c.image);
      return c;
    }catch{ return null; }
  })();

  return work;
}

/* =========================================
   UI: estados y render
   ========================================= */

function setLoading(text="Cargando…"){
  els.status.hidden = false;
  els.status.textContent = text;
  els.card.hidden = true;
  els.errBox.hidden = true;
  els.enjoyBtn.setAttribute("aria-busy","true");
}
function setReady(){
  els.status.hidden = true;
  els.errBox.hidden = true;
  els.enjoyBtn.removeAttribute("aria-busy");
}
function setError(msg){
  els.status.hidden = true;
  els.errBox.hidden = false;
  els.errMsg.textContent = msg || "Ocurrió un error inesperado.";
  els.enjoyBtn.removeAttribute("aria-busy");
}

function renderCar(car){
  currentCar = car;

  // cross-fade: estado de salida
  els.card.classList.add("is-loading");
  els.card.classList.add("is-swapping");

  // Pintar
  els.img.onload = () => fitAspectToImage(els.img);
  els.img.src = car.image;
  els.img.alt = car.name ? `Hot Wheels: ${car.name}` : "Hot Wheels sin nombre";

  els.name.textContent = car.name;
  const parts = [];
  if(car.year) parts.push(`Año: ${car.year}`);
  if(car.series) parts.push(`Serie: ${car.series}`);
  els.meta.textContent = parts.join(" · ") || "—";

  els.source.textContent = car.source === "api" ? "Fuente: API" : "Fuente: mock local";

  els.card.hidden = false;
  els.inlineActions.hidden = false;

  // entrada
  requestAnimationFrame(() => {
    els.card.classList.remove("is-swapping");
    els.card.classList.remove("is-loading");
  });

  setReady();
}

/* =========================================
   Flujo "mostrar auto" (con precarga)
   ========================================= */

async function showRandomCar(){
  try{
    // activar skeleton y salida suave
    els.card.classList.add("is-loading");
    els.card.classList.add("is-swapping");

    const car = await getPreparedCar();

    await delay(140); // microdelay para que se perciba el cross-fade
    renderCar(car);

  }catch(err){
    setError("No pudimos obtener el auto. Reintenta.");
    console.error(err);
  }
}

/* =========================================
   Mystery Box (opcional para primera vez)
   ========================================= */

async function openMysteryBox(){
  overlay.setAttribute("aria-hidden", "false");
  overlay.classList.remove("revealed");
  overlay.classList.add("opening");
  revealImg.src = ""; revealName.textContent = ""; revealMeta.textContent = "";

  // Canvas confeti
  confettiCanvas.width = overlay.clientWidth;
  confettiCanvas.height = overlay.clientHeight;
  confettiCtx = confettiCanvas.getContext("2d");

  try{
    await delay(250);
    const promise = getPreparedCar(); // ya precarga imagen
    await delay(1550);                // fin de animación de tapa
    const car = await promise;

    // Rellenar
    revealImg.onload = () => fitAspectToImage(revealImg);
    revealImg.src = car.image;
    revealImg.alt = car.name ? `Hot Wheels: ${car.name}` : "Hot Wheels sin nombre";
    revealName.textContent = car.name;
    const parts = [];
    if(car.year) parts.push(`Año: ${car.year}`);
    if(car.series) parts.push(`Serie: ${car.series}`);
    revealMeta.textContent = parts.join(" · ") || "—";

    overlay.classList.add("revealed");
    burstConfetti();

    currentCar = car;

  }catch(e){
    overlay.setAttribute("aria-hidden", "true");
    overlay.classList.remove("opening","revealed");
    setError("No pudimos obtener el auto. Reintenta.");
    console.error(e);
  }
}

function closeMysteryBox(){
  overlay.setAttribute("aria-hidden", "true");
  overlay.classList.remove("opening","revealed");
  if(currentCar) renderCar(currentCar);
}

function burstConfetti(){
  if(!confettiCtx) return;
  const W = confettiCanvas.width, H = confettiCanvas.height;
  const N = 160;
  const parts = new Array(N).fill(0).map(() => ({
    x: W/2 + (Math.random()*80 - 40),
    y: H/2 - 40,
    vx: (Math.random()*6 - 3),
    vy: (Math.random()*-6 - 10),
    g: 0.22 + Math.random()*0.05,
    size: 3 + Math.random()*3,
    rot: Math.random()*Math.PI,
    vr: (Math.random()*0.2 - 0.1),
    color: pick(["#ff2b06","#ff6b2b","#ffd166","#5eead4","#93c5fd","#f9a8d4"])
  }));
  let t = 0, life = 120;
  const tick = () => {
    confettiCtx.clearRect(0,0,W,H);
    parts.forEach(p => {
      p.vy += p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      confettiCtx.save();
      confettiCtx.translate(p.x,p.y);
      confettiCtx.rotate(p.rot);
      confettiCtx.fillStyle = p.color;
      confettiCtx.fillRect(-p.size/2,-p.size/2,p.size,p.size);
      confettiCtx.restore();
    });
    t++;
    if(t<life && overlay.getAttribute("aria-hidden")==="false") requestAnimationFrame(tick);
  };
  tick();
  function pick(arr){ return arr[(Math.random()*arr.length)|0]; }
}

/* =========================================
   Favoritos / compartir
   ========================================= */

function toggleFavorite(){
  if(!currentCar) return;
  const key = "hw_favorites";
  const favs = store.get(key, []);
  const exists = favs.some(x => x.id === currentCar.id);
  const next = exists ? favs.filter(x => x.id !== currentCar.id) : [...favs, currentCar];
  store.set(key, next);
  els.favBtn.setAttribute("aria-pressed", String(!exists));
  els.favBtn.textContent = !exists ? "★ en favoritos" : "★ favorito";
}

async function shareCurrent(){
  if(!currentCar) return;
  const shareUrl = new URL(location.href);
  shareUrl.searchParams.set("id", currentCar.id);
  const payload = { title: "Disfruta tu Hot Wheels", text: `Mira este Hot Wheels: ${currentCar.name}`, url: shareUrl.toString() };
  try{
    if(navigator.share){ await navigator.share(payload); }
    else{ await navigator.clipboard.writeText(payload.url); alert("Enlace copiado al portapapeles ✅"); }
  }catch{}
}

/* =========================================
   Eventos / UX inicial
   ========================================= */

function firstInteraction(){
  if(els.hero) els.hero.style.display = "none";
}

els.enjoyBtn.addEventListener("click", async () => {
  firstInteraction();
  // Si quieres que la PRIMERA vez sea con Mystery Box:
  // await openMysteryBox();
  // y dentro del botón "seguir" se pinta la tarjeta.
  // Si prefieres directo con cross-fade (actual):
  await showRandomCar();
});

els.retryBtn.addEventListener("click", showRandomCar);
els.anotherBtn.addEventListener("click", showRandomCar);
els.favBtn.addEventListener("click", toggleFavorite);
els.shareBtn.addEventListener("click", shareCurrent);
closeRevealBtn?.addEventListener("click", closeMysteryBox);

window.addEventListener("keydown", (e) => {
  if(e.code === "Space" || e.code === "Enter"){
    e.preventDefault();
    els.enjoyBtn.focus();
    if(els.hero && els.hero.style.display !== "none") firstInteraction();
    showRandomCar();
  }
});

// Redimensionar canvas del confeti si está abierto
window.addEventListener("resize", debounce(() => {
  if(overlay && overlay.getAttribute("aria-hidden")==="false"){
    confettiCanvas.width = overlay.clientWidth;
    confettiCanvas.height = overlay.clientHeight;
  }
}, 200));
