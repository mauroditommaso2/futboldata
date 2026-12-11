import json
import os
import time
import calendar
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

def extraer_estadisticas_completas(summary_data):
    boxscore = summary_data.get("boxscore", {})

    # 1. Estadísticas por EQUIPO
    equipos_stats = {}
    for eq_bloque in boxscore.get("teams", []):
        eq_nombre = eq_bloque.get("team", {}).get("displayName", "")
        mapa_eq = {}
        for stat in eq_bloque.get("statistics", []):
            clave = stat.get("name", "")
            valor = stat.get("displayValue", "0")
            mapa_eq[clave] = valor

        equipos_stats[eq_nombre] = {
            "corners": mapa_eq.get("wonCorners", mapa_eq.get("cornerKicks", "0")),
            "offsides": mapa_eq.get("offsides", "0"),
            "tiros_totales": mapa_eq.get("totalShots", "0"),
            "tiros_al_arco": mapa_eq.get("shotsOnTarget", "0"),
            "tiros_bloqueados": mapa_eq.get("blockedShots", "0"),
            "fouls_cometidos": mapa_eq.get("foulsCommitted", "0"),
            "amarillas": mapa_eq.get("yellowCards", "0"),
            "rojas": mapa_eq.get("redCards", "0"),
            "atajadas": mapa_eq.get("saves", "0"),
            "posesion": mapa_eq.get("possessionPct", "0"),
            "raw_team": mapa_eq
        }

    # 2. Intentar extraer por JUGADOR desde boxscore.players (disponible en Europa/Copas)
    jugadores_stats = []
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
                "amarillas": metricas.get("yellowCards", "0"),
                "rojas": metricas.get("redCards", "0"),
                "atajadas": metricas.get("saves", "0"),
                "corners": metricas.get("wonCorners", metricas.get("cornerKicks", "0")),
                "tiros": metricas.get("totalShots", "0"),
                "tiros_al_arco": metricas.get("shotsOnTarget", "0"),
                "tiros_bloqueados": metricas.get("blockedShots", "0"),
                "offsides": metricas.get("offsides", "0"),
                "foul_cometido": metricas.get("foulsCommitted", "0"),
                "foul_recibido": metricas.get("foulsSuffered", "0"),
                "raw_stats": metricas
            })

    # 3. Respaldo para Fútbol Argentino: armar planilla desde rosters + keyEvents
    if not jugadores_stats:
        mapa_jug = {}
        for roster_eq in summary_data.get("rosters", []):
            eq_nombre = roster_eq.get("team", {}).get("displayName", "")
            for entry in roster_eq.get("roster", []):
                info = entry.get("athlete", {})
                aid = str(info.get("id", ""))
                nom = info.get("displayName", "")
                if not nom:
                    continue
                es_titular = entry.get("starter", False)
                entro = entry.get("subbedIn", False)
                if not es_titular and not entro:
                    continue

                # Extraer stats individuales si vienen dentro de entry.stats
                s_map = {}
                for st in entry.get("stats", []):
                    s_map[st.get("name", "")] = st.get("displayValue", "0")

                mapa_jug[aid or nom] = {
                    "equipo": eq_nombre,
                    "jugador": nom,
                    "titular": es_titular,
                    "posicion": entry.get("position", {}).get("abbreviation", ""),
                    "goles": s_map.get("totalGoals", "0"),
                    "asistencias": s_map.get("goalAssists", "0"),
                    "amarillas": s_map.get("yellowCards", "0"),
                    "rojas": s_map.get("redCards", "0"),
                    "atajadas": s_map.get("saves", "0"),
                    "corners": s_map.get("wonCorners", "0"),
                    "tiros": s_map.get("totalShots", "0"),
                    "tiros_al_arco": s_map.get("shotsOnTarget", "0"),
                    "tiros_bloqueados": s_map.get("blockedShots", "0"),
                    "offsides": s_map.get("offsides", "0"),
                    "foul_cometido": s_map.get("foulsCommitted", "0"),
                    "foul_recibido": s_map.get("foulsSuffered", "0"),
                    "raw_stats": s_map
                }

        # Cruzar goles, asistencias y tarjetas desde keyEvents del partido
        for ev in summary_data.get("keyEvents", []):
            tipo = ev.get("type", {}).get("type", "").lower()
            texto = ev.get("text", "").lower()
            participantes = ev.get("participants", [])
            for idx_p, part in enumerate(participantes):
                aid = str(part.get("athlete", {}).get("id", ""))
                nom = part.get("athlete", {}).get("displayName", "")
                clave = aid if aid in mapa_jug else nom
                if clave not in mapa_jug:
                    continue
                if "goal" in tipo and "own" not in tipo:
                    if idx_p == 0:
                        mapa_jug[clave]["goles"] = str(int(mapa_jug[clave]["goles"]) + 1)
                    elif idx_p == 1 or "assist" in texto:
                        mapa_jug[clave]["asistencias"] = str(int(mapa_jug[clave]["asistencias"]) + 1)
                elif "yellow" in tipo:
                    mapa_jug[clave]["amarillas"] = str(int(mapa_jug[clave]["amarillas"]) + 1)
                elif "red" in tipo:
                    mapa_jug[clave]["rojas"] = str(int(mapa_jug[clave]["rojas"]) + 1)

        jugadores_stats = list(mapa_jug.values())

    return equipos_stats, jugadores_stats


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
            "competicion_nombre": ev.get("competicion_custom", ""),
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

        # Blindaje histórico: si el partido ya está guardado con stats completas, NUNCA lo pisamos ni lo borramos
        existente = backup["partidos"].get(event_id, {})
        ya_tiene_stats = len(existente.get("jugadores", [])) > 0 and "stats_equipos" in existente

        if estado_tipo == "STATUS_FULL_TIME" and not ya_tiene_stats:
            try:
                summary = obtener_json(f"{URL_SUMMARY}{event_id}")
                eq_stats, jug_stats = extraer_estadisticas_completas(summary)
                partido_resumen["stats_equipos"] = eq_stats
                partido_resumen["jugadores"] = jug_stats
                backup["partidos"][event_id] = partido_resumen
                nuevos += 1
                time.sleep(0.15)
            except Exception as e:
                print(f"Error en partido {event_id}: {e}")
                if not existente:
                    backup["partidos"][event_id] = partido_resumen
        elif ya_tiene_stats:
            # Conservamos intacto el registro histórico con todas sus estadísticas
            continue
        else:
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
        "arg.copa_argentina": "Camp. Copa Argentina",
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
    partidos_incompletos = sum(1 for p in backup["partidos"].values() if p.get("estado") == "STATUS_FULL_TIME" and len(p.get("jugadores", [])) == 0)
    dias_a_consultar = dias_anio if (len(backup["partidos"]) < 50 or partidos_incompletos > 0) else dias_anio[-10:]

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

       # Descargar Copa Argentina completa (vía scoreboard anual + calendario de equipos argentinos)
    try:
        ruta_copa = f"data/backup/copa_argentina_{anio_actual}.json"
        backup_copa = cargar_backup(ruta_copa)
        slug_valido = None

        for candidato in ["arg.copa", "arg.copa_argentina", "arg.copa.argentina"]:
            try:
                test_sb = obtener_json(f"https://{HOST}/apis/site/v2/sports/soccer/{candidato}/scoreboard")
                if test_sb.get("leagues"):
                    slug_valido = candidato
                    break
            except Exception:
                continue

        if slug_valido:
            url_copa_sb = f"https://{HOST}/apis/site/v2/sports/soccer/{slug_valido}/scoreboard"
            # 1. Intentar traer el año completo con limit=1000
            try:
                sb_anual = obtener_json(f"{url_copa_sb}?dates={anio_actual}0101-{anio_actual}1231&limit=1000")
                evs_anual = sb_anual.get("events", [])
                for ev in evs_anual:
                    ev["competicion_custom"] = "Copa Argentina"
                procesar_eventos(evs_anual, backup_copa)
            except Exception:
                pass

            # 2. Rescatar todas las rondas anteriores desde el schedule de los 30 equipos de Primera División
            try:
                teams_data = obtener_json(f"https://{HOST}/apis/site/v2/sports/soccer/arg.1/teams?limit=50")
                equipos_arg = teams_data.get("sports", [{}])[0].get("leagues", [{}])[0].get("teams", [])
                ids_copa = set(backup_copa["partidos"].keys())

                for t_item in equipos_arg:
                    tid = t_item.get("team", {}).get("id")
                    if not tid:
                        continue
                    try:
                        sched = obtener_json(f"https://{HOST}/apis/site/v2/sports/soccer/arg.1/teams/{tid}/schedule?season={anio_actual}")
                        for ev in sched.get("events", []):
                            liga_ev = ev.get("league", {}).get("slug", "") or ev.get("season", {}).get("slug", "")
                            nombre_liga = (ev.get("league", {}).get("name", "") or "").lower()
                            if "copa" in liga_ev.lower() or "copa argentina" in nombre_liga:
                                eid = ev.get("id")
                                if eid and eid not in ids_copa:
                                    # Consultar el evento completo en el scoreboard de Copa Argentina
                                    ev_full = obtener_json(f"https://{HOST}/apis/site/v2/sports/soccer/{slug_valido}/summary?event={eid}")
                                    header_ev = ev_full.get("header", {})
                                    comp = header_ev.get("competitions", [{}])[0]
                                    if comp:
                                        ev_armado = {
                                            "id": eid,
                                            "date": comp.get("date", ev.get("date", "")),
                                            "status": comp.get("status", ev.get("status", {})),
                                            "season": header_ev.get("season", {}),
                                            "competitions": [comp],
                                            "competicion_custom": "Copa Argentina"
                                        }
                                        procesar_eventos([ev_armado], backup_copa)
                                        ids_copa.add(eid)
                                        time.sleep(0.15)
                    except Exception:
                        continue
            except Exception as e_sched:
                print(f"Aviso schedule equipos Copa Argentina: {e_sched}")

            backup_copa["ultima_actualizacion"] = ahora_arg
            guardar_json(ruta_copa, backup_copa)
            print(f"Copa Argentina ({slug_valido}) lista. Total partidos: {len(backup_copa['partidos'])}")
    except Exception as e:
        print(f"Aviso Copa Argentina: {e}")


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

