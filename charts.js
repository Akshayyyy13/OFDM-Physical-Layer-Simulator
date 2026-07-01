/**
 * 5G/LTE Physical Layer OFDM Simulator - Custom Canvas Charts
 * Renders high-fidelity visualizations of the Resource Grid, I/Q Constellation,
 * Time-Domain wave (with CP highlight), and overlapping frequency-domain subcarriers.
 */

// Draw 2D Resource Grid
function drawResourceGrid(canvas, cellTypes, hoveredCell, clickedCell) {
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  
  ctx.clearRect(0, 0, width, height);

  const numSymbols = 14;
  const numSubcarriers = 64;
  
  const paddingLeft = 30;
  const paddingBottom = 20;
  const paddingTop = 10;
  const paddingRight = 10;

  const gridWidth = width - paddingLeft - paddingRight;
  const gridHeight = height - paddingTop - paddingBottom;

  const cellW = gridWidth / numSymbols;
  const cellH = gridHeight / numSubcarriers;

  // Draw Grid Cells
  for (let k = 0; k < numSubcarriers; k++) {
    const y = paddingTop + (numSubcarriers - 1 - k) * cellH; // Subcarrier 0 at the bottom
    for (let l = 0; l < numSymbols; l++) {
      const x = paddingLeft + l * cellW;
      const type = cellTypes[k][l];
      
      // Set cell color based on type
      let color = 'rgba(31, 26, 58, 0.6)'; // default guard
      if (type === 'DATA') color = 'rgba(6, 182, 212, 0.7)'; // cyan
      else if (type === 'PILOT') color = 'rgba(16, 185, 129, 0.8)'; // green
      else if (type === 'CONTROL') color = 'rgba(245, 158, 11, 0.8)'; // orange
      else if (type === 'GUARD') color = 'rgba(239, 68, 68, 0.2)'; // faint red
      
      ctx.fillStyle = color;
      
      // Check if this cell is hovered or clicked
      let isSpecial = false;
      if (hoveredCell && hoveredCell.k === k && hoveredCell.l === l) {
        ctx.fillStyle = '#fff';
        isSpecial = true;
      } else if (clickedCell && clickedCell.k === k && clickedCell.l === l) {
        ctx.fillStyle = 'var(--accent-purple)';
        isSpecial = true;
      }

      ctx.fillRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);
      
      if (isSpecial) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, cellW, cellH);
      }
    }
  }

  // Draw Axis lines and Labels
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  // X axis
  ctx.moveTo(paddingLeft, height - paddingBottom);
  ctx.lineTo(width - paddingRight, height - paddingBottom);
  // Y axis
  ctx.moveTo(paddingLeft, paddingTop);
  ctx.lineTo(paddingLeft, height - paddingBottom);
  ctx.stroke();

  // Draw ticks and labels
  ctx.fillStyle = '#9ca3af';
  ctx.font = '8px monospace';
  ctx.textAlign = 'center';
  
  // X Ticks (Symbols)
  for (let l = 0; l < numSymbols; l += 2) {
    const x = paddingLeft + l * cellW + cellW/2;
    ctx.fillText(`L=${l}`, x, height - paddingBottom + 12);
  }

  // Y Ticks (Subcarriers)
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let k = 0; k < numSubcarriers; k += 10) {
    const y = paddingTop + (numSubcarriers - 1 - k) * cellH + cellH/2;
    ctx.fillText(`${k}`, paddingLeft - 6, y);
  }
}

// Draw Constellation Plot
function drawConstellation(canvas, txSymbols, rxSymbols, eqSymbols, isEqEnabled, modulation) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  const padding = 30;
  const plotW = w - 2 * padding;
  const plotH = h - 2 * padding;
  const cx = w / 2;
  const cy = h / 2;
  const scale = plotW / 2.5; // Constellation values are normalized to [-1, 1], scale them to fit

  // Draw grid background
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  
  // Gridlines
  const step = 0.5;
  ctx.font = '9px monospace';
  ctx.fillStyle = '#6b7280';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  
  for (let val = -1.5; val <= 1.5; val += step) {
    if (Math.abs(val) < 0.01) continue;
    
    // Vertical gridline
    const x = cx + val * scale;
    ctx.beginPath();
    ctx.moveTo(x, padding);
    ctx.lineTo(x, h - padding);
    ctx.stroke();
    ctx.fillText(val.toFixed(1), x, h - padding + 10);

    // Horizontal gridline
    const y = cy - val * scale;
    ctx.beginPath();
    ctx.moveTo(padding, y);
    ctx.lineTo(w - padding, y);
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillText(val.toFixed(1), padding - 8, y);
    ctx.textAlign = 'center';
  }

  // Draw central axes
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  // X axis (I)
  ctx.moveTo(padding, cy);
  ctx.lineTo(w - padding, cy);
  // Y axis (Q)
  ctx.moveTo(cx, padding);
  ctx.lineTo(cx, h - padding);
  ctx.stroke();

  // Axis Labels
  ctx.fillStyle = '#9ca3af';
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('In-Phase (I)', w - padding - 5, cy - 8);
  ctx.textAlign = 'left';
  ctx.fillText('Quadrature (Q)', cx + 8, padding + 12);

  // Draw decision boundaries based on modulation scheme
  ctx.strokeStyle = 'rgba(168, 85, 247, 0.2)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);

  const scheme = window.OFDMSimulator.MODULATION_SCHEMES[modulation];
  if (modulation === 'BPSK') {
    // vertical line at x = 0
    ctx.beginPath();
    ctx.moveTo(cx, padding);
    ctx.lineTo(cx, h - padding);
    ctx.stroke();
  } else if (modulation === 'QPSK') {
    // vertical and horizontal at 0
    ctx.beginPath();
    ctx.moveTo(cx, padding);
    ctx.lineTo(cx, h - padding);
    ctx.moveTo(padding, cy);
    ctx.lineTo(w - padding, cy);
    ctx.stroke();
  } else if (modulation === '16-QAM') {
    // Boundaries at x = -2/sqrt(10), 0, 2/sqrt(10)
    const bounds = [-2/Math.sqrt(10), 0, 2/Math.sqrt(10)];
    for (const b of bounds) {
      const x = cx + b * scale;
      ctx.beginPath(); ctx.moveTo(x, padding); ctx.lineTo(x, h - padding); ctx.stroke();
      const y = cy - b * scale;
      ctx.beginPath(); ctx.moveTo(padding, y); ctx.lineTo(w - padding, y); ctx.stroke();
    }
  } else if (modulation === '64-QAM') {
    const factor = Math.sqrt(42);
    const bounds = [-6/factor, -4/factor, -2/factor, 0, 2/factor, 4/factor, 6/factor];
    for (const b of bounds) {
      const x = cx + b * scale;
      ctx.beginPath(); ctx.moveTo(x, padding); ctx.lineTo(x, h - padding); ctx.stroke();
      const y = cy - b * scale;
      ctx.beginPath(); ctx.moveTo(padding, y); ctx.lineTo(w - padding, y); ctx.stroke();
    }
  }
  ctx.setLineDash([]); // Reset line dash

  // Draw unequalized (distorted) points in faint grey, only if EQ is enabled (to compare)
  if (isEqEnabled && rxSymbols && rxSymbols.length > 0) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    for (let i = 0; i < rxSymbols.length; i++) {
      const rx = rxSymbols[i];
      const px = cx + rx.r * scale;
      const py = cy - rx.i * scale;
      if (px >= padding && px <= w - padding && py >= padding && py <= h - padding) {
        ctx.beginPath();
        ctx.arc(px, py, 1.5, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
  }

  // Draw received equalized (or raw if EQ disabled) symbols
  const activeSymbols = isEqEnabled ? eqSymbols : rxSymbols;
  if (activeSymbols && activeSymbols.length > 0) {
    ctx.fillStyle = 'rgba(6, 182, 212, 0.65)'; // cyan
    for (let i = 0; i < activeSymbols.length; i++) {
      const sym = activeSymbols[i];
      const px = cx + sym.r * scale;
      const py = cy - sym.i * scale;
      if (px >= padding && px <= w - padding && py >= padding && py <= h - padding) {
        ctx.beginPath();
        ctx.arc(px, py, 2.5, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
  }

  // Draw clean reference constellation points as white circles with purple border
  if (scheme && scheme.constellation) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'var(--accent-purple)';
    ctx.lineWidth = 1.5;
    
    for (const item of scheme.constellation) {
      const normRef = window.OFDMSimulator.Complex.mulReal(item.symbol, 1 / scheme.scaling);
      const px = cx + normRef.r * scale;
      const py = cy - normRef.i * scale;
      
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    }
  }
}

// Draw Time Domain Waveform
function drawTimeDomain(canvas, timeSignal, cpSize, fftSize) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  const paddingLeft = 40;
  const paddingRight = 20;
  const paddingTop = 20;
  const paddingBottom = 30;

  const plotW = w - paddingLeft - paddingRight;
  const plotH = h - paddingTop - paddingBottom;
  const cy = paddingTop + plotH / 2;

  const totalSamples = cpSize + fftSize;

  // Draw cyclic prefix background highlight
  const cpWidth = (cpSize / totalSamples) * plotW;
  ctx.fillStyle = 'rgba(168, 85, 247, 0.15)'; // purple shade
  ctx.fillRect(paddingLeft, paddingTop, cpWidth, plotH);
  
  // Draw CP border line
  ctx.strokeStyle = 'rgba(168, 85, 247, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(paddingLeft + cpWidth, paddingTop);
  ctx.lineTo(paddingLeft + cpWidth, h - paddingBottom);
  ctx.stroke();

  // Label "Cyclic Prefix"
  ctx.fillStyle = 'var(--accent-purple)';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CYCLIC PREFIX (CP)', paddingLeft + cpWidth/2, paddingTop - 6);
  
  // Label "OFDM Symbol Body"
  ctx.fillStyle = 'var(--accent-cyan)';
  ctx.fillText('OFDM SYMBOL BODY', paddingLeft + cpWidth + (plotW - cpWidth)/2, paddingTop - 6);

  // Draw zero level line
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(paddingLeft, cy);
  ctx.lineTo(w - paddingRight, cy);
  ctx.stroke();

  // Find max amplitude for scaling
  let maxAmp = 0.01;
  for (let i = 0; i < totalSamples; i++) {
    if (timeSignal[i]) {
      const amp = Math.abs(timeSignal[i].r);
      if (amp > maxAmp) maxAmp = amp;
    }
  }

  // Draw Real part wave
  ctx.strokeStyle = 'url(#waveGradient)';
  // Create gradient for lines
  const grad = ctx.createLinearGradient(paddingLeft, 0, w - paddingRight, 0);
  grad.addColorStop(0, 'var(--accent-purple)');
  grad.addColorStop(cpSize/totalSamples, 'var(--accent-purple)');
  grad.addColorStop(cpSize/totalSamples + 0.05, 'var(--accent-cyan)');
  grad.addColorStop(1, 'var(--accent-cyan)');
  
  ctx.strokeStyle = grad;
  ctx.lineWidth = 2;
  ctx.beginPath();

  const stepX = plotW / (totalSamples - 1);
  for (let i = 0; i < totalSamples; i++) {
    const val = timeSignal[i] ? timeSignal[i].r : 0;
    const px = paddingLeft + i * stepX;
    const py = cy - (val / maxAmp) * (plotH / 2.2);
    
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.stroke();

  // Draw sample points as small dots
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  for (let i = 0; i < totalSamples; i += 2) {
    const val = timeSignal[i] ? timeSignal[i].r : 0;
    const px = paddingLeft + i * stepX;
    const py = cy - (val / maxAmp) * (plotH / 2.2);
    ctx.beginPath();
    ctx.arc(px, py, 2, 0, 2 * Math.PI);
    ctx.fill();
  }

  // X axis ticks
  ctx.fillStyle = '#9ca3af';
  ctx.font = '8px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('t = 0', paddingLeft, h - paddingBottom + 12);
  ctx.fillText(`t = ${cpSize}`, paddingLeft + cpWidth, h - paddingBottom + 12);
  ctx.fillText(`t = ${totalSamples} samples`, w - paddingRight, h - paddingBottom + 12);
}

// Draw Frequency Domain Subcarrier Spectrum
// Emulates the classic overlapping orthogonal sinc waves for active subcarriers
function drawFrequencyDomain(canvas, activeSubcarriers, fftSize) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  const paddingLeft = 30;
  const paddingRight = 20;
  const paddingTop = 20;
  const paddingBottom = 30;

  const plotW = w - paddingLeft - paddingRight;
  const plotH = h - paddingTop - paddingBottom;
  const baselineY = h - paddingBottom;

  // We will display a zoomed window of a few subcarriers around DC to see the sinc crossings clearly
  // Let's zoom from subcarrier index -6 to +6 (around DC null subcarrier 0)
  // Subcarrier indices in FFT: 0 (DC null), 1, 2, 3... (pos), and 58, 59, 60, 61, 62, 63 (neg frequency wraps)
  const displaySubcarriers = [
    { index: 61, label: '-3', color: '#ec4899', active: true },
    { index: 62, label: '-2', color: '#3b82f6', active: true },
    { index: 63, label: '-1', color: '#10b981', active: true },
    { index: 0,  label: 'DC', color: 'rgba(239, 68, 68, 0.4)', active: false }, // DC Guard
    { index: 1,  label: '+1', color: '#f59e0b', active: true },
    { index: 2,  label: '+2', color: '#a855f7', active: true },
    { index: 3,  label: '+3', color: '#06b6d4', active: true }
  ];

  // Draw baseline
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(paddingLeft, baselineY);
  ctx.lineTo(w - paddingRight, baselineY);
  ctx.stroke();

  // Function to compute Sinc(x) = sin(pi * x) / (pi * x)
  function sinc(x) {
    if (Math.abs(x) < 0.0001) return 1.0;
    const pix = Math.PI * x;
    return Math.sin(pix) / pix;
  }

  // Draw overlapping sinc waves
  const numPlotPoints = 300;
  const stepX = plotW / numPlotPoints;
  
  // Center of the display is DC subcarrier
  const numDisp = displaySubcarriers.length;
  
  // Draw individual subcarriers
  displaySubcarriers.forEach((subc, dIdx) => {
    ctx.strokeStyle = subc.color;
    ctx.lineWidth = subc.index === 0 ? 1.5 : 2;
    if (subc.index === 0) {
      ctx.setLineDash([2, 3]);
    } else {
      ctx.setLineDash([]);
    }
    
    ctx.beginPath();
    
    // For each pixel in x-axis, compute frequency mapping
    for (let pt = 0; pt <= numPlotPoints; pt++) {
      const px = paddingLeft + pt * stepX;
      // Map pixel to normalized frequency: range [-3.5, 3.5]
      const freq = -3.5 + (pt / numPlotPoints) * 7.0;
      // Distance from this subcarrier's center frequency
      // Centers are at: -3, -2, -1, 0, 1, 2, 3
      const centerFreq = dIdx - 3;
      const xVal = freq - centerFreq;
      
      const val = sinc(xVal);
      const amp = Math.abs(val); // show magnitude spectrum
      const py = baselineY - amp * (plotH * 0.75);

      if (pt === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Draw Tick labels under peak centers
    const peakX = paddingLeft + (dIdx / (numDisp - 1)) * plotW;
    ctx.fillStyle = subc.color;
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'center';
    
    // Tick mark
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.moveTo(peakX, baselineY);
    ctx.lineTo(peakX, baselineY + 4);
    ctx.stroke();

    ctx.fillText(subc.label, peakX, baselineY + 12);
  });
  ctx.setLineDash([]); // Reset line dash

  // Draw Composite Power Spectrum (envelope showing sum-of-squares of overlapping sincs)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let pt = 0; pt <= numPlotPoints; pt++) {
    const px = paddingLeft + pt * stepX;
    const freq = -3.5 + (pt / numPlotPoints) * 7.0;
    
    let sumSq = 0;
    displaySubcarriers.forEach((subc, dIdx) => {
      // Guard subcarrier (DC) has 0 power
      if (subc.active) {
        const centerFreq = dIdx - 3;
        const val = sinc(freq - centerFreq);
        sumSq += val * val;
      }
    });

    const envelopeVal = Math.sqrt(sumSq);
    const py = baselineY - envelopeVal * (plotH * 0.75);

    if (pt === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Label Title for Spectrum
  ctx.fillStyle = '#9ca3af';
  ctx.font = '8px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('Frequency →', w - paddingRight, baselineY + 22);
}

// Export functions to window
window.OFDMCharts = {
  drawResourceGrid,
  drawConstellation,
  drawTimeDomain,
  drawFrequencyDomain
};
