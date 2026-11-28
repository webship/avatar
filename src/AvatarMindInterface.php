<?php

declare(strict_types=1);

namespace Drupal\avatar;

use Drupal\Component\Plugin\ConfigurableInterface;
use Drupal\Component\Plugin\PluginInspectionInterface;
use Drupal\Core\Plugin\PluginFormInterface;

/**
 * An avatar's mind: it reads a turn of the conversation and answers it.
 */
interface AvatarMindInterface extends PluginInspectionInterface, ConfigurableInterface, PluginFormInterface {

  /**
   * Returns the name site builders see.
   */
  public function label(): string;

  /**
   * Whether the mind can answer now, for example whether its AI is set up.
   */
  public function isReady(): bool;

  /**
   * Answers one turn.
   *
   * @param \Drupal\avatar\AvatarTurn $turn
   *   What the person said or showed, with the conversation so far.
   *
   * @return \Drupal\avatar\AvatarReply
   *   What the avatar says and does.
   */
  public function respond(AvatarTurn $turn): AvatarReply;

}
