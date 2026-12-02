<?php

declare(strict_types=1);

namespace Drupal\avatar\Hook;

use Drupal\avatar\Entity\AvatarInterface;
use Drupal\Component\Datetime\TimeInterface;
use Drupal\Core\Entity\EntityTypeManagerInterface;
use Drupal\Core\Hook\Attribute\Hook;
use Drupal\Core\Routing\RouteMatchInterface;
use Drupal\Core\StringTranslation\StringTranslationTrait;
use Drupal\node\NodeInterface;
use Drupal\user\UserInterface;
use Drupal\user\UserDataInterface;

/**
 * Hook implementations for the Avatar module.
 */
final class AvatarHooks {

  use StringTranslationTrait;

  /**
   * Constructs the hooks.
   */
  public function __construct(
    private readonly EntityTypeManagerInterface $entityTypeManager,
    private readonly TimeInterface $time,
    private readonly UserDataInterface $userData,
  ) {}

  /**
   * Implements hook_theme().
   */
  #[Hook('theme')]
  public function theme(): array {
    return [
      'avatar' => [
        'variables' => [
          'avatar_id' => NULL,
          'label' => '',
          'height' => 420,
          'full' => FALSE,
          'abilities' => [],
          'fallback_image' => '',
          'element_id' => '',
          'attributes' => [],
          'mine' => NULL,
        ],
      ],
    ];
  }

  /**
   * Implements hook_help().
   */
  #[Hook('help')]
  public function help(string $route_name, RouteMatchInterface $route_match): ?string {
    if ($route_name === 'help.page.avatar') {
      return '<p>' . $this->t('Avatars are talking characters: a 3D model with a voice, ears and eyes. Place one with the <em>Avatar</em> block, or open its own page. A mind decides how it answers: the scripted mind that comes with this module answers from keywords you write; AI Avatar gives it a Drupal AI mind.') . '</p>'
        . '<p>' . $this->t('A microphone or camera only turns on when the person presses its button, after the browser asks them; a badge shows while it is on, and nothing is recorded. An avatar that remembers people keeps short notes, which people with the "Manage what avatars remember" permission can review, change and delete.') . '</p>';
    }
    if ($route_name === 'entity.avatar.collection') {
      return '<p>' . $this->t('Each avatar has its own look, voice, abilities and mind.') . '</p>';
    }
    if ($route_name === 'entity.avatar_memory.collection') {
      return '<p>' . $this->t('What avatars remember about people. A note waiting for review is not used until someone approves it.') . '</p>';
    }
    return NULL;
  }

  /**
   * Implements hook_cron().
   *
   * Removes memories older than their avatar keeps them.
   */
  #[Hook('cron')]
  public function cron(): void {
    $storage = $this->entityTypeManager->getStorage('avatar_memory');
    foreach ($this->entityTypeManager->getStorage('avatar')->loadMultiple() as $avatar) {
      /** @var \Drupal\avatar\Entity\AvatarInterface $avatar */
      $days = (int) $avatar->getAbility('memory_days');
      if ($days < 1) {
        continue;
      }
      $ids = $storage->getQuery()
        ->accessCheck(FALSE)
        ->condition('avatar', $avatar->id())
        ->condition('created', $this->time->getRequestTime() - $days * 86400, '<')
        ->range(0, 200)
        ->execute();
      if ($ids) {
        $storage->delete($storage->loadMultiple($ids));
      }
    }
  }

  /**
   * Implements hook_ENTITY_TYPE_predelete() for nodes.
   *
   * When a person is removed, what avatars remember about them goes too.
   */
  #[Hook('node_predelete')]
  public function nodePredelete(NodeInterface $node): void {
    $storage = $this->entityTypeManager->getStorage('avatar_memory');
    $ids = $storage->getQuery()
      ->accessCheck(FALSE)
      ->condition('subject', $node->id())
      ->execute();
    if ($ids) {
      $storage->delete($storage->loadMultiple($ids));
    }
  }

  /**
   * Implements hook_user_cancel().
   *
   * What avatars remember from a person whose account is cancelled follows
   * the way it is cancelled, as comments do: kept but unapproved, or kept as
   * added by Anonymous. Deleted with the account: see userPredelete().
   */
  #[Hook('user_cancel')]
  public function userCancel(array $edit, UserInterface $account, string $method): void {
    if (!in_array($method, ['user_cancel_block_unpublish', 'user_cancel_reassign'], TRUE)) {
      return;
    }
    $storage = $this->entityTypeManager->getStorage('avatar_memory');
    $ids = $storage->getQuery()
      ->accessCheck(FALSE)
      ->condition('uid', $account->id())
      ->execute();
    foreach ($storage->loadMultiple($ids) as $memory) {
      if ($method === 'user_cancel_block_unpublish') {
        $memory->setUnpublished();
      }
      else {
        $memory->setOwnerId(0);
      }
      $memory->save();
    }
  }

  /**
   * Implements hook_ENTITY_TYPE_predelete() for user accounts.
   *
   * When an account is deleted, what avatars remember from that person goes
   * too: nothing points at an account that is no longer there.
   */
  #[Hook('user_predelete')]
  public function userPredelete(UserInterface $account): void {
    $storage = $this->entityTypeManager->getStorage('avatar_memory');
    $ids = $storage->getQuery()
      ->accessCheck(FALSE)
      ->condition('uid', $account->id())
      ->execute();
    if ($ids) {
      $storage->delete($storage->loadMultiple($ids));
    }
  }

  /**
   * Implements hook_ENTITY_TYPE_delete() for avatars.
   *
   * When an avatar is removed, what it remembers and the copies people made
   * of it go too: they would otherwise stay, and come back with an avatar of
   * the same name.
   */
  #[Hook('avatar_delete')]
  public function avatarDelete(AvatarInterface $avatar): void {
    $storage = $this->entityTypeManager->getStorage('avatar_memory');
    do {
      $ids = $storage->getQuery()
        ->accessCheck(FALSE)
        ->condition('avatar', $avatar->id())
        ->range(0, 200)
        ->execute();
      if ($ids) {
        $storage->delete($storage->loadMultiple($ids));
      }
    } while ($ids);
    $this->userData->delete('avatar', NULL, 'mine:' . $avatar->id());
  }

}
