<?php

declare(strict_types=1);

namespace Drupal\avatar\Entity;

use Drupal\Core\Entity\ContentEntityInterface;
use Drupal\Core\Entity\EntityPublishedInterface;
use Drupal\node\NodeInterface;
use Drupal\user\EntityOwnerInterface;

/**
 * Something an avatar remembers about a person.
 *
 * A memory is published ("approved") when the avatar may use it. Memories an
 * avatar makes itself wait unpublished for a person to review them when the
 * avatar's memory_review ability is on.
 */
interface AvatarMemoryInterface extends ContentEntityInterface, EntityOwnerInterface, EntityPublishedInterface {

  /**
   * Who made a memory: the avatar, the person it is about, or an editor.
   */
  public const SOURCES = ['avatar', 'person', 'editor'];

  /**
   * The longest note, in characters.
   */
  public const MAX_LENGTH = 1000;

  /**
   * Returns the note.
   */
  public function getNote(): string;

  /**
   * Sets the note.
   */
  public function setNote(string $note): static;

  /**
   * Returns the person the memory is about, if it still exists.
   */
  public function getSubject(): ?NodeInterface;

  /**
   * Returns the ID of the avatar the memory belongs to.
   */
  public function getAvatarId(): string;

  /**
   * Returns who made it: one of self::SOURCES.
   */
  public function getSource(): string;

  /**
   * Returns when it was made.
   */
  public function getCreatedTime(): int;

}
