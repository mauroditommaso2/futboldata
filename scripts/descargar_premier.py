import json
import os
import time
import urllib.request
from datetime import datetime, timezone, timedelta

LIGA = "eng.1"
HOST = "site.api." + "espn.com"
URL_SCOREBOARD = f"https://{HOST}/apis/site/v2/sports/soccer/{LIGA}/scoreboard"
URL_STANDINGS = f"https://{HOST}/apis/v2/sports/soccer/{LIGA}/standings"
URL_SUMMARY = f"https://{HOST}/apis/site/v2/sports/soccer/{LIGA}/summary?event="

os.makedirs("data/live", exist_ok=True)
os.makedirs("data/backup", exist_ok=True)

def obtener_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=25) as resp:
        return json.loads(resp.read().decode("utf-8"))

def cargar_backup(ruta):
    if os.path.exists(ruta):
        with open(ruta, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"partidos": {}}

def guardar_json(ruta, datos):
    with open(ruta, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=2)

def extraer_stats_premier(summary_data):
    boxscore = summary_data.get("boxscore", {})
    equipos_stats = {}
    for eq_bloque in boxscore.get("teams", []):
        eq_nombre = eq_bloque.get("team", {}).get("displayName", "")
        mapa_eq = {s.get("name", ""): s.get("displayValue", "0") for s in eq_bloque.get("statistics", [])}
        equipos_stats[eq_nombre] = {
            "corners": mapa_eq.get("wonCorners", mapa_eq.get("cornerKicks", "0")),
            "offsides": mapa_eq.get("offsides", "0"),
            "tiros_totales": mapa_eq.get("totalShots", "0"),
            "tiros_al_arco": mapa_eq.get("shotsOnTarget", "0"),
            "tiros_bloqueados": mapa_eq.get("blockedShots", "0"),
            "fouls_cometidos": mapa_eq.get("foulsCommitted", "0"),
            "amarillas": mapa_eq.get("yellowCards", "0"),
            "rojas": mapa_eq.get("redCards", "0")
        }

    jugadores_stats = []
    # En Premier League ESPN guarda las stats individuales dentro de rosters -> roster -> stats
    for roster_eq in summary_data.get("rosters", []):
        eq_nombre = roster_eq.get("team", {}).get("displayName", "")
        for entry in roster_eq.get("roster", []):
            info = entry.get("athlete", {})
            nom = info.get("displayName", "")
            if not nom:
                continue
            es_titular = entry.get("starter", False)
            entro = entry.get("subbedIn", False)
            if not es_titular and not entro:
                continue
            s_map = {st.get("name", ""): st.get("displayValue", "0") for st in entry.get("stats", [])}
            jugadores_stats.append({
                "equipo": eq_nombre,
                "jugador": nom,
                "titular": es_titular,
                "posicion": entry.get("position", {}).get("abbreviation", ""),
                "goles": s_map.get("totalGoals", "0"),
                "asistencias": s_map.get("goalAssists", "0"),
                "amarillas": s_map.get("yellowCards", "0"),
                "rojas": s_map.get("redCards", "0"),
                "corners": s_map.get("wonCorners", "0"),
                "tiros": s_map.get("totalShots", "0"),
                "tiros_al_arco": s_map.get("shotsOnTarget", "0"),
                "tiros_bloqueados": s_map.get("blockedShots", "0"),
                "offsides": s_map.get("offsides", "0"),
                "foul_cometido": s_map.get("foulsCommitted", "0"),
                "foul_recibido": s_map.get("foulsSuffered", "0")
            })
    return equipos_stats, jugadores_stats

def procesar_eventos(eventos, backup, partidos_lista=None):
    nuevos = 0
    for ev in eventos:
        event_id = ev.get("id")
        comp = ev.get("competitions", [{}])[0]
        estado_tipo = ev.get("status", {}).get("type", {}).get("name", "")
        estado_texto = ev.get("status", {}).get("type", {}).get("shortDetail", "")
        fecha = ev.get("date", "")
        semana = ev.get("week", {}).get("number", 0)

        competitors = comp.get("competitors", [])
        local = next((c for c in competitors if c.get("homeAway") == "home"), {})
        visitante = next((c for c in competitors if c.get("homeAway") == "away"), {})

        partido_resumen = {
            "id": event_id,
            "fecha": fecha,
            "jornada": semana,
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

        existente = backup["partidos"].get(event_id, {})
        ya_tiene_stats = len(existente.get("jugadores", [])) > 0

        if estado_tipo == "STATUS_FULL_TIME" and not ya_tiene_stats:
            try:
                summary = obtener_json(f"{URL_SUMMARY}{event_id}")
                eq_stats, jug_stats = extraer_stats_premier(summary)
                partido_resumen["stats_equipos"] = eq_stats
                partido_resumen["jugadores"] = jug_stats
                backup["partidos"][event_id] = partido_resumen
                nuevos += 1
                time.sleep(0.15)
            except Exception as e:
                print(f"Error partido {event_id}: {e}")
        elif ya_tiene_stats:
            continue
        else:
            backup["partidos"][event_id] = partido_resumen
    return nuevos

def main():
    ahora_dt = datetime.now(timezone(timedelta(hours=-3)))
    ahora_arg = ahora_dt.strftime("%Y-%m-%d %H:%M:%S")
    # La temporada europea 2026-27 arranca en agosto 2026
    temporada = "2026-27"
    ruta_backup = f"data/backup/premier_{temporada}.json"
    backup = cargar_backup(ruta_backup)

    sb_hoy = obtener_json(URL_SCOREBOARD)
    partidos_live = []
    nuevos = procesar_eventos(sb_hoy.get("events", []), backup, partidos_live)

    # Extraer fechas del calendario oficial de Premier League
    dias = set()
    for liga in sb_hoy.get("leagues", []):
        for item in liga.get("calendar", []):
            if isinstance(item, str) and len(item) >= 10:
                dias.add(item[:10].replace("-", ""))

    dias_ord = sorted(list(dias))
    dias_consultar = dias_ord if len(backup["partidos"]) < 30 else dias_ord[-8:]
    for d in dias_consultar:
        try:
            sb_d = obtener_json(f"{URL_SCOREBOARD}?dates={d}")
            nuevos += procesar_eventos(sb_d.get("events", []), backup)
            time.sleep(0.15)
        except Exception:
            continue

    try:
        pos = obtener_json(URL_STANDINGS)
        guardar_json("data/live/premier_posiciones.json", {"actualizado": ahora_arg, "datos": pos})
    except Exception as e:
        print(f"Aviso posiciones Premier: {e}")

    guardar_json("data/live/premier_hoy.json", {"actualizado": ahora_arg, "partidos": partidos_live})
    backup["ultima_actualizacion"] = ahora_arg
    guardar_json(ruta_backup, backup)
    print(f"Premier League lista. Nuevos con stats: {nuevos}. Total partidos: {len(backup['partidos'])}")

if __name__ == "__main__":
    main()
