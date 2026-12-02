<?php

declare(strict_types=1);

namespace Drupal\avatar;

use Drupal\avatar\Entity\AvatarInterface;

/**
 * Reads what an answer puts on the avatar's screen, for any mind.
 *
 * A mind may put instructions for the screen beside the avatar in its answer:
 * "BOARD: <text>" writes a line on the board, at the start of a line or after
 * what is said on the same line ("Here is how. BOARD: 1. Open BOARD: 2. Go").
 * They are taken out of what the avatar says and kept only when the avatar has
 * the ability, so a mind cannot show what the site builder did not allow.
 */
final class AvatarScreen {

  /**
   * The most lines an answer may write on the board.
   */
  public const MAX_BOARD_LINES = 12;

  /**
   * The longest line on the board, in characters.
   */
  public const MAX_BOARD_LINE = 160;

  /**
   * Takes the screen's lines out of a reply and puts them in its actions.
   *
   * @param \Drupal\avatar\Entity\AvatarInterface $avatar
   *   The avatar that answers.
   * @param \Drupal\avatar\AvatarReply $reply
   *   What its mind answered.
   *
   * @return \Drupal\avatar\AvatarReply
   *   The reply without those lines, and with "screen" in its actions when
   *   there is something to show.
   */
  public function apply(AvatarInterface $avatar, AvatarReply $reply): AvatarReply {
    $board = [];
    $said = [];
    foreach (preg_split('/\R/u', $reply->text) as $line) {
      // "BOARD:" may start a line, or follow what is said on the same line
      // (a scripted answer is one line): each one starts a line on the board.
      $parts = preg_split('/\s*\bBOARD:\s?/u', $line);
      $first = array_shift($parts);
      if (trim($first) !== '' || !$parts) {
        $said[] = $first;
      }
      foreach ($parts as $part) {
        $text = trim(strip_tags($part));
        if ($text !== '' && count($board) < self::MAX_BOARD_LINES) {
          $board[] = mb_substr($text, 0, self::MAX_BOARD_LINE);
        }
      }
    }
    $text = trim(implode("\n", $said));
    if ($text === $reply->text && !$board) {
      return $reply;
    }
    $actions = $reply->actions;
    if ($board && $avatar->getAbility('board')) {
      $actions['screen']['board'] = $board;
    }
    return new AvatarReply($text, $reply->gesture, $actions);
  }

}
