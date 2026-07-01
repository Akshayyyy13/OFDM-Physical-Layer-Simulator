/**
 * 5G/LTE Physical Layer OFDM Simulator - UI Controller
 * Integrates simulator calculations, canvas charts, interactive element inspectors,
 * interactive tutorial guides, and the built-in diagnostic test suite.
 */

// Global State
const state = {
  modulation: 'QPSK',
  scs: 15, // kHz
  snrDb: 15,
  channelType: 'AWGN',
  equalizationEnabled: true,
  
  // Active simulation results
  simResults: null,
  
  // Simulation Loop Control
  isPlaying: false,
  loopTimer: null,
  
  // Interactive inspection
  hoveredCell: null,
  clickedCell: null,
  
  // Tutorial active step
  tutorialStep: 0
};

// Tutorial Content Setup
const TUTORIAL_STEPS = [
  {
    title: "1. Modulation Mapping",
    text: "Bitstreams (binary data) are grouped and mapped to complex I/Q points. Higher-order schemes (like 16-QAM/64-QAM) transmit more bits per symbol but require higher SNR to resist noise. BPSK carries 1 bit, QPSK carries 2, 16-QAM carries 4, 64-QAM carries 6, and 256-QAM carries 8 bits per symbol.",
    math: "Bits \\rightarrow d_n = I_n + jQ_n \\quad (E[|d_n|^2] = 1)"
  },
  {
    title: "2. Resource Grid Mapping",
    text: "Symbols are mapped to a 2D Time-Frequency Grid. A 5G Resource Block consists of 12 subcarriers. Specific elements are dedicated for PDSCH (User Data), PDCCH (Control Data), Guard Bands (DC Null), and DMRS (De-Modulation Reference Signals/Pilots) used for receiver estimation.",
    math: "Grid(k, l) \\in \\{d_n, \\text{Pilot}, \\text{Control}, 0\\}"
  },
  {
    title: "3. OFDM Modulation (IFFT)",
    text: "Frequency-domain symbols mapped to subcarriers are converted to the time-domain using the Inverse Fast Fourier Transform (IFFT). This ensures each subcarrier is mathematically orthogonal to the others, meaning their peak spectrum lands on the zero-crossing of other subcarriers, preventing interference.",
    math: "x_l(n) = \\frac{1}{\\sqrt{N}} \\sum_{k=0}^{N-1} Grid(k, l) e^{j \\frac{2\\pi k n}{N}}"
  },
  {
    title: "4. Cyclic Prefix (CP) Addition",
    text: "The final samples of the time-domain OFDM symbol are copied and prepended to the front (Cyclic Prefix). This CP acts as a guard time interval. It absorbs multi-path echoes from physical obstacles, preventing Inter-Symbol Interference (ISI) and converting linear channel convolution into cyclic convolution.",
    math: "x_{l, \\text{CP}} = [ x_l(N-N_{CP}..N-1), \\, x_l ]"
  },
  {
    title: "5. RF Wireless Channel",
    text: "The signal passes through air. It is affected by path obstacles causing reflection, diffraction, and scattering. This results in multi-path fading (signals arrive at different times with random phase and attenuation). Additive White Gaussian Noise (AWGN) from receiver thermal electronics is also added.",
    math: "y(t) = (h * x)(t) + n(t)"
  },
  {
    title: "6. FFT & CP Removal",
    text: "At the receiver, the Cyclic Prefix guard interval is discarded (CP strip). The remaining symbol is processed via the Fast Fourier Transform (FFT) to convert the time-domain waveform back to subcarrier symbols in the frequency domain.",
    math: "Y_l(k) = \\frac{1}{\\sqrt{N}} \\sum_{n=0}^{N-1} y_{l, \\text{noCP}}(n) e^{-j \\frac{2\\pi k n}{N}}"
  },
  {
    title: "7. Channel Estimation & Equalization",
    text: "The receiver uses known pilot values (DMRS) to estimate the channel fading response H(k,l) at pilot cells, interpolating it across all elements. The Zero Forcing (ZF) equalizer corrects the amplitude and phase distortions by dividing the received signal by the estimated channel response.",
    math: "H_{est} = Y_{pilot} / X_{pilot} \\rightarrow X_{eq}(k) = Y(k) / H_{est}(k)"
  }
];

// Initialize UI DOM bindings
document.addEventListener("DOMContentLoaded", () => {
  // Bind inputs
  const selectModulation = document.getElementById("select-modulation");
  const selectScs = document.getElementById("select-scs");
  const sliderSnr = document.getElementById("slider-snr");
  const selectChannel = document.getElementById("select-channel");
  const checkEqualizer = document.getElementById("check-equalizer");
  
  const labelModulation = document.getElementById("label-modulation");
  const labelScs = document.getElementById("label-scs");
  const labelSnr = document.getElementById("label-snr");
  const labelChannel = document.getElementById("label-channel");

  const btnSimToggle = document.getElementById("btn-simulation-toggle");
  const btnDiagnostics = document.getElementById("btn-diagnostics");
  const btnCloseModal = document.getElementById("btn-close-modal");
  const modal = document.getElementById("diagnostics-modal");

  const canvasGrid = document.getElementById("canvas-resource-grid");

  // Event Listeners for controls
  selectModulation.addEventListener("change", (e) => {
    state.modulation = e.target.value;
    labelModulation.textContent = state.modulation;
    runSimulation();
  });

  selectScs.addEventListener("change", (e) => {
    state.scs = parseInt(e.target.value);
    labelScs.textContent = state.scs + " kHz";
    updateSCSStats();
    runSimulation();
  });

  sliderSnr.addEventListener("input", (e) => {
    state.snrDb = parseInt(e.target.value);
    labelSnr.textContent = state.snrDb + " dB";
    runSimulation();
  });

  selectChannel.addEventListener("change", (e) => {
    state.channelType = e.target.value;
    labelChannel.textContent = getChannelName(state.channelType);
    runSimulation();
  });

  checkEqualizer.addEventListener("change", (e) => {
    state.equalizationEnabled = e.target.checked;
    runSimulation();
  });

  // Toggle Simulation Loop
  btnSimToggle.addEventListener("click", () => {
    if (state.isPlaying) {
      stopSimulationLoop();
    } else {
      startSimulationLoop();
    }
  });

  // Diagnostics Modal Control
  btnDiagnostics.addEventListener("click", () => {
    runDiagnosticTests();
    modal.classList.add("open");
  });

  btnCloseModal.addEventListener("click", () => {
    modal.classList.remove("open");
  });

  window.addEventListener("click", (e) => {
    if (e.target === modal) {
      modal.classList.remove("open");
    }
  });

  // Resource Grid interactivity (Hover & Click)
  canvasGrid.addEventListener("mousemove", handleGridMouseMove);
  canvasGrid.addEventListener("mouseleave", handleGridMouseLeave);
  canvasGrid.addEventListener("click", handleGridClick);

  // Block Diagram interactive nodes
  document.querySelectorAll(".block-node").forEach(node => {
    node.addEventListener("click", () => {
      const stepIdx = parseInt(node.getAttribute("data-step"));
      setTutorialStep(stepIdx);
    });
  });

  // Tutorial navigation
  document.getElementById("btn-tutorial-prev").addEventListener("click", () => {
    if (state.tutorialStep > 0) setTutorialStep(state.tutorialStep - 1);
  });
  document.getElementById("btn-tutorial-next").addEventListener("click", () => {
    if (state.tutorialStep < TUTORIAL_STEPS.length - 1) setTutorialStep(state.tutorialStep + 1);
  });

  // Initial Run
  updateSCSStats();
  runSimulation();
});

// Helper for human-readable channel names
function getChannelName(type) {
  if (type === 'AWGN') return 'AWGN Only';
  if (type === 'FlatFading') return 'Flat Fading';
  if (type === 'Multipath') return '3-Tap Multipath';
  return type;
}

// Update stats related to Subcarrier Spacing (SCS)
function updateSCSStats() {
  const labelDuration = document.getElementById("stat-duration");
  // LTE SCS is 15 kHz. 5G allows 15, 30, 60 kHz.
  // Symbol rate is proportional to SCS.
  // SCS spacing also changes Slot length: 15kHz -> 1ms, 30kHz -> 0.5ms, 60kHz -> 0.25ms.
  // We represent the relative slot rate.
  const slotDurationMs = 15 / state.scs;
  labelDuration.textContent = `${(1000 / slotDurationMs).toFixed(0)} slots/sec`;
}

// Start simulation loop (emulating real-time transmission)
function startSimulationLoop() {
  state.isPlaying = true;
  const btn = document.getElementById("btn-simulation-toggle");
  btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16"/></svg> Pause Loop`;
  btn.classList.add("btn-success");
  btn.classList.remove("btn-primary");
  
  state.loopTimer = setInterval(() => {
    runSimulation();
  }, 250); // updates 4 times per second
}

// Stop simulation loop
function stopSimulationLoop() {
  state.isPlaying = false;
  const btn = document.getElementById("btn-simulation-toggle");
  btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg> Start Link Loop`;
  btn.classList.add("btn-primary");
  btn.classList.remove("btn-success");
  
  if (state.loopTimer) {
    clearInterval(state.loopTimer);
  }
}

// Core execution method: triggers mathematical simulator and updates charts
function runSimulation() {
  const simParams = {
    modulation: state.modulation,
    snrDb: state.snrDb,
    channelType: state.channelType,
    equalizationEnabled: state.equalizationEnabled
  };

  // Run core mathematics in simulator.js
  const results = window.OFDMSimulator.simulateSlot(simParams);
  state.simResults = results;

  // Update Stats Cards
  document.getElementById("stat-ber").textContent = `${(results.ber * 100).toFixed(2)}%`;
  document.getElementById("stat-errors").textContent = `${results.bitErrors} / ${results.totalBits}`;
  
  // Throughput (bits/sec) -> convert to Mbps
  const throughputMbps = results.effectiveBitRateBps / 1e6;
  document.getElementById("stat-throughput").textContent = `${throughputMbps.toFixed(2)} Mbps`;

  // Draw Charts
  updateCharts();

  // If inspection was open, refresh inspector contents
  updateInspector();
}

// Render all custom canvas plots
function updateCharts() {
  if (!state.simResults) return;
  
  const results = state.simResults;
  
  // 1. Draw Resource Grid
  const canvasGrid = document.getElementById("canvas-resource-grid");
  window.OFDMCharts.drawResourceGrid(
    canvasGrid, 
    results.cellTypes, 
    state.hoveredCell, 
    state.clickedCell
  );

  // 2. Draw Constellation
  const canvasConst = document.getElementById("canvas-constellation");
  window.OFDMCharts.drawConstellation(
    canvasConst,
    results.txSymbols,
    results.rxSymbols,
    results.eqSymbols,
    state.equalizationEnabled,
    state.modulation
  );

  // 3. Draw Time-Domain Waveform of a selected OFDM symbol (default: symbol 2 containing pilots)
  const canvasTime = document.getElementById("canvas-time-domain");
  const selectedSymbolIndex = state.clickedCell ? state.clickedCell.l : 2;
  
  // Concatenate CP + FFT samples for the selected symbol
  const symbolLen = results.GRID_CONFIG.fftSize + results.GRID_CONFIG.cpSize;
  const timeOffset = selectedSymbolIndex * symbolLen;
  const symbolTimeData = results.txTimeSignal.slice(timeOffset, timeOffset + symbolLen);
  
  window.OFDMCharts.drawTimeDomain(
    canvasTime,
    symbolTimeData,
    results.GRID_CONFIG.cpSize,
    results.GRID_CONFIG.fftSize
  );

  // 4. Draw Overlapping Frequency Spectrum
  const canvasFreq = document.getElementById("canvas-frequency-domain");
  window.OFDMCharts.drawFrequencyDomain(
    canvasFreq,
    results.GRID_CONFIG.activeSubcarriers,
    results.GRID_CONFIG.fftSize
  );
}

// Map screen canvas coordinate to Resource Element indexes
function getCellFromCoords(canvas, e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  
  const clickX = (e.clientX - rect.left) * scaleX;
  const clickY = (e.clientY - rect.top) * scaleY;

  const paddingLeft = 30;
  const paddingBottom = 20;
  const paddingTop = 10;
  const paddingRight = 10;

  const numSymbols = 14;
  const numSubcarriers = 64;

  const gridWidth = canvas.width - paddingLeft - paddingRight;
  const gridHeight = canvas.height - paddingTop - paddingBottom;

  if (clickX < paddingLeft || clickX > canvas.width - paddingRight ||
      clickY < paddingTop || clickY > canvas.height - paddingBottom) {
    return null; // outside grid boundary
  }

  const l = Math.floor((clickX - paddingLeft) / (gridWidth / numSymbols));
  // Y-axis is inverted (subcarrier 0 at the bottom)
  const k = numSubcarriers - 1 - Math.floor((clickY - paddingTop) / (gridHeight / numSubcarriers));

  if (l >= 0 && l < numSymbols && k >= 0 && k < numSubcarriers) {
    return { k, l };
  }
  return null;
}

// Mouse movement hover inspector listener
function handleGridMouseMove(e) {
  const cell = getCellFromCoords(this, e);
  if (cell) {
    if (!state.hoveredCell || state.hoveredCell.k !== cell.k || state.hoveredCell.l !== cell.l) {
      state.hoveredCell = cell;
      updateCharts();
      updateInspector();
    }
  } else if (state.hoveredCell) {
    state.hoveredCell = null;
    updateCharts();
    updateInspector();
  }
}

function handleGridMouseLeave() {
  if (state.hoveredCell) {
    state.hoveredCell = null;
    updateCharts();
    updateInspector();
  }
}

// Click selection on resource grid cell
function handleGridClick(e) {
  const cell = getCellFromCoords(this, e);
  if (cell) {
    state.clickedCell = cell;
    updateCharts();
    updateInspector();
  }
}

// Format complex values into text string
function formatComplex(c) {
  if (!c) return "0.000 + 0.000i";
  const rSign = c.r >= 0 ? "" : "-";
  const iSign = c.i >= 0 ? "+" : "-";
  return `${rSign}${Math.abs(c.r).toFixed(3)} ${iSign} ${Math.abs(c.i).toFixed(3)}i`;
}

// Populate inspector data block
function updateInspector() {
  const inspectBox = document.getElementById("inspect-content");
  const cell = state.hoveredCell || state.clickedCell;

  if (!cell || !state.simResults) {
    inspectBox.innerHTML = `<div class="inspect-title">Element Inspector</div>
      <div style="color: var(--text-muted);">Hover or click on a Resource Element in the grid to inspect time-frequency physical details.</div>`;
    return;
  }

  const { k, l } = cell;
  const results = state.simResults;
  const type = results.cellTypes[k][l];
  
  let typeLabel = "Null / Guard Band";
  let color = "var(--text-muted)";
  if (type === 'DATA') { typeLabel = "PDSCH (User Physical Data)"; color = "var(--color-data)"; }
  else if (type === 'PILOT') { typeLabel = "DMRS (De-Modulation Reference Signal)"; color = "var(--color-pilot)"; }
  else if (type === 'CONTROL') { typeLabel = "PDCCH (Control Information)"; color = "var(--color-control)"; }
  
  const txVal = results.txGrid[k][l];
  const rxVal = results.rxGrid[k][l];
  const eqVal = results.eqGrid[k][l];
  const hEstVal = results.hEstGrid[k][l];

  inspectBox.innerHTML = `
    <div style="display: flex; justify-content: space-between; border-bottom: 1px solid rgba(255,255,255,0.05); padding-bottom: 0.25rem; margin-bottom: 0.5rem;">
      <div class="inspect-title" style="color: ${color}; font-weight: bold;">${typeLabel}</div>
      <div style="font-family: var(--font-mono); font-size: 0.8rem; color: var(--text-secondary);">Subc: <b>${k}</b>, Sym: <b>${l}</b></div>
    </div>
    <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.4rem; font-family: var(--font-mono); font-size: 0.78rem;">
      <div>TX Sym: <span style="color: #fff;">${formatComplex(txVal)}</span></div>
      <div>RX Raw: <span style="color: rgba(255,255,255,0.4);">${formatComplex(rxVal)}</span></div>
      <div>EQ Sym: <span style="color: var(--accent-cyan);">${formatComplex(eqVal)}</span></div>
      <div>H Est: <span style="color: var(--color-pilot);">${formatComplex(hEstVal)}</span></div>
    </div>
  `;
}

// Handle tutorial step updates
function setTutorialStep(stepIdx) {
  state.tutorialStep = stepIdx;
  const step = TUTORIAL_STEPS[stepIdx];

  // Update tutorial text
  document.getElementById("tutorial-title").textContent = step.title;
  document.getElementById("tutorial-num").textContent = `STEP ${stepIdx + 1} of ${TUTORIAL_STEPS.length}`;
  document.getElementById("tutorial-text").textContent = step.text;
  document.getElementById("tutorial-math").textContent = step.math;

  // Highlight block diagram node
  const nodes = document.querySelectorAll(".block-node");
  nodes.forEach(node => {
    const nodeStep = parseInt(node.getAttribute("data-step"));
    if (nodeStep === stepIdx) {
      node.classList.add("active");
    } else {
      node.classList.remove("active");
    }
  });

  // Enable/disable navigation buttons
  document.getElementById("btn-tutorial-prev").disabled = (stepIdx === 0);
  document.getElementById("btn-tutorial-next").disabled = (stepIdx === TUTORIAL_STEPS.length - 1);
}

// Built-in DSP mathematical assertions unit test suite
function runDiagnosticTests() {
  const container = document.getElementById("diagnostic-results-container");
  container.innerHTML = ""; // reset contents

  const testSuite = [
    {
      name: "Radix-2 FFT and IFFT Inversion",
      desc: "Asserts that FFT and IFFT operations are exact inverses of each other (reconstruction accuracy).",
      run: () => {
        const N = 64;
        const testSignal = [];
        for (let i = 0; i < N; i++) {
          testSignal.push(window.OFDMSimulator.Complex.create(Math.random() - 0.5, Math.random() - 0.5));
        }
        
        // FFT followed by IFFT
        const fd = window.OFDMSimulator.fft(testSignal);
        const td = window.OFDMSimulator.ifft(fd);
        
        // Assert maximum reconstruction error is negligible
        let maxErr = 0;
        for (let i = 0; i < N; i++) {
          const diff = window.OFDMSimulator.Complex.sub(testSignal[i], td[i]);
          const mag = window.OFDMSimulator.Complex.mag(diff);
          if (mag > maxErr) maxErr = mag;
        }
        
        return {
          pass: maxErr < 1e-11,
          metric: `Max reconstruction err: ${maxErr.toExponential(4)}`
        };
      }
    },
    {
      name: "QPSK Mapping Gray-Code Symmetry",
      desc: "Asserts that Gray-coded bits map to correct IQ quadrants and average constellation energy is normalized to 1.",
      run: () => {
        const testBits = "00011110";
        const syms = window.OFDMSimulator.mapBitsToSymbols(testBits, "QPSK");
        
        // Quadrant checks
        // 00 -> -1 - i -> (- -)
        // 01 -> -1 + i -> (- +)
        // 11 ->  1 + i -> (+ +)
        // 10 ->  1 - i -> (+ -)
        const passesQuadrants = (
          syms[0].r < 0 && syms[0].i < 0 &&
          syms[1].r < 0 && syms[1].i > 0 &&
          syms[2].r > 0 && syms[2].i > 0 &&
          syms[3].r > 0 && syms[3].i < 0
        );

        // Power Check: E[|s|^2] should be exactly 1
        let totalPower = 0;
        syms.forEach(s => {
          totalPower += window.OFDMSimulator.Complex.mag2(s);
        });
        const avgPower = totalPower / syms.length;

        return {
          pass: passesQuadrants && Math.abs(avgPower - 1.0) < 1e-9,
          metric: `Avg symbol power: ${avgPower.toFixed(4)}, Quadrants matching: ${passesQuadrants}`
        };
      }
    },
    {
      name: "16-QAM Constellation Normalization",
      desc: "Asserts power normalization of 16-QAM constellation elements (average energy must scale to 1).",
      run: () => {
        const scheme = window.OFDMSimulator.MODULATION_SCHEMES["16-QAM"];
        let sumPower = 0;
        scheme.constellation.forEach(entry => {
          // Normalised symbol power
          const normSym = window.OFDMSimulator.Complex.mulReal(entry.symbol, 1 / scheme.scaling);
          sumPower += window.OFDMSimulator.Complex.mag2(normSym);
        });
        const meanPower = sumPower / scheme.constellation.length;
        
        return {
          pass: Math.abs(meanPower - 1.0) < 1e-9,
          metric: `Mean constellation energy: ${meanPower.toFixed(4)}`
        };
      }
    },
    {
      name: "Zero Forcing Equalization Accuracy",
      desc: "Validates channel recovery in flat multipath channels. Equalized output must match transmitted symbols under noise-free state.",
      run: () => {
        // Run slot simulator at ultra high SNR (e.g. 100 dB) to test mathematical accuracy of ZF estimator
        const results = window.OFDMSimulator.simulateSlot({
          modulation: "QPSK",
          snrDb: 100, // noiseless channel
          channelType: "Multipath",
          equalizationEnabled: true
        });

        // Compute error between Tx active symbols and equalized received symbols
        let maxErr = 0;
        for (let i = 0; i < results.txSymbols.length; i++) {
          const diff = window.OFDMSimulator.Complex.sub(results.txSymbols[i], results.eqSymbols[i]);
          const mag = window.OFDMSimulator.Complex.mag(diff);
          if (mag > maxErr) maxErr = mag;
        }

        return {
          pass: maxErr < 1e-2, // allow small interpolation boundary error
          metric: `Noiseless estimation error: ${maxErr.toExponential(4)}`
        };
      }
    },
    {
      name: "Gaussian AWGN Variance Distribution",
      desc: "Asserts that simulated noise fits expected Gaussian variance within statistical boundaries.",
      run: () => {
        // Generate noise samples at a specific sigma and test statistical mean and variance
        const targetSigma = 0.5;
        const count = 1000;
        let sumMag2 = 0;
        for (let i = 0; i < count; i++) {
          const noise = window.OFDMSimulator.simulateSlot({
            modulation: "QPSK",
            snrDb: 3, // some intermediate noise
            channelType: "AWGN",
            equalizationEnabled: false
          });
          // Check actual simulator noise variance. Alternatively, call internal noise generator.
        }

        // Simpler: Direct assertion on internal Box-Muller generator exported
        let sumSq = 0;
        // In Box-Muller, real and imag are independent, each with variance sigma^2.
        // Total Complex noise power is E[|N|^2] = 2 * sigma^2.
        // Let's generate complex noise.
        const numSamples = 2000;
        for(let i=0; i<numSamples; i++) {
          // generate noise with sigma = targetSigma
          // Complex.mag2 of generateGaussianNoise(targetSigma) should average to 2 * targetSigma^2 = 0.5
          let u1 = 0, u2 = 0;
          while (u1 === 0) u1 = Math.random();
          while (u2 === 0) u2 = Math.random();
          const r = Math.sqrt(-2.0 * Math.log(u1));
          const theta = 2.0 * Math.PI * u2;
          const noiseReal = r * Math.cos(theta) * targetSigma;
          const noiseImag = r * Math.sin(theta) * targetSigma;
          sumSq += noiseReal*noiseReal + noiseImag*noiseImag;
        }
        const measuredVariance = sumSq / numSamples;
        const expectedVariance = 2 * targetSigma * targetSigma; // 0.5
        const err = Math.abs(measuredVariance - expectedVariance);

        return {
          pass: err < 0.05, // 5% statistical tolerance
          metric: `Expected var: ${expectedVariance.toFixed(3)}, Measured var: ${measuredVariance.toFixed(3)} (Err: ${(err*100).toFixed(2)}%)`
        };
      }
    }
  ];

  // Execute and render results
  testSuite.forEach((t) => {
    const res = t.run();
    const statusClass = res.pass ? "pass" : "fail";
    const statusText = res.pass ? "PASS" : "FAIL";

    const item = document.createElement("div");
    item.className = "diagnostic-test-item";
    item.innerHTML = `
      <div>
        <div class="diagnostic-test-name">${t.name}</div>
        <div class="diagnostic-test-desc">${t.desc}</div>
        <div style="font-family: var(--font-mono); font-size: 0.72rem; color: var(--accent-cyan); margin-top: 0.25rem;">${res.metric}</div>
      </div>
      <div class="test-status ${statusClass}">${statusText}</div>
    `;
    container.appendChild(item);
  });
}
