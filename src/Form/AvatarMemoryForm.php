<?php

declare(strict_types=1);

namespace Drupal\avatar\Form;

use Drupal\Core\Entity\ContentEntityForm;
use Drupal\Core\Form\FormStateInterface;

/**
 * Adds and changes something an avatar remembers.
 */
class AvatarMemoryForm extends ContentEntityForm {

  /**
   * {@inheritdoc}
   */
  public function save(array $form, FormStateInterface $form_state): int {
    $result = parent::save($form, $form_state);
    $this->messenger()->addStatus($this->t('The memory is saved.'));
    $form_state->setRedirectUrl($this->entity->toUrl('collection'));
    return $result;
  }

}
