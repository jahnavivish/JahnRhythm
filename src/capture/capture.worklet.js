// hands mic blocks to the main thread, stamped with the frame they were rendered at
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.armed = false;
    this.port.onmessage = (e) => {
      this.armed = e.data;
    };
  }

  process(inputs) {
    const ch = inputs[0]?.[0];
    if (this.armed && ch) this.port.postMessage({ frame: currentFrame, samples: ch.slice() });
    return true;
  }
}

registerProcessor('capture', Capture);
