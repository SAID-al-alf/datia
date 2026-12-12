// ============================================================
//  CONFIGURACIÓN DE LA TIENDA — Minimarket Carlos Mendoza
//  Coordenadas en metros. x = ancho, z = fondo, y = altura.
//  El origen (0,0,0) es el centro del piso del local.
// ============================================================

export const TIENDA = {
  nombre: 'Minimarket Carlos Mendoza',
  ancho: 14,   // x de -7 a 7
  fondo: 10,   // z de -5 a 5
  alto: 3.2,
}

// Productos: paleta de colores de empaque + datos base de UN día
// (observado, tomado, comprado) heredados de Datia v1.
export const PRODUCTOS = {
  coca:     { n: 'Coca-Cola 500ml',        cat: 'Bebidas',   pal: ['#d0162a', '#e8e8e8', '#8a0f1c'], obs: 388, tom: 210, com: 196 },
  inca:     { n: 'Inca Kola 500ml',        cat: 'Bebidas',   pal: ['#f2c80f', '#2b4aa0', '#f6e05e'], obs: 342, tom: 190, com: 171 },
  sanluis:  { n: 'Agua San Luis 625ml',    cat: 'Bebidas',   pal: ['#3d8fd6', '#dfeefa', '#1e5f9e'], obs: 230, tom: 160, com: 152 },
  frugos:   { n: 'Jugo Frugos',            cat: 'Bebidas',   pal: ['#f08a24', '#5cae3a', '#f6b04e'], obs: 151, tom: 70,  com: 58 },
  redbull:  { n: 'Red Bull',               cat: 'Bebidas',   pal: ['#2f4d9e', '#c9ccd3', '#d8343c'], obs: 120, tom: 41,  com: 33 },
  leche:    { n: 'Leche Gloria Evaporada', cat: 'Lácteos',   pal: ['#2556a8', '#e23b30', '#f1f1f1'], obs: 277, tom: 150, com: 139 },
  yogurt:   { n: 'Yogurt Gloria',          cat: 'Lácteos',   pal: ['#e86aa0', '#f4f4f4', '#9c4fb0'], obs: 176, tom: 64,  com: 41 },
  pan:      { n: 'Pan de molde Bimbo',     cat: 'Panadería', pal: ['#f3f1ea', '#2a62b8', '#d8b26a'], obs: 245, tom: 140, com: 128 },
  lays:     { n: 'Papas Lays',             cat: 'Snacks',    pal: ['#f5c518', '#d9262c', '#f8e27a'], obs: 214, tom: 96,  com: 80 },
  doritos:  { n: 'Doritos',                cat: 'Snacks',    pal: ['#e1462c', '#2a2a2a', '#f08c3a'], obs: 187, tom: 81,  com: 65 },
  pringles: { n: 'Pringles',               cat: 'Snacks',    pal: ['#c8202f', '#f3d34a', '#3c9a47'], obs: 98,  tom: 30,  com: 21 },
  oreo:     { n: 'Galletas Oreo',          cat: 'Galletas',  pal: ['#1f3f93', '#e7e9ef', '#0e2259'], obs: 301, tom: 120, com: 88 },
  soda:     { n: 'Galletas Soda Field',    cat: 'Galletas',  pal: ['#e03a2f', '#f6efe0', '#f1b434'], obs: 168, tom: 90,  com: 82 },
  casino:   { n: 'Galletas Casino',        cat: 'Galletas',  pal: ['#7a3e9d', '#f2a7c3', '#5b2b78'], obs: 133, tom: 52,  com: 44 },
  sublime:  { n: 'Chocolate Sublime',      cat: 'Golosinas', pal: ['#5a2d82', '#8a5a3c', '#c9a3e3'], obs: 412, tom: 188, com: 141 },
  halls:    { n: 'Caramelos Halls',        cat: 'Golosinas', pal: ['#2e9c5a', '#9fe0a8', '#1d5c8c'], obs: 160, tom: 77,  com: 70 },
  cuacua:   { n: 'Cua Cua',                cat: 'Golosinas', pal: ['#f6d32c', '#6b3a1f', '#f39a2e'], obs: 140, tom: 66,  com: 59 },
  skittles: { n: 'Skittles',               cat: 'Golosinas', pal: ['#d61f3f', '#7bc043', '#f37736'], obs: 102, tom: 38,  com: 27 },
  atun:     { n: 'Atún Florida',           cat: 'Abarrotes', pal: ['#f2cf3a', '#1d63b0', '#e94a3a'], obs: 263, tom: 98,  com: 72 },
  fideos:   { n: 'Fideos Don Vittorio',    cat: 'Abarrotes', pal: ['#c8202f', '#f6d55c', '#2b6e3a'], obs: 198, tom: 88,  com: 79 },
  arroz:    { n: 'Arroz Costeño',          cat: 'Abarrotes', pal: ['#f4f0e1', '#2f7d3a', '#d22f2f'], obs: 182, tom: 101, com: 96 },
  aceite:   { n: 'Aceite Primor',          cat: 'Abarrotes', pal: ['#f3c623', '#3b8f3a', '#f7e08a'], obs: 157, tom: 73,  com: 66 },
  azucar:   { n: 'Azúcar Cartavio',        cat: 'Abarrotes', pal: ['#f0f0f0', '#3f73c4', '#e8c35a'], obs: 121, tom: 64,  com: 60 },
  milo:     { n: 'Milo',                   cat: 'Desayuno',  pal: ['#2f8a3c', '#6a3b20', '#d9d9d9'], obs: 110, tom: 39,  com: 31 },
  nescafe:  { n: 'Nescafé',                cat: 'Desayuno',  pal: ['#7a1f1f', '#e6c27a', '#2b1a12'], obs: 98,  tom: 35,  com: 30 },
  quaker:   { n: 'Avena Quaker',           cat: 'Desayuno',  pal: ['#2c63b5', '#d9342b', '#efe8d6'], obs: 87,  tom: 33,  com: 29 },
  deterg:   { n: 'Detergente Bolívar',     cat: 'Limpieza',  pal: ['#f27d16', '#1a64b4', '#f5f5f5'], obs: 64,  tom: 22,  com: 18 },
  sapolio:  { n: 'Sapolio',                cat: 'Limpieza',  pal: ['#2f9e57', '#f2f2f2', '#c62f2f'], obs: 51,  tom: 19,  com: 17 },
  elite:    { n: 'Papel Elite',            cat: 'Higiene',   pal: ['#f7f4f6', '#e98cb3', '#7fb6e6'], obs: 72,  tom: 30,  com: 28 },
  dental:   { n: 'Pasta Colgate',          cat: 'Higiene',   pal: ['#d8232a', '#f2f2f2', '#2b5fae'], obs: 58,  tom: 21,  com: 18 },
  pilsen:   { n: 'Cerveza Pilsen',         cat: 'Cervezas',  pal: ['#1c5a34', '#e6c25a', '#f4f4f4'], obs: 205, tom: 98,  com: 90 },
  cusquena: { n: 'Cerveza Cusqueña',       cat: 'Cervezas',  pal: ['#c9a13c', '#1a1a1a', '#e9d48a'], obs: 176, tom: 77,  com: 69 },
  trident:  { n: 'Chicles Trident',        cat: 'Golosinas', pal: ['#38a3d9', '#e7f4fb', '#7cd0a0'], obs: 130, tom: 58,  com: 54 },
}

// Popularidad relativa de cada categoría (0..100). Guía hacia dónde
// caminan los compradores simulados y la atención precargada.
export const POPULARIDAD = {
  Golosinas: 97, Bebidas: 88, Snacks: 74, Panadería: 70, Cervezas: 66, Galletas: 64,
  Abarrotes: 60, Lácteos: 58, Desayuno: 40, Higiene: 22, Limpieza: 16,
}

// Caras de góndola (frentes de anaquel). Cada cara es un rectángulo
// vertical: centro (cx, cz), normal hacia el pasillo (nx, nz), largo y alto.
// La profundidad de la góndola queda detrás de la cara.
export const CARAS = [
  // Pared norte (fondo del local), mira hacia +z
  { id: 'N1', nombre: 'Bebidas',          cx: -3.0, cz: -4.65, nx: 0, nz: 1, largo: 6.0, alto: 2.0, niveles: 5, prods: ['coca', 'inca', 'sanluis', 'frugos', 'redbull'] },
  { id: 'N2', nombre: 'Lácteos',          cx: 1.5,  cz: -4.65, nx: 0, nz: 1, largo: 3.0, alto: 2.0, niveles: 5, prods: ['leche', 'yogurt'] },
  { id: 'N3', nombre: 'Panadería',        cx: 4.75, cz: -4.65, nx: 0, nz: 1, largo: 3.5, alto: 2.0, niveles: 5, prods: ['pan'] },
  // Pared oeste, mira hacia +x
  { id: 'W1', nombre: 'Limpieza',         cx: -6.65, cz: -1.6, nx: 1, nz: 0, largo: 3.6, alto: 1.9, niveles: 5, prods: ['deterg', 'sapolio'] },
  { id: 'W2', nombre: 'Higiene',          cx: -6.65, cz: 1.6,  nx: 1, nz: 0, largo: 2.6, alto: 1.9, niveles: 5, prods: ['elite', 'dental'] },
  // Pared este, mira hacia -x
  { id: 'E1', nombre: 'Cervezas',         cx: 6.65, cz: -1.2, nx: -1, nz: 0, largo: 4.4, alto: 1.9, niveles: 5, prods: ['pilsen', 'cusquena'] },
  // Góndola central 1 (x = -3)
  { id: 'G1A', nombre: 'Snacks',          cx: -3.45, cz: 0, nx: -1, nz: 0, largo: 5.0, alto: 1.7, niveles: 5, prods: ['lays', 'doritos', 'pringles'] },
  { id: 'G1B', nombre: 'Galletas',        cx: -2.55, cz: 0, nx: 1,  nz: 0, largo: 5.0, alto: 1.7, niveles: 5, prods: ['oreo', 'soda', 'casino'] },
  // Góndola central 2 (x = 0)
  { id: 'G2A', nombre: 'Golosinas',       cx: -0.45, cz: 0, nx: -1, nz: 0, largo: 5.0, alto: 1.7, niveles: 5, prods: ['sublime', 'halls', 'cuacua', 'skittles'] },
  { id: 'G2B', nombre: 'Abarrotes',       cx: 0.45,  cz: 0, nx: 1,  nz: 0, largo: 5.0, alto: 1.7, niveles: 5, prods: ['atun', 'fideos', 'arroz'] },
  // Góndola central 3 (x = 3)
  { id: 'G3A', nombre: 'Abarrotes 2',     cx: 2.55, cz: 0, nx: -1, nz: 0, largo: 5.0, alto: 1.7, niveles: 5, prods: ['aceite', 'azucar', 'leche'] },
  { id: 'G3B', nombre: 'Desayuno',        cx: 3.45, cz: 0, nx: 1,  nz: 0, largo: 5.0, alto: 1.7, niveles: 5, prods: ['milo', 'nescafe', 'quaker'] },
  // Exhibidor de caja (impulso), mira hacia -z
  { id: 'K1', nombre: 'Golosinas caja',   cx: 3.4, cz: 3.75, nx: 0, nz: -1, largo: 1.4, alto: 1.3, niveles: 4, prods: ['sublime', 'trident', 'halls'] },
]

// Volúmenes de mueble (para dibujar cajas de alambre y bloquear la vista
// de las cámaras). min/max en metros.
export const MUEBLES = [
  { min: [-6.0, 0, -5.0], max: [0.0, 2.0, -4.65] },
  { min: [0.0, 0, -5.0],  max: [3.0, 2.0, -4.65] },
  { min: [3.0, 0, -5.0],  max: [6.5, 2.0, -4.65] },
  { min: [-7.0, 0, -3.4], max: [-6.65, 1.9, 0.2] },
  { min: [-7.0, 0, 0.3],  max: [-6.65, 1.9, 2.9] },
  { min: [6.65, 0, -3.4], max: [7.0, 1.9, 1.0] },
  { min: [-3.45, 0, -2.5], max: [-2.55, 1.7, 2.5] },
  { min: [-0.45, 0, -2.5], max: [0.45, 1.7, 2.5] },
  { min: [2.55, 0, -2.5],  max: [3.45, 1.7, 2.5] },
  { min: [2.7, 0, 3.75],   max: [4.1, 1.3, 4.15] },
  // Mostrador de caja
  { min: [4.6, 0, 3.4],    max: [6.4, 1.0, 4.3] },
]

// Pasillos transitables (franjas del piso resaltadas en verde oliva).
export const PASILLOS = [
  { x: -5.0, z: 0, w: 2.6, d: 7.6 },
  { x: -1.5, z: 0, w: 1.9, d: 6.0 },
  { x: 1.5,  z: 0, w: 1.9, d: 6.0 },
  { x: 5.0,  z: 0, w: 2.6, d: 7.6 },
  { x: 0,    z: -3.55, w: 12.6, d: 1.6 },
  { x: 0,    z: 3.35,  w: 12.6, d: 1.6 },
]

// Cámaras de videovigilancia existentes + el iPhone en trípode.
export const CAMARAS = [
  { id: 'FOSCAM_1', pos: [0.0, 2.75, -4.4],  mira: [0.0, 0.9, 1.5],   fov: 95 },
  { id: 'FOSCAM_2', pos: [6.6, 2.75, 4.6],   mira: [1.5, 0.9, -1.2],  fov: 95 },
  { id: 'FOSCAM_3', pos: [-6.6, 2.75, 4.6],  mira: [-1.5, 0.9, -1.2], fov: 95 },
  { id: 'IPHONE',   pos: [1.5, 1.45, 4.5],   mira: [1.5, 1.1, -3.0],  fov: 70 },
]

// Nodos clave del recorrido
export const PUNTOS = {
  entrada: [-5.6, 4.7],
  salida: [-5.0, 4.7],
  caja: [5.4, 3.0],
  pasilloFrontal: 3.35,
  pasilloFondo: -3.55,
}

// Periodos (mismos multiplicadores que Datia v1)
export const PERIODOS = {
  live:   { etiqueta: 'EN VIVO', mult: 0,    visitantes: 0 },
  dia:    { etiqueta: 'HOY',     mult: 1,    visitantes: 284 },
  semana: { etiqueta: 'SEMANA',  mult: 6.4,  visitantes: 1817 },
  mes:    { etiqueta: 'MES',     mult: 27.3, visitantes: 7752 },
}
