/**
 * @param Drupal
 * @param drupalSettings
 * @param once
 * @file
 * Talking with an avatar: the conversation, its voice, the microphone and the
 * cameras.
 *
 * The 3D stage is a JavaScript module (avatar-stage.js) loaded on demand. When
 * it cannot load, or the browser cannot draw in 3D, a still picture stands in
 * and everything else works the same.
 *
 * A microphone or camera only turns on when the person presses its button,
 * after the browser has asked them. A badge shows while a camera is on; a
 * camera picture is taken only for the message it goes with, and nothing is
 * recorded. Leaving or hiding the page turns everything off.
 */
((Drupal, drupalSettings, once) => {
  const VOWELS = { a: 'aa', e: 'ee', i: 'ih', o: 'oh', u: 'ou', y: 'ih' };

  /**
   * Whether this browser can draw in 3D.
   *
   * @return {boolean}
   *   TRUE when WebGL is there.
   */
  function canDraw() {
    try {
      const probe = document.createElement('canvas');
      return Boolean(probe.getContext('webgl2') || probe.getContext('webgl'));
    } catch (error) {
      return false;
    }
  }

  let tokenRequest = null;

  /**
   * Returns the CSRF token for the talk requests, fetched once per page.
   *
   * @param {string} url
   *   The token URL.
   *
   * @return {Promise<string>}
   *   The token.
   */
  function csrfToken(url) {
    if (!tokenRequest) {
      tokenRequest = fetch(url, { credentials: 'same-origin' })
        .then((response) => (response.ok ? response.text() : ''))
        .catch(() => '');
    }
    return tokenRequest;
  }

  /**
   * One avatar on the page.
   */
  class AvatarConversation {
    constructor(root, settings) {
      this.root = root;
      this.settings = settings;
      this.abilities = settings.abilities || {};
      this.history = [];
      this.busy = false;
      this.muted = false;
      this.speaking = false;
      this.stage = null;
      this.cameras = new Map();
      this.ear = null;

      this.log = root.querySelector('.avatar__log');
      this.form = root.querySelector('.avatar__form');
      this.input = root.querySelector('.avatar__input');
      this.state = root.querySelector('.avatar__state');
      this.canvas = root.querySelector('.avatar__canvas');
      this.fallback = root.querySelector('.avatar__fallback');

      this.form.addEventListener('submit', (event) => {
        event.preventDefault();
        this.send(this.input.value);
      });
      // Whether the person's own copy came with the page (or comes later).
      this.mineSeen = Boolean(settings.mineUrl);
      this.look = this.mergedLook();
      this.applyCharacter();
      this.applySize();
      this.setUpMute();
      this.setUpSettings();
      this.setUpMicrophone();
      this.setUpCameras();
      this.setUpBoard();
      this.loadStage();
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.pause();
        }
      });
      window.addEventListener('pagehide', () => this.pause());

      if (settings.greeting) {
        this.add('avatar', settings.greeting);
        this.history.push({ role: 'avatar', text: settings.greeting });
      }
    }

    /**
     * Loads the 3D stage, or shows the still picture.
     */
    async loadStage() {
      const still = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;
      if (!canDraw()) {
        this.showFallback();
        return;
      }
      try {
        const module = await import(this.settings.stage);
        this.stage = await module.createStage(this.canvas, {
          model: this.model || this.settings.model,
          colors: this.look.colors,
          hidden: this.look.hidden || [],
          moves: Boolean(this.abilities.moves) && !still,
          customMoves:
            (drupalSettings.avatar && drupalSettings.avatar.moves) || {},
        });
        this.root.classList.add('avatar--ready');
        this.stage.gesture('appear');
      } catch (error) {
        // eslint-disable-next-line no-console
        console.warn('Avatar: the 3D stage could not load.', error);
        this.showFallback();
      }
    }

    showFallback() {
      this.canvas.hidden = true;
      this.fallback.hidden = false;
      this.root.classList.add('avatar--flat');
    }

    /**
     * Adds a line to the conversation.
     *
     * @param {string} role
     *   "person", "avatar" or "error".
     * @param {string} text
     *   The text, shown as plain text.
     */
    add(role, text) {
      const line = document.createElement('p');
      line.className = `avatar__message avatar__message--${role}`;
      const who = document.createElement('span');
      who.className = 'avatar__who';
      if (role === 'person') {
        who.textContent = Drupal.t('You');
      } else if (role === 'avatar') {
        who.textContent = this.settings.label;
      } else {
        who.textContent = Drupal.t('Note');
      }
      const said = document.createElement('span');
      said.className = 'avatar__text';
      said.textContent = text;
      line.append(who, ' ', said);
      this.log.append(line);
      this.log.scrollTop = this.log.scrollHeight;
    }

    setState(text) {
      this.state.textContent = text || '';
    }

    /**
     * Sends a message, with camera pictures when they go with it.
     *
     * @param {string} text
     *   What the person said or typed.
     * @param {object} options
     *   look: TRUE to send a picture from each camera that is on.
     */
    async send(text, options = {}) {
      const message = (text || '').trim();
      if (this.busy) {
        return;
      }
      const images = this.pictures(Boolean(options.look));
      const drawing = this.board ? this.board.takeDrawing() : '';
      if (!message && !images.length && !drawing) {
        return;
      }
      this.busy = true;
      this.root.classList.add('avatar--busy');
      this.stopSpeaking();
      this.add(
        'person',
        message ||
          (drawing
            ? Drupal.t('(shows the board)')
            : Drupal.t('(shows the camera)')),
      );
      this.input.value = '';
      this.setState(Drupal.t('Thinking…'));
      if (this.stage) {
        this.stage.gesture('think');
      }
      try {
        const token = await csrfToken(this.settings.tokenUrl);
        const separator = this.settings.talkUrl.includes('?') ? '&' : '?';
        const response = await fetch(
          `${this.settings.talkUrl}${separator}_format=json`,
          {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': token,
            },
            body: JSON.stringify({
              message,
              images,
              drawing,
              history: this.history.slice(-20),
              person: this.settings.person || null,
            }),
          },
        );
        const reply = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            reply.error ||
              Drupal.t('@name could not answer just now.', {
                '@name': this.settings.label,
              }),
          );
        }
        if (drawing) {
          this.board.confirmDrawing();
        }
        if (message) {
          this.history.push({ role: 'person', text: message });
        }
        this.history.push({ role: 'avatar', text: reply.text });
        this.add('avatar', reply.text);
        if (this.stage && reply.gesture) {
          this.stage.gesture(reply.gesture);
        }
        this.act(reply.actions || {});
        this.speak(reply.text);
      } catch (error) {
        this.add('error', error.message);
        if (this.stage) {
          this.stage.gesture('confused');
        }
      } finally {
        this.busy = false;
        this.root.classList.remove('avatar--busy');
        this.setState(this.cameras.size ? Drupal.t('Camera on') : '');
      }
    }

    /**
     * Follows what the mind asks of the page.
     *
     * @param {object} actions
     *   camera: "ask" when the avatar would like to see something.
     */
    /**
     * The board beside the avatar, when it has one.
     */
    setUpBoard() {
      if (
        (!this.abilities.board &&
          !this.abilities.videos &&
          !this.abilities.browser &&
          !this.abilities.cities) ||
        !Drupal.AvatarBoard
      ) {
        return;
      }
      const box = document.createElement('div');
      box.hidden = true;
      box.id = `${this.root.id}-board`;
      box.tabIndex = -1;
      this.root.querySelector('.avatar__stage').after(box);
      const open = document.createElement('button');
      this.board = new Drupal.AvatarBoard(box, this.settings.label, {
        draw: Boolean(this.abilities.board),
        map: this.settings.map || null,
        // The board also opens and closes by itself, for what the avatar shows.
        onToggle: (shown) => open.setAttribute('aria-expanded', String(shown)),
      });
      // The settings button is there only when the avatar speaks.
      const tools =
        this.root.querySelector('.avatar__settings-toggle') ||
        this.root.querySelector('.avatar__send');
      if (tools && this.abilities.board) {
        open.type = 'button';
        open.className = 'avatar__board-toggle button';
        open.textContent = Drupal.t('Board');
        open.setAttribute('aria-expanded', 'false');
        open.setAttribute('aria-controls', box.id);
        open.addEventListener('click', () => {
          if (!box.hidden) {
            this.board.hide();
            return;
          }
          this.board.open();
          const still = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
          ).matches;
          box.scrollIntoView({
            behavior: still ? 'auto' : 'smooth',
            block: 'nearest',
          });
          box.focus({ preventScroll: true });
        });
        tools.before(open);
      }
    }

    act(actions) {
      if (this.board && actions.screen && Array.isArray(actions.screen.board)) {
        this.board.write(actions.screen.board);
      }
      if (this.board && actions.screen && actions.screen.video) {
        this.board.showVideo(actions.screen.video);
      }
      if (this.board && actions.screen && actions.screen.open) {
        this.board.showPage(actions.screen.open);
      }
      if (this.board && actions.screen && actions.screen.city) {
        this.board.showCity(actions.screen.city);
      }
      const button = this.root.querySelector('.avatar__camera');
      if (actions.camera === 'ask' && button && !this.cameras.size) {
        // Never turns a camera on by itself: it points at the button.
        button.classList.add('avatar__camera--asked');
        this.add(
          'error',
          Drupal.t(
            '@name would like to see. Press "Camera" to show it, if you want to.',
            { '@name': this.settings.label },
          ),
        );
      }
    }

    // The voice.
    setUpMute() {
      const mute = this.root.querySelector('.avatar__mute');
      if (!mute) {
        return;
      }
      if (!('speechSynthesis' in window)) {
        mute.hidden = true;
        return;
      }
      mute.addEventListener('click', () => {
        this.muted = !this.muted;
        mute.setAttribute('aria-pressed', String(this.muted));
        mute.textContent = this.muted ? Drupal.t('Unmute') : Drupal.t('Mute');
        if (this.muted) {
          this.stopSpeaking();
        }
      });
    }

    /**
     * Uses the person's own copy, when it comes after the avatar was drawn.
     *
     * The site sends it in a part of its own (BigPipe streams it a moment
     * after the page), so the rest of the avatar is the same for everyone.
     *
     * @param {object} latest
     *   The avatar's settings as they are now.
     */
    useMine(latest) {
      if (this.mineSeen || !latest || !latest.mineUrl) {
        return;
      }
      this.mineSeen = true;
      this.settings.mine = latest.mine || null;
      this.settings.mineUrl = latest.mineUrl;
      const before = this.look;
      this.look = this.mergedLook();
      this.applySize();
      if (!this.stage) {
        // Not drawn yet: it is drawn with the person's look.
        this.applyCharacter();
      } else if (
        before.character !== this.look.character ||
        before.hidden.join() !== this.look.hidden.join()
      ) {
        this.reloadStage();
      } else if (this.stage.colorParts) {
        this.stage
          .colorParts()
          .forEach(({ part }) =>
            this.stage.setColor(part, this.look.colors[part] || ''),
          );
      }
      const panel = this.root.querySelector('.avatar__settings');
      if (panel && panel.childElementCount) {
        this.fillSettings(panel);
      }
    }

    /**
     * The person's own choices for this avatar, kept in their browser.
     *
     * @return {object}
     *   The size, colors by part and voice name they picked, or nothing.
     */
    ownLook() {
      // Their own copy, kept on their account, comes first.
      if (this.settings.mine && typeof this.settings.mine === 'object') {
        return { ...this.settings.mine };
      }
      try {
        const own = JSON.parse(
          window.localStorage.getItem(`avatar-look-${this.settings.id}`) ||
            '{}',
        );
        return own && typeof own === 'object' ? own : {};
      } catch (error) {
        return {};
      }
    }

    saveOwnLook(own) {
      try {
        window.localStorage.setItem(
          `avatar-look-${this.settings.id}`,
          JSON.stringify(own),
        );
      } catch (error) {
        // A browser that keeps nothing: the choice lasts this visit.
      }
      if (this.settings.mine) {
        this.settings.mine = { ...own };
        this.keepMine();
      }
      this.look = this.mergedLook(own);
    }

    /**
     * Keeps the person's own copy on their account, a moment after a change.
     */
    keepMine() {
      clearTimeout(this.mineTimer);
      this.mineTimer = setTimeout(() => this.sendMine('PUT'), 700);
    }

    /**
     * Sends the person's own copy to their account, or forgets it.
     *
     * @param {string} method
     *   PUT to keep it, DELETE to forget it.
     *
     * @return {Promise}
     *   Resolved when the site has answered.
     */
    async sendMine(method) {
      if (!this.settings.mineUrl) {
        return;
      }
      try {
        const token = await csrfToken(this.settings.tokenUrl);
        const separator = this.settings.mineUrl.includes('?') ? '&' : '?';
        await fetch(`${this.settings.mineUrl}${separator}_format=json`, {
          method,
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': token,
          },
          body: method === 'PUT' ? JSON.stringify(this.settings.mine) : null,
        });
      } catch (error) {
        // Kept in this browser; the account gets it on the next change.
      }
    }

    /**
     * The site's look with the person's own choices on top.
     *
     * @param {object} own
     *   The person's choices, or nothing to read them.
     *
     * @return {object}
     *   The size, colors and voice name to use.
     */
    mergedLook(own = this.ownLook()) {
      const site = this.settings.look || {};
      return {
        size: own.size || site.size || 'medium',
        colors: { ...(site.colors || {}), ...(own.colors || {}) },
        voice: own.voice || '',
        character: own.character || '',
        hidden: Array.isArray(own.hidden) ? own.hidden : [],
      };
    }

    /**
     * Uses the character the person picked, when the site offers it.
     */
    applyCharacter() {
      const list = this.settings.characters || [];
      const picked =
        list.find((one) => one.id === this.look.character) || list[0];
      // Kept on the avatar, not written into its settings: Drupal merges the
      // page's settings again when a part of the page loads, which would put
      // the site's character back.
      if (picked) {
        this.model = picked.model;
        if (this.fallback) {
          this.fallback.src = picked.picture;
        }
      }
    }

    /**
     * Draws the stage again, with the character now picked.
     */
    reloadStage() {
      if (this.stage) {
        this.stage.dispose();
        this.stage = null;
      }
      this.root.classList.remove('avatar--ready');
      this.applyCharacter();
      this.loadStage();
    }

    applySize() {
      const heights = {
        small: 280,
        medium: 420,
        large: 540,
        xl: 660,
        huge: 800,
      };
      this.root.style.setProperty(
        '--avatar-height',
        `${heights[this.look.size] || heights.medium}px`,
      );
      this.root.dataset.avatarSize = this.look.size;
    }

    /**
     * The "Avatar and voice" menu: size, colors and voice, for this person.
     */
    setUpSettings() {
      const toggle = this.root.querySelector('.avatar__settings-toggle');
      const panel = this.root.querySelector('.avatar__settings');
      if (!toggle || !panel) {
        return;
      }
      toggle.addEventListener('click', () => {
        const open = panel.hidden;
        if (open) {
          this.fillSettings(panel);
        }
        panel.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
      });
      panel.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          panel.hidden = true;
          toggle.setAttribute('aria-expanded', 'false');
          toggle.focus();
        }
      });
    }

    fillSettings(panel) {
      const own = this.ownLook();
      const sizes = {
        small: Drupal.t('Small'),
        medium: Drupal.t('Medium'),
        large: Drupal.t('Large'),
        xl: Drupal.t('Very big'),
        huge: Drupal.t('Huge'),
      };
      panel.textContent = '';
      const group = (title) => {
        const box = document.createElement('div');
        box.className = 'avatar__settings-group';
        box.setAttribute('role', 'group');
        box.setAttribute('aria-label', title);
        const head = document.createElement('span');
        head.className = 'avatar__settings-title';
        head.textContent = title;
        box.append(head);
        panel.append(box);
        return box;
      };

      const characters = this.settings.characters || [];
      if (characters.length > 1) {
        const characterBox = group(Drupal.t('Character'));
        characters.forEach((one, i) => {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'avatar__chip avatar__chip--character';
          const picked = this.look.character || characters[0].id;
          chip.setAttribute('aria-pressed', String(picked === one.id));
          const face = document.createElement('img');
          face.src = one.icon;
          face.alt = '';
          face.width = 28;
          face.height = 28;
          chip.append(face, ` ${one.label}`);
          chip.addEventListener('click', () => {
            this.saveOwnLook({
              ...this.ownLook(),
              character: i === 0 ? '' : one.id,
            });
            this.reloadStage();
            // The parts to color are the new character's: fill the menu again
            // once it is drawn.
            setTimeout(() => this.fillSettings(panel), 1500);
          });
          characterBox.append(chip);
        });
      }

      const sizeBox = group(Drupal.t('Size'));
      Object.entries(sizes).forEach(([key, name]) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'avatar__chip';
        chip.textContent = name;
        chip.setAttribute('aria-pressed', String(this.look.size === key));
        chip.addEventListener('click', () => {
          this.saveOwnLook({ ...this.ownLook(), size: key });
          this.applySize();
          sizeBox
            .querySelectorAll('.avatar__chip')
            .forEach((other) =>
              other.setAttribute('aria-pressed', String(other === chip)),
            );
        });
        sizeBox.append(chip);
      });

      if (this.stage && this.stage.colorParts) {
        const colorBox = group(Drupal.t('Colors'));
        this.stage.colorParts().forEach(({ part, hex }) => {
          const label = document.createElement('label');
          label.className = 'avatar__color';
          const input = document.createElement('input');
          input.type = 'color';
          input.value = this.look.colors[part] || hex;
          input.addEventListener('input', () => {
            this.stage.setColor(part, input.value);
          });
          input.addEventListener('change', () => {
            const mine = this.ownLook();
            this.saveOwnLook({
              ...mine,
              colors: { ...(mine.colors || {}), [part]: input.value },
            });
          });
          // "SkinDeep" reads "Skin deep".
          const words = part.replace(
            /([a-z])([A-Z])/g,
            (m, a, b) => `${a} ${b.toLowerCase()}`,
          );
          input.setAttribute('aria-label', words);
          label.append(input, ` ${words}`);
          colorBox.append(label);
        });
      }

      // What the character wears or carries, to show or hide.
      if (this.stage && this.stage.hideableParts) {
        const parts = this.stage.hideableParts();
        if (parts.length) {
          const showBox = group(Drupal.t('Show'));
          parts.forEach((part) => {
            const label = document.createElement('label');
            label.className = 'avatar__show';
            const box = document.createElement('input');
            box.type = 'checkbox';
            box.checked = !this.look.hidden.includes(part);
            box.addEventListener('change', () => {
              this.stage.setShown(part, box.checked);
              const mine = this.ownLook();
              const hidden = (mine.hidden || []).filter((p) => p !== part);
              if (!box.checked) {
                hidden.push(part);
              }
              this.saveOwnLook({ ...mine, hidden });
            });
            const words = part.replace(
              /([a-z])([A-Z])/g,
              (m, a, b) => `${a} ${b.toLowerCase()}`,
            );
            label.append(box, ` ${words}`);
            showBox.append(label);
          });
        }
      }

      if ('speechSynthesis' in window) {
        const voiceBox = group(Drupal.t('Voice'));
        const select = document.createElement('select');
        select.className = 'avatar__voice form-select';
        select.setAttribute('aria-label', Drupal.t('Voice'));
        const site = document.createElement('option');
        site.value = '';
        site.textContent = Drupal.t("The site's voice");
        select.append(site);
        window.speechSynthesis.getVoices().forEach((voice) => {
          const option = document.createElement('option');
          option.value = voice.name;
          option.textContent = `${voice.name} (${voice.lang})`;
          select.append(option);
        });
        select.value = own.voice || '';
        select.addEventListener('change', () => {
          this.saveOwnLook({ ...this.ownLook(), voice: select.value });
          this.speak(Drupal.t('This is my voice now.'));
        });
        voiceBox.append(select);
      }

      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'avatar__settings-reset button button--small';
      reset.textContent = Drupal.t("Back to the site's look");
      // Make it theirs: a copy on their account, which they go on changing.
      if (this.settings.mineUrl && !this.settings.mine) {
        const keep = document.createElement('button');
        keep.type = 'button';
        keep.className = 'avatar__make-mine button button--small';
        keep.textContent = Drupal.t('Make it mine');
        keep.addEventListener('click', async () => {
          this.settings.mine = { ...this.ownLook() };
          await this.sendMine('PUT');
          this.fillSettings(panel);
        });
        panel.append(keep);
      } else if (this.settings.mine) {
        const note = document.createElement('p');
        note.className = 'avatar__mine-note';
        note.textContent = Drupal.t(
          'This avatar is yours: your changes follow you to every device.',
        );
        panel.append(note);
      }

      reset.addEventListener('click', () => {
        const hadCharacter = Boolean(this.look.character);
        const hadHidden = this.look.hidden.length > 0;
        if (this.settings.mine) {
          this.settings.mine = null;
          clearTimeout(this.mineTimer);
          this.sendMine('DELETE');
        }
        this.saveOwnLook({});
        if (hadHidden && !hadCharacter && this.stage && this.stage.setShown) {
          this.stage.hideableParts().forEach((part) => {
            this.stage.setShown(part, true);
          });
        }
        this.applySize();
        if (hadCharacter) {
          this.reloadStage();
        }
        if (this.stage && this.stage.colorParts) {
          this.stage
            .colorParts()
            .forEach(({ part }) =>
              this.stage.setColor(part, this.look.colors[part] || ''),
            );
        }
        this.fillSettings(panel);
      });
      panel.append(reset);
    }

    pickVoice() {
      const voices = window.speechSynthesis.getVoices();
      const wanted = this.look.voice
        ? { ...this.settings.voice, name: this.look.voice }
        : this.settings.voice || {};
      if (wanted.name) {
        const named = voices.find((voice) => voice.name === wanted.name);
        if (named) {
          return named;
        }
      }
      const lang = (wanted.langcode || 'en').toLowerCase();
      return (
        voices.find((voice) => voice.lang.toLowerCase() === lang) ||
        voices.find((voice) =>
          voice.lang.toLowerCase().startsWith(lang.split('-')[0]),
        ) ||
        null
      );
    }

    speak(text) {
      if (
        !this.abilities.speaking ||
        this.muted ||
        !text ||
        !('speechSynthesis' in window)
      ) {
        return;
      }
      const voice = this.settings.voice || {};
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = voice.langcode || 'en';
      utterance.rate = voice.rate || 1;
      utterance.pitch = voice.pitch === undefined ? 1 : voice.pitch;
      const chosen = this.pickVoice();
      if (chosen) {
        utterance.voice = chosen;
      }
      utterance.onstart = () => {
        this.speaking = true;
        if (this.stage) {
          this.stage.talking(true);
        }
      };
      utterance.onboundary = (event) => {
        if (event.name && event.name !== 'word') {
          return;
        }
        this.mouthWord(
          text.substr(event.charIndex, event.charLength || 8),
          utterance.rate,
        );
      };
      const done = () => {
        if (this.stage) {
          this.stage.talking(false);
        }
        // A moment's grace, so keep listening does not hear the last word.
        setTimeout(() => {
          this.speaking = false;
        }, 400);
      };
      utterance.onend = done;
      utterance.onerror = done;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    }

    mouthWord(word, rate) {
      if (!this.stage) {
        return;
      }
      const step = 110 / (rate || 1);
      [...word.toLowerCase()]
        .map((letter) => VOWELS[letter])
        .filter(Boolean)
        .slice(0, 6)
        .forEach((shape, i) =>
          setTimeout(() => this.stage && this.stage.mouth(shape), i * step),
        );
    }

    stopSpeaking() {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (this.stage) {
        this.stage.talking(false);
      }
    }

    // The microphone, heard by Drupal.AvatarEar.
    setUpMicrophone() {
      this.micButton = this.root.querySelector('.avatar__mic');
      this.listenButton = this.root.querySelector('.avatar__listen');
      this.wakeButton = this.root.querySelector('.avatar__wake');
      const buttons = [
        this.micButton,
        this.listenButton,
        this.wakeButton,
      ].filter(Boolean);
      if (!buttons.length) {
        return;
      }
      if (!Drupal.AvatarEar || !Drupal.AvatarEar.supported) {
        buttons.forEach((button) => {
          button.disabled = true;
          button.title = Drupal.t('This browser cannot recognize speech.');
        });
        return;
      }
      const names = [this.settings.label]
        .concat(String(this.abilities.wake_names || '').split(','))
        .map((name) => name.trim())
        .filter(Boolean);
      this.ear = new Drupal.AvatarEar({
        lang:
          (this.settings.voice && this.settings.voice.langcode) ||
          document.documentElement.lang ||
          'en',
        names,
        pauseMs: this.abilities.pause_ms,
        busy: () => this.speaking || this.busy,
        onInterim: (text, mode) => {
          if (mode === 'hold' || mode === 'releasing') {
            this.input.value = text;
          }
        },
        onPhrase: (text, mode) => {
          if (mode === 'hold') {
            this.input.value = '';
          }
          this.send(text);
        },
        onCalled: () => {
          this.setState(Drupal.t('Yes? I am listening.'));
          if (this.stage) {
            this.stage.gesture('nod');
          }
        },
        onState: (mode) => this.micOn(mode),
        onBlocked: () => {
          this.micOn('');
          this.add(
            'error',
            Drupal.t(
              'The microphone is blocked. Allow it for this site in the address bar of the browser, then press the button again.',
            ),
          );
        },
      });

      const mic = this.micButton;
      if (mic) {
        mic.addEventListener('pointerdown', (event) => {
          event.preventDefault();
          if (mic.setPointerCapture) {
            mic.setPointerCapture(event.pointerId);
          }
          this.stopSpeaking();
          this.ear.hold();
        });
        const release = () => this.ear.release();
        mic.addEventListener('pointerup', release);
        mic.addEventListener('pointercancel', release);
        mic.addEventListener('keydown', (event) => {
          if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
            event.preventDefault();
            this.stopSpeaking();
            this.ear.hold();
          }
        });
        mic.addEventListener('keyup', (event) => {
          if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            release();
          }
        });
      }
      if (this.listenButton) {
        this.listenButton.addEventListener('click', () =>
          this.ear.keep(this.ear.mode !== 'keep'),
        );
      }
      if (this.wakeButton) {
        this.wakeButton.addEventListener('click', () =>
          this.ear.wake(this.ear.mode !== 'wake'),
        );
      }
      // Hold Space anywhere on the page to talk, when no field, link, control
      // or dialog has the focus. The first avatar of the page answers it.
      if (mic && this.abilities.space_to_talk) {
        const typing = (target) =>
          target &&
          (target.isContentEditable ||
            (target.closest &&
              target.closest(
                ':is(input,textarea,select,button,a,summary,[role],[contenteditable],deep-chat,dialog)',
              )));
        const first = () =>
          document.querySelector('.avatar[data-avatar-id] .avatar__mic') ===
          mic;
        document.addEventListener('keydown', (event) => {
          if (
            event.code === 'Space' &&
            !event.repeat &&
            !typing(event.target) &&
            first()
          ) {
            event.preventDefault();
            this.stopSpeaking();
            this.ear.hold();
          }
        });
        document.addEventListener('keyup', (event) => {
          if (event.code === 'Space' && !typing(event.target) && first()) {
            event.preventDefault();
            this.ear.release();
          }
        });
      }
    }

    /**
     * Shows which way the microphone is on.
     *
     * @param {string} mode
     *   hold, releasing, keep, wake, or '' when it is off.
     */
    micOn(mode) {
      const on = Boolean(mode);
      this.root.classList.toggle('avatar--listening', on);
      this.root.dataset.ear = mode || '';
      if (this.micButton) {
        this.micButton.setAttribute(
          'aria-pressed',
          String(mode === 'hold' || mode === 'releasing'),
        );
      }
      if (this.listenButton) {
        this.listenButton.setAttribute('aria-pressed', String(mode === 'keep'));
      }
      if (this.wakeButton) {
        this.wakeButton.setAttribute('aria-pressed', String(mode === 'wake'));
      }
      const states = {
        hold: Drupal.t('Listening…'),
        releasing: Drupal.t('Listening…'),
        keep: Drupal.t('Listening…'),
        wake: Drupal.t('Listening for “@name”…', {
          '@name': this.settings.label,
        }),
      };
      this.setState(states[mode] || '');
      if (this.stage) {
        this.stage.listening(on);
      }
    }

    // The cameras.
    setUpCameras() {
      this.cameraBox = this.root.querySelector('.avatar__cameras');
      this.cameraButton = this.root.querySelector('.avatar__camera');
      this.lookButton = this.root.querySelector('.avatar__look');
      if (!this.cameraButton || !this.cameraBox) {
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        this.cameraButton.disabled = true;
        this.cameraButton.title = Drupal.t(
          'This browser has no camera access.',
        );
        return;
      }
      this.choice = this.cameraBox.querySelector('.avatar__camera-choice');
      this.choiceList = this.cameraBox.querySelector('.avatar__camera-list');
      this.feeds = this.cameraBox.querySelector('.avatar__camera-feeds');
      this.cameraButton.addEventListener('click', () => {
        this.cameraButton.classList.remove('avatar__camera--asked');
        if (this.cameras.size) {
          this.stopCameras();
        } else {
          this.chooseCameras();
        }
      });
      this.cameraBox
        .querySelector('.avatar__camera-start')
        .addEventListener('click', () => this.startChosen());
      this.cameraBox
        .querySelector('.avatar__camera-cancel')
        .addEventListener('click', () => {
          this.choice.hidden = true;
          this.camerasChanged();
        });
      this.choiceList.addEventListener('change', () => this.limitChoice());
      if (this.lookButton) {
        this.lookButton.addEventListener('click', () =>
          this.send(this.input.value || Drupal.t('Look at this.'), {
            look: true,
          }),
        );
      }
    }

    async chooseCameras() {
      let probe;
      try {
        // The browser asks the person first.
        probe = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      } catch (error) {
        this.add(
          'error',
          error.name === 'NotAllowedError'
            ? Drupal.t('The camera was not allowed.')
            : Drupal.t('No camera was found.'),
        );
        return;
      }
      const devices = (await navigator.mediaDevices.enumerateDevices()).filter(
        (device) => device.kind === 'videoinput',
      );
      const most = Math.max(1, this.abilities.cameras || 1);
      if (devices.length <= 1 || most === 1) {
        const track = probe.getVideoTracks()[0];
        this.addCamera(
          probe,
          (track && track.label) || Drupal.t('Camera'),
          (track && track.getSettings().deviceId) || 'camera',
        );
        this.camerasChanged();
        return;
      }
      probe.getTracks().forEach((track) => track.stop());
      this.choiceList.textContent = '';
      devices.forEach((device, i) => {
        const id = `${this.root.id}-camera-${i}`;
        const label = document.createElement('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.id = id;
        box.value = device.deviceId;
        box.dataset.label =
          device.label || Drupal.t('Camera @number', { '@number': i + 1 });
        box.checked = i === 0;
        label.htmlFor = id;
        label.append(box, ` ${box.dataset.label}`);
        this.choiceList.append(label);
      });
      this.limitChoice();
      this.cameraBox.hidden = false;
      this.choice.hidden = false;
      this.choiceList.querySelector('input').focus();
    }

    limitChoice() {
      const most = Math.max(1, this.abilities.cameras || 1);
      const boxes = [...this.choiceList.querySelectorAll('input')];
      const chosen = boxes.filter((box) => box.checked).length;
      boxes.forEach((box) => {
        box.disabled = !box.checked && chosen >= most;
      });
    }

    async startChosen() {
      const boxes = [...this.choiceList.querySelectorAll('input:checked')];
      this.choice.hidden = true;
      // One at a time: some devices refuse two cameras opened together.
      await boxes.reduce(
        (previous, box) =>
          previous.then(() =>
            navigator.mediaDevices
              .getUserMedia({
                video: {
                  deviceId: { exact: box.value },
                  width: { ideal: 1280 },
                  height: { ideal: 720 },
                },
                audio: false,
              })
              .then((stream) =>
                this.addCamera(stream, box.dataset.label, box.value),
              )
              .catch(() => {
                this.add(
                  'error',
                  Drupal.t('@camera could not start.', {
                    '@camera': box.dataset.label,
                  }),
                );
              }),
          ),
        Promise.resolve(),
      );
      this.camerasChanged();
    }

    addCamera(stream, label, id) {
      const tile = document.createElement('figure');
      tile.className = 'avatar__feed';
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.srcObject = stream;
      const badge = document.createElement('figcaption');
      badge.className = 'avatar__badge';
      badge.textContent = Drupal.t('Camera on: @label', { '@label': label });
      const off = document.createElement('button');
      off.type = 'button';
      off.className = 'avatar__feed-off button button--small';
      off.textContent = Drupal.t('Turn off');
      off.addEventListener('click', () => this.stopCamera(id));
      badge.append(' ', off);
      tile.append(video, badge);
      this.feeds.append(tile);
      stream
        .getVideoTracks()
        .forEach((track) =>
          track.addEventListener('ended', () => this.stopCamera(id)),
        );
      this.cameras.set(id, { stream, video, tile, label });
      video.play().catch(() => {});
    }

    stopCamera(id) {
      const camera = this.cameras.get(id);
      if (!camera) {
        return;
      }
      camera.stream.getTracks().forEach((track) => track.stop());
      camera.video.srcObject = null;
      camera.tile.remove();
      this.cameras.delete(id);
      this.camerasChanged();
    }

    stopCameras() {
      [...this.cameras.keys()].forEach((id) => this.stopCamera(id));
    }

    camerasChanged() {
      if (!this.cameraButton) {
        return;
      }
      const on = this.cameras.size > 0;
      this.cameraBox.hidden = !on && this.choice.hidden;
      this.cameraButton.setAttribute('aria-pressed', String(on));
      this.cameraButton.textContent = on
        ? Drupal.t('Camera off')
        : Drupal.t('Camera');
      this.root.classList.toggle('avatar--seeing', on);
      if (this.lookButton) {
        this.lookButton.hidden =
          !on || this.abilities.camera_send === 'each_message';
      }
      this.setState(on ? Drupal.t('Camera on') : '');
    }

    /**
     * Takes one still from each camera that is on, when one should go.
     *
     * @param {boolean} look
     *   TRUE when the person pressed "Look".
     *
     * @return {string[]}
     *   JPEG data URLs, at most 640 pixels wide.
     */
    pictures(look) {
      if (
        !this.cameras.size ||
        (!look && this.abilities.camera_send !== 'each_message')
      ) {
        return [];
      }
      const stills = [];
      this.cameras.forEach((camera) => {
        const { video, tile } = camera;
        if (!video.videoWidth) {
          return;
        }
        const width = Math.min(640, video.videoWidth);
        const height = Math.round(
          (video.videoHeight / video.videoWidth) * width,
        );
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(video, 0, 0, width, height);
        stills.push(canvas.toDataURL('image/jpeg', 0.72));
        // A flash on the tile: the person sees the moment that was sent.
        tile.classList.remove('avatar__feed--flash');
        // eslint-disable-next-line no-void
        void tile.offsetWidth;
        tile.classList.add('avatar__feed--flash');
      });
      return stills.slice(0, Math.max(1, this.abilities.cameras || 1));
    }

    /**
     * Turns everything off: cameras, the microphone and the voice.
     */
    pause() {
      this.stopCameras();
      if (this.ear) {
        this.ear.stop();
      }
      this.stopSpeaking();
    }
  }

  /**
   * Starts each avatar on the page.
   *
   * @type {Drupal~behavior}
   */
  Drupal.behaviors.avatar = {
    attach(context, settings) {
      // A page shown inside an avatar's browser does not start avatars of its
      // own: the avatar would appear inside its own screen.
      if (window.self !== window.top) {
        once('avatar-framed', '.avatar[data-avatar-id]', context).forEach(
          (root) => {
            root.hidden = true;
          },
        );
        return;
      }
      const avatars = (settings.avatar && settings.avatar.avatars) || {};
      once('avatar', '.avatar[data-avatar-id]', context).forEach((root) => {
        const avatar = avatars[root.dataset.avatarId];
        if (avatar) {
          root.avatarConversation = new AvatarConversation(root, avatar);
        }
      });
      // The person's own copy comes in a part of its own: the avatars already
      // drawn take it up.
      document.querySelectorAll('.avatar[data-avatar-id]').forEach((root) => {
        if (root.avatarConversation && avatars[root.dataset.avatarId]) {
          root.avatarConversation.useMine(avatars[root.dataset.avatarId]);
        }
      });
    },
    detach(context, settings, trigger) {
      if (trigger !== 'unload') {
        return;
      }
      once
        .remove('avatar', '.avatar[data-avatar-id]', context)
        .forEach((root) => {
          if (root.avatarConversation) {
            root.avatarConversation.pause();
          }
        });
    },
  };
})(Drupal, drupalSettings, once);
