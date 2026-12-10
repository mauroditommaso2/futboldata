let datosBackup = { partidos: {} };

async function cargarTodo() {
  const antiCache = `?v=${Date.now()}`;
  try {
    // 1. Cargar partidos de hoy
    const resHoy = await fetch(`data/live/hoy.json${antiCache}`);
    const dataHoy = await resHoy.json();
    document.getElementById("ultima-act").textContent = `Act: ${dataHoy.actualizado}`;
    renderPartidos(dataHoy.partidos, "lista-partidos");

    // 2. Cargar backup histórico
    const resBackup = await fetch(`data/backup/partidos_2026.json${antiCache}`);
    datosBackup = await resBackup.json();
    const listaHistorica = Object.values(datosBackup.partidos || {}).sort((a, b) => b.fecha.localeCompare(a.fecha));
    document.getElementById("resumen-backup").textContent = `Partidos guardados en el respaldo 2026: ${listaHistorica.length}`;
    renderPartidos(listaHistorica, "lista-backup", true);

    // 3. Cargar posiciones
    const resPos = await fetch(`data/live/posiciones.json${antiCache}`);
    const dataPos = await resPos.json();
    renderPosiciones(dataPos.datos);
  } catch (e) {
    console.error("Error cargando datos:", e);
  }
}

function renderPartidos(partidos, contenedorId, esBackup = false) {
  const cont = document.getElementById(contenedorId);
  if (!partidos || partidos.length === 0) {
    cont.innerHTML = `<div style="padding:15px; text-align:center;">No hay partidos para mostrar.</div>`;
    return;
  }

  cont.innerHTML = partidos.map(p => {
    const tieneStats = datosBackup.partidos && datosBackup.partidos[p.id] && datosBackup.partidos[p.id].jugadores?.length > 0;
    const claseEstado = p.estado === "STATUS_IN_PROGRESS" ? "vivo" : (p.estado === "STATUS_FULL_TIME" ? "fin" : "");
    const fechaCorta = p.fecha ? p.fecha.slice(5, 10).split("-").reverse().join("/") : "";

    return `
      <div class="partido-fila">
        <div class="estado ${claseEstado}">${esBackup ? fechaCorta : p.detalle_estado}</div>
        <div class="equipo local">${p.local.nombre} <img src="${p.local.escudo}" alt=""></div>
        <div class="marcador">${p.local.goles} - ${p.visitante.goles}</div>
        <div class="equipo visitante"><img src="${p.visitante.escudo}" alt=""> ${p.visitante.nombre}</div>
        <div style="text-align:right;">
          ${tieneStats ? `<button class="btn-stats" onclick="verStats('${p.id}')">📊 Stats</button>` : ""}
        </div>
      </div>
    `;
  }).join("");
}

function renderPosiciones(datos) {
  const cont = document.getElementById("contenedor-tablas");
  const grupos = datos?.children || [];
  if (grupos.length === 0) {
    cont.innerHTML = `<div style="padding:15px; background:#1c1c1c;">Tabla de posiciones no disponible aún.</div>`;
    return;
  }

  cont.innerHTML = grupos.map(grupo => {
    const filas = grupo.standings?.entries || [];
    return `
      <div class="titulo-seccion" style="margin-top:10px;">${grupo.name || "Tabla General"}</div>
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
                <td style="font-weight:bold; color:#4caf50;">${stats.points || 0}</td>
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

function verStats(eventId) {
  const partido = datosBackup.partidos[eventId];
  if (!partido) return;

  document.getElementById("modal-titulo").textContent = `${partido.local.nombre} ${partido.local.goles} - ${partido.visitante.goles} ${partido.visitante.nombre}`;
  const jugadores = partido.jugadores || [];

  document.getElementById("modal-cuerpo").innerHTML = `
    <table>
      <thead>
        <tr>
          <th style="text-align:left;">Jugador</th>
          <th>Eq</th>
          <th>G</th>
          <th>A</th>
          <th>Tiros</th>
          <th>Al Arco</th>
          <th>Pases</th>
          <th>Faltas</th>
          <th>TA</th>
          <th>TR</th>
          <th>Ataj</th>
        </tr>
      </thead>
      <tbody>
        ${jugadores.map(j => `
          <tr>
            <td style="text-align:left; font-weight:bold;">${j.jugador} <span style="color:#888; font-size:10px;">(${j.posicion})</span></td>
            <td>${j.equipo.slice(0, 3).toUpperCase()}</td>
            <td style="color:#4caf50; font-weight:bold;">${j.goles}</td>
            <td>${j.asistencias}</td>
            <td>${j.tiros_totales}</td>
            <td>${j.tiros_al_arco}</td>
            <td>${j.pases_precisos}/${j.pases}</td>
            <td>${j.faltas_cometidas}</td>
            <td style="color:#ffeb3b;">${j.amarillas}</td>
            <td style="color:#ff5252;">${j.rojas}</td>
            <td>${j.atajadas}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
  document.getElementById("modal-stats").classList.remove("oculto");
}

function cerrarModal(e) {
  if (e.target.id === "modal-stats") e.target.classList.add("oculto");
}

function cambiarTab(tab, btn) {
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  document.querySelectorAll(".vista").forEach(v => v.classList.remove("active"));
  btn.classList.add("active");
  document.getElementById(`vista-${tab}`).classList.add("active");
}

function forzarActualizacion() {
  cargarTodo();
}

cargarTodo();
