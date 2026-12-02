<?php

declare(strict_types=1);

namespace Drupal\avatar\Controller;

use Drupal\avatar\Entity\AvatarInterface;
use Drupal\Core\Controller\ControllerBase;
use Symfony\Component\HttpFoundation\RedirectResponse;

/**
 * Enables and disables an avatar from the list of avatars.
 */
final class AvatarOperationController extends ControllerBase {

  /**
   * Enables or disables the avatar, then goes back to the list.
   */
  public function performOperation(AvatarInterface $avatar, string $op): RedirectResponse {
    $avatar->setStatus($op === 'enable')->save();
    $this->messenger()->addStatus($op === 'enable'
      ? $this->t('The avatar %label is enabled.', ['%label' => $avatar->label()])
      : $this->t('The avatar %label is disabled. People cannot talk to it until it is enabled again.', ['%label' => $avatar->label()]));
    return $this->redirect('entity.avatar.collection');
  }

}
