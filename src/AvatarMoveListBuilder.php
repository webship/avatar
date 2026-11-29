<?php

declare(strict_types=1);

namespace Drupal\avatar;

use Drupal\Core\Config\Entity\ConfigEntityListBuilder;
use Drupal\Core\Entity\EntityInterface;

/**
 * Lists the site's own avatar moves.
 */
class AvatarMoveListBuilder extends ConfigEntityListBuilder {

  /**
   * {@inheritdoc}
   */
  public function buildHeader(): array {
    return [
      'label' => $this->t('Move'),
      'id' => $this->t('Gesture name'),
      'description' => $this->t('What it is for'),
      'duration' => $this->t('Seconds'),
    ] + parent::buildHeader();
  }

  /**
   * {@inheritdoc}
   */
  public function buildRow(EntityInterface $entity): array {
    /** @var \Drupal\avatar\Entity\AvatarMoveInterface $entity */
    return [
      'label' => $entity->label(),
      'id' => ['data' => ['#markup' => '<code>' . $entity->id() . '</code>']],
      'description' => $entity->getDescription(),
      'duration' => number_format($entity->getDuration(), 1),
    ] + parent::buildRow($entity);
  }

  /**
   * {@inheritdoc}
   */
  public function render(): array {
    $build = parent::render();
    $build['table']['#empty'] = $this->t('No moves of your own yet. Add one, and try it in the studio.');
    return $build;
  }

}
