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
    ? (string) t('Moved to Lulu: @list.', ['@list' => implode(', ', $moved)])
    : (string) t('No avatar used a retired character.');
}
