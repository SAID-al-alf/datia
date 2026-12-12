import { PoseLandmarker, FilesetResolver } from '../vendor/mediapipe/vision_bundle.mjs'

// ------------------------------------------------------------------
//  LABORATORIO DE DATIA · prueba con un video grabado
//  Sección aparte: no toca la app. Usa la misma IA de pose que
//  "Probar con mi cámara" (MediaPipe, archivos locales de vendor/).
//  1. ANALIZAR recorre el video cuadro por cuadro y guarda lo detectado.
//  2. REPRODUCIR lo muestra sincronizado: esqueletos, mirada, calor.
// ------------------------------------------------------------------

const WASM = new URL('../vendor/mediapipe/wasm', import.meta.url).href
const MODELO = new URL('../vendor/mediapipe/pose_landmarker_full.task', import.meta.url).href
const VIDEO_PRUEBA = 'videos/prueba_supermercado.mp4'
const FPS = 30 // cuadros analizados por segundo de video
const COLORES = ['#7fd0ff', '#ffb347', '#7ee08a', '#ff7eb6', '#c9a7ff', '#ffe27a']
const CONEXIONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]]

// ------------------------------------------------ zonas del video de prueba
// Medidas sobre el video de prueba (coordenadas de una imagen de 960 x 540).
// Solo se usan con ese video: con otro video se muestra solo el mapa de calor.
const arriba = (x) => 148 + ((x - 250) / 700) * (75 - 148)
const abajo = (x) => {
  const p = [[250, 268], [420, 445], [800, 500], [960, 520]]
  for (let i = 1; i < p.length; i++) if (x <= p[i][0]) return p[i - 1][1] + ((x - p[i - 1][0]) / (p[i][0] - p[i - 1][0])) * (p[i][1] - p[i - 1][1])
  return 520
}
function franja(x0, x1) {
  const pts = []
  for (let x = x0; x <= x1; x += 10) pts.push([x / 960, arriba(x) / 540])
  for (let x = x1; x >= x0; x -= 10) pts.push([x / 960, abajo(x) / 540])
  return pts
}
const ZONAS_PRUEBA = [
  { nombre: 'Góndola derecha · fondo', poli: franja(250, 470) },
  { nombre: 'Góndola derecha · centro', poli: franja(470, 700) },
  { nombre: 'Góndola derecha · frente', poli: franja(700, 960) },
  { nombre: 'Exhibidor izquierdo', poli: [[0, 215 / 540], [95 / 960, 215 / 540], [150 / 960, 1], [0, 1]] },
]

function dentro([x, y], poli) {
  let d = false
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const [xi, yi] = poli[i], [xj, yj] = poli[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d
  }
  return d
}

// Filtro One Euro, el mismo de la app (Casiez et al., 2012)
class OneEuro {
  constructor(minCorte = 1.5, beta = 12) { this.minCorte = minCorte; this.beta = beta; this.x = null; this.dx = 0; this.t = 0 }
  static alfa(c, dt) { const tau = 1 / (2 * Math.PI * c); return 1 / (1 + tau / dt) }
  filtrar(x, t) {
    if (this.x === null) { this.x = x; this.t = t; return x }
    const dt = Math.max(1e-3, (t - this.t) / 1000)
    this.t = t
    this.dx += OneEuro.alfa(1, dt) * ((x - this.x) / dt - this.dx)
    this.x += OneEuro.alfa(this.minCorte + this.beta * Math.abs(this.dx), dt) * (x - this.x)
    return this.x
  }
}

// ------------------------------------------------ estado
const $ = (id) => document.getElementById(id)
const lienzo = $('lienzo')
const g = lienzo.getContext('2d')
const video = document.createElement('video')
video.muted = true
video.playsInline = true
video.preload = 'auto'
let zonas = ZONAS_PRUEBA
let cuadros = [] // por cuadro: lista de personas detectadas
let personas = new Map() // id → estadísticas
let pose = null
let calor = null // grilla de calor acumulada hasta calorHasta
let calorHasta = -1
const CW = 240, CH = 135
const calorImg = document.createElement('canvas')
calorImg.width = CW
calorImg.height = CH
const pix = document.createElement('canvas')
pix.width = 10
pix.height = 10

function cargarVideo(src, esPrueba) {
  cuadros = []
  personas = new Map()
  zonas = esPrueba ? ZONAS_PRUEBA : []
  video.src = src
  $('reproducir').disabled = true
  $('exportar').disabled = true
  $('aviso').hidden = false
  $('o-zonas').disabled = !esPrueba
  return new Promise((r) => video.addEventListener('loadeddata', r, { once: true })).then(() => {
    lienzo.width = video.videoWidth
    lienzo.height = video.videoHeight
    calor = new Float32Array(CW * CH)
    calorHasta = -1
    dibujar()
    pintarResumen()
  })
}

// ------------------------------------------------ seguimiento de personas
let slots = []
function slotNuevo(id) {
  return { id, c: [0, 0], visto: -1e9, cuenta: 0, fx: Array.from({ length: 33 }, () => new OneEuro()), fy: Array.from({ length: 33 }, () => new OneEuro()) }
}
let siguienteId = 1
function asignar(lista, t) {
  const centro = (lm) => [(lm[11].x + lm[12].x) / 2, (lm[11].y + lm[12].y) / 2]
  // basta con ver bien los hombros: así también cuenta a quien está de espaldas
  const nitida = (lm) => Math.min(lm[11].visibility ?? 1, lm[12].visibility ?? 1) >= 0.5
  const recientes = slots.filter((s) => t - s.visto < 600)
  const dets = lista.filter(nitida).map((lm) => ({ lm, c: centro(lm), slot: null }))
  const pares = []
  for (const s of recientes) for (const d of dets) {
    const dd = Math.hypot(s.c[0] - d.c[0], s.c[1] - d.c[1])
    if (dd < 0.15) pares.push([dd, s, d])
  }
  pares.sort((a, b) => a[0] - b[0])
  const usadas = new Set()
  for (const [, s, d] of pares) if (!usadas.has(s) && !d.slot) { usadas.add(s); d.slot = s }
  const out = []
  for (const d of dets) {
    if (!d.slot) { d.slot = slotNuevo(siguienteId++); slots.push(d.slot) }
    const s = d.slot
    s.c = d.c
    s.visto = t
    s.cuenta++
    const lm = d.lm.map((p, i) => ({ x: s.fx[i].filtrar(p.x, t), y: s.fy[i].filtrar(p.y, t), v: p.visibility ?? 1 }))
    if (s.cuenta >= 3) out.push({ id: s.id, lm })
  }
  slots = slots.filter((s) => t - s.visto < 2000)
  return out
}

// Mirada aproximada, en dos casos:
//  · de frente: de las orejas hacia la nariz
//  · de espaldas (la nariz no se ve): hacia el lado al que gira la cabeza
// El rayo se prolonga hasta tocar una zona, sin contar el propio cuerpo.
function mirada(lm, W, H, cuerpos = []) {
  const P = (i) => [lm[i].x * W, lm[i].y * H]
  const n = P(0), oi = P(7), od = P(8), hi = P(11), hd = P(12)
  const e = [(oi[0] + od[0]) / 2, (oi[1] + od[1]) / 2]
  const sw = Math.max(40, Math.hypot(hi[0] - hd[0], hi[1] - hd[1]))
  const deEspaldas = (lm[0].v ?? 1) < 0.6
  let dx, dy
  if (deEspaldas) {
    const giro = (n[0] - e[0]) / sw
    if (Math.abs(giro) < 0.04) return null // mira de frente al pasillo: no se puede saber a qué estante
    // de espaldas la IA suele creer que la persona mira a la cámara y deja la
    // nariz al lado contrario, por eso el sentido se invierte
    dx = -Math.sign(giro)
    dy = 0.15
  } else {
    dx = n[0] - e[0]
    dy = n[1] - e[1]
    const l = Math.hypot(dx, dy)
    if (l < 2) return null
    dx /= l
    dy = dy / l + 0.12 // la gente mira un poco hacia abajo, a los estantes
  }
  // caja del propio cuerpo, para que el rayo no se cuente sobre la misma persona
  const xs = [7, 8, 11, 12, 23, 24].map((i) => lm[i].x * W), ys = [7, 8, 11, 12, 23, 24].map((i) => lm[i].y * H)
  const caja = [Math.min(...xs) - sw * 0.25, Math.min(...ys) - sw * 0.6, Math.max(...xs) + sw * 0.25, Math.max(...ys) + sw * 0.4]
  const cajas = [caja, ...cuerpos]
  const enCuerpo = (q) => cajas.some((c) => q[0] > c[0] && q[0] < c[2] && q[1] > c[1] && q[1] < c[3])
  const radio = Math.max(sw * 0.42, Math.hypot(n[0] - e[0], n[1] - e[1]) * 2.4)
  let fin = [e[0] + dx * sw * 2.5, e[1] + dy * sw * 2.5]
  let zona = -1
  for (let s = sw * 1.2; s < sw * 9; s += sw * 0.2) {
    const q = [e[0] + dx * s, e[1] + dy * s]
    if (q[0] < 0 || q[0] > W || q[1] < 0 || q[1] > H) break
    if (enCuerpo(q)) continue
    const z = zonas.findIndex((zz) => dentro([q[0] / W, q[1] / H], zz.poli))
    if (z >= 0) { zona = z; fin = q; break }
  }
  return { origen: e, fin, zona, radio, nariz: deEspaldas ? e : n }
}

// ------------------------------------------------ 1. analizar
async function cargarModelo() {
  if (pose) return
  $('estado').textContent = 'CARGANDO LA IA…'
  const vision = await FilesetResolver.forVisionTasks(WASM)
  const op = (delegate) => ({ baseOptions: { modelAssetPath: MODELO, delegate }, runningMode: 'IMAGE', numPoses: 6, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5 })
  try { pose = await PoseLandmarker.createFromOptions(vision, op('GPU')) } catch { pose = await PoseLandmarker.createFromOptions(vision, op('CPU')) }
}

function irA(t) {
  return new Promise((r) => {
    const listo = () => { clearTimeout(h); r() }
    const h = setTimeout(listo, 1500)
    video.addEventListener('seeked', listo, { once: true })
    video.currentTime = t
  })
}

async function analizar() {
  $('analizar').disabled = $('reproducir').disabled = $('exportar').disabled = true
  $('aviso').hidden = true
  video.pause()
  await cargarModelo()
  slots = []
  siguienteId = 1
  cuadros = []
  personas = new Map()
  const N = Math.floor(video.duration * FPS)
  const W = video.videoWidth, H = video.videoHeight
  const dt = 1 / FPS
  for (let i = 0; i < N; i++) {
    await irA(i / FPS + 0.001)
    const res = pose.detect(video)
    const lista = asignar(res.landmarks || [], (i / FPS) * 1000)
    // cajas de todas las personas: la mirada no se cuenta sobre el cuerpo de otra
    const cajaDe = (lm) => {
      const xs = [7, 8, 11, 12, 23, 24].map((k) => lm[k].x * W), ys = [7, 8, 11, 12, 23, 24, 25, 26].map((k) => lm[k].y * H)
      const m = Math.max(xs[3] - xs[2], xs[2] - xs[3], 40) * 0.3
      return [Math.min(...xs) - m, Math.min(...ys) - m * 2, Math.max(...xs) + m, Math.max(...ys)]
    }
    const fr = lista.map(({ id, lm }) => ({ id, lm, m: mirada(lm, W, H, lista.filter((o) => o.id !== id).map((o) => cajaDe(o.lm))) }))
    for (const p of fr) {
      if (!personas.has(p.id)) personas.set(p.id, { id: p.id, desde: i, hasta: i, zonas: zonas.map(() => 0) })
      const st = personas.get(p.id)
      st.hasta = i
      if (p.m && p.m.zona >= 0) st.zonas[p.m.zona] += dt
    }
    cuadros.push(fr)
    if (i % 3 === 0) {
      $('estado').textContent = `ANALIZANDO ${Math.round((i / N) * 100)}%`
      $('tiempo').value = (i / N) * 1000
      dibujar(i)
      await new Promise((r) => setTimeout(r, 0))
    }
  }
  // se descartan detecciones de menos de medio segundo
  for (const [id, st] of personas) if ((st.hasta - st.desde) / FPS < 0.5) personas.delete(id)
  $('estado').textContent = `LISTO · ${personas.size} PERSONAS`
  $('analizar').disabled = $('reproducir').disabled = $('exportar').disabled = false
  pintarResumen()
  await irA(0)
  dibujar(0)
}

// ------------------------------------------------ 2. dibujar un cuadro
const color = (id) => COLORES[(id - 1) % COLORES.length]
const op = (id) => $(id).checked

function calorHastaCuadro(idx) {
  if (idx < calorHasta) { calor.fill(0); calorHasta = -1 }
  for (let i = calorHasta + 1; i <= idx && i < cuadros.length; i++) {
    for (const p of cuadros[i]) {
      if (!personas.has(p.id) || !p.m || p.m.zona < 0) continue
      const cx = (p.m.fin[0] / lienzo.width) * CW, cy = (p.m.fin[1] / lienzo.height) * CH
      for (let y = Math.max(0, Math.floor(cy - 8)); y < Math.min(CH, cy + 8); y++)
        for (let x = Math.max(0, Math.floor(cx - 8)); x < Math.min(CW, cx + 8); x++)
          calor[y * CW + x] += Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / 18)
    }
  }
  calorHasta = Math.max(calorHasta, Math.min(idx, cuadros.length - 1))
}

function rampa(t) {
  const c = [[37, 99, 235], [34, 211, 238], [250, 204, 21], [239, 68, 68]]
  const k = Math.min(0.999, t) * (c.length - 1), i = Math.floor(k), f = k - i
  return c[i].map((v, j) => v + (c[i + 1][j] - v) * f)
}

function pintarCalor() {
  let max = 0
  for (const v of calor) if (v > max) max = v
  if (max <= 0) return
  const cg = calorImg.getContext('2d')
  const img = cg.createImageData(CW, CH)
  for (let i = 0; i < calor.length; i++) {
    const t = calor[i] / Math.max(max, 8)
    if (t < 0.02) continue
    const [r, gg, b] = rampa(t)
    img.data.set([r, gg, b, Math.min(200, 60 + t * 200)], i * 4)
  }
  cg.putImageData(img, 0, 0)
  g.save()
  g.imageSmoothingEnabled = true
  g.globalAlpha = 0.8
  g.drawImage(calorImg, 0, 0, lienzo.width, lienzo.height)
  g.restore()
}

function dibujar(idx = Math.round(video.currentTime * FPS)) {
  const W = lienzo.width, H = lienzo.height
  if (!W) return
  g.drawImage(video, 0, 0, W, H)
  const fr = (cuadros[idx] || []).filter((p) => personas.size === 0 || personas.has(p.id))
  // rostros pixelados: no se muestra ni se guarda la cara de nadie
  if (op('o-rostros')) for (const p of fr) {
    if (!p.m) continue
    const [x, y] = p.m.nariz, r = p.m.radio
    const pg = pix.getContext('2d')
    pg.imageSmoothingEnabled = true
    pg.drawImage(video, x - r, y - r, r * 2, r * 2, 0, 0, pix.width, pix.height)
    g.save()
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.clip()
    g.imageSmoothingEnabled = false
    g.drawImage(pix, x - r, y - r, r * 2, r * 2)
    g.restore()
  }
  if (op('o-zonas')) for (const z of zonas) {
    g.save()
    g.strokeStyle = 'rgba(217,195,138,0.9)'; g.lineWidth = 3; g.setLineDash([12, 8])
    g.beginPath(); z.poli.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H))); g.closePath(); g.stroke()
    g.restore()
  }
  if (op('o-calor') && calor) { calorHastaCuadro(idx); pintarCalor() }
  for (const p of fr) {
    const c = color(p.id)
    const P = (i) => [p.lm[i].x * W, p.lm[i].y * H]
    if (op('o-mirada') && p.m) {
      const { origen: o, fin: f } = p.m
      const a = Math.atan2(f[1] - o[1], f[0] - o[0]), L = Math.hypot(f[0] - o[0], f[1] - o[1]), ab = 0.2
      g.save()
      g.fillStyle = c; g.globalAlpha = p.m.zona >= 0 ? 0.32 : 0.16
      g.beginPath(); g.moveTo(...o); g.lineTo(o[0] + Math.cos(a - ab) * L, o[1] + Math.sin(a - ab) * L); g.lineTo(o[0] + Math.cos(a + ab) * L, o[1] + Math.sin(a + ab) * L); g.closePath(); g.fill()
      if (p.m.zona >= 0) { g.globalAlpha = 1; g.beginPath(); g.arc(f[0], f[1], 9, 0, 7); g.fill() }
      g.restore()
    }
    if (op('o-esqueleto')) {
      g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 5
      for (const [a, b] of CONEXIONES) {
        if (p.lm[a].v < 0.4 || p.lm[b].v < 0.4) continue
        g.beginPath(); g.moveTo(...P(a)); g.lineTo(...P(b)); g.stroke()
      }
      for (const i of [11, 12, 13, 14, 15, 16, 23, 24]) if (p.lm[i].v >= 0.4) { const [x, y] = P(i); g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill() }
    }
    // etiqueta anónima sobre la cabeza
    const [hx, hy] = p.m ? p.m.nariz : P(0)
    const t = `#${String(100000 + p.id)}${op('o-mirada') && p.m && p.m.zona >= 0 ? ' · MIRA ' + zonas[p.m.zona].nombre.split('·').pop().trim().toUpperCase() : ''}`
    g.font = '600 22px "IBM Plex Mono", monospace'
    const tw = g.measureText(t).width + 16
    const ty = hy - (p.m ? p.m.radio : 60) - 40
    g.fillStyle = 'rgba(0,0,0,0.8)'; g.fillRect(hx - tw / 2, ty, tw, 32)
    g.strokeStyle = c; g.lineWidth = 2; g.strokeRect(hx - tw / 2, ty, tw, 32)
    g.fillStyle = c; g.fillText(t, hx - tw / 2 + 8, ty + 23)
  }
  // sello de privacidad
  g.font = '600 20px "IBM Plex Mono", monospace'
  const sello = 'DATIA · ANÓNIMO · SIN ROSTROS · SIN IMÁGENES GUARDADAS'
  const sw = g.measureText(sello).width + 20
  g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillRect(20, H - 56, sw, 36)
  g.fillStyle = '#7fd8a4'; g.fillText(sello, 30, H - 31)
}

// ------------------------------------------------ resumen
function pintarResumen() {
  const lista = [...personas.values()]
  const tot = zonas.map((_, z) => lista.reduce((a, p) => a + p.zonas[z], 0))
  const suma = tot.reduce((a, b) => a + b, 0)
  $('k-personas').textContent = cuadros.length ? lista.length : '–'
  $('k-tiempo').textContent = lista.length ? (lista.reduce((a, p) => a + (p.hasta - p.desde) / FPS, 0) / lista.length).toFixed(1) + ' s' : '–'
  $('k-total').textContent = lista.length ? lista.reduce((a, p) => a + (p.hasta - p.desde) / FPS, 0).toFixed(1) + ' s' : '–'
  $('k-max').textContent = cuadros.length ? Math.max(0, ...cuadros.map((f) => f.filter((p) => personas.has(p.id)).length)) : '–'
  $('zonas').innerHTML = zonas.length
    ? zonas.map((z, i) => `<div class="zona"><div class="fila">${z.nombre}<span>${tot[i].toFixed(1)} s · ${suma ? Math.round((tot[i] / suma) * 100) : 0}%</span></div><div class="pista"><i style="width:${suma ? (tot[i] / Math.max(...tot)) * 100 : 0}%"></i></div></div>`).join('')
    : '<p class="nota">Con un video propio no hay zonas marcadas. Se muestra el mapa de calor de las miradas.</p>'
  $('personas').innerHTML = lista.map((p) => {
    const z = p.zonas.indexOf(Math.max(...p.zonas))
    const mira = op('o-mirada') && zonas.length && p.zonas[z] > 0 ? ` · mira ${zonas[z].nombre.split('·').pop().trim()}` : ''
    return `<div class="persona"><i style="background:${color(p.id)}"></i>#${100000 + p.id}<span>${((p.hasta - p.desde) / FPS).toFixed(1)} s en el pasillo${mira}</span></div>`
  }).join('')
}

// ------------------------------------------------ 3. reproducir y exportar
function bucle() {
  dibujar()
  if (!video.paused && !video.ended) {
    $('tiempo').value = (video.currentTime / video.duration) * 1000
    requestAnimationFrame(bucle)
  } else {
    $('reproducir').textContent = '▶ REPRODUCIR'
  }
}
function reproducir() {
  if (!video.paused) { video.pause(); return }
  if (video.ended || video.currentTime >= video.duration - 0.05) video.currentTime = 0
  $('reproducir').textContent = '❚❚ PAUSA'
  video.play().then(() => requestAnimationFrame(bucle))
}

async function exportar() {
  const tipo = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t))
  if (!tipo) { $('estado').textContent = 'ESTE NAVEGADOR NO PUEDE EXPORTAR VIDEO'; return }
  const rec = new MediaRecorder(lienzo.captureStream(30), { mimeType: tipo, videoBitsPerSecond: 12e6 })
  const partes = []
  rec.ondataavailable = (e) => e.data.size && partes.push(e.data)
  rec.onstop = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(partes, { type: tipo }))
    a.download = 'datia_laboratorio.' + (tipo.includes('mp4') ? 'mp4' : 'webm')
    a.click()
    $('estado').textContent = 'VIDEO EXPORTADO'
  }
  await irA(0)
  calor.fill(0); calorHasta = -1
  rec.start()
  $('estado').textContent = 'GRABANDO…'
  video.addEventListener('ended', () => setTimeout(() => rec.stop(), 300), { once: true })
  reproducir()
}

// ------------------------------------------------ controles
$('analizar').onclick = () => analizar().catch((e) => {
  console.error(e)
  $('estado').textContent = 'NO SE PUDO ANALIZAR · ' + (e && e.message ? e.message : e)
  $('analizar').disabled = false
})
$('reproducir').onclick = reproducir
$('exportar').onclick = exportar
$('tiempo').oninput = async (e) => { video.pause(); await irA((e.target.value / 1000) * video.duration); dibujar() }
for (const id of ['o-esqueleto', 'o-mirada', 'o-calor', 'o-zonas', 'o-rostros']) $(id).onchange = () => { dibujar(); pintarResumen() }
$('archivo').onchange = (e) => {
  const f = e.target.files[0]
  if (!f) return
  cargarVideo(URL.createObjectURL(f), false)
  $('estado').textContent = 'VIDEO CARGADO · PULSA ANALIZAR'
}
video.addEventListener('pause', () => { $('reproducir').textContent = '▶ REPRODUCIR' })
// El video se carga completo en memoria: el servidor local no permite saltar
// dentro de un archivo, y sin eso el análisis no podría ir cuadro por cuadro.
$('estado').textContent = 'CARGANDO VIDEO…'
fetch(VIDEO_PRUEBA)
  .then((r) => r.blob())
  .then((b) => cargarVideo(URL.createObjectURL(b), true))
  .then(() => { $('estado').textContent = 'LISTO' })
// para revisar desde la consola
window.lab = { video, analizar, dibujar, get personas() { return personas }, get cuadros() { return cuadros } }
