import * as THREE from 'three'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { PRODUCTOS, POPULARIDAD, PUNTOS } from './config.js'

// ------------------------------------------------------------------
//  COMPRADORES — esqueleto (pose), orientación de cabeza y mirada
//  En el producto real estos datos los entregan YOLO26 (pose),
//  6DRepNet (cabeza) y DINOv2 (misma persona entre cámaras).
//  Aquí se simulan para demostrar el flujo completo.
// ------------------------------------------------------------------

const AZUL = 0x9ad7ff
const rango = (a, b) => a + Math.random() * (b - a)
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5

let siguienteId = 100006

const HUESOS = [
  ['cadI', 'cadD'], ['homI', 'homD'], ['cuello', 'pelvis'], ['cuello', 'menton'],
  ['cadI', 'rodI'], ['rodI', 'tobI'], ['tobI', 'pieI'],
  ['cadD', 'rodD'], ['rodD', 'tobD'], ['tobD', 'pieD'],
  ['homI', 'codI'], ['codI', 'munI'], ['homD', 'codD'], ['codD', 'munD'],
  ['homI', 'cadI'], ['homD', 'cadD'],
]

export class Comprador {
  constructor(scene, gemelo, camaras, analitica) {
    this.scene = scene
    this.gemelo = gemelo
    this.camaras = camaras
    this.analitica = analitica
    this.id = siguienteId++
    this.altura = rango(1.55, 1.88)
    this.pos = new THREE.Vector3(PUNTOS.entrada[0] + rango(-0.3, 0.3), 0, PUNTOS.entrada[1])
    this.yaw = Math.PI          // hacia el fondo de la tienda
    this.cabeza = { yaw: 0, pitch: -0.15 }
    this.objetivoMirada = null
    this.fase = 0
    this.estado = 'caminar'
    this.ruta = []
    this.canasta = []
    this.visitas = Math.floor(rango(2, 5))
    this.camsVisibles = 0
    this.conf = 0
    this.ultimoProducto = null
    this.externo = null          // control desde la webcam (pose real)
    this.vivo = true
    this.tiempoTotal = 0

    this._crearMallas()
    this._planificarSiguiente()
    analitica.registrarVisitante()
  }

  // ------------------------------------------------------- mallas 3D
  _crearMallas() {
    this.grupo = new THREE.Group()
    this.scene.add(this.grupo)

    this.posHuesos = new Float32Array(HUESOS.length * 6)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(this.posHuesos, 3))
    this.matEsqueleto = new THREE.LineBasicMaterial({ color: AZUL, transparent: true, opacity: 0.95 })
    this.esqueleto = new THREE.LineSegments(geo, this.matEsqueleto)
    this.esqueleto.frustumCulled = false
    this.grupo.add(this.esqueleto)

    this.matCabeza = new THREE.MeshBasicMaterial({ color: 0x8fd3ff })
    this.cabezaMesh = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), this.matCabeza)
    this.grupo.add(this.cabezaMesh)

    // Cono de mirada (vértice en la cabeza, base hacia adelante)
    const cono = new THREE.ConeGeometry(0.42, 1.5, 32, 1, true)
    cono.translate(0, -0.75, 0)
    cono.rotateX(-Math.PI / 2)
    this.cono = new THREE.Mesh(cono, new THREE.MeshBasicMaterial({
      color: AZUL, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    }))
    this.grupo.add(this.cono)

    // Línea desde la cabeza hasta el punto mirado
    this.posRayo = new Float32Array(6)
    const g2 = new THREE.BufferGeometry()
    g2.setAttribute('position', new THREE.BufferAttribute(this.posRayo, 3))
    this.rayo = new THREE.Line(g2, new THREE.LineBasicMaterial({ color: 0xdff3ff, transparent: true, opacity: 0.5 }))
    this.rayo.frustumCulled = false
    this.grupo.add(this.rayo)

    // Caja de seguimiento tenue
    this.caja = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.7, 1, 0.5)),
      new THREE.LineBasicMaterial({ color: AZUL, transparent: true, opacity: 0.16 }),
    )
    this.grupo.add(this.caja)

    // Etiqueta flotante (#100006 · 1.80 M · 2 CAMS · CONF 0.98)
    this.etiquetaEl = document.createElement('div')
    this.etiquetaEl.className = 'track-label'
    this.etiqueta = new CSS2DObject(this.etiquetaEl)
    this.grupo.add(this.etiqueta)
  }

  destruir() {
    this.grupo.traverse((o) => { if (o.geometry) o.geometry.dispose() })
    this.etiquetaEl.remove()
    this.scene.remove(this.grupo)
  }

  // ------------------------------------------------------ planificación
  _elegirCara() {
    const caras = this.gemelo.caras.filter((f) => f.id !== 'K1')
    const pesos = caras.map((f) => (POPULARIDAD[PRODUCTOS[f.prods[0]].cat] || 30) ** 1.6)
    let r = Math.random() * pesos.reduce((s, x) => s + x, 0)
    for (let i = 0; i < caras.length; i++) { if ((r -= pesos[i]) <= 0) return caras[i] }
    return caras[0]
  }

  _puntoFrente(f) {
    const dist = f.id.startsWith('G') ? 0.95 : f.id === 'K1' ? 0.8 : 0.9
    const u = rango(-f.largo / 2 + 0.4, f.largo / 2 - 0.4)
    const p = f.centro.clone().addScaledVector(f.a, u).addScaledVector(f.n, dist)
    return { x: p.x, z: p.z, u }
  }

  _rutaHacia(x, z) {
    const c = this.pos
    const fr = PUNTOS.pasilloFrontal
    const fo = PUNTOS.pasilloFondo
    const cruce = Math.abs(c.z - fr) + Math.abs(z - fr) <= Math.abs(c.z - fo) + Math.abs(z - fo) ? fr : fo
    if (Math.abs(c.x - x) < 0.35) return [[x, z]]
    return [[c.x, cruce], [x, cruce], [x, z]]
  }

  _planificarSiguiente() {
    if (this.visitas > 0) {
      this.visitas--
      this.cara = this._elegirCara()
      const p = this._puntoFrente(this.cara)
      this.uFrente = p.u
      this.ruta = this._rutaHacia(p.x, p.z)
      this.alLlegar = 'mirar'
    } else if (this.alLlegar === 'mirar') {
      // Antes de pagar pasa por el exhibidor de caja
      this.cara = this.gemelo.caras.find((f) => f.id === 'K1')
      const p = this._puntoFrente(this.cara)
      this.uFrente = p.u
      this.ruta = this._rutaHacia(p.x, p.z)
      this.alLlegar = 'pagar'
    } else {
      this.ruta = this._rutaHacia(PUNTOS.salida[0], PUNTOS.salida[1])
      this.alLlegar = 'salir'
    }
    this.estado = 'caminar'
  }

  _nuevaMirada() {
    const f = this.cara
    const u = THREE.MathUtils.clamp(this.uFrente + gauss() * 1.1, -f.largo / 2 + 0.05, f.largo / 2 - 0.05)
    const v = THREE.MathUtils.clamp(1.2 + gauss() * 0.45, 0.12, f.alto - 0.05)
    this.objetivoMirada = f.centro.clone().addScaledVector(f.a, u).setY(v)
    this.proximaSacada = rango(0.45, 1.3)
  }

  // ----------------------------------------------------------- update
  update(dt) {
    this.tiempoTotal += dt
    const ojos = new THREE.Vector3()

    if (this.estado === 'caminar') {
      const obj = this.ruta[0]
      if (obj) {
        const dx = obj[0] - this.pos.x
        const dz = obj[1] - this.pos.z
        const d = Math.hypot(dx, dz)
        const paso = 0.95 * dt
        if (d <= paso) {
          this.pos.x = obj[0]; this.pos.z = obj[1]
          this.ruta.shift()
        } else {
          this.pos.x += (dx / d) * paso
          this.pos.z += (dz / d) * paso
          this.yaw = girarHacia(this.yaw, Math.atan2(dx, dz), dt * 6)
        }
        this.fase += dt * 7.5
        this.cabeza.yaw = THREE.MathUtils.lerp(this.cabeza.yaw, Math.sin(this.tiempoTotal * 0.9) * 0.35, dt * 2)
        this.cabeza.pitch = THREE.MathUtils.lerp(this.cabeza.pitch, -0.12, dt * 2)
        this.objetivoMirada = null
      } else {
        this._llegar()
      }
    } else if (this.estado === 'mirar') {
      this.fase *= 0.9
      this.tiempoEstado -= dt
      // El cuerpo mira hacia la góndola
      this.yaw = girarHacia(this.yaw, Math.atan2(-this.cara.n.x, -this.cara.n.z), dt * 4)
      this.proximaSacada -= dt
      if (!this.objetivoMirada || this.proximaSacada <= 0) this._nuevaMirada()
      if (this.tomando > 0) this.tomando -= dt
      if (!this.tomo && this.tiempoEstado < this.momentoTomar) this._tomarProducto()
      if (this.tiempoEstado <= 0 && !this.externo) this._planificarSiguiente()
    }

    // Orientación de la cabeza: hacia el objetivo de mirada o control externo
    this._cabezaWorld(ojos)
    if (this.externo) {
      this.cabeza.yaw = THREE.MathUtils.lerp(this.cabeza.yaw, this.externo.yaw, dt * 10)
      this.cabeza.pitch = THREE.MathUtils.lerp(this.cabeza.pitch, this.externo.pitch, dt * 10)
    } else if (this.objetivoMirada) {
      const v = this.objetivoMirada.clone().sub(ojos)
      const yawObj = THREE.MathUtils.clamp(angDiff(Math.atan2(v.x, v.z), this.yaw), -1.1, 1.1)
      const pitchObj = THREE.MathUtils.clamp(Math.atan2(v.y, Math.hypot(v.x, v.z)), -0.7, 0.35)
      this.cabeza.yaw = THREE.MathUtils.lerp(this.cabeza.yaw, yawObj, dt * 6)
      this.cabeza.pitch = THREE.MathUtils.lerp(this.cabeza.pitch, pitchObj, dt * 6)
    }

    this._actualizarPose(ojos)
    this._mirada(ojos, dt)
    this._camaras(ojos)
  }

  _llegar() {
    if (this.alLlegar === 'mirar' || this.alLlegar === 'pagar') {
      this.estado = 'mirar'
      this.tiempoEstado = this.alLlegar === 'pagar' ? rango(2.5, 4) : rango(4, 9)
      this.momentoTomar = Math.random() < (this.alLlegar === 'pagar' ? 0.35 : 0.6) ? this.tiempoEstado * rango(0.2, 0.6) : -1
      this.tomo = false
      this.tomando = 0
      if (this.alLlegar === 'pagar') this.alLlegar = 'pagado'
      if (this.alLlegar === 'pagado') this._pagar()
    } else if (this.alLlegar === 'salir') {
      this.vivo = false
    } else {
      this._planificarSiguiente()
    }
  }

  _tomarProducto() {
    this.tomo = true
    const prod = this.ultimoProducto
    if (!prod) return
    this.tomando = 1.2
    this.analitica.tomado(prod)
    const p = PRODUCTOS[prod]
    if (Math.random() < p.com / p.tom) this.canasta.push(prod)
  }

  _pagar() {
    this.canasta.forEach((prod) => this.analitica.comprado(prod))
    this.canasta = []
  }

  // ---------------------------------------------------- cabeza y pose
  _cabezaWorld(out) {
    return out.set(this.pos.x, this.altura * 0.93, this.pos.z)
  }

  direccionMirada(out = new THREE.Vector3()) {
    const yaw = this.yaw + this.cabeza.yaw
    const p = this.cabeza.pitch
    return out.set(Math.sin(yaw) * Math.cos(p), Math.sin(p), Math.cos(yaw) * Math.cos(p))
  }

  _actualizarPose(cabeza) {
    const h = this.altura
    const s = Math.sin(this.fase) * (this.estado === 'caminar' ? 0.42 : 0.02)
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw))
    const der = new THREE.Vector3(fwd.z, 0, -fwd.x)
    const P = (lado, alto, adelante) => this.pos.clone().addScaledVector(der, lado).setY(alto).addScaledVector(fwd, adelante)

    const J = {}
    J.pelvis = P(0, h * 0.53, 0)
    J.cadI = P(-0.1, h * 0.52, 0)
    J.cadD = P(0.1, h * 0.52, 0)
    J.homI = P(-0.19, h * 0.81, 0)
    J.homD = P(0.19, h * 0.81, 0)
    J.cuello = P(0, h * 0.85, 0)
    J.menton = P(0, h * 0.875, 0.02)
    const pierna = (lado, ang, nom) => {
      const muslo = h * 0.25, canilla = h * 0.25
      const rod = P(lado, h * 0.52 - Math.cos(ang) * muslo, Math.sin(ang) * muslo)
      const flex = Math.max(0, -ang) * 0.9 + 0.05
      const tob = rod.clone().setY(Math.max(0.06, rod.y - Math.cos(ang - flex) * canilla)).addScaledVector(fwd, Math.sin(ang - flex) * canilla)
      J['rod' + nom] = rod; J['tob' + nom] = tob
      J['pie' + nom] = tob.clone().setY(0.02).addScaledVector(fwd, 0.13)
    }
    pierna(-0.1, s, 'I')
    pierna(0.1, -s, 'D')
    const brazo = (hom, ang, nom, alcanzar) => {
      if (alcanzar && this.objetivoMirada) {
        const dir = this.objetivoMirada.clone().sub(hom).normalize()
        J['cod' + nom] = hom.clone().addScaledVector(dir, h * 0.17).add(new THREE.Vector3(0, -0.04, 0))
        J['mun' + nom] = hom.clone().addScaledVector(dir, h * 0.36)
        return
      }
      const cod = hom.clone().setY(hom.y - Math.cos(ang) * h * 0.17).addScaledVector(fwd, Math.sin(ang) * h * 0.17)
      J['cod' + nom] = cod
      J['mun' + nom] = cod.clone().setY(cod.y - Math.cos(ang + 0.3) * h * 0.16).addScaledVector(fwd, Math.sin(ang + 0.3) * h * 0.16)
    }
    brazo(J.homI, -s * 0.8, 'I', false)
    brazo(J.homD, s * 0.8, 'D', this.tomando > 0)

    HUESOS.forEach(([a, b], i) => {
      this.posHuesos.set([J[a].x, J[a].y, J[a].z, J[b].x, J[b].y, J[b].z], i * 6)
    })
    this.esqueleto.geometry.attributes.position.needsUpdate = true

    this.cabezaMesh.position.copy(cabeza)
    this.caja.position.set(this.pos.x, h / 2, this.pos.z)
    this.caja.scale.set(1, h, 1)
    this.caja.rotation.y = this.yaw
    this.etiqueta.position.set(this.pos.x, h + 0.32, this.pos.z)
  }

  // --------------------------------------------- mirada → mapa de calor
  _mirada(ojos, dt) {
    const dir = this.direccionMirada()
    this.cono.position.copy(ojos)
    this.cono.lookAt(ojos.clone().add(dir))

    const hit = this.gemelo.intersectar(ojos, dir, 5)
    if (hit) {
      this.posRayo.set([ojos.x, ojos.y, ojos.z, hit.punto.x, hit.punto.y, hit.punto.z])
      this.rayo.visible = true
      // Solo se registra atención si alguna cámara ve a la persona
      if (this.camsVisibles > 0) {
        const quieto = this.estado === 'mirar' ? 1 : 0.35
        this.gemelo.acumular(hit.cara, hit.u, hit.v, dt * quieto)
        const prod = this.gemelo.productoEn(hit.cara, hit.u, hit.v)
        this.analitica.mirando(prod, hit.cara, dt * quieto, prod !== this.ultimoProducto)
        this.ultimoProducto = prod
      }
    } else {
      this.rayo.visible = false
    }
    this.rayo.geometry.attributes.position.needsUpdate = true
  }

  // ------------------------------------- cámaras que ven a la persona
  _camaras(ojos) {
    let n = 0
    const centro = new THREE.Vector3(this.pos.x, this.altura * 0.6, this.pos.z)
    for (const c of this.camaras.lista) {
      if (c.ve(ojos) && (this.gemelo.visible(c.pos, ojos) || this.gemelo.visible(c.pos, centro))) n++
    }
    this.camsVisibles = n
    const objetivo = n === 0 ? 0 : Math.min(0.99, 0.86 + n * 0.045 + Math.random() * 0.01)
    this.conf = THREE.MathUtils.lerp(this.conf, objetivo, 0.08)
    const camTxt = n === 0 ? 'LOST' : `${n} CAM${n > 1 ? 'S' : ''}`
    this.etiquetaEl.textContent = `#${this.id} · ${this.altura.toFixed(2)} M · ${camTxt} · CONF ${this.conf.toFixed(2)}`
    this.etiquetaEl.classList.toggle('lost', n === 0)
    this.matEsqueleto.opacity = n === 0 ? 0.35 : 0.95
    this.matCabeza.color.setHex(n === 0 ? 0x4a6f86 : 0x8fd3ff)
    this.cono.visible = n > 0
  }

  setEtiquetaVisible(v) { this.etiqueta.visible = v }
}

function angDiff(a, b) {
  let d = a - b
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

function girarHacia(actual, objetivo, k) {
  return actual + angDiff(objetivo, actual) * Math.min(1, k)
}
