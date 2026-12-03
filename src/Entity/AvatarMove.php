<?php

declare(strict_types=1);

namespace Drupal\avatar\Entity;

use Drupal\avatar\AvatarMoveListBuilder;
use Drupal\avatar\Form\AvatarMoveForm;
use Drupal\Core\Config\Entity\ConfigEntityBase;
use Drupal\Core\Entity\Attribute\ConfigEntityType;
use Drupal\Core\Entity\EntityDeleteForm;
use Drupal\Core\Entity\Routing\AdminHtmlRouteProvider;
use Drupal\Core\StringTranslation\TranslatableMarkup;

/**
 * Defines the avatar move configuration entity.
 */
#[ConfigEntityType(
  id: 'avatar_move',
  label: new TranslatableMarkup('Avatar move'),
  label_collection: new TranslatableMarkup('Avatar moves'),
  label_singular: new TranslatableMarkup('avatar move'),
  label_plural: new TranslatableMarkup('avatar moves'),
  config_prefix: 'move',
  entity_keys: [
    'id' => 'id',
    'label' => 'label',
    'uuid' => 'uuid',
    'status' => 'status',
  ],
  handlers: [
    'list_builder' => AvatarMoveListBuilder::class,
    'form' => [
      'add' => AvatarMoveForm::class,
      'edit' => AvatarMoveForm::class,
      'delete' => EntityDeleteForm::class,
    ],
    'route_provider' => [
      'html' => AdminHtmlRouteProvider::class,
    ],
  ],
  links: [
    'collection' => '/admin/structure/avatar/moves',
    'add-form' => '/admin/structure/avatar/moves/add',
    'edit-form' => '/admin/structure/avatar/moves/{avatar_move}',
    'delete-form' => '/admin/structure/avatar/moves/{avatar_move}/delete',
  ],
  admin_permission: 'administer avatars',
  label_count: [
    'singular' => '@count avatar move',
    'plural' => '@count avatar moves',
  ],
  config_export: [
    'id',
    'label',
    'description',
    'duration',
    'keyframes',
  ],
)]
class AvatarMove extends ConfigEntityBase implements AvatarMoveInterface {

  /**
   * The machine name: what a mind names as the gesture.
   */
  protected ?string $id = NULL;

  /**
   * The name people see.
   */
  protected string $label;

  /**
   * What the move is for.
   */
  protected string $description = '';

  /**
   * How long it takes, in seconds.
   */
  protected float $duration = 2.0;

  /**
   * The keyframes.
   */
  protected array $keyframes = [];

  /**
   * {@inheritdoc}
   */
  public function getDescription(): string {
    return $this->description;
  }

  /**
   * {@inheritdoc}
   */
  public function getDuration(): float {
    return max(0.5, min(10.0, (float) $this->duration));
  }

  /**
   * {@inheritdoc}
   */
  public function getKeyframes(): array {
    return static::cleanKeyframes($this->keyframes);
  }

  /**
   * {@inheritdoc}
   */
  public function toStage(): array {
    return ['duration' => $this->getDuration(), 'keyframes' => $this->getKeyframes()];
  }

  /**
   * {@inheritdoc}
   */
  public static function cleanKeyframes(array $keyframes): array {
    $clean = [];
    foreach ($keyframes as $frame) {
      if (!is_array($frame) || !isset($frame['at']) || !is_numeric($frame['at'])) {
        continue;
      }
      $at = round(max(0.0, min(1.0, (float) $frame['at'])), 3);
      $bones = [];
      foreach ((array) ($frame['bones'] ?? []) as $bone => $turn) {
        if (in_array($bone, self::BONES, TRUE) && is_array($turn)) {
          $turn = array_values($turn) + [0, 0, 0];
          $bones[$bone] = array_map(
            static fn ($r) => round(max(-self::MAX_TURN, min(self::MAX_TURN, (float) $r)), 3),
            array_slice($turn, 0, 3),
          );
        }
      }
      $face = [];
      foreach ((array) ($frame['face'] ?? []) as $name => $weight) {
        if (in_array($name, self::FACES, TRUE) && is_numeric($weight)) {
          $face[$name] = round(max(0.0, min(1.0, (float) $weight)), 3);
        }
      }
      $hands = [];
      foreach (['left', 'right'] as $side) {
        $shape = $frame['hands'][$side] ?? NULL;
        if (is_string($shape) && in_array($shape, self::HANDS, TRUE)) {
          $hands[$side] = $shape;
        }
      }
      $clean[] = ['at' => $at, 'bones' => $bones, 'face' => $face, 'hands' => $hands];
    }
    usort($clean, static fn ($a, $b) => $a['at'] <=> $b['at']);
    return array_slice($clean, 0, 24);
  }

}
