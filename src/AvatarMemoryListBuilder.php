<?php

declare(strict_types=1);

namespace Drupal\avatar;

use Drupal\Core\Datetime\DateFormatterInterface;
use Drupal\Core\Entity\EntityInterface;
use Drupal\Core\Entity\EntityListBuilder;
use Drupal\Core\Entity\EntityTypeInterface;
use Symfony\Component\DependencyInjection\ContainerInterface;

/**
 * Lists what avatars remember, newest first.
 */
class AvatarMemoryListBuilder extends EntityListBuilder {

  /**
   * {@inheritdoc}
   */
  protected $limit = 50;

  /**
   * The date formatter.
   */
  protected DateFormatterInterface $dateFormatter;

  /**
   * {@inheritdoc}
   */
  public static function createInstance(ContainerInterface $container, EntityTypeInterface $entity_type): static {
    $instance = parent::createInstance($container, $entity_type);
    $instance->dateFormatter = $container->get('date.formatter');
    return $instance;
  }

  /**
   * {@inheritdoc}
   */
  protected function getEntityIds(): array {
    $query = $this->getStorage()->getQuery()
      ->accessCheck(TRUE)
      ->sort('created', 'DESC')
      ->sort('id', 'DESC');
    if ($this->limit) {
      $query->pager($this->limit);
    }
    return $query->execute();
  }

  /**
   * {@inheritdoc}
   */
  public function buildHeader(): array {
    $header['note'] = $this->t('Note');
    $header['subject'] = $this->t('About');
    $header['avatar'] = $this->t('Avatar');
    $header['source'] = $this->t('Made by');
    $header['status'] = $this->t('Approved');
    $header['created'] = $this->t('Made');
    return $header + parent::buildHeader();
  }

  /**
   * {@inheritdoc}
   */
  public function buildRow(EntityInterface $entity): array {
    /** @var \Drupal\avatar\Entity\AvatarMemoryInterface $entity */
    $subject = $entity->getSubject();
    $avatar = $entity->get('avatar')->entity;
    $sources = [
      'avatar' => $this->t('The avatar'),
      'person' => $this->t('The person'),
      'editor' => $this->t('An editor'),
    ];
    $row['note'] = $entity->label();
    $row['subject'] = $subject ? $subject->toLink() : $this->t('Removed');
    $row['avatar'] = $avatar ? $avatar->label() : $entity->getAvatarId();
    $row['source'] = $sources[$entity->getSource()] ?? $entity->getSource();
    $row['status'] = $entity->isPublished() ? $this->t('Yes') : $this->t('Waiting for review');
    $row['created'] = $this->dateFormatter->format($entity->getCreatedTime(), 'short');
    return $row + parent::buildRow($entity);
  }

}
