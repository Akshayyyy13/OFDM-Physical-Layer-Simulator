/**
 * 5G/LTE OFDM Physical Layer Simulator - DSP Engine
 * Provides complex arithmetic, Radix-2 FFT/IFFT, modulation mapping/demapping,
 * channel simulation (AWGN + Multipath Fading), and receiver equalization.
 */

// --- Complex Number Library ---
const Complex = {
  create: (r = 0, i = 0) => ({ r, i }),
  add: (a, b) => ({ r: a.r + b.r, i: a.i + b.i }),
  sub: (a, b) => ({ r: a.r - b.r, i: a.i - b.i }),
  mul: (a, b) => ({ r: a.r * b.r - a.i * b.i, i: a.r * b.i + a.i * b.r }),
  mulReal: (a, val) => ({ r: a.r * val, i: a.i * val }),
  div: (a, b) => {
    const denom = b.r * b.r + b.i * b.i;
    if (denom === 0) return { r: 0, i: 0 };
    return {
      r: (a.r * b.r + a.i * b.i) / denom,
      i: (a.i * b.r - a.r * b.i) / denom
    };
  },
  conj: (a) => ({ r: a.r, i: -a.i }),
  mag2: (a) => a.r * a.r + a.i * a.i,
  mag: (a) => Math.sqrt(a.r * a.r + a.i * a.i),
  exp: (theta) => ({ r: Math.cos(theta), i: Math.sin(theta) }),
};

// --- Radix-2 FFT & IFFT (Cooley-Tukey) ---
function bitReverse(x, n) {
  let result = 0;
  for (let i = 0; i < n; i++) {
    if ((x & (1 << i)) !== 0) {
      result |= 1 << (n - 1 - i);
    }
  }
  return result;
}

function fft(input, inverse = false) {
  const N = input.length;
  const log2N = Math.round(Math.log2(N));
  if (1 << log2N !== N) {
    throw new Error("FFT size must be a power of 2");
  }

  // Reorder input (Bit reversal)
  const output = new Array(N);
  for (let i = 0; i < N; i++) {
    output[bitReverse(i, log2N)] = { ...input[i] };
  }

  // Cooley-Tukey Radix-2 Decimation-in-Time FFT
  for (let len = 2; len <= N; len <<= 1) {
    const angle = (2 * Math.PI / len) * (inverse ? 1 : -1);
    const wlen = Complex.exp(angle);
    for (let i = 0; i < N; i += len) {
      let w = Complex.create(1, 0);
      const halfLen = len >> 1;
      for (let j = 0; j < halfLen; j++) {
        const u = output[i + j];
        const v = Complex.mul(output[i + j + halfLen], w);
        output[i + j] = Complex.add(u, v);
        output[i + j + halfLen] = Complex.sub(u, v);
        w = Complex.mul(w, wlen);
      }
    }
  }

  // Scale for IFFT
  if (inverse) {
    for (let i = 0; i < N; i++) {
      output[i] = Complex.mulReal(output[i], 1 / N);
    }
  }

  return output;
}

function ifft(input) {
  return fft(input, true);
}

// --- Modulation Mapping Definitions ---
// Normalized power constellations (E[|s|^2] = 1)
const MODULATION_SCHEMES = {
  "BPSK": {
    bitsPerSymbol: 1,
    constellation: [
      { bits: "0", symbol: Complex.create(-1, 0) },
      { bits: "1", symbol: Complex.create(1, 0) }
    ],
    scaling: 1
  },
  "QPSK": {
    bitsPerSymbol: 2,
    constellation: [
      { bits: "00", symbol: Complex.create(-1, -1) },
      { bits: "01", symbol: Complex.create(-1, 1) },
      { bits: "11", symbol: Complex.create(1, 1) },
      { bits: "10", symbol: Complex.create(1, -1) }
    ],
    scaling: Math.sqrt(2) // divide by sqrt(2)
  },
  "16-QAM": {
    bitsPerSymbol: 4,
    // Gray mapping for 16-QAM
    constellation: [
      { bits: "0000", symbol: Complex.create(-3, -3) },
      { bits: "0001", symbol: Complex.create(-3, -1) },
      { bits: "0011", symbol: Complex.create(-3, 3) },
      { bits: "0012", symbol: Complex.create(-3, 1) }, // Adjust mapping programmatically below
    ],
    scaling: Math.sqrt(10) // divide by sqrt(10)
  },
  "64-QAM": {
    bitsPerSymbol: 6,
    scaling: Math.sqrt(42)
  },
  "256-QAM": {
    bitsPerSymbol: 8,
    scaling: Math.sqrt(170)
  }
};

// Programmatic generation of Gray-coded QAM constellations to ensure exact Gray mapping
function initQamConstellations() {
  // Gray code lookup table
  const grayCode = (n) => n ^ (n >> 1);
  const getBits = (val, length) => val.toString(2).padStart(length, '0');

  // 16-QAM
  const qam16 = [];
  const levels16 = [-3, -1, 1, 3];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const grayR = grayCode(r);
      const grayC = grayCode(c);
      const bits = getBits((grayR << 2) | grayC, 4);
      qam16.push({
        bits,
        symbol: Complex.create(levels16[c], levels16[r])
      });
    }
  }
  MODULATION_SCHEMES["16-QAM"].constellation = qam16;

  // 64-QAM
  const qam64 = [];
  const levels64 = [-7, -5, -3, -1, 1, 3, 5, 7];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const grayR = grayCode(r);
      const grayC = grayCode(c);
      const bits = getBits((grayR << 3) | grayC, 6);
      qam64.push({
        bits,
        symbol: Complex.create(levels64[c], levels64[r])
      });
    }
  }
  MODULATION_SCHEMES["64-QAM"].constellation = qam64;

  // 256-QAM
  const qam256 = [];
  const levels256 = [];
  for (let i = -15; i <= 15; i += 2) levels256.push(i);
  for (let r = 0; r < 16; r++) {
    for (let c = 0; c < 16; c++) {
      const grayR = grayCode(r);
      const grayC = grayCode(c);
      const bits = getBits((grayR << 4) | grayC, 8);
      qam256.push({
        bits,
        symbol: Complex.create(levels256[c], levels256[r])
      });
    }
  }
  MODULATION_SCHEMES["256-QAM"].constellation = qam256;
}
initQamConstellations();

// Map bits to normalized symbols
function mapBitsToSymbols(bitString, schemeName) {
  const scheme = MODULATION_SCHEMES[schemeName];
  const m = scheme.bitsPerSymbol;
  const symbols = [];
  
  // Pad bitstring with zeros if needed
  let paddedBits = bitString;
  const remainder = bitString.length % m;
  if (remainder > 0) {
    paddedBits += "0".repeat(m - remainder);
  }

  // Create lookup dictionary for speed
  if (!scheme.lookup) {
    scheme.lookup = {};
    for (const entry of scheme.constellation) {
      scheme.lookup[entry.bits] = Complex.mulReal(entry.symbol, 1 / scheme.scaling);
    }
  }

  for (let i = 0; i < paddedBits.length; i += m) {
    const chunk = paddedBits.substring(i, i + m);
    symbols.push(scheme.lookup[chunk] || Complex.create(0, 0));
  }
  return symbols;
}

// Demap symbols to bitstring (Hard Decision)
function demapSymbolsToBits(symbols, schemeName) {
  const scheme = MODULATION_SCHEMES[schemeName];
  let bitString = "";
  
  for (const sym of symbols) {
    let minDist = Infinity;
    let bestBits = "";
    
    // Find closest constellation point
    for (const entry of scheme.constellation) {
      const normRef = Complex.mulReal(entry.symbol, 1 / scheme.scaling);
      const diff = Complex.sub(sym, normRef);
      const dist = Complex.mag2(diff);
      if (dist < minDist) {
        minDist = dist;
        bestBits = entry.bits;
      }
    }
    bitString += bestBits;
  }
  return bitString;
}

// --- Channel Simulation Models ---

// Gaussian Noise Generator (Box-Muller)
function generateGaussianNoise(sigma) {
  let u1 = 0, u2 = 0;
  while (u1 === 0) u1 = Math.random(); // avoid log(0)
  while (u2 === 0) u2 = Math.random();
  const r = Math.sqrt(-2.0 * Math.log(u1));
  const theta = 2.0 * Math.PI * u2;
  return Complex.create(r * Math.cos(theta) * sigma, r * Math.sin(theta) * sigma);
}

// Multipath Channel Fading Model
// Taps represents: [ { delay: samples, coeff: Complex } ]
const CHANNEL_MODELS = {
  AWGN: {
    taps: [
      { delay: 0, coeff: Complex.create(1, 0) }
    ]
  },
  FlatFading: {
    taps: [
      { delay: 0, coeff: Complex.create(0.7, 0.4) }
    ]
  },
  Multipath: {
    taps: [
      { delay: 0, coeff: Complex.create(0.8, 0.1) },
      { delay: 2, coeff: Complex.create(-0.3, 0.3) },
      { delay: 5, coeff: Complex.create(0.15, -0.1) }
    ]
  }
};

// Convolve signal with multipath channel and add AWGN
function applyChannel(timeSignal, snrDb, channelType) {
  const model = CHANNEL_MODELS[channelType] || CHANNEL_MODELS.AWGN;
  const numSamples = timeSignal.length;
  const fadedSignal = new Array(numSamples).fill(0).map(() => Complex.create(0, 0));

  // 1. Convolution: y[t] = sum_tau h[tau] * x[t - tau]
  // We assume cyclic continuation or zero padding. For OFDM, linear convolution is done.
  for (let t = 0; t < numSamples; t++) {
    let sum = Complex.create(0, 0);
    for (const tap of model.taps) {
      const prevIdx = t - tap.delay;
      if (prevIdx >= 0) {
        sum = Complex.add(sum, Complex.mul(timeSignal[prevIdx], tap.coeff));
      } else {
        // Simple wrap-around to emulate cyclic extension/continuity in OFDM
        sum = Complex.add(sum, Complex.mul(timeSignal[numSamples + prevIdx], tap.coeff));
      }
    }
    fadedSignal[t] = sum;
  }

  // Calculate actual signal power of the faded signal to calibrate noise correctly
  let totalPower = 0;
  for (let i = 0; i < numSamples; i++) {
    totalPower += Complex.mag2(fadedSignal[i]);
  }
  const avgPower = totalPower / numSamples;

  // 2. Add AWGN
  const snrLin = Math.pow(10, snrDb / 10);
  const sigma = Math.sqrt(avgPower / (2 * snrLin)); // noise variance per dimension

  const rxSignal = new Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    const noise = generateGaussianNoise(sigma);
    rxSignal[i] = Complex.add(fadedSignal[i], noise);
  }

  return rxSignal;
}

// --- Resource Grid & Pilot Layout ---
// Standard 5G slot: 14 OFDM symbols, FFT size (e.g. 64 subcarriers)
// RBs = 4, so Active Subcarriers = 48 (Indices 1 to 24, and 39 to 63)
// DC is index 0. Guard subcarriers are 25 to 38.
const GRID_CONFIG = {
  fftSize: 64,
  cpSize: 16,
  symbolsPerSlot: 14,
  activeSubcarriers: [
    ...Array.from({ length: 24 }, (_, i) => i + 1),         // 1 to 24 (positive frequencies)
    ...Array.from({ length: 24 }, (_, i) => i + 64 - 24)    // 40 to 63 (negative frequencies)
  ],
  pilots: {
    // DMRS pilots mapped in symbols 2, 7, and 11
    symbols: [2, 7, 11],
    // DMRS pilot placement: every 4th subcarrier
    spacing: 4,
    offset: 2
  },
  control: {
    // PDCCH mapped in symbols 0 and 1
    symbols: [0, 1],
    subcarriers: [2, 3, 4, 5, 8, 9, 10, 11, 14, 15, 16, 17, 20, 21, 22, 23, 40, 41, 42, 43, 46, 47, 48, 49, 52, 53, 54, 55, 58, 59, 60, 61]
  }
};

// Check cell type in the grid
function getCellType(subcarrierIndex, symbolIndex) {
  if (subcarrierIndex === 0 || (subcarrierIndex >= 25 && subcarrierIndex <= 39)) {
    return "GUARD"; // DC null or guard bands
  }
  
  // Check if pilot
  if (GRID_CONFIG.pilots.symbols.includes(symbolIndex)) {
    // Determine active index offset
    const isActive = GRID_CONFIG.activeSubcarriers.includes(subcarrierIndex);
    if (isActive && (subcarrierIndex % GRID_CONFIG.pilots.spacing === GRID_CONFIG.pilots.offset)) {
      return "PILOT"; // DMRS
    }
  }

  // Check if control channel (PDCCH)
  if (GRID_CONFIG.control.symbols.includes(symbolIndex)) {
    if (GRID_CONFIG.control.subcarriers.includes(subcarrierIndex)) {
      return "CONTROL"; // PDCCH
    }
  }

  return "DATA"; // PDSCH (User Data)
}

// Run the full OFDM Transceiver simulation loop for 1 slot
function simulateSlot(params) {
  const { modulation, snrDb, channelType, equalizationEnabled } = params;
  
  const fftSize = GRID_CONFIG.fftSize;
  const cpSize = GRID_CONFIG.cpSize;
  const numSymbols = GRID_CONFIG.symbolsPerSlot;

  // 1. Generate Input Bits & Create Transmit Grid
  const txGrid = new Array(fftSize).fill(0).map(() => new Array(numSymbols).fill(null));
  const cellTypes = new Array(fftSize).fill(0).map(() => new Array(numSymbols).fill("GUARD"));
  
  let txBitString = "";
  const bitsPerSymbol = MODULATION_SCHEMES[modulation].bitsPerSymbol;

  // Pre-generate random bits for the whole slot
  // Count data and control cells
  let dataCellsCount = 0;
  let controlCellsCount = 0;
  for (let k = 0; k < fftSize; k++) {
    for (let l = 0; l < numSymbols; l++) {
      const type = getCellType(k, l);
      cellTypes[k][l] = type;
      if (type === "DATA") dataCellsCount++;
      if (type === "CONTROL") controlCellsCount++;
    }
  }

  const totalBitsNeeded = (dataCellsCount + controlCellsCount) * bitsPerSymbol;
  for (let i = 0; i < totalBitsNeeded; i++) {
    txBitString += Math.random() < 0.5 ? "0" : "1";
  }

  // Map bits to complex symbols
  const mappedSymbols = mapBitsToSymbols(txBitString, modulation);
  let symIdx = 0;

  // Populate Resource Grid
  for (let l = 0; l < numSymbols; l++) {
    for (let k = 0; k < fftSize; k++) {
      const type = cellTypes[k][l];
      if (type === "DATA" || type === "CONTROL") {
        txGrid[k][l] = mappedSymbols[symIdx++];
      } else if (type === "PILOT") {
        // Pilot symbols are fixed known QPSK symbols: e.g. (1+i)/sqrt(2)
        txGrid[k][l] = Complex.mulReal(Complex.create(1, 1), 1 / Math.sqrt(2));
      } else {
        txGrid[k][l] = Complex.create(0, 0); // Null/Guard
      }
    }
  }

  // 2. OFDM Modulation (IFFT) & CP Addition
  // We simulate symbol by symbol
  const txTimeSignal = []; // concatenated time domain samples for the whole slot
  const txSymbolsTime = []; // individual time domain symbols (with CP)

  for (let l = 0; l < numSymbols; l++) {
    const freqCol = [];
    for (let k = 0; k < fftSize; k++) {
      freqCol.push(txGrid[k][l]);
    }
    
    // IFFT to transform to time-domain
    const timeSymbol = ifft(freqCol);
    
    // Create CP: copy last cpSize samples
    const cp = timeSymbol.slice(fftSize - cpSize);
    const completeSymbol = [...cp, ...timeSymbol];
    
    txSymbolsTime.push(completeSymbol);
    txTimeSignal.push(...completeSymbol);
  }

  // 3. Channel model (Multipath Fading + AWGN)
  const rxTimeSignal = applyChannel(txTimeSignal, snrDb, channelType);

  // Split rx time signal back into individual symbols
  const rxSymbolsTime = [];
  const symbolLen = fftSize + cpSize;
  for (let l = 0; l < numSymbols; l++) {
    rxSymbolsTime.push(rxTimeSignal.slice(l * symbolLen, (l + 1) * symbolLen));
  }

  // 4. OFDM Demodulation (CP Removal + FFT)
  const rxGrid = new Array(fftSize).fill(0).map(() => new Array(numSymbols).fill(null));
  for (let l = 0; l < numSymbols; l++) {
    const rxCompleteSym = rxSymbolsTime[l];
    
    // Remove CP (first cpSize samples)
    const rxSymNoCp = rxCompleteSym.slice(cpSize);
    
    // FFT to transform back to frequency-domain
    const freqCol = fft(rxSymNoCp);
    for (let k = 0; k < fftSize; k++) {
      rxGrid[k][l] = freqCol[k];
    }
  }

  // 5. Channel Estimation and Equalization
  const hEstGrid = new Array(fftSize).fill(0).map(() => new Array(numSymbols).fill(null));
  
  // First, estimate channel at Pilot (DMRS) Resource Elements
  for (let l = 0; l < numSymbols; l++) {
    for (let k = 0; k < fftSize; k++) {
      if (cellTypes[k][l] === "PILOT") {
        // H = Y / X_pilot. Pilot is (1+i)/sqrt(2)
        const rx = rxGrid[k][l];
        const tx = txGrid[k][l]; // known pilot
        hEstGrid[k][l] = Complex.div(rx, tx);
      }
    }
  }

  // Interpolate channel response for all subcarriers & symbols
  // A simple 2D interpolation:
  // Step A: Interpolate in frequency direction (subcarriers) for pilot symbols
  for (const l of GRID_CONFIG.pilots.symbols) {
    let lastPilotSubc = -1;
    let lastPilotH = null;

    // We interpolate linearly between pilot subcarriers
    for (let k = 0; k < fftSize; k++) {
      if (cellTypes[k][l] === "PILOT") {
        if (lastPilotSubc !== -1) {
          // Interpolate between lastPilotSubc and k
          const h1 = lastPilotH;
          const h2 = hEstGrid[k][l];
          const span = k - lastPilotSubc;
          for (let interpK = lastPilotSubc + 1; interpK < k; interpK++) {
            const t = (interpK - lastPilotSubc) / span;
            hEstGrid[interpK][l] = Complex.add(
              Complex.mulReal(h1, 1 - t),
              Complex.mulReal(h2, t)
            );
          }
        }
        lastPilotSubc = k;
        lastPilotH = hEstGrid[k][l];
      }
    }

    // Extrapolate for subcarriers before the first pilot and after the last pilot
    let firstPilotSubc = -1;
    for (let k = 0; k < fftSize; k++) {
      if (cellTypes[k][l] === "PILOT") {
        firstPilotSubc = k;
        break;
      }
    }
    if (firstPilotSubc !== -1) {
      const firstH = hEstGrid[firstPilotSubc][l];
      for (let k = 0; k < firstPilotSubc; k++) {
        hEstGrid[k][l] = { ...firstH };
      }
    }

    let finalPilotSubc = -1;
    for (let k = fftSize - 1; k >= 0; k--) {
      if (cellTypes[k][l] === "PILOT") {
        finalPilotSubc = k;
        break;
      }
    }
    if (finalPilotSubc !== -1) {
      const lastH = hEstGrid[finalPilotSubc][l];
      for (let k = finalPilotSubc + 1; k < fftSize; k++) {
        hEstGrid[k][l] = { ...lastH };
      }
    }
  }

  // Step B: Interpolate in time direction (symbols) for all subcarriers
  for (let k = 0; k < fftSize; k++) {
    // For each subcarrier, interpolate across symbols l
    // Pilot symbols are at GRID_CONFIG.pilots.symbols: [2, 7, 11]
    const pilotSymbols = GRID_CONFIG.pilots.symbols;
    
    // Extrapolate symbols 0 and 1 using symbol 2 estimate
    const hSymbol2 = hEstGrid[k][pilotSymbols[0]] || Complex.create(1, 0);
    for (let l = 0; l < pilotSymbols[0]; l++) {
      hEstGrid[k][l] = { ...hSymbol2 };
    }

    // Interpolate symbol 3 to 6 between symbol 2 and symbol 7
    const hSymbol7 = hEstGrid[k][pilotSymbols[1]] || Complex.create(1, 0);
    const span1 = pilotSymbols[1] - pilotSymbols[0];
    for (let l = pilotSymbols[0] + 1; l < pilotSymbols[1]; l++) {
      const t = (l - pilotSymbols[0]) / span1;
      hEstGrid[k][l] = Complex.add(
        Complex.mulReal(hSymbol2, 1 - t),
        Complex.mulReal(hSymbol7, t)
      );
    }

    // Interpolate symbol 8 to 10 between symbol 7 and symbol 11
    const hSymbol11 = hEstGrid[k][pilotSymbols[2]] || Complex.create(1, 0);
    const span2 = pilotSymbols[2] - pilotSymbols[1];
    for (let l = pilotSymbols[1] + 1; l < pilotSymbols[2]; l++) {
      const t = (l - pilotSymbols[1]) / span2;
      hEstGrid[k][l] = Complex.add(
        Complex.mulReal(hSymbol7, 1 - t),
        Complex.mulReal(hSymbol11, t)
      );
    }

    // Extrapolate symbols 12 and 13 using symbol 11 estimate
    for (let l = pilotSymbols[2] + 1; l < numSymbols; l++) {
      hEstGrid[k][l] = { ...hSymbol11 };
    }
  }

  // 6. Perform Equalization
  const eqGrid = new Array(fftSize).fill(0).map(() => new Array(numSymbols).fill(null));
  for (let l = 0; l < numSymbols; l++) {
    for (let k = 0; k < fftSize; k++) {
      const rx = rxGrid[k][l];
      const hEst = hEstGrid[k][l];
      
      if (equalizationEnabled) {
        // Zero Forcing: X_eq = Y / H
        // With MMSE regularization: X_eq = Y * H* / (|H|^2 + eps)
        const eps = 0.05;
        const mag2 = Complex.mag2(hEst);
        const hConj = Complex.conj(hEst);
        const numerator = Complex.mul(rx, hConj);
        eqGrid[k][l] = Complex.mulReal(numerator, 1 / (mag2 + eps));
      } else {
        // No equalization: pass raw rx signal
        eqGrid[k][l] = { ...rx };
      }
    }
  }

  // 7. Demap Symbols & Calculate BER
  let rxBitString = "";
  const activeTxSymbols = [];
  const activeRxSymbols = [];
  const activeEqSymbols = [];

  for (let l = 0; l < numSymbols; l++) {
    for (let k = 0; k < fftSize; k++) {
      const type = cellTypes[k][l];
      if (type === "DATA" || type === "CONTROL") {
        activeTxSymbols.push(txGrid[k][l]);
        activeRxSymbols.push(rxGrid[k][l]);
        activeEqSymbols.push(eqGrid[k][l]);
      }
    }
  }

  // Demap the equalized active symbols
  rxBitString = demapSymbolsToBits(activeEqSymbols, modulation);

  // Truncate to match original transmitted bits if padded
  const finalRxBitString = rxBitString.substring(0, txBitString.length);

  // Calculate Bit Errors
  let bitErrors = 0;
  for (let i = 0; i < txBitString.length; i++) {
    if (txBitString[i] !== finalRxBitString[i]) {
      bitErrors++;
    }
  }
  const ber = txBitString.length > 0 ? bitErrors / txBitString.length : 0;

  // Throughput Calculation:
  // Speed of slot: 1 slot = 1 ms (LTE / 5G SCS=15kHz, 14 symbols).
  // SCS affects duration:
  // - 15 kHz (SCS): 1 slot = 1 ms.
  // - 30 kHz (SCS): 1 slot = 0.5 ms.
  // - 60 kHz (SCS): 1 slot = 0.25 ms.
  // Throughput = (Bits successfully transmitted) / (Slot duration)
  // Let's assume SCS = 15 kHz for standard Slot rate = 1000 slots per second.
  // Successful bits = Total bits * (1 - BER) [simplified block level success model or bit rate]
  const slotDurationSec = 0.001; // 1 ms
  const rawBitRateBps = txBitString.length / slotDurationSec;
  const effectiveBitRateBps = (txBitString.length - bitErrors) / slotDurationSec;

  return {
    txGrid,
    rxGrid,
    eqGrid,
    hEstGrid,
    cellTypes,
    txBitString,
    rxBitString: finalRxBitString,
    txTimeSignal,
    rxTimeSignal,
    bitErrors,
    totalBits: txBitString.length,
    ber,
    rawBitRateBps,
    effectiveBitRateBps,
    txSymbols: activeTxSymbols,
    rxSymbols: activeRxSymbols,
    eqSymbols: activeEqSymbols,
    GRID_CONFIG
  };
}

// Export for browser environment
window.OFDMSimulator = {
  Complex,
  fft,
  ifft,
  MODULATION_SCHEMES,
  CHANNEL_MODELS,
  GRID_CONFIG,
  getCellType,
  simulateSlot,
  mapBitsToSymbols,
  demapSymbolsToBits
};
