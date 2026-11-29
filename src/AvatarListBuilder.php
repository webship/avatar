<?php

declare(strict_types=1);

namespace Drupal\avatar;

use Drupal\Core\Cache\CacheableMetadata;
use Drupal\Core\Config\Entity\ConfigEntityListBuilder;
use Drupal\Core\Entity\EntityInterface;
use Drupal\Core\Entity\EntityTypeInterface;
use Drupal\Core\Url;
use Symfony\Component\DependencyInjection\ContainerInterface;

/**
 * Lists avatars with their mind and abilities.
 */
class AvatarListBuilder extends ConfigEntityListBuilder {

  /**
   * The mind plugin manager.
   */
  protected AvatarMindManager $mindManager;

  /**
   * {@inheritdoc}
   */
  public static function createInstance(ContainerInterface $container, EntityTypeInterface $entity_type): static {
    $instance = parent::createInstance($container, $entity_type);
    $instance->mindManager = $container->get('plugin.manager.avatar_mind');
    return $instance;
  }

  /**
   * {@inheritdoc}
   */
  public function buildHeader(): array {
    $header['label'] = $this->t('Avatar');
    $header['mind'] = $this->t('Mind');
    $header['abilities'] = $this->t('Abilities');
    $header['status'] = $this->t('Status');
    return $header + parent::buildHeader();
  }

  /**
   * {@inheritdoc}
   */
  public function buildRow(EntityInterface $entity): array {
    /** @var \Drupal\avatar\Entity\AvatarInterface $entity */
    $definition = $this->mindManager->getDefinition($entity->getMindId(), FALSE);
    $abilities = $entity->getAbilities();
    $labels = [];
    if ($abilities['speaking']) {
      $labels[] = $this->t('speaks');
    }
    if ($abilities['microphone']) {
      $labels[] = $abilities['wake_word'] ? $this->t('listens for its name') : ($abilities['hands_free'] ? $this->t('listens, hands free') : $this->t('listens'));
    }
    if ($abilities['cameras']) {
      $labels[] = $this->formatPlural($abilities['cameras'], 'one camera', '@count cameras');
    }
    if ($abilities['memories']) {
      $labels[] = $this->t('remembers people');
    }
    $row['label'] = $entity->label();
    $row['mind'] = $definition ? (string) $definition['label'] : $this->t('Missing: @id', ['@id' => $entity->getMindId()]);
    $row['abilities'] = implode(', ', array_map('strval', $labels));
    $row['status'] = $entity->status() ? $this->t('Enabled') : $this->t('Disabled');
    return $row + parent::buildRow($entity);
  }

  /**
   * {@inheritdoc}
   */
  public function getDefaultOperations(EntityInterface $entity, ?CacheableMetadata $cacheability = NULL): array {
    $operations = parent::getDefaultOperations($entity, $cacheability);
    if ($entity->access('view')) {
      $operations['talk'] = [
        'title' => $this->t('Talk'),
        'weight' => -10,
        'url' => Url::fromRoute('avatar.page', ['avatar' => $entity->id()]),
      ];
    }
    return $operations;
  }

}
