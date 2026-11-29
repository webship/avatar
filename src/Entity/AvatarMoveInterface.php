<?php

declare(strict_types=1);

namespace Drupal\avatar\Entity;

use Drupal\Core\Config\Entity\ConfigEntityInterface;

/**
 * A move of the site's own that avatars can make: keyframes, never code.
 */
interface AvatarMoveInterface extends ConfigEntityInterface {

  /**
   * The bones a move may turn: the ones the stage moves.
   */
  public const BONES = [
    'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
    'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand',
    'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand',
    'leftUpperLeg', 'leftLowerLeg', 'rightUpperLeg', 'rightLowerLeg',
  ];

  /**
   * The expressions a move may show.
   */
  public const FACES = ['happy', 'surprised', 'relaxed', 'sad', 'angry'];

  /**
   * The shapes a hand may take.
   */
  public const HANDS = ['open', 'point', 'fist', 'thumbsup', 'peace'];

  /**
   * How far a bone may turn round one axis, in radians (about 140 degrees).
   */
  public const MAX_TURN = 2.5;

  /**
   * Returns what the move is for.
   */
  public function getDescription(): string;

  /**
   * Returns how long the move takes, in seconds (0.5 to 10).
   */
  public function getDuration(): float;

  /**
   * Returns the keyframes, cleaned.
   *
   * Known bones, faces and hands only, turns and weights in range, ordered by
   * when they come.
   *
   * @return array
   *   Each keyframe: at (0 to 1), bones (name => [x, y, z]), face (name =>
   *   weight) and hands (left, right => shape).
   */
  public function getKeyframes(): array;

  /**
   * Returns the move as the stage takes it: duration and keyframes.
   */
  public function toStage(): array;

  /**
   * Cleans keyframes as given by a person, a recipe or a mind.
   *
   * @param array $keyframes
   *   The keyframes.
   *
   * @return array
   *   The keyframes the stage can play, and nothing else.
   */
  public static function cleanKeyframes(array $keyframes): array;

}
