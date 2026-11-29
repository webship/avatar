/**
 * @param Drupal
 * @file
 * The ear of an avatar: what a person says, heard with the browser's speech
 * recognition, in three ways.
 *
 * - Hold: while a button or the Space bar is held; what was heard goes when
 *   it is let go.
 * - Keep listening: each phrase goes when the person pauses (pauseMs).
 * - Listen for its name: the microphone stays on and only what is said with
 *   one of the names goes, without the name. A name alone ("Cora!") opens a
 *   short window in which the next phrase goes without the name.
 *
 * While the avatar speaks or thinks (busy) what is heard is let go: it would
 * answer itself. Nothing is recorded. Other modules can use it:
 *
 * @code
 * const ear = new Drupal.AvatarEar({ names: ['Cora'], onPhrase: (text) => {} });
 * ear.wake(true);
 * @endcode
 */
((Drupal) => {
  // How long after a name alone the next phrase goes without the name.
  const CALLED_MS = 8000;

  /**
   * Text without case, accents or punctuation, for comparing names.
   * @param text
   */
  const plain = (text) =>
    String(text)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();

  /**
   * Hears a person through the browser's speech recognition.
   */
  class AvatarEar {
    /**
     * @param {object} options
     *   - lang: the language to recognize (BCP 47).
     *   - names: the names it answers to, for listen for its name.
     *   - pauseMs: the pause that ends a phrase (keep listening and names).
     *   - busy: returns true while what is heard must be let go.
     *   - onPhrase(text, mode): a phrase for the avatar.
     *   - onInterim(text, mode): what is being heard, before it is final.
     *   - onState(mode): the mode it is in now: hold, keep, wake or ''.
     *   - onCalled(): its name was said alone.
     *   - onBlocked(): the browser or the person blocked the microphone.
     */
    constructor(options = {}) {
      this.lang = options.lang || document.documentElement.lang || 'en';
      this.names = (options.names || []).map(plain).filter(Boolean);
      this.pauseMs = Math.min(5000, Math.max(400, options.pauseMs || 1200));
      this.busy = options.busy || (() => false);
      this.onPhrase = options.onPhrase || (() => {});
      this.onInterim = options.onInterim || (() => {});
      this.onState = options.onState || (() => {});
      this.onCalled = options.onCalled || (() => {});
      this.onBlocked = options.onBlocked || (() => {});
      this.mode = '';
      this.recognition = null;
      this.heard = '';
      this.interim = '';
      this.timer = null;
      this.calledUntil = 0;
      this.retry = 300;
    }

    /**
     * Whether this browser can recognize speech.
     */
    static get supported() {
      return Boolean(
        window.SpeechRecognition || window.webkitSpeechRecognition,
      );
    }

    /**
     * What is left of what was said once a name is taken out of it, or null
     * when no name was said. Words before the name ("Hey Cora, ...") go too.
     *
     * @param {string} text
     *   What was said.
     * @param {string[]} names
     *   The names it answers to.
     *
     * @return {string|null}
     *   What was said to it, or null.
     */
    static afterName(text, names) {
      const words = String(text).trim().split(/\s+/);
      const flat = words.map(plain);
      const wanted = names.map(plain).filter(Boolean);
      let found = null;
      flat.some((word, i) =>
        wanted.some((name) => {
          const size = name.split(' ').length;
          if (flat.slice(i, i + size).join(' ') === name) {
            found = [i, size];
            return true;
          }
          return false;
        }),
      );
      if (!found) {
        return null;
      }
      const [i, size] = found;
      const after = words.slice(i + size).join(' ');
      const before = i > 2 ? words.slice(0, i).join(' ') : '';
      return `${before} ${after}`
        .replace(/^[\s,.!?:;]+/, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    /**
     * Starts listening while a button or a key is held.
     */
    hold() {
      if (this.mode === 'hold') {
        return;
      }
      this.stop();
      this.start('hold');
    }

    /**
     * Stops listening on release, and lets what was heard go to the avatar.
     */
    release() {
      if (this.mode !== 'hold') {
        return;
      }
      this.mode = 'releasing';
      if (this.recognition) {
        this.recognition.stop();
      }
    }

    /**
     * Turns keep listening on or off.
     *
     * @param {boolean} on
     *   Whether to keep listening.
     */
    keep(on) {
      this.stop();
      if (on) {
        this.start('keep');
      }
    }

    /**
     * Turns listen for its name on or off.
     *
     * @param {boolean} on
     *   Whether to listen for its name.
     */
    wake(on) {
      this.stop();
      if (on) {
        this.start('wake');
      }
    }

    /**
     * Stops listening, and forgets what was half heard.
     */
    stop() {
      const { recognition } = this;
      this.mode = '';
      this.recognition = null;
      this.heard = '';
      this.interim = '';
      clearTimeout(this.timer);
      if (recognition) {
        recognition.onend = null;
        recognition.abort();
      }
      this.onState('');
    }

    start(mode) {
      const Recognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Recognition) {
        return;
      }
      const recognition = new Recognition();
      recognition.lang = this.lang;
      recognition.interimResults = true;
      recognition.continuous = mode !== 'hold';
      this.mode = mode;
      this.heard = '';
      this.interim = '';
      recognition.onstart = () => {
        this.retry = 300;
      };
      recognition.onresult = (event) => this.result(event);
      recognition.onerror = (event) => {
        if (
          event.error === 'not-allowed' ||
          event.error === 'service-not-allowed'
        ) {
          this.stop();
          this.onBlocked();
        } else if (
          event.error === 'network' ||
          event.error === 'audio-capture'
        ) {
          this.retry = Math.min(5000, this.retry * 2);
        }
      };
      recognition.onend = () => {
        if (this.recognition !== recognition) {
          return;
        }
        this.recognition = null;
        if (this.mode === 'hold' || this.mode === 'releasing') {
          const text = `${this.heard} ${this.interim}`.trim();
          this.mode = '';
          this.heard = '';
          this.interim = '';
          this.onState('');
          if (text) {
            this.onPhrase(text, 'hold');
          }
          return;
        }
        // Recognition stops by itself after a silence or a minute: keep it
        // going for as long as the mode is on.
        if (this.mode) {
          const again = this.mode;
          setTimeout(() => {
            if (this.mode === again && !this.recognition) {
              this.start(again);
            }
          }, this.retry);
        }
      };
      this.recognition = recognition;
      try {
        recognition.start();
        this.onState(mode);
      } catch (error) {
        this.recognition = null;
        this.mode = '';
        this.onState('');
      }
    }

    result(event) {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const said = result[0].transcript.trim();
        if (result.isFinal) {
          this.heard = `${this.heard} ${said}`.trim();
        } else {
          interim += ` ${said}`;
        }
      }
      this.interim = interim.trim();
      this.onInterim(`${this.heard} ${this.interim}`.trim(), this.mode);
      if (this.mode === 'keep' || this.mode === 'wake') {
        // A phrase ends at a pause, not when the browser decides.
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.flush(), this.pauseMs);
      }
    }

    flush() {
      const text = `${this.heard} ${this.interim}`.trim();
      this.heard = '';
      this.interim = '';
      if (!text || this.busy()) {
        return;
      }
      if (this.mode === 'keep') {
        this.onPhrase(text, 'keep');
        return;
      }
      if (this.mode !== 'wake') {
        return;
      }
      const rest = AvatarEar.afterName(text, this.names);
      if (rest === null) {
        if (Date.now() < this.calledUntil) {
          this.calledUntil = 0;
          this.onPhrase(text, 'wake');
        }
        return;
      }
      if (!rest) {
        this.calledUntil = Date.now() + CALLED_MS;
        this.onCalled();
        return;
      }
      this.calledUntil = 0;
      this.onPhrase(rest, 'wake');
    }
  }

  Drupal.AvatarEar = AvatarEar;
})(Drupal);
