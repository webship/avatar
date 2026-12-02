<?php

declare(strict_types=1);

namespace Drupal\avatar;

use Drupal\avatar\Entity\AvatarInterface;
use Drupal\Core\Cache\CacheTagsInvalidatorInterface;
use Drupal\user\UserDataInterface;

/**
 * A person's own copy of an avatar: its look, kept on their account.
 *
 * A person who may have their own avatar makes a copy of one the site offers
 * and changes it: the character, size, colors, voice and the parts it shows,
 * such as its hat. The mind, persona and abilities stay the site's. The copy
 * lives in the user data of their account, so it follows them to every device
 * and goes when the account goes.
 */
final class AvatarMine {

  /**
   * The most parts a look may color or hide.
   */
  public const MAX_PARTS = 24;

  /**
   * Constructs the service.
   */
  public function __construct(
    private readonly UserDataInterface $userData,
    private readonly CacheTagsInvalidatorInterface $cacheTagsInvalidator,
  ) {}

  /**
   * The cache tag of a person's own looks: pages showing them carry it.
   */
  public static function cacheTag(int $uid): string {
    return 'avatar_mine:' . $uid;
  }

  /**
   * Returns a person's own look for an avatar, or NULL when they have none.
   */
  public function get(AvatarInterface $avatar, int $uid): ?array {
    if ($uid < 1) {
      return NULL;
    }
    $look = $this->userData->get('avatar', $uid, 'mine:' . $avatar->id());
    return is_array($look) ? $this->clean($avatar, $look) : NULL;
  }

  /**
   * Keeps a person's own look for an avatar.
   *
   * @return array
   *   The look as kept, cleaned.
   */
  public function set(AvatarInterface $avatar, int $uid, array $look): array {
    $look = $this->clean($avatar, $look);
    $this->userData->set('avatar', $uid, 'mine:' . $avatar->id(), $look);
    $this->cacheTagsInvalidator->invalidateTags([self::cacheTag($uid)]);
    return $look;
  }

  /**
   * Forgets a person's own look: the avatar is the site's again for them.
   */
  public function delete(AvatarInterface $avatar, int $uid): void {
    $this->userData->delete('avatar', $uid, 'mine:' . $avatar->id());
    $this->cacheTagsInvalidator->invalidateTags([self::cacheTag($uid)]);
  }

  /**
   * Keeps only what a look may hold, in sensible sizes.
   */
  public function clean(AvatarInterface $avatar, array $look): array {
    $clean = [];
    $size = (string) ($look['size'] ?? '');
    if (isset(AvatarInterface::SIZES[$size])) {
      $clean['size'] = $size;
    }
    $colors = [];
    foreach (array_slice((array) ($look['colors'] ?? []), 0, self::MAX_PARTS, TRUE) as $part => $color) {
      $part = mb_substr(trim((string) $part), 0, 24);
      if ($part !== '' && preg_match('/^#[0-9a-f]{6}$/i', (string) $color)) {
        $colors[$part] = strtolower((string) $color);
      }
    }
    $clean['colors'] = $colors;
    $hidden = [];
    foreach (array_slice((array) ($look['hidden'] ?? []), 0, self::MAX_PARTS) as $part) {
      $part = mb_substr(trim((string) $part), 0, 24);
      if ($part !== '' && !in_array($part, $hidden, TRUE)) {
        $hidden[] = $part;
      }
    }
    $clean['hidden'] = $hidden;
    $voice = mb_substr(trim((string) ($look['voice'] ?? '')), 0, 100);
    if ($voice !== '') {
      $clean['voice'] = $voice;
    }
    // Only a character the site offers for this avatar.
    $character = trim((string) ($look['character'] ?? ''));
    if ($character !== '' && in_array($character, $avatar->getLook()['characters'], TRUE)) {
      $clean['character'] = $character;
    }
    return $clean;
  }

}
