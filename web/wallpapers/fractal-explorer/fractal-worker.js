// Keep the expensive, high-resolution passes off the animation thread.
importScripts('fractal-math.js');
self.onmessage = event => {
    const work = FractalMath.render(event.data);
    let row;
    do { row = work.next(); } while (!row.done);
    self.postMessage(row.value, [row.value.data.buffer]);
};
