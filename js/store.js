import * as THREE from 'three'
import { TIENDA, CARAS, MUEBLES, PASILLOS, PRODUCTOS } from './config.js'

// ------------------------------------------------------------------
//  GEMELO DIGITAL — nube de puntos de la tienda
//  Cada punto de anaquel guarda a qué cara y a qué celda (10x10 cm)
//  pertenece. Así la atención se acumula por celda y se pinta encima.
// ------------------------------------------------------------------

const CELDA = 0.1          // tamaño de celda del mapa de calor (m)
const DENSIDAD = 1900      // puntos por m² de empaque visible
const SIN_CARA = 255

// Semilla fija para que el "escaneo" sea siempre igual
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const rango = (a, b) => a + rnd() * (b - a)

const tmpC = new THREE.Color()

export class GemeloDigital {
  constructor(scene) {
    this.scene = scene
    this.modo = 'rgb'           // 'rgb' | 'calor'
    this.caras = CARAS.map((c, i) => this._prepararCara(c, i))
    this.maxAtencion = 1e-6
    this.ref = 1
    this.escala = 1
    this.celdasFlash = new Set()
    this.grupo = new THREE.Group()
    scene.add(this.grupo)

    this._construirPiso()
    this._construirAnaqueles()
    this._construirEstructura()
  }

  // Ejes locales de una cara: "a" recorre el largo, "n" es la normal
  _prepararCara(c, i) {
    const n = new THREE.Vector3(c.nx, 0, c.nz)
    const a = new THREE.Vector3(c.nz, 0, -c.nx)
    if (a.x + a.z < 0) a.negate()
    const nu = Math.ceil(c.largo / CELDA)
    const nv = Math.ceil(c.alto / CELDA)
    const ncols = Math.max(1, Math.round(c.largo / 0.7))
    // Producto asignado a cada bloque (columna × nivel)
    const bloques = []
    for (let col = 0; col < ncols; col++) {
      for (let lv = 0; lv < c.niveles; lv++) {
        let k = Math.floor((col / ncols) * c.prods.length)
        if (rnd() < 0.22) k = (k + 1) % c.prods.length
        bloques.push(c.prods[k])
      }
    }
    return {
      ...c, idx: i, n, a, nu, nv, ncols, bloques,
      centro: new THREE.Vector3(c.cx, 0, c.cz),
      atencion: new Float32Array(nu * nv),
      flash: new Float32Array(nu * nv),
      celdaPuntos: Array.from({ length: nu * nv }, () => []),
    }
  }

  productoEn(cara, u, v) {
    const col = Math.min(cara.ncols - 1, Math.max(0, Math.floor(((u + cara.largo / 2) / cara.largo) * cara.ncols)))
    const lv = Math.min(cara.niveles - 1, Math.max(0, Math.floor((v / cara.alto) * cara.niveles)))
    return cara.bloques[col * cara.niveles + lv]
  }

  // ---------------------------------------------------------------- piso
  _construirPiso() {
    const piso = new THREE.Mesh(
      new THREE.PlaneGeometry(TIENDA.ancho + 6, TIENDA.fondo + 6),
      new THREE.MeshBasicMaterial({ color: 0x050604 }),
    )
    piso.rotation.x = -Math.PI / 2
    piso.position.y = -0.01
    this.grupo.add(piso)

    const matPasillo = new THREE.MeshBasicMaterial({ color: 0x3b4722, transparent: true, opacity: 0.78, depthWrite: false })
    PASILLOS.forEach((p) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.d), matPasillo)
      m.rotation.x = -Math.PI / 2
      m.position.set(p.x, 0, p.z)
      this.grupo.add(m)
    })

    // Motas del escaneo sobre el piso
    const N = 9000
    const pos = new Float32Array(N * 3)
    const col = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      pos[i * 3] = rango(-TIENDA.ancho / 2, TIENDA.ancho / 2)
      pos[i * 3 + 1] = 0.01
      pos[i * 3 + 2] = rango(-TIENDA.fondo / 2, TIENDA.fondo / 2)
      const g = rango(0.35, 0.95)
      tmpC.setRGB(g, g * rango(0.95, 1.02), g * rango(0.85, 0.95))
      col.set([tmpC.r, tmpC.g, tmpC.b], i * 3)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    this.grupo.add(new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.022, vertexColors: true, transparent: true, opacity: 0.55 })))
  }

  // ---------------------------------------------------------- anaqueles
  _construirAnaqueles() {
    const pos = []
    const base = []
    const cara = []
    const celda = []

    const push = (p, c, f, ce) => {
      pos.push(p.x, p.y, p.z)
      base.push(c.r, c.g, c.b)
      cara.push(f)
      celda.push(ce)
    }

    const p = new THREE.Vector3()
    for (const f of this.caras) {
      const hNivel = (f.alto - 0.08) / f.niveles
      for (let lv = 0; lv < f.niveles; lv++) {
        const y0 = 0.08 + lv * hNivel
        // Borde del estante (tabla) en gris cálido
        for (let u = -f.largo / 2; u < f.largo / 2; u += 0.035) {
          p.copy(f.centro).addScaledVector(f.a, u).addScaledVector(f.n, 0.01)
          p.y = y0
          push(p, tmpC.setRGB(0.42, 0.38, 0.3), SIN_CARA, 0)
        }
        // Empaques
        let u = -f.largo / 2 + 0.02
        while (u < f.largo / 2 - 0.04) {
          const w = rango(0.05, 0.13)
          const prod = this.productoEn(f, u + w / 2, y0 + 0.01)
          const pal = PRODUCTOS[prod].pal
          const cPrin = new THREE.Color(pal[rnd() < 0.7 ? 0 : 2])
          const cSec = new THREE.Color(pal[1])
          const ph = hNivel * rango(0.55, 0.88)
          const n = Math.max(3, Math.round(w * ph * DENSIDAD))
          for (let k = 0; k < n; k++) {
            const du = rango(0, w)
            const dv = rango(0, ph)
            const prof = rnd() < 0.82 ? rango(0, 0.05) : rango(0.05, 0.32)
            const etiqueta = dv > ph * 0.35 && dv < ph * 0.6
            tmpC.copy(etiqueta && rnd() < 0.7 ? cSec : cPrin)
            const b = rango(0.78, 1.12) * (1 - prof * 1.2)
            tmpC.multiplyScalar(b)
            const uu = u + du
            const vv = y0 + 0.01 + dv
            p.copy(f.centro).addScaledVector(f.a, uu).addScaledVector(f.n, -prof)
            p.y = vv
            const iu = Math.min(f.nu - 1, Math.max(0, Math.floor((uu + f.largo / 2) / CELDA)))
            const iv = Math.min(f.nv - 1, Math.max(0, Math.floor(vv / CELDA)))
            push(p, tmpC, f.idx, iu * f.nv + iv)
          }
          u += w + rango(0.0, 0.025)
        }
      }
      // Ruido de escaneo frente a la cara: en modo atención forma la
      // "nube" de calor que flota delante de los estantes
      const nRuido = Math.round(f.largo * f.alto * 160)
      for (let k = 0; k < nRuido; k++) {
        const uu = rango(-f.largo / 2, f.largo / 2)
        const vv = rango(0.05, f.alto + 0.25)
        const frente = rango(0.04, 0.7) ** 1.6
        p.copy(f.centro).addScaledVector(f.a, uu).addScaledVector(f.n, frente)
        p.y = vv
        const pal = PRODUCTOS[this.productoEn(f, uu, Math.min(vv, f.alto - 0.01))].pal
        tmpC.set(pal[Math.floor(rnd() * 3)]).multiplyScalar(rango(0.3, 0.75))
        const iu = Math.min(f.nu - 1, Math.max(0, Math.floor((uu + f.largo / 2) / CELDA)))
        const iv = Math.min(f.nv - 1, Math.max(0, Math.floor(vv / CELDA)))
        push(p, tmpC, f.idx, iu * f.nv + iv)
      }
    }

    const N = pos.length / 3
    this.nPuntos = N
    this.colorBase = new Float32Array(base)
    this.colores = new Float32Array(base)
    this.puntoCara = new Uint8Array(cara)
    this.puntoCelda = new Uint16Array(celda)
    for (let i = 0; i < N; i++) {
      if (this.puntoCara[i] !== SIN_CARA) this.caras[this.puntoCara[i]].celdaPuntos[this.puntoCelda[i]].push(i)
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    this.attrColor = new THREE.BufferAttribute(this.colores, 3)
    this.attrColor.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('color', this.attrColor)
    this.puntos = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.034, vertexColors: true }))
    this.grupo.add(this.puntos)
  }

  // ------------------------------------------- cajas de alambre y local
  _construirEstructura() {
    const matMueble = new THREE.LineBasicMaterial({ color: 0x8a7a52, transparent: true, opacity: 0.45 })
    this.cajas = []
    MUEBLES.forEach((m) => {
      const box = new THREE.Box3(new THREE.Vector3(...m.min), new THREE.Vector3(...m.max))
      this.cajas.push(box)
      const size = box.getSize(new THREE.Vector3())
      const center = box.getCenter(new THREE.Vector3())
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(size.x, size.y, size.z)), matMueble)
      edges.position.copy(center)
      this.grupo.add(edges)
    })

    // Contorno del local
    const local = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(TIENDA.ancho, TIENDA.alto, TIENDA.fondo)),
      new THREE.LineBasicMaterial({ color: 0x6f6240, transparent: true, opacity: 0.55 }),
    )
    local.position.y = TIENDA.alto / 2
    this.grupo.add(local)

    // Líneas largas sueltas (rayos de calibración), como en la demo
    const lineas = []
    const L = (a, b) => lineas.push(...a, ...b)
    L([-7, 3.2, -5], [7, 3.2, 1.5])
    L([-7, 3.2, 5], [0.5, 3.2, -5])
    L([7, 2.6, -5], [-2, 3.2, 5])
    L([-7, 0.05, 2], [7, 0.05, 2.4])
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(lineas, 3))
    this.grupo.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xb8a77a, transparent: true, opacity: 0.18 })))
  }

  // ------------------------------------------------- rayo de mirada
  // Devuelve el impacto más cercano con alguna cara: { cara, u, v, punto, dist }
  intersectar(origen, dir, maxDist = 6) {
    let mejor = null
    for (const f of this.caras) {
      const den = dir.x * f.n.x + dir.z * f.n.z
      if (den >= -1e-4) continue // la cara no mira hacia el rayo
      const t = ((f.centro.x - origen.x) * f.n.x + (f.centro.z - origen.z) * f.n.z) / den
      if (t <= 0 || t > maxDist || (mejor && t >= mejor.dist)) continue
      const hit = origen.clone().addScaledVector(dir, t)
      const u = (hit.x - f.centro.x) * f.a.x + (hit.z - f.centro.z) * f.a.z
      const v = hit.y
      if (Math.abs(u) > f.largo / 2 || v < 0 || v > f.alto) continue
      mejor = { cara: f, u, v, punto: hit, dist: t }
    }
    return mejor
  }

  // Ningún mueble bloquea el segmento a→b (para saber qué cámaras ven)
  visible(a, b) {
    const dir = b.clone().sub(a)
    const len = dir.length()
    const ray = new THREE.Ray(a, dir.normalize())
    const tmp = new THREE.Vector3()
    for (const box of this.cajas) {
      if (ray.intersectBox(box, tmp) && tmp.distanceTo(a) < len - 0.15) return false
    }
    return true
  }

  // ------------------------------------------------- acumular atención
  acumular(cara, u, v, cantidad, flash = true) {
    const r = 3 // celdas
    const iu0 = Math.floor((u + cara.largo / 2) / CELDA)
    const iv0 = Math.floor(v / CELDA)
    for (let du = -r; du <= r; du++) {
      for (let dv = -r; dv <= r; dv++) {
        const iu = iu0 + du
        const iv = iv0 + dv
        if (iu < 0 || iv < 0 || iu >= cara.nu || iv >= cara.nv) continue
        const w = Math.exp(-(du * du + dv * dv) / 4.5)
        const k = iu * cara.nv + iv
        cara.atencion[k] += cantidad * w
        if (cara.atencion[k] > this.maxAtencion) this.maxAtencion = cara.atencion[k]
        if (flash && w > 0.25) {
          cara.flash[k] = Math.min(1, cara.flash[k] + 0.6 * w)
          this.celdasFlash.add(cara.idx * 65536 + k)
        }
      }
    }
  }

  reiniciarAtencion() {
    this.caras.forEach((f) => { f.atencion.fill(0); f.flash.fill(0) })
    this.maxAtencion = 1e-6
    this.celdasFlash.clear()
    this.pintarTodo()
  }

  // ------------------------------------------------- color de puntos
  setModo(modo) {
    this.modo = modo
    this.pintarTodo()
  }

  _pintarPunto(i, f, k) {
    const o = i * 3
    let r = this.colorBase[o], g = this.colorBase[o + 1], b = this.colorBase[o + 2]
    if (this.modo === 'calor') {
      const a = f.atencion[k]
      const t = a > 0 ? Math.min(1, Math.log1p(a * this.escala) / Math.log1p(this.escala * this.ref)) : 0
      if (t < 0.12) {
        const d = 0.24
        r *= d; g *= d; b *= d
      } else {
        jet(0.12 + (t - 0.12) * 0.95, tmpC)
        const lum = 0.82 + 0.25 * ((r + g + b) / 3)
        r = tmpC.r * lum; g = tmpC.g * lum; b = tmpC.b * lum
      }
    }
    const fl = f.flash[k]
    if (fl > 0.01) {
      r += (0.88 - r) * fl
      g += (0.95 - g) * fl
      b += (1.0 - b) * fl
    }
    this.colores[o] = r; this.colores[o + 1] = g; this.colores[o + 2] = b
  }

  // Referencia de la escala = percentil 98 de las celdas con atención,
  // para que unos pocos picos no apaguen el resto del mapa.
  _calcularEscala() {
    const vals = []
    for (const f of this.caras) for (const a of f.atencion) if (a > 0) vals.push(a)
    if (!vals.length) { this.ref = 1; this.escala = 1; return }
    vals.sort((x, y) => x - y)
    this.ref = vals[Math.floor(vals.length * 0.98)] || vals[vals.length - 1]
    this.escala = 40 / this.ref
  }

  pintarTodo() {
    if (this.modo === 'calor') this._calcularEscala()
    for (let i = 0; i < this.nPuntos; i++) {
      const fi = this.puntoCara[i]
      if (fi === SIN_CARA) continue
      this._pintarPunto(i, this.caras[fi], this.puntoCelda[i])
    }
    this.attrColor.needsUpdate = true
  }

  // Desvanece los destellos de mirada y repinta solo las celdas afectadas
  actualizar(dt) {
    if (!this.celdasFlash.size) return
    const decaer = Math.exp(-dt * 2.2)
    for (const key of this.celdasFlash) {
      const f = this.caras[key >> 16]
      const k = key & 0xffff
      f.flash[k] *= decaer
      if (f.flash[k] < 0.01) { f.flash[k] = 0; this.celdasFlash.delete(key) }
      for (const i of f.celdaPuntos[k]) this._pintarPunto(i, f, k)
    }
    this.attrColor.needsUpdate = true
  }

  // Atención total por cara (para el panel)
  resumenCaras() {
    return this.caras.map((f) => ({ id: f.id, nombre: f.nombre, total: f.atencion.reduce((s, x) => s + x, 0) }))
  }
}

// Mapa de color "jet": azul → cian → verde → amarillo → rojo
export function jet(t, out = new THREE.Color()) {
  t = Math.min(1, Math.max(0, t))
  const r = Math.min(1, Math.max(0, 1.5 - Math.abs(4 * t - 3)))
  const g = Math.min(1, Math.max(0, 1.5 - Math.abs(4 * t - 2)))
  const b = Math.min(1, Math.max(0, 1.5 - Math.abs(4 * t - 1)))
  return out.setRGB(r, g, b)
}
