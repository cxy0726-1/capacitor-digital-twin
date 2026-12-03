(() => {
  "use strict";

  const EPSILON_0 = 8.8541878128e-12;
  const STORAGE_KEY = "capacitor-digital-twin-state-v1";
  const SVG_NS = "http://www.w3.org/2000/svg";

  const DEFAULTS = {
    area: 400,
    distance: 2,
    dielectric: 1,
    voltage: 12,
  };

  const PRESETS = {
    standard: {
      label: "教学标准",
      material: "空气介质",
      values: { area: 400, distance: 2, dielectric: 1, voltage: 12 },
    },
    film: {
      label: "薄膜电容",
      material: "聚合物介质",
      values: { area: 100, distance: 0.25, dielectric: 4.2, voltage: 50 },
    },
    sensor: {
      label: "微位移传感",
      material: "微位移介质",
      values: { area: 20, distance: 1.2, dielectric: 2.2, voltage: 5 },
    },
  };

  const controls = {
    area: document.getElementById("areaInput"),
    distance: document.getElementById("distanceInput"),
    dielectric: document.getElementById("dielectricInput"),
    voltage: document.getElementById("voltageInput"),
  };

  const values = {
    area: document.getElementById("areaValue"),
    distance: document.getElementById("distanceValue"),
    dielectric: document.getElementById("dielectricValue"),
    voltage: document.getElementById("voltageValue"),
  };

  const metricsEls = {
    capacitance: document.getElementById("metricCapacitance"),
    charge: document.getElementById("metricCharge"),
    field: document.getElementById("metricField"),
    energy: document.getElementById("metricEnergy"),
    sigma: document.getElementById("metricSigma"),
    material: document.getElementById("metricMaterial"),
    relative: document.getElementById("metricRelative"),
  };

  const svg = document.getElementById("twinSvg");
  const stage = document.getElementById("capacitorStage");
  const topPlate = document.getElementById("topPlate");
  const topPlateHit = document.getElementById("topPlateHit");
  const bottomPlate = document.getElementById("bottomPlate");
  const dielectricRect = document.getElementById("dielectricRect");
  const dielectricLabel = document.getElementById("dielectricLabel");
  const fieldLines = document.getElementById("fieldLines");
  const positiveCharges = document.getElementById("positiveCharges");
  const negativeCharges = document.getElementById("negativeCharges");
  const dimensionLine = document.getElementById("dimensionLine");
  const dimensionCapTop = document.getElementById("dimensionCapTop");
  const dimensionCapBottom = document.getElementById("dimensionCapBottom");
  const dimensionText = document.getElementById("dimensionText");
  const dimensionLabelBg = document.getElementById("dimensionLabelBg");
  const topPlateSymbol = document.getElementById("topPlateSymbol");
  const bottomPlateSymbol = document.getElementById("bottomPlateSymbol");
  const areaLabel = document.getElementById("areaLabel");
  const dragHandle = document.getElementById("dragHandle");
  const dragHintGroup = document.getElementById("dragHintGroup");
  const stageCapacitance = document.getElementById("stageCapacitance");
  const modePill = document.getElementById("modePill");
  const stageCaption = document.getElementById("stageCaption");
  const fieldToggle = document.getElementById("fieldToggle");
  const sensitivityValue = document.getElementById("sensitivityValue");
  const deltaCapacitance = document.getElementById("deltaCapacitance");
  const sensorMeterBar = document.getElementById("sensorMeterBar");
  const chart = document.getElementById("capacitanceChart");
  const chartContext = chart.getContext("2d");
  const resetButton = document.getElementById("resetButton");
  const exportButton = document.getElementById("exportButton");
  const demoButton = document.getElementById("demoButton");
  const demoProgress = document.getElementById("demoProgress");
  const demoProgressBar = document.getElementById("demoProgressBar");
  const historyList = document.getElementById("historyList");
  const historyCount = document.getElementById("historyCount");
  const platformUrl = document.getElementById("platformUrl");
  const copyUrlButton = document.getElementById("copyUrlButton");
  const copyAnswersButton = document.getElementById("copyAnswersButton");
  const toast = document.getElementById("toast");
  const footerStatus = document.getElementById("footerStatus");
  const currentDate = document.getElementById("currentDate");
  const presetButtons = [...document.querySelectorAll(".preset-button")];

  let activePreset = "standard";
  let historyTotal = 0;
  let historyEntries = [];
  let chartData = null;
  let demoFrame = null;
  let demoRunning = false;
  let draggingPlate = false;
  let toastTimer = null;

  function getState() {
    return {
      area: Number(controls.area.value),
      distance: Number(controls.distance.value),
      dielectric: Number(controls.dielectric.value),
      voltage: Number(controls.voltage.value),
    };
  }

  function computePhysics(state) {
    const areaM2 = state.area * 1e-4;
    const distanceM = state.distance * 1e-3;
    const capacitance = (EPSILON_0 * state.dielectric * areaM2) / distanceM;
    const charge = capacitance * state.voltage;
    const field = state.voltage / distanceM;
    const energy = 0.5 * capacitance * state.voltage ** 2;
    const sigma = charge / areaM2;
    const derivative = -(EPSILON_0 * state.dielectric * areaM2) / distanceM ** 2;
    const displacementCapacitance = Math.abs(derivative) * 1e-6;

    return {
      areaM2,
      distanceM,
      capacitance,
      charge,
      field,
      energy,
      sigma,
      derivative,
      displacementCapacitance,
    };
  }

  function scaledValue(value, units) {
    const magnitude = Math.abs(value);
    const unit = units.find((candidate) => magnitude >= candidate.factor) ?? units[units.length - 1];
    return {
      value: value / unit.factor,
      unit: unit.label,
    };
  }

  function formatNumber(value, digits = 3) {
    if (!Number.isFinite(value)) {
      return "—";
    }
    return value.toLocaleString("zh-CN", {
      maximumSignificantDigits: digits,
      minimumSignificantDigits: 1,
    });
  }

  function formatMetric(value, units, digits = 3) {
    const scaled = scaledValue(value, units);
    return `${formatNumber(scaled.value, digits)} ${scaled.unit}`;
  }

  function formatCapacitance(value) {
    return formatMetric(
      value,
      [
        { factor: 1, label: "F" },
        { factor: 1e-3, label: "mF" },
        { factor: 1e-6, label: "µF" },
        { factor: 1e-9, label: "nF" },
        { factor: 1e-12, label: "pF" },
      ],
      4,
    );
  }

  function formatCharge(value) {
    return formatMetric(
      value,
      [
        { factor: 1, label: "C" },
        { factor: 1e-3, label: "mC" },
        { factor: 1e-6, label: "µC" },
        { factor: 1e-9, label: "nC" },
        { factor: 1e-12, label: "pC" },
      ],
      4,
    );
  }

  function formatField(value) {
    return formatMetric(
      value,
      [
        { factor: 1e6, label: "MV/m" },
        { factor: 1e3, label: "kV/m" },
        { factor: 1, label: "V/m" },
      ],
      4,
    );
  }

  function formatEnergy(value) {
    return formatMetric(
      value,
      [
        { factor: 1, label: "J" },
        { factor: 1e-3, label: "mJ" },
        { factor: 1e-6, label: "µJ" },
        { factor: 1e-9, label: "nJ" },
        { factor: 1e-12, label: "pJ" },
      ],
      4,
    );
  }

  function formatSigma(value) {
    return formatMetric(
      value,
      [
        { factor: 1, label: "C/m²" },
        { factor: 1e-3, label: "mC/m²" },
        { factor: 1e-6, label: "µC/m²" },
        { factor: 1e-9, label: "nC/m²" },
      ],
      4,
    );
  }

  function materialName(dielectric) {
    if (dielectric <= 1.05) return "空气";
    if (dielectric <= 2.5) return "聚合物";
    if (dielectric <= 5) return "玻璃";
    if (dielectric <= 8) return "云母";
    return "陶瓷";
  }

  function setRangeProgress(input) {
    const min = Number(input.min);
    const max = Number(input.max);
    const progress = ((Number(input.value) - min) / (max - min)) * 100;
    input.style.setProperty("--range-progress", `${progress}%`);
  }

  function refreshControlLabels() {
    const state = getState();
    values.area.textContent = `${formatNumber(state.area, 3)} cm²`;
    values.distance.textContent = `${state.distance.toFixed(1)} mm`;
    values.dielectric.textContent = state.dielectric.toFixed(1);
    values.voltage.textContent = `${formatNumber(state.voltage, 3)} V`;
    Object.values(controls).forEach(setRangeProgress);
  }

  function updateOutputPanel(state, physics) {
    metricsEls.capacitance.textContent = formatCapacitance(physics.capacitance);
    metricsEls.charge.textContent = formatCharge(physics.charge);
    metricsEls.field.textContent = formatField(physics.field);
    metricsEls.energy.textContent = formatEnergy(physics.energy);
    metricsEls.sigma.textContent = formatSigma(physics.sigma);
    metricsEls.material.textContent = materialName(state.dielectric);
    metricsEls.relative.textContent = `εᵣ = ${state.dielectric.toFixed(1)}`;
    stageCapacitance.textContent = formatCapacitance(physics.capacitance);
    stageCaption.textContent = `${materialName(state.dielectric)}介质`;

    const sensitivityPicoFarads = physics.displacementCapacitance * 1e12;
    sensitivityValue.textContent = sensitivityPicoFarads.toFixed(
      sensitivityPicoFarads >= 10 ? 2 : 4,
    );
    deltaCapacitance.textContent = `${sensitivityPicoFarads.toFixed(
      sensitivityPicoFarads >= 10 ? 2 : 4,
    )} pF`;
    const meterValue = Math.max(6, Math.min(100, sensitivityPicoFarads * 12));
    sensorMeterBar.style.width = `${meterValue}%`;
  }

  function svgCoordinate(clientX, clientY) {
    const point = svg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const matrix = svg.getScreenCTM();
    return matrix ? point.matrixTransform(matrix.inverse()) : { x: 0, y: 0 };
  }

  function makeSvgElement(tag, attributes) {
    const element = document.createElementNS(SVG_NS, tag);
    Object.entries(attributes).forEach(([key, value]) => {
      element.setAttribute(key, String(value));
    });
    return element;
  }

  function updateStage(state, physics) {
    const areaRatio = (state.area - 50) / (1200 - 50);
    const distanceRatio = (state.distance - 0.2) / (10 - 0.2);
    const plateWidth = 260 + areaRatio * 350;
    const left = (900 - plateWidth) / 2;
    const right = left + plateWidth;
    const bottomY = 362;
    const gap = 64 + distanceRatio * 204;
    const topY = bottomY - gap;
    const dielectricY = topY + 20;
    const dielectricHeight = Math.max(0, gap - 20);
    const fieldOpacity = Math.max(0.38, Math.min(1, 0.35 + physics.field / 24000));
    const chargeCount = Math.max(6, Math.min(13, Math.floor(plateWidth / 42)));
    const chargeStart = left + (plateWidth - (chargeCount - 1) * 44) / 2;

    [topPlate, topPlateHit, bottomPlate].forEach((plate) => {
      plate.setAttribute("x", left);
      plate.setAttribute("width", plateWidth);
    });
    topPlate.setAttribute("y", topY);
    topPlateHit.setAttribute("y", topY - 16);
    bottomPlate.setAttribute("y", bottomY);

    dielectricRect.setAttribute("x", left + 5);
    dielectricRect.setAttribute("y", dielectricY);
    dielectricRect.setAttribute("width", plateWidth - 10);
    dielectricRect.setAttribute("height", dielectricHeight);
    dielectricRect.style.fill = `rgba(15, 118, 110, ${0.035 + (state.dielectric / 12) * 0.1})`;
    dielectricRect.style.stroke = `rgba(15, 118, 110, ${0.18 + (state.dielectric / 12) * 0.25})`;
    dielectricLabel.setAttribute("x", 450);
    dielectricLabel.setAttribute("y", topY + 20 + dielectricHeight / 2 + 5);
    dielectricLabel.textContent =
      state.dielectric <= 1.05
        ? "空气介质 εᵣ = 1.0"
        : `${materialName(state.dielectric)} εᵣ = ${state.dielectric.toFixed(1)}`;

    fieldLines.replaceChildren();
    const lineCount = 9;
    const lineInset = 34;
    for (let index = 0; index < lineCount; index += 1) {
      const x = left + lineInset + ((plateWidth - lineInset * 2) / (lineCount - 1)) * index;
      const line = makeSvgElement("line", {
        x1: x,
        y1: topY + 22,
        x2: x,
        y2: bottomY - 3,
        class: "field-line",
        style: `opacity:${fieldOpacity}`,
      });
      fieldLines.appendChild(line);
    }
    fieldLines.style.display = fieldToggle.checked ? "" : "none";

    positiveCharges.replaceChildren();
    negativeCharges.replaceChildren();
    for (let index = 0; index < chargeCount; index += 1) {
      const x = chargeStart + index * 44;
      const positive = makeSvgElement("text", {
        x,
        y: topY - 7,
        class: "charge-symbol charge-positive",
      });
      const negative = makeSvgElement("text", {
        x,
        y: bottomY + 18,
        class: "charge-symbol charge-negative",
      });
      positive.textContent = "+";
      negative.textContent = "−";
      positiveCharges.appendChild(positive);
      negativeCharges.appendChild(negative);
    }

    dimensionLine.setAttribute("y1", topY + 10);
    dimensionLine.setAttribute("y2", bottomY + 10);
    dimensionCapTop.setAttribute("y1", topY + 10);
    dimensionCapTop.setAttribute("y2", topY + 10);
    dimensionCapBottom.setAttribute("y1", bottomY + 10);
    dimensionCapBottom.setAttribute("y2", bottomY + 10);
    const dimensionCenter = (topY + bottomY) / 2 + 10;
    dimensionText.setAttribute("y", dimensionCenter + 4);
    dimensionLabelBg.setAttribute("y", dimensionCenter - 17);
    dimensionText.textContent = `d = ${state.distance.toFixed(1)} mm`;
    topPlateSymbol.setAttribute("x", left - 28);
    topPlateSymbol.setAttribute("y", topY + 15);
    bottomPlateSymbol.setAttribute("x", left - 28);
    bottomPlateSymbol.setAttribute("y", bottomY + 15);
    areaLabel.setAttribute("x", 450);
    areaLabel.setAttribute("y", topY - 54);
    areaLabel.textContent = `S = ${formatNumber(state.area, 3)} cm²`;
    dragHandle.setAttribute("cx", 450);
    dragHandle.setAttribute("cy", topY - 24);
    dragHintGroup.setAttribute(
      "transform",
      `translate(0, ${Math.max(0, 10 - (topY - 110))})`,
    );

    chartData = { state, physics };
  }

  function resizeCanvas() {
    const rect = chart.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    chart.width = Math.max(1, Math.round(rect.width * dpr));
    chart.height = Math.max(1, Math.round(rect.height * dpr));
    if (chartData) {
      drawChart(chartData.state, chartData.physics);
    }
  }

  function drawChart(state, physics) {
    if (!chart.width || !chart.height) {
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = chart.width / dpr;
    const height = chart.height / dpr;
    const margins = { left: 48, right: 12, top: 12, bottom: 25 };
    const plotWidth = width - margins.left - margins.right;
    const plotHeight = height - margins.top - margins.bottom;
    const minDistance = 0.2;
    const maxDistance = 10;
    const areaM2 = state.area * 1e-4;

    chartContext.setTransform(dpr, 0, 0, dpr, 0, 0);
    chartContext.clearRect(0, 0, width, height);

    const maxCapacitance =
      (EPSILON_0 * state.dielectric * areaM2) / (minDistance * 1e-3);
    const xScale = (distance) =>
      margins.left + ((distance - minDistance) / (maxDistance - minDistance)) * plotWidth;
    const yScale = (capacitance) =>
      margins.top + plotHeight - (capacitance / maxCapacitance) * plotHeight;

    chartContext.font = "9px Microsoft YaHei, sans-serif";
    chartContext.textBaseline = "middle";
    chartContext.strokeStyle = "#dbe5e8";
    chartContext.fillStyle = "#7b8b94";
    chartContext.lineWidth = 1;

    for (let index = 0; index <= 4; index += 1) {
      const y = margins.top + (plotHeight / 4) * index;
      chartContext.beginPath();
      chartContext.moveTo(margins.left, y);
      chartContext.lineTo(width - margins.right, y);
      chartContext.stroke();
      const value = maxCapacitance * (1 - index / 4);
      chartContext.fillText(
        `${formatNumber(value * 1e12, 3)}`,
        margins.left - 8,
        y,
      );
    }

    const xTicks = [0.2, 2, 4, 6, 8, 10];
    xTicks.forEach((tick) => {
      const x = xScale(tick);
      chartContext.fillText(String(tick), x, height - 9);
      chartContext.beginPath();
      chartContext.moveTo(x, margins.top);
      chartContext.lineTo(x, margins.top + plotHeight);
      chartContext.strokeStyle = "rgba(219, 229, 232, 0.5)";
      chartContext.stroke();
    });

    chartContext.beginPath();
    for (let step = 0; step <= 180; step += 1) {
      const distance = minDistance + (step / 180) * (maxDistance - minDistance);
      const capacitance =
        (EPSILON_0 * state.dielectric * areaM2) / (distance * 1e-3);
      const x = xScale(distance);
      const y = yScale(capacitance);
      if (step === 0) {
        chartContext.moveTo(x, y);
      } else {
        chartContext.lineTo(x, y);
      }
    }
    chartContext.strokeStyle = "#0f766e";
    chartContext.lineWidth = 2;
    chartContext.stroke();

    const currentX = xScale(state.distance);
    const currentY = yScale(physics.capacitance);
    chartContext.setLineDash([4, 4]);
    chartContext.strokeStyle = "rgba(183, 90, 28, 0.6)";
    chartContext.beginPath();
    chartContext.moveTo(currentX, margins.top);
    chartContext.lineTo(currentX, margins.top + plotHeight);
    chartContext.stroke();
    chartContext.setLineDash([]);

    chartContext.fillStyle = "#ffffff";
    chartContext.strokeStyle = "#c97613";
    chartContext.lineWidth = 2.5;
    chartContext.beginPath();
    chartContext.arc(currentX, currentY, 4.3, 0, Math.PI * 2);
    chartContext.fill();
    chartContext.stroke();

    chartContext.fillStyle = "#6e7f88";
    chartContext.font = "9px Microsoft YaHei, sans-serif";
    chartContext.fillText("C / pF", 5, 9);
  }

  function updateAll(options = {}) {
    const state = getState();
    const physics = computePhysics(state);
    refreshControlLabels();
    updateOutputPanel(state, physics);
    updateStage(state, physics);
    drawChart(state, physics);
    persistState(state);

    if (!options.keepPreset) {
      const match = Object.entries(PRESETS).find(([, preset]) => {
        return Object.keys(state).every((key) => preset.values[key] === state[key]);
      });
      activePreset = match?.[0] ?? null;
      modePill.textContent = match?.[1].label ?? "自定义参数";
    }

    presetButtons.forEach((button) => {
      button.classList.toggle("is-active", button.dataset.preset === activePreset);
    });
    footerStatus.textContent = "参数已同步";
    return { state, physics };
  }

  function persistState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // The simulator remains usable when browser storage is unavailable.
    }
  }

  function restoreState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!saved) {
        return;
      }
      Object.entries(saved).forEach(([key, value]) => {
        if (controls[key] && Number.isFinite(Number(value))) {
          controls[key].value = String(value);
        }
      });
    } catch {
      // Ignore malformed storage and use the default preset.
    }
  }

  function applyPreset(key, { record = false } = {}) {
    const preset = PRESETS[key];
    if (!preset) {
      return;
    }
    stopDemo();
    Object.entries(preset.values).forEach(([name, value]) => {
      controls[name].value = String(value);
    });
    activePreset = key;
    modePill.textContent = preset.label;
    const { state, physics } = updateAll({ keepPreset: true });
    if (record) {
      recordHistory(`切换场景：${preset.label}，C = ${formatCapacitance(physics.capacitance)}`, {
        state,
        physics,
      });
      showToast(`已切换到${preset.label}`);
    }
    setDemoButton(false);
  }

  function recordHistory(label, snapshot = null) {
    historyTotal += 1;
    historyCount.textContent = String(historyTotal);
    const timestamp = new Date().toLocaleTimeString("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    historyEntries.unshift({
      timestamp,
      label,
      snapshot,
    });
    historyEntries = historyEntries.slice(0, 8);
    historyList.replaceChildren();
    historyEntries.slice(0, 4).forEach((entry) => {
      const item = document.createElement("li");
      item.textContent = `${entry.timestamp} · ${entry.label}`;
      historyList.appendChild(item);
    });
  }

  function handleControlChange() {
    if (demoRunning) {
      stopDemo();
    }
    const result = updateAll();
    recordHistory(
      `S ${formatNumber(result.state.area, 3)} cm² · d ${result.state.distance.toFixed(1)} mm · εᵣ ${result.state.dielectric.toFixed(1)}`,
      result,
    );
  }

  function setControl(name, value) {
    controls[name].value = String(value);
  }

  function beginPlateDrag(event) {
    if (demoRunning) {
      stopDemo();
    }
    draggingPlate = true;
    stage.classList.add("is-dragging");
    topPlateHit.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }

  function movePlate(event) {
    if (!draggingPlate) {
      return;
    }
    const point = svgCoordinate(event.clientX, event.clientY);
    const bottomY = 362;
    const minGap = 64;
    const maxGap = 268;
    const gap = Math.max(minGap, Math.min(maxGap, bottomY - (point.y - 10)));
    const ratio = (gap - minGap) / (maxGap - minGap);
    const distance = 0.2 + ratio * 9.8;
    setControl("distance", distance.toFixed(1));
    updateAll({ keepPreset: false });
    event.preventDefault();
  }

  function endPlateDrag(event) {
    if (!draggingPlate) {
      return;
    }
    draggingPlate = false;
    stage.classList.remove("is-dragging");
    topPlateHit.releasePointerCapture?.(event.pointerId);
    const result = updateAll();
    recordHistory(`拖动极板：d = ${result.state.distance.toFixed(1)} mm`, result);
  }

  function resetAll() {
    stopDemo();
    applyPreset("standard");
    recordHistory("恢复教学标准参数", updateAll());
    showToast("已恢复标准参数");
  }

  function toggleFieldLines() {
    fieldLines.style.display = fieldToggle.checked ? "" : "none";
    showToast(fieldToggle.checked ? "电场线已显示" : "电场线已隐藏");
  }

  function getPlatformAddress() {
    if (window.location.protocol === "file:") {
      return window.location.href;
    }
    return `${window.location.origin}${window.location.pathname}`;
  }

  function displayPlatformAddress() {
    const address = getPlatformAddress();
    platformUrl.textContent = address;
    platformUrl.title = address;
  }

  async function copyText(text, successMessage) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const input = document.createElement("textarea");
      input.value = text;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }
    showToast(successMessage);
  }

  function answerText() {
    const { state, physics } = updateAll();
    return [
      "AI 物理作业：平行板电容器数字孪生",
      `平台网址：${getPlatformAddress()}`,
      "",
      `当前示例：S = ${formatNumber(state.area, 3)} cm²，d = ${state.distance.toFixed(1)} mm，εᵣ = ${state.dielectric.toFixed(1)}，U = ${formatNumber(state.voltage, 3)} V。`,
      `实时电容：${formatCapacitance(physics.capacitance)}。`,
      "",
      "（2）改变极板间距 d，电容值如何变化？",
      "答：d 增大时，电容 C 减小，C 与 d 成反比。若电压一定，则 Q 和储能也减小，电场强度 E = U/d 减小。",
      "",
      "（3）代码中的核心物理公式是什么？",
      "答：C = ε₀εᵣS/d，Q = CU，E = U/d，Uₑ = ½CU²，σ = Q/S。",
    ].join("\n");
  }

  function copyAnswers() {
    copyText(answerText(), "答案已复制");
  }

  function copyPlatformUrl() {
    copyText(getPlatformAddress(), "平台链接已复制");
  }

  function exportCsv() {
    const { state, physics } = updateAll();
    const rows = [
      ["时间", "极板面积/cm²", "极板间距/mm", "相对介电常数", "电压/V", "电容/F", "电荷量/C", "场强/V·m⁻¹", "储能/J", "面电荷密度/C·m⁻²"],
      [
        new Date().toISOString(),
        state.area,
        state.distance,
        state.dielectric,
        state.voltage,
        physics.capacitance,
        physics.charge,
        physics.field,
        physics.energy,
        physics.sigma,
      ],
    ];
    const csv = `\uFEFF${rows.map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `平行板电容器实验数据_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    recordHistory("导出当前实验数据", { state, physics });
    showToast("实验数据已导出");
  }

  function setDemoButton(running) {
    demoButton.classList.toggle("is-running", running);
    demoButton.innerHTML = running
      ? '<i data-lucide="square"></i><span>停止演示</span>'
      : '<i data-lucide="play"></i><span>自动演示</span>';
    if (window.lucide) {
      window.lucide.createIcons({ attrs: { "stroke-width": 1.9 } });
    }
  }

  function toggleDemo() {
    if (demoRunning) {
      stopDemo();
      showToast("自动演示已停止");
      return;
    }
    startDemo();
  }

  function startDemo() {
    stopDemo();
    demoRunning = true;
    setDemoButton(true);
    demoProgress.classList.add("is-visible");
    demoProgressBar.style.width = "0%";
    recordHistory("开始自动演示");

    const keyframes = [
      {
        time: 0,
        values: { area: 400, distance: 2, dielectric: 1, voltage: 12 },
      },
      {
        time: 0.26,
        values: { area: 400, distance: 6.8, dielectric: 1, voltage: 12 },
      },
      {
        time: 0.53,
        values: { area: 100, distance: 0.25, dielectric: 4.2, voltage: 50 },
      },
      {
        time: 0.78,
        values: { area: 20, distance: 1.2, dielectric: 2.2, voltage: 5 },
      },
      {
        time: 1,
        values: { area: 20, distance: 0.4, dielectric: 2.2, voltage: 5 },
      },
    ];
    const duration = 18000;
    const startedAt = performance.now();

    function easeInOutCubic(progress) {
      return progress < 0.5
        ? 4 * progress ** 3
        : 1 - (-2 * progress + 2) ** 3 / 2;
    }

    function frame(now) {
      if (!demoRunning) {
        return;
      }
      const progress = Math.min(1, (now - startedAt) / duration);
      const nextIndex = keyframes.findIndex((keyframe) => keyframe.time >= progress);
      const endIndex = nextIndex === -1 ? keyframes.length - 1 : nextIndex;
      const startIndex = Math.max(0, endIndex - 1);
      const start = keyframes[startIndex];
      const end = keyframes[endIndex];
      const span = Math.max(0.0001, end.time - start.time);
      const localProgress = easeInOutCubic(
        Math.max(0, Math.min(1, (progress - start.time) / span)),
      );

      Object.keys(start.values).forEach((name) => {
        const value =
          start.values[name] +
          (end.values[name] - start.values[name]) * localProgress;
        if (name === "distance" || name === "dielectric") {
          setControl(name, value.toFixed(1));
        } else {
          setControl(name, Math.round(value));
        }
      });
      updateAll();
      demoProgressBar.style.width = `${progress * 100}%`;

      if (progress >= 1) {
        demoRunning = false;
        setDemoButton(false);
        demoProgress.classList.remove("is-visible");
        const result = updateAll();
        recordHistory(
          `自动演示完成：C = ${formatCapacitance(result.physics.capacitance)}`,
          result,
        );
        showToast("自动演示完成");
        return;
      }
      demoFrame = requestAnimationFrame(frame);
    }

    demoFrame = requestAnimationFrame(frame);
  }

  function stopDemo() {
    demoRunning = false;
    if (demoFrame !== null) {
      cancelAnimationFrame(demoFrame);
      demoFrame = null;
    }
    demoProgress.classList.remove("is-visible");
    demoProgressBar.style.width = "0%";
    if (demoButton) {
      setDemoButton(false);
    }
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 1800);
  }

  Object.entries(controls).forEach(([name, input]) => {
    input.addEventListener("input", () => {
      if (demoRunning) {
        stopDemo();
      }
      activePreset = null;
      updateAll({ keepPreset: true });
    });
    input.addEventListener("change", handleControlChange);
    input.addEventListener("pointerdown", () => {
      if (demoRunning) {
        stopDemo();
      }
    });
    input.dataset.parameter = name;
  });

  presetButtons.forEach((button) => {
    button.addEventListener("click", () => applyPreset(button.dataset.preset, { record: true }));
  });

  topPlateHit.addEventListener("pointerdown", beginPlateDrag);
  dragHandle.addEventListener("pointerdown", beginPlateDrag);
  stage.addEventListener("pointermove", movePlate);
  stage.addEventListener("pointerup", endPlateDrag);
  stage.addEventListener("pointercancel", endPlateDrag);
  fieldToggle.addEventListener("change", toggleFieldLines);
  resetButton.addEventListener("click", resetAll);
  exportButton.addEventListener("click", exportCsv);
  demoButton.addEventListener("click", toggleDemo);
  copyUrlButton.addEventListener("click", copyPlatformUrl);
  copyAnswersButton.addEventListener("click", copyAnswers);

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && demoRunning) {
      stopDemo();
      showToast("自动演示已停止");
    }
  });

  const resizeObserver = new ResizeObserver(resizeCanvas);
  resizeObserver.observe(chart);

  if (window.lucide) {
    window.lucide.createIcons({ attrs: { "stroke-width": 1.9 } });
  }

  currentDate.textContent = new Date().toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  restoreState();
  displayPlatformAddress();
  const initial = updateAll();
  modePill.textContent = PRESETS.standard.label;
  resizeCanvas();
  recordHistory(`载入实验台，C = ${formatCapacitance(initial.physics.capacitance)}`, initial);
})();
