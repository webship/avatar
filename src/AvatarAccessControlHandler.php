<?php

declare(strict_types=1);

namespace Drupal\avatar;

use Drupal\Core\Access\AccessResult;
use Drupal\Core\Access\AccessResultInterface;
use Drupal\Core\Entity\EntityAccessControlHandler;
use Drupal\Core\Entity\EntityInterface;
use Drupal\Core\Session\AccountInterface;

/**
 * Who may talk to an avatar and who may manage it.
 *
 * Talking ("view") needs the avatar to be enabled and the "talk to avatars"
 * permission; people who administer avatars may also talk to disabled ones,
 * to try them out.
 */
class AvatarAccessControlHandler extends EntityAccessControlHandler {

  /**
   * {@inheritdoc}
   */
  protected $viewLabelOperation = TRUE;

  /**
   * {@inheritdoc}
   */
  protected function checkAccess(EntityInterface $entity, $operation, AccountInterface $account): AccessResultInterface {
    if ($operation === 'view' || $operation === 'view label') {
      /** @var \Drupal\avatar\Entity\AvatarInterface $entity */
      $talk = AccessResult::allowedIf($entity->status())
        ->addCacheableDependency($entity)
        ->andIf(AccessResult::allowedIfHasPermission($account, 'talk to avatars'));
      return $talk->orIf(AccessResult::allowedIfHasPermission($account, 'administer avatars'));
    }
    return parent::checkAccess($entity, $operation, $account);
  }

}
