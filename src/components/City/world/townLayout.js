// =============================================================================
// v234 — KERVANKENT HARİTA VERİSİ (binasız)
//
// Kervankent artık oyuncu oraya gidince kuruluyor. Haritanın parselleri, simgeleri ve tır teslim alanı
// kasaba kurulmadan da bilinsin diye burada. buildTown() ile birebir aynı olmalı — test:
// tests/city/v234-regions.test.mjs (Kervankent değişirse test başarısız olur → bu dosya güncellenir:
// node tests/city/townLayout-uret.mjs).
// =============================================================================
export const TOWN_LAYOUT = {
  "lots": [
    {
      "name": "terminal",
      "x0": 9,
      "x1": 88,
      "z0": -72,
      "z1": -9,
      "mx": 48.5,
      "mz": -40.5,
      "face": "s"
    },
    {
      "name": "benzinlik",
      "x0": -50,
      "x1": -9,
      "z0": -72,
      "z1": -9,
      "mx": -29.5,
      "mz": -40.5,
      "face": "s"
    },
    {
      "name": "tirparki",
      "x0": -88,
      "x1": -50,
      "z0": -72,
      "z1": -9,
      "mx": -69,
      "mz": -40.5,
      "face": "e"
    },
    {
      "name": "lokanta",
      "x0": 9,
      "x1": 52,
      "z0": 9,
      "z1": 46,
      "mx": 30.5,
      "mz": 27.5,
      "face": "n"
    },
    {
      "name": "motel",
      "x0": 52,
      "x1": 88,
      "z0": 9,
      "z1": 62,
      "mx": 70,
      "mz": 35.5,
      "face": "n"
    },
    {
      "name": "camii",
      "x0": -52,
      "x1": -9,
      "z0": 9,
      "z1": 50,
      "mx": -30.5,
      "mz": 29.5,
      "face": "n"
    },
    {
      "name": "ev1",
      "x0": 9,
      "x1": 52,
      "z0": 52,
      "z1": 95,
      "mx": 30.5,
      "mz": 73.5,
      "face": "w"
    },
    {
      "name": "ev2",
      "x0": 52,
      "x1": 88,
      "z0": 68,
      "z1": 95,
      "mx": 70,
      "mz": 81.5,
      "face": "n"
    },
    {
      "name": "ev3",
      "x0": -88,
      "x1": -52,
      "z0": 9,
      "z1": 50,
      "mx": -70,
      "mz": 29.5,
      "face": "n"
    },
    {
      "name": "otogar",
      "x0": -88,
      "x1": -9,
      "z0": 56,
      "z1": 95,
      "mx": -48.5,
      "mz": 75.5,
      "face": "e"
    }
  ],
  "pois": [
    {
      "x": 2271.55349,
      "z": -2293.599834,
      "glyph": "box",
      "icon": "📦",
      "name": "Kervankent Terminali",
      "color": "#e8890c"
    },
    {
      "x": 2231.999192,
      "z": -2360.856488,
      "glyph": "fuel",
      "icon": "⛽",
      "name": "Benzinlik",
      "color": "#2f9e5a"
    },
    {
      "x": 2228.082986,
      "z": -2404.95766,
      "glyph": "parking",
      "icon": "🅿️",
      "name": "Tır Parkı",
      "color": "#1d4fa8"
    },
    {
      "x": 2231.480519,
      "z": -2289.837258,
      "glyph": "fork",
      "icon": "🍽️",
      "name": "Tırcı Lokantası",
      "color": "#d2553a"
    },
    {
      "x": 2248.97599,
      "z": -2254.197975,
      "glyph": "bed",
      "icon": "🛏️",
      "name": "Kervan Motel",
      "color": "#c2407a"
    },
    {
      "x": 2197.522161,
      "z": -2340.550471,
      "glyph": "mosque",
      "icon": "🕌",
      "name": "Camii",
      "color": "#2d8a7a"
    },
    {
      "x": 2150.683519,
      "z": -2310.773943,
      "glyph": "bus",
      "icon": "🚌",
      "name": "Kervankent Otogarı",
      "color": "#c8141e"
    }
  ],
  "bay": {
    "x": 2271.55349,
    "z": -2293.599834,
    "r": 6.5,
    "name": "Kervankent Terminali"
  },
  "H": 88,
  "Z0": -72,
  "Z1": 95,
  "ST": 9
};
