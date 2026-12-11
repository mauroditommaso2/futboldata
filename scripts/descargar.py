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
        mes = int(fecha[5:7]) if len(fecha) >= 7 else 1
        fase = "apertura" if mes <= 6 else "clausura"

        competitors = comp.get("competitors", [])
        local = next((c for c in competitors if c.get("homeAway") == "home"), {})
        visitante = next((c for c in competitors if c.get("homeAway") == "away"), {})

        partido_resumen = {
            "id": event_id,
            "fecha": fecha,
            "fase": fase,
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
def detectar_campeones_copas(anio):
    copas = {
        "arg.copa": "Camp. Copa Argentina",
        "conmebol.libertadores": "Camp. Libertadores",
        "conmebol.sudamericana": "Camp. Sudamericana"
    }
    campeones = {}
    for slug, etiqueta in copas.items():
        try:
            url = f"https://{HOST}/apis/site/v2/sports/soccer/{slug}/scoreboard?dates={anio}1001-{anio}1231"
            data = obtener_json(url)
            eventos = data.get("events", [])
            if not eventos:
                continue
            finalizados = [e for e in eventos if e.get("status", {}).get("type", {}).get("name") == "STATUS_FULL_TIME"]
            if not finalizados:
                continue
            ultimo = sorted(finalizados, key=lambda x: x.get("date", ""))[-1]
            comp = ultimo.get("competitions", [{}])[0]
            for c in comp.get("competitors", []):
                if c.get("winner") is True:
                    nom = c.get("team", {}).get("displayName", "")
                    if nom:
                        campeones[nom] = etiqueta
        except Exception as e:
            print(f"Aviso copa {slug}: {e}")
    return campeones

def main():
    ahora_dt = datetime.now(timezone(timedelta(hours=-3)))
    ahora_arg = ahora_dt.strftime("%Y-%m-%d %H:%M:%S")
    anio_actual = ahora_dt.year
    anio_str = str(anio_actual)

    ruta_backup = f"data/backup/partidos_{anio_actual}.json"
    backup = cargar_backup(ruta_backup)
    nuevos_guardados = 0

    scoreboard_hoy = obtener_json(URL_SCOREBOARD)
    partidos_live = []
    nuevos_guardados += procesar_eventos(scoreboard_hoy.get("events", []), backup, partidos_live)

    dias_anio = [d for d in extraer_dias_calendario(scoreboard_hoy) if d.startswith(anio_str)]
    dias_a_consultar = dias_anio if len(backup["partidos"]) < 50 else dias_anio[-10:]

    for dia in dias_a_consultar:
        try:
            sb_dia = obtener_json(f"{URL_SCOREBOARD}?dates={dia}")
            nuevos_guardados += procesar_eventos(sb_dia.get("events", []), backup)
            time.sleep(0.15)
        except Exception as e:
            print(f"Aviso día {dia}: {e}")

    try:
        pos_actual = obtener_json(URL_STANDINGS)
        guardar_json("data/live/posiciones_clausura.json", {"actualizado": ahora_arg, "anio": anio_actual, "datos": pos_actual})
    except Exception as e:
        print(f"Aviso posiciones clausura: {e}")

    pos_apertura_guardada = False
    for st in range(1, 5):
        try:
            pos_ap = obtener_json(f"{URL_STANDINGS}?season={anio_actual}&seasontype={st}")
            if pos_ap.get("children"):
                guardar_json("data/live/posiciones_apertura.json", {"actualizado": ahora_arg, "anio": anio_actual, "datos": pos_ap})
                pos_apertura_guardada = True
                break
        except Exception:
            continue

    if not pos_apertura_guardada:
        guardar_json("data/live/posiciones_apertura.json", {"actualizado": ahora_arg, "anio": anio_actual, "datos": {"children": []}})

    historico_promedios = {}
    for anio_prev in range(anio_actual - 2, anio_actual):
        anio_str_prev = str(anio_prev)
        historico_promedios[anio_str_prev] = []
        # Buscar en todos los seasontype posibles (1 a 10) de Primera División
        for st in range(1, 11):
            try:
                pos_hist = obtener_json(f"{URL_STANDINGS}?season={anio_prev}&seasontype={st}")
                if pos_hist.get("children"):
                    historico_promedios[anio_str_prev].append(pos_hist)
            except Exception:
                continue

        # Si el año es 2024, sumar también la Copa de la Liga (14 fechas) que contaba para los promedios
        if anio_prev == 2024:
            url_copa_lpf = f"https://{HOST}/apis/v2/sports/soccer/arg.copa_lpf/standings?season=2024"
            try:
                pos_lpf = obtener_json(url_copa_lpf)
                if pos_lpf.get("children"):
                    historico_promedios[anio_str_prev].append(pos_lpf)
            except Exception as e:
                print(f"Aviso Copa LPF 2024: {e}")

    guardar_json("data/live/historico_promedios.json", {
        "actualizado": ahora_arg,
        "anio_base": anio_actual,
        "temporadas": historico_promedios
    })


    campeones_copas = detectar_campeones_copas(anio_actual)
    guardar_json("data/live/campeones_copas.json", {
        "actualizado": ahora_arg,
        "anio": anio_actual,
        "campeones": campeones_copas
    })

    guardar_json("data/live/hoy.json", {
        "actualizado": ahora_arg,
        "anio": anio_actual,
        "partidos": partidos_live
    })

        # Guardar respaldo histórico congelado de todas las tablas del año (sin mostrar en pantalla)
    guardar_json(f"data/backup/tablas_{anio_actual}.json", {
        "actualizado": ahora_arg,
        "anio": anio_actual,
        "clausura": pos_actual if "pos_actual" in locals() else {},
        "apertura": pos_ap if pos_apertura_guardada else {},
        "historico_promedios": historico_promedios,
        "campeones_copas": campeones_copas
    })

    
    backup["ultima_actualizacion"] = ahora_arg
    guardar_json(ruta_backup, backup)
    print(f"Finalizado ({anio_actual}). Nuevos con stats: {nuevos_guardados}. Total partidos: {len(backup['partidos'])}")

if __name__ == "__main__":
    main()

