// Live text on its way into the window the dictation started in. While another window is in front,
// `type` takes nothing and the text is held here, in order, until that window is back or the
// dictation ends; flush() then returns whatever never got typed, so the caller can offer it for pasting.

// type(text) resolves with how many characters were typed (0 while another window has focus).
// onHeld(true/false) reports when text starts and stops waiting.
function createWriter({ type, onHeld = () => {}, onError = () => {}, retryMs = 150 }) {
  let pending = '';
  let held = false;
  let stopped = false;
  let timer = null;
  let queue = Promise.resolve(); // one attempt at a time, so text never overtakes itself

  async function attempt() {
    clearTimeout(timer);
    if (stopped || !pending) return;
    const sent = pending;
    const typed = await type(sent);
    pending = pending.slice(typed); // text written meanwhile was appended behind it
    const nowHeld = typed < sent.length;
    if (nowHeld !== held) onHeld((held = nowHeld));
    if (held && !stopped) timer = setTimeout(() => drain().catch(onError), retryMs);
  }
  function drain() {
    const run = queue.then(attempt);
    queue = run.catch(() => {});
    return run;
  }
  function stop() {
    stopped = true;
    clearTimeout(timer);
  }

  return {
    // Resolves once the text is typed or held; rejects if typing is broken.
    write(text) {
      pending += text;
      return drain();
    },
    // Last attempt. Resolves with the text that is still not typed ('' when everything is).
    async flush() {
      await drain().catch(onError);
      stop();
      return pending;
    },
    stop,
    get held() {
      return held;
    },
  };
}

module.exports = { createWriter };
