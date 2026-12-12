import { PoseLandmarker, FilesetResolver } from '../vendor/mediapipe/vision_bundle.mjs'

// ------------------------------------------------------------------
//  POSE REAL CON WEBCAM — MediaPipe Pose Landmarker
//  Detecta tu esqueleto y estima el giro y la inclinación de tu cabeza.
//  Esa orientación controla al comprador #100006 dentro del gemelo
//  digital: si miras a la izquierda, su mirada recorre la góndola.
// ------------------------------------------------------------------

// Archivos locales en vendor/: la pose funciona sin internet
const WASM = new URL('../vendor/mediapipe/wasm', import.meta.url).href
// Modelo completo: más preciso que el ligero y en GPU va igual de rápido
const MODELO = new URL('../vendor/mediapipe/pose_landmarker_full.task', import.meta.url).href

// Hasta cuatro personas a la vez. La primera (principal) en azul.
const COLORES = ['#7fd0ff', '#ffb347', '#7ee08a', '#ff7eb6']
const MAX_PERSONAS = COLORES.length

// Filtro One Euro: quita el temblor cuando la persona está quieta y
// casi no agrega retraso cuando se mueve rápido (Casiez et al., 2012).
class OneEuro {
  constructor(minCorte = 1.2, beta = 0.02) { this.minCorte = minCorte; this.beta = beta; this.x = null; this.dx = 0; this.t = 0 }
  static alfa(corte, dt) { const tau = 1 / (2 * Math.PI * corte); return 1 / (1 + tau / dt) }
  filtrar(x, t) {
    if (this.x === null) { this.x = x; this.t = t; return x }
    const dt = Math.max(1e-3, (t - this.t) / 1000)
    this.t = t
    const dx = (x - this.x) / dt
    this.dx += OneEuro.alfa(1, dt) * (dx - this.dx)
    const corte = this.minCorte + this.beta * Math.abs(this.dx)
    this.x += OneEuro.alfa(corte, dt) * (x - this.x)
    return this.x
  }
}

// Una persona solo se muestra si se ve con claridad: nariz, orejas y hombros
const CLAVE = [0, 7, 8, 11, 12]
const CUADROS_PARA_CONFIRMAR = 3

const CONEXIONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [0, 7], [0, 8],
]

function motivoCamara(e) {
  switch (e && e.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'PERMISO DE CÁMARA DENEGADO.\nHaz clic en el ícono de cámara de la barra de direcciones, elige Permitir y vuelve a pulsar PROBAR CON MI CÁMARA. En macOS revisa también Ajustes del Sistema › Privacidad y seguridad › Cámara y activa tu navegador.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'NO SE ENCONTRÓ NINGUNA CÁMARA conectada.'
    case 'NotReadableError':
    case 'AbortError':
      return 'LA CÁMARA ESTÁ EN USO por otra aplicación (Zoom, Meet, FaceTime…). Ciérrala y vuelve a intentar.'
    default:
      return 'NO SE PUDO ABRIR LA CÁMARA (' + ((e && (e.name || e.message)) || e) + ').'
  }
}

export class PoseWebcam {
  constructor(contenedor, alMover) {
    this.cont = contenedor
    this.video = contenedor.querySelector('video')
    this.canvas = contenedor.querySelector('canvas')
    this.estadoEl = contenedor.querySelector('.feed-time')
    this.alMover = alMover
    this.activo = false
    // Un espacio por persona, cada uno con su color y su calibración
    this.slots = COLORES.map((_, n) => this._slotNuevo(n))
  }

  _slotNuevo(n) {
    return {
      n, c: [0, 0], visto: -1e9, activo: false, cuenta: 0, neutral: null, muestras: [],
      // un filtro por coordenada de cada punto del cuerpo, y otros para la cabeza
      fx: Array.from({ length: 33 }, () => new OneEuro(1.5, 12)),
      fy: Array.from({ length: 33 }, () => new OneEuro(1.5, 12)),
      fyaw: new OneEuro(0.8, 0.6),
      fpitch: new OneEuro(0.8, 0.6),
    }
  }

  // Suaviza los puntos detectados de una persona
  _suavizar(slot, lm, t) {
    return lm.map((p, i) => ({ x: slot.fx[i].filtrar(p.x, t), y: slot.fy[i].filtrar(p.y, t), visibility: p.visibility }))
  }

  mensaje(txt, error = false) {
    this.msgEl.textContent = txt
    this.msgEl.classList.toggle('error', error)
  }

  async iniciar() {
    this.msgEl = this.cont.querySelector('.webcam-msg')
    this.cont.hidden = false
    this.estadoEl.textContent = ''

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Este navegador no permite usar la cámara aquí. Abre Datia desde http://localhost:8123.')
    }

    // 1. Primero la cámara, para que el permiso aparezca de inmediato
    this.mensaje('SOLICITANDO PERMISO DE CÁMARA…\nAcepta el aviso del navegador')
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false })
    } catch (e) {
      throw new Error(motivoCamara(e))
    }
    this.video.srcObject = this.stream
    await this.video.play()

    // 2. Luego el modelo de pose (GPU y, si falla, CPU)
    this.mensaje('CARGANDO MODELO DE POSE…')
    const vision = await FilesetResolver.forVisionTasks(WASM)
    const opciones = (delegate) => ({ baseOptions: { modelAssetPath: MODELO, delegate }, runningMode: 'IMAGE', numPoses: MAX_PERSONAS, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5 })
    try {
      this.pose = await PoseLandmarker.createFromOptions(vision, opciones('GPU'))
    } catch (e) {
      console.warn('GPU no disponible, usando CPU', e)
      this.pose = await PoseLandmarker.createFromOptions(vision, opciones('CPU'))
    }

    this.mensaje('')
    this.activo = true
    this.estadoEl.textContent = 'CALIBRANDO · MIREN AL FRENTE'
    this._bucle()
  }

  // Deja visible el panel con el motivo del error
  fallo(txt) {
    this.detener(false)
    this.mensaje(txt, true)
  }

  detener(ocultar = true) {
    this.activo = false
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop())
    this.stream = null
    if (this.pose) this.pose.close()
    this.pose = null
    this._dibujar(null)
    if (ocultar) this.cont.hidden = true
  }

  _bucle() {
    if (!this.activo) return
    requestAnimationFrame(() => this._bucle())
    if (this.video.readyState < 2) return
    // Modo imagen: el detector busca personas en cada cuadro. En modo video
    // el modelo se queda siguiendo a la primera persona y no ve a las nuevas.
    const res = this.pose.detect(this.video)
    const personas = this._asignar(res.landmarks || [])
    this._dibujar(personas)
    if (!personas.length) { this.estadoEl.textContent = 'SIN PERSONAS'; return }

    const textos = []
    for (const per of personas) {
      const lm = per.lm   // ya suavizados en _asignar
      // Orientación de la cabeza a partir de nariz, orejas y ojos
      const nariz = lm[0], oi = lm[7], od = lm[8]
      const ancho = Math.abs(oi.x - od.x) || 0.001
      const yaw = (nariz.x - (oi.x + od.x) / 2) / ancho
      const pitch = (nariz.y - (oi.y + od.y) / 2) / ancho
      // Cada persona se calibra por separado mirando al frente
      if (!per.slot.neutral) {
        per.slot.muestras.push([yaw, pitch])
        if (per.slot.muestras.length >= 20) {
          const n = per.slot.muestras.length
          per.slot.neutral = per.slot.muestras.reduce((a, m) => [a[0] + m[0] / n, a[1] + m[1] / n], [0, 0])
        }
        textos.push(`P${per.slot.n + 1} CALIBRANDO`)
        continue
      }
      // La imagen está en espejo: girar a tu izquierda mueve la mirada a la izquierda
      const ahora = performance.now()
      const y = per.slot.fyaw.filtrar(Math.max(-1.1, Math.min(1.1, -(yaw - per.slot.neutral[0]) * 2.4)), ahora)
      const p = per.slot.fpitch.filtrar(Math.max(-0.7, Math.min(0.35, -(pitch - per.slot.neutral[1]) * 2.2 - 0.1)), ahora)
      textos.push(`P${per.slot.n + 1} ${(y * 57.3).toFixed(0)}°`)
      this.alMover(per.slot.n, { yaw: y, pitch: p }, COLORES[per.slot.n])
    }
    this.estadoEl.textContent = `${personas.length} ${personas.length === 1 ? 'PERSONA' : 'PERSONAS'} · ${textos.join(' · ')}`
  }

  // Mantiene el mismo color para cada persona entre cuadros: se asocia
  // cada detección con la persona más cercana del cuadro anterior.
  _asignar(lista) {
    const ahora = performance.now()
    const centro = (lm) => [(lm[11].x + lm[12].x + lm[0].x) / 3, (lm[11].y + lm[12].y + lm[0].y) / 3]
    const recientes = this.slots.filter((s) => ahora - s.visto < 700)
    const usadas = new Set()
    const out = []
    const nitida = (lm) => CLAVE.reduce((a, i) => a + (lm[i].visibility ?? 1), 0) / CLAVE.length >= 0.5
    const dets = lista.filter(nitida).map((lm) => ({ lm, c: centro(lm), slot: null }))
    // Emparejamiento global: primero los pares persona y detección más
    // cercanos, así dos personas juntas no intercambian su color
    const pares = []
    for (const s of recientes) for (const d of dets) {
      const dd = Math.hypot(s.c[0] - d.c[0], s.c[1] - d.c[1])
      if (dd < 0.18) pares.push([dd, s, d])
    }
    pares.sort((x, y) => x[0] - y[0])
    for (const [, s, d] of pares) {
      if (usadas.has(s) || d.slot) continue
      usadas.add(s); d.slot = s
    }
    for (const d of dets) {
      if (!d.slot) {
        // persona nueva: toma el primer color libre (el azul es el principal)
        const libre = this.slots.find((s) => !usadas.has(s) && ahora - s.visto >= 700)
        if (!libre) continue
        Object.assign(libre, this._slotNuevo(libre.n))
        usadas.add(libre); d.slot = libre
      }
      const s = d.slot
      s.c = d.c
      s.visto = ahora
      s.cuenta++
      const lm = this._suavizar(s, d.lm, ahora)
      // una persona nueva se confirma tras varios cuadros seguidos, así no
      // aparecen esqueletos fantasma por un instante
      if (s.cuenta >= CUADROS_PARA_CONFIRMAR) out.push({ lm, slot: s })
    }
    // Las personas que salieron de la imagen liberan a su comprador
    for (const s of this.slots) {
      if (!usadas.has(s) && s.activo && ahora - s.visto >= 700) { s.activo = false; this.alMover(s.n, null) }
      if (usadas.has(s) && s.cuenta >= CUADROS_PARA_CONFIRMAR) s.activo = true
    }
    return out.sort((a, b) => a.slot.n - b.slot.n)
  }

  _dibujar(personas) {
    const c = this.canvas
    if (!c.clientWidth) return
    const w = (c.width = c.clientWidth)
    const h = (c.height = c.clientHeight)
    const g = c.getContext('2d')
    g.clearRect(0, 0, w, h)
    if (!personas) return
    for (const { lm, slot } of personas) {
      const color = COLORES[slot.n]
      const P = (i) => [(1 - lm[i].x) * w, lm[i].y * h]
      g.strokeStyle = color
      g.fillStyle = color
      g.lineWidth = slot.n === 0 ? 2.5 : 2
      for (const [a, b] of CONEXIONES) {
        if (lm[a].visibility < 0.4 || lm[b].visibility < 0.4) continue
        g.beginPath(); g.moveTo(...P(a)); g.lineTo(...P(b)); g.stroke()
      }
      ;[0, 2, 5, 7, 8].forEach((i) => { const [x, y] = P(i); g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill() })
      // Etiqueta P1, P2… sobre la cabeza
      const [hx, hy] = P(0)
      g.font = '600 11px "IBM Plex Mono", monospace'
      const t = `P${slot.n + 1}`
      const tw = g.measureText(t).width + 8
      g.fillRect(hx - tw / 2, hy - 34, tw, 15)
      g.fillStyle = '#000'
      g.fillText(t, hx - tw / 2 + 4, hy - 23)
    }
  }
}
