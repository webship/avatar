<?php

declare(strict_types=1);

namespace Drupal\avatar;

use Drupal\avatar\Attribute\AvatarMind;
use Drupal\avatar\Entity\AvatarInterface;
use Drupal\Core\Cache\CacheBackendInterface;
use Drupal\Core\Extension\ModuleHandlerInterface;
use Drupal\Core\Plugin\DefaultPluginManager;

/**
 * Finds avatar minds: plugins in Plugin/AvatarMind with #[AvatarMind].
 */
class AvatarMindManager extends DefaultPluginManager {

  /**
   * Constructs the avatar mind plugin manager.
   */
  public function __construct(\Traversable $namespaces, CacheBackendInterface $cache_backend, ModuleHandlerInterface $module_handler) {
    parent::__construct('Plugin/AvatarMind', $namespaces, $module_handler, AvatarMindInterface::class, AvatarMind::class);
    $this->alterInfo('avatar_mind_info');
    $this->setCacheBackend($cache_backend, 'avatar_mind_plugins');
  }

  /**
   * Returns the minds as options for a select list.
   */
  public function getOptions(): array {
    $options = [];
    foreach ($this->getDefinitions() as $id => $definition) {
      $options[$id] = (string) $definition['label'];
    }
    asort($options);
    return $options;
  }

  /**
   * Returns the mind of an avatar, or the scripted mind if it is missing.
   */
  public function getMind(AvatarInterface $avatar): AvatarMindInterface {
    $id = $avatar->getMindId();
    if (!$this->hasDefinition($id)) {
      $id = 'scripted';
    }
    /** @var \Drupal\avatar\AvatarMindInterface */
    return $this->createInstance($id, $id === $avatar->getMindId() ? $avatar->getMindSettings() : []);
  }

}
