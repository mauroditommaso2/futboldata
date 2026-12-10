<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>FútbolData - Fútbol Argentino 2026</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
  <header class="topbar">
    <div class="logo">⚽ FÚTBOLDATA</div>
    <div class="acciones">
      <span id="ultima-act" class="hora-act">Cargando...</span>
      <button id="btn-actualizar" onclick="forzarActualizacion()">🔄 Actualizar</button>
    </div>
  </header>

  <div class="layout">
    <!-- MENÚ LATERAL IZQUIERDO -->
    <aside class="sidebar">
      <div class="menu-grupo">
        <div class="menu-titulo">🇦🇷 FÚTBOL ARGENTINO</div>
        <div class="menu-subtitulo">Primera División</div>
        <button class="menu-item sub-item active" onclick="seleccionarFase('clausura', this)">
          • Torneo Clausura 2026
        </button>
        <button class="menu-item sub-item" onclick="seleccionarFase('apertura', this)">
          • Torneo Apertura 2026
        </button>
      </div>
    </aside>

    <!-- CONTENIDO PRINCIPAL -->
    <main class="contenido">
      <div class="cabecera-torneo">
        <h2 id="titulo-torneo-activo">Primera División - Torneo Clausura 2026</h2>
        <div class="sub-tabs">
          <button class="sub-tab active" onclick="cambiarVista('partidos', this)">Partidos</button>
          <button class="sub-tab" onclick="cambiarVista('posiciones', this)">Posiciones</button>
        </div>
      </div>

      <!-- VISTA PARTIDOS CON SELECTOR DE FECHA -->
      <section id="vista-partidos" class="vista active">
        <div class="barra-fechas">
          <button onclick="cambiarFechaRelativa(-1)">◀ Anterior</button>
          <select id="selector-fecha" onchange="seleccionarFechaManual(this.value)"></select>
          <button onclick="cambiarFechaRelativa(1)">Siguiente ▶</button>
        </div>
        <div id="titulo-lista-partidos" class="titulo-seccion">PARTIDOS - CLAUSURA 2026</div>
        <div id="lista-partidos" class="lista-partidos">Cargando partidos...</div>
      </section>

      <!-- VISTA POSICIONES -->
      <section id="vista-posiciones" class="vista">
        <div id="contenedor-tablas">Cargando posiciones...</div>
      </section>
    </main>
  </div>

  <script src="js/app.js"></script>
</body>
</html>
