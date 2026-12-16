// 内置排序算法。数组元素是 { value, color, id } 对象，移动对象引用即可保留每根柱子的原始颜色。

function swap(a, i, j) {
    [a[i], a[j]] = [a[j], a[i]];
}

function* bubbleSort(a) {
    for (let end = a.length - 1; end > 0; end--) {
        let changed = false;
        for (let j = 0; j < end; j++) {
            yield { type: "compare", indices: [j, j + 1] };
            if (a[j].value > a[j + 1].value) {
                swap(a, j, j + 1);
                changed = true;
                yield { type: "swap", indices: [j, j + 1] };
            }
        }
        if (!changed) break;
    }
}

function* selectionSort(a) {
    for (let i = 0; i < a.length - 1; i++) {
        let minIndex = i;
        for (let j = i + 1; j < a.length; j++) {
            yield { type: "compare", indices: [minIndex, j] };
            if (a[j].value < a[minIndex].value) minIndex = j;
        }
        if (minIndex !== i) {
            swap(a, i, minIndex);
            yield { type: "swap", indices: [i, minIndex] };
        }
    }
}

function* insertionSort(a) {
    for (let i = 1; i < a.length; i++) {
        const key = a[i];
        let j = i - 1;
        while (j >= 0) {
            yield { type: "compare", indices: [j, j + 1] };
            if (a[j].value <= key.value) break;
            a[j + 1] = a[j];
            yield { type: "write", indices: [j + 1] };
            j--;
        }
        a[j + 1] = key;
        yield { type: "write", indices: [j + 1] };
    }
}

function* cocktailSort(a) {
    let start = 0;
    let end = a.length - 1;
    let changed = true;
    while (changed) {
        changed = false;
        for (let i = start; i < end; i++) {
            yield { type: "compare", indices: [i, i + 1] };
            if (a[i].value > a[i + 1].value) {
                swap(a, i, i + 1);
                changed = true;
                yield { type: "swap", indices: [i, i + 1] };
            }
        }
        if (!changed) break;
        changed = false;
        end--;
        for (let i = end; i > start; i--) {
            yield { type: "compare", indices: [i - 1, i] };
            if (a[i - 1].value > a[i].value) {
                swap(a, i - 1, i);
                changed = true;
                yield { type: "swap", indices: [i - 1, i] };
            }
        }
        start++;
    }
}

function* quickSort(a) {
    if (a.length < 2) return;
    const stack = [[0, a.length - 1]];
    while (stack.length) {
        let [low, high] = stack.pop();
        if (low >= high) continue;
        const pivot = a[Math.floor((low + high) / 2)].value;
        let i = low;
        let j = high;
        while (i <= j) {
            while (i <= high) {
                yield { type: "compare", indices: [i, Math.floor((low + high) / 2)] };
                if (a[i].value >= pivot) break;
                i++;
            }
            while (j >= low) {
                yield { type: "compare", indices: [j, Math.floor((low + high) / 2)] };
                if (a[j].value <= pivot) break;
                j--;
            }
            if (i <= j) {
                if (i !== j) {
                    swap(a, i, j);
                    yield { type: "swap", indices: [i, j] };
                }
                i++;
                j--;
            }
        }
        if (low < j) stack.push([low, j]);
        if (i < high) stack.push([i, high]);
    }
}

function* mergeSort(a) {
    const buffer = new Array(a.length);
    for (let width = 1; width < a.length; width *= 2) {
        for (let left = 0; left < a.length; left += width * 2) {
            const mid = Math.min(left + width, a.length);
            const right = Math.min(left + width * 2, a.length);
            let i = left;
            let j = mid;
            let k = left;
            while (i < mid && j < right) {
                yield { type: "compare", indices: [i, j] };
                if (a[i].value <= a[j].value) buffer[k++] = a[i++];
                else buffer[k++] = a[j++];
            }
            while (i < mid) buffer[k++] = a[i++];
            while (j < right) buffer[k++] = a[j++];
            for (let p = left; p < right; p++) {
                a[p] = buffer[p];
                yield { type: "write", indices: [p] };
            }
        }
    }
}

function* heapSort(a) {
    const n = a.length;
    function* siftDown(size, root) {
        let current = root;
        while (true) {
            let largest = current;
            const left = current * 2 + 1;
            const right = left + 1;
            if (left < size) {
                yield { type: "compare", indices: [left, largest] };
                if (a[left].value > a[largest].value) largest = left;
            }
            if (right < size) {
                yield { type: "compare", indices: [right, largest] };
                if (a[right].value > a[largest].value) largest = right;
            }
            if (largest === current) break;
            swap(a, current, largest);
            yield { type: "swap", indices: [current, largest] };
            current = largest;
        }
    }
    for (let i = Math.floor(n / 2) - 1; i >= 0; i--) yield* siftDown(n, i);
    for (let end = n - 1; end > 0; end--) {
        swap(a, 0, end);
        yield { type: "swap", indices: [0, end] };
        yield* siftDown(end, 0);
    }
}

const algorithms = {
    bubble: bubbleSort,
    selection: selectionSort,
    insertion: insertionSort,
    cocktail: cocktailSort,
    quick: quickSort,
    merge: mergeSort,
    heap: heapSort
};

export { algorithms };
