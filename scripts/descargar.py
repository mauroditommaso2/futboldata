import json
import os
import time
import urllib.request
from datetime import datetime, timezone, timedelta

LIGA = "arg.1"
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

def detectar_ronda(ev, comp):
    notas = comp.get("notes", [])
    texto_nota = notas[0].get("headline", "") if notas else ""
    semana = ev.get("week", {}).get("number", 0)
    ronda_texto = texto_nota or (f"Fecha {semana}" if semana else "")

    t = ronda_texto.lower()
    if "final" in t and "semi" not in t and "quarter" not in t and "cuartos" not in t and "octavos" not in t:
        return "Final"
    if "semi" in t:
        return "Semifinal"
    if "quarter" in t or "cuartos" in t:
        return "Cuartos de Final"
    if "round of 16" in t or "octavos" in t:
        return "Octavos de Final"
    if "round " in t:
        num = "".join(c for c in t.split("round ")[-1] if c.isdigit())
        if num:
            return f"Fecha {num}"
    if "fecha " in t:
        num = "".join(c for c in t.split("fecha ")[-1] if c.isdigit())
        if num:
            return f"Fecha {num}"
    return ronda_texto

def procesar_eventos(eventos, backup, partidos_lista=None):
    nuevos = 0
    for ev in eventos:
        event_id = ev.get("id")
        comp = ev.get("competitions", [{}])[0]
        estado_tipo = ev.get("status", {}).get("type", {}).get("name", "")
        estado_texto = ev.get("status", {}).get("type", {}).get("shortDetail", "")
        fecha = ev.get("date", "")
        estadio = comp.get("venue", {}).get("fullName", "")
        
        season_type = ev.get("season", {}).get("type", 0)
        season_name = ev.get("season", {}).get("slug", "")
        ronda = detectar_ronda(ev, comp)
        mes = int(fecha[5:7]) if len(fecha) >= 7 else 1
        fase = "apertura" if mes <= 6 else "clausura"

        competitors = comp.get("competitors", [])
        local = next((c for c in competitors if c.get("homeAway") == "home"), {})
        visitante = next((c for c in competitors if c.get("homeAway") == "away"), {})

        partido_resumen = {
            "id": event_id,
            "fecha": fecha,
            "fase": fase,
            "ronda": ronda,
            "season_type": season_type,
            "torneo": season_name,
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

        ya_estaba_completo = event_id in backup["partidos"] and "jugadores" in backup["partidos"][event_id]
        if estado_tipo == "STATUS_FULL_TIME" and not ya_estaba_completo:
            try:
                summary = obtener_json(f"{URL_SUMMARY}{event_id}")
                partido_resumen["jugadores"] = extraer_estadisticas_jugadores(summary)
                backup["partidos"][event_id] = partido_resumen
                nuevos += 1
                time.sleep(0.15)
            except Exception as e:
                print(f"Error en partido {event_id}: {e}")
                backup["partidos"][event_id] = partido_resumen
        else:
            if event_id in backup["partidos"] and "jugadores" in backup["partidos"][event_id]:
                partido_resumen["jugadores"] = backup["partidos"][event_id]["jugadores"]
            backup["partidos"][event_id] = partido_resumen

    return nuevos

def extraer_dias_calendario(scoreboard_data):
    dias = set()
    for liga in scoreboard_data.get("leagues", []):
        for item in liga.get("calendar", []):
            if isinstance(item, str) and len(item) >= 10:
                dias.add(item[:10].replace("-", ""))
            elif isinstance(item, dict):
                for entrada in item.get("entries", []):
                    val = entrada.get("value", "") or entrada.get("startDate", "")
                    if len(val) >= 10:
                        dias.add(val[:10].replace("-", ""))
    return sorted(list(dias))

def main():
    ahora_arg = datetime.now(timezone(timedelta(hours=-3))).strftime("%Y-%m-%d %H:%M:%S")
    ruta_backup = "data/backup/partidos_2026.json"
    backup = cargar_backup(ruta_backup)
    nuevos_guardados = 0

    scoreboard_hoy = obtener_json(URL_SCOREBOARD)
    partidos_live = []
    nuevos_guardados += procesar_eventos(scoreboard_hoy.get("events", []), backup, partidos_live)

    dias_2026 = extraer_dias_calendario(scoreboard_hoy)
    dias_a_consultar = dias_2026 if len(backup["partidos"]) < 50 else dias_2026[-10:]

    for dia in dias_a_consultar:
        if not dia.startswith("2026"):
            continue
        try:
            sb_dia = obtener_json(f"{URL_SCOREBOARD}?dates={dia}")
            eventos = sb_dia.get("events", [])
            nuevos_guardados += procesar_eventos(eventos, backup)
            time.sleep(0.15)
        except Exception as e:
            print(f"Aviso día {dia}: {e}")

    # Posiciones Clausura 2026
    try:
        pos_actual = obtener_json(URL_STANDINGS)
        guardar_json("data/live/posiciones_clausura.json", {"actualizado": ahora_arg, "datos": pos_actual})
    except Exception as e:
        print(f"Aviso posiciones clausura: {e}")

    # Posiciones Apertura 2026
    pos_apertura_guardada = False
    for st in range(1, 5):
        try:
            pos_ap = obtener_json(f"{URL_STANDINGS}?season=2026&seasontype={st}")
            if pos_ap.get("children"):
                guardar_json("data/live/posiciones_apertura.json", {"actualizado": ahora_arg, "datos": pos_ap})
                pos_apertura_guardada = True
                break
        except Exception:
            continue

    if not pos_apertura_guardada:
        guardar_json("data/live/posiciones_apertura.json", {"actualizado": ahora_arg, "datos": {"children": []}})

    # Descargar tablas históricas 2024 y 2025 para calcular Promedios (2024 + 2025 + 2026)
    historico_promedios = {}
    for anio in range(2024, 2026):
        historico_promedios[str(anio)] = []
        for st in range(1, 5):
            try:
                pos_hist = obtener_json(f"{URL_STANDINGS}?season={anio}&seasontype={st}")
                if pos_hist.get("children"):
                    historico_promedios[str(anio)].append(pos_hist)
            except Exception:
                continue

    guardar_json("data/live/historico_promedios.json", {
        "actualizado": ahora_arg,
        "temporadas": historico_promedios
    })

    guardar_json("data/live/hoy.json", {
        "actualizado": ahora_arg,
        "partidos": partidos_live
    })
    
    backup["ultima_actualizacion"] = ahora_arg
    guardar_json(ruta_backup, backup)
    print(f"Finalizado. Nuevos con stats: {nuevos_guardados}. Total partidos 2026: {len(backup['partidos'])}")

if __name__ == "__main__":
    main()
