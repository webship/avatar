<?php

declare(strict_types=1);

namespace Drupal\avatar\Plugin\Block;

use Drupal\avatar\AvatarBuilder;
use Drupal\Core\Access\AccessResult;
use Drupal\Core\Access\AccessResultInterface;
use Drupal\Core\Block\Attribute\Block;
use Drupal\Core\Block\BlockBase;
use Drupal\Core\Entity\EntityTypeManagerInterface;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Plugin\ContainerFactoryPluginInterface;
use Drupal\Core\Session\AccountInterface;
use Drupal\Core\StringTranslation\TranslatableMarkup;
use Symfony\Component\DependencyInjection\ContainerInterface;

/**
 * Shows an avatar people can talk to.
 */
#[Block(
  id: 'avatar',
  admin_label: new TranslatableMarkup('Avatar'),
  category: new TranslatableMarkup('Avatar'),
)]
final class AvatarBlock extends BlockBase implements ContainerFactoryPluginInterface {

  /**
   * Constructs the block.
   */
  public function __construct(
    array $configuration,
    $plugin_id,
    $plugin_definition,
    protected EntityTypeManagerInterface $entityTypeManager,
    protected AvatarBuilder $builder,
  ) {
    parent::__construct($configuration, $plugin_id, $plugin_definition);
  }

  /**
   * {@inheritdoc}
   */
  public static function create(ContainerInterface $container, array $configuration, $plugin_id, $plugin_definition): static {
    return new static(
      $configuration,
      $plugin_id,
      $plugin_definition,
      $container->get('entity_type.manager'),
      $container->get('avatar.builder'),
    );
  }

  /**
   * {@inheritdoc}
   */
  public function defaultConfiguration(): array {
    return [
      'avatar' => 'druplicon',
      'height' => 420,
    ] + parent::defaultConfiguration();
  }

  /**
   * {@inheritdoc}
   */
  public function blockForm($form, FormStateInterface $form_state): array {
    $options = [];
    foreach ($this->entityTypeManager->getStorage('avatar')->loadMultiple() as $avatar) {
      $options[$avatar->id()] = $avatar->label();
    }
    $form['avatar'] = [
      '#type' => 'select',
      '#title' => $this->t('Avatar'),
      '#options' => $options,
      '#default_value' => $this->configuration['avatar'],
      '#required' => TRUE,
    ];
    $form['height'] = [
      '#type' => 'number',
      '#title' => $this->t('Height of the avatar'),
      '#field_suffix' => $this->t('pixels'),
      '#min' => 200,
      '#max' => 1200,
      '#default_value' => $this->configuration['height'],
    ];
    return $form;
  }

  /**
   * {@inheritdoc}
   */
  public function blockSubmit($form, FormStateInterface $form_state): void {
    $this->configuration['avatar'] = (string) $form_state->getValue('avatar');
    $this->configuration['height'] = (int) $form_state->getValue('height');
  }

  /**
   * {@inheritdoc}
   */
  protected function blockAccess(AccountInterface $account): AccessResultInterface {
    $avatar = $this->entityTypeManager->getStorage('avatar')->load($this->configuration['avatar']);
    return $avatar ? $avatar->access('view', $account, TRUE) : AccessResult::forbidden()->addCacheTags(['config:avatar_list']);
  }

  /**
   * {@inheritdoc}
   */
  public function build(): array {
    /** @var \Drupal\avatar\Entity\AvatarInterface|null $avatar */
    $avatar = $this->entityTypeManager->getStorage('avatar')->load($this->configuration['avatar']);
    return $avatar ? $this->builder->build($avatar, ['height' => $this->configuration['height'], 'mine' => 'lazy']) : [];
  }

  /**
   * {@inheritdoc}
   */
  public function calculateDependencies(): array {
    $dependencies = parent::calculateDependencies();
    $dependencies['config'][] = 'avatar.avatar.' . $this->configuration['avatar'];
    return $dependencies;
  }

}
