# Acceptance tests

The webship-js suite of the Avatar module: Playwright and Cucumber, with
`@webship-js/drupal-core-steps` and `@webship-js/drupal-cms-steps`.

## On a site of your own

1. A Drupal CMS site with this module, and the test fixtures applied:
   `drush recipe modules/contrib/avatar/tests/recipes/avatar_test`.
2. Three accounts: `webmaster` (administrator), `avatar_talker` (the
   *Avatar talker* role) and `authenticated_user` (no role).
3. Run, with the passwords in the environment (never in a file of the
   repository):

```bash
yarn install
LAUNCH_URL=https://example.ddev.site \
DRUPAL_ADMIN_PASS=... AVATAR_TALKER_PASS=... DRUPAL_AUTHENTICATED_PASS=... \
yarn test
```

Chromium runs with a fake camera and microphone (`playwright.config.ts`), so
the camera scenarios need no hardware.

## In CI

`functional-testing (Drupal CMS)` in `.gitlab-ci.yml` builds a fresh Drupal
CMS with this module, creates the accounts with random passwords, applies the
fixtures and runs `yarn test`.
