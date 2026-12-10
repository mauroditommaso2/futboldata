import json
import os
import urllib.request
from datetime import datetime, timezone, timedelta

LIGA = "arg.1"
DOMINIO = "https://espn.com"
URL_SCOREBOARD = f"https://{DOMINIO}/apis/site/v2/sports/soccer/{LIGA}/scoreboard"
URL_STANDINGS = f"https://{DOMINIO}/apis/v2/sports/soccer/{LIGA}/standings"
URL_SUMMARY = f"https://{DOMINIO}/apis/site/v2/sports/soccer/{LIGA}/summary?event="

os.makedirs("data/live", exist_ok=True)
os.makedirs("data/backup", exist_ok=True)

def obtener_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))

def cargar_backup(ruta):
    if os.path.exists(ruta):
        with open(ruta, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"partidos": {}}

def guardar_json(ruta, datos):
    with open(ruta, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=2)

def extraer_estadisticas_jugadores(summary_data):
    jugadores_stats = []
    boxscore = summary_data.get("boxscore", {})
    for equipo_bloque in boxscore.get("players", []):
        equipo_nombre = equipo_bloque.get("team", {}).get("displayName", "")
        estadisticas_grupo = equipo_bloque.get("statistics", [])
        if not estadisticas_grupo:
            continue
        
        labels = estadisticas_grupo[0].get("names", [])
        for atleta in estadisticas_grupo[0].get("athletes", []):
            info = atleta.get("athlete", {})
            valores = atleta.get("stats", [])
            metricas = dict(zip(labels, valores))
            
            jugadores_stats.append({
                "equipo": equipo_nombre,
                "jugador": info.get("displayName", ""),
                "titular": atleta.get("starter", False),
                "posicion": atleta.get("position", {}).get("abbreviation", ""),
                "goles": metricas.get("totalGoals", "0"),
                "asistencias": metricas.get("goalAssists", "0"),
                "tiros_totales": metricas.get("totalShots", "0"),
                "tiros_al_arco": metricas.get("shotsOnTarget", "0"),
                "pases": metricas.get("totalPasses", "0"),
                "pases_precisos": metricas.get("accuratePasses", "0"),
                "faltas_cometidas": metricas.get("foulsCommitted", "0"),
                "faltas_recibidas": metricas.get("foulsSuffered", "0"),
                "amarillas": metricas.get("yellowCards", "0"),
                "rojas": metricas.get("redCards", "0"),
                "atajadas": metricas.get("saves", "0"),
                "raw_stats": metricas
            })
    return jugadores_stats

def procesar_eventos(eventos, backup, partidos_lista=None):
    nuevos = 0
    for ev in eventos:
        event_id = ev.get("id")
        comp = ev.get("competitions", [{}])[0]
        estado_tipo = ev.get("status", {}).get("type", {}).get("name", "")
        estado_texto = ev.get("status", {}).get("type", {}).get("shortDetail", "")
        fecha = ev.get("date", "")
        estadio = comp.get("venue", {}).get("fullName", "")
        torneo = ev.get("season", {}).get("slug", "2026")

        competitors = comp.get("competitors", [])
        local = next((c for c in competitors if c.get("homeAway") == "home"), {})
        visitante = next((c for c in competitors if c.get("homeAway") == "away"), {})

        partido_resumen = {
            "id": event_id,
            "fecha": fecha,
            "torneo": torneo,
            "estadio": estadio,
            "estado": estado_tipo,
            "detalle_estado": estado_texto,
            "local": {
                "nombre": local.get("team", {}).get("displayName", ""),
                "abreviatura": local.get("team", {}).get("abbreviation", ""),
                "escudo": local.get("team", {}).get("logo", ""),
                "goles": local.get("score", "0")
            },
            "visitante": {
                "nombre": visitante.get("team", {}).get("displayName", ""),
                "abreviatura": visitante.get("team", {}).get("abbreviation", ""),
                "escudo": visitante.get("team", {}).get("logo", ""),
                "goles": visitante.get("score", "0")
            }
        }
        if partidos_lista is not None:
            partidos_lista.append(partido_resumen)

        if estado_tipo == "STATUS_FULL_TIME" and event_id not in backup["partidos"]:
            print(f"Descargando estadisticas del partido {event_id}...")
            try:
                summary = obtener_json(f"{URL_SUMMARY}{event_id}")
                partido_resumen["jugadores"] = extraer_estadisticas_jugadores(summary)
                backup["partidos"][event_id] = partido_resumen
                nuevos += 1
            except Exception as e:
                print(f"Error en partido {event_id}: {e}")
    return nuevos

def main():
    ahora_arg = datetime.now(timezone(timedelta(hours=-3))).strftime("%Y-%m-%d %H:%M:%S")
    print(f"Iniciando actualizacion: {ahora_arg}")

    ruta_backup = "data/backup/partidos_2026.json"
    backup = cargar_backup(ruta_backup)
    nuevos_guardados = 0

    scoreboard_hoy = obtener_json(URL_SCOREBOARD)
    partidos_live = []
    nuevos_guardados += procesar_eventos(scoreboard_hoy.get("events", []), backup, partidos_live)

    try:
        scoreboard_2026 = obtener_json(f"{URL_SCOREBOARD}?dates=20260101-20261231&limit=1000")
        nuevos_guardados += procesar_eventos(scoreboard_2026.get("events", []), backup)
    except Exception as e:
        print(f"Aviso temporada 2026: {e}")

    try:
        standings = obtener_json(URL_STANDINGS)
    except Exception as e:
        print(f"Aviso posiciones: {e}")
        standings = {}

    guardar_json("data/live/hoy.json", {
        "actualizado": ahora_arg,
        "partidos": partidos_live
    })
    if standings:
        guardar_json("data/live/posiciones.json", {
            "actualizado": ahora_arg,
            "datos": standings
        })
    
    backup["ultima_actualizacion"] = ahora_arg
    guardar_json(ruta_backup, backup)
    print(f"Listo. Partidos nuevos guardados: {nuevos_guardados}")

if __name__ == "__main__":
    main()
