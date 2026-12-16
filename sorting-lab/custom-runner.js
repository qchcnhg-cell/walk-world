// 自定义算法运行在独立 Worker 中，避免算法代码直接阻塞页面界面。
// 用户代码必须返回一个生成器，并通过 yield 发出 compare / swap / write 事件。
let items = [];
let iterator = null;
let totalOperations = 0;
const MAX_OPERATIONS = 5_000_000;

function validateEvent(event) {
    if (!event || !["compare", "swap", "write"].includes(event.type)) {
        throw new Error('算法事件格式错误：只能使用 compare、swap 或 write。');
    }
    if (!Array.isArray(event.indices) || event.indices.length < 1) {
        throw new Error("每个事件都必须提供 indices 数组。");
    }
    for (const index of event.indices) {
        if (!Number.isInteger(index) || index < 0 || index >= items.length) {
            throw new Error("事件索引超出数组范围，请检查算法代码。");
        }
    }
}

self.onmessage = (message) => {
    const data = message.data || {};

    if (data.type === "start") {
        try {
            items = data.items;
            totalOperations = 0;
            // 只在 Worker 内编译代码；该线程没有页面 DOM。
            const factory = new Function(`"use strict"; return (${data.code});`)();
            if (typeof factory !== "function") {
                throw new Error("代码必须是 function* customSort(a) { ... } 形式。");
            }
            iterator = factory(items);
            if (!iterator || typeof iterator.next !== "function") {
                throw new Error("自定义函数必须是生成器函数 function*，并使用 yield 逐步报告操作。");
            }
            self.postMessage({ type: "ready" });
        } catch (error) {
            self.postMessage({ type: "error", message: error.message || String(error) });
        }
        return;
    }

    if (data.type === "step") {
        try {
            const counts = { comparisons: 0, swaps: 0, writes: 0 };
            let activeIndices = [];
            let done = false;
            const limit = Math.max(1, Math.min(5000, Number(data.limit) || 100));

            for (let i = 0; i < limit; i++) {
                const next = iterator.next();
                if (next.done) {
                    done = true;
                    break;
                }
                const event = next.value;
                validateEvent(event);
                totalOperations++;
                if (totalOperations > MAX_OPERATIONS) {
                    throw new Error("操作次数超过 500 万，已停止运行。请减少数据量或优化算法。");
                }
                if (event.type === "compare") counts.comparisons++;
                if (event.type === "swap") counts.swaps++;
                if (event.type === "write") counts.writes++;
                activeIndices = event.indices;
            }

            self.postMessage({
                type: "batch",
                items,
                counts,
                activeIndices,
                done,
                totalOperations
            });
        } catch (error) {
            self.postMessage({ type: "error", message: error.message || String(error) });
        }
    }
};
