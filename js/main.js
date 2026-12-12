import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import { GemeloDigital } from './store.js'
import { SistemaCamaras, VistaCCTV } from './cctv.js'
import { Comprador } from './shoppers.js'
import { Analitica, fmt } from './analytics.js'
import { crearPortales } from './portals.js'
import { CARAS, PRODUCTOS, POPULARIDAD, PERIODOS, TIENDA } from './config.js'

// ------------------------------------------------------------------
//  DATIA V2 · Analítica espacial del shopper
// ------------------------------------------------------------------

const $ = (s) => document.querySelector(s)

// ------------------------------------------------------------ escena
const escenario = $('#escena')
const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.setClearColor(0x000000)
escenario.appendChild(renderer.domElement)

const labels = new CSS2DRenderer()
labels.domElement.className = 'labels'
escenario.appendChild(labels.domElement)

const scene = new THREE.Scene()
scene.fog = new THREE.Fog(0x000000, 18, 34)
const camara = new THREE.PerspectiveCamera(50, 1, 0.05, 100)
const controles = new OrbitControls(camara, labels.domElement)
controles.enableDamping = true
controles.dampingFactor = 0.08
controles.maxPolarAngle = Math.PI * 0.49
controles.minDistance = 1.2
controles.maxDistance = 26

const VISTA_GENERAL = { pos: new THREE.Vector3(-2.5, 10.5, 12.5), target: new THREE.Vector3(0.3, 0.4, 0) }
camara.position.copy(VISTA_GENERAL.pos)
controles.target.copy(VISTA_GENERAL.target)

const gemelo = new GemeloDigital(scene)
const camaras = new SistemaCamaras(scene)
const portales = crearPortales(scene)
const analitica = new Analitica()
const feed = new VistaCCTV($('#feed'), scene)

// ------------------------------------------------------------ estado
const estado = {
  compradores: [],
  objetivoPersonas: 3,
  velocidad: 1,
  pausa: false,
  periodo: 'dia',
  vuelo: null,
  webcam: null,
}

// ------------------------------------------- atención histórica
// Precarga la atención acumulada del periodo (hoy, semana, mes),
// concentrada en zonas calientes y a la altura de los ojos.
function precargarPeriodo(k) {
  gemelo.reiniciarAtencion()
  const mult = PERIODOS[k].mult
  if (!mult) return
  let s = 11
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
  const g = () => (r() + r() + r() - 1.5) / 1.5
  for (const f of gemelo.caras) {
    const pop = POPULARIDAD[PRODUCTOS[f.prods[0]].cat] || 30
    const eventos = Math.min(9000, Math.round(pop * pop * 0.09 * Math.sqrt(mult) * (f.largo / 4)))
    const peso = (pop * pop * mult) / Math.max(1, eventos) / 800
    const focos = Array.from({ length: 2 + Math.floor(r() * 2) }, () => ({ u: (r() - 0.5) * (f.largo - 0.6), v: 1.0 + r() * 0.6, w: 0.25 + r() * 0.5 }))
    for (let i = 0; i < eventos; i++) {
      let u, v
      if (r() < 0.62) {
        const fo = focos[Math.floor(r() * focos.length)]
        u = fo.u + g() * fo.w
        v = fo.v + g() * 0.25
      } else {
        u = (r() - 0.5) * f.largo
        v = 1.2 + g() * 0.55
      }
      u = THREE.MathUtils.clamp(u, -f.largo / 2, f.largo / 2 - 0.01)
      v = THREE.MathUtils.clamp(v, 0.1, f.alto - 0.02)
      gemelo.acumular(f, u, v, peso * (0.4 + r()), false)
    }
  }
  gemelo.pintarTodo()
}

// ----------------------------------------------------------- tamaño
function redimensionar() {
  const w = escenario.clientWidth
  const h = escenario.clientHeight
  renderer.setSize(w, h)
  labels.setSize(w, h)
  camara.aspect = w / h
  camara.updateProjectionMatrix()
}
window.addEventListener('resize', redimensionar)
new ResizeObserver(redimensionar).observe(escenario)
redimensionar()

// ------------------------------------------------------ vuelos de cámara
function volarA(pos, target) {
  estado.vuelo = { p0: camara.position.clone(), t0: controles.target.clone(), p1: pos.clone(), t1: target.clone(), k: 0 }
}
const fit = () => { estado.seguido = null; $('#btn-seguir').classList.remove('on'); volarA(VISTA_GENERAL.pos, VISTA_GENERAL.target) }

// Seguir a un comprador con la cámara (vista cercana como en la demo)
function seguir() {
  const lista = estado.compradores
  if (!lista.length) return
  const i = estado.seguido ? (lista.indexOf(estado.seguido) + 1) % lista.length : 0
  estado.seguido = lista[i]
  $('#btn-seguir').classList.add('on')
  const c = estado.seguido
  const atras = new THREE.Vector3(-Math.sin(c.yaw), 0, -Math.cos(c.yaw))
  volarA(c.pos.clone().addScaledVector(atras, 2.6).setY(2.6), c.pos.clone().setY(1.2))
}
function pov() {
  const c = camaras.sel
  const dir = c.mira.clone().sub(c.pos).normalize()
  volarA(c.pos.clone().addScaledVector(dir, 0.6), c.pos.clone().addScaledVector(dir, 4))
}

// --------------------------------------------------------------- UI
function segmentado(sel, alCambiar) {
  const el = $(sel)
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b))
    alCambiar(b.dataset.v)
  })
}

segmentado('#modo', (v) => {
  gemelo.setModo(v)
  $('#leyenda-calor').hidden = v !== 'calor'
})
segmentado('#periodo', (v) => {
  estado.periodo = v
  estado.waLeido = false
  analitica.setPeriodo(v)
  precargarPeriodo(v)
  actualizarPanel()
})
segmentado('#velocidad', (v) => { estado.velocidad = +v })

$('#menos').onclick = () => {
  estado.objetivoPersonas = Math.max(0, estado.objetivoPersonas - 1)
  $('#npersonas').textContent = estado.objetivoPersonas
  // Los compradores sobrantes terminan su visita y se van
  estado.compradores.slice(estado.objetivoPersonas).forEach((c) => { c.visitas = 0 })
}
$('#mas').onclick = () => { estado.objetivoPersonas = Math.min(8, estado.objetivoPersonas + 1); $('#npersonas').textContent = estado.objetivoPersonas }

const selCam = $('#sel-cam')
camaras.lista.forEach((c) => selCam.add(new Option(c.id, c.id)))
selCam.value = camaras.sel.id
selCam.onchange = () => camaras.seleccionar(selCam.value)
$('#btn-fit').onclick = fit
$('#btn-seguir').onclick = seguir
$('#btn-pov').onclick = pov
$('#btn-panel').onclick = () => document.body.classList.toggle('panel-cerrado')
$('#btn-feed').onclick = () => document.body.classList.toggle('feed-cerrado')

// Pose real desde la webcam (MediaPipe), se carga solo si se usa
$('#btn-webcam').onclick = async () => {
  if (estado.webcam) {
    estado.webcam.detener()
    estado.webcam = null
    $('#btn-webcam').classList.remove('on')
    estado.compradores.forEach((c) => { c.externo = null; c.etiquetaEl.classList.remove('live') })
    return
  }
  const btn = $('#btn-webcam')
  btn.classList.remove('pista')
  btn.classList.add('on')
  $('#webcam').hidden = false
  $('#webcam .webcam-msg').textContent = 'INICIANDO…'
  let cam
  try {
    const { PoseWebcam } = await import('./livecam.js')
    // Cada persona frente a la cámara controla a un comprador distinto,
    // con el mismo color de su esqueleto (P1 azul, P2 naranja, P3 verde, P4 rosa)
    cam = estado.webcam = new PoseWebcam($('#webcam'), (n, cabeza, color) => {
      if (cabeza && n >= estado.objetivoPersonas) {
        estado.objetivoPersonas = Math.min(8, n + 1)
        $('#npersonas').textContent = estado.objetivoPersonas
      }
      const c = estado.compradores[n]
      // Si la lista de compradores cambió, se libera al que controlaba antes
      const previo = estado.porPersona?.[n]
      if (previo && previo !== c) { previo.externo = null; previo.etiquetaEl.classList.remove('live') }
      ;(estado.porPersona ||= [])[n] = cabeza ? c : null
      if (!c) return
      c.externo = cabeza
      c.etiquetaEl.classList.toggle('live', !!cabeza)
      if (cabeza) c.etiquetaEl.style.setProperty('--live', color)
    })
    await cam.iniciar()
  } catch (e) {
    console.error(e)
    const txt = e && e.message ? e.message : 'No se pudo cargar el módulo de pose. Abre Datia con Abrir Datia.command.'
    if (cam) cam.fallo(txt)
    else { const m = $('#webcam .webcam-msg'); m.textContent = txt; m.classList.add('error') }
    estado.webcam = null
    btn.classList.remove('on')
  }
}

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'SELECT') return
  if (e.key === 'f' || e.key === 'F') fit()
  if (e.key === 't' || e.key === 'T') seguir()
  if (e.key === 'h' || e.key === 'H') $(`#modo button[data-v="${gemelo.modo === 'rgb' ? 'calor' : 'rgb'}"]`).click()
  if (e.key === ' ') { estado.pausa = !estado.pausa; e.preventDefault() }
  if (e.key === 'd' || e.key === 'D') demo.alternar()
  if (e.key === 'Escape') demo.detener()
  const n = parseInt(e.key, 10)
  if (n >= 1 && n <= camaras.lista.length) { selCam.value = camaras.lista[n - 1].id; selCam.onchange() }
})

// ------------------------------------------------------------- panel
function nivelOjos() {
  let total = 0, ojos = 0
  for (const f of gemelo.caras) {
    for (let k = 0; k < f.atencion.length; k++) {
      const v = (k % f.nv) * 0.1
      total += f.atencion[k]
      if (v >= 1.0 && v < 1.6) ojos += f.atencion[k]
    }
  }
  return total ? (ojos / total) * 100 : 0
}

function actualizarPanel() {
  const k = analitica.kpis()
  $('#k-visit').textContent = k.visitantes
  $('#k-miradas').textContent = k.miradas
  $('#k-conv').textContent = k.conversion
  $('#k-dwell').textContent = k.dwell
  $('#k-etq').textContent = PERIODOS[estado.periodo].etiqueta

  // Atención por góndola
  const caras = gemelo.resumenCaras()
  const total = caras.reduce((s, c) => s + c.total, 0) || 1
  const top = [...caras].sort((a, b) => b.total - a.total)
  $('#zonas').innerHTML = top.map((c) => {
    const pct = (c.total / total) * 100
    return `<div class="bar"><span class="bar-n">${c.nombre}</span><span class="bar-t"><i style="width:${pct.toFixed(1)}%"></i></span><span class="bar-v">${pct.toFixed(1)}%</span></div>`
  }).join('')

  // Embudo por producto
  const lista = analitica.lista().sort((a, b) => b.obs - a.obs).slice(0, 10)
  $('#tabla').innerHTML = lista.map((p) => {
    const tono = p.conv >= 60 ? 'ok' : p.conv >= 35 ? 'mid' : 'low'
    return `<tr><td>${p.n}<small>${p.cat}</small></td><td>${fmt(p.obs)}</td><td>${fmt(p.tom)}</td><td>${fmt(p.com)}</td><td><b class="${tono}">${p.conv.toFixed(0)}%</b></td></tr>`
  }).join('')

  const recs = analitica.recomendaciones(caras, nivelOjos())
  $('#recs').innerHTML = recs.map((r) => `<li class="${r.tono}">${r.txt}</li>`).join('')

  // Resumen: lo que se mira y no se vende, y las acciones de la semana
  const perdidos = perdidosTop()
  $('#perdidos').innerHTML = perdidos.map((p, i) => {
    const tom = (p.tom / p.obs) * 100, com = (p.com / p.obs) * 100
    return `<div class="perdido"><span class="perdido-n">${i + 1}</span><div class="perdido-c">
      <div class="perdido-t"><b>${p.n}</b><span>${fmt(p.obs - p.com)} miradas sin compra</span></div>
      <div class="embudo" title="Miradas, tomados y comprados"><i class="e-obs"></i><i class="e-tom" style="width:${tom.toFixed(0)}%"></i><i class="e-com" style="width:${com.toFixed(0)}%"></i></div>
      <small>${fmt(p.obs)} miradas · ${fmt(p.tom)} tomados · ${fmt(p.com)} comprados · <b class="low">${p.conv.toFixed(0)}%</b></small>
    </div></div>`
  }).join('')
  const acciones = accionesSemana(perdidos, recs)
  $('#acciones').innerHTML = acciones.map((a) => `<li>${a}</li>`).join('')
  $('#wa-msg').innerHTML = mensajeWhatsApp(k, perdidos, acciones)
}

// Productos con más miradas que no terminaron en compra
function perdidosTop() {
  return analitica.lista().filter((p) => p.obs > 0)
    .sort((a, b) => (b.obs - b.com) - (a.obs - a.com)).slice(0, 3)
}

// Tres acciones concretas en lenguaje simple
function accionesSemana(perdidos, recs) {
  const out = perdidos.slice(0, 2).map((p) => {
    if (p.tom / p.obs < 0.42) return `Mejora la presentación de <b>${p.n}</b> o revisa su precio. Lo miran pero casi no lo toman.`
    if (p.com / Math.max(1, p.tom) < 0.75) return `Revisa el precio de <b>${p.n}</b>. Lo toman pero muchos lo devuelven a la góndola.`
    return `Ubica <b>${p.n}</b> a la altura de los ojos, entre 1.0 y 1.6 m, para que más miradas terminen en compra.`
  })
  const fria = recs.find((r) => r.tono === 'azul')
  if (fria) out.push(fria.txt)
  return out.slice(0, 3)
}

const CUANDO = { live: 'en vivo', dia: 'de hoy', semana: 'de esta semana', mes: 'de este mes' }
function mensajeWhatsApp(k, perdidos, acciones) {
  const nombre = TIENDA.nombre.split(' ').slice(-2, -1)[0] || 'dueño'
  const lista = perdidos.map((p, i) => `${i + 1}. ${p.n}, ${fmt(p.obs)} miradas y solo ${fmt(p.com)} compras`).join('<br>')
  const acc = acciones.map((a) => `• ${a.replace(/<\/?b>/g, '*')}`).join('<br>')
  const hora = new Date().toTimeString().slice(0, 5)
  return `Hola ${nombre} 👋 Este es tu resumen Datia ${CUANDO[estado.periodo]}.<br><br>
    👀 <b>${k.visitantes}</b> visitantes y <b>${k.miradas}</b> miradas a tus productos.<br><br>
    ⚠️ <b>Se miran pero no se venden</b><br>${lista}<br><br>
    ✅ <b>Te recomendamos</b><br>${acc}<br><br>
    🔒 Tu video no salió de tu local.<span class="wa-hora">${hora} <i id="wa-check" class="${estado.waLeido ? 'leido' : ''}">${estado.waLeido ? '✓✓' : '✓'}</i></span>`
}

// Pestañas del panel
$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (b) abrirPestana(b.dataset.tab)
})
function abrirPestana(t) {
  document.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x.dataset.tab === t))
  document.querySelectorAll('#panel .tab').forEach((x) => { x.hidden = x.dataset.tab !== t })
  document.body.classList.remove('panel-cerrado')
}
$('#wa-enviar').onclick = () => {
  const b = $('#wa-enviar')
  b.textContent = 'ENVIANDO…'
  setTimeout(() => {
    estado.waLeido = true
    actualizarPanel()
    b.textContent = '✓ RESUMEN ENVIADO (SIMULADO)'
    setTimeout(() => { b.textContent = 'ENVIAR RESUMEN DE PRUEBA' }, 2500)
  }, 900)
}

// ------------------------------------------------------------ modo demo
// Recorre solo los pasos del guion de la exposición, unos 90 segundos.
const pulsar = (sel) => $(sel).click()
const PASOS = [
  { s: 13, txt: 'Este es el gemelo digital del minimarket, creado con un celular. Las cuatro cámaras de seguridad que el dueño ya tiene están ubicadas en el mapa.',
    ir: () => { pulsar('#modo button[data-v="rgb"]'); pulsar('#periodo button[data-v="dia"]'); fit(); abrirPestana('resumen') } },
  { s: 15, txt: 'Cada cliente se detecta de forma anónima. Vemos su postura, el cono de su mirada y una etiqueta sin identidad, solo con altura y nivel de confianza.',
    ir: () => { if (estado.objetivoPersonas < 4) { estado.objetivoPersonas = 4; $('#npersonas').textContent = 4 } seguirCuandoHaya() } },
  { s: 15, txt: 'En modo atención, los estantes se pintan de azul a rojo según cuánto los miran los clientes. Aquí vemos la semana completa.',
    ir: () => { fit(); pulsar('#modo button[data-v="calor"]'); pulsar('#periodo button[data-v="semana"]') } },
  { s: 13, txt: 'El mismo cliente se sigue entre varias cámaras sin reconocer su rostro. El video se procesa dentro del local y no se guardan imágenes.',
    ir: () => { pulsar('#modo button[data-v="rgb"]'); selCam.value = camaras.lista[0].id; selCam.onchange(); pov() } },
  { s: 17, txt: 'El dueño ve primero lo importante. Los productos que más se miran pero no se venden, y tres acciones concretas para la semana.',
    ir: () => { fit(); abrirPestana('resumen'); $('#panel').scrollTop = 0; resaltar('.destacado') } },
  { s: 17, txt: 'Y cada lunes recibe este mismo resumen por WhatsApp, sin entrar a ninguna plataforma. Datia no compite contra otras cámaras, compite contra la intuición.',
    ir: () => { abrirPestana('whatsapp'); setTimeout(() => $('#wa-enviar').click(), 2500) } },
]
// Si aún no entró ningún cliente, espera a que aparezca para seguirlo
function seguirCuandoHaya(intentos = 8) {
  if (estado.compradores.length) seguir()
  else if (intentos > 0 && demo.activo) setTimeout(() => seguirCuandoHaya(intentos - 1), 1000)
}
function resaltar(sel) {
  const el = $(sel)
  el.classList.remove('brillo'); void el.offsetWidth; el.classList.add('brillo')
}
const demo = {
  activo: false, i: 0, t: 0,
  alternar() { this.activo ? this.detener() : this.iniciar() },
  iniciar() {
    this.activo = true
    document.body.classList.add('en-demo')
    $('#btn-demo').classList.add('on')
    $('#btn-demo').textContent = '■ DETENER DEMO'
    $('#demo-caja').hidden = false
    this.ir(0)
  },
  ir(i) {
    this.i = i; this.t = 0
    $('#demo-n').textContent = `PASO ${i + 1} DE ${PASOS.length}`
    $('#demo-txt').textContent = PASOS[i].txt
    PASOS[i].ir()
  },
  tick(dt) {
    if (!this.activo) return
    this.t += dt
    const total = PASOS.reduce((a, p) => a + p.s, 0)
    const hecho = PASOS.slice(0, this.i).reduce((a, p) => a + p.s, 0) + Math.min(this.t, PASOS[this.i].s)
    $('#demo-prog').style.width = `${(hecho / total) * 100}%`
    if (this.t >= PASOS[this.i].s) {
      if (this.i + 1 < PASOS.length) this.ir(this.i + 1)
      else this.detener()
    }
  },
  detener() {
    if (!this.activo) return
    this.activo = false
    document.body.classList.remove('en-demo')
    $('#btn-demo').classList.remove('on')
    $('#btn-demo').textContent = '▶ MODO DEMO'
    $('#demo-caja').hidden = true
    pulsar('#periodo button[data-v="dia"]')
    abrirPestana('resumen')
    fit()
  },
}
$('#btn-demo').onclick = () => demo.alternar()
$('#demo-salir').onclick = () => demo.detener()

// ------------------------------------------------------------- bucle
const reloj = new THREE.Clock()
let tPanel = 0, tCalor = 0, tSpawn = 1.5

function hud() {
  const tracked = estado.compradores.filter((c) => c.camsVisibles > 0).length
  $('#h-cams').textContent = `${camaras.lista.length} CÁMARAS`
  $('#h-tracked').textContent = `${tracked} DETECTADOS`
  $('#h-portals').textContent = `${portales.length} MARCADORES`
  $('#reloj').textContent = new Date().toTimeString().slice(0, 8)
}

function bucle() {
  requestAnimationFrame(bucle)
  paso(Math.min(0.05, reloj.getDelta()))
}

function paso(dtReal) {
  const dt = estado.pausa ? 0 : dtReal * estado.velocidad

  if (dt > 0) {
    // Mantener la cantidad de personas en tienda
    tSpawn -= dt
    const vivos = estado.compradores.length
    if (vivos < estado.objetivoPersonas && tSpawn <= 0) {
      estado.compradores.push(new Comprador(scene, gemelo, camaras, analitica))
      tSpawn = 2 + Math.random() * 3
    }
    const sub = Math.ceil(estado.velocidad / 4)
    for (let i = 0; i < sub; i++) estado.compradores.forEach((c) => c.update(dt / sub))
    estado.compradores = estado.compradores.filter((c) => {
      if (c.vivo) return true
      c.destruir()
      return false
    })
  }

  gemelo.actualizar(dtReal)
  tCalor += dtReal
  if (gemelo.modo === 'calor' && tCalor > 0.35) { gemelo.pintarTodo(); tCalor = 0 }

  tPanel += dtReal
  if (tPanel > 1) { actualizarPanel(); hud(); tPanel = 0 }
  demo.tick(dtReal)

  // La cámara acompaña al comprador seguido conservando el ángulo
  const s = estado.seguido
  if (s && !s.vivo) fit()
  else if (s && !estado.vuelo) {
    const nuevo = s.pos.clone().setY(1.2)
    const delta = nuevo.clone().sub(controles.target).multiplyScalar(Math.min(1, dtReal * 3))
    controles.target.add(delta)
    camara.position.add(delta)
  }

  if (estado.vuelo) {
    const v = estado.vuelo
    v.k = Math.min(1, v.k + dtReal * 1.1)
    const e = v.k < 0.5 ? 4 * v.k ** 3 : 1 - (-2 * v.k + 2) ** 3 / 2
    camara.position.lerpVectors(v.p0, v.p1, e)
    controles.target.lerpVectors(v.t0, v.t1, e)
    if (v.k >= 1) estado.vuelo = null
  }

  controles.update()
  renderer.render(scene, camara)
  labels.render(scene, camara)
  if (!document.body.classList.contains('feed-cerrado')) feed.render(camaras.sel)
}

precargarPeriodo(estado.periodo)
actualizarPanel()
hud()
bucle()
aplicarVistaDesdeURL()
terminarArranque()

// Permite abrir la app en una vista concreta, útil para grabar el video:
// ?vista=calor&periodo=semana&pestana=whatsapp&sinarranque=1&sinpanel=1
function aplicarVistaDesdeURL() {
  const q = new URLSearchParams(location.search)
  if (q.get('vista')) pulsar(`#modo button[data-v="${q.get('vista') === 'calor' ? 'calor' : 'rgb'}"]`)
  if (q.get('periodo')) pulsar(`#periodo button[data-v="${q.get('periodo')}"]`)
  if (q.get('pestana')) abrirPestana(q.get('pestana'))
  if (q.get('sinpanel')) document.body.classList.add('panel-cerrado')
  if (q.get('sinarranque') && window.arranque) {
    window.arranque.t0 = -1e9
    $('#arranque').style.transition = 'none'
    document.querySelectorAll('#escena > canvas, .labels, .hud, .feed, #panel').forEach((e) => { e.style.transition = 'none' })
  }
}

// Cierra la pantalla de arranque con una transición suave (mínimo 2,6 s
// para que la animación del logo se vea completa)
function terminarArranque() {
  const a = window.arranque
  if (!a || a.listo) return
  const espera = Math.max(0, 2600 - (performance.now() - a.t0))
  setTimeout(() => {
    a.listo = true
    clearTimeout(a.timer)
    $('#arr-prog').style.width = '100%'
    $('#arr-estado').textContent = 'Listo'
    setTimeout(() => {
      $('#arranque').classList.add('fuera')
      document.body.classList.remove('arrancando')
    }, 450)
  }, espera)
}

// Acceso desde la consola para depurar
window.datia = { gemelo, camaras, analitica, estado, camara, controles, seguir, paso, demo, CARAS, TIENDA }
