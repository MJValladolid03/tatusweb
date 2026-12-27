/* INKTRY · paso 14: seguimiento de mano y antebrazo */
const video = document.getElementById('preview');
const welcome = document.getElementById('welcome');
const hud = document.getElementById('hud');
const camError = document.getElementById('camError');

let stream = null;
let facing = 'environment'; // cámara trasera

function stopCamera() {
  if (stream) stream.getTracks().forEach(track => track.stop());
  stream = null;
  video.hidden = true;
  overlay.hidden = true;
  hud.hidden = true;
  welcome.hidden = false;
}

async function startCamera() {
  stopCamera();
  camError.hidden = true;
  try {
    // Aquí el navegador pide permiso al usuario
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: facing },
      audio: false
    });
    video.srcObject = stream;
    // La cámara frontal se ve como un espejo
    video.style.transform = facing === 'user' ? 'scaleX(-1)' : 'none';
    video.hidden = false;
    hud.hidden = false;
    welcome.hidden = true;
    overlay.hidden = false;
    draw();
    await video.play();
  } catch (error) {
    camError.textContent = 'No se pudo abrir la cámara (' + error.name + '). Revisa el permiso y que la dirección empiece por https.';
    camError.hidden = false;
  }
}

document.getElementById('btnStart').addEventListener('click', startCamera);
document.getElementById('btnExit').addEventListener('click', stopCamera);
document.getElementById('btnSwitch').addEventListener('click', () => {
  facing = facing === 'environment' ? 'user' : 'environment';
  startCamera();
});

/* ---------- El tatuaje ---------- */
const overlay = document.getElementById('overlay');
const ctx = overlay.getContext('2d');
const sizeInput = document.getElementById('size');

let tattoo = new Image(); // el tatuaje seleccionado
let others = [];          // los demás tatuajes que has puesto
let deleted = false;      // true cuando no queda ninguno
tattoo.onload = draw;
tattoo.src = 'assets/tattoos/japoneses/sakura.svg';

let position = null; // centro del tatuaje
let last = null;     // última posición del dedo

function draw() {
  if (overlay.hidden) return;
  overlay.width = overlay.clientWidth;
  overlay.height = overlay.clientHeight;
  others.forEach(t => paint(t.canvas, t.position, t.size * t.followScale, t.rotation * Math.PI / 180 + t.followAngle, t.opacity));
  if (deleted || !tattoo.complete || !tattoo.naturalWidth) return;
  if (!position) position = { x: overlay.width / 2, y: overlay.height / 2 };
  const width = Number(sizeInput.value) * followScale;
  paint(tinted(), position, width, Number(rotationInput.value) * Math.PI / 180 + followAngle, Number(opacityInput.value));
}

// Dibuja un tatuaje en el canvas
function paint(image, center, width, angle, opacity) {
  const height = width * image.height / image.width;
  ctx.save();
  ctx.translate(center.x, center.y); // ir al centro del tatuaje
  ctx.rotate(angle);                 // girar (en radianes)
  ctx.globalAlpha = opacity / 100;
  ctx.drawImage(image, -width / 2, -height / 2, width, height);
  ctx.restore();
}

const rotationInput = document.getElementById('rotation');
const opacityInput = document.getElementById('opacity');
let color = '#141414';
let followScale = 1; // cuánto ha cambiado el tamaño al seguir la piel
let followAngle = 0; // cuánto ha girado al seguir la piel

sizeInput.addEventListener('input', draw);
rotationInput.addEventListener('input', draw);
opacityInput.addEventListener('input', draw);
window.addEventListener('resize', draw);

overlay.addEventListener('pointerdown', event => {
  overlay.setPointerCapture(event.pointerId);
  selectAt(event); // si tocas otro tatuaje, pasa a ser el seleccionado
  last = { x: event.clientX, y: event.clientY };
});
overlay.addEventListener('pointermove', event => {
  if (!last) return;
  position.x += event.clientX - last.x;
  position.y += event.clientY - last.y;
  last = { x: event.clientX, y: event.clientY };
  draw();
});
overlay.addEventListener('pointerup', () => { last = null; });
overlay.addEventListener('pointercancel', () => { last = null; });

/* ---------- El catálogo (la lista está en js/catalog.js) ---------- */
const chips = document.getElementById('chips');
const grid = document.getElementById('grid');

function showCategory(categoryId) {
  chips.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.id === categoryId));
  grid.innerHTML = '';
  window.INKTRY_TATTOOS
    .filter(item => item.category === categoryId)
    .forEach(item => {
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `<button class="try"><div class="thumb"><img src="${item.src}" alt=""></div><span>${item.name}</span></button>`;
      card.querySelector('button').addEventListener('click', () => {
        grid.querySelectorAll('.card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        deleted = false;
        tattoo.src = item.src; // al cargar, se vuelve a dibujar solo
      });
      grid.appendChild(card);
    });
}

window.INKTRY_CATEGORIES.forEach(category => {
  const button = document.createElement('button');
  button.textContent = category.name;
  button.dataset.id = category.id;
  button.addEventListener('click', () => showCategory(category.id));
  chips.appendChild(button);
});
showCategory(window.INKTRY_CATEGORIES[0].id);

/* ---------- Color de la tinta ---------- */
// Pinta el color elegido solo donde el dibujo no es transparente
function tinted() {
  const canvas = document.createElement('canvas');
  canvas.width = tattoo.naturalWidth;
  canvas.height = tattoo.naturalHeight;
  const g = canvas.getContext('2d');
  g.drawImage(tattoo, 0, 0);
  if (color === 'original') return canvas; // sin teñir
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

const COLORS = ['#141414', '#1f2a3a', '#7a0f18', '#14452f', '#1d3f8a', '#4b2063', '#6b4423', '#f2efe9'];
const swatches = document.getElementById('swatches');

function setColor(newColor) {
  color = newColor;
  swatches.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.color === color));
  // "multiply" deja ver la textura de la piel; con tinta blanca no sirve
  overlay.style.mixBlendMode = color === '#f2efe9' ? 'normal' : 'multiply';
  draw();
}

COLORS.forEach(value => {
  const button = document.createElement('button');
  button.className = 'swatch';
  button.style.background = value;
  button.dataset.color = value;
  button.setAttribute('aria-label', 'Color ' + value);
  button.addEventListener('click', () => setColor(value));
  swatches.appendChild(button);
});
setColor(color);

/* ---------- Pestañas ---------- */
document.querySelectorAll('[data-tab]').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach(t => t.classList.toggle('active', t === tab));
    document.getElementById('tab-designs').hidden = tab.dataset.tab !== 'designs';
    document.getElementById('tab-edit').hidden = tab.dataset.tab !== 'edit';
  });
});

/* ---------- Fotos ---------- */
const shotDialog = document.getElementById('shotDialog');
const imgBefore = document.getElementById('imgBefore');
const imgAfter = document.getElementById('imgAfter');
const divider = document.getElementById('divider');
const compare = document.getElementById('rCompare');
const btnShare = document.getElementById('btnShare');
let photo = null; // la foto con tatuaje, lista para descargar

function takePhoto() {
  if (!video.videoWidth) return;
  // Recorta del vídeo justo la parte que se ve en pantalla
  const k = Math.min(video.videoWidth / overlay.width, video.videoHeight / overlay.height);
  const w = Math.round(overlay.width * k);
  const h = Math.round(overlay.height * k);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  g.save();
  if (facing === 'user') { g.translate(w, 0); g.scale(-1, 1); }
  g.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h, 0, 0, w, h);
  g.restore();
  imgBefore.src = canvas.toDataURL('image/jpeg', 0.92); // sin tatuaje

  // Encima, el tatuaje tal como se ve en pantalla
  g.globalCompositeOperation = overlay.style.mixBlendMode === 'multiply' ? 'multiply' : 'source-over';
  g.drawImage(overlay, 0, 0, w, h);
  imgAfter.src = canvas.toDataURL('image/jpeg', 0.92);

  canvas.toBlob(blob => {
    photo = new File([blob], 'tatusweb.jpg', { type: 'image/jpeg' });
    btnShare.hidden = !(navigator.canShare && navigator.canShare({ files: [photo] }));
    compare.value = 50;
    updateCompare();
    shotDialog.showModal();
  }, 'image/jpeg', 0.92);
}

function updateCompare() {
  imgBefore.style.clipPath = `inset(0 ${100 - compare.value}% 0 0)`;
  divider.style.left = compare.value + '%';
}

document.getElementById('btnShot').addEventListener('click', takePhoto);
compare.addEventListener('input', updateCompare);
document.getElementById('btnCloseShot').addEventListener('click', () => shotDialog.close());

document.getElementById('btnDownload').addEventListener('click', () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(photo);
  link.download = photo.name;
  link.click();
});

// En el iPhone, desde aquí se puede "Guardar imagen"
btnShare.addEventListener('click', () => navigator.share({ files: [photo] }).catch(() => {}));

// Mantener pulsado "Antes" oculta el tatuaje
const btnBefore = document.getElementById('btnBefore');
btnBefore.addEventListener('pointerdown', () => { overlay.style.opacity = 0; });
['pointerup', 'pointerleave', 'pointercancel'].forEach(name =>
  btnBefore.addEventListener(name, () => { overlay.style.opacity = 1; }));

/* ---------- Seguimiento ----------
   Piel: js/flow.js · Mano y antebrazo: js/tracking.js (MediaPipe) */
const tracker = new window.SkinTracker();
const frameCanvas = document.createElement('canvas');
const status = document.getElementById('status');
const hudTop = document.getElementById('hudTop');
const modeButtons = { manual: 'btnManual', skin: 'btnFollow', hand: 'btnHand', arm: 'btnArm' };
let mode = 'manual';
let ready = false;  // ¿está cargado MediaPipe?
let anchor = null;  // última posición conocida de la mano o el brazo
let lastTime = -1;

async function setMode(value) {
  mode = value;
  anchor = null;
  ready = false;
  tracker.reset();
  Object.entries(modeButtons).forEach(([name, id]) =>
    document.getElementById(id).classList.toggle('active', name === value));
  status.textContent = value === 'skin' ? 'Mueve el brazo despacio' : '';
  if (value !== 'hand' && value !== 'arm') return;

  status.textContent = 'Cargando… la primera vez tarda';
  try {
    await window.BodyTracking.load(value);
    if (mode !== value) return; // han cambiado de modo mientras cargaba
    ready = true;
    status.textContent = value === 'hand' ? 'Enseña la mano' : 'Enseña la mano y el antebrazo';
  } catch (error) {
    console.warn(error);
    if (mode !== value) return;
    setMode('skin');
    status.textContent = 'No se pudo cargar. Usando Piel';
  }
}

// Copia del vídeo igual a como se ve en pantalla
function currentFrame() {
  frameCanvas.width = overlay.width;
  frameCanvas.height = overlay.height;
  const g = frameCanvas.getContext('2d');
  const k = Math.max(overlay.width / video.videoWidth, overlay.height / video.videoHeight);
  const w = video.videoWidth * k;
  const h = video.videoHeight * k;
  if (facing === 'user') { g.translate(overlay.width, 0); g.scale(-1, 1); }
  g.drawImage(video, (overlay.width - w) / 2, (overlay.height - h) / 2, w, h);
  return frameCanvas;
}

// Mueve, gira y escala todos los tatuajes a la vez
function moveAll(move, angle, scale) {
  position = move(position.x, position.y);
  followAngle += angle;
  followScale *= scale;
  others.forEach(t => {
    t.position = move(t.position.x, t.position.y);
    t.followAngle += angle;
    t.followScale *= scale;
  });
}

function followSkin() {
  const radius = Math.max(Number(sizeInput.value) * followScale * 0.9, 60);
  const result = tracker.update(currentFrame(), position, radius);
  if (result.ok) {
    moveAll(result.move, result.angle, result.scale);
    status.textContent = 'Siguiendo tu piel';
    draw();
  } else if (result.points < 6) {
    status.textContent = 'Acércate o busca más luz';
  }
}

function followBody() {
  const found = window.BodyTracking.detect(mode, currentFrame());
  if (!found) {
    status.textContent = mode === 'hand' ? 'Enseña la mano' : 'Enseña la mano y el antebrazo';
    return;
  }
  status.textContent = mode === 'hand' ? 'Siguiendo tu mano' : 'Siguiendo tu antebrazo';
  if (!anchor) {
    // primera vez: coloca el tatuaje seleccionado sobre la mano o el brazo
    anchor = found;
    position = { x: found.x, y: found.y };
    followAngle = found.angle - Number(rotationInput.value) * Math.PI / 180;
    followScale = found.size * (mode === 'hand' ? 0.75 : 0.36) / Number(sizeInput.value);
    draw();
    return;
  }
  // suavizado para que no tiemble
  const old = anchor;
  const turn = Math.atan2(Math.sin(found.angle - old.angle), Math.cos(found.angle - old.angle));
  anchor = {
    x: old.x + (found.x - old.x) * 0.5,
    y: old.y + (found.y - old.y) * 0.5,
    angle: old.angle + turn * 0.5,
    size: old.size + (found.size - old.size) * 0.25
  };
  const angle = anchor.angle - old.angle;
  const scale = anchor.size / old.size;
  const cos = Math.cos(angle) * scale, sin = Math.sin(angle) * scale;
  moveAll((x, y) => ({
    x: anchor.x + cos * (x - old.x) - sin * (y - old.y),
    y: anchor.y + sin * (x - old.x) + cos * (y - old.y)
  }), angle, scale);
  draw();
}

function followLoop() {
  requestAnimationFrame(followLoop);
  hudTop.hidden = hud.hidden;
  if (mode === 'manual' || overlay.hidden || deleted || !position || !video.videoWidth) return;
  if (last) { tracker.reset(); return; }          // mientras arrastras, no seguir
  if (video.currentTime === lastTime) return;     // todavía no hay imagen nueva
  lastTime = video.currentTime;
  if (mode === 'skin') followSkin();
  else if (ready) followBody();
}
followLoop();

Object.entries(modeButtons).forEach(([name, id]) =>
  document.getElementById(id).addEventListener('click', () => setMode(name)));
document.getElementById('btnExit').addEventListener('click', () => setMode('manual'));
document.getElementById('btnSwitch').addEventListener('click', () => { tracker.reset(); anchor = null; });

/* ---------- Tus propios diseños ---------- */
// Se guardan en el propio móvil (localStorage), no se suben a ningún sitio
const STORE = 'inktry-mis-disenos';
let myDesigns = [];
try { myDesigns = JSON.parse(localStorage.getItem(STORE)) || []; } catch (e) { myDesigns = []; }

function saveDesigns() {
  try { localStorage.setItem(STORE, JSON.stringify(myDesigns)); return true; }
  catch (e) { return false; }
}

// Botón para añadir la opción "Original" (conserva los colores del dibujo)
const originalButton = document.createElement('button');
originalButton.className = 'swatch original';
originalButton.textContent = 'Original';
originalButton.dataset.color = 'original';
originalButton.addEventListener('click', () => setColor('original'));
swatches.appendChild(originalButton);

// Reduce la imagen y, si no tiene transparencia, quita el fondo claro
function prepareDesign(image) {
  const k = Math.min(1, 700 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.naturalWidth * k);
  canvas.height = Math.round(image.naturalHeight * k);
  const g = canvas.getContext('2d');
  g.drawImage(image, 0, 0, canvas.width, canvas.height);
  const data = g.getImageData(0, 0, canvas.width, canvas.height);
  const d = data.data;
  let transparent = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) transparent++;
  if (transparent < d.length / 4 * 0.02) {
    for (let i = 0; i < d.length; i += 4) {
      const light = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      d[i + 3] = Math.max(0, Math.min(255, (235 - light) * 1.6));
    }
    g.putImageData(data, 0, 0);
  }
  return canvas.toDataURL('image/png');
}

function useDesign(src) {
  deleted = false;
  tattoo.src = src;
  setColor('original');
}

function showMine() {
  chips.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.id === 'mine'));
  grid.innerHTML = '';
  if (!myDesigns.length) grid.innerHTML = '<p class="empty">Aún no has subido diseños.</p>';
  myDesigns.forEach((design, index) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = '<button class="try"><div class="thumb"><img alt=""></div><span></span></button><button class="add" aria-label="Borrar">✕</button>';
    card.querySelector('img').src = design.src;
    card.querySelector('span').textContent = design.name;
    card.querySelector('.try').addEventListener('click', () => useDesign(design.src));
    card.querySelector('.add').addEventListener('click', () => {
      myDesigns.splice(index, 1);
      saveDesigns();
      showMine();
    });
    grid.appendChild(card);
  });
}

const mineChip = document.createElement('button');
mineChip.textContent = 'Mis diseños';
mineChip.dataset.id = 'mine';
mineChip.addEventListener('click', showMine);
chips.prepend(mineChip);

document.getElementById('fileDesign').addEventListener('change', event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    const src = prepareDesign(image);
    URL.revokeObjectURL(url);
    myDesigns.unshift({ name: file.name.replace(/\.[^.]+$/, ''), src });
    if (!saveDesigns()) alert('No queda espacio para guardar el diseño. Puedes usarlo ahora, o borrar otros.');
    useDesign(src);
    showMine();
  };
  image.onerror = () => alert('No se pudo leer esa imagen.');
  image.src = url;
});

/* ---------- Varios tatuajes y eliminar ---------- */
// Guarda todos los datos del tatuaje seleccionado
function snapshot() {
  return {
    image: tattoo, canvas: tinted(), position: { ...position }, color,
    size: Number(sizeInput.value), rotation: Number(rotationInput.value),
    opacity: Number(opacityInput.value), followScale, followAngle
  };
}

// Convierte un tatuaje guardado en el seleccionado
function restore(t) {
  tattoo = t.image;
  tattoo.onload = draw;
  position = { ...t.position };
  sizeInput.value = t.size;
  rotationInput.value = t.rotation;
  opacityInput.value = t.opacity;
  followScale = t.followScale;
  followAngle = t.followAngle;
  setColor(t.color); // también vuelve a dibujar
}

function isInside(t, x, y) {
  const dx = x - t.position.x, dy = y - t.position.y;
  const angle = -(t.rotation * Math.PI / 180 + t.followAngle);
  const width = t.size * t.followScale;
  const height = width * t.canvas.height / t.canvas.width;
  return Math.abs(dx * Math.cos(angle) - dy * Math.sin(angle)) <= width / 2 &&
         Math.abs(dx * Math.sin(angle) + dy * Math.cos(angle)) <= Math.max(height / 2, 20);
}

function selectAt(event) {
  if (deleted || !position || !tattoo.naturalWidth) return;
  const box = overlay.getBoundingClientRect();
  const x = event.clientX - box.left, y = event.clientY - box.top;
  const current = snapshot();
  if (isInside(current, x, y)) return;
  for (let i = others.length - 1; i >= 0; i--) {
    if (isInside(others[i], x, y)) {
      const chosen = others.splice(i, 1)[0];
      others.push(current);
      restore(chosen);
      return;
    }
  }
}

document.getElementById('btnAdd').addEventListener('click', () => {
  if (deleted || !position || !tattoo.naturalWidth) {
    alert('Primero activa la cámara y coloca un tatuaje.');
    return;
  }
  others.push(snapshot());
  // copia nueva, un poco desplazada, lista para cambiarle el diseño
  const copy = new Image();
  copy.onload = draw;
  copy.src = tattoo.src;
  tattoo = copy;
  position = { x: position.x + 40, y: position.y + 40 };
});

document.getElementById('btnDelete').addEventListener('click', () => {
  if (deleted) return;
  if (others.length) restore(others.pop());
  else { deleted = true; draw(); }
});
