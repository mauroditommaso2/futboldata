let todosLosPartidosCache = [];
let posAperturaCache = null;
let posClausuraCache = null;
let faseActual = "clausura";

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
      return (b.fecha || "").localeCompare(a.fecha || "");
    });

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

function seleccionarFase(fase, btn) {
  faseActual = fase;
  document.querySelectorAll(".menu-item").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");

  const nombreFase = fase === "apertura" ? "Torneo Apertura 2026" : "Torneo Clausura 2026";
  document.getElementById("titulo-torneo-activo").textContent = `Primera División - ${nombreFase}`;
  document.getElementById("titulo-lista-partidos").textContent = `PARTIDOS - ${nombreFase.toUpperCase()}`;

  actualizarVistaPorFase();
}

function actualizarVistaPorFase() {
  const filtrados = todosLosPartidosCache.filter(p => p.fase === faseActual);
  renderPartidos(filtrados, "lista-partidos");

  const tablaAUsar = faseActual === "apertura" ? posAperturaCache : posClausuraCache;
  renderPosiciones(tablaAUsar);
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
    cont.innerHTML = `<div style="padding:15px; text-align:center;">No hay partidos cargados para este torneo aún.</div>`;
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


