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

let backupPorAnioCache = {};
let temporadaStatsActiva = "";

async function abrirSectorEstadisticas(btn) {
  document.querySelectorAll(".menu-item").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");

  document.getElementById("barra-sub-tabs").style.display = "none";
  document.getElementById("titulo-torneo-activo").textContent = "Estadísticas - Por Equipo y Jugador";

  document.querySelectorAll(".vista").forEach(v => v.classList.remove("active"));
  document.getElementById("vista-estadisticas").classList.add("active");

  const selectTemp = document.getElementById("stats-temporada");
  if (selectTemp.options.length === 0) {
    const aniosDisponibles = [];
    for (let y = 2026; y <= anioActivo; y++) {
      aniosDisponibles.push(String(y));
    }
    selectTemp.innerHTML = aniosDisponibles.reverse().map(a => `<option value="${a}">${a}</option>`).join("");
  }

  temporadaStatsActiva = selectTemp.value;
  await cargarTemporadaStats(temporadaStatsActiva);
}

async function cambiarTemporadaStats(anio) {
  temporadaStatsActiva = anio;
  await cargarTemporadaStats(anio);
}

async function cargarTemporadaStats(anio) {
  const selectEq = document.getElementById("stats-equipo");
  selectEq.innerHTML = `<option value="">Cargando equipos...</option>`;

  if (!backupPorAnioCache[anio]) {
    try {
      const res = await fetch(`data/backup/partidos_${anio}.json?v=${Date.now()}`);
      const data = await res.json();
      backupPorAnioCache[anio] = Object.values(data.partidos || {});
    } catch (e) {
      backupPorAnioCache[anio] = [];
    }
  }

  const partidos = backupPorAnioCache[anio];
  const setEquipos = new Set();
  partidos.forEach(p => {
    if (p.local?.nombre) setEquipos.add(p.local.nombre);
    if (p.visitante?.nombre) setEquipos.add(p.visitante.nombre);
  });

  const listaEquipos = Array.from(setEquipos).sort((a, b) => a.localeCompare(b));
  if (listaEquipos.length === 0) {
    selectEq.innerHTML = `<option value="">Sin datos en ${anio}</option>`;
    document.getElementById("resumen-equipo-cards").innerHTML = "No hay partidos guardados en esta temporada aún.";
    document.getElementById("tbody-stats-jugadores").innerHTML = "";
    return;
  }

  const eqPrevio = selectEq.value;
  selectEq.innerHTML = listaEquipos.map(eq => `<option value="${eq}">${eq}</option>`).join("");
  if (eqPrevio && listaEquipos.includes(eqPrevio)) {
    selectEq.value = eqPrevio;
  }

  renderDetalleEquipoStats();
}
function renderDetalleEquipoStats() {
  const equipo = document.getElementById("stats-equipo").value;
  const partidos = backupPorAnioCache[temporadaStatsActiva] || [];

  document.getElementById("titulo-stats-equipo").textContent = `RESUMEN DEL EQUIPO · ${equipo.toUpperCase()} (${temporadaStatsActiva})`;
  document.getElementById("titulo-stats-jugadores").textContent = `PLANTEL Y ESTADÍSTICAS INDIVIDUALES · ${equipo.toUpperCase()}`;

  const eqStats = {
    pj: 0, golesFavor: 0, golesContra: 0,
    corners: 0, tiros: 0, tirosArco: 0, tirosBloq: 0,
    offsides: 0, foulsCom: 0, amarillas: 0, rojas: 0
  };

  const jugadoresMap = new Map();

  partidos.forEach(p => {
    if (p.estado !== "STATUS_FULL_TIME") return;
    const esLocal = p.local?.nombre === equipo;
    const esVisitante = p.visitante?.nombre === equipo;
    if (!esLocal && !esVisitante) return;

    eqStats.pj += 1;
    eqStats.golesFavor += Number(esLocal ? p.local.goles : p.visitante.goles) || 0;
    eqStats.golesContra += Number(esLocal ? p.visitante.goles : p.local.goles) || 0;

    const stEq = p.stats_equipos?.[equipo] || {};
    eqStats.corners += Number(stEq.corners) || 0;
    eqStats.tiros += Number(stEq.tiros_totales) || 0;
    eqStats.tirosArco += Number(stEq.tiros_al_arco) || 0;
    eqStats.tirosBloq += Number(stEq.tiros_bloqueados) || 0;
    eqStats.offsides += Number(stEq.offsides) || 0;
    eqStats.foulsCom += Number(stEq.fouls_cometidos) || 0;
    eqStats.amarillas += Number(stEq.amarillas) || 0;
    eqStats.rojas += Number(stEq.rojas) || 0;

    (p.jugadores || []).forEach(j => {
      if (j.equipo !== equipo) return;
      const nom = j.jugador;
      if (!jugadoresMap.has(nom)) {
        jugadoresMap.set(nom, {
          nombre: nom,
          posicion: j.posicion || "-",
          pj: 0, goles: 0, asistencias: 0,
          tiros: 0, tirosArco: 0, tirosBloq: 0,
          corners: 0, offsides: 0,
          foulCom: 0, foulRec: 0,
          amarillas: 0, rojas: 0
        });
      }
      const reg = jugadoresMap.get(nom);
      if (j.posicion) reg.posicion = j.posicion;
      reg.pj += 1;
      reg.goles += Number(j.goles) || 0;
      reg.asistencias += Number(j.asistencias) || 0;
      reg.tiros += Number(j.tiros) || 0;
      reg.tirosArco += Number(j.tiros_al_arco) || 0;
      reg.tirosBloq += Number(j.tiros_bloqueados) || 0;
      reg.corners += Number(j.corners) || 0;
      reg.offsides += Number(j.offsides) || 0;
      reg.foulCom += Number(j.foul_cometido) || 0;
      reg.foulRec += Number(j.foul_recibido) || 0;
      reg.amarillas += Number(j.amarillas) || 0;
      reg.rojas += Number(j.rojas) || 0;
    });
  });

  const prom = (val) => (eqStats.pj > 0 ? (val / eqStats.pj).toFixed(2) : "0.00");

  const tarjetas = [
    { label: "Partidos Jugados", val: eqStats.pj, sub: `${eqStats.golesFavor} GF / ${eqStats.golesContra} GC` },
    { label: "Goles a Favor", val: eqStats.golesFavor, sub: `Prom: ${prom(eqStats.golesFavor)} / part` },
    { label: "Corners", val: eqStats.corners, sub: `Prom: ${prom(eqStats.corners)} / part` },
    { label: "Tiros Totales", val: eqStats.tiros, sub: `Prom: ${prom(eqStats.tiros)} / part` },
    { label: "Tiros al Arco", val: eqStats.tirosArco, sub: `Prom: ${prom(eqStats.tirosArco)} / part` },
    { label: "Tiros Bloqueados", val: eqStats.tirosBloq, sub: `Prom: ${prom(eqStats.tirosBloq)} / part` },
    { label: "Offsides", val: eqStats.offsides, sub: `Prom: ${prom(eqStats.offsides)} / part` },
    { label: "Fouls Cometidos", val: eqStats.foulsCom, sub: `Prom: ${prom(eqStats.foulsCom)} / part` },
    { label: "Amarillas", val: eqStats.amarillas, sub: `Prom: ${prom(eqStats.amarillas)} / part` },
    { label: "Rojas", val: eqStats.rojas, sub: `Prom: ${prom(eqStats.rojas)} / part` }
  ];

  document.getElementById("resumen-equipo-cards").innerHTML = tarjetas.map(t => `
    <div class="stat-box">
      <div class="stat-box-label">${t.label}</div>
      <div class="stat-box-val">${t.val}</div>
      <div class="stat-box-prom">${t.sub}</div>
    </div>
  `).join("");

  const listaJugadores = Array.from(jugadoresMap.values()).sort((a, b) => {
    if (b.goles !== a.goles) return b.goles - a.goles;
    if (b.asistencias !== a.asistencias) return b.asistencias - a.asistencias;
    return b.pj - a.pj;
  });

  const tbody = document.getElementById("tbody-stats-jugadores");
  if (listaJugadores.length === 0) {
    tbody.innerHTML = `<tr><td colspan="14" style="padding:14px; color:#64748b;">Aún no hay planillas individuales cargadas para este equipo (corré el workflow en Actions).</td></tr>`;
    return;
  }

  tbody.innerHTML = listaJugadores.map(j => `
    <tr>
      <td style="text-align:left; font-weight:700; color:#f1f5f9;">${j.nombre}</td>
      <td style="color:#64748b; font-size:11px;">${j.posicion}</td>
      <td>${j.pj}</td>
      <td style="color:#10b981; font-weight:800;">${j.goles}</td>
      <td style="color:#38bdf8; font-weight:700;">${j.asistencias}</td>
      <td>${j.tiros}</td>
      <td>${j.tirosArco}</td>
      <td>${j.tirosBloq}</td>
      <td>${j.corners}</td>
      <td>${j.offsides}</td>
      <td>${j.foulCom}</td>
      <td>${j.foulRec}</td>
      <td style="color:#facc15; font-weight:700;">${j.amarillas}</td>
      <td style="color:#f43f5e; font-weight:700;">${j.rojas}</td>
    </tr>
  `).join("");
}
let premierPartidosCache = null;
let premierPosicionesCache = null;

async function seleccionarPremier(btn) {
  faseActual = "premier";
  document.querySelectorAll(".menu-item").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");

  const subTabs = document.getElementById("barra-sub-tabs");
  subTabs.style.display = "flex";
  document.getElementById("titulo-torneo-activo").textContent = "Inglaterra - Premier League 2026/27";

  const tabActiva = document.querySelector(".sub-tab.active");
  const vistaDestino = tabActiva && tabActiva.textContent.trim() === "Posiciones" ? "posiciones" : "partidos";
  document.querySelectorAll(".vista").forEach(v => v.classList.remove("active"));
  document.getElementById(`vista-${vistaDestino}`).classList.add("active");

  if (!premierPartidosCache) {
    try {
      const antiCache = `?v=${Date.now()}`;
      const resBackup = await fetch(`data/backup/premier_2026-27.json${antiCache}`);
      const dataBackup = await resBackup.json();
      premierPartidosCache = Object.values(dataBackup.partidos || {}).sort((a, b) => (a.fecha || "").localeCompare(b.fecha || ""));
      premierPartidosCache.forEach(p => {
        p.fase = "premier";
        p.rondaCalculada = p.jornada ? `Fecha ${p.jornada}` : "Jornada";
      });
    } catch (e) {
      premierPartidosCache = [];
    }
  }

  if (!premierPosicionesCache) {
    try {
      const resPos = await fetch(`data/live/premier_posiciones.json?v=${Date.now()}`);
      premierPosicionesCache = (await resPos.json()).datos;
    } catch (e) {
      premierPosicionesCache = {};
    }
  }

  // Cargar fechas y tabla de Premier League en la vista actual
  const setFechas = new Set();
  premierPartidosCache.forEach(p => setFechas.add(p.rondaCalculada));
  fechasDisponibles = Array.from(setFechas);

  const select = document.getElementById("selector-fecha");
  select.innerHTML = fechasDisponibles.map(f => `<option value="${f}">${f}</option>`).join("");
  fechaSeleccionada = fechasDisponibles.at(-1) || "";
  select.value = fechaSeleccionada;

  document.getElementById("titulo-lista-partidos").textContent = `PREMIER LEAGUE · ${fechaSeleccionada.toUpperCase()}`;
  const filtrados = premierPartidosCache.filter(p => p.rondaCalculada === fechaSeleccionada);
  renderPartidos(filtrados, "lista-partidos");

  renderPosiciones(premierPosicionesCache);
  document.getElementById("bloque-llaves").style.display = "none";
}

// Sobrescribir navegación de fechas para que funcione tanto en Argentina como en Premier League
const _renderFechaOriginal = renderPartidosDeFechaSeleccionada;
renderPartidosDeFechaSeleccionada = function() {
  if (faseActual === "premier") {
    document.getElementById("titulo-lista-partidos").textContent = `PREMIER LEAGUE · ${fechaSeleccionada.toUpperCase()}`;
    const filtrados = (premierPartidosCache || []).filter(p => p.rondaCalculada === fechaSeleccionada);
    renderPartidos(filtrados, "lista-partidos");
    return;
  }
  _renderFechaOriginal();
};

// Soporte para Premier League dentro de Estadísticas
let ligaStatsActiva = "arg";
async function cambiarLigaStats(liga) {
  ligaStatsActiva = liga;
  const selectTemp = document.getElementById("stats-temporada");
  if (liga === "eng") {
    selectTemp.innerHTML = `<option value="2026-27">2026-27</option>`;
  } else {
    const anios = [];
    for (let y = 2026; y <= anioActivo; y++) anios.push(String(y));
    selectTemp.innerHTML = anios.reverse().map(a => `<option value="${a}">${a}</option>`).join("");
  }
  temporadaStatsActiva = selectTemp.value;
  await cargarTemporadaStats(temporadaStatsActiva);
}

const _cargarTempOriginal = cargarTemporadaStats;
cargarTemporadaStats = async function(anio) {
  const claveCache = `${ligaStatsActiva}_${anio}`;
  if (ligaStatsActiva === "eng") {
    if (!backupPorAnioCache[anio]) {
      try {
        const res = await fetch(`data/backup/premier_${anio}.json?v=${Date.now()}`);
        const data = await res.json();
        backupPorAnioCache[anio] = Object.values(data.partidos || {});
      } catch (e) {
        backupPorAnioCache[anio] = [];
      }
    }
  }
  await _cargarTempOriginal(anio);
};
// FILTROS ENCENDIBLES / APAGABLES POR COMPETICIÓN Y LOCALÍA EN ESTADÍSTICAS
let competicionesActivasStats = new Set();
let condicionLocaliaStats = "todos"; // "todos" | "local" | "visitante"

function obtenerNombreCompeticion(p) {
  if (p.competicion_nombre) return p.competicion_nombre;
  if (ligaStatsActiva === "eng") return "Premier League";
  if (p.fase === "apertura") return "Torneo Apertura";
  if (p.fase === "clausura") return "Torneo Clausura";
  return "Liga Profesional";
}

function construirChipsCompeticiones(partidosEquipo) {
  const cont = document.getElementById("filtros-competiciones-stats");
  if (!cont) return;

  const setComps = new Set();
  partidosEquipo.forEach(p => setComps.add(obtenerNombreCompeticion(p)));

  // Si es la primera vez o cambiaron las competiciones disponibles, encendemos todas por defecto
  const listaComps = Array.from(setComps);
  if (competicionesActivasStats.size === 0 || !listaComps.some(c => competicionesActivasStats.has(c))) {
    competicionesActivasStats = new Set(listaComps);
  }

  const chipsCompsHTML = listaComps.map(comp => {
    const activo = competicionesActivasStats.has(comp) ? "activo" : "";
    return `<button class="chip-filtro ${activo}" onclick="toggleCompeticionStats('${comp}')">${activo ? "✓ " : ""}${comp}</button>`;
  }).join("");

  const chipsCondicionHTML = [
    { id: "todos", label: "Todos" },
    { id: "local", label: "Solo Local" },
    { id: "visitante", label: "Solo Visitante" }
  ].map(c => {
    const activo = condicionLocaliaStats === c.id ? "activo" : "";
    return `<button class="chip-filtro ${activo}" onclick="cambiarCondicionStats('${c.id}')">${c.label}</button>`;
  }).join("");

  cont.innerHTML = `
    <span style="font-size:11px; color:#64748b; font-weight:700;">Torneos:</span>
    ${chipsCompsHTML}
    <span style="font-size:11px; color:#64748b; font-weight:700; margin-left:8px;">Condición:</span>
    ${chipsCondicionHTML}
  `;
}

function toggleCompeticionStats(comp) {
  if (competicionesActivasStats.has(comp)) {
    // Evitar apagar la última competición activa para no dejar la pantalla en blanco
    if (competicionesActivasStats.size > 1) {
      competicionesActivasStats.delete(comp);
    }
  } else {
    competicionesActivasStats.add(comp);
  }
  renderDetalleEquipoStats();
}

function cambiarCondicionStats(cond) {
  condicionLocaliaStats = cond;
  renderDetalleEquipoStats();
}

// Conectar los filtros con renderDetalleEquipoStats sin romper lo anterior
const _renderDetalleOriginal = renderDetalleEquipoStats;
renderDetalleEquipoStats = function() {
  const equipo = document.getElementById("stats-equipo").value;
  const todosPartidos = backupPorAnioCache[temporadaStatsActiva] || new Array();

  const partidosDelEquipo = todosPartidos.filter(
    p => p.estado === "STATUS_FULL_TIME" && (p.local?.nombre === equipo || p.visitante?.nombre === equipo)
  );

  construirChipsCompeticiones(partidosDelEquipo);

  // Filtrar temporalmente el cache para que el cálculo use solo los torneos encendidos y la localía elegida
  const filtrados = todosPartidos.filter(p => {
    if (p.estado !== "STATUS_FULL_TIME") return false;
    const esLocal = p.local?.nombre === equipo;
    const esVisitante = p.visitante?.nombre === equipo;
    if (!esLocal && !esVisitante) return false;
    if (!competicionesActivasStats.has(obtenerNombreCompeticion(p))) return false;
    if (condicionLocaliaStats === "local" && !esLocal) return false;
    if (condicionLocaliaStats === "visitante" && !esVisitante) return false;
    return true;
  });

  backupPorAnioCache[temporadaStatsActiva] = filtrados;
  _renderDetalleOriginal();
  backupPorAnioCache[temporadaStatsActiva] = todosPartidos;
};

let copaArgentinaPartidosCache = null;

function asignarRondasCopaArgentina(partidos) {
  partidos.forEach((p, idx) => {
    const total = partidos.length;
    if (total >= 60) {
      if (idx < 32) p.rondaCalculada = "32avos de Final";
      else if (idx < 48) p.rondaCalculada = "16avos de Final";
      else if (idx < 56) p.rondaCalculada = "Octavos de Final";
      else if (idx < 60) p.rondaCalculada = "Cuartos de Final";
      else if (idx < 62) p.rondaCalculada = "Semifinal";
      else p.rondaCalculada = "Final";
    } else {
      // Si ESPN trae desde Octavos o 16avos en adelante, alineamos desde el final hacia atrás
      const faltan = total - idx;
      if (faltan === 1) p.rondaCalculada = "Final";
      else if (faltan <= 3) p.rondaCalculada = "Semifinal";
      else if (faltan <= 7) p.rondaCalculada = "Cuartos de Final";
      else if (faltan <= 15) p.rondaCalculada = "Octavos de Final";
      else if (faltan <= 31) p.rondaCalculada = "16avos de Final";
      else p.rondaCalculada = "32avos de Final";
    }
  });
}

async function seleccionarCopaArgentina(btn) {
  faseActual = "copa_argentina";
  document.querySelectorAll(".menu-item").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");

  // Mostrar barra de 2 botones (Partidos | Llaves) igual que en Apertura y Clausura
  const subTabs = document.getElementById("barra-sub-tabs");
  subTabs.style.display = "flex";
  const botonesTabs = subTabs.querySelectorAll(".sub-tab");
  if (botonesTabs.length >= 2) {
    botonesTabs.at(0).textContent = "Partidos";
    botonesTabs.at(1).textContent = "Llaves";
  }

  document.getElementById("titulo-torneo-activo").textContent = `Fútbol Argentino - Copa Argentina ${anioActivo}`;

  const tabActiva = document.querySelector(".sub-tab.active");
  const esSegundaTab = tabActiva && tabActiva !== botonesTabs.at(0);
  document.querySelectorAll(".vista").forEach(v => v.classList.remove("active"));
  document.getElementById(esSegundaTab ? "vista-posiciones" : "vista-partidos").classList.add("active");

  if (!copaArgentinaPartidosCache) {
    try {
      const res = await fetch(`data/backup/copa_argentina_${anioActivo}.json?v=${Date.now()}`);
      const data = await res.json();
      copaArgentinaPartidosCache = Object.values(data.partidos || new Object()).sort((a, b) => (a.fecha || "").localeCompare(b.fecha || ""));
      asignarRondasCopaArgentina(copaArgentinaPartidosCache);
    } catch (e) {
      copaArgentinaPartidosCache = new Array();
    }
  }

  const setFechas = new Set();
  copaArgentinaPartidosCache.forEach(p => setFechas.add(p.rondaCalculada));
  fechasDisponibles = Array.from(setFechas);

  const select = document.getElementById("selector-fecha");
  select.innerHTML = fechasDisponibles.map(f => `<option value="${f}">${f}</option>`).join("");
  fechaSeleccionada = fechasDisponibles.at(-1) || "";
  select.value = fechaSeleccionada;

  renderPartidosDeFechaSeleccionada();

  // En la segunda pestaña ("Llaves"), ocultar tablas de grupos y mostrar el cuadro eliminatorio
  document.getElementById("contenedor-tablas").innerHTML = "";
  renderLlavesEnPosiciones(copaArgentinaPartidosCache, null);
  document.getElementById("titulo-playoffs").textContent = `CUADRO DE LLAVES - COPA ARGENTINA ${anioActivo}`;
}

// Restaurar texto "Posiciones" en la segunda pestaña al volver a Clausura, Apertura o Premier
const _selFaseConCopa = seleccionarFase;
seleccionarFase = function(fase, btn) {
  const botonesTabs = document.getElementById("barra-sub-tabs").querySelectorAll(".sub-tab");
  if (botonesTabs.length >= 2) {
    botonesTabs.at(0).textContent = "Partidos";
    botonesTabs.at(1).textContent = "Posiciones";
  }
  _selFaseConCopa(fase, btn);
};

const _selPremierConCopa = seleccionarPremier;
seleccionarPremier = async function(btn) {
  const botonesTabs = document.getElementById("barra-sub-tabs").querySelectorAll(".sub-tab");
  if (botonesTabs.length >= 2) {
    botonesTabs.at(0).textContent = "Partidos";
    botonesTabs.at(1).textContent = "Posiciones";
  }
  await _selPremierConCopa(btn);
};

// Conectar Copa Argentina en la navegación de fechas
const _renderFechaConPremier = renderPartidosDeFechaSeleccionada;
renderPartidosDeFechaSeleccionada = function() {
  if (faseActual === "copa_argentina") {
    document.getElementById("titulo-lista-partidos").textContent = `COPA ARGENTINA ${anioActivo} · ${fechaSeleccionada.toUpperCase()}`;
    const filtrados = (copaArgentinaPartidosCache || new Array()).filter(p => p.rondaCalculada === fechaSeleccionada);
    renderPartidos(filtrados, "lista-partidos");
    return;
  }
  _renderFechaConPremier();
};

// Unir Liga Profesional + Copa Argentina en el sector de Estadísticas para que aparezca el chip
const _cargarTempConPremier = cargarTemporadaStats;
cargarTemporadaStats = async function(anio) {
  if (ligaStatsActiva === "arg") {
    try {
      const [resLiga, resCopa] = await Promise.all([
        fetch(`data/backup/partidos_${anio}.json?v=${Date.now()}`).then(r => r.json()).catch(() => ({ partidos: new Object() })),
        fetch(`data/backup/copa_argentina_${anio}.json?v=${Date.now()}`).then(r => r.json()).catch(() => ({ partidos: new Object() }))
      ]);
      const listaLiga = Object.values(resLiga.partidos || new Object());
      const listaCopa = Object.values(resCopa.partidos || new Object()).map(p => ({ ...p, competicion_nombre: "Copa Argentina" }));
      backupPorAnioCache[anio] = [...listaLiga, ...listaCopa];
      competicionesActivasStats.clear();
    } catch (e) {}
  }
  await _cargarTempConPremier(anio);
};
