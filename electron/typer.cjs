const { spawn } = require('node:child_process');

// Types text into the focused app as keyboard input, character by character, so dictated words
// flow into the text field instead of landing as one pasted block, and the clipboard is never touched.
// One long-lived JXA process per dictation reads JSON lines from stdin and answers each with a line on
// stdout once typed; starting osascript per word would cost about half a second each time.
// Keystrokes go to whatever is in front, so the process remembers the window that had focus when it
// started and types only while that window has it. Each answer says how many characters were typed.
// macOS only. Needs the Accessibility permission, like paste.
const TYPER = `
ObjC.import('CoreGraphics');
ObjC.import('ApplicationServices');
ObjC.import('AppKit');
function run(argv) {
  const out = $.NSFileHandle.fileHandleWithStandardOutput;
  const say = (s) => out.writeData($.NSString.alloc.initWithUTF8String(s + '\\n').dataUsingEncoding($.NSUTF8StringEncoding));
  if (!$.AXIsProcessTrusted()) { say('denied'); return; }
  const pid = Number(argv[0] || 0); // tests type into one app instead of the focused one
  const src = $.CGEventSourceCreate($.kCGEventSourceStateHIDSystemState);
  const ch = Ref('S');
  const key = (code) => {
    ch[0] = code;
    for (const down of [true, false]) {
      const e = $.CGEventCreateKeyboardEvent(src, 0, down);
      $.CGEventSetFlags(e, 0); // a modifier still held from the hotkey must not turn letters into shortcuts
      $.CGEventKeyboardSetUnicodeString(e, 1, ch);
      if (pid) $.CGEventPostToPid(pid, e); else $.CGEventPost($.kCGHIDEventTap, e);
    }
  };
  const focus = () => {
    $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.001)); // or the frontmost app goes stale
    const front = $.NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier;
    const app = $.AXUIElementCreateApplication(front);
    $.AXUIElementSetMessagingTimeout(app, 0.25); // a hanging app must not hang the dictation
    const ref = Ref();
    const err = $.AXUIElementCopyAttributeValue(app, $('AXFocusedWindow'), ref);
    return { front, win: err === 0 ? ObjC.castRefToObject(ref[0]) : null };
  };
  const target = pid ? null : focus();
  // Apps that don't report their window are told apart by process only.
  const atTarget = () => {
    if (!target) return true;
    const now = focus();
    return now.front === target.front && (!now.win || !target.win || Boolean(now.win.isEqual(target.win)));
  };
  let away = false;
  let last = 0; // when the previous character went out
  // Types until done or until the window loses focus; returns the number of characters typed.
  const typeAll = (text) => {
    if (away) {
      if (!atTarget()) return 0;
      delay(0.2); // just came back: let the text field take focus again
    }
    for (let j = 0; j < text.length; j++) {
      const code = text.charCodeAt(j);
      const lowSurrogate = code >= 0xdc00 && code <= 0xdfff; // never stop inside an emoji
      // Checked before every character: anything typed after a switch would land in the other window.
      if (!lowSurrogate && !atTarget()) {
        away = true;
        return j;
      }
      const wait = 4 - (Date.now() - last);
      if (wait > 0) delay(wait / 1000); // closer together than 4 ms, apps drop characters
      key(code);
      last = Date.now();
    }
    away = false;
    return text.length;
  };
  say('ready');
  const stdin = $.NSFileHandle.fileHandleWithStandardInput;
  let buf = '';
  for (;;) {
    const data = stdin.availableData;
    if (Number(data.length) === 0) return;
    buf += $.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding).js;
    let i;
    while ((i = buf.indexOf('\\n')) >= 0) {
      const text = JSON.parse(buf.slice(0, i));
      buf = buf.slice(i + 1);
      say('done ' + typeAll(text));
    }
  }
}`;

function createTyper({ pid = 0, log = () => {} } = {}) {
  const proc = spawn('osascript', ['-l', 'JavaScript', '-e', TYPER, String(pid)], { stdio: ['pipe', 'pipe', 'pipe'] });
  const waiting = []; // resolvers, one per line sent, answered in order
  let failed = null;
  let out = '';
  let resolveReady;
  let rejectReady;
  const ready = new Promise((res, rej) => ((resolveReady = res), (rejectReady = rej)));
  ready.catch(() => {});

  const fail = (err) => {
    if (failed) return;
    failed = err;
    rejectReady(err);
    waiting.splice(0).forEach((w) => w.reject(err));
  };
  proc.stdout.on('data', (d) => {
    out += d;
    let i;
    while ((i = out.indexOf('\n')) >= 0) {
      const line = out.slice(0, i);
      out = out.slice(i + 1);
      if (line === 'ready') resolveReady();
      else if (line === 'denied') fail(new Error('Accessibility permission missing'));
      else if (line.startsWith('done ')) waiting.shift()?.resolve(Number(line.slice(5)));
    }
  });
  proc.stderr.on('data', (d) => log('typer:', String(d).trim().slice(0, 200)));
  proc.on('error', fail);
  proc.on('exit', (code) => fail(new Error(`typer exited (${code})`)));

  return {
    ready,
    // Resolves with the number of characters typed: fewer than given when another window took focus.
    async type(text) {
      if (!text) return 0;
      await ready;
      if (failed) throw failed;
      return new Promise((resolve, reject) => {
        waiting.push({ resolve, reject });
        proc.stdin.write(JSON.stringify(text) + '\n');
      });
    },
    close() {
      proc.stdin.end();
      setTimeout(() => proc.kill(), 5000).unref();
    },
  };
}

module.exports = { createTyper };
