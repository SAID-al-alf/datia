import { PRODUCTOS, PERIODOS, POPULARIDAD } from './config.js'

// ------------------------------------------------------------------
//  ANALÍTICA COMERCIAL — embudo observado → tomado → comprado
//  Combina la base del periodo (datos históricos) con lo que se
//  captura en vivo desde el gemelo digital.
// ------------------------------------------------------------------

const fmt = (n) => new Intl.NumberFormat('es-PE').format(Math.round(n))

export class Analitica {
  constructor() {
    this.setPeriodo('dia')
  }

  setPeriodo(k) {
    this.periodo = k
    const m = PERIODOS[k].mult
    this.visitantes = PERIODOS[k].visitantes
    this.prod = {}
    for (const [id, p] of Object.entries(PRODUCTOS)) {
      this.prod[id] = { id, n: p.n, cat: p.cat, obs: Math.round(p.obs * m), tom: Math.round(p.tom * m), com: Math.round(p.com * m), seg: p.obs * m * 1.6 }
    }
    this.vivo = { visitantes: 0, miradas: 0, segundos: 0 }
  }

  registrarVisitante() { this.visitantes++; this.vivo.visitantes++ }

  mirando(prodId, cara, segundos, nuevaMirada) {
    const p = this.prod[prodId]
    p.seg += segundos
    this.vivo.segundos += segundos
    if (nuevaMirada) { p.obs++; this.vivo.miradas++ }
  }

  tomado(prodId) { this.prod[prodId].tom++ }
  comprado(prodId) { this.prod[prodId].com++ }

  lista() {
    return Object.values(this.prod).map((p) => ({ ...p, conv: p.obs ? (p.com / p.obs) * 100 : 0 }))
  }

  kpis() {
    const l = this.lista()
    const obs = l.reduce((s, p) => s + p.obs, 0)
    const com = l.reduce((s, p) => s + p.com, 0)
    return {
      visitantes: fmt(this.visitantes),
      miradas: fmt(obs),
      conversion: obs ? ((com / obs) * 100).toFixed(1) + '%' : '0%',
      dwell: this.visitantes ? (l.reduce((s, p) => s + p.seg, 0) / Math.max(1, this.visitantes)).toFixed(1) + ' s' : '0 s',
    }
  }

  // Recomendaciones en lenguaje simple (misma lógica que Datia v1,
  // ampliada con la información espacial del gemelo digital)
  recomendaciones(resumenCaras, nivelOjos) {
    const l = this.lista().filter((p) => p.obs > 0)
    const out = []
    const porObs = [...l].sort((a, b) => b.obs - a.obs)
    for (const p of porObs) {
      if (out.length >= 2) break
      if (p.tom / p.obs < 0.42) {
        out.push({ tono: 'naranja', txt: `"${p.n}" es muy observado pero poco tomado. Revisa su precio o mejora su presentación.` })
      } else if (p.tom > 0 && p.com / p.tom < 0.75) {
        out.push({ tono: 'rojo', txt: `Los clientes toman "${p.n}" pero muchos lo devuelven a la góndola. Revisa si el precio los frena.` })
      }
    }
    const mejor = [...l].sort((a, b) => b.conv - a.conv)[0]
    if (mejor) out.push({ tono: 'verde', txt: `"${mejor.n}" es tu producto estrella. Convierte ${mejor.conv.toFixed(0)}% de las miradas en ventas. Mantén su ubicación.` })

    const total = resumenCaras.reduce((s, c) => s + c.total, 0)
    if (total > 0) {
      const fria = [...resumenCaras].filter((c) => c.id !== 'K1').sort((a, b) => a.total - b.total)[0]
      const pct = (fria.total / total) * 100
      out.push({ tono: 'azul', txt: `La góndola de ${fria.nombre} recibe solo ${pct.toFixed(1)}% de la atención. Prueba moverla cerca de la entrada o de la caja.` })
      if (nivelOjos > 0) out.push({ tono: 'marca', txt: `El ${nivelOjos.toFixed(0)}% de las miradas cae a la altura de los ojos (1.0 a 1.6 m). Ubica ahí tus productos de mayor margen.` })
    }
    return out.slice(0, 5)
  }
}

export { fmt, POPULARIDAD }
