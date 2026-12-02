<?php

declare(strict_types=1);

namespace Drupal\avatar\Controller;

use Drupal\avatar\AvatarBuilder;
use Drupal\avatar\AvatarMindManager;
use Drupal\avatar\AvatarMine;
use Drupal\avatar\AvatarPeople;
use Drupal\avatar\AvatarReply;
use Drupal\avatar\AvatarScreen;
use Drupal\avatar\AvatarTurn;
use Drupal\avatar\Entity\AvatarInterface;
use Drupal\Component\Serialization\Json;
use Drupal\Core\Controller\ControllerBase;
use Drupal\Core\Flood\FloodInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;

/**
 * Shows an avatar on its own page and answers what people say to it.
 */
final class AvatarController extends ControllerBase {

  /**
   * The longest message, in characters.
   */
  private const MAX_MESSAGE = 2000;

  /**
   * How many earlier turns a request may carry.
   */
  private const MAX_HISTORY = 20;

  /**
   * The largest camera still, in bytes, after decoding.
   */
  private const MAX_IMAGE_BYTES = 2_000_000;

  /**
   * The widest or tallest camera still or drawing, in pixels.
   */
  private const MAX_IMAGE_SIDE = 4096;

  /**
   * Turns a person may take per minute before being asked to slow down.
   */
  private const FLOOD_LIMIT = 30;

  /**
   * Constructs the controller.
   */
  public function __construct(
    private readonly AvatarBuilder $builder,
    private readonly AvatarMindManager $minds,
    private readonly AvatarPeople $people,
    private readonly FloodInterface $flood,
    private readonly AvatarMine $mine,
    private readonly AvatarScreen $screen,
  ) {}

  /**
   * The avatar's own page.
   */
  public function page(AvatarInterface $avatar): array {
    return $this->builder->build($avatar, ['full' => TRUE, 'height' => 560, 'mine' => 'lazy']);
  }

  /**
   * The avatar's page title: its name.
   */
  public function title(AvatarInterface $avatar): string {
    return (string) $avatar->label();
  }

  /**
   * Keeps (PUT) or forgets (DELETE) the person's own copy of an avatar.
   */
  public function mine(AvatarInterface $avatar, Request $request): JsonResponse {
    $uid = (int) $this->currentUser()->id();
    if ($request->getMethod() === 'DELETE') {
      $this->mine->delete($avatar, $uid);
      $response = new JsonResponse(['mine' => NULL]);
    }
    else {
      $data = Json::decode((string) $request->getContent());
      if (!is_array($data) || strlen((string) $request->getContent()) > 8000) {
        return new JsonResponse(['error' => (string) $this->t('The request could not be read.')], 400);
      }
      $response = new JsonResponse(['mine' => $this->mine->set($avatar, $uid, $data)]);
    }
    $response->setPrivate();
    $response->headers->addCacheControlDirective('no-store');
    return $response;
  }

  /**
   * Answers one turn: JSON in, JSON out.
   */
  public function talk(AvatarInterface $avatar, Request $request): JsonResponse {
    $identifier = $this->currentUser()->isAuthenticated() ? 'uid:' . $this->currentUser()->id() : NULL;
    if (!$this->flood->isAllowed('avatar.talk', self::FLOOD_LIMIT, 60, $identifier)) {
      return new JsonResponse(['error' => (string) $this->t('Please wait a moment before saying more.')], 429);
    }
    $this->flood->register('avatar.talk', 60, $identifier);

    $data = Json::decode((string) $request->getContent());
    if (!is_array($data)) {
      return new JsonResponse(['error' => (string) $this->t('The request could not be read.')], 400);
    }

    $message = trim((string) ($data['message'] ?? ''));
    if (mb_strlen($message) > self::MAX_MESSAGE) {
      return new JsonResponse(['error' => (string) $this->t('That message is too long.')], 400);
    }

    $images = [];
    $sent = is_array($data['images'] ?? NULL) ? $data['images'] : [];
    if ($sent) {
      $cameras = (int) $avatar->getAbility('cameras');
      if ($cameras < 1 || !$this->currentUser()->hasPermission('use avatar cameras')) {
        return new JsonResponse(['error' => (string) $this->t('This avatar may not use a camera.')], 403);
      }
      foreach (array_slice($sent, 0, $cameras) as $still) {
        $image = $this->decodeImage(is_string($still) ? $still : '');
        if ($image === NULL) {
          return new JsonResponse(['error' => (string) $this->t('A camera picture could not be read.')], 400);
        }
        $images[] = $image;
      }
    }

    // What the person drew on the board goes to the mind like a picture.
    $drawing = is_string($data['drawing'] ?? NULL) ? $data['drawing'] : '';
    if ($drawing !== '') {
      if (!$avatar->getAbility('board')) {
        return new JsonResponse(['error' => (string) $this->t('This avatar has no board.')], 403);
      }
      $image = $this->decodeImage($drawing);
      if ($image === NULL) {
        return new JsonResponse(['error' => (string) $this->t('The drawing could not be read.')], 400);
      }
      $images[] = $image;
    }

    $history = [];
    foreach (array_slice(is_array($data['history'] ?? NULL) ? $data['history'] : [], -self::MAX_HISTORY) as $entry) {
      if (!is_array($entry) || !in_array($entry['role'] ?? '', ['person', 'avatar'], TRUE)) {
        continue;
      }
      $text = trim(mb_substr((string) ($entry['text'] ?? ''), 0, self::MAX_MESSAGE));
      if ($text !== '') {
        $history[] = ['role' => $entry['role'], 'text' => $text];
      }
    }

    $person = NULL;
    if (!empty($data['person']) && is_numeric($data['person'])) {
      $person = $this->people->load($avatar, (int) $data['person']);
    }

    $turn = new AvatarTurn($avatar, $message, $images, $history, $person, $this->languageManager()->getCurrentLanguage()->getId());
    try {
      $reply = $this->screen->apply($avatar, $this->minds->getMind($avatar)->respond($turn));
    }
    catch (\Throwable $e) {
      $this->getLogger('avatar')->error('The mind of avatar %avatar failed: @message', [
        '%avatar' => $avatar->id(),
        '@message' => $e->getMessage(),
      ]);
      $reply = new AvatarReply((string) $this->t('Sorry, I lost my train of thought. Please try again.'), 'confused');
    }
    $moves = array_keys($this->entityTypeManager()->getStorage('avatar_move')->loadByProperties(['status' => TRUE]));
    $response = new JsonResponse($reply->toArray(array_map('strval', $moves)));
    $response->setPrivate();
    $response->headers->addCacheControlDirective('no-store');
    return $response;
  }

  /**
   * Decodes a camera still or a drawing sent as a data URL.
   *
   * @return array{mime: string, data: string}|null
   *   The MIME type and the bytes, or NULL when it is not a JPEG, PNG or WebP
   *   picture of a sensible size: at most 4096 pixels on each side.
   */
  private function decodeImage(string $url): ?array {
    if (!preg_match('#^data:(image/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$#', $url, $match)) {
      return NULL;
    }
    $data = base64_decode($match[2], TRUE);
    if ($data === FALSE || $data === '' || strlen($data) > self::MAX_IMAGE_BYTES) {
      return NULL;
    }
    $info = @getimagesizefromstring($data);
    if (!$info || ($info['mime'] ?? '') !== $match[1]) {
      return NULL;
    }
    // A small file can still be a huge picture once decoded.
    if ($info[0] < 1 || $info[1] < 1 || $info[0] > self::MAX_IMAGE_SIDE || $info[1] > self::MAX_IMAGE_SIDE) {
      return NULL;
    }
    return ['mime' => $match[1], 'data' => $data];
  }

}
