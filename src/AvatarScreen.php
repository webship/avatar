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
 * "VIDEO: <link>" plays a YouTube or Vimeo video, or a video file of this site.
 * "OPEN: <link>" shows a page of this site, or of a site the builder allows.
 * "CITY: <name>" flies to one of the cities of AvatarCities, in 3D.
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
   * Returns how to play a video link, or NULL when it may not play.
   *
   * @param string $link
   *   A YouTube or Vimeo link, or the path of a video file on this site.
   *
   * @return array|null
   *   "kind" (youtube, vimeo or file) and "src": the player's address.
   */
  public static function video(string $link): ?array {
    $link = trim($link);
    if (preg_match('~^https?://(?:www\.|m\.)?(?:youtube\.com/(?:watch\?(?:.*&)?v=|embed/|shorts/)|youtu\.be/|youtube-nocookie\.com/embed/)([A-Za-z0-9_-]{11})~', $link, $m)) {
      return ['kind' => 'youtube', 'src' => 'https://www.youtube-nocookie.com/embed/' . $m[1] . '?rel=0'];
    }
    if (preg_match('~^https?://(?:www\.)?(?:vimeo\.com/|player\.vimeo\.com/video/)(\d{4,12})~', $link, $m)) {
      return ['kind' => 'vimeo', 'src' => 'https://player.vimeo.com/video/' . $m[1]];
    }
    // A file of this site: a path, never another host.
    if (preg_match('~^/(?!/)[^\s?#]+\.(?:mp4|webm|ogv|ogg)(?:\?[^\s#]*)?$~i', $link)) {
      return ['kind' => 'file', 'src' => $link];
    }
    return NULL;
  }

  /**
   * Returns the page an avatar may open, or NULL.
   *
   * @param string $link
   *   A path of this site, or an address on one of the allowed sites.
   * @param string $sites
   *   The allowed sites, one host a line (www. is optional).
   *
   * @return string|null
   *   The address to open.
   */
  public static function page(string $link, string $sites): ?string {
    $link = trim($link);
    // A page of this site: a path, never another host, and never one that
    // signs out, edits, deletes or administers: the frame keeps the person
    // signed in.
    if (preg_match('~^/(?![/\\\\])[^\s]*$~', $link)) {
      return self::safePath($link) ? $link : NULL;
    }
    if (!preg_match('~^https://([a-z0-9.-]+)(?::\d+)?(?:[/?#][^\s]*)?$~i', $link, $m)) {
      return NULL;
    }
    $host = strtolower(preg_replace('/^www\./i', '', $m[1]));
    foreach (self::siteEntries($sites) as $entry) {
      $site = self::site($entry);
      if ($site !== NULL && ($host === $site || str_ends_with($host, '.' . $site))) {
        return $link;
      }
    }
    return NULL;
  }

  /**
   * Splits the allowed sites into their entries.
   *
   * @param string $sites
   *   The allowed sites, one host a line.
   *
   * @return string[]
   *   The entries, as they were written.
   */
  public static function siteEntries(string $sites): array {
    return preg_split('/[\s,]+/', $sites, -1, PREG_SPLIT_NO_EMPTY);
  }

  /**
   * Returns the host of an allowed-site entry, or NULL when it is not one.
   *
   * A host has at least one dot: "com" alone would allow every .com site.
   *
   * @param string $entry
   *   An entry such as "drupal.org" or "https://www.drupal.org/docs".
   *
   * @return string|null
   *   The host without www., in lower case.
   */
  public static function site(string $entry): ?string {
    $site = preg_replace(['~^https?://~', '~^www\.~', '~[/?#].*$~'], '', strtolower(trim($entry)));
    return preg_match('/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/', $site) ? $site : NULL;
  }

  /**
   * Whether a path of this site is one a frame may open for the person.
   *
   * Pages under /admin, /user, /batch and /system, and any path with an
   * edit, delete, cancel or logout part, are not opened.
   */
  public static function safePath(string $path): bool {
    $parts = explode('/', strtolower(rawurldecode((string) parse_url($path, PHP_URL_PATH))));
    $parts = array_values(array_filter($parts, 'strlen'));
    // A language prefix ("ar", "pt-br") comes before the path.
    if ($parts && preg_match('/^[a-z]{2}(?:-[a-z]{2,4})?$/', $parts[0]) && isset($parts[1])) {
      array_shift($parts);
    }
    if ($parts && in_array($parts[0], ['admin', 'user', 'batch', 'system'], TRUE)) {
      return FALSE;
    }
    return !array_intersect($parts, ['edit', 'delete', 'cancel', 'logout']);
  }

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
    $video = NULL;
    $open = NULL;
    $city = NULL;
    $sites = (string) $avatar->getAbility('browser_sites');
    $said = [];
    foreach (preg_split('/\R/u', $reply->text) as $line) {
      // "BOARD:" may start a line, or follow what is said on the same line
      // (a scripted answer is one line): each one starts a line on the board.
      // "VIDEO: <link>" plays a video: the first one an answer names.
      $line = preg_replace_callback('/\s*\bVIDEO:\s*(\S+)/u', function ($m) use (&$video) {
        $video ??= self::video($m[1]);
        return '';
      }, $line);
      // "OPEN: <link>" shows a page: the first one an answer names.
      $line = preg_replace_callback('/\s*\bOPEN:\s*(\S+)/u', function ($m) use (&$open, $sites) {
        $open ??= self::page($m[1], $sites);
        return '';
      }, $line);
      // "CITY: <name>" flies to a city in 3D: the first one an answer names.
      $line = preg_replace_callback('/\s*\bCITY:\s*([\p{L} -]{2,40}?)\s*(?:[.!?,;]|(?=\s*(?:\bBOARD:|\bVIDEO:|\bOPEN:))|\s*$)/u', function ($m) use (&$city) {
        $city ??= AvatarCities::find($m[1]);
        return '';
      }, $line);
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
    if ($text === $reply->text && !$board && !$video && !$open && !$city) {
      return $reply;
    }
    $actions = $reply->actions;
    if ($board && $avatar->getAbility('board')) {
      $actions['screen']['board'] = $board;
    }
    if ($video && $avatar->getAbility('videos')) {
      $actions['screen']['video'] = $video;
    }
    if ($open && $avatar->getAbility('browser')) {
      $actions['screen']['open'] = $open;
    }
    if ($city && $avatar->getAbility('cities')) {
      $actions['screen']['city'] = $city;
    }
    return new AvatarReply($text, $reply->gesture, $actions);
  }

}
