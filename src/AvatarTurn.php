<?php

declare(strict_types=1);

namespace Drupal\avatar;

use Drupal\avatar\Entity\AvatarInterface;
use Drupal\node\NodeInterface;

/**
 * One turn of a conversation: what a person said or showed to an avatar.
 */
final class AvatarTurn {

  /**
   * Constructs a turn.
   *
   * @param \Drupal\avatar\Entity\AvatarInterface $avatar
   *   The avatar being talked to.
   * @param string $message
   *   What the person said or typed; empty when they only opened the
   *   conversation.
   * @param array<int, array{mime: string, data: string}> $images
   *   Camera stills that go with this turn, one per camera: the MIME type and
   *   the binary data. They live for this turn only and are never stored.
   * @param array<int, array{role: string, text: string}> $history
   *   The conversation so far, oldest first; role is "person" or "avatar".
   * @param \Drupal\node\NodeInterface|null $person
   *   The person talking, when the page knows who it is.
   * @param string $langcode
   *   The language to answer in.
   * @param array{title?: string, places?: string[]} $page
   *   The page the person is on: its title, and the places on it the avatar
   *   can fly to and point at (menu links, headings, marked regions).
   */
  public function __construct(
    public readonly AvatarInterface $avatar,
    public readonly string $message,
    public readonly array $images = [],
    public readonly array $history = [],
    public readonly ?NodeInterface $person = NULL,
    public readonly string $langcode = 'en',
    public readonly array $page = [],
  ) {}

}
