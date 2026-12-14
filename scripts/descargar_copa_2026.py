import json
import os
import time
import urllib.request
from datetime import datetime, timezone, timedelta

RUTA_SALIDA = "data/backup/copa_argentina_2026.json"
HOST = "site.api." + "espn.com"
os.makedirs("data/backup", exist_ok=True)

def obtener_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=25) as resp:
        return json.loads(resp.read().decode("utf-8"))

def cargar_existente():
    if os.path.exists(RUTA_SALIDA):
        with open(RUTA_SALIDA, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"partidos": {}}

def extraer_stats(summary_data):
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
            "rojas": mapa_eq.get("redCards", "0"),
            "atajadas": mapa_eq.get("saves", "0")
        }

    jugadores_stats = []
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
                "foul_recibido": s_map.get("foulsSuffered", "0"),
                "atajadas": s_map.get("saves", "0")
            })
    return equipos_stats, jugadores_stats

def main():
    ahora_arg = datetime.now(timezone(timedelta(hours=-3))).strftime("%Y-%m-%d %H:%M:%S")
    backup = cargar_existente()

    # Consultar los equipos de Primera División y Nacional para rescatar todos sus cruces de Copa Argentina 2026
    ids_equipos = set()
    for liga_eq in ["arg.1", "arg.2"]:
        try:
            t_data = obtener_json(f"https://{HOST}/apis/site/v2/sports/soccer/{liga_eq}/teams?limit=100")
            for item in t_data.get("sports", [{}])[0].get("leagues", [{}])[0].get("teams", []):
                tid = item.get("team", {}).get("id")
                if tid:
                    ids_equipos.add(tid)
        except Exception:
            continue

    print(f"Revisando calendario 2026 de {len(ids_equipos)} equipos argentinos...")
    nuevos = 0

    for tid in sorted(list(ids_equipos)):
        try:
            sched = obtener_json(f"https://{HOST}/apis/site/v2/sports/soccer/arg.1/teams/{tid}/schedule?season=2026")
            for ev in sched.get("events", []):
                eid = str(ev.get("id", ""))
                if not eid:
                    continue
                # Verificar si el partido es de Copa Argentina (por slug o nombre de torneo)
                texto_ev = json.dumps(ev).lower()
                if "copa argentina" not in texto_ev and "arg.copa" not in texto_ev:
                    continue

                existente = backup["partidos"].get(eid, {})
                if len(existente.get("jugadores", [])) > 0:
                    continue

                # Consultar detalle completo del partido en arg.copa
                summary = obtener_json(f"https://{HOST}/apis/site/v2/sports/soccer/arg.copa/summary?event={eid}")
                header = summary.get("header", {})
                comp = header.get("competitions", [{}])[0]
                competitors = comp.get("competitors", [])
                if len(competitors) < 2:
                    continue

                local = next((c for c in competitors if c.get("homeAway") == "home"), competitors[0])
                visitante = next((c for c in competitors if c.get("homeAway") == "away"), competitors[1])
                estado_tipo = comp.get("status", {}).get("type", {}).get("name", "STATUS_FULL_TIME")
                estado_texto = comp.get("status", {}).get("type", {}).get("shortDetail", "FT")

                eq_stats, jug_stats = extraer_stats(summary)
                backup["partidos"][eid] = {
                    "id": eid,
                    "fecha": comp.get("date", ev.get("date", "")),
                    "fase": "copa_argentina",
                    "competicion_nombre": "Copa Argentina",
                    "estado": estado_tipo,
                    "detalle_estado": estado_texto,
                    "local": {
                        "nombre": local.get("team", {}).get("displayName", ""),
                        "abreviatura": local.get("team", {}).get("abbreviation", ""),
                        "escudo": local.get("team", {}).get("logos", [{}])[0].get("href", ""),
                        "goles": str(local.get("score", "0"))
                    },
                    "visitante": {
                        "nombre": visitante.get("team", {}).get("displayName", ""),
                        "abreviatura": visitante.get("team", {}).get("abbreviation", ""),
                        "escudo": visitante.get("team", {}).get("logos", [{}])[0].get("href", ""),
                        "goles": str(visitante.get("score", "0"))
                    },
                    "stats_equipos": eq_stats,
                    "jugadores": jug_stats
                }
                nuevos += 1
                time.sleep(0.15)
        except Exception:
            continue

    backup["ultima_actualizacion"] = ahora_arg
    with open(RUTA_SALIDA, "w", encoding="utf-8") as f:
        json.dump(backup, f, ensure_ascii=False, indent=2)

    print(f"Copa Argentina 2026 lista. Nuevos: {nuevos}. Total partidos: {len(backup['partidos'])}")

if __name__ == "__main__":
    main()
