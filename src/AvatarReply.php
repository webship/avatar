<?php

declare(strict_types=1);

namespace Drupal\avatar;

/**
 * What an avatar says and does in answer to a turn.
 */
final class AvatarReply {

  /**
   * The gestures the browser knows; anything else is dropped.
   */
  public const GESTURES = [
    'wave', 'bye', 'nod', 'shake', 'bow', 'think', 'shrug', 'idea', 'explain',
    'point', 'appear', 'surprised', 'confused', 'clap', 'thumbsup', 'listen',
    'hatoff',
  ];

  /**
   * Constructs a reply.
   *
   * @param string $text
   *   What the avatar says, as plain text.
   * @param string $gesture
   *   One of self::GESTURES, the machine name of one of the site's moves, or
   *   an empty string.
   * @param array $actions
   *   Extra instructions for the page, such as ['camera' => 'ask'] when the
   *   avatar asks to see something. Each mind documents its own.
   */
  public function __construct(
    public readonly string $text,
    public readonly string $gesture = '',
    public readonly array $actions = [],
  ) {}

  /**
   * Returns the reply as the JSON the page reads.
   *
   * @param string[] $moves
   *   The machine names of the site's own moves, which a reply may name too.
   */
  public function toArray(array $moves = []): array {
    $known = in_array($this->gesture, self::GESTURES, TRUE) || in_array($this->gesture, $moves, TRUE);
    return [
      'text' => $this->text,
      'gesture' => $known ? $this->gesture : '',
      'actions' => $this->actions,
    ];
  }

}
