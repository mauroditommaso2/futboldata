let todosLosPartidosCache = [];
let posAperturaCache = null;
let posClausuraCache = null;
let faseActual = "clausura";
let fechasDisponibles = [];
let fechaSeleccionada = "";

async function cargarTodo() {
  const antiCache = `?v=${Date.now()}`;
  try {
    const resHoy = await fetch(`data/live/hoy.json${antiCache}`);
    const dataHoy = await resHoy.json();
    document.getElementById("ultima-act").textContent = `Act: ${dataHoy.actualizado}`;

    let partidosHistoricos = [];
    try {
      const resBackup = await fetch(`data/backup/partidos_2026.json${antiCache}`);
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

    // Asignar Fecha 1..16, Octavos, Cuartos, Semifinal, Final a cada torneo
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

    actualizarVistaPorFase();
  } catch (e) {
    console.error("Error cargando datos:", e);
  }
}

function asignarRondasFixture(partidosFase) {
  // 30 equipos = 15 partidos por fecha en fase de zonas (16 fechas = 240 partidos)
  // Luego Playoffs: Octavos (8 partidos), Cuartos (4), Semifinal (2), Final (1)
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

  const nombreFase = fase === "apertura" ? "Torneo Apertura 2026" : "Torneo Clausura 2026";
  document.getElementById("titulo-torneo-activo").textContent = `Primera División - ${nombreFase}`;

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
    fechaSeleccionada = fechasDisponibles[fechasDisponibles.length - 1];
    select.value = fechaSeleccionada;
  }

  renderPartidosDeFechaSeleccionada();

  const tablaAUsar = faseActual === "apertura" ? posAperturaCache : posClausuraCache;
  renderPosiciones(tablaAUsar);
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
    fechaSeleccionada = fechasDisponibles[nuevoIdx];
    document.getElementById("selector-fecha").value = fechaSeleccionada;
    renderPartidosDeFechaSeleccionada();
  }
}

function renderPartidosDeFechaSeleccionada() {
  const nombreFase = faseActual === "apertura" ? "APERTURA 2026" : "CLAUSURA 2026";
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

function renderPosiciones(datos) {
  const cont = document.getElementById("contenedor-tablas");
  const grupos = datos?.children || [];
  if (grupos.length === 0) {
    cont.innerHTML = `<div style="padding:15px; background:#11151c; border:1px solid #1e242d;">Tabla de posiciones no disponible para esta fase.</div>`;
    return;
  }

  cont.innerHTML = grupos.map(grupo => {
    const filas = [...(grupo.standings?.entries || [])].sort((a, b) => {
      const getStat = (item, name) => Number((item.stats || []).find(s => s.name === name)?.value || 0);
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
            (item.stats || []).forEach(s => stats[s.name] = s.displayValue);
            return `
              <tr>
                <td>${idx + 1}</td>
                <td class="nom-eq"><img src="${eq.logos?.[0]?.href || ''}" alt=""> ${eq.displayName}</td>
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


