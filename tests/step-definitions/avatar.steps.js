/**
 * @file
 * The Avatar module's own steps: what the generic steps cannot say.
 */
const { Given, When, Then } = require('@cucumber/cucumber');

const seconds = (value, fallback) => (parseInt(value || String(fallback), 10)) * 1000;

// The stage settles either drawn in 3D or as the still picture.
Then(/^the avatar "([^"]*)" should be drawn(?: within (\d+) seconds?)?$/, async function (id, wait) {
  await this.page.waitForFunction((avatarId) => {
    const root = document.querySelector(`.avatar[data-avatar-id="${avatarId}"]`);
    return root && (root.classList.contains('avatar--ready') || root.classList.contains('avatar--flat'));
  }, id, { timeout: seconds(wait, 30) });
});

Then(/^the avatar "([^"]*)" should be drawn in 3D(?: within (\d+) seconds?)?$/, async function (id, wait) {
  await this.page.waitForFunction((avatarId) => {
    const root = document.querySelector(`.avatar[data-avatar-id="${avatarId}"]`);
    return root && root.classList.contains('avatar--ready');
  }, id, { timeout: seconds(wait, 30) });
});

Then(/^the avatar "([^"]*)" should say "([^"]*)"(?: within (\d+) seconds?)?$/, async function (id, text, wait) {
  await this.page.waitForFunction(([avatarId, said]) => {
    const lines = document.querySelectorAll(`.avatar[data-avatar-id="${avatarId}"] .avatar__message--avatar .avatar__text`);
    return [...lines].some((line) => line.textContent.includes(said));
  }, [id, text], { timeout: seconds(wait, 15) });
});

Then(/^(\d+) cameras? should be on for the avatar "([^"]*)"(?: within (\d+) seconds?)?$/, async function (count, id, wait) {
  await this.page.waitForFunction(([avatarId, n]) => {
    const feeds = document.querySelectorAll(`.avatar[data-avatar-id="${avatarId}"] .avatar__feed`);
    return feeds.length === n && [...feeds].every((feed) => feed.querySelector('video').videoWidth > 0);
  }, [id, parseInt(count, 10)], { timeout: seconds(wait, 10) });
});

// A test microphone: the browser's speech recognition is replaced, before the
// page loads, by one that hears what a step says, so the ear can be tested
// without a voice. window.__avatarHear(text) gives the listening recognition a
// final result; window.__avatarBlockMicrophone makes the next one be refused.
const TEST_MICROPHONE = () => {
  const ears = [];
  class TestRecognition {
    constructor() {
      this.continuous = false;
      this.interimResults = false;
      this.lang = 'en';
      this.running = false;
      ears.push(this);
    }

    start() {
      if (window.__avatarBlockMicrophone) {
        setTimeout(() => {
          if (this.onerror) this.onerror({ error: 'not-allowed' });
          if (this.onend) this.onend();
        }, 10);
        return;
      }
      this.running = true;
      setTimeout(() => this.onstart && this.onstart(), 0);
    }

    stop() {
      if (!this.running) return;
      this.running = false;
      setTimeout(() => this.onend && this.onend(), 10);
    }

    abort() {
      this.running = false;
    }
  }
  window.SpeechRecognition = TestRecognition;
  window.webkitSpeechRecognition = TestRecognition;
  window.__avatarHear = (text) => {
    const ear = [...ears].reverse().find((one) => one.running);
    if (!ear) return false;
    const result = [{ transcript: text }];
    result.isFinal = true;
    ear.onresult({ resultIndex: 0, results: [result] });
    return true;
  };
};

Given(/^the browser hears with a test microphone$/, async function () {
  await this.page.addInitScript(TEST_MICROPHONE);
});

Given(/^the browser blocks the test microphone$/, async function () {
  await this.page.addInitScript(() => { window.__avatarBlockMicrophone = true; });
});

When(/^the test microphone hears "([^"]*)"$/, async function (text) {
  await this.page.waitForFunction(() => window.__avatarHear && document.querySelector('.avatar[data-ear]:not([data-ear=""])'), null, { timeout: 10000 });
  const heard = await this.page.evaluate((said) => window.__avatarHear(said), text);
  if (!heard) {
    throw new Error('The microphone is not listening.');
  }
});

When(/^I hold the Space bar$/, async function () {
  await this.page.evaluate(() => document.activeElement && document.activeElement.blur());
  await this.page.keyboard.down('Space');
});

When(/^I let go of the Space bar$/, async function () {
  await this.page.keyboard.up('Space');
});

Then(/^the avatar "([^"]*)" should be listening for its name$/, async function (id) {
  await this.page.waitForFunction((avatar) => {
    const root = document.querySelector(`.avatar[data-avatar-id="${avatar}"]`);
    return root && root.dataset.ear === 'wake';
  }, id, { timeout: 10000 });
});

Then(/^the avatar "([^"]*)" should not say "([^"]*)" within (\d+) seconds?$/, async function (id, text, wait) {
  await this.page.waitForTimeout(parseInt(wait, 10) * 1000);
  const said = await this.page.evaluate((avatar) => {
    const root = document.querySelector(`.avatar[data-avatar-id="${avatar}"]`);
    return root ? root.querySelector('.avatar__log').textContent : '';
  }, id);
  if (said.includes(text)) {
    throw new Error(`The avatar said "${text}".`);
  }
});

Then(/^the studio stage should be ready(?: within (\d+) seconds?)?$/, async function (wait) {
  await this.page.waitForSelector('.avatar-studio--ready', { timeout: seconds(wait, 40) });
});

Then(/^the studio stage should play "([^"]*)"(?: within (\d+) seconds?)?$/, async function (move, wait) {
  await this.page.waitForFunction((name) => {
    const canvas = document.querySelector('.avatar-studio__stage');
    return canvas && canvas.dataset.playing === name;
  }, move, { timeout: seconds(wait, 10), polling: 50 });
});

Then(/^the avatar "([^"]*)" should be shown "([^"]*)"$/, async function (id, size) {
  await this.page.waitForFunction(([avatarId, wanted]) => {
    const root = document.querySelector(`.avatar[data-avatar-id="${avatarId}"]`);
    return root && root.dataset.avatarSize === wanted;
  }, [id, size], { timeout: 15000 });
});

// What this browser keeps (the look picked without an own copy) is
// forgotten, so what comes back comes from the person's account.
When(/^I forget what this browser keeps$/, async function () {
  await this.page.evaluate(() => window.localStorage.clear());
});
