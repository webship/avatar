/**
 * @param Drupal
 * @param drupalSettings
 * @param once
 * @file
 * The avatar studio: an avatar on a stage, its moves to play, and the preview
 * of a move that is not saved yet.
 */
((Drupal, drupalSettings, once) => {
  /**
   * One stage in the studio, or in the move form.
   */
  class StudioStage {
    constructor(root, settings) {
      this.root = root;
      this.settings = settings;
      this.canvas = root.querySelector('.avatar-studio__stage');
      this.select = root.querySelector('.avatar-studio__avatar');
      this.message = root.querySelector('.avatar-studio__message');
      this.stage = null;
      if (this.select) {
        this.select.addEventListener('change', () => this.load());
      }
      root.addEventListener('click', (event) => {
        const button = event.target.closest('[data-move]');
        if (button) {
          event.preventDefault();
          this.play(button.dataset.move);
        }
      });
      const preview = root.querySelector('.avatar-studio__preview');
      if (preview) {
        preview.addEventListener('click', (event) => {
          event.preventDefault();
          this.preview();
        });
      }
      this.load();
    }

    say(text) {
      if (this.message) {
        this.message.textContent = text;
      }
    }

    async load() {
      const id = this.select ? this.select.value : '';
      const avatar = this.settings.avatars[id];
      if (!avatar || !this.canvas) {
        return;
      }
      if (this.stage) {
        this.stage.dispose();
        this.stage = null;
      }
      this.say(Drupal.t('Loading @name…', { '@name': avatar.label }));
      try {
        const module = await import(this.settings.stage);
        this.stage = await module.createStage(this.canvas, {
          model: avatar.model,
          moves: true,
          customMoves: this.settings.moves || {},
        });
        this.root.classList.add('avatar-studio--ready');
        this.say('');
        this.stage.gesture('appear');
      } catch (error) {
        // eslint-disable-next-line no-console
        console.warn('Avatar studio: the 3D stage could not load.', error);
        this.root.classList.add('avatar-studio--flat');
        this.say(
          Drupal.t('The avatar cannot be drawn in 3D here: @reason', {
            '@reason': (error && error.message) || error,
          }),
        );
      }
    }

    play(name) {
      if (this.stage) {
        this.stage.gesture(name);
        this.say(Drupal.t('Playing: @name', { '@name': name }));
      }
    }

    async preview() {
      const form = this.root.closest('form');
      if (!this.stage || !form) {
        return;
      }
      const keyframes = form.querySelector('[name="keyframes"]').value;
      const duration = form.querySelector('[name="duration"]').value;
      try {
        const token = await (await fetch(this.settings.tokenUrl)).text();
        const response = await fetch(this.settings.previewUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': token,
          },
          body: JSON.stringify({ keyframes, duration }),
        });
        const move = await response.json();
        if (!response.ok) {
          this.say(move.error || Drupal.t('The move could not be read.'));
          return;
        }
        this.stage.preview(move);
        this.say(Drupal.t('Playing the move.'));
      } catch (error) {
        this.say(Drupal.t('The move could not be read.'));
      }
    }
  }

  /**
   * Starts the stages of the studio and of the move form.
   *
   * @type {Drupal~behavior}
   */
  Drupal.behaviors.avatarStudio = {
    attach(context, settings) {
      if (!settings.avatarStudio) {
        return;
      }
      once('avatar-studio', '.avatar-studio', context).forEach((root) => {
        if (root.querySelector('.avatar-studio__stage')) {
          root.avatarStudio = new StudioStage(root, settings.avatarStudio);
        }
      });
    },
  };
})(Drupal, drupalSettings, once);
