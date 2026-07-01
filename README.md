# 5G/LTE OFDM Physical Layer Interactive Simulator

An interactive, zero-dependency web-based DSP (Digital Signal Processing) simulator illustrating the physical layer signal chain of modern LTE and 5G New Radio (NR) cellular communication systems. 

This simulator demonstrates how binary streams are converted into electromagnetic waves, sent through fading channels with noise, and reconstructed at the receiver using pilot-aided channel estimation and equalization.

---

## 🚀 Key Features

* **Interactive 2D Resource Grid**: Renders the 5G slot structure ($64\text{ subcarriers} \times 14\text{ OFDM symbols}$) containing Physical Downlink Shared Channel data (PDSCH), Physical Downlink Control Channel control symbols (PDCCH), Demodulation Reference Signals pilots (DMRS), and DC/guard bands. Hover or click to inspect cell details.
* **Constellation Diagram**: Displays transmitter mapping points and receiver outputs side-by-side. Supports **BPSK**, **QPSK**, **16-QAM**, **64-QAM**, and **256-QAM** modulation with Gray coding.
* **Time-Domain Waveform Visualizer**: Plots the real voltage signal of individual OFDM symbols, highlighting the prepended **Cyclic Prefix (CP)** guard time interval.
* **Frequency Spectrum**: Plots overlapping subcarrier sinc shapes to visually demonstrate **Orthogonality** (peaks aligning with zero-crossings of all other subcarriers).
* **RF Wireless Channel Models**: Simulates flat fading, 3-tap frequency-selective multipath propagation delay profiles, and Additive White Gaussian Noise (AWGN) based on real-time SNR adjustments.
* **Equalizer**: Features a Zero-Forcing (ZF) pilot-aided equalizer that estimates channel degradation from DMRS reference pilots and reconstructs distorted signals.
* **DSP Diagnostic Suite**: Integrated mathematical unit-test engine verifying FFT correctness, modulation symmetries, scaling normalizations, noise variances, and equalization bounds.

---

## 📂 Project Structure

```
portfolio/
├── index.html       # Single Page Application structure & layout
├── styles.css       # Premium glassmorphic stylesheet with dark-theme tokens
├── simulator.js     # Core DSP logic (FFT/IFFT, constellations, channel, equalizers)
├── charts.js        # High-performance HTML5 Canvas renderers for signals & plots
├── ui.js            # UI controller, event handlers, and unit-test assertions
└── README.md        # Project documentation
```

---

## 🛠️ How to Run

1. Open the project folder.
2. Double-click **`index.html`** to open it directly in Chrome, Edge, Safari, or Firefox (no local web server or installation required).
3. Click **Start Link Loop** to begin live packet streaming simulation.
4. Click **Run DSP Diagnostics** to run the math unit-test assertions.

---

## 📚 Mathematical Framework

### 1. OFDM Modulation (IFFT)
Individual complex symbols mapped onto parallel subcarriers are transformed into a serial time-domain signal using the Inverse Fast Fourier Transform:
$$x(n) = \frac{1}{\sqrt{N}} \sum_{k=0}^{N-1} X(k) e^{j \frac{2\pi k n}{N}}$$

### 2. Wireless Channel (Multipath + Noise)
The transmitted signal is convolved with a time-varying multipath impulse response $h(\tau)$ and subjected to Gaussian noise $n(t)$:
$$y(t) = \sum_{\tau} h(\tau) x(t - \tau) + n(t)$$

### 3. Receiver Equalization (Zero Forcing)
Channel estimates $H_{\text{est}}(k)$ are computed at pilot subcarriers using known DMRS sequences:
$$H_{\text{est}}(k) = \frac{Y_{\text{pilot}}(k)}{X_{\text{pilot}}(k)}$$
Channel coefficients are interpolated across the resource grid, and the receiver uses a Zero-Forcing (ZF) equalizer to recover the transmitted data:
$$X_{\text{eq}}(k) = \frac{Y(k)}{H_{\text{est}}(k)}$$

---

## 📄 License

This project is licensed under the MIT License. Feel free to copy, modify, and distribute for educational portfolios.
