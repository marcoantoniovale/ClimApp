import math, sys
from collections import defaultdict, Counter
from pathlib import Path
from statistics import mean
from zoneinfo import ZoneInfo
import cargar as C
from horaria import horas_estacion, lluvia_suavizada, brier, confiabilidad, CORTE
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
from climapp_etl import snapshot as s
CH = ZoneInfo("America/Santiago")
est, mod, obs = C.cargar(Path(sys.argv[1]))
dias = []
for sid, o in obs.items():
    hs = horas_estacion(mod.get(sid, {}), 0)
    flags = lluvia_suavizada(hs, s.LLUVIA_MM)
    pd = defaultdict(list)
    for t, h in hs.items():
        pd[t.astimezone(CH).date()].append((t, h))
    od = defaultdict(list)
    for t, mm in o.items():
        od[t.astimezone(CH).date()].append(mm)
    for d, hh in pd.items():
        if len(hh) < 24 or len(od.get(d, [])) < 21: continue
        ps = [h["prob"] for _, h in hh if h["prob"] is not None]
        if not ps: continue
        n_lluvia = sum(t in flags for t, _ in hh)
        total = sum(h["mm"] for _, h in hh)
        dias.append(dict(p=s.probabilidad_del_dia(ps), pmax=max(ps), nl=n_lluvia, total=total,
                         llovio=any(mm >= .2 for mm in od[d]), mmobs=sum(od[d])))
print(len(dias), "días-estación completos")
inc = [d for d in dias if d["pmax"] > d["p"] + 0.5]
print("día < hora más probable:", len(inc), f"({len(inc)/len(dias):.1%}); diferencia media {mean(d['pmax']-d['p'] for d in inc):.1f} pts" if inc else "")
piso = [(max(d["p"], d["pmax"]) / 100, d["llovio"]) for d in dias]
act = [(d["p"] / 100, d["llovio"]) for d in dias]
print("BSS actual %+.3f · con piso en la hora máxima %+.3f" % (brier(act)[1], brier(piso)[1]))
print("confiab. con piso:", confiabilidad(piso, (0, .2, .4, .6, .8, 1.01)))
# íconos
for nombre, cond in (("sin horas de lluvia", lambda d: d["nl"] == 0), ("1–5 h (chubascos)", lambda d: 0 < d["nl"] < 6 and d["total"] < 5),
                     ("≥ 6 h o ≥ 5 mm (lluvia)", lambda d: d["nl"] >= 6 or d["total"] >= 5)):
    g = [d for d in dias if cond(d)]
    if g:
        print(f"{nombre}: {len(g)} días · llovió {mean(x['llovio'] for x in g):.0%} · ≥1 mm {mean(x['mmobs']>=1 for x in g):.0%} · prob. media {mean(x['p'] for x in g):.0f} % · prob<30 % {mean(x['p']<30 for x in g):.0%} · prob≥60 % {mean(x['p']>=60 for x in g):.0%}")
print("días sin horas de lluvia, por probabilidad del día:")
for lo, hi in ((0, 20), (20, 30), (30, 40), (40, 50), (50, 101)):
    g = [d for d in dias if d["nl"] == 0 and lo <= d["p"] < hi]
    if g: print(f"  {lo}–{hi} %: {len(g)} días · llovió {mean(x['llovio'] for x in g):.0%} · ≥1 mm {mean(x['mmobs']>=1 for x in g):.0%}")
