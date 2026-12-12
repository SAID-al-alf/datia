import * as THREE from 'three'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { CAMARAS } from './config.js'

// ------------------------------------------------------------------
//  CÁMARAS — las cámaras de seguridad existentes, ubicadas dentro del
//  gemelo digital gracias a los "portales" (marcadores de calibración).
// ------------------------------------------------------------------

const COLOR = 0xd9c38a
const COLOR_SEL = 0xf0a020

class Camara {
  constructor(cfg, scene) {
    this.id = cfg.id
    this.pos = new THREE.Vector3(...cfg.pos)
    this.mira = new THREE.Vector3(...cfg.mira)
    this.fov = cfg.fov
    this.adelante = this.mira.clone().sub(this.pos).normalize()
    this.cosMedio = Math.cos(THREE.MathUtils.degToRad(cfg.fov / 2) * 0.92)

    // Cámara virtual con la misma pose (para la vista en vivo)
    this.vista = new THREE.PerspectiveCamera(cfg.fov * 0.62, 16 / 9, 0.05, 40)
    this.vista.position.copy(this.pos)
    this.vista.lookAt(this.mira)

    this.grupo = new THREE.Group()
    this.mat = new THREE.LineBasicMaterial({ color: COLOR, transparent: true, opacity: 0.85 })
    // Pirámide del campo de visión
    const L = 0.55
    const helper = new THREE.PerspectiveCamera(cfg.fov * 0.62, 16 / 9, 0.01, L)
    helper.position.copy(this.pos)
    helper.lookAt(this.mira)
    helper.updateMatrixWorld()
    const esq = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector3(x, y, 1).unproject(helper))
    const pts = []
    esq.forEach((e, i) => {
      pts.push(this.pos.x, this.pos.y, this.pos.z, e.x, e.y, e.z)
      const n = esq[(i + 1) % 4]
      pts.push(e.x, e.y, e.z, n.x, n.y, n.z)
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    this.grupo.add(new THREE.LineSegments(g, this.mat))
    this.cuerpo = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.22), new THREE.MeshBasicMaterial({ color: COLOR }))
    this.cuerpo.position.copy(this.pos)
    this.cuerpo.lookAt(this.mira)
    this.grupo.add(this.cuerpo)

    this.el = document.createElement('div')
    this.el.className = 'cam-label'
    this.el.innerHTML = `<span class="cam-name">${cfg.id}</span><span class="cam-mark"></span>`
    const lbl = new CSS2DObject(this.el)
    lbl.position.copy(this.pos).add(new THREE.Vector3(0, -0.35, 0))
    this.grupo.add(lbl)
    scene.add(this.grupo)
  }

  ve(p) {
    const v = p.clone().sub(this.pos)
    const d = v.length()
    return d < 16 && v.divideScalar(d).dot(this.adelante) > this.cosMedio
  }

  setSeleccionada(sel) {
    this.mat.color.setHex(sel ? COLOR_SEL : COLOR)
    this.cuerpo.material.color.setHex(sel ? COLOR_SEL : COLOR)
    this.el.classList.toggle('sel', sel)
  }
}

export class SistemaCamaras {
  constructor(scene) {
    this.lista = CAMARAS.map((c) => new Camara(c, scene))
    this.sel = this.lista[1]
    this.sel.setSeleccionada(true)
  }

  seleccionar(id) {
    this.lista.forEach((c) => c.setSeleccionada(c.id === id))
    this.sel = this.lista.find((c) => c.id === id)
  }
}

// ------------------------------------------------------------------
//  Vista en vivo de la cámara seleccionada (estilo CCTV)
// ------------------------------------------------------------------
export class VistaCCTV {
  constructor(contenedor, scene) {
    this.scene = scene
    this.canvas = contenedor.querySelector('canvas')
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false })
    this.renderer.setPixelRatio(1)
    this.titulo = contenedor.querySelector('.feed-cam')
    this.hora = contenedor.querySelector('.feed-time')
    this.frame = 0
  }

  render(camara) {
    if (++this.frame % 2) return
    const w = this.canvas.clientWidth
    const h = this.canvas.clientHeight
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.renderer.setSize(w, h, false)
      camara.vista.aspect = w / h
      camara.vista.updateProjectionMatrix()
    }
    if (camara.vista.aspect !== w / h) { camara.vista.aspect = w / h; camara.vista.updateProjectionMatrix() }
    this.renderer.render(this.scene, camara.vista)
    this.titulo.textContent = camara.id
    const d = new Date()
    this.hora.textContent = d.toISOString().slice(0, 10) + ' ' + d.toTimeString().slice(0, 8)
  }
}
