import { algorithms } from "./algorithms.js";

(() => {
    "use strict";

    const $ = (id) => document.getElementById(id);
    const canvas = $("sortCanvas");
    const ctx = canvas.getContext("2d");

    const ui = {
        count: $("countInput"),
        countValue: $("countValue"),
        distribution: $("distributionInput"),
        layout: $("layoutInput"),
        mode: $("algorithmMode"),
        algorithm: $("algorithmInput"),
        codePanel: $("customCodePanel"),
        customCode: $("customCodeInput"),
        preset: $("customPreset"),
        loadPreset: $("loadPresetButton"),
        speed: $("speedInput"),
        speedValue: $("speedValue"),
        generate: $("generateButton"),
        start: $("startButton"),
        pause: $("pauseButton"),
        reset: $("resetButton"),
        message: $("canvasMessage"),
        status: $("runStatus"),
        layoutLabel: $("layoutLabel"),
        comparisons: $("comparisonStat"),
        swaps: $("swapStat"),
        writes: $("writeStat"),
        time: $("timeStat"),
        codeHint: $("codeHint")
    };

    const layoutNames = {
        linear: "直线高度",
        circular: "圆形放射",
        spiral: "螺旋排列",
        rings: "多层圆形螺旋"
    };

    const algorithmNames = {
        bubble: "冒泡排序",
        selection: "选择排序",
        insertion: "插入排序",
        cocktail: "鸡尾酒排序",
        quick: "快速排序",
        merge: "归并排序",
        heap: "堆排序"
    };

    const codePresets = {
        quick: `function* customSort(a) {
  // 三路快速排序：适合有大量重复值的数据。
  function* sort(left, right) {
    if (left >= right) return;

    const middle = Math.floor((left + right) / 2);
    const pivot = a[middle].value;
    let less = left;
    let current = left;
    let greater = right;

    while (current <= greater) {
      yield { type: "compare", indices: [current, middle] };

      if (a[current].value < pivot) {
        if (current !== less) {
          [a[current], a[less]] = [a[less], a[current]];
          yield { type: "swap", indices: [current, less] };
        }
        current++;
        less++;
      } else if (a[current].value > pivot) {
        if (current !== greater) {
          [a[current], a[greater]] = [a[greater], a[current]];
          yield { type: "swap", indices: [current, greater] };
        }
        greater--;
      } else {
        current++;
      }
    }

    yield* sort(left, less - 1);
    yield* sort(greater + 1, right);
  }

  yield* sort(0, a.length - 1);
}` ,
        heap: `function* customSort(a) {
  // 堆排序：最坏情况下仍为 O(n log n)，额外空间开销小。
  const n = a.length;

  function* siftDown(size, root) {
    let parent = root;
    while (true) {
      let largest = parent;
      const left = parent * 2 + 1;
      const right = left + 1;

      if (left < size) {
        yield { type: "compare", indices: [left, largest] };
        if (a[left].value > a[largest].value) largest = left;
      }
      if (right < size) {
        yield { type: "compare", indices: [right, largest] };
        if (a[right].value > a[largest].value) largest = right;
      }
      if (largest === parent) break;

      [a[parent], a[largest]] = [a[largest], a[parent]];
      yield { type: "swap", indices: [parent, largest] };
      parent = largest;
    }
  }

  for (let i = Math.floor(n / 2) - 1; i >= 0; i--) {
    yield* siftDown(n, i);
  }
  for (let end = n - 1; end > 0; end--) {
    [a[0], a[end]] = [a[end], a[0]];
    yield { type: "swap", indices: [0, end] };
    yield* siftDown(end, 0);
  }
}` ,
        insertion: `function* customSort(a) {
  // 插入排序：适合小规模或基本有序的数据。
  for (let i = 1; i < a.length; i++) {
    const current = a[i];
    let j = i - 1;

    while (j >= 0) {
      yield { type: "compare", indices: [j, j + 1] };
      if (a[j].value <= current.value) break;
      a[j + 1] = a[j];
      yield { type: "write", indices: [j + 1] };
      j--;
    }

    a[j + 1] = current;
    yield { type: "write", indices: [j + 1] };
  }
}`,
        bogo: `function* customSort(a) {
  // 猴子排序：反复随机打乱，直到数组恰好有序。仅建议 3—5 个数据。
  function* isSorted() {
    for (let i = 0; i < a.length - 1; i++) {
      yield { type: "compare", indices: [i, i + 1] };
      if (a[i].value > a[i + 1].value) return false;
    }
    return true;
  }

  const maxShuffles = 20000;
  for (let attempt = 0; attempt < maxShuffles; attempt++) {
    if (yield* isSorted()) return;

    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      if (i !== j) {
        [a[i], a[j]] = [a[j], a[i]];
        yield { type: "swap", indices: [i, j] };
      }
    }
  }

  throw new Error("猴子排序达到 20000 次打乱上限。请减少数据数量后重试。");
}`
    };

    let items = [];
    let originalItems = [];
    let activeIndices = [];
    let completed = false;
    let running = false;
    let paused = false;
    let runToken = 0;
    let activeWorker = null;
    let startTime = 0;
    let elapsedBeforePause = 0;
    let stats = { comparisons: 0, swaps: 0, writes: 0 };
    let canvasWidth = 0;
    let canvasHeight = 0;
    let pixelRatio = 1;

    function randomInt(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    function shuffle(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = randomInt(0, i);
            [array[i], array[j]] = [array[j], array[i]];
        }
        return array;
    }

    function createData() {
        const count = Number(ui.count.value);
        const min = 10;
        const max = 1000;
        let raw = Array.from({ length: count }, (_, i) => min + Math.round((i / Math.max(1, count - 1)) * (max - min)));
        const mode = ui.distribution.value;

        if (mode === "random") {
            raw = raw.map(() => randomInt(min, max));
        } else if (mode === "nearly") {
            const changes = Math.max(2, Math.floor(count * 0.06));
            for (let i = 0; i < changes; i++) {
                const a = randomInt(0, count - 1);
                const b = randomInt(0, count - 1);
                [raw[a], raw[b]] = [raw[b], raw[a]];
            }
        } else if (mode === "reversed") {
            raw.reverse();
        } else if (mode === "few") {
            const pool = Array.from({ length: 8 }, () => randomInt(min, max));
            raw = raw.map(() => pool[randomInt(0, pool.length - 1)]);
            shuffle(raw);
        }

        // 颜色由数值决定：从紫红、红橙、黄绿、青蓝连续过渡到蓝色。
        // 颜色保存在数据对象上；排序时交换整个对象，颜色便会跟随对应数值移动。
        const minValue = Math.min(...raw);
        const maxValue = Math.max(...raw);
        const valueColor = (value) => {
            const ratio = (value - minValue) / Math.max(1, maxValue - minValue);
            // 285° -> 225°（跨越 360°）：紫红 → 红 → 橙 → 黄 → 绿 → 青 → 蓝
            const hue = (285 + ratio * 300) % 360;
            return `hsl(${hue.toFixed(1)}, 100%, 56%)`;
        };

        return raw.map((value, index) => ({
            id: index,
            value,
            color: valueColor(value)
        }));
    }

    function cloneItems(source) {
        return source.map(item => ({ ...item }));
    }

    function getMinMax() {
        let min = Infinity;
        let max = -Infinity;
        for (const item of items) {
            if (item.value < min) min = item.value;
            if (item.value > max) max = item.value;
        }
        return { min: Number.isFinite(min) ? min : 0, max: Number.isFinite(max) ? max : 1 };
    }

    function resetStats() {
        stats = { comparisons: 0, swaps: 0, writes: 0 };
        elapsedBeforePause = 0;
        updateStats(0);
    }

    function updateStats(elapsed) {
        ui.comparisons.textContent = stats.comparisons.toLocaleString("en-US");
        ui.swaps.textContent = stats.swaps.toLocaleString("en-US");
        ui.writes.textContent = stats.writes.toLocaleString("en-US");
        ui.time.innerHTML = `${(elapsed / 1000).toFixed(2)}<span>s</span>`;
    }

    function syncLabels() {
        ui.countValue.textContent = Number(ui.count.value).toLocaleString("en-US");
        ui.speedValue.textContent = ui.speed.value;
        ui.layoutLabel.textContent = `${layoutNames[ui.layout.value]} · ${items.length.toLocaleString("en-US")} ITEMS`;
    }

    function resizeCanvas() {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        canvasWidth = rect.width;
        canvasHeight = rect.height;
        canvas.width = Math.round(rect.width * pixelRatio);
        canvas.height = Math.round(rect.height * pixelRatio);
        ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        draw();
    }

    function drawBackground() {
        ctx.clearRect(0, 0, canvasWidth, canvasHeight);
        const gradient = ctx.createRadialGradient(canvasWidth / 2, canvasHeight / 2, 5, canvasWidth / 2, canvasHeight / 2, Math.max(canvasWidth, canvasHeight) * .65);
        gradient.addColorStop(0, "rgba(30, 48, 83, 0.18)");
        gradient.addColorStop(1, "rgba(5, 10, 19, 0)");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    }

    // 颜色始终由数据数值决定，而不是由屏幕位置或旧的 item.color 决定。
    // 数值从小到大时，色相沿完整彩虹光谱连续变化。
    function getValueColor(value, min, max) {
        const range = Math.max(1, max - min);
        const ratio = Math.max(0, Math.min(1, (value - min) / range));
        const hue = (300 + ratio * 360) % 360;
        return `hsl(${hue.toFixed(1)}, 100%, 55%)`;
    }

    function drawBar(item, x, y, width, height, active, min, max) {
        ctx.save();
        ctx.fillStyle = getValueColor(item.value, min, max);
        if (active) {
            ctx.shadowColor = "rgba(255,255,255,.9)";
            ctx.shadowBlur = 12;
        }
        ctx.fillRect(x, y, width, height);
        if (active) {
            ctx.shadowBlur = 0;
            ctx.strokeStyle = "rgba(255,255,255,.95)";
            ctx.lineWidth = 1;
            ctx.strokeRect(x, y, Math.max(1, width), Math.max(1, height));
        }
        ctx.restore();
    }

    function drawLinear(min, max) {
        const count = items.length;
        const range = Math.max(1, max - min);
        const padX = 10;
        const padY = 18;
        const gap = count > 700 ? 0 : count > 350 ? .6 : 1.5;
        const slot = (canvasWidth - padX * 2) / count;
        const barWidth = Math.max(.65, slot - gap);
        const availableHeight = canvasHeight - padY * 2;

        for (let i = 0; i < count; i++) {
            const normalized = (items[i].value - min) / range;
            const barHeight = Math.max(2, normalized * availableHeight * .94);
            drawBar(items[i], padX + i * slot, canvasHeight - padY - barHeight, barWidth, barHeight, activeIndices.includes(i), min, max);
        }
    }

    function drawRadial(min, max) {
        const count = items.length;
        const range = Math.max(1, max - min);
        const cx = canvasWidth / 2;
        const cy = canvasHeight / 2;
        const radius = Math.min(canvasWidth, canvasHeight) * .17;
        const maxLength = Math.min(canvasWidth, canvasHeight) * .31;
        const lineWidth = Math.max(.8, Math.min(3.2, (Math.PI * 2 * radius / count) * .78));

        ctx.beginPath();
        ctx.arc(cx, cy, radius - 7, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(137, 164, 211, .12)";
        ctx.lineWidth = 1;
        ctx.stroke();

        for (let i = 0; i < count; i++) {
            const angle = -Math.PI / 2 + (i / count) * Math.PI * 2;
            const normalized = (items[i].value - min) / range;
            const length = 5 + normalized * maxLength;
            const x1 = cx + Math.cos(angle) * radius;
            const y1 = cy + Math.sin(angle) * radius;
            const x2 = cx + Math.cos(angle) * (radius + length);
            const y2 = cy + Math.sin(angle) * (radius + length);
            const active = activeIndices.includes(i);
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.strokeStyle = getValueColor(items[i].value, min, max);
            ctx.lineWidth = active ? lineWidth * 2.2 : lineWidth;
            ctx.lineCap = "butt";
            if (active) { ctx.shadowColor = "white"; ctx.shadowBlur = 10; }
            ctx.stroke();
            ctx.restore();
        }
    }

    function drawSpiral(min, max) {
        const count = items.length;
        const range = Math.max(1, max - min);
        const cx = canvasWidth / 2;
        const cy = canvasHeight / 2;
        const maxRadius = Math.min(canvasWidth, canvasHeight) * .405;
        const lineMax = Math.min(canvasWidth, canvasHeight) * .052;

        for (let i = 0; i < count; i++) {
            const t = count <= 1 ? 0 : i / (count - 1);
            const angle = -Math.PI / 2 + t * Math.PI * 2 * 8.5;
            const radius = 4 + t * maxRadius;
            const normalized = (items[i].value - min) / range;
            const length = 1.5 + normalized * lineMax;
            const x1 = cx + Math.cos(angle) * radius;
            const y1 = cy + Math.sin(angle) * radius;
            const x2 = cx + Math.cos(angle) * (radius + length);
            const y2 = cy + Math.sin(angle) * (radius + length);
            const active = activeIndices.includes(i);
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.strokeStyle = getValueColor(items[i].value, min, max);
            ctx.lineWidth = Math.max(.7, Math.min(2.2, canvasWidth / count * (active ? 2.1 : 1.1)));
            ctx.lineCap = "round";
            if (active) { ctx.shadowColor = "white"; ctx.shadowBlur = 8; }
            ctx.stroke();
            ctx.restore();
        }
    }

    function drawRings(min, max) {
        const count = items.length;
        const range = Math.max(1, max - min);
        const cx = canvasWidth / 2;
        const cy = canvasHeight / 2;
        const maxRadius = Math.min(canvasWidth, canvasHeight) * .37;
        const ringCount = Math.min(9, Math.max(3, Math.round(Math.sqrt(count) / 3)));
        const perRing = Math.ceil(count / ringCount);
        const innerRadius = Math.min(canvasWidth, canvasHeight) * .085;
        const ringGap = (maxRadius - innerRadius) / ringCount;

        for (let i = 0; i < count; i++) {
            const ring = Math.floor(i / perRing);
            const position = i % perRing;
            const itemsInRing = Math.min(perRing, count - ring * perRing);
            const angle = -Math.PI / 2 + (position / Math.max(1, itemsInRing)) * Math.PI * 2;
            const radius = innerRadius + ring * ringGap;
            const normalized = (items[i].value - min) / range;
            const length = 2 + normalized * Math.min(22, ringGap * .72);
            const x1 = cx + Math.cos(angle) * radius;
            const y1 = cy + Math.sin(angle) * radius;
            const x2 = cx + Math.cos(angle) * (radius + length);
            const y2 = cy + Math.sin(angle) * (radius + length);
            const active = activeIndices.includes(i);
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.strokeStyle = getValueColor(items[i].value, min, max);
            ctx.lineWidth = Math.max(.8, Math.min(2.5, 2.6 - ring * .12)) * (active ? 1.8 : 1);
            ctx.lineCap = "butt";
            if (active) { ctx.shadowColor = "white"; ctx.shadowBlur = 8; }
            ctx.stroke();
            ctx.restore();
        }
    }

    function draw() {
        if (!ctx || !canvasWidth || !canvasHeight) return;
        drawBackground();
        if (!items.length) return;
        const { min, max } = getMinMax();
        const layout = ui.layout.value;
        if (layout === "linear") drawLinear(min, max);
        else if (layout === "circular") drawRadial(min, max);
        else if (layout === "spiral") drawSpiral(min, max);
        else drawRings(min, max);
        syncLabels();
    }

    function finishUi(elapsed) {
        running = false;
        paused = false;
        completed = true;
        activeIndices = [];
        const sortedCorrectly = items.every((item, index) => index === 0 || items[index - 1].value <= item.value);
        ui.status.textContent = sortedCorrectly
            ? "COMPLETED / 排序完成 · 原始颜色已保留"
            : "FINISHED / 算法已结束，但数据仍未完全有序";
        ui.start.disabled = false;
        ui.start.textContent = "↻ 再次运行";
        ui.pause.disabled = true;
        ui.pause.textContent = "Ⅱ 暂停";
        updateStats(elapsed);
        draw();
    }

    function generate() {
        stopSort();
        items = createData();
        originalItems = cloneItems(items);
        activeIndices = [];
        completed = false;
        resetStats();
        ui.message.classList.add("hidden");
        ui.status.textContent = "READY / 数据已生成";
        ui.start.disabled = false;
        ui.start.textContent = "▶ 开始排序";
        ui.pause.disabled = true;
        ui.pause.textContent = "Ⅱ 暂停";
        draw();
    }

    function stopSort() {
        runToken++;
        running = false;
        paused = false;
        if (activeWorker) {
            activeWorker.terminate();
            activeWorker = null;
        }
        ui.pause.disabled = true;
    }

    function waitFrame() {
        return new Promise(resolve => requestAnimationFrame(resolve));
    }

    function waitWhilePaused(token) {
        return new Promise(resolve => {
            const check = () => {
                if (token !== runToken || !paused) resolve();
                else setTimeout(check, 60);
            };
            check();
        });
    }

    function requestWorker(worker, payload, expectedType, timeoutMs = 5000) {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                worker.removeEventListener("message", onMessage);
                reject(new Error("自定义代码长时间没有返回，已停止。请检查是否存在死循环或单次循环过长。"));
            }, timeoutMs);

            function onMessage(event) {
                const data = event.data || {};
                if (data.type !== expectedType && data.type !== "error") return;
                clearTimeout(timer);
                worker.removeEventListener("message", onMessage);
                if (data.type === "error") reject(new Error(data.message || "自定义算法运行失败"));
                else resolve(data);
            }

            worker.addEventListener("message", onMessage);
            worker.postMessage(payload);
        });
    }

    async function runBuiltin(token, algorithmKey) {
        const generator = algorithms[algorithmKey](items);
        let done = false;
        while (!done && token === runToken) {
            await waitWhilePaused(token);
            if (token !== runToken) break;
            const speed = Number(ui.speed.value);
            const batchSize = Math.max(1, Math.round(speed * speed * .18));
            for (let step = 0; step < batchSize; step++) {
                const next = generator.next();
                if (next.done) { done = true; break; }
                const event = next.value;
                activeIndices = event.indices || [];
                if (event.type === "compare") stats.comparisons++;
                else if (event.type === "swap") stats.swaps++;
                else if (event.type === "write") stats.writes++;
            }
            updateStats(performance.now() - startTime + elapsedBeforePause);
            draw();
            if (!done) await waitFrame();
        }
        return done;
    }

    async function runCustom(token) {
        const code = ui.customCode.value.trim();
        if (!code) throw new Error("请先在代码框中填写自定义排序代码。");

        const worker = new Worker(new URL("./custom-runner.js", import.meta.url));
        activeWorker = worker;
        const ready = await requestWorker(worker, {
            type: "start",
            items: cloneItems(items),
            code
        }, "ready");
        void ready;

        let done = false;
        while (!done && token === runToken) {
            await waitWhilePaused(token);
            if (token !== runToken) break;

            const speed = Number(ui.speed.value);
            const batchSize = Math.max(1, Math.round(speed * speed * .18));
            const result = await requestWorker(worker, {
                type: "step",
                limit: batchSize
            }, "batch");
            if (token !== runToken) break;

            items = result.items;
            stats.comparisons += result.counts.comparisons;
            stats.swaps += result.counts.swaps;
            stats.writes += result.counts.writes;
            activeIndices = result.activeIndices || [];
            done = result.done;
            updateStats(performance.now() - startTime + elapsedBeforePause);
            draw();
            if (!done) await waitFrame();
        }
        worker.terminate();
        if (activeWorker === worker) activeWorker = null;
        return done;
    }

    async function startSort() {
        if (running || !items.length) return;
        if (completed) {
            items = cloneItems(originalItems);
            completed = false;
            resetStats();
            draw();
        }

        const token = ++runToken;
        const mode = ui.mode.value;
        const algorithmKey = ui.algorithm.value;
        running = true;
        paused = false;
        activeIndices = [];
        startTime = performance.now();
        ui.status.textContent = mode === "custom" ? "RUNNING / 自定义算法" : `RUNNING / ${algorithmNames[algorithmKey]}`;
        ui.start.disabled = true;
        ui.pause.disabled = false;
        ui.pause.textContent = "Ⅱ 暂停";

        try {
            const done = mode === "custom"
                ? await runCustom(token)
                : await runBuiltin(token, algorithmKey);
            if (token === runToken && done) {
                finishUi(performance.now() - startTime + elapsedBeforePause);
            }
        } catch (error) {
            if (token === runToken) {
                stopSort();
                ui.status.textContent = `ERROR / ${error.message}`;
                ui.start.disabled = false;
                ui.start.textContent = "▶ 重新运行";
                draw();
            }
        }
    }

    function togglePause() {
        if (!running) return;
        if (!paused) {
            elapsedBeforePause += performance.now() - startTime;
            paused = true;
            ui.pause.textContent = "▶ 继续";
            ui.status.textContent = "PAUSED / 已暂停";
        } else {
            startTime = performance.now();
            paused = false;
            ui.pause.textContent = "Ⅱ 暂停";
            ui.status.textContent = ui.mode.value === "custom"
                ? "RUNNING / 自定义算法"
                : `RUNNING / ${algorithmNames[ui.algorithm.value]}`;
        }
    }

    function resetCurrent() {
        stopSort();
        items = cloneItems(originalItems);
        activeIndices = [];
        completed = false;
        resetStats();
        ui.status.textContent = "READY / 已恢复初始数据";
        ui.start.disabled = false;
        ui.start.textContent = "▶ 开始排序";
        ui.pause.textContent = "Ⅱ 暂停";
        ui.pause.disabled = true;
        draw();
    }

    function updateAlgorithmMode() {
        const isCustom = ui.mode.value === "custom";
        ui.algorithm.disabled = isCustom;
        ui.codePanel.hidden = !isCustom;
        ui.codeHint.textContent = isCustom
            ? "代码在独立 Worker 线程运行，不能直接操作页面 DOM；仍请只运行可信代码。用 a[i].value 读取数值，交换时移动整个对象以保留颜色。"
            : "切换到“自定义代码”即可粘贴或编写自己的排序算法。示例代码已预先填入编辑区。";
        if (!running) {
            ui.status.textContent = isCustom ? "READY / 等待自定义算法" : `READY / 已选择${algorithmNames[ui.algorithm.value]}`;
        }
    }

    ui.count.addEventListener("input", () => {
        ui.countValue.textContent = Number(ui.count.value).toLocaleString("en-US");
    });
    ui.speed.addEventListener("input", syncLabels);
    ui.layout.addEventListener("change", draw);
    ui.mode.addEventListener("change", updateAlgorithmMode);
    ui.generate.addEventListener("click", generate);
    ui.start.addEventListener("click", startSort);
    ui.pause.addEventListener("click", togglePause);
    ui.reset.addEventListener("click", resetCurrent);
    ui.algorithm.addEventListener("change", () => {
        if (!running) ui.status.textContent = `READY / 已选择${algorithmNames[ui.algorithm.value]}`;
    });
    ui.loadPreset.addEventListener("click", () => {
        ui.customCode.value = codePresets[ui.preset.value] || codePresets.quick;
        ui.mode.value = "custom";
        updateAlgorithmMode();
        ui.status.textContent = "READY / 已载入代码示例，可编辑后运行";
    });

    if ("ResizeObserver" in window) {
        new ResizeObserver(resizeCanvas).observe(canvas.parentElement);
    } else {
        window.addEventListener("resize", resizeCanvas);
    }

    ui.customCode.value = codePresets.quick;
    updateAlgorithmMode();
    generate();
    resizeCanvas();
})();
