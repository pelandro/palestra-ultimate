#!/usr/bin/env python3
"""Prende da REHAB24-6 solo ciò che serve al banco della posa: filmati di squat e affondi, riferimento ottico, tratti da leggere.

REHAB24-6 (Černek e altri 2024, https://doi.org/10.5281/zenodo.13305826) è CC BY-NC 4.0: si usa solo per misurare l'errore, non entra
nell'app né nel repository. Uso: prepara.py <cartella>
"""
import csv, os, sys, urllib.request, zipfile

DOVE = sys.argv[1]
BASE = "https://zenodo.org/records/13305826/files/"
os.makedirs(DOVE, exist_ok=True)


def scarica(nome):
    f = os.path.join(DOVE, nome)
    if not os.path.exists(f):
        urllib.request.urlretrieve(BASE + nome, f + ".parte")
        os.replace(f + ".parte", f)
    return f


def estrai(nome, buono):
    f = scarica(nome)
    with zipfile.ZipFile(f) as z:
        for n in z.namelist():
            if buono(n):
                z.extract(n, os.path.join(DOVE, nome[:-4]))
    os.remove(f)


if not os.path.exists(os.path.join(DOVE, "pronto")):
    scarica("Segmentation.csv")
    gambe = lambda n: n.startswith(("Ex5/", "Ex6/")) and not n.endswith("/")
    estrai("3d_joints.zip", lambda n: gambe(n) and "30fps" in n)
    estrai("videos.zip", gambe)
    open(os.path.join(DOVE, "pronto"), "w").close()

# una riga per filmato: percorso, vista, tratti «primo-ultimo»
righe = {}
for r in csv.DictReader(open(os.path.join(DOVE, "Segmentation.csv"), encoding="utf-8-sig"), delimiter=";"):
    if r["exercise_id"] not in ("5", "6") or r["mocap_erroneous"] != "0":
        continue
    # la telecamera 18 è messa ad angolo retto rispetto alla 17: chi è di fronte alla 17 è di lato per la 18
    viste = {"front": [("lato", "18"), ("fronte", "17")], "half-profile": [("mezzo", "17")]}.get(r["cam17_orientation"], [])
    for vista, cam in viste:
        righe.setdefault((r["exercise_id"], r["video_id"], cam, vista), []).append(f"{r['first_frame']}-{r['last_frame']}")
video = {}
for c, _, ff in os.walk(os.path.join(DOVE, "videos")):
    for f in ff:
        video[f] = os.path.join(c, f)
with open(os.path.join(DOVE, "elenco.txt"), "w") as u:
    for (es, v, cam, vista), t in sorted(righe.items()):
        f = [p for n, p in video.items() if n.startswith(v) and f"17" in n.replace(v, "") and cam == "17" or n.startswith(v) and "18" in n.replace(v, "") and cam == "18"]
        if f:
            u.write(f"{es}\t{v}\t{vista}\t{f[0]}\t{','.join(t)}\n")
print(open(os.path.join(DOVE, "elenco.txt")).read()[:3000])
