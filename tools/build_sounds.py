# Cuts seamless loops and single hits out of the BigSoundBank recordings (CC0). Usage: python3 tools/build_sounds.py <folder with NNNN.mp3> assets/sound
import array, math, random, subprocess, sys
SRC, OUT = sys.argv[1:3]; SR = 44100; R = random.Random(5)
def load(n, af='anull'): return [v / 32768 for v in array.array('h', subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SRC}/{n}.mp3', '-af', af, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True, check=True).stdout)]
def level(a, db, top=.89):
    r = math.sqrt(sum(v * v for v in a) / len(a)) or 1; g = 10 ** (db / 20) / r
    return [math.tanh(v * g / top) * top for v in a]
def save(name, a, kb=80):
    b = array.array('h', (int(max(-1, min(1, v)) * 32767) for v in a)).tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', f'{kb}k', f'{OUT}/{name}.mp3'], input=b, check=True); print(name, round(len(a) / SR, 2), 's')
# The seam is blended, and the start is repeated at the end: the game loops from .1 s to .1 s + length, whatever delay the decoder adds.
def ring(a): return a + a[:int(.4 * SR)]
def loop(a, t, L, X=.6):
    i, n, x = int(t * SR), int(L * SR), int(X * SR); s = a[i:i + n + x]
    for k in range(x): q = k / x; s[k] = s[k] * math.sin(q * math.pi / 2) + s[n + k] * math.cos(q * math.pi / 2)
    return s[:n]
def cut(a, t, d, pre=.03, speed=1.):
    n = int(d * SR / speed); o = []
    for k in range(n):
        p = (t - pre) * SR + k * speed; i = int(p); f = p - i; v = a[i] * (1 - f) + a[i + 1] * f if 0 <= i < len(a) - 1 else 0
        o.append(v * min(1, k / (.006 * SR)) * min(1, (n - k) / (.35 * n)))
    return o
def cloud(a, at, L, count, d, slow=(.8, 1.15)):
    n = int(L * SR); o = [0.] * n
    for c in range(count):
        g = cut(a, R.choice(at), d, .04, R.uniform(*slow)); i = int((c + R.random()) / count * n); v = R.uniform(.45, 1)
        for k, s in enumerate(g): o[(i + k) % n] += s * v
    return o
digger = load(2147); save('digger', ring(level(loop(digger, 10, 8), -18)))
save('diesel', ring(level(loop(load('0967'), 12, 8), -18)))
save('load', ring(level(loop(load(1442), 1, 8), -18)))
save('tracks', ring(level(loop(load(2149, 'highpass=f=220,highpass=f=220'), 40, 9), -20)))
save('breaker', ring(level(loop(load(3125), 51, 7, .3), -17)))
dig = load(1305, 'highpass=f=60'); A = [54.3, 48.4, 63.55, 52.35, 56.85, 70.05, 68.6, 28.7, 24.45, 49.2, 45, 3.45, 16.35, 1.25, 60.65, 53.05]
save('dig', ring(level(cloud(dig, A, 6, 46, .55), -19)))
pour = load(1635, 'highpass=f=50'); P = [40.5, 43.45, 37.6, 51.95, 28.75, 49.1, 31.55, 1.8, 69.3, 34.65, 22.5, 11.1, 25.65, 14.25, 46.2, 63.45]
save('spill', ring(level(cloud(pour, P, 6, 70, .5, (.7, 1.1)), -19)))
for i in range(3):
    o = [0.] * int(2.2 * SR)
    for c in range(9):
        g = cut(pour, R.choice(P), .9, .03, R.uniform(.38, .62)); k0 = 0 if c < 2 else int(R.random() ** 1.6 * .9 * SR)
        for k, s in enumerate(g):
            if k0 + k < len(o): o[k0 + k] += s * (1 if c < 2 else R.uniform(.2, .7))
    save(f'rubble{i}', level(o, -19))
walk = load(3216, 'highpass=f=70')
for i, t in enumerate([4.45, 14.15, 9.3, 11.45]): save(f'step{i}', level(cut(walk, t, .42, .05), -21), 64)
save('stream', ring(level(loop(load(3222), 30, 9, 1), -20)))
save('fall', ring(level(loop(load('0507'), 6, 8, 1), -20)))
save('horn', level(load(2721)[:int(1.6 * SR)], -19), 64)
save('rooster', level(load('0104', 'highpass=f=200'), -22), 64)
b = load(1298, 'highpass=f=300'); w = 441; E = [sum(abs(v) for v in b[i:i + w]) for i in range(0, len(b) - w, w)]; m = sum(E) / len(E); on = [i for i in range(1, len(E)) if E[i] > m >= E[i - 1] and max(E[max(0, i - 12):i]) <= m]
p = (on[-1] - on[0]) / (len(on) - 1) * w; print('beep period', round(p / SR, 3), len(on)); s = max(0, on[1] * w - int(.1 * SR)); save('beep', ring(level(b[s:s + int(p * 3)], -20)), 64)
