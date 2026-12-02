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
     *   draw: FALSE for a screen that only plays videos.
     */
    constructor(root, label, options = {}) {
      this.label = label;
      this.drawing = options.draw !== false;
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
      this.root.innerHTML = `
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
      this.hint = root.querySelector('.avatar-board__hint');
      this.hint.textContent = Drupal.t(
        'Draw here: your drawing goes with your next message.',
      );
      const inks = root.querySelector('.avatar-board__inks');
      inks.setAttribute('aria-label', Drupal.t('Pen color'));
      INKS.forEach((color, i) => {
        const swatch = document.createElement('button');
        swatch.type = 'button';
        swatch.className = 'avatar-board__ink';
        swatch.style.background = color;
        swatch.setAttribute(
          'aria-label',
          Drupal.t('Pen color @n', { '@n': i + 1 }),
        );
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
        this.paint();
      });
      const wipe = root.querySelector('.avatar-board__wipe');
      wipe.textContent = Drupal.t('Wipe');
      wipe.addEventListener('click', () => this.wipe());
      this.player = root.querySelector('.avatar-board__player');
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
      if (!video || !video.src) {
        return;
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
    }

    /**
     * Stops the video and shows the board again, or closes a video screen.
     */
    closeVideo() {
      this.player.querySelector('.avatar-board__frame').textContent = '';
      this.player.hidden = true;
      this.root.classList.remove('avatar-board--video');
      if (!this.drawing) {
        this.root.hidden = true;
        this.root.closest('.avatar')?.classList.remove('avatar--board-open');
      }
    }

    /**
     * Shows the board.
     */
    open() {
      this.root.hidden = false;
      this.root.closest('.avatar')?.classList.add('avatar--board-open');
      this.fit();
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
     * Takes the drawing to send, once: a PNG data URL, or an empty string.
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
      this.dirty = false;
      this.root.classList.add('avatar-board--sent');
      this.hint.textContent = Drupal.t('Sent with your message.');
      return out.toDataURL('image/png');
    }
  }

  Drupal.AvatarBoard = AvatarBoard;
})(Drupal);
