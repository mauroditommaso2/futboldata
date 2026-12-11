import json
import os
import time
import urllib.request
from datetime import datetime, timezone, timedelta

RUTA_SALIDA = "data/backup/copa_argentina_2026.json"
os.makedirs("data/backup", exist_ok=True)

FM_HOST = "www.fotmob." + "com"
FM_LIGA_URL = f"https://{FM_HOST}/api/leagues?id=10079&season=2026"
FM_MATCH_URL = f"https://{FM_HOST}/api/matchDetails?matchId="


# Normalizar nombres de FotMob al formato exacto que usa tu base de ESPN
NORMALIZAR_EQUIPOS = {
    "Boca": "Boca Juniors",
    "River": "River Plate",
    "Belgrano": "Belgrano (Córdoba)",
    "Talleres": "Talleres (Córdoba)",
    "Instituto": "Instituto (Córdoba)",
    "Gimnasia La Plata": "Gimnasia La Plata",
    "Gimnasia": "Gimnasia La Plata",
    "Gimnasia Mendoza": "Gimnasia (Mendoza)",
    "Unión": "Unión (Santa Fe)",
    "Union": "Unión (Santa Fe)",
    "Central Córdoba": "Central Córdoba (Santiago del Estero)",
    "Central Cordoba": "Central Córdoba (Santiago del Estero)",
    "Argentinos": "Argentinos Juniors",
    "Vélez": "Vélez Sarsfield",
    "Velez": "Vélez Sarsfield",
    "Racing": "Racing Club",
    "Estudiantes": "Estudiantes de La Plata",
    "Newell's": "Newell's Old Boys",
    "Newells": "Newell's Old Boys",
    "Huracán": "Huracán",
    "Huracan": "Huracán",
    "Lanús": "Lanús",
    "Lanus": "Lanús"
}

def norm_nombre(nom):
    return NORMALIZAR_EQUIPOS.get(nom, nom)

def obtener_json(url):
    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "application/json"
    })
    with urllib.request.urlopen(req, timeout=25) as resp:
        return json.loads(resp.read().decode("utf-8"))

def cargar_existente():
    if os.path.exists(RUTA_SALIDA):
        with open(RUTA_SALIDA, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"partidos": {}}

def extraer_detalle_fotmob(match_id, eq_local, eq_vis):
    url = f"{FM_MATCH_URL}{match_id}"
    data = obtener_json(url)
    content = data.get("content", {})

    # 1. Estadísticas por equipo
    stats_eq = {
        eq_local: {"corners": "0", "offsides": "0", "tiros_totales": "0", "tiros_al_arco": "0", "tiros_bloqueados": "0", "fouls_cometidos": "0", "amarillas": "0", "rojas": "0", "atajadas": "0"},
        eq_vis: {"corners": "0", "offsides": "0", "tiros_totales": "0", "tiros_al_arco": "0", "tiros_bloqueados": "0", "fouls_cometidos": "0", "amarillas": "0", "rojas": "0", "atajadas": "0"}
    }

    mapa_claves = {
        "Corners": "corners",
        "Offsides": "offsides",
        "Total shots": "tiros_totales",
        "Shots on target": "tiros_al_arco",
        "Blocked shots": "tiros_bloqueados",
        "Fouls committed": "fouls_cometidos",
        "Yellow cards": "amarillas",
        "Red cards": "rojas",
        "Keeper saves": "atajadas"
    }

    for bloque in content.get("stats", {}).get("Periods", {}).get("All", {}).get("stats", []):
        for item in bloque.get("stats", []):
            titulo = item.get("title", "")
            vals = item.get("stats", [])
            if titulo in mapa_claves and len(vals) >= 2:
                clave = mapa_claves[titulo]
                stats_eq[eq_local][clave] = str(vals[0] or "0")
                stats_eq[eq_vis][clave] = str(vals[1] or "0")

    # 2. Estadísticas individuales por jugador
    jugadores = []
    player_stats = content.get("playerStats", {})
    lineup = content.get("lineup", {})
    equipos_lineup = [
        (eq_local, lineup.get("homeTeam", {})),
        (eq_vis, lineup.get("awayTeam", {}))
    ]

    for eq_nom, team_obj in equipos_lineup:
        lista_jugs = []
        for linea in team_obj.get("starters", []):
            if isinstance(linea, dict):
                lista_jugs.append((linea, True))
        for sup in team_obj.get("subs", []):
            if isinstance(sup, dict) and sup.get("minutesPlayed", 0) > 0:
                lista_jugs.append((sup, False))

        for jug, es_titular in lista_jugs:
            pid = str(jug.get("id", ""))
            p_nom = jug.get("name", "")
            if not p_nom:
                continue
            p_det = player_stats.get(pid, {})
            flat = {}
            for grp in p_det.get("stats", []):
                for k, v in grp.get("stats", {}).items():
                    flat[k] = str(v.get("stat", {}).get("value", "0") if isinstance(v, dict) else v)

            jugadores.append({
                "equipo": eq_nom,
                "jugador": p_nom,
                "titular": es_titular,
                "posicion": jug.get("positionStringShort", ""),
                "goles": flat.get("Goals", "0"),
                "asistencias": flat.get("Assists", "0"),
                "amarillas": flat.get("Yellow cards", "0"),
                "rojas": flat.get("Red cards", "0"),
                "corners": flat.get("Corners", "0"),
                "tiros": flat.get("Total shots", "0"),
                "tiros_al_arco": flat.get("Shots on target", "0"),
                "tiros_bloqueados": flat.get("Blocked shots", "0"),
                "offsides": flat.get("Offsides", "0"),
                "foul_cometido": flat.get("Fouls committed", "0"),
                "foul_recibido": flat.get("Was fouled", "0"),
                "atajadas": flat.get("Saves", "0")
            })

    return stats_eq, jugadores

def main():
    ahora_arg = datetime.now(timezone(timedelta(hours=-3))).strftime("%Y-%m-%d %H:%M:%S")
    backup = cargar_existente()
    # Si solo estaba el partido suelto de ESPN (1 partido), lo reemplazamos por el cuadro completo de 63 partidos
    if len(backup.get("partidos", {})) <= 2:
        backup = {"partidos": {}}

    print("Consultando Copa Argentina 2026...")
    # FotMob League ID 10079 = Copa Argentina
    data_liga = obtener_json(FM_LIGA_URL)
    todos_matches = data_liga.get("matches", {}).get("allMatches", [])

    nuevos = 0
    for m in todos_matches:
        mid = f"fm_{m.get('id')}"
        status = m.get("status", {})
        finalizado = status.get("finished", False)
        fecha_utc = status.get("utcTime", "")

        home = m.get("home", {})
        away = m.get("away", {})
        eq_local = norm_nombre(home.get("name", ""))
        eq_vis = norm_nombre(away.get("name", ""))

        score_str = status.get("scoreStr", "0 - 0")
        partes_sc = [s.strip() for s in score_str.split("-")] if "-" in score_str else ["0", "0"]
        goles_l = partes_sc[0] if finalizado else "0"
        goles_v = partes_sc[1] if finalizado else "0"

        ronda_raw = str(m.get("round", "") or m.get("roundName", ""))
        partido_obj = {
            "id": mid,
            "fecha": fecha_utc,
            "fase": "copa_argentina",
            "competicion_nombre": "Copa Argentina",
            "ronda_origen": ronda_raw,
            "estado": "STATUS_FULL_TIME" if finalizado else "STATUS_SCHEDULED",
            "detalle_estado": status.get("reason", {}).get("short", "FT") if finalizado else "Programado",
            "local": {
                "nombre": eq_local,
                "abreviatura": eq_local[:3].upper(),
                "escudo": f"https://fotmob.com{home.get('id')}.png",
                "goles": goles_l
            },
            "visitante": {
                "nombre": eq_vis,
                "abreviatura": eq_vis[:3].upper(),
                "escudo": f"https://fotmob.com{home.get('id')}.png",
                "goles": goles_v
            }
        }

        existente = backup["partidos"].get(mid, {})
        ya_completo = len(existente.get("jugadores", [])) > 0

        if finalizado and not ya_completo:
            try:
                st_eq, jugs = extraer_detalle_fotmob(m.get("id"), eq_local, eq_vis)
                partido_obj["stats_equipos"] = st_eq
                partido_obj["jugadores"] = jugs
                backup["partidos"][mid] = partido_obj
                nuevos += 1
                time.sleep(0.25)
            except Exception as e:
                print(f"Aviso detalle partido {mid}: {e}")
                backup["partidos"][mid] = partido_obj
        elif not ya_completo:
            backup["partidos"][mid] = partido_obj

    backup["ultima_actualizacion"] = ahora_arg
    with open(RUTA_SALIDA, "w", encoding="utf-8") as f:
        json.dump(backup, f, ensure_ascii=False, indent=2)

    print(f"Copa Argentina 2026 guardada. Nuevos con stats: {nuevos}. Total partidos: {len(backup['partidos'])}")

if __name__ == "__main__":
    main()
