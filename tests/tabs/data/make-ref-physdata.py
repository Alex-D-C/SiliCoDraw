"""Reference values for measurement data of physics, chemistry and engineering in the Data workspace, round physdata (2026-12-10).

Writes ref-physdata.json into the folder given (default: this script's folder): made-up files in the forms instruments, data loggers and
students write them, and what SciPy / NumPy compute on them:
  ohm      U/V; I/mA; dI/mA, semicolons and decimal commas (a lab sheet): straight line with and without intercept, unweighted and weighted
           by dI (the uncertainties taken as known: absolute_sigma=True)
  decay    a data logger's file: "key: value" lines and a # comment above the header t [s], counts, sd: exponential decay with an offset
           y = A*exp(k*x) + C, unweighted and weighted by sd
  pendulum Length, m <tab> Period, s (units after a comma, tab separated): power law y = A*x^n
  peak     "Wavelength, nm","Intensity (a.u.)": a peak on a sloping-free baseline: Gaussian y = y0 + A*exp(-(x-mu)^2/(2 s^2)) and
           Lorentzian y = y0 + A*g^2/((x-x0)^2 + g^2)
  xrd      2theta (deg), Intensity (counts): three peaks; the largest peaks by scipy.signal.find_peaks at a prominence of 10 % of the range
  arrhenius T_K, k (1/s): ln k against 1/T by least squares (scipy.stats.linregress): Ea = -slope * R, its standard error, A = exp(intercept)
  growth   time (min), cells (per mL) written in scientific notation three ways (1.2E3, 3.4e+05, 5×10^3): exponential y = A*exp(k*x)
  runs     time (s), run 1, run 2, run 3: the mean of the runs at each time
  scope    an oscilloscope's export: "key,value" rows above the header Time (s),Voltage (V) (detection only)
The fits are scipy.optimize.curve_fit (Levenberg-Marquardt, tolerances 1e-15) from good starting values; standard errors are the square roots
of the diagonal of pcov (scaled by chi2/(n - p) without weights; as given with weights, absolute_sigma=True). R^2 = 1 - SS_res/SS_tot with
unweighted residuals and SS_tot about the mean of y (also for the line through the origin). Every value is made up (fixed seed 20261210).
Reference only (never shipped).
Run: ~/.local/share/refstats-venv/bin/python -I -B release/tests/tabs/data/make-ref-physdata.py
"""
import json, math, os, platform, sys
import numpy as np
import scipy
from scipy import optimize, signal, stats

out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(20261210)
R_GAS = 8.314462618
ref = {'about': 'Made by make-ref-physdata.py (NumPy, SciPy); made-up data; do not edit by hand.',
       'software': {'python': platform.python_version(), 'numpy': np.__version__, 'scipy': scipy.__version__}}


def g(v, d=6):
    return float(f'{v:.{d}g}')


MODELS = {
    'line': (lambda x, a, b: a + b * x, ['intercept', 'slope']),
    'origin': (lambda x, b: b * x, ['slope']),
    'exp': (lambda x, A, k: A * np.exp(k * x), ['A', 'k']),
    'expc': (lambda x, A, k, C: A * np.exp(k * x) + C, ['A', 'k', 'C']),
    'power': (lambda x, A, n: A * np.power(x, n), ['A', 'n']),
    'gauss': (lambda x, y0, A, mu, s: y0 + A * np.exp(-(x - mu) ** 2 / (2 * s * s)), ['y0', 'A', 'mu', 'sigma']),
    'lorentz': (lambda x, y0, A, x0, gm: y0 + A * gm * gm / ((x - x0) ** 2 + gm * gm), ['y0', 'A', 'x0', 'gamma']),
}


def fit(model, x, y, p0, sigma=None):
    f, names = MODELS[model]
    p, cov = optimize.curve_fit(f, x, y, p0=p0, sigma=sigma, absolute_sigma=sigma is not None, method='lm',
                                ftol=1e-15, xtol=1e-15, gtol=1e-15, maxfev=100000)
    yhat = f(x, *p)
    res = y - yhat
    ss_res = float(np.sum(res ** 2)); ss_tot = float(np.sum((y - np.mean(y)) ** 2))
    o = {'model': model, 'weighted': sigma is not None, 'names': names, 'p': [float(v) for v in p], 'se': [float(v) for v in np.sqrt(np.diag(cov))],
         'r2': 1 - ss_res / ss_tot, 'n': int(len(x)), 'dof': int(len(x) - len(p)), 'resid': [float(v) for v in res]}
    if sigma is not None:
        chi2 = float(np.sum((res / sigma) ** 2)); o['chi2'] = chi2; o['redchi2'] = chi2 / (len(x) - len(p))
    return o


def csv(head, rows, sep=',', dec='.'):
    def cell(v):
        s = v if isinstance(v, str) else repr(float(v)) if not isinstance(v, int) else str(v)
        if dec == ',' and not isinstance(v, str):
            s = s.replace('.', ',')
        return s
    return sep.join(head) + '\n' + '\n'.join(sep.join(cell(v) for v in r) for r in rows) + '\n'


# ---- ohm: U/V; I/mA; dI/mA with decimal commas
U = np.round(np.arange(0.5, 6.01, 0.5), 2)
dI = np.round(rng.uniform(0.15, 0.45, len(U)), 2)
I = np.round(0.3 + 2.1 * U + rng.normal(0, 0.3, len(U)), 3)
ref['ohm'] = {'file': 'made-up-ohm.csv', 'csv': csv(['U/V', 'I/mA', 'dI/mA'], [[f'{u:.1f}', f'{i:.3f}', f'{d:.2f}'] for u, i, d in zip(U, I, dI)], ';', ','),
              'x': U.tolist(), 'y': I.tolist(), 'dy': dI.tolist(),
              'fits': {'line': fit('line', U, I, [0, 2]), 'line_w': fit('line', U, I, [0, 2], dI),
                       'origin': fit('origin', U, I, [2]), 'origin_w': fit('origin', U, I, [2], dI)}}
# the CSV cells as written: replace the dots that csv() wrote (strings are kept) with decimal commas
ref['ohm']['csv'] = 'U/V;I/mA;dI/mA\n' + '\n'.join(f'{u:.1f};{i:.3f};{d:.2f}'.replace('.', ',') for u, i, d in zip(U, I, dI)) + '\n'

# ---- decay: a logger's preamble, then t [s], counts, sd
t = np.arange(0, 120.1, 8.0)
cnt = 850 * np.exp(-t / 31.0) + 40
sd = np.round(np.sqrt(cnt), 1)
cnt = np.round(cnt + rng.normal(0, 1, len(t)) * sd, 1)
pre = 'Instrument: counter (made up)\nOperator: student\nDate: 2026-12-10\nSample: source A\n# background not subtracted\n'
ref['decay'] = {'file': 'made-up-decay.csv', 'csv': pre + 't [s],counts,sd\n' + '\n'.join(f'{a:g},{b:.1f},{c:.1f}' for a, b, c in zip(t, cnt, sd)) + '\n',
                'x': t.tolist(), 'y': cnt.tolist(), 'dy': sd.tolist(),
                'meta': [['Instrument', 'counter (made up)'], ['Operator', 'student'], ['Date', '2026-12-10'], ['Sample', 'source A']],
                'fits': {'expc': fit('expc', t, cnt, [800, -0.03, 30]), 'expc_w': fit('expc', t, cnt, [800, -0.03, 30], sd)}}

# ---- pendulum: tab separated, units after a comma
L = np.round(np.array([0.10, 0.20, 0.30, 0.45, 0.60, 0.80, 1.00, 1.25, 1.50, 1.75, 2.00]), 2)
T = np.round(2 * np.pi * np.sqrt(L / 9.81) * (1 + rng.normal(0, 0.01, len(L))), 4)
ref['pendulum'] = {'file': 'made-up-pendulum.csv', 'csv': 'Length, m\tPeriod, s\n' + '\n'.join(f'{a:.2f}\t{b:.4f}' for a, b in zip(L, T)) + '\n',
                   'x': L.tolist(), 'y': T.tolist(), 'fits': {'power': fit('power', L, T, [2, 0.5])}}

# ---- peak: "Wavelength, nm" (quoted), Intensity (a.u.); 121 points
wl = np.arange(500.0, 620.01, 1.0)
inten = np.round(120 + 950 * np.exp(-(wl - 556.0) ** 2 / (2 * 9.0 ** 2)) + rng.normal(0, 12, len(wl)), 1)
ref['peak'] = {'file': 'made-up-peak.csv', 'csv': '"Wavelength, nm","Intensity (a.u.)"\n' + '\n'.join(f'{a:g},{b:.1f}' for a, b in zip(wl, inten)) + '\n',
               'x': wl.tolist(), 'y': inten.tolist(),
               'fits': {'gauss': fit('gauss', wl, inten, [120, 950, 556, 9]), 'lorentz': fit('lorentz', wl, inten, [120, 950, 556, 9])}}

# ---- xrd: 2theta (deg), Intensity (counts); three peaks
tt = np.round(np.arange(20.0, 60.001, 0.1), 1)
xi = 200 + 3000 * np.exp(-(tt - 28.4) ** 2 / (2 * 0.15 ** 2)) + 1800 * np.exp(-(tt - 40.5) ** 2 / (2 * 0.18 ** 2)) + 900 * np.exp(-(tt - 50.2) ** 2 / (2 * 0.2 ** 2))
xi = np.round(xi + rng.normal(0, 15, len(tt)))
prom = 0.1 * (xi.max() - xi.min())
pk, props = signal.find_peaks(xi, prominence=prom)
order = np.argsort(-xi[pk])
ref['xrd'] = {'file': 'made-up-xrd.csv', 'csv': '2theta (deg),Intensity (counts)\n' + '\n'.join(f'{a:.1f},{int(b)}' for a, b in zip(tt, xi)) + '\n',
              'prom': float(prom), 'peaks': [{'x': float(tt[pk[i]]), 'y': float(xi[pk[i]]), 'prom': float(props['prominences'][i])} for i in order]}

# ---- arrhenius: T_K, k (1/s)
TK = np.array([290.0, 300.0, 310.0, 320.0, 330.0, 340.0, 350.0, 360.0])
k = np.exp(np.log(2.0e7) - 52000 / (R_GAS * TK) + rng.normal(0, 0.04, len(TK)))
k = np.array([g(v, 4) for v in k])
lr = stats.linregress(1 / TK, np.log(k))
yhat = lr.intercept + lr.slope / TK
ref['arrhenius'] = {'file': 'made-up-arrhenius.csv', 'csv': 'T_K,k (1/s)\n' + '\n'.join(f'{a:g},{b:.4g}' for a, b in zip(TK, k)) + '\n',
                    'x': TK.tolist(), 'y': k.tolist(),
                    'fit': {'slope': lr.slope, 'intercept': lr.intercept, 'se_slope': lr.stderr, 'se_intercept': lr.intercept_stderr, 'r2': lr.rvalue ** 2,
                            'Ea': -lr.slope * R_GAS, 'se_Ea': lr.stderr * R_GAS, 'A': math.exp(lr.intercept), 'R': R_GAS,
                            'resid': (np.log(k) - yhat).tolist()}}

# ---- growth: scientific notation written three ways
tm = np.arange(0, 181, 15.0)
cells = np.array([g(v, 3) for v in 1.2e3 * np.exp(0.031 * tm) * np.exp(rng.normal(0, 0.03, len(tm)))])
def sci(v, i):
    m, e = f'{v:.2e}'.split('e'); e = int(e)
    return f'{v:.2E}' if i % 3 == 0 else f'{v:.2e}'.replace('e+0', 'e+0') if i % 3 == 1 else f'{float(m):.2f}×10^{e}'
ref['growth'] = {'file': 'made-up-growth.csv', 'csv': 'time (min),cells (per mL)\n' + '\n'.join(f'{a:g},{sci(b, i)}' for i, (a, b) in enumerate(zip(tm, cells))) + '\n',
                 'x': tm.tolist(), 'y': cells.tolist(), 'fits': {'exp': fit('exp', tm, cells, [1200, 0.03])}}

# ---- runs: time (s), run 1, run 2, run 3
ts = np.arange(0, 14.1, 1.0)
base = 20 + 3.2 * ts - 0.08 * ts ** 2
runs = [np.round(base + rng.normal(0, 0.6, len(ts)), 2) for _ in range(3)]
ref['runs'] = {'file': 'made-up-runs.csv', 'csv': 'time (s),run 1,run 2,run 3\n' + '\n'.join(f'{a:g},' + ','.join(f'{r[i]:.2f}' for r in runs) for i, a in enumerate(ts)) + '\n',
               'x': ts.tolist(), 'mean': [float(np.mean([r[i] for r in runs])) for i in range(len(ts))], 'sd': [float(np.std([r[i] for r in runs], ddof=1)) for i in range(len(ts))]}

# ---- scope: key,value rows above the header
st_ = np.arange(0, 400) * 1e-5
sv = np.round(1.5 * np.exp(-st_ / 1.2e-3) * np.sin(2 * np.pi * 2000 * st_) + rng.normal(0, 0.01, len(st_)), 4)
spre = 'Model,Scope (made up)\nRecord Length,400\nSample Interval,1.0E-05\nTrigger Point,0\nVertical Units,V\nHorizontal Units,s\n'
ref['scope'] = {'file': 'made-up-scope.csv', 'csv': spre + 'Time (s),Voltage (V)\n' + '\n'.join(f'{a:.5E},{b:.4f}' for a, b in zip(st_, sv)) + '\n',
                'n': int(len(st_)), 'meta': 6}

# ---- (fits review) a dip (a negative peak), Arrhenius with T in °C written "(C)", flat noise and two peaks; their own generator, so the
# values above stay as they were
rng2 = np.random.default_rng(202612102)
xd = np.arange(0.0, 20.001, 0.25)
yd = np.round(10 - 6 * np.exp(-(xd - 12) ** 2 / (2 * 1.5 ** 2)) + rng2.normal(0, 0.05, len(xd)), 3)
ref['dip'] = {'x': xd.tolist(), 'y': yd.tolist(), 'fits': {'gauss': fit('gauss', xd, yd, [10, -6, 12, 1.5]), 'lorentz': fit('lorentz', xd, yd, [10, -6, 12, 1.5])}}
TC = np.array([20.0, 30.0, 40.0, 50.0, 60.0, 70.0])
kc = np.array([g(v, 4) for v in 2e9 * np.exp(-50000 / (R_GAS * (TC + 273.15)) + rng2.normal(0, 0.03, len(TC)))])
lc = stats.linregress(1 / (TC + 273.15), np.log(kc))
ref['arrc'] = {'xn': 'Temperature (C)', 'x': TC.tolist(), 'y': kc.tolist(),
               'fit': {'slope': lc.slope, 'intercept': lc.intercept, 'se_slope': lc.stderr, 'se_intercept': lc.intercept_stderr, 'r2': lc.rvalue ** 2,
                       'Ea': -lc.slope * R_GAS, 'se_Ea': lc.stderr * R_GAS}}
ref['arrt'] = {'file': 'made-up-arrhenius-t.csv', 'csv': 'T,k (1/s)\n' + '\n'.join(f'{a:g},{b:.4g}' for a, b in zip(TC, kc)) + '\n'}   # the same values under a T with no unit
_ol = ref['ohm']['csv'].split('\n'); _ol[3] = _ol[3].rsplit(';', 1)[0] + ';'   # the lab sheet with one uncertainty left empty (row 3)
ref['ohmgap'] = {'file': 'made-up-ohm-gap.csv', 'csv': '\n'.join(_ol)}
ref['flat'] = {'x': xd.tolist(), 'y': np.round(5 + rng2.normal(0, 0.05, len(xd)), 3).tolist()}
ref['twopeaks'] = {'x': xd.tolist(), 'y': np.round(1 + 6 * np.exp(-(xd - 6) ** 2 / 2) + 4 * np.exp(-(xd - 14) ** 2 / 2) + rng2.normal(0, 0.05, len(xd)), 3).tolist()}

# ---- unit parsing cases (what the reading takes as quantity and unit; checked against these by hand-written expectations)
ref['units'] = [['Voltage (V)', 'Voltage', 'V'], ['t [s]', 't', 's'], ['I/mA', 'I', 'mA'], ['T_K', 'T', 'K'], ['Wavelength, nm', 'Wavelength', 'nm'],
                ['Wavenumber (cm-1)', 'Wavenumber', 'cm⁻¹'], ['2theta (deg)', '2θ', '°'], ['k (1/s)', 'k', '1/s'], ['Temperature (°C)', 'Temperature', '°C'],
                ['dI/mA', 'dI/mA', ''], ['cells (per mL)', 'cells', 'per mL'], ['sample', 'sample', ''], ['ratio A/B', 'ratio A/B', ''], ['body_length_um', 'body length', 'µm']]

# ---- (review) axis labels that must stay as the reading wrote them before this round (the label before the round, by hand from the old axisLabel):
# a slash, underscore or comma reads a unit only after a known quantity symbol or name whose dimension fits the unit
ref['keep_labels'] = [["cells/mL", "cells/mL"], ["CFU/mL", "CFU/mL"], ["U/mL", "U/mL"], ["mg/kg", "mg/kg"], ["dose/kg", "dose/kg"], ["counts/s", "counts/s"], ["ng/µL", "ng/µL"], ["g/L", "g/L"], ["N/A", "N/A"], ["grp_A", "grp A"], ["grp_B", "grp B"], ["grp_C", "grp C"], ["vit_C", "vit C"], ["vit_K", "vit K"], ["rep_A", "rep A"], ["arm_A", "arm A"], ["lot_C", "lot C"], ["Plate, A", "Plate, A"], ["Smith, M", "Smith, M"], ["Control, T", "Control, T"], ["OD600/min", "OD600/min"], ["IL-6/TNF", "IL-6/TNF"], ["CD4/CD8", "CD4/CD8"], ["pg/mL", "pg/mL"], ["mmol/L", "mmol/L"], ["events/h", "events/h"], ["yield/g", "yield/g"], ["Day", "Day"], ["d", "d"], ["Group", "Group"], ["A", "A"], ["m/z", "m/z"], ["m/s", "m/s"], ["km/h", "km/h"], ["w/v", "w/v"], ["v/v", "v/v"], ["n/N", "n/N"], ["x/y", "x/y"], ["Yes/No", "Yes/No"], ["M/F", "M/F"], ["pre/post", "pre/post"], ["I/O", "I/O"], ["T/F", "T/F"], ["E/A", "E/A"], ["P/E ratio", "P/E ratio"], ["GDP/capita", "GDP/capita"], ["debt/GDP", "debt/GDP"], ["A/B", "A/B"], ["ratio A/B", "ratio A/B"], ["s/he", "s/he"], ["sex_M", "sex (m)"], ["sex_F", "sex F"], ["site_A", "site A"], ["batch_B", "batch B"], ["plate_C", "plate C"], ["well_A1", "well A1"], ["dose_T", "dose T"], ["time_h", "time (h)"], ["temp_c", "temp (°C)"], ["weight_kg", "weight (kg)"], ["body_length_um", "body length (µm)"], ["conc_uM", "conc (µM)"], ["dose_mg_kg", "dose (mg/kg)"], ["Ct", "Ct"], ["ΔCt", "ΔCt"], ["dCt", "dCt"], ["ddCt", "ddCt"], ["ΔΔCt", "ΔΔCt"], ["Score, %", "Score, %"], ["Sample, ID", "Sample, ID"], ["Patient, F", "Patient, F"], ["Treatment, C", "Treatment, C"], ["Region, N", "Region, N"], ["BMI", "BMI"], ["HbA1c", "HbA1c"], ["age_y", "age y"], ["value_A", "value A"], ["T", "T"], ["t", "t"], ["V", "V"], ["I", "I"], ["IC50 (nM)", "IC50 (nM)"], ["Absorbance 450 nm", "Absorbance 450 nm"], ["OD/min", "OD/min"], ["mOD/min", "mOD/min"], ["RFU/s", "RFU/s"], ["beats/min", "beats/min"], ["breaths/min", "breaths/min"], ["mL/min", "mL/min"], ["L/min", "L/min"], ["mg/dL", "mg/dL"], ["µg/mL", "µg/mL"], ["IU/L", "IU/L"], ["U/L", "U/L"], ["mEq/L", "mEq/L"], ["copies/mL", "copies/mL"], ["cells/µL", "cells/µL"], ["reads/kb", "reads/kb"], ["TPM", "TPM"], ["log2FC", "log2FC"], ["p_adj", "p adj"], ["q_value", "q value"], ["F/F0", "F/F0"], ["dF/F", "dF/F"], ["ΔF/F", "ΔF/F"], ["Day, d", "Day, d"], ["Group, A", "Group, A"], ["Weight, g", "Weight, g"], ["T/C", "T/C"], ["T_C", "T (°C)"], ["T_c", "T (°C)"], ["V/V", "V/V"], ["S/N", "S/N"], ["E/Z", "E/Z"], ["L/D", "L/D"], ["C/N", "C/N"], ["Na/K", "Na/K"], ["P/O", "P/O"], ["t/T", "t/T"], ["m/m", "m/m"], ["s/s", "s/s"], ["A/A", "A/A"], ["T/T", "T/T"], ["h/h", "h/h"], ["d/d", "d/d"], ["g/g", "g/g"], ["L/L", "L/L"], ["N/N", "N/N"], ["F/F", "F/F"], ["W/W", "W/W"], ["J/J", "J/J"], ["C/C", "C/C"], ["K/K", "K/K"], ["H/H", "H/H"], ["M/M", "M/M"], ["Temperature, C", "Temperature, C"], ["T (C)", "T (C)"]]
# ...and the ones that change: [header, new label]
ref['change_labels'] = [["Voltage (V)", "Voltage (V)"], ["t [s]", "t (s)"], ["I/mA", "I (mA)"], ["U/V", "U (V)"], ["U1/V", "U1 (V)"], ["I_c/mA", "I_c (mA)"], ["T_K", "T (K)"], ["t_s", "t (s)"], ["lambda_nm", "λ (nm)"], ["Wavelength, nm", "Wavelength (nm)"], ["Length, m", "Length (m)"], ["Period, s", "Period (s)"], ["Voltage, V", "Voltage (V)"], ["Wavenumber (cm-1)", "Wavenumber (cm⁻¹)"], ["2theta (deg)", "2θ (°)"], ["R_ohm", "R (Ω)"], ["f/kHz", "f (kHz)"], ["B/mT", "B (mT)"], ["x/mm", "x (mm)"], ["dI/mA", "dI/mA"], ["Time, h", "Time (h)"], ["Dose, mg", "Dose (mg)"], ["T/°C", "T (°C)"], ["T_degC", "T (°C)"], ["T [°C]", "T (°C)"], ["Temperature, °C", "Temperature (°C)"], ["T_celsius", "T (°C)"], ["T/℃", "T (°C)"], ["P/W", "P (W)"], ["E/J", "E (J)"]]
# ---- (review) uncertainty pairs: [header, {measurement: its uncertainty}] ({} when nothing pairs); a difference (Δ, d or delta before a name) is no uncertainty
ref['pairs'] = [[['Ct', 'ΔCt'], {}], [['Ct', 'dCt'], {}], [['Ct', 'ddCt'], {}], [['Ct', 'delta_Ct'], {}], [['T', 'ΔT'], {}], [['F', 'ΔF'], {}], [['F', 'dF/F'], {}],
                [['weight', 'Δweight'], {}], [['score', 'change'], {}], [['pre', 'post', 'diff'], {}], [['d13C', 'δ13C'], {}], [['δ13C', 'value'], {}],
                [['x', 'u(x)'], {'x': 'u(x)'}], [['Voltage (V)', '± Voltage (V)'], {'Voltage (V)': '± Voltage (V)'}], [['T (K)', 'T err (K)'], {'T (K)': 'T err (K)'}],
                [['t (s)', 'y (V)', 'σ(y) (V)'], {'y (V)': 'σ(y) (V)'}], [['x', 'δx'], {'x': 'δx'}], [['x', 'sigma x'], {'x': 'sigma x'}], [['x', 'x_error'], {'x': 'x_error'}],
                [['x', 'x uncertainty'], {'x': 'x uncertainty'}], [['y', 'y sem'], {'y': 'y sem'}], [['U/V', 'I/mA', 'dI/mA'], {'I/mA': 'dI/mA'}],
                # as before this round (kept, not widened): dx and a lone sd or Delta pair with the column before; dT pairs with T (a finding for the owner)
                [['x', 'dx'], {'x': 'dx'}], [['δ13C', 'sd'], {'δ13C': 'sd'}], [['block', 'Delta'], {'block': 'Delta'}], [['T', 'dT'], {'T': 'dT'}]]

with open(os.path.join(out, 'ref-physdata.json'), 'w', encoding='utf-8') as fh:
    json.dump(ref, fh, ensure_ascii=False, indent=1)
for key in ['ohm', 'decay', 'pendulum', 'peak', 'xrd', 'arrhenius', 'growth', 'runs', 'scope', 'arrt', 'ohmgap']:
    with open(os.path.join(out, 'fixture-phys-' + key + '-made-up' + os.path.splitext(ref[key]['file'])[1]), 'w', encoding='utf-8') as fh:
        fh.write(ref[key]['csv'])
print('wrote ref-physdata.json:', ', '.join(f"{k} {v['model']}{' w' if v['weighted'] else ''} p={[g(p) for p in v['p']]}" for key in ['ohm', 'decay', 'pendulum', 'peak', 'growth'] for k, v in ref[key]['fits'].items()))
print('dip gauss p', [g(v) for v in ref['dip']['fits']['gauss']['p']], 'r2', g(ref['dip']['fits']['gauss']['r2']), '; arrc Ea', g(ref['arrc']['fit']['Ea']))
print('arrhenius Ea =', g(ref['arrhenius']['fit']['Ea']), '+/-', g(ref['arrhenius']['fit']['se_Ea']), '; xrd peaks', [p['x'] for p in ref['xrd']['peaks']])
