const imageUpload = document.getElementById("imageUpload");

if (imageUpload) {
  const dropZone = document.getElementById("dropZone");
  const placeholder = document.getElementById("placeholder");
  const canvasStack = document.getElementById("canvasStack");
  const imageCanvas = document.getElementById("imageCanvas");
  const maskCanvas = document.getElementById("maskCanvas");
  const imgCtx = imageCanvas.getContext("2d", { willReadFrequently: true });
  const maskCtx = maskCanvas.getContext("2d", { willReadFrequently: true });

  const brushCursor = document.getElementById("brushCursor");
  const cloneSourceMarker = document.getElementById("cloneSourceMarker");

  const toolBrushBtn = document.getElementById("toolBrushBtn");
  const toolEraserBtn = document.getElementById("toolEraserBtn");
  const toolCloneBtn = document.getElementById("toolCloneBtn");
  const setCloneSourceBtn = document.getElementById("setCloneSourceBtn");
  const eraseBtn = document.getElementById("eraseBtn");

  const brushSlider = document.getElementById("brushSlider");
  const brushValue = document.getElementById("brushValue");
  const smoothSlider = document.getElementById("smoothSlider");
  const smoothValue = document.getElementById("smoothValue");
  const zoomSlider = document.getElementById("zoomSlider");
  const zoomValue = document.getElementById("zoomValue");

  const rotateBtn = document.getElementById("rotateBtn");
  const cropSelect = document.getElementById("cropSelect");
  const applyCropBtn = document.getElementById("applyCropBtn");
  const undoBtn = document.getElementById("undoBtn");
  const clearMaskBtn = document.getElementById("clearMaskBtn");
  const compareHoldBtn = document.getElementById("compareHoldBtn");
  const formatSelect = document.getElementById("formatSelect");
  const downloadBtn = document.getElementById("downloadBtn");
  const statusText = document.getElementById("statusText");

  let activeTool = "brush";
  let isDrawing = false;
  let lastX = 0;
  let lastY = 0;
  let hasMask = false;
  let baseDisplayWidth = 0;
  let baseDisplayHeight = 0;

  let cloneSource = null;
  let cloneStartTarget = null;
  let waitingForClonePick = false;
  let cloneSnapshotCanvas = null;

  let historyStack = [];
  let originalImageData = null;
  let currentWorkingData = null;
  let isShowingOriginal = false;

  function setActiveTool(tool) {
    activeTool = tool;
    toolBrushBtn.classList.toggle("active", tool === "brush");
    toolEraserBtn.classList.toggle("active", tool === "eraser");
    toolCloneBtn.classList.toggle("active", tool === "clone");

    brushCursor.classList.toggle("eraser-mode", tool === "eraser");
    brushCursor.classList.toggle("clone-mode", tool === "clone");

    setCloneSourceBtn.hidden = tool !== "clone";
    cloneSourceMarker.hidden = tool !== "clone" || !cloneSource;

    if (tool === "brush") {
      statusText.textContent =
        "Magischer Pinsel: Übermale das störende Objekt.";
    } else if (tool === "eraser") {
      statusText.textContent =
        "Masken-Radierer: Entferne überschüssige rote Markierungen.";
    } else if (tool === "clone") {
      statusText.textContent =
        "Kopierstempel: Halte Alt gedrückt und klicke auf den Quellbereich (oder nutze „Quelle setzen“).";
    }
  }

  toolBrushBtn.addEventListener("click", () => setActiveTool("brush"));
  toolEraserBtn.addEventListener("click", () => setActiveTool("eraser"));
  toolCloneBtn.addEventListener("click", () => setActiveTool("clone"));

  setCloneSourceBtn.addEventListener("click", () => {
    waitingForClonePick = true;
    statusText.textContent =
      "Klicke jetzt ins Bild, um den Kopier-Startpunkt festzulegen.";
  });

  brushSlider.addEventListener("input", () => {
    brushValue.textContent = brushSlider.value;
    updateCursorSize();
  });

  smoothSlider.addEventListener("input", () => {
    smoothValue.textContent = smoothSlider.value;
  });

  zoomSlider.addEventListener("input", () => {
    applyZoom();
  });

  dropZone.addEventListener(
    "wheel",
    (e) => {
      if (canvasStack.hidden) return;
      if (e.ctrlKey || e.altKey || e.shiftKey) {
        e.preventDefault();
        const currentZoom = parseInt(zoomSlider.value, 10);
        const step = e.deltaY < 0 ? 25 : -25;
        const nextZoom = Math.min(400, Math.max(100, currentZoom + step));
        zoomSlider.value = nextZoom;
        applyZoom();
      }
    },
    { passive: false },
  );

  function applyZoom() {
    const zoomPercent = parseInt(zoomSlider.value, 10);
    zoomValue.textContent = zoomPercent;
    const factor = zoomPercent / 100;

    canvasStack.style.width = Math.round(baseDisplayWidth * factor) + "px";
    canvasStack.style.height = Math.round(baseDisplayHeight * factor) + "px";

    dropZone.classList.toggle("zoomed", zoomPercent > 100);
    updateCursorSize();
  }

  function calculateBaseDisplaySize(imgWidth, imgHeight) {
    const maxW = dropZone.clientWidth - 48;
    const maxH = dropZone.clientHeight - 48;
    const ratio = Math.min(maxW / imgWidth, maxH / imgHeight, 1);
    baseDisplayWidth = Math.round(imgWidth * ratio);
    baseDisplayHeight = Math.round(imgHeight * ratio);
    zoomSlider.value = 100;
    applyZoom();
  }

  function handleImageFile(file) {
    if (!file || !file.type.startsWith("image/")) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1400;
        let width = img.width;
        let height = img.height;

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        imageCanvas.width = width;
        imageCanvas.height = height;
        maskCanvas.width = width;
        maskCanvas.height = height;

        imgCtx.drawImage(img, 0, 0, width, height);
        originalImageData = imgCtx.getImageData(0, 0, width, height);
        clearMask();
        cloneSource = null;
        cloneSourceMarker.hidden = true;

        historyStack = [];
        saveHistoryState();

        placeholder.hidden = true;
        canvasStack.hidden = false;
        calculateBaseDisplaySize(width, height);

        [
          toolBrushBtn,
          toolEraserBtn,
          toolCloneBtn,
          brushSlider,
          smoothSlider,
          zoomSlider,
          rotateBtn,
          cropSelect,
          compareHoldBtn,
          formatSelect,
          downloadBtn,
        ].forEach((el) => {
          el.disabled = false;
        });

        setActiveTool("brush");
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  }

  imageUpload.addEventListener("change", (e) => {
    handleImageFile(e.target.files[0]);
  });

  placeholder.addEventListener("click", () => {
    imageUpload.click();
  });

  ["dragenter", "dragover"].forEach((eventName) => {
    dropZone.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.add("drag-over");
    });
  });

  ["dragleave", "drop"].forEach((eventName) => {
    dropZone.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.remove("drag-over");
    });
  });

  dropZone.addEventListener("drop", (e) => {
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      handleImageFile(files[0]);
    }
  });

  function updateCursorSize() {
    const size = parseInt(brushSlider.value, 10);
    brushCursor.style.width = size + "px";
    brushCursor.style.height = size + "px";
  }

  maskCanvas.addEventListener("pointerenter", () => {
    updateCursorSize();
    brushCursor.hidden = false;
  });

  maskCanvas.addEventListener("pointerleave", () => {
    brushCursor.hidden = true;
  });

  maskCanvas.addEventListener("pointermove", (e) => {
    brushCursor.style.left = e.clientX + "px";
    brushCursor.style.top = e.clientY + "px";

    if (!isDrawing) return;
    e.preventDefault();
    const pos = getCanvasCoords(e);
    applyBrushAction(lastX, lastY, pos.x, pos.y);
    lastX = pos.x;
    lastY = pos.y;
  });

  function getCanvasCoords(e) {
    const rect = maskCanvas.getBoundingClientRect();
    const scaleX = maskCanvas.width / rect.width;
    const scaleY = maskCanvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  maskCanvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const pos = getCanvasCoords(e);

    if (activeTool === "clone" && (e.altKey || waitingForClonePick)) {
      cloneSource = { x: pos.x, y: pos.y };
      waitingForClonePick = false;
      updateCloneMarkerPosition();
      statusText.textContent =
        "Kopierquelle gesetzt! Male jetzt über das zu überdeckende Objekt.";
      return;
    }
    if (activeTool === "clone") {
      if (!cloneSource) {
        statusText.textContent =
          "Bitte zuerst mit Alt+Klick (oder „Quelle setzen“) einen Quellpunkt wählen.";
        return;
      }
      cloneStartTarget = { x: pos.x, y: pos.y };

      cloneSnapshotCanvas = document.createElement("canvas");
      cloneSnapshotCanvas.width = imageCanvas.width;
      cloneSnapshotCanvas.height = imageCanvas.height;
      cloneSnapshotCanvas.getContext("2d").drawImage(imageCanvas, 0, 0);
    }
    isDrawing = true;
    lastX = pos.x;
    lastY = pos.y;
    applyBrushAction(pos.x, pos.y, pos.x, pos.y);
  });
  window.addEventListener("pointerup", () => {
    if (isDrawing && activeTool === "clone") {
      saveHistoryState();
    }
    isDrawing = false;
    if (isShowingOriginal) {
      restoreWorkingPreview();
    }
  });
  function updateCloneMarkerPosition() {
    if (!cloneSource) return;
    const percentX = (cloneSource.x / imageCanvas.width) * 100;
    const percentY = (cloneSource.y / imageCanvas.height) * 100;
    cloneSourceMarker.style.left = percentX + "%";
    cloneSourceMarker.style.top = percentY + "%";
    cloneSourceMarker.hidden = false;
  }
  function applyBrushAction(x1, y1, x2, y2) {
    const rect = maskCanvas.getBoundingClientRect();
    const scale = maskCanvas.width / rect.width;
    const radius = parseInt(brushSlider.value, 10) * scale;
    if (activeTool === "brush") {
      maskCtx.save();
      maskCtx.globalCompositeOperation = "source-over";
      maskCtx.strokeStyle = "rgb(225, 29, 72)";
      maskCtx.lineWidth = radius;
      maskCtx.lineCap = "round";
      maskCtx.lineJoin = "round";
      maskCtx.beginPath();
      maskCtx.moveTo(x1, y1);
      maskCtx.lineTo(x2, y2);
      maskCtx.stroke();
      maskCtx.restore();
      maskCanvas.style.opacity = "0.65";
      updateMaskState();
    } else if (activeTool === "eraser") {
      maskCtx.save();
      maskCtx.globalCompositeOperation = "destination-out";
      maskCtx.lineWidth = radius;
      maskCtx.lineCap = "round";
      maskCtx.lineJoin = "round";
      maskCtx.beginPath();
      maskCtx.moveTo(x1, y1);
      maskCtx.lineTo(x2, y2);
      maskCtx.stroke();
      maskCtx.restore();
      updateMaskState();
    } else if (activeTool === "clone" && cloneSource && cloneStartTarget) {
      const offsetX = cloneSource.x - cloneStartTarget.x;
      const offsetY = cloneSource.y - cloneStartTarget.y;
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(1, Math.ceil(dist / (radius * 0.2)));
      const halfR = radius / 2;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const tx = x1 + (x2 - x1) * t;
        const ty = y1 + (y2 - y1) * t;
        const sx = tx + offsetX;
        const sy = ty + offsetY;
        imgCtx.save();
        imgCtx.beginPath();
        imgCtx.arc(tx, ty, halfR, 0, Math.PI * 2);
        imgCtx.clip();
        imgCtx.drawImage(
          cloneSnapshotCanvas,
          sx - halfR,
          sy - halfR,
          radius,
          radius,
          tx - halfR,
          ty - halfR,
          radius,
          radius,
        );
        imgCtx.restore();
      }
    }
  }
  function updateMaskState() {
    const data = maskCtx.getImageData(
      0,
      0,
      maskCanvas.width,
      maskCanvas.height,
    ).data;
    let found = false;
    for (let i = 3; i < data.length; i += 16) {
      if (data[i] > 10) {
        found = true;
        break;
      }
    }
    hasMask = found;
    eraseBtn.disabled = !hasMask;
    clearMaskBtn.disabled = !hasMask;
  }
  function clearMask() {
    maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
    hasMask = false;
    eraseBtn.disabled = true;
    clearMaskBtn.disabled = true;
  }
  clearMaskBtn.addEventListener("click", () => {
    clearMask();
    statusText.textContent = "Markierung gelöscht.";
  });

  rotateBtn.addEventListener("click", () => {
    const w = imageCanvas.width;
    const h = imageCanvas.height;
    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = h;
    tempCanvas.height = w;
    const tCtx = tempCanvas.getContext("2d");
    tCtx.translate(h / 2, w / 2);
    tCtx.rotate(Math.PI / 2);
    tCtx.drawImage(imageCanvas, -w / 2, -h / 2);
    imageCanvas.width = h;
    imageCanvas.height = w;
    maskCanvas.width = h;
    maskCanvas.height = w;
    imgCtx.drawImage(tempCanvas, 0, 0);
    clearMask();
    cloneSource = null;
    cloneSourceMarker.hidden = true;
    calculateBaseDisplaySize(h, w);
    saveHistoryState();
    statusText.textContent = "Bild um 90° gedreht.";
  });

  cropSelect.addEventListener("change", () => {
    applyCropBtn.disabled = cropSelect.value === "none";
  });
  applyCropBtn.addEventListener("click", () => {
    const ratioStr = cropSelect.value;
    if (ratioStr === "none") return;
    const parts = ratioStr.split(":");
    const targetRatio = parseInt(parts[0], 10) / parseInt(parts[1], 10);
    const w = imageCanvas.width;
    const h = imageCanvas.height;
    const currentRatio = w / h;
    let cropW = w;
    let cropH = h;
    if (currentRatio > targetRatio) {
      cropW = Math.round(h * targetRatio);
    } else {
      cropH = Math.round(w / targetRatio);
    }
    const startX = Math.round((w - cropW) / 2);
    const startY = Math.round((h - cropH) / 2);
    const croppedData = imgCtx.getImageData(startX, startY, cropW, cropH);
    imageCanvas.width = cropW;
    imageCanvas.height = cropH;
    maskCanvas.width = cropW;
    maskCanvas.height = cropH;
    imgCtx.putImageData(croppedData, 0, 0);
    clearMask();
    cloneSource = null;
    cloneSourceMarker.hidden = true;
    calculateBaseDisplaySize(cropW, cropH);
    saveHistoryState();
    cropSelect.value = "none";
    applyCropBtn.disabled = true;
    statusText.textContent =
      "Bild zentriert auf " + ratioStr + " zugeschnitten.";
  });

  function saveHistoryState() {
    if (historyStack.length >= 12) {
      historyStack.shift();
    }
    historyStack.push({
      width: imageCanvas.width,
      height: imageCanvas.height,
      data: imgCtx.getImageData(0, 0, imageCanvas.width, imageCanvas.height),
    });
    undoBtn.disabled = historyStack.length <= 1;
  }
  function undoLastAction() {
    if (historyStack.length <= 1) return;
    historyStack.pop();
    const prev = historyStack[historyStack.length - 1];
    if (
      imageCanvas.width !== prev.width ||
      imageCanvas.height !== prev.height
    ) {
      imageCanvas.width = prev.width;
      imageCanvas.height = prev.height;
      maskCanvas.width = prev.width;
      maskCanvas.height = prev.height;
      calculateBaseDisplaySize(prev.width, prev.height);
    }
    imgCtx.putImageData(prev.data, 0, 0);
    undoBtn.disabled = historyStack.length <= 1;
    statusText.textContent = "Letzter Schritt rückgängig gemacht.";
  }
  undoBtn.addEventListener("click", undoLastAction);

  function showOriginalPreview() {
    if (!originalImageData || compareHoldBtn.disabled || isShowingOriginal)
      return;
    if (
      imageCanvas.width !== originalImageData.width ||
      imageCanvas.height !== originalImageData.height
    ) {
      statusText.textContent =
        "Original-Vorschau nach Drehung/Zuschnitt nicht deckungsgleich.";
      return;
    }
    isShowingOriginal = true;
    currentWorkingData = imgCtx.getImageData(
      0,
      0,
      imageCanvas.width,
      imageCanvas.height,
    );
    imgCtx.putImageData(originalImageData, 0, 0);
    maskCanvas.style.opacity = "0";
  }
  function restoreWorkingPreview() {
    if (!isShowingOriginal || !currentWorkingData) return;
    imgCtx.putImageData(currentWorkingData, 0, 0);
    currentWorkingData = null;
    isShowingOriginal = false;
    maskCanvas.style.opacity = "0.65";
  }
  compareHoldBtn.addEventListener("pointerdown", showOriginalPreview);
  compareHoldBtn.addEventListener("pointerleave", restoreWorkingPreview);

  function triggerErase() {
    if (!hasMask || eraseBtn.disabled) return;
    statusText.textContent = "Berechne Hintergrund...";
    eraseBtn.disabled = true;
    setTimeout(() => {
      removeMaskedObject();
      saveHistoryState();
      clearMask();
      statusText.textContent =
        "Objekt entfernt! Du kannst weiter bearbeiten oder speichern.";
    }, 25);
  }
  eraseBtn.addEventListener("click", triggerErase);

  window.addEventListener("keydown", (e) => {
    if (canvasStack.hidden) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      undoLastAction();
    } else if (e.key === "Enter") {
      e.preventDefault();
      triggerErase();
    } else if (e.key === "+" || e.key === "]") {
      brushSlider.value = Math.min(100, parseInt(brushSlider.value, 10) + 5);
      brushValue.textContent = brushSlider.value;
      updateCursorSize();
    } else if (e.key === "-" || e.key === "[") {
      brushSlider.value = Math.max(4, parseInt(brushSlider.value, 10) - 5);
      brushValue.textContent = brushSlider.value;
      updateCursorSize();
    }
  });

  function removeMaskedObject() {
    const width = imageCanvas.width;
    const height = imageCanvas.height;
    const smoothPasses = parseInt(smoothSlider.value, 10);
    const imgData = imgCtx.getImageData(0, 0, width, height);
    const maskData = maskCtx.getImageData(0, 0, width, height);
    const pixels = imgData.data;
    const maskPixels = maskData.data;
    const mask = new Uint8Array(width * height);
    const origMask = new Uint8Array(width * height);
    let remainingPixels = 0;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (maskPixels[idx * 4 + 3] > 10) {
          mask[idx] = 1;
          origMask[idx] = 1;
          remainingPixels++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (remainingPixels === 0) return;
    minX = Math.max(0, minX - 2);
    minY = Math.max(0, minY - 2);
    maxX = Math.min(width - 1, maxX + 2);
    maxY = Math.min(height - 1, maxY + 2);
    const dx = [-1, 0, 1, -1, 1, -1, 0, 1];
    const dy = [-1, -1, -1, 0, 0, 1, 1, 1];
    const weights = [0.7, 1.0, 0.7, 1.0, 1.0, 0.7, 1.0, 0.7];

    let safetyCounter = 0;
    const maxIterations = Math.max(width, height) * 2;
    while (remainingPixels > 0 && safetyCounter < maxIterations) {
      safetyCounter++;
      const nextMask = new Uint8Array(mask);
      const updates = [];
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const idx = y * width + x;
          if (mask[idx] === 1) {
            let rSum = 0;
            let gSum = 0;
            let bSum = 0;
            let wSum = 0;
            for (let n = 0; n < 8; n++) {
              const nx = x + dx[n];
              const ny = y + dy[n];
              if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                const nIdx = ny * width + nx;
                if (mask[nIdx] === 0) {
                  const pIdx = nIdx * 4;
                  const w = weights[n];
                  rSum += pixels[pIdx] * w;
                  gSum += pixels[pIdx + 1] * w;
                  bSum += pixels[pIdx + 2] * w;
                  wSum += w;
                }
              }
            }
            if (wSum > 0) {
              const noise = (Math.random() - 0.5) * 6;
              updates.push({
                idx: idx,
                r: Math.min(255, Math.max(0, rSum / wSum + noise)),
                g: Math.min(255, Math.max(0, gSum / wSum + noise)),
                b: Math.min(255, Math.max(0, bSum / wSum + noise)),
              });
              nextMask[idx] = 0;
              remainingPixels--;
            }
          }
        }
      }
      if (updates.length === 0) break;
      for (let i = 0; i < updates.length; i++) {
        const u = updates[i];
        const pIdx = u.idx * 4;
        pixels[pIdx] = u.r;
        pixels[pIdx + 1] = u.g;
        pixels[pIdx + 2] = u.b;
      }
      mask.set(nextMask);
    }

    for (let pass = 0; pass < smoothPasses; pass++) {
      const copy = new Uint8ClampedArray(pixels);
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const idx = y * width + x;
          if (origMask[idx] === 1) {
            let r = 0;
            let g = 0;
            let b = 0;
            let count = 0;
            for (let n = 0; n < 8; n++) {
              const nx = x + dx[n];
              const ny = y + dy[n];
              if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                const pIdx = (ny * width + nx) * 4;
                r += copy[pIdx];
                g += copy[pIdx + 1];
                b += copy[pIdx + 2];
                count++;
              }
            }
            const targetIdx = idx * 4;
            pixels[targetIdx] = r / count;
            pixels[targetIdx + 1] = g / count;
            pixels[targetIdx + 2] = b / count;
          }
        }
      }
    }
    imgCtx.putImageData(imgData, 0, 0);
  }

  downloadBtn.addEventListener("click", () => {
    const format = formatSelect.value;
    const mimeType = format === "jpeg" ? "image/jpeg" : "image/png";
    const extension = format === "jpeg" ? "jpg" : "png";
    const link = document.createElement("a");
    link.download = "bild-bereinigt." + extension;
    link.href = imageCanvas.toDataURL(mimeType, 0.9);
    link.click();
  });
}
