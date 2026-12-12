import * as THREE from 'three'

// ------------------------------------------------------------------
//  PORTALES — marcadores tipo QR pegados en el piso y en las góndolas.
//  Cada cámara que ve uno calcula su posición dentro del gemelo
//  digital (calibración PnP, Perspectiva de n Puntos).
// ------------------------------------------------------------------

function texturaQR(semilla) {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  let s = semilla
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
  g.fillStyle = '#e9e9e2'
  g.fillRect(0, 0, 64, 64)
  g.fillStyle = '#111'
  const m = 8
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) if (r() < 0.45) g.fillRect(x * 8, y * 8, 8, 8)
  // Patrones de esquina
  ;[[0, 0], [40, 0], [0, 40]].forEach(([x, y]) => {
    g.fillRect(x, y, 24, 24); g.fillStyle = '#e9e9e2'; g.fillRect(x + 4, y + 4, 16, 16); g.fillStyle = '#111'; g.fillRect(x + 8, y + 8, 8, 8)
  })
  const t = new THREE.CanvasTexture(c)
  t.magFilter = THREE.NearestFilter
  return t
}

export function crearPortales(scene) {
  const lista = []
  const geo = new THREE.PlaneGeometry(0.26, 0.26)
  const agregar = (x, y, z, rotX, rotY) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texturaQR(lista.length * 97 + 13), transparent: true, opacity: 0.9 }))
    m.position.set(x, y, z)
    m.rotation.set(rotX, rotY, 0)
    scene.add(m)
    lista.push(m)
  }
  // En el piso de los pasillos
  const piso = [
    [-5, -2.5], [-5, 0], [-5, 2.5], [-1.5, -2], [-1.5, 1.5], [1.5, -1.5], [1.5, 2], [5, -2.5], [5, 0], [5, 2.5],
    [-4, -3.55], [-1, -3.55], [2, -3.55], [4.5, -3.55], [-4, 3.35], [-0.5, 3.35], [2.2, 3.35], [5.8, 2.2],
  ]
  piso.forEach(([x, z]) => agregar(x, 0.012, z, -Math.PI / 2, 0))
  // En los cabezales de las góndolas
  ;[-3, 0, 3].forEach((x) => { agregar(x, 1.3, 2.51, 0, 0); agregar(x, 1.3, -2.51, 0, Math.PI) })
  agregar(-6.64, 2.1, -1.6, 0, Math.PI / 2)
  return lista
}
