let todosLosPartidosCache = [];
let posAperturaCache = null;
let posClausuraCache = null;
let historicoPromediosCache = null;
let campeonesCopasCache = {};
let anioActivo = new Date().getFullYear();
let faseActual = "clausura";
let fechasDisponibles = [];
let fechaSeleccionada = "";

async function cargarTodo() {
  const antiCache = `?v=${Date.now()}`;
  try {
    const resHoy = await fetch(`data/live/hoy.json${antiCache}`);
    const dataHoy = await resHoy.json();
    anioActivo = dataHoy.anio || new Date().getFullYear();
    document.getElementById("ultima-act").textContent = `Act: ${dataHoy.actualizado}`;

    // Actualizar automáticamente los años en el menú lateral
    document.querySelectorAll(".menu-item.sub-item").forEach(btn => {
      btn.textContent = btn.textContent.replace(/202\d/g, anioActivo);
    });

    let partidosHistoricos = [];
    try {
      const resBackup = await fetch(`data/backup/partidos_${anioActivo}.json${antiCache}`);
      const dataBackup = await resBackup.json();
      partidosHistoricos = Object.values(dataBackup.partidos || {});
    } catch (err) {
      console.warn("Sin backup cargado aún.");
    }

    const mapaPartidos = new Map();
    [...(dataHoy.partidos || []), ...partidosHistoricos].forEach(p => {
      if (!p.fase && p.fecha) {
        const mes = parseInt(p.fecha.slice(5, 7), 10);
        p.fase = mes <= 6 ? "apertura" : "clausura";
      }
      mapaPartidos.set(p.id, p);
    });

    todosLosPartidosCache = Array.from(mapaPartidos.values()).sort((a, b) => {
      return (a.fecha || "").localeCompare(b.fecha || "");
    });

    asignarRondasFixture(todosLosPartidosCache.filter(p => p.fase === "apertura"));
    asignarRondasFixture(todosLosPartidosCache.filter(p => p.fase === "clausura"));

    try {
      const resClau = await fetch(`data/live/posiciones_clausura.json${antiCache}`);
      posClausuraCache = (await resClau.json()).datos;
    } catch (e) {}

    try {
      const resAp = await fetch(`data/live/posiciones_apertura.json${antiCache}`);
      posAperturaCache = (await resAp.json()).datos;
    } catch (e) {}

    try {
      const resProm = await fetch(`data/live/historico_promedios.json${antiCache}`);
      historicoPromediosCache = (await resProm.json()).temporadas;
    } catch (e) {}

    try {
      const resCopas = await fetch(`data/live/campeones_copas.json${antiCache}`);
      campeonesCopasCache = (await resCopas.json()).campeones || {};
    } catch (e) {}

    actualizarVistaPorFase();
  } catch (e) {
    console.error("Error cargando datos:", e);
  }
}

function asignarRondasFixture(partidosFase) {
  partidosFase.forEach((p, idx) => {
    if (idx < 240) {
      const numFecha = Math.floor(idx / 15) + 1;
      p.rondaCalculada = `Fecha ${numFecha}`;
    } else if (idx < 248) {
      p.rondaCalculada = "Octavos de Final";
    } else if (idx < 252) {
      p.rondaCalculada = "Cuartos de Final";
    } else if (idx < 254) {
      p.rondaCalculada = "Semifinal";
    } else {
      p.rondaCalculada = "Final";
    }
  });
}

function seleccionarFase(fase, btn) {
  faseActual = fase;
  document.querySelectorAll(".menu-item").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");

  const subTabs = document.getElementById("barra-sub-tabs");

  if (fase === "anual") {
    document.getElementById("titulo-torneo-activo").textContent = `Primera División - Tabla Anual ${anioActivo}`;
    subTabs.style.display = "none";
    document.querySelectorAll(".vista").forEach(v => v.classList.remove("active"));
    document.getElementById("vista-anual").classList.add("active");
    renderTablaAnual();
    return;
  }

  if (fase === "promedios") {
    document.getElementById("titulo-torneo-activo").textContent = `Primera División - Tabla de Promedios ${anioActivo}`;
    subTabs.style.display = "none";
    document.querySelectorAll(".vista").forEach(v => v.classList.remove("active"));
    document.getElementById("vista-promedios").classList.add("active");
    renderPromedios();
    return;
  }

  subTabs.style.display = "flex";
  const nombreFase = fase === "apertura" ? `Torneo Apertura ${anioActivo}` : `Torneo Clausura ${anioActivo}`;
  document.getElementById("titulo-torneo-activo").textContent = `Primera División - ${nombreFase}`;

  const tabActiva = document.querySelector(".sub-tab.active");
  const vistaDestino = tabActiva && tabActiva.textContent.trim() === "Posiciones" ? "posiciones" : "partidos";
  document.querySelectorAll(".vista").forEach(v => v.classList.remove("active"));
  document.getElementById(`vista-${vistaDestino}`).classList.add("active");

  actualizarVistaPorFase();
}
function actualizarVistaPorFase() {
  const partidosFase = todosLosPartidosCache.filter(p => p.fase === faseActual);

  const setFechas = new Set();
  partidosFase.forEach(p => setFechas.add(p.rondaCalculada));
  fechasDisponibles = Array.from(setFechas);

  const select = document.getElementById("selector-fecha");
  if (fechasDisponibles.length === 0) {
    select.innerHTML = `<option value="">Sin fechas cargadas</option>`;
    fechaSeleccionada = "";
  } else {
    select.innerHTML = fechasDisponibles.map(f => `<option value="${f}">${f}</option>`).join("");
    fechaSeleccionada = fechasDisponibles.at(-1);
    select.value = fechaSeleccionada;
  }

  renderPartidosDeFechaSeleccionada();

  const tablaAUsar = faseActual === "apertura" ? posAperturaCache : posClausuraCache;
  renderPosiciones(tablaAUsar);
  renderLlavesEnPosiciones(partidosFase, tablaAUsar);
}

function seleccionarFechaManual(valor) {
  fechaSeleccionada = valor;
  renderPartidosDeFechaSeleccionada();
}

function cambiarFechaRelativa(delta) {
  if (fechasDisponibles.length === 0) return;
  const idxActual = fechasDisponibles.indexOf(fechaSeleccionada);
  const nuevoIdx = idxActual + delta;
  if (nuevoIdx >= 0 && nuevoIdx < fechasDisponibles.length) {
    fechaSeleccionada = fechasDisponibles.at(nuevoIdx);
    document.getElementById("selector-fecha").value = fechaSeleccionada;
    renderPartidosDeFechaSeleccionada();
  }
}

function renderPartidosDeFechaSeleccionada() {
  const nombreFase = faseActual === "apertura" ? `APERTURA ${anioActivo}` : `CLAUSURA ${anioActivo}`;
  document.getElementById("titulo-lista-partidos").textContent = `${nombreFase} · ${fechaSeleccionada.toUpperCase()}`;

  const filtrados = todosLosPartidosCache.filter(
    p => p.fase === faseActual && p.rondaCalculada === fechaSeleccionada
  );
  renderPartidos(filtrados, "lista-partidos");
}

function formatearFechaEstado(p) {
  const fechaObj = p.fecha ? new Date(p.fecha) : null;
  const diaMes = fechaObj
    ? fechaObj.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", timeZone: "America/Argentina/Buenos_Aires" })
    : "";

  if (p.estado === "STATUS_FULL_TIME") {
    return `${diaMes} · Final`;
  }
  if (p.estado === "STATUS_IN_PROGRESS") {
    return `🔴 ${p.detalle_estado || "En vivo"}`;
  }
  const hora = fechaObj
    ? fechaObj.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Argentina/Buenos_Aires" })
    : "";
  return `${diaMes} · ${hora}hs`;
}

function renderPartidos(partidos, contenedorId) {
  const cont = document.getElementById(contenedorId);
  if (!partidos || partidos.length === 0) {
    cont.innerHTML = `<div style="padding:15px; text-align:center;">No hay partidos para esta fecha.</div>`;
    return;
  }

  cont.innerHTML = partidos.map(p => {
    const claseEstado = p.estado === "STATUS_IN_PROGRESS" ? "vivo" : (p.estado === "STATUS_FULL_TIME" ? "fin" : "");
    const esProgramado = p.estado === "STATUS_SCHEDULED";
    const marcadorTexto = esProgramado ? "vs" : `${p.local.goles} - ${p.visitante.goles}`;

    return `
      <div class="partido-fila">
        <div class="estado ${claseEstado}">${formatearFechaEstado(p)}</div>
        <div class="equipo local">${p.local.nombre} <img src="${p.local.escudo}" alt=""></div>
        <div class="marcador">${marcadorTexto}</div>
        <div class="equipo visitante"><img src="${p.visitante.escudo}" alt=""> ${p.visitante.nombre}</div>
      </div>
    `;
  }).join("");
}

function ordenarCrucesPorArbol(octavos, cuartos, semis, finalArr) {
  const buscarPartidoDeEquipos = (lista, eq1, eq2) => {
    return lista.find(p =>
      [p.local.nombre, p.visitante.nombre].includes(eq1) ||
      [p.local.nombre, p.visitante.nombre].includes(eq2)
    );
  };

  if (finalArr.length === 1 && semis.length === 2) {
    const fin = finalArr.at(0);
    const semi1 = buscarPartidoDeEquipos(semis, fin.local.nombre, "") || semis.at(0);
    const semi2 = semis.find(s => s.id !== semi1.id) || semis.at(1);
    semis = [semi1, semi2];
  }

  if (semis.length === 2 && cuartos.length === 4) {
    const cuartosOrdenados = [];
    semis.forEach(s => {
      const c1 = buscarPartidoDeEquipos(cuartos, s.local.nombre, "");
      const c2 = buscarPartidoDeEquipos(cuartos, s.visitante.nombre, "");
      if (c1 && !cuartosOrdenados.includes(c1)) cuartosOrdenados.push(c1);
      if (c2 && !cuartosOrdenados.includes(c2)) cuartosOrdenados.push(c2);
    });
    cuartos.forEach(c => { if (!cuartosOrdenados.includes(c)) cuartosOrdenados.push(c); });
    cuartos = cuartosOrdenados;
  }

  if (cuartos.length === 4 && octavos.length === 8) {
    const octavosOrdenados = [];
    cuartos.forEach(c => {
      const o1 = buscarPartidoDeEquipos(octavos, c.local.nombre, "");
      const o2 = buscarPartidoDeEquipos(octavos, c.visitante.nombre, "");
      if (o1 && !octavosOrdenados.includes(o1)) octavosOrdenados.push(o1);
      if (o2 && !octavosOrdenados.includes(o2)) octavosOrdenados.push(o2);
    });
    octavos.forEach(o => { if (!octavosOrdenados.includes(o)) octavosOrdenados.push(o); });
    octavos = octavosOrdenados;
  }

  return { octavos, cuartos, semis, finalArr };
}

function renderTarjetaLlave(p, esFinal = false) {
  if (!p) {
    return `
      <div class="llave-card ${esFinal ? "final-card" : ""}">
        <div class="llave-fecha"><span>A definir</span></div>
        <div class="llave-equipo"><div class="llave-eq-info"><span>Por definir</span></div><span class="llave-goles">-</span></div>
        <div class="llave-equipo"><div class="llave-eq-info"><span>Por definir</span></div><span class="llave-goles">-</span></div>
      </div>
    `;
  }

  const finalizado = p.estado === "STATUS_FULL_TIME";
  const golesL = Number(p.local.goles || 0);
  const golesV = Number(p.visitante.goles || 0);
  const detalle = (p.detalle_estado || "").toLowerCase();

  let ganaLocal = false;
  let ganaVisitante = false;
  if (finalizado) {
    if (golesL > golesV) ganaLocal = true;
    else if (golesV > golesL) ganaVisitante = true;
    else if (detalle.includes(p.local.abreviatura?.toLowerCase() || "___")) ganaLocal = true;
    else if (detalle.includes(p.visitante.abreviatura?.toLowerCase() || "___")) ganaVisitante = true;
  }

  const fechaCorta = p.fecha
    ? new Date(p.fecha).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", timeZone: "America/Argentina/Buenos_Aires" })
    : (p.etiquetaSub || "Proyección");

  return `
    <div class="llave-card ${esFinal ? "final-card" : ""}">
      <div class="llave-fecha">
        <span>${fechaCorta}</span>
        <span>${finalizado ? p.detalle_estado : (p.etiquetaEstado || "Programado")}</span>
      </div>
      <div class="llave-equipo ${ganaLocal ? "ganador" : ""}">
        <div class="llave-eq-info">
          ${p.local.escudo ? `<img src="${p.local.escudo}" alt="">` : ""}
          <span>${p.local.nombre}</span>
        </div>
        <span class="llave-goles">${p.estado === "STATUS_SCHEDULED" ? "-" : p.local.goles}</span>
      </div>
      <div class="llave-equipo ${ganaVisitante ? "ganador" : ""}">
        <div class="llave-eq-info">
          ${p.visitante.escudo ? `<img src="${p.visitante.escudo}" alt="">` : ""}
          <span>${p.visitante.nombre}</span>
        </div>
        <span class="llave-goles">${p.estado === "STATUS_SCHEDULED" ? "-" : p.visitante.goles}</span>
      </div>
    </div>
  `;
}

function generarOctavosProyectados(datosPos) {
  const grupos = datosPos?.children || [];
  if (grupos.length < 2) return [];

  const ordenarZona = (grupo) => {
    return [...(grupo.standings?.entries || [])].sort((a, b) => {
      const getStat = (item, name) => Number((item.stats || []).find(s => s.name === name)?.value || 0);
      const ptsDiff = getStat(b, "points") - getStat(a, "points");
      if (ptsDiff !== 0) return ptsDiff;
      return getStat(b, "pointDifferential") - getStat(a, "pointDifferential");
    });
  };

  const zonaA = ordenarZona(grupos.at(0));
  const zonaB = ordenarZona(grupos.at(1));
  if (zonaA.length < 8 || zonaB.length < 8) return [];

  const armarCruce = (eqL, posL, eqV, posV) => ({
    estado: "STATUS_SCHEDULED",
    etiquetaSub: "Cruce proyectado",
    etiquetaEstado: `${posL} vs ${posV}`,
    local: { nombre: `${posL} ${eqL.team.displayName}`, escudo: eqL.team.logos?.at(0)?.href || "", goles: "-" },
    visitante: { nombre: `${posV} ${eqV.team.displayName}`, escudo: eqV.team.logos?.at(0)?.href || "", goles: "-" }
  });

  return [
    armarCruce(zonaA.at(0), "1°A", zonaB.at(7), "8°B"),
    armarCruce(zonaB.at(3), "4°B", zonaA.at(4), "5°A"),
    armarCruce(zonaB.at(1), "2°B", zonaA.at(6), "7°A"),
    armarCruce(zonaA.at(2), "3°A", zonaB.at(5), "6°B"),
    armarCruce(zonaB.at(0), "1°B", zonaA.at(7), "8°A"),
    armarCruce(zonaA.at(3), "4°A", zonaB.at(4), "5°B"),
    armarCruce(zonaA.at(1), "2°A", zonaB.at(6), "7°B"),
    armarCruce(zonaB.at(2), "3°B", zonaA.at(5), "6°A")
  ];
}
function renderLlavesEnPosiciones(partidosFase, datosPos) {
  const bloque = document.getElementById("bloque-llaves");
  const cont = document.getElementById("contenedor-llaves");
  const nombreFase = faseActual === "apertura" ? `APERTURA ${anioActivo}` : `CLAUSURA ${anioActivo}`;

  const fechasJugadas = new Set();
  partidosFase.forEach(p => {
    if (p.rondaCalculada?.startsWith("Fecha ") && p.estado !== "STATUS_SCHEDULED") {
      const n = parseInt(p.rondaCalculada.replace("Fecha ", ""), 10);
      if (!isNaN(n)) fechasJugadas.add(n);
    }
  });
  const maxFechaJugada = fechasJugadas.size > 0 ? Math.max(...fechasJugadas) : 0;

  let octavos = partidosFase.filter(p => p.rondaCalculada === "Octavos de Final");
  let cuartos = partidosFase.filter(p => p.rondaCalculada === "Cuartos de Final");
  let semis = partidosFase.filter(p => p.rondaCalculada === "Semifinal");
  let finalArr = partidosFase.filter(p => p.rondaCalculada === "Final");

  if (maxFechaJugada < 14 && octavos.length === 0) {
    bloque.style.display = "none";
    return;
  }

  let esProyeccion = false;
  if (octavos.length === 0) {
    octavos = generarOctavosProyectados(datosPos);
    esProyeccion = true;
  }

  if (octavos.length === 0) {
    bloque.style.display = "none";
    return;
  }

  bloque.style.display = "block";
  document.getElementById("titulo-playoffs").textContent = esProyeccion
    ? `PROYECCIÓN DE PLAYOFFS (A FALTA DE ${Math.max(0, 16 - maxFechaJugada)} FECHAS) - ${nombreFase}`
    : `CUADRO DE PLAYOFFS - ${nombreFase}`;

  const ordenados = ordenarCrucesPorArbol(octavos, cuartos, semis, finalArr);

  const cuartosSlots = Array.from({ length: 4 }, (_, i) => ordenados.cuartos.at(i) || null);
  const semisSlots = Array.from({ length: 2 }, (_, i) => ordenados.semis.at(i) || null);
  const finalSlot = new Array(ordenados.finalArr.at(0) || null);

  cont.innerHTML = `
    <div class="bracket-grid">
      <div class="bracket-col">
        <div class="bracket-col-titulo">Octavos de Final</div>
        ${ordenados.octavos.map(p => renderTarjetaLlave(p)).join("")}
      </div>
      <div class="bracket-col">
        <div class="bracket-col-titulo">Cuartos de Final</div>
        ${cuartosSlots.map(p => renderTarjetaLlave(p)).join("")}
      </div>
      <div class="bracket-col">
        <div class="bracket-col-titulo">Semifinales</div>
        ${semisSlots.map(p => renderTarjetaLlave(p)).join("")}
      </div>
      <div class="bracket-col">
        <div class="bracket-col-titulo">🏆 Final</div>
        ${finalSlot.map(p => renderTarjetaLlave(p, true)).join("")}
      </div>
    </div>
  `;
}

function renderPosiciones(datos) {
  const cont = document.getElementById("contenedor-tablas");
  const grupos = datos?.children || new Array();
  if (grupos.length === 0) {
    cont.innerHTML = `<div style="padding:15px; background:#11151c; border:1px solid #1e242d;">Tabla de posiciones no disponible para esta fase.</div>`;
    return;
  }

  cont.innerHTML = grupos.map(grupo => {
    const filas = Array.from(grupo.standings?.entries || new Array()).sort((a, b) => {
      const getStat = (item, name) => Number((item.stats || new Array()).find(s => s.name === name)?.value || 0);
      const ptsDiff = getStat(b, "points") - getStat(a, "points");
      if (ptsDiff !== 0) return ptsDiff;
      return getStat(b, "pointDifferential") - getStat(a, "pointDifferential");
    });

    return `
      <div class="titulo-seccion">${grupo.name || "Tabla General"}</div>
      <table>
        <thead>
          <tr><th>#</th><th style="text-align:left;">Equipo</th><th>Pts</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>DG</th></tr>
        </thead>
        <tbody>
          ${filas.map((item, idx) => {
            const eq = item.team;
            const stats = {};
            (item.stats || new Array()).forEach(s => stats[s.name] = s.displayValue);
            return `
              <tr>
                <td>${idx + 1}</td>
                <td class="nom-eq"><img src="${eq.logos?.at(0)?.href || ''}" alt=""> ${eq.displayName}</td>
                <td style="font-weight:bold; color:#10b981;">${stats.points || 0}</td>
                <td>${stats.gamesPlayed || 0}</td>
                <td>${stats.wins || 0}</td>
                <td>${stats.ties || 0}</td>
                <td>${stats.losses || 0}</td>
                <td>${stats.pointDifferential || 0}</td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    `;
  }).join("");
}

function obtenerCampeonDeTorneo(fase) {
  const finalPartido = todosLosPartidosCache.find(
    p => p.fase === fase && p.rondaCalculada === "Final" && p.estado === "STATUS_FULL_TIME"
  );
  if (!finalPartido) return null;

  const gL = Number(finalPartido.local.goles || 0);
  const gV = Number(finalPartido.visitante.goles || 0);
  const det = (finalPartido.detalle_estado || "").toLowerCase();

  if (gL > gV) return finalPartido.local.nombre;
  if (gV > gL) return finalPartido.visitante.nombre;
  if (det.includes(finalPartido.local.abreviatura?.toLowerCase() || "___")) return finalPartido.local.nombre;
  if (det.includes(finalPartido.visitante.abreviatura?.toLowerCase() || "___")) return finalPartido.visitante.nombre;
  return null;
}

function obtenerEquipoDescensoPromedio() {
  const equipos = new Map();
  const anio1 = anioActivo - 2;
  const anio2 = anioActivo - 1;

  const registrar = (datosPos) => {
    (datosPos?.children || new Array()).forEach(grupo => {
      (grupo.standings?.entries || new Array()).forEach(item => {
        const eq = item.team;
        const id = eq.id || eq.displayName;
        const getNum = (name) => Number((item.stats || new Array()).find(s => s.name === name)?.value || 0);
        if (!equipos.has(id)) {
          equipos.set(id, { id, nombre: eq.displayName, pts: 0, pj: 0 });
        }
        const reg = equipos.get(id);
        reg.pts += getNum("points");
        reg.pj += getNum("gamesPlayed");
      });
    });
  };

  registrar(posAperturaCache);
  registrar(posClausuraCache);

  [String(anio1), String(anio2)].forEach(anioStr => {
    const listaTablas = historicoPromediosCache?.[anioStr] || new Array();
    listaTablas.forEach(datosPos => {
      (datosPos?.children || new Array()).forEach(grupo => {
        (grupo.standings?.entries || new Array()).forEach(item => {
          const eq = item.team;
          const id = eq.id || eq.displayName;
          if (!equipos.has(id)) return;
          const getNum = (name) => Number((item.stats || new Array()).find(s => s.name === name)?.value || 0);
          const reg = equipos.get(id);
          reg.pts += getNum("points");
          reg.pj += getNum("gamesPlayed");
        });
      });
    });
  });

  const ordenados = Array.from(equipos.values())
    .map(e => ({ ...e, prom: e.pj > 0 ? e.pts / e.pj : 0 }))
    .sort((a, b) => (b.prom !== a.prom ? b.prom - a.prom : b.pts - a.pts));

  return ordenados.length > 0 ? ordenados.at(-1).id : null;
}

function renderTablaAnual() {
  const cont = document.getElementById("contenedor-tabla-anual");
  const acumulados = new Map();

  const sumarTorneo = (datosPos) => {
    (datosPos?.children || new Array()).forEach(grupo => {
      (grupo.standings?.entries || new Array()).forEach(item => {
        const eq = item.team;
        const id = eq.id || eq.displayName;
        const getNum = (name) => Number((item.stats || new Array()).find(s => s.name === name)?.value || 0);

        if (!acumulados.has(id)) {
          acumulados.set(id, {
            id,
            nombre: eq.displayName,
            escudo: eq.logos?.at(0)?.href || "",
            pts: 0, pj: 0, g: 0, e: 0, p: 0, gf: 0, gc: 0, dg: 0
          });
        }
        const reg = acumulados.get(id);
        reg.pts += getNum("points");
        reg.pj += getNum("gamesPlayed");
        reg.g += getNum("wins");
        reg.e += getNum("ties");
        reg.p += getNum("losses");
        reg.gf += getNum("pointsFor");
        reg.gc += getNum("pointsAgainst");
        reg.dg += getNum("pointDifferential");
      });
    });
  };

  sumarTorneo(posAperturaCache);
  sumarTorneo(posClausuraCache);

  const listaAnual = Array.from(acumulados.values()).sort((a, b) => {
    if (b.pts !== a.pts) return b.pts - a.pts;
    if (b.dg !== a.dg) return b.dg - a.dg;
    return b.gf - a.gf;
  });

  if (listaAnual.length === 0) {
    cont.innerHTML = `<div style="padding:15px; background:#11151c; border:1px solid #1e242d;">No hay datos suficientes para armar la Tabla Anual.</div>`;
    return;
  }

  const directos = new Map();
  Object.entries(campeonesCopasCache).forEach(([eq, motivo]) => directos.set(eq.toLowerCase(), motivo));

  const campApertura = obtenerCampeonDeTorneo("apertura");
  if (campApertura) directos.set(campApertura.toLowerCase(), "Camp. Apertura");

  const campClausura = obtenerCampeonDeTorneo("clausura");
  if (campClausura) directos.set(campClausura.toLowerCase(), "Camp. Clausura");

  const buscarMotivoDirecto = (nombreEquipo) => {
    const nom = nombreEquipo.toLowerCase();
    for (const [clave, motivo] of directos.entries()) {
      if (nom.includes(clave) || clave.includes(nom)) return motivo;
    }
    return null;
  };

  // Detectar quién desciende por Tabla Anual (si el último ya desciende por Promedios, corre al anteúltimo)
  const idDescensoPromedio = obtenerEquipoDescensoPromedio();
  let idDescensoAnual = null;
  for (let i = listaAnual.length - 1; i >= 0; i--) {
    if (listaAnual.at(i).id !== idDescensoPromedio) {
      idDescensoAnual = listaAnual.at(i).id;
      break;
    }
  }

  let cuposLibAnual = 3;
  let cuposSudAnual = 6;
  const anioCopa = anioActivo + 1;

  cont.innerHTML = `
    <div class="titulo-seccion">TABLA GENERAL ANUAL ${anioActivo} (COPAS ${anioCopa} Y DESCENSO)</div>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th style="text-align:left;">Equipo</th>
          <th>Pts</th>
          <th>PJ</th>
          <th>G</th>
          <th>E</th>
          <th>P</th>
          <th>DG</th>
          <th style="text-align:left;">Destino</th>
        </tr>
      </thead>
      <tbody>
        ${listaAnual.map((eq, idx) => {
          const pos = idx + 1;
          const motivoDirecto = buscarMotivoDirecto(eq.nombre);
          let bordeEstado = "";
          let etiquetaDestino = "";

          if (eq.id === idDescensoAnual) {
            bordeEstado = "border-left: 3px solid #f43f5e;";
            etiquetaDestino = `<span style="color:#f43f5e; font-weight:700; font-size:11px;">DESCENSO · Tabla Anual</span>`;
          } else if (eq.id === idDescensoPromedio) {
            bordeEstado = "border-left: 3px solid #fb7185;";
            etiquetaDestino = `<span style="color:#fb7185; font-weight:600; font-size:11px;">Desciende por Promedio</span>`;
          } else if (motivoDirecto) {
            bordeEstado = "border-left: 3px solid #10b981;";
            etiquetaDestino = `<span style="color:#10b981; font-weight:700; font-size:11px;">LIB · ${motivoDirecto}</span>`;
          } else if (cuposLibAnual > 0) {
            bordeEstado = "border-left: 3px solid #10b981;";
            etiquetaDestino = `<span style="color:#10b981; font-weight:700; font-size:11px;">LIB · Tabla Anual</span>`;
            cuposLibAnual--;
          } else if (cuposSudAnual > 0) {
            bordeEstado = "border-left: 3px solid #38bdf8;";
            etiquetaDestino = `<span style="color:#38bdf8; font-weight:700; font-size:11px;">SUD · Tabla Anual</span>`;
            cuposSudAnual--;
          }

          return `
            <tr>
              <td style="${bordeEstado} font-weight:700;">${pos}</td>
              <td class="nom-eq"><img src="${eq.escudo}" alt=""> ${eq.nombre}</td>
              <td style="font-weight:bold; color:#10b981;">${eq.pts}</td>
              <td>${eq.pj}</td>
              <td>${eq.g}</td>
              <td>${eq.e}</td>
              <td>${eq.p}</td>
              <td>${eq.dg > 0 ? "+" + eq.dg : eq.dg}</td>
              <td style="text-align:left;">${etiquetaDestino}</td>
            </tr>
          `;
        }).join("")}
      </tbody>
    </table>
    <div style="font-size:11px; color:#64748b; display:flex; flex-wrap:wrap; gap:16px; padding:4px 2px;">
      <span><strong style="color:#10b981;">▎</strong> Copa Libertadores ${anioCopa}</span>
      <span><strong style="color:#38bdf8;">▎</strong> Copa Sudamericana ${anioCopa}</span>
      <span><strong style="color:#f43f5e;">▎</strong> Descenso por Tabla Anual</span>
    </div>
  `;
}

function renderPromedios() {
  const cont = document.getElementById("contenedor-promedios");
  const equipos = new Map();
  const anio1 = anioActivo - 2;
  const anio2 = anioActivo - 1;

  const registrarEquipoActual = (datosPos) => {
    (datosPos?.children || new Array()).forEach(grupo => {
      (grupo.standings?.entries || new Array()).forEach(item => {
        const eq = item.team;
        const id = eq.id || eq.displayName;
        const getNum = (name) => Number((item.stats || new Array()).find(s => s.name === name)?.value || 0);

        if (!equipos.has(id)) {
          equipos.set(id, {
            id,
            nombre: eq.displayName,
            escudo: eq.logos?.at(0)?.href || "",
            p1: 0, pj1: 0,
            p2: 0, pj2: 0,
            p3: 0, pj3: 0
          });
        }
        const reg = equipos.get(id);
        reg.p3 += getNum("points");
        reg.pj3 += getNum("gamesPlayed");
      });
    });
  };

  registrarEquipoActual(posAperturaCache);
  registrarEquipoActual(posClausuraCache);

  const sumarHistorico = (anioStr, campoPts, campoPj) => {
    const listaTablas = historicoPromediosCache?.[anioStr] || new Array();
    listaTablas.forEach(datosPos => {
      (datosPos?.children || new Array()).forEach(grupo => {
        (grupo.standings?.entries || new Array()).forEach(item => {
          const eq = item.team;
          const id = eq.id || eq.displayName;
          if (!equipos.has(id)) return;
          const getNum = (name) => Number((item.stats || new Array()).find(s => s.name === name)?.value || 0);
          const reg = equipos.get(id);
          reg[campoPts] += getNum("points");
          reg[campoPj] += getNum("gamesPlayed");
        });
      });
    });
  };

  sumarHistorico(String(anio1), "p1", "pj1");
  sumarHistorico(String(anio2), "p2", "pj2");

  const tabla = Array.from(equipos.values()).map(eq => {
    const ptsTotales = eq.p1 + eq.p2 + eq.p3;
    const pjTotales = eq.pj1 + eq.pj2 + eq.pj3;
    const prom = pjTotales > 0 ? (ptsTotales / pjTotales) : 0;
    return { ...eq, ptsTotales, pjTotales, prom };
  }).sort((a, b) => {
    if (b.prom !== a.prom) return b.prom - a.prom;
    return b.ptsTotales - a.ptsTotales;
  });

  if (tabla.length === 0) {
    cont.innerHTML = `<div style="padding:15px; background:#11151c; border:1px solid #1e242d;">No hay datos suficientes para calcular promedios.</div>`;
    return;
  }

  cont.innerHTML = `
    <div class="titulo-seccion">TABLA DE PROMEDIOS ${anioActivo} (TEMPORADAS ${anio1} · ${anio2} · ${anioActivo})</div>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th style="text-align:left;">Equipo</th>
          <th>${anio1}</th>
          <th>${anio2}</th>
          <th>${anioActivo}</th>
          <th>Pts</th>
          <th>PJ</th>
          <th>Prom</th>
        </tr>
      </thead>
      <tbody>
        ${tabla.map((eq, idx) => {
          const pos = idx + 1;
          const esDescenso = pos === tabla.length;
          const bordeDescenso = esDescenso ? "border-left: 3px solid #f43f5e;" : "";
          const colorProm = esDescenso ? "#f43f5e" : "#10b981";

          return `
            <tr>
              <td style="${bordeDescenso} font-weight:700;">${pos}</td>
              <td class="nom-eq"><img src="${eq.escudo}" alt=""> ${eq.nombre}</td>
              <td style="color:#94a3b8;">${eq.pj1 > 0 ? eq.p1 : "-"}</td>
              <td style="color:#94a3b8;">${eq.pj2 > 0 ? eq.p2 : "-"}</td>
              <td>${eq.p3}</td>
              <td style="font-weight:700;">${eq.ptsTotales}</td>
              <td>${eq.pjTotales}</td>
              <td style="font-weight:800; color:${colorProm};">${eq.prom.toFixed(3)}</td>
            </tr>
          `;
        }).join("")}
      </tbody>
    </table>
    <div style="font-size:11px; color:#64748b; padding:4px 2px;">
      <span><strong style="color:#f43f5e;">▎</strong> Zona de Descenso por Promedio</span>
    </div>
  `;
}

function cambiarVista(vista, btn) {
  document.querySelectorAll(".sub-tab").forEach(t => t.classList.remove("active"));
  document.querySelectorAll(".vista").forEach(v => v.classList.remove("active"));
  btn.classList.add("active");
  document.getElementById(`vista-${vista}`).classList.add("active");
}

function forzarActualizacion() {
  cargarTodo();
}

cargarTodo();
