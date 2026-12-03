<?php

/**
 * @file
 * Post update functions for the Avatar module.
 */

declare(strict_types=1);

use Drupal\avatar\Entity\Avatar;
use Drupal\avatar\Entity\AvatarInterface;

/**
 * Moves avatars from the retired characters to Lulu and Lulu's versions.
 */
function avatar_post_update_lulu(): string {
  return _avatar_move_retired();
}

/**
 * Moves avatars from Lulu and the earlier characters to the drop friends.
 */
function avatar_post_update_drop_friends(): string {
  return _avatar_move_retired();
}

/**
 * Moves avatars from the drop friends to the Druplicon or the Pink Druplicon.
 *
 * The module ships these two only; Avatar Space ships the spaces' own.
 */
function avatar_post_update_two_druplicons(): string {
  return _avatar_move_retired();
}

/**
 * Moves every avatar that uses a retired character to the one in its place.
 */
function _avatar_move_retired(): string {
  $moved = [];
  foreach (Avatar::loadMultiple() as $avatar) {
    $changed = FALSE;
    foreach (['model', 'picture'] as $key) {
      $value = (string) $avatar->get($key);
      $name = str_starts_with($value, 'avatar:') ? substr($value, 7) : $value;
      if (isset(AvatarInterface::RETIRED[$name])) {
        $avatar->set($key, AvatarInterface::RETIRED[$name]);
        $changed = TRUE;
      }
    }
    if ($changed) {
      $avatar->save();
      $moved[] = $avatar->label();
    }
  }
  return $moved
    ? (string) t('Moved to the Druplicon: @list.', ['@list' => implode(', ', $moved)])
    : (string) t('No avatar used a retired character.');
}

/**
 * Moves avatars from the Pink Druplicon to the Druplicon.
 *
 * The module ships the Druplicon only. The Pink Druplicon that came with it
 * stays on the site as an avatar of its own, drawn as the Druplicon.
 */
function avatar_post_update_druplicon_only(): string {
  return _avatar_move_retired();
}
