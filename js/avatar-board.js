/**
 * @param Drupal
 * @file
 * The board beside an avatar: the avatar writes on it, a person draws on it.
 *
 * The avatar's mind writes a line with "BOARD: <text>" in its answer; the
 * lines appear one by one. A person draws with a mouse, a finger or a pen,
 * and the drawing goes with their next message, as a picture.
 */

((Drupal) => {
  /**
   * The pen's colors: the board's ink first.
   */
  const INKS = ['#1f2a44', '#2563eb', '#e0649a', '#16a34a', '#ea580c'];

  /**
   * Whether the person asked for less motion.
   *
   * @return {boolean}
   *   TRUE to show things at once.
   */
  const still = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /**
   * Whether an address is a path of this site, or an https address.
   *
   * The site checks every address before it comes here; this is a second
   * look, so nothing else ever loads in a frame.
   *
   * @param {string} url
   *   The address.
   * @param {boolean} sameSiteOnly
   *   Whether only this site's paths are allowed.
   *
   * @return {URL|null}
   *   The address, or null.
   */
  function checked(url, sameSiteOnly = false) {
    if (typeof url !== 'string' || url.includes('\\') || url.startsWith('//')) {
      return null;
    }
    let address;
    try {
      address = new URL(url, window.location.href);
    } catch (error) {
      return null;
    }
    if (url.startsWith('/') && !url.startsWith('//')) {
      return address.origin === window.location.origin ? address : null;
    }
    return !sameSiteOnly && address.protocol === 'https:' ? address : null;
  }

  /**
   * Whether a player address is YouTube's private player or Vimeo's.
   *
   * @param {object} video
   *   kind and src.
   *
   * @return {boolean}
   *   Whether it may play.
   */
  function playable(video) {
    if (video.kind === 'file') {
      return checked(video.src, true) !== null;
    }
    const address = checked(video.src);
    return (
      address !== null &&
      ['www.youtube-nocookie.com', 'player.vimeo.com'].includes(address.host)
    );
  }

  /**
   * The board of one avatar.
   */
  class AvatarBoard {
    /**
     * Builds the board in a container.
     *
     * @param {HTMLElement} root
     *   The element to fill.
     * @param {string} label
     *   The avatar's name.
     * @param {object} options
     *   draw: FALSE for a screen that only plays videos. onToggle: a function
     *   called with TRUE when the board shows and FALSE when it hides.
     */
    constructor(root, label, options = {}) {
      this.label = label;
      this.drawing = options.draw !== false;
      this.mapSettings = options.map || null;
      this.root = root;
      this.root.classList.add('avatar-board');
      this.root.setAttribute('role', 'region');
      this.root.setAttribute(
        'aria-label',
        Drupal.t("@name's board", { '@name': label }),
      );
      [this.ink] = INKS;
      this.strokes = [];
      this.dirty = false;
      // Counts the changes to the drawing, so a reply only marks as sent
      // the drawing that went with its message.
      this.changes = 0;
      this.taken = -1;
      // Told when the board shows or hides, such as to keep a button in step.
      this.onToggle = options.onToggle || (() => {});
      this.root.innerHTML = `
        <div class="avatar-board__city" hidden>
          <div class="avatar-board__bar">
            <strong class="avatar-board__city-name"></strong>
            <button type="button" class="avatar-board__leave button button--small"></button>
          </div>
          <div class="avatar-board__map"></div>
        </div>
        <div class="avatar-board__browser" hidden>
          <div class="avatar-board__bar">
            <button type="button" class="avatar-board__prev button button--small"></button>
            <button type="button" class="avatar-board__next button button--small"></button>
            <span class="avatar-board__address"></span>
            <a class="avatar-board__tab button button--small" target="_blank" rel="noopener"></a>
            <button type="button" class="avatar-board__shut button button--small"></button>
          </div>
          <div class="avatar-board__window"></div>
          <p class="avatar-board__note"></p>
        </div>
        <div class="avatar-board__player" hidden>
          <div class="avatar-board__frame"></div>
          <button type="button" class="avatar-board__back button button--small"></button>
        </div>
        <div class="avatar-board__surface">
          <ol class="avatar-board__lines" aria-live="polite"></ol>
          <canvas class="avatar-board__canvas"></canvas>
        </div>
        <div class="avatar-board__tools">
          <span class="avatar-board__inks" role="group"></span>
          <button type="button" class="avatar-board__undo button button--small"></button>
          <button type="button" class="avatar-board__wipe button button--small"></button>
          <span class="avatar-board__hint"></span>
        </div>`;
      this.lines = root.querySelector('.avatar-board__lines');
      this.canvas = root.querySelector('.avatar-board__canvas');
      this.canvas.setAttribute(
        'aria-label',
        Drupal.t('Drawing space: your drawing goes with your next message'),
      );
      this.hint = root.querySelector('.avatar-board__hint');
      this.hint.textContent = Drupal.t(
        'Draw here: your drawing goes with your next message.',
      );
      const inks = root.querySelector('.avatar-board__inks');
      inks.setAttribute('aria-label', Drupal.t('Pen color'));
      // The names of the colors of INKS, in the same order.
      const names = [
        Drupal.t('Dark blue'),
        Drupal.t('Blue'),
        Drupal.t('Pink'),
        Drupal.t('Green'),
        Drupal.t('Orange'),
      ];
      INKS.forEach((color, i) => {
        const swatch = document.createElement('button');
        swatch.type = 'button';
        swatch.className = 'avatar-board__ink';
        swatch.style.background = color;
        swatch.setAttribute('aria-label', names[i]);
        swatch.setAttribute('aria-pressed', String(i === 0));
        swatch.addEventListener('click', () => {
          this.ink = color;
          inks.querySelectorAll('button').forEach((b) => {
            b.setAttribute('aria-pressed', String(b === swatch));
          });
        });
        inks.append(swatch);
      });
      const undo = root.querySelector('.avatar-board__undo');
      undo.textContent = Drupal.t('Undo');
      undo.addEventListener('click', () => {
        this.strokes.pop();
        this.dirty = this.strokes.length > 0;
        this.changes += 1;
        this.paint();
      });
      const wipe = root.querySelector('.avatar-board__wipe');
      wipe.textContent = Drupal.t('Wipe');
      wipe.addEventListener('click', () => this.wipe());
      this.player = root.querySelector('.avatar-board__player');
      this.browser = root.querySelector('.avatar-board__browser');
      this.city = root.querySelector('.avatar-board__city');
      const leave = root.querySelector('.avatar-board__leave');
      leave.textContent = this.drawing
        ? Drupal.t('Back to the board')
        : Drupal.t('Close the map');
      leave.addEventListener('click', () => this.closeCity());
      this.pages = [];
      this.at = -1;
      const prev = root.querySelector('.avatar-board__prev');
      prev.textContent = Drupal.t('Back');
      prev.addEventListener('click', () => this.go(this.at - 1));
      const next = root.querySelector('.avatar-board__next');
      next.textContent = Drupal.t('Forward');
      next.addEventListener('click', () => this.go(this.at + 1));
      root.querySelector('.avatar-board__tab').textContent =
        Drupal.t('Open in a new tab');
      const shut = root.querySelector('.avatar-board__shut');
      shut.textContent = this.drawing
        ? Drupal.t('Back to the board')
        : Drupal.t('Close the page');
      shut.addEventListener('click', () => this.closePage());
      root.querySelector('.avatar-board__note').textContent = Drupal.t(
        'If the page stays empty, that site does not let itself be shown here: open it in a new tab.',
      );
      const back = root.querySelector('.avatar-board__back');
      back.textContent = this.drawing
        ? Drupal.t('Back to the board')
        : Drupal.t('Close the video');
      back.addEventListener('click', () => this.closeVideo());
      if (!this.drawing) {
        root.querySelector('.avatar-board__surface').hidden = true;
        root.querySelector('.avatar-board__tools').hidden = true;
      }
      this.setUpPen();
      new ResizeObserver(() => this.fit()).observe(this.canvas);
    }

    /**
     * Plays a video on the screen.
     *
     * @param {object} video
     *   kind (youtube, vimeo or file) and src, as the site checked them.
     */
    showVideo(video) {
      if (!video || !video.src || !playable(video)) {
        return;
      }
      if (this.browser && !this.browser.hidden) {
        this.closePage(true);
      }
      if (this.city && !this.city.hidden) {
        this.closeCity(true);
      }
      const frame = this.player.querySelector('.avatar-board__frame');
      frame.textContent = '';
      let media;
      if (video.kind === 'file') {
        media = document.createElement('video');
        media.controls = true;
        media.preload = 'metadata';
        media.src = video.src;
      } else {
        media = document.createElement('iframe');
        media.src = video.src;
        media.allow =
          'accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen';
        media.allowFullscreen = true;
        media.referrerPolicy = 'strict-origin-when-cross-origin';
        media.loading = 'lazy';
      }
      media.className = 'avatar-board__media';
      media.title = Drupal.t('A video @name is showing', {
        '@name': this.label,
      });
      frame.append(media);
      this.player.hidden = false;
      this.root.classList.add('avatar-board--video');
      this.open();
      Drupal.announce(
        Drupal.t('@name is showing a video on the board.', {
          '@name': this.label,
        }),
      );
    }

    /**
     * Loads the 3D map's script and stylesheet, once a page.
     *
     * @return {Promise}
     *   Resolved with maplibregl.
     */
    loadMap() {
      if (window.maplibregl) {
        return Promise.resolve(window.maplibregl);
      }
      if (!AvatarBoard.mapLoading) {
        const { js, css } = this.mapSettings;
        AvatarBoard.mapLoading = new Promise((resolve, reject) => {
          const sheet = document.createElement('link');
          sheet.rel = 'stylesheet';
          sheet.href = css;
          document.head.append(sheet);
          const script = document.createElement('script');
          script.src = js;
          script.onload = () => resolve(window.maplibregl);
          script.onerror = reject;
          document.head.append(script);
        });
      }
      return AvatarBoard.mapLoading;
    }

    /**
     * Flies to a city in 3D.
     *
     * @param {object} city
     *   name, lat, lon, zoom and bearing, from the site's list.
     */
    async showCity(city) {
      if (!city || !this.mapSettings) {
        return;
      }
      this.closeVideo(true);
      if (this.browser && !this.browser.hidden) {
        this.closePage(true);
      }
      this.city.querySelector('.avatar-board__city-name').textContent =
        city.name;
      this.city.hidden = false;
      this.root.classList.add('avatar-board--city');
      this.open();
      Drupal.announce(
        Drupal.t('@name is showing a 3D map of @city on the board.', {
          '@name': this.label,
          '@city': city.name,
        }),
      );
      let maplibre;
      try {
        maplibre = await this.loadMap();
      } catch (error) {
        this.city.querySelector('.avatar-board__city-name').textContent =
          Drupal.t('The map could not load.');
        return;
      }
      const target = {
        center: [city.lon, city.lat],
        zoom: city.zoom,
        pitch: 62,
        bearing: city.bearing,
      };
      if (!this.map) {
        const box = this.city.querySelector('.avatar-board__map');
        this.map = new maplibre.Map({
          container: box,
          style: this.mapSettings.style,
          center: target.center,
          zoom: Math.max(2, city.zoom - 6),
          pitch: 0,
          attributionControl: { compact: true },
        });
        this.map.addControl(
          new maplibre.NavigationControl({ visualizePitch: true }),
        );
        box.setAttribute('role', 'img');
        await new Promise((resolve) => {
          this.map.once('load', resolve);
        });
      }
      this.city
        .querySelector('.avatar-board__map')
        .setAttribute(
          'aria-label',
          Drupal.t('A 3D map of @city', { '@city': city.name }),
        );
      this.map.resize();
      if (still()) {
        this.map.jumpTo(target);
      } else {
        this.map.flyTo({ ...target, duration: 6000, essential: true });
      }
    }

    /**
     * Closes the map: back to the board, or closes a map-only screen.
     * @param keep
     */
    closeCity(keep = false) {
      this.city.hidden = true;
      this.root.classList.remove('avatar-board--city');
      if (!this.drawing && !keep) {
        this.hide();
      }
    }

    /**
     * Opens a page in the screen's browser.
     *
     * @param {string} url
     *   A page the site allowed: a path of this site or an https address.
     */
    showPage(url) {
      if (!checked(url)) {
        return;
      }
      this.closeVideo(true);
      if (this.city && !this.city.hidden) {
        this.closeCity(true);
      }
      this.pages = this.pages.slice(0, this.at + 1);
      this.pages.push(url);
      this.go(this.pages.length - 1);
      Drupal.announce(
        Drupal.t('@name opened a page on the board.', { '@name': this.label }),
      );
    }

    /**
     * Shows the n-th page the avatar opened.
     *
     * @param {number} n
     *   Its place in the list.
     */
    go(n) {
      if (n < 0 || n >= this.pages.length) {
        return;
      }
      this.at = n;
      const url = this.pages[n];
      const view = this.browser.querySelector('.avatar-board__window');
      view.textContent = '';
      const frame = document.createElement('iframe');
      frame.className = 'avatar-board__page';
      frame.src = url;
      frame.title = Drupal.t('A page @name opened', { '@name': this.label });
      // A page of this site keeps the person signed in, so it runs as this
      // site: the site only opens its own pages that do not sign out, edit,
      // delete or administer. A page of another site runs in a sandbox of its
      // own, apart from this one. No page may move the site itself.
      const own = checked(url, true) !== null;
      frame.sandbox = own
        ? 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox'
        : 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox';
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.loading = 'lazy';
      view.append(frame);
      const shown = new URL(url, window.location.href);
      this.browser.querySelector('.avatar-board__address').textContent =
        shown.origin === window.location.origin
          ? shown.pathname + shown.search
          : shown.href;
      this.browser.querySelector('.avatar-board__tab').href = shown.href;
      this.browser.querySelector('.avatar-board__note').hidden =
        shown.origin === window.location.origin;
      this.browser.querySelector('.avatar-board__prev').disabled = n === 0;
      this.browser.querySelector('.avatar-board__next').disabled =
        n === this.pages.length - 1;
      this.browser.hidden = false;
      this.root.classList.add('avatar-board--page');
      this.open();
    }

    /**
     * Closes the browser: back to the board, or closes a page-only screen.
     * @param keep
     */
    closePage(keep = false) {
      this.browser.querySelector('.avatar-board__window').textContent = '';
      this.browser.hidden = true;
      this.root.classList.remove('avatar-board--page');
      if (!this.drawing && !keep) {
        this.hide();
      }
    }

    /**
     * Stops the video and shows the board again, or closes a video screen.
     *
     * @param {boolean} keep
     *   TRUE to keep the screen open, for what shows next.
     */
    closeVideo(keep = false) {
      this.player.querySelector('.avatar-board__frame').textContent = '';
      this.player.hidden = true;
      this.root.classList.remove('avatar-board--video');
      if (!this.drawing && !keep) {
        this.hide();
      }
    }

    /**
     * Shows the board.
     */
    open() {
      this.root.hidden = false;
      this.root.closest('.avatar')?.classList.add('avatar--board-open');
      this.fit();
      this.onToggle(true);
    }

    /**
     * Hides the board.
     */
    hide() {
      this.root.hidden = true;
      this.root.closest('.avatar')?.classList.remove('avatar--board-open');
      this.onToggle(false);
    }

    /**
     * Writes lines on the board, one by one.
     *
     * @param {string[]} lines
     *   What the avatar writes.
     */
    write(lines) {
      this.open();
      this.lines.textContent = '';
      lines.forEach((text, i) => {
        const item = document.createElement('li');
        item.className = 'avatar-board__line';
        item.textContent = text;
        if (!still()) {
          item.style.animationDelay = `${i * 0.45}s`;
          item.classList.add('avatar-board__line--in');
        }
        this.lines.append(item);
      });
    }

    /**
     * Clears the board: the avatar's lines and the drawing.
     */
    wipe() {
      this.lines.textContent = '';
      this.strokes = [];
      this.dirty = false;
      this.changes += 1;
      this.paint();
    }

    /**
     * Sizes the drawing to the board, keeping what is drawn.
     */
    fit() {
      const box = this.canvas.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      this.canvas.width = Math.max(1, Math.round(box.width * ratio));
      this.canvas.height = Math.max(1, Math.round(box.height * ratio));
      this.paint();
    }

    /**
     * Draws every stroke again.
     */
    paint() {
      const ctx = this.canvas.getContext('2d');
      const { width, height } = this.canvas;
      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      this.strokes.forEach((stroke) => {
        ctx.strokeStyle = stroke.ink;
        ctx.lineWidth = 4 * (window.devicePixelRatio || 1);
        ctx.beginPath();
        stroke.points.forEach(([x, y], i) => {
          const px = x * width;
          const py = y * height;
          if (i === 0) {
            ctx.moveTo(px, py);
          } else {
            ctx.lineTo(px, py);
          }
        });
        ctx.stroke();
      });
    }

    /**
     * Lets a mouse, a finger or a pen draw on the board.
     */
    setUpPen() {
      const at = (event) => {
        const box = this.canvas.getBoundingClientRect();
        return [
          (event.clientX - box.left) / box.width,
          (event.clientY - box.top) / box.height,
        ];
      };
      this.canvas.addEventListener('pointerdown', (event) => {
        this.canvas.setPointerCapture(event.pointerId);
        this.stroke = { ink: this.ink, points: [at(event)] };
        this.strokes.push(this.stroke);
        this.dirty = true;
        this.changes += 1;
        this.root.classList.remove('avatar-board--sent');
      });
      this.canvas.addEventListener('pointermove', (event) => {
        if (this.stroke) {
          this.stroke.points.push(at(event));
          this.paint();
        }
      });
      const end = () => {
        this.stroke = null;
      };
      this.canvas.addEventListener('pointerup', end);
      this.canvas.addEventListener('pointercancel', end);
    }

    /**
     * Takes the drawing to send: a PNG data URL, or an empty string.
     *
     * It stays on the board as not sent until confirmDrawing() is called, so
     * a message that fails to go out can take it again.
     *
     * @return {string}
     *   The drawing on white, at most 1024 pixels wide.
     */
    takeDrawing() {
      if (!this.dirty || !this.strokes.length) {
        return '';
      }
      const scale = Math.min(1, 1024 / Math.max(1, this.canvas.width));
      const out = document.createElement('canvas');
      out.width = Math.round(this.canvas.width * scale);
      out.height = Math.round(this.canvas.height * scale);
      const ctx = out.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(this.canvas, 0, 0, out.width, out.height);
      this.taken = this.changes;
      return out.toDataURL('image/png');
    }

    /**
     * Marks the drawing taken last as sent, once the avatar has it.
     *
     * Nothing changes when the person drew on since it was taken.
     */
    confirmDrawing() {
      if (this.taken !== this.changes) {
        return;
      }
      this.dirty = false;
      this.root.classList.add('avatar-board--sent');
      this.hint.textContent = Drupal.t('Sent with your message.');
    }
  }

  Drupal.AvatarBoard = AvatarBoard;
})(Drupal);
